const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');
if (typeof global.Icons === 'undefined') global.Icons = require('../src/js/icons.js');

function crearDashboard(animales, opciones) {
  const opts = opciones || {};
  const d = Object.create(Dashboard);
  d.animales = animales || [];
  d._esc = (v) => String(v == null ? '' : v);
  d.showSnackbar = () => {};
  d.modal = { calls: [], html: '', title: '', okLabel: '', result: !!opts.confirmResult };
  d._confirmHtml = async (html, title, okLabel) => {
    d.modal.html = html;
    d.modal.title = title;
    d.modal.okLabel = okLabel;
    d.modal.calls.push({ html, title, okLabel });
    return d.modal.result;
  };
  d._closeConfirm = () => {};
  d._milanFotosAnimal = Dashboard._milanFotosAnimal.bind(d);
  d._milanReferenciaAnimal = Dashboard._milanReferenciaAnimal.bind(d);
  d._milanCsvEscape = Dashboard._milanCsvEscape.bind(d);
  d._milanGenerarCsv = Dashboard._milanGenerarCsv.bind(d);
  return d;
}

function crearDoc(opciones) {
  const opts = opciones || {};
  const errorBox = { innerHTML: '' };
  const sizeBox = { checked: !!opts.sizeChecked };
  const sepEl = opts.sep ? { value: opts.sep } : null;
  const aEl = { href: '', download: '', clicked: false, click() { this.clicked = true; }, remove() {} };
  const doc = {
    querySelectorAll: () => (opts.selectedIds || []).map((id) => ({ value: id, checked: true })),
    getElementById: (id) => {
      if (id === 'milan-csv-errores') return errorBox;
      if (id === 'milan-csv-size-check') return sizeBox;
      if (id === 'milan-csv-sep') return sepEl;
      return null;
    },
    createElement: () => aEl,
    body: { appendChild() {}, removeChild() {} }
  };
  return { doc, errorBox, aEl };
}

describe('Milanuncios CSV · helpers', () => {
  it('recoge fotos únicas y las limita a 9', () => {
    const d = crearDashboard([]);
    const animal = {
      foto: 'https://example.com/1.jpg',
      galeria: ['https://example.com/2.jpg', 'https://example.com/1.jpg', 'https://example.com/3.jpg']
    };
    const fotos = d._milanFotosAnimal(animal);
    assert.deepEqual(fotos, ['https://example.com/1.jpg', 'https://example.com/2.jpg', 'https://example.com/3.jpg']);
  });

  it('usa referencia, código, id o nombre', () => {
    const d = crearDashboard([]);
    assert.equal(d._milanReferenciaAnimal({ referencia: 'REF-1', nombre: 'Luna' }), 'REF-1');
    assert.equal(d._milanReferenciaAnimal({ codigo: 'COD-2' }), 'COD-2');
    assert.equal(d._milanReferenciaAnimal({ id: 7, nombre: 'Mishi' }), '7');
    assert.equal(d._milanReferenciaAnimal({ nombre: ' Rocky ' }), 'Rocky');
  });

  it('escapa el separador elegido, comillas y saltos de línea', () => {
    const d = crearDashboard([]);
    assert.equal(d._milanCsvEscape('sin;separador'), '"sin;separador"');
    assert.equal(d._milanCsvEscape('con"comilla'), '"con""comilla"');
    assert.equal(d._milanCsvEscape('linea\nnueva'), '"linea\nnueva"');
    assert.equal(d._milanCsvEscape('normal'), 'normal');
    assert.equal(d._milanCsvEscape('con,coma', ','), '"con,coma"');
    assert.equal(d._milanCsvEscape('sin;problema', ','), 'sin;problema');
  });
});

