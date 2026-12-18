/**
 * Voluntariado · reparación de fichas antiguas (Fase 4.3).
 *
 * Carga `apps-script/Voluntariado.gs` en un contexto aislado y simula la hoja
 * de respuestas del Form 1 y la hoja de Voluntarios. Comprueba que la
 * reparación simula por defecto, exige confirmación para escribir, solo
 * rellena campos vacíos de fichas ACTIVO y no toca fichas dadas de baja ni
 * datos escritos por el gestor.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const VOLUNTARIOS = path.join(RAIZ, 'apps-script', 'Voluntariado.gs');
const _volGs = fs.existsSync(VOLUNTARIOS) ? fs.readFileSync(VOLUNTARIOS, 'utf8') : '';
if (!_volGs.includes('repararFichasAntiguasVoluntarios')) {
  const { test } = require('node:test');
  test('reparación de fichas antiguas no disponible (omitido)', { skip: true }, () => {});
  return;
}

const CABECERAS_FORM1 = [
  'Marca temporal',
  'Dirección de correo electrónico',
  'Nombre',
  'Apellido(s)',
  'DNI',
  'Teléfono / Whatsapp',
  'Localidad / Municipio de residencia',
  'Domicilio',
  'Código postal',
  '¿En qué área o tipo de actividad te gustaría colaborar?',
  '¿Cuál es tu disponibilidad habitual?',
  'Tipo de disponibilidad',
  '¿Por qué te gustaría hacer voluntariado con nosotros o qué experiencia previa te gustaría aportar?',
  '¿Qué evento te interesa?',
  'Consentimiento de privacidad'
];

function filaForm1(datos) {
  return [
    datos.fecha || '2026-11-01 10:00:00',
    datos.email,
    datos.nombre || 'Nombre',
    datos.apellidos || 'Apellidos',
    datos.dni,
    datos.telefono || '600 123 123',
    datos.localidad || 'Donostia',
    datos.domicilio || 'Calle Mayor 1',
    datos.cp || '20001',
    datos.area || 'Paseos',
    datos.disponibilidad || 'Voluntariado habitual en la asociación',
    datos.tipoDisponibilidad || 'asociacion',
    datos.motivacion || 'Ayudar con los animales',
    datos.evento || 'Limpieza de río',
    datos.consentimiento || 'Sí'
  ];
}

function hojaForm1(filas) {
  const valores = [CABECERAS_FORM1].concat(filas);
  return {
    getLastRow: () => valores.length,
    getLastColumn: () => CABECERAS_FORM1.length,
    getRange: (fila, col, numFilas = 1, numCols = 1) => ({
      getValues: () => {
        const out = [];
        for (let r = 0; r < numFilas; r++) {
          const row = valores[fila - 1 + r] || [];
          const vals = [];
          for (let c = 0; c < numCols; c++) vals.push(row[col - 1 + c] === undefined ? '' : row[col - 1 + c]);
          out.push(vals);
        }
        return out;
      }
    })
  };
}

function entorno(filasForm1, filasVoluntarios) {
  const vol = filasVoluntarios.map((f) => Object.assign({}, f));
  const escrituras = [];
  const auditorias = [];
  const ctx = {
    CONFIG: {
      sheets: { voluntarios: { sheetId: 'SS_VOL', sheetName: 'Voluntarios' } },
      surveys: {
        'voluntariado-solicitud': { sheetId: 'SS_FORM', sheetName: 'Respuestas de formulario 1' }
      }
    },
    Logger: { log: () => {} },
    Session: { getScriptTimeZone: () => 'Europe/Madrid' },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      computeDigest: (alg, texto) => Array.from(Buffer.from(String(texto))).slice(0, 32),
      formatDate: () => '2026-12-16',
      getUuid: () => '00000000000000000000000000000000'
    },
    SpreadsheetApp: {
      openById: (id) => ({
        getSheetByName: (nombre) => {
          if (id === 'SS_FORM' && nombre === 'Respuestas de formulario 1') return hojaForm1(filasForm1);
          return null;
        },
        getSheets: () => []
      })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    readSheet: (cfg) => (cfg && cfg.sheetId === 'SS_VOL' ? vol : []),
    actualizar: (cfg, id, updates) => {
      const fila = vol.find((f) => String(f.id) === String(id));
      if (!fila) return { error: 'Ficha no encontrada' };
      escrituras.push({ id, updates: Object.assign({}, updates) });
      Object.assign(fila, updates);
      return { data: Object.assign({}, fila) };
    },
    registrarAuditoria: (accion, entidad, id, user, detalle) => {
      auditorias.push({ accion, entidad, id, detalle });
    }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(VOLUNTARIOS, 'utf8'), ctx, { filename: 'Voluntariado.gs' });
  // La prueba no necesita crear ni migrar cabeceras reales de la hoja.
  ctx._voluntariosAsegurarHoja_ = () => {};
  return { ctx, vol, escrituras, auditorias };
}

function fichaAntigua(extra) {
  return Object.assign({
    id: 'v-antiguo',
    nombre: 'Ana Antigua',
    email: 'ana@example.test',
    dni_nie: '12345678Z',
    estado: 'ACTIVO',
    token_alta: 'token-secreto',
    fecha_alta: '2026-10-01',
    fecha_solicitud: '',
    seccion_asignada: 'Perros',
    area_actividad: '',
    telefono: '',
    fecha_nacimiento: '',
    localidad: '',
    direccion_postal: '',
    codigo_postal: '',
    disponibilidad_horaria: '',
    disponibilidad_tipo: '',
    interes_evento_texto: '',
    descripcion_actividades: '',
    consentimiento_privacidad: '',
    form1_response_id: '',
    notas: 'Dato escrito por el gestor'
  }, extra || {});
}

describe('Voluntariado · reparación de fichas antiguas', () => {
  it('por defecto simula: informa de las fichas reparables sin escribir', () => {
    const { ctx, vol, escrituras } = entorno([
      filaForm1({ email: 'ana@example.test', dni: '12345678Z' }),
      filaForm1({ email: 'luis@example.test', dni: '00000000T', localidad: 'Donostia', area: 'Paseos' }),
      filaForm1({ email: 'baja@example.test', dni: '11111111H' }),
      filaForm1({ email: 'nadie@example.test', dni: '33333333P' })
    ], [
      fichaAntigua(),
      fichaAntigua({
        id: 'v-parcial', nombre: 'Luis Parcial', email: 'luis@example.test', dni_nie: '00000000T',
        localidad: 'Irun', area_actividad: 'Paseos propios'
      }),
      fichaAntigua({ id: 'v-baja', nombre: 'Baja Antigua', email: 'baja@example.test', dni_nie: '11111111H', estado: 'BAJA' })
    ]);
    const antes = JSON.stringify(vol);
    const res = ctx.repararFichasAntiguasVoluntarios();
    assert.equal(res.status, 'success');
    assert.equal(res.data.simulacion, true);
    assert.equal(res.data.filas, 4);
    assert.equal(res.data.reparables, 2);
    assert.equal(res.data.reparadas, 0);
    assert.equal(res.data.conflictivas, 0);
    assert.equal(res.data.errores, 0);
    assert.equal(escrituras.length, 0, 'la simulación no debe escribir');
    assert.equal(JSON.stringify(vol), antes);
    assert.deepEqual(JSON.parse(JSON.stringify(res.data.detalle.map((d) => d.id))), ['v-antiguo', 'v-parcial']);
    assert.equal(res.data.detalle[0].estado, 'reparable');
    assert.ok(res.data.detalle[0].campos.includes('direccion_postal'));
    assert.ok(res.data.detalle[0].campos.includes('form1_response_id'));
    // No se exponen valores personales en el detalle.
    assert.ok(!JSON.stringify(res.data).includes('Calle Mayor'));
    assert.ok(!JSON.stringify(res.data).includes('ana@example.test'));
  });

  it('aplicar exige confirmación y solo rellena huecos de fichas ACTIVO', () => {
    const { ctx, vol, escrituras, auditorias } = entorno([
      filaForm1({ email: 'ana@example.test', dni: '12345678Z' }),
      filaForm1({ email: 'luis@example.test', dni: '00000000T', localidad: 'Donostia', area: 'Paseos' }),
      filaForm1({ email: 'baja@example.test', dni: '11111111H' })
    ], [
      fichaAntigua(),
      fichaAntigua({
        id: 'v-parcial', nombre: 'Luis Parcial', email: 'luis@example.test', dni_nie: '00000000T',
        localidad: 'Irun', area_actividad: 'Paseos propios'
      }),
      fichaAntigua({ id: 'v-baja', nombre: 'Baja Antigua', email: 'baja@example.test', dni_nie: '11111111H', estado: 'BAJA' })
    ]);

    const sinConfirmar = ctx.repararFichasAntiguasVoluntarios({ aplicar: true });
    assert.equal(sinConfirmar.status, 'error');
    assert.match(sinConfirmar.error, /confirmar/i);
    assert.equal(escrituras.length, 0);

    const res = ctx.repararFichasAntiguasVoluntarios({ aplicar: true, confirmar: 'REPARAR' });
    assert.equal(res.status, 'success');
    assert.equal(res.data.simulacion, false);
    assert.equal(res.data.reparables, 2);
    assert.equal(res.data.reparadas, 2);
    assert.equal(escrituras.length, 2);
    assert.equal(vol.length, 3, 'no debe crear fichas');

    const ana = vol.find((f) => f.id === 'v-antiguo');
    assert.equal(ana.estado, 'ACTIVO');
    assert.equal(ana.email, 'ana@example.test');
    assert.equal(ana.dni_nie, '12345678Z');
    assert.equal(ana.token_alta, 'token-secreto');
    assert.equal(ana.notas, 'Dato escrito por el gestor');
    assert.equal(ana.telefono, '600 123 123');
    assert.equal(ana.direccion_postal, 'Calle Mayor 1');
    assert.equal(ana.codigo_postal, '20001');
    assert.equal(ana.localidad, 'Donostia');
    assert.equal(ana.disponibilidad_tipo, 'asociacion');
    assert.equal(ana.interes_evento_texto, 'Limpieza de río');
    assert.equal(ana.descripcion_actividades, 'Ayudar con los animales');
    assert.equal(ana.consentimiento_privacidad, 'Sí');
    assert.equal(ana.fecha_solicitud, '2026-11-01');
    assert.ok(ana.form1_response_id.startsWith('form1:'));
    assert.ok(ana.actualizado_en);

    const luis = vol.find((f) => f.id === 'v-parcial');
    assert.equal(luis.localidad, 'Irun', 'no debe pisar la localidad escrita por el gestor');
    assert.equal(luis.area_actividad, 'Paseos propios', 'no debe pisar el área escrita por el gestor');
    assert.equal(luis.direccion_postal, 'Calle Mayor 1');
    assert.equal(luis.codigo_postal, '20001');
    assert.ok(luis.form1_response_id.startsWith('form1:'));

    const baja = vol.find((f) => f.id === 'v-baja');
    assert.equal(baja.telefono, '');
    assert.equal(baja.form1_response_id, '');
    assert.ok(!escrituras.some((e) => e.id === 'v-baja'));

    assert.ok(auditorias.some((a) => a.accion === 'form1_reparar' && a.id === 'v-antiguo'));
    assert.ok(auditorias.some((a) => a.accion === 'reparar_fichas_antiguas'));

    // Segunda pasada: ya no hay nada que reparar y no vuelve a escribir.
    escrituras.length = 0;
    const repetida = ctx.repararFichasAntiguasVoluntarios({ aplicar: true, confirmar: 'REPARAR' });
    assert.equal(repetida.status, 'success');
    assert.equal(repetida.data.reparables, 0);
    assert.equal(repetida.data.reparadas, 0);
    assert.equal(escrituras.length, 0);
  });

  it('varias fichas ACTIVO con el mismo DNI se marcan como conflictivas y no se tocan', () => {
    const { ctx, escrituras } = entorno([
      filaForm1({ email: 'duplicada@example.test', dni: '22222222J' })
    ], [
      fichaAntigua({ id: 'v-dup1', nombre: 'Duplicada Uno', email: 'dup1@example.test', dni_nie: '22222222J' }),
      fichaAntigua({ id: 'v-dup2', nombre: 'Duplicada Dos', email: 'dup2@example.test', dni_nie: '22222222J' })
    ]);
    const res = ctx.repararFichasAntiguasVoluntarios({ aplicar: true, confirmar: 'REPARAR' });
    assert.equal(res.status, 'success');
    assert.equal(res.data.reparadas, 0);
    assert.equal(res.data.reparables, 0);
    assert.equal(res.data.conflictivas, 1);
    assert.equal(res.data.detalle[0].estado, 'conflictiva');
    assert.equal(escrituras.length, 0);
  });
});
