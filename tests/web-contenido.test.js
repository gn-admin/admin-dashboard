/**
 * Web Contenido: menú principal con Publicaciones y Consultas web, dashboard
 * general y permisos. Los datos de las pruebas son ficticios.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

global.Icons = require('../src/js/icons.js');
const Dashboard = require('../src/js/dashboard.js');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const leer = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');
const HTML_INDEX = leer('src/index.html').replace(/<script\b[\s\S]*?<\/script>/gi, '');
const APP_JS = leer('src/js/app.js');

function dash(rol, extra = {}) {
  const d = Object.create(Dashboard);
  d._currentUser = () => ({ role: rol });
  d.injectIcons = () => {};
  d._consultasWebError = '';
  d.consultasWebError = '';
  d._consultasWebCargando = null;
  d._consultasWebUltimoIntento = 0;
  d.webDashResumen = { totales: { publicados: 12, borradores: 3, incompletas: 2, retirados: 1 } };
  d.webDashCargando = false;
  d.webDashError = '';
  d._webDashSeq = 0;
  d.consultasWeb = [{
    id: 'm1',
    nombre: 'Ana <b>Prueba</b>',
    animal: 'Luna & <script>alert(1)</script>',
    email: 'ana@example.test',
    telefono: '+34600000000',
    mensaje: 'Hola <img src=x onerror=alert(1)>',
    fecha: '2026-12-18T10:00:00.000Z'
  }];
  return Object.assign(d, extra);
}

describe('Web Contenido · menú y rutas', () => {
  it('convierte Web Contenido en grupo con Publicaciones y Consultas web', () => {
    const html = leer('src/index.html');
    const iWeb = html.indexOf('data-group="web"');
    const iOtras = html.indexOf('data-section="otras-funciones"');
    assert.ok(iWeb !== -1 && iOtras !== -1 && iWeb < iOtras, 'el grupo Web Contenido debe ir antes de Otras funciones');
    const bloque = html.slice(iWeb, iOtras);
    assert.match(bloque, /data-page="web"[^>]*data-tooltip="Web Contenido"[^>]*href="#web"/);
    assert.match(bloque, /data-page="web-publicaciones"[^>]*href="#web-publicaciones"/);
    assert.match(bloque, /data-page="web-consultas"[^>]*href="#web-consultas"/);
    assert.match(bloque, /data-group-toggle="web"[^>]*aria-controls="sidebar-group-web"/);
    assert.match(bloque, /id="sidebar-group-web"/);
    assert.match(bloque, /sidebar-link-text">Web Contenido</);
    assert.match(bloque, /sidebar-link-text">Publicaciones</);
    assert.match(bloque, /sidebar-link-text">Consultas web</);

    ['web', 'web-publicaciones', 'web-consultas'].forEach((p) =>
      assert.match(html, new RegExp(`<div id="page-${p}" class="page"></div>`))
    );
  });

  it('en móvil («Más») solo aparece Web Contenido, sin subpantallas', () => {
    const html = leer('src/index.html');
    const popup = html.slice(html.indexOf('id="mas-menu-popup"'), html.indexOf('id="tutorial-modal"'));
    assert.match(popup, /data-page="web" href="#web">\s*<span class="mas-menu-icon" id="mas-icon-web"><\/span>Web Contenido/);
    assert.doesNotMatch(popup, /web-publicaciones|web-consultas/);
  });

  it('mapea títulos y refresco de las nuevas rutas', () => {
    const app = leer('src/js/app.js');
    assert.match(app, /web: 'Web Contenido'/);
    assert.match(app, /'web-publicaciones': 'Publicaciones'/);
    assert.match(app, /'web-consultas': 'Consultas web'/);
    assert.match(app, /const GRUPOS_MAS = \[[^\]]*'web'/);
    assert.match(app, /return GRUPOS_MAS\.find\(g => s\.startsWith\(g\)\) \|\| s/);
    const gestor = Dashboard._vistaRefresco('web-publicaciones');
    assert.deepEqual(gestor.versions, ['contenido']);
    assert.deepEqual(gestor.keys, []);
    const home = Dashboard._vistaRefresco('web');
    assert.deepEqual(home.versions, ['contenido']);
    assert.equal(typeof home.render, 'function');
    assert.equal(Dashboard._vistaRefresco('web-consultas'), null);
  });

  it('navega entre Web Contenido, Publicaciones y Consultas respetando el menú activo', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, bypassCSP: true });
      const page = await context.newPage();
      const errores = [];
      page.on('pageerror', (err) => errores.push(err));
      await page.setContent(HTML_INDEX, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => {
        window.Auth = { currentUser: { uid: 'nav-test' }, init: () => {} };
        window.Dashboard = {
          _profileResolved: true,
          puedeAccederPagina: () => true,
          loadPage: (id) => { window.__paginaCargada = id; }
        };
      });
      await page.addScriptTag({ content: APP_JS + '\nwindow.App = App;' });
      await page.evaluate(() => {
        App.setupEventListeners();
        window.addEventListener('hashchange', () => App.onHashChange());
      });
      const esperar = (id) => page.waitForFunction((p) => {
        const el = document.getElementById('page-' + p);
        return location.hash === '#' + p && !!el && el.classList.contains('active');
      }, id);

      await page.evaluate(() => { location.hash = 'web'; });
      await esperar('web');
      assert.equal(await page.evaluate(() => document.getElementById('page-title').textContent), 'Web Contenido');
      assert.equal(await page.evaluate(() => window.__paginaCargada), 'web');
      assert.equal(await page.evaluate(() => document.querySelector('.mas-menu-item.active')?.dataset.page), 'web');
      assert.equal(await page.evaluate(() => document.querySelector('.sidebar-link.active')?.dataset.page), 'web');
      assert.equal(await page.evaluate(() => document.querySelector('.sidebar-group[data-group="web"]')?.classList.contains('is-active')), true);

      const menu = await page.evaluate(() => {
        const popup = document.getElementById('mas-menu-popup');
        const items = [...popup.querySelectorAll('.mas-menu-item[data-page]')].map((i) => i.dataset.page);
        return { items, texto: popup.querySelector('[data-page="web"]')?.textContent.trim() };
      });
      assert.equal(menu.items.filter((p) => p.startsWith('web')).length, 1);
      assert.equal(menu.items.includes('web-publicaciones'), false);
      assert.equal(menu.items.includes('web-consultas'), false);
      assert.equal(menu.texto, 'Web Contenido');

      await page.evaluate(() => { location.hash = 'web-publicaciones'; });
      await esperar('web-publicaciones');
      assert.equal(await page.evaluate(() => document.getElementById('page-title').textContent), 'Publicaciones');
      assert.equal(await page.evaluate(() => window.__paginaCargada), 'web-publicaciones');
      assert.equal(await page.evaluate(() => document.querySelector('.sidebar-link.active')?.dataset.page), 'web-publicaciones');
      assert.equal(await page.evaluate(() => document.querySelector('.mas-menu-item.active')?.dataset.page), 'web');
      assert.equal(await page.evaluate(() => {
        const g = document.querySelector('.sidebar-group[data-group="web"]');
        return !!g && g.classList.contains('is-active') && !g.classList.contains('collapsed');
      }), true);

      await page.evaluate(() => { location.hash = 'web-consultas'; });
      await esperar('web-consultas');
      assert.equal(await page.evaluate(() => document.getElementById('page-title').textContent), 'Consultas web');
      assert.equal(await page.evaluate(() => window.__paginaCargada), 'web-consultas');
      assert.equal(await page.evaluate(() => document.querySelector('.sidebar-link.active')?.dataset.page), 'web-consultas');
      assert.equal(await page.evaluate(() => document.querySelector('.mas-menu-item.active')?.dataset.page), 'web');
      assert.equal(errores.length, 0, errores.map((e) => e.message).join('\n'));
    } finally {
      await browser.close();
    }
  });
});

describe('Web Contenido · permisos', () => {
  const puede = (rol, pagina) => {
    const d = Object.create(Dashboard);
    d._currentUser = () => ({ role: rol });
    return d.puedeAccederPagina(pagina);
  };

  it('admin y coordinación acceden al dashboard, Publicaciones y Consultas', () => {
    ['admin', 'coordinador'].forEach((rol) => {
      ['web', 'web-publicaciones', 'web-consultas'].forEach((p) =>
        assert.equal(puede(rol, p), true, `${rol} debe acceder a ${p}`)
      );
    });
  });

  it('voluntariado accede a Web Contenido y Publicaciones, pero no a Consultas', () => {
    assert.equal(puede('voluntario', 'web'), true);
    assert.equal(puede('voluntario', 'web-publicaciones'), true);
    assert.equal(puede('voluntario', 'web-consultas'), false);
  });

  it('tesorería, consulta y sin acceso no entran en Web Contenido', () => {
    ['tesoreria', 'consulta', 'sin_acceso'].forEach((rol) => {
      ['web', 'web-publicaciones', 'web-consultas'].forEach((p) =>
        assert.equal(puede(rol, p), false, `${rol} no debe acceder a ${p}`)
      );
    });
  });
});

describe('Web Contenido · dashboard general', () => {
  it('muestra las cifras de publicaciones, consultas y accesos directos a admin', () => {
    const html = dash('admin')._webDashboardHtml();
    assert.match(html, /Resumen de publicaciones y consultas/);
    assert.match(html, /webc-kpi-value">12</);
    assert.match(html, /webc-kpi-value">3</);
    assert.match(html, /webc-kpi-value">2</);
    assert.match(html, /webc-kpi-value">1</);
    assert.match(html, /Consultas sin leer/);
    assert.match(html, /data-web-access="web-publicaciones"/);
    assert.match(html, /data-web-access="web-consultas"/);
    assert.match(html, /href="#web-publicaciones"/);
    assert.match(html, /href="#web-consultas"/);
    assert.match(html, /Consultas web recientes/);
    assert.match(html, /Ana &lt;b&gt;Prueba&lt;\/b&gt;/);
    assert.match(html, /Animal: Luna &amp; &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>alert\(1\)|<img src=x/);
  });

  it('un voluntario solo ve publicaciones, sin tarjetas ni accesos a Consultas', () => {
    const html = dash('voluntario')._webDashboardHtml();
    assert.match(html, /data-web-access="web-publicaciones"/);
    assert.match(html, /Publicados/);
    assert.doesNotMatch(html, /web-consultas|Consultas sin leer|Consultas web recientes|data-web-access="web-consultas"/);
  });

  it('muestra carga y error con reintento sin romper la pantalla', () => {
    const cargando = dash('admin', { webDashResumen: null, webDashCargando: true, webDashError: '', consultasWeb: [], _consultasWebCargando: {} })._webDashboardHtml();
    assert.match(cargando, /webc-kpi-value">…</);
    assert.match(cargando, /aria-busy="true"/);
    const error = dash('admin', { webDashResumen: null, webDashCargando: false, webDashError: 'Fallo de red de prueba' })._webDashboardHtml();
    assert.match(error, /No se pudo cargar el resumen/);
    assert.match(error, /Fallo de red de prueba/);
    assert.match(error, /data-action="loadPage" data-arg0="web"/);
    assert.match(error, /Reintentar/);
  });

  it('renderWebDashboard pide el resumen y pinta las cifras', async () => {
    const prevApi = global.API;
    global.API = {
      getWebResumen: async () => ({ data: { totales: { publicados: 7, borradores: 4, incompletas: 1, retirados: 0 } } })
    };
    try {
      const d = dash('admin', {
        webDashResumen: null,
        consultasWeb: [],
        _ensureConsultasWeb: () => Promise.resolve([])
      });
      const el = { innerHTML: '' };
      const ok = await d.renderWebDashboard(el);
      assert.equal(ok, true);
      assert.match(el.innerHTML, /webc-kpi-value">7</);
      assert.match(el.innerHTML, /webc-kpi-value">4</);
      assert.match(el.innerHTML, /data-web-access="web-publicaciones"/);
    } finally {
      if (prevApi === undefined) delete global.API;
      else global.API = prevApi;
    }
  });
});

describe('Web Contenido · pantalla Consultas web', () => {
  it('lista consultas con contacto, mensaje escapado y enlace a Gmail', () => {
    const html = dash('admin')._consultasWebHtml();
    assert.match(html, /Consultas web/);
    assert.match(html, /1<\/b>\s*sin leer/);
    assert.match(html, /Ana &lt;b&gt;Prueba&lt;\/b&gt;/);
    assert.match(html, /mailto:ana@example\.test/);
    assert.match(html, /tel:\+34600000000/);
    assert.match(html, /Hola &lt;img src=x onerror=alert\(1\)&gt;/);
    assert.match(html, /href="https:\/\/mail\.google\.com\/mail\/\?authuser=nebakadopciones@gmail\.com#all\/m1"/);
    assert.match(html, /Abrir en Gmail/);
    assert.match(html, /data-action="recargarConsultasWeb"/);
    assert.match(html, /href="#web"/);
    assert.doesNotMatch(html, /<script>|<img src=x/);
  });

  it('muestra vacío, carga y error con reintento', () => {
    const vacio = dash('admin', { consultasWeb: [], consultasWebError: '' })._consultasWebHtml();
    assert.match(vacio, /Todo al día/);
    assert.match(vacio, /0<\/b>\s*sin leer/);
    const cargando = dash('admin', { consultasWeb: [], _consultasWebCargando: {} })._consultasWebHtml();
    assert.match(cargando, /Cargando consultas web/);
    assert.match(cargando, /disabled aria-busy="true"/);
    const error = dash('admin', { consultasWeb: [], consultasWebError: 'Gmail no disponible (prueba)' })._consultasWebHtml();
    assert.match(error, /No se pudieron cargar las consultas web/);
    assert.match(error, /Gmail no disponible \(prueba\)/);
    assert.match(error, /data-action="recargarConsultasWeb"/);
  });

  it('un rol sin permiso recibe la pantalla de sin permisos', async () => {
    const d = dash('voluntario');
    d._sinPermisoPage = (el) => { el.innerHTML = 'SIN PERMISO'; };
    let iconos = 0;
    d.injectIcons = () => { iconos++; };
    const el = { innerHTML: '' };
    const ok = await d.renderConsultasWeb(el);
    assert.equal(ok, false);
    assert.equal(el.innerHTML, 'SIN PERMISO');
    assert.equal(iconos, 1);
  });
});
