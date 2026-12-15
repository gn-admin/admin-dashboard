/**
 * Fichas: en movil el stepper de fases se desplaza en horizontal. Al abrir la
 * ficha hay que centrar el paso actual; si no, el caso puede quedar en una fase
 * que no se ve sin arrastrar. El centrado solo mueve el stepper, no la pagina.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

function pasoActual({ left = 400, width = 92 } = {}) {
  const lista = { clientWidth: 358, scrollWidth: 640, scrollLeft: 0, scrollTo: null };
  const llamadas = [];
  lista.scrollTo = (opciones) => {
    llamadas.push(opciones.left);
    lista.scrollLeft = opciones.left;
  };
  const paso = {
    offsetLeft: left,
    offsetWidth: width,
    closest: (sel) => (sel === '.fase-stepper' ? lista : null),
  };
  const detalle = { querySelectorAll: (sel) => (sel === '.fase-stepper-step.is-current' ? [paso] : []) };
  return { detalle, lista, llamadas };
}

describe('Ficha: stepper de fases en movil', () => {
  it('centra el paso actual dentro del stepper desplazable', () => {
    const { detalle, llamadas } = pasoActual({ left: 400, width: 92 });
    Dashboard._centrarFaseActual(detalle);
    assert.equal(llamadas.length, 1);
    assert.equal(llamadas[0], 400 - (358 - 92) / 2);
  });

  it('no desplaza si el stepper cabe entero', () => {
    const { detalle, lista, llamadas } = pasoActual();
    lista.scrollWidth = 300;
    Dashboard._centrarFaseActual(detalle);
    assert.equal(llamadas.length, 0);
  });

  it('no falla sin ficha, sin pasos o sin scrollTo', () => {
    assert.doesNotThrow(() => Dashboard._centrarFaseActual(null));
    assert.doesNotThrow(() => Dashboard._centrarFaseActual({ querySelectorAll: () => [] }));
    const lista = { clientWidth: 300, scrollWidth: 600, scrollLeft: 0 };
    const paso = { offsetLeft: 120, offsetWidth: 80, closest: () => lista };
    const detalle = { querySelectorAll: () => [paso] };
    assert.doesNotThrow(() => Dashboard._centrarFaseActual(detalle));
    assert.equal(lista.scrollLeft, 120 - (300 - 80) / 2);
  });
});
