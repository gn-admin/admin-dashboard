/**
 * Sync entre usuarios en todas las pantallas principales.
 * Comprueba el contrato de `_vistaRefresco` (qué dominios despiertan cada
 * pantalla, qué listas se recargan y que las claves existen), el mapa de
 * acciones críticas y la detección de cambios pendientes que protege un
 * guardado de pisar el trabajo de otra persona.
 */
const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');
const Web = require('../src/js/web.js');
const API = require('../src/js/api.js');

// Mismos dominios que publica `sync` en el backend (DATA_DOMINIOS).
const DOMINIOS = new Set([
  'animales', 'familias', 'adopciones', 'seguimientos', 'historial',
  'contratos', 'acogidas', 'candidaturas', 'socios', 'voluntarios',
  'donaciones', 'gastos', 'apadrinamientos', 'inventario', 'blacklist',
  'recordatorios', 'actividad', 'encuestas', 'notas', 'documentos',
  'grupos', 'contenido'
]);

const PAGINAS = [
  'dashboard', 'animales', 'acogidas-familias', 'acogidas', 'acogidas-activas',
  'acogidas-historicas', 'acogidas-anuladas', 'adopciones', 'adopciones-activas',
  'adopciones-historicas', 'adopciones-anuladas', 'apadrinamientos',
  'apadrinamientos-pagos', 'apadrinamientos-historico', 'socios',
  'socios-solicitudes', 'socios-activos', 'socios-historico', 'voluntarios',
  'voluntarios-solicitudes', 'voluntarios-formacion', 'voluntarios-activos',
  'voluntarios-eventos', 'voluntarios-historico', 'blacklist', 'donaciones',
  'almacen', 'reportes', 'encuestas',   'encuestas-perros', 'encuestas-gatos', 'encuestas-acogida', 'encuestas-descartadas',
  'web', 'web-publicaciones', 'milanuncios', 'irun'
];

beforeEach(() => {
  Dashboard._dominiosVistos = {};
  Dashboard._cambiosPendientes = {};
  Dashboard._syncVersions = null;
  Dashboard._guardadoPropio = null;
  Dashboard._loaded = {};
  Dashboard._listasPausaHasta = 0;
  Dashboard._encuestasPausaHasta = 0;
  Dashboard._syncMetricas = { refrescos: 0, ejecuciones: 0, ahorradas: 0 };
});

// Ejecuta `fn` con métodos/globales sustituidos y los restaura siempre.
function conStubs(cambios, fn) {
  const prev = {};
  Object.keys(cambios).forEach(k => {
    prev[k] = (k === 'API') ? global[k] : Dashboard[k];
    if (k === 'API') global.API = cambios[k].valor;
    else Dashboard[k] = cambios[k].valor;
  });
  return Promise.resolve()
    .then(() => fn())
    .finally(() => {
      Object.keys(cambios).forEach(k => {
        if (k === 'API') {
          if (prev[k] === undefined) delete global.API;
          else global.API = prev[k];
        } else {
          Dashboard[k] = prev[k];
        }
      });
    });
}

// Simula una página con su ficha abierta (lista oculta).
function abrirFichaFake(page, detailKey) {
  const prev = { app: global.App, doc: global.document };
  global.App = { currentPage: page };
  global.document = {
    visibilityState: 'visible',
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: (id) => id === 'page-' + page ? {
      querySelector: (sel) => sel === '.page-detail-container.active'
        ? { dataset: { detailKey }, scrollTop: 17 }
        : null
    } : null
  };
  return () => {
    if (prev.app === undefined) delete global.App; else global.App = prev.app;
    if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
  };
}

