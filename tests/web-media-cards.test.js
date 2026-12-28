/**
 * Gestor web · tarjetas visuales de media (Fase G): sync, edición, reorden y borrado.
 * Cubre los helpers que parsean/serializan entre tarjetas y textareas, y las
 * acciones de edición, movimiento y borrado por índice.
 * Ejecutar: npm test (node --test tests/*.test.js)
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Web = require('../src/js/web.js');
const DashboardWeb = require('../src/js/dashboard-web.js');

function makeDoc(elements) {
  return { getElementById: id => (elements && elements[id]) || null };
}

function makeEl(attrs) {
  return {
    getAttribute: name => (attrs && Object.prototype.hasOwnProperty.call(attrs, name)) ? attrs[name] : null,
    closest: () => null,
    value: ''
  };
}

function restoreDocument(prev) {
  if (prev === undefined) delete global.document;
  else global.document = prev;
}

describe('Web: media cards sync (galería)', () => {
  it('_parseGaleriaTexto / _serializarGaleria ida y vuelta', () => {
    const texto = 'https://a.jpg|Alt A|Pie A\nhttps://b.jpg';
    const items = Web._parseGaleriaTexto(texto);
    assert.equal(items.length, 2);
    assert.equal(items[0].src, 'https://a.jpg');
    assert.equal(items[0].alt, 'Alt A');
    assert.equal(items[0].caption, 'Pie A');
    assert.equal(items[1].alt, '');
    assert.equal(Web._serializarGaleria(items), 'https://a.jpg|Alt A|Pie A\nhttps://b.jpg');
  });

  it('parseGaleria guarda el origen en el campo final sin contaminar el pie', () => {
    const items = Web.parseGaleria('https://p.jpg|Alt|Pie | con pipe|@https://animal/f.jpg', 'Luna');
    assert.equal(items[0].caption, 'Pie | con pipe');
    assert.equal(items[0].origen, 'https://animal/f.jpg');
    const sinOrigen = Web.parseGaleria('https://p2.jpg|Alt|Pie', 'Luna');
    assert.equal('origen' in sinOrigen[0], false);
    assert.equal(Web._parseGaleriaTexto('https://p.jpg|Alt|Pie | con pipe|@https://animal/f.jpg')[0].origen, 'https://animal/f.jpg');
  });

  it('archivosUnicosMedia quita repetidos de la misma selección', () => {
    const a = { name: 'foto.jpg', size: 100, lastModified: 5 };
    const b = { name: 'foto.jpg', size: 100, lastModified: 5 };
    const c = { name: 'otra.jpg', size: 100, lastModified: 5 };
    const res = Web.archivosUnicosMedia([a, b, c]);
    assert.equal(res.unicos.length, 2);
    assert.deepEqual(res.duplicados, ['foto.jpg']);
  });

  it('_leerGaleriaItems lee el textarea y _escribirGaleriaItems lo actualiza', () => {
    const prev = global.document;
    const ta = { value: 'https://a.jpg|Alt' };
    const cont = { innerHTML: '', querySelectorAll: () => [] };
    global.document = makeDoc({ 'web-galeria': ta, 'web-galeria-cards': cont });
    try {
      const leidos = Web._leerGaleriaItems('web');
      assert.equal(leidos.length, 1);
      assert.equal(leidos[0].src, 'https://a.jpg');
      Web._escribirGaleriaItems('web', [{ src: 'https://b.jpg', alt: 'B', caption: 'Pie B' }]);
      assert.equal(ta.value, 'https://b.jpg|B|Pie B');
      assert.match(cont.innerHTML, /https:\/\/b\.jpg/);
    } finally {
      restoreDocument(prev);
    }
  });

  it('_pintarMediaFormulario renderiza las tres secciones', () => {
    const prev = global.document;
    const g = { value: 'https://a.jpg' };
    const v = { value: 'T|https://v.mp4' };
    const d = { value: 'Doc|https://d.pdf' };
    const cg = { innerHTML: '', querySelectorAll: () => [] };
    const cv = { innerHTML: '', querySelectorAll: () => [] };
    const cd = { innerHTML: '', querySelectorAll: () => [] };
    global.document = makeDoc({
      'web-galeria': g, 'web-galeria-cards': cg,
      'web-videos': v, 'web-videos-cards': cv,
      'web-docs': d, 'web-docs-cards': cd,
      'web-media-lista': { innerHTML: '' }
    });
    try {
      Web._pintarMediaFormulario('web');
      assert.match(cg.innerHTML, /https:\/\/a\.jpg/);
      assert.match(cv.innerHTML, /https:\/\/v\.mp4/);
      assert.match(cd.innerHTML, /https:\/\/d\.pdf/);
    } finally {
      restoreDocument(prev);
    }
  });
});

describe('Web: media cards sync (vídeos y documentos)', () => {
  it('vídeos: parse/serialize y round trip', () => {
    const texto = 'Presentación|https://youtu.be/abc\nVimeo|https://vimeo.com/1';
    const items = Web._parseVideosTexto(texto);
    assert.equal(items.length, 2);
    assert.equal(items[0].provider, 'youtube');
    assert.equal(items[1].provider, 'vimeo');
    assert.equal(Web._serializarVideos(items), 'Presentación|https://youtu.be/abc\nVimeo|https://vimeo.com/1');
  });

  it('_prepararSeccionesPublicacion conserva data-media-unificado en la sección de galería', () => {
    // Regresión: al convertir el <details> de galería en sección se perdía la
    // marca y el editor dejaba de pintar la lista mezclada de fotos y vídeos.
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', 'web.js'), 'utf8');
    assert.match(src, /bloque\.dataset\.mediaUnificado === '1'\) section\.dataset\.mediaUnificado = '1'/);
  });

  it('vídeos: order opcional en texto y payload; los antiguos no lo llevan', () => {
    const items = Web._parseVideosTexto('Presentación|https://youtu.be/abc|0.5\nVimeo|https://vimeo.com/1');
    assert.equal(items[0].order, 0.5);
    assert.equal('order' in items[1], false);
    assert.equal(Web._serializarVideos(items), 'Presentación|https://youtu.be/abc|0.5\nVimeo|https://vimeo.com/1');
    assert.equal('order' in Web.parseVideos('Vimeo|https://vimeo.com/1')[0], false);
    assert.equal(Web.parseVideos('Vimeo|https://vimeo.com/1|-0.5')[0].order, -0.5);
  });

  it('galería mezclada: ordena fotos y vídeos con order y mueve una pieza en la lista', () => {
    const prev = global.document;
    const gal = { value: 'a.jpg|A\nb.jpg|B' };
    const vid = { value: 'V1|https://youtu.be/x|0.5\nV2|https://youtu.be/y|1.5' };
    global.document = makeDoc({ 'web-galeria': gal, 'web-videos': vid });
    try {
      const piezas = Web._leerPiezasGaleria('web');
      assert.deepEqual(piezas.map(p => p.tipo + ':' + (p.item.src || p.item.title)), ['foto:a.jpg', 'video:V1', 'foto:b.jpg', 'video:V2']);
      // Sube V1 al principio (índice 1 -> 0).
      const el = makeEl({ 'data-prefijo': 'web', 'data-arg0': '1', 'data-arg1': '-1' });
      Web.moverPiezaGaleriaWeb(el);
      assert.equal(gal.value, 'a.jpg|A\nb.jpg|B');
      assert.equal(vid.value, 'V1|https://youtu.be/x|-0.5\nV2|https://youtu.be/y|1.5');
      const despues = Web._leerPiezasGaleria('web');
      assert.deepEqual(despues.map(p => p.tipo + ':' + (p.item.src || p.item.title)), ['video:V1', 'foto:a.jpg', 'foto:b.jpg', 'video:V2']);
    } finally {
      restoreDocument(prev);
    }
  });

  it('documentos: parse/serialize y round trip', () => {
    const texto = 'Contrato|https://x/a.pdf\nActa | https://x/b.pdf';
    const items = Web._parseDocsTexto(texto);
    assert.equal(items.length, 2);
    assert.equal(items[0].name, 'Contrato');
    assert.equal(items[1].name, 'Acta');
    assert.equal(Web._serializarDocs(items), 'Contrato|https://x/a.pdf\nActa|https://x/b.pdf');
  });

  it('_leer/_escribir videos y docs actualizan textarea y tarjetas', () => {
    const prev = global.document;
    const vt = { value: '' };
    const dt = { value: '' };
    const vc = { innerHTML: '', querySelectorAll: () => [] };
    const dc = { innerHTML: '', querySelectorAll: () => [] };
    global.document = makeDoc({ 'we-videos': vt, 'we-videos-cards': vc, 'we-docs': dt, 'we-docs-cards': dc });
    try {
      Web._escribirVideosItems('we', [{ title: 'T', url: 'https://v.mp4' }]);
      assert.equal(vt.value, 'T|https://v.mp4');
      assert.match(vc.innerHTML, /https:\/\/v\.mp4/);
      Web._escribirDocsItems('we', [{ name: 'Doc', url: 'https://d.pdf' }]);
      assert.equal(dt.value, 'Doc|https://d.pdf');
      assert.match(dc.innerHTML, /https:\/\/d\.pdf/);
      assert.equal(Web._leerVideosItems('we').length, 1);
      assert.equal(Web._leerDocsItems('we').length, 1);
    } finally {
      restoreDocument(prev);
    }
  });
});

describe('Web: edición de tarjetas de media', () => {
  it('editarAltGaleriaWeb y editarCaptionGaleriaWeb actualizan el textarea sin re-render', () => {
    const prev = global.document;
    const ta = { value: 'https://a.jpg|Alt viejo|Pie viejo' };
    global.document = makeDoc({ 'web-galeria': ta });
    try {
      const elAlt = makeEl({ 'data-prefijo': 'web', 'data-arg0': '0' });
      elAlt.value = 'Alt nuevo';
      Web.editarAltGaleriaWeb(elAlt);
      assert.equal(ta.value, 'https://a.jpg|Alt nuevo|Pie viejo');

      const elCap = makeEl({ 'data-prefijo': 'web', 'data-arg0': '0' });
      elCap.value = 'Pie nuevo';
      Web.editarCaptionGaleriaWeb(elCap);
      assert.equal(ta.value, 'https://a.jpg|Alt nuevo|Pie nuevo');
    } finally {
      restoreDocument(prev);
    }
  });

  it('editarAlt/Caption con índice fuera de rango no toca el textarea', () => {
    const prev = global.document;
    const ta = { value: 'https://a.jpg|Alt' };
    global.document = makeDoc({ 'web-galeria': ta });
    try {
      const el = makeEl({ 'data-prefijo': 'web', 'data-arg0': '5' });
      el.value = 'X';
      Web.editarAltGaleriaWeb(el);
      assert.equal(ta.value, 'https://a.jpg|Alt');
      Web.editarCaptionGaleriaWeb(el);
      assert.equal(ta.value, 'https://a.jpg|Alt');
    } finally {
      restoreDocument(prev);
    }
  });

  it('vídeos: editar título y URL', () => {
    const prev = global.document;
    const ta = { value: 'T viejo|https://v.mp4' };
    global.document = makeDoc({ 'we-videos': ta });
    try {
      const elT = makeEl({ 'data-prefijo': 'we', 'data-arg0': '0' });
      elT.value = 'T nuevo';
      Web.editarTituloVideosWeb(elT);
      assert.equal(ta.value, 'T nuevo|https://v.mp4');

      const elU = makeEl({ 'data-prefijo': 'we', 'data-arg0': '0' });
      elU.value = 'https://w.mp4';
      Web.editarUrlVideosWeb(elU);
      assert.equal(ta.value, 'T nuevo|https://w.mp4');
    } finally {
      restoreDocument(prev);
    }
  });

  it('documentos: editar nombre y URL', () => {
    const prev = global.document;
    const ta = { value: 'Doc viejo|https://d.pdf' };
    global.document = makeDoc({ 'we-docs': ta });
    try {
      const elN = makeEl({ 'data-prefijo': 'we', 'data-arg0': '0' });
      elN.value = 'Doc nuevo';
      Web.editarNombreDocsWeb(elN);
      assert.equal(ta.value, 'Doc nuevo|https://d.pdf');

      const elU = makeEl({ 'data-prefijo': 'we', 'data-arg0': '0' });
      elU.value = 'https://e.pdf';
      Web.editarUrlDocsWeb(elU);
      assert.equal(ta.value, 'Doc nuevo|https://e.pdf');
    } finally {
      restoreDocument(prev);
    }
  });
});

describe('Web: reordenación de tarjetas de media', () => {
  it('moverGaleriaWeb intercambia y persiste', () => {
    const prev = global.document;
    const ta = { value: 'a.jpg\nb.jpg\nc.jpg' };
    const cont = { innerHTML: '', querySelectorAll: () => [] };
    global.document = makeDoc({ 'web-galeria': ta, 'web-galeria-cards': cont });
    try {
      const el = makeEl({ 'data-prefijo': 'web', 'data-arg0': '1', 'data-arg1': '-1' });
      Web.moverGaleriaWeb(el);
      assert.equal(ta.value, 'b.jpg\na.jpg\nc.jpg');
      assert.match(cont.innerHTML, /b\.jpg/);
    } finally {
      restoreDocument(prev);
    }
  });

  it('moverGaleriaWeb con movimiento inválido no cambia nada', () => {
    const prev = global.document;
    const ta = { value: 'a.jpg\nb.jpg' };
    const cont = { innerHTML: '', querySelectorAll: () => [] };
    global.document = makeDoc({ 'web-galeria': ta, 'web-galeria-cards': cont });
    try {
      const el = makeEl({ 'data-prefijo': 'web', 'data-arg0': '0', 'data-arg1': '-1' });
      Web.moverGaleriaWeb(el);
      assert.equal(ta.value, 'a.jpg\nb.jpg');
    } finally {
      restoreDocument(prev);
    }
  });

  it('moverVideosWeb y moverDocsWeb reordenan', () => {
    const prev = global.document;
    const vt = { value: 'A|https://a.mp4\nB|https://b.mp4' };
    const dt = { value: 'X|https://x.pdf\nY|https://y.pdf' };
    const vc = { innerHTML: '', querySelectorAll: () => [] };
    const dc = { innerHTML: '', querySelectorAll: () => [] };
    global.document = makeDoc({ 'we-videos': vt, 'we-videos-cards': vc, 'we-docs': dt, 'we-docs-cards': dc });
    try {
      const elV = makeEl({ 'data-prefijo': 'we', 'data-arg0': '1', 'data-arg1': '-1' });
      Web.moverVideosWeb(elV);
      assert.equal(vt.value, 'B|https://b.mp4\nA|https://a.mp4');

      const elD = makeEl({ 'data-prefijo': 'we', 'data-arg0': '0', 'data-arg1': '1' });
      Web.moverDocsWeb(elD);
      assert.equal(dt.value, 'Y|https://y.pdf\nX|https://x.pdf');
    } finally {
      restoreDocument(prev);
    }
  });
});

describe('Web: borrado de tarjetas de media', () => {
  it('borrarGaleriaWeb elimina por índice y re-renderiza', () => {
    const prev = global.document;
    const ta = { value: 'a.jpg\nb.jpg\nc.jpg' };
    const cont = { innerHTML: '', querySelectorAll: () => [] };
    global.document = makeDoc({ 'web-galeria': ta, 'web-galeria-cards': cont });
    try {
      const el = makeEl({ 'data-prefijo': 'web', 'data-arg0': '1' });
      Web.borrarGaleriaWeb(el);
      assert.equal(ta.value, 'a.jpg\nc.jpg');
    } finally {
      restoreDocument(prev);
    }
  });

  it('borrarGaleriaWeb con índice inválido no cambia nada', () => {
    const prev = global.document;
    const ta = { value: 'a.jpg\nb.jpg' };
    const cont = { innerHTML: '', querySelectorAll: () => [] };
    global.document = makeDoc({ 'web-galeria': ta, 'web-galeria-cards': cont });
    try {
      const el = makeEl({ 'data-prefijo': 'web', 'data-arg0': '9' });
      Web.borrarGaleriaWeb(el);
      assert.equal(ta.value, 'a.jpg\nb.jpg');
    } finally {
      restoreDocument(prev);
    }
  });

  it('borrarVideosWeb y borrarDocsWeb eliminan por índice', () => {
    const prev = global.document;
    const vt = { value: 'A|https://a.mp4\nB|https://b.mp4' };
    const dt = { value: 'X|https://x.pdf\nY|https://y.pdf' };
    const vc = { innerHTML: '', querySelectorAll: () => [] };
    const dc = { innerHTML: '', querySelectorAll: () => [] };
    global.document = makeDoc({ 'we-videos': vt, 'we-videos-cards': vc, 'we-docs': dt, 'we-docs-cards': dc });
    try {
      Web.borrarVideosWeb(makeEl({ 'data-prefijo': 'we', 'data-arg0': '0' }));
      assert.equal(vt.value, 'B|https://b.mp4');
      Web.borrarDocsWeb(makeEl({ 'data-prefijo': 'we', 'data-arg0': '1' }));
      assert.equal(dt.value, 'X|https://x.pdf');
    } finally {
      restoreDocument(prev);
    }
  });
});

describe('Web: añadir por URL y portada desde galería', () => {
  it('confirmarUrlGaleriaWeb añade y limpia el input', () => {
    const prev = global.document;
    const ta = { value: 'https://a.jpg' };
    const input = { value: '  https://b.jpg  ' };
    const cont = { innerHTML: '', querySelectorAll: () => [] };
    global.document = makeDoc({ 'web-galeria': ta, 'web-galeria-cards': cont, 'web-galeria-url-add': input });
    try {
      Web.confirmarUrlGaleriaWeb(makeEl({ 'data-prefijo': 'web' }));
      assert.equal(ta.value, 'https://a.jpg\nhttps://b.jpg');
      assert.equal(input.value, '');
    } finally {
      restoreDocument(prev);
    }
  });

  it('confirmarUrlVideosWeb y confirmarUrlDocsWeb añaden con nombre por defecto', () => {
    const prev = global.document;
    const vt = { value: '' };
    const dt = { value: '' };
    const vi = { value: 'https://v.mp4' };
    const di = { value: 'https://d.pdf' };
    const vc = { innerHTML: '', querySelectorAll: () => [] };
    const dc = { innerHTML: '', querySelectorAll: () => [] };
    global.document = makeDoc({
      'we-videos': vt, 'we-videos-cards': vc, 'we-videos-url-add': vi,
      'we-docs': dt, 'we-docs-cards': dc, 'we-docs-url-add': di
    });
    try {
      Web.confirmarUrlVideosWeb(makeEl({ 'data-prefijo': 'we' }));
      assert.equal(vt.value, 'Vídeo 1|https://v.mp4');
      assert.equal(vi.value, '');
      Web.confirmarUrlDocsWeb(makeEl({ 'data-prefijo': 'we' }));
      assert.equal(dt.value, 'Documento 1|https://d.pdf');
      assert.equal(di.value, '');
    } finally {
      restoreDocument(prev);
    }
  });

  it('ponerPortadaGaleriaWeb actualiza portada, alt y preview', () => {
    const prev = global.document;
    const ta = { value: 'https://img.jpg|Alt texto' };
    const cover = { value: '' };
    const coverAlt = { value: '   ' };
    const actual = { src: '' };
    global.document = makeDoc({ 'web-galeria': ta, 'web-cover': cover, 'web-cover-alt': coverAlt, 'web-portada-actual': actual });
    const prevSnack = Web._snack;
    Web._snack = () => {};
    try {
      Web.ponerPortadaGaleriaWeb(makeEl({ 'data-prefijo': 'web', 'data-arg0': '0' }));
      assert.equal(cover.value, 'https://img.jpg');
      assert.equal(coverAlt.value, 'Alt texto');
      assert.equal(actual.src, 'https://img.jpg');
    } finally {
      Web._snack = prevSnack;
      restoreDocument(prev);
    }
  });

  it('ponerPortadaVideosWeb actualiza portada con el vídeo', () => {
    const prev = global.document;
    const ta = { value: 'Título|https://v.mp4' };
    const cover = { value: '' };
    const coverAlt = { value: '   ' };
    const actual = { src: '' };
    global.document = makeDoc({ 'we-videos': ta, 'we-cover': cover, 'we-cover-alt': coverAlt, 'we-portada-actual': actual });
    const prevSnack = Web._snack;
    Web._snack = () => {};
    try {
      Web.ponerPortadaVideosWeb(makeEl({ 'data-prefijo': 'we', 'data-arg0': '0' }));
      assert.equal(cover.value, 'https://v.mp4');
      assert.equal(coverAlt.value, 'Título');
      assert.equal(actual.src, 'https://v.mp4');
    } finally {
      Web._snack = prevSnack;
      restoreDocument(prev);
    }
  });

});

describe('Web: portada del formulario', () => {
  it('pinta el thumbnail de un archivo de Drive sin cambiar la URL guardada', () => {
    const file = 'https://drive.google.com/file/d/1cFdhlJ_6fo3LCFJ7lgm54U6Pu9vFgDAZ/view?usp=drivesdk';
    const html = Web._portadaBasicaHtml('web', { src: file, alt: 'Fidel' }, '', '', '', '', {});
    assert.match(html, /id="web-portada-actual" src="https:\/\/drive\.google\.com\/thumbnail\?id=1cFdhlJ_6fo3LCFJ7lgm54U6Pu9vFgDAZ&amp;sz=w1200"/);
    assert.match(html, /id="web-cover" class="form-input" value="https:\/\/drive\.google\.com\/file\/d\/1cFdhlJ_6fo3LCFJ7lgm54U6Pu9vFgDAZ\/view\?usp=drivesdk"/);
  });

  it('al subir una portada, el campo conserva la URL y la vista previa usa el thumbnail', () => {
    const prev = global.document;
    const file = 'https://drive.google.com/file/d/1cFdhlJ_6fo3LCFJ7lgm54U6Pu9vFgDAZ/view?usp=drivesdk';
    const campo = { value: '' };
    const alt = { value: 'Fidel' };
    const actual = { src: '', hidden: true };
    global.document = makeDoc({ 'web-cover-alt': alt, 'web-portada-actual': actual });
    try {
      Web._anadirMedia(campo, 'portada', { url: file }, 'fidel.jpg', 'web');
      assert.equal(campo.value, file);
      assert.equal(actual.src, 'https://drive.google.com/thumbnail?id=1cFdhlJ_6fo3LCFJ7lgm54U6Pu9vFgDAZ&sz=w1200');
      assert.equal(actual.hidden, false);
    } finally {
      restoreDocument(prev);
    }
  });

  it('la vista previa completa pinta el thumbnail de la portada de Drive', () => {
    const html = Web._cabeceraPreviewPublicacion({
      portada: 'https://drive.google.com/file/d/1cFdhlJ_6fo3LCFJ7lgm54U6Pu9vFgDAZ/view?usp=drivesdk',
      titulo: 'Fidel'
    });
    assert.match(html, /src="https:\/\/drive\.google\.com\/thumbnail\?id=1cFdhlJ_6fo3LCFJ7lgm54U6Pu9vFgDAZ&amp;sz=w1200"/);
  });

  it('la portada desde la galería también previsualiza el thumbnail de Drive', () => {
    const prev = global.document;
    const file = 'https://drive.google.com/file/d/1cFdhlJ_6fo3LCFJ7lgm54U6Pu9vFgDAZ/view?usp=drivesdk';
    const ta = { value: file + '|Alt texto' };
    const cover = { value: '' };
    const coverAlt = { value: '' };
    const actual = { src: '' };
    global.document = makeDoc({ 'web-galeria': ta, 'web-cover': cover, 'web-cover-alt': coverAlt, 'web-portada-actual': actual });
    const prevSnack = Web._snack;
    Web._snack = () => {};
    try {
      Web.ponerPortadaGaleriaWeb(makeEl({ 'data-prefijo': 'web', 'data-arg0': '0' }));
      assert.equal(cover.value, file);
      assert.equal(actual.src, 'https://drive.google.com/thumbnail?id=1cFdhlJ_6fo3LCFJ7lgm54U6Pu9vFgDAZ&sz=w1200');
    } finally {
      Web._snack = prevSnack;
      restoreDocument(prev);
    }
  });
});

describe('Web: botón de subir portada y miniaturas', () => {
  it('abre el input de portada del formulario indicado (recuerdos/eventos: we)', () => {
    const prev = global.document;
    let abierto = '';
    const inputs = {
      'we-file-portada': { click: () => { abierto = 'we'; } },
      'web-file-portada': { click: () => { abierto = 'web'; } }
    };
    global.document = { getElementById: id => inputs[id] || null };
    try {
      Web.subirPortadaWeb('we');
      assert.equal(abierto, 'we');
      abierto = '';
      Web.subirPortadaWeb(makeEl({ 'data-arg0': 'we' }));
      assert.equal(abierto, 'we');
      abierto = '';
      Web.subirPortadaWeb('web');
      assert.equal(abierto, 'web');
    } finally {
      restoreDocument(prev);
    }
  });

  it('_miniaturaMedia baja el tamaño de los enlaces de Drive para listas', () => {
    assert.equal(
      Web._miniaturaMedia('https://drive.google.com/thumbnail?id=ABC&sz=w1600', 160),
      'https://drive.google.com/thumbnail?id=ABC&sz=w160'
    );
    assert.equal(Web._miniaturaMedia('https://ejemplo.com/foto.jpg', 160), 'https://ejemplo.com/foto.jpg');
    assert.equal(Web._miniaturaMedia('https://drive.google.com/drive/folders/XYZ', 160), '');
  });
});

describe('Web: delegaciones de media en DashboardWeb', () => {
  it('todas las acciones de tarjetas de media existen en Web y DashboardWeb', () => {
    const acciones = {
      moverGaleriaWeb: 'moverGaleriaWeb',
      moverPiezaGaleriaWeb: 'moverPiezaGaleriaWeb',
      borrarGaleriaWeb: 'borrarGaleriaWeb',
      editarAltGaleriaWeb: 'editarAltGaleriaWeb',
      editarCaptionGaleriaWeb: 'editarCaptionGaleriaWeb',
      confirmarUrlGaleriaWeb: 'confirmarUrlGaleriaWeb',
      ponerPortadaGaleriaWeb: 'ponerPortadaGaleriaWeb',
      ponerPortadaVideosWeb: 'ponerPortadaVideosWeb',
      moverVideosWeb: 'moverVideosWeb',
      borrarVideosWeb: 'borrarVideosWeb',
      editarTituloVideosWeb: 'editarTituloVideosWeb',
      editarUrlVideosWeb: 'editarUrlVideosWeb',
      confirmarUrlVideosWeb: 'confirmarUrlVideosWeb',
      moverDocsWeb: 'moverDocsWeb',
      borrarDocsWeb: 'borrarDocsWeb',
      editarNombreDocsWeb: 'editarNombreDocsWeb',
      editarUrlDocsWeb: 'editarUrlDocsWeb',
      confirmarUrlDocsWeb: 'confirmarUrlDocsWeb'
    };
    Object.keys(acciones).forEach(accion => {
      assert.equal(typeof DashboardWeb[accion], 'function', 'falta la acción delegada ' + accion);
      assert.equal(typeof Web[acciones[accion]], 'function', 'falta Web.' + acciones[accion]);
    });
  });
});


describe('Web: grupos y eventos bajo demanda', () => {
  it('la pestaña secundaria muestra esqueleto mientras no se ha pedido', () => {
    const ctx = Object.assign({}, Web, {
      tab: 'evento',
      _pendienteSecundario: true,
      _secundarioCargado: false,
      eventos: []
    });
    const html = ctx._tabla();
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /Cargando los eventos/);
    assert.ok(!/No hay eventos/.test(html), 'no debe anunciar vacío antes de cargar');
  });

  it('al abrir la pestaña se piden eventos y grupos una sola vez', async () => {
    const prevApi = global.API;
    let eventos = 0;
    let grupos = 0;
    global.API = {
      getWebEventos: async () => { eventos += 1; return { data: [] }; },
      getWebGrupos: async () => { grupos += 1; return { data: [] }; }
    };
    const ctx = Object.assign({}, Web, {
      _secundarioP: null,
      _secundarioCargado: false,
      _pendienteSecundario: true,
      _req: 1,
      tab: 'grupo'
    });
    try {
      const [a, b] = await Promise.all([ctx.cargarSecundario(), ctx.cargarSecundario()]);
      assert.equal(a, true);
      assert.equal(b, true);
      assert.equal(eventos, 1);
      assert.equal(grupos, 1);
      assert.equal(ctx._secundarioCargado, true);
      assert.equal(ctx._pendienteSecundario, false);
    } finally {
      if (prevApi === undefined) delete global.API; else global.API = prevApi;
    }
  });
});
describe('Web: recorte pendiente de portada antes de guardar', () => {
  it('marca el recorte como cambiado solo cuando cambian posición o zoom', () => {
    const prevDoc = global.document;
    const prevAjuste = Web._portadaAjuste;
    global.document = { getElementById: () => null };
    Web._portadaAjuste = { prefijo: 'web', src: 'x', x: 50, y: 50, zoom: 100, ratio: 1.3333333, cambiado: false };
    try {
      Web._webPortadaSet('web', 50, 50);
      assert.equal(Web._portadaAjuste.cambiado, false);
      Web._webPortadaSet('web', 60, 50);
      assert.equal(Web._portadaAjuste.cambiado, true);
      Web._portadaAjuste.cambiado = false;
      Web._webPortadaZoom('web', 100);
      assert.equal(Web._portadaAjuste.cambiado, false);
      Web._webPortadaZoom('web', 120);
      assert.equal(Web._portadaAjuste.cambiado, true);
    } finally {
      Web._portadaAjuste = prevAjuste;
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
    }
  });

  it('aplica el recorte pendiente antes de guardar si el usuario lo cambió', async () => {
    const prevDoc = global.document;
    const prevAjuste = Web._portadaAjuste;
    const prevAplicar = Web.aplicarAjustePortadaWeb;
    const prevSnack = Web._snack;
    const prevAplicando = Web._portadaAplicando;
    let llamada = null;
    const editor = { hidden: false, isConnected: true };
    const btn = { getAttribute: n => (n === 'data-arg1' ? 'pub_1' : null) };
    const form = { contains: el => el === editor, querySelector: () => btn };
    global.document = { getElementById: id => (id === 'web-portada-editor' ? editor : null) };
    Web._portadaAjuste = { prefijo: 'web', src: 'x', x: 60, y: 50, zoom: 100, ratio: 1.3333333, cambiado: true };
    Web._portadaAplicando = false;
    Web._snack = () => {};
    Web.aplicarAjustePortadaWeb = async (p, id) => { llamada = { p, id }; Web._portadaAjuste = null; };
    try {
      const ok = await Web._aplicarRecortePendienteAntesDeGuardar(form);
      assert.equal(ok, true);
      assert.deepEqual(llamada, { p: 'web', id: 'pub_1' });
    } finally {
      Web.aplicarAjustePortadaWeb = prevAplicar;
      Web._snack = prevSnack;
      Web._portadaAjuste = prevAjuste;
      Web._portadaAplicando = prevAplicando;
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
    }
  });

  it('no aplica nada si no se tocó el recorte y bloquea el guardado si falla', async () => {
    const prevDoc = global.document;
    const prevAjuste = Web._portadaAjuste;
    const prevAplicar = Web.aplicarAjustePortadaWeb;
    const prevSnack = Web._snack;
    const prevAplicando = Web._portadaAplicando;
    let llamadas = 0;
    const editor = { hidden: false, isConnected: true };
    const form = { contains: el => el === editor, querySelector: () => ({ getAttribute: () => '' }) };
    global.document = { getElementById: id => (id === 'web-portada-editor' ? editor : null) };
    Web._portadaAplicando = false;
    Web._snack = () => {};
    Web.aplicarAjustePortadaWeb = async () => { llamadas += 1; };
    try {
      Web._portadaAjuste = { prefijo: 'web', src: 'x', x: 50, y: 50, zoom: 100, ratio: 1.3333333, cambiado: false };
      assert.equal(await Web._aplicarRecortePendienteAntesDeGuardar(form), true);
      assert.equal(llamadas, 0);
      Web._portadaAjuste = { prefijo: 'web', src: 'x', x: 60, y: 50, zoom: 100, ratio: 1.3333333, cambiado: true };
      assert.equal(await Web._aplicarRecortePendienteAntesDeGuardar(form), false, 'si el recorte falla, el guardado se detiene');
      assert.equal(llamadas, 1);
    } finally {
      Web.aplicarAjustePortadaWeb = prevAplicar;
      Web._snack = prevSnack;
      Web._portadaAjuste = prevAjuste;
      Web._portadaAplicando = prevAplicando;
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
    }
  });
});

describe('Web: subirMediaWeb usa subida directa para portada, galería y vídeo', () => {
  it('manda destino web-documento con el tipo, valida el límite y rellena el campo', async () => {
    const prevSub = global.SubidasDrive;
    const prevApi = global.API;
    const prevDoc = global.document;
    const prevDash = global.Dashboard;
    const MB = 1024 * 1024;
    const llamadas = [];
    global.Dashboard = undefined;
    global.SubidasDrive = {
      disponible: () => true,
      limitePara: (destino, mime) => mime.indexOf('video/') === 0 ? 15 * MB : 10 * MB,
      esFallback: () => false,
      subir: async (file, meta) => {
        llamadas.push({ file, meta });
        return { data: { fileId: 'F_' + file.name, nombre: 'x', tipo: meta.tipo, url: 'https://drive.example/' + file.name } };
      }
    };
    global.API = { subirMediaWeb: async () => { throw new Error('no debe usar base64'); } };
    try {
      const casos = [
        { tipo: 'portada', campo: 'web-cover', file: { name: 'portada.jpg', type: 'image/jpeg', size: MB }, espera: /https:\/\/drive\.example\/portada\.jpg/ },
        { tipo: 'galeria', campo: 'web-galeria', file: { name: 'foto.jpg', type: 'image/jpeg', size: MB }, espera: /https:\/\/drive\.example\/foto\.jpg/ },
        { tipo: 'video', campo: 'web-videos', file: { name: 'clip.mp4', type: 'video/mp4', size: MB }, espera: /https:\/\/drive\.example\/clip\.mp4/ }
      ];
      for (const c of casos) {
        const campo = { value: '' };
        global.document = {
          getElementById: id => (id === c.campo ? campo : null),
          querySelector: () => null
        };
        const ctx = Object.assign({}, Web, {
          _pintarMediaFormulario: () => {},
          _snack: () => {},
          _snackErr: () => {}
        });
        await ctx.subirMediaWeb({ files: [c.file], value: 'x' }, c.tipo, 'web', 'P1');
        const ultima = llamadas[llamadas.length - 1];
        assert.equal(ultima.meta.destino, 'web-documento');
        assert.equal(ultima.meta.tipo, c.tipo);
        assert.equal(ultima.meta.publicacion_id, 'P1');
        assert.match(campo.value, c.espera);
      }
      const antes = llamadas.length;
      const campo = { value: '' };
      global.document = { getElementById: id => (id === 'web-galeria' ? campo : null), querySelector: () => null };
      const avisos = [];
      const ctx = Object.assign({}, Web, {
        _pintarMediaFormulario: () => {},
        _snack: (m, t) => avisos.push([m, t]),
        _snackErr: (e, m) => avisos.push([m, 'error'])
      });
      await ctx.subirMediaWeb({ files: [{ name: 'grande.jpg', type: 'image/jpeg', size: 11 * MB }], value: 'x' }, 'galeria', 'web', 'P1');
      assert.equal(llamadas.length, antes);
      assert.match(avisos.map(a => a[0]).join(' '), /supera el máximo de 10 MB/);
      // El aviso concreto del límite es el que queda a la vista (no lo pisa el genérico).
      assert.match(avisos[avisos.length - 1][0], /supera el máximo de 10 MB/);
      assert.equal(avisos[avisos.length - 1][1], 'warning');
      assert.doesNotMatch(avisos[avisos.length - 1][0], /No se subió ningún archivo/);
    } finally {
      if (prevSub === undefined) delete global.SubidasDrive; else global.SubidasDrive = prevSub;
      if (prevApi === undefined) delete global.API; else global.API = prevApi;
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
      if (prevDash === undefined) delete global.Dashboard; else global.Dashboard = prevDash;
    }
  });

  it('rechaza un tipo que no va con el campo y cae a base64 si la directa está apagada', async () => {
    const prevSub = global.SubidasDrive;
    const prevApi = global.API;
    const prevDoc = global.document;
    const prevDash = global.Dashboard;
    const MB = 1024 * 1024;
    let directas = 0;
    let base64 = 0;
    global.Dashboard = undefined;
    global.SubidasDrive = {
      disponible: () => true,
      mimeDeArchivo: f => f.type || 'application/octet-stream',
      limitePara: (destino, mime, tipo) => {
        if (tipo === 'video') return 15 * MB;
        if (tipo === 'documento') return mime === 'application/pdf' ? 100 * MB : 10 * MB;
        return 10 * MB;
      },
      esFallback: e => !!(e && e.code === 'SUBIDA_DESACTIVADA'),
      subir: async () => {
        directas++;
        const e = new Error('apagada');
        e.code = 'SUBIDA_DESACTIVADA';
        throw e;
      }
    };
    global.API = {
      subirMediaWeb: async (pubId, tipo, b64, nombre) => {
        base64++;
        return { data: { nombre, tipo, url: 'https://drive.example/' + nombre } };
      }
    };
    try {
      const avisos = [];
      const campo = { value: '' };
      global.document = {
        getElementById: id => ((id === 'web-galeria' || id === 'web-docs') ? campo : null),
        querySelector: () => null
      };
      const ctx = Object.assign({}, Web, {
        _pintarMediaFormulario: () => {},
        _leerArchivoBase64: async () => 'QUJD',
        _snack: (m, t) => avisos.push([m, t]),
        _snackErr: (e, m) => avisos.push([m + (e && e.message ? e.message : ''), 'error'])
      });
      await ctx.subirMediaWeb({ files: [{ name: 'info.pdf', type: 'application/pdf', size: MB }], value: 'x' }, 'galeria', 'web', 'P1');
      assert.equal(directas, 0);
      assert.equal(base64, 0);
      assert.match(avisos.map(a => a[0]).join(' '), /no es un tipo de archivo válido/);
      assert.match(avisos[avisos.length - 1][0], /no es un tipo de archivo válido/);
      assert.doesNotMatch(avisos[avisos.length - 1][0], /No se subió ningún archivo/);

      await ctx.subirMediaWeb({ files: [{ name: 'foto.jpg', type: 'image/jpeg', size: MB }], value: 'x' }, 'galeria', 'web', 'P1');
      assert.equal(directas, 1);
      assert.equal(base64, 1);
      assert.match(campo.value, /https:\/\/drive\.example\/foto\.jpg/);

      directas = 0;
      base64 = 0;
      avisos.length = 0;
      await ctx.subirMediaWeb({ files: [{ name: 'grande.pdf', type: 'application/pdf', size: 20 * MB }], value: 'x' }, 'documento', 'web', 'P1');
      assert.equal(directas, 1);
      assert.equal(base64, 0);
      assert.match(avisos.map(a => a[0]).join(' '), /modo básico/);
    } finally {
      if (prevSub === undefined) delete global.SubidasDrive; else global.SubidasDrive = prevSub;
      if (prevApi === undefined) delete global.API; else global.API = prevApi;
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
      if (prevDash === undefined) delete global.Dashboard; else global.Dashboard = prevDash;
    }
  });
});
