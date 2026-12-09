/**
 * Lote de carteles desde el listado: una petición por animal, en cola desde el
 * navegador, con progreso y resumen final. Sin red ni DOM real.
 *
 * Fija el contrato que importa: no se genera nada si se cancela, se llama una
 * vez por animal en orden de lista, un fallo no aborta el resto y el botón
 * vuelve a su sitio pase lo que pase.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

const animal = (id, nombre, extra) => Object.assign({
  id: id,
  nombre: nombre,
  estado: 'disponible',
  contrato_ayuntamiento: true,
  especie: 'Perro'
}, extra || {});

/** Botón, texto del botón y caja de estado tal como los busca el método. */
function montarDom() {
  const texto = { textContent: 'Carteles (3)' };
  const boton = {
    disabled: false,
    querySelector: (sel) => (sel === '.btn-text' ? texto : null)
  };
  const caja = {
    textContent: '',
    hijos: [],
    appendChild(n) { this.hijos.push(n); return n; }
  };
  global.document = {
    querySelector: (sel) => (sel === '[data-action="generarCartelesAyuntamiento"]' ? boton : null),
    getElementById: (id) => (id === 'carteles-estado' ? caja : null),
    createElement: () => ({}),
    createTextNode: (t) => ({ texto: t })
  };
  return { boton: boton, texto: texto, caja: caja };
}

function preparar(lista, opciones) {
  const o = opciones || {};
  const dom = montarDom();
  const previo = {
    animales: Dashboard.animales,
    confirm: Dashboard._confirm,
    snack: Dashboard.showSnackbar,
    err: Dashboard._errMsg,
    api: global.API,
    doc: global.document,
    recorte: Dashboard._cartelFotoRecortada
  };
  const llamadas = [];
  const opcionesLlamadas = [];
  const fallos = o.fallos || {};

  Dashboard.animales = lista;
  Dashboard._confirm = async (msg, titulo, ok) => {
    Dashboard._ultimaConfirmacion = { msg: msg, titulo: titulo, ok: ok };
    return o.aceptar !== false;
  };
  Dashboard.showSnackbar = (msg, tipo) => { Dashboard._ultimoSnack = { msg: msg, tipo: tipo }; };
  Dashboard._errMsg = (e) => (e && e.message) || String(e);
  Dashboard._cartelFotoRecortada = async () => 'BASE64';
  global.API = {
    generarCartelAnimal: async (id, opciones) => {
      llamadas.push(id);
      opcionesLlamadas.push(opciones || {});
      if (fallos[id]) throw new Error(fallos[id]);
      return { nombre: id + '.pdf', carpeta: 'https://drive.example/carpeta', foto_recortada: true };
    }
  };

  return {
    dom: dom,
    llamadas: llamadas,
    opcionesLlamadas: opcionesLlamadas,
    restaurar() {
      Dashboard.animales = previo.animales;
      Dashboard._confirm = previo.confirm;
      Dashboard.showSnackbar = previo.snack;
      Dashboard._errMsg = previo.err;
      global.API = previo.api;
      global.document = previo.doc;
      Dashboard._cartelFotoRecortada = previo.recorte;
    }
  };
}

describe('carteles · lote desde el listado', () => {
  it('no genera nada si se cancela el aviso', async () => {
    const ctx = preparar([animal('a1', 'Nico'), animal('a2', 'Luna')], { aceptar: false });
    try {
      await Dashboard.generarCartelesAyuntamiento();
      assert.deepEqual(ctx.llamadas, []);
      assert.ok(/2 carteles/.test(Dashboard._ultimaConfirmacion.msg), 'el aviso dice cuántos son');
      assert.equal(ctx.dom.boton.disabled, false);
      assert.equal(ctx.dom.texto.textContent, 'Carteles (3)');
    } finally {
      ctx.restaurar();
    }
  });

  it('hace una petición por animal, en orden, y deja el resumen', async () => {
    const ctx = preparar([
      animal('a1', 'Nico'),
      animal('a2', 'Luna'),
      animal('a3', 'Otra', { contrato_ayuntamiento: false })
    ]);
    try {
      await Dashboard.generarCartelesAyuntamiento();
      assert.deepEqual(ctx.llamadas, ['a1', 'a2'], 'solo los del Ayuntamiento y en orden');
      assert.equal(ctx.dom.caja.textContent, '2 carteles creados');
      assert.equal(ctx.dom.texto.textContent, 'Carteles (3)', 'el botón recupera su texto');
      assert.equal(ctx.dom.boton.disabled, false, 'el botón vuelve a estar activo');
      assert.equal(Dashboard._ultimoSnack.tipo, 'success');
      assert.ok(ctx.dom.caja.hijos.some((h) => h && h.textContent === 'Abrir carpeta'), 'enlace a la carpeta');
    } finally {
      ctx.restaurar();
    }
  });

  it('usa el encuadre recibido y no vuelve a pedir confirmación', async () => {
    const ctx = preparar([animal('a1', 'Nico'), animal('a2', 'Luna')], { aceptar: false });
    try {
      await Dashboard.generarCartelesAyuntamiento({
        a1: { x: 0, y: 100 },
        a2: { x: 100, y: 0 }
      }, 0.75);
      assert.deepEqual(ctx.llamadas, ['a1', 'a2']);
      assert.equal(ctx.opcionesLlamadas[0].fotoRecorteBase64, 'BASE64');
      assert.equal(ctx.opcionesLlamadas[1].fotoRecorteBase64, 'BASE64');
      assert.equal(ctx.opcionesLlamadas[0].fotoEncuadre, undefined, 'no manda el punto al backend');
    } finally {
      ctx.restaurar();
    }
  });

  it('si uno falla sigue con el resto y lo cuenta en el resumen', async () => {
    const ctx = preparar([animal('a1', 'Nico'), animal('a2', 'Luna')], { fallos: { a2: 'sin foto' } });
    try {
      await Dashboard.generarCartelesAyuntamiento();
      assert.deepEqual(ctx.llamadas, ['a1', 'a2'], 'no se salta el siguiente');
      assert.match(ctx.dom.caja.textContent, /1 cartel creado · 1 con error/);
      assert.match(ctx.dom.caja.textContent, /Luna: sin foto/, 'el fallo dice de quién es');
      assert.equal(Dashboard._ultimoSnack.tipo, 'warning');
      assert.equal(ctx.dom.boton.disabled, false);
    } finally {
      ctx.restaurar();
    }
  });

  it('no arranca si no hay animales disponibles del Ayuntamiento', async () => {
    const ctx = preparar([animal('a1', 'Nico', { contrato_ayuntamiento: false })]);
    try {
      await Dashboard.generarCartelesAyuntamiento();
      assert.deepEqual(ctx.llamadas, []);
      assert.match(Dashboard._ultimoSnack.msg, /No hay animales disponibles/);
    } finally {
      ctx.restaurar();
    }
  });
});