describe('_vistaRefresco: cobertura de pantallas', () => {
  it('cada pantalla declara listas que existen y dominios válidos', () => {
    const fns = Dashboard._apiFnsListas();
    PAGINAS.forEach(page => {
      const vista = Dashboard._vistaRefresco(page);
      assert.ok(vista, `${page} debe refrescarse`);
      assert.ok(Array.isArray(vista.versions) && vista.versions.length, `${page} sin dominios`);
      assert.ok(Array.isArray(vista.keys), `${page} sin claves`);
      assert.equal(typeof vista.render, 'function', `${page} sin render`);
      vista.versions.forEach(d => assert.ok(DOMINIOS.has(d), `${page}: dominio desconocido ${d}`));
      vista.keys.forEach(k => assert.equal(typeof fns[k], 'function', `${page}: lista desconocida ${k}`));
    });
  });

  it('las pantallas sin datos compartidos no se refrescan', () => {
    assert.equal(Dashboard._vistaRefresco('redes'), null);
    assert.equal(Dashboard._vistaRefresco('ruta-inventada'), null);
  });

  it('Milanuncios e Irun se refrescan al cambiar los animales', () => {
    ['milanuncios', 'irun'].forEach(page => {
      const vista = Dashboard._vistaRefresco(page);
      assert.deepEqual(vista.keys, ['animales']);
      assert.deepEqual(vista.versions, ['animales']);
      assert.equal(typeof vista.render, 'function');
    });
  });

  it('el mapa de listas cubre todos los dominios de DATA_DOMINIOS', () => {
    const dominios = new Set(Object.values(Dashboard._DOMINIO_DE_LISTA));
    DOMINIOS.forEach(d => assert.ok(dominios.has(d), 'dominio sin lista en _DOMINIO_DE_LISTA: ' + d));
  });

  it('_marcarCacheSuciaRealtime marca estados, surveys y notas al cambiar sus dominios', () => {
    Dashboard._loaded = { estados: true, surveys: true, notas: true };
    Dashboard._marcarCacheSuciaRealtime([{ dominio: 'encuestas' }, { dominio: 'notas' }]);
    assert.equal(Dashboard._loaded.estados, false);
    assert.equal(Dashboard._loaded.surveys, false);
    assert.equal(Dashboard._loaded.notas, false);
  });

  it('adopciones y acogidas incluyen sus dependencias, notas e historial', () => {
    const adop = Dashboard._vistaRefresco('adopciones');
    assert.deepEqual(adop.versions, ['adopciones', 'contratos', 'animales', 'seguimientos', 'historial', 'notas']);
    assert.deepEqual(adop.keys, ['adopciones', 'contratos', 'animales', 'seguimientos', 'historialFasesAdopcion']);
    assert.equal(typeof adop.preparar, 'function');
    const acog = Dashboard._vistaRefresco('acogidas');
    assert.deepEqual(acog.versions, ['acogidas', 'familias', 'animales', 'contratos', 'notas']);
    assert.equal(typeof acog.preparar, 'function');
    const activas = Dashboard._vistaRefresco('acogidas-activas');
    assert.deepEqual(activas.keys, ['acogidas', 'familias']);
    assert.ok(activas.versions.includes('notas'));
    const animal = Dashboard._vistaRefresco('animales');
    assert.ok(animal.versions.includes('notas'));
    assert.equal(typeof animal.preparar, 'function');
  });

  it('socios, voluntarios, finanzas, almacén y lista negra se refrescan', () => {
    assert.deepEqual(Dashboard._vistaRefresco('socios').versions, ['socios']);
    assert.ok(Dashboard._vistaRefresco('voluntarios-solicitudes').versions.includes('voluntarios'));
    assert.deepEqual(Dashboard._vistaRefresco('donaciones').keys, ['donaciones']);
    assert.deepEqual(Dashboard._vistaRefresco('almacen').keys, ['inventario']);
    assert.deepEqual(Dashboard._vistaRefresco('blacklist').keys, ['blacklist']);
  });

  it('Web Contenido y Publicaciones escuchan contenido', () => {
    const home = Dashboard._vistaRefresco('web');
    assert.deepEqual(home.versions, ['contenido']);
    assert.deepEqual(home.keys, []);
    assert.equal(typeof home.render, 'function');
    const vista = Dashboard._vistaRefresco('web-publicaciones');
    assert.deepEqual(vista.versions, ['contenido']);
    assert.deepEqual(vista.keys, []);
    assert.equal(typeof vista.render, 'function');
    assert.equal(Dashboard._vistaRefresco('web-consultas'), null);
  });

  it('encuestas refresca respuestas, notas y candidaturas', () => {
    const encuestas = Dashboard._vistaRefresco('encuestas');
    assert.deepEqual(encuestas.keys, ['candidaturas']);
    assert.deepEqual(encuestas.versions, ['encuestas', 'notas', 'candidaturas']);
    assert.equal(typeof encuestas.preparar, 'function');
    const perros = Dashboard._vistaRefresco('encuestas-perros');
    assert.deepEqual(perros.keys, ['candidaturas']);
    assert.deepEqual(perros.versions, ['encuestas', 'notas', 'candidaturas']);
    const reportes = Dashboard._vistaRefresco('reportes');
    assert.ok(reportes.versions.includes('encuestas'));
    assert.equal(typeof reportes.preparar, 'function');
  });
});

