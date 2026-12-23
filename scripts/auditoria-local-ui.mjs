#!/usr/bin/env node
/**
 * Arnés local de UI/UX (sin backend real ni credenciales).
 *
 *   npm run auditar:local
 *
 * Sirve `src/` en 127.0.0.1, simula Firebase y la API de Apps Script en el
 * mismo origen y recorre todas las rutas del panel en escritorio, tablet y
 * móvil. Comprueba desbordes, textos < 11 px, controles < 24×24 px, errores de
 * consola, peticiones externas reales y la navegación de los 5 roles.
 *
 * No usa `PROD_URL` ni datos reales: todo se queda en el origen local propio.
 */
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(RAIZ, 'src');
const MIN_TOQUE = 24; // WCAG 2.2 (2.5.8)
const MIN_TEXTO = 11; // Escala tipográfica del panel
const ANCHOS = [
  { nombre: 'escritorio', width: 1440, height: 900 },
  { nombre: 'tablet', width: 820, height: 1180 },
  { nombre: 'movil', width: 390, height: 844 }
];
const ROLES = [
  { rol: 'superadmin', uid: 'local-super', email: 'superadmin@local.test', name: 'Superadmin Local' },
  { rol: 'admin', uid: 'local-admin', email: 'admin@local.test', name: 'Admin Local' },
  { rol: 'coordinador', uid: 'local-coord', email: 'coordinador@local.test', name: 'Coordinación Local' },
  { rol: 'voluntario', uid: 'local-vol', email: 'voluntario@local.test', name: 'Voluntariado Local' },
  { rol: 'tesoreria', uid: 'local-tes', email: 'tesoreria@local.test', name: 'Tesorería Local' },
  { rol: 'consulta', uid: 'local-con', email: 'consulta@local.test', name: 'Consulta Local' }
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

const fallos = [];
const fallo = (msg) => { fallos.push(msg); console.log('  ✗ ' + msg); };
const ok = (msg) => console.log('  ✓ ' + msg);

function configLocal() {
  return `const CONFIG = {
  apiUrl: '/api',
  firebase: { apiKey: 'local', authDomain: 'local.test', projectId: 'local', storageBucket: 'local', messagingSenderId: '0', appId: 'local' },
  app: { name: 'GN-Encuestas', version: 'local', pdfDefaultTitle: 'Reporte' },
  contacto: { telefono: '', email: 'local@local.test' },
  recaptchaSiteKey: '',
  pushVapidKey: '',
  asociacion: { nombre: 'Asociación Local', cif: '', domicilio: '', registro: '', web: 'https://local.test' },
  publicWebBaseUrl: 'http://127.0.0.1/'
};
if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
`;
}

function respuestaApi(endpoint, params, role) {
  const usuario = ROLES.find(r => r.rol === role) || ROLES[0];
  const perfil = { uid: usuario.uid, email: usuario.email, role: usuario.rol, name: usuario.name };
  const lista = () => ({ status: 'success', data: [] });
  switch (endpoint) {
    case 'inicio': {
      const keys = String(params.get('keys') || '').split(',').map(s => s.trim()).filter(Boolean);
      const data = {};
      keys.forEach(k => { data[k] = []; });
      const extrasPedidos = String(params.get('extras') || '').split(',').map(s => s.trim()).filter(Boolean);
      const extras = {};
      if (extrasPedidos.includes('estados') || !extrasPedidos.length) extras.estados = {};
      if (extrasPedidos.includes('notas') || !extrasPedidos.length) extras.notas = {};
      return Object.assign({ status: 'success', data, extras }, perfil);
    }
    case 'user-profile':
      return Object.assign({ status: 'success' }, perfil);
    case 'listas': {
      const data = {};
      String(params.get('keys') || '').split(',').map(s => s.trim()).filter(Boolean).forEach(k => { data[k] = []; });
      return { status: 'success', data };
    }
    case 'sync':
      return { status: 'success', data: [], version: 'local-v1', unchanged: true };
    case 'estados':
    case 'notas':
      return { status: 'success', data: {} };
    case 'encuestas-datos':
      return { status: 'success', surveys: [], responses: {}, total: 0, desde: '2026-01-01' };
    case 'surveys':
      return { status: 'success', data: [] };
    case 'responses':
      return { status: 'success', data: [], total: 0, survey: { id: String(params.get('id') || ''), name: 'Encuesta local' } };
    case 'web-resumen':
      return {
        status: 'success',
        data: {
          totales: { publicados: 0, borradores: 0, privados: 0, retirados: 0, incompletas: 0 },
          salud: {
            huerfanas: { total: 0, items: [] },
            slugs_duplicados: { total: 0, items: [] },
            sin_portada: { total: 0, items: [] },
            borradores_antiguos: { total: 0, items: [] }
          },
          generado_en: '2026-12-16 09:00:00'
        }
      };
    case 'web-animales':
      return { status: 'success', data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 }, filtro_con_publicacion: '1' };
    case 'web-eventos':
    case 'web-grupos':
      return lista();
    case 'web-deploy-estado':
      return { status: 'success', data: { estado: 'idle', en_curso: false } };
    case 'email-status':
      return { status: 'success', data: { modo_pruebas: false } };
    case 'push-estado':
      return {
        status: 'success',
        data: {
          generado_en: '2026-12-16 09:00:00',
          disponible: true,
          log_disponible: true,
          limite: 20,
          resumen: {
            total_tokens: 2, tokens_activos: 1, tokens_inactivos: 1, roles_activos: 1,
            envios_registrados: 1, envios_con_error: 0, ultimo_envio: '2026-12-16 08:59:00',
            ultima_actualizacion: '2026-12-16 08:50:00', duracion_media_ms: 1500
          },
          tokens_por_rol: [
            { rol: 'admin', activos: 1, inactivos: 0, total: 1, ultima_actualizacion: '2026-12-16 08:50:00' },
            { rol: 'voluntario', activos: 0, inactivos: 1, total: 1, ultima_actualizacion: '2026-12-15 10:00:00' }
          ],
          dispositivos_activos: [{ rol: 'admin', email: 'admin@local.test', actualizado: '2026-12-16 08:50:00' }],
          envios: [{
            fecha: '2026-12-16 08:59:00', tag: 'gn-aviso-local', titulo: 'Aviso local', roles: 'admin',
            total: 1, enviados: 1, errores: 0, eliminados: 0, limpiados: 0, pendientes: 0,
            duracion_ms: 1500, error: ''
          }]
        }
      };
    case 'papelera':
      return { status: 'success', data: [{ hoja: 'animales', tipo: 'Animal', id: 'zz-test-1', etiqueta: 'ZZ TEST Local', eliminado_en: '2026-12-16 09:00:00', eliminado_por: usuario.email }] };
    case 'backups':
      return { status: 'success', data: [] };
    case 'usuarios-roles':
      if (role !== 'admin' && role !== 'superadmin') return { status: 'error', error: 'Solo administración puede consultar este recurso', code: 403 };
      return {
        status: 'success',
        data: {
          usuarios: ROLES.map(r => ({ email: r.email, nombre: r.name, rol: r.rol, activo: true, origen: 'base', base: null })),
          roles: ['superadmin', 'admin', 'coordinador', 'voluntario', 'tesoreria', 'consulta']
        }
      };
    case 'roles-permisos': {
      if (role !== 'admin' && role !== 'superadmin') return { status: 'error', error: 'Solo administración puede consultar este recurso', code: 403 };
      const modulos = [
        { id: 'dashboard', nombre: 'Inicio' }, { id: 'encuestas', nombre: 'Encuestas' }, { id: 'animales', nombre: 'Animales' },
        { id: 'acogidas', nombre: 'Acogidas y familias' }, { id: 'adopciones', nombre: 'Adopciones y contratos' },
        { id: 'socios', nombre: 'Socios' }, { id: 'donaciones', nombre: 'Donaciones y gastos' }, { id: 'web', nombre: 'Web Contenido' },
        { id: 'recordatorios', nombre: 'Recordatorios' }, { id: 'usuarios', nombre: 'Usuarios y roles' }
      ];
      const todos = () => Object.fromEntries(modulos.map(m => [m.id, { ver: true, crear: true, editar: true, eliminar: true }]));
      const parcial = (ver, escribir) => Object.fromEntries(modulos.map(m => [m.id, {
        ver: ver.includes(m.id),
        crear: escribir.includes(m.id),
        editar: escribir.includes(m.id),
        eliminar: escribir.includes(m.id)
      }]));
      return {
        status: 'success',
        data: {
          rev: 1,
          acciones: ['ver', 'crear', 'editar', 'eliminar'],
          modulos,
          roles: [
            { id: 'superadmin', nombre: 'Superadmin', base: 'superadmin', protegido: true, guardado: false, modulos: todos() },
            { id: 'admin', nombre: 'Administración', base: 'admin', protegido: true, guardado: false, modulos: todos() },
            { id: 'coordinador', nombre: 'Coordinación', base: 'coordinador', protegido: false, guardado: true, modulos: parcial(['dashboard', 'encuestas', 'animales', 'acogidas', 'adopciones', 'socios', 'web', 'recordatorios'], ['encuestas', 'animales', 'acogidas', 'adopciones']) },
            { id: 'voluntario', nombre: 'Voluntariado', base: 'voluntario', protegido: false, guardado: false, modulos: parcial(['dashboard', 'encuestas', 'animales', 'acogidas', 'adopciones', 'web'], ['encuestas', 'animales', 'adopciones']) },
            { id: 'tesoreria', nombre: 'Tesorería', base: 'tesoreria', protegido: false, guardado: false, modulos: parcial(['dashboard', 'animales', 'donaciones'], ['donaciones']) },
            { id: 'consulta', nombre: 'Consulta', base: 'consulta', protegido: false, guardado: false, modulos: parcial(['dashboard', 'animales'], []) },
            { id: 'educador', nombre: 'Educador/a', base: 'voluntario', protegido: false, guardado: true, modulos: parcial(['dashboard', 'encuestas', 'animales'], ['animales']) }
          ]
        }
      };
    }
    case 'auditoria':
      if (role !== 'admin' && role !== 'superadmin') return { status: 'error', error: 'Solo administración puede consultar este recurso', code: 403 };
      return {
        status: 'success',
        data: [
          { id: 'zz-aud-1', fecha: '2026-12-16T09:00:00.000Z', usuario: 'admin@local.test', uid: 'local-admin', accion: 'cambio', entidad: 'Animales', registro_id: 'zz-test-1', detalle: '{"campos":{"nombre":{"antes":"ZZ TEST A","despues":"ZZ TEST B"}}}' },
          { id: 'zz-aud-2', fecha: '2026-12-15T18:30:00.000Z', usuario: 'coordinador@local.test', uid: 'local-coord', accion: 'delete', entidad: 'delete-animal', registro_id: 'zz-test-2', detalle: '' }
        ]
      };
    default:
      return lista();
  }
}

