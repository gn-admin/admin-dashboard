/**
 * Parte II · Fase 4: monitorización de RTDB (presencia, cola, cuotas), alerta
 * por correo, paso a Blaze y apagado de emergencia.
 *
 * Las pruebas del backend cargan `apps-script/Realtime.gs` y `Salud.gs` en un
 * contexto simulado (UrlFetchApp, MailApp, ScriptApp y PropertiesService
 * falsos). Si el backend local no está en este entorno (CI), se omiten.
 */
const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const Realtime = require('../src/js/realtime.js');

const RAIZ = path.join(__dirname, '..');
const leer = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');
const RUTA_REALTIME = path.join(RAIZ, 'apps-script', 'Realtime.gs');
const RUTA_SALUD = path.join(RAIZ, 'apps-script', 'Salud.gs');
const OMITIR_BACKEND = (fs.existsSync(RUTA_REALTIME) && fs.existsSync(RUTA_SALUD))
  ? false
  : 'Sin apps-script/Realtime.gs o Salud.gs en este entorno';

let previos = {};
function guardarGlobales(nombres) {
  previos = {};
  nombres.forEach(n => {
    previos[n] = Object.prototype.hasOwnProperty.call(global, n)
      ? { existe: true, valor: global[n] }
      : { existe: false };
  });
}
function restaurarGlobales() {
  Object.keys(previos).forEach(n => {
    if (previos[n].existe) global[n] = previos[n].valor;
    else delete global[n];
  });
  previos = {};
}

const UIDS = {
  'admin@example.test': 'u-admin',
  'coord@example.test': 'u-coord',
  'cons@example.test': 'u-cons',
  'tes@example.test': 'u-tes',
  'vol@example.test': 'u-vol',
  'baja@example.test': 'u-baja'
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

const PERMISO_LECTURA = {
  admin: () => true,
  superadmin: () => true,
  coordinador: () => true,
  consulta: (ep) => ['animales', 'grupos'].includes(ep),
  tesoreria: (ep) => ['donaciones', 'gastos', 'animales', 'socios'].includes(ep),
  voluntario: (ep) => ['animales', 'familias', 'grupos'].includes(ep)
};

function montarSalud(opciones = {}) {
  const props = Object.assign({
    RTDB_URL: 'https://rtdb.example.test/',
    RTDB_SECRET: 'secreto-falso',
    RTDB_UIDS_POR_EMAIL: JSON.stringify(UIDS),
    RTDB_OUTBOX: '[]'
  }, opciones.props || {});
  if (opciones.sinConfig) { delete props.RTDB_URL; delete props.RTDB_SECRET; }
  const llamadas = [];
  const correos = [];
  const logs = [];
  const triggers = [];
  const config = Object.assign({ ADMIN_EMAILS: ['admin@example.test'] }, opciones.config || {});
  const presencia = opciones.presencia === undefined ? {} : opciones.presencia;
  const eventos = opciones.eventos === undefined ? {} : opciones.eventos;
  const falla = opciones.falla || '';

  const ctx = {
    CONFIG: config,
    Logger: { log: (m) => logs.push(String(m)) },
    MailApp: {
      getRemainingDailyQuota: () => 100,
      sendEmail: (o) => { correos.push(o); }
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); }
      })
    },
    CacheService: {
      getScriptCache: () => ({ get: () => null, put: () => {} })
    },
    Utilities: {
      newBlob: (t) => ({ getBytes: () => ({ length: String(t).length }) })
    },
    UrlFetchApp: {
      fetch: (url, options) => {
        llamadas.push({ url, options });
        if (falla === 'red') throw new Error('sin red');
        if (falla === 'http') return { getResponseCode: () => 500, getContent: () => 'error' };
        if (falla === 'solo-events' && String(url).includes('/events.json')) {
          return { getResponseCode: () => 503, getContent: () => 'no disponible' };
        }
        if (String(url).includes('/presence.json')) {
          return { getResponseCode: () => 200, getContent: () => JSON.stringify(presencia) };
        }
        if (String(url).includes('/events.json')) {
          return { getResponseCode: () => 200, getContent: () => JSON.stringify(eventos) };
        }
        return { getResponseCode: () => 200, getContent: () => '{}' };
      }
    },
    ScriptApp: {
      WeekDay: { MONDAY: 1 },
      getProjectTriggers: () => triggers,
      deleteTrigger: (t) => {
        const i = triggers.indexOf(t);
        if (i !== -1) triggers.splice(i, 1);
      },
      newTrigger: (fn) => {
        const t = { fn, getHandlerFunction: () => fn };
        const create = () => { triggers.push(t); return t; };
        const atHour = (h) => { t.hour = h; return { create }; };
        return {
          timeBased: () => ({
            everyDays: (d) => { t.days = d; return { atHour }; },
            everyWeeks: (w) => {
              t.weeks = w;
              return {
                onWeekDay: (d) => { t.weekday = d; return { atHour }; },
                atHour
              };
            }
          })
        };
      }
    },
    _rolesUiEfectivos_: () => (typeof opciones.roles === 'function' ? opciones.roles() : (opciones.roles || rolesEjemplo())),
    _canReadEndpoint: (endpoint, user) => {
      const fn = PERMISO_LECTURA[String((user && user.role) || '').toLowerCase()];
      return fn ? fn(endpoint) : false;
    },
    encodeURIComponent, JSON, Date, Object, Array, String, Number, Math
  };
  vm.createContext(ctx);
  vm.runInContext(leer('apps-script/Realtime.gs'), ctx, { filename: 'Realtime.gs' });
  vm.runInContext(leer('apps-script/Salud.gs'), ctx, { filename: 'Salud.gs' });
  return { ctx, props, llamadas, correos, logs, triggers, config };
}

