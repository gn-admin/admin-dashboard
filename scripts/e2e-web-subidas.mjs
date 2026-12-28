#!/usr/bin/env node
/**
 * E2E de subidas en el gestor web (Playwright + backend real).
 *
 *   npm run test:e2e:subidas
 *
 * Necesita el panel servido (`npm run dev`) o `PROD_URL`, y las credenciales
 * `GN_TUT_EMAIL_ADMIN` + `GN_TUT_PASS` en `.env`.
 *
 * Recorre en el navegador:
 *   1. Portada de una publicación de animal (imagen).
 *   2. Galería de la misma publicación (dos imágenes).
 *   3. Documento de la publicación de un grupo (PDF).
 *
 * Crea un borrador temporal sobre un animal y un grupo SIN publicación, lo
 * guarda desde el formulario, comprueba por API que la media quedó guardada
 * y lo elimina todo al terminar (archivos incluidos). No toca publicaciones
 * existentes.
 */
import { chromium } from 'playwright';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const CONFIG = require('../src/js/config.js');

const BASE = String(process.env.LOCAL_URL || process.env.PROD_URL || 'http://127.0.0.1:8080/').replace(/\/+$/, '/');
const PASSWORD = process.env.GN_TUT_PASS || process.env.AUDIT_PASSWORD || '';
const ADMIN = process.env.GN_TUT_EMAIL_ADMIN || 'gn.test.admin@example.test';

if (!PASSWORD) {
  console.error('Falta GN_TUT_PASS en el entorno (.env).');
  process.exit(2);
}

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

const sufijo = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const SLUG = 'zz-e2e-subidas-' + sufijo;
const TITULO = 'ZZ E2E Subidas ' + sufijo;

const fallos = [];
const ok = (m) => console.log('  ✔ ' + m);
const fallo = (m) => { console.log('  ✘ ' + m); fallos.push(m); };
const check = (cond, m, extra) => cond ? ok(m) : fallo(m + (extra === undefined ? '' : ' · ' + JSON.stringify(extra).slice(0, 240)));

let sesion = null;
let browser = null;
let animalId = '';
let pubAnimalId = '';
let animalCreado = false;
let grupoId = '';
let grupoNombre = '';
let pubGrupoId = '';
let grupoCreado = false;
const archivosAnimal = [];
const archivosGrupo = [];

async function loginREST() {
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + CONFIG.firebase.apiKey, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN, password: PASSWORD, returnSecureToken: true }),
    signal: AbortSignal.timeout(25000)
  });
  const j = await r.json().catch(() => null);
  if (!j || !j.idToken) throw new Error('login REST falló: ' + ((j && j.error && j.error.message) || r.status));
  return j;
}

async function apiGet(endpoint, params = {}) {
  const q = new URLSearchParams({ endpoint });
  Object.entries(params).forEach(([k, v]) => q.set(k, String(v)));
  if (sesion && sesion.idToken) q.set('token', sesion.idToken);
  const res = await fetch(CONFIG.apiUrl + '?' + q.toString(), { signal: AbortSignal.timeout(120000) });
  return res.json().catch(() => ({ status: 'error', error: 'respuesta no JSON (' + res.status + ')' }));
}

async function apiPost(endpoint, body = {}) {
  const q = new URLSearchParams({ endpoint });
  if (sesion && sesion.idToken) q.set('token', sesion.idToken);
  const res = await fetch(CONFIG.apiUrl + '?' + q.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180000)
  });
  return res.json().catch(() => ({ status: 'error', error: 'respuesta no JSON (' + res.status + ')' }));
}

function driveIdDeUrl(url) {
  const s = String(url || '');
  const m = s.match(/[?&]id=([A-Za-z0-9_-]{10,})/) || s.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/);
  return m ? m[1] : '';
}

