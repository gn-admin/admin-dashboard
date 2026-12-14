/**
 * Voluntariado · pestañas de la ficha.
 *
 * Regresión: al abrir una ficha de Formación y después una de Activos, la
 * ficha anterior sigue en el DOM con su `.page-detail-container.active`.
 * `switchTab` debe cambiar solo la pestaña de la página visible.
 *
 * Si el navegador de Playwright no está instalado, la prueba se omite.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const HTML_INDEX = fs.readFileSync(path.join(RAIZ, 'src/index.html'), 'utf8')
  .replace(/<script\b[\s\S]*?<\/script>/gi, '');

describe('Voluntarios · pestañas de la ficha', () => {
  it('cambia solo la ficha visible aunque la anterior siga en el DOM', async (t) => {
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
        const montarFicha = (pageId, etiqueta) => {
          const pagina = document.getElementById('page-' + pageId);
          pagina.classList.remove('active');
          pagina.innerHTML = `
            <div class="page-list-container hidden"></div>
            <div class="page-detail-container active">
              <div class="tabs">
                <button type="button" class="tab-btn active" data-arg0="datos">Resumen</button>
                <button type="button" class="tab-btn" data-arg0="documentos">Documentos</button>
              </div>
              <div class="tab-panel" data-tab-panel="datos">Datos de ${etiqueta}</div>
              <div class="tab-panel" data-tab-panel="documentos" hidden>Documentos de ${etiqueta}</div>
            </div>`;
        };

        // La ficha de Formación queda antes en el DOM. La de Activos es la
        // página visible, como después de navegar de una a otra.
        document.querySelectorAll('.page.active').forEach((pagina) => pagina.classList.remove('active'));
        montarFicha('voluntarios-formacion', 'formación');
        montarFicha('voluntarios-activos', 'activos');
        document.getElementById('page-voluntarios-activos').classList.add('active');
      });

      await page.addScriptTag({ path: path.join(RAIZ, 'src/js/icons.js') });
      await page.addScriptTag({ path: path.join(RAIZ, 'src/js/dashboard.js') });

      await page.evaluate(() => Dashboard.switchTab('documentos'));

      const estado = await page.evaluate(() => {
        const leer = (pageId) => {
          const pagina = document.getElementById('page-' + pageId);
          return {
            activa: pagina.querySelector('.tab-btn.active')?.dataset.arg0,
            datos: !pagina.querySelector('[data-tab-panel="datos"]').hidden,
            documentos: !pagina.querySelector('[data-tab-panel="documentos"]').hidden
          };
        };
        return {
          formacion: leer('voluntarios-formacion'),
          activos: leer('voluntarios-activos')
        };
      });

      assert.deepEqual(estado.activos, {
        activa: 'documentos',
        datos: false,
        documentos: true
      });
      assert.deepEqual(estado.formacion, {
        activa: 'datos',
        datos: true,
        documentos: false
      });
      assert.equal(errores.length, 0, errores.map((e) => e.message).join('\n'));
    } finally {
      await browser.close();
    }
  });
});
