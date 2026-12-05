/**
 * Voluntariado · navegación unificada.
 *
 * Carga el HTML real de `src/index.html` (sin sus scripts) y `app.js` con
 * Auth/Dashboard simulados. Comprueba las redirecciones de las rutas antiguas
 * de curso y compromiso y los accesos Formación/Eventos del menú móvil.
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
const APP_JS = fs.readFileSync(path.join(RAIZ, 'src/js/app.js'), 'utf8');

async function esperarPagina(page, id) {
  await page.waitForFunction((pageId) => {
    const pagina = document.getElementById('page-' + pageId);
    return location.hash === '#' + pageId &&
      !!pagina &&
      pagina.classList.contains('active');
  }, id);
}

describe('Voluntarios · navegación unificada', () => {
  it('redirige curso/compromiso a Formación y abre Formación/Eventos desde Más', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }

    try {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        bypassCSP: true
      });
      const page = await context.newPage();
      const errores = [];
      page.on('pageerror', (err) => errores.push(err));

      await page.setContent(HTML_INDEX, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => {
        window.Auth = {
          currentUser: { uid: 'nav-test' },
          init: () => {}
        };
        window.Dashboard = {
          _profileResolved: true,
          puedeAccederPagina: () => true,
          loadPage: (id) => { window.__paginaCargada = id; }
        };
      });
      await page.addScriptTag({ content: APP_JS + '\nwindow.App = App;' });
      await page.evaluate(() => {
        App.setupEventListeners();
        window.addEventListener('hashchange', () => App.onHashChange());
      });

      // Las dos rutas antiguas deben acabar en la única pantalla de Formación.
      await page.evaluate(() => { location.hash = 'voluntarios-curso'; });
      await esperarPagina(page, 'voluntarios-formacion');
      assert.equal(await page.evaluate(() => location.hash), '#voluntarios-formacion');
      assert.equal(await page.evaluate(() => window.__paginaCargada), 'voluntarios-formacion');
      assert.equal(await page.evaluate(() => document.getElementById('page-title').textContent), 'Voluntarios · Formación');
      assert.equal(await page.evaluate(() => document.querySelector('.sidebar-link.active')?.dataset.page), 'voluntarios-formacion');
      assert.equal(await page.evaluate(() => document.querySelector('.mas-menu-item.active')?.dataset.page), 'voluntarios-formacion');
      assert.equal(await page.evaluate(() => !!document.getElementById('page-voluntarios-curso')), false);
      assert.equal(await page.evaluate(() => !!document.getElementById('page-voluntarios-compromiso')), false);

      // Volver a una página distinta permite comprobar la segunda redirección
      // sin que la condición se cumpla por el estado anterior.
      await page.evaluate(() => { location.hash = 'dashboard'; });
      await esperarPagina(page, 'dashboard');
      await page.evaluate(() => { location.hash = 'voluntarios-compromiso'; });
      await esperarPagina(page, 'voluntarios-formacion');
      assert.equal(await page.evaluate(() => location.hash), '#voluntarios-formacion');
      assert.equal(await page.evaluate(() => window.__paginaCargada), 'voluntarios-formacion');

      // El menú móvil debe ofrecer los dos accesos dentro de Voluntariado.
      await page.evaluate(() => { location.hash = 'dashboard'; });
      await esperarPagina(page, 'dashboard');
      const menu = await page.evaluate(() => {
        const popup = document.getElementById('mas-menu-popup');
        const formacion = popup.querySelector('[data-page="voluntarios-formacion"]');
        const eventos = popup.querySelector('[data-page="voluntarios-eventos"]');
        return {
          formacion: !!formacion,
          eventos: !!eventos,
          formacionTexto: formacion?.textContent.trim(),
          eventosTexto: eventos?.textContent.trim(),
          formacionHref: formacion?.getAttribute('href'),
          eventosHref: eventos?.getAttribute('href'),
          formacionHijo: formacion?.classList.contains('mas-menu-item--child'),
          eventosHijo: eventos?.classList.contains('mas-menu-item--child'),
          seccion: [...popup.querySelectorAll('.mas-menu-sep')].some(el => el.textContent.trim() === 'Voluntariado')
        };
      });
      assert.deepEqual(menu, {
        formacion: true,
        eventos: true,
        formacionTexto: 'Formación',
        eventosTexto: 'Eventos',
        formacionHref: '#voluntarios-formacion',
        eventosHref: '#voluntarios-eventos',
        formacionHijo: true,
        eventosHijo: true,
        seccion: true
      });

      await page.evaluate(() => App.toggleMasMenu());
      await page.locator('#mas-menu-popup [data-page="voluntarios-formacion"]').click({ force: true });
      await esperarPagina(page, 'voluntarios-formacion');
      assert.equal(await page.evaluate(() => document.getElementById('mas-menu-popup').style.display), 'none');

      await page.evaluate(() => App.toggleMasMenu());
      await page.locator('#mas-menu-popup [data-page="voluntarios-eventos"]').click({ force: true });
      await esperarPagina(page, 'voluntarios-eventos');
      assert.equal(await page.evaluate(() => document.getElementById('page-title').textContent), 'Voluntarios · Eventos');
      assert.equal(await page.evaluate(() => document.querySelector('.mas-menu-item.active')?.dataset.page), 'voluntarios-eventos');
      assert.equal(errores.length, 0, errores.map((e) => e.message).join('\n'));
    } finally {
      await browser.close();
    }
  });
});
