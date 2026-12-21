/**
 * Papelera de reciclaje (`#papelera`): ruta, permiso solo admin, listado y
 * restauración; y backend (Code.gs + SyncComun.gs cargados reales en `vm`):
 * readSheet oculta las filas eliminadas, deleteSheetRow marca en vez de
 * borrar en las hojas admitidas y restaurarSheetRow las recupera.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const leer = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');
const RUTA_CODE = path.join(RAIZ, 'apps-script', 'Code.gs');
const RUTA_SYNC = path.join(RAIZ, 'apps-script', 'SyncComun.gs');
// El backend local (apps-script/) no se versiona: en CI este bloque se omite.
const OMITIR_BACKEND = (fs.existsSync(RUTA_CODE) && fs.existsSync(RUTA_SYNC))
  ? false
  : 'Sin apps-script/Code.gs o SyncComun.gs en este entorno';
const Icons = require(path.join(RAIZ, 'src/js/icons.js'));
const Dashboard = require(path.join(RAIZ, 'src/js/dashboard.js'));
const mod = require(path.join(RAIZ, 'src/js/dashboard-papelera.js'));

function dashboardFake(extra = {}) {
  const base = Object.assign({}, mod);
  return Object.assign(Object.create(Dashboard), base, {
    _esc: (s) => String(s == null ? '' : s),
    _confirm: async () => true,
    showSnackbar: () => {},
    _snackErr: () => {},
    injectIcons: () => {},
    _emptyState: (t, x) => 'VACIO:' + t + ':' + x,
    _sinPermisoPage: (el) => { el.innerHTML = 'SIN_PERMISO'; },
    _screenHead: (o) => '<header>Papelera de reciclaje' + ((o && o.acciones) || '') + '</header>',
    _papeleraPaginaEl: () => null
  }, extra);
}

function montarBackend() {
  const hojas = {};
  const ctx = {
    Logger: { log: () => {} },
    Utilities: { formatDate: (d) => new Date(d).toISOString().slice(0, 19).replace('T', ' '), getUuid: () => 'uuid-test' },
    Session: { getScriptTimeZone: () => 'Europe/Madrid' },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {}, getProperties: () => ({}) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
    SpreadsheetApp: {
      openById: () => ({
        getSheetByName: (n) => hojas[n] || null,
        getSheets: () => [],
        getSpreadsheetTimeZone: () => 'Europe/Madrid'
      })
    },
    ScriptApp: { WeekDay: { MONDAY: 1 }, newTrigger: () => ({}) },
    CONFIG: {
      sheets: {
        animales: { sheetId: 'ss-animales', sheetName: 'Animales' },
        socios: { sheetId: 'ss-socios', sheetName: 'Socios' },
        contratos: { sheetId: 'ss-contratos', sheetName: 'Contratos' }
      }
    },
    console
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(leer('apps-script/Code.gs'), ctx, { filename: 'Code.gs' });
  vm.runInContext(leer('apps-script/SyncComun.gs'), ctx, { filename: 'SyncComun.gs' });
  const hojaFalsa = (key, headers, filas) => {
    const m = [headers.slice()].concat(filas.map((f) => f.slice()));
    const colMax = () => m.reduce((mx, r) => Math.max(mx, r.length), 0);
    const h = {
      _m: m,
      getLastRow: () => m.length,
      getLastColumn: () => colMax(),
      getDataRange: () => h.getRange(1, 1, m.length, colMax()),
      getRange: (r, c, nr, nc) => {
        const nf = nr || 1, ncol = nc || 1;
        return {
          getValues: () => {
            const out = [];
            for (let i = 0; i < nf; i++) {
              const fila = m[r - 1 + i] || [];
              const res = [];
              for (let j = 0; j < ncol; j++) res.push(fila[c - 1 + j] === undefined ? '' : fila[c - 1 + j]);
              out.push(res);
            }
            return out;
          },
          setValues: (vals) => {
            for (let i = 0; i < vals.length; i++) {
              const idx = r - 1 + i;
              if (!m[idx]) m[idx] = [];
              for (let j = 0; j < vals[i].length; j++) m[idx][c - 1 + j] = vals[i][j];
            }
          },
          setValue: (v) => {
            const idx = r - 1;
            if (!m[idx]) m[idx] = [];
            m[idx][c - 1] = v;
          }
        };
      },
      appendRow: (fila) => m.push(fila.slice()),
      getName: () => key,
      getParent: () => ({ getSpreadsheetTimeZone: () => 'Europe/Madrid' })
    };
    hojas[key] = h;
    return h;
  };
  return { ctx, hojaFalsa, hojas };
}

describe('papelera · pantalla de Papelera de reciclaje', () => {
  it('ruta #papelera en HTML, menú, script y caché versionada', () => {
    const html = leer('src/index.html');
    assert.match(html, /data-page="papelera"[^>]*href="#papelera"/);
    assert.match(html, /id="page-papelera"/);
    assert.match(html, /<script defer src="js\/dashboard-papelera\.js"><\/script>/);
    assert.match(leer('src/js/app.js'), /papelera:\s*'Papelera de reciclaje'/);
    assert.match(leer('src/js/dashboard.js'), /papelera:\s*\(\)\s*=>\s*this\.renderPapelera\(el\)/);
    assert.match(leer('src/js/dashboard.js'), /page:\s*'papelera'[\s\S]*?Papelera de reciclaje/);
    const sw = leer('src/sw.js');
    assert.match(sw, /const CACHE_NAME = 'gn-encuestas-v1038';/);
    assert.match(sw, /'\.\/js\/dashboard-papelera\.js'/);
    assert.match(leer('src/js/api.js'), /getPapelera\(\)/);
    assert.match(leer('src/js/api.js'), /restaurarPapelera\(hoja, id\)/);
  });

  it('queda fuera de todos los roles salvo admin', () => {
    const dash = leer('src/js/dashboard.js');
    const m = dash.match(/coordinador:\s*\[([^\]]*)\]/);
    assert.ok(m, 'lista de páginas de coordinador');
    assert.ok(!/['"]papelera['"]/.test(m[1]), 'coordinador no debe incluir papelera');
    for (const rol of ['coordinador', 'voluntario', 'tesoreria', 'consulta', 'sin_acceso', 'usuario']) {
      Dashboard.userProfile = { role: rol };
      assert.equal(Dashboard.puedeAccederPagina('papelera'), false, rol);
    }
    Dashboard.userProfile = { role: 'admin' };
    assert.equal(Dashboard.puedeAccederPagina('papelera'), true, 'admin');
  });

  it('un rol sin permiso no llama al endpoint', async () => {
    let llamadas = 0;
    const d = dashboardFake({ puedeAccederPagina: () => false });
    const el = { innerHTML: '' };
    const prevApi = global.API;
    global.API = { getPapelera: async () => { llamadas++; return { data: [] }; } };
    try {
      await d.renderPapelera(el);
      assert.equal(el.innerHTML, 'SIN_PERMISO');
      assert.equal(llamadas, 0);
    } finally { global.API = prevApi; }
  });

  it('lista los eliminados con tipo, etiqueta, fecha y botón Restaurar', async () => {
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#papelera-lista' ? cont : null };
    const prevApi = global.API;
    const prevIcons = global.Icons;
    global.Icons = Icons;
    global.API = {
      getPapelera: async () => ({ data: [
        { hoja: 'animales', tipo: 'Animal', id: 'a1', etiqueta: 'Luna', eliminado_en: '2026-12-19T10:00:00.000Z', eliminado_por: 'admin@example.test' },
        { hoja: 'socios', tipo: 'Socio', id: 's1', etiqueta: 'Ana', eliminado_en: '2026-12-18T09:00:00.000Z', eliminado_por: '' }
      ] })
    };
    const d = dashboardFake();
    try {
      await d.renderPapelera(el);
      assert.match(el.innerHTML, /Papelera de reciclaje/);
      assert.match(el.innerHTML, /data-action="recargarPapelera"/);
      assert.match(cont.innerHTML, /Luna/);
      assert.match(cont.innerHTML, /Animal/);
      assert.match(cont.innerHTML, /data-action="restaurarPapelera" data-arg0="animales" data-arg1="a1"/);
      assert.match(cont.innerHTML, /data-action="restaurarPapelera" data-arg0="socios" data-arg1="s1"/);
      assert.match(cont.innerHTML, /admin@example\.test/);
      // Tabla dentro de `.card`: el CSS responsive apila las filas en móvil.
      assert.match(cont.innerHTML, /<div class="card"><div class="card-body-flush">\s*<div class="data-table-wrapper"><table class="data-table/);
      assert.equal(d._papeleraFecha('2026-12-19 10:00:00').includes('10:00'), true);
      assert.equal(d._papeleraFecha(''), '—');
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
    }
  });

  it('si falla la carga muestra el error con Reintentar (recargarPapelera)', async () => {
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#papelera-lista' ? cont : null };
    const prevApi = global.API;
    const prevIcons = global.Icons;
    const llamadas = [];
    global.Icons = Icons;
    global.API = { getPapelera: async () => { throw new Error('sin conexión'); } };
    const d = dashboardFake({ _emptyState: (t, x, l, a) => { llamadas.push({ t, x, l, a }); return 'ERROR_UI'; } });
    Dashboard.userProfile = { role: 'admin' };
    try {
      await d.renderPapelera(el);
      assert.equal(cont.innerHTML, 'ERROR_UI');
      assert.deepEqual(llamadas, [{ t: 'No se pudo cargar la papelera', x: 'sin conexión', l: 'Reintentar', a: 'recargarPapelera' }]);
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
    }
  });

  it('si el backend rechaza la restauración mantiene la fila y avisa', async () => {
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#papelera-lista' ? cont : null };
    const prevApi = global.API;
    const prevIcons = global.Icons;
    const avisos = [];
    global.API = { restaurarPapelera: async () => ({ success: false }) };
    global.Icons = Icons;
    const d = dashboardFake({ _papeleraPaginaEl: () => el, _snackErr: (err) => avisos.push(err.message) });
    d._papeleraItems = [{ hoja: 'animales', tipo: 'Animal', id: 'a1', etiqueta: 'Luna', eliminado_en: '', eliminado_por: '' }];
    try {
      await d.restaurarPapelera('animales', 'a1');
      assert.equal(d._papeleraItems.length, 1);
      assert.match(avisos[0], /ya no está en la papelera/);
      assert.match(cont.innerHTML, /Luna/);
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
    }
  });

  it('Restaurar llama al backend y quita la fila de la lista', async () => {
    const pedidos = [];
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#papelera-lista' ? cont : null };
    const prevApi = global.API;
    const prevIcons = global.Icons;
    global.Icons = Icons;
    global.API = { restaurarPapelera: async (hoja, id) => { pedidos.push({ hoja, id }); return { success: true }; } };
    const d = dashboardFake({ _papeleraPaginaEl: () => el });
    d._papeleraItems = [{ hoja: 'animales', tipo: 'Animal', id: 'a1', etiqueta: 'Luna', eliminado_en: '', eliminado_por: '' }];
    try {
      await d.restaurarPapelera('animales', 'a1');
      assert.deepEqual(pedidos, [{ hoja: 'animales', id: 'a1' }]);
      assert.equal(d._papeleraItems.length, 0);
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
    }
  });
});

describe('papelera · backend Apps Script', { skip: OMITIR_BACKEND }, () => {
  it('readSheet oculta eliminados; deleteSheetRow marca y restaurar recupera', () => {
    const { ctx, hojaFalsa } = montarBackend();
    const hoja = hojaFalsa('Animales', ['id', 'nombre', 'estado'], [
      ['a1', 'Luna', 'disponible'],
      ['a2', 'Milo', 'disponible']
    ]);
    const cfg = ctx.CONFIG.sheets.animales;
    assert.equal(ctx.readSheet(cfg).length, 2);

    ctx._usuarioApi_ = { email: 'admin@example.test', uid: 'u1' };
    assert.equal(ctx.deleteSheetRow(cfg, 'a1'), true);
    const visible = ctx.readSheet(cfg);
    assert.equal(visible.length, 1);
    assert.equal(visible[0].id, 'a2');
    const todos = ctx.readSheet(cfg, { incluirEliminados: true });
    assert.equal(todos.length, 2);
    const eliminada = todos.find((r) => r.id === 'a1');
    assert.ok(eliminada, 'la fila sigue en la hoja');
    assert.equal(String(eliminada.eliminado), '1');
    assert.equal(eliminada.eliminado_por, 'admin@example.test');
    assert.ok(eliminada.eliminado_en, 'fecha de eliminación');
    assert.ok(hoja._m[0].includes('eliminado'));

    const papelera = ctx.papeleraListar();
    assert.equal(papelera.length, 1);
    assert.equal(papelera[0].hoja, 'animales');
    assert.equal(papelera[0].tipo, 'Animal');
    assert.equal(papelera[0].id, 'a1');
    assert.equal(papelera[0].etiqueta, 'Luna');
    assert.equal('datos' in papelera[0], false, 'sin la fila completa en la respuesta');

    assert.equal(ctx.restaurarSheetRow(cfg, 'a1'), true);
    assert.equal(ctx.readSheet(cfg).length, 2);
    assert.equal(ctx.papeleraListar().length, 0);
    assert.equal(ctx.restaurarSheetRow(cfg, 'a1'), false, 'ya no está eliminada');
  });

  it('deleteSheetRow devuelve false si el id no existe', () => {
    const { ctx, hojaFalsa } = montarBackend();
    hojaFalsa('Socios', ['id', 'nombre'], [['s1', 'Ana']]);
    assert.equal(ctx.deleteSheetRow(ctx.CONFIG.sheets.socios, 'no-existe'), false);
  });

  it('solo admin puede leer papelera y restaurar', () => {
    const { ctx } = montarBackend();
    assert.equal(ctx._canReadEndpoint('papelera', { role: 'admin' }), true);
    for (const rol of ['coordinador', 'voluntario', 'tesoreria', 'consulta', 'sin_acceso']) {
      assert.equal(ctx._canReadEndpoint('papelera', { role: rol }), false, rol);
      assert.equal(ctx._canWriteEndpoint('restaurar', { role: rol }), false, rol);
    }
    assert.equal(ctx._canWriteEndpoint('restaurar', { role: 'admin' }), true);
  });
});
