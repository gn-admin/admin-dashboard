/**
 * Carteles sin límite de 60: los lotes grandes se avisan en un modal y solo
 * continúan si la persona lo confirma.
 */
const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

const animal = (id) => ({
  id,
  nombre: 'Animal ' + id,
  estado: 'disponible',
  contrato_ayuntamiento: true,
  especie: 'Perro'
});

function lote(n) {
  return Array.from({ length: n }, (_, i) => animal('a' + (i + 1)));
}

describe('carteles · sin límite de 60 con aviso modal', () => {
  const prev = {};
  afterEach(() => {
    Dashboard._confirmHtml = prev.confirmHtml;
    Dashboard._cartelEncuadreAbrir = prev.encuadre;
    Dashboard.animales = prev.animales;
    Dashboard._cartelesRecrearState = prev.recrear;
    Dashboard.showSnackbar = prev.snack;
  });

  it('no muestra aviso si son 60 o menos', async () => {
    prev.confirmHtml = Dashboard._confirmHtml;
    let llamadas = 0;
    Dashboard._confirmHtml = async () => { llamadas++; return true; };
    assert.equal(await Dashboard._cartelesConfirmarLoteGrande(60), true);
    assert.equal(llamadas, 0);
  });

  it('con más de 60 explica cuántos son y deja cancelar', async () => {
    prev.confirmHtml = Dashboard._confirmHtml;
    let aviso = null;
    Dashboard._confirmHtml = async (html, titulo, okLabel) => {
      aviso = { html, titulo, okLabel };
      return false;
    };
    const ok = await Dashboard._cartelesConfirmarLoteGrande(61);
    assert.equal(ok, false);
    assert.match(aviso.html, /61 carteles/);
    assert.match(aviso.html, /tardar bastante/i);
    assert.equal(aviso.titulo, 'Son muchos carteles');
  });

  it('el grupo «todos» de 61 no abre el encuadre si se cancela y sí lo abre si se acepta', async () => {
    prev.confirmHtml = Dashboard._confirmHtml;
    prev.encuadre = Dashboard._cartelEncuadreAbrir;
    prev.animales = Dashboard.animales;
    prev.snack = Dashboard.showSnackbar;
    Dashboard.animales = lote(61);
    Dashboard.showSnackbar = () => {};
    let abierto = [];
    Dashboard._cartelEncuadreAbrir = async (lista) => { abierto = lista.map(a => a.id); };
    let aceptar = false;
    Dashboard._confirmHtml = async () => aceptar;

    await Dashboard.cartelesGrupo('todos');
    assert.deepEqual(abierto, [], 'cancelado: no continúa');

    aceptar = true;
    await Dashboard.cartelesGrupo('todos');
    assert.equal(abierto.length, 61, 'aceptado: se encuadran todos');
  });

  it('recrear más de 60 avisa antes de continuar y conserva la selección si se cancela', async () => {
    prev.confirmHtml = Dashboard._confirmHtml;
    prev.encuadre = Dashboard._cartelEncuadreAbrir;
    prev.recrear = Dashboard._cartelesRecrearState;
    const lista = lote(61).map(a => ({ ...a, cartel_pdf_id: 'file_' + a.id, cartel_pdf_url: 'https://drive.example/' + a.id }));
    Dashboard._cartelesRecrearState = { lista, seleccionados: new Set(lista.map(a => a.id)), filtro: '' };
    let abierto = [];
    Dashboard._cartelEncuadreAbrir = async (xs) => { abierto = xs.map(a => a.id); };
    let aceptar = false;
    Dashboard._confirmHtml = async () => aceptar;

    await Dashboard.cartelRecrearGenerar();
    assert.deepEqual(abierto, []);
    assert.ok(Dashboard._cartelesRecrearState, 'la selección sigue abierta para reintentar');

    aceptar = true;
    await Dashboard.cartelRecrearGenerar();
    assert.equal(abierto.length, 61);
    assert.equal(Dashboard._cartelesRecrearState, null);
  });
});
