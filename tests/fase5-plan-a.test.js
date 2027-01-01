/**
 * Fase 5 de docs/PLAN_SIN_REALTIME.md (Plan A), sin datos reales:
 *   5.1 Gestión de usuarios y roles desde la UI (backend Acceso.gs + pantalla).
 *   5.2 Detección de fotos duplicadas por SHA-256 al subir.
 *   5.3 Etiquetado automático de animales con Groq (normalización y errores).
 *   5.4 Cola de escrituras offline (gn_pending_ops): alta, tope, flush y guardia.
 *   5.5 Prueba de restauración de backup en seco (manifiesto + partes en Drive).
 *
 * Los tests de backend cargan los .gs reales en `vm` con stubs y fixtures
 * falsos; se omiten si `apps-script/` no existe (no se versiona).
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
const RUTA_WEB = path.join(RAIZ, 'apps-script', 'WebPublicaciones.gs');
const RUTA_MANT = path.join(RAIZ, 'apps-script', 'Mantenimiento.gs');
const OMITIR_BACKEND = (fs.existsSync(RUTA_CODE) && fs.existsSync(RUTA_SYNC) && fs.existsSync(RUTA_ACCESO) && fs.existsSync(RUTA_WEB) && fs.existsSync(RUTA_MANT))
  ? false
  : 'Sin apps-script/ completo en este entorno';

const Dashboard = require(path.join(RAIZ, 'src/js/dashboard.js'));
const usuariosMod = require(path.join(RAIZ, 'src/js/dashboard-usuarios.js'));
const backupsMod = require(path.join(RAIZ, 'src/js/dashboard-backups.js'));

// ============================================================================
// 5.1 Usuarios y roles — interfaz
// ============================================================================

function fakeUsuarios(extra = {}) {
  const base = Object.assign({}, usuariosMod);
  return Object.assign(Object.create(Dashboard), base, {
    _esc: (s) => String(s == null ? '' : s),
    _confirm: async () => true,
    showSnackbar: () => {},
    _snackErr: () => {},
    injectIcons: () => {},
    _emptyState: (t, x, b, a) => 'VACIO:' + t + ':' + x + ':' + (b || '') + ':' + (a || ''),
    _sinPermisoPage: (el) => { el.innerHTML = 'SIN_PERMISO'; },
    _screenHead: (o) => '<header>Usuarios y roles' + ((o && o.acciones) || '') + '</header>',
    _usuariosPaginaEl: () => null,
    _el: () => null
  }, extra);
}

describe('Fase 5.1 · Usuarios y roles (UI)', () => {
  it('solo administración puede abrir la página usuarios', () => {
    const roles = ['superadmin', 'admin', 'coordinador', 'voluntario', 'tesoreria', 'consulta', 'sin_acceso'];
    for (const rol of roles) {
      const ctx = Object.create(Dashboard);
      ctx._rolActual = () => rol;
      assert.equal(ctx.puedeAccederPagina('usuarios'), rol === 'admin' || rol === 'superadmin', 'rol ' + rol);
    }
  });

  it('renderUsuarios sin permiso pinta el aviso de sin permiso', async () => {
    const ctx = fakeUsuarios({ puedeAccederPagina: () => false });
    const el = { innerHTML: '' };
    await ctx.renderUsuarios(el);
    assert.equal(el.innerHTML, 'SIN_PERMISO');
  });

  it('lista usuarios con rol traducido, estado y origen', () => {
    const ctx = fakeUsuarios();
    ctx._usuariosRoles = [
      { email: 'admin@test.local', nombre: 'Admin', rol: 'admin', activo: true, origen: 'base', base: null },
      { email: 'coord@test.local', nombre: 'Coord', rol: 'coordinador', activo: true, origen: 'ui', base: { rol: 'voluntario', activo: true, nombre: 'Coord' } },
      { email: 'baja@test.local', nombre: '', rol: 'consulta', activo: false, origen: 'ui', base: null }
    ];
    const html = ctx._usuariosListaHtml();
    assert.match(html, /admin@test\.local/);
    assert.match(html, /Administración/);
    assert.match(html, /Coordinación/);
    assert.match(html, /Revocado/);
    assert.match(html, /Quitar cambio/);
    assert.match(html, /data-action="showUsuarioRolForm"/);
    // El usuario base no ofrece «Quitar cambio»: no tiene override que borrar.
    const filaAdmin = html.split('<tr>').find(f => f.includes('admin@test.local'));
    assert.doesNotMatch(filaAdmin, /Quitar cambio/);
  });

  it('lista vacía muestra el estado vacío', () => {
    const ctx = fakeUsuarios();
    ctx._usuariosRoles = [];
    assert.match(ctx._usuariosListaHtml(), /^VACIO:Sin usuarios configurados/);
  });

  it('formulario de usuario nuevo y de edición', () => {
    const capturado = {};
    const ctx = fakeUsuarios({
      showFormModal: (t, h) => { capturado.titulo = t; capturado.html = h; },
      _usuariosRoles: [{ email: 'coord@test.local', nombre: 'Coord', rol: 'coordinador', activo: true, origen: 'ui' }]
    });
    ctx.showUsuarioRolForm();
    assert.equal(capturado.titulo, 'Nuevo usuario');
    assert.match(capturado.html, /data-submit="saveUsuarioRol"/);
    assert.match(capturado.html, /id="ur-email" value="" required/);
    assert.match(capturado.html, /<option value="consulta" selected>Consulta<\/option>/);
    assert.equal((capturado.html.match(/<option /g) || []).length, 6);

    ctx.showUsuarioRolForm('coord@test.local');
    assert.equal(capturado.titulo, 'Editar usuario');
    assert.match(capturado.html, /value="coord@test\.local" readonly/);
    assert.match(capturado.html, /<option value="coordinador" selected>Coordinación<\/option>/);
  });

  it('saveUsuarioRol llama a la API y refresca la lista', async () => {
    const calls = [];
    const snacks = [];
    let cerrado = 0;
    let repintado = 0;
    const prevApi = globalThis.API;
    globalThis.API = {
      guardarUsuarioRol: async (data) => {
        calls.push(data);
        return { status: 'success', data: { usuarios: [{ email: data.email, nombre: data.nombre, rol: data.rol, activo: data.activo, origen: 'ui' }], roles: ['admin', 'consulta'] } };
      }
    };
    try {
      const campos = {
        'ur-email': { value: ' Nuevo@Test.Local ' },
        'ur-nombre': { value: 'Nuevo' },
        'ur-rol': { value: 'voluntario' },
        'ur-activo': { checked: false }
      };
      const ctx = fakeUsuarios({
        _el: (id) => campos[id] || null,
        showSnackbar: (m, t) => snacks.push([m, t]),
        closeFormModal: () => { cerrado++; },
        _usuariosRepintarLista: () => { repintado++; }
      });
      await ctx.saveUsuarioRol({ preventDefault: () => {} });
      assert.deepEqual(calls, [{ email: 'nuevo@test.local', rol: 'voluntario', nombre: 'Nuevo', activo: false }]);
      assert.equal(cerrado, 1);
      assert.equal(repintado, 1);
      assert.equal(ctx._usuariosRoles[0].email, 'nuevo@test.local');
      assert.deepEqual(ctx._usuariosRolesDisponibles, ['admin', 'consulta']);
      assert.deepEqual(snacks[0], ['Usuario guardado', 'success']);
    } finally { globalThis.API = prevApi; }
  });

  it('saveUsuarioRol valida email y rol sin llamar a la API', async () => {
    let llamadas = 0;
    const snacks = [];
    const prevApi = globalThis.API;
    globalThis.API = { guardarUsuarioRol: async () => { llamadas++; return {}; } };
    try {
      const ctx = fakeUsuarios({
        _el: (id) => ({ 'ur-email': { value: 'no-es-email' }, 'ur-rol': { value: 'admin' }, 'ur-activo': { checked: true } }[id] || null),
        showSnackbar: (m, t) => snacks.push([m, t])
      });
      await ctx.saveUsuarioRol({ preventDefault: () => {} });
      assert.equal(llamadas, 0);
      assert.equal(snacks[0][1], 'warning');
    } finally { globalThis.API = prevApi; }
  });

  it('saveUsuarioRol muestra el error del backend sin cerrar el formulario', async () => {
    let cerrado = 0;
    const errores = [];
    const prevApi = globalThis.API;
    globalThis.API = { guardarUsuarioRol: async () => { throw new Error('No se puede guardar: el sistema quedaría sin ningún administrador activo'); } };
    try {
      const ctx = fakeUsuarios({
        _el: (id) => ({ 'ur-email': { value: 'a@test.local' }, 'ur-rol': { value: 'consulta' }, 'ur-nombre': { value: '' }, 'ur-activo': { checked: true } }[id] || null),
        closeFormModal: () => { cerrado++; },
        _snackErr: (err, base) => errores.push([base, err.message])
      });
      await ctx.saveUsuarioRol({ preventDefault: () => {} });
      assert.equal(cerrado, 0);
      assert.equal(errores.length, 1);
      assert.match(errores[0][1], /sin ningún administrador activo/);
    } finally { globalThis.API = prevApi; }
  });

  it('eliminarUsuarioRol confirma, llama a la API y refresca', async () => {
    const calls = [];
    const snacks = [];
    let confirmado = '';
    const prevApi = globalThis.API;
    globalThis.API = {
      eliminarUsuarioRol: async (email) => {
        calls.push(email);
        return { status: 'success', data: { usuarios: [{ email: 'coord@test.local', nombre: 'Coord', rol: 'voluntario', activo: true, origen: 'base' }], roles: ['admin', 'voluntario'] } };
      }
    };
    try {
      const ctx = fakeUsuarios({
        _usuariosRoles: [{ email: 'coord@test.local', nombre: 'Coord', rol: 'coordinador', activo: false, origen: 'ui', base: { rol: 'voluntario', activo: true, nombre: 'Coord' } }],
        _confirm: async (msg) => { confirmado = msg; return true; },
        showSnackbar: (m, t) => snacks.push([m, t])
      });
      await ctx.eliminarUsuarioRol('Coord@Test.Local');
      assert.match(confirmado, /Voluntariado/);
      assert.deepEqual(calls, ['coord@test.local']);
      assert.equal(ctx._usuariosRoles[0].origen, 'base');
      assert.deepEqual(snacks[0], ['Cambios del usuario quitados', 'success']);
    } finally { globalThis.API = prevApi; }
  });

  it('la pantalla tiene dos pestañas (Usuarios y Roles) y la vista de Roles es profesional', async () => {
    const ctx = fakeUsuarios({
      puedeAccederPagina: () => true,
      _usuariosRoles: [{ email: 'admin@test.local', nombre: 'Admin', rol: 'admin', activo: true, origen: 'base', base: null }],
      _rolesPermisosRoles: [
        { id: 'admin', nombre: 'Administración', base: 'admin', protegido: true, modulos: { animales: { ver: true, crear: true, editar: true, eliminar: true } } },
        { id: 'educador', nombre: 'Educador/a', base: 'voluntario', guardado: true, modulos: { animales: { ver: true, crear: true, editar: false, eliminar: false }, socios: { ver: false } } }
      ],
      _rolesPermisosModulos: [{ id: 'dashboard', nombre: 'Inicio' }, { id: 'animales', nombre: 'Animales' }, { id: 'socios', nombre: 'Socios' }]
    });
    const el = { innerHTML: '', querySelector: () => null };
    await ctx.renderUsuarios(el);
    const html = el.innerHTML;
    assert.match(html, /role="tablist"/);
    assert.match(html, /role="tab" id="usuarios-tab-usuarios"[^>]*data-action="usuariosTab" data-arg0="usuarios"/);
    assert.match(html, /role="tab" id="usuarios-tab-roles"[^>]*data-action="usuariosTab" data-arg0="roles"/);
    assert.match(html, /id="usuarios-panel-usuarios"[^>]*role="tabpanel"/);
    assert.match(html, /id="usuarios-panel-roles"[^>]*role="tabpanel"[^>]*hidden/);
    assert.match(html, /id="usuarios-lista"/);
    assert.match(html, /id="roles-permisos-lista"/);
    const vista = ctx._rolesPermisosVistaHtml();
    assert.match(vista, /us-rkpi-value/);
    assert.match(vista, /class="us-role" data-rol="educador"/);
    assert.match(vista, /Personalizado/);
    assert.match(vista, /Protegido/);
    assert.match(vista, /data-action="showRolPermisosForm" data-arg0="educador"/);
    assert.match(vista, /data-action="eliminarRolPermisos" data-arg0="educador"/);
    assert.match(vista, /us-matriz/);
    const sinRoles = fakeUsuarios({ _rolesPermisosRoles: [] });
    assert.match(sinRoles._rolesPermisosVistaHtml(), /^VACIO:Sin roles cargados/);
  });

  it('un rol protegido no ofrece editar ni eliminar y muestra el bloqueo', () => {
    const ctx = fakeUsuarios({
      _rolesPermisosRoles: [
        { id: 'admin', nombre: 'Administración', base: 'admin', protegido: true, modulos: { animales: { ver: true, crear: true, editar: true, eliminar: true } } },
        { id: 'educador', nombre: 'Educador/a', base: 'voluntario', guardado: true, modulos: { animales: { ver: true, crear: true, editar: false, eliminar: false } } }
      ],
      _rolesPermisosModulos: [{ id: 'dashboard', nombre: 'Inicio' }, { id: 'animales', nombre: 'Animales' }]
    });
    const vista = ctx._rolesPermisosVistaHtml();
    const filaProtegido = vista.split('<article class="us-role"').find(f => f.includes('data-rol="admin"'));
    assert.ok(filaProtegido, 'fila del rol protegido presente');
    assert.doesNotMatch(filaProtegido, /showRolPermisosForm/);
    assert.doesNotMatch(filaProtegido, /eliminarRolPermisos/);
    assert.match(filaProtegido, /us-role-lock/);
    const filaPersonalizado = vista.split('<article class="us-role"').find(f => f.includes('data-rol="educador"'));
    assert.match(filaPersonalizado, /showRolPermisosForm/);
    assert.match(filaPersonalizado, /eliminarRolPermisos/);
  });

  it('Herramientas usa un icono propio para cada pantalla', () => {
    global.Icons = require('../src/js/icons.js');
    const cont = { innerHTML: '' };
    const d = Object.create(Dashboard);
    d._currentUser = () => ({ role: 'admin' });
    d.injectIcons = () => {};
    d.renderHerramientas(cont);
    const porPagina = {};
    cont.innerHTML.split('<a class="tools-card"').slice(1).forEach(trozo => {
      const p = trozo.match(/data-tool-page="([a-z-]+)"/);
      const svg = trozo.match(/<svg[^>]*>([\s\S]*?)<\/svg>/);
      if (p && svg) porPagina[p[1]] = svg[1];
    });
    assert.ok(Object.keys(porPagina).length >= 5);
    assert.match(cont.innerHTML, /data-tool-page="irun"[\s\S]*?<path d="M3 21h18"/);
    assert.match(cont.innerHTML, /data-tool-page="milanuncios"[\s\S]*?<path d="M3 11l18-6v14l-18-6z"/);
    assert.match(cont.innerHTML, /data-tool-page="auditoria"[\s\S]*?<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/);
    const unicos = new Set(Object.values(porPagina));
    assert.equal(unicos.size, Object.keys(porPagina).length, 'cada herramienta debe tener un icono distinto');
  });

  it('la pantalla está enrutada, en el menú y en caché', () => {
    const dash = leer('src/js/dashboard.js');
    const html = leer('src/index.html');
    const app = leer('src/js/app.js');
    const sw = leer('src/sw.js');
    assert.match(dash, /usuarios: \(\) => this\.renderUsuarios\(el\)/);
    assert.match(dash, /page: 'usuarios', title: 'Usuarios y roles'/);
    assert.match(dash, /require\('\.\/dashboard-usuarios\.js'\)/);
    assert.match(html, /<div id="page-usuarios" class="page"><\/div>/);
    assert.match(html, /<script defer src="js\/dashboard-usuarios\.js"><\/script>/);
    assert.match(html, /data-page="usuarios"/);
    assert.match(app, /'backups', 'papelera', 'usuarios', 'auditoria'\]/);
    assert.match(app, /usuarios: 'Usuarios y roles'/);
    assert.match(sw, /'\.\/js\/dashboard-usuarios\.js'/);
    assert.match(sw, /const CACHE_NAME = 'gn-encuestas-v1127';/);
  });
});

// ============================================================================
// 5.1 Usuarios y roles — backend (Acceso.gs)
// ============================================================================

function montarAcceso() {
  const store = {};
  const ctx = {
    Logger: { log: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
        setProperty: (k, v) => { store[k] = String(v); }
      })
    },
    CONFIG: { ADMIN_EMAILS: ['admin.config@test.local'], ROLES: { ADMIN: 'admin' } },
    console
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(leer('apps-script/Acceso.gs'), ctx, { filename: 'Acceso.gs' });
  // Fixtures falsos: nunca se usan los emails reales de Acceso.gs en los tests.
  ctx.ROLES_USUARIOS = {
    'admin.base@test.local': { rol: 'admin', activo: true, nombre: 'Admin Base' },
    'coord.base@test.local': { rol: 'coordinador', activo: true, nombre: 'Coord Base' },
    'revocado.base@test.local': { rol: 'consulta', activo: false, nombre: 'Revocado Base' }
  };
  return { ctx, store };
}

describe('Fase 5.1 · Usuarios y roles (Acceso.gs)', { skip: fs.existsSync(RUTA_ACCESO) ? false : 'Sin apps-script/Acceso.gs' }, () => {
  it('resuelve el rol base y los no listados quedan sin acceso', () => {
    const { ctx } = montarAcceso();
    assert.equal(ctx.resolverRolUsuario(null, 'admin.base@test.local'), 'admin');
    assert.equal(ctx.resolverRolUsuario(null, 'coord.base@test.local'), 'coordinador');
    assert.equal(ctx.resolverRolUsuario(null, 'revocado.base@test.local'), 'sin_acceso');
    assert.equal(ctx.resolverRolUsuario(null, 'desconocido@test.local'), 'sin_acceso');
    assert.equal(ctx.resolverRolUsuario(null, ''), null);
  });

  it('guarda un cambio desde la UI, lo aplica y permite revocarlo', () => {
    const { ctx, store } = montarAcceso();
    const admin = { email: 'admin.base@test.local' };
    const r = ctx.usuarioRolGuardar({ email: 'Coord.Base@Test.Local', rol: 'voluntario', activo: true, nombre: 'Coord Nueva' }, admin);
    assert.equal(r.status, 'success');
    assert.equal(ctx.resolverRolUsuario(null, 'coord.base@test.local'), 'voluntario');
    const guardado = JSON.parse(store.ROLES_USUARIOS_UI);
    assert.equal(guardado['coord.base@test.local'].rol, 'voluntario');
    assert.equal(guardado['coord.base@test.local'].actualizado_por, 'admin.base@test.local');
    // Revocar sin borrar
    ctx.usuarioRolGuardar({ email: 'coord.base@test.local', rol: 'voluntario', activo: false }, admin);
    assert.equal(ctx.resolverRolUsuario(null, 'coord.base@test.local'), 'sin_acceso');
    // Alta de un email que no está en la lista base
    const alta = ctx.usuarioRolGuardar({ email: 'nuevo@test.local', rol: 'consulta', activo: true }, admin);
    assert.equal(alta.status, 'success');
    assert.equal(ctx.resolverRolUsuario(null, 'nuevo@test.local'), 'consulta');
  });

  it('rechaza email inválido y rol desconocido', () => {
    const { ctx } = montarAcceso();
    assert.equal(ctx.usuarioRolGuardar({ email: 'no-es-email', rol: 'consulta' }, {}).status, 'error');
    const r = ctx.usuarioRolGuardar({ email: 'coord.base@test.local', rol: 'inexistente' }, {});
    assert.equal(r.status, 'error');
    assert.match(r.error, /Rol no válido/);
  });

  it('no permite quedar sin ningún administrador activo', () => {
    const { ctx, store } = montarAcceso();
    ctx.CONFIG.ADMIN_EMAILS = [];
    ctx.ROLES_USUARIOS = {
      'admin.base@test.local': { rol: 'admin', activo: true, nombre: 'Admin Base' },
      'coord.base@test.local': { rol: 'coordinador', activo: true, nombre: 'Coord Base' }
    };
    const r1 = ctx.usuarioRolGuardar({ email: 'admin.base@test.local', rol: 'consulta', activo: true }, { email: 'admin.base@test.local' });
    assert.equal(r1.status, 'error');
    assert.match(r1.error, /sin ningún administrador activo/);
    const r2 = ctx.usuarioRolGuardar({ email: 'admin.base@test.local', rol: 'admin', activo: false }, { email: 'admin.base@test.local' });
    assert.equal(r2.status, 'error');
    assert.equal(store.ROLES_USUARIOS_UI, undefined);
    // Rebajar a otro admin sí se permite si queda alguno activo
    const r3 = ctx.usuarioRolGuardar({ email: 'coord.base@test.local', rol: 'admin', activo: true }, { email: 'admin.base@test.local' });
    assert.equal(r3.status, 'success');
    const r4 = ctx.usuarioRolGuardar({ email: 'admin.base@test.local', rol: 'coordinador', activo: true }, { email: 'admin.base@test.local' });
    assert.equal(r4.status, 'success');
    assert.equal(ctx.resolverRolUsuario(null, 'admin.base@test.local'), 'coordinador');
    assert.equal(ctx.resolverRolUsuario(null, 'coord.base@test.local'), 'admin');
  });

  it('lista usuarios efectivos con origen y rol base', () => {
    const { ctx } = montarAcceso();
    ctx.usuarioRolGuardar({ email: 'coord.base@test.local', rol: 'tesoreria', activo: true, nombre: 'Coord Base' }, { email: 'admin.base@test.local' });
    const res = ctx.usuariosRolesListar();
    assert.equal(res.status, 'success');
    assert.deepEqual(Array.from(res.data.roles), ['superadmin', 'admin', 'coordinador', 'voluntario', 'tesoreria', 'consulta']);
    const porEmail = Object.fromEntries(res.data.usuarios.map(u => [u.email, u]));
    assert.equal(porEmail['admin.base@test.local'].origen, 'base');
    assert.equal(porEmail['admin.config@test.local'].origen, 'config');
    assert.equal(porEmail['coord.base@test.local'].origen, 'ui');
    assert.equal(porEmail['coord.base@test.local'].rol, 'tesoreria');
    assert.equal(porEmail['coord.base@test.local'].base.rol, 'coordinador');
  });

  it('elimina un cambio de la UI y vuelve al rol base; protege al último admin', () => {
    const { ctx } = montarAcceso();
    assert.equal(ctx.usuarioRolEliminar({ email: 'coord.base@test.local' }, {}).status, 'error');
    ctx.usuarioRolGuardar({ email: 'coord.base@test.local', rol: 'voluntario', activo: true }, { email: 'admin.base@test.local' });
    const res = ctx.usuarioRolEliminar({ email: 'coord.base@test.local' }, { email: 'admin.base@test.local' });
    assert.equal(res.status, 'success');
    assert.equal(ctx.resolverRolUsuario(null, 'coord.base@test.local'), 'coordinador');
    ctx.ROLES_USUARIOS = { 'coord.base@test.local': { rol: 'coordinador', activo: true } };
    ctx.CONFIG.ADMIN_EMAILS = [];
    ctx.usuarioRolGuardar({ email: 'admin.nuevo@test.local', rol: 'admin', activo: true }, {});
    const bloqueado = ctx.usuarioRolEliminar({ email: 'admin.nuevo@test.local' }, {});
    assert.equal(bloqueado.status, 'error');
    assert.match(bloqueado.error, /sin ningún administrador activo/);
  });

  it('tolera una propiedad ROLES_USUARIOS_UI corrupta', () => {
    const { ctx, store } = montarAcceso();
    store.ROLES_USUARIOS_UI = '{no es json';
    assert.equal(ctx.resolverRolUsuario(null, 'admin.base@test.local'), 'admin');
    assert.equal(ctx.usuariosRolesListar().data.usuarios.length, 4);
  });
});

// ============================================================================
// Backend común (Code.gs + SyncComun.gs en vm)
// ============================================================================

function montarBackend(extra = {}) {
  const updates = [];
  const sheetData = extra.sheetData || null;
  const propsStore = Object.assign({}, extra.props || {});
  const ctx = {
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({ _txt: txt, getContent: () => txt, setMimeType() { return this; } })
    },
    Logger: { log: () => {} },
    Utilities: {
      formatDate: (d) => new Date(d).toISOString().slice(0, 19).replace('T', ' '),
      getUuid: () => 'uuid-test',
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      computeDigest: (alg, bytes) => {
        const buf = Buffer.from(bytes.map(b => (Number(b) < 0 ? Number(b) + 256 : Number(b))));
        const dig = crypto.createHash('sha256').update(buf).digest();
        return Array.from(dig).map(b => (b > 127 ? b - 256 : b));
      },
      base64Decode: (b64) => Array.from(Buffer.from(b64, 'base64')),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name })
    },
    Session: { getScriptTimeZone: () => 'Europe/Madrid' },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (Object.prototype.hasOwnProperty.call(propsStore, k) ? propsStore[k] : null), setProperty: (k, v) => { propsStore[k] = String(v); }, getProperties: () => ({}) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
    SpreadsheetApp: {
      openById: () => ({
        getSheetByName: (n) => (extra.hojas && extra.hojas[n]) || null,
        getSheets: () => [],
        getSpreadsheetTimeZone: () => 'Europe/Madrid'
      })
    },
    ScriptApp: { WeekDay: { MONDAY: 1 }, newTrigger: () => ({}) },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'anyone' },
      Permission: { VIEW: 'view' },
      getFolderById: () => ({ createFile: () => { throw new Error('sin carpeta'); } })
    },
    CONFIG: {
      sheets: {
        animales: { sheetId: 'ss-animales', sheetName: 'Animales' },
        socios: { sheetId: 'ss-socios', sheetName: 'Socios' }
      },
      DRIVE_ANIMALES_FOLDER_ID: 'carpeta-test',
      MAX_UPLOAD_BYTES: 5 * 1024 * 1024
    },
    console
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(leer('apps-script/Code.gs'), ctx, { filename: 'Code.gs' });
  vm.runInContext(leer('apps-script/SyncComun.gs'), ctx, { filename: 'SyncComun.gs' });
  vm.runInContext(leer('apps-script/Acceso.gs'), ctx, { filename: 'Acceso.gs' });
  // Fixtures falsos: nunca se usan los emails reales de Acceso.gs en los tests.
  ctx.ROLES_USUARIOS = {
    'admin.base@test.local': { rol: 'admin', activo: true, nombre: 'Admin Base' },
    'coord.base@test.local': { rol: 'coordinador', activo: true, nombre: 'Coord Base' }
  };
  ctx.CONFIG.ADMIN_EMAILS = [];
  ctx.CONFIG.ROLES = { ADMIN: 'admin' };
  return { ctx, updates, sheetData, propsStore };
}

// Lee la respuesta de un handler (jsonResponse devuelve un objeto con getContent).
function cuerpoRes(cc) {
  return JSON.parse(cc.getContent());
}

describe('Fase 5 · Endpoints y permisos (Code.gs + SyncComun.gs)', { skip: OMITIR_BACKEND }, () => {
  it('usuarios-roles y backup-probar-restauracion son solo admin en lectura', () => {
    const { ctx } = montarBackend();
    for (const ep of ['usuarios-roles', 'backup-probar-restauracion']) {
      assert.equal(ctx._canReadEndpoint(ep, { role: 'admin' }), true, ep + ' admin');
      for (const rol of ['coordinador', 'voluntario', 'tesoreria', 'consulta', 'sin_acceso']) {
        assert.equal(ctx._canReadEndpoint(ep, { role: rol }), false, ep + ' ' + rol);
      }
    }
  });

  it('etiquetar-animal permite a voluntariado; usuarios solo a admin', () => {
    const { ctx } = montarBackend();
    assert.equal(ctx._canWriteEndpoint('etiquetar-animal', { role: 'voluntario' }), true);
    assert.equal(ctx._canWriteEndpoint('etiquetar-animal', { role: 'admin' }), true);
    assert.equal(ctx._canWriteEndpoint('etiquetar-animal', { role: 'consulta' }), false);
    assert.equal(ctx._canWriteEndpoint('etiquetar-animal', { role: 'sin_acceso' }), false);
    for (const ep of ['usuario-rol-guardar', 'usuario-rol-eliminar']) {
      assert.equal(ctx._canWriteEndpoint(ep, { role: 'admin' }), true, ep + ' admin');
      for (const rol of ['coordinador', 'voluntario', 'tesoreria', 'consulta']) {
        assert.equal(ctx._canWriteEndpoint(ep, { role: rol }), false, ep + ' ' + rol);
      }
    }
  });

  it('los endpoints nuevos están excluidos del mapa de versiones sync', () => {
    const { ctx } = montarBackend();
    for (const ep of ['etiquetar-animal', 'usuario-rol-guardar', 'usuario-rol-eliminar']) {
      assert.equal(ctx.DATA_ENDPOINTS_EXCLUIDOS[ep], 1, ep);
    }
    const code = leer('apps-script/Code.gs');
    for (const ep of ['usuarios-roles', 'etiquetar-animal', 'usuario-rol-guardar', 'usuario-rol-eliminar']) {
      assert.match(code, new RegExp("case '" + ep + "'"), ep);
    }
    // Restauración de backup activa (v1084): preflight, estado, inicio y pasos.
    for (const ep of ['backup-probar-restauracion', 'backup-restauracion-estado', 'backup-restaurar', 'backup-restaurar-paso']) {
      assert.match(code, new RegExp("case '" + ep + "'"), ep);
    }
    for (const ep of ['backup-restaurar', 'backup-restaurar-paso']) {
      assert.equal(ctx.DATA_ENDPOINTS_EXCLUIDOS[ep], 1, ep + ' excluido');
      assert.equal(ctx._canWriteEndpoint(ep, { role: 'admin' }), true, ep + ' admin');
      assert.equal(ctx._canWriteEndpoint(ep, { role: 'coordinador' }), false, ep + ' coordinador');
    }
    assert.equal(ctx._canReadEndpoint('backup-restauracion-estado', { role: 'admin' }), true);
    assert.equal(ctx._canReadEndpoint('backup-restauracion-estado', { role: 'coordinador' }), false);
    assert.match(code, /code: _uf\.code \|\| ''/);
  });

  it('despacho real GET usuarios-roles: admin 200 con lista; no admin 403', () => {
    const { ctx } = montarBackend();
    const admin = { role: 'admin', email: 'admin.base@test.local' };
    const ok = cuerpoRes(ctx.handleGet('usuarios-roles', admin, { parameter: {} }));
    assert.equal(ok.status, 'success');
    const emails = ok.data.usuarios.map(u => u.email);
    assert.ok(emails.includes('admin.base@test.local'));
    assert.ok(emails.includes('coord.base@test.local'));
    assert.ok(!emails.some(e => e.indexOf('@correo.com') !== -1), 'sin emails reales en fixtures');
    assert.deepEqual(ok.data.roles, ['superadmin', 'admin', 'coordinador', 'voluntario', 'tesoreria', 'consulta']);
    for (const rol of ['coordinador', 'voluntario', 'tesoreria', 'consulta', 'sin_acceso']) {
      const r = cuerpoRes(ctx.handleGet('usuarios-roles', { role: rol, email: rol + '@test.local' }, { parameter: {} }));
      assert.equal(r.status, 'error', rol);
      assert.equal(r.code, 403, rol);
    }
    // El endpoint GET tampoco se puede invocar por POST ni por otros métodos.
    const post = cuerpoRes(ctx.handlePost('usuarios-roles', admin, { postData: { contents: '{}' } }));
    assert.equal(post.code, 404);
  });

  it('si falta Acceso.gs en el despliegue, los endpoints de usuarios responden 500 explicado (no revientan)', () => {
    const { ctx } = montarBackend();
    const admin = { role: 'admin', email: 'admin.base@test.local' };
    ctx.usuariosRolesListar = undefined;
    ctx.usuarioRolGuardar = undefined;
    ctx.usuarioRolEliminar = undefined;
    const g = cuerpoRes(ctx.handleGet('usuarios-roles', admin, { parameter: {} }));
    assert.equal(g.status, 'error');
    assert.equal(g.code, 500);
    assert.match(g.error, /Acceso\.gs/);
    for (const ep of ['usuario-rol-guardar', 'usuario-rol-eliminar']) {
      const r = cuerpoRes(ctx.handlePost(ep, admin, { postData: { contents: '{}' } }));
      assert.equal(r.status, 'error', ep);
      assert.equal(r.code, 500, ep);
      assert.match(r.error, /Acceso\.gs/, ep);
    }
  });

  it('despacho real POST usuario-rol-guardar / eliminar: solo admin, sin bump de sync', () => {
    const { ctx, propsStore } = montarBackend();
    const admin = { role: 'admin', email: 'admin.base@test.local' };
    const post = (ep, user, body) => cuerpoRes(ctx.handlePost(ep, user, { postData: { contents: JSON.stringify(body || {}) } }));
    for (const rol of ['coordinador', 'voluntario', 'tesoreria', 'consulta', 'sin_acceso']) {
      for (const ep of ['usuario-rol-guardar', 'usuario-rol-eliminar']) {
        const r = post(ep, { role: rol, email: rol + '@test.local' }, { email: 'coord.base@test.local', rol: 'consulta', activo: true });
        assert.equal(r.status, 'error', ep + ' ' + rol);
        assert.equal(r.code, 403, ep + ' ' + rol);
      }
    }
    const g = post('usuario-rol-guardar', admin, { email: 'coord.base@test.local', rol: 'voluntario', activo: false, nombre: 'Coord' });
    assert.equal(g.status, 'success');
    assert.ok(g.data.usuarios.some(u => u.email === 'coord.base@test.local' && u.rol === 'voluntario' && u.activo === false && u.origen === 'ui'));
    const guardado = JSON.parse(propsStore.ROLES_USUARIOS_UI);
    assert.equal(guardado['coord.base@test.local'].actualizado_por, 'admin.base@test.local');
    // Voluntariado puede etiquetar; consulta no.
    const rErr = post('usuario-rol-eliminar', admin, { email: 'coord.base@test.local' });
    assert.equal(rErr.status, 'success');
    assert.equal(JSON.parse(propsStore.ROLES_USUARIOS_UI)['coord.base@test.local'], undefined);
    // Un error de validación del módulo vuelve como status error (HTTP 200 con status).
    const malo = post('usuario-rol-guardar', admin, { email: 'no-es-email', rol: 'consulta' });
    assert.equal(malo.status, 'error');
    assert.equal(malo.code, undefined);
    // El último admin no se puede quitar desde la API.
    const sinAdmin = post('usuario-rol-guardar', admin, { email: 'admin.base@test.local', rol: 'consulta', activo: true });
    assert.equal(sinAdmin.status, 'error');
    assert.match(sinAdmin.error, /sin ningún administrador activo/);
    assert.equal(ctx.handlePost('usuario-rol-guardar', admin, { postData: { contents: '{no-json' } }).getContent().indexOf('status'), 2);
  });

  it('la pantalla de usuarios muestra el error si el backend desplegado es antiguo', async () => {
    // Despliegue actual (v357): los endpoints de usuarios devuelven 404.
    const prevApi = globalThis.API;
    let contHtml = '';
    const cont = { set innerHTML(v) { contHtml = v; }, get innerHTML() { return contHtml; } };
    const el = { querySelector: (sel) => (sel === '#usuarios-lista' ? cont : null) };
    globalThis.API = {
      getUsuariosRoles: async () => {
        const e = new Error('Endpoint no encontrado');
        e.status = 'error';
        e.code = 404;
        throw e;
      }
    };
    try {
      const ctx = fakeUsuarios();
      await ctx._cargarUsuarios(el);
      assert.match(contHtml, /VACIO:No se pudieron cargar los usuarios:Endpoint no encontrado:Reintentar:recargarUsuarios/);
      assert.equal(ctx._usuariosCargando, false);
    } finally { globalThis.API = prevApi; }
  });
});

// ============================================================================
// 5.2 Fotos duplicadas (hash SHA-256)
// ============================================================================

function hojaFalsa(headers, filas) {
  const values = [headers.slice()].concat(filas.map(f => f.slice()));
  const range = { getValues: () => values.map(r => r.slice()) };
  return {
    getLastRow: () => values.length,
    getLastColumn: () => headers.length,
    getRange: () => range,
    _values: values
  };
}

describe('Fase 5.2 · Fotos duplicadas por hash', { skip: OMITIR_BACKEND }, () => {
  const sha256Hex = (texto) => crypto.createHash('sha256').update(Buffer.from(texto)).digest('hex');

  it('_fotoHashSha256_ devuelve el SHA-256 hexadecimal correcto', () => {
    const { ctx } = montarBackend();
    const bytes = Array.from(Buffer.from('foto-de-prueba'));
    assert.equal(ctx._fotoHashSha256_(bytes), sha256Hex('foto-de-prueba'));
    assert.match(ctx._fotoHashSha256_(bytes), /^[0-9a-f]{64}$/);
  });

  it('detecta duplicados en foto_hash y foto_original_hash e ignora eliminados y al mismo animal', () => {
    const h1 = sha256Hex('foto-uno');
    const h2 = sha256Hex('foto-dos');
    const h3 = sha256Hex('foto-eliminada');
    const hoja = hojaFalsa(
      ['id', 'nombre', 'foto_hash', 'foto_original_hash', 'eliminado'],
      [
        ['a1', 'Luna', h1, '', ''],
        ['a2', 'Toby', '', h2, ''],
        ['a3', 'Borrado', h3, '', '1']
      ]
    );
    const { ctx } = montarBackend();
    ctx.getSheet = () => hoja;
    assert.deepEqual({ ...ctx._buscarAnimalPorFotoHash_(h1, '') }, { id: 'a1', nombre: 'Luna' });
    assert.deepEqual({ ...ctx._buscarAnimalPorFotoHash_(h2, '') }, { id: 'a2', nombre: 'Toby' });
    assert.equal(ctx._buscarAnimalPorFotoHash_(h3, ''), null);
    assert.equal(ctx._buscarAnimalPorFotoHash_(h1, 'a1'), null);
    assert.equal(ctx._buscarAnimalPorFotoHash_(sha256Hex('otra'), ''), null);
    assert.equal(ctx._buscarAnimalPorFotoHash_('', ''), null);
  });

  it('sin columna de hash no hay falsos positivos', () => {
    const hoja = hojaFalsa(['id', 'nombre'], [['a1', 'Luna']]);
    const { ctx } = montarBackend();
    ctx.getSheet = () => hoja;
    assert.equal(ctx._buscarAnimalPorFotoHash_(sha256Hex('x'), ''), null);
  });

  it('uploadFotoAnimal rechaza la foto duplicada con FOTO_DUPLICADA y no sube nada', () => {
    const base64 = Buffer.from('foto-repetida').toString('base64');
    const h = sha256Hex('foto-repetida');
    const hoja = hojaFalsa(
      ['id', 'nombre', 'foto_hash', 'foto_original_hash', 'eliminado'],
      [['a1', 'Luna', '', h, '']]
    );
    let creados = 0;
    const { ctx, updates } = montarBackend();
    ctx.getSheet = () => hoja;
    ctx.carpetaAnimalMedia = () => ({ createFile: () => { creados++; return { getId: () => 'f1', getUrl: () => 'https://drive.test/f1', setSharing: () => {} }; } });
    ctx.updateSheetRow = (sheet, id, data) => { updates.push({ sheet, id, data }); };
    const r = ctx.uploadFotoAnimal({ foto_base64: base64, mime_type: 'image/jpeg', nombre: 'foto.jpg', animal_id: 'a9' }, { role: 'voluntario' });
    assert.equal(r.error, 'Esta foto ya está subida en el animal «Luna».');
    assert.equal(r.code, 'FOTO_DUPLICADA');
    assert.equal(r.animal_id, 'a1');
    assert.equal(creados, 0);
    assert.equal(updates.length, 0);
  });

  it('uploadFotoAnimal sube, devuelve hash y lo guarda si la ficha existe', () => {
    const base64 = Buffer.from('foto-nueva').toString('base64');
    const h = sha256Hex('foto-nueva');
    const hoja = hojaFalsa(['id', 'nombre', 'foto_hash', 'foto_original_hash', 'eliminado'], [['a1', 'Luna', '', '', '']]);
    const { ctx, updates } = montarBackend();
    ctx.getSheet = () => hoja;
    ctx.carpetaAnimalMedia = () => ({ createFile: () => ({ getId: () => 'file-1', getUrl: () => 'https://drive.test/file-1', setSharing: () => {} }) });
    ctx.updateSheetRow = (sheet, id, data) => { updates.push({ sheet, id, data }); };
    const r = ctx.uploadFotoAnimal({ foto_base64: base64, mime_type: 'image/jpeg', nombre: 'foto.jpg', animal_id: 'a1', animal_nombre: 'Luna' }, { role: 'voluntario' });
    assert.equal(r.fileId, 'file-1');
    assert.equal(r.hash, h);
    assert.equal(r.webContentLink, 'https://drive.google.com/uc?id=file-1&export=download');
    assert.equal(updates.length, 1);
    assert.equal(updates[0].id, 'a1');
    assert.equal(updates[0].data.foto_hash, h);
    // La misma foto para el mismo animal no es duplicado.
    const misma = ctx.uploadFotoAnimal({ foto_base64: base64, mime_type: 'image/jpeg', nombre: 'foto2.jpg', animal_id: 'a1' }, { role: 'voluntario' });
    assert.equal(misma.fileId, 'file-1');
  });

  it('el frontend guarda foto_hash y foto_original_hash al subir fotos', () => {
    const dash = leer('src/js/dashboard.js');
    assert.match(dash, /if \(original\.data\.hash\) \{/);
    assert.match(dash, /data\.foto_hash = original\.data\.hash;/);
    assert.match(dash, /data\.foto_original_hash = original\.data\.hash;/);
    assert.match(dash, /if \(up\.data\.hash\) data\.foto_hash = up\.data\.hash;/);
  });
});

// ============================================================================
// 5.3 Etiquetado automático con Groq
// ============================================================================

function montarWeb(extra = {}) {
  const props = Object.assign({}, extra.props || {});
  const ctx = {
    Logger: { log: () => {} },
    Utilities: { formatDate: (d) => new Date(d).toISOString() },
    Session: { getScriptTimeZone: () => 'Europe/Madrid' },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
    CONFIG: Object.assign({ BACKUP_DRIVE_FOLDER_ID: 'carpeta-backups' }, extra.config || {}),
    UrlFetchApp: extra.UrlFetchApp || { fetch: () => { throw new Error('fetch no debería llamarse'); } },
    console
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(leer('apps-script/WebPublicaciones.gs'), ctx, { filename: 'WebPublicaciones.gs' });
  return { ctx, props };
}

describe('Galería ordenada · vídeos con order', { skip: OMITIR_BACKEND }, () => {
  it('webVideosSeguros conserva order numérico y lo omite si falta', () => {
    const { ctx } = montarWeb();
    const out = ctx.webVideosSeguros([
      { title: 'A', url: 'https://youtu.be/a', provider: 'youtube', order: 0.5, extra: 'no sale' },
      { title: 'B', url: 'https://youtu.be/b', provider: 'youtube' }
    ]);
    assert.equal(out.length, 2);
    assert.equal(out[0].order, 0.5);
    assert.ok(!('extra' in out[0]));
    assert.ok(!('order' in out[1]));
  });

  it('webNormalizarFicha conserva order en los vídeos de la ficha', () => {
    const { ctx } = montarWeb();
    const f = ctx.webNormalizarFicha({ videos: [{ title: 'A', url: 'https://youtu.be/a', order: -0.5 }] });
    assert.equal(f.videos[0].order, -0.5);
  });

  it('webNombreArchivo usa .avif para image/avif y no .bin', () => {
    const { ctx } = montarWeb();
    ctx.Utilities.getUuid = () => 'abcd1234-0000-0000-0000-000000000000';
    assert.equal(ctx.webExtensionMedia('image/avif'), '.avif');
    const nombre = ctx.webNombreArchivo('galeria', 'Foto AVIF.avif', 'image/avif');
    assert.match(nombre, /^galeria-foto-avif-[0-9a-f]{8}\.avif$/);
    assert.doesNotMatch(nombre, /\.bin$/);
  });

  it('el payload público de final feliz incluye sus vídeos con order', () => {
    const { ctx } = montarWeb();
    const p = ctx.webConstruirPublicacion({
      tipo: 'final_feliz', titulo: 'Luna',
      media: {
        coverImage: { src: 'https://x/luna.jpg' },
        gallery: [{ src: 'https://x/a.jpg', order: 0 }],
        videos: [{ title: 'Luna en casa', url: 'https://youtu.be/a', provider: 'youtube', order: 0.5 }]
      }
    }, null, {});
    assert.equal(p.type, 'final_feliz');
    assert.equal(p.videos.length, 1);
    assert.equal(p.videos[0].order, 0.5);
  });
});

describe('Extracto automático de recuerdos (WebPublicaciones.gs)', { skip: OMITIR_BACKEND }, () => {
  it('termina en frase completa y no corta palabras a la mitad', () => {
    const { ctx } = montarWeb();
    const primera = 'Los últimos datos son claros: las adopciones han bajado a mínimos y se abandona más tras la pandemia.';
    const html = '<p>' + primera + '</p><p>Por eso, la labor de asociaciones como Nebak es clave para conseguir formar un fuerte vínculo entre mascota y familia y así, evitar el abandono.</p>';
    assert.equal(ctx.webExtractoAutomatico(html), primera);
    assert.equal(ctx.webExtractoAutomatico('<p>' + 'palabra '.repeat(40) + '</p>'), 'palabra '.repeat(20).trim());
    assert.equal(ctx.webExtractoAutomatico('<p>' + 'x'.repeat(200) + '</p>'), 'x'.repeat(160));
    assert.equal(ctx.webExtractoAutomatico('<p>Uno&nbsp;&amp;&nbsp;dos</p>'), 'Uno & dos');
  });
});

describe('Fase 5.3 · Etiquetas con Groq', { skip: OMITIR_BACKEND }, () => {
  it('normaliza etiquetas: minúsculas, sin duplicados, 2-24 caracteres y máximo 8', () => {
    const { ctx } = montarWeb();
    const r = ctx.webNormalizarEtiquetasGroq({ etiquetas: ['Sociable', ' con niños ', 'SOCIABLE', '', 'x', 'activo', 42, 'Una etiqueta demasiado larga para el límite'] });
    assert.deepEqual(Array.from(r).slice(0, 3), ['sociable', 'con niños', 'activo']);
    assert.equal(r.length, 4);
    assert.ok(r.every(t => t.length >= 2 && t.length <= 24));
    const muchas = Array.from({ length: 12 }, (_, i) => 'etiqueta' + i);
    assert.equal(ctx.webNormalizarEtiquetasGroq(muchas).length, 8);
    assert.deepEqual(Array.from(ctx.webNormalizarEtiquetasGroq('sociable, activo; sociable')), ['sociable', 'activo']);
    assert.deepEqual(Array.from(ctx.webNormalizarEtiquetasGroq(null)), []);
  });

  it('webEtiquetarAnimal llama a Groq con la ficha y devuelve etiquetas normalizadas', async () => {
    let visto = null;
    const { ctx } = montarWeb({
      props: { GROQ_API_KEY: 'clave-falsa-test' },
      UrlFetchApp: {
        fetch: (url, opts) => {
          visto = { url, opts };
          return {
            getResponseCode: () => 200,
            getContentText: () => JSON.stringify({ choices: [{ message: { content: 'Aquí tienes: {"etiquetas":["Sociable","con niños","SOCIABLE","activo"]}' } }] })
          };
        }
      }
    });
    const r = await ctx.webEtiquetarAnimal({ animal: { nombre: 'Luna', especie: 'Perro', raza: 'Mestizo', sexo: 'Hembra', edad: '2 años', descripcion: 'Muy sociable con niños' } });
    assert.equal(r.status, 'success');
    assert.deepEqual(Array.from(r.data.etiquetas), ['sociable', 'con niños', 'activo']);
    assert.equal(r.modelo, 'openai/gpt-oss-20b');
    assert.equal(visto.url, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(visto.opts.headers.Authorization, 'Bearer clave-falsa-test');
    const payload = JSON.parse(visto.opts.payload);
    assert.match(payload.messages[1].content, /Luna/);
    assert.match(payload.messages[0].content, /etiquetas/);
  });

  it('webEtiquetarAnimal devuelve errores claros sin clave, con 429, con JSON inválido y con 500', async () => {
    const sinClave = montarWeb({ config: { GROQ_API_KEY: '' } });
    const r0 = await sinClave.ctx.webEtiquetarAnimal({ animal: { nombre: 'Luna' } });
    assert.equal(r0.status, 'error');
    assert.equal(r0.code, 'GROQ_NO_KEY');

    const conRespuesta = (code, body) => montarWeb({
      props: { GROQ_API_KEY: 'clave-falsa-test' },
      UrlFetchApp: { fetch: () => ({ getResponseCode: () => code, getContentText: () => body }) }
    }).ctx;
    const r429 = await conRespuesta(429, '{}').webEtiquetarAnimal({ animal: { nombre: 'Luna' } });
    assert.equal(r429.status, 'error');
    assert.match(r429.error, /límite de peticiones/);
    const r500 = await conRespuesta(500, JSON.stringify({ error: { message: 'fallo interno' } })).webEtiquetarAnimal({ animal: { nombre: 'Luna' } });
    assert.equal(r500.status, 'error');
    assert.match(r500.error, /Groq: fallo interno/);
    const rJson = await conRespuesta(200, JSON.stringify({ choices: [{ message: { content: 'sin json' } }] })).webEtiquetarAnimal({ animal: { nombre: 'Luna' } });
    assert.equal(rJson.status, 'error');
    assert.match(rJson.error, /JSON válido/);
    const rVacio = await conRespuesta(200, JSON.stringify({ choices: [{ message: { content: '{"etiquetas":[]}' } }] })).webEtiquetarAnimal({ animal: { nombre: 'Luna' } });
    assert.equal(rVacio.status, 'error');
    assert.match(rVacio.error, /etiquetas válidas/);

    const ok = await montarWeb({
      props: { GROQ_API_KEY: 'clave-falsa-test' },
      UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ choices: [{ message: { content: '{"etiquetas":["sociable"]}' } }] }) }) }
    }).ctx.webEtiquetarAnimal({ animal: { nombre: 'Luna' } });
    assert.equal(ok.status, 'success'); // el nombre ya es un dato de la ficha
    const vacio = await montarWeb({ props: { GROQ_API_KEY: 'x' } }).ctx.webEtiquetarAnimal({});
    assert.equal(vacio.status, 'error');
    assert.match(vacio.error, /Faltan datos/);
  });

  it('el resumen para Groq incluye las etiquetas actuales', () => {
    const { ctx } = montarWeb();
    const resumen = ctx.webResumenAnimalParaGroq({ nombre: 'Luna', especie: 'Perro', etiquetas: 'sociable, activo' });
    assert.match(resumen, /Etiquetas: sociable, activo/);
  });

  it('la interfaz tiene campo y botón de etiquetas y guarda el valor', () => {
    const dash = leer('src/js/dashboard.js');
    const api = leer('src/js/api.js');
    assert.match(dash, /id="an-etiquetas"/);
    assert.match(dash, /data-action="sugerirEtiquetasAnimal"/);
    assert.match(dash, /etiquetas: \(this\._el\('an-etiquetas'\)\?\.value \|\| ''\)\.trim\(\),/);
    assert.match(api, /async etiquetarAnimal\(animal\)/);
    assert.match(api, /_post\('etiquetar-animal'/);
  });

  it('sugerirEtiquetasAnimal rellena el campo con las etiquetas del backend', async () => {
    const snacks = [];
    let visto = null;
    const prevApi = globalThis.API;
    globalThis.API = {
      etiquetarAnimal: async (animal) => {
        visto = animal;
        return { status: 'success', data: { etiquetas: ['sociable', 'con niños'] } };
      }
    };
    try {
      const campos = {
        'an-nombre': { value: 'Luna' },
        'an-especie': { value: 'Perro' },
        'an-descripcion': { value: 'Muy sociable' },
        'an-etiquetas': { value: '' },
        'an-etiquetas-btn': { disabled: false, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } }
      };
      const ctx = Object.create(Dashboard);
      ctx._el = (id) => campos[id] || null;
      ctx.showSnackbar = (m, t) => snacks.push([m, t]);
      ctx._errMsg = (e) => (e && e.message) || '';
      await ctx.sugerirEtiquetasAnimal();
      assert.equal(visto.nombre, 'Luna');
      assert.equal(visto.especie, 'Perro');
      assert.equal(campos['an-etiquetas'].value, 'sociable, con niños');
      assert.equal(campos['an-etiquetas-btn'].disabled, false);
      assert.equal(snacks[0][1], 'success');
    } finally { globalThis.API = prevApi; }
  });

  it('sugerirEtiquetasAnimal avisa si falla la API y reactiva el botón', async () => {
    const snacks = [];
    const prevApi = globalThis.API;
    globalThis.API = { etiquetarAnimal: async () => { throw new Error('Groq ha alcanzado el límite de peticiones.'); } };
    try {
      const campos = {
        'an-nombre': { value: 'Luna' },
        'an-etiquetas': { value: '' },
        'an-etiquetas-btn': { disabled: false, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } }
      };
      const ctx = Object.create(Dashboard);
      ctx._el = (id) => campos[id] || null;
      ctx.showSnackbar = (m, t) => snacks.push([m, t]);
      ctx._errMsg = (e) => (e && e.message) || '';
      await ctx.sugerirEtiquetasAnimal();
      assert.equal(campos['an-etiquetas'].value, '');
      assert.equal(campos['an-etiquetas-btn'].disabled, false);
      assert.equal(campos['an-etiquetas-btn'].attrs['aria-busy'], undefined);
      assert.equal(snacks[0][1], 'warning');
      assert.match(snacks[0][0], /límite de peticiones/);
    } finally { globalThis.API = prevApi; }
  });
});

// ============================================================================
// 5.4 Cola de escrituras offline (gn_pending_ops)
// ============================================================================

function fakeCola(extra = {}) {
  const store = {};
  const snacks = [];
  const ctx = Object.assign(Object.create(Dashboard), {
    _canPersistUserData: () => true,
    _renderPendingBadge: () => {},
    showSnackbar: (m, t) => snacks.push([m, t]),
    _userUid: ''
  }, extra);
  return { ctx, store, snacks };
}

describe('Fase 5.4 · Cola offline (gn_pending_ops)', () => {
  it('encola con uid y limita la cola a 200 operaciones (descarta las más antiguas)', () => {
    const prevLS = globalThis.localStorage;
    const prevAuth = globalThis.Auth;
    const almacen = {};
    globalThis.localStorage = { getItem: (k) => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); } };
    globalThis.Auth = { currentUser: { uid: 'u1' } };
    try {
      let badges = 0;
      const { ctx } = fakeCola({ _renderPendingBadge: () => { badges++; } });
      for (let i = 0; i < 205; i++) ctx._enqueueOp({ m: 'updateAnimal', a: [String(i), { n: i }] });
      const cola = JSON.parse(almacen.gn_pending_ops);
      assert.equal(cola.length, 200);
      assert.equal(cola[0].a[0], '5');
      assert.equal(cola[199].a[0], '204');
      assert.equal(cola[0].uid, 'u1');
      assert.ok(cola[0].ts > 0);
      assert.equal(badges, 205);
      // Sin permiso de persistir no encola
      ctx._enqueueOp.call(Object.assign(Object.create(ctx), { _canPersistUserData: () => false }), { m: 'x', a: [] });
      assert.equal(JSON.parse(almacen.gn_pending_ops).length, 200);
      // Operación vacía se ignora
      ctx._enqueueOp(null);
      assert.equal(JSON.parse(almacen.gn_pending_ops).length, 200);
    } finally {
      globalThis.localStorage = prevLS;
      globalThis.Auth = prevAuth;
    }
  });

  it('flush solo envía las del usuario actual, conserva fallidas y borra exitosas', async () => {
    const prevLS = globalThis.localStorage;
    const prevAuth = globalThis.Auth;
    const prevApi = globalThis.API;
    const almacen = {
      gn_pending_ops: JSON.stringify([
        { m: 'updateAnimal', a: ['a1', { nombre: 'Luna' }], uid: 'u1', ts: 1 },
        { m: 'updateAnimal', a: ['a2', { nombre: 'Falla' }], uid: 'u1', ts: 2 },
        { m: 'updateAnimal', a: ['a3', { nombre: 'Otro' }], uid: 'u2', ts: 3 },
        { m: 'metodoInexistente', a: ['x'], uid: 'u1', ts: 4 },
        { m: 'sinUid', a: [], ts: 5 }
      ])
    };
    globalThis.localStorage = { getItem: (k) => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); } };
    globalThis.Auth = { currentUser: { uid: 'u1' } };
    const llamadas = [];
    globalThis.API = {
      updateAnimal: async (id, data) => {
        llamadas.push(id);
        if (id === 'a2') throw new Error('sin red');
      }
    };
    try {
      const snacks = [];
      let badges = 0;
      const { ctx } = fakeCola({ showSnackbar: (m, t) => snacks.push([m, t]), _renderPendingBadge: () => { badges++; } });
      const done = await ctx.flushPendingOps();
      assert.equal(done, 1);
      assert.deepEqual(llamadas, ['a1', 'a2']);
      const rest = JSON.parse(almacen.gn_pending_ops);
      // Quedan la fallida y la de otro usuario; el método inexistente y la operación sin método se descartan.
      assert.deepEqual(rest.map(o => (o.a && o.a[0]) || o.m), ['a2', 'a3']);
      assert.equal(snacks[0][0], 'Sincronizadas 1 operaciones pendientes');
      assert.equal(snacks[0][1], 'success');
      assert.ok(badges >= 1);
    } finally {
      globalThis.localStorage = prevLS;
      globalThis.Auth = prevAuth;
      globalThis.API = prevApi;
    }
  });

  it('sin uid o con la cola vacía no llama a la API', async () => {
    const prevLS = globalThis.localStorage;
    const prevAuth = globalThis.Auth;
    const prevApi = globalThis.API;
    let llamadas = 0;
    const almacen = { gn_pending_ops: JSON.stringify([{ m: 'updateAnimal', a: ['a1'], uid: 'u1', ts: 1 }]) };
    globalThis.localStorage = { getItem: (k) => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); } };
    globalThis.Auth = { currentUser: null };
    globalThis.API = { updateAnimal: async () => { llamadas++; } };
    try {
      const { ctx } = fakeCola();
      assert.equal(await ctx.flushPendingOps(), 0);
      assert.equal(llamadas, 0);
      assert.equal(JSON.parse(almacen.gn_pending_ops).length, 1);
      almacen.gn_pending_ops = '[]';
      globalThis.Auth = { currentUser: { uid: 'u1' } };
      assert.equal(await ctx.flushPendingOps(), 0);
      assert.equal(llamadas, 0);
    } finally {
      globalThis.localStorage = prevLS;
      globalThis.Auth = prevAuth;
      globalThis.API = prevApi;
    }
  });

  it('dos flush simultáneos no reenvían la misma operación', async () => {
    const prevLS = globalThis.localStorage;
    const prevAuth = globalThis.Auth;
    const prevApi = globalThis.API;
    const almacen = { gn_pending_ops: JSON.stringify([{ m: 'updateAnimal', a: ['a1'], uid: 'u1', ts: 1 }]) };
    globalThis.localStorage = { getItem: (k) => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); } };
    globalThis.Auth = { currentUser: { uid: 'u1' } };
    let liberar;
    let llamadas = 0;
    globalThis.API = {
      updateAnimal: () => {
        llamadas++;
        return new Promise((resolve) => { liberar = resolve; });
      }
    };
    try {
      const { ctx } = fakeCola();
      const p1 = ctx.flushPendingOps();
      const p2 = await ctx.flushPendingOps();
      assert.equal(p2, 0);
      assert.equal(llamadas, 1);
      liberar();
      assert.equal(await p1, 1);
      assert.equal(llamadas, 1);
      assert.deepEqual(JSON.parse(almacen.gn_pending_ops), []);
    } finally {
      globalThis.localStorage = prevLS;
      globalThis.Auth = prevAuth;
      globalThis.API = prevApi;
    }
  });

  it('descarta de la cola y de fallidas las operaciones de contrato con id preview', () => {
    const prevLS = globalThis.localStorage;
    const almacen = {
      gn_pending_ops: JSON.stringify([
        { m: 'updateContrato', a: ['preview', { id: 'preview', adopcion_id: 'adp_1' }], uid: 'u1', ts: Date.now() },
        { m: 'updateContrato', a: ['preview', { id: 'preview', adopcion_id: 'adp_1' }], uid: 'u1', ts: Date.now() },
        { m: 'updateContrato', a: ['ctr_ok', { id: 'ctr_ok', adopcion_id: 'adp_2', estado: 'pendiente_firma' }], uid: 'u1', ts: Date.now() },
        { m: 'updateAnimal', a: ['a1', { nombre: 'Luna' }], uid: 'u1', ts: Date.now() }
      ]),
      gn_pending_failed: JSON.stringify([
        { m: 'updateContrato', a: ['preview', { id: 'preview' }], error: 'Contrato no encontrado' },
        { m: 'createContrato', a: [{ id: 'preview' }] }
      ])
    };
    globalThis.localStorage = { getItem: (k) => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); } };
    try {
      const { ctx } = fakeCola();
      const cola = ctx._queueOps();
      assert.equal(cola.length, 2, 'Solo quedan las operaciones válidas');
      assert.ok(cola.every(o => JSON.stringify(o.a).indexOf('preview') === -1));
      assert.equal(JSON.parse(almacen.gn_pending_ops).length, 2, 'La cola guardada también se limpia');
      assert.deepEqual(ctx._failedOps(), [], 'Las fallidas con id preview también se descartan');
      assert.equal(JSON.parse(almacen.gn_pending_failed).length, 0);
    } finally {
      globalThis.localStorage = prevLS;
    }
  });

  it('la cola se limpia al cerrar sesión y el badge existe en el HTML', () => {
    const auth = leer('src/js/auth.js');
    const html = leer('src/index.html');
    assert.match(auth, /gn_pending_ops/);
    assert.match(html, /pending-sync-badge/);
  });
});

// ============================================================================
// 5.5 Prueba de restauración de backup (dry-run)
// ============================================================================

function manifiestoFalso(extra = {}) {
  return Object.assign({
    version: 1,
    nombre: 'backup-test.manifest.json',
    estado: 'completo',
    generado_iso: '2026-12-20T10:00:00.000Z',
    generado_en: '2026-12-20 11:00',
    parte_en_curso: null,
    contenido: { hojas: 1, archivos: 2, carpetas: 0 },
    entradas: [
      { id: 'hoja-1', etiqueta: 'Animales' },
      { id: 'arch-1', ruta: 'BBDD/foto.jpg' },
      { id: 'arch-2', ruta: 'BBDD/doc.pdf' }
    ],
    partes: [
      { id: 'parte-1', nombre: 'backup-test-part001.zip', tamano: 500, mime: 'application/zip', tipo: 'zip', desde: 0, hasta: 1 },
      { id: 'parte-2', nombre: 'backup-test-part002-doc.pdf', tamano: 200, mime: 'application/pdf', tipo: 'directo', desde: 2, hasta: 2, ruta: 'BBDD/doc.pdf' }
    ],
    errores: []
  }, extra);
}

function partesInfoFalso() {
  return [
    { existe: true, trashed: false, tamano: 500 },
    { existe: true, trashed: false, tamano: 200 }
  ];
}

function montarMantenimiento() {
  const ctx = {
    Logger: { log: () => {} },
    Utilities: { formatDate: () => '2026-12-20 11:00', newBlob: () => ({}), zip: () => ({}) },
    Session: { getScriptTimeZone: () => 'Europe/Madrid' },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {}, deleteProperty: () => {} }) },
    SpreadsheetApp: { openById: () => ({ getSheets: () => [], getSpreadsheetTimeZone: () => 'Europe/Madrid' }) },
    DriveApp: { getFolderById: () => ({}), getFileById: () => { throw new Error('sin archivo'); } },
    MailApp: { sendEmail: () => {} },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
    CONFIG: { BACKUP_DRIVE_FOLDER_ID: 'carpeta-backups', sheets: { Animales: { sheetId: 'hoja-1', sheetName: 'Animales' } } },
    console
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(leer('apps-script/Mantenimiento.gs'), ctx, { filename: 'Mantenimiento.gs' });
  return ctx;
}

describe('Fase 5.5 · Backup restore dry-run (Mantenimiento.gs)', { skip: OMITIR_BACKEND }, () => {
  it('un manifiesto completo con todas sus partes es apto para restaurar', () => {
    const ctx = montarMantenimiento();
    const v = ctx.backupValidarRestauracion_(manifiestoFalso(), partesInfoFalso());
    assert.equal(v.ok, true);
    assert.deepEqual(Array.from(v.errores), []);
    assert.deepEqual(Array.from(v.avisos), []);
    const ids = Array.from(v.comprobaciones).map(c => c.id);
    assert.ok(ids.includes('manifiesto') && ids.includes('parte-1') && ids.includes('parte-2') && ids.includes('cobertura'));
    assert.ok(Array.from(v.comprobaciones).every(c => c.ok));
  });

  it('detecta estado incompleto, parte a medias, versión y fecha inválidas', () => {
    const ctx = montarMantenimiento();
    const v1 = ctx.backupValidarRestauracion_(manifiestoFalso({ estado: 'generando' }), partesInfoFalso());
    assert.equal(v1.ok, false);
    assert.ok(Array.from(v1.errores).some(e => /no está completo/.test(e)));
    const v2 = ctx.backupValidarRestauracion_(manifiestoFalso({ parte_en_curso: { nombre: 'x' } }), partesInfoFalso());
    assert.equal(v2.ok, false);
    assert.ok(Array.from(v2.errores).some(e => /parte a medias/.test(e)));
    const v3 = ctx.backupValidarRestauracion_(manifiestoFalso({ version: 2, generado_iso: 'no-fecha' }), partesInfoFalso());
    assert.equal(v3.ok, false);
    assert.ok(Array.from(v3.errores).some(e => /Versión de manifiesto/.test(e)));
    assert.ok(Array.from(v3.errores).some(e => /Fecha de generación/.test(e)));
  });

  it('detecta partes que faltan, están en la papelera o pesan menos', () => {
    const ctx = montarMantenimiento();
    const m = manifiestoFalso();
    const falta = ctx.backupValidarRestauracion_(m, [{ existe: false, trashed: false, tamano: 0 }, { existe: true, trashed: false, tamano: 200 }]);
    assert.equal(falta.ok, false);
    assert.ok(Array.from(falta.errores).some(e => /Falta la parte 1/.test(e)));
    const papelera = ctx.backupValidarRestauracion_(m, [{ existe: true, trashed: true, tamano: 500 }, { existe: true, trashed: false, tamano: 200 }]);
    assert.equal(papelera.ok, false);
    assert.ok(Array.from(papelera.errores).some(e => /papelera de Drive/.test(e)));
    const corta = ctx.backupValidarRestauracion_(m, [{ existe: true, trashed: false, tamano: 499 }, { existe: true, trashed: false, tamano: 200 }]);
    assert.equal(corta.ok, false);
    assert.ok(Array.from(corta.errores).some(e => /pesa menos/.test(e)));
  });

  it('detecta entradas sin parte que las contenga y hojas incoherentes', () => {
    const ctx = montarMantenimiento();
    const m = manifiestoFalso({ partes: [{ id: 'parte-1', nombre: 'p1.zip', tamano: 500, desde: 0, hasta: 1 }] });
    const v = ctx.backupValidarRestauracion_(m, [{ existe: true, trashed: false, tamano: 500 }]);
    assert.equal(v.ok, false);
    assert.ok(Array.from(v.errores).some(e => /Entradas sin parte/.test(e)));
    const sinHojas = manifiestoFalso({
      contenido: { hojas: 2, archivos: 0, carpetas: 0 },
      entradas: [{ id: 'arch-1', ruta: 'BBDD/a.txt' }, { id: 'arch-2', ruta: 'BBDD/b.txt' }],
      partes: [{ id: 'p1', nombre: 'p1.zip', tamano: 10, desde: 0, hasta: 1 }]
    });
    const vh = ctx.backupValidarRestauracion_(sinHojas, [{ existe: true, trashed: false, tamano: 10 }]);
    assert.equal(vh.ok, false);
    assert.ok(Array.from(vh.errores).some(e => /no incluye ninguna entrada de hoja/.test(e)));
  });

  it('los avisos de generación se reportan sin invalidar la copia', () => {
    const ctx = montarMantenimiento();
    const v = ctx.backupValidarRestauracion_(manifiestoFalso({ errores: ['no se pudo leer un archivo'] }), partesInfoFalso());
    assert.equal(v.ok, true);
    assert.equal(v.avisos.length, 1);
    assert.match(v.avisos[0], /1 aviso/);
    const sinRangos = manifiestoFalso({ partes: [{ id: 'p1', nombre: 'p1.zip', tamano: 500 }] });
    const v2 = ctx.backupValidarRestauracion_(sinRangos, [{ existe: true, trashed: false, tamano: 500 }]);
    assert.equal(v2.ok, true);
    assert.ok(Array.from(v2.avisos).some(a => /no indica qué entradas contiene/.test(a)));
  });

  it('backupProbarRestauracion: valida id, inexistente y copia con manifiesto', () => {
    const ctx = montarMantenimiento();
    const m = manifiestoFalso();
    const item = { id: 'man-1', nombre: 'backup-test.manifest.json', fecha: '2026-12-20', contenido: m.contenido, partes: m.partes };
    ctx.backupListar = () => ({ status: 'success', data: [item] });
    ctx.backupBuscarManifiestoPorId_ = (root, id) => (id === 'man-1' ? { file: {}, carpeta: {}, m } : null);
    ctx.DriveApp = {
      getFolderById: () => ({}),
      getFileById: (id) => {
        if (id === 'parte-1') return { isTrashed: () => false, getSize: () => 500 };
        if (id === 'parte-2') return { isTrashed: () => false, getSize: () => 200 };
        throw new Error('no existe');
      }
    };
    assert.equal(ctx.backupProbarRestauracion('').status, 'error');
    const noExiste = ctx.backupProbarRestauracion('otro-id');
    assert.equal(noExiste.status, 'error');
    assert.match(noExiste.error, /No se encontró/);
    const res = ctx.backupProbarRestauracion('man-1');
    assert.equal(res.status, 'success');
    assert.equal(res.data.ok, true);
    // simulado: campo removido en v1091 (ya no se marca restauración como 'simulada')
    assert.equal(res.data.tipo, 'manifiesto');
    assert.equal(res.data.backup.nombre, 'backup-test.manifest.json');
    assert.equal(res.data.backup.partes, 2);
    assert.deepEqual(Array.from(res.data.errores), []);

    // Si una parte falta en Drive, el dry-run lo detecta
    ctx.DriveApp.getFileById = (id) => {
      if (id === 'parte-1') throw new Error('borrada');
      return { isTrashed: () => false, getSize: () => 200 };
    };
    const roto = ctx.backupProbarRestauracion('man-1');
    assert.equal(roto.data.ok, false);
    assert.ok(roto.data.errores.some(e => /Falta la parte 1/.test(e)));
  });

  it('backupProbarRestauracion con ZIP antiguo solo comprueba que existe y no está vacío', () => {
    const ctx = montarMantenimiento();
    const item = { id: 'zip-1', nombre: 'backup-viejo.zip', fecha: '2026-01-01', partes: [{ id: 'zip-1', nombre: 'backup-viejo.zip', tamano: 10 }] };
    ctx.backupListar = () => ({ status: 'success', data: [item] });
    ctx.backupBuscarManifiestoPorId_ = () => null;
    ctx.DriveApp = { getFolderById: () => ({}), getFileById: () => ({ isTrashed: () => false, getSize: () => 10 }) };
    const res = ctx.backupProbarRestauracion('zip-1');
    assert.equal(res.status, 'success');
    assert.equal(res.data.ok, true);
    assert.equal(res.data.tipo, 'zip');
    assert.match(res.data.avisos[0], /ZIP antiguo/);

    ctx.DriveApp = { getFolderById: () => ({}), getFileById: () => ({ isTrashed: () => false, getSize: () => 0 }) };
    const vacio = ctx.backupProbarRestauracion('zip-1');
    assert.equal(vacio.data.ok, false);
    assert.ok(vacio.data.errores.length >= 1);
  });

  it('«Restaurar» abre la confirmación con el plan y muestra el resultado', async () => {
    const modales = [];
    const prevApi = globalThis.API;
    const f = Object.assign(Object.create(Dashboard), backupsMod, {
      _esc: (s) => String(s == null ? '' : s),
      _backupIco: () => '',
      showSnackbar: () => {},
      _snackErr: () => {},
      _backupRepintarLista: () => {},
      _backupPintarProgreso: () => {},
      _backupActualizarModalProgreso: () => {},
      showFormModal: (t, h) => modales.push([t, h]),
      closeFormModal: () => {}
    });
    f._backups = [{ id: 'b1', nombre: 'backup-test.zip', fecha: '2026-12-20T10:00:00Z', tamano: 700, partes: [{ id: 'p1', nombre: 'backup-test.zip', tamano: 700 }] }];
    try {
      globalThis.API = {
        probarRestauracionBackup: async () => ({ status: 'success', data: { ok: true, restaurable: true, backup: { nombre: 'backup-test.zip', fecha: '2026-12-20T10:00:00Z' }, plan: { hojas: [{ clave: 'animales', nombre: 'Animales', pestana: 'Animales' }], omitidas: [] }, errores: [], avisos: [], comprobaciones: [] } }),
        restaurarBackup: async () => ({ status: 'success', data: { job: 'job-1', estado: 'completo', progreso: { tareas_hechas: 1, tareas_total: 1, porcentaje: 100, hojas_total: 1, hojas_restauradas: 1 }, resultados: [{ clave: 'animales', nombre: 'Animales', pestana: 'Animales', estado: 'restaurada', filas: 10 }], errores: [], avisos: [], omitidas: [] } })
      };
      assert.match(f._backupsListaHtml(), /data-action="restaurarBackup" data-arg0="b1"/);
      await f.restaurarBackup('b1');
      assert.ok(modales.length >= 1);
      const htmlPre = modales[modales.length - 1][1];
      assert.match(htmlPre, /Hojas que se restaurarán/);
      assert.match(htmlPre, /data-submit="confirmarRestauracionBackup"/);
      await f.confirmarRestauracionBackup(null, 'b1');
      const htmlFin = modales[modales.length - 1][1];
      assert.match(htmlFin, /Restauración completada/);
      assert.match(htmlFin, /data-action="recargarTrasRestaurarBackup"/);
    } finally { globalThis.API = prevApi; }
  });

  it('la interfaz de backups y la API incluyen la restauración por pasos', () => {
    const backups = leer('src/js/dashboard-backups.js');
    const api = leer('src/js/api.js');
    assert.match(backups, /data-action="restaurarBackup"/);
    assert.match(backups, /async restaurarBackup\(id\)/);
    assert.match(backups, /data-submit="confirmarRestauracionBackup"/);
    assert.match(backups, /async confirmarRestauracionBackup\(e, id\)/);
    assert.match(backups, /_backupRevisarRestauracionActiva/);
    assert.match(api, /async probarRestauracionBackup\(id\)/);
    assert.match(api, /_get\('backup-probar-restauracion'/);
    assert.match(api, /async getEstadoRestauracionBackup\(\)/);
    assert.match(api, /async restaurarBackup\(id, confirmar\)/);
    assert.match(api, /async pasoRestaurarBackup\(job\)/);
  });
});
