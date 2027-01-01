/**
 * Gestor web · disponibilidad de slug en eventos, recuerdos y prensa.
 * El campo de slug editorial llama a onWebSlugChange, la pista anuncia los
 * cambios con aria-live y las respuestas viejas no pisan a las nuevas.
 */
const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const Web = require('../src/js/web.js');

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function hintFake() {
  const classes = [];
  return {
    className: '',
    textContent: '',
    _classes: classes,
    classList: { add(c) { classes.push(c); } }
  };
}

afterEach(() => {
  delete global.API;
  delete global.document;
});

describe('Gestor web · comprobación de slug en eventos, recuerdos y prensa', () => {
  it('conecta we-slug con onWebSlugChange y pone aria-live en la pista', () => {
    const prevD = global.Dashboard;
    const prevI = global.Icons;
    const prevDoc = global.document;
    const htmls = [];
    global.Dashboard = { showFormModal: (t, html) => htmls.push(html) };
    global.Icons = new Proxy({}, { get: () => 'i' });
    global.document = { querySelector: () => null };
    const c = Object.assign({}, Web, {
      _pintarMediaFormulario() {},
      _initBorradorFormulario() {},
      _initResumenEvento() {},
      _guardarSnapshotPublicacionWeb() {},
      _galeriaSeccionHtml() { return ''; }
    });
    try {
      c._mostrarFormEvento({ tipo: 'evento', categoria: 'Eventos' });
      c._mostrarFormEvento({ tipo: 'recuerdo', categoria: 'Recuerdos' });
      c._mostrarFormEvento({ tipo: 'recuerdo', categoria: 'Prensa' });
      c._mostrarFormEvento({ id: 'web_9', tipo: 'recuerdo', categoria: 'Recuerdos' });
    } finally {
      if (prevD === undefined) delete global.Dashboard; else global.Dashboard = prevD;
      if (prevI === undefined) delete global.Icons; else global.Icons = prevI;
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
    }
    assert.equal(htmls.length, 4);
    const campo = (html) => (html.match(/<input[^>]*id="we-slug"[^>]*>/) || [''])[0];
    const pista = (html) => (html.match(/<p id="web-slug-hint"[^>]*>/) || [''])[0];
    for (const html of htmls) {
      const input = campo(html);
      assert.match(input, /data-change="onWebSlugChange"/);
      assert.match(input, /data-cpass="el"/);
      assert.match(input, /data-campo-seo="slug"/);
      const p = pista(html);
      assert.match(p, /role="status"/);
      assert.match(p, /aria-live="polite"/);
      assert.match(p, /aria-atomic="true"/);
    }
    assert.match(campo(htmls[0]), /data-carg1="evento"/);
    assert.match(campo(htmls[0]), /data-carg0=""/);
    assert.match(campo(htmls[1]), /data-carg1="recuerdo"/);
    assert.match(campo(htmls[2]), /data-carg1="recuerdo"/);
    assert.match(campo(htmls[3]), /data-carg0="web_9"/);
  });
});

