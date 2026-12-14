/**
 * Inicio: un panel de cifras no se pinta cuando ya cargó y todo son ceros.
 * «Socios y voluntarios» y «Tesorería del mes» ocupaban sitio sin informar.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

describe('Inicio: hero sin cifras', () => {
  it('deja el resumen y las cifras solo en los KPIs', () => {
    const d = Object.create(Dashboard);
    d._esc = s => String(s);
    d._saludo = () => 'Buenos días';
    const html = d._homeShell({
      rol: 'admin', sub: 'Operación del día',
      kpis: ['<a class="dash-kpi">20</a>'],
      panels: []
    });
    assert.doesNotMatch(html, /dash-hero-stats|dash-hero-stat/);
    assert.match(html, /Operación del día/);
    assert.match(html, /dash-kpi/);
  });
});

describe('Inicio: paneles con datos', () => {
  it('se pinta mientras la lista no ha cargado', () => {
    assert.equal(Dashboard._mostrarPanelDatos(false, [0, 0, 0]), true);
  });

  it('se oculta cuando cargó y todo es 0', () => {
    assert.equal(Dashboard._mostrarPanelDatos(true, [0, 0, 0, 0]), false);
  });

  it('se pinta si algún dato no es 0', () => {
    assert.equal(Dashboard._mostrarPanelDatos(true, [0, 2, 0]), true);
    assert.equal(Dashboard._mostrarPanelDatos(true, [0, 0, 0.5]), true);
  });

  it('un valor vacío o no numérico cuenta como 0', () => {
    assert.equal(Dashboard._mostrarPanelDatos(true, [null, '', '0']), false);
  });
});
