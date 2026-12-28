#!/usr/bin/env node
/**
 * E2E seguro del ciclo de contrato contra producción.
 *
 *   GN_E2E_PRODUCCION=1 npm run test:e2e:contrato
 *
 * Usa Chromium visible por defecto: reCAPTCHA v3 da puntuación baja en headless.
 * Para forzar headless: GN_E2E_HEADLESS=1 (puede fallar en reCAPTCHA).
 *
 * Salvaguardas (no se escribe nada si falla alguna):
 *   - Solo cuenta admin de pruebas (@example.test / @example.invalid).
 *   - Solo con GN_E2E_PRODUCCION=1 en el entorno.
 *   - Solo si `email-status` responde modo_pruebas=true (ningún correo real).
 *   - Todos los datos son ZZ TEST / ctr_zz_e2e_… / adp_zz_e2e_… y se borran
 *     al terminar (también los PDF de Drive mediante delete-contrato).
 *
 * Recorre:
 *   1. Alta del contrato pendiente (API `contratos`).
 *   2. Duplicado por la misma adopción: se reutiliza la fila pendiente.
 *   3. `contrato-firma-iniciar` dos veces: mismo enlace (idempotente).
 *   4. Firma en la web pública real: DNI + OTP conocido (se fija el hash del
 *      OTP de prueba con `update-contrato`; se intercepta solo la petición
 *      `contrato-firma-dni` para no depender del buzón de pruebas) + subida
 *      del PDF firmado con reCAPTCHA real de la página.
 *   5. La fila queda firmada, con PDF, sin token/OTP; un alta nueva de la
 *      misma adopción se rechaza (409 contrato_firmado).
 *   6. Limpieza total y comprobación de que no quedan filas de prueba.
 *
 * Requiere el backend nuevo desplegado (protección de duplicados) y
 * EMAIL_MODO_PRUEBAS=1 + EMAIL_PRUEBAS_TO en las propiedades del script.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const CONFIG = require('../src/js/config.js');

function leerEnv() {
  try {
    return Object.fromEntries(
      fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')
        .split(/\r?\n/)
        .filter(l => l && !l.trim().startsWith('#') && l.includes('='))
        .map(l => {
          const i = l.indexOf('=');
          return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')];
        })
    );
  } catch {
    return {};
  }
}

if (process.env.GN_E2E_PRODUCCION !== '1') {
  console.error('Abortado: define GN_E2E_PRODUCCION=1 para confirmar escrituras de prueba en producción.');
  process.exit(2);
}

const env = leerEnv();
const EMAIL = process.env.GN_TUT_EMAIL_ADMIN || env.GN_TUT_EMAIL_ADMIN || '';
const PASS = process.env.GN_TUT_PASS || env.GN_TUT_PASS || '';
if (!EMAIL || !PASS) {
  console.error('Abortado: faltan GN_TUT_EMAIL_ADMIN o GN_TUT_PASS (.env).');
  process.exit(2);
}
if (!/@example\.(test|invalid)$/i.test(EMAIL)) {
  console.error('Abortado: la cuenta admin no es del dominio example.test/invalid; no se usan datos reales.');
  process.exit(2);
}

const PUBLIC_BASE = String(process.env.GN_PUBLIC_URL || 'https://www.gruponebak.net').replace(/\/+$/, '');
const sufijo = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const ADOPCION_ID = 'adp_zz_e2e_' + sufijo;
const CONTRATO_ID = 'ctr_zz_e2e_' + sufijo;
const ID_DUP = 'ctr_zz_e2e_dup_' + sufijo;
const ID_DUP_FIRMADO = 'ctr_zz_e2e_firmado_' + sufijo;
const ANIMAL = 'ZZ TEST Contrato ' + sufijo;
const NOMBRE = 'ZZ TEST Adoptante ' + sufijo;
const DNI = '00000000T';
const OTP = '246810';

const PDF_FIRMADO = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n' +
  '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
  '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n' +
  'trailer<</Root 1 0 R>>\n%%EOF\n'
);

let tokenAdmin = '';
let browser = null;
const fallos = [];
const ok = (m) => console.log('  ✔ ' + m);
const mal = (m) => { console.log('  ✘ ' + m); fallos.push(m); };
const check = (cond, m, extra) => cond ? ok(m) : mal(m + (extra === undefined ? '' : ' · ' + JSON.stringify(extra).slice(0, 240)));
const mascara = (e) => String(e || '').replace(/^([^@]{1,2})[^@]*(@.*)$/, '$1***$2');

async function login() {
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + CONFIG.firebase.apiKey, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASS, returnSecureToken: true }),
    signal: AbortSignal.timeout(25000)
  });
  const j = await r.json().catch(() => null);
  if (!j || !j.idToken) throw new Error('login REST falló: ' + ((j && j.error && j.error.message) || r.status));
  tokenAdmin = j.idToken;
}

async function apiGet(endpoint, params = {}) {
  const q = new URLSearchParams({ endpoint, ...params, token: tokenAdmin });
  const res = await fetch(CONFIG.apiUrl + '?' + q.toString(), { signal: AbortSignal.timeout(120000), cache: 'no-store' });
  const t = await res.text();
  try { return JSON.parse(t); } catch { return { status: 'error', error: 'respuesta no JSON (' + res.status + '): ' + t.slice(0, 120) }; }
}

async function apiPost(endpoint, body = {}) {
  const q = new URLSearchParams({ endpoint, token: tokenAdmin });
  const res = await fetch(CONFIG.apiUrl + '?' + q.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180000),
    cache: 'no-store'
  });
  const t = await res.text();
  try { return JSON.parse(t); } catch { return { status: 'error', error: 'respuesta no JSON (' + res.status + '): ' + t.slice(0, 120) }; }
}

async function contratos() {
  const r = await apiGet('contratos');
  return (r && Array.isArray(r.data)) ? r.data : [];
}

async function filasDePrueba() {
  const todas = await contratos();
  return todas.filter(c => c && String(c.adopcion_id || '') === ADOPCION_ID);
}

async function filaDe(id) {
  return (await contratos()).find(c => c && String(c.id) === String(id)) || null;
}

async function limpiar() {
  let ids = new Set([CONTRATO_ID, ID_DUP, ID_DUP_FIRMADO]);
  try {
    const filas = await filasDePrueba();
    filas.forEach(c => ids.add(String(c.id)));
  } catch { /* se intenta borrar por los ids conocidos */ }
  if (!ids.size) return;
  for (const id of ids) {
    try {
      if (!(await filaDe(id))) continue;
      const r = await apiPost('delete-contrato', { id });
      const queda = await filaDe(id);
      if (r && r.success === true && !queda) ok('contrato de prueba eliminado (' + id + ')');
      else mal('no se pudo confirmar el borrado de ' + id + ': ' + JSON.stringify(r).slice(0, 160));
    } catch (err) {
      mal('error al borrar ' + id + ': ' + ((err && err.message) || err));
    }
  }
  try {
    const restantes = await filasDePrueba();
    check(restantes.length === 0, 'no quedan contratos ZZ TEST en la hoja', restantes.map(x => x.id));
  } catch (err) {
    mal('no se pudo comprobar la limpieza: ' + ((err && err.message) || err));
  }
}

