/**
 * Deep-links a ficha (`#ruta?id=...`): el router separa ruta e id y la
 * pantalla abre la ficha correspondiente cuando su lista ya está cargada.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const Dashboard = require('../src/js/dashboard.js');

const RAIZ = path.join(__dirname, '..');

function cargarApp() {
  const codigo = fs.readFileSync(path.join(RAIZ, 'src/js/app.js'), 'utf8');
  const sandbox = {
    document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null },
    location: { hash: '' },
    console,
    URLSearchParams,
    setTimeout,
    clearTimeout
  };
  vm.createContext(sandbox);
  vm.runInContext(codigo + '\n;globalThis.__App = App;', sandbox);
  return sandbox;
}

describe('Router · deep-links #ruta?id=...', () => {
  it('separa la ruta del id y tolera URL sin query', () => {
    const sandbox = cargarApp();
    const App = sandbox.__App;
    const parse = (h) => {
      const r = App._parseHash(h);
      return { page: r.page, id: r.id };
    };
    assert.deepEqual(parse('#animales?id=a1'), { page: 'animales', id: 'a1' });
    assert.deepEqual(parse('encuestas-gatos?id=r1&x=2'), { page: 'encuestas-gatos', id: 'r1' });
    assert.deepEqual(parse('#socios-solicitudes'), { page: 'socios-solicitudes', id: '' });
    assert.deepEqual(parse(''), { page: 'dashboard', id: '' });
    assert.deepEqual(parse('#animales?id='), { page: 'animales', id: '' });
  });

  it('sin sesión conserva el destino completo, con id incluido', () => {
    const sandbox = cargarApp();
    const App = sandbox.__App;
    sandbox.location.hash = '#animales?id=a1';
    App.onHashChange();
    assert.equal(App._hashPendiente, 'animales?id=a1');
  });

  it('navegar a un deep-link carga la ruta y pasa el id a loadPage', async () => {
    const sandbox = cargarApp();
    const App = sandbox.__App;
    const llamadas = [];
    const clases = new Set();
    const target = {
      classList: { add: (c) => clases.add(c), remove: (c) => clases.delete(c) }
    };
    sandbox.document = {
      title: '',
      addEventListener() {},
      getElementById: (id) => (id === 'page-animales' ? target : null),
      querySelector: () => null,
      querySelectorAll: () => []
    };
    sandbox.Dashboard = {
      _profileResolved: true,
      puedeAccederPagina: () => true,
      loadPage: (page, opts) => { llamadas.push([page, opts]); }
    };
    await App.navigateTo('animales?id=a1');
    assert.equal(App.currentPage, 'animales');
    assert.deepEqual(llamadas.map(([p, o]) => [p, o && o.id]), [['animales', 'a1']]);
    assert.ok(clases.has('active'));
    assert.equal(sandbox.document.title, 'Animales - Grupo Nebak');
  });

  it('un destino pendiente actualiza la URL y navega una sola vez', async () => {
    const sandbox = cargarApp();
    const App = sandbox.__App;
    const llamadas = [];
    let reemplazos = 0;
    sandbox.document = {
      getElementById: () => ({ classList: { remove() {}, add() {} } })
    };
    sandbox.location = { hash: '#dashboard' };
    sandbox.history = {
      replaceState: (s, t, url) => { reemplazos += 1; sandbox.location.hash = url; }
    };
    sandbox.Auth = { currentUser: { uid: 'u1' } };
    sandbox.Dashboard = {
      setUser: () => false,
      init: async () => {},
      navigateTo: null
    };
    App.navigateTo = async (h) => { llamadas.push(h); };
    App._hashPendiente = 'animales?id=a1';
    await App.showDashboard();
    assert.equal(reemplazos, 1);
    assert.equal(sandbox.location.hash, '#animales?id=a1');
    assert.deepEqual(llamadas, ['animales?id=a1']);
  });
});

describe('Dashboard · abrir ficha desde deep-link', () => {
  function base(responses) {
    const d = Object.create(Dashboard);
    d.responses = responses || {};
    const llamadas = [];
    ['viewDetail', 'viewAnimal', 'viewFosterFamily', 'viewAcogida', 'viewAdopcion', 'viewSocio', 'viewVoluntario', 'viewVoluntarioEvento', 'viewVoluntarioSolicitud']
      .forEach((n) => { d[n] = async (...a) => { llamadas.push([n, ...a]); }; });
    d._llamadas = llamadas;
    return d;
  }

  it('abre encuestas, animales, familias, casos de acogida y adopción, socios y voluntariado', async () => {
    const casos = [
      ['encuestas-perros', 'r1', ['viewDetail', 'pre-adopcion-perros', 'r1']],
      ['encuestas-gatos', 'r2', ['viewDetail', 'pre-adopcion-gatos', 'r2']],
      ['encuestas-acogida', 'r3', ['viewDetail', 'pre-acogida', 'r3']],
      ['animales', 'a1', ['viewAnimal', 'a1']],
      ['acogidas-familias', 'f1', ['viewFosterFamily', 'f1']],
      ['acogidas-historicas', 'c1', ['viewAcogida', 'c1', { page: 'acogidas-historicas' }]],
      ['adopciones-anuladas', 'p1', ['viewAdopcion', 'p1', { page: 'adopciones-anuladas' }]],
      ['socios-solicitudes', 's1', ['viewSocio', 's1']],
      ['voluntarios-activos', 'v1', ['viewVoluntario', 'v1']],
      ['voluntarios-eventos', 'e1', ['viewVoluntarioEvento', 'e1']]
    ];
    for (const [page, id, esperado] of casos) {
      const d = base();
      const ok = await d.abrirDeepLink(page, id);
      assert.equal(ok, true, page);
      assert.deepEqual(d._llamadas, [esperado], page);
    }
  });

  it('en Históricos busca la encuesta que contiene la respuesta', async () => {
    const d = base({
      'pre-adopcion-perros': [{ id: 'r1' }],
      'pre-adopcion-gatos': [{ id: 'r2' }],
      'pre-acogida': []
    });
    const ok = await d.abrirDeepLink('encuestas-descartadas', 'r2');
    assert.equal(ok, true);
    assert.deepEqual(d._llamadas, [['viewDetail', 'pre-adopcion-gatos', 'r2', { pageId: 'encuestas-descartadas' }]]);
    assert.equal(await d.abrirDeepLink('encuestas-descartadas', 'no-existe'), false);
  });

  it('en Solicitudes de voluntariado distingue respuesta del formulario y ficha manual', async () => {
    const conRespuesta = base({ 'voluntariado-solicitud': [{ id: 'r1' }] });
    assert.equal(await conRespuesta.abrirDeepLink('voluntarios-solicitudes', 'r1'), true);
    assert.deepEqual(conRespuesta._llamadas, [['viewVoluntarioSolicitud', 'r1']]);
    const manual = base({ 'voluntariado-solicitud': [] });
    assert.equal(await manual.abrirDeepLink('voluntarios-solicitudes', 'v1'), true);
    assert.deepEqual(manual._llamadas, [['viewVoluntario', 'v1']]);
  });

  it('ignora rutas o ids vacíos sin lanzar', async () => {
    const d = base();
    assert.equal(await d.abrirDeepLink('dashboard', 'x'), false);
    assert.equal(await d.abrirDeepLink('animales', ''), false);
    assert.deepEqual(d._llamadas, []);
  });

  it('_hideDetail limpia el ?id= del hash al volver al listado', () => {
    const d = Object.create(Dashboard);
    let reemplazo = null;
    const prev = { location: global.location, history: global.history, document: global.document };
    const listEl = {
      classList: { contains: () => true, remove() {} }
    };
    const detailEl = {
      classList: { contains: () => false, remove() {} },
      dataset: { detailKey: 'animal:a1' }
    };
    const page = { querySelector: (sel) => (sel === '.page-list-container' ? listEl : detailEl) };
    global.location = { hash: '#animales?id=a1' };
    global.history = { replaceState: (s, t, url) => { reemplazo = url; global.location.hash = url; } };
    global.document = { getElementById: (id) => (id === 'page-animales' ? page : null) };
    d._withViewTransition = (fn) => fn();
    d._refrescarListaAlVolver = () => {};
    try {
      d._hideDetail('animales');
      assert.equal(reemplazo, '#animales');
      assert.equal(global.location.hash, '#animales');
    } finally {
      if (prev.location === undefined) delete global.location; else global.location = prev.location;
      if (prev.history === undefined) delete global.history; else global.history = prev.history;
      if (prev.document === undefined) delete global.document; else global.document = prev.document;
    }
  });

  it('loadPage abre la ficha después de pintar la lista', async () => {
    const d = Object.create(Dashboard);
    const el = {
      innerHTML: '',
      attrs: {},
      setAttribute(k, v) { this.attrs[k] = v; },
      removeAttribute(k) { delete this.attrs[k]; }
    };
    let renderizado = false;
    let abierto = null;
    d.renderAnimales = async () => { renderizado = true; };
    d.closeFormModal = () => {};
    d.puedeAccederPagina = () => true;
    d._profileResolved = true;
    d._pageSkeleton = () => '<div class="sk"></div>';
    d.injectIcons = () => {};
    d._marcarActualizado = () => {};
    d._consumirArranque = () => {};
    d.aplicarPermisosUI = () => {};
    d.abrirDeepLink = async (p, id) => { abierto = [p, id]; return true; };
    d._pageToken = 0;
    const previoDoc = global.document;
    global.document = { getElementById: (id) => (id === 'page-animales' ? el : null) };
    try {
      await d.loadPage('animales', { id: 'a1' });
      assert.equal(renderizado, true);
      assert.deepEqual(abierto, ['animales', 'a1']);
      assert.equal(el.attrs['aria-busy'], undefined);
    } finally {
      if (previoDoc === undefined) delete global.document; else global.document = previoDoc;
    }
  });
});
