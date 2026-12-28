/**
 * Publicaciones · visor público y prerender para recuerdos y finales felices.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Publico = require('../src/js/publico.js');
const prerender = require('../scripts/prerender-publico.js');

describe('Visor público · secciones y tarjetas', () => {
  it('las rutas antiguas de historias abren Recuerdos y existe Finales felices', () => {
    assert.equal(Publico.rutaDesdeHash('#/historias').tipo, 'recuerdo');
    assert.equal(Publico.rutaDesdeHash('#/recuerdos').tipo, 'recuerdo');
    assert.equal(Publico.rutaDesdeHash('#/finales-felices').tipo, 'final_feliz');
  });

  it('la tarjeta de final feliz es una foto cuadrada con nombre, sin enlace ni Me gusta', () => {
    const html = Publico._cardFinalFeliz({
      id: 'web_ff', type: 'final_feliz', title: 'Luna',
      coverImage: { src: 'https://x/luna.jpg', alt: 'Luna' }
    });
    assert.match(html, /<figure class="pub-final">/);
    assert.match(html, /<img src="https:\/\/x\/luna\.jpg" alt="Luna"/);
    assert.match(html, /<figcaption>Luna<\/figcaption>/);
    assert.doesNotMatch(html, /<a\b/);
    assert.doesNotMatch(html, /data-favorito/);
    assert.doesNotMatch(html, /Ver ficha/);
  });

  it('la tarjeta de final feliz abre la galería con portada y fotos extra', () => {
    const html = Publico._cardFinalFeliz({
      id: 'web_ff', type: 'final_feliz', title: 'Luna',
      coverImage: { src: 'https://x/luna.jpg', alt: 'Luna' },
      gallery: [{ src: 'https://x/luna-2.jpg', alt: 'Luna en casa' }, { src: 'https://x/luna.jpg' }]
    });
    assert.match(html, /data-pub-final-galeria=/);
    assert.match(html, /pub-final-mas/);
    const fotos = Publico._galeriaFinalFeliz({
      title: 'Luna', coverImage: { src: 'https://x/luna.jpg' },
      gallery: [{ src: 'https://x/luna-2.jpg' }, { src: 'https://x/luna.jpg' }]
    });
    assert.deepEqual(fotos.map(f => f.src), ['https://x/luna.jpg', 'https://x/luna-2.jpg']);
  });

  it('la galería de final feliz mezcla fotos y vídeos por order y marca los vídeos', () => {
    const items = Publico._galeriaFinalFeliz({
      title: 'Luna', coverImage: { src: 'https://x/luna.jpg' },
      gallery: [{ src: 'https://x/a.jpg', order: 0 }, { src: 'https://x/b.jpg', order: 1 }],
      videos: [{ title: 'Luna en casa', url: 'https://youtu.be/abc', order: 0.5 }]
    });
    assert.deepEqual(items.map(f => (f.tipo || 'foto') + ':' + f.src), [
      'foto:https://x/luna.jpg', 'foto:https://x/a.jpg',
      'video:https://youtu.be/abc', 'foto:https://x/b.jpg'
    ]);
    const html = Publico._cardFinalFeliz({
      id: 'web_ff', type: 'final_feliz', title: 'Luna',
      coverImage: { src: 'https://x/luna.jpg', alt: 'Luna' },
      videos: [{ title: 'Luna en casa', url: 'https://youtu.be/abc' }]
    });
    assert.match(html, /youtu\.be\/abc/);
    assert.match(html, /Ver fotos y vídeos de Luna/);
    assert.match(html, /pub-final-mas/);
  });

  it('la galería de final feliz distingue proveedor, Drive, archivo directo y enlace', () => {
    assert.equal(Publico._videoFinalInfo('https://youtu.be/dQw4w9WgXcQ').modo, 'embed');
    assert.deepEqual(Publico._videoFinalInfo('https://drive.google.com/file/d/ABC1234567890/view'), { modo: 'drive', id: 'ABC1234567890' });
    assert.equal(Publico._videoFinalInfo('https://ejemplo.org/luna.mp4').modo, 'video');
    assert.equal(Publico._videoFinalInfo('https://ejemplo.org/v/1').modo, 'enlace');
  });

  it('_card deriva los finales felices a la tarjeta de galería', () => {
    const html = Publico._card({ type: 'final_feliz', title: 'Milo', coverImage: { src: 'https://x/milo.jpg' } });
    assert.match(html, /class="pub-final"/);
    assert.doesNotMatch(html, /pub-card/);
  });

  it('un recuerdo mantiene la vuelta a #/recuerdos y no pinta bloque de evento', () => {
    const html = Publico.htmlDetalle({
      type: 'recuerdo', slug: 'un-recuerdo', title: 'Un recuerdo',
      contentHtml: '<p>Texto del recuerdo.</p>', coverImage: { src: 'https://x/r.jpg' },
      seo: { metaTitle: 'Un recuerdo', metaDescription: 'Texto del recuerdo.' }
    });
    assert.match(html, /href="#\/recuerdos"/);
    assert.doesNotMatch(html, /pub-evento/);
  });

  it('una nota de prensa usa el estilo editorial de prensa', () => {
    const html = Publico.htmlDetalle({
      type: 'recuerdo', category: 'Prensa', slug: 'nota-prensa', title: 'Nota de prensa',
      excerpt: 'Resumen de la nota.', contentHtml: '<p>Texto de la nota.</p>',
      coverImage: { src: 'https://x/nota.jpg' }, publishedAt: '2026-12-18T12:00:00Z',
      cta: { label: 'Leer noticia', url: 'https://x/noticia' }, tags: ['prensa']
    });
    assert.match(html, /pub-detalle--prensa/);
    assert.match(html, /← Volver a prensa/);
    assert.match(html, /<h2>La historia<\/h2>/);
    assert.doesNotMatch(html, /Sobre este caso/);
  });

  it('la tarjeta de prensa usa el acento de prensa y «Ver noticia»', () => {
    const html = Publico._card({
      type: 'recuerdo', category: 'Prensa', slug: 'nota-prensa', title: 'Nota de prensa',
      coverImage: { src: 'https://x/nota.jpg' }
    });
    assert.match(html, /pub-card--prensa/);
    assert.match(html, /pub-tag--prensa/);
    assert.match(html, /Ver noticia →/);
    assert.doesNotMatch(html, /Leer recuerdo/);
  });

  it('cambiar de sección limpia los filtros heredados', () => {
    const prevLocation = globalThis.location;
    const prevParams = Publico.params;
    const prevCargar = Publico.cargarLista;
    Publico.params = { type: 'animal', category: 'gatos', species: 'gato', q: 'luna', desde: 'hoy', sort: 'recientes', page: 3, pageSize: 12 };
    Publico.cargarLista = () => {};
    globalThis.location = { hash: '#/finales-felices' };
    let despues = null;
    try {
      Publico.rutear();
      despues = Publico.params;
    } finally {
      Publico.cargarLista = prevCargar;
      Publico.params = prevParams;
      if (prevLocation === undefined) delete globalThis.location;
      else globalThis.location = prevLocation;
    }
    assert.equal(despues.type, 'final_feliz');
    assert.equal(despues.category, '');
    assert.equal(despues.species, '');
    assert.equal(despues.q, '');
    assert.equal(despues.desde, '');
    assert.equal(despues.sort, '');
    assert.equal(despues.page, 1);
  });
});

describe('Prerender · finales felices fuera de páginas, sitemap y lápidas', () => {
  const BASE = 'https://gruponebak.net';
  const recuerdo = {
    slug: 'un-recuerdo', type: 'recuerdo', title: 'Un recuerdo',
    excerpt: 'Texto del recuerdo.', contentHtml: '<p>Texto del recuerdo.</p>',
    coverImage: { src: 'https://x/r.jpg', alt: 'Un recuerdo' },
    publishedAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z',
    seo: { metaTitle: 'Un recuerdo', metaDescription: 'Texto del recuerdo.', canonical: BASE + '/historias/un-recuerdo', robots: 'index,follow' }
  };
  const finalFeliz = {
    id: 'web_ff', type: 'final_feliz', title: 'Luna',
    coverImage: { src: 'https://x/luna.jpg', alt: 'Luna' }, orden: 0, publishedAt: '2026-12-01T10:00:00Z'
  };

  it('solo genera página y URL de sitemap para el recuerdo', () => {
    const salida = prerender.construirSalida([recuerdo, finalFeliz], BASE, [], []);
    const slugs = salida.paginas.map(p => p.slug);
    assert.ok(slugs.includes('un-recuerdo'));
    assert.ok(!slugs.includes('luna'));
    assert.ok(!slugs.includes('web_ff'));
    assert.match(salida.sitemap, /\/publicaciones\/un-recuerdo\.html/);
    assert.doesNotMatch(salida.sitemap, /luna|web_ff/);
  });

  it('una retirada de final feliz no genera lápida 410', () => {
    const salida = prerender.construirSalida([recuerdo], BASE, [{ slug: 'luna', tipo: 'final_feliz' }], []);
    assert.ok(!salida.paginas.some(p => p.retirada));
    assert.ok(!salida.paginas.some(p => p.slug === 'luna'));
  });
});

describe('Visor público · vídeos verticales sin recorte en móvil', () => {
  const CSS = fs.readFileSync(path.join(__dirname, '..', 'src', 'css', 'publico.css'), 'utf8').replace(/\r/g, '');

  it('TikTok e Instagram comparten el marco vertical 9:16 y ancho acotado', () => {
    const m = CSS.match(/\.pub-embed\[data-video-provider="tiktok"\],\s*\.pub-embed\[data-video-provider="instagram"\]\s*\{([^}]*)\}/);
    assert.ok(m, 'Falta la regla común de TikTok e Instagram');
    assert.match(m[1], /aspect-ratio:\s*9\s*\/\s*16/);
    assert.match(m[1], /width:\s*min\(100%,\s*380px\)/);
    assert.match(m[1], /margin-inline:\s*auto/);
  });

  it('el visor acota el ancho por la altura disponible en lugar de recortar max-height', () => {
    const regla = (selector) => {
      const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
      const m = CSS.match(new RegExp(esc + '\\s*\\{([^}]*)\\}'));
      assert.ok(m, 'No existe la regla ' + selector);
      return m[1];
    };
    assert.doesNotMatch(regla('.pub-galeria-embed .pub-embed'), /max-height/);
    assert.match(regla('.pub-galeria-embed .pub-embed'), /width:\s*min\(100%,\s*calc\(82dvh \* 16 \/ 9\)\)/);
    const vertical = regla('.pub-galeria-embed .pub-embed[data-video-provider="tiktok"], .pub-galeria-embed .pub-embed[data-video-provider="instagram"]');
    assert.match(vertical, /width:\s*min\(100%,\s*380px,\s*calc\(82dvh \* 9 \/ 16\)\)/);
    assert.match(vertical, /calc\(82vh \* 9 \/ 16\)/);
    const drive = regla('.pub-galeria-drive');
    assert.match(drive, /aspect-ratio:\s*16\s*\/\s*9/);
    assert.match(drive, /calc\(82dvh \* 16 \/ 9\)/);
  });

  it('en móvil el visor calcula el ancho con 74dvh y sin max-height en los iframes', () => {
    const movil = CSS.slice(CSS.indexOf('@media (max-width: 640px)'));
    assert.doesNotMatch(movil, /\.pub-galeria-embed \.pub-embed,[^{]*\{[^}]*max-height/);
    assert.match(movil, /calc\(74dvh \* 16 \/ 9\)/);
    assert.match(movil, /width:\s*min\(100%,\s*380px,\s*calc\(74dvh \* 9 \/ 16\)\)/);
  });
});