describe('_refrescarDetalleVisible: notas, candidaturas e historial', () => {
  it('un cambio de notas recarga y repinta la ficha del animal', async () => {
    const prev = {
      animales: Dashboard.animales,
      loaded: Dashboard._loaded,
      lista: Dashboard._listaVisible,
      puede: Dashboard.puedeAccederPagina
    };
    const llamadas = [];
    const cerrar = abrirFichaFake('animales', 'animal:ani_1');
    Dashboard.animales = [{ id: 'ani_1', nombre: 'Luna' }];
    Dashboard._loaded = { animales: true, notas: true };
    Dashboard._listaVisible = () => false;
    Dashboard.puedeAccederPagina = () => true;
    try {
      await conStubs({
        loadNotas: { valor: async (force) => { llamadas.push(['notas', force]); return {}; } },
        viewAnimal: { valor: async (id, opts) => { llamadas.push(['animal', id, opts]); } }
      }, async () => {
        assert.equal(await Dashboard._refrescarListaVisible(['notas']), true);
      });
      assert.deepEqual(llamadas, [
        ['notas', true],
        ['animal', 'ani_1', { ready: true }]
      ]);
    } finally {
      cerrar();
      Dashboard.animales = prev.animales;
      Dashboard._loaded = prev.loaded;
      Dashboard._listaVisible = prev.lista;
      Dashboard.puedeAccederPagina = prev.puede;
    }
  });

  it('un cambio de historial recarga la lista y repinta la ficha de adopción', async () => {
    const prev = {
      adopciones: Dashboard.adopciones,
      loaded: Dashboard._loaded,
      lista: Dashboard._listaVisible,
      puede: Dashboard.puedeAccederPagina
    };
    const llamadas = [];
    const cerrar = abrirFichaFake('adopciones-activas', 'adopcion:ad_1');
    Dashboard.adopciones = [{ id: 'ad_1' }];
    Dashboard._loaded = { adopciones: true, contratos: true, historialFasesAdopcion: true };
    Dashboard._listaVisible = () => false;
    Dashboard.puedeAccederPagina = () => true;
    try {
      await conStubs({
        loadNotas: { valor: async () => { llamadas.push('notas'); return {}; } },
        _recargarListasVista: { valor: async (keys) => { llamadas.push(['recarga', keys]); } },
        viewAdopcion: { valor: async (id, opts) => { llamadas.push(['adopcion', id, opts]); } }
      }, async () => {
        assert.equal(await Dashboard._refrescarListaVisible(['historial']), true);
      });
      assert.deepEqual(llamadas, [
        ['recarga', ['historialFasesAdopcion']],
        ['adopcion', 'ad_1', { ready: true, page: 'adopciones-activas' }]
      ]);
    } finally {
      cerrar();
      Dashboard.adopciones = prev.adopciones;
      Dashboard._loaded = prev.loaded;
      Dashboard._listaVisible = prev.lista;
      Dashboard.puedeAccederPagina = prev.puede;
    }
  });

  it('un cambio de candidaturas repinta la ficha de la encuesta', async () => {
    const prev = {
      loaded: Dashboard._loaded,
      lista: Dashboard._listaVisible,
      puede: Dashboard.puedeAccederPagina
    };
    const llamadas = [];
    const cerrar = abrirFichaFake('encuestas-perros', 'solicitud:pre-adopcion-perros::r_1');
    Dashboard._loaded = { candidaturas: true };
    Dashboard._listaVisible = () => false;
    Dashboard.puedeAccederPagina = () => true;
    try {
      await conStubs({
        loadNotas: { valor: async () => { llamadas.push('notas'); return {}; } },
        loadEstados: { valor: async () => { llamadas.push('estados'); return {}; } },
        _loadEncuestasDatos: { valor: async () => { llamadas.push('datos'); return true; } },
        _recargarListasVista: { valor: async (keys) => { llamadas.push(['recarga', keys]); } },
        viewDetail: { valor: async (sid, rid, opts) => { llamadas.push(['detalle', sid, rid, opts]); } }
      }, async () => {
        assert.equal(await Dashboard._refrescarListaVisible(['candidaturas']), true);
      });
      assert.deepEqual(llamadas, [
        ['recarga', ['candidaturas']],
        ['detalle', 'pre-adopcion-perros', 'r_1', { ready: true, pageId: 'encuestas-perros' }]
      ]);
    } finally {
      cerrar();
      Dashboard._loaded = prev.loaded;
      Dashboard._listaVisible = prev.lista;
      Dashboard.puedeAccederPagina = prev.puede;
    }
  });
});

describe('_dominiosDeGuardado: entidades críticas', () => {
  it('mapea las acciones que pueden pisar cambios ajenos', () => {
    assert.deepEqual(Dashboard._dominiosDeGuardado('saveAnimal'), ['animales']);
    assert.deepEqual(Dashboard._dominiosDeGuardado('saveSocio'), ['socios']);
    assert.deepEqual(Dashboard._dominiosDeGuardado('saveVoluntario'), ['voluntarios']);
    assert.deepEqual(Dashboard._dominiosDeGuardado('savePagoApadrinamiento'), ['donaciones', 'apadrinamientos']);
    assert.deepEqual(Dashboard._dominiosDeGuardado('guardarCierreAcogida'), ['acogidas']);
  });

  it('lo que no es crítico no frena el guardado', () => {
    assert.deepEqual(Dashboard._dominiosDeGuardado('saveWebAnimal'), []);
    assert.deepEqual(Dashboard._dominiosDeGuardado('accionDesconocida'), []);
    assert.deepEqual(Dashboard._dominiosDeGuardado(''), []);
  });
});