function inyectarSesion(page) {
  const key = 'firebase:authUser:' + CONFIG.firebase.apiKey + ':[DEFAULT]';
  const user = {
    uid: sesion.localId,
    email: sesion.email || ADMIN,
    emailVerified: true,
    isAnonymous: false,
    displayName: (sesion.email || ADMIN).split('@')[0],
    providerData: [{ providerId: 'password', uid: sesion.email || ADMIN, email: sesion.email || ADMIN, displayName: (sesion.email || ADMIN).split('@')[0] }],
    stsTokenManager: {
      refreshToken: sesion.refreshToken,
      accessToken: sesion.idToken,
      expirationTime: Date.now() + Number(sesion.expiresIn || 3600) * 1000
    },
    createdAt: String(Date.now()),
    lastLoginAt: String(Date.now()),
    apiKey: CONFIG.firebase.apiKey,
    appName: '[DEFAULT]'
  };
  return page.addInitScript(([k, v]) => {
    try { localStorage.setItem(k, v); localStorage.setItem('gn_session', '1'); } catch {}
  }, [key, JSON.stringify(user)]);
}

async function textoSnack(page) {
  return String((await page.textContent('#error-message').catch(() => '')) || '').replace(/\s+/g, ' ').trim();
}

async function limpiarSnack(page) {
  await page.evaluate(() => {
    const el = document.getElementById('error-message');
    if (el) { el.textContent = ''; el.classList.remove('active'); }
  }).catch(() => {});
}

async function esperarSnack(page, patron, timeout = 45000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const t = await textoSnack(page);
    if (patron.test(t)) return t;
    await page.waitForTimeout(250);
  }
  return '';
}

async function formularioCerrado(page, timeout = 30000) {
  await page.waitForFunction(() => {
    const m = document.getElementById('form-modal');
    return !m || m.style.display === 'none' || getComputedStyle(m).display === 'none';
  }, null, { timeout }).catch(() => {});
}

async function mantenerBorrador(page) {
  const modal = page.locator('#confirm-modal');
  await modal.waitFor({ state: 'visible', timeout: 20000 });
  const txt = String((await page.textContent('#confirm-message').catch(() => '')) || '').replace(/\s+/g, ' ').trim();
  check(/borrador/i.test(txt), 'aviso de borrador mostrado al guardar', txt);
  await page.click('#confirm-cancel');
  await modal.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
}

async function esperarCampo(page, selector, patron, timeout = 120000) {
  await page.waitForFunction(([sel, re]) => {
    const el = document.querySelector(sel);
    return !!(el && new RegExp(re).test(String(el.value || '')));
  }, [selector, patron.source], { timeout });
}

async function cerrar() {
  if (!sesion) return;
  const vistos = new Set();
  for (const a of [...archivosAnimal, ...archivosGrupo]) {
    if (!a.fileId || !a.pubId || vistos.has(a.fileId)) continue;
    vistos.add(a.fileId);
    const r = await apiPost('web-media-eliminar', { file_id: a.fileId, publicacion_id: a.pubId }).catch(() => null);
    if (r && r.status === 'success') console.log('  · archivo eliminado (' + a.nombre + ')');
    else fallo('no se pudo eliminar el archivo ' + a.nombre + ': ' + JSON.stringify(r).slice(0, 160));
  }
  if (animalCreado && animalId) {
    const r = await apiPost('web-animales', { animal_id: animalId, accion: 'eliminar' }).catch(() => null);
    if (r && r.status === 'success') ok('publicación temporal del animal eliminada');
    else fallo('no se pudo eliminar la publicación del animal: ' + JSON.stringify(r).slice(0, 160));
  }
  if (grupoCreado && grupoId) {
    const r = await apiPost('web-grupos', { grupo_id: grupoId, accion: 'eliminar' }).catch(() => null);
    if (r && r.status === 'success') ok('publicación temporal del grupo eliminada');
    else fallo('no se pudo eliminar la publicación del grupo: ' + JSON.stringify(r).slice(0, 160));
  }
}

