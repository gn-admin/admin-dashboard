/**
 * Animales: filtros visibles en escritorio y búsqueda sin distinguir tildes.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const HTML_INDEX = fs.readFileSync(path.join(RAIZ, 'src/index.html'), 'utf8')
  .replace(/<script\b[\s\S]*?<\/script>/gi, '');

async function montarPagina(browser, viewport) {
  const context = await browser.newContext({ viewport, bypassCSP: true });
  const page = await context.newPage();
  const errores = [];
  page.on('pageerror', (err) => errores.push(err));
  await page.setContent(HTML_INDEX, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    document.getElementById('dashboard-view').classList.add('active');
    const pagina = document.getElementById('page-animales');
    pagina.classList.add('active');
    pagina.innerHTML = '<div class="page-list-container"></div><div class="page-detail-container"></div>';
  });
  await page.addStyleTag({ path: path.join(RAIZ, 'src/css/styles.css') });
  await page.addScriptTag({ path: path.join(RAIZ, 'src/js/icons.js') });
  await page.addScriptTag({ path: path.join(RAIZ, 'src/js/dashboard.js') });
  await page.evaluate(async () => {
    Dashboard.animales = [
      { id: 'a-felix', nombre: 'Félix', especie: 'Gato', raza: 'Común', estado: 'disponible', sexo: 'macho' },
      { id: 'a-luna', nombre: 'Luna', especie: 'Perro', raza: 'Mestizo', estado: 'disponible', sexo: 'hembra' }
    ];
    Dashboard._loaded = Object.assign({}, Dashboard._loaded, { animales: true, familias: true, grupos: true });
    Dashboard._loadList = async () => {};
    Dashboard._loadListBestEffort = async () => [];
    Dashboard._repairGrupos = () => {};
    Dashboard._animaListado = () => {};
    Dashboard._withViewTransition = (fn) => fn();
    Dashboard._currentAnimalFilter = 'all';
    Dashboard._currentEspecieFilter = 'all';
    Dashboard._currentPrioridadFilter = 'all';
    Dashboard._currentProcedenciaFilter = 'all';
    Dashboard._currentAnimalSearch = '';
    Dashboard._currentAnimalFiltrosOpen = undefined;
    await Dashboard.renderAnimales(document.getElementById('page-animales'), false);
  });
  return { context, page, errores };
}

describe('Animales · filtros y búsqueda', () => {
  it('en escritorio los filtros están desplegados y «felix» encuentra «Félix»', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }
    try {
      const { context, page, errores } = await montarPagina(browser, { width: 1280, height: 900 });
      const estado = await page.evaluate(() => {
        const pagina = document.getElementById('page-animales');
        const details = pagina.querySelector('.animal-filter-details');
        const row = details.querySelector('.filter-row');
        const rect = row.getBoundingClientRect();
        const input = pagina.querySelector('.search-box input');
        input.value = 'felix';
        Dashboard.filterAnimales(input);
        const visibles = [...pagina.querySelectorAll('.animal-card')].filter(c => c.style.display !== 'none');
        return {
          open: details.open,
          rowDisplay: getComputedStyle(row).display,
          rowHeight: rect.height,
          selects: details.querySelectorAll('select').length,
          visibles: visibles.map(c => c.querySelector('.animal-card-name').textContent),
          contador: pagina.querySelector('.response-count').textContent
        };
      });
      assert.equal(estado.open, true);
      assert.notEqual(estado.rowDisplay, 'none');
      assert.ok(estado.rowHeight > 0, 'Los filtros deben ocupar espacio visible');
      assert.equal(estado.selects, 4);
      assert.deepEqual(estado.visibles, ['Félix']);
      assert.equal(estado.contador, '1 animal');
      assert.deepEqual(errores, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });

  it('en móvil los filtros empiezan plegados y se pueden desplegar', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }
    try {
      const { context, page } = await montarPagina(browser, { width: 390, height: 844 });
      const inicial = await page.evaluate(() => {
        const details = document.querySelector('#page-animales .animal-filter-details');
        const summary = details.querySelector('.animal-filter-summary');
        return { open: details.open, summary: getComputedStyle(summary).display };
      });
      assert.equal(inicial.open, false);
      assert.equal(inicial.summary, 'block');
      const abierto = await page.evaluate(() => {
        const details = document.querySelector('#page-animales .animal-filter-details');
        details.open = true;
        return details.querySelectorAll('select').length;
      });
      assert.equal(abierto, 4);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });
});
