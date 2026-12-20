/**
 * Tiempo real (Parte II, Fase 2): suscripción del frontend a Firebase
 * Realtime Database.
 *
 * - El SDK de Database se carga de forma diferida SOLO después del login y
 *   solo si `CONFIG.realtime.habilitado` no es `false` y hay `databaseURL`.
 * - Escucha `/events/{uid}`: cada dominio guarda el último aviso publicado por
 *   el backend (`{id, v, ts, accion, actor_uid}`, sin datos personales).
 * - Ignora los avisos del propio usuario (`actor_uid`) y los repetidos.
 * - Agrupa por dominio (debounce) y delega en `Dashboard._realtimeAplicar`,
 *   que reutiliza el refresco de la lista visible (`_refrescarListaVisible`).
 * - Si RTDB falla o se desconecta, la app sigue funcionando igual: el sondeo
 *   (`sync`) queda como red de seguridad. Apagar `CONFIG.realtime` lo desactiva
 *   sin desplegar nada más.
 * - Presencia (`presence/{uid}/{conexion}`, Fase 4): marca por pestaña con
 *   `onDisconnect().remove()` para contar conexiones simultáneas en backend.
 */
const Realtime = {
  _sdkCargando: null,
  _uid: '',
  _ref: null,
  _refConexion: null,
  _refPresencia: null,
  _onDisconnect: null,
  _vistos: {},
  _pendientes: {},
  _primeraSnapshot: true,
  _timer: null,
  _debounceMs: 400,
  _estado: 'inactivo',
  _conectado: false,
  _conectadoAlgunaVez: false,

  _cfg() {
    return (typeof CONFIG !== 'undefined' && CONFIG) ? CONFIG : {};
  },

  configurado() {
    const cfg = this._cfg();
    if (cfg.realtime && cfg.realtime.habilitado === false) return false;
    if (!cfg.firebase || !cfg.firebase.databaseURL) return false;
    const user = (typeof Auth !== 'undefined' && Auth && Auth.currentUser) || null;
    return !!(user && user.uid);
  },

  estado() {
    return this._estado;
  },

  activo() {
    return this._estado === 'activo';
  },

  // Conectada de verdad (`.info/connected` = true). El Dashboard solo baja el
  // sondeo a red de seguridad cuando RTDB está entregando avisos; si se cae,
  // vuelve el ritmo normal mientras se muestra el aviso de sondeo.
  conectado() {
    return this._estado === 'activo' && this._conectado === true;
  },

  // Se llama tras el login (Dashboard.init). Si no hay configuración o flag,
  // no carga ningún SDK y devuelve false.
  iniciar(uid) {
    const id = String(uid || '');
    if (!id || !this.configurado()) {
      this.detener();
      return Promise.resolve(false);
    }
    if (this._uid === id && this._ref) return Promise.resolve(true);
    this.detener();
    this._uid = id;
    this._vistos = {};
    this._pendientes = {};
    this._primeraSnapshot = true;
    this._estado = 'cargando';
    return this._cargarSDK().then(listo => {
      if (this._uid !== id) return false; // logout o cambio de cuenta mientras cargaba
      if (!listo) {
        this._estado = 'error';
        return false;
      }
      try {
        const fb = (typeof window !== 'undefined' && window.firebase) ||
          (typeof firebase !== 'undefined' ? firebase : null);
        const db = fb.database();
        this._prepararPresencia(db);
        this._ref = db.ref('events/' + id);
        this._ref.on('value', snap => this._recibirSnapshot(snap && snap.val()));
        this._refConexion = db.ref('.info/connected');
        this._refConexion.on('value', snap => this._conexion(!!(snap && snap.val() === true)));
        this._estado = 'activo';
        return true;
      } catch (e) {
        this._ref = null;
        this._refConexion = null;
        this._estado = 'error';
        return false;
      }
    }).catch(() => {
      if (this._uid === id) this._estado = 'error';
      return false;
    });
  },

  // Al cerrar sesión o cambiar de usuario: cancela la suscripción y los avisos.
  detener() {
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }
    try {
      if (this._onDisconnect && typeof this._onDisconnect.cancel === 'function') {
        const p = this._onDisconnect.cancel();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (e) { /* sin SDK */ }
    try {
      if (this._refPresencia && typeof this._refPresencia.remove === 'function') {
        const p = this._refPresencia.remove();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (e) { /* sin SDK */ }
    try { if (this._ref) this._ref.off(); } catch (e) { /* sin SDK */ }
    try { if (this._refConexion) this._refConexion.off(); } catch (e) { /* sin SDK */ }
    this._ref = null;
    this._refConexion = null;
    this._refPresencia = null;
    this._onDisconnect = null;
    this._uid = '';
    this._vistos = {};
    this._pendientes = {};
    this._primeraSnapshot = true;
    this._estado = 'inactivo';
    this._conectado = false;
    this._conectadoAlgunaVez = false;
    this._mostrarOffline(false);
  },

  _sdkListo() {
    return typeof window !== 'undefined' && !!window.firebase &&
      typeof window.firebase.database === 'function';
  },

  _appLista() {
    return typeof window !== 'undefined' && !!window.firebase &&
      typeof window.firebase.initializeApp === 'function';
  },

  // Carga diferida del SDK compat de Database (el de Auth ya lo cargó Auth.js).
  _cargarSDK() {
    if (this._sdkListo()) return Promise.resolve(true);
    if (this._sdkCargando) return this._sdkCargando;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return Promise.resolve(false);
    }
    const cargar = (src) => new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('No se pudo cargar ' + src));
      document.head.appendChild(script);
    });
    const BASE = 'https://www.gstatic.com/firebasejs/10.12.0/';
    this._sdkCargando = (async () => {
      try {
        if (!this._appLista()) await cargar(BASE + 'firebase-app-compat.js');
        await cargar(BASE + 'firebase-database-compat.js');
        return this._sdkListo();
      } catch (e) {
        return false;
      } finally {
        this._sdkCargando = null;
      }
    })();
    return this._sdkCargando;
  },

  _recibirSnapshot(datos) {
    const primera = this._primeraSnapshot;
    this._primeraSnapshot = false;
    return this._procesarSnapshot(datos, primera);
  },

  // Pura: compara el snapshot de `/events/{uid}` con lo ya visto.
  // En la primera lectura solo siembra (los avisos guardados son antiguos).
  // Devuelve los avisos nuevos de OTROS usuarios; los propios se ignoran.
  _procesarSnapshot(datos, primera) {
    const mapa = (datos && typeof datos === 'object' && !Array.isArray(datos)) ? datos : {};
    const nuevos = [];
    Object.keys(mapa).forEach(dominio => {
      const ev = mapa[dominio] || {};
      const v = (ev.v !== undefined && ev.v !== null) ? String(ev.v) : '';
      if (!dominio || !v) return;
      const prev = this._vistos[dominio];
      this._vistos[dominio] = v;
      if (primera) return;
      if (prev === v) return;
      const actor = String(ev.actor_uid || '');
      if (actor && this._uid && actor === this._uid) return;
      nuevos.push({ dominio: dominio, v: v, actor_uid: actor });
    });
    if (nuevos.length) this._acumular(nuevos);
    return nuevos;
  },

  // Agrupa avisos por dominio (queda la última versión) y programa el envío.
  _acumular(eventos) {
    if (!Array.isArray(eventos) || !eventos.length) return;
    const pend = this._pendientes || (this._pendientes = {});
    eventos.forEach(e => {
      if (e && e.dominio && e.v !== undefined && e.v !== null) pend[e.dominio] = String(e.v);
    });
    if (this._debounceMs > 0) {
      if (this._timer) clearTimeout(this._timer);
      this._timer = setTimeout(() => {
        this._timer = null;
        this._aplicarPendientes();
      }, this._debounceMs);
      if (this._timer && typeof this._timer.unref === 'function') this._timer.unref();
    }
  },

  _aplicarPendientes() {
    const pend = this._pendientes || {};
    this._pendientes = {};
    const eventos = Object.keys(pend).map(d => ({ dominio: d, v: pend[d] }));
    if (!eventos.length) return eventos;
    try {
      if (typeof Dashboard !== 'undefined' && Dashboard &&
          typeof Dashboard._realtimeAplicar === 'function') {
        Promise.resolve(Dashboard._realtimeAplicar(eventos)).catch(() => {});
      }
    } catch (e) { /* el poll sigue como red de seguridad */ }
    return eventos;
  },

  // ==================== PRESENCIA (conteo de conexiones, FASE 4) ====================
  // Cada pestaña conectada escribe una marca ligera `/presence/{uid}/{id}` sin
  // datos personales y registra `onDisconnect().remove()`. El backend diario
  // lee el nodo con el secreto para contar conexiones simultáneas (Spark: 100)
  // y avisar antes de acercarse al límite. Si las reglas aún no permiten
  // escribir (o falla RTDB), se ignora en silencio y el resto sigue igual.
  _prepararPresencia(db) {
    this._refPresencia = null;
    this._onDisconnect = null;
    try {
      const uid = this._uid;
      if (!uid || !db || typeof db.ref !== 'function') return;
      const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      const ref = db.ref('presence/' + uid + '/' + id);
      this._refPresencia = ref;
      if (typeof ref.onDisconnect === 'function') {
        const od = ref.onDisconnect();
        if (od && typeof od.remove === 'function') {
          this._onDisconnect = od;
          const p = od.remove();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      }
    } catch (e) {
      this._refPresencia = null;
      this._onDisconnect = null;
    }
  },

  _marcarPresencia() {
    if (!this._conectado) return;
    const ref = this._refPresencia;
    if (!ref || typeof ref.set !== 'function') return;
    try {
      const p = ref.set({ ts: Date.now() });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) {}
  },

  _conexion(ok) {
    this._conectado = !!ok;
    if (ok) {
      this._conectadoAlgunaVez = true;
      this._mostrarOffline(false);
      this._marcarPresencia();
    } else if (this._conectadoAlgunaVez) {
      this._mostrarOffline(true);
    }
    try {
      if (typeof Dashboard !== 'undefined' && Dashboard &&
          typeof Dashboard._reprogramarSyncRealtime === 'function') {
        Dashboard._reprogramarSyncRealtime();
      }
    } catch (e) { /* el poll sigue igual */ }
  },

  // Estado discreto «sin conexión / actualizando por sondeo» (solo si llegó a
  // conectar y luego se cayó; el primer arranque no muestra nada).
  _mostrarOffline(mostrar) {
    if (typeof document === 'undefined' || !document.body) return;
    let el = document.getElementById('realtime-offline-banner');
    if (!mostrar) {
      if (el) el.hidden = true;
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'realtime-offline-banner';
      el.className = 'sync-live-banner realtime-offline-banner';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.innerHTML = '<span class="sync-live-dot" aria-hidden="true"></span><span class="sync-live-text"></span>';
      document.body.appendChild(el);
    }
    const texto = el.querySelector('.sync-live-text');
    if (texto) texto.textContent = 'Sin conexión en tiempo real. Actualizando por sondeo.';
    el.hidden = false;
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Realtime;
}