function resetRealtimeLocal() {
  if (Realtime._timer) { clearTimeout(Realtime._timer); Realtime._timer = null; }
  Realtime._uid = '';
  Realtime._ref = null;
  Realtime._refConexion = null;
  Realtime._refPresencia = null;
  Realtime._onDisconnect = null;
  Realtime._vistos = {};
  Realtime._pendientes = {};
  Realtime._primeraSnapshot = true;
  Realtime._sdkCargando = null;
  Realtime._debounceMs = 0;
  Realtime._estado = 'inactivo';
  Realtime._conectado = false;
  Realtime._conectadoAlgunaVez = false;
}

beforeEach(resetRealtimeLocal);
afterEach(() => {
  restaurarGlobales();
  resetRealtimeLocal();
});

describe('Reglas RTDB: presencia de solo lectura para el backend', () => {
  it('events sigue siendo solo lectura propia y presence cada usuario escribe solo su nodo', () => {
    const reglas = JSON.parse(leer('docs/RTDB_REGLAS.json'));
    assert.equal(reglas.rules['.read'], false);
    assert.equal(reglas.rules['.write'], false);
    assert.equal(reglas.rules.events.$uid['.read'], 'auth != null && auth.uid === $uid');
    assert.equal(reglas.rules.events.$uid['.write'], false);
    assert.equal(reglas.rules.presence.$uid['.read'], false);
    assert.equal(reglas.rules.presence.$uid['.write'], 'auth != null && auth.uid === $uid');
  });
});

