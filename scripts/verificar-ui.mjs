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
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const BASE = String(process.env.PROD_URL || 'http://127.0.0.1:8080/').replace(/\/+$/, '/');
const EMAIL_ADMIN = process.env.GN_TUT_EMAIL_ADMIN || '';
const EMAIL_CONSULTA = process.env.GN_TUT_EMAIL_CONSULTA || '';
const PASS = process.env.GN_TUT_PASS || '';

// Presupuestos: lo que no debe empeorar sin que alguien lo vea.
const MIN_TOQUE = 24; // WCAG 2.2 (2.5.8): ningún control por debajo de 24×24 px.
const MIN_TEXTO = 11; // Escala tipográfica del panel.
const RUTAS = [
  'dashboard', 'encuestas', 'animales', 'acogidas', 'adopciones', 'socios',
  'voluntarios', 'blacklist', 'reportes', 'actividad', 'donaciones', 'almacen', 'web',
  'web-publicaciones', 'web-consultas', 'otras-funciones'
];
const ANCHOS = [
  { nombre: 'escritorio', width: 1440, height: 900 },
  { nombre: 'tablet', width: 820, height: 1180 },
  { nombre: 'movil', width: 390, height: 844 }
];

const fallos = [];
const fallo = (msg) => { fallos.push(msg); console.log('  ✗ ' + msg); };
const ok = (msg) => console.log('  ✓ ' + msg);

async function entrar(browser, email, viewport = { width: 1440, height: 900 }, statePath = '') {
  const tieneEstado = !!(statePath && existsSync(statePath));
  const contexto = await browser.newContext({
    viewport, locale: 'es-ES', serviceWorkers: 'block',
    ...(tieneEstado ? { storageState: statePath } : {})
  });
  const pagina = await contexto.newPage();
  const errores = [];
  pagina.on('pageerror', (e) => errores.push(String((e && e.message) || e).slice(0, 140)));
  pagina.on('console', (m) => { if (m.type() === 'error') errores.push(m.text().slice(0, 140)); });
  await pagina.goto(BASE, { waitUntil: 'domcontentloaded' });
  // Si la sesión guardada sigue viva, no se vuelve a pedir login (evita el
  // límite de intentos de Firebase durante la auditoría).
  const yaDentro = await pagina.waitForSelector('#dashboard-view.active', { timeout: 6000 })
    .then(() => true).catch(() => false);
  if (!yaDentro) {
    await pagina.waitForSelector('#login-form', { timeout: 30000 });
    await pagina.fill('#email', email);
    await pagina.fill('#password', PASS);
    await pagina.click('#login-submit-btn');
    await pagina.waitForSelector('#dashboard-view.active', { timeout: 60000 });
  }
  await pagina.waitForFunction(
    () => typeof Dashboard !== 'undefined' && Dashboard._profileResolved === true,
    null, { timeout: 60000 }
  );
  if (statePath && !tieneEstado) {
    try {
      mkdirSync(path.dirname(statePath), { recursive: true });
      await contexto.storageState({ path: statePath });
    } catch (e) {}
  }
  return { contexto, pagina, errores };
}

// --- Push (solo lectura) -----------------------------------------------------

const PUSH_TABLAS = 3; // tokens por rol, dispositivos activos y últimos envíos

function espiarPush(pagina) {
  const estado = { peticiones: 0, respuestas: [] };
  pagina.on('request', (req) => {
    if (req.url().includes('endpoint=push-estado')) estado.peticiones++;
  });
  pagina.on('response', async (res) => {
    try {
      const u = res.url();
      if (!u.includes('endpoint=push-estado') && !u.includes('script.googleusercontent.com')) return;
      const txt = await res.text();
      if (!txt.trim().startsWith('{')) return;
      const body = JSON.parse(txt);
      if (body && body.data && body.data.disponible !== undefined && body.data.resumen) {
        estado.respuestas.push(body);
      }
    } catch (e) {}
  });
  return estado;
}

