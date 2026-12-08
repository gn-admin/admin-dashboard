/**
 * `sync` y las versiones por dominio: contrato del polling entre usuarios.
 * Carga el Code.gs real con stubs de Properties y comprueba que:
 * - la global sigue siendo la puerta barata,
 * - el mapa solo viaja al sembrar o cuando hay cambios,
 * - cada endpoint mueve solo sus dominios,
 * - un endpoint desconocido mueve todos (fail-safe),
 * - todo POST de `_handlePostSwitch` está mapeado o excluido.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RUTA_REAL = path.join(__dirname, '..', 'apps-script', 'Code.gs');
const RUTA_FIXTURE = path.join(__dirname, 'fixtures', 'sync-code.gs');
// En CI no existe Code.gs (no se versiona): se usa el fixture saneado. En
// local se prueba el Code.gs real y se comprueba que el fixture no se ha
// quedado atrás. `SYNC_CODE_FIXTURE=1` fuerza el mismo camino que CI.
const HAY_REAL = process.env.SYNC_CODE_FIXTURE !== '1' && fs.existsSync(RUTA_REAL);
const CODE_GS = fs.readFileSync(HAY_REAL ? RUTA_REAL : RUTA_FIXTURE, 'utf8');
const FIXTURE_GS = HAY_REAL ? fs.readFileSync(RUTA_FIXTURE, 'utf8') : null;
const perfil = (role) => ({ uid: 'uid-1', email: 'persona@example.test', name: 'Persona', role });

function crearEntorno(codigo = CODE_GS) {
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
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(texto) {
        return { texto, setMimeType() { return this; }, getContent() { return this.texto; } };
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(codigo, ctx);
  return ctx;
}

const cuerpo = (res) => JSON.parse(res.getContent());

// Endpoints POST declarados en el despachador, para la prueba de cobertura.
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
const POST_CASES = HAY_REAL ? casosPost(CODE_GS) : [];

describe('sync: versión global y mapa por dominio', () => {
  it('sin since siembra la versión y el mapa sin pedir recarga', () => {
    const ctx = crearEntorno();
    ctx.PropertiesService.getScriptProperties().setProperty('otro_secreto', 'no-debe-salir');
    const res = cuerpo(ctx.handleGet('sync', perfil('admin'), { parameter: {} }));
    assert.equal(res.status, 'success');
    assert.equal(res.unchanged, true);
    assert.ok(res.version);
    assert.ok(res.versions);
    assert.equal(Object.keys(res.versions).sort().join('|'), ctx.DATA_DOMINIOS.slice().sort().join('|'));
    assert.equal(res.versions.animales, '');
    assert.equal(res.versions.otro_secreto, undefined);
  });

  it('con la misma versión responde unchanged sin leer el mapa', () => {
    const ctx = crearEntorno();
    const primera = cuerpo(ctx.handleGet('sync', perfil('admin'), { parameter: {} }));
    const igual = cuerpo(ctx.handleGet('sync', perfil('admin'), { parameter: { since: primera.version } }));
    assert.equal(igual.unchanged, true);
    assert.equal(igual.version, primera.version);
    assert.equal(igual.versions, undefined);
  });

  it('con otra versión devuelve el mapa y solo cambia el dominio tocado', () => {
    const ctx = crearEntorno();
    const primera = cuerpo(ctx.handleGet('sync', perfil('admin'), { parameter: {} }));
    ctx._bumpVersionesSiCorresponde('animales');
    const cambiada = cuerpo(ctx.handleGet('sync', perfil('admin'), { parameter: { since: primera.version } }));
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

  it('todo POST del despachador está mapeado o excluido', () => {
    const ctx = crearEntorno();
    const casos = Array.from(Array.isArray(ctx.DATA_POST_CASES) ? ctx.DATA_POST_CASES : POST_CASES);
    const faltan = casos.filter(ep =>
      !ctx.DATA_ENDPOINTS_EXCLUIDOS[ep] &&
      !ctx.DATA_DOMINIOS_POR_ENDPOINT[ep] &&
      !/^web-/.test(ep) &&
      !/^voluntario/.test(ep)
    );
    assert.equal(faltan.length, 0, faltan.join(','));

    // En local se comprueba además que el fixture de CI no se ha quedado
    // atrás. Los arrays/objetos vienen de otro realm (`vm`): se normalizan
    // antes de compararlos para que `deepStrictEqual` no mire el prototipo.
    if (HAY_REAL) {
      const real = crearEntorno(CODE_GS);
      const fixture = crearEntorno(FIXTURE_GS);
      const plano = (x) => JSON.parse(JSON.stringify(x));
      assert.deepEqual(plano(fixture.DATA_DOMINIOS).sort(), plano(real.DATA_DOMINIOS).sort());
      assert.deepEqual(plano(fixture.DATA_ENDPOINTS_EXCLUIDOS), plano(real.DATA_ENDPOINTS_EXCLUIDOS));
      assert.deepEqual(plano(fixture.DATA_DOMINIOS_POR_ENDPOINT), plano(real.DATA_DOMINIOS_POR_ENDPOINT));
      assert.deepEqual(plano(fixture.DATA_POST_CASES).sort(), plano(casosPost(CODE_GS)).sort());
    }
  });
});
