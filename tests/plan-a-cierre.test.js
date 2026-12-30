/**
 * Cierre de las Fases 3 y 4 de docs/PLAN_SIN_REALTIME.md (Plan A) y prueba de
 * punta a punta, sin datos reales:
 *   - Visor de auditoría (GET `auditoria`, solo admin) y pantalla `#auditoria`.
 *   - Archivo automático de casos cerrados (`archivado` / `archivado_en`).
 *   - Integración: doGet/doPost reales (handleRequest) con Code.gs, SyncComun.gs
 *     y Acceso.gs cargados en `vm`, token JWT falso, hojas falsas en memoria y
 *     UrlFetchApp/Firebase simulados. Datos siempre `ZZ TEST ...`.
 *
 * Los tests de backend se omiten si `apps-script/` no existe (no se versiona).
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const RAIZ = path.join(__dirname, '..');
const leer = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');
const RUTA_CODE = path.join(RAIZ, 'apps-script', 'Code.gs');
const RUTA_SYNC = path.join(RAIZ, 'apps-script', 'SyncComun.gs');
const RUTA_ACCESO = path.join(RAIZ, 'apps-script', 'Acceso.gs');
const OMITIR_BACKEND = (fs.existsSync(RUTA_CODE) && fs.existsSync(RUTA_SYNC) && fs.existsSync(RUTA_ACCESO))
  ? false
  : 'Sin apps-script/ completo en este entorno';

const Dashboard = require(path.join(RAIZ, 'src/js/dashboard.js'));
const auditoriaMod = require(path.join(RAIZ, 'src/js/dashboard-auditoria.js'));

// ============================================================================
// Hojas falsas en memoria (con todas las operaciones que usa Code.gs)
// ============================================================================

function crearLibro() {
  const hojas = {};
  const porId = {};
  const cfg = (sheetId, sheetName) => {
    if (!porId[sheetId]) porId[sheetId] = {};
    porId[sheetId][sheetName] = true;
    return { sheetId, sheetName };
  };
  const hoja = (nombre, headers, filas) => {
    const m = [headers.slice()].concat((filas || []).map(f => f.slice()));
    const colMax = () => m.reduce((mx, r) => Math.max(mx, r.length), 0);
    const h = {
      m,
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
      appendRow: (fila) => { m.push(fila.slice()); },
      deleteRow: (r1) => { m.splice(r1 - 1, 1); },
      getName: () => nombre,
      getParent: () => ({ getSpreadsheetTimeZone: () => 'Europe/Madrid' })
    };
    hojas[nombre] = h;
    return h;
  };
  return { hojas, cfg, hoja };
}

// ============================================================================
// Backend completo en vm: Code.gs + SyncComun.gs + Acceso.gs
// ============================================================================

const PROYECTO = 'proyecto-test';
const API_KEY = 'api-key-test';
const ORIGEN = 'https://panel.test.local';

// JWT sin firma real: verifyFirebaseToken lo acepta y UrlFetch (simulado)
// devuelve el usuario de la tabla USUARIOS_FIREBASE.
function jwtFalso(email) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const ahora = Math.floor(Date.now() / 1000);
  return b64({ alg: 'none', typ: 'JWT' }) + '.' + b64({
    iss: 'https://securetoken.google.com/' + PROYECTO,
    aud: PROYECTO, sub: 'uid-' + email.split('@')[0], email,
    iat: ahora, exp: ahora + 3600
  }) + '.firma-falsa';
}

const USUARIOS_FIREBASE = {
  'admin.base@test.local': { uid: 'uid-admin', email: 'admin.base@test.local', displayName: 'Admin Test', emailVerified: true },
  'coord.base@test.local': { uid: 'uid-coord', email: 'coord.base@test.local', displayName: 'Coord Test', emailVerified: true },
  'vol.base@test.local': { uid: 'uid-vol', email: 'vol.base@test.local', displayName: 'Vol Test', emailVerified: true },
  'consulta.base@test.local': { uid: 'uid-con', email: 'consulta.base@test.local', displayName: 'Consulta Test', emailVerified: true }
};

function montarIntegracion() {
  const libro = crearLibro();
  const props = {};
  const cache = {};
  const hojas = libro.hojas;
  const CONFIG = {
    FIREBASE_API_KEY: API_KEY,
    FIREBASE_PROJECT_ID: PROYECTO,
    ALLOWED_ORIGINS: [ORIGEN],
    ALLOW_ORIGIN_EMPTY: true,
    RATE_LIMIT: 0,
    REQUIRE_EMAIL_VERIFIED: false,
    ADMIN_EMAILS: [],
    ROLES: { ADMIN: 'admin' },
    DRIVE_ANIMALES_FOLDER_ID: 'carpeta-test',
    MAX_UPLOAD_BYTES: 5 * 1024 * 1024,
    sheets: {
      animales: libro.cfg('ss-animales', 'Animales'),
      adopciones: libro.cfg('ss-adopciones', 'Adopciones'),
      acogidas: libro.cfg('ss-acogidas', 'Acogidas'),
      auditoria: libro.cfg('ss-auditoria', 'Auditoria')
    }
  };
  // Hojas con cabecera (todas con datos ZZ TEST: nunca reales).
  libro.hoja('Animales', ['id', 'nombre', 'estado', 'version', 'eliminado'], []);
  libro.hoja('Adopciones', ['id', 'animal', 'estado', 'desenlace', 'fecha_cierre', 'version', 'eliminado'], []);
  libro.hoja('Acogidas', ['id', 'animal', 'fase', 'desenlace', 'fecha_cierre', 'version', 'eliminado'], []);
  libro.hoja('Auditoria', ['id', 'fecha', 'usuario', 'uid', 'accion', 'entidad', 'registro_id', 'detalle'], [
    ['aud-1', '2026-01-01T10:00:00.000Z', 'admin.base@test.local', 'uid-admin', 'delete', 'delete-animal', 'a-old', ''],
    ['aud-2', '2026-03-01T10:00:00.000Z', 'coord.base@test.local', 'uid-coord', 'cambio', 'Animales', 'ZZ TEST-1', '{"campos":{"nombre":{}}}']
  ]);

  const ctx = {
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({ _txt: txt, getContent: () => txt, setMimeType() { return this; } })
    },
    Logger: { log: () => {} },
    Utilities: {
      formatDate: (d) => new Date(d).toISOString().slice(0, 19).replace('T', ' '),
      getUuid: () => 'uuid-' + Math.random().toString(36).slice(2, 10),
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      computeDigest: (alg, bytes) => {
        const buf = Buffer.from(bytes.map(b => (Number(b) < 0 ? Number(b) + 256 : Number(b))));
        const dig = crypto.createHash('sha256').update(buf).digest();
        return Array.from(dig).map(b => (b > 127 ? b - 256 : b));
      },
      base64Decode: (b64) => Array.from(Buffer.from(b64, 'base64')),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name, getDataAsString: () => Buffer.from(bytes).toString('utf8') }),
      sleep: () => {}
    },
    Session: { getScriptTimeZone: () => 'Europe/Madrid' },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); },
        getProperties: () => Object.assign({}, props),
        deleteProperty: (k) => { delete props[k]; }
      })
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (Object.prototype.hasOwnProperty.call(cache, k) ? cache[k] : null),
        put: (k, v) => { cache[k] = String(v); }
      })
    },
    SpreadsheetApp: {
      openById: (id) => ({
        // Booleano como operando de &&: `a && cond || null` devuelve `true`
        // cuando la hoja existe y la condición es cierta; hace falta ?:.
        getSheetByName: (n) => ((hojas[n] && porIdTiene(id, n)) ? hojas[n] : null),
        getSheets: () => Object.keys(hojas).filter(n => porIdTiene(id, n)).map(n => hojas[n]),
        getSpreadsheetTimeZone: () => 'Europe/Madrid'
      })
    },
    ScriptApp: { WeekDay: { MONDAY: 1 }, newTrigger: () => ({}) },
    UrlFetchApp: {
      fetch: (url, opts) => {
        const payload = opts && opts.payload ? JSON.parse(opts.payload) : {};
        const u = USUARIOS_FIREBASE_POR_TOKEN[payload.idToken];
        const code = u ? 200 : 400;
        return { getResponseCode: () => code, getContentText: () => (u ? JSON.stringify({ users: [u] }) : '{"error":"INVALID_ID_TOKEN"}') };
      }
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'anyone' },
      Permission: { VIEW: 'view' },
      getFolderById: () => ({ createFile: () => { throw new Error('sin carpeta'); } })
    },
    CONFIG,
    console
  };
  // Mapa id de hoja -> { nombreHoja: true } para que getSheetByName respete la hoja correcta.
  function porIdTiene(id, nombre) {
    const mapa = Object.values(CONFIG.sheets).filter(c => c.sheetId === id).map(c => c.sheetName);
    return mapa.indexOf(nombre) !== -1;
  }
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(leer('apps-script/Code.gs'), ctx, { filename: 'Code.gs' });
  vm.runInContext(leer('apps-script/SyncComun.gs'), ctx, { filename: 'SyncComun.gs' });
  vm.runInContext(leer('apps-script/Acceso.gs'), ctx, { filename: 'Acceso.gs' });
  // Fixtures falsos: nunca se usan los emails reales de Acceso.gs.
  ctx.ROLES_USUARIOS = {
    'admin.base@test.local': { rol: 'admin', activo: true, nombre: 'Admin Test' },
    'coord.base@test.local': { rol: 'coordinador', activo: true, nombre: 'Coord Test' },
    'vol.base@test.local': { rol: 'voluntario', activo: true, nombre: 'Vol Test' },
    'consulta.base@test.local': { rol: 'consulta', activo: true, nombre: 'Consulta Test' }
  };
  return { ctx, libro, props, cache };
}

const USUARIOS_FIREBASE_POR_TOKEN = {};
const TOKEN = {};
for (const email of Object.keys(USUARIOS_FIREBASE)) {
  // Un solo JWT por email: si se generara dos veces y cambiara el segundo,
  // el mapa de usuarios y el token dejarían de coincidir (fallo intermitente).
  const jwt = jwtFalso(email);
  USUARIOS_FIREBASE_POR_TOKEN[jwt] = USUARIOS_FIREBASE[email];
  TOKEN[email.split('@')[0].replace('.base', '')] = jwt;
}

function reqGet(endpoint, token, extra = {}) {
  return {
    parameter: Object.assign({ endpoint, origin: ORIGEN }, extra.parameter || {}),
    headers: token ? Object.assign({ Authorization: 'Bearer ' + token }, extra.headers || {}) : (extra.headers || {})
  };
}

function reqPost(endpoint, token, body) {
  return {
    parameter: { endpoint, origin: ORIGEN },
    headers: { Authorization: 'Bearer ' + token },
    postData: { contents: JSON.stringify(body || {}) }
  };
}

function cuerpo(resp) {
  return JSON.parse(resp.getContent());
}

// ============================================================================
// Pantalla #auditoria (front)
// ============================================================================

function fakeAuditoria(extra = {}) {
  return Object.assign(Object.create(Dashboard), {
    _esc: (s) => String(s == null ? '' : s),
    injectIcons: () => {},
    _emptyState: (t, x, b, a) => 'VACIO:' + t + ':' + x + ':' + (b || '') + ':' + (a || ''),
    _sinPermisoPage: (el) => { el.innerHTML = 'SIN_PERMISO'; },
    _screenHead: (o) => '<header>Visor de auditoría' + ((o && o.acciones) || '') + '</header>',
    _auditoriaPaginaEl: () => null,
    showSnackbar: () => {}
  }, extra);
}

describe('Plan A · Visor de auditoría (UI)', () => {
  it('solo administración puede abrir la página auditoria', () => {
    for (const rol of ['superadmin', 'admin', 'coordinador', 'voluntario', 'tesoreria', 'consulta', 'sin_acceso']) {
      const ctx = Object.create(Dashboard);
      ctx._rolActual = () => rol;
      assert.equal(ctx.puedeAccederPagina('auditoria'), rol === 'admin' || rol === 'superadmin', 'rol ' + rol);
    }
  });

  it('la pantalla está enrutada, en el menú, en Herramientas y en caché', () => {
    const dash = leer('src/js/dashboard.js');
    const html = leer('src/index.html');
    const app = leer('src/js/app.js');
    const sw = leer('src/sw.js');
    const api = leer('src/js/api.js');
    assert.match(dash, /auditoria: \(\) => this\.renderAuditoria\(el\)/);
    assert.match(dash, /page: 'auditoria', title: 'Visor de auditoría'/);
    assert.match(dash, /require\('\.\/dashboard-auditoria\.js'\)/);
    assert.match(html, /<div id="page-auditoria" class="page"><\/div>/);
    assert.match(html, /data-page="auditoria"/);
    assert.match(html, /<script defer src="js\/dashboard-auditoria\.js"><\/script>/);
    assert.match(app, /'usuarios', 'auditoria'\]/);
    assert.match(app, /auditoria: 'Visor de auditoría'/);
    assert.match(app, /'herramientas', 'usuarios', 'auditoria'/);
    assert.match(sw, /'\.\/js\/dashboard-auditoria\.js'/);
    assert.match(sw, /const CACHE_NAME = 'gn-encuestas-v1120';/);
    assert.match(api, /async getAuditoria\(limit, page, filtros\)/);
  });

  it('renderAuditoria sin permiso pinta el aviso de sin permiso', async () => {
    const el = { innerHTML: '' };
    await fakeAuditoria({ puedeAccederPagina: () => false }).renderAuditoria(el);
    assert.equal(el.innerHTML, 'SIN_PERMISO');
  });

  it('lista las entradas con fecha, usuario, acción, entidad y detalle, filtrables', () => {
    const ctx = fakeAuditoria();
    ctx._auditoriaItems = [
      { id: '1', fecha: '2026-03-01T10:00:00.000Z', usuario: 'admin@test.local', uid: 'u1', accion: 'cambio', entidad: 'Animales', registro_id: 'ZZ TEST-1', detalle: '{"campos":{"nombre":{}}}' },
      { id: '2', fecha: '2026-02-01T10:00:00.000Z', usuario: 'coord@test.local', uid: 'u2', accion: 'delete', entidad: 'delete-animal', registro_id: 'a2', detalle: '' }
    ];
    const html = ctx._auditoriaListaHtml();
    assert.match(html, /data-label="Fecha"/);
    assert.match(html, /data-label="Acción"/);
    assert.match(html, /admin@test\.local/);
    assert.match(html, /cambio/);
    assert.match(html, /Animales/);
    assert.match(html, /ZZ TEST-1/);
    assert.match(html, /<option value="cambio"/);
    assert.match(html, /<option value="delete"/);
    assert.match(html, /data-action="recargarAuditoria"|onAuditoriaAccionChange/);
    // Filtro por acción y por texto.
    ctx._auditoriaAccion = 'delete';
    const soloDelete = ctx._auditoriaListaHtml();
    assert.match(soloDelete, /delete-animal/);
    assert.doesNotMatch(soloDelete, /admin@test\.local/);
    ctx._auditoriaAccion = '';
    ctx._auditoriaFiltro = 'zz test-1';
    assert.match(ctx._auditoriaListaHtml(), /admin@test\.local/);
    assert.doesNotMatch(ctx._auditoriaListaHtml(), /coord@test\.local/);
    // Sin coincidencias: estado vacío de filtro (después del bloque de filtros).
    ctx._auditoriaFiltro = 'no-existe-nada';
    assert.match(ctx._auditoriaListaHtml(), /VACIO:Sin resultados/);
  });

  it('al filtrar conserva el foco y el cursor en el buscador', () => {
    const acciones = {};
    const inputAntes = { selectionStart: 3, focus() { acciones.foco = true; }, setSelectionRange(a) { acciones.sel = a; } };
    const inputDespues = { focus() { acciones.foco = true; }, setSelectionRange(a) { acciones.sel = a; } };
    let repintados = 0;
    const cont = {
      querySelector: (sel) => (sel === '#auditoria-buscar' ? (repintados ? inputDespues : inputAntes) : null),
      set innerHTML(v) { repintados++; }
    };
    const prevDoc = globalThis.document;
    try {
      globalThis.document = { activeElement: inputAntes };
      const ctx = fakeAuditoria({
        _auditoriaPaginaEl: () => ({ querySelector: (s) => (s === '#auditoria-lista' ? cont : null) }),
        _auditoriaItems: [],
        _auditoriaFiltro: 'abc'
      });
      ctx._auditoriaRepintarLista();
      assert.equal(repintados, 1, 'repinta la lista');
      assert.equal(acciones.foco, true, 'devuelve el foco al buscador');
      assert.equal(acciones.sel, 3, 'conserva la posición del cursor');
    } finally { globalThis.document = prevDoc; }
  });

  it('lista vacía muestra el estado vacío', () => {
    const ctx = fakeAuditoria();
    ctx._auditoriaItems = [];
    assert.match(ctx._auditoriaListaHtml(), /VACIO:Sin registros de auditoría/);
  });

  it('carga desde API.getAuditoria y muestra el error con Reintentar', async () => {
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => (s === '#auditoria-lista' ? cont : null) };
    const prevApi = globalThis.API;
    try {
      globalThis.API = { getAuditoria: async () => ({ status: 'success', data: [{ fecha: '2026-03-01T10:00:00.000Z', usuario: 'admin@test.local', accion: 'cambio', entidad: 'Animales', registro_id: 'ZZ TEST-1', detalle: '' }] }) };
      const ctx = fakeAuditoria({ puedeAccederPagina: () => true });
      await ctx.renderAuditoria(el);
      assert.match(cont.innerHTML, /ZZ TEST-1/);
      assert.match(cont.innerHTML, /admin@test\.local/);

      globalThis.API = { getAuditoria: async () => { throw new Error('Endpoint no encontrado'); } };
      const cont2 = { innerHTML: '' };
      const el2 = { innerHTML: '', querySelector: (s) => (s === '#auditoria-lista' ? cont2 : null) };
      const ctx2 = fakeAuditoria({ puedeAccederPagina: () => true });
      await ctx2.renderAuditoria(el2);
      assert.match(cont2.innerHTML, /^VACIO:No se pudo cargar la auditoría:Endpoint no encontrado:Reintentar:recargarAuditoria/);
    } finally { globalThis.API = prevApi; }
  });
});

// ============================================================================
// Backend: visor de auditoría y archivo de casos cerrados
// ============================================================================

describe('Plan A · Backend auditoría y archivo de casos', { skip: OMITIR_BACKEND }, () => {
  it('GET auditoria es solo admin en _canReadEndpoint', () => {
    const { ctx } = montarIntegracion();
    assert.equal(ctx._canReadEndpoint('auditoria', { role: 'admin' }), true);
    for (const rol of ['coordinador', 'voluntario', 'tesoreria', 'consulta', 'sin_acceso']) {
      assert.equal(ctx._canReadEndpoint('auditoria', { role: rol }), false, rol);
    }
  });

  it('auditoriaListar ordena por fecha descendente y respeta el límite', () => {
    const { ctx } = montarIntegracion();
    ctx.getSheet = (cfg) => ctx.SpreadsheetApp.openById(cfg.sheetId).getSheetByName(cfg.sheetName);
    const lista = ctx.auditoriaListar();
    assert.equal(lista.length, 2);
    assert.equal(lista[0].id, 'aud-2', 'la más reciente primero');
    assert.equal(lista[1].id, 'aud-1');
    assert.equal(ctx.auditoriaListar('1').length, 1);
    assert.equal(ctx.auditoriaListar('1')[0].id, 'aud-2');
    assert.equal(ctx.auditoriaListar('abc').length, 2, 'límite no numérico -> por defecto');
  });

  it('auditoriaListar filtra por acción, rango de fechas y texto', () => {
    const { ctx } = montarIntegracion();
    assert.equal(ctx.auditoriaListar('', '', { accion: 'CAMBIO' }).map(x => x.id).join(','), 'aud-2');
    assert.equal(ctx.auditoriaListar('', '', { accion: 'delete' }).map(x => x.id).join(','), 'aud-1');
    assert.equal(ctx.auditoriaListar('', '', { desde: '2026-02-01' }).map(x => x.id).join(','), 'aud-2');
    assert.equal(ctx.auditoriaListar('', '', { hasta: '2026-01-31' }).map(x => x.id).join(','), 'aud-1');
    assert.equal(ctx.auditoriaListar('', '', { q: 'zz test-1' }).map(x => x.id).join(','), 'aud-2');
    assert.equal(ctx.auditoriaListar('', '', { desconocido: 'x' }).map(x => x.id).join(','), 'aud-2,aud-1');
  });

  it('auditoriaArchivarAntiguas_ mueve las filas antiguas a Auditoria_Historico', () => {
    const { ctx, libro } = montarIntegracion();
    const historico = libro.hoja('Auditoria_Historico', ['id', 'fecha', 'usuario', 'uid', 'accion', 'entidad', 'registro_id', 'detalle'], []);
    const abrirOriginal = ctx.SpreadsheetApp.openById;
    ctx.SpreadsheetApp.openById = (id) => ({
      getSheetByName: (n) => (n === 'Auditoria_Historico' ? historico : abrirOriginal(id).getSheetByName(n)),
      insertSheet: () => historico
    });
    const res = ctx.auditoriaArchivarAntiguas_(30);
    assert.equal(res.movidas, 2);
    assert.equal(ctx.readSheet(ctx.CONFIG.sheets.auditoria).length, 0, 'la hoja original queda vacía');
    assert.equal(historico.getDataRange().getValues().length, 3, 'cabecera + 2 filas');
    assert.equal(ctx.auditoriaArchivarAntiguas_(30).movidas, 0, 'idempotente');
  });

  it('_casoArchivar_ marca archivado y archivado_en solo al cerrar', () => {
    const { ctx } = montarIntegracion();
    for (const d of ['finalizada', 'anulado', 'anulada', 'devuelto', 'cancelada', 'FINALIZADA']) {
      const b = { desenlace: d, fecha_cierre: '2026-05-01' };
      ctx._casoArchivar_(b);
      assert.equal(b.archivado, '1', d);
      assert.equal(b.archivado_en, '2026-05-01', d);
    }
    for (const d of ['', 'en_curso', 'pendiente', null, undefined]) {
      const b = { desenlace: d };
      ctx._casoArchivar_(b);
      assert.equal(b.archivado, undefined, String(d));
    }
    const sinFecha = { desenlace: 'finalizada' };
    ctx._casoArchivar_(sinFecha);
    assert.equal(sinFecha.archivado, '1');
    assert.ok(sinFecha.archivado_en, 'ISO por defecto');
  });

  it('update-adopcion y update-acogida guardan archivado al cerrar el caso', () => {
    const { ctx, libro } = montarIntegracion();
    libro.hoja('Adopciones', ['id', 'animal', 'estado', 'desenlace', 'version', 'eliminado'], [
      ['ZZ TEST-AD1', 'ZZ TEST Animal', 'En curso', '', '1', '']
    ]);
    libro.hoja('Acogidas', ['id', 'animal', 'fase', 'desenlace', 'version', 'eliminado'], [
      ['ZZ TEST-AC1', 'ZZ TEST Animal', 'acogida', '', '1', '']
    ]);
    const admin = { role: 'admin', email: 'admin.base@test.local', uid: 'uid-admin' };
    const r = cuerpo(ctx.handlePost('update-adopcion', admin, reqPost('update-adopcion', TOKEN.admin, { id: 'ZZ TEST-AD1', desenlace: 'finalizada', fecha_cierre: '2026-05-02', version: '1' })));
    assert.equal(r.status, 'success');
    const fila = ctx.readSheet(ctx.CONFIG.sheets.adopciones).find(x => String(x.id) === 'ZZ TEST-AD1');
    assert.equal(String(fila.archivado), '1');
    assert.equal(String(fila.archivado_en), '2026-05-02');
    const r2 = cuerpo(ctx.handlePost('update-acogida', admin, reqPost('update-acogida', TOKEN.admin, { id: 'ZZ TEST-AC1', desenlace: 'anulada', fecha_cierre: '2026-05-03', version: '1' })));
    assert.equal(r2.status, 'success');
    const fila2 = ctx.readSheet(ctx.CONFIG.sheets.acogidas).find(x => String(x.id) === 'ZZ TEST-AC1');
    assert.equal(String(fila2.archivado), '1');
    assert.equal(String(fila2.archivado_en), '2026-05-03');
    // Una actualización sin desenlace no archiva.
    const r3 = cuerpo(ctx.handlePost('update-acogida', admin, reqPost('update-acogida', TOKEN.admin, { id: 'ZZ TEST-AC1', motivo_cierre: 'nota posterior', version: '2' })));
    assert.equal(r3.status, 'success');
  });
});

// ============================================================================
// Integración de punta a punta: handleRequest real con token y hojas falsas
// ============================================================================

describe('Plan A · Integración de punta a punta (Code.gs real en vm)', { skip: OMITIR_BACKEND }, () => {
  const get = (ctx, endpoint, token, extra) => cuerpo(ctx.handleRequest(reqGet(endpoint, token, extra), 'GET'));
  const post = (ctx, endpoint, token, body) => cuerpo(ctx.handleRequest(reqPost(endpoint, token, body), 'POST'));

  it('health es público; sin token 401; origen no permitido 403', () => {
    const { ctx } = montarIntegracion();
    assert.deepEqual(get(ctx, 'health', null), { status: 'success', ok: true, service: 'gn-encuestas' });
    const sinToken = cuerpo(ctx.handleRequest({ parameter: { endpoint: 'animales', origin: ORIGEN }, headers: {} }, 'GET'));
    assert.equal(sinToken.error, 'Token no proporcionado');
    const malOrigen = cuerpo(ctx.handleRequest(reqGet('animales', TOKEN.admin, { parameter: { origin: 'https://otro.test' } }), 'GET'));
    assert.equal(malOrigen.error, 'Origen no permitido');
    assert.equal(malOrigen.code, 403);
  });

  it('alta (POST) → lectura (GET) → conflicto 409 → borrado lógico → papelera → restaurar', () => {
    const { ctx } = montarIntegracion();
    const alta = post(ctx, 'animales', TOKEN.admin, { nombre: 'ZZ TEST Luna', estado: 'disponible' });
    assert.equal(alta.status, 'success', JSON.stringify(alta));
    const id = alta.data && alta.data.id;
    assert.ok(id, 'el alta devuelve id');
    assert.equal(String(alta.data.version), '1');

    const lista = get(ctx, 'animales', TOKEN.admin);
    assert.equal(lista.data.length, 1);
    assert.equal(lista.data[0].nombre, 'ZZ TEST Luna');

    // Update correcto con la versión actual.
    const upd = post(ctx, 'update-animal', TOKEN.admin, { id, nombre: 'ZZ TEST Luna 2', version: '1' });
    assert.equal(upd.status, 'success');
    assert.equal(String(upd.data.version), '2');

    // Conflicto: versión vieja -> 409.
    const conf = post(ctx, 'update-animal', TOKEN.admin, { id, nombre: 'ZZ TEST Luna 3', version: '1' });
    assert.equal(conf.status, 'error');
    assert.equal(conf.code, 409);

    // Borrado lógico y papelera (solo admin).
    const del = post(ctx, 'delete-animal', TOKEN.admin, { id });
    assert.equal(del.status, 'success');
    assert.equal(get(ctx, 'animales', TOKEN.admin).data.length, 0);
    const papelera = get(ctx, 'papelera', TOKEN.admin);
    assert.equal(papelera.status, 'success');
    assert.ok(papelera.data.some(x => x.id === id && x.hoja === 'animales'));
    const negado = get(ctx, 'papelera', TOKEN.coord);
    assert.equal(negado.status, 'error');
    assert.equal(negado.code, 403);

    // Restaurar desde la papelera.
    const rest = post(ctx, 'restaurar', TOKEN.admin, { hoja: 'animales', id });
    assert.equal(rest.status, 'success');
    assert.equal(get(ctx, 'animales', TOKEN.admin).data.length, 1);
  });

  it('auditoría: se registra el cambio y el visor devuelve las entradas más recientes (solo admin)', () => {
    const { ctx } = montarIntegracion();
    const alta = post(ctx, 'animales', TOKEN.admin, { nombre: 'ZZ TEST Toby', estado: 'disponible' });
    const id = alta.data.id;
    const upd = post(ctx, 'update-animal', TOKEN.admin, { id, nombre: 'ZZ TEST Toby 2', version: '1' });
    assert.equal(upd.status, 'success');
    const visor = get(ctx, 'auditoria', TOKEN.admin);
    assert.equal(visor.status, 'success');
    assert.equal(visor.data[0].accion, 'cambio', 'la entrada nueva es la primera');
    assert.ok(visor.data.some(x => x.usuario === 'admin.base@test.local' && x.registro_id === id));
    for (const t of [TOKEN.coord, TOKEN.vol, TOKEN.consulta]) {
      const negado = get(ctx, 'auditoria', t);
      assert.equal(negado.status, 'error');
      assert.equal(negado.code, 403);
    }
  });

  it('usuarios y roles: admin guarda, se aplica al siguiente login y no se puede quedar sin admin', () => {
    const { ctx } = montarIntegracion();
    const antes = get(ctx, 'usuarios-roles', TOKEN.admin);
    assert.equal(antes.status, 'success');
    assert.ok(antes.data.usuarios.some(u => u.email === 'vol.base@test.local' && u.rol === 'voluntario'));
    // Admin cambia el rol de voluntario a coordinador.
    const guardado = post(ctx, 'usuario-rol-guardar', TOKEN.admin, { email: 'vol.base@test.local', rol: 'coordinador', activo: true, nombre: 'Vol Test' });
    assert.equal(guardado.status, 'success');
    const vol = guardado.data.usuarios.find(u => u.email === 'vol.base@test.local');
    assert.equal(vol.rol, 'coordinador');
    assert.equal(get(ctx, 'user-profile', TOKEN.vol).role, 'coordinador');
    // El último admin activo no se puede quitar.
    const bloqueo = post(ctx, 'usuario-rol-guardar', TOKEN.admin, { email: 'admin.base@test.local', rol: 'consulta', activo: true });
    assert.equal(bloqueo.status, 'error');
    assert.match(bloqueo.error, /sin ningún administrador activo/);
    // Quitar el cambio devuelve el rol base.
    const quitado = post(ctx, 'usuario-rol-eliminar', TOKEN.admin, { email: 'vol.base@test.local' });
    assert.equal(quitado.status, 'success');
    assert.equal(quitado.data.usuarios.find(u => u.email === 'vol.base@test.local').rol, 'voluntario');
  });

  it('un rol no admin no puede escribir usuarios ni ver auditoría; coordinador lee animales', () => {
    const { ctx } = montarIntegracion();
    for (const t of [TOKEN.coord, TOKEN.vol, TOKEN.consulta]) {
      const r = post(ctx, 'usuario-rol-guardar', t, { email: 'vol.base@test.local', rol: 'admin' });
      assert.equal(r.status, 'error');
      assert.equal(r.code, 403);
      const a = get(ctx, 'auditoria', t);
      assert.equal(a.code, 403);
    }
    assert.equal(get(ctx, 'animales', TOKEN.coord).status, 'success');
    assert.equal(get(ctx, 'animales', TOKEN.consulta).status, 'success');
    assert.equal(get(ctx, 'animales', TOKEN.admin).status, 'success');
  });

  it('sync devuelve versiones y el cambio de datos mueve solo el dominio afectado', () => {
    const { ctx } = montarIntegracion();
    const admin = { role: 'admin', email: 'admin.base@test.local' };
    const antes = cuerpo(ctx.handleGet('sync', admin, { parameter: {} }));
    assert.equal(antes.status, 'success');
    const v0 = antes.version;
    post(ctx, 'animales', TOKEN.admin, { nombre: 'ZZ TEST Sync', estado: 'disponible' });
    const despues = cuerpo(ctx.handleGet('sync', admin, { parameter: {} }));
    assert.notEqual(despues.version, v0, 'la versión global cambia al escribir');
    // Una lectura no mueve la versión.
    get(ctx, 'animales', TOKEN.admin);
    const igual = cuerpo(ctx.handleGet('sync', admin, { parameter: {} }));
    assert.equal(igual.version, despues.version);
  });
});