async function iniciarServidor() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname === '/api') {
        const endpoint = String(url.searchParams.get('endpoint') || '');
        const token = String(url.searchParams.get('token') || '');
        const role = token.startsWith('mock-token-') ? token.slice('mock-token-'.length) : 'admin';
        const body = endpoint ? respuestaApi(endpoint, url.searchParams, role) : { status: 'error', error: 'Falta endpoint' };
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(body));
        return;
      }
      let rel = decodeURIComponent(url.pathname);
      if (rel === '/') rel = '/index.html';
      const file = path.resolve(SRC, '.' + rel);
      if (!file.startsWith(SRC + path.sep) && file !== SRC) {
        res.writeHead(403); res.end('Forbidden'); return;
      }
      let contenido;
      if (rel === '/js/config.js') contenido = configLocal();
      else contenido = await readFile(file);
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store'
      });
      res.end(contenido);
    } catch (e) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('No encontrado');
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  return { server, port, base: `http://127.0.0.1:${port}/` };
}

function firebaseStub(rol) {
  const usuario = ROLES.find(r => r.rol === rol) || ROLES[0];
  return `(() => {
    const perfil = ${JSON.stringify({ uid: usuario.uid, email: usuario.email, displayName: usuario.name, rol: usuario.rol })};
    const fbUser = {
      uid: perfil.uid,
      email: perfil.email,
      displayName: perfil.displayName,
      getIdToken: async () => 'mock-token-' + perfil.rol
    };
    const authObj = {
      currentUser: fbUser,
      onAuthStateChanged(cb) {
        setTimeout(() => cb(fbUser), 0);
        return () => {};
      },
      signInWithEmailAndPassword: async () => ({ user: fbUser }),
      signOut: async () => { authObj.currentUser = null; }
    };
    window.firebase = {
      apps: [],
      initializeApp() { this.apps.push({}); return this.apps[0]; },
      auth() { return authObj; },
      messaging() { return { onMessage() {}, getToken: async () => 'local-token', deleteToken: async () => {} }; }
    };
  })();`;
}

