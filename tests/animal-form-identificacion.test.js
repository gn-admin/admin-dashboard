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
if (typeof global.Icons === 'undefined') global.Icons = require('../src/js/icons.js');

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

describe('Galería opcional en el alta de animal', () => {
  it('el alta ofrece el paso 4 «Galería (opcional)» con selector múltiple; la edición no', () => {
    const alta = renderAnimalForm(null);
    assert.match(alta, /data-action="wizardGoto" data-arg0="4">4\. Galería \(opcional\)<\/button>/);
    const s4 = paso(alta, 4);
    assert.match(s4, /<legend>Galería \(opcional\)<\/legend>/);
    const input = campoDe(alta, 'an-galeria');
    assert.match(input, /type="file"/);
    assert.match(input, /\bmultiple\b/);
    assert.match(input, /data-change="_galeriaAltaElegir"/);
    assert.match(alta, /id="an-galeria-lista"/);
    assert.doesNotMatch(s4, /\brequired\b/);

    const edicion = renderAnimalForm({ id: 'a1', nombre: 'Luna', especie: 'Perro', sexo: 'Hembra', estado: 'disponible' });
    assert.doesNotMatch(edicion, /data-wizard-step="4"/);
    assert.doesNotMatch(edicion, /id="an-galeria"/);
    assert.doesNotMatch(edicion, /4\. Galería/);
  });

  it('_galeriaAltaElegir filtra tipo y tamaño, admite hasta 10 y se pueden quitar', () => {
    const doc = mockDocument();
    const previoDoc = global.document;
    global.document = doc;
    try {
      const d = Object.create(Dashboard);
      d._galeriaAltaFiles = [];
      const avisos = [];
      d.showSnackbar = (m, t) => avisos.push([m, t]);
      const input = { files: [
        { name: 'video.mp4', type: 'video/mp4', size: 1000 },
        { name: 'Texto.txt', type: 'text/plain', size: 10 },
        { name: 'enorme.mp4', type: 'video/mp4', size: 6 * 1024 * 1024 }
      ], value: 'x' };
      d._galeriaAltaElegir(input);
      assert.equal(d._galeriaAltaFiles.length, 1);
      assert.equal(d._galeriaAltaFiles[0].file.name, 'video.mp4');
      assert.equal(input.value, '');
      assert.equal(avisos.length, 1);
      assert.match(avisos[0][0], /2 archivos/);
      const html = d._galeriaAltaListaHtml();
      assert.match(html, /video\.mp4/);
      assert.match(html, /data-action="_galeriaAltaQuitar" data-arg0="0"/);
      assert.match(html, /1 archivo seleccionado de 10/);

      // Límite de 10: los que sobran se ignoran.
      const muchos = Array.from({ length: 12 }, (_, i) => ({ name: 'v' + i + '.mp4', type: 'video/mp4', size: 100 }));
      d._galeriaAltaElegir({ files: muchos, value: '' });
      assert.equal(d._galeriaAltaFiles.length, 10);
      assert.match(d._galeriaAltaListaHtml(), /10 archivos seleccionados de 10/);

      d._galeriaAltaQuitar('0');
      assert.equal(d._galeriaAltaFiles.length, 9);
      assert.equal(d._galeriaAltaFiles.some(x => x.file.name === 'video.mp4'), false);
    } finally {
      if (previoDoc === undefined) delete global.document; else global.document = previoDoc;
    }
  });

  it('saveAnimal sube la galería elegida después de crear la ficha', async () => {
    const previoAPI = global.API;
    const previoDoc = global.document;
    const creados = [];
    global.API = {
      createAnimal: async (data) => { creados.push(data); return { data: { ...data } }; }
    };
    try {
      const doc = mockDocument({'an-nombre': 'Nube', 'an-especie': 'Perro', 'an-sexo': 'Hembra', 'an-estado': 'disponible'}, {});
      const d = dashboardParaGuardar(doc);
      const subidas = [];
      d._galeriaSubirArchivos = async (animalId, files) => { subidas.push({ animalId, files }); };
      d.showFormModal = () => {};
      const foto = { name: 'nube1.mp4', type: 'video/mp4', size: 100 };
      const foto2 = { name: 'nube2.jpg', type: 'image/jpeg', size: 100 };
      d._galeriaAltaFiles = [{ file: foto, tipo: 'video', url: '' }, { file: foto2, tipo: 'foto', url: '' }];
      await d.saveAnimal({ preventDefault() {}, target: {} }, false, '');
      assert.equal(creados.length, 1);
      const animalId = d.animales[0].id;
      assert.equal(subidas.length, 1);
      assert.equal(subidas[0].animalId, animalId);
      assert.deepEqual(subidas[0].files.map(f => f.name), ['nube1.mp4', 'nube2.jpg']);
      assert.equal((d._galeriaAltaFiles || []).length, 0);
    } finally {
      if (previoAPI === undefined) delete global.API; else global.API = previoAPI;
      if (previoDoc === undefined) delete global.document; else global.document = previoDoc;
    }
  });

  it('con subida directa admite fotos de 15 MB y vídeos de 100 MB en la galería', () => {
    const doc = mockDocument();
    const previoDoc = global.document;
    const previoSubidas = global.SubidasDrive;
    const previoURL = global.URL;
    global.document = doc;
    global.URL = { createObjectURL: () => 'blob:prueba', revokeObjectURL: () => {} };
    global.SubidasDrive = {
      disponible: () => true,
      mimeDeArchivo: f => f.type,
      limitePara: (destino, mime) => mime.indexOf('video/') === 0 ? 100 * 1024 * 1024 : 15 * 1024 * 1024
    };
    try {
      const d = Object.create(Dashboard);
      d._galeriaAltaFiles = [];
      d.showSnackbar = () => {};
      d._galeriaAltaElegir({ value: '', files: [
        { name: 'video.mp4', type: 'video/mp4', size: 60 * 1024 * 1024 },
        { name: 'foto.jpg', type: 'image/jpeg', size: 12 * 1024 * 1024 },
        { name: 'enorme.jpg', type: 'image/jpeg', size: 16 * 1024 * 1024 }
      ] });
      assert.deepEqual(d._galeriaAltaFiles.map(x => x.file.name), ['video.mp4', 'foto.jpg']);
      assert.match(renderAnimalForm(null), /foto hasta 15 MB · vídeo hasta 100 MB/);
    } finally {
      if (previoDoc === undefined) delete global.document; else global.document = previoDoc;
      if (previoSubidas === undefined) delete global.SubidasDrive; else global.SubidasDrive = previoSubidas;
      if (previoURL === undefined) delete global.URL; else global.URL = previoURL;
    }
  });

  it('_galeriaSubirArchivos sube en directo con destino documento y guarda las filas', async () => {
    const previoSubidas = global.SubidasDrive;
    const previoAPI = global.API;
    const previoDoc = global.document;
    const llamadas = [];
    const creados = [];
    global.SubidasDrive = {
      disponible: () => true,
      mimeDeArchivo: f => f.type,
      limitePara: (destino, mime) => mime.indexOf('video/') === 0 ? 100 * 1024 * 1024 : 15 * 1024 * 1024,
      esFallback: () => false,
      subir: async (file, meta, opts) => {
        llamadas.push({ file, meta });
        if (opts && opts.onProgreso) opts.onProgreso({ subido: file.size, porcentaje: 100 });
        return { data: { fileId: 'F_' + file.name, nombre: meta.nombre, webViewLink: 'https://drive.example/' + file.name } };
      }
    };
    global.API = {
      uploadDocumento: async () => { throw new Error('no debe usar base64'); },
      createDocumento: async (row) => { creados.push(row); return { data: row }; }
    };
    global.document = { querySelectorAll: () => [] };
    try {
      const d = Object.create(Dashboard);
      d.animales = [{ id: 'A1', nombre: 'Luna' }];
      d.documentos = [];
      d.puedeEditar = () => true;
      d._ensureListas = async () => {};
      d._galeriaFotos = () => [];
      d._galeriaRepintar = () => {};
      d._galeriaSetIndex = () => {};
      d.saveLocal = () => {};
      const avisos = [];
      d.showSnackbar = (m, t) => avisos.push([m, t]);
      d._snackErr = (e, m) => avisos.push([m + ': ' + (e && e.message), 'error']);
      await d._galeriaSubirArchivos('A1', [
        { name: 'luna.jpg', type: 'image/jpeg', size: 12 * 1024 * 1024 },
        { name: 'luna.mp4', type: 'video/mp4', size: 6 * 1024 * 1024 }
      ]);
      assert.equal(llamadas.length, 2);
      assert.equal(llamadas.every(x => x.meta.destino === 'documento' && x.meta.animal_id === 'A1'), true);
      assert.deepEqual(llamadas.map(x => x.meta.tipo).sort(), ['galeria-foto', 'galeria-video']);
      assert.equal(creados.length, 2);
      assert.equal(creados.every(r => r.file_id && r.tipo.indexOf('galeria-') === 0), true);
      assert.equal(d.documentos.length, 2);
      assert.match(avisos[avisos.length - 1][0], /2 archivos añadidos/);
    } finally {
      if (previoSubidas === undefined) delete global.SubidasDrive; else global.SubidasDrive = previoSubidas;
      if (previoAPI === undefined) delete global.API; else global.API = previoAPI;
      if (previoDoc === undefined) delete global.document; else global.document = previoDoc;
    }
  });

  it('si la directa está apagada, la galería cae a base64 con archivos de hasta 5 MB y avisa del resto', async () => {
    const previoSubidas = global.SubidasDrive;
    const previoAPI = global.API;
    const previoDoc = global.document;
    const base64 = [];
    const creados = [];
    global.SubidasDrive = {
      disponible: () => true,
      mimeDeArchivo: f => f.type,
      limitePara: (destino, mime) => mime.indexOf('video/') === 0 ? 100 * 1024 * 1024 : 15 * 1024 * 1024,
      esFallback: e => e && e.code === 'SUBIDA_DESACTIVADA',
      subir: async () => { const e = new Error('apagada'); e.code = 'SUBIDA_DESACTIVADA'; throw e; }
    };
    global.API = {
      uploadDocumento: async (b64, nombre, mime, tipo) => {
        base64.push(nombre);
        return { data: { fileId: 'F_' + nombre, nombre, webViewLink: 'https://drive.example/' + nombre } };
      },
      createDocumento: async (row) => { creados.push(row); return { data: row }; }
    };
    global.document = { querySelectorAll: () => [] };
    try {
      const d = Object.create(Dashboard);
      d.animales = [{ id: 'A1', nombre: 'Luna' }];
      d.documentos = [];
      d.puedeEditar = () => true;
      d._ensureListas = async () => {};
      d._galeriaFotos = () => [];
      d._galeriaRepintar = () => {};
      d._galeriaSetIndex = () => {};
      d.saveLocal = () => {};
      d._galeriaLeerBase64 = async () => 'QUJD';
      const avisos = [];
      d.showSnackbar = (m, t) => avisos.push([m, t]);
      d._snackErr = (e, m) => avisos.push([m + ': ' + (e && e.message), 'error']);
      await d._galeriaSubirArchivos('A1', [
        { name: 'pequena.jpg', type: 'image/jpeg', size: 2 * 1024 * 1024 },
        { name: 'grande.jpg', type: 'image/jpeg', size: 8 * 1024 * 1024 }
      ]);
      assert.equal(base64.length, 1);
      assert.equal(creados.length, 1);
      assert.equal(d.documentos.length, 1);
      assert.match(avisos[avisos.length - 1][0], /1 añadidos · 1 con error/);
      assert.match(avisos[avisos.length - 1][0], /modo básico/);
    } finally {
      if (previoSubidas === undefined) delete global.SubidasDrive; else global.SubidasDrive = previoSubidas;
      if (previoAPI === undefined) delete global.API; else global.API = previoAPI;
      if (previoDoc === undefined) delete global.document; else global.document = previoDoc;
    }
  });

  it('el botón Cancelar aborta la subida y desbloquea nuevas subidas del animal', async () => {
    const previoSubidas = global.SubidasDrive;
    const previoAPI = global.API;
    const previoDoc = global.document;
    let abortada = false;
    let bloquear = true;
    const creados = [];
    global.SubidasDrive = {
      disponible: () => true,
      mimeDeArchivo: f => f.type,
      limitePara: (destino, mime) => mime.indexOf('video/') === 0 ? 100 * 1024 * 1024 : 15 * 1024 * 1024,
      esFallback: () => false,
      subir: (file, meta, opts) => {
        if (!bloquear) return Promise.resolve({ data: { fileId: 'F_ok', nombre: meta.nombre, webViewLink: 'https://drive.example/ok' } });
        return new Promise((resolve, reject) => {
          opts.signal.addEventListener('abort', () => {
            abortada = true;
            const e = new Error('Subida cancelada');
            e.code = 'CANCELADO';
            reject(e);
          });
        });
      }
    };
    global.API = {
      uploadDocumento: async () => { throw new Error('no debe usar base64'); },
      createDocumento: async (row) => { creados.push(row); return { data: row }; }
    };
    global.document = { querySelectorAll: () => [] };
    try {
      const d = Object.create(Dashboard);
      d.animales = [{ id: 'A1', nombre: 'Luna' }];
      d.documentos = [];
      d.puedeEditar = () => true;
      d._ensureListas = async () => {};
      d._galeriaFotos = () => [];
      d._galeriaRepintar = () => {};
      d._galeriaSetIndex = () => {};
      d.saveLocal = () => {};
      d._galeriaHtml = () => '';
      const avisos = [];
      d.showSnackbar = (m, t) => avisos.push([m, t]);
      d._snackErr = (e, m) => avisos.push([m + ': ' + (e && e.message), 'error']);
      const html = d._galeriaSeccionHtml('A1');
      assert.match(html, /data-action="_galeriaCancelarSubida" data-arg0="A1" hidden/);
      const lenta = d._galeriaSubirArchivos('A1', [{ name: 'video.mp4', type: 'video/mp4', size: 6 * 1024 * 1024 }]);
      await new Promise(r => setTimeout(r, 0));
      assert.equal(d._galeriaBusy['A1'], true);
      d._galeriaCancelarSubida('A1');
      await lenta;
      assert.equal(abortada, true);
      assert.equal(d._galeriaBusy['A1'], undefined);
      assert.equal(d._galeriaAbortos['A1'], undefined);
      assert.equal(creados.length, 0);
      assert.match(avisos[avisos.length - 1][0], /Subida cancelada/);
      bloquear = false;
      await d._galeriaSubirArchivos('A1', [{ name: 'luna.jpg', type: 'image/jpeg', size: 12 * 1024 * 1024 }]);
      assert.equal(creados.length, 1);
      assert.match(avisos[avisos.length - 1][0], /archivo añadido a la galería/);
    } finally {
      if (previoSubidas === undefined) delete global.SubidasDrive; else global.SubidasDrive = previoSubidas;
      if (previoAPI === undefined) delete global.API; else global.API = previoAPI;
      if (previoDoc === undefined) delete global.document; else global.document = previoDoc;
    }
  });
});