describe('Milanuncios CSV · validación', () => {
  beforeEach(() => {
    global.URL = global.URL || {};
    global.URL.createObjectURL = () => 'blob:test';
    global.URL.revokeObjectURL = () => {};
    if (typeof global.Blob === 'undefined') global.Blob = class { constructor(p) { this.parts = p; } };
  });

  it('avisa de referencias repetidas en el modal con enlace por animal', async () => {
    const animales = [
      { id: 1, nombre: 'Luna', referencia: 'REF-1', descripcion: 'desc', especie: 'Perro', foto: 'https://x/1.jpg' },
      { id: 2, nombre: 'Mishi', referencia: 'REF-1', descripcion: 'desc', especie: 'Perro', foto: 'https://x/2.jpg' }
    ];
    const d = crearDashboard(animales);
    const { doc, errorBox, aEl } = crearDoc({ selectedIds: [1, 2], sizeChecked: true });
    global.document = doc;
    await d._milanGenerarCsv();
    assert.equal(d.modal.title, 'Revisa estos avisos');
    assert.equal(d.modal.okLabel, 'Continuar y generar CSV');
    assert.match(d.modal.html, /Referencia repetida/);
    assert.equal((d.modal.html.match(/data-action="milanCorregirAviso"/g) || []).length, 2);
    assert.match(d.modal.html, /data-arg0="1" data-arg1="referencia"/);
    assert.match(d.modal.html, /data-arg0="2" data-arg1="referencia"/);
    assert.match(d.modal.html, />Editar referencia</);
    assert.equal(aEl.clicked, false);
    assert.equal(errorBox.innerHTML, '');
  });

  it('pide confirmación si falta el título y enlaza a editar el nombre', async () => {
    const animales = [{ id: 1, nombre: '', descripcion: 'desc', especie: 'Perro', foto: 'https://x/1.jpg' }];
    const d = crearDashboard(animales);
    const { doc, aEl } = crearDoc({ selectedIds: [1], sizeChecked: true });
    global.document = doc;
    await d._milanGenerarCsv();
    assert.match(d.modal.html, /Sin nombre/);
    assert.match(d.modal.html, /data-arg0="1" data-arg1="nombre"/);
    assert.match(d.modal.html, />Editar nombre</);
    assert.equal(aEl.clicked, false);
  });

  it('muestra aviso modal si falta la descripción y enlaza a editarla', async () => {
    const animales = [{ id: 1, nombre: 'Luna', descripcion: '', especie: 'Perro', foto: 'https://x/1.jpg' }];
    const d = crearDashboard(animales);
    const { doc, aEl } = crearDoc({ selectedIds: [1], sizeChecked: true });
    global.document = doc;
    await d._milanGenerarCsv();
    assert.match(d.modal.html, /Sin descripción/);
    assert.match(d.modal.html, /data-arg0="1" data-arg1="descripcion"/);
    assert.match(d.modal.html, />Editar descripción</);
    assert.equal(aEl.clicked, false);
  });

  it('muestra aviso modal si falta la especie y enlaza a editarla', async () => {
    const animales = [{ id: 1, nombre: 'Luna', descripcion: 'desc', especie: '', foto: 'https://x/1.jpg' }];
    const d = crearDashboard(animales);
    const { doc, aEl } = crearDoc({ selectedIds: [1], sizeChecked: true });
    global.document = doc;
    await d._milanGenerarCsv();
    assert.match(d.modal.html, /Sin especie/);
    assert.match(d.modal.html, /data-arg0="1" data-arg1="especie"/);
    assert.match(d.modal.html, />Editar especie</);
    assert.equal(aEl.clicked, false);
  });

  it('muestra aviso modal si el animal no tiene fotos y enlaza a editarlas', async () => {
    const animales = [{ id: 1, nombre: 'Luna', descripcion: 'desc', especie: 'Perro' }];
    const d = crearDashboard(animales);
    const { doc, aEl } = crearDoc({ selectedIds: [1], sizeChecked: true });
    global.document = doc;
    await d._milanGenerarCsv();
    assert.match(d.modal.html, /Sin fotos/);
    assert.match(d.modal.html, /data-arg0="1" data-arg1="fotos"/);
    assert.match(d.modal.html, />Editar fotos</);
    assert.equal(aEl.clicked, false);
  });

  it('bloquea si no se confirma el límite de 5 MB', async () => {
    const animales = [{ id: 1, nombre: 'Luna', descripcion: 'desc', especie: 'Perro', foto: 'https://x/1.jpg' }];
    const d = crearDashboard(animales);
    const { doc, errorBox, aEl } = crearDoc({ selectedIds: [1], sizeChecked: false });
    global.document = doc;
    await d._milanGenerarCsv();
    assert.match(errorBox.innerHTML, /No se puede generar el CSV/);
    assert.match(errorBox.innerHTML, /Confirma que cada foto pesa menos de 5 MB/);
    assert.equal(d.modal.calls.length, 0);
    assert.equal(aEl.clicked, false);
  });

  it('bloquea si no hay ningún animal seleccionado', async () => {
    const animales = [{ id: 1, nombre: 'Luna', descripcion: 'desc', especie: 'Perro', foto: 'https://x/1.jpg' }];
    const d = crearDashboard(animales);
    const { doc, errorBox, aEl } = crearDoc({ selectedIds: [], sizeChecked: true });
    global.document = doc;
    await d._milanGenerarCsv();
    assert.match(errorBox.innerHTML, /Selecciona al menos un animal/);
    assert.equal(d.modal.calls.length, 0);
    assert.equal(aEl.clicked, false);
  });

  it('descarga el CSV si se confirma «Continuar y generar CSV»', async () => {
    const animales = [
      { id: 1, nombre: 'Luna', descripcion: '', especie: 'Perro', foto: 'https://x/1.jpg' },
      { id: 2, nombre: 'Mishi', descripcion: 'desc', especie: 'Gato', foto: 'https://x/2.jpg' }
    ];
    const d = crearDashboard(animales, { confirmResult: true });
    const { doc, errorBox, aEl } = crearDoc({ selectedIds: [1, 2], sizeChecked: true });
    const parts = [];
    global.Blob = class { constructor(p) { parts.push(...p); } };
    global.document = doc;
    await d._milanGenerarCsv();
    assert.equal(d.modal.title, 'Revisa estos avisos');
    assert.equal(aEl.clicked, true);
    assert.equal(aEl.download, 'importacion-milanuncios.csv');
    const csv = parts.join('');
    assert.match(csv, /Luna/);
    assert.match(csv, /Mishi/);
    assert.match(errorBox.innerHTML, /CSV generado/);
  });
});

