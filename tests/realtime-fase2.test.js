/**
 * Parte II · Fase 2: suscripción del frontend a Firebase Realtime Database.
 * Pruebas de lógica pura con dobles del SDK y del DOM (sin red).
 */
const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Realtime = require('../src/js/realtime.js');
const Dashboard = require('../src/js/dashboard.js');

const RAIZ = path.join(__dirname, '..');
const leer = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');

let previos = {};
function guardarGlobales(nombres) {
  previos = {};
  nombres.forEach(n => {
    previos[n] = Object.prototype.hasOwnProperty.call(global, n)
      ? { existe: true, valor: global[n] }
      : { existe: false };
  });
}
function restaurarGlobales() {
  Object.keys(previos).forEach(n => {
    if (previos[n].existe) global[n] = previos[n].valor;
    else delete global[n];
  });
  previos = {};
}

function configBase(extra = {}) {
  return Object.assign({
    firebase: { databaseURL: 'https://rtdb.example.test' },
    realtime: { habilitado: true }
  }, extra);
}

function resetRealtime() {
  if (Realtime._timer) { clearTimeout(Realtime._timer); Realtime._timer = null; }
  Realtime._uid = '';
  Realtime._ref = null;
  Realtime._refConexion = null;
  Realtime._refPresencia = null;
  Realtime._onDisconnect = null;
  Realtime._vistos = {};
  Realtime._pendientes = {};
  Realtime._primeraSnapshot = true;
  Realtime._sdkCargando = null;
  Realtime._debounceMs = 0;
  Realtime._estado = 'inactivo';
  Realtime._conectado = false;
  Realtime._conectadoAlgunaVez = false;
}

beforeEach(() => {
  resetRealtime();
  Dashboard._loaded = {};
  Dashboard._syncVersions = null;
  Dashboard._dominiosVistos = {};
  Dashboard._guardadoPropio = null;
  Dashboard._cambiosPendientes = {};
  Dashboard._realtimePendientes = {};
});

afterEach(() => {
  restaurarGlobales();
  resetRealtime();
});

describe('Realtime.configurado: interruptor y requisitos', () => {
  it('exige databaseURL, flag activo y usuario autenticado', () => {
    guardarGlobales(['CONFIG', 'Auth']);
    global.Auth = { currentUser: { uid: 'u1' } };
    global.CONFIG = configBase();
    assert.equal(Realtime.configurado(), true);
    global.CONFIG = configBase({ realtime: { habilitado: false } });
    assert.equal(Realtime.configurado(), false);
    global.CONFIG = configBase({ firebase: {} });
    assert.equal(Realtime.configurado(), false);
    global.CONFIG = configBase();
    global.Auth = { currentUser: null };
    assert.equal(Realtime.configurado(), false);
  });

  it('sin CONFIG no falla y devuelve false', () => {
    guardarGlobales(['CONFIG', 'Auth']);
    delete global.CONFIG;
    global.Auth = { currentUser: { uid: 'u1' } };
    assert.equal(Realtime.configurado(), false);
  });
});

