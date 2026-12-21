/**
 * Parte II · Fase 3: reducción del sondeo `sync` con RTDB conectada.
 * Pruebas de la lógica de intervalos, la ventana rápida y el reajuste del
 * temporizador con dobles del SDK global (sin red ni backend real).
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

let respaldoDashboard = {};
function guardarDashboard(campos) {
  respaldoDashboard = {};
  campos.forEach(k => { respaldoDashboard[k] = Dashboard[k]; });
}
function restaurarDashboard() {
  Object.keys(respaldoDashboard).forEach(k => { Dashboard[k] = respaldoDashboard[k]; });
  respaldoDashboard = {};
}

beforeEach(() => {
  Dashboard._loaded = {};
  Dashboard._syncVersions = null;
  Dashboard._cambiosPendientes = {};
  Dashboard._realtimePendientes = {};
  Dashboard._syncRapidoHasta = 0;
  Dashboard._refreshing = false;
});

afterEach(() => {
  restaurarGlobales();
  restaurarDashboard();
});

describe('Realtime.conectado: activo y conectado de verdad', () => {
  it('solo es true con estado activo y .info/connected = true', () => {
    const estado = Realtime._estado;
    const conectado = Realtime._conectado;
    try {
      Realtime._estado = 'inactivo';
      Realtime._conectado = true;
      assert.equal(Realtime.conectado(), false);
      Realtime._estado = 'activo';
      Realtime._conectado = false;
      assert.equal(Realtime.conectado(), false);
      Realtime._conectado = true;
      assert.equal(Realtime.conectado(), true);
    } finally {
      Realtime._estado = estado;
      Realtime._conectado = conectado;
    }
  });
});

describe('Dashboard._intervaloSync con RTDB conectada', () => {
  const conEntorno = (fn) => {
    guardarGlobales(['Realtime', 'document', 'navigator']);
    guardarDashboard(['_ultimaActividad', '_syncRapidoHasta', '_modalVisible']);
    global.document = { hasFocus: () => true, visibilityState: 'visible' };
    global.navigator = { onLine: true };
    try { return fn(); } finally {
      // restaurarGlobales/restaurarDashboard lo hace afterEach
    }
  };

  it('60 s con actividad reciente y 120 s en reposo', () => conEntorno(() => {
    global.Realtime = { conectado: () => true };
    Dashboard._modalVisible = () => false;
    Dashboard._ultimaActividad = 1000;
    Dashboard._syncRapidoHasta = 1000 + 30000;
    assert.equal(Dashboard._intervaloSync(1000 + 119999), 60000);
    assert.equal(Dashboard._intervaloSync(1000 + 599999), 60000);
    assert.equal(Dashboard._intervaloSync(1000 + 600000), 120000);
    assert.equal(Dashboard._intervaloSync(1000 + 900000), 120000);
  }));

  it('120 s con modal abierto o ventana sin foco', () => conEntorno(() => {
    global.Realtime = { conectado: () => true };
    Dashboard._ultimaActividad = 1000;
    Dashboard._modalVisible = () => true;
    assert.equal(Dashboard._intervaloSync(1000 + 1), 120000);
    Dashboard._modalVisible = () => false;
    global.document = { hasFocus: () => false, visibilityState: 'visible' };
    assert.equal(Dashboard._intervaloSync(1000 + 1), 120000);
  }));

  it('sin RTDB, o activa pero desconectada, mantiene el ritmo anterior', () => conEntorno(() => {
    Dashboard._modalVisible = () => false;
    Dashboard._ultimaActividad = 1000;
    Dashboard._syncRapidoHasta = 1000 + 30000;
    delete global.Realtime;
    assert.equal(Dashboard._intervaloSync(1000 + 1), 5000);
    assert.equal(Dashboard._intervaloSync(1000 + 119999), 10000);
    global.Realtime = { conectado: () => false, activo: () => true };
    assert.equal(Dashboard._intervaloSync(1000 + 30000), 10000);
    Dashboard._syncRapidoHasta = 0;
    assert.equal(Dashboard._intervaloSync(1000 + 120000), 30000);
    assert.equal(Dashboard._intervaloSync(1000 + 600000), 60000);
    global.document = { hasFocus: () => false, visibilityState: 'visible' };
    assert.equal(Dashboard._intervaloSync(1000 + 1), 60000);
    global.document = { hasFocus: () => true, visibilityState: 'visible' };
    Dashboard._modalVisible = () => true;
    assert.equal(Dashboard._intervaloSync(1000 + 1), 60000);
  }));

  it('si la RTDB se cae después de conectar, el sondeo vuelve al ritmo clásico', () => conEntorno(() => {
    global.Realtime = Realtime;
    const estado = Realtime._estado;
    const conectado = Realtime._conectado;
    try {
      Realtime._estado = 'activo';
      Realtime._conectado = true;
      Dashboard._modalVisible = () => false;
      Dashboard._ultimaActividad = 1000;
      Dashboard._syncRapidoHasta = 1000 + 30000;
      assert.equal(Dashboard._intervaloSync(1000 + 1), 60000);
      Realtime._conectado = false;
      assert.equal(Realtime.conectado(), false);
      assert.equal(Dashboard._intervaloSync(1000 + 1), 5000);
      assert.equal(Dashboard._intervaloSync(1000 + 30000), 10000);
      Dashboard._syncRapidoHasta = 0;
      assert.equal(Dashboard._intervaloSync(1000 + 120000), 30000);
      assert.equal(Dashboard._intervaloSync(1000 + 600000), 60000);
    } finally {
      Realtime._estado = estado;
      Realtime._conectado = conectado;
    }
  }));
});

describe('Dashboard._marcarSyncRapido: no-op con RTDB conectada', () => {
  it('no abre la ventana rápida de 5 s si RTDB está conectada', () => {
    guardarGlobales(['Realtime']);
    guardarDashboard(['_syncRapidoHasta']);
    global.Realtime = { conectado: () => true };
    Dashboard._syncRapidoHasta = 0;
    Dashboard._marcarSyncRapido();
    assert.equal(Dashboard._syncRapidoHasta, 0);
  });

  it('sin RTDB conectada mantiene la ventana rápida de 30 s', () => {
    guardarGlobales(['Realtime']);
    guardarDashboard(['_syncRapidoHasta']);
    global.Realtime = { conectado: () => false };
    Dashboard._syncRapidoHasta = 0;
    const antes = Date.now();
    Dashboard._marcarSyncRapido();
    assert.ok(Dashboard._syncRapidoHasta >= antes + 25000);
  });

  it('un guardado propio con RTDB conectada registra la versión sin abrir ventana rápida', () => {
    guardarGlobales(['Realtime']);
    guardarDashboard(['_guardadoPropio', '_syncRapidoHasta', '_bannerSync']);
    global.Realtime = { conectado: () => true };
    Dashboard._bannerSync = () => {};
    Dashboard._guardadoPropio = null;
    Dashboard._syncRapidoHasta = 0;
    Dashboard._marcarGuardadoPropio({ animales: 'a2' });
    assert.equal(Dashboard._guardadoPropio.versiones.animales, 'a2');
    assert.equal(Dashboard._syncRapidoHasta, 0);
  });

  it('_realtimeAplicar con RTDB conectada refresca y confirma sin abrir ventana rápida', async () => {
    guardarGlobales(['Realtime', 'App', 'document']);
    guardarDashboard(['_refrescarListaVisible', '_bannerSync', '_syncVersions', '_syncRapidoHasta', '_olvidarVersionesPropias']);
    global.Realtime = { conectado: () => true };
    global.App = { currentPage: 'animales' };
    global.document = { visibilityState: 'visible', querySelector: () => null };
    const llamadas = [];
    Dashboard._refrescarListaVisible = async (doms) => { llamadas.push(doms); return true; };
    Dashboard._bannerSync = () => {};
    Dashboard._olvidarVersionesPropias = () => {};
    Dashboard._syncVersions = { animales: 'v1' };
    Dashboard._syncRapidoHasta = 0;
    const ok = await Dashboard._realtimeAplicar([{ dominio: 'animales', v: 'v2' }]);
    assert.equal(ok, true);
    assert.deepEqual(llamadas, [['animales']]);
    assert.equal(Dashboard._syncVersions.animales, 'v2');
    assert.equal(Dashboard._syncRapidoHasta, 0);
  });
});

describe('Dashboard._reprogramarSyncRealtime', () => {
  it('reajusta el temporizador pendiente al cambiar la conexión', () => {
    guardarGlobales(['document', 'navigator']);
    guardarDashboard(['_syncIniciado', '_syncInFlight', '_syncTimer', '_syncVersion', '_programarSync']);
    let reprogramaciones = 0;
    global.document = { visibilityState: 'visible' };
    global.navigator = { onLine: true };
    Dashboard._syncIniciado = true;
    Dashboard._syncInFlight = false;
    Dashboard._syncTimer = {};
    Dashboard._syncVersion = 'v1';
    Dashboard._programarSync = () => { reprogramaciones++; };

    Dashboard._reprogramarSyncRealtime();
    assert.equal(reprogramaciones, 1);

    global.document = { visibilityState: 'hidden' };
    Dashboard._reprogramarSyncRealtime();
    assert.equal(reprogramaciones, 1);

    global.document = { visibilityState: 'visible' };
    Dashboard._syncInFlight = true;
    Dashboard._reprogramarSyncRealtime();
    assert.equal(reprogramaciones, 1);
    Dashboard._syncInFlight = false;

    Dashboard._syncVersion = null;
    Dashboard._reprogramarSyncRealtime();
    assert.equal(reprogramaciones, 1, 'no adelanta el primer sync base');

    Dashboard._syncVersion = 'v1';
    Dashboard._syncTimer = null;
    Dashboard._reprogramarSyncRealtime();
    assert.equal(reprogramaciones, 1, 'no arranca un temporizador nuevo');

    Dashboard._syncTimer = {};
    Dashboard._syncIniciado = false;
    Dashboard._reprogramarSyncRealtime();
    assert.equal(reprogramaciones, 1);
  });
});

describe('Dashboard.refreshData con RTDB conectada', () => {
  it('el botón Actualizar sigue forzando red de la vista visible', async () => {
    guardarGlobales(['Realtime', 'App', 'API', 'Auth', 'document']);
    guardarDashboard([
      '_refrescarVistaForzada', '_vistaRefresco', '_consumirArranque', '_marcarActualizado',
      '_actualizarFrescura', '_ensureConsultasWeb', '_realizarChequeoActualizacion',
      '_bannerSync', 'showSnackbar', '_snackErr', 'puedeAccederPagina', '_profileResolved',
      '_profilePromise', '_refreshing', '_syncRapidoHasta'
    ]);
    const llamadas = [];
    global.Realtime = { conectado: () => true };
    global.App = { currentPage: 'animales' };
    global.API = { cargaInicio() {}, cargaFin() {} };
    global.Auth = { currentUser: { uid: 'u1' } };
    global.document = { getElementById: () => null };
    Dashboard._refrescarVistaForzada = async (page) => { llamadas.push(page); return true; };
    Dashboard._vistaRefresco = () => ({ versions: ['animales'] });
    Dashboard._consumirArranque = () => {};
    Dashboard._marcarActualizado = () => {};
    Dashboard._actualizarFrescura = () => {};
    Dashboard._ensureConsultasWeb = () => {};
    Dashboard._realizarChequeoActualizacion = () => {};
    Dashboard._bannerSync = () => {};
    Dashboard.showSnackbar = () => {};
    Dashboard._snackErr = () => {};
    Dashboard.puedeAccederPagina = () => true;
    Dashboard._profileResolved = true;
    Dashboard._profilePromise = null;
    Dashboard._refreshing = false;
    Dashboard._syncRapidoHasta = 0;

    await Dashboard.refreshData();
    assert.deepEqual(llamadas, ['animales']);
    assert.equal(Dashboard._syncRapidoHasta, 0, 'no abre la ventana rápida con RTDB conectada');
  });
});

describe('Parte II Fase 3 · integración estática', () => {
  it('el service worker sirve config.js red primero para aplicar el interruptor sin cambiar caché', () => {
    const sw = leer('src/sw.js');
    assert.match(sw, /const CACHE_NAME = 'gn-encuestas-v1035';/);
    assert.match(sw, /url\.pathname\.endsWith\('\/js\/config\.js'\)/);
    assert.match(sw, /caches\.match\(event\.request\)\.then\(m => m \|\| Response\.error\(\)\)/);
  });

  it('dashboard distingue RTDB conectada y conserva la comprobación al volver el foco', () => {
    const src = leer('src/js/dashboard.js');
    assert.match(src, /this\._realtimeConectado\(\)/);
    assert.match(src, /return idleRt < 600000 \? 60000 : 120000;/);
    assert.match(src, /if \(this\._realtimeConectado\(\)\) return;\s*\n\s*this\._syncRapidoHasta = Date\.now\(\) \+ 30000;/);
    assert.match(src, /window\.addEventListener\('focus', \(\) => this\._syncAhora\(\)\)/);
    assert.match(src, /window\.addEventListener\('online', \(\) => this\._syncAhora\(\)\)/);
  });
});