describe('Realtime presencia: una marca por pestaña con onDisconnect().remove()', () => {
  function fakeDb() {
    const refs = [];
    const sets = [];
    const removes = [];
    const odRemoves = [];
    const odCancels = [];
    const estado = { throwEnSet: false, rechazarSet: false };
    const db = {
      ref(ruta) {
        const ref = {
          ruta,
          handlers: {},
          offs: 0,
          on(evt, cb) { this.handlers[evt] = cb; },
          off() { this.offs++; },
          onDisconnect() {
            return {
              remove: () => { odRemoves.push(ruta); return Promise.resolve(); },
              cancel: () => { odCancels.push(ruta); return Promise.resolve(); }
            };
          },
          set(v) {
            if (estado.throwEnSet) throw new Error('permiso denegado');
            sets.push({ ruta, v });
            return estado.rechazarSet ? Promise.reject(new Error('permiso denegado')) : Promise.resolve();
          },
          remove() { removes.push(ruta); return Promise.resolve(); }
        };
        refs.push(ref);
        return ref;
      }
    };
    return { db, refs, sets, removes, odRemoves, odCancels, estado };
  }

  function montarRealtimeConPresencia() {
    guardarGlobales(['CONFIG', 'Auth', 'window', 'Dashboard']);
    const fake = fakeDb();
    let reprogramaciones = 0;
    global.CONFIG = {
      firebase: { databaseURL: 'https://rtdb.example.test' },
      realtime: { habilitado: true }
    };
    global.Auth = { currentUser: { uid: 'u1' } };
    global.window = { firebase: { database: () => fake.db } };
    global.Dashboard = { _reprogramarSyncRealtime: () => { reprogramaciones++; } };
    return {
      fake,
      reprogramaciones: () => reprogramaciones
    };
  }

  it('escribe presence/{uid}/{conexion} al conectar, la borra al detener y avisa al Dashboard', async () => {
    const { fake, reprogramaciones } = montarRealtimeConPresencia();
    const ok = await Realtime.iniciar('u1');
    assert.equal(ok, true);
    const pres = fake.refs.find(r => r.ruta.startsWith('presence/u1/'));
    assert.ok(pres, 'crea una referencia de presencia');
    assert.equal(pres.ruta.split('/').length, 3);
    assert.deepEqual(fake.odRemoves, [pres.ruta], 'registra onDisconnect().remove()');
    assert.equal(fake.sets.length, 0, 'no escribe hasta estar conectado');

    const info = fake.refs.find(r => r.ruta === '.info/connected');
    info.handlers.value({ val: () => true });
    assert.equal(Realtime.conectado(), true);
    assert.equal(reprogramaciones(), 1);
    assert.equal(fake.sets.length, 1);
    assert.equal(fake.sets[0].ruta, pres.ruta);
    assert.deepEqual(Object.keys(fake.sets[0].v), ['ts']);
    assert.equal(typeof fake.sets[0].v.ts, 'number');
    assert.ok(!JSON.stringify(fake.sets[0].v).includes('@'), 'sin datos personales');

    info.handlers.value({ val: () => false });
    assert.equal(Realtime.conectado(), false);
    assert.equal(reprogramaciones(), 2);
    info.handlers.value({ val: () => true });
    assert.equal(fake.sets.length, 2, 'al reconectar vuelve a marcar la pestaña');

    Realtime.detener();
    assert.deepEqual(fake.odCancels, [pres.ruta]);
    assert.deepEqual(fake.removes, [pres.ruta]);
    assert.equal(Realtime._refPresencia, null);
    assert.equal(Realtime._onDisconnect, null);
    assert.equal(Realtime.conectado(), false);
  });

  it('si las reglas aún no permiten escribir presence, la app sigue conectada sin romper', async () => {
    const { fake, reprogramaciones } = montarRealtimeConPresencia();
    fake.estado.rechazarSet = true;
    assert.equal(await Realtime.iniciar('u1'), true);
    const info = fake.refs.find(r => r.ruta === '.info/connected');
    assert.doesNotThrow(() => info.handlers.value({ val: () => true }));
    assert.equal(Realtime.conectado(), true);
    assert.equal(reprogramaciones(), 1);
  });

  it('un error síncrono al escribir presence tampoco corta la conexión', async () => {
    const { fake, reprogramaciones } = montarRealtimeConPresencia();
    fake.estado.throwEnSet = true;
    assert.equal(await Realtime.iniciar('u1'), true);
    const info = fake.refs.find(r => r.ruta === '.info/connected');
    assert.doesNotThrow(() => info.handlers.value({ val: () => true }));
    assert.equal(Realtime.conectado(), true);
    assert.equal(reprogramaciones(), 1);
  });
});