describe('Realtime._procesarSnapshot: primera lectura, ajenos y propios', () => {
  it('la primera lectura solo siembra y no dispara avisos', () => {
    Realtime._uid = 'u1';
    const nuevos = Realtime._procesarSnapshot({
      animales: { id: 'animales_v1', v: 'v1', actor_uid: 'u2' }
    }, true);
    assert.deepEqual(nuevos, []);
    assert.equal(Realtime._vistos.animales, 'v1');
  });

  it('un cambio de otro usuario dispara aviso solo de su dominio', () => {
    Realtime._uid = 'u1';
    Realtime._vistos = { animales: 'v1', socios: 's1' };
    const nuevos = Realtime._procesarSnapshot({
      animales: { v: 'v2', actor_uid: 'u2' },
      socios: { v: 's1', actor_uid: 'u2' }
    }, false);
    assert.deepEqual(nuevos.map(n => [n.dominio, n.v]), [['animales', 'v2']]);
    assert.equal(Realtime._vistos.animales, 'v2');
    assert.equal(Realtime._pendientes.animales, 'v2');
  });

  it('ignora los avisos del propio usuario y las versiones repetidas', () => {
    Realtime._uid = 'u1';
    Realtime._vistos = { animales: 'v1' };
    assert.deepEqual(Realtime._procesarSnapshot({ animales: { v: 'v2', actor_uid: 'u1' } }, false), []);
    assert.equal(Realtime._vistos.animales, 'v2');
    assert.deepEqual(Realtime._procesarSnapshot({ animales: { v: 'v2', actor_uid: 'u2' } }, false), []);
  });

  it('un dominio nuevo que llega después de la primera lectura avisa', () => {
    Realtime._uid = 'u1';
    Realtime._vistos = {};
    const nuevos = Realtime._procesarSnapshot({ contratos: { v: 'c1', actor_uid: 'u3' } }, false);
    assert.deepEqual(nuevos.map(n => n.dominio), ['contratos']);
  });

  it('un snapshot nulo o con basura no lanza', () => {
    Realtime._uid = 'u1';
    assert.deepEqual(Realtime._procesarSnapshot(null, false), []);
    assert.deepEqual(Realtime._procesarSnapshot([], false), []);
    assert.deepEqual(Realtime._procesarSnapshot({ animales: {} }, false), []);
  });
});

describe('Realtime._acumular / _aplicarPendientes: agrupación por dominio', () => {
  it('agrupa avisos y envía la última versión por dominio a Dashboard', () => {
    guardarGlobales(['Dashboard']);
    const llamadas = [];
    global.Dashboard = { _realtimeAplicar: (ev) => { llamadas.push(ev); return Promise.resolve(true); } };
    Realtime._acumular([{ dominio: 'animales', v: 'v1' }, { dominio: 'socios', v: 's1' }]);
    Realtime._acumular([{ dominio: 'animales', v: 'v2' }]);
    const enviados = Realtime._aplicarPendientes();
    assert.deepEqual(enviados, [
      { dominio: 'animales', v: 'v2' },
      { dominio: 'socios', v: 's1' }
    ]);
    assert.equal(llamadas.length, 1);
    assert.deepEqual(llamadas[0], enviados);
    assert.deepEqual(Realtime._pendientes, {});
  });

  it('con debounce programa un único temporizador', () => {
    guardarGlobales(['Dashboard']);
    global.Dashboard = { _realtimeAplicar: () => Promise.resolve(true) };
    Realtime._debounceMs = 400;
    Realtime._acumular([{ dominio: 'animales', v: 'v1' }]);
    const t1 = Realtime._timer;
    Realtime._acumular([{ dominio: 'animales', v: 'v2' }]);
    const t2 = Realtime._timer;
    assert.ok(t1 && t2);
    assert.notEqual(t1, t2);
    clearTimeout(t2);
    Realtime._timer = null;
  });
});

