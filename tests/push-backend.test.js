/**
 * Push del backend (`apps-script/Push.gs`).
 *
 * Carga el `.gs` real en un contexto aislado y sustituye el envío FCM por un
 * capturador: comprueba textos, límites de longitud, tags estables, enlaces
 * `#ruta?id=...`, privacidad (sin nombres ni DNI) y el orden de argumentos que
 * usa `Code.gs` en los cambios de fase. No envía nada ni toca Apps Script.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const PUSH = path.join(RAIZ, 'apps-script', 'Push.gs');
const CODE = path.join(RAIZ, 'apps-script', 'Code.gs');
const SYNC = path.join(RAIZ, 'apps-script', 'SyncComun.gs');
const PUSH_GS = fs.existsSync(PUSH) ? fs.readFileSync(PUSH, 'utf8') : '';
if (!fs.existsSync(PUSH) || !PUSH_GS.includes('_pushUrlFicha_')) {
  const { test } = require('node:test');
  test('backend de push no disponible (omitido)', { skip: true }, () => {});
  return;
}
const BASE = 'https://gn-admin.github.io/admin-dashboard';
const AHORA = '2026-12-15 09:00:00';
const HOY = '2026-12-15';

function hojaFake(nombre, filas) {
  const h = {
    nombre,
    filas: (filas || []).map((f) => f.slice()),
    getLastRow: () => h.filas.length,
    getLastColumn: () => h.filas.reduce((max, f) => Math.max(max, f.length), 0),
    getDataRange: () => ({ getValues: () => h.filas.map((f) => f.slice()) }),
    appendRow: (fila) => { h.filas.push(fila.slice()); },
    setFrozenRows: () => {},
    deleteRow: (n) => { h.filas.splice(n - 1, 1); },
    getRange: (fila, col, numFilas = 1, numCols = 1) => ({
      getValues: () => {
        const out = [];
        for (let r = 0; r < numFilas; r++) {
          const row = h.filas[fila - 1 + r] || [];
          const vals = [];
          for (let c = 0; c < numCols; c++) vals.push(row[col - 1 + c] === undefined ? '' : row[col - 1 + c]);
          out.push(vals);
        }
        return out;
      },
      setValues: (vals) => {
        vals.forEach((rowVals, r) => {
          const idx = fila - 1 + r;
          while (h.filas.length <= idx) h.filas.push([]);
          rowVals.forEach((v, c) => { h.filas[idx][col - 1 + c] = v; });
        });
      },
      setValue: (v) => {
        if (!h.filas[fila - 1]) h.filas[fila - 1] = [];
        h.filas[fila - 1][col - 1] = v;
      }
    })
  };
  return h;
}

function fcmFake(respuestas) {
  const llamadas = [];
  return {
    llamadas,
    fetch: (url, opciones) => {
      let payload = {};
      try { payload = JSON.parse((opciones && opciones.payload) || '{}'); } catch (e) {}
      const token = payload && payload.message ? payload.message.token : '';
      llamadas.push({ url, token, payload });
      let r = typeof respuestas === 'function' ? respuestas(token, llamadas.length) : respuestas;
      if (!r) r = {};
      const code = r.code || 200;
      const body = r.body !== undefined ? r.body : '{}';
      return { getResponseCode: () => code, getContentText: () => body };
    }
  };
}

function pushFake(filas, opciones = {}) {
  const tabs = {
    Suscripciones: hojaFake('Suscripciones', [
      ['token', 'uid', 'email', 'rol', 'user_agent', 'creado', 'actualizado', 'activo'],
      ...(filas || [])
    ]),
    Log: hojaFake('Log', opciones.logFilas || [])
  };
  return {
    tabs,
    hojas: { SS_PUSH: (nombre, crear) => {
      if (!tabs[nombre] && crear) tabs[nombre] = hojaFake(nombre, []);
      return tabs[nombre] || null;
    } }
  };
}

function entorno(opciones = {}) {
  const o = opciones || {};
  const envios = [];
  const props = Object.assign({}, o.props || {});
  const hojas = o.hojas || {};
  const readSheetFake = o.readSheet || (() => []);
  const hojasEscritas = [];
  const triggers = [];
  const nuevosTriggers = [];

  const ctx = {
    CONFIG: Object.assign({
      GESTOR_BASE_URL: BASE + '/',
      FIREBASE_PROJECT_ID: 'proyecto-prueba',
      surveys: {},
      sheets: {
        gn_push: { sheetName: 'Suscripciones' },
        recordatorios: { sheetId: 'SS_REC', sheetName: 'Recordatorios' }
      }
    }, o.config || {}),
    Logger: { log: () => {} },
    Session: { getScriptTimeZone: () => 'Europe/Madrid' },
    Utilities: {
      formatDate: (fecha, zona, patron) => (patron === 'yyyy-MM-dd' ? HOY : AHORA),
      base64Encode: (s) => Buffer.from(String(s)).toString('base64')
    },
    SpreadsheetApp: {
      openById: (id) => {
        if (id === 'SS_REC') {
          return { getSpreadsheetTimeZone: () => 'Europe/Madrid' };
        }
        const hoja = hojas[id];
        return {
          getSheetByName: (nombre) => {
            if (typeof hoja === 'function') return hoja(nombre);
            if (hoja && hoja.nombre && hoja.nombre !== nombre) return null;
            return hoja || null;
          },
          insertSheet: (nombre) => {
            if (typeof hoja === 'function') return hoja(nombre, true);
            return null;
          },
          getSheets: () => (hoja ? [hoja] : [])
        };
      }
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); }
      })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    ScriptApp: {
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: (t) => {
        const i = triggers.indexOf(t);
        if (i !== -1) triggers.splice(i, 1);
      },
      newTrigger: (handler) => {
        const tr = { handler, getHandlerFunction() { return this.handler; } };
        const builder = {
          timeBased() { return builder; },
          atHour(h) { tr.hour = h; return builder; },
          everyDays(d) { tr.days = d; return builder; },
          everyMinutes(m) { tr.minutes = m; return builder; },
          forForm(id) { tr.form = id; return builder; },
          onFormSubmit() { return builder; },
          create() { triggers.push(tr); nuevosTriggers.push(tr); return tr; }
        };
        return builder;
      },
      getOAuthToken: () => {
        if (o.oauthError) throw new Error(o.oauthError);
        return 'oauth-token-prueba';
      }
    },
    UrlFetchApp: o.urlFetch || { fetch: () => { throw new Error('UrlFetchApp no simulado'); } },
    readSheet: () => readSheetFake()
  };
  vm.createContext(ctx);
  vm.runInContext(PUSH_GS, ctx, { filename: 'Push.gs' });
  if (o.webFilas) {
    ctx.webSheetConfig = () => ({});
    ctx.readSheet = () => o.webFilas;
    ctx.webEsEventoVoluntariado = (p) => !!p && (p.tipo === 'voluntario_evento' || (p.tipo === 'evento' && !!p.requiere_voluntarios));
    ctx.webFilaAPublicacion = (fila) => {
      const p = Object.assign({}, fila);
      if (p.tipo === 'voluntario_evento' || (p.tipo === 'evento' && p.requiere_voluntarios)) p.estado_publicacion = 'privado';
      return p;
    };
  }
  if (o.cargarCode) {
    if (fs.existsSync(SYNC)) vm.runInContext(fs.readFileSync(SYNC, 'utf8'), ctx, { filename: 'SyncComun.gs' });
    if (fs.existsSync(CODE)) vm.runInContext(fs.readFileSync(CODE, 'utf8'), ctx, { filename: 'Code.gs' });
  }
  // Code.gs define su propio readSheet; se recupera el doble del arnés.
  ctx.readSheet = o.webFilas ? () => o.webFilas : () => readSheetFake();

  // Sustituye el envío real por un capturador; conserva la API de `enviarPushARoles`.
  if (o.stubEnvio !== false) {
    ctx.enviarPushARoles = function (titulo, mensaje, url, tag, roles) {
      envios.push({
        titulo: String(titulo),
        mensaje: String(mensaje),
        url: String(url),
        tag: String(tag),
        roles: roles ? Array.from(roles) : null
      });
      return { enviados: 1, eliminados: 0, errores: 0, total: 1 };
    };
  }
  ctx._pushEnviadosSet_ = () => Object.assign({}, o.enviadosSet || {});
  ctx._pushMarcarEnviado_ = (id, hoy, titulo, enviados) => {
    hojasEscritas.push({ id, hoy, titulo, enviados });
  };
  return { ctx, envios, props, hojasEscritas, triggers, nuevosTriggers };
}

describe('push · helpers y enlaces', () => {
  it('construye enlaces #ruta?id=... con la base sin barra final', () => {
    const { ctx } = entorno();
    assert.equal(ctx._pushUrlFicha_('dashboard'), BASE + '/#dashboard');
    assert.equal(ctx._pushUrlFicha_('animales', 'ani_42'), BASE + '/#animales?id=ani_42');
    assert.equal(
      ctx._pushUrlFicha_('#socios-solicitudes', 'soc 1/2'),
      BASE + '/#socios-solicitudes?id=soc%201%2F2'
    );
    assert.equal(ctx._pushUrlFicha_('dashboard', '  '), BASE + '/#dashboard');
  });

  it('recorta textos a una línea y respeta el límite', () => {
    const { ctx } = entorno();
    assert.equal(ctx._pushRecortar_('  hola\n  mundo  ', 120), 'hola mundo');
    const largo = ctx._pushRecortar_('palabra '.repeat(40), 120);
    assert.ok(largo.length <= 120, 'longitud ' + largo.length);
    assert.ok(largo.endsWith('…'));
  });

  it('genera tags estables sin acentos ni signos', () => {
    const { ctx } = entorno();
    assert.equal(ctx._pushSlugTag_('resp_9'), 'resp-9');
    assert.equal(ctx._pushSlugTag_('Fase de Prueba / ñ'), 'fase-de-prueba-n');
    assert.equal(ctx._pushSlugTag_(''), '');
  });
});

describe('push · encuestas', () => {
  const rutas = {
    'pre-adopcion-perros': {
      ruta: 'encuestas-perros',
      titulo: 'Nueva solicitud · Pre-adopción perros',
      extra: 'Ha entrado una respuesta nueva. Revisa la solicitud.',
      rol: ['admin', 'coordinador', 'voluntario']
    },
    'pre-adopcion-gatos': {
      ruta: 'encuestas-gatos',
      titulo: 'Nueva solicitud · Pre-adopción gatos',
      extra: 'Ha entrado una respuesta nueva. Revisa la solicitud.',
      rol: ['admin', 'coordinador', 'voluntario']
    },
    'pre-acogida': {
      ruta: 'encuestas-acogida',
      titulo: 'Nueva solicitud · Acogida',
      extra: 'Ha entrado una respuesta nueva. Revisa la solicitud.',
      rol: ['admin', 'coordinador', 'voluntario']
    },
    'voluntariado-solicitud': {
      ruta: 'voluntarios-solicitudes',
      titulo: 'Nueva solicitud de voluntariado',
      extra: 'Una persona quiere unirse al equipo. Revisa sus datos.',
      rol: ['admin', 'coordinador']
    }
  };

  it('cada encuesta abre su ficha con #ruta?id=resp_... y tag por respuesta', () => {
    const { ctx, envios } = entorno();
    Object.keys(rutas).forEach((id) => {
      envios.length = 0;
      ctx._pushAvisarEncuesta_(id, { name: 'Nombre' }, 1, 'resp_9');
      assert.equal(envios.length, 1, id);
      const e = envios[0];
      assert.equal(e.titulo, rutas[id].titulo);
      assert.equal(e.mensaje, rutas[id].extra);
      assert.equal(e.url, BASE + '/#' + rutas[id].ruta + '?id=resp_9');
      assert.equal(e.tag, 'gn-encuesta-' + id + '-resp-9');
      assert.deepEqual(e.roles, rutas[id].rol);
      assert.ok(e.titulo.length <= 60, e.titulo);
      assert.ok(e.mensaje.length <= 120, e.mensaje);
    });
  });

  it('varias respuestas: solo recuento, sin nombres', () => {
    const { ctx, envios } = entorno();
    ctx._pushAvisarEncuesta_('pre-acogida', {}, 3, 'resp_12');
    assert.equal(envios[0].mensaje, 'Han entrado 3 respuestas nuevas.');
    assert.equal(envios[0].url, BASE + '/#encuestas-acogida?id=resp_12');
    assert.equal(envios[0].tag, 'gn-encuesta-pre-acogida-resp-12');
  });

  it('sin respuesta conocida, enlace a la pantalla y tag base', () => {
    const { ctx, envios } = entorno();
    ctx._pushAvisarEncuesta_('pre-acogida', {}, 1, '');
    assert.equal(envios[0].url, BASE + '/#encuestas-acogida');
    assert.equal(envios[0].tag, 'gn-encuesta-pre-acogida');

    envios.length = 0;
    ctx._pushAvisarEncuesta_('pre-acogida', {}, 1, '   ');
    assert.equal(envios[0].url, BASE + '/#encuestas-acogida');
    assert.equal(envios[0].tag, 'gn-encuesta-pre-acogida');
  });

  it('encuesta desconocida: ruta general y título recortado', () => {
    const { ctx, envios } = entorno();
    ctx._pushAvisarEncuesta_('otra-encuesta', { name: 'Nombre de encuesta muy largo '.repeat(4) }, 1, 'resp_1');
    const e = envios[0];
    assert.equal(e.url, BASE + '/#encuestas?id=resp_1');
    assert.equal(e.tag, 'gn-encuesta-otra-encuesta-resp-1');
    assert.ok(e.titulo.length <= 60, e.titulo.length);
    assert.ok(e.titulo.endsWith('…'));
  });

  it('onFormSubmit abre la última fila y no filtra nombre ni DNI', () => {
    const hoja = { getLastRow: () => 9 };
    const { ctx, envios } = entorno({
      config: {
        surveys: {
          'pre-adopcion-gatos': {
            visible: true,
            formId: 'FORM_GATOS',
            sheetId: 'SS_GATOS',
            sheetName: 'Respuestas'
          }
        }
      },
      hojas: { SS_GATOS: hoja }
    });
    const res = ctx.enviarPushEncuestasNuevas({
      source: { getId: () => 'FORM_GATOS', getDestinationId: () => 'SS_GATOS' },
      namedValues: {
        Nombre: ['Ana Inventada'],
        Apellidos: ['Pérez Secreto'],
        DNI: ['00000000T']
      }
    });
    assert.equal(res.modo, 'formulario');
    assert.equal(res.enviados, 1);
    assert.equal(envios.length, 1);
    const e = envios[0];
    assert.equal(e.url, BASE + '/#encuestas-gatos?id=resp_9');
    assert.equal(e.tag, 'gn-encuesta-pre-adopcion-gatos-resp-9');
    const visible = e.titulo + ' ' + e.mensaje + ' ' + e.tag + ' ' + e.url;
    assert.ok(!/Ana|Pérez|Secreto|00000000T/.test(visible), visible);
  });

  it('sondeo: avisa del recuento y enlaza la última respuesta', () => {
    const hoja = { getLastRow: () => 4 };
    const { ctx, envios, props } = entorno({
      props: { PUSH_ENCUESTAS_ESTADO: JSON.stringify({ 'pre-adopcion-perros': 1 }) },
      config: {
        surveys: {
          'pre-adopcion-perros': {
            visible: true,
            formId: 'FORM_PERROS',
            sheetId: 'SS_PERROS',
            sheetName: 'Respuestas'
          }
        }
      },
      hojas: { SS_PERROS: hoja }
    });
    const res = ctx.enviarPushEncuestasNuevas({});
    assert.equal(res.modo, 'sondeo');
    assert.equal(res.nuevas, 2);
    assert.equal(envios.length, 1);
    const e = envios[0];
    assert.equal(e.mensaje, 'Han entrado 2 respuestas nuevas.');
    assert.equal(e.url, BASE + '/#encuestas-perros?id=resp_4');
    assert.equal(e.tag, 'gn-encuesta-pre-adopcion-perros-resp-4');
    assert.equal(JSON.parse(props.PUSH_ENCUESTAS_ESTADO)['pre-adopcion-perros'], 3);
  });

  it('aviso manual de última respuesta devuelve respuesta_id y abre la ficha', () => {
    const hoja = { getLastRow: () => 5 };
    const { ctx, envios } = entorno({
      config: {
        surveys: {
          'pre-adopcion-gatos': {
            visible: true,
            formId: 'FORM_GATOS',
            sheetId: 'SS_GATOS',
            sheetName: 'Respuestas'
          }
        }
      },
      hojas: { SS_GATOS: hoja }
    });
    const res = ctx.enviarPushUltimaRespuestaEncuesta('pre-adopcion-gatos');
    assert.equal(res.respuesta_id, 'resp_5');
    assert.equal(res.enviados, 1);
    assert.equal(envios[0].url, BASE + '/#encuestas-gatos?id=resp_5');
    assert.equal(envios[0].tag, 'gn-encuesta-pre-adopcion-gatos-resp-5');
  });
});

describe('push · socios, animales y fases', () => {
  it('solicitud de socio con id abre la ficha y no incluye el nombre', () => {
    const { ctx, envios } = entorno();
    ctx.enviarPushNuevaSolicitudSocio('Ana Inventada', 'soc_42');
    assert.equal(envios.length, 1);
    const e = envios[0];
    assert.equal(e.titulo, 'Nueva solicitud de socio');
    assert.equal(e.mensaje, 'Una persona solicita alta. Revisa la solicitud.');
    assert.equal(e.url, BASE + '/#socios-solicitudes?id=soc_42');
    assert.equal(e.tag, 'gn-socio-soc-42');
    assert.deepEqual(e.roles, ['admin', 'coordinador']);
    assert.ok(!/Ana/.test(e.titulo + e.mensaje + e.url + e.tag));
  });

  it('solicitud de socio sin id mantiene el tag base y la ruta', () => {
    const { ctx, envios } = entorno();
    ctx.enviarPushNuevaSolicitudSocio('', '');
    assert.equal(envios[0].url, BASE + '/#socios-solicitudes');
    assert.equal(envios[0].tag, 'gn-socio-solicitud');

    envios.length = 0;
    ctx.enviarPushNuevaSolicitudSocio('Ana Inventada', '   ');
    assert.equal(envios[0].url, BASE + '/#socios-solicitudes');
    assert.equal(envios[0].tag, 'gn-socio-solicitud');
  });

  it('Code.gs pasa el id al aviso de socio', () => {
    if (!fs.existsSync(CODE)) return;
    const code = fs.readFileSync(CODE, 'utf8');
    assert.match(code, /enviarPushNuevaSolicitudSocio\([^;]*body\.id\s*\|\|\s*\(_rs && _rs\.id\)/);
  });

  it('animal urgente abre la ficha, acota textos y usa tag por animal', () => {
    const { ctx, envios } = entorno();
    ctx.enviarPushAnimalUrgente('Úrsula de nombre larguísimo para la notificación', 'ani_5');
    const e = envios[0];
    assert.equal(e.url, BASE + '/#animales?id=ani_5');
    assert.equal(e.tag, 'gn-animal-urgente-ani-5');
    assert.equal(e.mensaje, 'Necesita acogida o adopción. Revisa la ficha.');
    assert.ok(e.titulo.startsWith('Urgente · Úrsula'));
    assert.ok(e.titulo.length <= 60, e.titulo.length);
    assert.ok(e.mensaje.length <= 120);
    assert.deepEqual(e.roles, ['admin', 'coordinador', 'voluntario']);

    envios.length = 0;
    ctx.enviarPushAnimalUrgente('', '   ');
    assert.equal(envios[0].titulo, 'Animal urgente');
    assert.equal(envios[0].url, BASE + '/#animales');
    assert.equal(envios[0].tag, 'gn-animal-urgente');
  });

  it('adopción: entiende los 4 argumentos de Code.gs (animal, fase, anterior, id)', () => {
    const { ctx, envios } = entorno();
    ctx.enviarPushCambioFaseAdopcion('Pepa', 'Fase de prueba', 'Entrevista', 'adp_7');
    const e = envios[0];
    assert.equal(e.titulo, 'Adopción · Fase de prueba');
    assert.equal(e.mensaje, 'Pepa pasó a Fase de prueba. Revisa la ficha.');
    assert.equal(e.url, BASE + '/#adopciones-activas?id=adp_7');
    assert.equal(e.tag, 'gn-adopcion-adp-7-fase-de-prueba');
    assert.ok(e.titulo.length <= 60 && e.mensaje.length <= 120);
  });

  it('adopción: acepta objeto, dos argumentos y textos largos', () => {
    const { ctx, envios } = entorno();
    ctx.enviarPushCambioFaseAdopcion({
      id: 'adp_9',
      animal: 'Nombre de animal muy largo '.repeat(5),
      fase: 'Contrato firmado',
      faseAnterior: 'Entrevista'
    });
    let e = envios[0];
    assert.equal(e.url, BASE + '/#adopciones-activas?id=adp_9');
    assert.equal(e.titulo, 'Adopción · Contrato firmado');
    assert.ok(e.titulo.length <= 60 && e.mensaje.length <= 120);
    assert.ok(e.mensaje.endsWith('Revisa la ficha.'));

    envios.length = 0;
    ctx.enviarPushCambioFaseAdopcion('Nico', 'Adoptado');
    e = envios[0];
    assert.equal(e.url, BASE + '/#adopciones-activas');
    assert.equal(e.tag, 'gn-adopcion-fase-adoptado');
    assert.equal(e.mensaje, 'Nico pasó a Adoptado. Revisa la ficha.');

    envios.length = 0;
    ctx.enviarPushCambioFaseAdopcion('Nico', 'Adoptado', '   ');
    e = envios[0];
    assert.equal(e.url, BASE + '/#adopciones-activas');
    assert.equal(e.tag, 'gn-adopcion-fase-adoptado');

    envios.length = 0;
    ctx.enviarPushCambioFaseAdopcion('Nico', 'Adoptado', 'adp_7');
    e = envios[0];
    assert.equal(e.url, BASE + '/#adopciones-activas?id=adp_7');
    assert.equal(e.tag, 'gn-adopcion-adp-7-adoptado');
  });

  it('acogida: 4 argumentos de Code.gs abren la ficha de acogida', () => {
    const { ctx, envios } = entorno();
    ctx.enviarPushCambioFaseAcogida('Michi', 'Acogida temporal', 'Pendiente', 'aco_3');
    const e = envios[0];
    assert.equal(e.titulo, 'Acogida · Acogida temporal');
    assert.equal(e.mensaje, 'Michi pasó a Acogida temporal. Revisa la ficha.');
    assert.equal(e.url, BASE + '/#acogidas-activas?id=aco_3');
    assert.equal(e.tag, 'gn-acogida-aco-3-acogida-temporal');
    assert.deepEqual(e.roles, ['admin', 'coordinador']);
  });
});

describe('push · recordatorios y prueba', () => {
  it('recordatorio: título «Hoy: …», notas o texto genérico, enlace al panel', () => {
    const { ctx, envios, hojasEscritas } = entorno({
      readSheet: () => ([
        { id: 'rec1', titulo: 'Revisar contrato de Félix', notas: 'Llamar a la familia inventada', fecha: HOY, hecho: false },
        { id: 'rec2', titulo: 'Revisar correo', notas: '', fecha: HOY, hecho: false }
      ])
    });
    const res = ctx.enviarPushRecordatoriosHoy();
    assert.equal(res.enviados, 2);
    assert.equal(envios.length, 2);
    assert.equal(envios[0].titulo, 'Hoy: Revisar contrato de Félix');
    assert.equal(envios[0].mensaje, 'Llamar a la familia inventada');
    assert.equal(envios[0].url, BASE + '/#dashboard');
    assert.equal(envios[0].tag, 'gn-rec-rec1');
    assert.deepEqual(envios[0].roles, ['admin', 'coordinador']);
    assert.equal(envios[1].titulo, 'Hoy: Revisar correo');
    assert.equal(envios[1].mensaje, 'Tienes un recordatorio pendiente para hoy.');
    assert.equal(envios[1].tag, 'gn-rec-rec2');
    assert.equal(hojasEscritas.length, 2);
  });

  it('recordatorio: notas y título largos se recortan', () => {
    const { ctx, envios } = entorno({
      readSheet: () => ([
        { id: 'rec3', titulo: 'Título '.repeat(30), notas: 'Nota '.repeat(100), fecha: HOY, hecho: false }
      ])
    });
    ctx.enviarPushRecordatoriosHoy();
    assert.ok(envios[0].titulo.length <= 60, envios[0].titulo.length);
    assert.ok(envios[0].mensaje.length <= 120, envios[0].mensaje.length);
    assert.ok(envios[0].mensaje.endsWith('…'));
  });

  it('prueba general y de encuesta usan enlaces del panel y tags estables', () => {
    const { ctx, envios } = entorno();
    ctx.enviarPushPrueba();
    assert.equal(envios[0].titulo, 'Notificación de prueba');
    assert.equal(envios[0].mensaje, 'Si ves este mensaje, los avisos funcionan en este dispositivo.');
    assert.equal(envios[0].url, BASE + '/#dashboard');
    assert.equal(envios[0].tag, 'gn-push-prueba');
    assert.equal(envios[0].roles, null);

    envios.length = 0;
    ctx.enviarPushPruebaEncuesta();
    assert.equal(envios[0].titulo, 'Nueva solicitud · Pre-adopción gatos');
    assert.equal(envios[0].url, BASE + '/#encuestas-gatos');
    assert.equal(envios[0].tag, 'gn-encuesta-prueba');

    envios.length = 0;
    ctx.enviarPushPruebaSocio();
    assert.equal(envios[0].url, BASE + '/#socios-solicitudes');
    assert.equal(envios[0].tag, 'gn-socio-solicitud');
  });

  it('prueba por plantilla: cada aviso usa su texto, ruta y tag, y exige email', () => {
    const { ctx, envios } = entorno();
    const casos = [
      ['recordatorio', 'Hoy: Revisar una ficha', 'dashboard', 'gn-rec-prueba', ['admin', 'coordinador']],
      ['encuesta', 'Nueva solicitud · Pre-adopción gatos', 'encuestas-gatos', 'gn-encuesta-prueba', null],
      ['socio', 'Nueva solicitud de socio', 'socios-solicitudes', 'gn-socio-solicitud', ['admin', 'coordinador']],
      ['animal', 'Urgente · Animal de prueba', 'animales', 'gn-animal-urgente', ['admin', 'coordinador', 'voluntario']],
      ['adopcion', 'Adopción · Fase de prueba', 'adopciones-activas', 'gn-adopcion-fase-fase-de-prueba', ['admin', 'coordinador']],
      ['acogida', 'Acogida · Fase de prueba', 'acogidas-activas', 'gn-acogida-fase-fase-de-prueba', ['admin', 'coordinador']],
      ['nuevo-caso-adopcion', 'Nuevo caso · Adopción', 'adopciones-activas', 'gn-adopcion-nuevo', ['admin', 'coordinador']],
      ['nuevo-caso-acogida', 'Nuevo caso · Acogida', 'acogidas-activas', 'gn-acogida-nuevo', ['admin', 'coordinador']],
      ['contrato-firmado', 'Contrato · Firmado', 'adopciones-activas', 'gn-contrato-firmado', ['admin', 'coordinador']],
      ['contrato-devuelto', 'Contrato · Devuelto', 'adopciones-activas', 'gn-contrato-devuelto', ['admin', 'coordinador']],
      ['evento', 'Mañana: Evento de prueba', 'voluntarios-eventos', 'gn-evento-prueba', ['admin', 'coordinador']],
      ['documento-voluntario', 'Documento · Curso', 'voluntarios-formacion', 'gn-voluntario-doc-curso', ['admin', 'coordinador']],
      ['deploy-web', 'Web · Deploy fallido', 'web', 'gn-web-deploy-error', ['admin', 'coordinador']]
    ];
    casos.forEach(([tipo, titulo, ruta, tag, roles]) => {
      envios.length = 0;
      const res = ctx.enviarPushPruebaPlantilla(tipo, 'admin@example.test');
      assert.equal(res.enviados, 1, tipo);
      assert.equal(envios.length, 1, tipo);
      const e = envios[0];
      assert.equal(e.titulo, titulo, tipo);
      assert.equal(e.url, BASE + '/#' + ruta, tipo);
      assert.equal(e.tag, tag, tipo);
      assert.deepEqual(e.roles, roles, tipo);
      assert.equal(ctx.PUSH_SOLO_EMAIL_PRUEBA, '', 'la restricción de email se limpia tras ' + tipo);
    });

    assert.match(ctx.enviarPushPruebaPlantilla('recordatorio', '').error, /email/i);
    assert.match(ctx.enviarPushPruebaPlantilla('', 'admin@example.test').error, /Plantilla no reconocida/i);
    assert.match(ctx.enviarPushPruebaPlantilla('otra', 'admin@example.test').error, /Plantilla no reconocida/i);
    assert.equal(ctx.PUSH_SOLO_EMAIL_PRUEBA, '');
  });
});

describe('push · documentos de voluntariado', () => {
  it('avisa de curso y compromiso con enlace a la ficha y tag por persona', () => {
    const { ctx, envios } = entorno();
    ctx.enviarPushDocumentoVoluntario('curso', 'vol_7');
    assert.equal(envios.length, 1);
    let e = envios[0];
    assert.equal(e.titulo, 'Documento · Curso');
    assert.equal(e.mensaje, 'Hay un documento pendiente de validar en Voluntariado.');
    assert.equal(e.url, BASE + '/#voluntarios-formacion?id=vol_7');
    assert.equal(e.tag, 'gn-voluntario-doc-curso-vol-7');
    assert.deepEqual(e.roles, ['admin', 'coordinador']);
    assert.ok(e.titulo.length <= 60 && e.mensaje.length <= 120);

    envios.length = 0;
    ctx.enviarPushDocumentoVoluntario('formacion', 'vol 8');
    assert.equal(envios[0].titulo, 'Documento · Curso');
    assert.equal(envios[0].url, BASE + '/#voluntarios-formacion?id=vol%208');
    assert.equal(envios[0].tag, 'gn-voluntario-doc-curso-vol-8');

    envios.length = 0;
    ctx.enviarPushDocumentoVoluntario('compromiso', 'vol_8');
    assert.equal(envios[0].titulo, 'Documento · Compromiso');
    assert.equal(envios[0].url, BASE + '/#voluntarios-formacion?id=vol_8');
    assert.equal(envios[0].tag, 'gn-voluntario-doc-compromiso-vol-8');

    envios.length = 0;
    assert.equal(ctx.enviarPushDocumentoVoluntario('otro', 'vol_9').omitido, true);
    assert.equal(envios.length, 0);
  });

  it('la subida avisa tras guardar y nunca falla si el push falla', () => {
    const fuente = fs.readFileSync(path.join(RAIZ, 'apps-script', 'Voluntariado.gs'), 'utf8');
    const llamadas = fuente.match(/enviarPushDocumentoVoluntario\(tipo, fila\.id\)/g) || [];
    assert.equal(llamadas.length, 2, 'subida pública y subida desde el gestor');
    assert.match(fuente, /_voluntariosAudit_\('subir_documento'[\s\S]{0,250}try \{[\s\S]{0,160}enviarPushDocumentoVoluntario\(tipo, fila\.id\)[\s\S]{0,80}\} catch \(errPush\) \{\}/);
    assert.match(fuente, /_voluntariosAudit_\('subir_documento_gestor'[\s\S]{0,300}pendienteValidacion[\s\S]{0,220}\} catch \(errPush\) \{\}/);
  });
});

describe('push · deploy web', () => {
  it('avisa del fallo del deploy y distingue el destino principal', () => {
    const { ctx, envios } = entorno();
    ctx.enviarPushDeployWebError('');
    assert.equal(envios.length, 1);
    assert.equal(envios[0].titulo, 'Web · Deploy fallido');
    assert.equal(envios[0].mensaje, 'No se pudo lanzar el deploy de la web. Revisa la configuración.');
    assert.equal(envios[0].url, BASE + '/#web');
    assert.equal(envios[0].tag, 'gn-web-deploy-error');
    assert.deepEqual(envios[0].roles, ['admin', 'coordinador']);

    envios.length = 0;
    ctx.enviarPushDeployWebError('main');
    assert.equal(envios[0].titulo, 'Web · Deploy main fallido');
    assert.match(envios[0].mensaje, /web principal/);
    assert.equal(envios[0].tag, 'gn-web-deploy-main-error');
    assert.ok(envios[0].titulo.length <= 60 && envios[0].mensaje.length <= 120);
  });

  it('Code.gs avisa solo cuando el disparo falla y nunca rompe la respuesta', () => {
    const code = fs.readFileSync(CODE, 'utf8');
    assert.match(code, /function _webAvisarDeployFallido_\(destino, deploy\) \{\s*if \(!deploy \|\| deploy\.ok !== false \|\| deploy\.disparado === true\) return;[\s\S]{0,220}\} catch \(err\) \{\}/);
    assert.match(code, /respuesta\.data\.deploy = webDispararDeploy\('estado'\);[\s\S]{0,260}_webAvisarDeployFallido_\('', respuesta\.data\.deploy\);/);
    assert.match(code, /respuesta\.data\.deployMain = webDispararDeployMain\('estado'\);[\s\S]{0,260}_webAvisarDeployFallido_\('main', respuesta\.data\.deployMain\);/);
    assert.match(code, /_rdDeploy = webDispararDeploy\('manual', \{ forzar: true \}\);[\s\S]{0,160}_webAvisarDeployFallido_\('', _rdDeploy\);/);
    assert.match(code, /_ra\.deploy = webDispararDeploy\('acogida'\);[\s\S]{0,300}_webAvisarDeployFallido_\('', _ra\.deploy\);/);
    assert.match(code, /_ra\.deployMain = webDispararDeployMain\('acogida'\);[\s\S]{0,300}_webAvisarDeployFallido_\('main', _ra\.deployMain\);/);
  });
});

describe('push · nuevos casos', () => {
  it('adopción y acogida abren la ficha con tag por caso', () => {
    const { ctx, envios } = entorno();
    ctx.enviarPushNuevoCasoAdopcion('Pepa', 'adp_7');
    assert.equal(envios.length, 1);
    let e = envios[0];
    assert.equal(e.titulo, 'Nuevo caso · Adopción');
    assert.equal(e.mensaje, 'Pepa tiene un caso nuevo. Revisa la ficha.');
    assert.equal(e.url, BASE + '/#adopciones-activas?id=adp_7');
    assert.equal(e.tag, 'gn-adopcion-adp-7-nuevo');
    assert.deepEqual(e.roles, ['admin', 'coordinador']);
    assert.ok(e.titulo.length <= 60 && e.mensaje.length <= 120);

    envios.length = 0;
    ctx.enviarPushNuevoCasoAcogida('Michi', 'aco_3');
    e = envios[0];
    assert.equal(e.titulo, 'Nuevo caso · Acogida');
    assert.equal(e.mensaje, 'Michi tiene un caso nuevo. Revisa la ficha.');
    assert.equal(e.url, BASE + '/#acogidas-activas?id=aco_3');
    assert.equal(e.tag, 'gn-acogida-aco-3-nuevo');
    assert.deepEqual(e.roles, ['admin', 'coordinador']);
  });

  it('sin animal o sin id usa textos y tags base', () => {
    const { ctx, envios } = entorno();
    ctx.enviarPushNuevoCasoAdopcion('', '   ');
    assert.equal(envios[0].mensaje, 'Un animal tiene un caso nuevo. Revisa la ficha.');
    assert.equal(envios[0].url, BASE + '/#adopciones-activas');
    assert.equal(envios[0].tag, 'gn-adopcion-nuevo');

    envios.length = 0;
    const largo = 'Nombre de animal muy largo '.repeat(5);
    ctx.enviarPushNuevoCasoAcogida(largo, 'aco_9');
    const e = envios[0];
    assert.ok(e.mensaje.length <= 120, e.mensaje.length);
    assert.ok(e.mensaje.startsWith('Nombre de animal muy largo'));
    assert.ok(e.mensaje.endsWith('tiene un caso nuevo. Revisa la ficha.'));
  });
});

describe('push · contratos', () => {
  it('firmado y devuelto: enlace al caso, sin nombres ni DNI', () => {
    const { ctx, envios } = entorno();
    ctx.enviarPushContratoEstado({
      id: 'ctr_9', tipo: 'adopcion', adopcion_id: 'adp_7', animal: 'Pepa',
      f1_nombre: 'Ana Inventada', f1_dni: '00000000T'
    }, 'firmado');
    let e = envios[0];
    assert.equal(e.titulo, 'Contrato · Firmado');
    assert.equal(e.mensaje, 'El contrato de Pepa está firmado. Revisa la ficha.');
    assert.equal(e.url, BASE + '/#adopciones-activas?id=adp_7');
    assert.equal(e.tag, 'gn-contrato-ctr-9-firmado');
    assert.deepEqual(e.roles, ['admin', 'coordinador']);
    assert.ok(!/Ana|00000000T/.test(e.titulo + e.mensaje + e.url + e.tag));

    envios.length = 0;
    ctx.enviarPushContratoDevuelto({
      id: 'ctr_3', tipo: 'acogida', acogida_id: 'aco_4', animal: 'Michi'
    });
    e = envios[0];
    assert.equal(e.titulo, 'Contrato · Devuelto');
    assert.equal(e.mensaje, 'El contrato de Michi ha sido devuelto. Revisa la ficha.');
    assert.equal(e.url, BASE + '/#acogidas-activas?id=aco_4');
    assert.equal(e.tag, 'gn-contrato-ctr-3-devuelto');
  });

  it('sin animal, id u estado válido no rompe el aviso', () => {
    const { ctx, envios } = entorno();
    const omitido = ctx.enviarPushContratoEstado({}, 'otro');
    assert.equal(omitido.omitido, true);
    assert.equal(envios.length, 0);

    ctx.enviarPushContratoFirmado({});
    const e = envios[0];
    assert.equal(e.mensaje, 'El contrato está firmado. Revisa la ficha.');
    assert.equal(e.url, BASE + '/#adopciones-activas');
    assert.equal(e.tag, 'gn-contrato-firmado');
    assert.ok(e.titulo.length <= 60 && e.mensaje.length <= 120);

    envios.length = 0;
    const largo = 'Nombre de animal muy largo '.repeat(5);
    ctx.enviarPushContratoDevuelto({ id: '---', animal: largo });
    assert.ok(envios[0].mensaje.length <= 120);
    assert.equal(envios[0].tag, 'gn-contrato-devuelto');
  });

  it('Code.gs avisa solo en transiciones reales (sin duplicar reintentos)', () => {
    const { ctx, envios } = entorno({ cargarCode: true });
    const base = { id: 'ctr_1', tipo: 'adopcion', adopcion_id: 'adp_1', animal: 'Pepa', estado: 'pendiente_firma' };
    ctx._avisoContratoPush_(base, { estado: 'firmado' });
    assert.equal(envios.length, 1);
    assert.equal(envios[0].tag, 'gn-contrato-ctr-1-firmado');

    envios.length = 0;
    ctx._avisoContratoPush_(Object.assign({}, base, { estado: 'firmado' }), { estado: 'firmado' });
    assert.equal(envios.length, 0);

    ctx._avisoContratoPush_(base, { pdf_file_id: 'pdf_1' });
    assert.equal(envios.length, 1);
    assert.equal(envios[0].tag, 'gn-contrato-ctr-1-firmado');

    envios.length = 0;
    const yaFirmado = Object.assign({}, base, { estado: 'firmado' });
    ctx._avisoContratoPush_(yaFirmado, { pdf_file_id: 'pdf_2' });
    assert.equal(envios.length, 0);

    // Ya estaba firmado: cambiar firma_estado no repite el aviso.
    envios.length = 0;
    ctx._avisoContratoPush_(Object.assign({}, base, { estado: 'firmado', firma_estado: 'verificado' }), { firma_estado: 'firmado' });
    assert.equal(envios.length, 0);

    // firma_estado ya era firmado: pasar estado a firmado tampoco repite.
    envios.length = 0;
    ctx._avisoContratoPush_(Object.assign({}, base, { firma_estado: 'firmado' }), { estado: 'firmado' });
    assert.equal(envios.length, 0);

    // Un PDF ya avisado tampoco repite al pasar el estado a firmado.
    envios.length = 0;
    ctx._avisoContratoPush_(Object.assign({}, base, { estado: 'guardado', pdf_file_id: 'pdf_0' }), { estado: 'firmado' });
    assert.equal(envios.length, 0);

    // Devuelto: un PDF nuevo tampoco repite el aviso.
    envios.length = 0;
    ctx._avisoContratoPush_(Object.assign({}, base, { estado: 'devuelto' }), { pdf_file_id: 'pdf_3' });
    assert.equal(envios.length, 0);

    envios.length = 0;
    ctx._avisoContratoPush_(base, { estado: 'devuelto' });
    assert.equal(envios.length, 1);
    assert.equal(envios[0].tag, 'gn-contrato-ctr-1-devuelto');
    envios.length = 0;
    const devuelto = Object.assign({}, base, { estado: 'devuelto' });
    ctx._avisoContratoPush_(devuelto, { estado: 'devuelto' });
    assert.equal(envios.length, 0);

    envios.length = 0;
    ctx._avisoContratoPush_(null, Object.assign({}, base, { estado: 'firmado' }));
    assert.equal(envios.length, 1);
    envios.length = 0;
    ctx._avisoContratoPush_(null, base);
    assert.equal(envios.length, 0);

    envios.length = 0;
    ctx._avisoContratoPush_(base, { firma_estado: 'firmado' });
    assert.equal(envios.length, 1);
    assert.equal(envios[0].tag, 'gn-contrato-ctr-1-firmado');
  });

  it('_filaPorId_ distingue una fila existente y tolera ids vacíos', () => {
    const { ctx } = entorno({ cargarCode: true, readSheet: () => [{ id: 'adp_1' }] });
    assert.equal(ctx._filaPorId_({}, 'adp_1').id, 'adp_1');
    assert.equal(ctx._filaPorId_({}, 'adp_2'), null);
    assert.equal(ctx._filaPorId_({}, '   '), null);
  });

  it('appendToSheet marca si insertó o actualizó sin exponer la marca', () => {
    const { ctx } = entorno({ cargarCode: true });
    const values = [['id', 'animal']];
    const hoja = {
      getLastRow: () => values.length,
      getDataRange: () => ({ getValues: () => values.map((f) => f.slice()) }),
      appendRow: (fila) => values.push(fila.slice()),
      getRange: (fila, col) => ({
        setValue: (valor) => { values[fila - 1][col - 1] = valor; }
      })
    };
    ctx.getSheet = () => hoja;
    ctx.Utilities.getUuid = () => 'nuevo-id';

    const nueva = ctx.appendToSheet({}, { animal: 'Pepa' });
    assert.equal(nueva.id, 'nuevo-id');
    assert.equal(nueva._insertado, true);
    assert.equal(Object.keys(nueva).includes('_insertado'), false);
    assert.equal(JSON.stringify(nueva).includes('_insertado'), false);

    const repetida = ctx.appendToSheet({}, { id: 'nuevo-id', animal: 'Pepa' });
    assert.equal(repetida.id, 'nuevo-id');
    assert.equal(repetida._insertado, false);
    assert.equal(values.length, 2);
  });

  it('Code.gs conecta nuevos casos, firma online y devolución', () => {
    if (!fs.existsSync(CODE)) return;
    const code = fs.readFileSync(CODE, 'utf8');
    assert.match(code, /case 'adopciones': \{[\s\S]*?_adopNueva\._insertado[\s\S]*?enviarPushNuevoCasoAdopcion/);
    assert.match(code, /case 'acogidas': \{[\s\S]*?_acogNueva\._insertado[\s\S]*?enviarPushNuevoCasoAcogida/);
    assert.match(code, /_avisoContratoPush_\(c, Object\.assign\(\{\}, c, updates\)\)/);
    assert.match(code, /String\(body\.desenlace \|\| ''\)\.trim\(\)\.toLowerCase\(\) === 'devuelto'[\s\S]*?enviarPushContratoEstado/);
  });
});

describe('push · recordatorio de eventos 24 h antes', () => {
  const eventos = [
    { id: 'web_ev1', titulo: 'Limpieza de río', tipo: 'voluntario_evento', estado_publicacion: 'privado', evento: { startDate: '2026-12-16', endDate: '2026-12-16' } },
    { id: 'web_ev2', titulo: 'Feria antigua', tipo: 'evento', requiere_voluntarios: true, estado_publicacion: 'publicado', evento: { startDate: '2026-12-16' } },
    { id: 'web_ev3', titulo: 'Evento público', tipo: 'evento', estado_publicacion: 'publicado', evento: { startDate: '2026-12-16' } },
    { id: 'web_ev4', titulo: 'Hoy', tipo: 'voluntario_evento', estado_publicacion: 'privado', evento: { startDate: '2026-12-15' } },
    { id: 'web_ev5', titulo: 'Pasado mañana', tipo: 'voluntario_evento', estado_publicacion: 'privado', evento: { startDate: '2026-12-17' } },
    { id: 'web_ev6', titulo: 'Retirado', tipo: 'voluntario_evento', estado_publicacion: 'retirado', evento: { startDate: '2026-12-16' } },
    { id: 'web_ev7', titulo: 'Solo sesión', tipo: 'voluntario_evento', estado_publicacion: 'privado', evento: { sessions: [{ startDate: '2026-12-16' }] } },
    { id: 'web_ev8', titulo: 'Título de evento muy largo '.repeat(4), tipo: 'voluntario_evento', estado_publicacion: 'privado', evento: { startDate: '2026-12-16' } },
    { id: 'web_ev9', titulo: 'Sesión suelta', tipo: 'voluntario_evento', estado_publicacion: 'privado', evento: { startDate: '2026-12-14', sessions: [{ startDate: '2026-12-16' }] } },
    { id: 'web_ev10', titulo: 'Cerrado', tipo: 'voluntario_evento', estado_publicacion: 'privado', estado_voluntariado: 'cerrado', evento: { startDate: '2026-12-16' } },
    { id: 'web_ev11', titulo: 'Termina mañana', tipo: 'voluntario_evento', estado_publicacion: 'privado', evento: { startDate: '2026-12-15', endDate: '2026-12-16' } },
    { id: 'web_ev12', titulo: 'Borrador', tipo: 'voluntario_evento', estado_publicacion: 'borrador', evento: { startDate: '2026-12-16' } }
  ];

  it('avisa solo de eventos de voluntariado que empiezan o tienen sesión mañana', () => {
    const { ctx, envios, hojasEscritas } = entorno({ webFilas: eventos });
    const res = ctx.enviarPushEventosManana();
    assert.equal(res.manana, '2026-12-16');
    assert.equal(res.eventos, 5);
    assert.equal(res.enviados, 5);
    assert.equal(envios.length, 5);
    assert.equal(envios[0].titulo, 'Mañana: Limpieza de río');
    assert.equal(envios[0].mensaje, 'Evento de voluntariado. Revisa la convocatoria.');
    assert.equal(envios[0].url, BASE + '/#voluntarios-eventos?id=web_ev1');
    assert.equal(envios[0].tag, 'gn-evento-web-ev1-2026-12-16');
    assert.deepEqual(envios[0].roles, ['admin', 'coordinador']);
    assert.ok(envios[0].titulo.length <= 60 && envios[0].mensaje.length <= 120);
    assert.ok(envios[3].titulo.length <= 60);
    assert.ok(envios[3].titulo.endsWith('…'));
    assert.equal(hojasEscritas.length, 5);
    assert.equal(hojasEscritas[0].id, 'evento:web_ev1');
    assert.equal(hojasEscritas[0].hoy, HOY);
  });

  it('no avisa de eventos retirados, cerrados o en borrador', () => {
    const { ctx, envios } = entorno({
      webFilas: [
        { id: 'ret', titulo: 'Retirado', tipo: 'voluntario_evento', estado_publicacion: 'retirado', evento: { startDate: '2026-12-16' } },
        { id: 'cer', titulo: 'Cerrado', tipo: 'voluntario_evento', estado_publicacion: 'privado', estado_voluntariado: 'cerrado', evento: { startDate: '2026-12-16' } },
        { id: 'bor', titulo: 'Borrador', tipo: 'voluntario_evento', estado_publicacion: 'borrador', evento: { startDate: '2026-12-16' } }
      ]
    });
    const res = ctx.enviarPushEventosManana();
    assert.equal(res.eventos, 0);
    assert.equal(envios.length, 0);
  });

  it('no repite un evento ya avisado ese día', () => {
    const { ctx, envios, hojasEscritas } = entorno({
      webFilas: [{ id: 'web_ev1', titulo: 'Limpieza', tipo: 'voluntario_evento', estado_publicacion: 'privado', evento: { startDate: '2026-12-16' } }],
      enviadosSet: { 'evento:web_ev1': true }
    });
    const res = ctx.enviarPushEventosManana();
    assert.equal(res.eventos, 1);
    assert.equal(res.enviados, 0);
    assert.equal(envios.length, 0);
    assert.equal(hojasEscritas.length, 0);
  });

  it('sin eventos o sin gestor web no falla', () => {
    let res = entorno().ctx.enviarPushEventosManana();
    assert.equal(res.eventos, 0);
    assert.equal(res.enviados, 0);
    res = entorno({ webFilas: [] }).ctx.enviarPushEventosManana();
    assert.equal(res.eventos, 0);
  });

  it('sin id usa ruta sin query y tag por fecha', () => {
    const { ctx, envios } = entorno({
      webFilas: [{ id: '', titulo: 'Sin id', tipo: 'voluntario_evento', estado_publicacion: 'privado', evento: { startDate: '2026-12-16' } }]
    });
    ctx.enviarPushEventosManana();
    assert.equal(envios[0].url, BASE + '/#voluntarios-eventos');
    assert.equal(envios[0].tag, 'gn-evento-2026-12-16');
  });

  it('instalarTriggersPush incluye recordatorios y eventos', () => {
    const { ctx, triggers } = entorno();
    const res = ctx.instalarTriggersPush();
    assert.equal(res.recordatorios.ok, true);
    assert.equal(res.eventos.ok, true);
    assert.equal(triggers.filter((t) => t.handler === 'enviarPushEventosManana').length, 1);
  });

  it('instala el trigger diario de eventos y limpia el anterior', () => {
    const { ctx, triggers, nuevosTriggers } = entorno();
    const viejo = { handler: 'enviarPushEventosManana', getHandlerFunction() { return this.handler; } };
    triggers.push(viejo);
    const res = ctx.instalarTriggerPushEventos();
    assert.equal(res.ok, true);
    assert.equal(res.hora, 10);
    assert.equal(triggers.length, 1);
    assert.notEqual(triggers[0], viejo);
    assert.equal(triggers[0].handler, 'enviarPushEventosManana');
    assert.equal(triggers[0].hour, 10);
    assert.equal(triggers[0].days, 1);
    assert.equal(nuevosTriggers.length, 1);
  });
});

describe('push · log, tiempo y limpieza de tokens', () => {
  const fila = (token, rol, actualizado, extra = {}) => [
    token, 'uid-' + token, token + '@example.test', rol, 'UA',
    extra.creado !== undefined ? extra.creado : '2026-12-01 10:00:00',
    actualizado,
    extra.activo !== undefined ? extra.activo : true
  ];

  function entornoPush(filas, fcm, extra = {}) {
    const fake = pushFake(filas);
    const e = entorno(Object.assign({
      stubEnvio: false,
      props: { PUSH_SHEET_ID: 'SS_PUSH' },
      hojas: fake.hojas,
      urlFetch: fcm
    }, extra));
    return Object.assign({}, e, { fake });
  }

  it('envío correcto: registra el resumen en Log', () => {
    const fcm = fcmFake({});
    const { ctx, fake } = entornoPush([
      fila('tok_admin', 'admin', '2026-12-01 10:00:00'),
      fila('tok_coord', 'coordinador', '2026-12-02 10:00:00'),
      fila('tok_vol', 'voluntario', '2026-12-02 10:00:00')
    ], fcm);
    const res = ctx.enviarPushARoles('Título de prueba', 'Mensaje', BASE + '/#dashboard', 'tag-1', ['admin', 'coordinador']);
    assert.equal(res.enviados, 2);
    assert.equal(res.eliminados, 0);
    assert.equal(res.errores, 0);
    assert.equal(res.total, 2);
    assert.equal(res.limpiados, 0);
    assert.equal(res.pendientes, 0);
    assert.equal(typeof res.duracion_ms, 'number');
    assert.deepEqual(fcm.llamadas.map((l) => l.token), ['tok_admin', 'tok_coord']);
    const sus = fake.tabs.Suscripciones;
    assert.equal(sus.filas[1][6], '2026-12-01 10:00:00');
    assert.equal(sus.filas[2][6], '2026-12-02 10:00:00');
    assert.equal(sus.filas[3][6], '2026-12-02 10:00:00');
    const log = fake.tabs.Log;
    assert.equal(log.filas.length, 2);
    assert.deepEqual(Array.from(log.filas[0]), ['fecha', 'tag', 'titulo', 'roles', 'total', 'enviados', 'errores', 'eliminados', 'limpiados', 'pendientes', 'duracion_ms', 'error']);
    const row = log.filas[1];
    assert.equal(row[0], AHORA);
    assert.equal(row[1], 'tag-1');
    assert.equal(row[2], 'Título de prueba');
    assert.equal(row[3], 'admin,coordinador');
    assert.equal(row[4], 2);
    assert.equal(row[5], 2);
    assert.equal(row[6], 0);
    assert.equal(row[7], 0);
    assert.equal(row[8], 0);
    assert.equal(row[9], 0);
    assert.equal(typeof row[10], 'number');
    assert.equal(row[11], '');
    assert.ok(!JSON.stringify(row).includes('tok_admin'));
  });

  it('prueba por plantilla con email: envía solo al token activo de ese email y limpia el filtro', () => {
    const fcm = fcmFake({});
    const { ctx } = entornoPush([
      fila('tok_admin', 'admin', '2026-12-01 10:00:00'),
      ['tok_otro', 'uid-otro', 'otra@example.test', 'admin', 'UA', '2026-12-01 10:00:00', '2026-12-01 10:00:00', true]
    ], fcm);
    const res = ctx.enviarPushPruebaPlantilla('contrato-firmado', 'tok_admin@example.test');
    assert.equal(res.enviados, 1);
    assert.equal(res.total, 1);
    assert.deepEqual(fcm.llamadas.map((l) => l.token), ['tok_admin']);
    assert.equal(ctx.PUSH_SOLO_EMAIL_PRUEBA, '');

    fcm.llamadas.length = 0;
    const sinDestino = ctx.enviarPushPruebaPlantilla('socio', 'nadie@example.test');
    assert.equal(sinDestino.enviados, 0);
    assert.equal(sinDestino.total, 0);
    assert.equal(fcm.llamadas.length, 0);
    assert.equal(ctx.PUSH_SOLO_EMAIL_PRUEBA, '');
  });

  it('fallos FCM: registra error sin token, elimina 404 y no toca los demás', () => {
    const fcm = fcmFake((token) => {
      if (token === 'tok_404') return { code: 404, body: 'Requested entity was not found: tok_404' };
      if (token === 'tok_500') return { code: 500, body: 'Internal error' };
      return { code: 200 };
    });
    const { ctx, fake } = entornoPush([
      fila('tok_ok', 'admin', '2026-12-01 10:00:00'),
      fila('tok_404', 'admin', '2026-12-01 10:00:00'),
      fila('tok_500', 'admin', '2026-12-01 10:00:00')
    ], fcm);
    const res = ctx.enviarPushARoles('T', 'M', BASE + '/#dashboard', 'tag-2', ['admin']);
    assert.equal(res.enviados, 1);
    assert.equal(res.errores, 2);
    assert.equal(res.eliminados, 1);
    assert.equal(res.total, 3);
    const sus = fake.tabs.Suscripciones;
    assert.equal(sus.filas.length, 3);
    assert.deepEqual(sus.filas.slice(1).map((f) => f[0]), ['tok_ok', 'tok_500']);
    assert.equal(sus.filas[1][6], '2026-12-01 10:00:00');
    assert.equal(sus.filas[2][6], '2026-12-01 10:00:00');
    const row = fake.tabs.Log.filas[1];
    assert.equal(row[6], 2);
    assert.equal(row[7], 1);
    assert.ok(row[11].includes('HTTP 404'), row[11]);
    assert.ok(!row[11].includes('tok_404'), row[11]);
    assert.ok(row[11].includes('[token]'), row[11]);
  });

  it('error de red de FCM: sigue con los demás tokens y lo registra', () => {
    const fcm = fcmFake((token) => {
      if (token === 'tok_red') throw new Error('timeout de red');
      return { code: 200 };
    });
    const { ctx, fake } = entornoPush([
      fila('tok_red', 'admin', '2026-12-01 10:00:00'),
      fila('tok_ok', 'admin', '2026-12-01 10:00:00')
    ], fcm);
    const res = ctx.enviarPushARoles('T', 'M', BASE + '/#dashboard', 'tag-red', ['admin']);
    assert.equal(res.enviados, 1);
    assert.equal(res.errores, 1);
    assert.equal(res.total, 2);
    assert.equal(fake.tabs.Suscripciones.filas.length, 3);
    const row = fake.tabs.Log.filas[1];
    assert.equal(row[6], 1);
    assert.match(row[11], /timeout de red/);
  });

  it('limpieza directa: desactiva activos con más de 90 días y respeta recientes, límite y sin fecha', () => {
    const fcm = fcmFake({});
    const { ctx, fake } = entornoPush([
      fila('tok_old', 'admin', '2026-09-01 10:00:00'),
      fila('tok_old_creado', 'admin', '', { creado: '2026-01-01 10:00:00' }),
      fila('tok_limite', 'admin', '2026-09-16 10:00:00'),
      fila('tok_reciente', 'admin', '2026-10-01 10:00:00'),
      fila('tok_ya_false', 'admin', '2026-01-01 10:00:00', { activo: false }),
      fila('tok_sin_fecha', 'admin', '', { creado: '' })
    ], fcm);
    const res = ctx.limpiarTokensPushAntiguos();
    assert.equal(res.limite, '2026-09-16');
    assert.equal(res.dias, 90);
    assert.equal(res.revisados, 5);
    assert.equal(res.desactivados, 2);
    const sus = fake.tabs.Suscripciones;
    const porToken = Object.fromEntries(sus.filas.slice(1).map((f) => [f[0], f]));
    assert.equal(porToken.tok_old[7], false);
    assert.equal(porToken.tok_old_creado[7], false);
    assert.equal(porToken.tok_limite[7], true);
    assert.equal(porToken.tok_reciente[7], true);
    assert.equal(porToken.tok_ya_false[7], false);
    assert.equal(porToken.tok_sin_fecha[7], true);
    assert.equal(fcm.llamadas.length, 0);
    const resInf = ctx.limpiarTokensPushAntiguos(Infinity);
    assert.equal(resInf.dias, 90);
    assert.equal(resInf.desactivados, 0);
  });

  it('el envío llama a la limpieza: el token antiguo no recibe y queda inactivo', () => {
    const fcm = fcmFake({});
    const { ctx, fake } = entornoPush([
      fila('tok_old', 'admin', '2026-09-01 10:00:00'),
      fila('tok_reciente', 'admin', '2026-12-01 10:00:00')
    ], fcm);
    const res = ctx.enviarPushARoles('T', 'M', BASE + '/#dashboard', 'tag-limpio', ['admin']);
    assert.equal(res.limpiados, 1);
    assert.equal(res.total, 1);
    assert.equal(res.enviados, 1);
    assert.deepEqual(fcm.llamadas.map((l) => l.token), ['tok_reciente']);
    assert.equal(fake.tabs.Suscripciones.filas[1][7], false);
    assert.equal(fake.tabs.Suscripciones.filas[2][7], true);
    const row = fake.tabs.Log.filas[1];
    assert.equal(row[8], 1);
    assert.equal(row[4], 1);
    assert.equal(row[5], 1);
  });

  it('límite de tiempo: deja pendientes sin llamar a FCM y lo registra', () => {
    const fcm = fcmFake({});
    const { ctx, fake } = entornoPush([
      fila('tok_a', 'admin', '2026-12-01 10:00:00'),
      fila('tok_b', 'admin', '2026-12-01 10:00:00')
    ], fcm);
    ctx.PUSH_ENVIO_TIEMPO_MAX_MS = 0;
    const res = ctx.enviarPushARoles('T', 'M', BASE + '/#dashboard', 'tag-tiempo', ['admin']);
    assert.equal(res.enviados, 0);
    assert.equal(res.total, 2);
    assert.equal(res.pendientes, 2);
    assert.equal(res.errores, 0);
    assert.equal(fcm.llamadas.length, 0);
    const row = fake.tabs.Log.filas[1];
    assert.equal(row[4], 2);
    assert.equal(row[5], 0);
    assert.equal(row[9], 2);
    assert.equal(typeof row[10], 'number');
  });

  it('sin tokens o sin token OAuth: devuelve resumen y deja constancia en Log', () => {
    let fcm = fcmFake({});
    let { ctx, fake } = entornoPush([], fcm);
    let res = ctx.enviarPushARoles('T', 'M', BASE + '/#dashboard', 'tag-vacio', ['admin']);
    assert.equal(res.total, 0);
    assert.equal(res.enviados, 0);
    assert.equal(fake.tabs.Log.filas[1][4], 0);
    assert.equal(fake.tabs.Log.filas[1][11], '');

    fcm = fcmFake({});
    const e2 = entornoPush([fila('tok_a', 'admin', '2026-12-01 10:00:00')], fcm, { oauthError: 'sin permiso firebase' });
    res = e2.ctx.enviarPushARoles('T', 'M', BASE + '/#dashboard', 'tag-oauth', ['admin']);
    assert.match(res.error, /token OAuth/);
    assert.equal(res.errores, 1);
    assert.equal(res.total, 1);
    assert.equal(fcm.llamadas.length, 0);
    const row = e2.fake.tabs.Log.filas[1];
    assert.equal(row[6], 1);
    assert.match(row[11], /sin permiso firebase/);
  });
});

describe('push · estado de solo lectura (salud)', () => {
  const fila = (token, rol, actualizado, activo) => [
    token, 'uid-' + token, rol.toLowerCase() + '-user@example.test', rol, 'UA-secreta',
    '2026-12-01 10:00:00', actualizado, activo
  ];
  const cabLog = ['fecha', 'tag', 'titulo', 'roles', 'total', 'enviados', 'errores', 'eliminados', 'limpiados', 'pendientes', 'duracion_ms', 'error'];
  const filasLog = [
    cabLog,
    ['2026-12-15 08:00:00', 'tag-1', 'Aviso 1', 'admin', 1, 1, 0, 0, 0, 0, 1000, ''],
    ['2026-12-16 09:00:00', 'tag-2', 'Aviso 2', 'admin,coordinador', 3, 1, 2, 1, 0, 0, 2000, 'HTTP 500: fallo'],
    ['2026-12-16 09:30:00', 'tag-3', 'Aviso 3', 'todos', 2, 2, 0, 0, 0, 0, 500, '']
  ];
  function entornoEstado(opciones = {}) {
    const fake = pushFake(opciones.filas || [
      fila('tok_admin_secreto', 'admin', '2026-12-16 09:00:00', true),
      fila('tok_vol_1', 'Voluntario', '2026-12-15 10:00:00', 'TRUE'),
      fila('tok_vol_2', 'voluntario', '2026-12-14 10:00:00', false)
    ], { logFilas: opciones.logFilas !== undefined ? opciones.logFilas : filasLog });
    const e = entorno({
      props: opciones.props || { PUSH_SHEET_ID: 'SS_PUSH' },
      hojas: opciones.hojas || fake.hojas,
      cargarCode: !!opciones.cargarCode
    });
    return Object.assign({}, e, { fake });
  }

  it('agrupa tokens por rol y resume envíos del Log sin exponer secretos', () => {
    const { ctx, fake } = entornoEstado();
    const antesSus = JSON.stringify(fake.tabs.Suscripciones.filas);
    const antesLog = JSON.stringify(fake.tabs.Log.filas);
    const res = ctx.estadoAvisosPush(2);
    assert.equal(res.disponible, true);
    assert.equal(res.log_disponible, true);
    assert.equal(res.limite, 2);
    assert.equal(res.resumen.total_tokens, 3);
    assert.equal(res.resumen.tokens_activos, 2);
    assert.equal(res.resumen.tokens_inactivos, 1);
    assert.equal(res.resumen.roles_activos, 2);
    assert.equal(res.resumen.envios_registrados, 3);
    assert.equal(res.resumen.envios_con_error, 1);
    assert.equal(res.resumen.ultimo_envio, '2026-12-16 09:30:00');
    assert.equal(res.resumen.ultima_actualizacion, '2026-12-16 09:00:00');
    assert.equal(res.resumen.duracion_media_ms, 1167);
    assert.deepEqual(Array.from(res.tokens_por_rol).map((x) => x.rol), ['admin', 'voluntario']);
    assert.deepEqual(JSON.parse(JSON.stringify(res.tokens_por_rol[0])), {
      rol: 'admin', activos: 1, inactivos: 0, total: 1, ultima_actualizacion: '2026-12-16 09:00:00'
    });
    assert.deepEqual(JSON.parse(JSON.stringify(res.tokens_por_rol[1])), {
      rol: 'voluntario', activos: 1, inactivos: 1, total: 2, ultima_actualizacion: '2026-12-15 10:00:00'
    });
    assert.equal(res.dispositivos_activos.length, 2);
    assert.deepEqual(Object.keys(res.dispositivos_activos[0]).sort(), ['actualizado', 'email', 'rol']);
    assert.equal(res.envios.length, 2);
    assert.equal(res.envios[0].titulo, 'Aviso 3');
    assert.equal(res.envios[1].titulo, 'Aviso 2');
    assert.equal(res.envios[1].errores, 2);
    assert.equal(res.envios[1].duracion_ms, 2000);
    assert.equal(res.envios[1].error, 'HTTP 500: fallo');
    const json = JSON.stringify(res);
    assert.ok(!json.includes('tok_admin_secreto') && !json.includes('tok_vol_1') && !json.includes('tok_vol_2'), 'no debe incluir tokens');
    assert.ok(!json.includes('uid-'), 'no debe incluir uid');
    assert.ok(!json.includes('UA-secreta'), 'no debe incluir user_agent');
    assert.deepEqual(Object.keys(res).sort(), ['disponible', 'dispositivos_activos', 'envios', 'generado_en', 'limite', 'log_disponible', 'resumen', 'tokens_por_rol'].sort());
    assert.deepEqual(Object.keys(res.envios[0]).sort(), ['duracion_ms', 'eliminados', 'enviados', 'error', 'errores', 'fecha', 'limpiados', 'pendientes', 'roles', 'tag', 'titulo', 'total'].sort());
    assert.ok(!/"(token|uid|user_agent)"/.test(json), 'no debe exponer campos sensibles');
    assert.equal(JSON.stringify(fake.tabs.Suscripciones.filas), antesSus, 'no modifica Suscripciones');
    assert.equal(JSON.stringify(fake.tabs.Log.filas), antesLog, 'no modifica Log');
  });

  it('tolera hojas ausentes o Log vacío sin crear nada', () => {
    const vacio = entornoEstado({ props: { PUSH_SHEET_ID: 'SS_NO_EXISTE' }, hojas: {}, logFilas: [] });
    const res = vacio.ctx.estadoAvisosPush();
    assert.equal(res.disponible, false);
    assert.equal(res.log_disponible, false);
    assert.equal(res.resumen.total_tokens, 0);
    assert.equal(res.resumen.envios_registrados, 0);
    assert.deepEqual(JSON.parse(JSON.stringify(res.envios)), []);

    const sinSub = entornoEstado();
    delete sinSub.fake.tabs.Suscripciones;
    const resSinSub = sinSub.ctx.estadoAvisosPush();
    assert.equal(resSinSub.disponible, false);
    assert.equal(resSinSub.log_disponible, true);
    assert.equal(resSinSub.resumen.total_tokens, 0);
    assert.equal(resSinSub.envios.length, 3);
    assert.equal(sinSub.fake.tabs.Suscripciones, undefined, 'no debe crear Suscripciones');

    const sinHojaLog = entornoEstado();
    delete sinHojaLog.fake.tabs.Log;
    const resSinHojaLog = sinHojaLog.ctx.estadoAvisosPush();
    assert.equal(resSinHojaLog.disponible, true);
    assert.equal(resSinHojaLog.log_disponible, false);
    assert.equal(resSinHojaLog.resumen.total_tokens, 3);
    assert.deepEqual(JSON.parse(JSON.stringify(resSinHojaLog.envios)), []);
    assert.equal(sinHojaLog.fake.tabs.Log, undefined, 'no debe crear Log');

    const logVacio = entornoEstado({ logFilas: [] });
    const res2 = logVacio.ctx.estadoAvisosPush();
    assert.equal(res2.disponible, true);
    assert.equal(res2.log_disponible, true);
    assert.equal(res2.resumen.total_tokens, 3);
    assert.equal(res2.resumen.envios_registrados, 0);
    assert.equal(res2.envios.length, 0);
  });

  it('oculta cualquier token conocido si aparece en el error del Log', () => {
    const logFilas = [
      cabLog,
      ['2026-12-16 09:00:00', 'tag', 'Aviso', 'admin', 1, 0, 1, 0, 0, 0, 100, 'Fallo con tok_admin_secreto y tok_vol_2']
    ];
    const { ctx } = entornoEstado({ logFilas });
    const res = ctx.estadoAvisosPush();
    assert.equal(res.envios[0].error, 'Fallo con [token] y [token]');
    const json = JSON.stringify(res);
    assert.ok(!json.includes('tok_admin_secreto') && !json.includes('tok_vol_2'));
  });

  it('limita el número de envíos entre 1 y 50', () => {
    const { ctx } = entornoEstado();
    assert.equal(ctx.estadoAvisosPush(0).limite, 20);
    assert.equal(ctx.estadoAvisosPush('abc').limite, 20);
    assert.equal(ctx.estadoAvisosPush(999).limite, 50);
    assert.equal(ctx.estadoAvisosPush('2').limite, 2);
  });

  it('Code.gs exige admin en push-estado y pasa el límite', () => {
    const { ctx } = entornoEstado({ cargarCode: true });
    ctx.jsonResponse = (data, code) => ({ payload: data, code: code || 200 });
    const denegados = ['coordinador', 'voluntario', 'tesoreria', 'consulta', 'sin_acceso', 'usuario', ''];
    denegados.forEach((role) => {
      const r = ctx.handleGet('push-estado', { role }, { parameter: {} });
      assert.equal(r.code, 403, 'rol ' + (role || '(vacío)'));
      assert.equal(r.payload.status, 'error');
      assert.equal(r.payload.data, undefined, 'no debe devolver datos');
    });
    const anonimo = ctx.handleGet('push-estado', null, { parameter: {} });
    assert.equal(anonimo.code, 403);
    const permitido = ctx.handleGet('push-estado', { role: 'admin' }, { parameter: { limite: '1' } });
    assert.equal(permitido.code, 200);
    assert.equal(permitido.payload.data.limite, 1);
    assert.equal(permitido.payload.data.envios.length, 1);
    assert.equal(permitido.payload.data.envios[0].titulo, 'Aviso 3');
    assert.ok(!JSON.stringify(permitido.payload).includes('tok_admin_secreto'));
  });
});
