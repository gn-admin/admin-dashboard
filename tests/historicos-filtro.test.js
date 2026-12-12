/**
 * Tests unitarios del filtro de estado en Históricos y de la exclusión de
 * solicitudes finalizadas de los listados principales de encuestas.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

function makeItem(id, surveyId, short) {
  return { id, nombre: 'Nombre ' + id, apellidos: 'Ap', email: id + '@test', fecha_creacion: '2026/11/20 10:00 AM', _surveyId: surveyId, _surveyShort: short };
}

describe('Historicos: filtro por estado (finalizada/descartada/todos)', () => {
  it('filtra por finalizada por defecto', () => {
    const d = Object.create(Dashboard);
    d._historicos = [
      makeItem('r1', 'pre-adopcion-perros', 'Perros'),
      makeItem('r2', 'pre-adopcion-gatos', 'Gatos'),
      makeItem('r3', 'pre-acogida', 'Acogida')
    ];
    d.states = { 'pre-adopcion-perros::r1': 'finalizada', 'pre-adopcion-gatos::r2': 'descartada', 'pre-acogida::r3': 'finalizada' };
    d.getEstado = (id, sid) => d.states[sid + '::' + id] || 'pendiente';
    d._historicosFiltros = { texto: '', surveyId: '', estado: 'finalizada', desde: '', hasta: '', orden: 'recientes' };
    const vis = d._aplicarFiltrosHistoricos(d._historicosFiltros);
    assert.equal(vis.length, 2);
    assert.deepEqual(vis.map(x => x.id).sort(), ['r1', 'r3']);
  });

  it('filtra por descartada', () => {
    const d = Object.create(Dashboard);
    d._historicos = [
      makeItem('r1', 'pre-adopcion-perros', 'Perros'),
      makeItem('r2', 'pre-adopcion-gatos', 'Gatos')
    ];
    d.states = { 'pre-adopcion-perros::r1': 'finalizada', 'pre-adopcion-gatos::r2': 'descartada' };
    d.getEstado = (id, sid) => d.states[sid + '::' + id] || 'pendiente';
    d._historicosFiltros = { texto: '', surveyId: '', estado: 'descartada', desde: '', hasta: '', orden: 'recientes' };
    const vis = d._aplicarFiltrosHistoricos(d._historicosFiltros);
    assert.equal(vis.length, 1);
    assert.equal(vis[0].id, 'r2');
  });

  it('estado=todos muestra ambas', () => {
    const d = Object.create(Dashboard);
    d._historicos = [
      makeItem('r1', 'pre-adopcion-perros', 'Perros'),
      makeItem('r2', 'pre-adopcion-gatos', 'Gatos')
    ];
    d.states = { 'pre-adopcion-perros::r1': 'finalizada', 'pre-adopcion-gatos::r2': 'descartada' };
    d.getEstado = (id, sid) => d.states[sid + '::' + id] || 'pendiente';
    d._historicosFiltros = { texto: '', surveyId: '', estado: 'todos', desde: '', hasta: '', orden: 'recientes' };
    const vis = d._aplicarFiltrosHistoricos(d._historicosFiltros);
    assert.equal(vis.length, 2);
  });

  it('surveyId y texto siguen filtrando', () => {
    const d = Object.create(Dashboard);
    d._historicos = [
      makeItem('r1', 'pre-adopcion-perros', 'Perros'),
      makeItem('r2', 'pre-adopcion-gatos', 'Gatos')
    ];
    d.states = { 'pre-adopcion-perros::r1': 'finalizada', 'pre-adopcion-gatos::r2': 'finalizada' };
    d.getEstado = (id, sid) => d.states[sid + '::' + id] || 'pendiente';
    d._historicosFiltros = { texto: 'r1', surveyId: 'pre-adopcion-perros', estado: 'finalizada', desde: '', hasta: '', orden: 'recientes' };
    const vis = d._aplicarFiltrosHistoricos(d._historicosFiltros);
    assert.equal(vis.length, 1);
    assert.equal(vis[0].id, 'r1');
  });
});

describe('Listados principales excluyen finalizada (como descartada)', () => {
  it('_recentItems excluye finalizadas y descartadas', () => {
    const d = Object.create(Dashboard);
    d.surveys = [{ id: 'pre-adopcion-perros', name: 'Perros' }, { id: 'pre-adopcion-gatos', name: 'Gatos' }];
    d.responses = {
      'pre-adopcion-perros': [{ id: 'a', fecha_creacion: '2026/11/20 10:00 AM' }, { id: 'b', fecha_creacion: '2026/11/21 10:00 AM' }],
      'pre-adopcion-gatos': [{ id: 'c', fecha_creacion: '2026/11/22 10:00 AM' }]
    };
    d.states = { 'pre-adopcion-perros::a': 'pendiente', 'pre-adopcion-perros::b': 'finalizada', 'pre-adopcion-gatos::c': 'descartada' };
    d.getEstado = (id, sid) => d.states[sid + '::' + id] || 'pendiente';
    d._nombreCompleto = (r) => ((r.nombre || '') + ' ' + (r.apellidos || '')).trim();
    d._esc = (s) => s;
    const items = d._recentItems(10);
    assert.deepEqual(items.map(x => x.id).sort(), ['a']);
  });

  it('_serieSolicitudes incluye todas las recibidas', () => {
    const d = Object.create(Dashboard);
    d.responses = {
      'pre-adopcion-perros': [{ id: 'a', fecha_creacion: '2026-11-20T10:00:00', _surveyId: 'pre-adopcion-perros' }, { id: 'b', fecha_creacion: '2026-11-21T10:00:00', _surveyId: 'pre-adopcion-perros' }]
    };
    d.ENCUESTAS_DESDE_FECHA = '2020-01-01';
    d.states = { 'pre-adopcion-perros::a': 'pendiente', 'pre-adopcion-perros::b': 'finalizada' };
    d.getEstado = (id, sid) => d.states[sid + '::' + id] || 'pendiente';
    const serie = d._serieSolicitudes();
    const total = serie.reduce((acc, b) => acc + b.count, 0);
    assert.equal(total, 2);
  });
});