async function nuevaPagina(browser, base, rol, viewport) {
  const contexto = await browser.newContext({
    viewport,
    locale: 'es-ES',
    serviceWorkers: 'block',
    ...(viewport ? {} : {})
  });
  const externas = [];
  await contexto.addInitScript(firebaseStub(rol));
  await contexto.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return route.continue();
    // La hoja de fuentes externas del HTML se sustituye por una respuesta
    // local vacía: así no sale ninguna petición real a Internet.
    if (u.hostname === 'fonts.googleapis.com' && u.pathname.includes('css')) {
      return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    }
    if (u.hostname === 'fonts.gstatic.com') {
      return route.fulfill({ status: 204, body: '' });
    }
    externas.push(route.request().url());
    return route.abort();
  });
  const pagina = await contexto.newPage();
  const errores = [];
  pagina.on('pageerror', (e) => errores.push(String((e && e.message) || e).slice(0, 160)));
  pagina.on('console', (m) => {
    if (m.type() === 'error') errores.push(m.text().slice(0, 160));
  });
  await pagina.goto(base + '#dashboard', { waitUntil: 'domcontentloaded' });
  await pagina.waitForSelector('#dashboard-view.active', { timeout: 20000 });
  await pagina.waitForFunction(
    () => typeof Dashboard !== 'undefined' && Dashboard._profileResolved === true,
    null, { timeout: 20000 }
  );
  return { contexto, pagina, errores, externas };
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
    texto,
    controles,
    hash: location.hash
  };
}

