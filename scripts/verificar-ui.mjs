#!/usr/bin/env node
/**
 * Comprobaciones del panel en un navegador real.
 *
 *   npm run auditar:ui    → roles (admin y consulta) + auditoría de las rutas del panel
 *
 * Necesita el panel servido (`npm run dev`) o `PROD_URL`, y las credenciales
 * de prueba `GN_TUT_EMAIL_ADMIN`, `GN_TUT_EMAIL_CONSULTA` y `GN_TUT_PASS`.
 * Termina con código 1 si algo incumple los presupuestos.
 */
import { chromium } from 'playwright';

const BASE = String(process.env.PROD_URL || 'http://127.0.0.1:8080/').replace(/\/+$/, '/');
const EMAIL_ADMIN = process.env.GN_TUT_EMAIL_ADMIN || '';
const EMAIL_CONSULTA = process.env.GN_TUT_EMAIL_CONSULTA || '';
const PASS = process.env.GN_TUT_PASS || '';

// Presupuestos: lo que no debe empeorar sin que alguien lo vea.
const MIN_TOQUE = 24; // WCAG 2.2 (2.5.8): ningún control por debajo de 24×24 px.
const MIN_TEXTO = 11; // Escala tipográfica del panel.
const RUTAS = [
  'dashboard', 'encuestas', 'animales', 'acogidas', 'adopciones', 'socios',
  'voluntarios', 'blacklist', 'reportes', 'actividad', 'donaciones', 'almacen', 'web'
];
const ANCHOS = [
  { nombre: 'escritorio', width: 1440, height: 900 },
  { nombre: 'movil', width: 390, height: 844 }
];

const fallos = [];
const fallo = (msg) => { fallos.push(msg); console.log('  ✗ ' + msg); };
const ok = (msg) => console.log('  ✓ ' + msg);

async function entrar(browser, email, viewport = { width: 1440, height: 900 }) {
  const contexto = await browser.newContext({ viewport, locale: 'es-ES', serviceWorkers: 'block' });
  const pagina = await contexto.newPage();
  const errores = [];
  pagina.on('pageerror', (e) => errores.push(String((e && e.message) || e).slice(0, 140)));
  pagina.on('console', (m) => { if (m.type() === 'error') errores.push(m.text().slice(0, 140)); });
  await pagina.goto(BASE, { waitUntil: 'domcontentloaded' });
  await pagina.waitForSelector('#login-form', { timeout: 30000 });
  await pagina.fill('#email', email);
  await pagina.fill('#password', PASS);
  await pagina.click('#login-submit-btn');
  await pagina.waitForSelector('#dashboard-view.active', { timeout: 60000 });
  await pagina.waitForFunction(
    () => typeof Dashboard !== 'undefined' && Dashboard._profileResolved === true,
    null, { timeout: 60000 }
  );
  return { contexto, pagina, errores };
}

// --- Roles ------------------------------------------------------------------

async function probarRoles(browser) {
  console.log('\nRoles');

  const admin = await entrar(browser, EMAIL_ADMIN);
  const perfil = await admin.pagina.evaluate(() => ({
    rol: Dashboard._rolActual(),
    secciones: [...document.querySelectorAll('.sidebar-link[data-page]')]
      .filter((a) => a.getBoundingClientRect().height > 0).length
  }));
  perfil.rol === 'admin' ? ok(`admin · ${perfil.secciones} secciones`) : fallo(`admin con rol «${perfil.rol}»`);
  if (perfil.secciones < 10) fallo(`admin ve ${perfil.secciones} secciones (se esperan 10 o más)`);

  await admin.pagina.evaluate(() => { location.hash = 'animales'; });
  const nuevo = admin.pagina.locator('#page-animales [data-action="showNuevoAnimal"]').first();
  await nuevo.waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
  if (await nuevo.isVisible().catch(() => false)) {
    ok('admin ve «Nuevo»');
    await nuevo.click();
    await admin.pagina.waitForFunction(
      () => (document.getElementById('form-modal') || {}).style.display === 'flex',
      null, { timeout: 15000 }
    ).catch(() => {});
    await admin.pagina.waitForTimeout(300);
    const cierre = await admin.pagina.evaluate(() => {
      const b = document.querySelector('#form-modal .modal-close');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { display: getComputedStyle(b).display, w: Math.round(r.width), h: Math.round(r.height) };
    });
    if (cierre && cierre.display !== 'none' && cierre.w >= 32 && cierre.h >= 32) {
      ok(`X del formulario visible (${cierre.w}×${cierre.h})`);
    } else {
      fallo(`X del formulario ${cierre ? cierre.display + ' ' + cierre.w + '×' + cierre.h : 'ausente'}`);
    }
    await admin.pagina.keyboard.press('Escape');
    await admin.pagina.waitForTimeout(300);
    const abierto = await admin.pagina.evaluate(
      () => (document.getElementById('form-modal') || {}).style.display === 'flex'
    );
    abierto ? fallo('ESC no cierra el formulario') : ok('ESC cierra el formulario');
  } else {
    fallo('admin no ve «Nuevo» en Animales');
  }
  admin.errores.length
    ? fallo('admin · errores de consola: ' + admin.errores.slice(0, 2).join(' | '))
    : ok('admin · sin errores de consola');
  await admin.contexto.close();

  if (!EMAIL_CONSULTA) {
    console.log('  · consulta omitida (sin GN_TUT_EMAIL_CONSULTA)');
  } else {
  const consulta = await entrar(browser, EMAIL_CONSULTA);
  const lectura = await consulta.pagina.evaluate(() => {
    const vis = (el) => !!el && getComputedStyle(el).display !== 'none';
    return {
      rol: Dashboard._rolActual(),
      secciones: [...document.querySelectorAll('.sidebar-link[data-page]')]
        .filter((a) => a.getBoundingClientRect().height > 0).map((a) => a.dataset.page),
      cierre: (() => {
        const b = document.querySelector('#form-modal .modal-close');
        return b ? getComputedStyle(b).display : 'ausente';
      })(),
      nuevo: vis(document.querySelector('#page-animales [data-action="showNuevoAnimal"]'))
    };
  });
  lectura.rol === 'consulta' ? ok('consulta · rol correcto') : fallo(`consulta con rol «${lectura.rol}»`);
  const soloLectura = lectura.secciones.every((p) => ['dashboard', 'animales'].includes(p));
  soloLectura ? ok(`consulta · ${lectura.secciones.length} secciones`) : fallo('consulta ve secciones de escritura: ' + lectura.secciones.join(', '));
  lectura.nuevo ? fallo('consulta ve «Nuevo»') : ok('consulta no ve «Nuevo»');
  lectura.cierre === 'none' ? fallo('consulta · la X del formulario está oculta') : ok('consulta · X del formulario visible');
  consulta.errores.length
    ? fallo('consulta · errores de consola: ' + consulta.errores.slice(0, 2).join(' | '))
    : ok('consulta · sin errores de consola');
  await consulta.contexto.close();
  }
}