describe('Gestor web · respuestas de disponibilidad de slug fuera de orden', () => {
  it('una respuesta antigua no pisa el resultado de la última comprobación', async () => {
    const hint = hintFake();
    const pendientes = {};
    const llamadas = [];
    global.document = { getElementById: (id) => (id === 'web-slug-hint' ? hint : null) };
    global.API = {
      checkWebSlug(tipo, slug, id) {
        llamadas.push({ tipo, slug, id });
        const d = deferred();
        pendientes[slug] = d;
        return d.promise;
      }
    };
    const c = Object.assign({}, Web, { _slugCheckSeq: 0 });
    const el = { value: 'luna' };
    const p1 = c.validarSlugInput(el, '', 'evento');
    assert.equal(hint.textContent, 'Comprobando disponibilidad...');
    el.value = 'milo';
    const p2 = c.validarSlugInput(el, '', 'evento');
    pendientes.milo.resolve({ data: { disponible: true } });
    await p2;
    assert.equal(hint.textContent, 'Slug disponible');
    assert.deepEqual(hint._classes, ['ok']);
    pendientes.luna.resolve({ data: { disponible: false, conflicto: { titulo: 'Luna antigua' } } });
    await p1;
    assert.equal(hint.textContent, 'Slug disponible', 'la respuesta de luna no pisa la de milo');
    assert.deepEqual(hint._classes, ['ok']);
    assert.deepEqual(llamadas.map(l => l.slug), ['luna', 'milo']);
    assert.equal(llamadas[0].tipo, 'evento');
  });

  it('pasa el tipo y el id de la publicación a la consulta', async () => {
    const hint = hintFake();
    const llamadas = [];
    global.document = { getElementById: () => hint };
    global.API = {
      checkWebSlug(tipo, slug, id) {
        llamadas.push({ tipo, slug, id });
        return Promise.resolve({ data: { disponible: false, conflicto: { id: 'web_3', titulo: 'Otra' } } });
      }
    };
    const c = Object.assign({}, Web, { _slugCheckSeq: 0 });
    const el = { value: 'Milo Pérez' };
    await c.validarSlugInput(el, 'web_9', 'recuerdo');
    assert.deepEqual(llamadas, [{ tipo: 'recuerdo', slug: 'milo-perez', id: 'web_9' }]);
    assert.equal(el.value, 'milo-perez');
    assert.equal(hint.textContent, 'Ya lo usa «Otra»');
    assert.deepEqual(hint._classes, ['ko']);
  });

  it('descarta la respuesta si el campo cambia mientras se comprueba', async () => {
    const hint = hintFake();
    const d = deferred();
    const llamadas = [];
    global.document = { getElementById: () => hint };
    global.API = { checkWebSlug(tipo, slug) { llamadas.push(slug); return d.promise; } };
    const c = Object.assign({}, Web, { _slugCheckSeq: 0 });
    const el = { value: 'luna' };
    const p = c.validarSlugInput(el, '', 'recuerdo');
    el.value = 'otra-cosa';
    d.resolve({ data: { disponible: true } });
    await p;
    assert.equal(hint.textContent, 'Comprobando disponibilidad...');
    assert.deepEqual(hint._classes, []);
    assert.deepEqual(llamadas, ['luna']);
  });

  it('vaciar el slug invalida una comprobación pendiente', async () => {
    const hint = hintFake();
    const d = deferred();
    global.document = { getElementById: () => hint };
    global.API = { checkWebSlug() { return d.promise; } };
    const c = Object.assign({}, Web, { _slugCheckSeq: 0 });
    const el = { value: 'luna' };
    const p1 = c.validarSlugInput(el, '', 'evento');
    el.value = '';
    await c.validarSlugInput(el, '', 'evento');
    assert.equal(hint.textContent, 'El slug se generará a partir del título.');
    d.resolve({ data: { disponible: true } });
    await p1;
    assert.equal(hint.textContent, 'El slug se generará a partir del título.');
    assert.deepEqual(hint._classes, []);
  });

  it('descarta la respuesta si la pista ya no es la del formulario abierto', async () => {
    const hintVieja = hintFake();
    const hintNueva = hintFake();
    let actual = hintVieja;
    const d = deferred();
    global.document = { getElementById: () => actual };
    global.API = { checkWebSlug() { return d.promise; } };
    const c = Object.assign({}, Web, { _slugCheckSeq: 0 });
    const el = { value: 'luna' };
    const p = c.validarSlugInput(el, '', 'evento');
    actual = hintNueva;
    d.resolve({ data: { disponible: true } });
    await p;
    assert.equal(hintVieja.textContent, 'Comprobando disponibilidad...');
    assert.equal(hintNueva.textContent, '');
    assert.deepEqual(hintVieja._classes, []);
  });

  it('muestra el aviso de error si falla la última comprobación', async () => {
    const hint = hintFake();
    global.document = { getElementById: () => hint };
    global.API = { checkWebSlug() { return Promise.reject(new Error('red')); } };
    const c = Object.assign({}, Web, { _slugCheckSeq: 0 });
    await c.validarSlugInput({ value: 'luna' }, '', 'evento');
    assert.equal(hint.textContent, 'No se pudo comprobar el slug (se valida al guardar)');
    assert.equal(hint.className, 'web-slug-hint');
  });
});
