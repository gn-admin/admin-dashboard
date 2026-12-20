/**
 * Autorización por rol (D1): denegación por defecto y matriz de permisos.
 *
 * Se carga el `apps-script/Code.gs` real en un contexto aislado y se ejercitan
 * las funciones puras de autorización (`_role`, `_canReadEndpoint`,
 * `_canWriteEndpoint`, `_dataForUser`) y el perfil minimizado de `sin_acceso`.
 * La matriz de cada rol se comprueba además contra **todos** los endpoints del
 * despachador (se leen del `switch`), para que uno nuevo no se cuele abierto.
 * No sustituye a las pruebas en vivo: fija el contrato para que un cambio en
 * `Code.gs` no abra permisos por accidente.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
if (!require('node:fs').existsSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'))) {
  const { test } = require('node:test');
  test('backend .gs no disponible (omitido)', { skip: true }, () => {});
  return;
}

const RAIZ = path.join(__dirname, '..');
const CODE_GS = fs.readFileSync(path.join(RAIZ, 'apps-script', 'Code.gs'), 'utf8');
const SYNC_GS = fs.readFileSync(path.join(RAIZ, 'apps-script', 'SyncComun.gs'), 'utf8');

/** Endpoints del `switch` de una función del despachador. */
function endpointsDe(nombre) {
  const inicio = CODE_GS.indexOf('function ' + nombre + '(');
  assert.ok(inicio !== -1, 'no existe ' + nombre + ' en Code.gs');
  const resto = CODE_GS.slice(inicio + 1);
  const bloque = resto.slice(0, resto.indexOf('\nfunction '));
  return Array.from(new Set((bloque.match(/case '[^']+'/g) || []).map(s => s.slice(6, -1))));
}

const LEER = endpointsDe('handleGet');
const ESCRIBIR = endpointsDe('_handlePostSwitch');

function crearEntorno() {
  const ctx = {
    CONFIG: {
      ROLES: { ADMIN: 'admin', COORDINADOR: 'coordinador', VOLUNTARIO: 'voluntario', TESORERIA: 'tesoreria', CONSULTA: 'consulta' },
      ADMIN_EMAILS: [],
      sheets: {},
    },
    // DataFilter real depende de las hojas; para autorización basta con un
    // stub que devuelva lo que recibe (no es lo que se está probando aquí).
    filterDataByRole: (data) => data,
    Logger: { log: () => {} },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(texto) {
        return {
          texto,
          setMimeType() { return this; },
          getContent() { return this.texto; }
        };
      }
    },
  };
  vm.createContext(ctx);
  vm.runInContext(SYNC_GS + '\n' + CODE_GS, ctx);
  return ctx;
}

const perfil = (role) => ({ uid: 'uid-1', email: 'persona@example.test', name: 'Persona', role });

describe('D1: denegación por defecto', () => {
  it('sin usuario, `_role` cae en sin_acceso (nunca en consulta)', () => {
    const ctx = crearEntorno();
    assert.equal(ctx._role(null), 'sin_acceso');
    assert.equal(ctx._role(undefined), 'sin_acceso');
    assert.equal(ctx._role({}), 'sin_acceso');
  });

  it('normaliza el rol del usuario (mayúsculas y espacios)', () => {
    const ctx = crearEntorno();
    assert.equal(ctx._role({ role: '  Admin ' }), 'admin');
    assert.equal(ctx._role({ role: 'COORDINADOR' }), 'coordinador');
  });

  it('sin usuario no se devuelven datos', () => {
    const ctx = crearEntorno();
    assert.deepEqual([...ctx._dataForUser([{ id: 1 }], null)], []);
  });

  it('admin y superadmin reciben los datos sin filtrar', () => {
    const ctx = crearEntorno();
    assert.equal(ctx._dataForUser([{ id: 1 }], perfil('admin')).length, 1);
    assert.equal(ctx._dataForUser([{ id: 1 }], perfil('superadmin')).length, 1);
  });
});

describe('D1: rol sin_acceso', () => {
  const ctx = crearEntorno();
  const user = perfil('sin_acceso');

  it('de todos los endpoints de lectura solo puede leer su perfil', () => {
    // `inicio` devuelve el perfil propio (minimizado) y deniega todas las listas.
    assert.deepEqual(LEER.filter((ep) => ctx._canReadEndpoint(ep, user)), ['user-profile', 'inicio']);
  });

  it('no puede escribir en ningún endpoint', () => {
    ESCRIBIR.forEach((ep) => assert.equal(ctx._canWriteEndpoint(ep, user), false, ep));
  });

  it('el perfil se minimiza a role + email (sin uid ni nombre)', () => {
    const res = ctx.handleGet('user-profile', user, {});
    const body = JSON.parse(res.getContent());
    assert.equal(body.status, 'success');
    assert.equal(body.role, 'sin_acceso');
    assert.equal(body.email, user.email);
    assert.deepEqual(Object.keys(body).sort(), ['email', 'role', 'status']);
  });

  it('el perfil normal sí incluye uid, nombre y rol', () => {
    const res = ctx.handleGet('user-profile', perfil('voluntario'), {});
    const body = JSON.parse(res.getContent());
    assert.equal(body.uid, 'uid-1');
    assert.equal(body.name, 'Persona');
    assert.equal(body.role, 'voluntario');
  });
});

describe('matriz de lectura/escritura por rol', () => {
  const ctx = crearEntorno();
  const puedeLeer = (role, ep) => ctx._canReadEndpoint(ep, perfil(role));
  const puedeEscribir = (role, ep) => ctx._canWriteEndpoint(ep, perfil(role));

  it('consulta lee pero no escribe', () => {
    assert.equal(puedeLeer('consulta', 'animales'), true);
    assert.equal(puedeLeer('consulta', 'web-resumen'), false);
    assert.equal(puedeEscribir('consulta', 'animales'), false);
    assert.equal(puedeEscribir('consulta', 'actividad'), false);
  });

  it('coordinador lee todo y publica contenido web, sin acciones solo-admin', () => {
    for (const ep of ['animales', 'familias', 'adopciones', 'blacklist', 'gastos', 'actividad', 'web-resumen']) {
      assert.equal(puedeLeer('coordinador', ep), true, ep);
    }
    assert.equal(puedeEscribir('coordinador', 'update-animal'), true);
    assert.equal(puedeEscribir('coordinador', 'web-crear-evento'), true);
    assert.equal(puedeEscribir('coordinador', 'delete-socio'), false);
    assert.equal(puedeEscribir('coordinador', 'blacklist'), false);
  });

  it('voluntario lee encuestas, animales, adopciones, acogidas y web de animales; gestiona sin borrar', () => {
    for (const ep of ['animales', 'familias', 'grupos', 'adopciones', 'candidaturas', 'seguimientos', 'historial-fases-adopcion', 'acogidas', 'documentos', 'surveys', 'responses', 'encuestas-datos', 'estados', 'notas', 'web-animales', 'web-animales-preview', 'web-slug-check', 'web-resumen']) {
      assert.equal(puedeLeer('voluntario', ep), true, ep);
    }
    for (const ep of ['blacklist', 'contratos', 'donaciones', 'gastos', 'inventario', 'apadrinamientos', 'actividad', 'recordatorios', 'web-grupos', 'web-grupos-preview', 'web-eventos', 'web-eventos-preview']) {
      assert.equal(puedeLeer('voluntario', ep), false, ep);
    }
    for (const ep of ['notas', 'estados', 'animales', 'update-animal', 'upload-foto-animal', 'grupos', 'update-grupo', 'documentos', 'upload-documento', 'update-documento', 'delete-documento', 'cartel-marco', 'cartel-adopcion', 'adopciones', 'update-adopcion', 'candidaturas', 'update-candidatura', 'seguimientos', 'update-seguimiento', 'historial-fases-adopcion', 'update-historial-fase-adopcion', 'web-animales', 'web-animales-estado', 'web-media-leer', 'web-media-subir', 'web-media-eliminar', 'web-generar-descripcion']) {
      assert.equal(puedeEscribir('voluntario', ep), true, ep);
    }
    for (const ep of ['delete-animal', 'delete-adopcion', 'delete-seguimiento', 'delete-familia', 'delete-acogida', 'delete-grupo', 'send-contrato-email', 'contrato-pdf-preview', 'contratos', 'update-contrato', 'upload-contrato-pdf', 'contrato-firma-iniciar', 'web-grupos', 'web-grupos-estado', 'web-eventos', 'web-eventos-estado', 'web-deploy', 'web-deploy-acogida', 'web-deploy-estado', 'web-deploy-cuerpo', 'acogidas', 'update-acogida', 'socios', 'update-socio', 'voluntarios', 'update-voluntario', 'blacklist']) {
      assert.equal(puedeEscribir('voluntario', ep), false, ep);
    }
  });

  it('tesoreria se limita a finanzas, inventario y actividad', () => {
    for (const ep of ['donaciones', 'gastos', 'apadrinamientos', 'inventario', 'actividad', 'animales', 'adopciones', 'socios']) {
      assert.equal(puedeLeer('tesoreria', ep), true, ep);
    }
    for (const ep of ['familias', 'candidaturas', 'acogidas', 'contratos', 'blacklist', 'web-resumen']) {
      assert.equal(puedeLeer('tesoreria', ep), false, ep);
    }
    assert.equal(puedeEscribir('tesoreria', 'donaciones'), true);
    assert.equal(puedeEscribir('tesoreria', 'delete-gasto'), true);
    assert.equal(puedeEscribir('tesoreria', 'animales'), false);
    assert.equal(puedeEscribir('tesoreria', 'web-crear-evento'), false);
  });

  it('un rol desconocido no lee ni escribe en ningún endpoint', () => {
    LEER.forEach((ep) => assert.equal(puedeLeer('gestor', ep), false, ep));
    ESCRIBIR.forEach((ep) => assert.equal(puedeEscribir('gestor', ep), false, ep));
  });
});

// Lo mismo, pero pasando por el despachador: un endpoint nuevo que se cuele sin
// permiso aparece aquí sin que haya que acordarse de añadirlo a ninguna lista.
describe('puerta cerrada en todos los endpoints del despachador', () => {
  const ctx = crearEntorno();
  const cuerpo = (res) => JSON.parse(res.getContent());

  it('el despachador se lee completo', () => {
    assert.ok(LEER.length >= 25, 'solo ' + LEER.length + ' endpoints de lectura');
    assert.ok(ESCRIBIR.length >= 25, 'solo ' + ESCRIBIR.length + ' de escritura');
  });

  it('sin acceso, la única lectura que responde es su perfil', () => {
    const permitidos = LEER.filter((ep) => cuerpo(ctx.handleGet(ep, perfil('sin_acceso'), { parameter: {} })).status === 'success');
    assert.deepEqual(permitidos, ['user-profile', 'inicio']);
  });

  it('sin acceso y consulta no ejecutan ningún POST', () => {
    for (const role of ['sin_acceso', 'consulta']) {
      for (const ep of ESCRIBIR) {
        assert.equal(ctx._canWriteEndpoint(ep, perfil(role)), false, role + ' escribe ' + ep);
        const res = cuerpo(ctx.handlePost(ep, perfil(role), { postData: { contents: '{}' } }));
        assert.match(String(res.error), /No autorizado/, role + ' ejecutó ' + ep);
      }
    }
  });

  it('administración y superadmin llegan a todo lo despachado', () => {
    for (const role of ['admin', 'superadmin']) {
      LEER.forEach((ep) => assert.equal(ctx._canReadEndpoint(ep, perfil(role)), true, role + ' GET ' + ep));
      ESCRIBIR.forEach((ep) => assert.equal(ctx._canWriteEndpoint(ep, perfil(role)), true, role + ' POST ' + ep));
    }
  });

  it('lo que coordinación no escribe no lo escribe ningún rol menor', () => {
    const soloAdmin = ESCRIBIR.filter((ep) => !ctx._canWriteEndpoint(ep, perfil('coordinador')));
    // El correo y el PDF del contrato son las dos puertas que no se abren.
    assert.ok(soloAdmin.includes('send-contrato-email'), 'send-contrato-email debería ser solo-admin');
    assert.ok(soloAdmin.includes('contrato-pdf-preview'), 'contrato-pdf-preview debería ser solo-admin');
    for (const role of ['voluntario', 'tesoreria', 'consulta', 'sin_acceso', 'gestor']) {
      soloAdmin.forEach((ep) => assert.equal(ctx._canWriteEndpoint(ep, perfil(role)), false, role + ' → ' + ep));
    }
  });

  it('el gestor web se limita a coordinación y a la ficha de animal para voluntariado', () => {
    const webLeer = LEER.filter((ep) => ep.indexOf('web-') === 0);
    const webEscribir = ESCRIBIR.filter((ep) => ep.indexOf('web-') === 0);
    assert.ok(webLeer.length && webEscribir.length, 'no hay endpoints web- en el despachador');
    const lecturaVol = { 'web-animales': 1, 'web-animales-preview': 1, 'web-slug-check': 1, 'web-resumen': 1 };
    const escrituraVol = {
      'web-animales': 1, 'web-animales-estado': 1, 'web-media-leer': 1,
      'web-media-subir': 1, 'web-media-eliminar': 1, 'web-generar-descripcion': 1,
      'web-generar-descripcion-recuerdo': 1
    };
    for (const role of ['tesoreria', 'consulta']) {
      webLeer.forEach((ep) => assert.equal(ctx._canReadEndpoint(ep, perfil(role)), false, role + ' lee ' + ep));
      webEscribir.forEach((ep) => assert.equal(ctx._canWriteEndpoint(ep, perfil(role)), false, role + ' escribe ' + ep));
    }
    webLeer.forEach((ep) => assert.equal(ctx._canReadEndpoint(ep, perfil('voluntario')), !!lecturaVol[ep], 'voluntario lee ' + ep));
    webEscribir.forEach((ep) => assert.equal(ctx._canWriteEndpoint(ep, perfil('voluntario')), !!escrituraVol[ep], 'voluntario escribe ' + ep));
    webEscribir.forEach((ep) => assert.equal(ctx._canWriteEndpoint(ep, perfil('coordinador')), true, ep));
  });
});

describe('notas de voluntariado: solo animales, adopciones, acogidas y encuestas', () => {
  function crearEntornoNotas() {
    const ctx = crearEntorno();
    const filas = [
      { response_id: 'a1', survey_id: 'animal', nota: 'Nota animal' },
      { response_id: 'd1', survey_id: 'adopcion', nota: 'Nota adopción' },
      { response_id: 'c1', survey_id: 'acogida', nota: 'Nota acogida' },
      { response_id: 'p1', survey_id: 'pre-adopcion-perros', nota: 'Nota encuesta' },
      { response_id: 's1', survey_id: 'socios', nota: 'Nota socio' },
      { response_id: 'v1', survey_id: 'voluntariado-solicitud', nota: 'Nota voluntariado' }
    ];
    const hoja = {
      getDataRange: () => ({
        getValues: () => [
          ['response_id', 'survey_id', 'nota', 'fecha'],
          ...filas.map(f => [f.response_id, f.survey_id, f.nota, ''])
        ]
      }),
      getLastRow: () => filas.length + 1,
      appendRow: (row) => filas.push({ response_id: row[0], survey_id: row[1], nota: row[2] }),
      getRange: (fila) => ({ setValue: (v) => { const actual = filas[fila - 2]; if (actual) actual.nota = v; } })
    };
    ctx.CONFIG.sheets.notas = { sheetId: 'SHEET_NOTAS', sheetName: 'Notas' };
    ctx.readSheet = () => filas.map(f => ({ ...f }));
    ctx.getSheet = () => hoja;
    ctx.jsonResponse = (obj, code) => Object.assign({ _code: code || 200 }, obj);
    return ctx;
  }

  const post = (ctx, role, body) => ctx.handlePost('notas', perfil(role), {
    postData: { contents: JSON.stringify(body) }
  });

  it('voluntariado solo lee los cuatro tipos permitidos', () => {
    const res = crearEntornoNotas().handleGetNotas(perfil('voluntario'));
    assert.deepEqual(Object.keys(res.data).sort(), [
      'acogida::c1',
      'adopcion::d1',
      'animal::a1',
      'pre-adopcion-perros::p1'
    ]);
  });

  it('administración sigue leyendo todas las notas', () => {
    const res = crearEntornoNotas().handleGetNotas(perfil('admin'));
    assert.equal(Object.keys(res.data).length, 6);
    assert.ok(res.data['socios::s1']);
  });

  it('voluntariado escribe en animal y no en tipos prohibidos', () => {
    const ctx = crearEntornoNotas();
    assert.equal(post(ctx, 'voluntario', { response_id: 'a2', survey_id: 'animal', nota: 'Nueva' }).success, true);
    for (const tipo of ['socios', 'voluntariado-solicitud', 'donaciones']) {
      assert.match(post(ctx, 'voluntario', { response_id: 'x1', survey_id: tipo, nota: 'No' }).error, /No autorizado/);
    }
  });
});