function hashOtp(otp, token) {
  return crypto.createHash('sha256').update(String(otp) + '|' + String(token), 'utf8').digest('hex');
}

async function firmarEnWebPublica(enlace) {
  browser = await chromium.launch({ headless: process.env.GN_E2E_HEADLESS === '1' });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const erroresPagina = [];
  page.on('pageerror', (err) => erroresPagina.push(String(err && err.message || err)));

  // El paso DNI pide un OTP nuevo por correo; para no depender del buzón de
  // pruebas se fija antes un OTP conocido (hash) y aquí solo se simula la
  // respuesta del envío. La verificación y la subida del PDF van al backend real.
  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (req.method() === 'POST' && /[?&]endpoint=contrato-firma-dni(?:&|$)/.test(url)) {
      return route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
        body: JSON.stringify({ status: 'success', data: { email_enmascarado: mascara(EMAIL) } })
      });
    }
    return route.continue();
  });

  await page.goto(enlace, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('#fcDni', { state: 'visible', timeout: 45000 });
  await page.fill('#fcDni', DNI);
  await page.click('#fcDniBtn');
  await page.waitForSelector('#fcOtpForm:not([hidden])', { timeout: 45000 });
  await page.fill('#fcOtp', OTP);
  await page.click('#fcOtpBtn');
  await page.waitForFunction(() => {
    const firma = document.getElementById('fcFirmaCard');
    const err = document.getElementById('fcOtpError');
    return (firma && !firma.hidden) || (err && !err.hidden && String(err.textContent || '').trim());
  }, null, { timeout: 90000 });
  const errorOtp = String((await page.textContent('#fcOtpError').catch(() => '')) || '').trim();
  if (errorOtp) throw new Error('No se pudo verificar el OTP en la web pública: ' + errorOtp);

  await page.check('#fcAcepta');
  await page.setInputFiles('#fcArchivo', { name: 'contrato-zz-e2e-firmado.pdf', mimeType: 'application/pdf', buffer: PDF_FIRMADO });
  await page.click('#fcSubirBtn');
  await page.waitForFunction(() => {
    const ok = document.getElementById('fcOk');
    const err = document.getElementById('fcManualError');
    return (ok && !ok.hidden) || (err && !err.hidden && String(err.textContent || '').trim());
  }, null, { timeout: 120000 });
  const errorSubida = String((await page.textContent('#fcManualError').catch(() => '')) || '').trim();
  if (errorSubida) throw new Error('No se pudo guardar el contrato firmado en la web pública: ' + errorSubida);
  check(erroresPagina.length === 0, 'sin errores JavaScript en la web pública', erroresPagina.slice(0, 3));
  await context.close();
}

