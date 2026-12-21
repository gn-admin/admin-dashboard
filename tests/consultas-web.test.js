/**
 * Consultas web: aviso en la campana para admin/coordinación a partir de los
 * correos sin leer con asunto «[Web] Consulta de adopción: …» o
 * «[Web] Contacto general …». Se extraen contacto y animal del HTML del correo
 * y se escapa todo en el panel.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

global.Icons = require('../src/js/icons.js');
const Dashboard = require('../src/js/dashboard.js');
const API = require('../src/js/api.js');

const RAIZ = path.join(__dirname, '..');
const RUTA_CONSULTAS = path.join(RAIZ, 'apps-script', 'ConsultasWeb.gs');
const RUTA_SYNC = path.join(RAIZ, 'apps-script', 'SyncComun.gs');
const RUTA_PUSH = path.join(RAIZ, 'apps-script', 'Push.gs');
const FUENTE = fs.existsSync(RUTA_CONSULTAS) ? fs.readFileSync(RUTA_CONSULTAS, 'utf8') : '';
const FUENTE_PUSH = fs.existsSync(RUTA_PUSH) ? fs.readFileSync(RUTA_PUSH, 'utf8') : '';
const OMITIR = FUENTE ? false : 'Sin apps-script/ConsultasWeb.gs en este entorno';
const OMITIR_PUSH = OMITIR || (FUENTE_PUSH ? false : 'Sin apps-script/Push.gs en este entorno');

function dash(rol, extra = {}) {
  const d = Object.create(Dashboard);
  d._currentUser = () => ({ role: rol });
  d.consultasWeb = [];
  d._consultasWebCargando = null;
  d._consultasWebUltimoIntento = 0;
  d._scheduleTopbarAlerts = () => { d._alertasProgramadas = (d._alertasProgramadas || 0) + 1; };
  d.injectIcons = () => {};
  d.closeNotifPanel = () => {};
  return Object.assign(d, extra);
}

describe('Consultas web · permisos y API', () => {
  it('API.getConsultasWeb pide el endpoint consultas-web', async () => {
    const prev = API._get;
    const llamadas = [];
    API._get = async (ep) => {
      llamadas.push(ep);
      return { status: 'success', data: { total: 0, consultas: [] } };
    };
    try {
      const res = await API.getConsultasWeb();
      assert.deepEqual(llamadas, ['consultas-web']);
      assert.deepEqual(res.data.consultas, []);
    } finally {
      API._get = prev;
    }
  });

  it('solo admin y coordinación pueden ver las consultas web', () => {
    for (const rol of ['admin', 'coordinador']) {
      const d = dash(rol);
      assert.equal(d._puedeVerConsultasWeb(), true, rol);
      d.consultasWeb = [{ nombre: 'Ana', animal: 'Luna' }];
      assert.equal(d._alertasConsultasWeb().length, 1, rol);
    }
    for (const rol of ['voluntario', 'tesoreria', 'consulta', 'sin_acceso']) {
      const d = dash(rol, { consultasWeb: [{ nombre: 'Ana', animal: 'Luna' }] });
      assert.equal(d._puedeVerConsultasWeb(), false, rol);
      assert.deepEqual(d._alertasConsultasWeb(), [], rol);
    }
  });

  it('carga solo para admin/coordinación, reutiliza la petición en vuelo y respeta el enfriamiento', async () => {
    const prevApi = global.API;
    let llamadas = 0;
    let resolver;
    global.API = {
      getConsultasWeb: () => {
        llamadas++;
        return new Promise((resolve) => { resolver = resolve; });
      }
    };
    try {
      const d = dash('admin');
      const p1 = d._ensureConsultasWeb();
      const p2 = d._ensureConsultasWeb();
      assert.equal(p1, p2, 'no duplica peticiones en vuelo');
      assert.equal(llamadas, 1);
      resolver({
        status: 'success',
        data: { total: 1, consultas: [{ id: 'm1', nombre: 'Ana', animal: 'Luna', email: 'ana@example.test' }] }
      });
      await p1;
      assert.equal(d.consultasWeb.length, 1);
      assert.equal(d.consultasWeb[0].animal, 'Luna');
      assert.equal(d._alertasProgramadas, 1);
      assert.equal(d._ensureConsultasWeb(), null, 'respeta el enfriamiento');
      assert.equal(llamadas, 1);

      d._consultasWebUltimoIntento = Date.now() - 46000;
      global.API.getConsultasWeb = async () => ({ status: 'success', data: { total: 0, consultas: [] } });
      await d._ensureConsultasWeb();
      assert.equal(d.consultasWeb.length, 0, 'el aviso desaparece al leer el correo');
    } finally {
      if (prevApi === undefined) delete global.API;
      else global.API = prevApi;
    }
  });

  it('un rol sin permiso no llama a la API', async () => {
    const prevApi = global.API;
    let llamadas = 0;
    global.API = {
      getConsultasWeb: async () => {
        llamadas++;
        return { status: 'success', data: { total: 0, consultas: [] } };
      }
    };
    try {
      const d = dash('voluntario');
      assert.equal(d._ensureConsultasWeb(), null);
      assert.equal(llamadas, 0);
    } finally {
      if (prevApi === undefined) delete global.API;
      else global.API = prevApi;
    }
  });

  it('si falla la lectura conserva la lista anterior y no deja la petición colgada', async () => {
    const prevApi = global.API;
    const prevWarn = console.warn;
    global.API = { getConsultasWeb: async () => { throw new Error('Gmail no disponible'); } };
    console.warn = () => {};
    try {
      const previa = [{ id: 'm1', nombre: 'Ana', animal: 'Luna' }];
      const d = dash('coordinador', { consultasWeb: previa });
      const res = await d._ensureConsultasWeb();
      assert.equal(res.length, 1);
      assert.equal(d.consultasWeb.length, 1);
      assert.equal(d._consultasWebCargando, null);
    } finally {
      console.warn = prevWarn;
      if (prevApi === undefined) delete global.API;
      else global.API = prevApi;
    }
  });

  it('descarta una respuesta que llega después de cambiar de usuario', async () => {
    const prevApi = global.API;
    let resolver;
    global.API = { getConsultasWeb: () => new Promise((resolve) => { resolver = resolve; }) };
    try {
      const d = dash('admin');
      const p = d._ensureConsultasWeb();
      // Equivale a resetUserState() al cerrar sesión o cambiar de cuenta.
      d.consultasWeb = [];
      d._consultasWebCargando = null;
      d._consultasWebUltimoIntento = 0;
      resolver({ status: 'success', data: { total: 1, consultas: [{ nombre: 'Ajeno', animal: 'Luna' }] } });
      await p;
      assert.deepEqual(d.consultasWeb, [], 'no debe pintar datos de la sesión anterior');
      assert.equal(d._alertasProgramadas, undefined);
    } finally {
      if (prevApi === undefined) delete global.API;
      else global.API = prevApi;
    }
  });
});

describe('Consultas web · campana', () => {
  it('muestra solo con consultas: nombre, animal, contacto, mensaje y enlace a Gmail', () => {
    const d = dash('admin');
    const html = d._notifPanelHtml([], [], [], null, [{
      id: 'm1',
      nombre: 'Ana <b>Prueba</b>',
      animal: 'Luna & <script>alert(1)</script>',
      email: 'ana@example.test',
      telefono: '+34600000000',
      mensaje: 'Hola <img src=x onerror=alert(1)>'
    }]);
    assert.match(html, /Consultas web/);
    assert.match(html, /Ana &lt;b&gt;Prueba&lt;\/b&gt;/);
    assert.match(html, /Animal: Luna &amp; &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.match(html, /ana@example\.test/);
    assert.match(html, /\+34600000000/);
    assert.match(html, /Hola &lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(html, /<script>|<img src=x/);
    assert.match(html, /notif-section/);
    assert.match(html, /<a class="notif-consulta-gmail" href="https:\/\/mail\.google\.com\/mail\/\?authuser=nebakadopciones@gmail\.com#all\/m1" target="_blank" rel="noopener noreferrer" title="Abrir este correo en Gmail">Abrir en Gmail /);
  });

  it('cada consulta enlaza su correo en Gmail con la cuenta de la campaña', () => {
    const d = dash('admin');
    const html = d._notifPanelHtml([], [], [], null, [
      { id: 'abc123', nombre: 'Ana', animal: 'Luna' },
      { id: 'msg/2+3', gmail_url: 'https://evil.example/mail/?authuser=otra#all/x', nombre: 'Luis' },
      { gmail_url: 'https://mail.google.com/mail/?authuser=nebakadopciones@gmail.com#all/prehecho', nombre: 'Eva' },
      { nombre: 'Sin id' }
    ]);
    const enlaces = [...html.matchAll(/<a class="notif-consulta-gmail" href="([^"]+)" target="_blank" rel="noopener noreferrer"/g)].map(m => m[1]);
    assert.equal(enlaces.length, 4);
    assert.equal(enlaces[0], 'https://mail.google.com/mail/?authuser=nebakadopciones@gmail.com#all/abc123');
    assert.equal(enlaces[1], 'https://mail.google.com/mail/?authuser=nebakadopciones@gmail.com#all/msg%2F2%2B3');
    assert.equal(enlaces[2], 'https://mail.google.com/mail/?authuser=nebakadopciones@gmail.com#all/prehecho');
    assert.equal(enlaces[3], 'https://mail.google.com/mail/?authuser=nebakadopciones@gmail.com#all');
    assert.equal((html.match(/Abrir en Gmail/g) || []).length, 4);
  });

  it('sin consultas no pinta la sección ni añade el contador', () => {
    const d = dash('admin');
    const html = d._notifPanelHtml([], [], [], null, []);
    assert.doesNotMatch(html, /Consultas web/);
    assert.match(html, /Todo al día/);
  });

  it('un rol sin permiso no ve consultas aunque haya datos en memoria', () => {
    const d = dash('voluntario', { consultasWeb: [{ nombre: 'Ana', animal: 'Luna' }] });
    const html = d._notifPanelHtml([], [], [], null, d._alertasConsultasWeb());
    assert.doesNotMatch(html, /Consultas web|Ana|Luna/);
  });

  it('el badge de la campana suma las consultas web sin leer', () => {
    const prevDoc = global.document;
    const el = {
      'notif-wrap': { hidden: true },
      'notif-btn': { title: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } },
      'notif-panel': { hidden: true, innerHTML: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } },
      'notif-badge': { hidden: true, textContent: '' }
    };
    global.document = { getElementById: (id) => el[id] || null };
    try {
      const d = dash('admin', {
        puedeAccederPagina: () => false,
        _puedeVerEncuestasAlertas: () => false,
        _puedeGestionarRecordatorios: () => false,
        _puedeVerAlertasVoluntariado: () => false,
        _alertasVoluntariado: () => null,
        _alertasSociosHoy: () => [],
        _alertasRecordatorios: () => [],
        _alertasEncuestasHoy: () => [],
        _ensureConsultasWeb: () => null,
        consultasWeb: [
          { nombre: 'Ana', animal: 'Luna', email: 'ana@example.test' },
          { nombre: 'Luis', animal: 'Milo' }
        ]
      });
      d._renderTopbarAlerts();
      assert.equal(el['notif-wrap'].hidden, false);
      assert.equal(el['notif-badge'].hidden, false);
      assert.equal(el['notif-badge'].textContent, '2');
      assert.match(el['notif-panel'].innerHTML, /Consultas web/);
      assert.match(el['notif-panel'].innerHTML, /Animal: Luna/);

      d.consultasWeb = [];
      d._renderTopbarAlerts();
      assert.equal(el['notif-badge'].hidden, true);
      assert.match(el['notif-panel'].innerHTML, /Todo al día/);
    } finally {
      if (prevDoc === undefined) delete global.document;
      else global.document = prevDoc;
    }
  });
});

// Plantilla real del formulario de contacto general de la web (EmailJS):
// tabla con Nombre, Email, Teléfono, Dirección, Asunto y Animal / caso, y el
// mensaje en un div con white-space:pre-line.
function htmlContactoGeneral({ nombre, email, telefono = '', direccion = '', asunto = '', mensaje }) {
  const fila = (etiqueta, valor) => (valor ? '<tr><td style="width:160px;">' + etiqueta + '</td><td style="font-weight:bold;">' + valor + '</td></tr>' : '');
  return '<div style="margin:0;padding:24px;background:#f3fbf6;font-family:Arial,Helvetica,sans-serif;color:#102018;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;">'
    + '<tr><td style="background:#0f5f31;padding:20px 24px;"><p>Grupo Nebak · Web</p><h1>Contacto general</h1></td></tr>'
    + '<tr><td style="padding:24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
    + fila('Nombre', nombre) + fila('Email', email) + fila('Teléfono', telefono) + fila('Dirección', direccion) + fila('Asunto', asunto)
    + '</table>'
    + (mensaje ? '<div style="margin-top:18px;padding:16px;background:#f3fbf6;border-left:4px solid #1fbf5b;white-space:pre-line;">' + mensaje + '</div>' : '')
    + '</td></tr></table></div>';
}

// ==================== Backend local (apps-script, no versionado) ====================
// La plantilla de abajo replica la estructura real del correo con datos ficticios.
function htmlConsulta({ nombre, email, telefono, animal, slug, mensaje }) {
  return '<!DOCTYPE html><html lang=""><body><div style="margin:0;padding:24px;background:#f3fbf6;font-family:Arial,Helvetica,sans-serif;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;">'
    + '<tr><td style="background:#0f5f31;padding:20px 24px;"><p>Grupo Nebak · Web</p><h1>Solicitud de adopción</h1></td></tr>'
    + '<tr><td style="padding:24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
    + '<tr><td style="width:160px;">Nombre</td><td style="font-weight:bold;">' + nombre + '</td></tr>'
    + '<tr><td>Email</td><td>' + email + '</td></tr>'
    + '<tr><td>Teléfono</td><td>' + telefono + '</td></tr>'
    + '<tr><td>Animal / caso</td><td>' + animal + '</td></tr>'
    + '<tr><td>Ficha (slug)</td><td>' + slug + '</td></tr>'
    + '</table>'
    + '<div style="margin-top:18px;padding:16px;background:#f3fbf6;border-left:4px solid #1fbf5b;white-space:pre-line;">' + mensaje + '</div>'
    + '<a href="mailto:' + email + '" style="display:inline-block;">Responder</a>'
    + '</td></tr>'
    + '<tr><td style="padding:16px 24px;background:#e9f7ef;">Enviado desde <a href="https://www.gruponebak.net/publicaciones/' + slug + '.html">https:&#x2F;&#x2F;www.gruponebak.net&#x2F;publicaciones&#x2F;' + slug + '.html</a><br>\n'
    + '2026-12-18T16:41:00.457Z · adopcion-animal</td></tr>'
    + '</table></div></body></html>';
}

function mensajeMock({ id, asunto, html, unread = true, replyTo = '', marcas = null }) {
  return {
    getId: () => id,
    getSubject: () => asunto,
    getBody: () => html,
    getReplyTo: () => replyTo,
    getDate: () => new Date('2026-12-18T16:41:00.000Z'),
    isUnread: () => unread,
    markRead: () => { if (marcas) marcas.read.push(id); },
    markUnread: () => { if (marcas) marcas.unread.push(id); },
    getThread: () => { if (marcas) marcas.thread.push(id); return null; }
  };
}

function montarBackend(opts = {}) {
  const store = {};
  const busquedas = [];
  const props = opts.props || {};
  let ultimoPut = null;
  let triggers = (opts.triggers || []).slice();
  const mensajes = opts.mensajes || [];
  const scriptApp = {
    getProjectTriggers: () => triggers.slice(),
    deleteTrigger: (t) => { triggers = triggers.filter((x) => x !== t); },
    newTrigger: (handler) => {
      const def = { handler };
      const crear = () => {
        const trigger = { getHandlerFunction: () => handler, _def: def };
        triggers.push(trigger);
        return trigger;
      };
      return {
        timeBased: () => ({
          everyMinutes: (minutos) => {
            def.tipo = 'minutos';
            def.minutos = minutos;
            return { create: crear };
          },
          atHour: (hora) => ({
            everyDays: (dias) => {
              def.tipo = 'diario';
              def.hora = hora;
              def.dias = dias;
              return { create: crear };
            }
          })
        })
      };
    }
  };
  const ctx = {
    GmailApp: {
      search: (q, start, max) => {
        busquedas.push({ q, start, max });
        if (opts.errorBusqueda) throw new Error('Gmail caído');
        return [{ getMessages: () => mensajes }];
      }
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
        put: (k, v, seg) => { store[k] = v; ultimoPut = { k, v, seg }; }
      })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); },
        deleteProperty: (k) => { delete props[k]; }
      })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    ScriptApp: scriptApp,
    CONFIG: {
      GESTOR_BASE_URL: 'https://panel.example.test/admin-dashboard',
      sheets: {},
      surveys: {}
    },
    console
  };
  vm.createContext(ctx);
  vm.runInContext(FUENTE, ctx, { filename: 'ConsultasWeb.gs' });
  if (fs.existsSync(RUTA_SYNC)) {
    vm.runInContext(fs.readFileSync(RUTA_SYNC, 'utf8'), ctx, { filename: 'SyncComun.gs' });
  }
  if (FUENTE_PUSH) {
    vm.runInContext(FUENTE_PUSH, ctx, { filename: 'Push.gs' });
  }
  return { ctx, busquedas, store, props, getUltimoPut: () => ultimoPut, getTriggers: () => triggers };
}

describe('Consultas web · backend Apps Script', () => {
  it('el endpoint solo se autoriza a admin y coordinación', {
    skip: OMITIR || (!fs.existsSync(RUTA_SYNC) ? 'Sin apps-script/SyncComun.gs en este entorno' : false)
  }, () => {
    const { ctx } = montarBackend();
    assert.equal(ctx._canReadEndpoint('consultas-web', { role: 'admin' }), true);
    assert.equal(ctx._canReadEndpoint('consultas-web', { role: 'coordinador' }), true);
    for (const rol of ['voluntario', 'tesoreria', 'consulta', 'sin_acceso']) {
      assert.equal(ctx._canReadEndpoint('consultas-web', { role: rol }), false, rol);
    }
  });

  it('lee Gmail sin marcar como leído y extrae contacto y animal del HTML', { skip: OMITIR }, () => {
    const html = htmlConsulta({
      nombre: 'Ana &amp; Prueba',
      email: 'ana@example.test',
      telefono: '+34600000000',
      animal: 'Luna',
      slug: 'luna-00000',
      mensaje: 'Hola, quiero adoptar a Luna.&lt;3\nGracias'
    });
    const mensajes = [
      mensajeMock({ id: 'm1', asunto: '[Web] Consulta de adopción: Luna — Luna · Ana', html }),
      mensajeMock({ id: 'm2', asunto: '[Web] Consulta de adopción: Milo — Milo · Luis', html, unread: false }),
      mensajeMock({ id: 'm3', asunto: 'Otro asunto', html })
    ];
    const { ctx, busquedas, getUltimoPut } = montarBackend({ mensajes });
    const res = ctx.consultasWebListar();
    assert.equal(res.status, 'success');
    assert.equal(res.data.total, 1);
    const c = res.data.consultas[0];
    assert.equal(c.id, 'm1');
    assert.equal(c.gmail_url, 'https://mail.google.com/mail/?authuser=nebakadopciones@gmail.com#all/m1');
    assert.equal(c.nombre, 'Ana & Prueba');
    assert.equal(c.email, 'ana@example.test');
    assert.equal(c.telefono, '+34600000000');
    assert.equal(c.animal, 'Luna');
    assert.equal(c.mensaje, 'Hola, quiero adoptar a Luna.<3\nGracias');
    assert.equal(c.fecha, '2026-12-18T16:41:00.000Z');
    assert.equal(c.slug, undefined);
    assert.equal(c.tipo, undefined);
    assert.match(busquedas[0].q, /is:unread/);
    assert.match(busquedas[0].q, /Consulta de adopción/);
    assert.match(busquedas[0].q, /Contacto general/);
    assert.match(busquedas[0].q, /\{subject:"[^"]+" subject:"[^"]+"\}/);
    assert.equal(busquedas[0].max, 20);
    assert.equal(getUltimoPut().seg, 30);

    const res2 = ctx.consultasWebListar();
    assert.deepEqual(res2.data, res.data);
    assert.equal(busquedas.length, 1, 'la segunda lectura sale de caché');
  });

  it('tolera campos ausentes y usa Reply-To como email', { skip: OMITIR }, () => {
    const html = '<html><body><table><tr><td>Nombre</td><td>Solo Nombre</td></tr></table></body></html>';
    const mensajes = [
      mensajeMock({ id: 'm4', asunto: '[Web] Consulta de adopción: prueba', html, replyTo: 'reply@example.test' })
    ];
    const res = montarBackend({ mensajes }).ctx.consultasWebListar();
    assert.equal(res.status, 'success');
    const c = res.data.consultas[0];
    assert.equal(c.nombre, 'Solo Nombre');
    assert.equal(c.gmail_url, 'https://mail.google.com/mail/?authuser=nebakadopciones@gmail.com#all/m4');
    assert.equal(c.email, 'reply@example.test');
    assert.equal(c.telefono, '');
    assert.equal(c.animal, '');
    assert.equal(c.mensaje, '');
    assert.equal(c.fecha, '2026-12-18T16:41:00.000Z');
  });

  it('si Gmail falla devuelve error sin cachear', { skip: OMITIR }, () => {
    const { ctx, getUltimoPut } = montarBackend({ errorBusqueda: true });
    const res = ctx.consultasWebListar();
    assert.equal(res.status, 'error');
    assert.match(res.error, /consultas web/i);
    assert.equal(getUltimoPut(), null);
  });

  it('incluye los correos de contacto general con la plantilla real de la web', { skip: OMITIR }, () => {
    const html = htmlContactoGeneral({
      nombre: 'Ana Prueba',
      email: 'ana@example.test',
      telefono: '600111222',
      direccion: 'Calle Falsa 1',
      asunto: 'Consulta general',
      mensaje: 'Hola,\nquiero informacion\nGracias'
    });
    const mensajes = [
      mensajeMock({ id: 'c1', asunto: '[Web] Contacto general · Ana Prueba', html }),
      mensajeMock({ id: 'c2', asunto: '[Web] Contacto general · Luis', html: htmlContactoGeneral({ nombre: 'Luis', email: 'luis@example.test', mensaje: 'Solo mensaje' }), unread: false }),
      mensajeMock({ id: 'c3', asunto: '[Web] Voluntariado · Eva', html }),
      mensajeMock({ id: 'c4', asunto: 'Contacto general', html })
    ];
    const { ctx, busquedas } = montarBackend({ mensajes });
    const res = ctx.consultasWebListar();
    assert.equal(res.status, 'success');
    assert.equal(res.data.total, 1);
    const c = res.data.consultas[0];
    assert.equal(c.id, 'c1');
    assert.equal(c.asunto, '[Web] Contacto general · Ana Prueba');
    assert.equal(c.nombre, 'Ana Prueba');
    assert.equal(c.email, 'ana@example.test');
    assert.equal(c.telefono, '600111222');
    assert.equal(c.animal, '');
    assert.equal(c.mensaje, 'Hola,\nquiero informacion\nGracias');
    assert.equal(c.gmail_url, 'https://mail.google.com/mail/?authuser=nebakadopciones@gmail.com#all/c1');
    assert.match(busquedas[0].q, /Contacto general/);
  });

  it('el aviso push va a administración y coordinación sin marcar correos como leídos', { skip: OMITIR_PUSH }, () => {
    const html = htmlConsulta({
      nombre: 'Ana',
      email: 'ana@example.test',
      telefono: '+34600000000',
      animal: 'Luna',
      slug: 'luna-00000',
      mensaje: 'Hola'
    });
    const marcas = { read: [], unread: [], thread: [] };
    const mensajes = [
      mensajeMock({ id: 'm1', asunto: '[Web] Consulta de adopción: Luna — Luna · Ana', html, marcas })
    ];
    const { ctx, busquedas, props } = montarBackend({ mensajes });
    const llamadas = [];
    ctx.enviarPushARoles = (titulo, mensaje, url, tag, roles) => {
      llamadas.push({ titulo, mensaje, url, tag, roles: Array.from(roles || []) });
      return { enviados: 2, errores: 0, total: 2 };
    };
    const res = ctx.enviarPushConsultasWeb();
    assert.equal(res.consultas, 1);
    assert.equal(res.nuevas, 1);
    assert.equal(res.enviados, 2);
    assert.equal(res.errores, 0);
    assert.equal(llamadas.length, 1);
    assert.equal(llamadas[0].titulo, 'Nueva consulta web');
    assert.match(llamadas[0].mensaje, /consulta web sin leer/i);
    assert.equal(llamadas[0].url, 'https://panel.example.test/admin-dashboard/#dashboard');
    assert.equal(llamadas[0].tag, 'gn-consultas-web');
    assert.deepEqual(llamadas[0].roles, ['admin', 'coordinador']);
    assert.deepEqual(marcas, { read: [], unread: [], thread: [] });
    assert.equal(busquedas.length, 1);
    assert.match(busquedas[0].q, /is:unread/);
    assert.deepEqual(JSON.parse(props.PUSH_CONSULTAS_WEB_NOTIFICADAS), { m1: true });
  });

  it('no repite el aviso mientras el correo siga sin leer y avisa de las nuevas', { skip: OMITIR_PUSH }, () => {
    const html = htmlConsulta({
      nombre: 'Ana', email: 'ana@example.test', telefono: '+34600000000',
      animal: 'Luna', slug: 'luna-00000', mensaje: 'Hola'
    });
    const asunto = (nombre) => '[Web] Consulta de adopción: Luna — Luna · ' + nombre;
    const mensajes = [mensajeMock({ id: 'm1', asunto: asunto('Ana'), html })];
    const { ctx, store, props } = montarBackend({ mensajes });
    const limpiarCache = () => { Object.keys(store).forEach((k) => delete store[k]); };
    let llamadas = 0;
    ctx.enviarPushARoles = () => { llamadas++; return { enviados: 2, errores: 0, total: 2 }; };
    assert.equal(ctx.enviarPushConsultasWeb().nuevas, 1);
    assert.equal(llamadas, 1);

    limpiarCache();
    let res = ctx.enviarPushConsultasWeb();
    assert.equal(res.nuevas, 0);
    assert.equal(llamadas, 1, 'no reenvía si el correo sigue sin leer');

    mensajes.splice(0, mensajes.length,
      mensajeMock({ id: 'm1', asunto: asunto('Ana'), html }),
      mensajeMock({ id: 'm2', asunto: asunto('Luis'), html })
    );
    limpiarCache();
    res = ctx.enviarPushConsultasWeb();
    assert.equal(res.consultas, 2);
    assert.equal(res.nuevas, 1);
    assert.equal(llamadas, 2);
    assert.deepEqual(JSON.parse(props.PUSH_CONSULTAS_WEB_NOTIFICADAS), { m1: true, m2: true });

    mensajes.splice(0, mensajes.length,
      mensajeMock({ id: 'm1', asunto: asunto('Ana'), html, unread: false }),
      mensajeMock({ id: 'm2', asunto: asunto('Luis'), html })
    );
    limpiarCache();
    res = ctx.enviarPushConsultasWeb();
    assert.equal(res.consultas, 1);
    assert.equal(res.nuevas, 0);
    assert.equal(llamadas, 2);
    assert.deepEqual(JSON.parse(props.PUSH_CONSULTAS_WEB_NOTIFICADAS), { m2: true });

    mensajes.splice(0, mensajes.length);
    limpiarCache();
    res = ctx.enviarPushConsultasWeb();
    assert.equal(res.consultas, 0);
    assert.equal(llamadas, 2);
    assert.deepEqual(JSON.parse(props.PUSH_CONSULTAS_WEB_NOTIFICADAS), {});

    mensajes.push(mensajeMock({ id: 'm2', asunto: asunto('Luis'), html }));
    limpiarCache();
    res = ctx.enviarPushConsultasWeb();
    assert.equal(res.nuevas, 1, 'si vuelve a estar sin leer, avisa otra vez');
    assert.equal(llamadas, 3);
  });

  it('agrupa varias consultas nuevas en un solo aviso', { skip: OMITIR_PUSH }, () => {
    const html = htmlConsulta({
      nombre: 'Ana', email: 'ana@example.test', telefono: '+34600000000',
      animal: 'Luna', slug: 'luna-00000', mensaje: 'Hola'
    });
    const mensajes = [
      mensajeMock({ id: 'a', asunto: '[Web] Consulta de adopción: Luna', html }),
      mensajeMock({ id: 'b', asunto: '[Web] Consulta de adopción: Milo', html })
    ];
    const { ctx, props } = montarBackend({ mensajes });
    const llamadas = [];
    ctx.enviarPushARoles = (titulo, mensaje, url, tag, roles) => {
      llamadas.push({ titulo, mensaje, tag, roles: Array.from(roles || []) });
      return { enviados: 2, errores: 0, total: 2 };
    };
    const res = ctx.enviarPushConsultasWeb();
    assert.equal(res.consultas, 2);
    assert.equal(res.nuevas, 2);
    assert.equal(llamadas.length, 1);
    assert.equal(llamadas[0].titulo, 'Consultas web sin leer');
    assert.match(llamadas[0].mensaje, /2 consultas web/i);
    assert.equal(llamadas[0].tag, 'gn-consultas-web');
    assert.deepEqual(JSON.parse(props.PUSH_CONSULTAS_WEB_NOTIFICADAS), { a: true, b: true });
  });

  it('si falla la lectura de Gmail no envía ni guarda estado', { skip: OMITIR_PUSH }, () => {
    const { ctx, props } = montarBackend({ errorBusqueda: true });
    let llamadas = 0;
    ctx.enviarPushARoles = () => { llamadas++; return { enviados: 1, errores: 0, total: 1 }; };
    const res = ctx.enviarPushConsultasWeb();
    assert.match(res.error, /consultas web/i);
    assert.equal(llamadas, 0);
    assert.equal(props.PUSH_CONSULTAS_WEB_NOTIFICADAS, undefined);
  });

  it('si falla el envío no marca la consulta como avisada y reintenta', { skip: OMITIR_PUSH }, () => {
    const html = htmlConsulta({
      nombre: 'Ana', email: 'ana@example.test', telefono: '+34600000000',
      animal: 'Luna', slug: 'luna-00000', mensaje: 'Hola'
    });
    const mensajes = [mensajeMock({ id: 'm1', asunto: '[Web] Consulta de adopción: Luna', html })];
    const { ctx, store, props } = montarBackend({ mensajes });
    let llamadas = 0;
    ctx.enviarPushARoles = () => {
      llamadas++;
      if (llamadas === 1) return { enviados: 0, errores: 1, total: 2, error: 'FCM caído' };
      return { enviados: 2, errores: 0, total: 2 };
    };
    let res = ctx.enviarPushConsultasWeb();
    assert.equal(res.nuevas, 1);
    assert.equal(res.enviados, 0);
    assert.equal(res.pendiente, true);
    assert.match(res.error, /FCM/);
    assert.deepEqual(JSON.parse(props.PUSH_CONSULTAS_WEB_NOTIFICADAS || '{}'), {});

    Object.keys(store).forEach((k) => delete store[k]);
    res = ctx.enviarPushConsultasWeb();
    assert.equal(res.nuevas, 1);
    assert.equal(res.enviados, 2);
    assert.equal(res.pendiente, undefined);
    assert.equal(llamadas, 2);
    assert.deepEqual(JSON.parse(props.PUSH_CONSULTAS_WEB_NOTIFICADAS), { m1: true });
  });

  it('instala el trigger periódico de consultas web y lo incluye en instalarTriggersPush', { skip: OMITIR_PUSH }, () => {
    const previo = { getHandlerFunction: () => 'enviarPushConsultasWeb' };
    const otro = { getHandlerFunction: () => 'otroTrigger' };
    const { ctx, getTriggers } = montarBackend({ triggers: [previo, otro] });
    const r = ctx.instalarTriggerPushConsultasWeb();
    assert.equal(r.ok, true);
    assert.equal(r.minutos, 5);
    const handlers = getTriggers().map((t) => t.getHandlerFunction());
    assert.equal(handlers.filter((h) => h === 'enviarPushConsultasWeb').length, 1);
    assert.equal(handlers.includes('otroTrigger'), true);
    const nuevo = getTriggers().find((t) => t.getHandlerFunction() === 'enviarPushConsultasWeb');
    assert.notEqual(nuevo, previo);
    assert.equal(nuevo._def.tipo, 'minutos');
    assert.equal(nuevo._def.minutos, 5);

    const { ctx: ctx2, getTriggers: getTriggers2 } = montarBackend();
    const todos = ctx2.instalarTriggersPush();
    assert.equal(todos.consultasWeb.ok, true);
    const handlers2 = getTriggers2().map((t) => t.getHandlerFunction());
    for (const h of ['enviarPushConsultasWeb', 'enviarPushRecordatoriosHoy', 'enviarPushEventosManana']) {
      assert.equal(handlers2.filter((x) => x === h).length, 1, h);
    }
  });

  it('la prueba por plantilla consulta-web usa administración y coordinación', { skip: OMITIR_PUSH }, () => {
    const { ctx } = montarBackend();
    const llamadas = [];
    ctx.enviarPushARoles = (titulo, mensaje, url, tag, roles) => {
      llamadas.push({ titulo, mensaje, url, tag, roles: Array.from(roles || []) });
      return { enviados: 1, errores: 0, total: 1 };
    };
    const res = ctx.enviarPushPruebaPlantilla('consulta-web', 'admin@example.test');
    assert.equal(res.enviados, 1);
    assert.equal(llamadas.length, 1);
    assert.equal(llamadas[0].titulo, 'Nueva consulta web');
    assert.equal(llamadas[0].tag, 'gn-consultas-web-prueba');
    assert.deepEqual(llamadas[0].roles, ['admin', 'coordinador']);
    assert.equal(ctx.PUSH_SOLO_EMAIL_PRUEBA, '');
  });
});
