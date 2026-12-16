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

  it('el refresco de Reportes agrupa sus 8 listas en una sola ejecución', async () => {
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
      assert.equal(vista.keys.length, 8);
      await Dashboard._recargarListasVista(vista.keys);
    });
    assert.equal(lotes.length, 1);
    assert.equal(lotes[0].length, 8);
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
    for (const page of ['socios', 'animales', 'donaciones', 'almacen', 'actividad', 'reportes']) {
      const v = Dashboard._vistaRefresco(page);
      assert.ok(!(v.versions || []).includes('voluntario-eventos'));
    }
  });
});

describe('2.4 · carga por bloques en pantallas pesadas', () => {
  it('Encuestas pinta la cabecera real y esqueletos de bloque antes de esperar datos', async () => {
    const el = { innerHTML: '' };
    await conStubs({
      _loadSurveys: { valor: () => new Promise(() => {}) },
      _loadResponses: { valor: () => new Promise(() => {}) },
      loadEstados: { valor: () => new Promise(() => {}) }
    }, async () => {
      Dashboard.renderEncuestasHub(el);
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

  it('Actividad y Almacén usan el mismo patrón de cabecera y bloque', async () => {
    for (const [fn, esperado] of [[Dashboard.renderActividad, 'Actividad'], [Dashboard.renderAlmacen, 'Almacén']]) {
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
});
