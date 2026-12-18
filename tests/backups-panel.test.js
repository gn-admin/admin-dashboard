/**
 * Pantalla de Copias de seguridad (`#backups`): ruta, permiso solo admin,
 * listado con hora y botón de descarga, y nuevo item tras «Generar backup».
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const leer = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');
const Icons = require(path.join(RAIZ, 'src/js/icons.js'));
const Dashboard = require(path.join(RAIZ, 'src/js/dashboard.js'));
const mod = require(path.join(RAIZ, 'src/js/dashboard-backups.js'));

function dashboardFake(extra = {}) {
  const base = {
    _esc(v) {
      return String(v == null ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },
    _screenHead(o) { return `<section class="screen-head"><h2>${this._esc(o.title)}</h2><div class="screen-actions">${o.acciones || ''}</div></section>`; },
    puedeAccederPagina() { return true; },
    _sinPermisoPage(el) { el.innerHTML = 'SIN_PERMISO'; },
    injectIcons() {},
    showSnackbar(msg, tipo) { this._snack = { msg, tipo }; },
    _snackErr(err, msg) { this._error = { err, msg }; },
    _backups: [],
    _backupIco: mod._backupIco,
    _backupFechaTexto: mod._backupFechaTexto,
    _backupTamanoTexto: mod._backupTamanoTexto,
    _backupsListaHtml: mod._backupsListaHtml,
    _backupBotonHtml: mod._backupBotonHtml,
    _backupDescargarBase64: mod._backupDescargarBase64,
    _backupRepintarLista: mod._backupRepintarLista,
    descargarBackup: mod.descargarBackup,
    _backupPaginaEl: mod._backupPaginaEl,
    renderBackups: mod.renderBackups,
    _cargarBackups: mod._cargarBackups,
    generarBackup: mod.generarBackup
  };
  return Object.assign(base, extra);
}

describe('backups · pantalla de Copias de seguridad', () => {
  it('ruta #backups en HTML, menú, script y caché versionada', () => {
    const html = leer('src/index.html');
    assert.match(html, /data-page="backups"[^>]*href="#backups"/);
    assert.match(html, /id="page-backups"/);
    assert.match(html, /<script defer src="js\/dashboard-backups\.js"><\/script>/);
    assert.match(leer('src/js/app.js'), /backups:\s*'Copias de seguridad'/);
    assert.match(leer('src/js/dashboard.js'), /backups:\s*\(\)\s*=>\s*this\.renderBackups\(el\)/);
    assert.match(leer('src/js/dashboard.js'), /page:\s*'backups'[\s\S]*?Copias de seguridad/);
    const sw = leer('src/sw.js');
    assert.match(sw, /const CACHE_NAME = 'gn-encuestas-v975';/);
    assert.match(sw, /'\.\/js\/dashboard-backups\.js'/);
  });

  it('queda fuera del rol coordinador (solo admin)', () => {
    const dash = leer('src/js/dashboard.js');
    const m = dash.match(/coordinador:\s*\[([^\]]*)\]/);
    assert.ok(m, 'lista de páginas de coordinador');
    assert.ok(!/['"]backups['"]/.test(m[1]), 'coordinador no debe incluir backups');
    for (const rol of ['coordinador', 'voluntario', 'tesoreria', 'consulta', 'sin_acceso', 'usuario']) {
      Dashboard.userProfile = { role: rol };
      assert.equal(Dashboard.puedeAccederPagina('backups'), false, rol);
    }
    Dashboard.userProfile = { role: 'admin' };
    assert.equal(Dashboard.puedeAccederPagina('backups'), true);
    const codePath = path.join(RAIZ, 'apps-script/Code.gs');
    if (fs.existsSync(codePath) && fs.readFileSync(codePath, 'utf8').includes("case 'backups':")) {
      const code = fs.readFileSync(codePath, 'utf8');
      assert.match(code, /case 'backups':[\s\S]*?!_isAdmin\(user\)[\s\S]*?_deny\(/);
      assert.match(code, /case 'backup-descargar':[\s\S]*?!_isAdmin\(user\)[\s\S]*?_deny\(/);
    }
  });

  it('un rol sin permiso no llama al endpoint', async () => {
    let llamadas = 0;
    const d = dashboardFake({ puedeAccederPagina: () => false });
    const el = { innerHTML: '' };
    const prevApi = global.API;
    global.API = { getBackups: async () => { llamadas++; return { data: [] }; } };
    try {
      await d.renderBackups(el);
      assert.equal(el.innerHTML, 'SIN_PERMISO');
      assert.equal(llamadas, 0);
    } finally { global.API = prevApi; }
  });

  it('lista los ZIP con hora de generación y botón de descarga', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    global.Icons = Icons;
    global.API = {
      getBackups: async () => ({
        status: 'success',
        data: [
          { id: 'zip-2', nombre: 'backup-bbdd-2026-12-18_11-30-00.zip', generado_en: '18/12/2026 11:30', tamano: 2048, download_url: 'https://drive.google.com/uc?export=download&id=zip-2' },
          { id: 'zip-1', nombre: 'backup-bbdd-2026-12-17.zip', generado_en: '17/12/2026 00:00', tamano: 1024, download_url: 'https://drive.google.com/uc?export=download&id=zip-1' }
        ]
      })
    };
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-lista' ? cont : null };
    const d = dashboardFake();
    try {
      await d.renderBackups(el);
      assert.match(el.innerHTML, /Copias de seguridad/);
      assert.match(el.innerHTML, /data-action="generarBackup"/);
      assert.match(cont.innerHTML, /backup-bbdd-2026-12-18_11-30-00\.zip/);
      assert.match(cont.innerHTML, /18\/12\/2026 11:30/);
      assert.match(cont.innerHTML, /data-action="descargarBackup" data-arg0="zip-2"/);
      assert.match(cont.innerHTML, /Descargar/);
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
    }
  });

  it('«Descargar» pide el archivo al backend autenticado y no enlaza a Drive', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    const prevDoc = global.document;
    global.Icons = Icons;
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-lista' ? cont : null };
    global.document = { getElementById: (id) => id === 'page-backups' ? el : null };
    let pedido = null;
    let descargado = null;
    global.API = {
      descargarBackup: async (id) => {
        pedido = id;
        return { status: 'success', data: { nombre: 'backup-bbdd-2026-12-18.zip', mime: 'application/zip', base64: 'UEsDBA==' } };
      }
    };
    const d = dashboardFake({
      _backups: [{ id: 'zip-2', nombre: 'backup-bbdd-2026-12-18.zip', generado_en: '18/12/2026 11:30', tamano: 2048 }],
      _backupDescargarBase64: (b64, nombre) => { descargado = { b64, nombre }; }
    });
    try {
      await d.descargarBackup('zip-2');
      assert.equal(pedido, 'zip-2');
      assert.deepEqual(descargado, { b64: 'UEsDBA==', nombre: 'backup-bbdd-2026-12-18.zip' });
      assert.equal(d._backupDescargando, '');
      assert.equal(d._snack.tipo, 'success');
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
      global.document = prevDoc;
    }
  });

  it('«Generar backup» añade el nuevo item con su descarga a la lista', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    const prevDoc = global.document;
    global.Icons = Icons;
    const btn = { disabled: false, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, innerHTML: '' };
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-lista' ? cont : (s === '[data-action="generarBackup"]' ? btn : null) };
    global.document = { getElementById: (id) => id === 'page-backups' ? el : null };
    global.API = {
      getBackups: async () => ({ data: [] }),
      generarBackup: async () => ({
        status: 'success',
        data: {
          item: { id: 'zip-nuevo', nombre: 'backup-bbdd-2026-12-18_12-05-00.zip', generado_en: '18/12/2026 12:05', tamano: 4096, download_url: 'https://drive.google.com/uc?export=download&id=zip-nuevo' },
          aviso: ''
        }
      })
    };
    const d = dashboardFake({ _backups: [{ id: 'zip-viejo', nombre: 'backup-bbdd-2026-12-17.zip', generado_en: '17/12/2026 00:00', tamano: 1000, download_url: 'https://drive.google.com/uc?export=download&id=zip-viejo' }] });
    try {
      await d.generarBackup();
      assert.match(cont.innerHTML, /backup-bbdd-2026-12-18_12-05-00\.zip/);
      assert.match(cont.innerHTML, /18\/12\/2026 12:05/);
      assert.match(cont.innerHTML, /data-action="descargarBackup" data-arg0="zip-nuevo"/);
      assert.match(cont.innerHTML, /backup-bbdd-2026-12-17\.zip/);
      assert.equal(d._backups[0].id, 'zip-nuevo');
      assert.equal(d._backupGenerando, false);
      assert.equal(btn.disabled, false);
      assert.equal(d._snack.msg, 'Backup generado');
      assert.equal(d._snack.tipo, 'success');
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
      global.document = prevDoc;
    }
  });
});
