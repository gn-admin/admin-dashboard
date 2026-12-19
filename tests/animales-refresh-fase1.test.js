/**
 * Fase 1 · refresco ligero del listado de animales.
 * Solo lógica pura (sin DOM ni red).
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

describe('_puedeRefrescarLista: guardas de refresco por visibilidad', () => {
  const puede = (o) => Dashboard._puedeRefrescarLista({ ...o, allowedPages: ['animales'] });
  const base = {
    visible: true,
    page: 'animales',
    hasForm: false,
    hasModal: false,
    guardando: false,
    puedeAcceder: true,
    pendingCount: 0,
    lastLoad: 1000,
    now: 1000 + 120000,
    threshold: 120000
  };

  it('permite refrescar si todo es favorable', () => {
    assert.equal(puede(base), true);
  });

  it('bloquea si la pestaña no está visible', () => {
    assert.equal(puede({ ...base, visible: false }), false);
  });

  it('bloquea si la página activa no es animales', () => {
    assert.equal(puede({ ...base, page: 'dashboard' }), false);
  });

  it('bloquea si hay un formulario abierto', () => {
    assert.equal(puede({ ...base, hasForm: true }), false);
  });

  it('bloquea si hay un modal abierto', () => {
    assert.equal(puede({ ...base, hasModal: true }), false);
  });

  it('bloquea si hay un guardado en curso', () => {
    assert.equal(puede({ ...base, guardando: true }), false);
  });

  it('bloquea si no hay permiso de acceso', () => {
    assert.equal(puede({ ...base, puedeAcceder: false }), false);
  });

  it('bloquea si hay operaciones pendientes de sincronizar', () => {
    assert.equal(puede({ ...base, pendingCount: 2 }), false);
  });

  it('bloquea si no ha pasado el umbral de tiempo', () => {
    assert.equal(puede({ ...base, now: 1000 + 60000 }), false);
  });

  it('permite si el umbral se ha superado exactamente', () => {
    assert.equal(puede({ ...base, now: 1000 + 120000 }), true);
  });

  it('usa 300000 ms como umbral por defecto (límites de GAS)', () => {
    const o = { ...base, threshold: undefined };
    delete o.threshold;
    o.now = 1000 + 299999;
    assert.equal(puede(o), false);
    o.now = 1000 + 300000;
    assert.equal(puede(o), true);
  });
});

describe('_byId: sigue encontrando tras merge canónico', () => {
  it('encuentra por id tras Object.assign en memoria', () => {
    const list = [{ id: 'ani_1', nombre: 'Luna', referencia: '' }];
    const item = Dashboard._byId(list, 'ani_1');
    Object.assign(item, { referencia: '18152', nombre: 'Luna II' });
    assert.equal(Dashboard._byId(list, 'ani_1').referencia, '18152');
    assert.equal(Dashboard._byId(list, 'ani_1').nombre, 'Luna II');
  });
});

describe('saveAnimal: rollback en fallo (optimista)', () => {
  it('revierte la memoria si createAnimal falla', async () => {
    const previos = { api: global.API, animales: Dashboard.animales, guardando: Dashboard._guardando, grupo: Dashboard._resolveGrupoId, cerrar: Dashboard.closeFormModal, render: Dashboard.renderAnimales, snack: Dashboard.showSnackbar, snackErr: Dashboard._snackErr, doc: global.document };
    const valores = { 'an-nombre': 'Luna', 'an-especie': 'perro', 'an-sexo': 'hembra', 'an-estado': 'disponible' };
    global.document = {
      getElementById: (id) => ({
        value: Object.prototype.hasOwnProperty.call(valores, id) ? valores[id] : '',
        checked: false,
        files: []
      })
    };
    global.API = { createAnimal: async () => { throw new Error('boom'); } };
    Dashboard.animales = [];
    Dashboard._guardando = () => () => {};
    Dashboard._resolveGrupoId = () => '';
    Dashboard.closeFormModal = () => {};
    Dashboard.renderAnimales = () => {};
    Dashboard.showSnackbar = () => {};
    Dashboard._snackErr = () => {};
    try {
      await Dashboard.saveAnimal({ preventDefault() {}, target: {} }, false, '');
      assert.equal(Dashboard.animales.length, 0);
    } finally {
      global.API = previos.api;
      Dashboard.animales = previos.animales;
      Dashboard._guardando = previos.guardando;
      Dashboard._resolveGrupoId = previos.grupo;
      Dashboard.closeFormModal = previos.cerrar;
      Dashboard.renderAnimales = previos.render;
      Dashboard.showSnackbar = previos.snack;
      Dashboard._snackErr = previos.snackErr;
      if (previos.doc === undefined) delete global.document; else global.document = previos.doc;
    }
  });

  it('revierte los campos si updateAnimal falla', async () => {
    const previos = { api: global.API, animales: Dashboard.animales, guardando: Dashboard._guardando, grupo: Dashboard._resolveGrupoId, cerrar: Dashboard.closeFormModal, render: Dashboard.renderAnimales, snack: Dashboard.showSnackbar, snackErr: Dashboard._snackErr, view: Dashboard.viewAnimal, doc: global.document };
    const valores = { 'an-nombre': 'Cambiado', 'an-especie': 'perro', 'an-sexo': 'hembra', 'an-estado': 'disponible', 'an-referencia': '999' };
    global.document = {
      getElementById: (id) => ({
        value: Object.prototype.hasOwnProperty.call(valores, id) ? valores[id] : '',
        checked: false,
        files: []
      })
    };
    global.API = { updateAnimal: async () => { throw new Error('boom'); } };
    Dashboard.animales = [{ id: 'ani_1', nombre: 'Luna', referencia: '123', especie: 'perro', sexo: 'hembra', estado: 'disponible' }];
    Dashboard._guardando = () => () => {};
    Dashboard._resolveGrupoId = () => '';
    Dashboard.closeFormModal = () => {};
    Dashboard.renderAnimales = () => {};
    Dashboard.showSnackbar = () => {};
    Dashboard._snackErr = () => {};
    Dashboard.viewAnimal = () => {};
    try {
      await Dashboard.saveAnimal({ preventDefault() {}, target: {} }, true, 'ani_1');
      assert.equal(Dashboard.animales[0].nombre, 'Luna');
      assert.equal(Dashboard.animales[0].referencia, '123');
    } finally {
      global.API = previos.api;
      Dashboard.animales = previos.animales;
      Dashboard._guardando = previos.guardando;
      Dashboard._resolveGrupoId = previos.grupo;
      Dashboard.closeFormModal = previos.cerrar;
      Dashboard.renderAnimales = previos.render;
      Dashboard.showSnackbar = previos.snack;
      Dashboard._snackErr = previos.snackErr;
      Dashboard.viewAnimal = previos.view;
      if (previos.doc === undefined) delete global.document; else global.document = previos.doc;
    }
  });
});

describe('_loadList: delta sync animales', () => {
  it('no aplica la lista cuando el backend dice unchanged', async () => {
    const prev = {
      animales: Dashboard.animales,
      cached: Dashboard._cached,
      loaded: Dashboard._loaded,
      loading: Dashboard._loading,
      aplicar: Dashboard._aplicarLista,
      version: Dashboard._animalesVersion
    };
    Dashboard.animales = [{ id: '1', nombre: 'Luna' }];
    Dashboard._cached = { animales: true };
    Dashboard._loaded = { animales: true };
    Dashboard._loading = {};
    Dashboard._aplicarCalled = undefined;
    Dashboard._aplicarLista = () => { Dashboard._aplicarCalled = true; return []; };
    Dashboard._animalesVersion = 'v1';
    const apiFn = async () => ({ data: [], version: 'v1', unchanged: true });
    const out = await Dashboard._loadList('animales', apiFn, 'delta');
    try {
      assert.equal(Dashboard._aplicarCalled, undefined);
      assert.deepEqual(out, [{ id: '1', nombre: 'Luna' }]);
    } finally {
      Dashboard.animales = prev.animales;
      Dashboard._cached = prev.cached;
      Dashboard._loaded = prev.loaded;
      Dashboard._loading = prev.loading;
      Dashboard._aplicarLista = prev.aplicar;
      Dashboard._animalesVersion = prev.version;
      delete Dashboard._aplicarCalled;
    }
  });

  it('aplica la lista cuando hay cambios', async () => {
    const prev = {
      animales: Dashboard.animales,
      cached: Dashboard._cached,
      loaded: Dashboard._loaded,
      loading: Dashboard._loading,
      aplicar: Dashboard._aplicarLista,
      version: Dashboard._animalesVersion
    };
    Dashboard.animales = [{ id: '1', nombre: 'Luna' }];
    Dashboard._cached = { animales: true };
    Dashboard._loaded = { animales: true };
    Dashboard._loading = {};
    Dashboard._aplicarCalled = undefined;
    Dashboard._aplicarLista = (key, data) => { Dashboard._aplicarCalled = true; return data; };
    Dashboard._animalesVersion = 'v1';
    const apiFn = async () => ({ data: [{ id: '2', nombre: 'Sol' }], version: 'v2', unchanged: false });
    const out = await Dashboard._loadList('animales', apiFn, 'delta');
    try {
      assert.equal(Dashboard._aplicarCalled, true);
      assert.deepEqual(out, [{ id: '2', nombre: 'Sol' }]);
      assert.equal(Dashboard._animalesVersion, 'v2');
    } finally {
      Dashboard.animales = prev.animales;
      Dashboard._cached = prev.cached;
      Dashboard._loaded = prev.loaded;
      Dashboard._loading = prev.loading;
      Dashboard._aplicarLista = prev.aplicar;
      Dashboard._animalesVersion = prev.version;
      delete Dashboard._aplicarCalled;
    }
  });
});

describe('_intervaloSync: polling adaptativo', () => {
  const conEstado = (fn) => {
    const prev = {
      ultima: Dashboard._ultimaActividad,
      rapido: Dashboard._syncRapidoHasta,
      modal: Dashboard._modalVisible,
      doc: global.document
    };
    try { return fn(); }
    finally {
      Dashboard._ultimaActividad = prev.ultima;
      Dashboard._syncRapidoHasta = prev.rapido;
      Dashboard._modalVisible = prev.modal;
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
    }
  };

  it('10 s de base con actividad reciente', () => conEstado(() => {
    Dashboard._ultimaActividad = 1000;
    Dashboard._syncRapidoHasta = 0;
    assert.equal(Dashboard._intervaloSync(1000 + 119999), 10000);
  }));

  it('5 s durante 30 s tras un cambio', () => conEstado(() => {
    Dashboard._ultimaActividad = 1000;
    Dashboard._syncRapidoHasta = 1000 + 30000;
    assert.equal(Dashboard._intervaloSync(1000 + 29999), 5000);
    assert.equal(Dashboard._intervaloSync(1000 + 30000), 10000);
  }));

  it('30 s de dos a diez minutos sin actividad', () => conEstado(() => {
    Dashboard._ultimaActividad = 1000;
    Dashboard._syncRapidoHasta = 0;
    assert.equal(Dashboard._intervaloSync(1000 + 120000), 30000);
    assert.equal(Dashboard._intervaloSync(1000 + 599999), 30000);
  }));

  it('60 s tras diez minutos sin actividad', () => conEstado(() => {
    Dashboard._ultimaActividad = 1000;
    Dashboard._syncRapidoHasta = 0;
    assert.equal(Dashboard._intervaloSync(1000 + 600000), 60000);
  }));

  it('60 s sin foco, aunque haya un cambio reciente', () => conEstado(() => {
    Dashboard._ultimaActividad = 1000;
    Dashboard._syncRapidoHasta = 1000 + 30000;
    global.document = { hasFocus: () => false };
    assert.equal(Dashboard._intervaloSync(1000 + 1), 60000);
  }));

  it('60 s con un modal abierto, aunque haya un cambio reciente', () => conEstado(() => {
    Dashboard._ultimaActividad = 1000;
    Dashboard._syncRapidoHasta = 1000 + 30000;
    Dashboard._modalVisible = () => true;
    assert.equal(Dashboard._intervaloSync(1000 + 1), 60000);
  }));

  it('un guardado propio abre la ventana rápida de 30 s', () => conEstado(() => {
    const prev = {
      guardado: Dashboard._guardadoPropio,
      pend: Dashboard._cambiosPendientes
    };
    try {
      Dashboard._syncRapidoHasta = 0;
      Dashboard._marcarGuardadoPropio({ animales: 'a2' });
      assert.equal(Dashboard._guardadoPropio.versiones.animales, 'a2');
      assert.ok(Dashboard._syncRapidoHasta > Date.now());
      assert.equal(Dashboard._intervaloSync(Date.now() + 1), 5000);
    } finally {
      Dashboard._guardadoPropio = prev.guardado;
      Dashboard._cambiosPendientes = prev.pend;
    }
  }));
});

describe('_initSync: sync inmediato al volver', () => {
  it('sincroniza al mostrar la pestaña y al recuperar el foco', () => {
    const prev = {
      win: global.window,
      doc: global.document,
      iniciado: Dashboard._syncIniciado,
      programar: Dashboard._programarSync,
      parar: Dashboard._pararSync,
      ahora: Dashboard._syncAhora,
      ultima: Dashboard._ultimaActividad
    };
    const oyentes = {};
    let llamadas = 0;
    global.window = { addEventListener: (evt, fn) => { oyentes['win:' + evt] = fn; } };
    global.document = {
      visibilityState: 'hidden',
      addEventListener: (evt, fn) => { oyentes['doc:' + evt] = fn; }
    };
    Dashboard._syncIniciado = false;
    Dashboard._programarSync = () => {};
    Dashboard._pararSync = () => {};
    Dashboard._syncAhora = () => { llamadas++; };
    try {
      Dashboard._initSync();
      global.document.visibilityState = 'visible';
      oyentes['doc:visibilitychange']();
      assert.equal(llamadas, 1);
      oyentes['win:focus']();
      assert.equal(llamadas, 2);
    } finally {
      if (prev.win === undefined) delete global.window; else global.window = prev.win;
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
      Dashboard._syncIniciado = prev.iniciado;
      Dashboard._programarSync = prev.programar;
      Dashboard._pararSync = prev.parar;
      Dashboard._syncAhora = prev.ahora;
      Dashboard._ultimaActividad = prev.ultima;
    }
  });
});

describe('cierre de editor: sync inmediato', () => {
  it('closeFormModal comprueba cambios aunque el poll no los haya visto', async () => {
    const prev = {
      doc: global.document,
      iniciado: Dashboard._syncIniciado,
      ahora: Dashboard._syncAhora,
      pend: Dashboard._cambiosPendientes,
      stack: Dashboard._modalStack,
      locks: Dashboard._modalLocks,
      focus: Dashboard._modalFocusReturn
    };
    let llamadas = 0;
    global.document = {
      body: { classList: { toggle: () => {} } },
      getElementById: (id) => (id === 'form-modal' ? { style: { display: 'flex' } } : null)
    };
    Dashboard._syncIniciado = true;
    Dashboard._syncAhora = () => { llamadas++; };
    Dashboard._cambiosPendientes = {};
    try {
      Dashboard.closeFormModal();
      await new Promise((resolve) => setTimeout(resolve, 10));
      assert.equal(llamadas, 1);
    } finally {
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
      Dashboard._syncIniciado = prev.iniciado;
      Dashboard._syncAhora = prev.ahora;
      Dashboard._cambiosPendientes = prev.pend;
      Dashboard._modalStack = prev.stack;
      Dashboard._modalLocks = prev.locks;
      Dashboard._modalFocusReturn = prev.focus;
    }
  });
});

describe('_vistaRefresco: solo la página visible', () => {
  it('animales usa su propia lista y conserva el delta', () => {
    const vista = Dashboard._vistaRefresco('animales');
    assert.deepEqual(vista.keys, ['animales']);
    assert.deepEqual(vista.versions, ['animales', 'notas']);
    assert.equal(typeof vista.preparar, 'function');
    assert.equal(typeof vista.render, 'function');
  });

  it('familias, adopciones y acogidas tienen su lista y sus dominios', () => {
    assert.deepEqual(Dashboard._vistaRefresco('acogidas-familias').keys, ['familias']);
    assert.deepEqual(Dashboard._vistaRefresco('acogidas-familias').versions, ['familias']);
    const adop = Dashboard._vistaRefresco('adopciones-activas');
    assert.ok(adop.keys.includes('adopciones'));
    assert.ok(adop.versions.includes('adopciones'));
    assert.ok(adop.versions.includes('contratos'));
    const acog = Dashboard._vistaRefresco('acogidas-activas');
    assert.ok(acog.keys.includes('acogidas'));
    assert.ok(acog.keys.includes('familias'));
    assert.ok(acog.versions.includes('acogidas'));
  });

  it('el home incluye todo lo que recarga y excluye lo que no', () => {
    const vista = Dashboard._vistaRefresco('dashboard');
    assert.deepEqual(vista.keys, []);
    assert.deepEqual(vista.versions, [
      'encuestas', 'animales', 'familias', 'adopciones', 'seguimientos',
      'contratos', 'acogidas', 'socios', 'voluntarios', 'blacklist',
      'donaciones', 'gastos', 'apadrinamientos', 'inventario', 'actividad',
      'recordatorios'
    ]);
    assert.equal(vista.versions.includes('actividad'), true);
    assert.equal(vista.versions.includes('seguimientos'), true);
    assert.equal(vista.versions.includes('blacklist'), true);
    assert.equal(vista.versions.includes('contenido'), false);
    assert.equal(vista.versions.includes('notas'), false);
  });

  it('socios y encuestas ya se refrescan; redes y rutas desconocidas no', () => {
    assert.deepEqual(Dashboard._vistaRefresco('socios').keys, ['socios']);
    assert.ok(Dashboard._vistaRefresco('encuestas').versions.includes('encuestas'));
    assert.equal(Dashboard._vistaRefresco('redes'), null);
    assert.deepEqual(Dashboard._vistaRefresco('web').versions, ['contenido']);
    assert.deepEqual(Dashboard._vistaRefresco('web-publicaciones').versions, ['contenido']);
    assert.equal(Dashboard._vistaRefresco('ruta-inventada'), null);
  });
});

describe('_refrescarListaVisible: solo la vista activa', () => {
  const conEntorno = async (querySelector, fn, modales) => {
    const prev = {
      app: global.App,
      doc: global.document,
      lista: Dashboard._listaVisible,
      puede: Dashboard.puedeAccederPagina,
      fns: Dashboard._apiFnsListas,
      load: Dashboard._loadList,
      render: Dashboard.renderAnimales,
      pendientes: Dashboard._pendingLocalIds
    };
    const llamadas = [];
    global.App = { currentPage: 'animales' };
    global.document = {
      visibilityState: 'visible',
      querySelector,
      ...(modales ? { querySelectorAll: () => modales } : {}),
      getElementById: (id) => ({ id })
    };
    Dashboard._listaVisible = () => true;
    Dashboard.puedeAccederPagina = () => true;
    Dashboard._pendingLocalIds = () => new Set();
    Dashboard._apiFnsListas = () => ({ animales: async () => ({}) });
    Dashboard._loadList = async (key, apiFn, force) => { llamadas.push([key, force]); return []; };
    Dashboard.renderAnimales = () => { llamadas.push(['render']); };
    try {
      return await fn(llamadas);
    } finally {
      if (prev.app === undefined) delete global.App; else global.App = prev.app;
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
      Dashboard._listaVisible = prev.lista;
      Dashboard.puedeAccederPagina = prev.puede;
      Dashboard._apiFnsListas = prev.fns;
      Dashboard._loadList = prev.load;
      Dashboard.renderAnimales = prev.render;
      Dashboard._pendingLocalIds = prev.pendientes;
    }
  };

  it('animales recarga con delta y repinta', async () => {
    await conEntorno(() => null, async (llamadas) => {
      const ok = await Dashboard._refrescarListaVisible();
      assert.equal(ok, true);
      assert.deepEqual(llamadas[0], ['animales', 'delta']);
      assert.deepEqual(llamadas[1], ['render']);
    });
  });

  it('con un modal abierto no toca la pantalla y deja la versión pendiente', async () => {
    await conEntorno((sel) => (sel === '.modal-overlay.active' ? {} : null), async (llamadas) => {
      const ok = await Dashboard._refrescarListaVisible();
      assert.equal(ok, false);
      assert.deepEqual(llamadas, []);
    });
  });

  it('detecta el modal real abierto con display:flex y no repinta', async () => {
    // Los modales del panel (`#form-modal`, etc.) se abren con style.display
    // = 'flex', no con la clase `.active`: este es el caso real.
    const modal = { style: { display: 'flex' }, hidden: false, offsetWidth: 320, offsetHeight: 200 };
    await conEntorno(() => null, async (llamadas) => {
      assert.equal(Dashboard._modalVisible(), true);
      const ok = await Dashboard._refrescarListaVisible();
      assert.equal(ok, false);
      assert.deepEqual(llamadas, []);
    }, [modal]);
  });
});

describe('_syncAhora: dashboard, dominios y modal', () => {
  const VERSIONES = {
    encuestas: 'e1', animales: 'a1', familias: 'f1', adopciones: 'd1',
    seguimientos: 's1', contratos: 'c1', acogidas: 'ac1', socios: 'so1',
    voluntarios: 'v1', donaciones: 'do1', gastos: 'g1', apadrinamientos: 'ap1',
    inventario: 'i1', blacklist: 'b1', recordatorios: 'r1',
    contenido: 'w1', actividad: 'act1'
  };

  const conSync = async (querySelector, respuesta, fn, versionesIniciales) => {
    const prev = {
      auth: global.Auth,
      api: global.API,
      app: global.App,
      doc: global.document,
      programar: Dashboard._programarSync,
      lista: Dashboard._listaVisible,
      puede: Dashboard.puedeAccederPagina,
      consumir: Dashboard._consumirArranque,
      home: Dashboard._refreshHome,
      paint: Dashboard._paintHome,
      inFlight: Dashboard._syncInFlight,
      refreshing: Dashboard._refreshing,
      timer: Dashboard._syncTimer,
      rapido: Dashboard._syncRapidoHasta,
      version: Dashboard._syncVersion,
      versiones: Dashboard._syncVersions,
      guardado: Dashboard._guardadoPropio,
      falloActivo: Dashboard._syncFalloActivo
    };
    const llamadas = [];
    let delay;
    global.Auth = { currentUser: { email: 'prueba@ejemplo.com' } };
    global.API = { getSync: async () => respuesta || { unchanged: false, version: 'v2', versions: { ...VERSIONES, animales: 'a2' } } };
    global.App = { currentPage: 'dashboard' };
    global.document = {
      visibilityState: 'visible',
      querySelector,
      getElementById: (id) => ({ id })
    };
    Dashboard._programarSync = (d) => { delay = d; };
    Dashboard._listaVisible = () => true;
    Dashboard.puedeAccederPagina = () => true;
    Dashboard._consumirArranque = () => {};
    Dashboard._refreshHome = async (force) => { llamadas.push(['home', force]); };
    Dashboard._paintHome = (el) => { llamadas.push(['paint', el.id]); };
    Dashboard._syncInFlight = false;
    Dashboard._refreshing = false;
    Dashboard._syncTimer = null;
    Dashboard._syncRapidoHasta = 0;
    Dashboard._syncVersion = 'v1';
    Dashboard._syncVersions = versionesIniciales === undefined ? { ...VERSIONES } : versionesIniciales;
    Dashboard._syncFalloActivo = false;
    try {
      return await fn({ llamadas, getDelay: () => delay });
    } finally {
      if (prev.auth === undefined) delete global.Auth; else global.Auth = prev.auth;
      if (prev.api === undefined) delete global.API; else global.API = prev.api;
      if (prev.app === undefined) delete global.App; else global.App = prev.app;
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
      Dashboard._programarSync = prev.programar;
      Dashboard._listaVisible = prev.lista;
      Dashboard.puedeAccederPagina = prev.puede;
      Dashboard._consumirArranque = prev.consumir;
      Dashboard._refreshHome = prev.home;
      Dashboard._paintHome = prev.paint;
      Dashboard._syncInFlight = prev.inFlight;
      Dashboard._refreshing = prev.refreshing;
      Dashboard._syncTimer = prev.timer;
      Dashboard._syncRapidoHasta = prev.rapido;
      Dashboard._syncVersion = prev.version;
      Dashboard._syncVersions = prev.versiones;
      Dashboard._guardadoPropio = prev.guardado;
      Dashboard._syncFalloActivo = prev.falloActivo;
    }
  };

  it('refresca el dashboard cuando cambia un dominio suyo', async () => {
    await conSync(() => null, undefined, async ({ llamadas, getDelay }) => {
      await Dashboard._syncAhora();
      assert.deepEqual(llamadas, [['home', true], ['paint', 'page-dashboard']]);
      assert.equal(Dashboard._syncVersion, 'v2');
      assert.equal(Dashboard._syncVersions.animales, 'a2');
      assert.equal(getDelay(), undefined);
      assert.ok(Dashboard._syncRapidoHasta > Date.now());
    });
  });

  it('refresca el dashboard si solo cambia actividad', async () => {
    await conSync(() => null, {
      unchanged: false, version: 'v2', versions: { ...VERSIONES, actividad: 'act2' }
    }, async ({ llamadas }) => {
      await Dashboard._syncAhora();
      assert.deepEqual(llamadas, [['home', true], ['paint', 'page-dashboard']]);
      assert.equal(Dashboard._syncVersion, 'v2');
      assert.equal(Dashboard._syncVersions.actividad, 'act2');
    });
  });

  it('refresca el dashboard si cambian seguimientos o blacklist', async () => {
    await conSync(() => null, {
      unchanged: false, version: 'v2', versions: { ...VERSIONES, seguimientos: 's2' }
    }, async ({ llamadas }) => {
      await Dashboard._syncAhora();
      assert.deepEqual(llamadas, [['home', true], ['paint', 'page-dashboard']]);
    });
    await conSync(() => null, {
      unchanged: false, version: 'v3', versions: { ...VERSIONES, blacklist: 'b2' }
    }, async ({ llamadas }) => {
      await Dashboard._syncAhora();
      assert.deepEqual(llamadas, [['home', true], ['paint', 'page-dashboard']]);
    });
  });

  it('no refresca el dashboard si solo cambia contenido', async () => {
    await conSync(() => null, {
      unchanged: false, version: 'v2', versions: { ...VERSIONES, contenido: 'w2' }
    }, async ({ llamadas }) => {
      await Dashboard._syncAhora();
      assert.deepEqual(llamadas, []);
      assert.equal(Dashboard._syncVersion, 'v2');
      assert.equal(Dashboard._syncVersions.contenido, 'w2');
      assert.equal(Dashboard._syncVersions.animales, 'a1');
    });
  });

  it('con un modal abierto no refresca el dashboard ni confirma las versiones', async () => {
    await conSync((sel) => (sel === '.modal-overlay.active' ? {} : null), undefined, async ({ llamadas }) => {
      await Dashboard._syncAhora();
      assert.deepEqual(llamadas, []);
      assert.equal(Dashboard._syncVersion, 'v1');
      assert.equal(Dashboard._syncVersions.animales, 'a1');
    });
  });

  it('con backend antiguo sin mapa vuelve al refresco completo', async () => {
    await conSync(() => null, { unchanged: false, version: 'v2' }, async ({ llamadas }) => {
      await Dashboard._syncAhora();
      assert.deepEqual(llamadas, [['home', true], ['paint', 'page-dashboard']]);
      assert.equal(Dashboard._syncVersion, 'v2');
    });
  });

  it('un cambio ajeno en el mismo dominio no se silencia por el guardado propio', async () => {
    await conSync(() => null, {
      unchanged: false, version: 'v3', versions: { ...VERSIONES, animales: 'a3' }
    }, async ({ llamadas }) => {
      Dashboard._guardadoPropio = { versiones: { animales: 'a2' }, hasta: Date.now() + 30000 };
      await Dashboard._syncAhora();
      assert.deepEqual(llamadas, [['home', true], ['paint', 'page-dashboard']]);
    });

    await conSync(() => null, {
      unchanged: false, version: 'v2', versions: { ...VERSIONES, animales: 'a2' }
    }, async ({ llamadas }) => {
      Dashboard._guardadoPropio = { versiones: { animales: 'a2' }, hasta: Date.now() + 30000 };
      await Dashboard._syncAhora();
      assert.deepEqual(llamadas, []);
    });
  });

  it('el primer sync siembra el mapa sin refrescar', async () => {
    await conSync(() => null, { unchanged: true, version: 'v2', versions: { ...VERSIONES } }, async ({ llamadas }) => {
      await Dashboard._syncAhora();
      assert.deepEqual(llamadas, []);
      assert.equal(Dashboard._syncVersion, 'v2');
      assert.equal(Dashboard._syncVersions.animales, 'a1');
    }, null);
  });
});

describe('_syncAhora: backoff ante fallo', () => {
  it('reintenta a los 60 s si el poll falla', async () => {
    const prev = {
      auth: global.Auth,
      api: global.API,
      doc: global.document,
      programar: Dashboard._programarSync,
      inFlight: Dashboard._syncInFlight,
      refreshing: Dashboard._refreshing,
      timer: Dashboard._syncTimer,
      falloActivo: Dashboard._syncFalloActivo,
      warn: console.warn
    };
    let delay;
    global.Auth = { currentUser: { email: 'prueba@ejemplo.com' } };
    global.API = { getSync: async () => { throw new Error('404'); } };
    global.document = { visibilityState: 'visible' };
    Dashboard._programarSync = (d) => { delay = d; };
    Dashboard._syncInFlight = false;
    Dashboard._refreshing = false;
    Dashboard._syncTimer = null;
    Dashboard._syncFalloActivo = false;
    console.warn = () => {};
    try {
      await Dashboard._syncAhora();
      assert.equal(delay, 60000);
      assert.equal(Dashboard._syncInFlight, false);
    } finally {
      if (prev.auth === undefined) delete global.Auth; else global.Auth = prev.auth;
      if (prev.api === undefined) delete global.API; else global.API = prev.api;
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
      Dashboard._programarSync = prev.programar;
      Dashboard._syncInFlight = prev.inFlight;
      Dashboard._refreshing = prev.refreshing;
      Dashboard._syncTimer = prev.timer;
      Dashboard._syncFalloActivo = prev.falloActivo;
      console.warn = prev.warn;
    }
  });

  it('un fallo seguido solo avisa una vez y se rearma al recuperar', async () => {
    const prev = {
      auth: global.Auth,
      api: global.API,
      doc: global.document,
      programar: Dashboard._programarSync,
      inFlight: Dashboard._syncInFlight,
      refreshing: Dashboard._refreshing,
      timer: Dashboard._syncTimer,
      falloActivo: Dashboard._syncFalloActivo,
      warn: console.warn
    };
    let avisos = 0;
    let falla = true;
    global.Auth = { currentUser: { email: 'prueba@ejemplo.com' } };
    global.API = { getSync: async () => { if (falla) throw new Error('timeout'); return { unchanged: true, version: 'v1' }; } };
    global.document = { visibilityState: 'visible' };
    Dashboard._programarSync = () => {};
    Dashboard._syncInFlight = false;
    Dashboard._refreshing = false;
    Dashboard._syncTimer = null;
    Dashboard._syncFalloActivo = false;
    console.warn = () => { avisos++; };
    try {
      await Dashboard._syncAhora();
      await Dashboard._syncAhora();
      assert.equal(avisos, 1);
      falla = false;
      await Dashboard._syncAhora();
      assert.equal(Dashboard._syncFalloActivo, false);
      falla = true;
      await Dashboard._syncAhora();
      assert.equal(avisos, 2);
    } finally {
      if (prev.auth === undefined) delete global.Auth; else global.Auth = prev.auth;
      if (prev.api === undefined) delete global.API; else global.API = prev.api;
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
      Dashboard._programarSync = prev.programar;
      Dashboard._syncInFlight = prev.inFlight;
      Dashboard._refreshing = prev.refreshing;
      Dashboard._syncTimer = prev.timer;
      Dashboard._syncFalloActivo = prev.falloActivo;
      console.warn = prev.warn;
    }
  });
});
