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

// Mismos dominios que publica `sync` en el backend (Code.gs · DATA_DOMINIOS).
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
  'almacen', 'actividad', 'reportes', 'encuestas', 'encuestas-perros',
  'encuestas-gatos', 'encuestas-acogida', 'encuestas-descartadas'
];

beforeEach(() => {
  Dashboard._dominiosVistos = {};
  Dashboard._cambiosPendientes = {};
  Dashboard._syncVersions = null;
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

  it('adopciones y acogidas incluyen sus dependencias', () => {
    const adop = Dashboard._vistaRefresco('adopciones');
    assert.deepEqual(adop.versions, ['adopciones', 'contratos', 'animales', 'seguimientos']);
    const acog = Dashboard._vistaRefresco('acogidas');
    assert.deepEqual(acog.versions, ['acogidas', 'familias', 'animales', 'contratos']);
    const activas = Dashboard._vistaRefresco('acogidas-activas');
    assert.deepEqual(activas.keys, ['acogidas', 'familias']);
  });

  it('socios, voluntarios, finanzas, almacén y lista negra se refrescan', () => {
    assert.deepEqual(Dashboard._vistaRefresco('socios').versions, ['socios']);
    assert.ok(Dashboard._vistaRefresco('voluntarios-solicitudes').versions.includes('voluntarios'));
    assert.deepEqual(Dashboard._vistaRefresco('donaciones').keys, ['donaciones']);
    assert.deepEqual(Dashboard._vistaRefresco('almacen').keys, ['inventario']);
    assert.deepEqual(Dashboard._vistaRefresco('blacklist').keys, ['blacklist']);
    assert.deepEqual(Dashboard._vistaRefresco('actividad').keys, ['actividad']);
  });

  it('encuestas y reportes preparan respuestas y estados, no listas', () => {
    const encuestas = Dashboard._vistaRefresco('encuestas');
    assert.deepEqual(encuestas.keys, []);
    assert.equal(typeof encuestas.preparar, 'function');
    const reportes = Dashboard._vistaRefresco('reportes');
    assert.ok(reportes.versions.includes('encuestas'));
    assert.equal(typeof reportes.preparar, 'function');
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

  it('un guardado propio reciente no se confunde con un cambio ajeno', () => {
    Dashboard._marcarGuardadoPropio(['animales']);
    assert.deepEqual(Dashboard._dominiosPropiosRecientes(), ['animales']);
    assert.deepEqual(Dashboard._cambiosPendientes, {});
    Dashboard._guardadoPropio = { dominios: ['animales'], hasta: Date.now() - 1 };
    assert.deepEqual(Dashboard._dominiosPropiosRecientes(), []);
  });
});

describe('_clavesAfectadas: solo lo que cambió', () => {
  it('filtra las listas cuyo dominio no cambió', () => {
    Dashboard._loaded = { adopciones: true, contratos: true };
    const vista = Dashboard._vistaRefresco('adopciones-activas');
    assert.deepEqual(Dashboard._clavesAfectadas(vista, ['adopciones']), ['adopciones']);
    assert.deepEqual(Dashboard._clavesAfectadas(vista, ['contratos']), ['contratos']);
    assert.deepEqual(Dashboard._clavesAfectadas(vista, []), ['adopciones', 'contratos']);
  });

  it('pide igual una lista que aún no está cargada', () => {
    Dashboard._loaded = {};
    const vista = Dashboard._vistaRefresco('adopciones-activas');
    assert.deepEqual(Dashboard._clavesAfectadas(vista, ['contratos']), ['adopciones', 'contratos']);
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
