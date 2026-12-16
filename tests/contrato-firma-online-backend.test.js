/**
 * Firma online del contrato en el backend.
 *
 * Usa un contrato inventado y comprueba que `contrato-firma-guardar` exige
 * la aceptación de términos, exige la firma del tutor si el contrato lo tiene
 * configurado y guarda ambas firmas. No envía correos reales.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const CODE = path.join(RAIZ, 'apps-script', 'Code.gs');
if (!fs.existsSync(CODE)) {
  const { test } = require('node:test');
  test('backend .gs no disponible (omitido)', { skip: true }, () => {});
  return;
}
const CODE_GS = fs.readFileSync(CODE, 'utf8');
const SYNC_GS = fs.readFileSync(path.join(RAIZ, 'apps-script', 'SyncComun.gs'), 'utf8');

function crearHoja(nombre, filas) {
  const hoja = {
    nombre,
    filas: filas.map(f => f.slice()),
    getName: () => nombre,
    getLastRow: () => hoja.filas.length,
    getDataRange: () => ({ getValues: () => hoja.filas.map(f => f.slice()) }),
    appendRow: (fila) => { hoja.filas.push(fila.slice()); },
    deleteRow: (n) => { hoja.filas.splice(n - 1, 1); },
    getRange(filaIni, colIni, numFilas, numCols) {
      return {
        setValues(vals) {
          for (let i = 0; i < numFilas; i += 1) {
            const r = filaIni - 1 + i;
            while (hoja.filas.length <= r) hoja.filas.push([]);
            for (let j = 0; j < numCols; j += 1) hoja.filas[r][colIni - 1 + j] = vals[i][j];
          }
        },
        setValue(valor) {
          const r = filaIni - 1;
          while (hoja.filas.length <= r) hoja.filas.push([]);
          hoja.filas[r][colIni - 1] = valor;
        }
      };
    }
  };
  return hoja;
}

function crearEntorno(conTutor) {
  const cabecera = [
    'id', 'adopcion_id', 'animal', 'fecha', 'f1_nombre', 'f1_dni', 'f1_email',
    'f2_nombre', 'firma_token', 'firma_estado', 'firma_expira', 'firma_intentos',
    'terminos_aceptados', 'f1_firma', 'f2_firma', 'estado', 'pdf_file_id', 'pdf_url'
  ];
  const fila = [
    'ctr_inventado', 'adp_inventada', 'Félix Inventado', '2026-12-15',
    'Ana Inventada', '00000000T', 'inventada@example.invalid',
    conTutor ? 'Tutora Inventada' : '',
    'tok_inventado', 'verificado', new Date(Date.now() + 86400000).toISOString(), 0,
    false, '', '', 'pendiente_firma', '', ''
  ];
  const contratos = crearHoja('Contratos', [cabecera, fila]);
  const adopciones = crearHoja('Adopciones', [['id', 'estado_firma'], ['adp_inventada', 'pendiente']]);
  const docs = {
    CONTRATOS: { getSheetByName: n => (n === 'Contratos' ? contratos : null), getSheets: () => [contratos] },
    ADOPCIONES: { getSheetByName: n => (n === 'Adopciones' ? adopciones : null), getSheets: () => [adopciones] }
  };
  const ctx = {
    CONFIG: {
      sheets: {
        contratos: { sheetId: 'CONTRATOS', sheetName: 'Contratos' },
        adopciones: { sheetId: 'ADOPCIONES', sheetName: 'Adopciones' }
      },
      MAX_UPLOAD_BYTES: 5 * 1024 * 1024,
      CONTRATO_FROM_EMAIL: ''
    },
    SpreadsheetApp: { openById: id => docs[id] || null },
    Logger: { log: () => {} },
    Utilities: {
      getUuid: () => 'uuid-test',
      formatDate: () => '2026-12-15',
      base64Decode: (s) => Array.from(Buffer.from(String(s || ''), 'base64')),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name })
    },
    Session: { getScriptTimeZone: () => 'Europe/Madrid' },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(texto) {
        return { texto, setMimeType() { return this; }, getContent() { return this.texto; } };
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(SYNC_GS + '\n' + CODE_GS, ctx);
  ctx.verificarRecaptchaContrato = () => ({ ok: true });
  ctx._guardarPdfContratoPrivado_ = () => ({ fileId: 'PDF_INVENTADO', webViewLink: 'https://drive.example/PDF_INVENTADO' });
  ctx._pdfContratoFirmado_ = () => ({});
  ctx._enviarCorreo_ = () => ({ modo_pruebas: true });
  return { ctx, contratos, adopciones };
}

function guardar(ctx, body) {
  const res = ctx.handleContratoFirmaGuardar({ postData: { contents: JSON.stringify(body) } });
  return JSON.parse(res.getContent());
}

const FIRMA = 'data:image/png;base64,iVBORw0KGgo=';

describe('contrato-firma-guardar · tutor y aceptación', () => {
  it('exige aceptar la hoja de estipulaciones', () => {
    const { ctx } = crearEntorno(true);
    const res = guardar(ctx, { token: 'tok_inventado', firma: FIRMA, contrato_html: '<p>contrato</p>' });
    assert.equal(res.status, 'error');
    assert.match(res.error, /aceptar la hoja de estipulaciones/);
  });

  it('si hay tutor configurado, exige su firma', () => {
    const { ctx } = crearEntorno(true);
    const res = guardar(ctx, {
      token: 'tok_inventado', firma: FIRMA, terminos_aceptados: true,
      contrato_html: '<p>contrato</p>'
    });
    assert.equal(res.status, 'error');
    assert.match(res.error, /firma del tutor/);
  });

  it('guarda la firma del tutor y la aceptación sin enviar correos', () => {
    const { ctx, contratos } = crearEntorno(true);
    let correos = 0;
    ctx._enviarCorreo_ = () => { correos += 1; return { modo_pruebas: true }; };
    const res = guardar(ctx, {
      token: 'tok_inventado', firma: FIRMA, f2_firma: FIRMA, terminos_aceptados: true,
      contrato_html: '<p>contrato</p>'
    });
    assert.equal(res.status, 'success');
    const cab = contratos.filas[0];
    const fila = contratos.filas[1];
    const val = (k) => fila[cab.indexOf(k)];
    assert.equal(val('firma_estado'), 'firmado');
    assert.equal(val('f1_firma'), FIRMA);
    assert.equal(val('f2_firma'), FIRMA);
    assert.equal(val('terminos_aceptados'), true);
    assert.equal(correos, 1, 'El correo de confirmación usa el simulador, no un envío real');
  });

  it('sin tutor configurado no exige f2_firma', () => {
    const { ctx } = crearEntorno(false);
    const res = guardar(ctx, {
      token: 'tok_inventado', firma: FIRMA, terminos_aceptados: true,
      contrato_html: '<p>contrato</p>'
    });
    assert.equal(res.status, 'success');
  });

  it('en la subida manual con tutor, la firma va dentro del PDF', () => {
    const { ctx } = crearEntorno(true);
    const pdf = Buffer.from('%PDF-1.4 inventado').toString('base64');
    const res = guardar(ctx, {
      token: 'tok_inventado', archivo_base64: pdf, mime_type: 'application/pdf',
      nombre_archivo: 'contrato-inventado.pdf', terminos_aceptados: true
    });
    assert.equal(res.status, 'success');
  });

  it('avisa al equipo del contrato firmado con animal y caso', { skip: true }, () => {
    const { ctx } = crearEntorno(false);
    const avisos = [];
    ctx.enviarPushContratoEstado = (contrato, estado) => avisos.push({ contrato, estado });
    const res = guardar(ctx, {
      token: 'tok_inventado', firma: FIRMA, terminos_aceptados: true,
      contrato_html: '<p>contrato</p>'
    });
    assert.equal(res.status, 'success');
    assert.equal(avisos.length, 1);
    assert.equal(avisos[0].estado, 'firmado');
    assert.equal(avisos[0].contrato.animal, 'Félix Inventado');
    assert.equal(avisos[0].contrato.adopcion_id, 'adp_inventada');
    assert.equal(avisos[0].contrato.id, 'ctr_inventado');
  });

  it('no avisa si la firma no se guarda', () => {
    const { ctx } = crearEntorno(false);
    const avisos = [];
    ctx.enviarPushContratoEstado = (contrato, estado) => avisos.push({ contrato, estado });
    const res = guardar(ctx, { token: 'tok_inventado', firma: FIRMA, terminos_aceptados: false });
    assert.equal(res.status, 'error');
    assert.equal(avisos.length, 0);
  });
});
