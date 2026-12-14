/**
 * Regresión del embudo de adopción del inicio: «Adoptados» son casos cerrados
 * como finalizados, no todos los animales con estado «adoptado» del censo.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

function makeDash() {
  const d = Object.create(Dashboard);
  d.surveys = [{ id: 'pre-adopcion-perros', name: 'Perros' }];
  d.responses = {
    'pre-adopcion-perros': [
      { id: 'p1', fecha_creacion: '2026-11-01', _surveyId: 'pre-adopcion-perros' },
      { id: 'p2', fecha_creacion: '2026-11-02', _surveyId: 'pre-adopcion-perros' },
      { id: 'p3', fecha_creacion: '2026-11-03', _surveyId: 'pre-adopcion-perros' },
      { id: 'p4', fecha_creacion: '2026-11-04', _surveyId: 'pre-adopcion-perros' },
      { id: 'p5', fecha_creacion: '2026-11-05', _surveyId: 'pre-adopcion-perros' },
      { id: 'p6', fecha_creacion: '2026-11-06', _surveyId: 'pre-adopcion-perros' }
    ]
  };
  d.states = {
    'pre-adopcion-perros::p1': 'pendiente',
    'pre-adopcion-perros::p2': 'en_proceso',
    'pre-adopcion-perros::p3': 'aprobada',
    'pre-adopcion-perros::p4': 'descartada',
    'pre-adopcion-perros::p5': 'finalizada',
    'pre-adopcion-perros::p6': 'en_proceso'
  };
  d.getEstado = (id, sid) => d.states[sid + '::' + id] || 'pendiente';
  d.adopciones = [
    { id: 'a1', desenlace: 'finalizada' },
    { id: 'a2', desenlace: 'finalizada' },
    { id: 'a3', desenlace: 'devuelto' },
    { id: 'a4', desenlace: 'anulado' },
    { id: 'a5', desenlace: '', fase: 'Seguimiento' }
  ];
  d.animales = Array.from({ length: 40 }, (_, i) => ({ id: 'ani' + i, estado: 'adoptado' }));
  return d;
}

describe('Embudo de adopción: etapas', () => {
  it('«Adoptados» cuenta casos cerrados como finalizados', () => {
    const d = makeDash();
    const etapas = Object.fromEntries(d._funnelStages().map(([label, n]) => [label, n]));
    assert.equal(etapas.Adoptados, 2);
  });

  it('no usa el censo de animales adoptados', () => {
    const d = makeDash();
    const adoptados = d._funnelStages().find(([label]) => label === 'Adoptados')[1];
    assert.notEqual(adoptados, d.animales.length);
  });

  it('las etapas activas excluyen descartadas y finalizadas', () => {
    const d = makeDash();
    const etapas = Object.fromEntries(d._funnelStages().map(([label, n]) => [label, n]));
    assert.equal(etapas.Pendientes, 1);
    assert.equal(etapas['En proceso'], 2);
    assert.equal(etapas.Aprobadas, 1);
  });
});

describe('Embudo de adopción: barras', () => {
  it('pinta el total, una barra por etapa y su recuento', () => {
    const d = Object.create(Dashboard);
    d._esc = (s) => String(s);
    const html = d._funnelHtml([
      ['Pendientes', 7, '#9aa0a6'],
      ['En proceso', 5, '#3498db'],
      ['Adoptados', 3, '#0A431E']
    ]);
    assert.match(html, /15/);
    assert.match(html, /Pendientes/);
    assert.match(html, /width:100%/);
    assert.match(html, /width:71%/);
    assert.match(html, /Adoptados/);
  });

  it('sin casos explica que no hay procesos', () => {
    const d = Object.create(Dashboard);
    d._esc = (s) => String(s);
    const html = d._funnelHtml([['Pendientes', 0, '#999']]);
    assert.match(html, /Todavía no hay procesos/);
  });
});
