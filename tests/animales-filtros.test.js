/**
 * Animales: filtros visibles en escritorio, búsqueda sin distinguir tildes
 * y búsqueda de animales de baja combinada con el resto de filtros.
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
      { id: 'a-felix', nombre: 'Félix', especie: 'Gato', raza: 'Común', estado: 'disponible', sexo: 'macho', microchip: '900123456789012' },
      { id: 'a-luna', nombre: 'Luna', especie: 'Perro', raza: 'Mestizo', estado: 'disponible', sexo: 'hembra', grupo: 'Camada Norte', grupo_id: 'g-norte', contrato_ayuntamiento: true, referencia: '12345' },
      { id: 'a-mia', nombre: 'Mia', especie: 'Perro', raza: 'Mestizo', estado: 'disponible', sexo: 'hembra', grupo: 'Camada Norte', grupo_id: 'g-norte' },
      { id: 'a-toby', nombre: 'Toby', especie: 'Perro', raza: 'Mestizo', estado: 'baja', sexo: 'macho', grupo: 'Camada Norte', grupo_id: 'g-norte', microchip: '111222333444555' }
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

  it('el buscador encuentra un animal de baja y la sección avisa de su estado', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }
    try {
      const { context, page, errores } = await montarPagina(browser, { width: 1280, height: 900 });
      const inicial = await page.evaluate(() => {
        const pagina = document.getElementById('page-animales');
        const seccion = pagina.querySelector('.animal-bajas-bloque');
        const selectEstado = pagina.querySelector('select[aria-label="Filtrar animales por estado"]');
        return {
          seccion: !!seccion,
          oculta: seccion ? seccion.hidden : true,
          opcion: selectEstado ? selectEstado.options[0].textContent : '',
          contador: pagina.querySelector('.response-count').textContent
        };
      });
      assert.equal(inicial.seccion, true);
      assert.equal(inicial.oculta, true);
      assert.match(inicial.opcion, /Todos sin bajas/);
      assert.equal(inicial.contador, '3 animales');

      const buscado = await page.evaluate(() => {
        const pagina = document.getElementById('page-animales');
        const input = pagina.querySelector('.search-box input');
        input.value = 'toby';
        Dashboard.filterAnimales(input);
        const seccion = pagina.querySelector('.animal-bajas-bloque');
        return {
          oculta: seccion.hidden,
          visibles: [...pagina.querySelectorAll('.animal-card')]
            .filter(c => c.style.display !== 'none')
            .map(c => c.querySelector('.animal-card-name').textContent),
          contador: pagina.querySelector('.response-count').textContent,
          vacio: !!pagina.querySelector('.animal-search-empty')
        };
      });
      assert.deepEqual(buscado, { oculta: false, visibles: ['Toby'], contador: '1 animal', vacio: false });

      const porMicrochip = await page.evaluate(() => {
        const pagina = document.getElementById('page-animales');
        const input = pagina.querySelector('.search-box input');
        input.value = '111222';
        Dashboard.filterAnimales(input);
        return [...pagina.querySelectorAll('.animal-card')]
          .filter(c => c.style.display !== 'none')
          .map(c => c.querySelector('.animal-card-name').textContent);
      });
      assert.deepEqual(porMicrochip, ['Toby']);

      const limpio = await page.evaluate(() => {
        const pagina = document.getElementById('page-animales');
        const input = pagina.querySelector('.search-box input');
        input.value = '';
        Dashboard.filterAnimales(input);
        const seccion = pagina.querySelector('.animal-bajas-bloque');
        return {
          oculta: seccion.hidden,
          visibles: [...pagina.querySelectorAll('.animal-card')]
            .filter(c => c.style.display !== 'none')
            .map(c => c.querySelector('.animal-card-name').textContent)
            .sort(),
          contador: pagina.querySelector('.response-count').textContent
        };
      });
      assert.deepEqual(limpio, { oculta: true, visibles: ['Félix', 'Luna', 'Mia'], contador: '3 animales' });

      const enOtroEstado = await page.evaluate(async () => {
        Dashboard._currentAnimalFilter = 'disponible';
        await Dashboard.renderAnimales(document.getElementById('page-animales'), false);
        const pagina = document.getElementById('page-animales');
        const input = pagina.querySelector('.search-box input');
        input.value = 'toby';
        Dashboard.filterAnimales(input);
        return {
          tarjetas: [...pagina.querySelectorAll('.animal-card')].filter(c => c.style.display !== 'none').length,
          texto: (pagina.querySelector('.animal-search-empty') || {}).textContent || ''
        };
      });
      assert.equal(enOtroEstado.tarjetas, 0);
      assert.match(enOtroEstado.texto, /en este estado/i);
      assert.deepEqual(errores, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });

  it('combina la búsqueda con especie y procedencia, y encuentra por microchip', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }
    try {
      const { context, page, errores } = await montarPagina(browser, { width: 1280, height: 900 });
      const res = await page.evaluate(async () => {
        const pagina = document.getElementById('page-animales');
        const render = async (filtros, q) => {
          Dashboard._currentAnimalFilter = filtros.estado || 'all';
          Dashboard._currentEspecieFilter = filtros.especie || 'all';
          Dashboard._currentProcedenciaFilter = filtros.procedencia || 'all';
          Dashboard._currentPrioridadFilter = 'all';
          Dashboard._currentAnimalSearch = '';
          await Dashboard.renderAnimales(pagina, false);
          const input = pagina.querySelector('.search-box input');
          input.value = q || '';
          Dashboard.filterAnimales(input);
          const seccion = pagina.querySelector('.animal-bajas-bloque');
          return {
            visibles: [...pagina.querySelectorAll('.animal-card')]
              .filter(c => c.style.display !== 'none')
              .map(c => c.querySelector('.animal-card-name').textContent),
            contador: pagina.querySelector('.response-count').textContent,
            seccionBaja: seccion ? !seccion.hidden : false,
            vacio: (pagina.querySelector('.animal-search-empty') || {}).textContent || ''
          };
        };
        return {
          perroPropio: await render({ especie: 'Perro', procedencia: 'propios' }, 'toby'),
          perroPropioSin: await render({ especie: 'Perro', procedencia: 'propios' }, 'luna'),
          otroFiltro: await render({ especie: 'Gato', procedencia: 'propios' }, 'toby'),
          microchipActivo: await render({}, '900123'),
          microchipBaja: await render({}, '111222')
        };
      });
      assert.deepEqual(res.perroPropio, { visibles: ['Toby'], contador: '1 animal', seccionBaja: true, vacio: '' });
      assert.deepEqual(res.perroPropioSin.visibles, []);
      assert.match(res.perroPropioSin.vacio, /filtros activos/i);
      assert.deepEqual(res.otroFiltro.visibles, []);
      assert.match(res.otroFiltro.vacio, /filtros activos/i);
      assert.deepEqual(res.microchipActivo.visibles, ['Félix']);
      assert.deepEqual(res.microchipBaja.visibles, ['Toby']);
      assert.equal(res.microchipBaja.seccionBaja, true);
      assert.deepEqual(errores, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });

  it('un grupo con un miembro de baja muestra solo los activos y oculta el bloque al buscar la baja', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }
    try {
      const { context, page, errores } = await montarPagina(browser, { width: 1280, height: 900 });
      const res = await page.evaluate(() => {
        const pagina = document.getElementById('page-animales');
        const bloque = () => pagina.querySelector('.animal-group-block:not(.animal-bajas-bloque)');
        const miembros = () => [...bloque().querySelectorAll('.animal-card-name')].map(n => n.textContent);
        const antes = {
          bloqueVisible: !!bloque() && bloque().style.display !== 'none',
          miembros: bloque() ? miembros() : [],
          tarjetasBajaEnBloque: bloque() ? bloque().querySelectorAll('.animal-card[data-baja="1"]').length : 0
        };
        const input = pagina.querySelector('.search-box input');
        input.value = 'toby';
        Dashboard.filterAnimales(input);
        const durante = {
          bloqueOculto: !bloque() || bloque().style.display === 'none',
          seccion: !pagina.querySelector('.animal-bajas-bloque').hidden,
          visibles: [...pagina.querySelectorAll('.animal-card')]
            .filter(c => c.style.display !== 'none')
            .map(c => c.querySelector('.animal-card-name').textContent)
        };
        input.value = '';
        Dashboard.filterAnimales(input);
        const despues = { bloqueVisible: bloque().style.display !== 'none', miembros: miembros() };
        return { antes, durante, despues };
      });
      assert.deepEqual(res.antes, { bloqueVisible: true, miembros: ['Luna', 'Mia'], tarjetasBajaEnBloque: 0 });
      assert.deepEqual(res.durante, { bloqueOculto: true, seccion: true, visibles: ['Toby'] });
      assert.deepEqual(res.despues, { bloqueVisible: true, miembros: ['Luna', 'Mia'] });
      assert.deepEqual(errores, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });

  it('el estado Bajas lista solo bajas y, si todo son bajas, avisa de cambiar el estado', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }
    try {
      const { context, page, errores } = await montarPagina(browser, { width: 1280, height: 900 });
      const res = await page.evaluate(async () => {
        const pagina = document.getElementById('page-animales');
        Dashboard._currentAnimalFilter = 'baja';
        Dashboard._currentEspecieFilter = 'all';
        Dashboard._currentProcedenciaFilter = 'all';
        Dashboard._currentPrioridadFilter = 'all';
        Dashboard._currentAnimalSearch = '';
        await Dashboard.renderAnimales(pagina, false);
        const conBajas = {
          visibles: [...pagina.querySelectorAll('.animal-card')]
            .filter(c => c.style.display !== 'none')
            .map(c => c.querySelector('.animal-card-name').textContent),
          seccion: !!pagina.querySelector('.animal-bajas-bloque'),
          contador: pagina.querySelector('.response-count').textContent
        };
        Dashboard.animales = [{ id: 'a-solo', nombre: 'Solo', especie: 'Perro', raza: 'Mestizo', estado: 'baja', sexo: 'macho' }];
        Dashboard._currentAnimalFilter = 'all';
        await Dashboard.renderAnimales(pagina, false);
        const soloBajas = {
          contador: pagina.querySelector('.response-count').textContent,
          texto: (pagina.querySelector('.animal-filter-empty') || {}).textContent || ''
        };
        const input = pagina.querySelector('.search-box input');
        input.value = 'solo';
        Dashboard.filterAnimales(input);
        const buscado = {
          visibles: [...pagina.querySelectorAll('.animal-card')]
            .filter(c => c.style.display !== 'none')
            .map(c => c.querySelector('.animal-card-name').textContent),
          seccion: !pagina.querySelector('.animal-bajas-bloque').hidden,
          vacioBase: pagina.querySelector('.animal-filter-empty').style.display
        };
        return { conBajas, soloBajas, buscado };
      });
      assert.deepEqual(res.conBajas, { visibles: ['Toby'], seccion: false, contador: '1 animal' });
      assert.equal(res.soloBajas.contador, '0 animales');
      assert.match(res.soloBajas.texto, /Bajas/);
      assert.deepEqual(res.buscado, { visibles: ['Solo'], seccion: true, vacioBase: 'none' });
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

  it('las cantidades de los filtros se recalculan con los demás filtros activos', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }
    try {
      const { context, page, errores } = await montarPagina(browser, { width: 1280, height: 900 });
      const res = await page.evaluate(async () => {
        const pagina = document.getElementById('page-animales');
        Dashboard.animales.push({ id: 'a-rayo', nombre: 'Rayo', especie: 'Perro', raza: 'Mestizo', estado: 'disponible', sexo: 'macho', urgente: true, contrato_ayuntamiento: true });
        const opciones = () => {
          const sel = [...pagina.querySelectorAll('.animal-filter-details select')];
          return {
            estado: [...sel[0].options].map(o => o.textContent.trim()),
            especie: [...sel[1].options].map(o => o.textContent.trim()),
            procedencia: [...sel[2].options].map(o => o.textContent.trim()),
            prioridad: [...sel[3].options].map(o => o.textContent.trim()),
            contador: pagina.querySelector('.response-count').textContent
          };
        };
        const render = async (filtros) => {
          Dashboard._currentAnimalFilter = filtros.estado || 'all';
          Dashboard._currentEspecieFilter = filtros.especie || 'all';
          Dashboard._currentProcedenciaFilter = filtros.procedencia || 'all';
          Dashboard._currentPrioridadFilter = filtros.prioridad || 'all';
          Dashboard._currentAnimalSearch = '';
          await Dashboard.renderAnimales(pagina, false);
          return opciones();
        };
        return {
          perro: await render({ especie: 'Perro' }),
          perroPropios: await render({ especie: 'Perro', procedencia: 'propios' }),
          urgentePerroAyto: await render({ estado: 'disponible', especie: 'Perro', procedencia: 'ayuntamiento', prioridad: 'solo' })
        };
      });
      assert.deepEqual(res.perro.estado, ['Estado: Todos sin bajas (3)', 'Disponibles (3)', 'En acogida (0)', 'Reservados (0)', 'Adoptados (0)', 'Fallecidos (0)', 'Bajas (1)']);
      assert.deepEqual(res.perro.especie, ['Especie: Todas (4)', 'Perro (3)', 'Gato (1)']);
      assert.deepEqual(res.perro.procedencia, ['Procedencia: Todas (3)', 'Ayuntamiento de Irun (2)', 'Propios (1)']);
      assert.deepEqual(res.perro.prioridad, ['Prioridad: Todas', 'Solo urgentes (1)']);
      assert.equal(res.perro.contador, '3 animales');

      assert.deepEqual(res.perroPropios.estado, ['Estado: Todos sin bajas (1)', 'Disponibles (1)', 'En acogida (0)', 'Reservados (0)', 'Adoptados (0)', 'Fallecidos (0)', 'Bajas (1)']);
      assert.deepEqual(res.perroPropios.especie, ['Especie: Todas (2)', 'Perro (1)', 'Gato (1)']);
      assert.deepEqual(res.perroPropios.procedencia, ['Procedencia: Todas (3)', 'Ayuntamiento de Irun (2)', 'Propios (1)']);
      assert.deepEqual(res.perroPropios.prioridad, ['Prioridad: Todas', 'Solo urgentes (0)']);
      assert.equal(res.perroPropios.contador, '1 animal');

      assert.deepEqual(res.urgentePerroAyto.estado, ['Estado: Todos sin bajas (1)', 'Disponibles (1)', 'En acogida (0)', 'Reservados (0)', 'Adoptados (0)', 'Fallecidos (0)', 'Bajas (0)']);
      assert.deepEqual(res.urgentePerroAyto.especie, ['Especie: Todas (1)', 'Perro (1)', 'Gato (0)']);
      assert.deepEqual(res.urgentePerroAyto.procedencia, ['Procedencia: Todas (1)', 'Ayuntamiento de Irun (1)', 'Propios (0)']);
      assert.deepEqual(res.urgentePerroAyto.prioridad, ['Prioridad: Todas', 'Solo urgentes (1)']);
      assert.equal(res.urgentePerroAyto.contador, '1 animal');
      assert.deepEqual(errores, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });
});
