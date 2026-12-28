'use strict';
/**
 * Gestor web · vista previa de cambios antes de publicar.
 * Cubre `diffPublicacionWeb`, el HTML de la vista previa y la confirmación.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Web = require('../src/js/web.js');

describe('Web: cambios pendientes antes de publicar', () => {
  it('detecta cambios de texto, SEO, media y estado', () => {
    const antes = {
      estado_publicacion: 'borrador',
      titulo: 'Luna',
      extracto: 'Perrita tranquila',
      contenido_html: '<p>Hola</p>',
      seo: { metaTitle: 'Luna', metaDescription: 'Perrita tranquila' },
      media: { coverImage: { src: 'https://pub/a.jpg' }, gallery: [{ src: 'https://pub/g1.jpg' }], videos: [] },
      tags: ['urgente']
    };
    const despues = Object.assign({}, antes, {
      estado_publicacion: 'publicado',
      titulo: 'Luna en adopción',
      seo: { metaTitle: 'Luna en adopción', metaDescription: 'Perrita tranquila' },
      media: { coverImage: { src: 'https://pub/b.jpg' }, gallery: [{ src: 'https://pub/g1.jpg' }, { src: 'https://pub/g2.jpg' }], videos: [] },
      tags: ['urgente', 'cachorro']
    });
    const cambios = Web.diffPublicacionWeb(antes, despues);
    const campos = cambios.map(c => c.campo);
    assert.ok(campos.includes('titulo'));
    assert.ok(campos.includes('estado_publicacion'));
    assert.ok(campos.includes('seo_title'));
    assert.ok(campos.includes('portada'));
    assert.ok(campos.includes('galeria'));
    assert.ok(campos.includes('tags'));
    assert.equal(campos.includes('extracto'), false);
    assert.equal(campos.includes('contenido_html'), false);
  });

  it('sin cambios no devuelve nada', () => {
    const p = { titulo: 'Luna', media: { gallery: [{ src: 'https://pub/g1.jpg' }] } };
    assert.deepEqual(Web.diffPublicacionWeb(p, JSON.parse(JSON.stringify(p))), []);
  });

  it('detecta cambios en la ficha del animal y en el evento', () => {
    const antes = { animal: { size: 'Mediano', compatibility: { dogs: 'Sí' }, health: { vaccinated: true } }, evento: { startDate: '2026-01-01', location: { city: 'Irun' } } };
    const despues = { animal: { size: 'Grande', compatibility: { dogs: 'No' }, health: { vaccinated: true } }, evento: { startDate: '2026-01-02', location: { city: 'Irun' } } };
    const cambios = Web.diffPublicacionWeb(antes, despues).map(c => c.campo);
    assert.ok(cambios.includes('size'));
    assert.ok(cambios.includes('compat_dogs'));
    assert.ok(cambios.includes('ev_start'));
    assert.equal(cambios.includes('health_vaccinated'), false);
    assert.equal(cambios.includes('ev_loc_city'), false);
  });

  it('el HTML de la vista previa escapa el contenido y agrupa los cambios', () => {
    const cambios = [
      { grupo: 'Texto', campo: 'titulo', etiqueta: 'Título', tipo: 'texto', antes: '<b>Viejo</b>', despues: '<script>alert(1)</script>' },
      { grupo: 'Media', campo: 'galeria', etiqueta: 'Galería', tipo: 'galeria', antes: ['a', 'b'], despues: ['b', 'c'] },
      { grupo: 'Estado', campo: 'estado_publicacion', etiqueta: 'Visibilidad', tipo: 'estado', antes: 'borrador', despues: 'publicado' }
    ];
    const html = Web._htmlPrevisualizacionWeb(cambios, {}, false);
    assert.equal(html.includes('<script>alert(1)</script>'), false);
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(html.includes('web-diff-grupo'));
    assert.ok(html.includes('Borrador'));
    assert.ok(html.includes('Publicado'));
    assert.ok(html.includes('(+1)'));
    assert.ok(html.includes('(−1)'));
  });

  it('la publicación nueva muestra un resumen y no una lista de cambios', () => {
    const html = Web._htmlPrevisualizacionWeb([], {
      estado_publicacion: 'publicado', titulo: 'Nueva', slug: 'nueva',
      media: { coverImage: { src: 'https://pub/x.jpg' }, gallery: [{ src: 'a' }, { src: 'b' }], videos: [] }
    }, true);
    assert.ok(html.includes('publicación nueva'));
    assert.ok(html.includes('Nueva'));
    assert.ok(html.includes('2 fotos'));
    assert.ok(html.includes('Publicado'));
  });

  it('pide confirmación con los cambios y respeta Cancelar', async () => {
    const prevSnap = Web._webSnapshot;
    const prevDash = global.Dashboard;
    const llamadas = [];
    global.Dashboard = {
      _confirmHtml: async (html, titulo, okLabel) => {
        llamadas.push({ html, titulo, okLabel });
        return llamadas.length === 1;
      }
    };
    Web._webSnapshot = { accion: 'saveWebAnimal', id: 'p1', datos: { titulo: 'Viejo' } };
    try {
      const datos = { titulo: 'Nuevo', estado_publicacion: 'publicado' };
      assert.equal(await Web._confirmarPrevisualizacionWeb(datos, 'saveWebAnimal'), true);
      assert.equal(llamadas.length, 1);
      assert.equal(llamadas[0].titulo, 'Cambios pendientes antes de publicar');
      assert.ok(llamadas[0].html.includes('Viejo'));
      assert.ok(llamadas[0].html.includes('Nuevo'));
      assert.equal(await Web._confirmarPrevisualizacionWeb(datos, 'saveWebAnimal'), false);
    } finally {
      Web._webSnapshot = prevSnap;
      global.Dashboard = prevDash;
    }
  });

  it('no pregunta si no hay cambios o si la acción no coincide', async () => {
    const prevSnap = Web._webSnapshot;
    const prevDash = global.Dashboard;
    let llamadas = 0;
    global.Dashboard = { _confirmHtml: async () => { llamadas += 1; return false; } };
    Web._webSnapshot = { accion: 'saveWebAnimal', id: 'p1', datos: { titulo: 'Igual', estado_publicacion: 'publicado' } };
    try {
      assert.equal(await Web._confirmarPrevisualizacionWeb({ titulo: 'Igual', estado_publicacion: 'publicado' }, 'saveWebAnimal'), true);
      assert.equal(llamadas, 0);
      assert.equal(await Web._confirmarPrevisualizacionWeb({ titulo: 'Otro', estado_publicacion: 'publicado' }, 'saveWebEvento'), true);
      assert.equal(llamadas, 0);
    } finally {
      Web._webSnapshot = prevSnap;
      global.Dashboard = prevDash;
    }
  });
});