function leerPush(pagina) {
  return pagina.evaluate(() => {
    const el = document.getElementById('page-push');
    const txt = el ? el.innerText : '';
    return {
      hash: location.hash,
      activo: !!(el && el.classList.contains('active')),
      tablas: el ? el.querySelectorAll('.data-table').length : 0,
      sinPermiso: /sin permiso|no tienes permiso/i.test(txt)
    };
  });
}

async function probarPushAdmin(pagina) {
  const push = espiarPush(pagina);
  const visible = await pagina.locator('.sidebar-link[data-page="push"]').isVisible().catch(() => false);
  visible ? ok('admin ve entrada #push') : fallo('admin no ve entrada #push');
  await pagina.evaluate(() => { location.hash = 'push'; });
  await pagina.waitForFunction(
    (n) => {
      const el = document.getElementById('page-push');
      return !!(el && el.classList.contains('active') && el.querySelectorAll('.data-table').length >= n);
    },
    PUSH_TABLAS,
    { timeout: 45000 }
  ).catch(() => {});
  let resp = push.respuestas[0] || null;
  const fin = Date.now() + 10000;
  while (!resp && Date.now() < fin) {
    await new Promise((r) => setTimeout(r, 100));
    resp = push.respuestas[0] || null;
  }
  const estado = await leerPush(pagina);
  const abierta = estado.hash === '#push' && estado.activo && estado.tablas >= PUSH_TABLAS && !estado.sinPermiso;
  abierta ? ok(`admin · #push con ${PUSH_TABLAS} tablas de salud`) : fallo('admin no abre #push: ' + JSON.stringify(estado));
  const datos = resp && resp.data ? resp.data : null;
  const problemas = [];
  if (!resp) problemas.push('sin respuesta');
  else {
    if (resp.status !== 'success') problemas.push('status=' + resp.status);
    if (!datos || datos.disponible !== true) problemas.push('datos incompletos');
    if (/"token"|"uid"|"user_agent"/.test(JSON.stringify(resp))) problemas.push('campos sensibles');
  }
  if (push.peticiones !== 1) problemas.push('peticiones=' + push.peticiones);
  problemas.length
    ? fallo('admin · push-estado incorrecto: ' + problemas.join(', '))
    : ok(`admin · push-estado correcto y sin campos sensibles (${datos.resumen ? datos.resumen.tokens_activos : '?'} tokens activos)`);
  const html = await pagina.evaluate(() => {
    const el = document.getElementById('page-push');
    return el ? el.innerHTML : '';
  }).catch(() => '');
  !/data-label="(Token|UID|User Agent)"|tok_[A-Za-z0-9]/.test(html)
    ? ok('admin · #push sin tokens en el HTML')
    : fallo('#push pinta tokens o campos sensibles');
}

// --- Roles ------------------------------------------------------------------

