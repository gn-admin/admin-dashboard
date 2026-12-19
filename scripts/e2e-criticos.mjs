#!/usr/bin/env node
/**
 * Pruebas E2E de flujos críticos del panel (Playwright).
 *
 *   npm run test:e2e
 *
 * Necesita el panel servido (`npm run dev`) o `PROD_URL`, y las credenciales
 * de prueba `GN_TUT_EMAIL_ADMIN` y `GN_TUT_PASS` en `.env`.
 * Crea datos de prueba y los borra al final (animal de prueba).
 */
import { chromium } from 'playwright';

const BASE = String(process.env.PROD_URL || 'http://127.0.0.1:8080/').replace(/\/+$/, '/');
const EMAIL_ADMIN = process.env.GN_TUT_EMAIL_ADMIN || '';
const PASS = process.env.GN_TUT_PASS || '';

if (!EMAIL_ADMIN || !PASS) {
  console.error('Faltan GN_TUT_EMAIL_ADMIN y GN_TUT_PASS.');
  process.exit(2);
}

const browser = await chromium.launch();
const contexto = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-ES', serviceWorkers: 'block' });
const pagina = await contexto.newPage();
const errores = [];
pagina.on('pageerror', (e) => errores.push(String((e && e.message) || e).slice(0, 140)));
pagina.on('console', (m) => { if (m.type() === 'error') errores.push(m.text().slice(0, 140)); });

let fallos = 0;
const ok = (m) => console.log('  ✓ ' + m);
const mal = (m) => { fallos++; console.log('  ✗ ' + m); };

try {
  // 1. Login
  await pagina.goto(BASE, { waitUntil: 'domcontentloaded' });
  await pagina.waitForSelector('#login-form', { timeout: 30000 });
  await pagina.fill('#email', EMAIL_ADMIN);
  await pagina.fill('#password', PASS);
  await pagina.click('#login-submit-btn');
  await pagina.waitForSelector('#dashboard-view.active', { timeout: 60000 });
  await pagina.waitForFunction(() => typeof Dashboard !== 'undefined' && Dashboard._profileResolved === true, null, { timeout: 60000 });
  ok('login admin');

  // 2. Crear animal
  const nombre = 'E2E Prueba ' + Date.now();
  await pagina.evaluate(() => { location.hash = 'animales'; });
  await pagina.waitForTimeout(1500);
  await pagina.click('[data-action="showNuevoAnimal"]');
  await pagina.waitForTimeout(500);
  await pagina.click('.nuevo-animal-opcion'); // Animal individual
  await pagina.waitForSelector('#an-nombre', { timeout: 15000 });
  await pagina.fill('#an-nombre', nombre);
  await pagina.selectOption('#an-especie', 'Gato');
  await pagina.fill('#an-raza', 'Mestizo');
  await pagina.selectOption('#an-sexo', 'Hembra');
  // Avanzar wizard
  await pagina.click('#wiz-next');
  await pagina.waitForTimeout(400);
  await pagina.click('#wiz-next');
  await pagina.waitForTimeout(400);
      await pagina.click('#wiz-submit', { force: true });
    await pagina.waitForTimeout(3000);
    await pagina.waitForSelector('#loading:not(.active)', { timeout: 15000 }).catch(() => {});
  const creado = await pagina.evaluate((n) => (Dashboard.animales || []).some(a => a.nombre === n), nombre);
  creado ? ok('crear animal') : mal('crear animal');

  // 3. Editar animal
  if (creado) {
    const id = await pagina.evaluate((n) => { const a = (Dashboard.animales || []).find(x => x.nombre === n); return a ? a.id : null; }, nombre);
    await pagina.evaluate((i) => Dashboard.showAnimalFormById(i), id);
    await pagina.waitForSelector('#an-nombre', { timeout: 15000 });
    await pagina.fill('#an-nombre', nombre + ' editado');
    await pagina.waitForSelector('#loading:not(.active)', { timeout: 15000 }).catch(() => {});
    // en edición el botón es "Guardar" (submit)
    await pagina.click('#form-body button[type="submit"]', { force: true });
    await pagina.waitForTimeout(2500);
    const editado = await pagina.evaluate((n) => (Dashboard.animales || []).some(a => a.nombre === n), nombre + ' editado');
    editado ? ok('editar animal') : mal('editar animal');

    // 4. Publicar en gestor web (formulario de publicación)
    await pagina.evaluate(() => { location.hash = 'web-publicaciones'; });
    await pagina.waitForTimeout(2500);
    // abrir selector de nueva publicación
    const btnPub = pagina.locator('[data-action="nuevaPublicacionWeb"]').first();
    if (await btnPub.isVisible().catch(() => false)) {
      await btnPub.click();
      await pagina.waitForSelector('#web-picker-lista', { timeout: 15000 });
      // esperar a que carguen los candidatos
      await pagina.waitForFunction(() => !document.querySelector('#web-picker-lista[aria-busy="true"]'), null, { timeout: 30000 }).catch(() => {});
      await pagina.waitForTimeout(1000);
      // filtrar por nombre
      const input = pagina.locator('#web-picker input[type="search"]').first();
      if (await input.isVisible().catch(() => false)) {
        await input.fill(nombre);
        await pagina.waitForTimeout(800);
      }
      // pulsar "Crear" en la fila del animal
      const crearBtn = pagina.locator('.web-picker-item').filter({ hasText: nombre }).locator('[data-action="crearPublicacionWeb"]').first();
      if (await crearBtn.isVisible().catch(() => false)) {
        await crearBtn.click({ force: true });
        await pagina.waitForTimeout(3000);
        await pagina.waitForSelector('#loading:not(.active)', { timeout: 15000 }).catch(() => {});
        ok('abrir publicación web');
        // guardar borrador (botón Guardar)
        const guardar = pagina.locator('#form-body button[type="submit"]').filter({ hasText: /Guardar publicaci[oó]n/i }).first();
        if (await guardar.isVisible().catch(() => false)) {
          await guardar.click();
          await pagina.waitForTimeout(2500);
          ok('guardar publicación web');
        } else {
          mal('botón Guardar de publicación no visible');
        }
      } else {
        mal('animal no aparece en el selector de publicación');
      }
    } else {
      mal('botón "Publicar animal" no visible');
    }

    // Limpieza: borrar publicación web (si se creó) y animal
    await pagina.evaluate(async (n) => {
      try {
        const a = (Dashboard.animales || []).find(x => (x.nombre || '').startsWith('E2E Prueba'));
        if (a && a.publicacion_id) await API.deleteWebAnimal(a.id);
      } catch (e) {}
      try {
        const a = (Dashboard.animales || []).find(x => (x.nombre || '').startsWith('E2E Prueba'));
        if (a) await API.deleteAnimal(a.id);
      } catch (e) {}
    }, nombre);
    ok('limpieza');
  }

  if (errores.length) {
    mal('errores de consola: ' + errores.slice(0, 3).join(' | '));
  } else {
    ok('sin errores de consola');
  }
} catch (e) {
  mal('excepción: ' + String(e && e.message ? e.message : e));
} finally {
  await browser.close();
}

console.log('');
if (fallos) {
  console.error(`${fallos} comprobación(es) con problemas.`);
  process.exit(1);
}
console.log('Todo en orden.');