async function main() {
  console.log('E2E seguro de contrato · ' + new Date().toISOString());
  console.log('  · adopción de prueba: ' + ADOPCION_ID);
  await login();
  ok('sesión REST como admin de pruebas');

  const estadoCorreo = await apiGet('email-status');
  const datosCorreo = (estadoCorreo && estadoCorreo.data) || {};
  console.log('  · email-status: modo_pruebas=' + !!datosCorreo.modo_pruebas + ', autorizado=' + !!datosCorreo.autorizado);
  if (datosCorreo.modo_pruebas !== true) {
    throw new Error('Abortado: EMAIL_MODO_PRUEBAS no está activo en producción. Activa EMAIL_MODO_PRUEBAS=1 y EMAIL_PRUEBAS_TO en las propiedades del script antes de ejecutar el E2E (ver .internal-docs/MODO_PRUEBAS_CORREO.md).');
  }
  if (datosCorreo.autorizado === false) {
    throw new Error('Abortado: email-status indica autorizado=false.');
  }

  const contrato = {
    id: CONTRATO_ID,
    adopcion_id: ADOPCION_ID,
    tipo: 'adopcion',
    animal: ANIMAL,
    animal_id: '',
    f1_nombre: NOMBRE,
    f1_dni: DNI,
    f1_email: EMAIL,
    f1_telefono: '',
    fecha: new Date().toISOString().slice(0, 10),
    estado: 'pendiente_firma',
    firma_estado: 'pendiente',
    terminos_aceptados: false,
    creado: new Date().toISOString()
  };

  // 1. Alta inicial.
  const alta = await apiPost('contratos', contrato);
  const fila = await filaDe(CONTRATO_ID);
  check(alta && !alta.error && alta.status !== 'error', 'alta del contrato de prueba aceptada', alta);
  check(!!fila, 'la fila del contrato aparece en la hoja contratos');
  if (!fila) throw new Error('no se continúa porque el contrato no quedó en la hoja');

  // 2. Duplicado pendiente: debe reutilizar la misma fila.
  const dupPendiente = await apiPost('contratos', Object.assign({}, contrato, { id: ID_DUP, creado: new Date().toISOString() }));
  const filasPend = await filasDePrueba();
  check(filasPend.length === 1, 'un segundo alta pendiente no crea otra fila', filasPend.map(x => x.id));
  check(String((dupPendiente && dupPendiente.data && dupPendiente.data.id) || '') === CONTRATO_ID,
    'el segundo alta devuelve el id de la fila pendiente existente', dupPendiente && dupPendiente.data && dupPendiente.data.id);
  if (filasPend.length !== 1) throw new Error('El backend no está protegiendo duplicados (¿falta desplegar apps-script/Code.gs?)');

  // 3. Iniciar firma dos veces: mismo enlace y mismo token.
  const inicio1 = await apiPost('contrato-firma-iniciar', { contrato_id: CONTRATO_ID });
  const enlace1 = String((inicio1 && inicio1.data && inicio1.data.enlace) || '');
  check(inicio1 && inicio1.status === 'success', 'contrato-firma-iniciar responde success', inicio1);
  check(/\/firma-contrato\/\?token=[a-f0-9]{16,}/i.test(enlace1), 'la respuesta incluye el enlace de firma');
  const inicio2 = await apiPost('contrato-firma-iniciar', { contrato_id: CONTRATO_ID });
  const enlace2 = String((inicio2 && inicio2.data && inicio2.data.enlace) || '');
  check(inicio2 && inicio2.status === 'success' && enlace2 === enlace1, 'iniciar dos veces reutiliza el mismo enlace (idempotente)');

  const filaTrasInicio = await filaDe(CONTRATO_ID);
  check(!!filaTrasInicio, 'la fila sigue en la hoja tras iniciar la firma');
  const tokenFirma = String((filaTrasInicio && filaTrasInicio.firma_token) || '').trim();
  check(!!tokenFirma, 'la fila guarda el token de firma');
  check(String((filaTrasInicio && filaTrasInicio.firma_estado) || '') === 'pendiente', 'firma_estado=pendiente antes de firmar');

  // 4. Fijar un OTP conocido para la verificación real en la web pública.
  const hOtp = hashOtp(OTP, tokenFirma);
  const fijarOtp = await apiPost('update-contrato', { id: CONTRATO_ID, firma_otp_hash: hOtp });
  const filaConOtp = await filaDe(CONTRATO_ID);
  check(fijarOtp && !fijarOtp.error && String((filaConOtp && filaConOtp.firma_otp_hash) || '') === hOtp,
    'OTP de prueba fijado en el contrato (sin correo real)');
  if (String((filaConOtp && filaConOtp.firma_otp_hash) || '') !== hOtp) throw new Error('no se pudo fijar el OTP de prueba');

  const enlacePublico = PUBLIC_BASE + '/firma-contrato/?token=' + encodeURIComponent(tokenFirma);
  await firmarEnWebPublica(enlacePublico);
  ok('firma completada en la web pública con reCAPTCHA real');

  const filaFirmada = await filaDe(CONTRATO_ID);
  if (!filaFirmada) throw new Error('el contrato de prueba desapareció tras firmar');
  check(String(filaFirmada.estado || '') === 'firmado', 'estado=firmado tras firmar', filaFirmada.estado);
  check(String(filaFirmada.firma_estado || '') === 'firmado', 'firma_estado=firmado tras firmar', filaFirmada.firma_estado);
  check(!!String(filaFirmada.pdf_file_id || '').trim(), 'el contrato guarda el pdf_file_id del PDF firmado');
  check(!!String(filaFirmada.pdf_url || '').trim(), 'el contrato guarda la URL del PDF firmado');
  check(String(filaFirmada.firma_token || '') === '', 'el token de firma queda limpio tras firmar');
  check(String(filaFirmada.firma_expira || '') === '', 'la caducidad del enlace queda limpia tras firmar');
  check(String(filaFirmada.firma_otp_hash || '') === '', 'el hash del OTP queda limpio tras firmar');

  // 5. Un alta nueva de la misma adopción debe rechazarse.
  const dupFirmado = await apiPost('contratos', Object.assign({}, contrato, { id: ID_DUP_FIRMADO, creado: new Date().toISOString() }));
  const filasFinal = await filasDePrueba();
  check(filasFinal.length === 1, 'un alta nueva con contrato firmado no crea otra fila', filasFinal.map(x => x.id));
  check(!!(dupFirmado && dupFirmado.status === 'error' && dupFirmado.code === 409 && /ya tiene un contrato firmado/i.test(String(dupFirmado.error || ''))),
    'el alta nueva con contrato firmado se rechaza con 409', dupFirmado && { status: dupFirmado.status, code: dupFirmado.code, error: dupFirmado.error });

  console.log('  · email de pruebas: ' + mascara(EMAIL));
}

try {
  await main();
} catch (err) {
  mal('excepción: ' + ((err && err.message) || err));
} finally {
  try { if (browser) await browser.close(); } catch {}
  try { await limpiar(); } catch (err) { mal('limpieza: ' + ((err && err.message) || err)); }
  console.log('\n' + (fallos.length ? fallos.length + ' fallo(s)' : 'Todo correcto'));
  process.exitCode = fallos.length ? 1 : 0;
}
