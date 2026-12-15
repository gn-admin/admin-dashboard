/**
 * Dashboard admin: sin KPIs de tareas vencidas ni apadrinamientos activos;
 * Solicitudes recientes y Accesos rápidos comparten fila en escritorio y se
 * apilan en móvil/tablet sin desbordar.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');

async function pintarHome(browser, viewport) {
  const context = await browser.newContext({ viewport, bypassCSP: true });
  const page = await context.newPage();
  const errores = [];
  page.on('pageerror', (err) => errores.push(err));
  await page.setContent('<!DOCTYPE html><html lang="es"><body><div id="dashboard-view" class="view active"><div id="page-dashboard" class="page active"></div></div></body></html>');
  await page.addStyleTag({ path: path.join(RAIZ, 'src/css/styles.css') });
  await page.addScriptTag({ path: path.join(RAIZ, 'src/js/icons.js') });
  await page.addScriptTag({ path: path.join(RAIZ, 'src/js/dashboard.js') });
  await page.evaluate(() => {
    const d = Object.create(Dashboard);
    d.userProfile = { name: 'Ana', role: 'admin' };
    d._rolActual = () => 'admin';
    d.puedeAccederPagina = () => true;
    d.puedeEditar = () => true;
    d._esc = Dashboard._esc.bind(d);
    d._dashListo = () => true;
    d._dashVal = (listo, valor) => valor;
    d._mostrarPanelDatos = () => true;
    d._encuestasDelHomePendientes = () => false;
    d._animalesEnAcogida = () => [];
    d._cuentaMes = () => ({ cur: 0, prev: 0 });
    d._adopcionesFinalizadas = () => [];
    d._fechaCierreAdopcion = () => '';
    d._sumaMes = () => ({ cur: 0, prev: 0 });
    d._cuotaEstado = () => ({ label: 'Al día' });
    d._diasHasta = () => -2;
    d._socioEstado = () => 'ACTIVO';
    d._voluntarioFaseEnlace = () => '';
    d._nombreVisible = () => 'Ana';
    d._fechaCorta = () => '15/12/2026';
    d._serieSolicitudes = () => [];
    d._funnelStages = () => [];
    d._deltaInfo = () => ({ cls: 'flat', text: '0%' });
    d._eur = (n) => String(n) + ' €';
    d._homeKpi = (href, icono, tono, valor, etiqueta, pie) => `<a class="dash-kpi" href="#${href}"><span class="dash-kpi-value">${valor}</span><span class="dash-kpi-label">${etiqueta}</span><span class="dash-kpi-foot">${pie || ''}</span></a>`;
    d._sparkline = () => '';
    d._homeSkelChart = () => '';
    d._chartSvg = () => '<svg></svg>';
    d._funnelHtml = () => '';
    d._accionListHtml = () => '<div class="dash-action">Revisar solicitud</div>';
    d._adopcionAvisos = () => [];
    d._adopcionAvisosHtml = () => '';
    d._recentListHtml = () => '<a class="dash-recent-row" href="#encuestas"><span class="dash-recent-name">Ana Pérez</span></a>';
    d._homeSkelRows = () => '';
    d._saludo = () => 'Buenos días';
    d.recordatorios = [{ fecha: '2026-12-01', hecho: false }];
    d.responses = { 'pre-adopcion-perros': [], 'pre-adopcion-gatos': [], 'pre-acogida': [] };
    d.surveys = [{ id: 'pre-adopcion-perros', name: 'Preadopción perros' }];
    d.animales = [];
    d.familias = [];
    d.adopciones = [];
    d.socios = [];
    d.voluntarios = [];
    d.apadrinamientos = [];
    d.donaciones = [];
    d.gastos = [];
    d.acogidas = [];
    d.seguimientos = [];
    d._paintHome(document.getElementById('page-dashboard'));
  });
  return { context, page, errores };
}

async function medir(page) {
  return page.evaluate(() => {
    const row = document.querySelector('.dash-panel-row');
    const panels = row ? [...row.querySelectorAll(':scope > .dash-panel')] : [];
    const rects = panels.map(p => p.getBoundingClientRect());
    return {
      kpis: [...document.querySelectorAll('.dash-kpi-label')].map(e => e.textContent),
      titulos: panels.map(p => p.querySelector('.dash-panel-title')?.textContent),
      rects: rects.map(r => ({ left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width) })),
      overflow: document.documentElement.scrollWidth - window.innerWidth
    };
  });
}

describe('Dashboard admin · composición', () => {
  it('quita Tareas vencidas y Apadrinamientos activos y pone recientes y accesos en dos columnas', async (t) => {
    let browser;
    try { browser = await chromium.launch({ headless: true }); } catch (err) { t.skip(`Chromium no disponible: ${err.message}`); return; }
    try {
      const { context, page, errores } = await pintarHome(browser, { width: 1280, height: 900 });
      const m = await medir(page);
      assert.ok(!m.kpis.includes('Tareas vencidas'), 'No debe aparecer el KPI Tareas vencidas');
      assert.ok(!m.kpis.includes('Apadrinamientos activos'), 'No debe aparecer el KPI Apadrinamientos activos');
      assert.deepEqual(m.titulos, ['Solicitudes recientes', 'Accesos rápidos']);
      assert.equal(m.rects.length, 2);
      assert.ok(m.rects[0].right <= m.rects[1].left, 'Recientes queda a la izquierda y accesos a la derecha');
      assert.ok(Math.abs(m.rects[0].top - m.rects[1].top) <= 2, 'Ambas tarjetas comparten fila');
      assert.ok(m.overflow <= 1, 'Sin desbordamiento horizontal');
      assert.deepEqual(errores, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });

  for (const [nombre, viewport] of [['tablet', { width: 768, height: 1024 }], ['móvil', { width: 390, height: 844 }]]) {
    it(`en ${nombre} se apilan en columna sin desbordar`, async (t) => {
      let browser;
      try { browser = await chromium.launch({ headless: true }); } catch (err) { t.skip(`Chromium no disponible: ${err.message}`); return; }
      try {
        const { context, page, errores } = await pintarHome(browser, viewport);
        const m = await medir(page);
        assert.deepEqual(m.titulos, ['Solicitudes recientes', 'Accesos rápidos']);
        assert.ok(m.rects[1].top >= m.rects[0].bottom - 1, 'Accesos va debajo de recientes');
        assert.ok(m.rects[0].right <= viewport.width + 1);
        assert.ok(m.overflow <= 1, 'Sin desbordamiento horizontal');
        assert.deepEqual(errores, []);
        await context.close();
      } finally {
        await browser.close().catch(() => {});
      }
    });
  }
});
