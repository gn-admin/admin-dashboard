/**
 * Adopciones: no duplicar el caso al asignar una candidatura ni al reintentar
 * el alta. Cubre el bloqueo de dobles toques, el alta idempotente con id fijo
 * y la reutilización del caso ya abierto para la misma solicitud.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

function montar(over = {}) {
  const d = Object.create(Dashboard);
  d.adopciones = [];
  d.acogidas = [];
  d.animales = [{ id: 'ani1', nombre: 'Sasha', especie: 'Gato', estado: 'disponible' }];
  d._adopcionCerrada = Dashboard._adopcionCerrada;
  d._acogidaCerrada = () => false;
  d._hoyInput = () => '2026-12-17';
  d._esc = v => String(v == null ? '' : v);
  d._normCampo = v => String(v == null ? '' : v).toLowerCase();
  d.saveLocal = () => {};
  d._updateLocalYApi = async () => {};
  d._regLog = () => {};
  d.showSnackbar = () => {};
  d.closeFormModal = () => {};
  d.viewDetail = () => {};
  d.setEstado = async () => true;
  d.agregarNota = async () => {};
  d._enqueueOp = () => {};
  d._pushLocal = (col, row) => { if (col === 'adopciones') d.adopciones.push(row); };
  Object.assign(d, over);
  return d;
}

describe('adopciones · evitar duplicados', () => {
  it('reutiliza el caso activo de la misma solicitud y no crea otra fila', async () => {
    const existente = {
      id: 'adp_ya', animal: 'Sasha', animal_id: 'ani1', adoptante: 'Leire',
      fase: 'Revision', solicitud_id: 'pre-adopcion-gatos::resp_28'
    };
    const cand = {
      id: 'cand_1', tipo: 'adopcion', solicitud_id: 'pre-adopcion-gatos::resp_28',
      animal_id: '', estado: 'aprobada', nombre: 'Leire', email: 'leire@example.com'
    };
    let creados = 0;
    let estados = [];
    const d = montar({
      adopciones: [existente],
      getEstado: () => 'aprobada',
      _candidaturasDe: () => [cand],
      _crearCasoDesdeCandidatura: async () => { creados++; return true; },
      setEstado: async (_id, estado) => { estados.push(estado); return true; }
    });
    const previo = global.document;
    global.document = { getElementById: () => null };
    try {
      await d.asignarCandidatura('pre-adopcion-gatos', 'resp_28');
    } finally {
      global.document = previo;
    }
    assert.equal(creados, 0);
    assert.equal(d.adopciones.length, 1);
    assert.equal(cand.animal_id, 'ani1');
    assert.equal(cand.estado, 'elegido');
    assert.deepEqual(estados, ['finalizada']);
  });

  it('ignora un segundo toque mientras el primero sigue creando el caso', async () => {
    const cand = {
      id: 'cand_2', tipo: 'adopcion', solicitud_id: 'pre-adopcion-gatos::resp_29',
      animal_id: '', estado: 'aprobada', nombre: 'Otra', email: 'otra@example.com'
    };
    let creados = 0;
    let resolver = null;
    const d = montar({
      getEstado: () => 'aprobada',
      _candidaturasDe: () => [cand],
      _crearCasoDesdeCandidatura: async () => {
        creados++;
        await new Promise(r => { resolver = r; });
        return true;
      }
    });
    const previo = global.document;
    global.document = {
      getElementById: id => (id.startsWith('asg-animal-') ? { value: 'ani1' } : null)
    };
    try {
      const p1 = d.asignarCandidatura('pre-adopcion-gatos', 'resp_29');
      const p2 = d.asignarCandidatura('pre-adopcion-gatos', 'resp_29');
      await Promise.resolve();
      assert.equal(creados, 1);
      resolver();
      await Promise.all([p1, p2]);
    } finally {
      global.document = previo;
    }
    assert.equal(creados, 1);
  });

  it('el alta desde candidatura lleva id fijo y el reintento conserva el mismo id', async () => {
    const cand = {
      id: 'cand_3', tipo: 'adopcion', solicitud_id: 'pre-adopcion-gatos::resp_30',
      nombre: 'Leire', email: 'leire@example.com'
    };
    const a = { id: 'ani1', nombre: 'Sasha', raza: '' };
    const enviados = [];
    const encolados = [];
    const d = montar({
      animales: [a],
      API: {
        createAdopcion: async data => { enviados.push(data); throw new Error('sin red'); }
      },
      _enqueueOp: op => { encolados.push(op); }
    });
    global.API = d.API;
    try {
      await d._crearCasoDesdeCandidatura(cand, a, null, '2026-12-17');
    } finally {
      delete global.API;
    }
    assert.equal(enviados.length, 1);
    assert.match(enviados[0].id, /^adp_/);
    assert.equal(encolados.length, 1);
    assert.equal(encolados[0].a[0].id, enviados[0].id);
    assert.equal(d.adopciones.length, 1);
    assert.equal(d.adopciones[0].id, enviados[0].id);
    assert.equal(a.adopcion_id, enviados[0].id);
  });
});
