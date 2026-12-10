/**
 * Guards de "caso abierto": cuando una solicitud tiene una adopción/acogida
 * sin cerrar, no se puede descartar/reabrir/poner pendiente/aprobar ni
 * descartar en lote; y los listados principales excluyen las finalizadas.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

function makeAdopcion(id, surveyId, responseId, desenlace) {
  return { id: id, solicitud_id: (surveyId || '') + '::' + (responseId || ''), desenlace: desenlace || null };
}

function makeAcogida(id, surveyId, responseId, desenlace) {
  return { id: id, solicitud_id: (surveyId || '') + '::' + (responseId || ''), desenlace: desenlace || null, fase: 'entrega', estado: '' };
}

describe('caso abierto: helper _casoAbiertoDeSolicitud', () => {
  it('null sin casos', () => {
    const d = Object.create(Dashboard);
    d.adopciones = [];
    d.acogidas = [];
    assert.equal(d._casoAbiertoDeSolicitud('pre-acogida', 'r1'), null);
  });

  it('null con clave vacía', () => {
    const d = Object.create(Dashboard);
    d.adopciones = [makeAdopcion('a1', 'pre-acogida', 'r1')];
    d.acogidas = [];
    assert.equal(d._casoAbiertoDeSolicitud('', ''), null);
  });

  it('detecta adopción abierta', () => {
    const d = Object.create(Dashboard);
    d.adopciones = [makeAdopcion('a1', 'pre-acogida', 'r1')];
    d.acogidas = [];
    const r = d._casoAbiertoDeSolicitud('pre-acogida', 'r1');
    assert.equal(r.tipo, 'adopcion');
    assert.equal(r.caso.id, 'a1');
  });

  it('ignora adopción cerrada (finalizada)', () => {
    const d = Object.create(Dashboard);
    d.adopciones = [makeAdopcion('a1', 'pre-acogida', 'r1', 'finalizada')];
    d.acogidas = [];
    assert.equal(d._casoAbiertoDeSolicitud('pre-acogida', 'r1'), null);
  });

  it('ignora adopción anulada', () => {
    const d = Object.create(Dashboard);
    d.adopciones = [makeAdopcion('a1', 'pre-acogida', 'r1', 'anulado')];
    d.acogidas = [];
    assert.equal(d._casoAbiertoDeSolicitud('pre-acogida', 'r1'), null);
  });

  it('detecta acogida abierta', () => {
    const d = Object.create(Dashboard);
    d.adopciones = [];
    d.acogidas = [makeAcogida('c1', 'pre-acogida', 'r1')];
    const r = d._casoAbiertoDeSolicitud('pre-acogida', 'r1');
    assert.equal(r.tipo, 'acogida');
    assert.equal(r.caso.id, 'c1');
  });

  it('ignora acogida cerrada', () => {
    const d = Object.create(Dashboard);
    d.adopciones = [];
    d.acogidas = [makeAcogida('c1', 'pre-acogida', 'r1', 'anulada')];
    assert.equal(d._casoAbiertoDeSolicitud('pre-acogida', 'r1'), null);
  });

  it('_botonCasoAbierto pinta "Ver caso" si hay caso abierto', () => {
    const d = Object.create(Dashboard);
    d.adopciones = [makeAdopcion('a1', 'pre-acogida', 'r1')];
    d.acogidas = [];
    d._esc = (s) => s;
    const html = d._botonCasoAbierto('pre-acogida', 'r1');
    assert.match(html, /Ver caso/);
    assert.match(html, /openAdopcionFicha/);
  });
});

describe('cambiarEstado: guard caso abierto', () => {
  function base(d, abierto) {
    d.adopciones = abierto ? [makeAdopcion('a1', 'pre-acogida', 'r1')] : [];
    d.acogidas = [];
    d.setEstado = async () => { d._setEstadoCalls = (d._setEstadoCalls || 0) + 1; return true; };
    d._setEstadoCalls = 0;
    d.showSnackbar = (msg, tipo) => { d._snack = { msg, tipo }; };
    d._btnBusy = () => () => {};
    d.showLoading = () => {};
    d.hideLoading = () => {};
    d._estadoLabel = (e) => e;
    d.viewDetail = () => {};
    return d;
  }

  it('bloquea descartar con caso abierto', async () => {
    const d = base(Object.create(Dashboard), true);
    const res = await d.cambiarEstado(null, 'r1', 'descartada', 'pre-acogida');
    assert.equal(res, false);
    assert.equal(d._setEstadoCalls, 0);
    assert.match(d._snack.msg, /caso abierto/);
  });

  it('bloquea reabrir (en_proceso) con caso abierto', async () => {
    const d = base(Object.create(Dashboard), true);
    await d.cambiarEstado(null, 'r1', 'en_proceso', 'pre-acogida');
    assert.equal(d._setEstadoCalls, 0);
  });

  it('bloquea pendiente con caso abierto', async () => {
    const d = base(Object.create(Dashboard), true);
    await d.cambiarEstado(null, 'r1', 'pendiente', 'pre-acogida');
    assert.equal(d._setEstadoCalls, 0);
  });

  it('permite descartar sin caso abierto', async () => {
    const d = base(Object.create(Dashboard), false);
    await d.cambiarEstado(null, 'r1', 'descartada', 'pre-acogida');
    assert.equal(d._setEstadoCalls, 1);
  });
});

describe('guardarEnProceso: guard caso abierto', () => {
  it('bloquea con caso abierto', async () => {
    const d = Object.create(Dashboard);
    d.adopciones = [makeAdopcion('a1', 'pre-acogida', 'r1')];
    d.acogidas = [];
    d.setEstado = async () => { d._setEstadoCalls = (d._setEstadoCalls || 0) + 1; return true; };
    d._setEstadoCalls = 0;
    d.showSnackbar = (msg, tipo) => { d._snack = { msg, tipo }; };
    d._guardando = () => () => { d._guardado = true; };
    const e = { preventDefault() {} };
    await d.guardarEnProceso(e, 'pre-acogida', 'r1');
    assert.equal(d._setEstadoCalls, 0);
    assert.match(d._snack.msg, /caso abierto/);
  });

  it('permite sin caso abierto', async () => {
    const d = Object.create(Dashboard);
    d.adopciones = [];
    d.acogidas = [];
    d.responses = { 'pre-acogida': [{ id: 'r1' }] };
    d.setEstado = async () => { d._setEstadoCalls = (d._setEstadoCalls || 0) + 1; return true; };
    d._setEstadoCalls = 0;
    d.showSnackbar = () => {};
    d._guardando = () => () => {};
    d.agregarNota = async () => true;
    d.closeFormModal = () => {};
    d.viewDetail = () => {};
    d._hoyInput = () => '2026-12-10';
    global.document = { getElementById: () => ({ value: '' }) };
    const e = { preventDefault() {} };
    await d.guardarEnProceso(e, 'pre-acogida', 'r1');
    assert.equal(d._setEstadoCalls, 1);
  });
});

describe('aprobarEncuesta: guard caso abierto', () => {
  it('bloquea con caso abierto', async () => {
    const d = Object.create(Dashboard);
    d.adopciones = [makeAdopcion('a1', 'pre-acogida', 'r1')];
    d.acogidas = [];
    d.setEstado = async () => { d._setEstadoCalls = (d._setEstadoCalls || 0) + 1; return true; };
    d._setEstadoCalls = 0;
    d.showSnackbar = (msg, tipo) => { d._snack = { msg, tipo }; };
    await d.aprobarEncuesta('pre-acogida', 'r1');
    assert.equal(d._setEstadoCalls, 0);
    assert.match(d._snack.msg, /caso abierto/);
  });

  it('permite sin caso abierto', async () => {
    const d = Object.create(Dashboard);
    d.adopciones = [];
    d.acogidas = [];
    d.responses = { 'pre-acogida': [{ id: 'r1' }] };
    d.setEstado = async () => { d._setEstadoCalls = (d._setEstadoCalls || 0) + 1; return true; };
    d._setEstadoCalls = 0;
    d.showSnackbar = () => {};
    d.viewDetail = () => {};
    d._candidaturasDe = () => [];
    d._crearCandidatura = () => {};
    d._autoFamiliaDeEncuesta = async () => {};
    await d.aprobarEncuesta('pre-acogida', 'r1');
    assert.equal(d._setEstadoCalls, 1);
  });
});

describe('bulkDescartar: caso abierto', () => {
  it('omite solicitudes con caso abierto y avisa', async () => {
    const d = Object.create(Dashboard);
    d.adopciones = [makeAdopcion('a1', 'pre-acogida', 'r1')];
    d.acogidas = [];
    d._selEncuestas = { 'pre-acogida': new Set(['r1', 'r2']) };
    d._visiblesEncuesta = {};
    d._modoSeleccion = {};
    d.setEstado = async (id, estado, sid) => { d._aplicados = d._aplicados || []; d._aplicados.push(id); return true; };
    d._aplicados = [];
    d.showSnackbar = (msg, tipo) => { d._snack = { msg, tipo }; };
    d._btnBusy = () => () => {};
    d._repintarListaEncuesta = () => {};
    d._selDe = Dashboard._selDe.bind(d);
    d._idsSeleccionados = Dashboard._idsSeleccionados.bind(d);
    await d.bulkDescartar(null, 'pre-acogida');
    assert.deepEqual(d._aplicados, ['r2']);
    assert.match(d._snack.msg, /caso abierto omitidas/);
  });

  it('si todas bloqueadas no llama a nadie', async () => {
    const d = Object.create(Dashboard);
    d.adopciones = [makeAdopcion('a1', 'pre-acogida', 'r1'), makeAdopcion('a2', 'pre-acogida', 'r2')];
    d.acogidas = [];
    d._selEncuestas = { 'pre-acogida': new Set(['r1', 'r2']) };
    d._visiblesEncuesta = {};
    d._modoSeleccion = {};
    d.setEstado = async () => { d._setEstadoCalls = (d._setEstadoCalls || 0) + 1; return true; };
    d._setEstadoCalls = 0;
    d.showSnackbar = (msg, tipo) => { d._snack = { msg, tipo }; };
    d._btnBusy = () => () => {};
    d._repintarListaEncuesta = () => {};
    d._selDe = Dashboard._selDe.bind(d);
    d._idsSeleccionados = Dashboard._idsSeleccionados.bind(d);
    await d.bulkDescartar(null, 'pre-acogida');
    assert.equal(d._setEstadoCalls, 0);
    assert.match(d._snack.msg, /caso abierto/);
  });
});

describe('renderEncuesta: excluye finalizadas', () => {
  it('filtra descartadas y finalizadas en _visiblesEncuesta', async () => {
    const d = Object.create(Dashboard);
    d.adopciones = [];
    d.acogidas = [];
    d.surveys = [];
    d.responses = { 'pre-acogida': [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
    d.states = { 'pre-acogida::a': 'pendiente', 'pre-acogida::b': 'finalizada', 'pre-acogida::c': 'descartada' };
    d.getEstado = (id, sid) => d.states[sid + '::' + id] || 'pendiente';
    d._loadSurveys = async () => {};
    d._loadResponses = async () => {};
    d.loadEstados = async () => {};
    d._sortEncuestas = (arr) => arr;
    d.checkBlacklist = () => false;
    d._selEncuestas = {};
    d._visiblesEncuesta = {};
    d._shown = {};
    d._modoSeleccionActivo = () => false;
    d._screenHead = () => '';
    d._screenPill = () => '';
    d._bulkBarHtml = () => '';
    d._renderResponseList = () => '';
    d._animaListado = () => {};
    d._updateBulkBar = () => {};
    d._esc = (s) => s;
    d._selDe = Dashboard._selDe.bind(d);
    const el = { innerHTML: '' };
    await d.renderEncuesta(el, 'pre-acogida');
    assert.deepEqual(d._visiblesEncuesta['pre-acogida'], ['a']);
  });
});