// Un alta no puede pisar cambios ajenos, así que no debe mostrar el aviso de
// «otra persona» cuando la lista cambia sola (importaciones, sincronización).
// La marca `data-omitir-conflicto` debe estar solo en el alta: si alguien la
// pone también en la edición, esta prueba falla.
describe('altas de entidades críticas: control de conflicto omitido', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const fuentes = ['dashboard.js', 'dashboard-finanzas.js', 'dashboard-apadrinamientos.js', 'dashboard-blacklist.js']
    .map(f => fs.readFileSync(path.join(__dirname, '..', 'src', 'js', f), 'utf8'))
    .join('\n');
  // El segundo valor marca los formularios que también sirven para editar:
  // en esos la marca solo se pinta al crear y la edición conserva el control.
  const altas = [
    ['saveVoluntario', true], ['saveAnimal', true], ['saveSocio', true],
    ['saveFamilia', true], ['saveAdopcion', true],
    ['saveGasto', false], ['saveDonacion', false], ['saveInventario', true],
    ['saveCamada', false], ['saveSeguimiento', false],
    ['saveRecordatorio', true], ['saveDocumento', false],
    ['savePagoApadrinamiento', false], ['saveBlacklistItem', true],
    ['saveBlacklistFromSolicitud', false], ['saveBulkBlacklist', false],
    ['saveApadrinamiento', true], ['guardarSeguimientoAcogida', false],
    ['saveActividadVoluntario', false]
  ];

  it('el despachador omite la comprobación solo con la marca', () => {
    assert.match(fuentes, /d\.omitirConflicto !== '1' && this\._dominiosDeGuardado\(action\)\.length/);
  });

  for (const [accion, conEdicion] of altas) {
    it(`${accion}: el alta no comprueba conflictos`, () => {
      // La accion puede ir literal o dentro de un ternario (alta/edición,
      // como saveApadrinamiento).
      const formulario = fuentes.match(new RegExp(`<form[^>]*data-submit="[^"]*${accion}[^"]*"[^>]*>`));
      assert.ok(formulario, `sin formulario para ${accion}`);
      assert.match(formulario[0], /data-omitir-conflicto="1"/);
      if (conEdicion) {
        // La marca va en el hueco que solo se pinta al crear (`isEdit` o
        // `editando`): la edición nunca la lleva y sigue comprobando.
        assert.match(formulario[0], /\$\{\w+ \? '' : ' data-omitir-conflicto="1"'\}/);
      }
    });
  }
});

describe('detección de cambios pendientes', () => {
  it('sin versiones conocidas no hay conflicto', () => {
    assert.equal(Dashboard._conflictoDeGuardado(['animales']), false);
  });

  it('detecta que el dominio cambió desde la carga', () => {
    Dashboard._syncVersions = { animales: 'v2' };
    Dashboard._dominiosVistos = { animales: 'v1' };
    assert.equal(Dashboard._conflictoDeGuardado(['animales']), true);
    assert.equal(Dashboard._conflictoDeGuardado(['socios']), false);
  });

  it('los cambios vistos con formulario abierto cuentan aunque falte la versión', () => {
    Dashboard._registrarCambiosPendientes(['socios']);
    assert.equal(Dashboard._conflictoDeGuardado(['socios']), true);
    assert.equal(Dashboard._conflictoDeGuardado(['animales']), false);
  });

  it('sembrar la versión da base a las listas ya cargadas', () => {
    Dashboard._loaded = { animales: true, socios: true, gastos: false };
    Dashboard._sembrarDominiosVistos({ animales: 'a1', socios: 's1', gastos: 'g1' });
    assert.deepEqual(Dashboard._dominiosVistos, { animales: 'a1', socios: 's1' });
  });

  it('tras refrescar solo se marcan como vistos los dominios recargados', () => {
    Dashboard._loaded = { animales: true, socios: true };
    Dashboard._sembrarDominiosVistos({ animales: 'a2', socios: 's2' }, ['animales']);
    assert.deepEqual(Dashboard._dominiosVistos, { animales: 'a2' });
  });

  it('un guardado propio solo silencia su versión exacta', () => {
    Dashboard._marcarGuardadoPropio({ animales: 'a2' });
    assert.equal(Dashboard._versionPropia('animales', 'a2'), true);
    assert.equal(Dashboard._versionPropia('animales', 'a3'), false);
    assert.equal(Dashboard._versionPropia('socios', 'a2'), false);
    assert.deepEqual(Dashboard._cambiosPendientes, {});
    Dashboard._guardadoPropio = { versiones: { animales: 'a2' }, hasta: Date.now() - 1 };
    assert.equal(Dashboard._versionPropia('animales', 'a2'), false);
  });
});

describe('_clavesAfectadas: solo lo que cambió', () => {
  it('filtra las listas cuyo dominio no cambió', () => {
    Dashboard._loaded = { adopciones: true, contratos: true, historialFasesAdopcion: true };
    const vista = Dashboard._vistaRefresco('adopciones-activas');
    assert.deepEqual(Dashboard._clavesAfectadas(vista, ['adopciones']), ['adopciones']);
    assert.deepEqual(Dashboard._clavesAfectadas(vista, ['contratos']), ['contratos']);
    assert.deepEqual(Dashboard._clavesAfectadas(vista, []), ['adopciones', 'contratos', 'historialFasesAdopcion']);
  });

  it('pide igual una lista que aún no está cargada', () => {
    Dashboard._loaded = {};
    const vista = Dashboard._vistaRefresco('adopciones-activas');
    assert.deepEqual(Dashboard._clavesAfectadas(vista, ['contratos']), ['adopciones', 'contratos', 'historialFasesAdopcion']);
  });

  it('el historial y las candidaturas recargan solo su lista', () => {
    Dashboard._loaded = { adopciones: true, contratos: true, historialFasesAdopcion: true };
    const adop = Dashboard._vistaRefresco('adopciones-activas');
    assert.deepEqual(Dashboard._clavesAfectadas(adop, ['historial']), ['historialFasesAdopcion']);
    Dashboard._loaded = { candidaturas: true };
    const encuestas = Dashboard._vistaRefresco('encuestas-perros');
    assert.deepEqual(Dashboard._clavesAfectadas(encuestas, ['candidaturas']), ['candidaturas']);
  });
});