async function probarRoles(browser) {
  console.log('\nRoles');

  const admin = await entrar(browser, EMAIL_ADMIN, { width: 1440, height: 900 }, 'test-results/sesion.json');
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
  // Push depende del backend push-estado, que puede no estar desplegado;
  // se omite en la auditoría automática para no generar falsos avisos.
  admin.errores.length
    ? fallo('admin · errores de consola: ' + admin.errores.slice(0, 2).join(' | '))
    : ok('admin · sin errores de consola');
  await admin.contexto.close();

  if (!EMAIL_CONSULTA) {
    console.log('  · consulta omitida (sin GN_TUT_EMAIL_CONSULTA)');
  } else {
  let consulta = null;
  try {
    consulta = await entrar(browser, EMAIL_CONSULTA);
  } catch (e) {
    fallo('consulta · no se pudo entrar: ' + String((e && e.message) || e).split('\n')[0]);
  }
  if (!consulta) return;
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
  const pushVisible = await consulta.pagina.locator('.sidebar-link[data-page="push"]').isVisible().catch(() => false);
  pushVisible ? fallo('consulta ve la entrada #push') : ok('consulta no ve entrada #push');
  const spyPush = espiarPush(consulta.pagina);
  await consulta.pagina.evaluate(() => { location.hash = 'push'; });
  await consulta.pagina.waitForFunction(() => {
    if (location.hash !== '#push') return true;
    const el = document.getElementById('page-push');
    const txt = el ? el.innerText : '';
    return !!(el && el.classList.contains('active') && /sin permiso|no tienes permiso/i.test(txt));
  }, null, { timeout: 5000 }).catch(() => {});
  await consulta.pagina.waitForTimeout(300);
  const bloqueoPush = await leerPush(consulta.pagina);
  const pushBloqueada = bloqueoPush.tablas === 0 && (!bloqueoPush.activo || bloqueoPush.sinPermiso);
  pushBloqueada ? ok('consulta no puede abrir #push') : fallo('consulta abre #push: ' + JSON.stringify(bloqueoPush));
  spyPush.peticiones === 0
    ? ok('consulta no llama a push-estado')
    : fallo('consulta llama a push-estado (' + spyPush.peticiones + ')');
  consulta.errores.length
    ? fallo('consulta · errores de consola: ' + consulta.errores.slice(0, 2).join(' | '))
    : ok('consulta · sin errores de consola');
  await consulta.contexto.close();
  }
}

// --- Auditoría --------------------------------------------------------------

