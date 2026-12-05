/**
 * Voluntariado · Eventos: clic en «Reabrir convocatoria».
 *
 * Renderiza la ficha real con `viewVoluntarioEvento` en Chromium y pulsa el
 * botón que genera `dashboard.js` (concretamente su icono SVG). Así se cubre
 * el clic delegado real y el modal real de confirmación, sin construir a mano
 * ni el botón ni el modal en el test.
 *
 * Si el navegador de Playwright no está instalado, la prueba se omite.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { chromium } = require('playwright');

const EVENTO_ID = 'web-evento-1';

const HTML = `<!doctype html>
<html lang="es">
<body>
  <div id="page-voluntarios-eventos">
    <div class="page-list-container"></div>
    <div class="page-detail-container"></div>
  </div>

  <!-- Marcado real de src/index.html -->
  <div class="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="confirm-title" id="confirm-modal" style="display:none">
    <div class="modal-box">
      <div class="modal-header">
        <h3 id="confirm-title">Confirmar</h3>
      </div>
      <div class="modal-body"><p id="confirm-message" style="margin:0"></p></div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline-green btn-sm" id="confirm-cancel">Cancelar</button>
        <button type="button" class="btn btn-danger btn-sm" id="confirm-ok">Confirmar</button>
      </div>
    </div>
  </div>
</body>
</html>`;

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
      const page = await browser.newPage();
      const errores = [];
      page.on('pageerror', (err) => errores.push(err));

      await page.setContent(HTML, { waitUntil: 'domcontentloaded' });
      await page.addScriptTag({ path: path.join(__dirname, '../src/js/icons.js') });
      await page.addScriptTag({ path: path.join(__dirname, '../src/js/dashboard.js') });

      await page.evaluate(async (eventoId) => {
        window.__eventoPedido = null;
        window.__reabierto = false;
        window.API = {
          getVoluntarioEventoResumen: async (id) => {
            window.__eventoPedido = id;
            return {
              data: {
                evento: {
                  id: eventoId,
                  titulo: 'Limpieza del refugio',
                  estado_voluntariado: 'cerrado',
                  estado_publicacion: 'privado',
                  evento: { startDate: '2026-11-15', location: { name: 'Refugio' } },
                  cerrado_en: '2026-11-16',
                  cerrado_por: 'Equipo',
                  cierre_tipo: 'manual',
                  cierre_notas: 'Cierre de prueba',
                  cierre_valoracion: 'Correcta',
                  notas_voluntariado: 'Llevar guantes'
                },
                resumen: { inscritos: 2, asistieron: 1, no_asistieron: 0, cancelados: 0 },
                cupo: { plazas: 3, ocupacion: 2, completo: false },
                actividades: []
              }
            };
          },
          reabrirVoluntarioEvento: async () => { window.__reabierto = true; }
        };

        Dashboard._loadList = async () => [];
        Dashboard._cargarVoluntarioEventos = async () => [];
        Dashboard.puedeEditar = () => true;
        Dashboard.aplicarPermisosUI = () => {};
        Dashboard.injectIcons = () => {};
        Dashboard._actionDelegationInit = false;
        Dashboard._initActionDelegation();

        await Dashboard.viewVoluntarioEvento(eventoId);
      }, EVENTO_ID);

      const boton = page.locator('[data-action="reabrirVoluntarioEvento"]');
      await boton.waitFor({ state: 'visible' });

      assert.equal(await boton.getAttribute('data-arg0'), EVENTO_ID);
      assert.match(await boton.innerText(), /Reabrir convocatoria/);
      assert.equal(await page.locator('[data-action="reabrirVoluntarioEvento"] svg').count(), 1,
        'el botón real de la ficha debe incluir su icono SVG');

      // El clic cae en el SVG, no directamente en el <button>: la delegación
      // debe subir hasta el botón real generado por la ficha.
      await page.locator('[data-action="reabrirVoluntarioEvento"] svg').click();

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
