#!/usr/bin/env node
/**
 * Prueba funcional del panel (API real + navegador) con datos marcados como
 * test (`ZZ TEST <ts>`) que se borran al terminar.
 *
 * Cubre: socios, donaciones, voluntarios, adopciones, acogidas (con familia y
 * animal de prueba), publicaciones web y encuestas (lectura, sin escribir en
 * respuestas reales).
 *
 *   node --env-file=.env scripts/prueba-funcional.mjs
 *
 * Sale con 1 si algún módulo falla. Registra el resultado en
 * test-results/prueba-funcional.log.
 */
import { chromium } from 'playwright';
import fs from 'node:fs';

// Un solo login por ejecución: pedir un idToken en cada llamada agota la cuota
// de verificación de contraseñas de Firebase.
let _token = null;
async function idToken() {
  if (_token) return _token;
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + process.env.FIREBASE_API_KEY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: process.env.GN_TUT_EMAIL_ADMIN, password: process.env.GN_TUT_PASS, returnSecureToken: true })
  });
  const d = await r.json();
  if (!d.idToken) throw new Error('Sin token: ' + JSON.stringify(d).slice(0, 200));
  _token = d.idToken;
  return _token;
}
async function apiGet(endpoint, params = {}) {
  const token = await idToken();
  const qs = new URLSearchParams({ endpoint, ...params, token }).toString();
  const r = await fetch(process.env.API_URL + '?' + qs, { cache: 'no-store' });
  return r.json();
}
async function apiPost(endpoint, body = {}) {
  const token = await idToken();
  const r = await fetch(process.env.API_URL + '?endpoint=' + endpoint + '&token=' + encodeURIComponent(token), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });
  return r.json();
}

const BASE = String(process.env.PROD_URL || 'http://127.0.0.1:8080/').replace(/\/+$/, '/');
const EMAIL_ADMIN = process.env.GN_TUT_EMAIL_ADMIN || '';
const PASS = process.env.GN_TUT_PASS || '';
const TS = Date.now();
const TAG = 'ZZ TEST ' + TS;

const log = [];
const fallos = [];
const say = (m) => { log.push(m); console.log(m); };
const ok = (m) => say('  ✓ ' + m);
const mal = (m) => { fallos.push(m); say('  ✗ ' + m); };

const errDe = (r) => (r && (r.error || r.detail)) || 'respuesta sin error';
const esOk = (r) => r && r.status !== 'error' && !r.error;
const lista = (r) => (Array.isArray(r && r.data) ? r.data : []);

const creados = []; // {tipo, id, extra}

async function crear(titulo, fn, tipo, extra) {
  say('\n' + titulo);
  try {
    const r = await fn();
    if (!esOk(r)) { mal(titulo + ': ' + errDe(r)); return null; }
    return r;
  } catch (e) { mal(titulo + ' excepción: ' + e.message); return null; }
}

