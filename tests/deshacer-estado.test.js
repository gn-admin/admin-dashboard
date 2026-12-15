/**
 * Deshacer un cambio de estado desde el aviso: el aviso ofrece «Deshacer»
 * cuando hay estado anterior y el cambio se revierte desde ahí, sin tener que
 * volver a la solicitud y buscar el botón inverso.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

function base(estadoActual = 'pendiente') {
  const d = Object.create(Dashboard);
  d.states = { 'pre-acogida::r1': estadoActual };
  d.adopciones = [];
  d.acogidas = [];
  d.setEstado = async (id, estado, surveyId) => {
    d._set = [id, estado, surveyId];
    d.states[(surveyId || '') + '::' + id] = estado;
    return true;
  };
  d.showSnackbar = (msg, tipo, opts) => { d._snack = { msg, tipo, opts }; };
  d._btnBusy = () => () => {};
  d._estadoLabel = (e) => e;
  d.viewDetail = () => {};
  return d;
}

describe('Deshacer cambio de estado', () => {
  it('ofrece deshacer y devuelve el estado anterior', async () => {
    const d = base('pendiente');
    const ok = await d.cambiarEstado(null, 'r1', 'descartada', 'pre-acogida');
    assert.equal(ok, true);
    assert.equal(d._snack.tipo, 'success');
    assert.equal(d._snack.opts.action.label, 'Deshacer');
    await d._snack.opts.action.onClick();
    assert.deepEqual(d._set, ['r1', 'pendiente', 'pre-acogida']);
    assert.equal(d.getEstado('r1', 'pre-acogida'), 'pendiente');
  });

  it('no ofrece deshacer si el estado no cambia', async () => {
    const d = base('pendiente');
    await d.cambiarEstado(null, 'r1', 'pendiente', 'pre-acogida');
    assert.equal(d._snack.opts.action, undefined);
  });

  it('deshacer no pisa un cambio posterior', async () => {
    const d = base('aprobada');
    const ok = await d.deshacerEstado('r1', 'pendiente', 'pre-acogida', 'descartada');
    assert.equal(ok, false);
    assert.equal(d._set, undefined);
  });

  it('deshacer no hace nada si ya está en el estado anterior', async () => {
    const d = base('pendiente');
    const ok = await d.deshacerEstado('r1', 'pendiente', 'pre-acogida', 'pendiente');
    assert.equal(ok, false);
    assert.equal(d._set, undefined);
  });

  it('deshacer devuelve el estado y repinta si la ficha sigue abierta', async () => {
    const d = base('descartada');
    const previoDoc = global.document;
    let repintado = 0;
    d.viewDetail = () => { repintado += 1; };
    global.document = {
      querySelectorAll: () => [
        { dataset: { detailKey: 'solicitud:pre-acogida::r1' } },
        { dataset: { detailKey: 'solicitud:pre-acogida::r2' } },
      ],
    };
    try {
      const ok = await d.deshacerEstado('r1', 'en_proceso', 'pre-acogida', 'descartada');
      assert.equal(ok, true);
      assert.deepEqual(d._set, ['r1', 'en_proceso', 'pre-acogida']);
      assert.equal(repintado, 1);
    } finally {
      if (previoDoc === undefined) delete global.document;
      else global.document = previoDoc;
    }
  });

  it('deshacer no repinta una ficha que ya no está abierta', async () => {
    const d = base('descartada');
    const previoDoc = global.document;
    let repintado = 0;
    d.viewDetail = () => { repintado += 1; };
    global.document = { querySelectorAll: () => [{ dataset: { detailKey: 'solicitud:pre-acogida::otra' } }] };
    try {
      await d.deshacerEstado('r1', 'en_proceso', 'pre-acogida', 'descartada');
      assert.equal(repintado, 0);
    } finally {
      if (previoDoc === undefined) delete global.document;
      else global.document = previoDoc;
    }
  });
});