describe('Milanuncios CSV · corrección de avisos', () => {
  it('abre la edición del animal en el paso del campo y lo enfoca', () => {
    const animales = [{ id: 'a1', nombre: 'Luna' }];
    const d = crearDashboard(animales);
    let cerrado = null;
    d._closeConfirm = (v) => { cerrado = v; };
    d._milanPuedeEditarAnimales = () => true;
    const pasos = [];
    const abiertos = [];
    const enfocados = [];
    const desc = { offsetParent: {}, focus: () => enfocados.push('an-descripcion'), scrollIntoView: () => {} };
    global.document = { getElementById: (id) => (id === 'an-descripcion' ? desc : null) };
    d.wizardGoto = (n) => pasos.push(n);
    d.showAnimalFormById = (id) => abiertos.push(id);
    d.milanCorregirAviso('a1', 'descripcion');
    assert.equal(cerrado, false);
    assert.deepEqual(abiertos, ['a1']);
    assert.equal(d._animalFormDesdeMilanuncios, true);
    assert.deepEqual(pasos, [3]);
    assert.deepEqual(enfocados, ['an-descripcion']);
  });

  it('en referencia oculta enfoca el nombre como alternativa', () => {
    const animales = [{ id: 'a1', nombre: 'Luna' }];
    const d = crearDashboard(animales);
    d._milanPuedeEditarAnimales = () => true;
    const pasos = [];
    const enfocados = [];
    const ref = { offsetParent: null, focus: () => enfocados.push('an-referencia'), scrollIntoView: () => {} };
    const nombre = { offsetParent: {}, focus: () => enfocados.push('an-nombre'), scrollIntoView: () => {} };
    global.document = { getElementById: (id) => (id === 'an-referencia' ? ref : (id === 'an-nombre' ? nombre : null)) };
    d.wizardGoto = (n) => pasos.push(n);
    d.showAnimalFormById = () => {};
    d.milanCorregirAviso('a1', 'referencia');
    assert.deepEqual(pasos, [1]);
    assert.deepEqual(enfocados, ['an-nombre']);
  });

  it('sin permiso de edición avisa y no abre el formulario', () => {
    const animales = [{ id: 'a1', nombre: 'Luna' }];
    const d = crearDashboard(animales);
    let cerrado = null;
    d._closeConfirm = (v) => { cerrado = v; };
    d._milanPuedeEditarAnimales = () => false;
    const snack = { msg: '', type: '' };
    d.showSnackbar = (msg, type) => { snack.msg = msg; snack.type = type; };
    let abierto = false;
    d.showAnimalFormById = () => { abierto = true; };
    d.milanCorregirAviso('a1', 'descripcion');
    assert.equal(cerrado, false);
    assert.equal(abierto, false);
    assert.equal(snack.type, 'warning');
    assert.match(snack.msg, /no puede modificar animales/);
  });
});

