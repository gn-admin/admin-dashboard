/**
 * Refresco manual por pantalla (`refreshData` / `_refrescarVistaForzada`).
 * Antes «Actualizar» pedía 18 listas, estados, notas y encuestas aunque
 * estuvieras en una lista concreta. Ahora solo refresca la vista visible.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

describe('marca de frescura y gráficas informativas', () => {
  it('formatea el tiempo desde la última actualización', () => {
    const prev = Dashboard._ultimaActualizacion;
    try {
      Dashboard._ultimaActualizacion = 0;
      assert.equal(Dashboard._textoFrescura(100000), '');
      Dashboard._ultimaActualizacion = 100000;
      assert.equal(Dashboard._textoFrescura(100000 + 30000), 'Actualizado ahora');
      assert.equal(Dashboard._textoFrescura(100000 + 5 * 60000), 'Actualizado hace 5 min');
      assert.equal(Dashboard._textoFrescura(100000 + 2 * 3600000), 'Actualizado hace 2 h');
    } finally {
      Dashboard._ultimaActualizacion = prev;
    }
  });

  it('los puntos del gráfico no son controles táctiles y hay resumen accesible', () => {
    const html = Dashboard._chartSvg([
      { label: 'Ene 26', count: 1 },
      { label: 'Feb 26', count: 0 }
    ], { label: 'Casos', unit: 'caso', plural: 'casos' });
    assert.ok(!/tabindex="0"|role="button"/.test(html));
    assert.ok(html.includes('sr-only'));
    assert.ok(html.includes('Ene 26: 1 caso'));
  });
});

describe('refresco manual: solo la pantalla visible', () => {
  it('socios recarga solo la lista socios y repinta su pantalla', async () => {
    const prev = {
      recargar: Dashboard._recargarListasVista,
      renderSocios: Dashboard.renderSocios,
      doc: global.document,
      app: global.App
    };
    const recargadas = [];
    const renders = [];
    Dashboard._recargarListasVista = async (keys) => { recargadas.push(...keys); };
    Dashboard.renderSocios = async (el) => { renders.push(el.id); };
    global.document = { getElementById: (id) => (id === 'page-socios' ? { id } : null) };
    global.App = { currentPage: 'socios' };
    try {
      const ok = await Dashboard._refrescarVistaForzada('socios');
      assert.notEqual(ok, false);
      assert.deepEqual(recargadas, ['socios']);
      assert.deepEqual(renders, ['page-socios']);
    } finally {
      Dashboard._recargarListasVista = prev.recargar;
      Dashboard.renderSocios = prev.renderSocios;
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
      if (prev.app === undefined) delete global.App; else global.App = prev.app;
    }
  });

  it('refreshData usa la vista actual y no el refresco global', async () => {
    const prev = {
      vista: Dashboard._refrescarVistaForzada,
      ensure: Dashboard._ensureListas,
      estados: Dashboard.loadEstados,
      notas: Dashboard.loadNotas,
      encuestas: Dashboard._cargarEncuestas,
      refreshing: Dashboard._refreshing,
      snack: Dashboard.showSnackbar,
      snackErr: Dashboard._snackErr,
      puede: Dashboard.puedeAccederPagina,
      doc: global.document,
      app: global.App,
      api: global.API,
      auth: global.Auth,
      perfilResuelto: Dashboard._profileResolved,
      profilePromise: Dashboard._profilePromise
    };
    const llamadas = [];
    let recargadoGlobal = false;
    Dashboard._refrescarVistaForzada = async (page) => { llamadas.push(['vista', page]); return true; };
    Dashboard._ensureListas = async () => { recargadoGlobal = true; };
    Dashboard.loadEstados = async () => {};
    Dashboard.loadNotas = async () => {};
    Dashboard._cargarEncuestas = async () => {};
    Dashboard.showSnackbar = () => {};
    Dashboard._snackErr = () => {};
    Dashboard.puedeAccederPagina = () => true;
    Dashboard._profileResolved = true;
    Dashboard._profilePromise = null;
    Dashboard._refreshing = false;
    global.document = { getElementById: () => null };
    global.App = { currentPage: 'donaciones' };
    global.API = { cargaInicio() {}, cargaFin() {} };
    if (typeof global.Auth === 'undefined') global.Auth = { currentUser: null };
    try {
      await Dashboard.refreshData();
      assert.deepEqual(llamadas, [['vista', 'donaciones']]);
      assert.equal(recargadoGlobal, false);
    } finally {
      Dashboard._refrescarVistaForzada = prev.vista;
      Dashboard._ensureListas = prev.ensure;
      Dashboard.loadEstados = prev.estados;
      Dashboard.loadNotas = prev.notas;
      Dashboard._cargarEncuestas = prev.encuestas;
      Dashboard._refreshing = prev.refreshing;
      Dashboard.showSnackbar = prev.snack;
      Dashboard._snackErr = prev.snackErr;
      Dashboard.puedeAccederPagina = prev.puede;
      Dashboard._profileResolved = prev.perfilResuelto;
      Dashboard._profilePromise = prev.profilePromise;
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
      if (prev.app === undefined) delete global.App; else global.App = prev.app;
      if (prev.api === undefined) delete global.API; else global.API = prev.api;
      if (prev.auth === undefined) delete global.Auth; else global.Auth = prev.auth;
    }
  });
});
