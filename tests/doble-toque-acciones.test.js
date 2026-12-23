/**
 * Fluidez de acciones: sin dobles envíos por doble clic o doble toque.
 *
 * Apps Script tarda 2-4 s por escritura y no tiene transacciones: un segundo
 * toque mientras la primera petición sigue en vuelo duplicaría correos, socios
 * o llamadas. Estas pruebas comprueban los guards de las acciones de escritura
 * que antes no tenían ninguno.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Dashboard = require('../src/js/dashboard.js');
const Web = require('../src/js/web.js');

const RAIZ = path.join(__dirname, '..');
const leer = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');

function bloqueMetodo(fuente, nombre) {
  const inicio = fuente.search(new RegExp('(^|\\n)\\s*(?:async\\s+)?' + nombre + '\\s*\\([^)]*\\)\\s*\\{'));
  if (inicio < 0) return '';
  const abre = fuente.indexOf('{', inicio);
  let depth = 0;
  for (let i = abre; i < fuente.length; i++) {
    if (fuente[i] === '{') depth++;
    else if (fuente[i] === '}') {
      depth--;
      if (depth === 0) return fuente.slice(inicio, i + 1);
    }
  }
  return '';
}

describe('doble toque · estado de solicitudes', () => {
  it('setEstado ignora un segundo cambio mientras el primero sigue en vuelo', async () => {
    const d = Object.create(Dashboard);
    d.states = {};
    d._busyOps = new Set();
    d._syncCard = () => {};
    d._scheduleTopbarAlerts = () => {};
    let llamadas = 0;
    let resolver = null;
    const prevApi = global.API;
    global.API = {
      setEstado: () => {
        llamadas += 1;
        return new Promise((resolve) => { resolver = resolve; });
      }
    };
    try {
      const p1 = d.setEstado('r1', 'aprobada', 'pre-acogida');
      const r2 = await d.setEstado('r1', 'descartada', 'pre-acogida');
      assert.equal(r2, false, 'el segundo cambio no se envía');
      assert.equal(llamadas, 1);
      resolver({ status: 'success' });
      assert.equal(await p1, true);
      assert.equal(d.states['pre-acogida::r1'], 'aprobada');
      // Tras terminar, otro cambio sí se puede hacer.
      resolver = null;
      const p3 = d.setEstado('r1', 'descartada', 'pre-acogida');
      resolver({ status: 'success' });
      assert.equal(await p3, true);
      assert.equal(llamadas, 2);
    } finally {
      global.API = prevApi;
    }
  });

  it('aprobarEncuesta no ejecuta dos veces la aprobación ni crea dos candidaturas', async () => {
    const d = Object.create(Dashboard);
    d.adopciones = [];
    d.acogidas = [];
    d.responses = { 'pre-acogida': [{ id: 'r1' }] };
    d._busyOps = new Set();
    d._casoAbiertoDeSolicitud = () => false;
    d._candidaturasDe = () => [{}];
    d._crearCandidatura = () => { d._creadas = (d._creadas || 0) + 1; };
    d._autoFamiliaDeEncuesta = async () => {};
    d.viewDetail = () => {};
    d.showSnackbar = () => {};
    let setEstadoCalls = 0;
    let resolver = null;
    d.setEstado = () => { setEstadoCalls += 1; return new Promise((resolve) => { resolver = resolve; }); };
    const p1 = d.aprobarEncuesta('pre-acogida', 'r1');
    const p2 = d.aprobarEncuesta('pre-acogida', 'r1');
    await p2;
    assert.equal(setEstadoCalls, 1);
    resolver(true);
    await p1;
    assert.equal(d._creadas || 0, 0);
  });

  it('descartarVoluntarioRespuesta ignora el segundo toque mientras confirma y guarda', async () => {
    const d = Object.create(Dashboard);
    d.responses = { 'voluntariado-solicitud': [{ id: 'r1', nombre: 'Ana', email: 'ana@test.es' }] };
    d._busyOps = new Set();
    d._voluntariosEl = () => null;
    d.renderVoluntarios = async () => {};
    d._scheduleTopbarAlerts = () => {};
    d.showSnackbar = () => {};
    let confirmaciones = 0;
    let resolver = null;
    d._confirm = () => { confirmaciones += 1; return new Promise((resolve) => { resolver = resolve; }); };
    d.setEstado = async () => true;
    const p1 = d.descartarVoluntarioRespuesta('r1');
    const p2 = d.descartarVoluntarioRespuesta('r1');
    await p2;
    assert.equal(confirmaciones, 1, 'no se abre dos veces la confirmación');
    resolver(true);
    await p1;
  });
});

describe('doble toque · socios', () => {
  it('_setSocioEstado bloquea el segundo toque mientras actualiza', async () => {
    const d = Object.create(Dashboard);
    d.socios = [{ id: 's1', estado: 'SOLICITUD' }];
    d._byId = Dashboard._byId.bind(d);
    d._busyOps = new Set();
    d._scheduleTopbarAlerts = () => {};
    d.viewSocio = () => {};
    d._snackErr = () => {};
    let llamadas = 0;
    let resolver = null;
    const prevApi = global.API;
    global.API = { updateSocio: () => { llamadas += 1; return new Promise((resolve) => { resolver = resolve; }); } };
    try {
      const p1 = d._setSocioEstado('s1', 'ACTIVO');
      const r2 = await d._setSocioEstado('s1', 'BAJA');
      assert.equal(r2, false);
      assert.equal(llamadas, 1);
      resolver({ status: 'success' });
      assert.equal(await p1, true);
      assert.equal(d.socios[0].estado, 'ACTIVO');
    } finally {
      global.API = prevApi;
    }
  });

  it('aprobarSocio no muestra éxito ni reintento duplicado si el backend falla', async () => {
    const d = Object.create(Dashboard);
    d.socios = [{ id: 's1', estado: 'SOLICITUD' }];
    d._byId = Dashboard._byId.bind(d);
    d._busyOps = new Set();
    d._scheduleTopbarAlerts = () => {};
    d.viewSocio = () => {};
    const avisos = [];
    d.showSnackbar = (msg, tipo) => avisos.push({ msg, tipo });
    d._snackErr = (err, msg) => avisos.push({ msg, tipo: 'error' });
    const prevApi = global.API;
    global.API = { updateSocio: async () => { throw new Error('sin red'); } };
    try {
      await d.aprobarSocio('s1');
    } finally {
      global.API = prevApi;
    }
    assert.ok(avisos.some((a) => a.tipo === 'error'), 'muestra el error');
    assert.ok(!avisos.some((a) => a.tipo === 'success'), 'no muestra un éxito falso');
    assert.equal(d.socios[0].estado, 'SOLICITUD', 'no cambia el estado local');
  });
});

describe('doble toque · acciones de escritura con guard', () => {
  const dash = leer('src/js/dashboard.js');
  const web = leer('src/js/web.js');

  it('las acciones de voluntariado, eventos y socios usan _busyStart', () => {
    const metodos = [
      'setEstado', 'aprobarEncuesta', 'restaurarEncuesta', '_setSocioEstado',
      'descartarVoluntarioRespuesta', 'reenviarEmailVoluntario', 'copiarEnlaceVoluntario',
      'reabrirCompromisoVoluntario', 'solicitarDocumentoVoluntario', 'reabrirVoluntarioEvento',
      'setVoluntarioEventoEstado', 'convertirPadrino', 'actualizarContratoAcogida',
      'enviarCarnetVoluntario', 'notaEliminarUI'
    ];
    for (const nombre of metodos) {
      const bloque = bloqueMetodo(dash, nombre);
      assert.ok(bloque, 'falta el método ' + nombre);
      assert.match(bloque, /_busyStart\(/, nombre + ' debe bloquear el doble toque');
      assert.match(bloque, /_busyEnd\(/, nombre + ' debe liberar el guard');
    }
  });

  it('las acciones del gestor web usan _webOcupado y liberan la clave', () => {
    const metodos = [
      'archivar', 'restaurarWebEvento', 'eliminarWebEvento', 'eliminarWebAnimal',
      'retirarWebAnimal', 'restaurarWebAnimal', 'retirarGrupo', 'restaurarGrupo',
      'eliminarGrupo', 'regenerarWeb', 'borrarMediaWeb', 'generarDescripcionRecuerdoWeb'
    ];
    for (const nombre of metodos) {
      const bloque = bloqueMetodo(web, nombre);
      assert.ok(bloque, 'falta el método ' + nombre);
      assert.match(bloque, /_webOcupado\(/, nombre + ' debe bloquear el doble toque');
      assert.match(bloque, /_webLibre\(/, nombre + ' debe liberar la clave');
    }
  });

  it('la delegación deshabilita el botón mientras una acción asíncrona sigue en vuelo', () => {
    assert.match(dash, /_marcarBotonAccion\(boton, res\)/);
    assert.match(dash, /boton\.disabled = true;\s*boton\.setAttribute\('aria-busy', 'true'\);/);
    assert.match(dash, /res\.then\(soltar, soltar\)/);
  });

  it('_marcarBotonAccion restaura el botón y respeta el que la acción deja deshabilitado', async () => {
    const crearBoton = () => ({
      disabled: false, isConnected: true, attrs: {},
      setAttribute(k, v) { this.attrs[k] = v; },
      getAttribute(k) { return this.attrs[k]; },
      removeAttribute(k) { delete this.attrs[k]; }
    });
    let resolver = null;
    const normal = crearBoton();
    Dashboard._marcarBotonAccion(normal, new Promise((r) => { resolver = r; }));
    assert.equal(normal.disabled, true);
    assert.equal(normal.attrs['aria-busy'], 'true');
    resolver();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(normal.disabled, false, 'se vuelve a habilitar al terminar');
    assert.equal(normal.attrs['aria-busy'], undefined);

    let resolverQr = null;
    const qr = crearBoton();
    Dashboard._marcarBotonAccion(qr, new Promise((r) => { resolverQr = r; }));
    // El QR quita aria-busy y deja el botón deshabilitado a propósito.
    qr.disabled = true;
    qr.removeAttribute('aria-busy');
    resolverQr();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(qr.disabled, true, 'no se rehabilita un botón que la acción deshabilitó a propósito');
  });

  it('_webOcupado bloquea la misma clave hasta liberarla', () => {
    const ctx = Object.create(Web);
    ctx._guardando = {};
    assert.equal(ctx._webOcupado('k1'), false);
    assert.equal(ctx._webOcupado('k1'), true);
    assert.equal(ctx._webOcupado('k2'), false);
    ctx._webLibre('k1');
    assert.equal(ctx._webOcupado('k1'), false);
  });
});
