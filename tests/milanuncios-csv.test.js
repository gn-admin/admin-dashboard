const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

function crearDashboard(animales) {
  const d = Object.create(Dashboard);
  d.animales = animales || [];
  d._esc = (v) => String(v == null ? '' : v);
  d.showSnackbar = () => {};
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
  const aEl = { href: '', download: '', clicked: false, click() { this.clicked = true; }, remove() {} };
  const doc = {
    querySelectorAll: () => (opts.selectedIds || []).map((id) => ({ value: id, checked: true })),
    getElementById: (id) => {
      if (id === 'milan-csv-errores') return errorBox;
      if (id === 'milan-csv-size-check') return sizeBox;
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

  it('escapa separador, comillas y saltos de línea', () => {
    const d = crearDashboard([]);
    assert.equal(d._milanCsvEscape('sin;separador'), '"sin;separador"');
    assert.equal(d._milanCsvEscape('con"comilla'), '"con""comilla"');
    assert.equal(d._milanCsvEscape('linea\nnueva'), '"linea\nnueva"');
    assert.equal(d._milanCsvEscape('normal'), 'normal');
  });
});

describe('Milanuncios CSV · validación', () => {
  beforeEach(() => {
    global.URL = global.URL || {};
    global.URL.createObjectURL = () => 'blob:test';
    global.URL.revokeObjectURL = () => {};
  });

  it('avisa de referencias repetidas', () => {
    const animales = [
      { id: 1, nombre: 'Luna', referencia: 'REF-1', descripcion: 'desc', especie: 'Perro', foto: 'https://x/1.jpg' },
      { id: 2, nombre: 'Mishi', referencia: 'REF-1', descripcion: 'desc', especie: 'Perro', foto: 'https://x/2.jpg' }
    ];
    const d = crearDashboard(animales);
    const { doc, errorBox } = crearDoc({ selectedIds: [1, 2], sizeChecked: true });
    global.document = doc;
    d._milanGenerarCsv();
    assert.match(errorBox.innerHTML, /Referencia repetida/);
  });

  it('bloquea si falta el título', () => {
    const animales = [{ id: 1, nombre: '', descripcion: 'desc', especie: 'Perro', foto: 'https://x/1.jpg' }];
    const d = crearDashboard(animales);
    const { doc, errorBox } = crearDoc({ selectedIds: [1], sizeChecked: true });
    global.document = doc;
    d._milanGenerarCsv();
    assert.match(errorBox.innerHTML, /Sin nombre/);
  });

  it('bloquea si falta la descripción', () => {
    const animales = [{ id: 1, nombre: 'Luna', descripcion: '', especie: 'Perro', foto: 'https://x/1.jpg' }];
    const d = crearDashboard(animales);
    const { doc, errorBox } = crearDoc({ selectedIds: [1], sizeChecked: true });
    global.document = doc;
    d._milanGenerarCsv();
    assert.match(errorBox.innerHTML, /Sin descripción/);
  });

  it('bloquea si falta la especie', () => {
    const animales = [{ id: 1, nombre: 'Luna', descripcion: 'desc', especie: '', foto: 'https://x/1.jpg' }];
    const d = crearDashboard(animales);
    const { doc, errorBox } = crearDoc({ selectedIds: [1], sizeChecked: true });
    global.document = doc;
    d._milanGenerarCsv();
    assert.match(errorBox.innerHTML, /Sin especie/);
  });

  it('bloquea si el animal no tiene fotos', () => {
    const animales = [{ id: 1, nombre: 'Luna', descripcion: 'desc', especie: 'Perro' }];
    const d = crearDashboard(animales);
    const { doc, errorBox } = crearDoc({ selectedIds: [1], sizeChecked: true });
    global.document = doc;
    d._milanGenerarCsv();
    assert.match(errorBox.innerHTML, /Sin fotos/);
  });

  it('bloquea si no se confirma el límite de 5 MB', () => {
    const animales = [{ id: 1, nombre: 'Luna', descripcion: 'desc', especie: 'Perro', foto: 'https://x/1.jpg' }];
    const d = crearDashboard(animales);
    const { doc, errorBox } = crearDoc({ selectedIds: [1], sizeChecked: false });
    global.document = doc;
    d._milanGenerarCsv();
    assert.match(errorBox.innerHTML, /Confirma que cada foto pesa menos de 5 MB/);
  });
});

describe('Milanuncios CSV · generación', () => {
  it('genera un CSV con BOM, cabecera y fila', () => {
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
    d._milanGenerarCsv();
    assert.equal(aEl.clicked, true);
    assert.equal(aEl.download, 'importacion-milanuncios.csv');
    const csv = parts.join('');
    assert.ok(csv.startsWith('\uFEFF'));
    assert.match(csv, /REFERENCIA \(provisional\)/);
    assert.match(csv, /Luna/);
    assert.match(csv, /https:\/\/x\/1\.jpg/);
    assert.equal(snack.type, 'success');
  });
});
