/**
 * `sync` y las versiones por dominio: contrato del polling entre usuarios.
 *
 * CI carga el módulo real `apps-script/SyncComun.gs` (versionado) y prueba la
 * lógica que usa Code.gs: permisos de lectura, respuesta de `sync`, versiones
 * por dominio y cobertura de endpoints POST. En local, cuando existe
 * `apps-script/Code.gs`, comprueba además que el despachador real coincide con
 * la lista del módulo. `SYNC_SIN_CODE_GS=1` fuerza el camino de CI.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RUTA_MODULO = path.join(__dirname, '..', 'apps-script', 'SyncComun.gs');
const RUTA_REAL = path.join(__dirname, '..', 'apps-script', 'Code.gs');
const HAY_REAL = process.env.SYNC_SIN_CODE_GS !== '1' && fs.existsSync(RUTA_REAL);
const MODULO_GS = fs.readFileSync(RUTA_MODULO, 'utf8');
const CODE_GS = HAY_REAL ? fs.readFileSync(RUTA_REAL, 'utf8') : null;

const perfil = (role) => ({ uid: 'uid-1', email: 'persona@example.test', name: 'Persona', role });

function crearEntorno(codigoExtra) {
  const props = {};
  const ctx = {
    CONFIG: {
      ROLES: { ADMIN: 'admin', COORDINADOR: 'coordinador', VOLUNTARIO: 'voluntario', TESORERIA: 'tesoreria', CONSULTA: 'consulta' },
      ADMIN_EMAILS: [],
      sheets: {}
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); },
        getProperties: () => Object.assign({}, props)
      })
    },
    filterDataByRole: (data) => data,
    Logger: { log: () => {} },
    Utilities: { sleep: () => {} },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(texto) {
        return { texto, setMimeType() { return this; }, getContent() { return this.texto; } };
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(MODULO_GS, ctx);
  if (codigoExtra) vm.runInContext(codigoExtra, ctx);
  return ctx;
}

const cuerpo = (res) => (res && typeof res.getContent === 'function') ? JSON.parse(res.getContent()) : res;
const plano = (x) => JSON.parse(JSON.stringify(x));

// `case` del despachador real, solo para la comprobación local.
function casosPost(codigo) {
  const inicio = codigo.indexOf('function _handlePostSwitch');
  const fin = codigo.indexOf('\nfunction ', inicio + 1);
  const bloque = codigo.slice(inicio, fin === -1 ? undefined : fin);
  const vistos = new Set();
  const re = /case '([^']+)':/g;
  let m;
  while ((m = re.exec(bloque))) vistos.add(m[1]);
  return Array.from(vistos);
}

function entornoFormularios() {
  const ctx = crearEntorno();
  ctx.CONFIG.surveys = {
    'pre-adopcion-perros': { sheetId: 'hoja-perros', visible: true },
    'pre-adopcion-gatos': { sheetId: 'hoja-gatos', visible: true },
    'pre-acogida': { sheetId: 'hoja-acogida', visible: true },
    'voluntariado-solicitud': { sheetId: 'hoja-voluntarios', visible: false },
    'oculta': { sheetId: 'hoja-oculta', visible: false }
  };
  return ctx;
}

function scriptAppFalso(triggers) {
  return {
    getProjectTriggers: () => triggers.slice(),
    newTrigger: (handler) => ({
      forSpreadsheet: (sheetId) => ({
        onFormSubmit: () => ({
          create: () => {
            const t = {
              getHandlerFunction: () => handler,
              getTriggerSourceId: () => sheetId
            };
            triggers.push(t);
            return t;
          }
        })
      })
    }),
    deleteTrigger: (t) => {
      const i = triggers.indexOf(t);
      if (i !== -1) triggers.splice(i, 1);
    }
  };
}

describe('encuestas: señal barata de Google Forms', () => {
  it('una respuesta mueve solo encuestas', () => {
    const ctx = entornoFormularios();
    const antes = ctx._dataVersions();
    const res = ctx.onFormSubmitEncuestas();
    const despues = ctx._dataVersions();
    assert.equal(res.ok, true);
    assert.notEqual(despues.encuestas, antes.encuestas);
    Object.keys(antes).forEach(d => {
      if (d !== 'encuestas') assert.equal(despues[d], antes[d], d);
    });
  });

  it('no lee la hoja ni las respuestas', () => {
    const ctx = entornoFormularios();
    assert.equal(typeof ctx.SpreadsheetApp, 'undefined');
    assert.doesNotThrow(() => ctx.onFormSubmitEncuestas({ values: ['x'] }));
  });

  it('lista solo las hojas visibles y quita duplicados', () => {
    const ctx = entornoFormularios();
    ctx.CONFIG.surveys['pre-adopcion-gatos-2'] = { sheetId: 'hoja-gatos', visible: true };
    assert.deepEqual(plano(ctx._hojasEncuestasFormulario_()), ['hoja-perros', 'hoja-gatos', 'hoja-acogida']);
  });

  it('instala un trigger por hoja y repetir no duplica', () => {
    const ctx = entornoFormularios();
    const triggers = [];
    ctx.ScriptApp = scriptAppFalso(triggers);
    const primero = ctx.instalarTriggersEncuestasFormulario();
    assert.deepEqual(plano(primero.creados), ['hoja-perros', 'hoja-gatos', 'hoja-acogida']);
    assert.equal(triggers.length, 3);
    const segundo = ctx.instalarTriggersEncuestasFormulario();
    assert.deepEqual(plano(segundo.creados), []);
    assert.equal(segundo.ya, 3);
    assert.equal(triggers.length, 3);
    const estado = ctx.estadoTriggersEncuestasFormulario();
    assert.equal(estado.ok, true);
    assert.deepEqual(plano(estado.faltan), []);
    assert.equal(ctx.desinstalarTriggersEncuestasFormulario().borrados, 3);
    assert.equal(triggers.length, 0);
    assert.deepEqual(plano(ctx.estadoTriggersEncuestasFormulario().faltan), ['hoja-perros', 'hoja-gatos', 'hoja-acogida']);
  });

  it('limpia duplicados antes de crear los que faltan', () => {
    const ctx = entornoFormularios();
    const triggers = [
      { getHandlerFunction: () => 'onFormSubmitEncuestas', getTriggerSourceId: () => 'hoja-perros' },
      { getHandlerFunction: () => 'onFormSubmitEncuestas', getTriggerSourceId: () => 'hoja-perros' },
      { getHandlerFunction: () => 'onFormSubmitEncuestas', getTriggerSourceId: () => 'hoja-gatos' }
    ];
    ctx.ScriptApp = scriptAppFalso(triggers);
    const res = ctx.instalarTriggersEncuestasFormulario();
    assert.deepEqual(plano(res.creados), ['hoja-acogida']);
    assert.equal(res.ya, 2);
    assert.equal(triggers.length, 3);
    assert.deepEqual(plano(triggers.map(t => t.getTriggerSourceId()).sort()), ['hoja-acogida', 'hoja-gatos', 'hoja-perros']);
  });

  it('no confirma la versión nueva antes de escribir el dominio', () => {
    const ctx = entornoFormularios();
    const store = ctx.PropertiesService.getScriptProperties();
    ctx.PropertiesService.getScriptProperties = () => store;
    const primera = cuerpo(ctx.syncPayload({ parameter: {} }));
    const setBase = store.setProperty;
    let durante = null;
    store.setProperty = (k, v) => {
      if (k === 'data_version') durante = cuerpo(ctx.syncPayload({ parameter: { since: primera.version } }));
      return setBase(k, v);
    };
    ctx.onFormSubmitEncuestas();
    assert.equal(durante.unchanged, true);
    const despues = cuerpo(ctx.syncPayload({ parameter: { since: primera.version } }));
    assert.equal(despues.unchanged, false);
    assert.notEqual(despues.versions.encuestas, primera.versions.encuestas);
  });

  it('reintenta si falla la escritura de la versión global', () => {
    const ctx = entornoFormularios();
    const store = ctx.PropertiesService.getScriptProperties();
    ctx.PropertiesService.getScriptProperties = () => store;
    const setBase = store.setProperty;
    let fallos = 1;
    store.setProperty = (k, v) => {
      if (k === 'data_version' && fallos > 0) { fallos--; throw new Error('fallo'); }
      return setBase(k, v);
    };
    assert.doesNotThrow(() => ctx.onFormSubmitEncuestas());
    assert.equal(fallos, 0);
  });

  it('falla de forma visible si no puede mover la versión', () => {
    const ctx = entornoFormularios();
    const store = ctx.PropertiesService.getScriptProperties();
    ctx.PropertiesService.getScriptProperties = () => store;
    const setBase = store.setProperty;
    let fallos = 2;
    store.setProperty = (k, v) => {
      if (k === 'data_version' && fallos > 0) { fallos--; throw new Error('fallo'); }
      return setBase(k, v);
    };
    assert.throws(() => ctx.onFormSubmitEncuestas(), /No se pudo mover/);
  });

  it('sin encuestas visibles no instala nada', () => {
    const ctx = entornoFormularios();
    ctx.CONFIG.surveys = { 'oculta': { sheetId: 'hoja-oculta', visible: false } };
    assert.throws(() => ctx.instalarTriggersEncuestasFormulario(), /No hay encuestas visibles/);
  });
});

describe('sync: versión global y mapa por dominio', () => {
  it('sin since siembra la versión y el mapa sin pedir recarga', () => {
    const ctx = crearEntorno();
    ctx.PropertiesService.getScriptProperties().setProperty('otro_secreto', 'no-debe-salir');
    const res = cuerpo(ctx.syncPayload({ parameter: {} }));
    assert.equal(res.status, 'success');
    assert.equal(res.unchanged, true);
    assert.ok(res.version);
    assert.ok(res.versions);
    assert.equal(Object.keys(res.versions).sort().join('|'), ctx.DATA_DOMINIOS.slice().sort().join('|'));
    assert.equal(res.versions.animales, '');
    assert.equal(res.versions.otro_secreto, undefined);

    // Integración local: Code.gs real debe usar el mismo módulo.
    if (HAY_REAL) {
      const integrado = crearEntorno(CODE_GS);
      const viaCode = cuerpo(integrado.handleGet('sync', perfil('admin'), { parameter: {} }));
      assert.equal(viaCode.status, 'success');
      assert.equal(viaCode.unchanged, true);
      assert.ok(viaCode.version);
      assert.deepEqual(plano(viaCode.versions), plano(res.versions));
    }
  });

  it('con la misma versión responde unchanged sin leer el mapa', () => {
    const ctx = crearEntorno();
    const primera = cuerpo(ctx.syncPayload({ parameter: {} }));
    const igual = cuerpo(ctx.syncPayload({ parameter: { since: primera.version } }));
    assert.equal(igual.unchanged, true);
    assert.equal(igual.version, primera.version);
    assert.equal(igual.versions, undefined);
  });

  it('con otra versión devuelve el mapa y solo cambia el dominio tocado', () => {
    const ctx = crearEntorno();
    const primera = cuerpo(ctx.syncPayload({ parameter: {} }));
    ctx._bumpVersionesSiCorresponde('animales');
    const cambiada = cuerpo(ctx.syncPayload({ parameter: { since: primera.version } }));
    assert.equal(cambiada.unchanged, false);
    assert.notEqual(cambiada.version, primera.version);
    assert.notEqual(cambiada.versions.animales, primera.versions.animales);
    assert.equal(cambiada.versions.familias, primera.versions.familias);
  });

  it('tesorería puede leerlo y sin_acceso no', () => {
    const ctx = crearEntorno();
    assert.equal(ctx._canReadEndpoint('sync', perfil('tesoreria')), true);
    assert.equal(ctx._canReadEndpoint('sync', perfil('sin_acceso')), false);
  });

  it('los endpoints sin datos no mueven nada', () => {
    const ctx = crearEntorno();
    const global = ctx._dataVersion();
    const versiones = ctx._dataVersions();
    ['push-subscribe', 'push-unsubscribe', 'contrato-pdf-preview', 'send-contrato-email',
      'upload-foto-animal', 'upload-documento', 'upload-contrato-pdf', 'web-deploy',
      'web-deploy-acogida', 'web-deploy-estado', 'web-deploy-cuerpo'
    ].forEach(ep => ctx._bumpVersionesSiCorresponde(ep));
    assert.equal(ctx._dataVersion(), global);
    assert.deepEqual(ctx._dataVersions(), versiones);
  });

  it('mapea endpoints a sus dominios, incluidas cascadas', () => {
    const ctx = crearEntorno();
    const base = ctx._dataVersions();

    ctx._bumpVersionesSiCorresponde('update-animal');
    let ahora = ctx._dataVersions();
    assert.notEqual(ahora.animales, base.animales);
    assert.notEqual(ahora.apadrinamientos, base.apadrinamientos);
    assert.equal(ahora.familias, base.familias);

    const trasAnimal = ahora;
    ctx._bumpVersionesSiCorresponde('web-animales');
    ahora = ctx._dataVersions();
    assert.notEqual(ahora.contenido, trasAnimal.contenido);
    assert.equal(ahora.animales, trasAnimal.animales);
    assert.equal(ahora.socios, trasAnimal.socios);

    const trasWeb = ahora;
    ctx._bumpVersionesSiCorresponde('voluntarios-sincronizar-form1');
    ahora = ctx._dataVersions();
    assert.notEqual(ahora.voluntarios, trasWeb.voluntarios);
    assert.notEqual(ahora.encuestas, trasWeb.encuestas);
    assert.equal(ahora.contenido, trasWeb.contenido);

    const trasVoluntarios = ahora;
    ctx._bumpVersionesSiCorresponde('actividad');
    ahora = ctx._dataVersions();
    assert.notEqual(ahora.actividad, trasVoluntarios.actividad);
    assert.equal(ahora.animales, trasVoluntarios.animales);
  });

  it('las mutaciones críticas mueven exactamente sus dominios', () => {
    const casos = [
      ['animales', ['animales']],
      ['update-animal', ['animales', 'apadrinamientos']],
      ['delete-adopcion', ['adopciones', 'animales', 'candidaturas', 'encuestas']],
      ['update-socio', ['socios']],
      ['update-voluntario', ['voluntarios']],
      ['voluntarios-aprobar-form1', ['voluntarios', 'encuestas']],
      ['update-donacion', ['donaciones']],
      ['update-acogida', ['acogidas']],
      ['update-contrato', ['contratos']],
      ['update-blacklist', ['blacklist']],
      ['update-apadrinamiento', ['apadrinamientos']],
      ['update-inventario', ['inventario']]
    ];
    casos.forEach(([endpoint, esperados]) => {
      const ctx = crearEntorno();
      const base = ctx._dataVersions();
      ctx._bumpVersionesSiCorresponde(endpoint);
      const ahora = ctx._dataVersions();
      const movidos = Object.keys(base).filter(d => ahora[d] !== base[d]);
      assert.deepEqual(movidos.sort(), esperados.slice().sort(), endpoint);
    });
  });

  it('un endpoint desconocido y reset-datos mueven todos los dominios', () => {
    const ctx = crearEntorno();
    const base = ctx._dataVersions();
    ctx._bumpVersionesSiCorresponde('endpoint-nuevo-sin-mapa');
    const desconocido = ctx._dataVersions();
    Object.keys(base).forEach(d => assert.notEqual(desconocido[d], base[d], d));

    const antesReset = desconocido;
    ctx._bumpVersionesSiCorresponde('reset-datos');
    const reset = ctx._dataVersions();
    Object.keys(antesReset).forEach(d => assert.notEqual(reset[d], antesReset[d], d));
  });

  it('si Properties no se puede leer, el mapa devuelve null', () => {
    const ctx = crearEntorno();
    ctx.PropertiesService.getScriptProperties = () => { throw new Error('sin propiedades'); };
    assert.equal(ctx._dataVersions(), null);
  });

  it('reintenta una vez si falla la escritura de la versión', () => {
    const ctx = crearEntorno();
    const store = ctx.PropertiesService.getScriptProperties();
    ctx.PropertiesService.getScriptProperties = () => store;
    const setBase = store.setProperty;
    let fallos = 1;
    let intentos = 0;
    store.setProperty = (k, v) => {
      if (k === 'data_version') {
        intentos += 1;
        if (fallos > 0) { fallos -= 1; throw new Error('fallo'); }
      }
      return setBase(k, v);
    };
    const bump = ctx._bumpVersionesSiCorresponde('animales');
    assert.equal(bump.ok, true);
    assert.equal(ctx._dataVersions().animales, bump.version);
    assert.equal(intentos, 2);
  });

  it('marca ok:false si fallan el intento y el reintento', () => {
    const ctx = crearEntorno();
    const store = ctx.PropertiesService.getScriptProperties();
    ctx.PropertiesService.getScriptProperties = () => store;
    const setBase = store.setProperty;
    let intentos = 0;
    store.setProperty = (k, v) => {
      if (k === 'data_version') { intentos += 1; throw new Error('fallo'); }
      return setBase(k, v);
    };
    assert.equal(ctx._bumpVersionesSiCorresponde('animales').ok, false);
    assert.equal(intentos, 2);
  });

  it('todo POST del despachador está mapeado o excluido', () => {
    const ctx = crearEntorno();
    const casos = Array.from(ctx.DATA_POST_ENDPOINTS);
    const faltan = casos.filter(ep =>
      !ctx.DATA_ENDPOINTS_EXCLUIDOS[ep] &&
      !ctx.DATA_DOMINIOS_POR_ENDPOINT[ep] &&
      !/^web-/.test(ep) &&
      !/^voluntario/.test(ep)
    );
    assert.equal(faltan.length, 0, faltan.join(','));
    // En local, el despachador real no debe tener endpoints que falten en el
    // módulo (y viceversa). En CI solo se prueba el módulo versionado.
    if (HAY_REAL) {
      assert.deepEqual(plano(ctx.DATA_POST_ENDPOINTS).sort(), plano(casosPost(CODE_GS)).sort());
    }
  });
});

if (HAY_REAL) {
  describe('handlePost: aviso si no se mueve la versión', () => {
    function entornoSinProperties() {
      const ctx = crearEntorno(CODE_GS);
      const store = {
        getProperty: () => null,
        getProperties: () => ({}),
        setProperty: () => { throw new Error('fallo'); }
      };
      ctx.PropertiesService = { getScriptProperties: () => store };
      ctx._canWriteEndpoint = () => true;
      return ctx;
    }

    it('mantiene el éxito y añade el aviso visible', () => {
      const ctx = entornoSinProperties();
      ctx._handlePostSwitch = () => ctx.jsonResponse({ data: { id: 'ani_1' } });
      const res = ctx.handlePost('animales', perfil('admin'), { postData: { contents: '{}' } });
      const data = cuerpo(res);
      assert.equal(data.status, 'success');
      assert.equal(data.data.id, 'ani_1');
      assert.equal(data.version_sync, 'pendiente');
      assert.match(data.aviso, /no se pudo avisar/i);
    });

    it('no añade el aviso si la acción ya devolvió error', () => {
      const ctx = entornoSinProperties();
      ctx._handlePostSwitch = () => ctx.jsonResponse({ status: 'error', error: 'sin permiso' });
      const res = ctx.handlePost('animales', perfil('admin'), { postData: { contents: '{}' } });
      const data = cuerpo(res);
      assert.equal(data.status, 'error');
      assert.equal(data.error, 'sin permiso');
      assert.equal(data.aviso, undefined);
    });

    it('devuelve la versión exacta que escribió el guardado', () => {
      const ctx = crearEntorno(CODE_GS);
      ctx._canWriteEndpoint = () => true;
      ctx._handlePostSwitch = () => ctx.jsonResponse({ data: { id: 'ani_1' } });
      const res = ctx.handlePost('animales', perfil('admin'), { postData: { contents: '{}' } });
      const data = cuerpo(res);
      assert.equal(data.status, 'success');
      assert.equal(data.sync_versions.animales, ctx._dataVersions().animales);
    });
  });
}