async function esperarRuta(pagina, ruta) {
  await pagina.evaluate((r) => { location.hash = r; }, ruta);
  await pagina.waitForFunction((r) => {
    const el = document.getElementById('page-' + r);
    return !!(el && el.classList.contains('active') && !el.hasAttribute('aria-busy') && el.innerHTML.trim());
  }, ruta, { timeout: 10000 }).catch(() => {});
  await pagina.waitForTimeout(180);
  // La entrada de página dura 250 ms (fadeIn): a mitad de animación axe lee
  // colores mezclados con la opacidad y marca contrastes falsos. Se termina
  // la animación antes de medir.
  await pagina.evaluate(() => {
    document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) {} });
  }).catch(() => {});
}

async function probarRoles(browser, base) {
  console.log('\nRoles');
  for (const u of ROLES) {
    const { contexto, pagina, errores, externas } = await nuevaPagina(browser, base, u.rol, { width: 1440, height: 900 });
    try {
      const datos = await pagina.evaluate(() => {
        // Los hubs «Herramientas» y «Otras funciones» quedan ocultos en la barra
        // lateral de escritorio (sus accesos se listan directamente); en móvil
        // siguen en «Más».
        const nav = [...document.querySelectorAll('.sidebar-link[data-page]')]
          .map(a => a.dataset.page).filter(p => p !== 'redes' && p !== 'herramientas' && p !== 'otras-funciones');
        const visible = (p) => {
          const a = document.querySelector(`.sidebar-link[data-page="${p}"]`);
          if (!a) return false;
          // Los hijos de un grupo plegado conservan su display: el permiso se
          // aplica con display:none y aria-hidden en el propio enlace.
          return getComputedStyle(a).display !== 'none' && a.getAttribute('aria-hidden') !== 'true';
        };
        const visibles = nav.filter(visible).sort();
        const esperadas = nav.filter(p => Dashboard.puedeAccederPagina(p)).sort();
        return {
          rol: Dashboard._rolActual(),
          visibles,
          esperadas,
          puedePush: Dashboard.puedeAccederPagina('push')
        };
      });
      const problemas = [];
      if (datos.rol !== u.rol) problemas.push(`rol real «${datos.rol}»`);
      if (JSON.stringify(datos.visibles) !== JSON.stringify(datos.esperadas)) {
        problemas.push(`menú visible [${datos.visibles.join(',')}] != esperado [${datos.esperadas.join(',')}]`);
      }
      const esAdmin = u.rol === 'admin' || u.rol === 'superadmin';
      if (esAdmin && !datos.puedePush) problemas.push(`${u.rol} no puede abrir #push`);
      if (!esAdmin && datos.puedePush) problemas.push('rol no admin puede abrir #push');
      if (!esAdmin) {
        await pagina.evaluate(() => { location.hash = 'push'; });
        await pagina.waitForTimeout(500);
        const h = await pagina.evaluate(() => location.hash);
        if (h === '#push') problemas.push('rol no admin permanece en #push');
      }
      if (errores.length) problemas.push('consola: ' + errores.slice(0, 2).join(' | '));
      if (externas.length) problemas.push('peticiones externas: ' + externas.slice(0, 2).join(' | '));
      problemas.length
        ? fallo(`${u.rol} · ${problemas.join('; ')}`)
        : ok(`${u.rol} · menú correcto (${datos.visibles.length} accesos)`);
    } finally {
      await contexto.close();
    }
  }
}

