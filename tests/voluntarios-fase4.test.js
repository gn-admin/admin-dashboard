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
    assert.equal(d._telefonoNormalizado('+34 600 123 123'), '34600123123');
    assert.equal(d._telefonoNormalizado('0034 600 123 123'), '34600123123');
    assert.equal(d._telefonoNormalizado('943 11 22 33'), '943112233');
    assert.equal(d._telefonoNormalizado('#ERROR!'), '');
    assert.equal(d._fechaValida('2026-12-15'), true);
    assert.equal(d._fechaValida('15/12/2026'), true);
    assert.equal(d._fechaValida('2026-02-30'), false);
    assert.equal(d._fechaValida(''), false);
    assert.equal(d._dniNormalizado(' 12345678-z '), '12345678Z');
  });

  it('guarda el teléfono con + sin el signo para que Sheets no lo tome por fórmula', async () => {
    const d = Object.create(Dashboard);
    const campos = {
      'vol-nombre': { value: 'Ana' },
      'vol-email': { value: 'ana@test.es' },
      'vol-telefono': { value: '+34 600 123 123' },
      'vol-dni': { value: '12345678Z' }
    };
    const prevDoc = global.document;
    const prevApi = global.API;
    let enviado = null;
    global.document = { getElementById: (id) => campos[id] || null };
    global.API = { updateVoluntario: async (id, data) => { enviado = data; return { data }; } };
    d.voluntarios = [{ id: 'v1', nombre: 'Ana', email: 'ana@test.es', telefono: '600123123', dni_nie: '12345678Z', estado: 'SOLICITUD', origen_tipo: 'manual' }];
    d._guardando = () => () => {};
    d._confirm = async () => true;
    d._scheduleTopbarAlerts = () => {};
    d.showSnackbar = () => {};
    d.cancelForm = () => {};
    d.viewVoluntario = () => {};
    try {
      await Dashboard.saveVoluntario.call(d, { preventDefault() {}, target: {} }, true, 'v1');
    } finally {
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
      if (prevApi === undefined) delete global.API; else global.API = prevApi;
    }
    assert.ok(enviado, 'debe guardar la ficha');
    assert.equal(enviado.telefono, '34600123123');
  });

  it('muestra vacío el teléfono antiguo guardado como #ERROR! en los formularios', () => {
    const d = Object.create(Dashboard);
    assert.equal(d._telefonoVisible('#ERROR!'), '');
    assert.equal(d._telefonoVisible('+34 600 123 123'), '+34 600 123 123');
    const html = d._voluntarioAprobacionCamposHtml('vol-ap', { telefono: '#ERROR!' }, '');
    assert.doesNotMatch(html, /#ERROR!/);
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

  it('pide confirmación al editar datos sensibles de una ficha de Formación', async () => {
    const d = Object.create(Dashboard);
    const v = {
      id: 'v-form', estado: 'PENDIENTE_CURSO', origen_tipo: 'formulario', form1_response_id: 'resp-zz-test',
      nombre: 'ZZ TEST Ana Formación', email: 'zz.test.formacion@example.test', telefono: '600123123',
      dni_nie: '12345678Z', fecha_nacimiento: '1990-12-03', localidad: 'Irun',
      direccion_postal: 'Calle ZZ TEST 1', codigo_postal: '20301',
      seccion_asignada: 'Perros', area_actividad: 'Paseos', disponibilidad_horaria: 'Tardes',
      descripcion_actividades: 'Paseos', notas: ''
    };
    d.voluntarios = [v];
    const campos = {
      'vol-nombre': v.nombre,
      'vol-email': 'zz.test.nueva@example.test',
      'vol-telefono': v.telefono,
      'vol-dni': '87654321X',
      'vol-seccion': 'Gatos',
      'vol-area': v.area_actividad,
      'vol-nacimiento': v.fecha_nacimiento,
      'vol-localidad': v.localidad,
      'vol-direccion': v.direccion_postal,
      'vol-cp': v.codigo_postal,
      'vol-disponibilidad': v.disponibilidad_horaria,
      'vol-actividades': v.descripcion_actividades,
      'vol-notas': 'Nota ZZ TEST'
    };
    const prevDoc = global.document;
    const prevApi = global.API;
    let aceptar = false;
    let llamadas = 0;
    let liberado = 0;
    let ultimoEnvio = null;
    const confirmaciones = [];
    global.document = { getElementById: (id) => (campos[id] !== undefined ? { value: campos[id] } : null) };
    global.API = { updateVoluntario: async (id, data) => { llamadas += 1; ultimoEnvio = { id, data }; return { data }; } };
    d._guardando = () => () => { liberado += 1; };
    d._confirm = async (msg, title, okLabel) => {
      confirmaciones.push({ msg, title, okLabel });
      return aceptar;
    };
    d._scheduleTopbarAlerts = () => {};
    d.showSnackbar = () => {};
    d.cancelForm = () => {};
    d.viewVoluntario = () => {};
    try {
      await Dashboard.saveVoluntario.call(d, { preventDefault() {}, target: {} }, true, 'v-form');
      assert.equal(llamadas, 0, 'cancelar no llama al backend');
      assert.equal(liberado, 1, 'el guard se libera al cancelar');
      assert.equal(confirmaciones.length, 1);
      assert.equal(confirmaciones[0].title, 'Cambiar datos sensibles');
      assert.equal(confirmaciones[0].okLabel, 'Sí, cambiar');
      assert.match(confirmaciones[0].msg, /zz\.test\.formacion@example\.test/);
      assert.match(confirmaciones[0].msg, /zz\.test\.nueva@example\.test/);
      assert.match(confirmaciones[0].msg, /87654321X/);

      aceptar = true;
      await Dashboard.saveVoluntario.call(d, { preventDefault() {}, target: {} }, true, 'v-form');
    } finally {
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
      if (prevApi === undefined) delete global.API; else global.API = prevApi;
    }
    assert.equal(llamadas, 1, 'al confirmar se guarda una vez');
    assert.equal(liberado, 2);
    assert.equal(ultimoEnvio.id, 'v-form');
    assert.equal(ultimoEnvio.data.email, 'zz.test.nueva@example.test');
    assert.equal(ultimoEnvio.data.dni_nie, '87654321X');
    assert.equal(ultimoEnvio.data.seccion_asignada, 'Gatos');
    assert.equal(ultimoEnvio.data.notas, 'Nota ZZ TEST');
    assert.equal(v.email, 'zz.test.nueva@example.test');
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

  it('la ficha y el modal no dicen «email enviado» si el email es el de la asociación', () => {
    const d = Object.create(Dashboard);
    const prevConf = global.CONFIG;
    const prevIcons = global.Icons;
    global.CONFIG = { contacto: { email: 'asociacion@test.es' } };
    global.Icons = new Proxy({}, { get: () => '' });
    try {
      const v = { id: 'v1', nombre: 'Ana', email: 'asociacion@test.es', estado: 'PENDIENTE_CURSO', token_alta: 't', token_expira_en: '2026-12-31T00:00:00.000Z' };
      const html = d._enlaceVoluntarioHtml(v, 'https://x.test/alta', '2026-12-31T00:00:00.000Z', 'curso', { email_enviado: true, email_to: 'asociacion@test.es' });
      assert.doesNotMatch(html, /Email enviado/i);
      assert.match(html, /buzón de la asociación/);
      const resultado = d._voluntarioResultadoEnvio({ email_enviado: true, email_to: 'asociacion@test.es' }, v.email, v);
      assert.equal(resultado.tono, 'warning');
      assert.doesNotMatch(resultado.texto, /Email enviado/i);
      assert.match(resultado.texto, /no a la persona/);
      const ficha = d._voluntarioUltimoEnvioTexto({ email: 'asociacion@test.es', ultimo_envio_estado: 'buzon_asociacion', ultimo_envio_en: '2026-12-22T10:00:00.000Z', ultimo_envio_fase: 'curso', ultimo_envio_to: 'asociacion@test.es' });
      assert.doesNotMatch(ficha, /email enviado/i);
      assert.match(ficha, /buzón de la asociación/);
    } finally {
      if (prevConf === undefined) delete global.CONFIG; else global.CONFIG = prevConf;
      if (prevIcons === undefined) delete global.Icons; else global.Icons = prevIcons;
    }
  });

  it('el botón de WhatsApp usa el teléfono de la ficha o el enlace genérico', () => {
    const d = Object.create(Dashboard);
    const prevIcons = global.Icons;
    global.Icons = new Proxy({}, { get: () => '' });
    try {
      const base = { id: 'v1', nombre: 'Ana', email: 'ana@test.es', estado: 'PENDIENTE_CURSO', token_alta: 't', token_expira_en: '2026-12-31T00:00:00.000Z' };
      const conTel = d._enlaceVoluntarioHtml(Object.assign({}, base, { telefono: '+34 600 123 123' }), 'https://x.test/alta', '', 'curso');
      assert.match(conTel, /href="https:\/\/wa\.me\/34600123123\?text=/);
      assert.doesNotMatch(conTel, /wa\.me\/\?text=/);
      const fijo = d._voluntarioTelefonoWhatsapp('943 11 22 33');
      assert.equal(fijo, '34943112233');
      const generico = d._enlaceVoluntarioHtml(base, 'https://x.test/alta', '', 'curso');
      assert.match(generico, /href="https:\/\/wa\.me\/\?text=/);
      assert.equal(d._voluntarioTelefonoWhatsapp(''), '');
      assert.equal(d._voluntarioTelefonoWhatsapp('12'), '');
      assert.equal(d._voluntarioTelefonoWhatsapp('12345678'), '', 'sin prefijo internacional no se inventa el país');
      assert.equal(d._voluntarioTelefonoWhatsapp('+34 600 123 123'), '34600123123');
      assert.equal(d._voluntarioTelefonoWhatsapp('34600123123'), '34600123123');
      assert.equal(d._voluntarioTelefonoWhatsapp('0034 600 123 123'), '34600123123');
      assert.equal(d._voluntarioTelefonoWhatsapp('#ERROR!'), '');
    } finally {
      if (prevIcons === undefined) delete global.Icons; else global.Icons = prevIcons;
    }
  });

  it('un enlace nuevo no muestra el último envío de un enlace anterior', () => {
    const d = Object.create(Dashboard);
    const prevConf = global.CONFIG;
    const prevIcons = global.Icons;
    global.CONFIG = { contacto: { email: 'asociacion@test.es' } };
    global.Icons = new Proxy({}, { get: () => '' });
    try {
      const v = {
        id: 'v1', nombre: 'Ana', email: 'ana@test.es', estado: 'PENDIENTE_COMPROMISO', token_alta: 't',
        ultimo_envio_estado: 'enviado', ultimo_envio_en: '2026-12-22T10:00:00.000Z',
        ultimo_envio_fase: 'compromiso', ultimo_envio_to: 'ana@test.es'
      };
      const nuevo = d._enlaceVoluntarioHtml(v, 'https://x.test/nuevo', '', 'compromiso');
      assert.doesNotMatch(nuevo, /Email enviado/i);
      assert.doesNotMatch(nuevo, /A la persona/);
      const actual = d._enlaceVoluntarioHtml(v, 'https://x.test/actual', '', 'compromiso', undefined, { ultimoEnvio: true });
      assert.match(actual, /Email enviado/);
      const otraFase = d._enlaceVoluntarioHtml(v, 'https://x.test/curso', '', 'curso', undefined, { ultimoEnvio: true });
      assert.doesNotMatch(otraFase, /Email enviado/i);
    } finally {
      if (prevConf === undefined) delete global.CONFIG; else global.CONFIG = prevConf;
      if (prevIcons === undefined) delete global.Icons; else global.Icons = prevIcons;
    }
  });

  it('aplica y resume el estado real del último envío guardado', () => {
    const d = Object.create(Dashboard);
    const prevConf = global.CONFIG;
    global.CONFIG = { contacto: { email: 'asociacion@test.es' } };
    try {
      const v = { email: 'ana@test.es' };
      d._voluntarioAplicarUltimoEnvio(v, {
        ultimo_envio_estado: 'enviado', ultimo_envio_en: '2026-12-22T10:00:00.000Z',
        ultimo_envio_fase: 'curso', ultimo_envio_to: 'ana@test.es', ultimo_envio_error: ''
      });
      assert.equal(v.ultimo_envio_estado, 'enviado');
      assert.match(d._voluntarioUltimoEnvioTexto(v), /A la persona \(ana@test\.es\)/);
      const fallo = d._voluntarioUltimoEnvioTexto({ email: 'ana@test.es', ultimo_envio_estado: 'error', ultimo_envio_error: 'sin permisos' });
      assert.match(fallo, /Falló el envío: sin permisos/);
      assert.equal(d._voluntarioUltimoEnvioTexto({}), '');
      assert.match(d._voluntarioUltimoEnvioTexto({ email: 'asociacion@test.es', ultimo_envio_estado: 'enviado' }), /buzón de la asociación/);
    } finally {
      if (prevConf === undefined) delete global.CONFIG; else global.CONFIG = prevConf;
    }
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