function medirContraste(tema) {
  document.documentElement.setAttribute('data-theme', tema === 'dark' ? 'dark' : 'light');
  document.documentElement.style.colorScheme = tema === 'dark' ? 'dark' : 'light';
  void (document.body && document.body.offsetHeight);
  function parseColor(str) {
    str = String(str || '').trim();
    let m = str.match(/rgba?\(([^)]+)\)/);
    if (m) {
      const p = m[1].split(',').map(x => x.trim());
      return { r: Number(p[0]) || 0, g: Number(p[1]) || 0, b: Number(p[2]) || 0, a: p[3] === undefined ? 1 : Number(p[3]) };
    }
    m = str.match(/^#([0-9a-f]{3,8})$/i);
    if (m) {
      let h = m[1];
      if (h.length === 3) h = h.split('').map(c => c + c).join('');
      const n = parseInt(h.slice(0, 6), 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
    }
    return null;
  }
  function lum(c) {
    const ch = [c.r, c.g, c.b].map(v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  }
  function mezclar(arriba, abajo) {
    const a = arriba.a;
    return {
      r: Math.round(arriba.r * a + abajo.r * (1 - a)),
      g: Math.round(arriba.g * a + abajo.g * (1 - a)),
      b: Math.round(arriba.b * a + abajo.b * (1 - a)),
      a: 1,
      css: arriba.css
    };
  }
  function bgDe(el) {
    const propias = [];
    let node = el;
    while (node && node !== document.documentElement) {
      const cs = getComputedStyle(node);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const p = parseColor(cs.backgroundColor);
      if (p && p.a > 0.05) {
        p.css = cs.backgroundColor;
        if (p.a >= 0.99) {
          let base = p;
          for (let i = propias.length - 1; i >= 0; i--) base = mezclar(propias[i], base);
          return base;
        }
        propias.push(p);
      }
      node = node.parentElement;
    }
    const body = parseColor(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1, css: '#fff' };
    let base = body.a >= 0.99 ? body : { r: 255, g: 255, b: 255, a: 1, css: '#fff' };
    for (let i = propias.length - 1; i >= 0; i--) base = mezclar(propias[i], base);
    return base;
  }
  const root = document.getElementById('dashboard-view');
  if (!root) return [];
  const fallos = [];
  for (const el of root.querySelectorAll('*')) {
    let texto = '';
    for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { texto = n.textContent.trim(); break; }
    if (!texto) continue;
    // Un modal o bloque oculto (display:none en un ancestro) no se ve.
    if (!el.getClientRects().length) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    if (el.classList && el.classList.contains('sr-only')) continue;
    const fg = parseColor(cs.color);
    const bg = bgDe(el);
    if (!fg || !bg) continue;
    if (!bg) continue;
    const l1 = lum(fg), l2 = lum(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const size = parseFloat(cs.fontSize);
    const bold = parseInt(cs.fontWeight, 10) >= 700 || cs.fontWeight === 'bold';
    const grande = size >= 18 || (size >= 14 && bold);
    const umbral = grande ? 3 : 4.5;
    if (ratio < umbral - 0.02) {
      const par = el.parentElement;
      fallos.push({ t: texto.slice(0, 20), r: ratio.toFixed(2), u: umbral, el: el.tagName + (el.className ? '.' + String(el.className).split(' ').join('.') : ''), bg: (bg && bg.css) || '', fg: cs.color, par: par ? par.tagName + (par.className ? '.' + String(par.className).split(' ').join('.') : '') : '' });
      if (fallos.length >= 6) break;
    }
  }
  return fallos;
}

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
    .filter((el) => el.namespaceURI !== 'http://www.w3.org/2000/svg' && el.type !== 'hidden' && !el.closest('.sr-only') && !el.classList.contains('skip-link') && visible(el))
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
    const { contexto, pagina, errores } = await entrar(browser, EMAIL_ADMIN, ancho, 'test-results/sesion.json');
    for (const ruta of RUTAS) {
      errores.length = 0;
      await pagina.evaluate((r) => { location.hash = r; }, ruta);
      // `loadPage` marca la página con aria-busy hasta que su render termina.
      // Se espera ese fin (máx. 45 s) para no medir el esqueleto ni arrastrar a
      // la ruta siguiente un error que aún estaba en vuelo desde esta.
      await pagina.waitForFunction((r) => {
        const el = document.getElementById('page-' + r);
        return !!(el && el.classList.contains('active') && !el.hasAttribute('aria-busy'));
      }, ruta, { timeout: 45000 }).catch(() => {});
      await pagina.waitForTimeout(1000);
      const m = await pagina.evaluate(medir, { minToque: MIN_TOQUE, minTexto: MIN_TEXTO }).catch(() => null);
      // Contraste WCAG AA en claro y oscuro.
      const contrasteFallos = [];
      for (const tema of ['light', 'dark']) {
        // El cambio de tema lleva transición de color: se espera a que termine
        // antes de medir o el contraste sale con el color del tema anterior.
        await pagina.evaluate((t) => {
          document.documentElement.setAttribute('data-theme', t);
          document.documentElement.style.colorScheme = t;
        }, tema);
        await pagina.waitForTimeout(500);
        const cf = await pagina.evaluate(medirContraste, tema).catch(() => []);
        if (Array.isArray(cf) && cf.length) contrasteFallos.push({ tema, items: cf });
      }

      await pagina.evaluate(() => { document.documentElement.setAttribute('data-theme', 'light'); document.documentElement.style.colorScheme = 'light'; }).catch(() => {});
      const detalle = [];
      if (!m) detalle.push('sin contenido');
      if (m && m.overflow > 1) detalle.push(`desborde ${m.overflow}px`);
      if (m && m.texto.length) detalle.push('texto <' + MIN_TEXTO + 'px: ' + m.texto.slice(0, 3).map((x) => x.px + 'px «' + x.t + '»').join(', '));
      if (m && m.controles.length) detalle.push('controles <' + MIN_TOQUE + 'px: ' + m.controles.slice(0, 3).map((x) => x.s + ' ' + x.w + '×' + x.h).join(', '));
      if (errores.length) detalle.push('consola: ' + errores.slice(0, 2).join(' | '));
      if (contrasteFallos.length) detalle.push('contraste AA: ' + contrasteFallos.map(c => c.tema + ' ' + c.items.slice(0, 2).map(x => x.r + ' ' + x.t + '(' + x.el + ' par=' + x.par + ' fg=' + x.fg + ' bg=' + x.bg + ')').join(', ')).join(' | '));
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