describe('Realtime.iniciar / detener con SDK simulado', () => {
  function sdkFalso() {
    const refs = {};
    const db = {
      ref(ruta) {
        const o = {
          ruta, handlers: {}, offs: 0,
          on(evt, cb) { this.handlers[evt] = cb; },
          off() { this.offs++; }
        };
        refs[ruta] = o;
        return o;
      }
    };
    return { db, refs };
  }

  it('se suscribe a events/{uid}, conecta y cancela al detener', async () => {
    guardarGlobales(['CONFIG', 'Auth', 'window', 'Dashboard']);
    const { db, refs } = sdkFalso();
    global.CONFIG = configBase();
    global.Auth = { currentUser: { uid: 'u1' } };
    global.window = { firebase: { database: () => db } };
    global.Dashboard = { _realtimeAplicar: () => Promise.resolve(true) };

    const ok = await Realtime.iniciar('u1');
    assert.equal(ok, true);
    assert.equal(Realtime.activo(), true);
    assert.ok(refs['events/u1']);
    assert.ok(refs['.info/connected']);

    // Primer snapshot: siembra; segundo: aviso ajeno aplicado.
    refs['events/u1'].handlers.value({ val: () => ({ animales: { v: 'v1', actor_uid: 'u2' } }) });
    refs['events/u1'].handlers.value({ val: () => ({ animales: { v: 'v2', actor_uid: 'u2' } }) });
    assert.equal(Realtime._pendientes.animales, 'v2');

    Realtime.detener();
    assert.equal(Realtime.estado(), 'inactivo');
    assert.equal(refs['events/u1'].offs, 1);
    assert.equal(refs['.info/connected'].offs, 1);
    assert.equal(Realtime._ref, null);
  });

  it('sin configuración no carga SDK ni suscribe', async () => {
    guardarGlobales(['CONFIG', 'Auth']);
    global.CONFIG = configBase({ realtime: { habilitado: false } });
    global.Auth = { currentUser: { uid: 'u1' } };
    assert.equal(await Realtime.iniciar('u1'), false);
    assert.equal(Realtime.estado(), 'inactivo');
  });

  it('si el SDK no carga, iniciar devuelve false sin romper la app', async () => {
    guardarGlobales(['CONFIG', 'Auth', 'window', 'document']);
    global.CONFIG = configBase();
    global.Auth = { currentUser: { uid: 'u1' } };
    global.window = {};
    global.document = {
      createElement: () => ({}),
      head: { appendChild: (s) => { setTimeout(() => s.onerror && s.onerror(), 0); } }
    };
    const ok = await Realtime.iniciar('u1');
    assert.equal(ok, false);
    assert.equal(Realtime.estado(), 'error');
    assert.equal(Realtime._ref, null);
  });

  it('si cambia la cuenta mientras carga el SDK no suscribe la anterior', async () => {
    guardarGlobales(['CONFIG', 'Auth', 'window', 'document']);
    const { db, refs } = sdkFalso();
    global.CONFIG = configBase();
    global.Auth = { currentUser: { uid: 'u1' } };
    global.window = { firebase: { initializeApp: function () {} } };
    let liberar;
    global.document = {
      createElement: () => ({}),
      head: {
        appendChild: (s) => {
          global.window.firebase.database = () => db;
          liberar = () => setTimeout(() => s.onload && s.onload(), 0);
        }
      }
    };
    const p = Realtime.iniciar('u1');
    Realtime._uid = 'u2'; // logout/cambio durante la carga
    liberar();
    assert.equal(await p, false);
    assert.equal(refs['events/u1'], undefined);
  });
});

describe('Realtime._conexion: estado discreto sin conexión', () => {
  it('solo avisa si se desconecta después de haber conectado', () => {
    guardarGlobales(['document']);
    const mostrados = [];
    global.document = { body: null };
    const orig = Realtime._mostrarOffline;
    Realtime._mostrarOffline = (m) => mostrados.push(m);
    try {
      Realtime._conexion(false);
      assert.deepEqual(mostrados, []);
      Realtime._conexion(true);
      assert.deepEqual(mostrados, [false]);
      Realtime._conexion(false);
      assert.deepEqual(mostrados, [false, true]);
      Realtime._conexion(true);
      assert.deepEqual(mostrados, [false, true, false]);
    } finally {
      Realtime._mostrarOffline = orig;
    }
  });

  it('pinta y oculta el aviso flotante con el texto de sondeo', () => {
    guardarGlobales(['document']);
    let banner = null;
    const texto = { textContent: '' };
    global.document = {
      body: { appendChild: (el) => { banner = el; } },
      getElementById: () => banner,
      createElement: () => ({
        id: '', className: '', hidden: false, attrs: {},
        setAttribute(k, v) { this.attrs[k] = v; },
        querySelector: () => texto,
        set innerHTML(v) { this._html = v; }
      })
    };
    Realtime._mostrarOffline(true);
    assert.ok(banner);
    assert.equal(banner.id, 'realtime-offline-banner');
    assert.equal(banner.hidden, false);
    assert.match(texto.textContent, /tiempo real.*sondeo/i);
    Realtime._mostrarOffline(false);
    assert.equal(banner.hidden, true);
  });
});

