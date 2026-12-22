/**
 * Voluntariado · Fase 4: aviso de DNI duplicado al aprobar, quitar todas las
 * sesiones de un evento y validaciones básicas de formularios.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

describe('Voluntariado · Fase 4', () => {
  it('valida email, teléfono, fecha y normaliza DNI', () => {
    const d = Object.create(Dashboard);
    assert.equal(d._emailValido('ana@example.test'), true);
    assert.equal(d._emailValido('ana@example'), false);
    assert.equal(d._emailValido(''), false);
    assert.equal(d._telefonoValido(''), true);
    assert.equal(d._telefonoValido('+34 600 123 123'), true);
    assert.equal(d._telefonoValido('600123123'), true);
    assert.equal(d._telefonoValido('600 abc'), false);
    assert.equal(d._telefonoValido('12'), false);
    assert.equal(d._fechaValida('2026-12-15'), true);
    assert.equal(d._fechaValida('15/12/2026'), true);
    assert.equal(d._fechaValida('2026-02-30'), false);
    assert.equal(d._fechaValida(''), false);
    assert.equal(d._dniNormalizado(' 12345678-z '), '12345678Z');
  });

  it('detecta un DNI activo duplicado y excluye la propia ficha', () => {
    const d = Object.create(Dashboard);
    d.voluntarios = [
      { id: 'v1', nombre: 'Ana Activa', email: 'ana@test.es', dni_nie: '12345678Z', estado: 'ACTIVO' },
      { id: 'v2', nombre: 'Luis Solicitud', email: 'luis@test.es', dni_nie: '12345678Z', estado: 'SOLICITUD' }
    ];
    assert.equal(d._voluntarioPorDniActivo('12345678-z', 'v2').id, 'v1');
    assert.equal(d._voluntarioPorDniActivo('12345678Z', 'v1'), null);
    assert.equal(d._voluntarioPorDniActivo('00000000T', 'v2'), null);
    assert.match(d._voluntarioDniAvisoTexto(d._voluntarioPorDniActivo('12345678Z', 'v2')), /Ana Activa/);
    assert.match(d._voluntarioDniAvisoHtml('vol-ap', '12345678Z', 'v2'), /voluntario activo/);
    assert.match(d._voluntarioDniAvisoHtml('vol-ap', '00000000T', 'v2'), /hidden/);
  });

  it('detecta cambios sensibles al aprobar y pide confirmación antes de guardar', async () => {
    const d = Object.create(Dashboard);
    const antes = { nombre: 'Ana Sol', email: 'ana@test.es', dni_nie: '12345678Z', telefono: '600123123', fecha_nacimiento: '1990-12-03', localidad: 'Irun', direccion_postal: 'Calle 1', codigo_postal: '20301' };
    const igual = Object.assign({}, antes, { email: 'ANA@test.es', dni_nie: '12345678-z' });
    assert.equal(d._voluntarioCambiosSensiblesAprobacion(antes, igual).length, 0);

    const cambios = d._voluntarioCambiosSensiblesAprobacion(antes, Object.assign({}, igual, { dni_nie: '87654321X', email: 'nueva@test.es' }));
    assert.deepEqual(cambios.map(c => c.clave), ['email', 'dni_nie']);
    let confirmado = null;
    d._confirm = async (msg, title, okLabel) => { confirmado = { msg, title, okLabel }; return false; };
    assert.equal(await d._voluntarioConfirmarCambiosSensibles(cambios), false);
    assert.equal(confirmado.title, 'Cambiar datos sensibles');
    assert.match(confirmado.msg, /ana@test\.es/);
    assert.match(confirmado.msg, /nueva@test\.es/);
    assert.match(confirmado.msg, /87654321X/);

    // Si se cancela la confirmación, no se llama al backend y se libera el guard.
    const v = { id: 'v1', estado: 'SOLICITUD', nombre: 'Ana Sol', email: 'ana@test.es', dni_nie: '12345678Z', telefono: '600123123' };
    d.voluntarios = [v];
    let llamadas = 0;
    let liberado = 0;
    const campos = {
      'vol-ap-nombre': { value: v.nombre },
      'vol-ap-email': { value: v.email },
      'vol-ap-dni': { value: '87654321X' },
      'vol-ap-telefono': { value: v.telefono }
    };
    const prevDoc = global.document;
    const prevApi = global.API;
    global.document = { getElementById: (id) => campos[id] || null };
    global.API = { aprobarVoluntario: async () => { llamadas += 1; return { data: {} }; } };
    d._guardando = () => () => { liberado += 1; };
    d._voluntarioEventosSeleccionados = () => [];
    d.showSnackbar = () => {};
    try {
      await d.saveAprobarVoluntario({ preventDefault() {}, target: {} }, 'v1');
    } finally {
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
      if (prevApi === undefined) delete global.API; else global.API = prevApi;
    }
    assert.equal(llamadas, 0, 'el backend no recibe datos si se cancela');
    assert.equal(liberado, 1, 'el guard se libera al cancelar');
  });

  it('agrupa actividades activas por evento y voluntario', () => {
    const d = Object.create(Dashboard);
    const mapa = d._voluntarioActividadesActivasPorPersona([
      { id: 'a1', publicacion_id: 'ev1', voluntario_id: 'v1', tipo: 'asistencia_evento', estado: 'inscrito' },
      { id: 'a2', publicacion_id: 'ev1', voluntario_id: 'v1', tipo: 'asistencia_evento', estado: 'asistio' },
      { id: 'a3', publicacion_id: 'ev1', voluntario_id: 'v1', tipo: 'asistencia_evento', estado: 'cancelado' },
      { id: 'a4', publicacion_id: 'ev1', voluntario_id: 'v2', tipo: 'asistencia_evento', estado: 'inscrito' },
      { id: 'a5', publicacion_id: 'ev1', voluntario_id: 'v1', tipo: 'actividad_interna', estado: 'realizada' }
    ]);
    assert.deepEqual((mapa.get('ev1|v1') || []).map((a) => a.id), ['a1', 'a2']);
    assert.deepEqual((mapa.get('ev1|v2') || []).map((a) => a.id), ['a4']);
  });

  it('quitar todas las sesiones cancela solo los registros activos de esa persona en el evento', async () => {
    const d = Object.create(Dashboard);
    const prevApi = global.API;
    const llamadas = [];
    global.API = {
      getVoluntarioActividades: async () => ({
        data: [
          { id: 'a1', publicacion_id: 'ev1', voluntario_id: 'v1', tipo: 'asistencia_evento', estado: 'inscrito' },
          { id: 'a2', publicacion_id: 'ev1', voluntario_id: 'v1', tipo: 'asistencia_evento', estado: 'asistio' },
          { id: 'a3', publicacion_id: 'ev1', voluntario_id: 'v1', tipo: 'asistencia_evento', estado: 'cancelado' },
          { id: 'a4', publicacion_id: 'ev1', voluntario_id: 'v2', tipo: 'asistencia_evento', estado: 'inscrito' },
          { id: 'a5', publicacion_id: 'ev1', voluntario_id: 'v1', tipo: 'actividad_interna', estado: 'realizada' },
          { id: 'a6', publicacion_id: 'ev2', voluntario_id: 'v1', tipo: 'asistencia_evento', estado: 'inscrito' }
        ]
      }),
      setVoluntarioActividadEstado: async (id, estado) => { llamadas.push([id, estado]); }
    };
    d.voluntarios = [{ id: 'v1', nombre: 'Ana Activa' }];
    d._confirm = async (msg, title, okLabel) => {
      d._confirmArgs = { msg, title, okLabel };
      return true;
    };
    d._busyStart = () => true;
    d._busyEnd = () => {};
    d.showSnackbar = (msg, tipo) => { d._snack = { msg, tipo }; };
    d.viewVoluntario = async (id) => { d._vista = ['vol', id]; };
    d.viewVoluntarioEvento = async (id) => { d._vista = ['ev', id]; };
    try {
      await d.quitarVoluntarioEventoTodas('ev1', 'Ana Activa', 'v1', 'voluntario');
    } finally {
      if (prevApi === undefined) delete global.API; else global.API = prevApi;
    }
    assert.deepEqual(llamadas, [['a1', 'cancelado'], ['a2', 'cancelado']]);
    assert.match(d._confirmArgs.msg, /2 registros activos/);
    assert.equal(d._confirmArgs.title, 'Quitar de todas las sesiones');
    assert.deepEqual(d._vista, ['vol', 'v1']);
    assert.equal(d._snack.tipo, 'success');
  });

  it('quitar todas las sesiones no escribe si se cancela la confirmación', async () => {
    const d = Object.create(Dashboard);
    const prevApi = global.API;
    let escrituras = 0;
    global.API = {
      getVoluntarioActividades: async () => ({
        data: [{ id: 'a1', publicacion_id: 'ev1', voluntario_id: 'v1', tipo: 'asistencia_evento', estado: 'inscrito' }]
      }),
      setVoluntarioActividadEstado: async () => { escrituras++; }
    };
    d._confirm = async () => false;
    d.showSnackbar = () => {};
    try {
      await d.quitarVoluntarioEventoTodas('ev1', 'Ana', 'v1', 'evento');
    } finally {
      if (prevApi === undefined) delete global.API; else global.API = prevApi;
    }
    assert.equal(escrituras, 0);
  });

  it('quitar todas las sesiones avisa si falla alguna cancelación', async () => {
    const d = Object.create(Dashboard);
    const prevApi = global.API;
    global.API = {
      getVoluntarioActividades: async () => ({
        data: [
          { id: 'a1', publicacion_id: 'ev1', voluntario_id: 'v1', tipo: 'asistencia_evento', estado: 'inscrito' },
          { id: 'a2', publicacion_id: 'ev1', voluntario_id: 'v1', tipo: 'asistencia_evento', estado: 'asistio' }
        ]
      }),
      setVoluntarioActividadEstado: async (id) => {
        if (id === 'a2') throw new Error('fallo de red');
      }
    };
    d._confirm = async () => true;
    d._busyStart = () => true;
    d._busyEnd = () => {};
    d.showSnackbar = (msg, tipo) => { d._snack = { msg, tipo }; };
    d.viewVoluntarioEvento = async () => {};
    d.voluntarios = [];
    try {
      await d.quitarVoluntarioEventoTodas('ev1', 'Ana', 'v1', 'evento');
    } finally {
      if (prevApi === undefined) delete global.API; else global.API = prevApi;
    }
    assert.match(d._snack.msg, /1 de 2/);
    assert.equal(d._snack.tipo, 'warning');
  });
});