describe('Salud.gs · monitorización RTDB con backend simulado', { skip: OMITIR_BACKEND }, () => {
  it('sin configuración RTDB no llama a la red, no alerta y no manda correo', () => {
    const { ctx, llamadas, correos } = montarSalud({ sinConfig: true });
    const res = ctx.auditarRealtime();
    assert.equal(res.configurado, false);
    assert.equal(res.ok, true);
    assert.equal(res.alertas.length, 0);
    assert.equal(llamadas.length, 0);
    const dia = ctx.alertasRealtimeDiaria();
    assert.equal(dia.envio, undefined);
    assert.equal(correos.length, 0);
  });

  it('lectura limpia: cuenta conexiones, cuentas potenciales y bytes; no envía correo', () => {
    const presencia = {
      u1: { c1: { ts: 1 }, c2: { ts: 2 } },
      u2: { c3: { ts: 3 } }
    };
    const eventos = { u1: { animales: { v: 'v1', ts: 1 } } };
    const { ctx, llamadas, correos, logs } = montarSalud({ presencia, eventos });
    const res = ctx.auditarRealtime();
    assert.equal(res.ok, true);
    assert.equal(res.alertas.length, 0);
    assert.equal(res.conexiones.actuales, 3);
    assert.equal(res.conexiones.uids_presencia, 2);
    assert.equal(res.conexiones.uids_potenciales, 5);
    assert.equal(res.conexiones.limite_spark, 100);
    assert.ok(res.almacenamiento.bytes > 0);
    assert.equal(res.almacenamiento.limite_spark, 1024 * 1024 * 1024);
    assert.equal(res.cola.pendientes, 0);
    assert.equal(llamadas.length, 2);
    assert.ok(llamadas.every(c => c.options.method === 'get'));
    assert.ok(llamadas.every(c => c.options.muteHttpExceptions === true));
    assert.ok(llamadas.every(c => !c.options.headers && !/Authorization/i.test(JSON.stringify(c.options))));
    assert.ok(llamadas.some(c => c.url.includes('/presence.json?auth=secreto-falso')));
    assert.ok(llamadas.some(c => c.url.includes('/events.json?auth=secreto-falso')));

    const dia = ctx.alertasRealtimeDiaria();
    assert.equal(dia.envio, undefined);
    assert.equal(correos.length, 0);
    assert.ok(logs.some(l => l.includes('Salud RTDB:')));
  });

  it('alerta por conexiones, almacenamiento y cola, y envía un correo a administración', () => {
    const presencia = { u1: {} };
    for (let i = 0; i < 80; i++) presencia.u1['c' + i] = { ts: i };
    const ahora = Date.now();
    const cola = [
      { id: 'animales_v2', dominio: 'animales', v: 'v2', ts: ahora - 10 * 60 * 1000, intentos: 4 },
      { id: 'socios_v1', dominio: 'socios', v: 'v1', ts: ahora - 2 * 60 * 60 * 1000, intentos: 0 }
    ];
    const { ctx, correos } = montarSalud({
      presencia,
      eventos: { x: '01234567890123456789' },
      props: { RTDB_OUTBOX: JSON.stringify(cola) },
      config: {
        ADMIN_EMAILS: ['admin@example.test'],
        ALERTA_RTDB_BYTES: 10,
        ALERTA_RTDB_COLA: 2
      }
    });
    const res = ctx.auditarRealtime();
    assert.equal(res.ok, false);
    const texto = res.alertas.join(' | ');
    assert.match(texto, /Conexiones simultáneas en RTDB: 80/);
    assert.match(texto, /Almacenamiento de eventos en RTDB/);
    assert.match(texto, /pendientes/);
    assert.match(texto, /reintentos cerca del máximo \(4\/5\)/);
    assert.match(texto, /caducado/);
    assert.equal(res.cola.pendientes, 2);
    assert.equal(res.cola.reintentando, 1);
    assert.equal(res.cola.max_intentos, 4);
    assert.equal(res.cola.caducados, 1);

    const dia = ctx.alertasRealtimeDiaria();
    assert.equal(correos.length, 1);
    assert.equal(dia.envio.ok, true);
    assert.equal(correos[0].to, 'admin@example.test');
    assert.match(correos[0].subject, /GN Encuestas: RTDB con \d+ aviso\(s\)/);
    assert.match(correos[0].body, /Monitorización de Firebase Realtime Database/);
    assert.match(correos[0].body, /Alertas:/);
    assert.ok(!correos[0].body.includes('secreto-falso'), 'el secreto no sale en el correo');
    assert.ok(!correos[0].body.includes('@'), 'el cuerpo no filtra correos');
  });

  it('los umbrales se pueden sobrescribir en Propiedades del script', () => {
    const presencia = { u1: { c1: { ts: 1 }, c2: { ts: 2 }, c3: { ts: 3 } } };
    const { ctx, config } = montarSalud({
      presencia,
      props: { ALERTA_RTDB_CONEXIONES: '2' }
    });
    ctx._rolesUiEfectivos_ = () => ({});
    const res = ctx.auditarRealtime();
    assert.equal(config.ALERTA_RTDB_CONEXIONES, undefined);
    assert.equal(res.conexiones.umbral, 2);
    assert.match(res.alertas.join(' | '), /Conexiones simultáneas en RTDB: 3 \(umbral 2/);
  });

  it('un fallo parcial o total de lectura de RTDB genera alerta y correo', () => {
    const parcial = montarSalud({ falla: 'solo-events' });
    const res = parcial.ctx.auditarRealtime();
    assert.equal(res.ok, false);
    const texto = res.alertas.join(' | ');
    assert.match(texto, /RTDB no responde a la monitorización/);
    assert.match(texto, /presence: ok; events: HTTP 503/);
    assert.ok(res.errores.some(e => e.includes('events: HTTP 503')));
    parcial.ctx.alertasRealtimeDiaria();
    assert.equal(parcial.correos.length, 1);

    const red = montarSalud({ falla: 'red' });
    const resRed = red.ctx.auditarRealtime();
    assert.equal(resRed.ok, false);
    assert.match(resRed.alertas.join(' | '), /presence: sin red; events: sin red/);
    red.ctx.alertasRealtimeDiaria();
    assert.equal(red.correos.length, 1);
  });

  it('instalarTriggersSalud incluye la alerta diaria de RTDB y es idempotente', () => {
    const { ctx, triggers } = montarSalud();
    const r1 = ctx.instalarTriggersSalud();
    assert.equal(r1.ok, true);
    assert.deepEqual([...r1.instalados].sort(), ['alertasCuotaDiaria', 'alertasRealtimeDiaria', 'auditarIntegridadSemanal']);
    assert.equal(triggers.length, 3);
    const rt = triggers.find(t => t.getHandlerFunction() === 'alertasRealtimeDiaria');
    assert.ok(rt);
    assert.equal(rt.days, 1);
    assert.equal(rt.hour, 9);

    const est = ctx.estadoTriggersSalud();
    assert.equal(est.ok, true);
    assert.equal(est.realtime, true);
    assert.equal(est.cuota, true);
    assert.equal(est.integridad, true);

    const r2 = ctx.instalarTriggersSalud();
    assert.equal(r2.ok, true);
    assert.equal(triggers.length, 3, 'reemplaza los anteriores sin duplicar');

    const i = triggers.findIndex(t => t.getHandlerFunction() === 'alertasRealtimeDiaria');
    triggers.splice(i, 1);
    const est2 = ctx.estadoTriggersSalud();
    assert.equal(est2.ok, false);
    assert.equal(est2.realtime, false);
  });
});

describe('Fase 4 · documentación operativa (fuera del repo interno)', () => {
  it('existen runbook de cuotas, Blaze y apagado de emergencia sin secretos', () => {
    const doc = leer('docs/RTDB_OPERACION.md');
    assert.match(doc, /Blaze/);
    assert.match(doc, /ALERTA_RTDB_CONEXIONES/);
    assert.match(doc, /RTDB_OUTBOX/);
    assert.match(doc, /presence/);
    assert.match(doc, /REALTIME_ENABLED=false/);
    assert.match(doc, /CONFIG\.realtime\.habilitado/);
    assert.match(doc, /apagado de emergencia/i);
    assert.match(doc, /9\.030|9030/);
    assert.doesNotMatch(doc, /secreto-falso|AIza[0-9A-Za-z_-]{20,}/);
    assert.doesNotMatch(doc, /@gmail\.com|@hotmail\.com/i);
  });
});
