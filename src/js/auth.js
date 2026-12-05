const Auth = {
  currentUser: null,
  _listeners: [],
  _resolved: false,
  _userKeys: [
    'gn_responses_all', 'gn_animales', 'gn_familias', 'gn_adopciones', 'gn_socios',
    'gn_blacklist', 'gn_candidaturas', 'gn_contratos', 'gn_acogidas', 'gn_actividad',
    'gn_publicaciones', 'gn_apadrinamientos', 'gn_gastos', 'gn_recordatorios',
    'gn_donaciones', 'gn_seguimientos', 'gn_documentos', 'gn_inventario', 'gn_pending_ops'
  ],

  init() {
    this._loadFirebaseSDK().then(() => {
      if (!firebase.apps.length) firebase.initializeApp(CONFIG.firebase);
      firebase.auth().onAuthStateChanged(user => {
        this._syncUserStorage(user);
        this._resolved = true;
        this.currentUser = user ? {
          uid: user.uid,
          email: user.email,
          name: user.displayName || user.email,
          role: null
        } : null;
        try {
          if (user) localStorage.setItem('gn_session', '1');
          else localStorage.removeItem('gn_session');
        } catch {}
        this._notifyListeners();
      });
    }).catch(err => {
      console.error('Error cargando el modulo de acceso:', this._msgLogin(err));
      this._resolved = true;
      this._notifyListeners();
    });
  },

  async loginWithEmail(email, password) {
    await this._ensureSDK();
    let result;
    try {
      result = await firebase.auth().signInWithEmailAndPassword(email, password);
    } catch (err) {
      // Nunca se propaga el error crudo (codigos tipo auth/... ni el nombre
      // del proveedor): se traduce a un mensaje generico y sin identificar
      // la tecnologia usada detras del login.
      const e = new Error(this._msgLogin(err));
      e.code = 'LOGIN_FAILED';
      throw e;
    }
    const fbUser = result.user;
    this._syncUserStorage(fbUser);
    this.currentUser = {
      uid: fbUser.uid,
      email: fbUser.email,
      name: fbUser.displayName || fbUser.email,
      role: null
    };
    try { localStorage.setItem('gn_session', '1'); } catch {}
    return this.currentUser;
  },

  async logout() {
    // Da de baja el token push mientras la sesion aun es válida. Si la red
    // tarda, no bloquea el cierre de sesión más de lo necesario.
    try {
      if (typeof Push !== 'undefined' && Push.desactivar) {
        await Push.desactivar({ silencioso: true, timeout: 2500 });
      }
    } catch {}
    try { await firebase.auth().signOut(); } catch { /* la sesion local se limpia igualmente */ }
    this.currentUser = null;
    try { localStorage.removeItem('gn_session'); } catch {}
    this._clearUserData();
    try { localStorage.removeItem('gn_data_uid'); } catch {}
    this._notifyListeners();
  },

  // Borra los datos de la cuenta activa del navegador. Se conservan solo las
  // preferencias de interfaz (sidebar, tema, etc.).
  _clearUserData() {
    this._userKeys.forEach(k => { try { localStorage.removeItem(k); } catch {} });
    const extras = [
      'gn_blacklist', 'gn_candidaturas', 'gn_contratos', 'gn_acogidas', 'gn_familias',
      'gn_gastos', 'gn_recordatorios', 'gn_donaciones', 'gn_seguimientos', 'gn_documentos',
      'gn_inventario', 'gn_grupos', 'gn_apadrinamientos', 'gn_historial_fases_adopcion',
      'gn_states', 'gn_surveys', 'gn_responses', 'gn_notes', 'gn_animales', 'gn_socios',
      'gn_adopciones', 'gn_activity', 'gn_publicaciones', 'gn_pending_ops', 'gn_historial_fases_adopcion_cache'
    ];
    extras.forEach(k => { try { localStorage.removeItem(k); } catch {} });
    try {
      Object.keys(localStorage)
        .filter(k => k.indexOf('gn_cache_') === 0 || k.indexOf('gn_responses_all') === 0)
        .forEach(k => { try { localStorage.removeItem(k); } catch {} });
    } catch {}
  },

  // Si la cuenta activa cambia, la cache local de la anterior no puede
  // reutilizarse: se borra antes de avisar a la app. Devuelve true si cambio.
  _syncUserStorage(user) {
    const uid = user && user.uid ? String(user.uid) : '';
    let prev = '';
    try { prev = localStorage.getItem('gn_data_uid') || ''; } catch {}
    if (uid === prev) return false;
    this._clearUserData();
    try {
      if (uid) localStorage.setItem('gn_data_uid', uid);
      else localStorage.removeItem('gn_data_uid');
    } catch {}
    return true;
  },

  async getIdToken() {
    await this._ensureSDK();
    // Esperar a que Firebase auth esté listo y haya usuario
    if (!firebase.auth().currentUser) {
      // Intentar esperar a onAuthStateChanged
      if (!this._resolved) {
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('No hay usuario autenticado')), 10000);
          const unsub = firebase.auth().onAuthStateChanged((user) => {
            if (user) { clearTimeout(timeout); try { unsub(); } catch {} resolve(); }
          });
        });
      } else if (!firebase.auth().currentUser) {
        throw new Error('No hay usuario autenticado');
      }
    }
    if (!firebase.auth().currentUser) throw new Error('No hay usuario autenticado');
    return await firebase.auth().currentUser.getIdToken();
  },

  isAuthenticated() {
    return this.currentUser !== null;
  },

  // Mensaje de login seguro para el usuario. Acepta cualquier error (del
  // proveedor de auth, de red o del SDK) y siempre devuelve una frase propia:
  // no copia `err.message` ni muestra codigos internos. Pura y testeable.
  _msgLogin(err) {
    const raw = String((err && (err.code || err.message)) || '').toLowerCase();
    if (!raw) return 'No se pudo iniciar sesion. Intentalo de nuevo.';
    if (/too-many-requests|rate-?limit|quota|blocked/.test(raw))
      return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
    if (/network|offline|timeout|unavailable|failed to fetch/.test(raw))
      return 'No se pudo conectar. Comprueba tu conexion e intentalo de nuevo.';
    if (/invalid-email|missing-email|missing-password|empty-password|invalid-password/.test(raw))
      return 'Introduce un email y una contrasena validos.';
    if (/user-disabled/.test(raw))
      return 'Esta cuenta esta desactivada. Contacta con el administrador.';
    if (/user-not-found|wrong-password|invalid-credential|invalid-login/.test(raw))
      return 'Email o contrasena incorrectos.';
    if (/operation-not-allowed|configuration|unauthorized/.test(raw))
      return 'Inicio de sesion no disponible. Contacta con el administrador.';
    if (/sdk|script|load/.test(raw))
      return 'No se pudo cargar el modulo de acceso. Recarga la pagina e intentalo de nuevo.';
    return 'No se pudo iniciar sesion. Intentalo de nuevo.';
  },

  onAuthChange(callback) {
    this._listeners.push(callback);
    callback(this.currentUser);
    return () => {
      this._listeners = this._listeners.filter(l => l !== callback);
    };
  },

  _notifyListeners() {
    this._listeners.forEach(cb => cb(this.currentUser));
  },

  _ensureSDK() {
    if (window.firebase) return Promise.resolve();
    return this._loadFirebaseSDK();
  },

  _loadFirebaseSDK() {
    return new Promise((resolve, reject) => {
      const sdkReady = () =>
        window.firebase &&
        typeof window.firebase.initializeApp === 'function' &&
        typeof window.firebase.auth === 'function';

      if (sdkReady()) {
        resolve();
        return;
      }

      const scripts = [
        'https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js',
        'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth-compat.js'
      ];

      let attempts = 0;
      const load = () => {
        window.__fbAuthLoading = true;
        const nonce = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        const tags = [];
        let done = false;
        const finish = (ok) => {
          if (done) return;
          done = true;
          window.__fbAuthLoading = false;
          if (ok && sdkReady()) resolve();
          else if (attempts < 2) { attempts++; setTimeout(load, 600 + attempts * 400); }
          else reject(new Error('No se pudo cargar el modulo de acceso'));
        };

        // Firebase app tiene que ejecutarse antes que auth. Insertarlos en
        // paralelo permitía que auth terminara primero y el SDK fallara al
        // leer sus códigos internos (`INTERNAL`), dejando el login caído.
        const cargar = (src) => new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = src + (src.includes('?') ? '&' : '?') + 'v=' + nonce;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('No se pudo cargar el modulo de acceso'));
          tags.push(script);
          document.head.appendChild(script);
        });
        cargar(scripts[0])
          .then(() => cargar(scripts[1]))
          .then(() => finish(true))
          .catch(() => finish(false));

        // Timeout de seguridad por si un script se queda colgado
        setTimeout(() => finish(false), 15000);
      };

      if (window.__fbAuthLoading) {
        // Ya hay una carga en curso: esperar a que termine
        const interval = setInterval(() => {
          if (sdkReady()) { clearInterval(interval); resolve(); }
          else if (!window.__fbAuthLoading) { clearInterval(interval); load(); }
        }, 400);
        return;
      }

      load();
    });
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Auth;
}