// Limpieza de cualquier fila con el prefijo de prueba (por si una ejecución
// anterior se cortó antes de limpiar).
async function limpiarRestos(prefijo) {
  say('\nBuscando restos de prueba (' + prefijo + ')');
  const listas = [
    ['web-eventos', 'web-eventos', (x) => x.titulo, (x) => apiPost('web-eventos', { id: x.id, accion: 'eliminar' })],
    ['web-animales', 'web-animales', (x) => x.nombre, null],
    ['acogidas', 'acogidas', (x) => x.animal || x.familia, (x) => apiPost('delete-acogida', { id: x.id })],
    ['adopciones', 'adopciones', (x) => x.adoptante || x.animal, (x) => apiPost('delete-adopcion', { id: x.id })],
    ['familias', 'familias', (x) => x.nombre, (x) => apiPost('delete-familia', { id: x.id })],
    ['animales', 'animales', (x) => x.nombre, (x) => apiPost('delete-animal', { id: x.id })],
    ['voluntarios', 'voluntarios', (x) => x.nombre, (x) => apiPost('delete-voluntario', { id: x.id })],
    ['donaciones', 'donaciones', (x) => x.donante, (x) => apiPost('delete-donacion', { id: x.id })],
    ['socios', 'socios', (x) => x.nombre, (x) => apiPost('delete-socio', { id: x.id })],
  ];
  let n = 0;
  for (const [ep, , campo, borrar] of listas) {
    if (!borrar) continue;
    let rows = [];
    try { rows = lista(await apiGet(ep)); } catch (e) { mal('limpieza ' + ep + ': ' + e.message); continue; }
    for (const x of rows) {
      if (!String(campo(x) || '').includes(prefijo)) continue;
      n++;
      try {
        const r = await borrar(x);
        say('  · ' + ep + ' ' + (x.id || '') + ' -> ' + (r && (r.success || r.status) || 'ok'));
      } catch (e) { mal('limpieza ' + ep + ' ' + (x.id || '') + ': ' + e.message); }
    }
  }
  // Publicaciones de animal cuyo animal ya no existe o de prueba.
  try {
    const pubs = lista(await apiGet('web-animales', { pageSize: 500 }));
    for (const p of pubs) {
      if (!String(p.nombre || '').includes(prefijo)) continue;
      n++;
      try {
        const r = await apiPost('web-animales', { animal_id: p.animal_id, accion: 'eliminar' });
        say('  · web-animales ' + p.animal_id + ' -> ' + (r && (r.status || r.success) || 'ok'));
      } catch (e) { mal('limpieza web-animales ' + p.animal_id + ': ' + e.message); }
    }
  } catch (e) {}
  say(n ? '  Restos procesados: ' + n : '  Sin restos.');
}

