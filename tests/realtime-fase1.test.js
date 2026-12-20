/**
 * Parte II · Fase 1: bus de eventos en Firebase Realtime Database.
 * Pruebas con un cliente falso de Firebase (UrlFetchApp simulado), sin llamar
 * al servicio real. Los bloques que cargan el backend local se omiten en CI.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const leer = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');
const RUTA_REALTIME = path.join(RAIZ, 'apps-script', 'Realtime.gs');
const RUTA_CODE = path.join(RAIZ, 'apps-script', 'Code.gs');
const RUTA_ACCESO = path.join(RAIZ, 'apps-script', 'Acceso.gs');
const OMITIR_BACKEND = (fs.existsSync(RUTA_REALTIME) && fs.existsSync(RUTA_CODE) && fs.existsSync(RUTA_ACCESO))
  ? false
  : 'Sin apps-script/Realtime.gs, Code.gs o Acceso.gs en este entorno';

const PERMISOS_POR_ROL = {
  admin: () => true,
  superadmin: () => true,
  coordinador: () => true,
  consulta: (ep) => ['user-profile', 'inicio', 'sync', 'listas', 'animales', 'grupos', 'surveys', 'responses',
    'encuestas-datos', 'historial-fases-adopcion', 'documentos', 'gastos', 'contratos', 'documento-archivo'].includes(ep),
  tesoreria: (ep) => ['donaciones', 'gastos', 'apadrinamientos', 'inventario', 'actividad', 'user-profile', 'inicio',
    'surveys', 'responses', 'animales', 'adopciones', 'socios', 'documento-archivo', 'listas', 'sync'].includes(ep),
  voluntario: (ep) => ['user-profile', 'inicio', 'sync', 'listas', 'animales', 'familias', 'grupos', 'adopciones',
    'candidaturas', 'seguimientos', 'historial-fases-adopcion', 'acogidas', 'documentos', 'surveys', 'responses',
    'encuestas-datos', 'estados', 'notas'].includes(ep),
  sin_acceso: () => false
};

function rolesEjemplo() {
  return {
    'admin@example.test': { email: 'admin@example.test', rol: 'admin', activo: true },
    'coord@example.test': { email: 'coord@example.test', rol: 'coordinador', activo: true },
    'cons@example.test': { email: 'cons@example.test', rol: 'consulta', activo: true },
    'tes@example.test': { email: 'tes@example.test', rol: 'tesoreria', activo: true },
    'vol@example.test': { email: 'vol@example.test', rol: 'voluntario', activo: true },
    'baja@example.test': { email: 'baja@example.test', rol: 'admin', activo: false }
  };
}

const UIDS = {
  'admin@example.test': 'u-admin',
  'coord@example.test': 'u-coord',
  'cons@example.test': 'u-cons',
  'tes@example.test': 'u-tes',
  'vol@example.test': 'u-vol',
  'baja@example.test': 'u-baja'
};

function montarRealtime(opciones = {}) {
  const props = Object.assign({
    RTDB_URL: 'https://rtdb.example.test/',
    RTDB_SECRET: 'secreto-falso',
    RTDB_UIDS_POR_EMAIL: JSON.stringify(opciones.uids || UIDS)
  }, opciones.props || {});
  if (opciones.sinConfig) { delete props.RTDB_URL; delete props.RTDB_SECRET; }
  const cache = {};
  const llamadas = [];
  let falla = !!opciones.falla;
  const triggers = [];
  const ctx = {
    Logger: { log: () => {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); }
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (Object.prototype.hasOwnProperty.call(cache, k) ? cache[k] : null),
        put: (k, v) => { cache[k] = v; }
      })
    },
    UrlFetchApp: {
      fetch: (url, options) => {
        llamadas.push({ url, options });
        if (falla) throw new Error('sin red');
        return { getResponseCode: () => 200, getContent: () => '{}' };
      }
    },
    ScriptApp: {
      getProjectTriggers: () => triggers,
      deleteTrigger: (t) => { const i = triggers.indexOf(t); if (i !== -1) triggers.splice(i, 1); },
      newTrigger: (fn) => ({
        timeBased: () => ({
          everyMinutes: (m) => ({
            create: () => { triggers.push({ fn, minutos: m, getHandlerFunction: () => fn }); }
          })
        })
      })
    },
    _rolesUiEfectivos_: () => (typeof opciones.roles === 'function' ? opciones.roles() : (opciones.roles || rolesEjemplo())),
    _canReadEndpoint: (endpoint, user) => {
      const fn = PERMISOS_POR_ROL[String((user && user.role) || '').toLowerCase()];
      return fn ? fn(endpoint) : false;
    },
    encodeURIComponent, JSON, Date, Object, Array, String, Number, Math
  };
  vm.createContext(ctx);
  vm.runInContext(leer('apps-script/Realtime.gs'), ctx, { filename: 'Realtime.gs' });
  return { ctx, props, llamadas, cache, triggers, setFalla: (v) => { falla = !!v; } };
}

const RES_OK = (data = { status: 'success', data: [] }) => ({ getContent: () => JSON.stringify(data) });

describe('Parte II Fase 1 · reglas de RTDB', () => {
  it('nadie escribe desde el cliente y cada usuario solo lee su nodo', () => {
    const reglas = JSON.parse(leer('docs/RTDB_REGLAS.json'));
    assert.equal(reglas.rules['.read'], false);
    assert.equal(reglas.rules['.write'], false);
    const nodoUid = reglas.rules.events.$uid;
    assert.equal(nodoUid['.read'], 'auth != null && auth.uid === $uid');
    assert.equal(nodoUid['.write'], false);
  });
});

describe('Parte II Fase 1 · backend con cliente falso de Firebase', { skip: OMITIR_BACKEND }, () => {
  it('no publica si falta configuración (RTDB_URL / RTDB_SECRET)', () => {
    const { ctx, llamadas } = montarRealtime({ sinConfig: true });
    const r = ctx._realtimePublicarTrasEscritura_('update-animal', { uid: 'u-admin' }, { ok: true, version: 'v1', dominios: ['animales'] }, RES_OK());
    assert.equal(r.ok, true);
    assert.equal(r.configurado, false);
    assert.equal(llamadas.length, 0);
  });

  it('fan-out por usuario: solo reciben los uid activos con permiso de lectura del dominio', () => {
    const { ctx, llamadas, props } = montarRealtime();
    const bump = { ok: true, version: 'v123', dominios: ['animales', 'socios'] };
    const r = ctx._realtimePublicarTrasEscritura_('update-animal', { uid: 'u-admin' }, bump, RES_OK());
    assert.equal(r.ok, true);
    assert.equal(r.publicados, 8, 'animales: 5 roles activos; socios: admin, coord y tesoreria');
    const urls = llamadas.map((c) => c.url);
    // animales: admin, coord, consulta, tesoreria, voluntario
    for (const uid of ['u-admin', 'u-coord', 'u-cons', 'u-tes', 'u-vol']) {
      assert.ok(urls.some((u) => u.includes('/events/' + uid + '/animales.json?auth=secreto-falso')), 'animales a ' + uid);
    }
    // socios: solo admin, coord y tesoreria
    for (const uid of ['u-admin', 'u-coord', 'u-tes']) {
      assert.ok(urls.some((u) => u.includes('/events/' + uid + '/socios.json?auth=secreto-falso')), 'socios a ' + uid);
    }
    assert.ok(!urls.some((u) => u.includes('u-cons/socios')), 'consulta no recibe socios');
    assert.ok(!urls.some((u) => u.includes('u-vol/socios')), 'voluntariado no recibe socios');
    assert.ok(!urls.some((u) => u.includes('u-baja')), 'usuario inactivo fuera');
    assert.equal(llamadas.every((c) => c.options.method === 'put'), true);
    assert.equal(llamadas.every((c) => c.options.muteHttpExceptions === true), true);
    assert.ok(urls.every((u) => u.startsWith('https://rtdb.example.test/events/')), 'URL sin barra doble');
    // El evento no lleva datos personales ni secretos.
    const payload = JSON.parse(llamadas[0].options.payload);
    assert.deepEqual(Object.keys(payload).sort(), ['accion', 'actor_uid', 'id', 'ts', 'v']);
    assert.equal(payload.v, 'v123');
    assert.equal(payload.id, 'animales_v123');
    assert.equal(payload.accion, 'update-animal');
    assert.equal(payload.actor_uid, 'u-admin');
    assert.equal(JSON.stringify(payload).includes('@'), false, 'sin correos');
    assert.equal(JSON.stringify(payload).includes('secreto-falso'), false, 'sin secreto');
    assert.equal(String(props.RTDB_OUTBOX || '[]'), '[]', 'sin cola cuando todo va bien');
  });

  it('si la respuesta del guardado es un error no publica eventos', () => {
    const { ctx, llamadas } = montarRealtime();
    const r = ctx._realtimePublicarTrasEscritura_('update-animal', { uid: 'u-admin' }, { ok: true, version: 'v1', dominios: ['animales'] }, RES_OK({ status: 'error', error: 'x' }));
    assert.equal(r.omitido, true);
    assert.equal(llamadas.length, 0);
    const r2 = ctx._realtimePublicarTrasEscritura_('update-animal', { uid: 'u-admin' }, { ok: true, version: 'v1', dominios: ['animales'] }, RES_OK({ success: false }));
    assert.equal(r2.omitido, true);
    assert.equal(llamadas.length, 0);
  });

  it('un usuario sin uid conocido no recibe aviso y no rompe el envío a los demás', () => {
    const roles = rolesEjemplo();
    roles['nuevo@example.test'] = { email: 'nuevo@example.test', rol: 'admin', activo: true };
    const { ctx, llamadas } = montarRealtime({ roles });
    const r = ctx._realtimePublicarTrasEscritura_('socios', { uid: 'u-admin' }, { ok: true, version: 'v2', dominios: ['socios'] }, RES_OK());
    assert.equal(r.ok, true);
    assert.equal(llamadas.some((c) => c.url.includes('nuevo')), false);
    assert.equal(llamadas.length, 3, 'admin, coord y tesoreria');
  });

  it('registra email -> uid una sola vez y lo cachea; el cambio de uid actualiza el mapa', () => {
    const { ctx, props, cache } = montarRealtime({ props: { RTDB_UIDS_POR_EMAIL: '{}' } });
    ctx._realtimeRegistrarUid_('u1', 'Persona@Example.test');
    assert.deepEqual(JSON.parse(props.RTDB_UIDS_POR_EMAIL), { 'persona@example.test': 'u1' });
    assert.equal(cache['rtdb_uid_persona@example.test'], 'u1');
    const escrituras = [];
    const props2 = props;
    const original = props2.RTDB_UIDS_POR_EMAIL;
    ctx._realtimeRegistrarUid_('u1', 'persona@example.test');
    assert.equal(props2.RTDB_UIDS_POR_EMAIL, original, 'no reescribe si ya está en caché');
    ctx._realtimeRegistrarUid_('u2', 'persona@example.test');
    assert.deepEqual(JSON.parse(props2.RTDB_UIDS_POR_EMAIL), { 'persona@example.test': 'u2' });
    assert.equal(escrituras.length, 0);
  });

  it('si RTDB falla devuelve aviso, encola el evento y el reintento lo envía y vacía la cola', () => {
    const { ctx, llamadas, props, setFalla } = montarRealtime({ falla: true });
    const r = ctx._realtimePublicarTrasEscritura_('update-animal', { uid: 'u-admin' }, { ok: true, version: 'v9', dominios: ['animales'] }, RES_OK());
    assert.equal(r.ok, false);
    assert.match(r.aviso, /El cambio se guardó/);
    const cola = JSON.parse(props.RTDB_OUTBOX);
    assert.equal(cola.length, 1);
    assert.equal(cola[0].dominio, 'animales');
    assert.equal(cola[0].v, 'v9');
    assert.equal(cola[0].actor_uid, 'u-admin');
    assert.equal(cola[0].intentos, 0);
    // Reintento con RTDB disponible
    setFalla(false);
    const antes = llamadas.length;
    const rr = ctx.reintentarEventosRealtime();
    assert.equal(rr.ok, true);
    assert.equal(rr.pendientes, 0);
    assert.equal(llamadas.length - antes, 5, 'se envía a los 5 uid con permiso');
    assert.equal(props.RTDB_OUTBOX, '[]');
  });

  it('al inicio de la siguiente escritura vacía la cola pendiente y publica lo nuevo', () => {
    const { ctx, props, setFalla, llamadas } = montarRealtime({ falla: true });
    ctx._realtimePublicarTrasEscritura_('socios', { uid: 'u-admin' }, { ok: true, version: 'v10', dominios: ['socios'] }, RES_OK());
    assert.equal(JSON.parse(props.RTDB_OUTBOX).length, 1);
    setFalla(false);
    const antes = llamadas.length;
    const r = ctx._realtimePublicarTrasEscritura_('socios', { uid: 'u-admin' }, { ok: true, version: 'v11', dominios: ['socios'] }, RES_OK());
    assert.equal(r.ok, true);
    assert.equal(props.RTDB_OUTBOX, '[]');
    // cola (v10) + nuevo (v11), 3 uid cada uno
    assert.equal(llamadas.length - antes, 6);
  });

  it('no duplica en cola el mismo dominio y versión', () => {
    const { ctx, props } = montarRealtime();
    ctx._realtimeEncolar_('animales', 'update-animal', 'u-admin', 'v5');
    ctx._realtimeEncolar_('animales', 'update-animal', 'u-admin', 'v5');
    assert.equal(JSON.parse(props.RTDB_OUTBOX).length, 1);
  });

  it('descarta el evento caducado (más de 1 h) sin llamar a RTDB', () => {
    const viejo = JSON.stringify([{ id: 'animales_v0', dominio: 'animales', v: 'v0', accion: 'animales', actor_uid: 'u-admin', ts: Date.now() - 2 * 60 * 60 * 1000, intentos: 0 }]);
    const { ctx, llamadas, props } = montarRealtime({ props: { RTDB_OUTBOX: viejo } });
    const r = ctx.reintentarEventosRealtime();
    assert.equal(r.ok, true);
    assert.equal(llamadas.length, 0);
    assert.equal(props.RTDB_OUTBOX, '[]');
  });

  it('tras RTDB_REINTENTOS_MAX intentos fallidos descarta el evento y no crece sin fin', () => {
    const { ctx, props } = montarRealtime({ falla: true });
    ctx._realtimeEncolar_('animales', 'update-animal', 'u-admin', 'v7');
    for (let i = 0; i < 5; i++) ctx.reintentarEventosRealtime();
    assert.equal(props.RTDB_OUTBOX, '[]');
  });

  it('la cola no supera el máximo de 100 eventos', () => {
    const { ctx, props } = montarRealtime();
    for (let i = 0; i < 130; i++) ctx._realtimeEncolar_('animales', 'animales', 'u-admin', 'v' + i);
    const cola = JSON.parse(props.RTDB_OUTBOX);
    assert.equal(cola.length, 100);
    assert.equal(cola[0].v, 'v30');
    assert.equal(cola[99].v, 'v129');
  });

  it('instalar/desinstalar el trigger de reintentos es idempotente', () => {
    const { ctx, triggers } = montarRealtime();
    assert.equal(ctx.instalarTriggerRealtime().existente, false);
    assert.equal(triggers.length, 1);
    assert.equal(triggers[0].minutos, 5);
    assert.equal(ctx.instalarTriggerRealtime().existente, true);
    assert.equal(triggers.length, 1);
    assert.equal(ctx.desinstalarTriggerRealtime().borrados, 1);
    assert.equal(triggers.length, 0);
  });

  it('Code.gs publica en tiempo real tras la escritura y añade aviso sin fallar', () => {
    const code = leer('apps-script/Code.gs');
    const m = code.match(/function handlePost\(endpoint, user, e\) \{[\s\S]*?\n\}/);
    assert.ok(m, 'handlePost presente');
    assert.match(m[0], /_realtimePublicarTrasEscritura_\(endpoint, user, bump, res\)/);
    assert.match(m[0], /_conAvisoRealtime_\(salida, rt\.aviso\)/);
    assert.match(code, /function _conAvisoRealtime_\(res, mensaje\)/);
    assert.match(code, /if \(!data\.aviso\) data\.aviso = mensaje;/);
  });

  it('Acceso.gs registra email -> uid al autenticar', () => {
    const acceso = leer('apps-script/Acceso.gs');
    assert.match(acceso, /function _authConRol_\(user\) \{[\s\S]*?_realtimeRegistrarUid_\(user\.uid, user\.email\)/);
  });

  it('Realtime.gs no contiene secretos ni URLs reales de Firebase', () => {
    const rt = leer('apps-script/Realtime.gs');
    assert.equal(/firebaseio\.com|firebasedatabase\.app/.test(rt), false, 'sin URL de base real');
    assert.equal(/AIza[0-9A-Za-z_-]{20,}/.test(rt), false, 'sin claves');
  });
});