describe('Dashboard._realtimeAplicar: refresco por dominio', () => {
  function conApp(page) {
    guardarGlobales(['App', 'document']);
    global.App = { currentPage: page };
    global.document = { visibilityState: 'visible', querySelector: () => null };
  }

  it('dominio visible: refresca solo ese dominio y confirma la versión', async () => {
    conApp('animales');
    const llamadas = [];
    const orig = Dashboard._refrescarListaVisible;
    Dashboard._refrescarListaVisible = async (doms) => { llamadas.push(doms); return true; };
    try {
      Dashboard._syncVersions = { animales: 'v1', socios: 's1' };
      Dashboard._cambiosPendientes = { animales: true };
      const ok = await Dashboard._realtimeAplicar([{ dominio: 'animales', v: 'v2' }]);
      assert.equal(ok, true);
      assert.deepEqual(llamadas, [['animales']]);
      assert.equal(Dashboard._syncVersions.animales, 'v2');
      assert.deepEqual(Dashboard._cambiosPendientes, {});
    } finally {
      Dashboard._refrescarListaVisible = orig;
    }
  });

  it('dominio de otra pantalla: marca la caché sucia sin repintar', async () => {
    conApp('animales');
    let llamadas = 0;
    const orig = Dashboard._refrescarListaVisible;
    Dashboard._refrescarListaVisible = async () => { llamadas++; return true; };
    try {
      Dashboard._loaded = { animales: true, socios: true, blacklist: true };
      await Dashboard._realtimeAplicar([{ dominio: 'socios', v: 's9' }]);
      assert.equal(llamadas, 0);
      assert.equal(Dashboard._loaded.socios, false);
      assert.equal(Dashboard._loaded.animales, true);
      assert.equal(Dashboard._loaded.blacklist, true);
    } finally {
      Dashboard._refrescarListaVisible = orig;
    }
  });

  it('versión propia: no repinta y confirma la versión', async () => {
    conApp('animales');
    let llamadas = 0;
    const orig = Dashboard._refrescarListaVisible;
    Dashboard._refrescarListaVisible = async () => { llamadas++; return true; };
    try {
      Dashboard._syncVersions = { animales: 'v1' };
      Dashboard._guardadoPropio = { versiones: { animales: 'v2' }, hasta: Date.now() + 30000 };
      const ok = await Dashboard._realtimeAplicar([{ dominio: 'animales', v: 'v2' }]);
      assert.equal(ok, true);
      assert.equal(llamadas, 0);
      assert.equal(Dashboard._syncVersions.animales, 'v2');
    } finally {
      Dashboard._refrescarListaVisible = orig;
    }
  });

  it('formulario o modal abierto: no confirma la versión si no se pudo refrescar', async () => {
    conApp('animales');
    const orig = Dashboard._refrescarListaVisible;
    Dashboard._refrescarListaVisible = async () => false;
    try {
      Dashboard._syncVersions = { animales: 'v1' };
      const ok = await Dashboard._realtimeAplicar([{ dominio: 'animales', v: 'v2' }]);
      assert.equal(ok, false);
      assert.equal(Dashboard._syncVersions.animales, 'v1');
    } finally {
      Dashboard._refrescarListaVisible = orig;
    }
  });

  it('pestaña oculta: guarda pendientes y no repinta; se aplican al volver', async () => {
    conApp('animales');
    global.document.visibilityState = 'hidden';
    let llamadas = [];
    const orig = Dashboard._refrescarListaVisible;
    Dashboard._refrescarListaVisible = async (doms) => { llamadas.push(doms); return true; };
    try {
      assert.equal(await Dashboard._realtimeAplicar([{ dominio: 'animales', v: 'v3' }]), true);
      assert.deepEqual(llamadas, []);
      assert.equal(Dashboard._realtimePendientes.animales, 'v3');
      global.document.visibilityState = 'visible';
      await Dashboard._flushRealtimePendientes();
      assert.deepEqual(llamadas, [['animales']]);
      assert.deepEqual(Dashboard._realtimePendientes, {});
    } finally {
      Dashboard._refrescarListaVisible = orig;
    }
  });

  it('una lista vacía de eventos no hace nada', async () => {
    conApp('animales');
    assert.equal(await Dashboard._realtimeAplicar([]), true);
    assert.equal(await Dashboard._realtimeAplicar(null), true);
  });
});

