/**
 * HTML de adopción generado con IA: aunque el modelo devuelva etiquetas
 * abiertas, cierres sueltos o HTML malicioso dentro de los textos, el HTML
 * final debe quedar equilibrado, usar solo etiquetas permitidas y llevar
 * estilos inline seguros (sin CSS peligroso).
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Web = require('../src/js/web.js');

const PERMITIDAS = new Set(['p', 'ul', 'li', 'strong', 'h3', 'ol', 'a', 'blockquote']);
const VACIAS = new Set();
const PROPS_CSS = new Set([
  'background', 'border', 'border-left', 'border-radius', 'color', 'display',
  'flex', 'flex-wrap', 'font-size', 'font-style', 'font-weight', 'gap',
  'height', 'letter-spacing', 'line-height', 'list-style', 'margin',
  'margin-bottom', 'margin-left', 'margin-right', 'margin-top', 'min-width',
  'padding', 'padding-bottom', 'padding-left', 'padding-right', 'padding-top',
  'text-align', 'text-decoration', 'text-transform', 'vertical-align', 'width'
]);

function comprobarHtmlEquilibrado(html) {
  const pila = [];
  const re = /<\/?([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g;
  let m;
  while ((m = re.exec(html))) {
    const cierre = m[0][1] === '/';
    const tag = m[1].toLowerCase();
    assert.ok(PERMITIDAS.has(tag), `Etiqueta no permitida: <${tag}>`);
    if (cierre) {
      assert.ok(pila.length > 0, `Cierre sin apertura: </${tag}>`);
      assert.equal(pila.pop(), tag, `Cierre incorrecto: </${tag}>`);
    } else if (!VACIAS.has(tag)) {
      pila.push(tag);
    }
  }
  assert.deepEqual(pila, [], 'Etiquetas sin cerrar: ' + pila.join(', '));
  // Ningún `<` o `>` debe quedar como texto crudo fuera de las etiquetas.
  const texto = html.replace(/<\/?[a-z][^>]*>/gi, '');
  assert.equal(/[<>]/.test(texto), false, 'Queda un < o > sin escapar: ' + texto);
}

describe('Web · HTML de adopción generado con IA', () => {
  it('mantiene el HTML equilibrado, escapa etiquetas raras y usa estilos inline seguros', () => {
    const ficha = {
      intro: '<div class="roto">Intro sin cerrar <p>',
      caracter: '</strong><script>window.__xss = 1</script>',
      necesita: '<img src=x onerror="alert(1)">',
      ideal: '</ul><div>Hogar sin cerrar',
      sobre: 'Texto con </p></div><span style="color:red">rojo</span>',
      cuidados: '<blockquote>Sin cerrar',
      motivos: [
        '<li>Motivo 1',
        '</ol><div><script>alert("xss")</script>',
        'Motivo <b>3</b>',
        '<svg onload="alert(1)">'
      ],
      cierre: 'Cierre </blockquote><div class="rompe">'
    };

    const html = Web._htmlDescripcionAdopcion(ficha);

    assert.ok(html.length > 0);
    comprobarHtmlEquilibrado(html);

    // El texto del modelo aparece escapado, nunca como etiquetas reales.
    assert.match(html, /&lt;div class=&quot;roto&quot;&gt;/);
    assert.match(html, /&lt;script&gt;window\.__xss = 1&lt;\/script&gt;/);
    assert.match(html, /&lt;span style=&quot;color:red&quot;&gt;/);
    assert.doesNotMatch(html, /<(?:div|span|script|img|svg|b)\b/i);

    // Cada etiqueta real lleva clase y/o estilo inline; nunca on* ni otros atributos.
    for (const etiqueta of html.match(/<[a-z][^>]*>/gi) || []) {
      assert.doesNotMatch(etiqueta, /\son\w+\s*=/i);
      const attrs = [...etiqueta.matchAll(/\s([a-z-]+)\s*=/gi)].map(x => x[1].toLowerCase());
      for (const attr of attrs) {
        assert.ok(['class', 'style', 'href'].includes(attr), `Atributo inesperado: ${attr}`);
      }
      assert.match(etiqueta, /\sstyle="/, `La etiqueta no lleva estilo inline: ${etiqueta}`);
      const st = etiqueta.match(/\sstyle="([^"]*)"/i);
      assert.ok(st && st[1].length > 0, 'Estilo inline vacío');
      for (const decl of st[1].split(';')) {
        const sep = decl.indexOf(':');
        assert.ok(sep > 0, `Declaración CSS inválida: ${decl}`);
        const prop = decl.slice(0, sep);
        const valor = decl.slice(sep + 1);
        assert.ok(PROPS_CSS.has(prop), `Propiedad CSS no permitida: ${prop}`);
        assert.match(valor, /^[#a-zA-Z0-9%.,+\-\s]+$/, `Valor CSS no permitido: ${valor}`);
      }
    }
    assert.match(html, /<p class="adopcion-intro" style="[^"]+">/);
    assert.match(html, /<p style="[^"]+">Texto con &lt;\/p&gt;&lt;\/div&gt;&lt;span style=&quot;color:red&quot;&gt;rojo&lt;\/span&gt;<\/p>/);

    // Solo salen los 3 primeros motivos; el cuarto con <svg> se descarta.
    assert.equal((html.match(/<ol class="adopcion-motivos"[^>]*>[\s\S]*?<\/ol>/g) || []).length, 1);
    const bloqueMotivos = html.match(/<ol class="adopcion-motivos"[^>]*>([\s\S]*?)<\/ol>/)[1];
    assert.equal((bloqueMotivos.match(/<li\b/g) || []).length, 3);
    assert.match(bloqueMotivos, /<strong class="adopcion-num" style="[^"]*">1<\/strong>/);
    assert.match(bloqueMotivos, /<strong class="adopcion-num" style="[^"]*">3<\/strong>/);
    assert.doesNotMatch(html, /<svg|onload/i);

    // Los únicos enlaces son los fijos de la plantilla.
    const enlaces = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g)].map(x => x[1]);
    assert.deepEqual(enlaces, [
      'https://www.gruponebak.net/protocolo/',
      'mailto:nebakadopciones@gmail.com'
    ]);
  });

  it('cierra todo correctamente aunque falten campos o vengan vacíos', () => {
    const html = Web._htmlDescripcionAdopcion({
      intro: 'Solo una intro.',
      caracter: 'Tranquila',
      motivos: [],
      sobre: '   '
    });
    comprobarHtmlEquilibrado(html);
    assert.match(html, /^<p class="adopcion-intro" style="[^"]+">Solo una intro\.<\/p>/);
    assert.match(html, /<ul class="adopcion-datos" style="[^"]+">[\s\S]*<\/ul>/);
    assert.doesNotMatch(html, /adopcion-motivos|adopcion-cierre|adopcion-titulo/);
  });

  it('no deja pasar el HTML crudo de un cierre de sección', () => {
    const html = Web._htmlDescripcionAdopcion({
      intro: 'Intro',
      cierre: '</p></blockquote><div>fuera del bloque</div><p>'
    });
    comprobarHtmlEquilibrado(html);
    assert.doesNotMatch(html, /<\/p><\/blockquote><div>/);
    assert.match(html, /&lt;\/p&gt;&lt;\/blockquote&gt;&lt;div&gt;/);
    // El cierre real pertenece a la plantilla y queda al final.
    assert.match(html, /<\/p>\s*<\/blockquote>$/);
  });
});

describe('Web · «Generar datos»: solo ficha o descripción extra', () => {
  it('con «ficha» ignora el texto extra', () => {
    assert.deepEqual(Web._opcionesGenerarDatosWeb('ficha', 'algo que no se usa'), { ok: true, modo: 'ficha', extra: '' });
  });

  it('normaliza la descripción extra y quita espacios sobrantes', () => {
    assert.deepEqual(Web._opcionesGenerarDatosWeb('extra', '  Es   muy\nsociable  '), {
      ok: true, modo: 'extra', extra: 'Es muy sociable'
    });
  });

  it('pide texto si se elige la descripción extra vacía', () => {
    const r = Web._opcionesGenerarDatosWeb('extra', '   ');
    assert.equal(r.ok, false);
    assert.match(r.error, /descripción extra/i);
  });

  it('limita la descripción extra a 600 caracteres', () => {
    const r = Web._opcionesGenerarDatosWeb('extra', 'x'.repeat(750));
    assert.equal(r.ok, true);
    assert.equal(r.extra.length, 600);
  });

  it('el modal ofrece las dos opciones y el campo de descripción extra', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
    assert.match(html, /id="web-gen-datos-modal"/);
    assert.match(html, /id="web-gen-datos-modo-ficha"[^>]*checked/);
    assert.match(html, /id="web-gen-datos-modo-extra"/);
    assert.match(html, /id="web-gen-datos-extra"[^>]*maxlength="600"/);
    assert.match(html, /id="web-gen-datos-aceptar"/);
  });
});
