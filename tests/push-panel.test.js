/**
 * Pantalla admin de salud push (`#push`).
 * Comprueba ruta, caché, permiso solo admin y render sin tokens.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const leer = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');
const Icons = require(path.join(RAIZ, 'src/js/icons.js'));
const Dashboard = require(path.join(RAIZ, 'src/js/dashboard.js'));
const mod = require(path.join(RAIZ, 'src/js/dashboard-push.js'));

function dashboardFake(extra = {}) {
  const base = {
    _esc(v) {
      return String(v == null ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },
    _screenHead(o) { return `<section class="screen-head"><h2>${this._esc(o.title)}</h2><p>${this._esc(o.sub)}</p></section>`; },
    _screenPill(v, e) { return `<span class="screen-pill"><b>${this._esc(v)}</b> ${this._esc(e)}</span>`; },
    _cabeceraConBloques(el) { el.cabecera = true; },
    puedeAccederPagina() { return true; },
    _sinPermisoPage(el) { el.innerHTML = 'SIN_PERMISO'; },
    injectIcons() {},
    _pushRolLabel: mod._pushRolLabel,
    _pushDuracion: mod._pushDuracion,
    _pushRolesTexto: mod._pushRolesTexto,
    renderPush: mod.renderPush
  };
  return Object.assign(base, extra);
}

describe('push · pantalla admin de salud', () => {
  it('ruta #push en HTML, título y script versionado', () => {
    const html = leer('src/index.html');
    assert.match(html, /data-page="push"[^>]*href="#push"/);
    assert.match(html, /id="page-push"/);
    assert.match(html, /<script defer src="js\/dashboard-push\.js"><\/script>/);
    assert.match(leer('src/js/app.js'), /push:\s*'Avisos push'/);
    assert.match(leer('src/js/dashboard.js'), /push:\s*\(\)\s*=>\s*this\.renderPush\(el\)/);
    const sw = leer('src/sw.js');
    assert.match(sw, /const CACHE_NAME = 'gn-encuestas-v952';/);
    assert.match(sw, /actions: \[\{ action: 'abrir', title: 'Abrir' \}\]/);
    assert.match(sw, /'\.\/js\/dashboard-push\.js'/);
  });

  it('queda fuera del rol coordinador (solo admin)', () => {
    const dash = leer('src/js/dashboard.js');
    const m = dash.match(/coordinador:\s*\[([^\]]*)\]/);
    assert.ok(m, 'lista de páginas de coordinador');
    assert.ok(!/['"]push['"]/.test(m[1]), 'coordinador no debe incluir push');
    // Code.gs no está versionado: en CI no existe; en local se comprueba el gate real.
    const codePath = path.join(RAIZ, 'apps-script/Code.gs');
    if (fs.existsSync(codePath) && fs.readFileSync(codePath, 'utf8').includes("push-estado")) {
      assert.match(fs.readFileSync(codePath, 'utf8'), /case 'push-estado':[\s\S]*?!_isAdmin\(user\)[\s\S]*?_deny\(/);
    }
  });

  it('puedeAccederPagina solo permite push a admin', () => {
    const prev = Dashboard.userProfile;
    try {
      for (const rol of ['coordinador', 'voluntario', 'tesoreria', 'consulta', 'sin_acceso', 'usuario']) {
        Dashboard.userProfile = { role: rol };
        assert.equal(Dashboard.puedeAccederPagina('push'), false, rol);
      }
      Dashboard.userProfile = { role: 'admin' };
      assert.equal(Dashboard.puedeAccederPagina('push'), true);
    } finally {
      Dashboard.userProfile = prev;
    }
  });

  it('coordinador no ve la pantalla ni llama al endpoint', async () => {
    let llamadas = 0;
    const d = dashboardFake({
      puedeAccederPagina: () => false,
      renderPush: mod.renderPush
    });
    d._esc = dashboardFake()._esc;
    d._sinPermisoPage = (el) => { el.innerHTML = 'SIN_PERMISO'; };
    const el = { innerHTML: '' };
    const prevApi = global.API;
    global.API = { getPushEstado: async () => { llamadas++; return {}; } };
    try {
      await d.renderPush(el);
      assert.equal(el.innerHTML, 'SIN_PERMISO');
      assert.equal(llamadas, 0);
    } finally {
      global.API = prevApi;
    }
  });

  it('pinta tokens por rol, envíos, errores y duración sin tokens', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    global.Icons = Icons;
    global.API = {
      getPushEstado: async () => ({
        data: {
          generado_en: '2026-12-16 10:00:00',
          token: 'tok_no_mostrar',
          disponible: true,
          log_disponible: true,
          limite: 20,
          resumen: {
            total_tokens: 3, tokens_activos: 2, tokens_inactivos: 1, roles_activos: 2,
            envios_registrados: 2, envios_con_error: 1, ultimo_envio: '2026-12-16 09:59:00',
            ultima_actualizacion: '2026-12-16 09:58:00', duracion_media_ms: 1500
          },
          tokens_por_rol: [
            { rol: 'admin', activos: 1, inactivos: 0, total: 1, ultima_actualizacion: '2026-12-16 09:58:00' },
            { rol: 'voluntario', activos: 1, inactivos: 1, total: 2, ultima_actualizacion: '2026-12-15 08:00:00' }
          ],
          dispositivos_activos: [
            { rol: 'admin', email: 'admin@example.test', actualizado: '2026-12-16 09:58:00' },
            { rol: 'voluntario', email: 'vol@example.test', actualizado: '2026-12-15 08:00:00' }
          ],
          envios: [
            { fecha: '2026-12-16 09:59:00', tag: 'gn-aviso', titulo: 'Nuevo caso', roles: 'admin,coordinador', total: 2, enviados: 1, errores: 1, eliminados: 0, limpiados: 0, pendientes: 0, duracion_ms: 2055, error: 'HTTP 500: fallo' },
            { fecha: '2026-12-16 08:00:00', tag: 'gn-aviso-2', titulo: 'Recordatorio', roles: 'todos', total: 1, enviados: 1, errores: 0, eliminados: 0, limpiados: 0, pendientes: 0, duracion_ms: 945, error: '' }
          ]
        }
      })
    };
    try {
      const d = dashboardFake();
      const el = { innerHTML: '' };
      await d.renderPush(el);
      const html = el.innerHTML;
      assert.ok(el.cabecera, 'pinta esqueleto primero');
      assert.match(html, /Avisos push/);
      assert.match(html, /Tokens activos por rol/);
      assert.match(html, /Administración/);
      assert.match(html, /Voluntariado/);
      assert.match(html, /Nuevo caso/);
      assert.match(html, /HTTP 500: fallo/);
      assert.match(html, /2,06 s/);
      assert.match(html, /945 ms/);
      assert.match(html, /1 envío con error/);
      assert.ok(!/token=/i.test(html), 'no debe mostrar tokens');
      assert.ok(!html.includes('tok_no_mostrar'), 'no debe pintar un token aunque venga en la respuesta');
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
    }
  });
});