describe('_prepararNotas y _prepararEncuestas: solo lo necesario', () => {
  it('_prepararNotas solo pide notas cuando cambia notas', async () => {
    const llamadas = [];
    await conStubs({
      loadNotas: { valor: async (force) => { llamadas.push(force); return {}; } }
    }, async () => {
      await Dashboard._prepararNotas(['animales']);
      assert.deepEqual(llamadas, []);
      await Dashboard._prepararNotas(['notas']);
      assert.deepEqual(llamadas, [true]);
    });
  });

  it('_prepararEncuestas separa notas, candidaturas y respuestas', async () => {
    const llamadas = [];
    await conStubs({
      loadNotas: { valor: async () => { llamadas.push('notas'); return {}; } },
      loadEstados: { valor: async () => { llamadas.push('estados'); return {}; } },
      _loadEncuestasDatos: { valor: async () => { llamadas.push('datos'); return true; } },
      _loadResponses: { valor: async () => { llamadas.push('responses'); return {}; } }
    }, async () => {
      await Dashboard._prepararEncuestas(['pre-adopcion-perros'], ['candidaturas']);
      assert.deepEqual(llamadas, []);
      llamadas.length = 0;
      await Dashboard._prepararEncuestas(['pre-adopcion-perros'], ['notas']);
      assert.deepEqual(llamadas, ['notas']);
      llamadas.length = 0;
      await Dashboard._prepararEncuestas(['pre-adopcion-perros'], ['encuestas']);
      assert.deepEqual(llamadas, ['estados', 'datos']);
      llamadas.length = 0;
      // Reportes no pinta notas: aunque se fuerce el refresco sin dominios,
      // solo pide estados y respuestas.
      await Dashboard._prepararReportes();
      assert.deepEqual(llamadas, ['estados', 'datos']);
    });
  });
});

describe('_recargarListasVista: una ejecución para varias listas', () => {
  it('pide todas las claves en un solo lote y las aplica', async () => {
    const llamadas = [];
    await conStubs({
      API: { valor: { getListas: async (keys) => { llamadas.push(keys.slice()); return { data: { socios: [], blacklist: [] } }; } } },
      _listasAgrupadasDisponibles: { valor: () => true },
      _listasPermitidas: { valor: (keys) => keys },
      _aplicarLista: { valor: (k) => llamadas.push(['aplicar', k]) },
      _marcarListasAgrupadas: { valor: () => {} }
    }, async () => {
      await Dashboard._recargarListasVista(['socios', 'blacklist']);
      assert.deepEqual(llamadas, [
        ['socios', 'blacklist'],
        ['aplicar', 'socios'],
        ['aplicar', 'blacklist']
      ]);
    });
  });

  it('trocea en lotes de 10', async () => {
    const lotes = [];
    const claves = Array.from({ length: 12 }, (_, i) => 'k' + i);
    await conStubs({
      API: { valor: { getListas: async (keys) => { lotes.push(keys.length); return { data: {} }; } } },
      _listasAgrupadasDisponibles: { valor: () => true },
      _listasPermitidas: { valor: (keys) => keys },
      _apiFnsListas: { valor: () => Object.fromEntries(claves.map(k => [k, async () => ({})])) },
      _aplicarLista: { valor: () => {} },
      _marcarListasAgrupadas: { valor: () => {} },
      _loadList: { valor: async () => [] }
    }, async () => {
      await Dashboard._recargarListasVista(claves);
      assert.deepEqual(lotes, [10, 2]);
    });
  });

  it('con una sola lista usa su endpoint (animales conserva el delta)', async () => {
    const llamadas = [];
    await conStubs({
      API: { valor: { getListas: async () => { llamadas.push('listas'); return { data: {} }; } } },
      _listasPermitidas: { valor: (keys) => keys },
      _loadList: { valor: async (k, fn, force) => { llamadas.push([k, force]); return []; } }
    }, async () => {
      await Dashboard._recargarListasVista(['animales']);
      assert.deepEqual(llamadas, [['animales', 'delta']]);
    });
  });

  it('si `listas` falla, cae a los endpoints sueltos sin duplicar ejecuciones', async () => {
    const sueltas = [];
    await conStubs({
      API: { valor: { getListas: async () => { throw new Error('Acción no reconocida'); } } },
      _listasAgrupadasDisponibles: { valor: () => true },
      _listasPermitidas: { valor: (keys) => keys },
      _aplicarLista: { valor: () => {} },
      _marcarListasAgrupadas: { valor: () => {} },
      _loadList: { valor: async (k) => { sueltas.push(k); return []; } }
    }, async () => {
      await Dashboard._recargarListasVista(['socios', 'blacklist']);
      assert.deepEqual(sueltas, ['socios', 'blacklist']);
      // 1 lote fallido + 2 endpoints sueltos = 3 ejecuciones. Antes el
      // contador sumaba también las 2 sueltas como si fueran un segundo
      // refresco y daba 5.
      assert.deepEqual(Dashboard._syncAhorro(true), {
        refrescos: 1, ejecuciones: 3, ahorradas: 0, porRefresco: 0
      });
    });
  });
});