async function main() {
  if (!EMAIL_ADMIN || !PASS) { console.error('Faltan credenciales.'); process.exit(2); }
  say('Datos de prueba: ' + TAG);

  if (process.argv.includes('--limpiar')) {
    await idToken();
    await limpiarRestos('ZZ TEST ');
    process.exit(fallos.length ? 1 : 0);
  }

  const ids = {};

  // ---------- Creación por API ----------
  // 1. Socio
  const socio = await crear('Socios · crear', () => apiPost('socios', {
    id: 'test_soc_' + TS,
    nombre: TAG + ' Socio',
    email: 'test.socio.' + TS + '@example.test',
    telefono: '600000001',
    dni: '',
    cuota: '30',
    ultimo_pago: new Date().toISOString().slice(0, 10),
    notas: 'Alta de prueba',
    estado: 'ACTIVO',
    carnet_id: 'SOC-TEST-' + TS,
    fecha_registro: new Date().toISOString().slice(0, 10),
    fecha_alta: new Date().toISOString().slice(0, 10),
    activo: true,
    tipo: ''
  }), 'socio');
  if (socio) { ids.socio = socio.data && socio.data.id; creados.push({ tipo: 'socio', id: ids.socio }); ok('creado id=' + ids.socio); }

  // 2. Donación
  const donacion = await crear('Donaciones · crear', () => apiPost('donaciones', {
    id: 'test_don_' + TS,
    donante: TAG + ' Donante',
    importe: '10',
    fecha: new Date().toISOString().slice(0, 10),
    notas: 'Donación de prueba'
  }), 'donacion');
  if (donacion) { ids.donacion = donacion.data && donacion.data.id; creados.push({ tipo: 'donacion', id: ids.donacion }); ok('creada id=' + ids.donacion); }

  // 3. Voluntario
  const voluntario = await crear('Voluntarios · crear', () => apiPost('voluntarios', {
    nombre: TAG + ' Voluntario',
    email: 'test.vol.' + TS + '@example.test',
    telefono: '600000002',
    seccion_asignada: 'Eventos',
    area_actividad: 'Pruebas',
    localidad: 'Irun',
    disponibilidad_horaria: 'Tardes',
    descripcion_actividades: 'Alta de prueba',
    notas: 'Alta de prueba'
  }), 'voluntario');
  if (voluntario) { ids.voluntario = voluntario.data && voluntario.data.id; creados.push({ tipo: 'voluntario', id: ids.voluntario }); ok('creado id=' + ids.voluntario); }

  // 4. Animal de prueba (para adopción, acogida y publicación)
  const animal = await crear('Animal de prueba · crear', () => apiPost('animales', {
    nombre: TAG + ' ANIMAL',
    especie: 'Gato',
    raza: 'Mestizo',
    sexo: 'Hembra',
    estado: 'disponible',
    descripcion: 'Animal de prueba'
  }), 'animal');
  if (animal) { ids.animal = animal.data && animal.data.id; creados.push({ tipo: 'animal', id: ids.animal }); ok('creado id=' + ids.animal); }

  // 5. Adopción
  if (ids.animal) {
    const adop = await crear('Adopciones · crear', () => apiPost('adopciones', {
      animal: TAG + ' ANIMAL',
      adoptante: TAG + ' Adoptante',
      email: 'test.adop.' + TS + '@example.test',
      telefono: '600000003',
      fase: 'Revision',
      estado: 'Candidato elegido',
      notas: 'Caso de prueba',
      fecha: new Date().toISOString().slice(0, 10),
      animal_id: ids.animal
    }), 'adopcion');
    if (adop) { ids.adopcion = adop.data && adop.data.id; creados.push({ tipo: 'adopcion', id: ids.adopcion }); ok('creada id=' + ids.adopcion); }
  } else mal('Adopciones · omitida (sin animal de prueba)');

  // 6. Familia + acogida
  const familia = await crear('Familias · crear', () => apiPost('familias', {
    id: 'test_fam_' + TS,
    nombre: TAG + ' Familia',
    email: 'test.fam.' + TS + '@example.test',
    telefono: '600000004',
    localidad: 'Irun',
    max_capacity: 3,
    animales_actuales: 0,
    estado: 'disponible',
    notas: 'Familia de prueba'
  }), 'familia');
  if (familia) { ids.familia = familia.data && familia.data.id; creados.push({ tipo: 'familia', id: ids.familia }); ok('creada id=' + ids.familia); }

  if (ids.animal && ids.familia) {
    const acg = await crear('Acogidas · crear', () => apiPost('acogidas', {
      id: 'test_acg_' + TS,
      animal_id: ids.animal,
      grupo_id: '',
      miembros_count: 1,
      familia_id: ids.familia,
      animal: TAG + ' ANIMAL',
      familia: TAG + ' Familia',
      fase: 'entrega',
      estado: 'pendiente',
      inicio: new Date().toISOString().slice(0, 10),
      fecha_entrega: '',
      notas: 'Caso de prueba'
    }), 'acogida');
    if (acg) { ids.acogida = acg.data && acg.data.id; creados.push({ tipo: 'acogida', id: ids.acogida }); ok('creada id=' + ids.acogida); }
  } else mal('Acogidas · omitida (sin animal o familia de prueba)');

  // 7. Publicaciones web: animal (borrador) y evento (borrador)
  if (ids.animal) {
    const pubA = await crear('Publicaciones · animal (borrador)', () => apiPost('web-animales', {
      animal_id: ids.animal,
      estado_publicacion: 'borrador',
      titulo: TAG + ' Animal',
      extracto: 'Prueba funcional',
      slug: 'zz-test-animal-' + TS
    }), 'pub_animal');
    if (pubA) {
      const d = pubA.data || {};
      ids.pub_animal = d.id || '';
      ids.pub_animal_slug = d.slug || '';
      creados.push({ tipo: 'pub_animal', id: ids.animal });
      ok('creada id=' + ids.pub_animal + ' slug=' + ids.pub_animal_slug);
    }
  }
  const pubE = await crear('Publicaciones · evento (borrador)', () => apiPost('web-eventos', {
    tipo: 'evento',
    titulo: TAG + ' Evento',
    slug: 'zz-test-evento-' + TS,
    estado_publicacion: 'borrador',
    extracto: 'Evento de prueba',
    event: { startDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10), location: 'Irun' }
  }), 'pub_evento');
  if (pubE) {
    const d = pubE.data || {};
    ids.pub_evento = d.id || '';
    creados.push({ tipo: 'pub_evento', id: ids.pub_evento });
    ok('creado id=' + ids.pub_evento + ' slug=' + (d.slug || ''));
  }

  // ---------- Lecturas / actualizaciones por API ----------
  say('\nLecturas y ediciones');
  const enLista = async (ep, id, campo = 'id') => {
    const r = await apiGet(ep);
    const rows = lista(r);
    return rows.some((x) => String(x[campo]) === String(id));
  };
  const check = async (cond, okMsg, malMsg) => { try { const v = await cond(); v ? ok(okMsg) : mal(malMsg); return v; } catch (e) { mal(malMsg + ' (' + e.message + ')'); return false; } };

  if (ids.socio) {
    await check(() => enLista('socios', ids.socio), 'Socios · aparece en el listado', 'Socios · no aparece en el listado');
    const u = await apiPost('update-socio', { id: ids.socio, notas: 'Editado en prueba' });
    esOk(u) && u.data && u.data.notas === 'Editado en prueba' ? ok('Socios · editar') : mal('Socios · editar: ' + errDe(u));
  }
  if (ids.donacion) {
    await check(() => enLista('donaciones', ids.donacion), 'Donaciones · aparece en el listado', 'Donaciones · no aparece en el listado');
    const u = await apiPost('update-donacion', { id: ids.donacion, importe: '12', notas: 'Editada en prueba' });
    esOk(u) && String(u.data && u.data.importe) === '12' ? ok('Donaciones · editar') : mal('Donaciones · editar: ' + errDe(u));
  }
  if (ids.voluntario) {
    await check(() => enLista('voluntarios', ids.voluntario), 'Voluntarios · aparece en el listado', 'Voluntarios · no aparece en el listado');
    const u = await apiPost('update-voluntario', { id: ids.voluntario, seccion_asignada: 'Pruebas', notas: 'Editado en prueba' });
    esOk(u) && u.data && u.data.notas === 'Editado en prueba' ? ok('Voluntarios · editar') : mal('Voluntarios · editar: ' + errDe(u));
  }
  if (ids.adopcion) {
    await check(() => enLista('adopciones', ids.adopcion), 'Adopciones · aparece en el listado', 'Adopciones · no aparece en el listado');
    const u = await apiPost('update-adopcion', { id: ids.adopcion, fase: 'Visita', notas: 'Editada en prueba' });
    esOk(u) && u.data && u.data.fase === 'Visita' ? ok('Adopciones · editar') : mal('Adopciones · editar: ' + errDe(u));
  }
  if (ids.acogida) {
    await check(() => enLista('acogidas', ids.acogida), 'Acogidas · aparece en el listado', 'Acogidas · no aparece en el listado');
    const u = await apiPost('update-acogida', { id: ids.acogida, fase: 'seguimiento', notas: 'Editada en prueba' });
    esOk(u) && u.data && u.data.fase === 'seguimiento' ? ok('Acogidas · editar') : mal('Acogidas · editar: ' + errDe(u));
  }
  if (ids.pub_animal) {
    const g = await apiGet('web-animales', { id: ids.animal });
    const pub = (g && g.data && (g.data.publicacion || g.data)) || null;
    pub ? ok('Publicaciones · ficha del animal cargada') : mal('Publicaciones · no carga la ficha del animal: ' + errDe(g));
    const u = await apiPost('web-animales', { animal_id: ids.animal, estado_publicacion: 'borrador', extracto: 'Editado en prueba' });
    esOk(u) ? ok('Publicaciones · editar animal') : mal('Publicaciones · editar animal: ' + errDe(u));
  }
  if (ids.pub_evento) {
    await check(() => enLista('web-eventos', ids.pub_evento), 'Publicaciones · evento aparece en el listado', 'Publicaciones · evento no aparece en el listado');
    const u = await apiPost('web-eventos', { id: ids.pub_evento, titulo: TAG + ' Evento editado', estado_publicacion: 'borrador' });
    esOk(u) && u.data && /editado/.test(u.data.titulo || '') ? ok('Publicaciones · editar evento') : mal('Publicaciones · editar evento: ' + errDe(u));
  }

  // 8. Encuestas (solo lectura)
  say('\nEncuestas (lectura)');
  try {
    const surveys = await apiGet('surveys');
    const ss = lista(surveys);
    ss.length ? ok('Encuestas · ' + ss.length + ' encuestas listadas') : mal('Encuestas · no lista encuestas: ' + errDe(surveys));
    const todas = await apiGet('encuestas-datos');
    (todas.status === 'success' && Array.isArray(todas.surveys)) ? ok('Encuestas · datos (surveys=' + todas.surveys.length + ', respuestas=' + (todas.total || 0) + ')') : mal('Encuestas · encuestas-datos: ' + errDe(todas));
    const conResp = ss.find((s) => s.id && !/voluntariado/.test(s.id)) || ss[0];
    if (conResp) {
      const resp = await apiGet('responses', { id: conResp.id });
      Array.isArray(resp.data) && resp.data.length ? ok('Encuestas · respuestas de «' + conResp.id + '» (' + resp.data.length + ')') : mal('Encuestas · respuestas de «' + conResp.id + '»: ' + errDe(resp));
    }
    const est = await apiGet('estados');
    const notas = await apiGet('notas');
    (est && est.data && typeof est.data === 'object') ? ok('Encuestas · estados cargados') : mal('Encuestas · estados: ' + errDe(est));
    (notas && notas.data && typeof notas.data === 'object') ? ok('Encuestas · notas cargadas') : mal('Encuestas · notas: ' + errDe(notas));
  } catch (e) { mal('Encuestas · excepción: ' + e.message); }

  // ---------- Comprobación en navegador real ----------
  say('\nNavegador (datos test visibles y fichas)');
  const browser = await chromium.launch();
  let erroresConsola = [];
  try {
    const contexto = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-ES', serviceWorkers: 'block' });
    const pagina = await contexto.newPage();
    pagina.on('pageerror', (e) => erroresConsola.push(String((e && e.message) || e).slice(0, 160)));
    pagina.on('console', (m) => { if (m.type() === 'error') erroresConsola.push(m.text().slice(0, 160)); });
    await pagina.goto(BASE, { waitUntil: 'domcontentloaded' });
    await pagina.waitForSelector('#login-form', { timeout: 30000 });
    await pagina.fill('#email', EMAIL_ADMIN);
    await pagina.fill('#password', PASS);
    await pagina.click('#login-submit-btn');
    await pagina.waitForSelector('#dashboard-view.active', { timeout: 60000 });
    await pagina.waitForFunction(() => typeof Dashboard !== 'undefined' && Dashboard._profileResolved === true, null, { timeout: 60000 });
    ok('login admin');

    const irYVer = async (ruta, texto, msg) => {
      erroresConsola = [];
      await pagina.evaluate((r) => { location.hash = r; }, ruta);
      let visto = false;
      try {
        visto = await pagina.waitForFunction((t) => (document.getElementById('dashboard-view')?.innerText || '').includes(t), texto, { timeout: 25000 }).then(() => true).catch(() => false);
      } catch (e) {}
      if (visto) ok(msg); else mal(msg + ' (texto no visible en #' + ruta + ')');
      return visto;
    };

    await pagina.evaluate(() => { location.hash = 'socios-activos'; });
    await pagina.waitForTimeout(2500);
    if (ids.socio) await irYVer('socios-activos', TAG + ' Socio', 'Socios · aparece en el listado de activos');
    if (ids.socio) {
      erroresConsola = [];
      await pagina.evaluate((id) => { try { Dashboard.viewSocio(id); } catch (e) { console.error(e); } }, ids.socio);
      const abierto = await pagina.waitForFunction((t) => (document.getElementById('dashboard-view')?.innerText || '').includes(t), TAG + ' Socio', { timeout: 12000 }).then(() => true).catch(() => false);
      abierto ? ok('Socios · ficha abre') : mal('Socios · la ficha no abre');
      erroresConsola.length ? mal('Socios · consola: ' + erroresConsola.slice(0, 2).join(' | ')) : ok('Socios · sin errores de consola');
    }

    if (ids.donacion) await irYVer('donaciones', TAG + ' Donante', 'Donaciones · aparece en el panel');
    if (ids.voluntario) {
      await pagina.evaluate(() => { location.hash = 'voluntarios'; });
      await pagina.waitForTimeout(2500);
      await irYVer('voluntarios', TAG + ' Voluntario', 'Voluntarios · aparece en el panel');
      erroresConsola = [];
      await pagina.evaluate((id) => { try { Dashboard.viewVoluntario(id); } catch (e) { console.error(e); } }, ids.voluntario);
      const abierto = await pagina.waitForFunction((t) => (document.getElementById('dashboard-view')?.innerText || '').includes(t), TAG + ' Voluntario', { timeout: 15000 }).then(() => true).catch(() => false);
      abierto ? ok('Voluntarios · ficha abre') : mal('Voluntarios · la ficha no abre');
      erroresConsola.length ? mal('Voluntarios · consola: ' + erroresConsola.slice(0, 2).join(' | ')) : ok('Voluntarios · sin errores de consola');
    }
    if (ids.adopcion) {
      await pagina.evaluate(() => { location.hash = 'adopciones'; });
      await pagina.waitForTimeout(2500);
      await irYVer('adopciones', TAG + ' Adoptante', 'Adopciones · aparece en el panel');
      erroresConsola = [];
      await pagina.evaluate((id) => { try { Dashboard.viewAdopcion(id); } catch (e) { console.error(e); } }, ids.adopcion);
      const abierto = await pagina.waitForFunction((t) => (document.getElementById('dashboard-view')?.innerText || '').includes(t), TAG + ' Adoptante', { timeout: 15000 }).then(() => true).catch(() => false);
      abierto ? ok('Adopciones · ficha abre') : mal('Adopciones · la ficha no abre');
      erroresConsola.length ? mal('Adopciones · consola: ' + erroresConsola.slice(0, 2).join(' | ')) : ok('Adopciones · sin errores de consola');
    }
    if (ids.acogida) {
      await pagina.evaluate(() => { location.hash = 'acogidas'; });
      await pagina.waitForTimeout(2500);
      await irYVer('acogidas', TAG + ' Familia', 'Acogidas · aparece en el panel');
      erroresConsola = [];
      await pagina.evaluate((id) => { try { Dashboard.viewAcogida(id); } catch (e) { console.error(e); } }, ids.acogida);
      const abierto = await pagina.waitForFunction((t) => (document.getElementById('dashboard-view')?.innerText || '').includes(t), TAG + ' Familia', { timeout: 15000 }).then(() => true).catch(() => false);
      abierto ? ok('Acogidas · ficha abre') : mal('Acogidas · la ficha no abre');
      erroresConsola.length ? mal('Acogidas · consola: ' + erroresConsola.slice(0, 2).join(' | ')) : ok('Acogidas · sin errores de consola');
    }
    if (ids.pub_evento) {
      await pagina.evaluate(() => { location.hash = 'web-publicaciones'; });
      await pagina.waitForTimeout(3000);
      const pestana = await pagina.locator('#web-tab-evento').first();
      if (await pestana.isVisible().catch(() => false)) await pestana.click();
      else mal('Publicaciones · pestaña Eventos no visible en el gestor');
      await pagina.waitForTimeout(1500);
      const pubVisto = await pagina.waitForFunction((t) => (document.getElementById('dashboard-view')?.innerText || '').includes(t), TAG + ' Evento editado', { timeout: 25000 }).then(() => true).catch(() => false);
      pubVisto ? ok('Publicaciones · evento visible en la pestaña Eventos') : mal('Publicaciones · evento no visible en la pestaña Eventos');
    }

    // Altas desde la interfaz (formularios reales): socio, donación y voluntario.
    const idPorNombre = async (ep, nombre, campo = 'nombre') => {
      const r = await apiGet(ep);
      const x = lista(r).find((it) => String(it[campo] || '') === nombre);
      return x ? x.id : '';
    };
    const altaUI = async (ruta, boton, selectorCampo, rellenar, formSel, ep, nombre, campo) => {
      erroresConsola = [];
      await pagina.evaluate((r) => { location.hash = r; }, ruta);
      await pagina.waitForTimeout(2500);
      const btn = pagina.locator(boton + ':visible').first();
      if (!(await btn.isVisible().catch(() => false))) { mal('UI · botón de alta no visible en ' + ruta); return ''; }
      await btn.click();
      if (!(await pagina.waitForSelector(selectorCampo, { timeout: 12000 }).then(() => true).catch(() => false))) {
        mal('UI · el formulario no se abre en ' + ruta); return '';
      }
      for (const [sel, val] of Object.entries(rellenar)) await pagina.fill(sel, val);
      await pagina.locator(formSel + ' button[type="submit"]').first().click({ force: true });
      const visto = await pagina.waitForFunction((t) => (document.getElementById('dashboard-view')?.innerText || '').includes(t), nombre, { timeout: 30000 }).then(() => true).catch(() => false);
      // La UI pinta optimista: se espera a que el POST termine y la fila esté en la hoja.
      let id = '';
      for (let i = 0; i < 10 && !id; i++) {
        id = await idPorNombre(ep, nombre, campo);
        if (!id) await pagina.waitForTimeout(1500);
      }
      if (visto && id) ok('UI · alta de ' + (ep === 'socios' ? 'socio' : ep === 'donaciones' ? 'donación' : 'voluntario') + ' guardada y visible');
      else mal('UI · alta en ' + ep + ' no quedó guardada/visible' + (erroresConsola.length ? ' · consola: ' + erroresConsola.slice(0, 2).join(' | ') : ''));
      return id;
    };
    const nombreUISocio = TAG + ' UI Socio';
    const idUISocio = await altaUI('socios-activos', '#page-socios-activos [data-action="showSocioForm"]', 'form[data-submit="saveSocio"] #so-nombre',
      { '#so-nombre': nombreUISocio, '#so-email': 'test.ui.socio.' + TS + '@example.test', '#so-cuota': '25' }, 'form[data-submit="saveSocio"]', 'socios', nombreUISocio);
    if (idUISocio) creados.push({ tipo: 'socio', id: idUISocio });
    const nombreUIDon = TAG + ' UI Donante';
    const idUIDon = await altaUI('donaciones', '#page-donaciones [data-action="showDonacionForm"]', 'form[data-submit="saveDonacion"] #dn-donante',
      { '#dn-donante': nombreUIDon, '#dn-importe': '15' }, 'form[data-submit="saveDonacion"]', 'donaciones', nombreUIDon, 'donante');
    if (idUIDon) creados.push({ tipo: 'donacion', id: idUIDon });
    const nombreUIVol = TAG + ' UI Voluntario';
    const idUIVol = await altaUI('voluntarios-solicitudes', '#page-voluntarios-solicitudes [data-action="showVoluntarioForm"]', 'form[data-submit="saveVoluntario"] #vol-nombre',
      { '#vol-nombre': nombreUIVol, '#vol-email': 'test.ui.vol.' + TS + '@example.test' }, 'form[data-submit="saveVoluntario"]', 'voluntarios', nombreUIVol);
    if (idUIVol) creados.push({ tipo: 'voluntario', id: idUIVol });
    // Encuestas: abrir el hub y una solicitud real sin modificar nada.
    await pagina.evaluate(() => { location.hash = 'encuestas'; });
    await pagina.waitForTimeout(3000);
    erroresConsola = [];
    const enc = await pagina.evaluate(() => {
      const t = document.getElementById('dashboard-view')?.innerText || '';
      return { texto: t.length, tieneEncuestas: /Encuesta|pre-adopci|Pre-Adopcion/i.test(t) };
    });
    enc.tieneEncuestas ? ok('Encuestas · el panel pinta las encuestas') : mal('Encuestas · el panel no pinta encuestas');
    erroresConsola.length ? mal('Encuestas · consola: ' + erroresConsola.slice(0, 2).join(' | ')) : ok('Encuestas · sin errores de consola en el hub');
    // Abrir una solicitud real en lectura: su ficha y sus tres pestañas.
    await pagina.evaluate(() => { location.hash = 'encuestas-perros'; });
    await pagina.waitForTimeout(3000);
    erroresConsola = [];
    const tarjeta = pagina.locator('#page-encuestas-perros .response-card[data-action="viewDetail"]').first();
    if (await tarjeta.isVisible().catch(() => false)) {
      await tarjeta.click();
      const abrio = await pagina.waitForFunction(() => {
        const t = document.getElementById('dashboard-view')?.innerText || '';
        return /Datos personales/i.test(t) && /Cuestionarios/i.test(t) && /Notas/i.test(t);
      }, null, { timeout: 15000 }).then(() => true).catch(() => false);
      abrio ? ok('Encuestas · ficha de solicitud abre con Datos personales / Cuestionarios / Notas') : mal('Encuestas · la ficha de solicitud no muestra sus pestañas');
      erroresConsola.length ? mal('Encuestas · consola en ficha: ' + erroresConsola.slice(0, 2).join(' | ')) : ok('Encuestas · sin errores de consola en la ficha');
    } else {
      mal('Encuestas · no hay solicitudes visibles en encuestas-perros');
    }
    await contexto.close();
  } catch (e) {
    mal('Navegador · excepción: ' + String((e && e.message) || e).split('\n')[0]);
  } finally {
    await browser.close();
  }

  // ---------- Limpieza (y prueba de borrado) ----------
  say('\nLimpieza');
  const borrar = async (msg, fn, verificar, tipo) => {
    try {
      const r = await fn();
      let bien = (r && (r.success === true || r.status === 'success' || esOk(r)));
      if (bien && verificar) bien = await verificar();
      if (bien) { ok(msg + ' · borrado'); return true; }
      mal(msg + ' · no se pudo borrar: ' + errDe(r));
    } catch (e) { mal(msg + ' · error al borrar: ' + e.message); }
    return false;
  };
  // Borra también lo que se creó desde la interfaz.
  for (const c of creados) {
    if (c.tipo === 'socio' && c.id !== ids.socio) {
      await borrar('Socios (UI)', () => apiPost('delete-socio', { id: c.id }), async () => !(await enLista('socios', c.id)));
    }
    if (c.tipo === 'donacion' && c.id !== ids.donacion) {
      await borrar('Donaciones (UI)', () => apiPost('delete-donacion', { id: c.id }), async () => !(await enLista('donaciones', c.id)));
    }
    if (c.tipo === 'voluntario' && c.id !== ids.voluntario) {
      await borrar('Voluntarios (UI)', () => apiPost('delete-voluntario', { id: c.id }), async () => !(await enLista('voluntarios', c.id)));
    }
  }

  // Publicaciones primero (para no dejar huérfanos)
  if (ids.pub_evento) {
    await borrar('Publicaciones evento', () => apiPost('web-eventos', { id: ids.pub_evento, accion: 'eliminar' }),
      async () => !(await enLista('web-eventos', ids.pub_evento)), 'pub_evento');
  }
  if (ids.pub_animal) {
    await borrar('Publicaciones animal', () => apiPost('web-animales', { animal_id: ids.animal, accion: 'eliminar' }),
      async () => {
        const g = await apiGet('web-animales', { id: ids.animal });
        const pub = g && g.data && (g.data.publicacion || g.data);
        return !pub || !pub.id;
      }, 'pub_animal');
  }
  if (ids.acogida) await borrar('Acogidas', () => apiPost('delete-acogida', { id: ids.acogida }), async () => !(await enLista('acogidas', ids.acogida)));
  if (ids.adopcion) await borrar('Adopciones', () => apiPost('delete-adopcion', { id: ids.adopcion }), async () => !(await enLista('adopciones', ids.adopcion)));
  if (ids.familia) await borrar('Familias', () => apiPost('delete-familia', { id: ids.familia }), async () => !(await enLista('familias', ids.familia)));
  if (ids.animal) await borrar('Animal de prueba', () => apiPost('delete-animal', { id: ids.animal }), async () => !(await enLista('animales', ids.animal)));
  if (ids.voluntario) await borrar('Voluntarios', () => apiPost('delete-voluntario', { id: ids.voluntario }), async () => !(await enLista('voluntarios', ids.voluntario)));
  if (ids.donacion) await borrar('Donaciones', () => apiPost('delete-donacion', { id: ids.donacion }), async () => !(await enLista('donaciones', ids.donacion)));
  if (ids.socio) await borrar('Socios', () => apiPost('delete-socio', { id: ids.socio }), async () => !(await enLista('socios', ids.socio)));

  say('\n' + (fallos.length ? `${fallos.length} fallo(s):` : 'Todo en orden.'));
  fallos.forEach((f) => say(' - ' + f));
  try {
    fs.mkdirSync('test-results', { recursive: true });
    fs.writeFileSync('test-results/prueba-funcional.log', log.join('\n') + '\n');
  } catch (e) {}
  process.exit(fallos.length ? 1 : 0);
}

main().catch((e) => {
  console.error('Error general:', e);
  process.exit(1);
});
