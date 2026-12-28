/**
 * Gestor web · importar fotos de la ficha del animal (usarFotosAnimalWeb).
 * Cubre la deduplicación por origen: importar las mismas fotos dos veces
 * no crea copias duplicadas.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const Web = require('../src/js/web.js');

function makeDoc(elements) {
  return { getElementById: id => (elements && elements[id]) || null };
}

function restoreDocument(prev) {
  if (prev === undefined) delete global.document;
  else global.document = prev;
}

describe('Web: usarFotosAnimalWeb deduplica por origen', () => {
  let prevDoc;
  let prevWebOrigen;
  let prevCopiando;
  let snackCalls;
  let copiarCalls;

  before(() => {
    prevDoc = global.document;
    prevWebOrigen = Web._webOrigen;
    prevCopiando = Web._copiandoFotos;
    snackCalls = [];
    copiarCalls = [];

    const ta = { value: '' };
    global.document = makeDoc({ 'web-galeria': ta });

    Web._webOrigen = { nombre: 'Luna', portada_url: 'https://animal/foto1.jpg', foto: '' };
    Web._copiandoFotos = false;
    Web._publicacionAbiertaId = () => 'pub-1';
    Web._guardarBorradorPortadaWeb = async () => 'pub-1';
    Web._copiarFotoAPublicacion = async (pubId, src, name) => {
      copiarCalls.push(src);
      return 'https://pub/' + encodeURIComponent(src.split('/').pop());
    };
    Web.ocultarImportarFotosWeb = () => {};
    Web._snack = (msg, kind) => { snackCalls.push({ msg, kind }); };
    Web._snackErr = () => {};
  });

  after(() => {
    restoreDocument(prevDoc);
    Web._webOrigen = prevWebOrigen;
    Web._copiandoFotos = prevCopiando;
  });

  it('primera importación crea una copia por foto con origen', async () => {
    const ta = global.document.getElementById('web-galeria');
    ta.value = '';
    snackCalls = [];
    copiarCalls = [];
    await Web.usarFotosAnimalWeb();
    const items = Web._leerGaleriaItems('web');
    // _fotosFichaAnimal devuelve portada + galería (aquí solo portada)
    assert.equal(items.length, 1);
    assert.equal(items[0].origen, 'https://animal/foto1.jpg');
    assert.match(items[0].src, /^https:\/\/pub\//);
    assert.equal(copiarCalls.length, 1);
  });

  it('segunda importación no crea copias ni items nuevos', async () => {
    const ta = global.document.getElementById('web-galeria');
    const antes = ta.value;
    snackCalls = [];
    copiarCalls = [];
    await Web.usarFotosAnimalWeb();
    const items = Web._leerGaleriaItems('web');
    assert.equal(items.length, 1);
    assert.equal(ta.value, antes);
    assert.equal(copiarCalls.length, 0);
    assert.ok(snackCalls.some(s => /ya están en la galería/.test(s.msg)));
  });
});