describe('Interruptor de tiempo real del superadmin', () => {
  it('el botón lleva aria-pressed según el estado', () => {
    guardarGlobales(['CONFIG', 'Icons']);
    const prevPuede = Dashboard._puedeVerConsultasWeb;
    const prevRol = Dashboard._rolActual;
    try {
      global.Icons = { eye: '', newspaper: '', fileText: '', alertTriangle: '', info: '', ban: '', xCircle: '', mail: '', bell: '', arrowRight: '', refresh: '' };
      Dashboard._puedeVerConsultasWeb = () => false;
      Dashboard._rolActual = () => 'superadmin';
      global.CONFIG = configBase({ realtime: { habilitado: true } });
      const on = Dashboard._webDashboardHtml();
      assert.match(on, /data-action="toggleRealtimeConfig"[^>]*aria-pressed="true"/);
      global.CONFIG = configBase({ realtime: { habilitado: false } });
      const off = Dashboard._webDashboardHtml();
      assert.match(off, /data-action="toggleRealtimeConfig"[^>]*aria-pressed="false"/);
      assert.match(off, /Activar tiempo real/);
    } finally {
      Dashboard._puedeVerConsultasWeb = prevPuede;
      Dashboard._rolActual = prevRol;
    }
  });

  it('al desactivar pide confirmación modal y respeta la cancelación', async () => {
    guardarGlobales(['CONFIG', 'API', 'Realtime', 'document']);
    const prev = { _confirm: Dashboard._confirm, showSnackbar: Dashboard.showSnackbar, _snackErr: Dashboard._snackErr };
    try {
      global.document = { getElementById: () => null };
      global.CONFIG = configBase({ realtime: { habilitado: true } });
      let llamadas = 0;
      let detenido = 0;
      let preguntas = 0;
      let errores = 0;
      const snacks = [];
      global.API = { guardarRealtimeConfig: async () => { llamadas++; return { data: { habilitado: false } }; } };
      global.Realtime = { detener: () => { detenido++; }, iniciar: () => {} };
      Dashboard.showSnackbar = (msg, tipo) => { snacks.push([msg, tipo]); };
      Dashboard._snackErr = () => { errores++; };
      Dashboard._confirm = async () => { preguntas++; return false; };
      await Dashboard.toggleRealtimeConfig();
      assert.equal(preguntas, 1);
      assert.equal(llamadas, 0);
      assert.equal(detenido, 0);
      assert.equal(errores, 0);
      assert.equal(global.CONFIG.realtime.habilitado, true);

      Dashboard._confirm = async () => { preguntas++; return true; };
      await Dashboard.toggleRealtimeConfig();
      assert.equal(preguntas, 2);
      assert.equal(llamadas, 1);
      assert.equal(detenido, 1);
      assert.equal(errores, 0);
      assert.equal(global.CONFIG.realtime.habilitado, false);
      assert.deepEqual(snacks, [['Tiempo real desactivado', 'success']]);
    } finally {
      Dashboard._confirm = prev._confirm;
      Dashboard.showSnackbar = prev.showSnackbar;
      Dashboard._snackErr = prev._snackErr;
    }
  });

  it('al activar no pide confirmación y reinicia Realtime', async () => {
    guardarGlobales(['CONFIG', 'API', 'Realtime', 'document']);
    const prev = { _confirm: Dashboard._confirm, showSnackbar: Dashboard.showSnackbar, _snackErr: Dashboard._snackErr };
    try {
      global.document = { getElementById: () => null };
      global.CONFIG = configBase({ realtime: { habilitado: false } });
      let iniciado = 0;
      let preguntas = 0;
      let errores = 0;
      const snacks = [];
      global.API = { guardarRealtimeConfig: async () => ({ data: { habilitado: true } }) };
      global.Realtime = { detener: () => {}, iniciar: () => { iniciado++; } };
      Dashboard.showSnackbar = (msg, tipo) => { snacks.push([msg, tipo]); };
      Dashboard._snackErr = () => { errores++; };
      Dashboard._confirm = async () => { preguntas++; return false; };
      await Dashboard.toggleRealtimeConfig();
      assert.equal(preguntas, 0);
      assert.equal(iniciado, 1);
      assert.equal(errores, 0);
      assert.equal(global.CONFIG.realtime.habilitado, true);
      assert.deepEqual(snacks, [['Tiempo real activado', 'success']]);
    } finally {
      Dashboard._confirm = prev._confirm;
      Dashboard.showSnackbar = prev.showSnackbar;
      Dashboard._snackErr = prev._snackErr;
    }
  });
});

