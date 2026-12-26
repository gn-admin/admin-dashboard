/**
 * Gestor web · contadores de pestañas durante la primera carga.
 * Regresión: el primer pintado mostraba «Animales NaN» hasta recibir datos.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Web = require('../src/js/web.js');

describe('Web: pestañas durante la primera carga', () => {
  const conIconos = fn => {
    const previo = global.Icons;
    global.Icons = { plus: 'i', refresh: 'i', eye: 'i', trash: 'i', pencil: 'i', checkCircle: 'i', fileText: 'i', alertTriangle: 'i', users: 'i', paw: 'i', search: 'i', settings: 'i', clipboard: 'i', helpCircle: 'i', x: 'i' };
    try { return fn(); } finally {
      if (previo === undefined) delete global.Icons;
      else global.Icons = previo;
    }
  };

  it('muestra puntos suspensivos, nunca NaN', () => {
    const ctx = Object.assign({}, Web, {
      _cargando: true, tab: 'animal', animales: [], eventos: [], grupos: [], resumen: null,
      _filtros: { q: '', estado: '' }, _pendienteSecundario: undefined
    });
    const html = conIconos(() => ctx._html());
    assert.doesNotMatch(html, /NaN/);
    assert.match(html, /id="web-tab-animal"[\s\S]*?web-tab-count[^>]*>…</);
    assert.match(html, /id="web-tab-evento"[\s\S]*?web-tab-count[^>]*>…</);
  });

  it('reserva el bloque «Salud del contenido» mientras carga para no mover el listado', () => {
    const ctx = Object.assign({}, Web, {
      _cargando: true, tab: 'animal', animales: [], eventos: [], grupos: [], resumen: null,
      _filtros: { q: '', estado: '' }, _pendienteSecundario: undefined
    });
    const html = conIconos(() => ctx._html());
    assert.match(html, /id="web-salud-host"[\s\S]*?web-salud--cargando/);
    assert.match(html, /Salud del contenido/);
    const fs = require('node:fs');
    const path = require('node:path');
    const css = fs.readFileSync(path.join(__dirname, '..', 'src/css/styles.css'), 'utf8');
    assert.match(css, /\.web-salud--cargando\s*\{\s*pointer-events:\s*none;\s*\}/);
  });

  it('los contadores no se actualizan con datos provisionales mientras carga', () => {
    const previo = global.document;
    global.document = { getElementById: () => { throw new Error('no debe tocar el DOM mientras carga'); } };
    try {
      const ctx = Object.assign({}, Web, { _cargando: true, _pendienteSecundario: true });
      assert.doesNotThrow(() => ctx._actualizarContadoresTabs());
    } finally {
      if (previo === undefined) delete global.document;
      else global.document = previo;
    }
  });
});
