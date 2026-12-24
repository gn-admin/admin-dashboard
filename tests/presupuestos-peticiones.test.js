/**
 * Fases 2.4, 2.7 y 2.8:
 * - Presupuestos de peticiones por pantalla y arranque (2.7).
 * - Carga por bloques: cabecera real y esqueletos antes de esperar datos (2.4).
 * - Preconnect de orígenes de API/auth y scripts con defer sin romper la CSP (2.8).
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Dashboard = require('../src/js/dashboard.js');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

function conStubs(cambios, fn) {
  const prev = {};
  const globales = ['API', 'App'];
  Object.keys(cambios).forEach(k => {
    if (globales.includes(k)) {
      prev[k] = global[k];
      global[k] = cambios[k].valor;
    } else {
      prev[k] = Dashboard[k];
      Dashboard[k] = cambios[k].valor;
    }
  });
  return Promise.resolve()
    .then(() => fn())
    .finally(() => {
      Object.keys(cambios).forEach(k => {
        if (globales.includes(k)) {
          if (prev[k] === undefined) delete global[k];
          else global[k] = prev[k];
        } else {
          Dashboard[k] = prev[k];
        }
      });
    });
}

describe('2.7 · presupuestos de peticiones en el arranque', () => {
  it('perfil y primeras listas viajan en una sola llamada `inicio`', async () => {
    const llamadas = [];
    const prevLoaded = Dashboard._loaded;
    const prevFrescas = Dashboard._frescasDelArranque;
    Dashboard._loaded = {};
    try {
      await conStubs({
        API: {
          valor: {
            getInicio: async (keys, extras) => {
              llamadas.push(['inicio', keys.slice(), extras.slice()]);
              return {
                role: 'admin', uid: 'u1', email: 'a@b.c', name: 'Admin',
                data: { animales: [], familias: [] },
                extras: { estados: {}, notas: {} }
              };
            },
            getUserProfile: async () => { llamadas.push(['perfil']); return { role: 'admin' }; }
          }
        },
        _aplicarLista: { valor: (k) => { Dashboard._loaded[k] = true; } },
        _aplicarEstados: { valor: () => {} },
        _aplicarNotas: { valor: () => {} },
        _aplicarEncuestasDatos: { valor: () => true },
        _marcarArranque: { valor: () => {} },
        _puedeLeerEstadosNotas: { valor: () => true }
      }, async () => {
        const perfil = await Dashboard._cargarArranque();
        assert.equal(perfil.role, 'admin');
      });
    } finally {
      Dashboard._loaded = prevLoaded;
      Dashboard._frescasDelArranque = prevFrescas;
    }
    assert.equal(llamadas.length, 1, 'arranque: una sola ejecución');
    assert.deepEqual(llamadas[0], ['inicio', ['animales', 'familias'], ['estados', 'notas']]);
    assert.ok(!llamadas.some(l => l[0] === 'perfil'));
  });

  it('las listas frescas del arranque no se vuelven a pedir al pintar el home', async () => {
    const llamadas = [];
    const prevLoaded = Dashboard._loaded;
    const prevFrescas = Dashboard._frescasDelArranque;
    Dashboard._loaded = { animales: true, familias: true };
    Dashboard._frescasDelArranque = new Set(['animales', 'familias']);
    try {
      await conStubs({
        API: {
          valor: {
            getInicio: async () => { llamadas.push('inicio'); return {}; },
            getListas: async () => { llamadas.push('listas'); return { data: {} }; },
            getAnimales: async () => { llamadas.push('animales'); return { data: [] }; },
            getFamilias: async () => { llamadas.push('familias'); return { data: [] }; }
          }
        },
        _listasPermitidas: { valor: (keys) => keys },
        _aplicarLista: { valor: () => {} }
      }, async () => {
        await Dashboard._ensureListas(['animales', 'familias'], true);
      });
    } finally {
      Dashboard._loaded = prevLoaded;
      Dashboard._frescasDelArranque = prevFrescas;
    }
    assert.deepEqual(llamadas, [], 'el arranque ya trajo animales y familias');
  });

  it('el refresco de Reportes agrupa sus 7 listas en una sola ejecución', async () => {
    const lotes = [];
    await conStubs({
      API: {
        valor: {
          getListas: async (keys) => { lotes.push(keys.slice()); return { data: {} }; }
        }
      },
      _listasAgrupadasDisponibles: { valor: () => true },
      _listasPermitidas: { valor: (keys) => keys },
      _aplicarLista: { valor: () => {} },
      _marcarListasAgrupadas: { valor: () => {} },
      _loadList: { valor: async () => [] }
    }, async () => {
      const vista = Dashboard._vistaRefresco('reportes');
      assert.equal(vista.keys.length, 7);
      await Dashboard._recargarListasVista(vista.keys);
    });
    assert.equal(lotes.length, 1);
    assert.equal(lotes[0].length, 7);
  });

  it('Reportes usa la carga compartida de encuestas y un solo lote de 7 listas', async () => {
    const llamadas = { encuestas: 0, estados: 0, listas: [], sueltas: 0 };
    const prev = {
      animales: Dashboard.animales, adopciones: Dashboard.adopciones,
      socios: Dashboard.socios, responses: Dashboard.responses,
      surveys: Dashboard.surveys, states: Dashboard.states
    };
    Dashboard.animales = [];
    Dashboard.adopciones = [];
    Dashboard.socios = [];
    Dashboard.responses = {};
    Dashboard.surveys = [];
    Dashboard.states = {};
    try {
      await conStubs({
        _cargarEncuestas: { valor: async () => { llamadas.encuestas++; } },
        _loadSurveys: { valor: async () => { llamadas.sueltas++; } },
        _loadResponses: { valor: async () => { llamadas.sueltas++; } },
        loadEstados: { valor: async () => { llamadas.estados++; return {}; } },
        _ensureListas: { valor: async (keys) => { llamadas.listas.push(keys.slice()); } },
        _loadList: { valor: async () => { llamadas.sueltas++; return []; } },
        _screenHead: { valor: () => '' },
        _screenPill: { valor: () => '' },
        _cardAnalitica: { valor: () => '' },
        _pintarMemoria: { valor: () => {} },
        _memoriaAnios: { valor: () => [2026] }
      }, async () => {
        await Dashboard.renderReportes({ innerHTML: '' });
      });
    } finally {
      Object.assign(Dashboard, prev);
    }
    assert.equal(llamadas.encuestas, 1);
    assert.equal(llamadas.estados, 1);
    assert.equal(llamadas.sueltas, 0, 'sin surveys/responses/listas sueltas');
    assert.deepEqual(llamadas.listas, [[
      'animales', 'adopciones', 'socios', 'gastos', 'donaciones', 'apadrinamientos', 'acogidas'
    ]]);
  });

  it('estados y notas esperan al arranque en curso y no se piden dos veces', async () => {
    const llamadas = [];
    const prev = {
      loaded: Dashboard._loaded, cached: Dashboard._cached, loading: Dashboard._loading,
      states: Dashboard.states, notes: Dashboard.notes,
      arranque: Dashboard._arranqueEnCurso, puede: Dashboard._puedeLeerEstadosNotas
    };
    Dashboard._loaded = {};
    Dashboard._cached = {};
    Dashboard._loading = {};
    Dashboard.states = {};
    Dashboard.notes = {};
    Dashboard._puedeLeerEstadosNotas = () => true;
    let liberar;
    Dashboard._arranqueEnCurso = new Promise((r) => { liberar = r; });
    try {
      await conStubs({
        API: {
          valor: {
            getEstados: async () => { llamadas.push('estados'); return { data: {} }; },
            getNotas: async () => { llamadas.push('notas'); return { data: {} }; }
          }
        }
      }, async () => {
        const pEstado = Dashboard.loadEstados();
        const pNotas = Dashboard.loadNotas();
        await Promise.resolve();
        assert.deepEqual(llamadas, [], 'con el arranque en vuelo no se piden aparte');
        Dashboard._aplicarEstados({});
        Dashboard._aplicarNotas({});
        liberar();
        await Promise.all([pEstado, pNotas]);
      });
    } finally {
      Dashboard._loaded = prev.loaded;
      Dashboard._cached = prev.cached;
      Dashboard._loading = prev.loading;
      Dashboard.states = prev.states;
      Dashboard.notes = prev.notes;
      Dashboard._arranqueEnCurso = prev.arranque;
      Dashboard._puedeLeerEstadosNotas = prev.puede;
    }
    assert.deepEqual(llamadas, []);
  });

  it('`voluntario-eventos` no se pide fuera del home o Voluntariado', async () => {
    const llamadas = [];
    const prevIntentado = Dashboard._alertasVolIntentado;
    const prevSetTimeout = global.setTimeout;
    const prevApp = global.App;
    try {
      await conStubs({
        _puedeVerAlertasVoluntariado: { valor: () => true },
        _cargarVoluntarioEventos: { valor: async () => { llamadas.push('voluntario-eventos'); return []; } },
        _renderTopbarAlerts: { valor: () => {} }
      }, async () => {
        global.setTimeout = (fn) => { fn(); return 0; };
        global.App = { currentPage: 'socios' };
        Dashboard._alertasVolIntentado = false;
        Dashboard._ensureVoluntarioEventosAlertas();
        await Promise.resolve();
        assert.deepEqual(llamadas, [], 'en Socios no se pide');

        global.App = { currentPage: 'dashboard' };
        Dashboard._alertasVolIntentado = false;
        Dashboard._ensureVoluntarioEventosAlertas();
        await Promise.resolve();
        assert.deepEqual(llamadas, ['voluntario-eventos'], 'en el home sí se pide');
      });
    } finally {
      global.setTimeout = prevSetTimeout;
      if (prevApp === undefined) delete global.App; else global.App = prevApp;
      Dashboard._alertasVolIntentado = prevIntentado;
    }
  });

  it('solo el hub y las solicitudes de Voluntariado preparan respuestas del formulario', () => {
    assert.equal(typeof Dashboard._vistaRefresco('voluntarios').preparar, 'function');
    assert.equal(typeof Dashboard._vistaRefresco('voluntarios-solicitudes').preparar, 'function');
    assert.equal(Dashboard._vistaRefresco('voluntarios-activos').preparar, undefined);
    assert.equal(Dashboard._vistaRefresco('voluntarios-eventos').preparar, undefined);
    for (const page of ['socios', 'animales', 'donaciones', 'almacen', 'reportes']) {
      const v = Dashboard._vistaRefresco(page);
      assert.ok(!(v.versions || []).includes('voluntario-eventos'));
    }
  });
});

describe('2.4 · carga por bloques en pantallas pesadas', () => {
  it('Encuestas pinta la cabecera real y esqueletos de bloque antes de esperar datos', async () => {
    const el = { innerHTML: '' };
    let encuestas = 0;
    await conStubs({
      _cargarEncuestas: { valor: () => { encuestas++; return new Promise(() => {}); } },
      _loadSurveys: { valor: () => { throw new Error('surveys suelto'); } },
      _loadResponses: { valor: () => { throw new Error('responses suelto'); } },
      loadEstados: { valor: () => new Promise(() => {}) }
    }, async () => {
      Dashboard.renderEncuestasHub(el);
      assert.equal(encuestas, 1);
      assert.match(el.innerHTML, /Gestión de encuestas/);
      assert.match(el.innerHTML, /carga-bloques/);
      assert.match(el.innerHTML, /skeleton-card/);
      assert.match(el.innerHTML, /role="status" aria-label="Cargando contenido"/);
    });
  });

  it('Donaciones pinta su cabecera y filas de esqueleto mientras carga la lista', async () => {
    const el = { innerHTML: '' };
    await conStubs({
      puedeAccederPagina: { valor: () => true },
      _loadList: { valor: () => new Promise(() => {}) }
    }, async () => {
      Dashboard.renderDonaciones(el);
      assert.match(el.innerHTML, /<h2 class="screen-title">Donaciones<\/h2>/);
      assert.match(el.innerHTML, /skeleton-card/);
      assert.match(el.innerHTML, /Cargando contenido/);
    });
  });

  it('Almacén usa el mismo patrón de cabecera y bloque', async () => {
    assert.equal(typeof Dashboard.renderActividad, 'undefined');
    for (const [fn, esperado] of [[Dashboard.renderAlmacen, 'Almacén']]) {
      const el = { innerHTML: '' };
      await conStubs({
        puedeAccederPagina: { valor: () => true },
        _loadList: { valor: () => new Promise(() => {}) },
        _loadListBestEffort: { valor: () => new Promise(() => {}) }
      }, async () => {
        fn.call(Dashboard, el);
        assert.ok(el.innerHTML.includes(esperado), esperado);
        assert.match(el.innerHTML, /carga-bloques/);
        assert.match(el.innerHTML, /skeleton-line/);
      });
    }
  });
});

describe('2.8 · preconnect y defer de scripts', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const head = html.slice(0, html.indexOf('<body'));
  const body = html.slice(html.indexOf('<body'));

  it('todos los scripts del body usan defer y conservan el orden', () => {
    const scripts = [...body.matchAll(/<script\b([^>]*)>/g)].map(m => m[1]);
    assert.ok(scripts.length >= 20);
    for (const attrs of scripts) assert.match(attrs, /\bdefer\b/);
    assert.ok(body.indexOf('js/config.js') < body.indexOf('js/dashboard.js'));
    assert.ok(body.indexOf('js/dashboard.js') < body.indexOf('js/app.js'));
    assert.ok(head.indexOf('<script src="js/theme.js"></script>') !== -1, 'theme.js sigue síncrono en el head');
  });

  it('preconnect a Apps Script y Firebase está permitido por la CSP', () => {
    const csp = (html.match(/http-equiv="Content-Security-Policy" content="([\s\S]*?)"/) || [])[1] || '';
    const connect = (csp.match(/connect-src([^;]+);/) || [])[1] || '';
    for (const origen of [
      'https://script.google.com',
      'https://script.googleusercontent.com',
      'https://identitytoolkit.googleapis.com'
    ]) {
      assert.ok(html.includes(`rel="preconnect" href="${origen}" crossorigin`), origen);
      assert.ok(connect.includes(origen), `connect-src debe permitir ${origen}`);
    }
  });

  it('la CSP permite la vista previa incrustada de Drive en la galería', () => {
    const csp = (html.match(/http-equiv="Content-Security-Policy" content="([\s\S]*?)"/) || [])[1] || '';
    const frame = (csp.match(/frame-src([^;]+);/) || [])[1] || '';
    assert.ok(frame.includes('https://drive.google.com'), 'frame-src debe permitir https://drive.google.com');
  });
});

describe('2.7 · pantallas que comparten la carga de encuestas', () => {
  it('Nueva adopción (buscar cuestionario) usa _cargarEncuestas y no pide responses sueltas', async () => {
    const llamadas = { encuestas: 0, sueltas: 0, modal: 0 };
    const d = Object.create(Dashboard);
    d._cargarEncuestas = async () => { llamadas.encuestas++; };
    d._loadResponses = async () => { llamadas.sueltas++; return []; };
    d._cuestionariosAdopcionHtml = () => '';
    d.showFormModal = () => { llamadas.modal++; };
    await d.showAdopcionCuestionarios();
    assert.equal(llamadas.encuestas, 1);
    assert.equal(llamadas.sueltas, 0);
    assert.equal(llamadas.modal, 1);
  });

  it('Contrato de acogida usa la carga compartida para los datos de la encuesta', async () => {
    const llamadas = { encuestas: 0, sueltas: 0 };
    const d = Object.create(Dashboard);
    d._asegurarModsPdf = async () => {};
    d._byId = () => ({ id: 'ac1', solicitud_id: 'pre-acogida::r1' });
    d._parseSolicitud = () => ({ surveyId: 'pre-acogida' });
    d._ensureListas = async () => {};
    d._cargarEncuestas = async () => { llamadas.encuestas++; };
    d._loadResponses = async () => { llamadas.sueltas++; return []; };
    d.showSnackbar = () => {};
    await d.showContratoAcogida('ac1');
    assert.equal(llamadas.encuestas, 1);
    assert.equal(llamadas.sueltas, 0);
  });

  it('_cargarEncuestas no espera a _arranqueEnCurso (inicio no trae encuestas-datos)', async () => {
    const d = Object.create(Dashboard);
    d._loading = {};
    d._loaded = {};
    d._arranqueEnCurso = new Promise(() => {});
    d._loadEncuestasDatos = async () => true;
    d._loadSurveys = async () => { throw new Error('no debe pedir surveys'); };
    const res = await Promise.race([
      d._cargarEncuestas().then(() => 'ok'),
      new Promise(r => setTimeout(() => r('timeout'), 50))
    ]);
    assert.equal(res, 'ok');
  });
});