describe('Parte II Fase 2 · integración estática y seguridad', () => {
  it('index.html carga realtime.js y permite RTDB en la CSP, sin el SDK de Database', () => {
    const html = leer('src/index.html');
    assert.match(html, /<script defer src="js\/realtime\.js"><\/script>/);
    assert.match(html, /connect-src[^"]*https:\/\/\*\.firebasedatabase\.app/);
    assert.match(html, /connect-src[^"]*wss:\/\/\*\.firebasedatabase\.app/);
    assert.doesNotMatch(html, /firebase-database-compat/);
  });

  it('realtime.js carga el SDK de Database de forma diferida y escucha events/{uid}', () => {
    const src = leer('src/js/realtime.js');
    assert.match(src, /firebasejs\/10\.12\.0\//);
    assert.match(src, /firebase-database-compat\.js/);
    assert.match(src, /ref\('events\/' \+ id\)/);
    assert.match(src, /realtime\.habilitado === false/);
    assert.doesNotMatch(src, /RTDB_SECRET|AjvVqka|databaseSecret/i);
  });

  it('Dashboard arranca Realtime al entrar y lo detiene al salir o cambiar de cuenta', () => {
    const src = leer('src/js/dashboard.js');
    assert.match(src, /Realtime\.iniciar\(this\._userUid \|\| ''\)/);
    assert.match(src, /Realtime\.detener\(\)/);
    assert.match(src, /_realtimeAplicar\(eventos\)/);
  });

  it('el service worker precachea realtime.js con la caché v1030', () => {
    const sw = leer('src/sw.js');
    assert.match(sw, /const CACHE_NAME = 'gn-encuestas-v1128';/);
    assert.match(sw, /'\.\/js\/realtime\.js'/);
  });

  it('gen-config genera databaseURL y el interruptor realtime', () => {
    const src = leer('scripts/gen-config.js');
    assert.match(src, /databaseURL: '\$\{env\('FIREBASE_DATABASE_URL'\)\}'/);
    assert.match(src, /realtime:\s*\{/);
    assert.match(src, /REALTIME_ENABLED/);
  });

  it('el despliegue define la URL pública de RTDB sin secretos', () => {
    const yml = leer('.github/workflows/deploy.yml');
    assert.match(yml, /FIREBASE_DATABASE_URL:/);
    assert.match(yml, /REALTIME_ENABLED:/);
    assert.doesNotMatch(yml, /RTDB_SECRET/);
  });
});
