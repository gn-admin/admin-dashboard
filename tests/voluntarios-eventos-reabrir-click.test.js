/**
 * Voluntariado · Eventos: clic en «Reabrir convocatoria».
 *
 * Carga el HTML real de `src/index.html` (sin sus scripts) para usar el modal
 * de confirmación de producción, renderiza la ficha con `viewVoluntarioEvento`
 * y pulsa el SVG del botón que genera `dashboard.js`. Así se cubren el clic
 * delegado y el modal reales, sin copiar aquí ni el botón ni el modal.
 *
 * Si el navegador de Playwright no está instalado, la prueba se omite.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { chromium } = require('playwright');

const EVENTO_ID = 'web-evento-1';
const EVENTO = {
  id: EVENTO_ID,
  titulo: 'Limpieza del refugio',
  estado_voluntariado: 'cerrado',
  estado_publicacion: 'privado'
};

const RAIZ = path.join(__dirname, '..');
const HTML_INDEX = fs.readFileSync(path.join(RAIZ, 'src/index.html'), 'utf8')
  .replace(/<script\b[\s\S]*?<\/script>/gi, '');

describe('Voluntarios · Eventos · Reabrir convocatoria', () => {
  it('el botón real de la ficha abre el modal de confirmación', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }

    try {
      const context = await browser.newContext({ bypassCSP: true });
      const page = await context.newPage();
      const errores = [];
      page.on('pageerror', (err) => errores.push(err));

      await page.setContent(HTML_INDEX, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => {
        const pagina = document.getElementById('page-voluntarios-eventos');
        pagina.classList.add('active');
        pagina.innerHTML = '<div class="page-list-container"></div><div class="page-detail-container"></div>';
      });
      await page.addScriptTag({ path: path.join(RAIZ, 'src/js/icons.js') });
      await page.addScriptTag({ path: path.join(RAIZ, 'src/js/dashboard.js') });

      await page.evaluate(async ({ eventoId, evento }) => {
        window.__eventoPedido = null;
        window.__reabierto = false;
        window.__fichaPublicaPedida = null;
        Dashboard.abrirEventoWeb = (id) => { window.__fichaPublicaPedida = id; };
        window.API = {
          getVoluntarioEventoResumen: async (id) => {
            window.__eventoPedido = id;
            return { data: { evento, resumen: {}, cupo: {}, actividades: [] } };
          },
          reabrirVoluntarioEvento: async () => { window.__reabierto = true; }
        };

        Dashboard._loadList = async () => [];
        Dashboard._cargarVoluntarioEventos = async () => [];
        Dashboard._voluntariosGrupo = 'eventos';
        Dashboard.puedeEditar = () => true;
        Dashboard.aplicarPermisosUI = () => {};
        Dashboard._initActionDelegation();

        await Dashboard.viewVoluntarioEvento(eventoId);
      }, { eventoId: EVENTO_ID, evento: EVENTO });

      const notaPrivada = page.locator('#page-voluntarios-eventos .web-nota').filter({ hasText: 'Este evento es privado' });
      await notaPrivada.waitFor({ state: 'visible' });
      // «Convertir en público» vive en el menú «Más» de la ficha.
      await page.locator('#page-voluntarios-eventos .personas-detail-actions summary').click();
      const convertir = page.locator('#page-voluntarios-eventos [data-action="abrirEventoWeb"]');
      await convertir.waitFor({ state: 'visible' });
      assert.equal(await convertir.getAttribute('data-arg0'), EVENTO_ID);
      assert.match(await convertir.innerText(), /Convertir en público/);
      await convertir.click();
      assert.equal(await page.evaluate(() => window.__fichaPublicaPedida), EVENTO_ID,
        'el botón debe abrir la ficha pública del evento');

      const boton = page.locator('#page-voluntarios-eventos [data-action="reabrirVoluntarioEvento"]');
      await boton.waitFor({ state: 'visible' });

      assert.equal(await boton.getAttribute('data-arg0'), EVENTO_ID);
      assert.match(await boton.innerText(), /Reabrir convocatoria/);
      const icono = boton.locator('svg');
      assert.equal(await icono.count(), 1, 'el botón debe incluir su icono SVG');

      // El clic cae en el SVG: la delegación debe subir hasta el botón real.
      await icono.click();

      const modal = page.locator('#confirm-modal');
      await modal.waitFor({ state: 'visible' });
      assert.equal(await modal.evaluate((el) => getComputedStyle(el).display), 'flex');
      assert.equal(await page.locator('#confirm-title').innerText(), 'Reabrir convocatoria');
      assert.match(await page.locator('#confirm-message').innerText(), /¿Reabrir esta convocatoria\?/);
      assert.equal(await page.locator('#confirm-ok').innerText(), 'Reabrir');
      assert.equal(await page.evaluate(() => window.__eventoPedido), EVENTO_ID);
      assert.equal(await page.evaluate(() => window.__reabierto), false,
        'no debe reabrirse hasta confirmar el modal');
      assert.equal(errores.length, 0, errores.map((e) => e.message).join('\n'));
    } finally {
      await browser.close();
    }
  });
});