describe('fallback agrupado: un fallo puntual solo pausa', () => {
  it('un timeout de red no apaga la agrupación para la sesión', async () => {
    let marcado = null;
    const red = new Error('El servidor no respondió al consultar.');
    red.code = 'TIMEOUT_RED';
    await conStubs({
      API: { valor: { getListas: async () => { throw red; } } },
      _listasAgrupadasDisponibles: { valor: () => true },
      _listasPermitidas: { valor: (keys) => keys },
      _marcarListasAgrupadas: { valor: (v) => { marcado = v; } },
      _loadList: { valor: async () => [] }
    }, async () => {
      await Dashboard._recargarListasVista(['socios', 'blacklist']);
      assert.equal(marcado, null);
      assert.ok(Dashboard._listasPausaHasta > Date.now());
    });
  });

  it('un endpoint que no existe sí la apaga en la pestaña', async () => {
    let marcado = null;
    await conStubs({
      API: { valor: { getListas: async () => { throw new Error('Acción no reconocida'); } } },
      _listasAgrupadasDisponibles: { valor: () => true },
      _listasPermitidas: { valor: (keys) => keys },
      _marcarListasAgrupadas: { valor: (v) => { marcado = v; } },
      _pausarListasAgrupadas: { valor: () => { Dashboard._listasPausaHasta = 999; } },
      _loadList: { valor: async () => [] }
    }, async () => {
      await Dashboard._recargarListasVista(['socios', 'blacklist']);
      assert.equal(marcado, false);
      assert.equal(Dashboard._listasPausaHasta, 0);
    });
  });

  it('la pausa expira y la agrupación vuelve a intentarse', () => {
    Dashboard._listasPausaHasta = Date.now() + 1000;
    assert.equal(Dashboard._listasAgrupadasDisponibles(), false);
    Dashboard._listasPausaHasta = Date.now() - 1;
    assert.equal(Dashboard._listasAgrupadasDisponibles(), true);
  });

  it('distingue red/servidor de endpoint ausente', () => {
    const red = new Error('El servidor no respondió al consultar.');
    red.code = 'TIMEOUT_RED';
    assert.equal(Dashboard._agrupadoNoSoportado(red), false);
    assert.equal(Dashboard._agrupadoNoSoportado(new Error('HTTP 502: Bad Gateway')), false);
    assert.equal(Dashboard._agrupadoNoSoportado(new Error('respuesta sin listas')), false);
    assert.equal(Dashboard._agrupadoNoSoportado(new Error('HTTP 404: Not Found')), true);
    assert.equal(Dashboard._agrupadoNoSoportado(new Error('Acción no reconocida')), true);
  });

  it('encuestas-datos y responses usan 30 s y un solo intento', async () => {
    const capturas = [];
    const prevGet = API._get;
    API._get = async (endpoint, params, opciones) => {
      capturas.push([endpoint, params, opciones]);
      return { data: {} };
    };
    try {
      await API.getEncuestasDatos();
      await API.getResponses('pre-acogida');
    } finally {
      API._get = prevGet;
    }
    assert.deepEqual(capturas, [
      ['encuestas-datos', {}, { timeoutMs: 30000, intentos: 1 }],
      ['responses', { id: 'pre-acogida' }, { timeoutMs: 30000, intentos: 1 }]
    ]);
  });

  it('un fallo puntual de encuestas-datos tampoco la apaga', async () => {
    let marcado = false;
    const red = new Error('El servidor no respondió al consultar.');
    red.code = 'TIMEOUT_RED';
    await conStubs({
      API: { valor: { getEncuestasDatos: async () => { throw red; } } },
      _puedeLeerEncuestas: { valor: () => true },
      _encuestasAgrupadasDisponibles: { valor: () => true },
      _encuestasMarcarFallback: { valor: () => { marcado = true; } }
    }, async () => {
      const ok = await Dashboard._loadEncuestasDatos(true);
      assert.equal(ok, false);
      assert.equal(marcado, false);
      assert.ok(Dashboard._encuestasPausaHasta > Date.now());
    });
  });
});

describe('_syncAhorro: ejecuciones ahorradas', () => {
  it('un lote de dos listas gasta una ejecución en vez de dos', async () => {
    await conStubs({
      API: { valor: { getListas: async () => ({ data: { socios: [], blacklist: [] } }) } },
      _listasAgrupadasDisponibles: { valor: () => true },
      _listasPermitidas: { valor: (keys) => keys },
      _aplicarLista: { valor: () => {} },
      _marcarListasAgrupadas: { valor: () => {} }
    }, async () => {
      await Dashboard._recargarListasVista(['socios', 'blacklist']);
      assert.deepEqual(Dashboard._syncAhorro(true), {
        refrescos: 1, ejecuciones: 1, ahorradas: 1, porRefresco: 1
      });
      assert.deepEqual(Dashboard._syncAhorro(), {
        refrescos: 0, ejecuciones: 0, ahorradas: 0, porRefresco: 0
      });
    });
  });

  it('una lista sola no ahorra ejecuciones', async () => {
    await conStubs({
      _listasPermitidas: { valor: (keys) => keys },
      _loadList: { valor: async () => [] }
    }, async () => {
      await Dashboard._recargarListasVista(['socios']);
      assert.deepEqual(Dashboard._syncAhorro(true), {
        refrescos: 1, ejecuciones: 1, ahorradas: 0, porRefresco: 0
      });
    });
  });
});

