/**
 * Inicio: un panel de cifras no se pinta cuando ya cargó y todo son ceros.
 * «Socios y voluntarios» y «Tesorería del mes» ocupaban sitio sin informar.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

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
