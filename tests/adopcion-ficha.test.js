/**
 * Ficha de adopción: las fases van fuera de las pestañas y el resumen y el
 * proceso comparten una sola pestaña.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

function montarFicha() {
  const d = Object.create(Dashboard);
  const p = {
    id: 'a1', animal: 'Fidel', animal_id: 'ani1', adoptante: 'Ana Pérez',
    email: 'ana@example.com', fecha: '2026-11-20', fase: 'Visita domiciliaria'
  };
  d.adopciones = [p];
  d.animales = [{ id: 'ani1', nombre: 'Fidel', especie: 'Perro' }];
  d.seguimientos = [];
  d._byId = (arr, id) => (arr || []).find(x => x.id === id);
  d._loaded = { contratos: true, seguimientos: true, animales: true, historialFasesAdopcion: true, notas: true };
  d._ensureListas = async () => {};
  d._detailVigente = () => false;
  d._fasesAdopcion = () => ['Solicitud', 'Visita domiciliaria', 'Contrato', 'Entrega', 'Prueba', 'Seguimiento'];
  d._faseIdx = (f) => d._fasesAdopcion().indexOf(f);
  d._faseProgreso = () => ({ pct: 30 });
  d._requisitoAvance = () => '';
  d._adopcionCerrada = () => false;
  d._pruebaRegistrada = () => false;
  d._rolSoloLectura = () => false;
  d._contratoDeAdopcion = () => null;
  d._fotoSrc = () => '';
  d._faseGuia = () => ({ title: 'Preparar la visita', text: 'Acuerda día y hora.', cta: 'contratoOpciones', ctaLabel: 'Opciones del contrato', tono: 'info' });
  d._contratoFicha = () => '<div class="detail-section"><div class="detail-section-title">Contrato</div></div>';
  d._entregaFicha = () => '<div class="detail-section"><div class="detail-section-title">Entrega</div></div>';
  d._pruebaFicha = () => '';
  d._seguimientosFicha = () => '';
  d._notasFichaHtml = () => '';
  d._historialFasesAdopcionHtml = () => '';
  d._showDetail = (page, title, html) => { d.html = html; };
  return d;
}

describe('ficha de adopción', () => {
  it('tiene dos pestañas: Resumen y Actividad', async () => {
    const d = montarFicha();
    await d.viewAdopcion('a1', { ready: true, page: 'adopciones-activas' });
    const tabs = d.html.match(/role="tab"/g) || [];
    assert.equal(tabs.length, 2);
    assert.match(d.html, /data-arg0="resumen"[^>]*>.*?Resumen/s);
    assert.match(d.html, /data-arg0="actividad"[^>]*>.*?Actividad/s);
    assert.doesNotMatch(d.html, /data-tab-panel="proceso"/);
  });

  it('las fases van arriba, fuera de las pestañas', async () => {
    const d = montarFicha();
    await d.viewAdopcion('a1', { ready: true, page: 'adopciones-activas' });
    const progreso = d.html.indexOf('class="adopcion-progreso"');
    const tabs = d.html.indexOf('class="ficha-tabs"');
    assert.ok(progreso > -1, 'debe existir el bloque de fases');
    assert.ok(progreso < tabs, 'las fases van antes de las pestañas');
  });

  it('el resumen junta proceso y datos del caso', async () => {
    const d = montarFicha();
    await d.viewAdopcion('a1', { ready: true, page: 'adopciones-activas' });
    const panel = d.html.split('data-tab-panel="resumen"')[1];
    assert.match(panel, /adopcion-bloque-title">Proceso</);
    assert.match(panel, /adopcion-bloque-title">Datos del caso</);
    assert.match(panel, /Animal y adoptante/);
  });
});