// --- Auditoría --------------------------------------------------------------

function medir({ minToque, minTexto }) {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' &&
      cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
  };
  const raiz = document.getElementById('dashboard-view');
  if (!raiz) return null;
  const texto = [...raiz.querySelectorAll('*')]
    .filter((el) => !el.children.length && (el.textContent || '').trim())
    .filter((el) => visible(el) && !el.closest('.sr-only'))
    .map((el) => ({ px: parseFloat(getComputedStyle(el).fontSize), t: el.textContent.trim().slice(0, 18) }))
    .filter((x) => x.px < minTexto);
  const controles = [...raiz.querySelectorAll('a[href],button,input,select,textarea,[role="button"],[tabindex="0"]')]
    .filter((el) => el.type !== 'hidden' && !el.closest('.sr-only') && !el.classList.contains('skip-link') && visible(el))
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), s: el.tagName.toLowerCase() + '.' + (String(el.className || '').split(' ')[0] || '') };
    })
    .filter((x) => x.w < minToque || x.h < minToque);
  return {
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    texto, controles
  };
}

async function auditar(browser) {
  console.log('\nAuditoría');
  for (const ancho of ANCHOS) {
    const { contexto, pagina, errores } = await entrar(browser, EMAIL_ADMIN, ancho);
    for (const ruta of RUTAS) {
      errores.length = 0;
      await pagina.evaluate((r) => { location.hash = r; }, ruta);
      await pagina.waitForTimeout(1500);
      const m = await pagina.evaluate(medir, { minToque: MIN_TOQUE, minTexto: MIN_TEXTO }).catch(() => null);
      const detalle = [];
      if (!m) detalle.push('sin contenido');
      if (m && m.overflow > 1) detalle.push(`desborde ${m.overflow}px`);
      if (m && m.texto.length) detalle.push('texto <' + MIN_TEXTO + 'px: ' + m.texto.slice(0, 3).map((x) => x.px + 'px «' + x.t + '»').join(', '));
      if (m && m.controles.length) detalle.push('controles <' + MIN_TOQUE + 'px: ' + m.controles.slice(0, 3).map((x) => x.s + ' ' + x.w + '×' + x.h).join(', '));
      if (errores.length) detalle.push('consola: ' + errores.slice(0, 2).join(' | '));
      detalle.length ? fallo(`${ancho.nombre} ${ruta} · ${detalle.join('; ')}`) : ok(`${ancho.nombre} ${ruta}`);
    }
    await contexto.close();
  }
}

// --- Arranque ---------------------------------------------------------------

if (!EMAIL_ADMIN || !PASS) {
  console.error('Faltan GN_TUT_EMAIL_ADMIN y GN_TUT_PASS (usa --env-file=.env o defínelos).');
  process.exit(2);
}

const browser = await chromium.launch();
try {
  await probarRoles(browser);
  await auditar(browser);
} finally {
  await browser.close();
}

console.log('');
if (fallos.length) {
  console.error(`${fallos.length} comprobación(es) con problemas.`);
  process.exit(1);
}
console.log('Todo en orden.');
