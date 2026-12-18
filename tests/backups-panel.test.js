/**
 * Pantalla de Copias de seguridad (`#backups`): ruta, permiso solo admin,
 * listado, generación por pasos y descarga por fragmentos.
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
  };
  return Object.assign(base, mod, extra);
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
    assert.match(sw, /const CACHE_NAME = 'gn-encuestas-v981';/);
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
    assert.equal(Dashboard.puedeAccederPagina('backups'), true, 'admin');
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

  it('lista los backups con hora, tamaño, partes y botón de descarga', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    global.Icons = Icons;
    global.API = {
      getBackups: async () => ({
        status: 'success',
        data: [
          {
            id: 'man-2', nombre: 'backup-bbdd-2026-12-18_11-30-00.zip', generado_en: '18/12/2026 11:30', tamano: 2048,
            contenido: { hojas: 12, archivos: 340, carpetas: 25 }, errores_count: 2, aviso: 'Backup generado con 2 aviso(s).',
            partes: [
              { id: 'p-1', nombre: 'backup-bbdd-2026-12-18_11-30-00-part001.zip', tamano: 1024 },
              { id: 'p-2', nombre: 'backup-bbdd-2026-12-18_11-30-00-part002.zip', tamano: 1024 }
            ]
          },
          { id: 'zip-1', nombre: 'backup-bbdd-2026-12-17.zip', generado_en: '17/12/2026 00:00', tamano: 1024, partes: [{ id: 'zip-1', nombre: 'backup-bbdd-2026-12-17.zip', tamano: 1024 }] }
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
      assert.match(el.innerHTML, /data-action="recargarBackups"/);
      assert.match(el.innerHTML, /id="backups-progreso"/);
      assert.match(cont.innerHTML, /backup-bbdd-2026-12-18_11-30-00\.zip/);
      assert.match(cont.innerHTML, /18\/12\/2026 11:30/);
      assert.match(cont.innerHTML, /2 partes/);
      assert.match(cont.innerHTML, /12 hojas · 340 archivos · 25 carpetas/);
      assert.match(cont.innerHTML, /Con avisos \(2\)/);
      assert.match(cont.innerHTML, /data-action="descargarBackupParte" data-arg0="man-2" data-arg1="0"/);
      assert.match(cont.innerHTML, /data-action="descargarBackup" data-arg0="man-2"/);
      assert.match(cont.innerHTML, /Descargar todo/);
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
    }
  });

  it('«Descargar» pide la parte por fragmentos al backend y la recompone sin enlazar a Drive', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    const prevDoc = global.document;
    global.Icons = Icons;
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-lista' ? cont : null };
    global.document = { getElementById: (id) => id === 'page-backups' ? el : null };
    const pedidos = [];
    let descargado = null;
    const chunks = [[0x50, 0x4b, 0x03, 0x04], [0x00, 0x01, 0x02, 0x03]];
    global.API = {
      descargarBackup: async (id, offset) => {
        pedidos.push({ id, offset });
        if (offset === 0) {
          return { status: 'success', data: { nombre: 'backup-bbdd-2026-12-18.zip', mime: 'application/zip', size: 8, offset: 0, length: 4, next_offset: 4, eof: false, base64: Buffer.from(chunks[0]).toString('base64') } };
        }
        return { status: 'success', data: { nombre: 'backup-bbdd-2026-12-18.zip', mime: 'application/zip', size: 8, offset: 4, length: 4, next_offset: 8, eof: true, base64: Buffer.from(chunks[1]).toString('base64') } };
      }
    };
    const d = dashboardFake({
      _backups: [{ id: 'man-1', nombre: 'backup-bbdd-2026-12-18.zip', generado_en: '18/12/2026 11:30', tamano: 8, partes: [{ id: 'part-1', nombre: 'backup-bbdd-2026-12-18-part001.zip', tamano: 8 }] }],
      _backupDescargarBlob: (blob, nombre) => { descargado = { blob, nombre }; }
    });
    try {
      await d.descargarBackup('man-1');
      assert.deepEqual(pedidos, [{ id: 'part-1', offset: 0 }, { id: 'part-1', offset: 4 }]);
      assert.ok(descargado && descargado.blob instanceof Blob);
      assert.equal(descargado.blob.size, 8);
      assert.equal(descargado.nombre, 'backup-bbdd-2026-12-18.zip');
      assert.equal(d._backupDescargando, '');
      assert.equal(d._snack.tipo, 'success');
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
      global.document = prevDoc;
    }
  });

  it('«Descargar todo» descarga cada parte y limpia el progreso', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    const prevDoc = global.document;
    global.Icons = Icons;
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-lista' ? cont : null };
    global.document = { getElementById: (id) => id === 'page-backups' ? el : null };
    const pedidos = [];
    const descargados = [];
    global.API = {
      descargarBackup: async (id, offset) => {
        pedidos.push({ id, offset });
        const d = id === 'part-1'
          ? { nombre: 'backup-part001.zip', mime: 'application/zip', size: 4, offset: 0, length: 4, next_offset: 4, eof: true, base64: Buffer.from([0x50, 0x4b, 3, 4]).toString('base64') }
          : { nombre: 'backup-part002.zip', mime: 'application/zip', size: 4, offset: 0, length: 4, next_offset: 4, eof: true, base64: Buffer.from([1, 2, 3, 4]).toString('base64') };
        return { status: 'success', data: d };
      }
    };
    const d = dashboardFake({
      _backups: [{ id: 'man-1', nombre: 'backup.zip', generado_en: '18/12/2026 11:30', tamano: 8, partes: [
        { id: 'part-1', nombre: 'backup-part001.zip', tamano: 4 },
        { id: 'part-2', nombre: 'backup-part002.zip', tamano: 4 }
      ] }],
      _backupDescargarBlob: (blob, nombre) => { descargados.push({ size: blob.size, nombre }); }
    });
    try {
      await d.descargarBackup('man-1');
      assert.deepEqual(pedidos, [{ id: 'part-1', offset: 0 }, { id: 'part-2', offset: 0 }]);
      assert.deepEqual(descargados, [{ size: 4, nombre: 'backup-part001.zip' }, { size: 4, nombre: 'backup-part002.zip' }]);
      assert.equal(d._backupDescargando, '');
      assert.equal(d._backupDescargaProgreso, null);
      assert.equal(d._snack.tipo, 'success');
      assert.match(d._snack.msg, /2 partes/);
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
      global.document = prevDoc;
    }
  });

  it('muestra el progreso de generación y de descarga en el panel', () => {
    const prevDoc = global.document;
    const progBox = { hidden: true, innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-progreso' ? progBox : null };
    global.document = { getElementById: (id) => id === 'page-backups' ? el : null };
    try {
      const d = dashboardFake({
        _backupGenerando: true,
        _backupProgreso: { fase: 'empaquetado', porcentaje: 50, entradas: 10, procesadas: 5, partes: 1 }
      });
      d._backupPintarProgreso();
      assert.equal(progBox.hidden, false);
      assert.match(progBox.innerHTML, /Empaquetando la copia/);
      assert.match(progBox.innerHTML, /5\/10 entradas/);
      assert.match(progBox.innerHTML, /50 %/);
      assert.match(progBox.innerHTML, /role="progressbar"/);
      d._backupGenerando = false;
      d._backupDescargando = 'man-1';
      d._backupDescargaProgreso = { id: 'man-1', parte: 2, partes: 3, porcentaje: 40 };
      d._backupPintarProgreso();
      assert.equal(progBox.hidden, false);
      assert.match(progBox.innerHTML, /parte 2 de 3/);
      assert.match(progBox.innerHTML, /40 %/);
      d._backupDescargando = '';
      d._backupDescargaProgreso = null;
      d._backupPintarProgreso();
      assert.equal(progBox.hidden, true);
      assert.equal(progBox.innerHTML, '');
    } finally {
      global.document = prevDoc;
    }
  });

  it('«Generar backup» pide pasos hasta completar y añade el nuevo item', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    const prevDoc = global.document;
    global.Icons = Icons;
    const btn = { disabled: false, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, innerHTML: '' };
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-lista' ? cont : (s === '[data-action="generarBackup"]' ? btn : null) };
    global.document = { getElementById: (id) => id === 'page-backups' ? el : null };
    let pasos = 0;
    global.API = {
      getBackups: async () => ({ data: [] }),
      generarBackup: async () => ({
        status: 'success',
        data: { job: 'job-1', estado: 'generando', progreso: { fase: 'inventario', porcentaje: 0 } }
      }),
      pasoBackup: async (job) => {
        assert.equal(job, 'job-1');
        pasos++;
        if (pasos === 1) {
          return { status: 'success', data: { job: 'job-1', estado: 'generando', progreso: { fase: 'empaquetado', porcentaje: 50, partes: 1 } } };
        }
        return {
          status: 'success',
          data: {
            job: 'job-1', estado: 'completo', aviso: '',
            item: { id: 'man-nuevo', nombre: 'backup-bbdd-2026-12-18_12-05-00.zip', generado_en: '18/12/2026 12:05', tamano: 4096, partes: [{ id: 'p-1', nombre: 'backup-bbdd-2026-12-18_12-05-00-part001.zip', tamano: 4096 }] }
          }
        };
      }
    };
    const d = dashboardFake({ _backups: [{ id: 'zip-viejo', nombre: 'backup-bbdd-2026-12-17.zip', generado_en: '17/12/2026 00:00', tamano: 1000, partes: [{ id: 'zip-viejo', nombre: 'backup-bbdd-2026-12-17.zip', tamano: 1000 }] }] });
    try {
      await d.generarBackup();
      assert.equal(pasos, 2);
      assert.match(cont.innerHTML, /backup-bbdd-2026-12-18_12-05-00\.zip/);
      assert.match(cont.innerHTML, /18\/12\/2026 12:05/);
      assert.match(cont.innerHTML, /data-action="descargarBackup" data-arg0="man-nuevo"/);
      assert.match(cont.innerHTML, /backup-bbdd-2026-12-17\.zip/);
      assert.equal(d._backups[0].id, 'man-nuevo');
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