describe('Milanuncios CSV · UI', () => {
  it('mantiene las casillas en 24 px o más y los estilos en styles.css', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const raiz = path.join(__dirname, '..');
    const css = fs.readFileSync(path.join(raiz, 'src', 'css', 'styles.css'), 'utf8');
    const bloque = (css.match(/\.milan-csv-check\s*\{[^}]*\}/) || [''])[0];
    const ancho = Number((bloque.match(/width:\s*([\d.]+)px/) || [])[1]);
    const alto = Number((bloque.match(/height:\s*([\d.]+)px/) || [])[1]);
    assert.ok(ancho >= 24 && alto >= 24, 'la casilla del CSV debe medir al menos 24×24 px');
    assert.match(css, /\.milan-tabs\s*\{/);
    assert.match(css, /\.ficha-tabs\s*\{/);
    assert.match(css, /\.milan-csv-avisos-modal\s*\{/);
    assert.match(css, /\.milan-csv-aviso-link\s*\{/);
    const js = fs.readFileSync(path.join(raiz, 'src', 'js', 'dashboard.js'), 'utf8');
    assert.doesNotMatch(js, /style>[\s\S]{0,2000}\.milan-csv/);
    assert.match(js, /class="ficha-tabs milan-tabs" role="tablist"/);
    assert.match(js, /class="data-table milan-csv-table"/);
    assert.doesNotMatch(js, /milan-csv-card|milan-csv-table-wrap/);
  });

  it('pinta la tabla sin acciones extra y separa la casilla de 5 MB', () => {
    const d = crearDashboard([{ id: 1, nombre: 'Luna', descripcion: 'desc', especie: 'Perro', estado: 'disponible', foto: 'https://x/1.jpg' }]);
    d._screenHead = () => '<head></head>';
    d.injectIcons = () => {};
    const el = { innerHTML: '' };
    d._pintarMilanunciosPagina(el);
    const html = el.innerHTML;
    assert.match(html, /class="ficha-tabs milan-tabs" role="tablist"/);
    assert.match(html, /class="filters-bar screen-toolbar"/);
    assert.match(html, /class="list-header screen-list-head"/);
    assert.match(html, /class="card-body-flush"/);
    assert.match(html, /class="data-table milan-csv-table"/);
    assert.match(html, /id="milan-csv-size-check" class="milan-csv-check"/);
    assert.match(html, /class="milan-csv-check" data-milan-fila/);
    assert.doesNotMatch(html, /Vista previa|Comprobar fotos|id="milan-csv-historial"/);
    assert.match(html, /data-action="milanDescargarEjemplo"/);
    assert.match(html, />Disponible</);
    assert.match(html, /1 animal cargado/);
  });

  it('selecciona solo las filas visibles y no la confirmación de 5 MB', () => {
    const d = crearDashboard([]);
    const visible = { checked: false };
    const oculta = { checked: false };
    const filas = [
      { style: { display: '' }, querySelector: (sel) => (sel.includes('data-milan-fila') ? visible : null) },
      { style: { display: 'none' }, querySelector: () => oculta }
    ];
    global.document = { querySelectorAll: (sel) => (sel === '#page-milanuncios tbody tr[data-row]' ? filas : []) };
    d.milanSeleccionarTodos();
    assert.equal(visible.checked, true);
    assert.equal(oculta.checked, false);
  });

  it('filtra sin tildes y avisa cuando no hay coincidencias', () => {
    const d = crearDashboard([]);
    const filas = [
      { dataset: { nombre: 'canción', especie: 'perro', ref: 'r1', estado: 'disponible' }, style: {} },
      { dataset: { nombre: 'luna', especie: 'gato', ref: 'r2', estado: 'adoptado' }, style: {} }
    ];
    const vacia = { style: {} };
    global.document = {
      querySelectorAll: () => filas,
      getElementById: (id) => {
        if (id === 'milan-csv-buscar') return { value: 'cancion' };
        if (id === 'milan-csv-estado') return { value: 'todos' };
        if (id === 'milan-csv-sin-resultados') return vacia;
        return null;
      }
    };
    d.milanAplicarFiltro();
    assert.equal(filas[0].style.display, '');
    assert.equal(filas[1].style.display, 'none');
    assert.equal(vacia.style.display, 'none');
  });
});

describe('Milanuncios CSV · generación', () => {
  it('genera un CSV con BOM, cabecera y fila', async () => {
    const animales = [{ id: 1, nombre: 'Luna', descripcion: 'desc', especie: 'Perro', foto: 'https://x/1.jpg' }];
    const d = crearDashboard(animales);
    const snack = { msg: '', type: '' };
    d.showSnackbar = (msg, type) => { snack.msg = msg; snack.type = type; };
    const { doc, aEl } = crearDoc({ selectedIds: [1], sizeChecked: true });
    const parts = [];
    global.Blob = class { constructor(p) { parts.push(...p); } };
    global.URL = global.URL || {};
    global.URL.createObjectURL = () => 'blob:test';
    global.URL.revokeObjectURL = () => {};
    global.document = doc;
    await d._milanGenerarCsv();
    assert.equal(aEl.clicked, true);
    assert.equal(aEl.download, 'importacion-milanuncios.csv');
    const csv = parts.join('');
    assert.ok(csv.startsWith('\uFEFF'));
    assert.match(csv, /REFERENCIA \(provisional\)/);
    assert.match(csv, /Luna/);
    assert.match(csv, /https:\/\/x\/1\.jpg/);
    assert.equal(snack.type, 'success');
    assert.equal(d.modal.calls.length, 0);
  });

  it('genera con coma y entrecomilla los campos que contienen el separador', async () => {
    const animales = [{ id: 1, nombre: 'Luna', descripcion: 'buena, sociable', especie: 'Perro', foto: 'https://x/1.jpg' }];
    const d = crearDashboard(animales);
    const { doc } = crearDoc({ selectedIds: [1], sizeChecked: true, sep: ',' });
    const parts = [];
    global.Blob = class { constructor(p) { parts.push(...p); } };
    global.URL = global.URL || {};
    global.URL.createObjectURL = () => 'blob:test';
    global.URL.revokeObjectURL = () => {};
    global.document = doc;
    await d._milanGenerarCsv();
    const csv = parts.join('');
    assert.match(csv, /^\uFEFFREFERENCIA \(provisional\),TITULO \(provisional\)/);
    assert.match(csv, /"buena, sociable"/);
  });
});
