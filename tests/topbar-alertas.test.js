/**
 * Campana del topbar: las alertas pendientes deben reflejar el estado real.
 * Una solicitud aprobada, descartada o finalizada deja de contar como pendiente;
 * los cambios de estado vuelven a programar el repintado de la campana.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

function makeDash(extra = {}) {
  const d = Object.create(Dashboard);
  d.responses = {};
  d.states = {};
  d.voluntarios = [];
  d.socios = [];
  d.recordatorios = [];
  d._voluntarioEventosLista = [];
  d.puedeAccederPagina = () => true;
  d._puedeVerEncuestasAlertas = () => true;
  d._puedeGestionarRecordatorios = () => false;
  d._puedeVerAlertasVoluntariado = () => true;
  d._esHoy = (f) => String(f || '').startsWith('2026-12-18');
  d.getEstado = (id, sid) => d.states[sid + '::' + id] || 'pendiente';
  d._scheduleTopbarAlerts = () => { d._alertasProgramadas = (d._alertasProgramadas || 0) + 1; };
  d._syncCard = () => {};
  d._snackErr = () => {};
  d.viewSocio = () => {};
  return Object.assign(d, extra);
}

describe('campana del topbar · solicitudes pendientes', () => {
  it('excluye de voluntariado las respuestas aprobadas, descartadas y finalizadas', () => {
    const d = makeDash({
      responses: {
        'voluntariado-solicitud': [
          { id: 'r1', fecha_creacion: '2026-12-18 09:00' },
          { id: 'r2', fecha_creacion: '2026-12-18 10:00' },
          { id: 'r3', fecha_creacion: '2026-12-18 11:00' },
          { id: 'r4', fecha_creacion: '2026-12-18 12:00' },
          { id: 'r5', fecha_creacion: '2026-12-18 13:00' }
        ]
      },
      states: {
        'voluntariado-solicitud::r1': 'pendiente',
        'voluntariado-solicitud::r2': 'aprobada',
        'voluntariado-solicitud::r3': 'en_proceso',
        'voluntariado-solicitud::r4': 'descartada',
        'voluntariado-solicitud::r5': 'finalizada'
      }
    });
    const vol = d._alertasEncuestasHoy().find(a => a.surveyId === 'voluntariado-solicitud');
    assert.ok(vol, 'debe quedar la alerta con las solicitudes abiertas');
    assert.equal(vol.count, 2);
  });

  it('excluye también las encuestas de adopción y acogida aprobadas', () => {
    const d = makeDash({
      responses: {
        'pre-adopcion-perros': [
          { id: 'p1', fecha_creacion: '2026-12-18 09:00' },
          { id: 'p2', fecha_creacion: '2026-12-18 10:00' },
          { id: 'p3', fecha_creacion: '2026-12-18 11:00' }
        ]
      },
      states: {
        'pre-adopcion-perros::p1': 'pendiente',
        'pre-adopcion-perros::p2': 'aprobada',
        'pre-adopcion-perros::p3': 'en_proceso'
      }
    });
    const perros = d._alertasEncuestasHoy().find(a => a.surveyId === 'pre-adopcion-perros');
    assert.ok(perros);
    assert.equal(perros.count, 2);
  });

  it('suma las altas manuales en SOLICITUD de hoy sin duplicar respuestas del formulario', () => {
    const d = makeDash({
      responses: {
        'voluntariado-solicitud': [
          { id: 'r1', fecha_creacion: '2026-12-18 09:00', email: 'form@example.test', dni: '12345678A' }
        ]
      },
      states: { 'voluntariado-solicitud::r1': 'pendiente' },
      voluntarios: [
        { id: 'v1', estado: 'SOLICITUD', fecha_solicitud: '2026-12-18', email: 'manual@example.test', dni_nie: '11111111A' },
        { id: 'v2', estado: 'PENDIENTE_CURSO', fecha_solicitud: '2026-12-18', email: 'curso@example.test' },
        { id: 'v3', estado: 'SOLICITUD', fecha_solicitud: '2026-12-18', email: 'form@example.test', dni_nie: '12345678A' },
        { id: 'v4', estado: 'SOLICITUD', fecha_solicitud: '2026-12-17', email: 'ayer@example.test' }
      ]
    });
    const vol = d._alertasEncuestasHoy().find(a => a.surveyId === 'voluntariado-solicitud');
    assert.ok(vol);
    assert.equal(vol.count, 2, 'respuesta del formulario + alta manual de hoy');
  });

  it('al aprobar una respuesta desaparece de la campana y se repinta', async () => {
    const d = makeDash({
      responses: { 'voluntariado-solicitud': [{ id: 'r1', fecha_creacion: '2026-12-18 09:00' }] },
      states: {}
    });
    const prevApi = global.API;
    global.API = { setEstado: async () => ({ status: 'success' }) };
    try {
      const ok = await d.setEstado('r1', 'aprobada', 'voluntariado-solicitud');
      assert.equal(ok, true);
    } finally {
      global.API = prevApi;
    }
    assert.equal(d.states['voluntariado-solicitud::r1'], 'aprobada');
    assert.ok(d._alertasProgramadas >= 1, 'debe reprogramar la campana');
    assert.equal(d._alertasEncuestasHoy().length, 0);
  });

  it('al aprobar un socio desaparece de la campana y se repinta', async () => {
    const d = makeDash({
      socios: [{ id: 's1', nombre: 'Ana', estado: 'SOLICITUD', fecha_solicitud: '2026-12-18' }]
    });
    const prevApi = global.API;
    global.API = { updateSocio: async () => ({ status: 'success' }) };
    try {
      await d._setSocioEstado('s1', 'ACTIVO');
    } finally {
      global.API = prevApi;
    }
    assert.equal(d.socios[0].estado, 'ACTIVO');
    assert.ok(d._alertasProgramadas >= 1, 'debe reprogramar la campana');
    assert.equal(d._alertasSociosHoy().length, 0);
  });

  it('al recargar los eventos de voluntariado se repinta la campana', async () => {
    const d = makeDash({ _voluntarioEventosLista: null });
    const prevApi = global.API;
    global.API = { getVoluntarioEventos: async () => ({ status: 'success', data: [{ id: 'e1' }] }) };
    try {
      await d._cargarVoluntarioEventos(true);
    } finally {
      global.API = prevApi;
    }
    assert.equal(d._voluntarioEventosLista.length, 1);
    assert.ok(d._alertasProgramadas >= 1, 'debe reprogramar la campana');
  });
});

describe('campana del topbar · recordatorios', () => {
  it('solo lista los recordatorios abiertos, sin botones de Gestionar ni Nuevo', () => {
    const d = makeDash({
      _puedeGestionarRecordatorios: () => true,
      recordatorios: [
        { id: 'r1', titulo: 'Vacuna Luna', fecha: '2026-12-20', notas: 'Llevar cartilla', hecho: false, creado_por: 'Ana' },
        { id: 'r2', titulo: 'Ya hecho', fecha: '2026-12-10', hecho: true }
      ]
    });
    const html = d._notifPanelHtml([], d._alertasRecordatorios(), [], null);
    assert.match(html, /Recordatorios/);
    assert.match(html, /Vacuna Luna/);
    assert.match(html, /Llevar cartilla/);
    assert.match(html, /Creado por Ana/);
    assert.doesNotMatch(html, /Ya hecho/, 'solo lista los abiertos');
    assert.doesNotMatch(html, /data-action=/, 'la campana no gestiona recordatorios');
    assert.doesNotMatch(html, /Gestionar/);
    assert.doesNotMatch(html, /Nuevo/);
    assert.doesNotMatch(html, /notif-footer/);
  });

  it('sin recordatorios abiertos no pinta la seccion vacia ni botones', () => {
    const d = makeDash({
      _puedeGestionarRecordatorios: () => true,
      recordatorios: [{ id: 'r2', titulo: 'Ya hecho', fecha: '2026-12-10', hecho: true }]
    });
    assert.equal(d._alertasRecordatorios().length, 0, 'solo cuentan los abiertos');
    const html = d._notifPanelHtml([], d._alertasRecordatorios(), [], null);
    assert.doesNotMatch(html, /notif-section/);
    assert.match(html, /Todo al día/);
    assert.doesNotMatch(html, /data-action=/);
    assert.doesNotMatch(html, /Gestionar/);
    assert.doesNotMatch(html, /Nuevo/);
  });
});
