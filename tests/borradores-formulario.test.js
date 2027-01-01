/**
 * Borradores de formulario: lo escrito en un formulario largo no se pierde al
 * cerrarlo sin guardar. El borrador es por cuenta (uid), caduca a los 7 días,
 * no se guarda en formularios con contraseñas/archivos y no se comparte entre
 * usuarios.
 */
const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

function campo(id, opts = {}) {
  return {
    id,
    name: '',
    tagName: opts.tagName || 'INPUT',
    type: opts.type || 'text',
    value: opts.value === undefined ? '' : opts.value,
    checked: !!opts.checked,
    disabled: !!opts.disabled,
    multiple: !!opts.multiple,
    options: opts.options || null,
  };
}

function formFake(campos, dataset) {
  return {
    dataset: Object.assign({ submit: 'saveAnimal', sarg0: 'false', sarg1: '' }, dataset || {}),
    querySelectorAll: (sel) => (sel === 'input, select, textarea' ? campos : []),
    querySelector: (sel) => {
      if (sel === 'textarea') return campos.find(c => c.tagName === 'TEXTAREA') || null;
      if (sel === 'input[type="password"], input[type="file"]') {
        return campos.find(c => c.tagName === 'INPUT' && (c.type === 'password' || c.type === 'file')) || null;
      }
      return null;
    },
    addEventListener() {},
  };
}

function storageFake() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    key: (i) => Array.from(m.keys())[i] || null,
    get length() { return m.size; },
    _m: m,
  };
}

const formLargo = (dataset) => formFake([
  campo('an-nombre', { value: 'Coco' }),
  campo('an-raza', { value: 'Mestizo' }),
  campo('an-notas', { tagName: 'TEXTAREA', value: 'Muy sociable' }),
], Object.assign({ sarg0: 'false', sarg1: '' }, dataset || {}));

describe('Borradores de formulario', () => {
  const previo = global.localStorage;

  beforeEach(() => { global.localStorage = storageFake(); });
  afterEach(() => {
    if (previo === undefined) delete global.localStorage;
    else global.localStorage = previo;
  });

  it('la clave incluye la cuenta y el formulario, y sin cuenta no hay borrador', () => {
    const d = Object.create(Dashboard);
    d._userUid = 'u1';
    assert.equal(d._borradorClave(formLargo()), 'gn_borrador:u1:saveAnimal:false||');
    d._userUid = 'u1';
    assert.notEqual(d._borradorClave(formLargo()), d._borradorClave(formLargo({ sarg1: 'a1' })));
    d._userUid = '';
    assert.equal(d._borradorClave(formLargo()), '');
    assert.equal(d._borradorGuardar(formLargo()), false);
  });

  it('solo aplica a formularios de datos', () => {
    const d = Object.create(Dashboard);
    assert.equal(d._borradorAplica(formLargo()), true);
    assert.equal(d._borradorAplica(formFake([campo('x', { type: 'password' })])), false);
    // Un formulario con foto (archivo) sí conserva el resto de campos.
    assert.equal(d._borradorAplica(formFake([
      campo('foto', { type: 'file' }),
      campo('nombre', { value: 'Ana' }),
      campo('notas', { tagName: 'TEXTAREA' }),
    ])), true);
    assert.equal(d._borradorAplica(formFake([campo('a'), campo('b')])), false);
    assert.equal(d._borradorAplica(formFake([
      campo('a'), campo('b'), campo('c'), campo('d'), campo('e'), campo('f'),
    ])), true);
  });

  it('guarda y lee los campos, y eliminar borra la entrada', () => {
    const d = Object.create(Dashboard);
    d._userUid = 'u1';
    const form = formLargo();
    assert.equal(d._borradorGuardar(form), true);
    const clave = d._borradorClave(form);
    const leido = d._borradorLeer(clave);
    assert.equal(leido.campos['an-nombre'], 'Coco');
    assert.equal(leido.campos['an-notas'], 'Muy sociable');
    d._borradorEliminar(form);
    assert.equal(d._borradorLeer(clave), null);
  });

  it('no guarda un borrador vacío y limpia el anterior', () => {
    const d = Object.create(Dashboard);
    d._userUid = 'u1';
    const form = formLargo();
    assert.equal(d._borradorGuardar(form), true);
    form.querySelectorAll('input, select, textarea').forEach((c) => { c.value = ''; });
    assert.equal(d._borradorGuardar(form), false);
    assert.equal(d._borradorLeer(d._borradorClave(form)), null);
  });

  it('descarta borradores caducados', () => {
    const d = Object.create(Dashboard);
    d._userUid = 'u1';
    const clave = 'gn_borrador:u1:saveAnimal:false||';
    localStorage.setItem(clave, JSON.stringify({ v: 1, t: Date.now() - 8 * 24 * 60 * 60 * 1000, campos: { 'an-nombre': 'Viejo' } }));
    assert.equal(d._borradorLeer(clave), null);
    assert.equal(localStorage.getItem(clave), null);
  });

  it('restaura solo los valores guardados', () => {
    const d = Object.create(Dashboard);
    const form = formLargo();
    const campos = form.querySelectorAll('input, select, textarea');
    const n = d._borradorVolcar(form, { 'an-nombre': 'Luna', 'an-activo': true, 'no-existe': 'x' });
    assert.equal(n, 1);
    assert.equal(campos[0].value, 'Luna');
    assert.equal(campos[1].value, 'Mestizo');
  });

  it('la purga quita solo los caducados de la cuenta actual', () => {
    const d = Object.create(Dashboard);
    d._userUid = 'u1';
    const viejo = 'gn_borrador:u1:saveAnimal:false||';
    const nuevo = 'gn_borrador:u1:saveSocio:false||';
    const otro = 'gn_borrador:u2:saveAnimal:false||';
    localStorage.setItem(viejo, JSON.stringify({ v: 1, t: 1, campos: { a: 'x' } }));
    localStorage.setItem(nuevo, JSON.stringify({ v: 1, t: Date.now(), campos: { b: 'y' } }));
    localStorage.setItem(otro, JSON.stringify({ v: 1, t: 1, campos: { c: 'z' } }));
    d._borradorPurgarAntiguos();
    assert.equal(localStorage.getItem(viejo), null);
    assert.ok(localStorage.getItem(nuevo));
    assert.ok(localStorage.getItem(otro), 'otra cuenta no se toca hasta cambiar de usuario');
  });

  it('no gestiona los formularios marcados con data-borrador="0" (borrador propio)', () => {
    const d = Object.create(Dashboard);
    d._userUid = 'u1';
    const form = formLargo({ submit: 'saveWebEvento', sarg0: '', borrador: '0' });
    assert.equal(d._borradorAplica(form), false);
    assert.equal(d._borradorGuardar(form), false);
  });

  it('el texto de antigüedad es legible', () => {
    const d = Object.create(Dashboard);
    const ahora = Date.now();
    assert.equal(d._borradorCuando(ahora), 'hace un momento');
    assert.equal(d._borradorCuando(ahora - 5 * 60000), 'hace 5 min');
    assert.equal(d._borradorCuando(ahora - 3 * 3600000), 'hace 3 h');
    assert.equal(d._borradorCuando(ahora - 2 * 24 * 3600000), 'hace 2 días');
  });
});
