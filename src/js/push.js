/**
 * Notificaciones push con Firebase Cloud Messaging (FCM).
 *
 * FCM se encarga del VAPID y del cifrado del payload; Apps Script solo guarda
 * los tokens y llama a la API v1 de FCM. El service worker (sw.js) recibe los
 * mensajes en segundo plano y muestra la notificación.
 */
const Push = {
  _inited: false,
  _messaging: null,
  _messagingPromise: null,
  _registration: null,
  _token: null,
  _onMessageBound: false,
  _autoStarted: false,
  _estado: 'off', // off | on | denied | config | unsupported
  _clave: 'gn_push_enabled',
  _roles: ['superadmin', 'admin', 'coordinador', 'voluntario', 'tesoreria'],

  init() {
    if (this._inited) return;
    this._inited = true;
    document.getElementById('push-btn')?.addEventListener('click', () => this.toggle());
    this.refrescarPermiso();
  },

  soportado() {
    return 'serviceWorker' in navigator
      && 'PushManager' in window
      && 'Notification' in window;
  },

  rolPermitido() {
    const rol = (typeof Dashboard !== 'undefined' && typeof Dashboard._rolActual === 'function')
      ? Dashboard._rolActual()
      : '';
    return this._roles.indexOf(rol) !== -1;
  },

  // El dashboard llama aquí cuando resuelve el rol o cambia de usuario.
  refrescarPermiso() {
    const permitido = this.rolPermitido();
    if (permitido && !CONFIG.pushVapidKey) this._estado = 'config';
    this._refrescarUI();
    if (permitido && !this._autoStarted) {
      this._autoStarted = true;
      this._autoReconectar();
    }
  },

  toggle() {
    if (!this.rolPermitido()) return;
    return this._estado === 'on' ? this.desactivar() : this.activar();
  },

  async activar() {
    if (!this.rolPermitido()) {
      this._toast('Tu rol no permite activar notificaciones.', 'warning');
      return;
    }
    if (!this.soportado()) {
      this._estado = 'unsupported';
      this._refrescarUI();
      this._toast('Este navegador no permite notificaciones push.', 'warning');
      return;
    }
    if (!CONFIG.pushVapidKey) {
      this._estado = 'config';
      this._refrescarUI();
      this._toast('Falta configurar PUSH_VAPID_KEY en el servidor.', 'warning');
      return;
    }
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== 'granted') {
        this._estado = permiso === 'denied' ? 'denied' : 'off';
        this._refrescarUI();
        this._toast('No se han concedido permisos de notificación.', 'warning');
        return;
      }
      const token = await this._obtenerToken();
      if (!token) throw new Error('Sin token de FCM');
      await API.subscribePush({ token, user_agent: navigator.userAgent });
      this._guardarToken(token);
      this._estado = 'on';
      this._refrescarUI();
      this._toast('Notificaciones activadas.', 'success');
    } catch (e) {
      console.error('Push.activar error:', e);
      this._estado = 'off';
      this._refrescarUI();
      this._toast('No se pudieron activar las notificaciones. Inténtalo de nuevo.', 'error');
    }
  },

  async desactivar(opciones = {}) {
    const token = this._token || this._tokenGuardado();
    if (token && typeof API !== 'undefined' && API.unsubscribePush) {
      await this._conTimeout(API.unsubscribePush({ token }).catch(() => {}), opciones.timeout || 2500);
    }
    if (this._messaging && typeof this._messaging.deleteToken === 'function') {
      await this._conTimeout(this._messaging.deleteToken().catch(() => {}), 1500);
    }
    this._limpiarToken();
    this._estado = 'off';
    this._refrescarUI();
    if (!opciones.silencioso) this._toast('Notificaciones desactivadas.', 'success');
  },

  async _autoReconectar() {
    if (!CONFIG.pushVapidKey || !this.soportado()) return;
    if (!this._activado() || Notification.permission !== 'granted') {
      this._estado = Notification.permission === 'denied' ? 'denied' : 'off';
      this._refrescarUI();
      return;
    }
    try {
      const token = await this._obtenerToken();
      if (!token) throw new Error('Sin token de FCM');
      const tokenCambio = token !== this._tokenGuardado();
      try {
        // Renueva `actualizado` aunque el token no cambie: la limpieza de
        // tokens antiguos no debe desactivar un dispositivo que sigue activo.
        await API.subscribePush({ token, user_agent: navigator.userAgent });
      } catch (e) {
        if (tokenCambio) throw e;
      }
      this._guardarToken(token);
      this._estado = 'on';
    } catch {
      this._estado = 'off';
    }
    this._refrescarUI();
  },

  _activado() {
    try { return localStorage.getItem(this._clave) === '1'; } catch { return false; }
  },

  _tokenGuardado() {
    try { return localStorage.getItem('gn_push_token') || ''; } catch { return ''; }
  },

  _guardarToken(token) {
    this._token = token;
    try {
      localStorage.setItem('gn_push_token', token);
      localStorage.setItem(this._clave, '1');
    } catch {}
  },

  _limpiarToken() {
    this._token = null;
    try {
      localStorage.removeItem('gn_push_token');
      localStorage.setItem(this._clave, '0');
    } catch {}
  },

  _conTimeout(promesa, ms) {
    return Promise.race([promesa, new Promise(resolve => setTimeout(resolve, ms))]);
  },

  async _ensureMessaging() {
    if (typeof Auth !== 'undefined' && Auth._ensureSDK) await Auth._ensureSDK();
    if (typeof firebase !== 'undefined' && typeof firebase.messaging === 'function') return;
    if (!this._messagingPromise) {
      this._messagingPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js';
        s.onload = resolve;
        s.onerror = () => {
          this._messagingPromise = null;
          reject(new Error('No se pudo cargar Firebase Messaging'));
        };
        document.head.appendChild(s);
      });
    }
    await this._messagingPromise;
  },

  async _obtenerToken() {
    await this._ensureMessaging();
    if (!firebase.apps.length) firebase.initializeApp(CONFIG.firebase);
    this._registration = this._registration || await navigator.serviceWorker.ready;
    this._messaging = this._messaging || firebase.messaging();
    if (!this._onMessageBound) {
      this._onMessageBound = true;
      this._messaging.onMessage(payload => this._mostrarNotificacion(payload));
    }
    return this._messaging.getToken({
      vapidKey: CONFIG.pushVapidKey,
      serviceWorkerRegistration: this._registration
    });
  },

  async _mostrarNotificacion(payload) {
    const n = (payload && payload.notification) || {};
    const data = (payload && payload.data) || {};
    const title = n.title || data.title || 'Grupo Nebak';
    const body = n.body || data.body || '';
    const registration = this._registration || await navigator.serviceWorker.ready;
    const base = (registration && registration.scope) || location.href;
    const asset = ruta => new URL(ruta, base).href;
    try {
      await registration.showNotification(title, {
        body,
        icon: asset('assets/icons/icon-192.png'),
        badge: asset('assets/icons/badge-96.png'),
        tag: data.tag || 'gn-push',
        timestamp: Date.now(),
        data: { url: data.url || './' }
      });
    } catch {
      this._toast(title + (body ? ': ' + body : ''), 'info');
    }
  },

  _refrescarUI() {
    const btn = document.getElementById('push-btn');
    const txt = document.getElementById('push-btn-text');
    if (!btn || !txt) return;
    if (!this.soportado() || !this.rolPermitido()) {
      btn.hidden = true;
      return;
    }
    btn.hidden = false;
    const estados = {
      on: { text: 'Notificaciones activadas', title: 'Desactivar notificaciones', pressed: 'true' },
      off: { text: 'Activar notificaciones', title: 'Activar notificaciones', pressed: 'false' },
      denied: { text: 'Notificaciones bloqueadas', title: 'Permite las notificaciones en el navegador', pressed: 'false' },
      config: { text: 'Notificaciones sin configurar', title: 'Falta PUSH_VAPID_KEY en el servidor', pressed: 'false' }
    };
    const e = estados[this._estado] || estados.off;
    txt.textContent = e.text;
    btn.title = e.title;
    btn.setAttribute('aria-label', e.title);
    btn.setAttribute('aria-pressed', e.pressed);
    btn.dataset.state = this._estado;
  },

  _toast(msg, tipo) {
    try {
      if (typeof Dashboard !== 'undefined' && Dashboard.showSnackbar) Dashboard.showSnackbar(msg, tipo);
    } catch {}
  }
};

document.addEventListener('DOMContentLoaded', () => Push.init());