describe('home: solo se piden los dominios afectados', () => {
  it('con un cambio de socios no recarga encuestas ni el resto de listas', async () => {
    const keys = [];
    const extras = [];
    await conStubs({
      puedeAccederPagina: { valor: () => true },
      _puedePrecargar: { valor: () => true },
      _rolEsSinAcceso: { valor: () => false },
      _ensureListas: { valor: async (ks) => { keys.push(...ks); } },
      _loadResponses: { valor: async () => { extras.push('responses'); } },
      loadEstados: { valor: async () => { extras.push('estados'); } },
      _cargarEncuestas: { valor: async () => { extras.push('encuestas'); } }
    }, async () => {
      await Dashboard._refreshHomeTier2(true, ['socios']);
      assert.deepEqual(keys, ['socios']);
      assert.deepEqual(extras, []);
      const listas = [];
      Dashboard._ensureListas = async (ks) => { listas.push(...ks); };
      await Dashboard._refreshHomeTier1(true, ['animales']);
      assert.deepEqual(listas, ['animales']);
      assert.deepEqual(extras, []);
    });
  });
});

function snapshotWeb() {
  return {
    tab: Web.tab,
    filtros: Web._filtros,
    seleccion: Web._seleccion,
    animales: Web.animales,
    grupos: Web.grupos,
    eventos: Web.eventos,
    resumen: Web.resumen,
    error: Web.error,
    cargado: Web._cargado,
    secundario: Web._secundarioCargado,
    errorSec: Web._errorSecundario,
    candidatos: Web.candidatos,
    candidatosCargados: Web._candidatosCargados,
    req: Web._req,
    filtroServidor: Web._filtroServidor,
    paginacion: Web.paginacionAnimales,
    aplicar: Web._aplicandoLote,
    guardando: Web._guardando,
    render: Web._renderPantalla,
    api: global.API
  };
}

function restaurarWeb(s) {
  Web.tab = s.tab;
  Web._filtros = s.filtros;
  Web._seleccion = s.seleccion;
  Web.animales = s.animales;
  Web.grupos = s.grupos;
  Web.eventos = s.eventos;
  Web.resumen = s.resumen;
  Web.error = s.error;
  Web._cargado = s.cargado;
  Web._secundarioCargado = s.secundario;
  Web._errorSecundario = s.errorSec;
  Web.candidatos = s.candidatos;
  Web._candidatosCargados = s.candidatosCargados;
  Web._req = s.req;
  Web._filtroServidor = s.filtroServidor;
  Web.paginacionAnimales = s.paginacion;
  Web._aplicandoLote = s.aplicar;
  Web._guardando = s.guardando;
  Web._renderPantalla = s.render;
  if (s.api === undefined) delete global.API; else global.API = s.api;
}

