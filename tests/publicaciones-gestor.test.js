/**
 * Gestor web · SEO automático, lectura de formularios y payload mínimo de final feliz.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Web = require('../src/js/web.js');

function makeDoc(elements) {
  return {
    getElementById: id => (elements && elements[id]) || null,
    querySelector: () => null,
    querySelectorAll: () => []
  };
}

function restoreDocument(prev) {
  if (prev === undefined) delete global.document;
  else global.document = prev;
}

describe('Gestor web · SEO automático editorial', () => {
  it('evento: slug con fecha local, meta title y meta description desde extracto', () => {
    const seo = Web.seoAutomaticoEditorial('evento', {
      titulo: 'Jornada de adopción', extracto: 'Puertas abiertas en el refugio.',
      event: { startDate: '2026-06-10' }
    });
    assert.equal(seo.slug, 'jornada-de-adopcion-2026-06-10');
    assert.equal(seo.metaTitle, 'Jornada de adopción');
    assert.equal(seo.metaDescription, 'Puertas abiertas en el refugio.');
  });

  it('recuerdo: slug por título y meta description desde el contenido en texto plano', () => {
    const primera = 'Primera frase con suficientes palabras para que el extracto automático no corte ninguna por la mitad.';
    const contenido = '<p>' + primera + ' Otra frase que sigue sobrando para pasar de ciento sesenta caracteres con facilidad.</p>';
    const seo = Web.seoAutomaticoEditorial('recuerdo', { titulo: 'Un recuerdo', contenido_html: contenido });
    assert.equal(seo.slug, 'un-recuerdo');
    assert.equal(seo.metaTitle, 'Un recuerdo');
    assert.equal(seo.metaDescription, primera);
    assert.ok(seo.metaDescription.length <= 160);
    assert.ok(!seo.metaDescription.includes('<'));
  });

  it('extractoRecuerdo normaliza espacios y entidades', () => {
    assert.equal(Web.extractoRecuerdo('<p>Uno&nbsp;&amp;&nbsp;dos</p>'), 'Uno & dos');
  });

  it('extractoRecuerdo de la noticia de prensa termina en frase completa', () => {
    const primera = 'Los últimos datos son claros: las adopciones han bajado a mínimos y se abandona más tras la pandemia.';
    const contenido = '<p>' + primera + '</p><p>Por eso, la labor de asociaciones como Nebak es clave para conseguir formar un fuerte vínculo entre mascota y familia y así, evitar el abandono.</p>';
    assert.equal(Web.extractoRecuerdo(contenido), primera);
  });

  it('extractoRecuerdo corta en palabra completa si no hay fin de frase', () => {
    const extracto = Web.extractoRecuerdo('<p>' + 'palabra '.repeat(40) + '</p>');
    assert.equal(extracto, 'palabra '.repeat(20).trim());
    assert.ok(extracto.length <= 160);
  });

  it('extractoRecuerdo corta a 160 si no hay espacios', () => {
    assert.equal(Web.extractoRecuerdo('<p>' + 'x'.repeat(200) + '</p>'), 'x'.repeat(160));
  });
});

describe('Gestor web · Finales felices incluye animales adoptados publicados', () => {
  it('reconoce como final feliz un animal publicado adoptado o con categoría Adoptados', () => {
    assert.equal(Web.esAnimalFinalFeliz({ estado_publico: 'adoptado', categoria: 'Gatos en adopción' }), true);
    assert.equal(Web.esAnimalFinalFeliz({ estado_publico: 'en_adopcion', categoria: 'Adoptados' }), true);
    assert.equal(Web.esAnimalFinalFeliz({ estado_publico: 'en_adopcion', categoria: 'Perros en adopción' }), false);
    const animales = [
      { animal_id: 'a1', nombre: 'Sasha', estado_publicacion: 'publicado', estado_publico: 'adoptado', categoria: 'Gatos en adopción' },
      { animal_id: 'a2', nombre: 'Max', estado_publicacion: 'publicado', estado_publico: 'en_adopcion', categoria: 'Adoptados' },
      { animal_id: 'a3', nombre: 'Oculto', estado_publicacion: 'oculto', estado_publico: 'adoptado', categoria: 'Adoptados' },
      { animal_id: 'a4', nombre: 'Beltza', estado_publicacion: 'publicado', estado_publico: 'en_adopcion', categoria: 'Perros en adopción' }
    ];
    assert.deepEqual(Web.animalesFinalFelizPublicados(animales).map(a => a.nombre), ['Sasha', 'Max']);
  });

  it('el contador de la pestaña Finales felices suma los finales editoriales y los animales adoptados publicados', () => {
    const prevEventos = Web.eventos;
    const prevAnimales = Web.animales;
    Web.eventos = [
      { tipo: 'final_feliz', estado_publicacion: 'publicado', titulo: 'Luna' },
      { tipo: 'final_feliz', estado_publicacion: 'borrador', titulo: 'Milo' }
    ];
    Web.animales = [
      { animal_id: 'a1', publicacion_id: 'p1', nombre: 'Sasha', estado_publicacion: 'publicado', estado_publico: 'adoptado', categoria: 'Gatos en adopción' },
      { animal_id: 'a2', publicacion_id: 'p2', nombre: 'Nope', estado_publicacion: 'oculto', estado_publico: 'adoptado', categoria: 'Adoptados' }
    ];
    try {
      const c = Web._contadoresTab();
      assert.equal(c.final_feliz.total, 3);
      assert.equal(c.final_feliz.publicado, 2);
    } finally {
      Web.eventos = prevEventos;
      Web.animales = prevAnimales;
    }
  });

  it('pinta los animales adoptados en la pestaña Finales felices con enlace a Animales', () => {
    const prevIcons = global.Icons;
    const prev = { tab: Web.tab, eventos: Web.eventos, animales: Web.animales, filtros: Web._filtros, orden: Web._orden, pend: Web._pendienteSecundario, error: Web._errorSecundario };
    global.Icons = new Proxy({}, { get: () => '' });
    Web.tab = 'final_feliz';
    Web.eventos = [];
    Web._filtros = { q: '', estado: '', incompletas: false };
    Web._orden = 'nombre';
    Web._pendienteSecundario = false;
    Web._errorSecundario = '';
    Web.animales = [
      { animal_id: 'a1', publicacion_id: 'p1', nombre: 'Sasha', especie: 'Gato', slug: 'sasha', estado_publicacion: 'publicado', estado_publico: 'adoptado', estado_animal: 'adoptado', categoria: 'Gatos en adopción', actualizado_en: '2026-12-17T19:18:36.331Z' },
      { animal_id: 'a2', publicacion_id: 'p2', nombre: 'Max', especie: 'Perro', slug: 'max', estado_publicacion: 'publicado', estado_publico: 'en_adopcion', estado_animal: 'disponible', categoria: 'Adoptados', actualizado_en: '2026-12-18T09:57:00.124Z' }
    ];
    try {
      const html = Web._tabla();
      assert.match(html, /Sasha/);
      assert.match(html, /Max/);
      assert.match(html, /Animales adoptados publicados en la web/);
      assert.match(html, /data-action="abrirAnimalWeb" data-arg0="a1"/);
      assert.match(html, /Animal adoptado/);
      assert.match(html, /Estado del animal: En adopción/);
    } finally {
      Web.tab = prev.tab;
      Web.eventos = prev.eventos;
      Web.animales = prev.animales;
      Web._filtros = prev.filtros;
      Web._orden = prev.orden;
      Web._pendienteSecundario = prev.pend;
      Web._errorSecundario = prev.error;
      if (prevIcons === undefined) delete global.Icons; else global.Icons = prevIcons;
    }
  });
});

describe('Gestor web · lectura de formularios', () => {
  it('_leerFormEvento de un recuerdo no envía event y calcula SEO automático', () => {
    const prev = global.document;
    const contenido = '<p>' + 'Un recuerdo bonito. '.repeat(10) + '</p>';
    const els = {
      'we-version': { value: 'v1' },
      'we-tipo': { value: 'recuerdo' },
      'we-auto-slug': { value: '1' },
      'we-auto-title': { value: '1' },
      'we-auto-desc': { value: '1' },
      'we-titulo': { value: 'Un recuerdo' },
      'we-fecha-publicacion': { value: '2026-10-29' },
      'we-contenido': { value: contenido },
      'we-cover': { value: 'https://x/r.jpg' },
      'we-cover-alt': { value: 'Un recuerdo' },
      'we-estado': { value: 'borrador' },
      'we-indexable': { checked: true },
      'we-listed': { checked: true },
      'we-featured': { checked: false },
      'we-tags': { value: 'memoria, gatos' },
      'we-cta-label': { value: '' },
      'we-cta-url': { value: '' },
      'we-cta-kind': { value: '' }
    };
    global.document = makeDoc(els);
    try {
      const d = Web._leerFormEvento();
      assert.equal(d.tipo, 'recuerdo');
      assert.equal(d.slug, 'un-recuerdo');
      assert.equal(d.fecha_publicacion, '2026-10-29');
      assert.equal(d.extracto, '');
      assert.equal(d.event, undefined);
      assert.equal(d.seo.autoSlug, true);
      assert.equal(d.seo.metaDescription, Web.extractoRecuerdo(contenido));
      assert.equal(d.recuerdo_tipo, undefined);
      assert.deepEqual(d.tags, ['memoria', 'gatos']);
    } finally {
      restoreDocument(prev);
    }
  });

  it('_leerFormEvento de un recuerdo envía recuerdo_tipo evento si la casilla está marcada', () => {
    const prev = global.document;
    const contenido = '<p>' + 'Un recuerdo bonito. '.repeat(10) + '</p>';
    global.document = makeDoc({
      'we-version': { value: 'v1' },
      'we-tipo': { value: 'recuerdo' },
      'we-auto-slug': { value: '1' },
      'we-auto-title': { value: '1' },
      'we-auto-desc': { value: '1' },
      'we-titulo': { value: 'Un evento especial' },
      'we-recuerdo-evento': { checked: true },
      'we-fecha-publicacion': { value: '2026-12-20' },
      'we-contenido': { value: contenido },
      'we-cover': { value: '' },
      'we-cover-alt': { value: '' },
      'we-estado': { value: 'borrador' },
      'we-indexable': { checked: true },
      'we-listed': { checked: true },
      'we-featured': { checked: false },
      'we-tags': { value: '' },
      'we-cta-label': { value: '' },
      'we-cta-url': { value: '' },
      'we-cta-kind': { value: '' }
    });
    try {
      const d = Web._leerFormEvento();
      assert.equal(d.recuerdo_tipo, 'evento');
    } finally {
      restoreDocument(prev);
    }
  });

  it('el formulario de recuerdo muestra la fecha editorial opcional y el de evento no', () => {
    const prevDoc = global.document;
    const prevDash = global.Dashboard;
    const prevIcons = global.Icons;
    const prevs = {
      pintar: Web._pintarMediaFormulario,
      initB: Web._initBorradorFormulario,
      initR: Web._initResumenEvento
    };
    let html = '';
    global.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
    global.Dashboard = { showFormModal: (_titulo, cuerpo) => { html = cuerpo; } };
    global.Icons = new Proxy({}, { get: () => '' });
    Web._pintarMediaFormulario = () => {};
    Web._initBorradorFormulario = () => {};
    Web._initResumenEvento = () => {};
    try {
      Web._mostrarFormEvento({ tipo: 'recuerdo', titulo: 'Nota', fecha_publicacion: '2026-10-29' }, []);
      assert.match(html, /id="we-fecha-publicacion"/);
      assert.match(html, /value="2026-10-29"/);
      Web._mostrarFormEvento({ tipo: 'evento', titulo: 'Evento', evento: { startDate: '2026-10-29' } }, []);
      assert.doesNotMatch(html, /id="we-fecha-publicacion"/);
    } finally {
      global.document = prevDoc;
      if (prevDash === undefined) delete global.Dashboard; else global.Dashboard = prevDash;
      if (prevIcons === undefined) delete global.Icons; else global.Icons = prevIcons;
      Web._pintarMediaFormulario = prevs.pintar;
      Web._initBorradorFormulario = prevs.initB;
      Web._initResumenEvento = prevs.initR;
    }
  });

  it('_leerFormFinalFeliz devuelve solo nombre, origen y portada', () => {
    const prev = global.document;
    const els = {
      'we-version': { value: '' },
      'we-titulo': { value: 'Luna' },
      'we-origen-tipo': { value: 'animal' },
      'we-origen-id': { value: 'animal_1' },
      'we-cover': { value: 'https://x/luna.jpg' },
      'we-cover-alt': { value: 'Luna' }
    };
    global.document = makeDoc(els);
    try {
      const d = Web._leerFormFinalFeliz('publicado');
      assert.equal(d.tipo, 'final_feliz');
      assert.equal(d.estado_publicacion, 'publicado');
      assert.equal(d.titulo, 'Luna');
      assert.equal(d.origen_tipo, 'animal');
      assert.equal(d.origen_id, 'animal_1');
      assert.deepEqual(d.media, { coverImage: { src: 'https://x/luna.jpg', alt: 'Luna' } });
      assert.equal(d.slug, undefined);
      assert.equal(d.seo, undefined);
    } finally {
      restoreDocument(prev);
    }
  });

  it('_leerFormFinalFeliz incluye fotos y vídeos de la galería unificada', () => {
    const prev = global.document;
    const els = {
      'we-version': { value: '' },
      'we-titulo': { value: 'Luna' },
      'we-origen-tipo': { value: 'manual' },
      'we-ff-especie': { value: 'Gato' },
      'we-cover': { value: 'https://x/luna.jpg' },
      'we-cover-alt': { value: 'Luna' },
      'we-galeria': { value: 'https://x/a.jpg|Luna en casa' },
      'we-videos': { value: 'Luna en vídeo|https://youtu.be/abc|0.5' }
    };
    global.document = makeDoc(els);
    try {
      const d = Web._leerFormFinalFeliz('borrador');
      assert.equal(d.media.gallery.length, 1);
      assert.equal(d.media.videos.length, 1);
      assert.equal(d.media.videos[0].url, 'https://youtu.be/abc');
      assert.equal(d.media.videos[0].order, 0.5);
    } finally {
      restoreDocument(prev);
    }
  });

  it('_leerFormEvento lee la modalidad visible y la fecha del evento', () => {
    const prev = global.document;
    const els = {
      'we-version': { value: '' },
      'we-tipo': { value: 'evento' },
      'we-auto-slug': { value: '1' },
      'we-auto-title': { value: '1' },
      'we-auto-desc': { value: '1' },
      'we-titulo': { value: 'Jornada de adopción' },
      'we-fecha-publicacion': { value: '2026-10-29' },
      'we-extracto': { value: 'Puertas abiertas en el refugio.' },
      'we-contenido': { value: '<p>Ven a conocer a nuestros animales.</p>' },
      'we-allday': { checked: true },
      'we-start': { value: '2026-06-10' },
      'we-kind': { value: 'mercadillo' },
      'we-timezone': { value: 'Europe/Madrid' },
      'we-estado': { value: 'borrador' }
    };
    global.document = makeDoc(els);
    try {
      const d = Web._leerFormEvento();
      assert.equal(d.tipo, 'evento');
      assert.equal(d.event.kind, 'mercadillo');
      assert.equal(d.event.startDate, '2026-06-10');
      assert.equal(d.slug, 'jornada-de-adopcion-2026-06-10');
      assert.equal(d.fecha_publicacion, undefined);
    } finally {
      restoreDocument(prev);
    }
  });

  it('elegirAnimalFinalFeliz sin foto limpia la portada anterior y oculta la vista previa', () => {
    const prev = global.document;
    const els = {
      'we-origen-id': { value: '' },
      'we-origen-tipo': { value: 'manual' },
      'we-titulo': { value: '' },
      'we-ff-preview': { hidden: false, src: 'https://x/vieja.jpg', removeAttribute(k) { delete this[k]; } }
    };
    const cover = { value: 'https://x/vieja.jpg' };
    const alt = { value: 'Vieja' };
    const actual = { hidden: false, src: 'https://x/vieja.jpg' };
    global.document = {
      getElementById: id => els[id] || null,
      querySelector: sel => ({ '#we-cover': cover, '#we-cover-alt': alt, '#we-portada-actual': actual }[sel] || null)
    };
    try {
      Web.elegirAnimalFinalFeliz('animal_1', 'Milo', '');
      assert.equal(els['we-origen-id'].value, 'animal_1');
      assert.equal(els['we-titulo'].value, 'Milo');
      assert.equal(cover.value, '');
      assert.equal(alt.value, 'Milo');
      assert.equal(actual.hidden, true);
      assert.equal(els['we-ff-preview'].hidden, true);
      assert.equal(Object.prototype.hasOwnProperty.call(els['we-ff-preview'], 'src'), false);
    } finally {
      restoreDocument(prev);
    }
  });
});
