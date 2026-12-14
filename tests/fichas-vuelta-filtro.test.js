/**
 * Listas · el filtro sigue funcionando después de volver de una ficha.
 *
 * El listado visible se pinta con todas las tarjetas que permiten los filtros
 * de estado; el buscador solo oculta. Al cambiar un dato en la ficha y volver,
 * el listado debe repintarse y el mismo buscador debe encontrar el dato nuevo.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const HTML_INDEX = fs.readFileSync(path.join(RAIZ, 'src/index.html'), 'utf8')
  .replace(/<script\b[\s\S]*?<\/script>/gi, '');

describe('Fichas · vuelta al listado con filtro activo', () => {
  it('repinta la fila y permite cambiar la búsqueda', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }

    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, bypassCSP: true });
      const page = await context.newPage();
      const errores = [];
      page.on('pageerror', (err) => errores.push(err));

      await page.setContent(HTML_INDEX, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => {
        const pagina = document.getElementById('page-animales');
        pagina.classList.add('active');
        pagina.innerHTML = '<div class="page-list-container"></div><div class="page-detail-container"></div>';
      });
      await page.addScriptTag({ path: path.join(RAIZ, 'src/js/icons.js') });
      await page.addScriptTag({ path: path.join(RAIZ, 'src/js/dashboard.js') });

      await page.evaluate(async () => {
        Dashboard.animales = [
          { id: 'a-luna', nombre: 'Luna', especie: 'Perro', raza: 'Mestizo', estado: 'disponible', sexo: 'hembra' },
          { id: 'a-sol', nombre: 'Sol', especie: 'Gato', raza: 'Común', estado: 'disponible', sexo: 'macho' }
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
        Dashboard._currentAnimalSearch = 'Luna';
        await Dashboard.renderAnimales(document.getElementById('page-animales'), false);

        const pagina = document.getElementById('page-animales');
        const input = pagina.querySelector('.search-box input');
        Dashboard._showDetail('animales', 'Luna', '<div>Ficha de prueba</div>', 'animal:a-luna');
        Dashboard.animales[0].nombre = 'Michi';
        Dashboard._hideDetail('animales');
      });

      await page.waitForFunction(() => {
        const pagina = document.getElementById('page-animales');
        const visibles = [...pagina.querySelectorAll('.animal-card')]
          .filter((card) => card.style.display !== 'none');
        return !pagina.querySelector('.page-detail-container').classList.contains('active')
          && visibles.length === 0;
      }, { timeout: 5000 });

      const sinCoincidencias = await page.evaluate(() => {
        const pagina = document.getElementById('page-animales');
        return {
          cartas: [...pagina.querySelectorAll('.animal-card')].filter((card) => card.style.display !== 'none').length,
          vacio: !!pagina.querySelector('.animal-search-empty'),
          valor: pagina.querySelector('.search-box input')?.value
        };
      });
      assert.deepEqual(sinCoincidencias, { cartas: 0, vacio: true, valor: 'luna' });

      const conDatoNuevo = await page.evaluate(() => {
        const pagina = document.getElementById('page-animales');
        const input = pagina.querySelector('.search-box input');
        input.value = 'Michi';
        Dashboard.filterAnimales(input);
        return {
          cartas: [...pagina.querySelectorAll('.animal-card')].filter((card) => card.style.display !== 'none').length,
          nombre: [...pagina.querySelectorAll('.animal-card')]
            .find((card) => card.style.display !== 'none')
            ?.querySelector('.animal-card-name')?.textContent,
          contador: pagina.querySelector('.response-count')?.textContent,
          vacio: !!pagina.querySelector('.animal-search-empty')
        };
      });
      assert.deepEqual(conDatoNuevo, {
        cartas: 1,
        nombre: 'Michi',
        contador: '1 animal',
        vacio: false
      });
      assert.deepEqual(errores, []);
    } finally {
      await browser.close();
    }
  });
});
