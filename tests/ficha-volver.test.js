/**
 * Fichas: la barra de «Volver» no repite el nombre. Si la ficha trae su propia
 * cabecera con el nombre, el título de la barra sobra y en móvil partía la fila.
 * La ficha de voluntariado y la de animales ya lo hacían así.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

describe('Fichas: barra de volver', () => {
  it('detecta la cabecera propia de una ficha', () => {
    assert.equal(Dashboard._detalleConCabecera('<header class="ficha-hero">'), true);
    assert.equal(Dashboard._detalleConCabecera('<header class="ficha-hero ficha-hero--x">'), true);
    assert.equal(Dashboard._detalleConCabecera('<div class="vol-hero">'), true);
    assert.equal(Dashboard._detalleConCabecera('<div class="animal-hero responder-hero">'), true);
  });

  it('no la detecta mientras la ficha carga', () => {
    assert.equal(Dashboard._detalleConCabecera('<div class="skeleton-line"></div>'), false);
    assert.equal(Dashboard._detalleConCabecera(''), false);
    assert.equal(Dashboard._detalleConCabecera(undefined), false);
  });
});
