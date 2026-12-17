/**
 * Formulario de animal (alta y edición):
 * - Raza es recomendable, no obligatoria.
 * - Especie «Otro...» exige el texto de #an-especie-otra y deja avanzar/guardar.
 * - «Identificación oficial» vive en el paso 1 (Identificación), con el check
 *   «¿Es del Ayuntamiento?» y el N.º de referencia condicional.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

function el(id, opts = {}) {
  const attrs = {};
  return {
    id,
    value: opts.value !== undefined ? opts.value : '',
    checked: !!opts.checked,
    files: opts.files || [],
    style: {},
    setAttribute(k, v) { attrs[k] = String(v); },
    removeAttribute(k) { delete attrs[k]; },
    getAttribute(k) { return attrs[k]; },
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k); },
    focus() { this._focused = true; }
  };
}

function renderAnimalForm(data) {
  const d = Object.create(Dashboard);
  d.animales = [];
  let html = '';
  d.showFormModal = (_titulo, contenido) => { html = contenido; };
  d.showAnimalForm(data || null);
  return html;
}

function campoDe(html, id) {
  const re = new RegExp('<input[^>]*id="' + id + '"[^>]*>');
  const m = html.match(re);
  assert.ok(m, 'no se encontró el input #' + id);
  return m[0];
}

function paso(html, n) {
  const inicio = html.indexOf('data-wizard-step="' + n + '"');
  assert.ok(inicio !== -1, 'no se encontró el paso ' + n);
  const siguiente = html.indexOf('data-wizard-step="' + (n + 1) + '"');
  return html.slice(inicio, siguiente === -1 ? html.indexOf('</form>') : siguiente);
}

function mockDocument(valores = {}, checks = {}) {
  const mapa = {};
  const get = (id) => {
    if (!mapa[id]) {
      mapa[id] = el(id, {
        value: Object.prototype.hasOwnProperty.call(valores, id) ? valores[id] : '',
        checked: !!checks[id]
      });
    }
    return mapa[id];
  };
  return { getElementById: get, _mapa: mapa };
}

function dashboardParaGuardar(doc) {
  const d = Object.create(Dashboard);
  d.animales = [];
  d._guardando = () => () => {};
  d._resolveGrupoId = () => '';
  d.closeFormModal = () => {};
  d.renderAnimales = () => {};
  d.showSnackbar = () => {};
  d._snackErr = () => {};
  d._listaVisible = () => false;
  d.puedeAccederPagina = () => false;
  d._preguntarPublicacionAnimal = () => {};
  d._fotos = [];
  global.document = doc;
  return d;
}

describe('Formulario de animal · pasos y campos', () => {
  it('Raza no es obligatoria y se marca como recomendada', () => {
    const html = renderAnimalForm(null);
    assert.match(html, /for="an-raza">Raza <span class="form-hint-inline">\(recomendado\)<\/span><\/label>/);
    const input = campoDe(html, 'an-raza');
    assert.doesNotMatch(input, /\brequired\b/);
    assert.doesNotMatch(input, /aria-required/);
  });

  it('«Identificación oficial» y el check del Ayuntamiento están en el paso 1', () => {
    const html = renderAnimalForm(null);
    const s1 = paso(html, 1);
    const s3 = paso(html, 3);
    assert.match(s1, /<legend>Identificación oficial<\/legend>/);
    assert.match(s1, /id="an-pasaporte"/);
    assert.match(s1, /id="an-microchip"/);
    assert.match(s1, /id="an-contrato-ayto"/);
    assert.match(s1, /¿Es del Ayuntamiento\?/);
    assert.doesNotMatch(html, /Contrato de adopción cedible al Ayuntamiento de Irun/);
    assert.doesNotMatch(s3, /Identificación oficial/);
    assert.doesNotMatch(s3, /an-pasaporte|an-microchip|an-contrato-ayto|an-referencia/);
    // Sin duplicados tras mover la sección.
    assert.equal((html.match(/id="an-pasaporte"/g) || []).length, 1);
    assert.equal((html.match(/id="an-contrato-ayto"/g) || []).length, 1);
  });

  it('N.º de referencia oculto y vacío por defecto en alta', () => {
    const html = renderAnimalForm(null);
    const check = campoDe(html, 'an-contrato-ayto');
    assert.doesNotMatch(check, /\schecked(?=[\s>])/);
    assert.match(check, /data-change="_toggleReferenciaAyuntamiento"/);
    assert.match(check, /data-cpass="checked"/);
    assert.match(html, /id="an-referencia-group" style="display:none"/);
    assert.match(campoDe(html, 'an-referencia'), /value=""/);
    assert.match(html, /for="an-referencia">N\.º de referencia \(Ayuntamiento de Irun\)<\/label>/);
  });

  it('en edición muestra la referencia solo si el animal es del Ayuntamiento', () => {
    const base = { id: 'a1', nombre: 'Muni', especie: 'Perro', sexo: 'Macho', estado: 'disponible' };
    const conAyto = renderAnimalForm({ ...base, contrato_ayuntamiento: true, referencia: '18152' });
    assert.match(campoDe(conAyto, 'an-contrato-ayto'), /\schecked(?=[\s>])/);
    assert.doesNotMatch(conAyto, /id="an-referencia-group" style="display:none"/);
    assert.match(campoDe(conAyto, 'an-referencia'), /value="18152"/);

    const sinAyto = renderAnimalForm({ ...base, contrato_ayuntamiento: false, referencia: '999' });
    assert.doesNotMatch(campoDe(sinAyto, 'an-contrato-ayto'), /\schecked(?=[\s>])/);
    assert.match(sinAyto, /id="an-referencia-group" style="display:none"/);
    assert.match(campoDe(sinAyto, 'an-referencia'), /value=""/);
  });

  it('en edición con especie personalizada sigue estando disponible «Otro...»', () => {
    const html = renderAnimalForm({ id: 'a1', nombre: 'Exo', especie: 'Dragón', sexo: 'Macho', estado: 'disponible' });
    assert.match(html, /<option value="__otro__">Otro\.\.\.<\/option>/);
    assert.match(html, /<option value="Dragón" selected>Dragón<\/option>/);
    assert.match(campoDe(html, 'an-especie-otra'), /value="Dragón"/);
  });

  it('_toggleReferenciaAyuntamiento oculta y vacía al desmarcar', () => {
    const doc = mockDocument({ 'an-referencia': '18152' });
    const previo = global.document;
    global.document = doc;
    try {
      const grupo = el('an-referencia-group');
      const input = doc.getElementById('an-referencia');
      doc._mapa['an-referencia-group'] = grupo;
      Dashboard._toggleReferenciaAyuntamiento(false);
      assert.equal(grupo.style.display, 'none');
      assert.equal(input.value, '');
      Dashboard._toggleReferenciaAyuntamiento(true);
      assert.equal(grupo.style.display, '');
      assert.equal(input._focused, true);
    } finally {
      if (previo === undefined) delete global.document; else global.document = previo;
    }
  });
});

describe('Validación de Especie «Otro...» y Raza opcional', () => {
  it('_validarObligatorio acepta Especie Otro si hay texto y lo exige si está vacío', () => {
    const d = Object.create(Dashboard);
    const especie = el('an-especie', { value: '__otro__' });
    const otra = el('an-especie-otra', { value: '' });
    d._el = (id) => ({ 'an-especie': especie, 'an-especie-otra': otra }[id] || null);

    assert.equal(d._validarObligatorio(especie), otra);
    assert.equal(otra.hasAttribute('aria-invalid'), true);
    assert.equal(especie.hasAttribute('aria-invalid'), false);

    otra.value = 'Hurón';
    assert.equal(d._validarObligatorio(especie), null);
    assert.equal(otra.hasAttribute('aria-invalid'), false);
    assert.equal(especie.hasAttribute('aria-invalid'), false);

    const perro = el('an-especie', { value: 'Perro' });
    assert.equal(d._validarObligatorio(perro), null);
  });

  it('wizardNext deja pasar al paso 2 con Especie Otro rellena y bloquea si falta el texto', () => {
    const d = Object.create(Dashboard);
    const especie = el('an-especie', { value: '__otro__' });
    const otra = el('an-especie-otra', { value: 'Hurón' });
    const step = { dataset: { wizardStep: '1' }, querySelectorAll: () => [especie] };
    const form = {
      querySelector: (sel) => {
        if (sel === '.wizard-progress') return {};
        if (sel === '.wizard-step.is-active') return step;
        return null;
      }
    };
    d._wizardForm = () => form;
    d._el = (id) => ({ 'an-especie': especie, 'an-especie-otra': otra }[id] || null);
    let destino = null;
    d.wizardGoto = (n) => { destino = n; };
    d.showSnackbar = () => {};

    d.wizardNext();
    assert.equal(destino, 2);

    destino = null;
    otra.value = '';
    d.wizardNext();
    assert.equal(destino, null);
    assert.equal(otra.hasAttribute('aria-invalid'), true);
    assert.equal(otra._focused, true);
  });

  it('saveAnimal guarda sin raza, con Especie Otro y referencia solo si es del Ayuntamiento', async () => {
    const previoAPI = global.API;
    const previoDoc = global.document;
    const creados = [];
    global.API = {
      createAnimal: async (data) => {
        creados.push(data);
        return { data: { ...data } };
      }
    };
    try {
      // Alta sin raza y con Especie Otro.
      const doc1 = mockDocument(
        { 'an-nombre': 'Luna', 'an-especie': '__otro__', 'an-especie-otra': 'Hurón', 'an-sexo': 'Hembra', 'an-estado': 'disponible', 'an-referencia': '999' },
        {}
      );
      const d1 = dashboardParaGuardar(doc1);
      await d1.saveAnimal({ preventDefault() {}, target: {} }, false, '');
      assert.equal(creados.length, 1);
      assert.equal(creados[0].especie, 'Hurón');
      assert.equal(creados[0].raza, '');
      assert.equal(creados[0].contrato_ayuntamiento, false);
      assert.equal(creados[0].referencia, '');

      // Alta sin raza y del Ayuntamiento conserva la referencia.
      const doc2 = mockDocument(
        { 'an-nombre': 'Muni', 'an-especie': 'Perro', 'an-sexo': 'Macho', 'an-estado': 'disponible', 'an-referencia': '18152' },
        { 'an-contrato-ayto': true }
      );
      const d2 = dashboardParaGuardar(doc2);
      await d2.saveAnimal({ preventDefault() {}, target: {} }, false, '');
      assert.equal(creados.length, 2);
      assert.equal(creados[1].raza, '');
      assert.equal(creados[1].contrato_ayuntamiento, true);
      assert.equal(creados[1].referencia, '18152');

      // Especie Otro vacía: no guarda y avisa.
      const doc3 = mockDocument(
        { 'an-nombre': 'Sin especie', 'an-especie': '__otro__', 'an-especie-otra': '', 'an-sexo': 'Hembra', 'an-estado': 'disponible' },
        {}
      );
      const avisos = [];
      const d3 = dashboardParaGuardar(doc3);
      d3.showSnackbar = (m, t) => { avisos.push([m, t]); };
      await d3.saveAnimal({ preventDefault() {}, target: {} }, false, '');
      assert.equal(creados.length, 2);
      assert.equal(d3.animales.length, 0);
      assert.deepEqual(avisos[0], ['Completa los campos obligatorios', 'warning']);
      assert.equal(doc3._mapa['an-especie-otra']._focused, true);
    } finally {
      if (previoAPI === undefined) delete global.API; else global.API = previoAPI;
      if (previoDoc === undefined) delete global.document; else global.document = previoDoc;
    }
  });
});