async function auditarRutas(browser, base, rutas) {
  console.log('\nAuditoría local');
  for (const ancho of ANCHOS) {
    const { contexto, pagina, errores, externas } = await nuevaPagina(browser, base, 'admin', ancho);
    try {
      for (const ruta of rutas) {
        errores.length = 0;
        externas.length = 0;
        await esperarRuta(pagina, ruta);
        let axeIds = [];
        try {
          const axe = await new AxeBuilder({ page: pagina })
            .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
            .analyze();
          axeIds = (axe.violations || [])
            .filter((v) => v.impact === 'critical' || v.impact === 'serious')
            .map((v) => v.id + (v.nodes && v.nodes[0] && v.nodes[0].target ? ' ' + v.nodes[0].target.join(' ') : ''));
        } catch (eAxe) { /* axe no disponible */ }
        const m = await pagina.evaluate(medir, { minToque: MIN_TOQUE, minTexto: MIN_TEXTO }).catch(() => null);
        const detalle = [];
        if (!m) detalle.push('sin contenido');
        if (m && m.overflow > 1) detalle.push(`desborde ${m.overflow}px`);
        if (m && m.texto.length) detalle.push('texto <' + MIN_TEXTO + 'px: ' + m.texto.slice(0, 3).map((x) => x.px + 'px «' + x.t + '»').join(', '));
        if (m && m.controles.length) detalle.push('controles <' + MIN_TOQUE + 'px: ' + m.controles.slice(0, 3).map((x) => x.s + ' ' + x.w + '×' + x.h).join(', '));
        if (errores.length) detalle.push('consola: ' + errores.slice(0, 2).join(' | '));
        if (externas.length) detalle.push('peticiones externas: ' + externas.slice(0, 2).join(' | '));
        if (axeIds.length) detalle.push('axe: ' + axeIds.slice(0, 3).join(', '));
        detalle.length ? fallo(`${ancho.nombre} ${ruta} · ${detalle.join('; ')}`) : ok(`${ancho.nombre} ${ruta}`);
      }
    } finally {
      await contexto.close();
    }
  }
}

async function main() {
  const html = await readFile(path.join(SRC, 'index.html'), 'utf8');
  const rutas = [...html.matchAll(/<div\s+id="page-([a-z0-9-]+)"\s+class="page"/gi)].map(m => m[1]);
  if (!rutas.length) {
    console.error('No se encontraron rutas en src/index.html.');
    process.exit(1);
  }
  const { server, base } = await iniciarServidor();
  console.log(`Origen local: ${base} · ${rutas.length} rutas · ${ANCHOS.length} anchos · ${ROLES.length} roles`);
  const browser = await chromium.launch();
  const inicio = Date.now();
  try {
    await probarRoles(browser, base);
    await auditarRutas(browser, base, rutas);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  const resumen = {
    fecha: new Date().toISOString(),
    origen: base,
    rutas: rutas.length,
    anchos: ANCHOS.length,
    vistas: rutas.length * ANCHOS.length,
    roles: ROLES.length,
    fallos: fallos.length,
    detalle: fallos,
    duracion_ms: Date.now() - inicio
  };
  try {
    await mkdir(path.join(RAIZ, 'test-results'), { recursive: true });
    await writeFile(path.join(RAIZ, 'test-results', 'auditoria-local.json'), JSON.stringify(resumen, null, 2));
  } catch (e) {}
  console.log(`\n${resumen.vistas} vistas · ${resumen.roles} roles · ${resumen.fallos} avisos · ${(resumen.duracion_ms / 1000).toFixed(1)} s`);
  if (fallos.length) {
    console.error(`${fallos.length} aviso(s) con problemas.`);
    process.exit(1);
  }
  console.log('Todo en orden (0 avisos, sin peticiones externas reales).');
}

main().catch((err) => {
  console.error('Error en la auditoría local:', err);
  process.exit(1);
});