async function main() {
  console.log('E2E subidas del gestor web · ' + new Date().toISOString() + ' · ' + BASE);
  sesion = await loginREST();
  ok('sesión REST como admin');

  const filasA = (await apiGet('web-animales', { pageSize: 500 })).data || [];
  const libres = filasA.filter(x => x && !x.publicacion_id);
  if (!libres.length) throw new Error('no hay ningún animal sin publicación web; no se toca nada');
  const filasG = (await apiGet('web-grupos', { pageSize: 500 })).data || [];
  const gruposLibres = filasG.filter(x => x && !x.publicacion_id);
  if (!gruposLibres.length) throw new Error('no hay ningún grupo sin publicación web; no se toca nada');
  const grupo = gruposLibres[0];
  grupoId = String(grupo.grupo_id);
  grupoNombre = String(grupo.nombre || '');
  console.log('  · grupo «' + grupoNombre + '» (' + grupoId + ')');

  // Alta de borrador temporal sobre un animal libre (prueba los candidatos hasta que uno acepte).
  let ultimoError = '';
  for (const cand of libres) {
    const alta = await apiPost('web-animales', {
      animal_id: String(cand.animal_id),
      titulo: TITULO,
      slug: SLUG,
      extracto: 'Prueba E2E de subidas. Se elimina al terminar.',
      contenido_html: '<p>Publicación temporal de la prueba E2E de subidas.</p>',
      estado_publicacion: 'borrador'
    });
    if (alta && alta.status === 'success' && alta.data && alta.data.id) {
      animalId = String(cand.animal_id);
      pubAnimalId = String(alta.data.id);
      animalCreado = true;
      break;
    }
    ultimoError = (alta && (alta.error || alta.status)) || 'sin detalle';
  }
  if (!animalCreado) throw new Error('no se pudo crear el borrador del animal: ' + ultimoError);
  ok('borrador temporal del animal creado (' + pubAnimalId + ')');

  browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'es-ES', serviceWorkers: 'block' });
  ctx.setDefaultTimeout(30000);
  const page = await ctx.newPage();
  const erroresPagina = [];
  page.on('pageerror', (e) => erroresPagina.push(String((e && e.message) || e).slice(0, 160)));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/frame-ancestors.*meta/i.test(t)) return;
    // La subida directa a Drive termina con un PUT sin CORS (documentado en
    // src/js/subidas.js): el navegador registra ese fallo aunque la subida
    // se confirme en upload-finalizar.
    if (/www\.googleapis\.com\/upload\/drive\/v3\/files/i.test(t)) return;
    if (/Failed to load resource: net::ERR_FAILED/i.test(t)) return;
    erroresPagina.push(t.slice(0, 160));
  });

  let fase = 'animal';
  page.on('response', async (res) => {
    const url = res.url();
    if (!/endpoint=(?:web-media-subir|upload-finalizar)/.test(url)) return;
    try {
      const j = await res.json();
      const d = (j && j.data) || {};
      const fileId = String(d.fileId || driveIdDeUrl(d.url || d.download || ''));
      if (!fileId) return;
      const lista = fase === 'grupo' ? archivosGrupo : archivosAnimal;
      if (lista.some(x => x.fileId === fileId)) return;
      lista.push({
        fileId,
        pubId: fase === 'grupo' ? pubGrupoId : pubAnimalId,
        nombre: String(d.nombre || d.name || fileId.slice(0, 10))
      });
      const otra = fase === 'grupo' ? archivosAnimal : archivosGrupo;
      if (otra.some(x => x.fileId === fileId)) lista.pop();
    } catch {}
  });

  await inyectarSesion(page);
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#dashboard-view.active', { timeout: 60000 });
  await page.waitForFunction(() => typeof Dashboard !== 'undefined' && Dashboard._profileResolved === true, null, { timeout: 60000 });
  ok('panel abierto con sesión');

  await page.evaluate(() => { location.hash = 'web-publicaciones'; });
  await page.waitForSelector('[data-action="nuevaPublicacionWeb"]', { timeout: 30000 });
  await page.waitForTimeout(800);

  // ===== 1. Animal: portada y galería =====
  await page.evaluate((id) => Dashboard.abrirAnimalWeb(id), animalId);
  await page.waitForSelector('form[data-submit="saveWebAnimal"] #web-file-portada', { state: 'attached', timeout: 30000 });
  ok('formulario de publicación del animal abierto');

  await limpiarSnack(page);
  await page.setInputFiles('#web-file-portada', { name: 'portada-e2e.png', mimeType: 'image/png', buffer: PNG });
  await esperarCampo(page, '#web-cover', /^https?:\/\//, 120000);
  const coverUrl = (await page.inputValue('#web-cover')).trim();
  const coverFileId = driveIdDeUrl(coverUrl);
  const coverVisible = await page.evaluate(() => {
    const img = document.getElementById('web-portada-actual');
    return !!(img && !img.hidden && /drive\.google\.com|googleusercontent/.test(String(img.getAttribute('src') || img.src || '')));
  });
  check(!!coverFileId, 'portada: la URL subida apunta a un archivo de Drive', coverUrl);
  if (coverFileId) archivosAnimal.push({ fileId: coverFileId, pubId: pubAnimalId, nombre: 'portada-e2e.png' });
  check(coverVisible, 'portada: la vista previa muestra la imagen subida');
  const snackPortada = await textoSnack(page);
  check(!/No se pudo subir|no es un tipo/i.test(snackPortada), 'portada: sin error al subir', snackPortada);

  await limpiarSnack(page);
  await page.setInputFiles('#web-file-galeria', [
    { name: 'galeria-e2e-1.png', mimeType: 'image/png', buffer: PNG },
    { name: 'galeria-e2e-2.png', mimeType: 'image/png', buffer: PNG }
  ]);
  await esperarCampo(page, '#web-galeria', /https?:\/\/[^\n]+\n[^\n]*https?:\/\//, 180000);
  const galeriaTexto = await page.inputValue('#web-galeria');
  const galeriaUrls = galeriaTexto.split(/\r?\n/).map(l => String(l).split('|')[0].trim()).filter(u => /^https?:\/\//.test(u));
  const galeriaFileIds = galeriaUrls.map(driveIdDeUrl).filter(Boolean);
  const tarjetasGaleria = await page.locator('#web-galeria-cards .web-media-card:not(.web-media-card-add)').count();
  check(galeriaUrls.length === 2, 'galería: se subieron 2 fotos', galeriaUrls);
  check(new Set(galeriaFileIds).size === 2, 'galería: las 2 fotos tienen archivo de Drive distinto', galeriaFileIds);
  galeriaFileIds.forEach((fid, i) => {
    if (fid && !archivosAnimal.some(a => a.fileId === fid)) archivosAnimal.push({ fileId: fid, pubId: pubAnimalId, nombre: 'galeria-e2e-' + (i + 1) + '.png' });
  });
  check(tarjetasGaleria >= 2, 'galería: se pintan las 2 tarjetas');
  const snackGaleria = await textoSnack(page);
  check(!/No se pudo subir|no es un tipo/i.test(snackGaleria), 'galería: sin error al subir', snackGaleria);

  await limpiarSnack(page);
  await page.locator('form[data-submit="saveWebAnimal"] button[type="submit"]').click();
  await mantenerBorrador(page);
  await formularioCerrado(page, 45000);
  const snackGuardarAnimal = await esperarSnack(page, /guardada|guardado|publicada/i, 20000);
  check(!!snackGuardarAnimal, 'animal: el formulario guarda el borrador', await textoSnack(page));
  const guardadaAnimal = await apiGet('web-animales', { id: animalId });
  const dAnimal = (guardadaAnimal && guardadaAnimal.data) || {};
  const mediaAnimal = dAnimal.media || {};
  const coverGuardada = String((mediaAnimal.coverImage && mediaAnimal.coverImage.src) || '');
  const galeriaGuardada = Array.isArray(mediaAnimal.gallery) ? mediaAnimal.gallery : [];
  const idsGuardados = galeriaGuardada.map(g => driveIdDeUrl(g && g.src)).filter(Boolean);
  check(driveIdDeUrl(coverGuardada) === coverFileId, 'animal: la portada queda guardada en la publicación', coverGuardada);
  check(galeriaGuardada.length === 2 && galeriaFileIds.every(id => idsGuardados.includes(id)), 'animal: la galería queda guardada con las 2 fotos', idsGuardados);

  // ===== 2. Grupo: documento =====
  fase = 'grupo';
  await page.evaluate((id) => Dashboard.abrirGrupoWeb(id), grupoId);
  await page.waitForSelector('form[data-submit="guardarGrupoWeb"] #wg-file-doc', { state: 'attached', timeout: 30000 });
  ok('formulario de publicación del grupo abierto');
  await limpiarSnack(page);
  await page.locator('form[data-submit="guardarGrupoWeb"] button[type="submit"]').click();
  await formularioCerrado(page, 45000);
  const snackGuardarGrupo = await esperarSnack(page, /guardada|guardado/i, 20000);
  check(!!snackGuardarGrupo, 'grupo: se guarda el borrador antes de subir', await textoSnack(page));
  const grupoTrasGuardar = await apiGet('web-grupos', { id: grupoId });
  pubGrupoId = String((grupoTrasGuardar && grupoTrasGuardar.data && grupoTrasGuardar.data.id) || '');
  if (!pubGrupoId) throw new Error('el borrador del grupo se creó pero no devolvió id');
  grupoCreado = true;
  ok('borrador temporal del grupo creado (' + pubGrupoId + ')');

  await page.evaluate((id) => Dashboard.abrirGrupoWeb(id), grupoId);
  await page.waitForSelector('form[data-submit="guardarGrupoWeb"] #wg-file-doc', { state: 'attached', timeout: 30000 });
  await limpiarSnack(page);
  await page.setInputFiles('#wg-file-doc', { name: 'documento-e2e.pdf', mimeType: 'application/pdf', buffer: PDF });
  await esperarCampo(page, '#wg-docs', /https?:\/\//i, 120000);
  const docsTexto = await page.inputValue('#wg-docs');
  const docLinea = docsTexto.split(/\r?\n/).find(l => /\|https?:\/\//i.test(l)) || '';
  const docNombre = String(docLinea.split('|')[0] || '').trim();
  const docUrl = String(docLinea.split('|')[1] || '').trim();
  const docFileId = driveIdDeUrl(docUrl);
  const tarjetasDocs = await page.locator('#wg-docs-cards .web-media-card:not(.web-media-card-add)').count();
  check(!!docNombre, 'documento: tiene nombre en la lista', docNombre);
  check(!!docFileId, 'documento: la URL subida apunta a un archivo de Drive', docUrl);
  if (docFileId) archivosGrupo.push({ fileId: docFileId, pubId: pubGrupoId, nombre: docNombre || 'documento-e2e.pdf' });
  check(tarjetasDocs >= 1, 'documento: se pinta la tarjeta del documento');
  const snackDoc = await textoSnack(page);
  check(!/No se pudo subir|no es un tipo/i.test(snackDoc), 'documento: sin error al subir', snackDoc);

  await limpiarSnack(page);
  await page.locator('form[data-submit="guardarGrupoWeb"] button[type="submit"]').click();
  await formularioCerrado(page, 45000);
  const snackGuardarGrupo2 = await esperarSnack(page, /guardada|guardado/i, 20000);
  check(!!snackGuardarGrupo2, 'grupo: el formulario guarda el documento', await textoSnack(page));
  const guardadoGrupo = await apiGet('web-grupos', { id: grupoId });
  const textoGrupo = JSON.stringify((guardadoGrupo && guardadoGrupo.data) || {});
  check(!!docFileId && textoGrupo.includes(docFileId), 'grupo: el documento queda guardado en la publicación');
  check(!!docNombre && textoGrupo.includes(docNombre), 'grupo: se conserva el nombre del documento', docNombre);
  const dGrupo = (guardadoGrupo && guardadoGrupo.data) || {};
  const docsGuardados = (Array.isArray(dGrupo.media && dGrupo.media.documents) ? dGrupo.media.documents : (Array.isArray(dGrupo.documents) ? dGrupo.documents : []));
  check(docsGuardados.some(x => x && driveIdDeUrl(x.url) === docFileId), 'grupo: el documento aparece en la lista de documentos guardados', docsGuardados);

  check(erroresPagina.length === 0, 'sin errores de JavaScript en la página', erroresPagina.slice(0, 3));
  await ctx.close();
}

let salida = 0;
try {
  await main();
} catch (err) {
  fallo('excepción: ' + ((err && err.message) || err));
} finally {
  try { if (browser) await browser.close(); } catch {}
  try { await cerrar(); } catch (err) { fallo('limpieza: ' + ((err && err.message) || err)); }
  console.log('\n' + (fallos.length ? fallos.length + ' fallo(s)' : 'Todo correcto'));
  salida = fallos.length ? 1 : 0;
  process.exitCode = salida;
}