describe('web: refresco automático sin pisar la edición', () => {
  it('conserva pestaña, filtros y selección al recargar', async () => {
    const s = snapshotWeb();
    try {
      Web.tab = 'animal';
      Web._filtros = { q: 'luna', estado: 'borrador', incompletas: false };
      Web._seleccion = ['animal:1', 'grupo:2'];
      Web._aplicandoLote = false;
      Web._guardando = {};
      Web.paginacionAnimales = { page: 1, pageSize: 500, total: 0, totalPages: 1 };
      let params = null;
      global.API = {
        getWebResumen: async () => ({ data: { totales: {} } }),
        getWebAnimales: async (p) => {
          params = p;
          return { data: [{ animal_id: '1' }], pagination: { page: 1, pageSize: 500, total: 1, totalPages: 1 } };
        },
        getWebEventos: async () => ({ data: [] }),
        getWebGrupos: async () => ({ data: [{ grupo_id: '2' }] })
      };
      Web._renderPantalla = () => true;
      const ok = await Web.refrescarDesdeSync();
      assert.equal(ok, true);
      assert.equal(Web.tab, 'animal');
      assert.equal(params.q, 'luna');
      assert.equal(params.estado_publicacion, 'borrador');
      assert.deepEqual(Web._seleccion, ['animal:1', 'grupo:2']);
    } finally {
      restaurarWeb(s);
    }
  });

  it('no toca la pantalla con un modal o el selector abiertos', async () => {
    const s = snapshotWeb();
    const docPrevio = global.document;
    const dashboardPrevio = global.Dashboard;
    let apiLlamada = false;
    try {
      global.Dashboard = Dashboard;
      Web._aplicandoLote = false;
      Web._guardando = {};
      global.API = { getWebResumen: async () => { apiLlamada = true; return { data: {} }; } };
      global.document = {
        querySelector: () => null,
        querySelectorAll: () => [{ style: { display: 'flex' }, hidden: false, offsetWidth: 320, offsetHeight: 200 }],
        getElementById: () => null
      };
      assert.equal(await Web.refrescarDesdeSync(), false);
      global.document = {
        querySelector: () => null,
        querySelectorAll: () => [],
        getElementById: (id) => (id === 'web-picker' ? { hidden: false } : null)
      };
      assert.equal(await Web.refrescarDesdeSync(), false);
      assert.equal(apiLlamada, false);
    } finally {
      global.document = docPrevio;
      if (dashboardPrevio === undefined) delete global.Dashboard; else global.Dashboard = dashboardPrevio;
      restaurarWeb(s);
    }
  });

  it('un modal de edición frena el poll y deja el cambio pendiente', async () => {
    const prev = {
      app: global.App,
      doc: global.document,
      web: global.Web,
      cambios: Dashboard._cambiosPendientes,
      refresco: Web.refrescarDesdeSync,
      puede: Dashboard.puedeAccederPagina
    };
    let llamado = false;
    try {
      global.App = { currentPage: 'web-publicaciones' };
      global.Web = Web;
      Dashboard.puedeAccederPagina = () => true;
      global.document = {
        visibilityState: 'visible',
        querySelector: (sel) => (sel === '.modal-overlay.active' ? {} : null),
        querySelectorAll: () => [{ style: { display: 'flex' }, hidden: false, offsetWidth: 320, offsetHeight: 200 }],
        getElementById: () => null
      };
      Web.refrescarDesdeSync = async () => { llamado = true; return true; };
      Dashboard._cambiosPendientes = {};
      const ok = await Dashboard._refrescarListaVisible(['contenido']);
      assert.equal(ok, false);
      assert.equal(llamado, false);
      assert.equal(Dashboard._cambiosPendientes.contenido, true);
    } finally {
      Web.refrescarDesdeSync = prev.refresco;
      if (prev.app === undefined) delete global.App; else global.App = prev.app;
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
      if (prev.web === undefined) delete global.Web; else global.Web = prev.web;
      Dashboard._cambiosPendientes = prev.cambios;
      Dashboard.puedeAccederPagina = prev.puede;
    }
  });

  it('si el gestor no puede pintar, el poll no confirma la versión', async () => {
    const prev = {
      app: global.App,
      doc: global.document,
      web: global.Web,
      lista: Dashboard._listaVisible,
      refresco: Web.refrescarDesdeSync,
      puede: Dashboard.puedeAccederPagina
    };
    try {
      global.App = { currentPage: 'web-publicaciones' };
      global.Web = Web;
      Dashboard.puedeAccederPagina = () => true;
      global.document = {
        visibilityState: 'visible',
        querySelector: () => null,
        querySelectorAll: () => [],
        getElementById: (id) => (id === 'page-web-publicaciones' ? { id } : null)
      };
      Dashboard._listaVisible = () => true;
      Web.refrescarDesdeSync = async () => false;
      assert.equal(await Dashboard._refrescarListaVisible(['contenido']), false);
    } finally {
      Web.refrescarDesdeSync = prev.refresco;
      if (prev.app === undefined) delete global.App; else global.App = prev.app;
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
      if (prev.web === undefined) delete global.Web; else global.Web = prev.web;
      Dashboard._listaVisible = prev.lista;
      Dashboard.puedeAccederPagina = prev.puede;
    }
  });
});

describe('API: aviso de versión no confirmada', () => {
  it('devuelve el guardado y muestra el aviso después del éxito', async () => {
    const prev = {
      auth: global.Auth,
      config: global.CONFIG,
      fetch: global.fetch,
      dash: global.Dashboard,
      doc: global.document
    };
    const avisos = [];
    const marcas = [];
    global.Auth = { getIdToken: async () => 'token' };
    global.CONFIG = { apiUrl: 'https://api.test', useAuthorizationHeader: false };
    global.Dashboard = {
      _bannerAvisoVersion: (msg) => { avisos.push({ msg: msg, tipo: 'warning' }); return true; },
      _marcarGuardadoPropio: (versiones) => { marcas.push(versiones); },
      showSnackbar: (msg, tipo) => avisos.push({ msg: msg, tipo: tipo }),
      _consumirArranque: () => {}
    };
    global.document = { getElementById: () => null };
    global.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        status: 'success',
        data: { id: 'ani_1' },
        sync_versions: { animales: 'a2' },
        aviso: 'El cambio se guardó, pero no se pudo avisar a los demás.'
      })
    });
    try {
      const res = await API.createAnimal({ id: 'ani_1' });
      assert.equal(res.data.id, 'ani_1');
      assert.deepEqual(marcas, [{ animales: 'a2' }]);
      // El llamador pinta su snackbar de éxito al recibir la respuesta; el
      // aviso de sync debe quedar visible después, no antes.
      avisos.push({ msg: 'Guardado', tipo: 'success' });
      await new Promise(r => setTimeout(r, 20));
      assert.deepEqual(avisos.map(a => a.tipo), ['success', 'warning']);
      assert.match(avisos[1].msg, /no se pudo avisar/i);
    } finally {
      if (prev.auth === undefined) delete global.Auth; else global.Auth = prev.auth;
      if (prev.config === undefined) delete global.CONFIG; else global.CONFIG = prev.config;
      if (prev.fetch === undefined) delete global.fetch; else global.fetch = prev.fetch;
      if (prev.dash === undefined) delete global.Dashboard; else global.Dashboard = prev.dash;
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
    }
  });
});
