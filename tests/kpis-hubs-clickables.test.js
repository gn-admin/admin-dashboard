/**
 * KPIs clicables en los hubs: Acogidas, Adopciones y Apadrinamientos llevan
 * a su listado correspondiente con enlaces reales (no tarjetas estáticas).
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

const Dashboard = require('../src/js/dashboard.js');
const Apadrinamientos = require('../src/js/dashboard-apadrinamientos.js');

function nuevoDashboard() {
  const d = Object.create(Dashboard);
  Object.assign(d, Apadrinamientos);
  d.familias = [];
  d.acogidas = [];
  d.adopciones = [];
  d.apadrinamientos = [];
  d.donaciones = [];
  d.animales = [];
  d.contratos = [];
  d.seguimientos = [];
  d._loadList = async () => {};
  d._loadListBestEffort = async () => {};
  d._ensureListas = async () => {};
  d._esc = Dashboard._esc.bind(d);
  return d;
}

function kpiAnchors(html) {
  return [...html.matchAll(/<a class="dash-kpi" href="#([a-z0-9-]+)">/g)].map(m => m[1]);
}

function kpisEstaticos(html) {
  return (html.match(/dash-kpi dash-kpi--static/g) || []).length;
}

describe('KPIs clicables en los hubs', () => {
  it('Acogidas: las cuatro tarjetas llevan a familias, activas o históricas', async () => {
    const d = nuevoDashboard();
    d._botonExcelCompleto = () => '';
    d._animalesEnAcogida = () => [];
    const el = { innerHTML: '' };
    await d.renderAcogidasHub(el);
    assert.deepEqual(kpiAnchors(el.innerHTML), [
      'acogidas-familias', 'acogidas-activas', 'acogidas-activas', 'acogidas-historicas'
    ]);
    assert.equal(kpisEstaticos(el.innerHTML), 0);
  });

  it('Adopciones: activos, históricos y anulados llevan a su listado; Altas este mes sigue estática', async () => {
    const d = nuevoDashboard();
    d._botonExcelCompleto = () => '';
    const el = { innerHTML: '' };
    await d.renderAdopcionesHub(el);
    assert.deepEqual(kpiAnchors(el.innerHTML), [
      'adopciones-activas', 'adopciones-historicas', 'adopciones-anuladas'
    ]);
    assert.equal(kpisEstaticos(el.innerHTML), 1);
  });

  it('Apadrinamientos: activos e histórico llevan al histórico; cobros y pendientes a pagos', async () => {
    const d = nuevoDashboard();
    d._botonExcelCompleto = () => '';
    const el = { innerHTML: '' };
    await d.renderApadrinamientosHub(el);
    assert.deepEqual(kpiAnchors(el.innerHTML), [
      'apadrinamientos-historico', 'apadrinamientos-pagos', 'apadrinamientos-pagos', 'apadrinamientos-historico'
    ]);
    assert.equal(kpisEstaticos(el.innerHTML), 0);
  });
});
