/**
 * Resumen PDF de una adopción finalizada y botón «Descargar Resumen».
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');
if (typeof global.Icons === 'undefined') global.Icons = new Proxy({}, { get: () => '' });
global.Dashboard = Dashboard;
Dashboard.states = Dashboard.states || {};

const PdfExport = require('../src/js/pdf-export.js');

const DATOS = {
  caso: {
    id: 'ado_1', animal: 'Félix', fase: 'Seguimiento', desenlace: 'finalizada',
    fecha: '2026-10-01', fecha_entrega: '2026-11-05', fecha_cierre: '2026-12-10',
    motivo_cierre: 'Adaptación completada sin incidencias.'
  },
  animal: {
    nombre: 'Félix', especie: 'Gato', raza: 'Común', sexo: 'Macho', edad: '2 años',
    microchip: '941000012345678', referencia: 'REF-7', fecha_nacimiento: '2024-03-01',
    peso: '4,5 kg', tamano: 'Mediano', capa: 'Atigrado', color: 'Gris', esterilizada: true,
    estado: 'Adoptado', origen: 'Ayuntamiento de Irun', fecha_ingreso: '2026-09-01',
    descripcion: 'Gato sociable y tranquilo.', foto: ''
  },
  adoptante: {
    nombre: 'Ana Pérez', email: 'ana@example.com', telefono: '600111222',
    dni: '12345678Z', direccion: 'Calle Mayor 1', ciudad: 'Irún', tutor: ''
  },
  fases: ['Encuesta recibida', 'Revision', 'Visita domiciliaria', 'Contrato', 'Seguimiento'],
  faseActual: 'Seguimiento',
  historial: [
    { fecha: '2026-10-01', accion: 'avance', fase_origen: 'Encuesta recibida', fase_destino: 'Revision', nota: 'Primera llamada', usuario: 'Equipo' },
    { fecha: '2026-11-05', accion: 'avance', fase_origen: 'Contrato', fase_destino: 'Seguimiento', nota: 'Entrega realizada', usuario: 'Equipo' },
    { fecha: '2026-12-10', accion: 'cierre', fase_origen: 'Seguimiento', fase_destino: 'Finalizada', nota: 'Cierre correcto', usuario: 'Equipo' }
  ],
  notasCaso: [{ autor: 'Elena', fecha: '2026-11-20', texto: 'Seguimiento telefónico correcto.' }],
  notasSolicitud: [{ autor: 'Marta', fecha: '2026-09-20', texto: 'Revisada la vivienda.' }]
};

describe('Resumen PDF de adopción finalizada', () => {
  it('incluye todas las fases, el animal, el adoptante y las notas', () => {
    const html = PdfExport._buildResumenAdopcion(DATOS, '');
    for (const fase of DATOS.fases) assert.match(html, new RegExp(fase));
    assert.match(html, /Resumen de adopción/);
    assert.match(html, /Finalizada/);
    assert.match(html, /Félix/);
    assert.match(html, /Microchip/);
    assert.match(html, /941000012345678/);
    assert.match(html, /Ayuntamiento de Irun/);
    assert.match(html, /Gato sociable y tranquilo/);
    assert.match(html, /Ana Pérez/);
    assert.match(html, /12345678Z/);
    assert.match(html, /ana@example\.com/);
    assert.match(html, /Calle Mayor 1/);
    assert.match(html, /Seguimiento telefónico correcto/);
    assert.match(html, /Revisada la vivienda/);
    assert.match(html, /Entrega realizada/);
    assert.match(html, /Cierre correcto/);
    assert.match(html, /Adaptación completada sin incidencias/);
  });

  it('normaliza las fases antiguas Entrega y Prueba a Seguimiento', () => {
    const html = PdfExport._buildResumenAdopcion(Object.assign({}, DATOS, {
      fases: ['Encuesta recibida', 'Revision', 'Visita domiciliaria', 'Contrato', 'Entrega', 'Prueba', 'Seguimiento'],
      faseActual: 'Prueba',
      historial: [
        { fecha: '2026-10-01', accion: 'avance', fase_origen: 'Contrato', fase_destino: 'Entrega', nota: 'Paso antiguo', usuario: 'Equipo' },
        { fecha: '2026-11-05', accion: 'avance', fase_origen: 'Prueba', fase_destino: 'Seguimiento', nota: 'Paso antiguo 2', usuario: 'Equipo' }
      ]
    }), '');
    assert.doesNotMatch(html, />Entrega</);
    assert.doesNotMatch(html, />Prueba</);
    assert.match(html, /Contrato → Seguimiento/);
  });

  it('la ficha de una adopción finalizada ofrece Descargar Resumen', async () => {
    const d = Object.create(Dashboard);
    const p = {
      id: 'a1', animal: 'Félix', animal_id: 'ani1', adoptante: 'Ana Pérez',
      email: 'ana@example.com', fecha: '2026-10-01', fase: 'Seguimiento',
      desenlace: 'finalizada', fecha_cierre: '2026-12-10'
    };
    d.adopciones = [p];
    d.animales = [{ id: 'ani1', nombre: 'Félix', especie: 'Gato' }];
    d.seguimientos = [];
    d._byId = (arr, id) => (arr || []).find(x => x.id === id);
    d._loaded = { contratos: true, seguimientos: true, animales: true, historialFasesAdopcion: true, notas: true };
    d._ensureListas = async () => {};
    d._detailVigente = () => false;
    d._fasesAdopcion = () => ['Encuesta recibida', 'Revision', 'Visita domiciliaria', 'Contrato', 'Entrega', 'Prueba', 'Seguimiento'];
    d._faseIdx = (f) => d._fasesAdopcion().indexOf(f);
    d._faseProgreso = () => ({ pct: 100 });
    d._requisitoAvance = () => '';
    d._adopcionCerrada = () => true;
    d._rolSoloLectura = () => false;
    d._contratoDeAdopcion = () => null;
    d._fotoSrc = () => '';
    d._faseGuia = () => null;
    d._faseInfo = () => ({ desc: '' });
    d._contratoFicha = () => '';
    d._entregaFicha = () => '';
    d._pruebaFicha = () => '';
    d._seguimientosFicha = () => '';
    d._notasFichaHtml = () => '';
    d._historialFasesAdopcionHtml = () => '';
    d._fichaHeroHtml = () => '<div class="hero"></div>';
    d._accionesFichaHtml = () => '';
    d._fichaNextHtml = (n) => `<div class="next">${n.acciones || ''}</div>`;
    d._showDetail = (page, title, html) => { d.html = html; };
    await d.viewAdopcion('a1', { ready: true, page: 'adopciones-historicas' });
    assert.match(d.html, /data-action="descargarResumenAdopcion"/);
    assert.match(d.html, /Descargar Resumen/);
  });

  it('solo descarga el resumen si el caso está finalizado', async () => {
    const d = Object.create(Dashboard);
    d.adopciones = [{ id: 'a1', desenlace: 'devuelto' }];
    const avisos = [];
    d.showSnackbar = (msg) => avisos.push(msg);
    const prev = global.PdfExport;
    let llamado = 0;
    global.PdfExport = { exportResumenAdopcion: () => { llamado++; } };
    await d.descargarResumenAdopcion('a1');
    assert.equal(llamado, 0);
    assert.match(avisos[0], /finalizada/);
    global.PdfExport = prev;
  });
});
