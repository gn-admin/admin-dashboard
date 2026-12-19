/**
 * Búsqueda global (Ctrl/Cmd+K): índice, permisos, normalización y apertura
 * de animales de baja.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

function clon(extra) {
  return Object.assign(Object.create(Dashboard), {
    animales: [],
    familias: [],
    adopciones: [],
    acogidas: [],
    voluntarios: [],
    socios: [],
    responses: {},
    _currentAnimalFilter: 'all',
    _currentEspecieFilter: 'all',
    _currentProcedenciaFilter: 'all',
    _currentPrioridadFilter: 'all',
    _currentAnimalSearch: ''
  }, extra || {});
}

function buscar(idx, q) {
  const tokens = String(q || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  return idx.filter(it => tokens.every(t => it.texto.includes(t)));
}

describe('Búsqueda global', () => {
  it('indexa la referencia municipal y muestra el estado con etiqueta legible', () => {
    const d = clon({
      animales: [
        { id: 'a1', nombre: 'Toby', especie: 'Perro', raza: 'Mestizo', estado: 'baja', referencia: '17961', microchip: '111222333' },
        { id: 'a2', nombre: 'Nala', especie: 'Gato', raza: 'Común', estado: 'en_acogida', referencia: '18000' }
      ]
    });
    const idx = d._globalSearchBuildIndex();
    const toby = idx.find(it => it.id === 'a1');
    const nala = idx.find(it => it.id === 'a2');
    assert.ok(toby, 'Toby debe estar en el índice');
    assert.match(toby.sub, /Baja/);
    assert.doesNotMatch(toby.sub, /\bbaja\b/);
    assert.match(nala.sub, /En acogida/);
    assert.deepEqual(buscar(idx, '17961').map(x => x.id), ['a1']);
    assert.deepEqual(buscar(idx, 'toby 17961').map(x => x.id), ['a1']);
    assert.deepEqual(buscar(idx, '111222').map(x => x.id), ['a1']);
  });

  it('muestra «Sin estado» si el animal no trae estado', () => {
    const d = clon({ animales: [{ id: 'a1', nombre: 'Sin Estado', especie: 'Perro' }] });
    const idx = d._globalSearchBuildIndex();
    assert.match(idx[0].sub, /Sin estado/);
    assert.deepEqual(buscar(idx, 'sin estado').map(x => x.id), ['a1']);
  });

  it('respeta los permisos del rol y normaliza tildes, mayúsculas y varias palabras', () => {
    const d = clon({
      animales: [{ id: 'a1', nombre: 'Félix', especie: 'Gato', raza: 'Común', estado: 'disponible' }],
      familias: [{ id: 'f1', nombre: 'Casa Rosa', email: 'rosa@example.test' }]
    });
    d.puedeAccederPagina = (p) => p === 'animales';
    const idx = d._globalSearchBuildIndex();
    assert.deepEqual(idx.map(x => x.id), ['a1']);
    assert.deepEqual(buscar(idx, '  FELIX   comÚN ').map(x => x.id), ['a1']);
    assert.deepEqual(buscar(idx, 'feliz').map(x => x.id), []);
  });

  it('al abrir la búsqueda carga las encuestas y reconstruye el índice con las solicitudes', async () => {
    const d = clon();
    const llamadas = [];
    d._rolEsSinAcceso = () => false;
    d.puedeAccederPagina = () => true;
    d._puedeLeerEncuestas = () => true;
    d._modalCaptureFocus = () => {};
    d._modalScrollLock = () => {};
    d._modalPush = () => {};
    d._globalSearchLoading = false;
    d._globalSearchIndex = [];
    d._ensureListas = async (keys) => { llamadas.push(['listas', keys.join(',')]); };
    d._cargarEncuestas = async () => {
      llamadas.push(['encuestas']);
      d.responses = { 'pre-acogida': [{ id: 'r1', nombre: 'Ana', apellidos: 'Ruiz' }] };
    };
    const modal = { hidden: true };
    const input = { value: '', focus() {}, setAttribute() {} };
    const cont = { innerHTML: '' };
    const prevDoc = global.document;
    global.document = {
      getElementById: (id) => (id === 'global-search-modal' ? modal : id === 'global-search-input' ? input : id === 'global-search-results' ? cont : null)
    };
    try {
      d.openGlobalSearch();
      await new Promise(r => setTimeout(r, 20));
      assert.deepEqual(llamadas.map(x => x[0]), ['listas', 'encuestas']);
      assert.equal(d._globalSearchLoading, false);
      assert.ok(d._globalSearchIndex.some(it => it.id === 'r1'), 'La solicitud debe entrar en el índice');
      d._globalSearchQuery = 'ana ruiz';
      d._renderGlobalSearchResults();
      assert.match(cont.innerHTML, /Ana Ruiz/);
    } finally {
      global.document = prevDoc;
    }
  });

  it('si el rol no puede leer encuestas no las pide al abrir la búsqueda', async () => {
    const d = clon();
    let pidio = false;
    d._rolEsSinAcceso = () => false;
    d.puedeAccederPagina = () => true;
    d._puedeLeerEncuestas = () => false;
    d._modalCaptureFocus = () => {};
    d._modalScrollLock = () => {};
    d._modalPush = () => {};
    d._globalSearchLoading = false;
    d._globalSearchIndex = [];
    d._ensureListas = async () => {};
    d._cargarEncuestas = async () => { pidio = true; };
    const modal = { hidden: true };
    const input = { value: '', focus() {}, setAttribute() {} };
    const cont = { innerHTML: '' };
    const prevDoc = global.document;
    global.document = {
      getElementById: (id) => (id === 'global-search-modal' ? modal : id === 'global-search-input' ? input : id === 'global-search-results' ? cont : null)
    };
    try {
      d.openGlobalSearch();
      await new Promise(r => setTimeout(r, 20));
      assert.equal(pidio, false);
    } finally {
      global.document = prevDoc;
    }
  });

  it('si el rol no puede abrir la pantalla de encuestas no las pide', async () => {
    const d = clon();
    let pidio = false;
    d._rolEsSinAcceso = () => false;
    d.puedeAccederPagina = (p) => p !== 'encuestas';
    d._puedeLeerEncuestas = () => true;
    d._modalCaptureFocus = () => {};
    d._modalScrollLock = () => {};
    d._modalPush = () => {};
    d._globalSearchLoading = false;
    d._globalSearchIndex = [];
    d._ensureListas = async () => {};
    d._cargarEncuestas = async () => { pidio = true; };
    const modal = { hidden: true };
    const input = { value: '', focus() {}, setAttribute() {} };
    const cont = { innerHTML: '' };
    const prevDoc = global.document;
    global.document = {
      getElementById: (id) => (id === 'global-search-modal' ? modal : id === 'global-search-input' ? input : id === 'global-search-results' ? cont : null)
    };
    try {
      d.openGlobalSearch();
      await new Promise(r => setTimeout(r, 20));
      assert.equal(pidio, false);
    } finally {
      global.document = prevDoc;
    }
  });

  it('si falla la carga de encuestas la búsqueda sigue con las listas y se puede reintentar', async () => {
    const d = clon({ animales: [{ id: 'a1', nombre: 'Toby', estado: 'disponible' }] });
    d._rolEsSinAcceso = () => false;
    d.puedeAccederPagina = () => true;
    d._puedeLeerEncuestas = () => true;
    d._modalCaptureFocus = () => {};
    d._modalScrollLock = () => {};
    d._modalPush = () => {};
    d._globalSearchLoading = false;
    d._globalSearchIndex = [];
    d._ensureListas = async () => {};
    d._cargarEncuestas = async () => { throw new Error('sin red'); };
    const modal = { hidden: true };
    const input = { value: '', focus() {}, setAttribute() {} };
    const cont = { innerHTML: '' };
    const prevDoc = global.document;
    global.document = {
      getElementById: (id) => (id === 'global-search-modal' ? modal : id === 'global-search-input' ? input : id === 'global-search-results' ? cont : null)
    };
    try {
      d.openGlobalSearch();
      await new Promise(r => setTimeout(r, 20));
      assert.equal(d._globalSearchLoading, false, 'no debe quedarse bloqueada la carga');
      assert.ok(d._globalSearchIndex.some(it => it.id === 'a1'), 'las listas siguen en el índice');
      let reintento = false;
      d._cargarEncuestas = async () => {
        reintento = true;
        d.responses = { 'pre-acogida': [{ id: 'r1', nombre: 'Ana' }] };
      };
      d.openGlobalSearch();
      await new Promise(r => setTimeout(r, 20));
      assert.equal(reintento, true, 'al reabrir se reintenta la carga de encuestas');
      assert.ok(d._globalSearchIndex.some(it => it.id === 'r1'), 'las solicitudes entran tras el reintento');
    } finally {
      global.document = prevDoc;
    }
  });

  it('al abrir una baja desde el buscador deja el listado en Bajas y sin filtros que la oculten', () => {
    const d = clon({
      animales: [
        { id: 'a1', nombre: 'Toby', estado: 'baja' },
        { id: 'a2', nombre: 'Luna', estado: 'disponible' }
      ],
      _currentAnimalFilter: 'all',
      _currentEspecieFilter: 'Perro',
      _currentProcedenciaFilter: 'propios',
      _currentPrioridadFilter: 'solo',
      _currentAnimalSearch: 'luna'
    });
    d.closeGlobalSearch = () => {};
    const prevLoc = global.location;
    global.location = { hash: '#dashboard' };
    try {
      d.openGlobalSearchResult('animales', 'a1');
      assert.deepEqual({
        filtro: d._currentAnimalFilter,
        especie: d._currentEspecieFilter,
        procedencia: d._currentProcedenciaFilter,
        prioridad: d._currentPrioridadFilter,
        busqueda: d._currentAnimalSearch,
        hash: global.location.hash
      }, {
        filtro: 'baja',
        especie: 'all',
        procedencia: 'all',
        prioridad: 'all',
        busqueda: '',
        hash: '#animales?id=a1'
      });
      d._currentAnimalFilter = 'disponible';
      d._currentEspecieFilter = 'Gato';
      d.openGlobalSearchResult('animales', 'a2');
      assert.equal(d._currentAnimalFilter, 'disponible');
      assert.equal(d._currentEspecieFilter, 'Gato');
      global.location.hash = '#dashboard';
      d._currentAnimalFilter = 'baja';
      d._currentEspecieFilter = 'all';
      d.openGlobalSearchResult('animales', 'a2');
      assert.equal(d._currentAnimalFilter, 'all', 'un animal normal vuelve a «Todos sin bajas» si el listado estaba en Bajas');
    } finally {
      global.location = prevLoc;
    }
  });
});
