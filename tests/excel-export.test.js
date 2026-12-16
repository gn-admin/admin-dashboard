/**
 * Exportación a Excel (.xlsx real) del panel: generador ZIP/XML sin dependencias
 * y exportaciones de animales, adopciones, acogidas, familias, voluntariado,
 * encuestas, históricos y actividad.
 */
const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const ExcelExport = require('../src/js/excel-export.js');
const Dashboard = require('../src/js/dashboard.js');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

function leerZip(bytes) {
  assert.ok(bytes instanceof Uint8Array, 'debe devolver bytes');
  assert.equal(bytes[0], 0x50, 'firma ZIP P');
  assert.equal(bytes[1], 0x4b, 'firma ZIP K');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const archivos = {};
  let pos = 0;
  while (pos + 30 <= bytes.length && dv.getUint32(pos, true) === 0x04034b50) {
    const metodo = dv.getUint16(pos + 8, true);
    const tam = dv.getUint32(pos + 18, true);
    const nombreLen = dv.getUint16(pos + 26, true);
    const extraLen = dv.getUint16(pos + 28, true);
    const nombre = new TextDecoder().decode(bytes.slice(pos + 30, pos + 30 + nombreLen));
    const inicio = pos + 30 + nombreLen + extraLen;
    archivos[nombre] = {
      metodo,
      datos: new TextDecoder().decode(bytes.slice(inicio, inicio + tam))
    };
    pos = inicio + tam;
  }
  return archivos;
}

describe('ExcelExport · paquete .xlsx', () => {
  it('genera un ZIP válido con las partes XML necesarias', () => {
    const bytes = ExcelExport.crearLibro([{ nombre: 'Animales', cabeceras: ['ID', 'Nombre'], filas: [['a1', 'Nico']] }]);
    const zip = leerZip(bytes);
    for (const parte of [
      '[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels',
      'xl/styles.xml', 'xl/worksheets/sheet1.xml'
    ]) {
      assert.ok(zip[parte], 'falta ' + parte);
      assert.equal(zip[parte].metodo, 0, 'se guarda sin compresión');
    }
    assert.match(zip['xl/workbook.xml'].datos, /<sheet name="Animales" sheetId="1" r:id="rId1"\/>/);
    const hoja = zip['xl/worksheets/sheet1.xml'].datos;
    assert.match(hoja, /<t xml:space="preserve">ID<\/t>/);
    assert.match(hoja, /<t xml:space="preserve">Nico<\/t>/);
  });

  it('escapa XML, conserva números como números y permite varias hojas', () => {
    const bytes = ExcelExport.crearLibro([
      { nombre: 'Datos', cabeceras: ['Texto', 'Número'], filas: [['<a & "b"> \'c\'', 42], ['', 0]] },
      { nombre: 'Otra' + '/:hoja*?[]', filas: [['x']] }
    ]);
    const zip = leerZip(bytes);
    const hoja = zip['xl/worksheets/sheet1.xml'].datos;
    assert.match(hoja, /&lt;a &amp; &quot;b&quot;&gt; &apos;c&apos;/);
    assert.match(hoja, /<c r="B2"><v>42<\/v><\/c>/);
    assert.match(hoja, /<c r="B3"><v>0<\/v><\/c>/);
    assert.ok(!/[\[\]\*\?:\/]/.test((zip['xl/workbook.xml'].datos.match(/<sheet name="([^"]*)"/g) || []).join('')), 'nombre de hoja sin caracteres prohibidos');
    assert.ok(zip['xl/worksheets/sheet2.xml'], 'la segunda hoja existe');
  });

  it('hojaDesdeRegistros incluye todas las claves, primero las pedidas y luego las extra', () => {
    const hoja = ExcelExport.hojaDesdeRegistros('Test', [
      { id: '1', nombre: 'Ana', campo_raro: 'extra', activo: true },
      { id: '2', nombre: 'Luis', otro_mas: 7 }
    ], { orden: ['nombre', 'id'], etiquetas: { nombre: 'Nombre completo', id: 'ID' }, excluir: ['oculto'] });
    assert.deepEqual(hoja.cabeceras, ['Nombre completo', 'ID', 'campo_raro', 'activo', 'otro_mas']);
    assert.deepEqual(hoja.filas[0], ['Ana', '1', 'extra', 'Sí', '']);
    assert.deepEqual(hoja.filas[1], ['Luis', '2', '', '', 7]);
  });
});

describe('Dashboard · exportaciones a Excel', () => {
  const prev = {};

  function capturar() {
    prev.descargar = Dashboard._descargarExcel;
    prev.snack = Dashboard.showSnackbar;
    const out = {};
    Dashboard._descargarExcel = (base, hojas, mensaje) => { out.base = base; out.hojas = hojas; out.mensaje = mensaje; };
    Dashboard.showSnackbar = () => {};
    return out;
  }

  afterEach(() => {
    if (prev.descargar) Dashboard._descargarExcel = prev.descargar;
    if (prev.snack) Dashboard.showSnackbar = prev.snack;
    prev.descargar = null;
    prev.snack = null;
  });

  it('animales incluye columnas conocidas y campos extra, y produce un xlsx legible', () => {
    const out = capturar();
    Dashboard.animales = [{ id: 'a1', nombre: 'Nico', especie: 'Perro', raza: 'Mestizo', campo_nuevo: 'dato' }];
    Dashboard.exportAnimalesExcel();
    assert.equal(out.base, 'animales');
    assert.equal(out.hojas.length, 1);
    assert.equal(out.hojas[0].nombre, 'Animales');
    assert.ok(out.hojas[0].cabeceras.includes('ID'));
    assert.ok(out.hojas[0].cabeceras.includes('Especie'));
    assert.ok(out.hojas[0].cabeceras.includes('campo_nuevo'), 'no se pierde información nueva');
    const zip = leerZip(ExcelExport.crearLibro(out.hojas));
    assert.match(zip['xl/worksheets/sheet1.xml'].datos, /Nico/);
    assert.match(zip['xl/worksheets/sheet1.xml'].datos, /dato/);
    assert.match(out.mensaje, /Excel descargado \(1 animales\)/);
  });

  it('adopciones separa activos, históricos y anulados', () => {
    const out = capturar();
    prev.cerrada = Dashboard._adopcionCerrada;
    Dashboard._adopcionCerrada = p => !!p.desenlace;
    Dashboard.adopciones = [
      { id: 'd1', animal: 'Nico', adoptante: 'Ana', fase: 'Prueba' },
      { id: 'd2', animal: 'Luna', adoptante: 'Luis', desenlace: 'finalizada' },
      { id: 'd3', animal: 'Max', adoptante: 'Eva', desenlace: 'anulado' }
    ];
    try {
      Dashboard.exportAdopcionesExcel('activos');
      assert.deepEqual(out.hojas[0].filas.map(f => f[0]), ['d1']);
      Dashboard.exportAdopcionesExcel('historicos');
      assert.deepEqual(out.hojas[0].filas.map(f => f[0]), ['d2']);
      Dashboard.exportAdopcionesExcel('anulados');
      assert.deepEqual(out.hojas[0].filas.map(f => f[0]), ['d3']);
    } finally {
      Dashboard._adopcionCerrada = prev.cerrada;
    }
  });

  it('acogidas y familias generan su Excel', () => {
    const out = capturar();
    prev.cerrada = Dashboard._acogidaCerrada;
    prev.anulada = Dashboard._acogidaAnulada;
    Dashboard._acogidaCerrada = c => !!c.cierre;
    Dashboard._acogidaAnulada = c => !!c.anulada;
    Dashboard.acogidas = [
      { id: 'c1', animal: 'Nico', familia: 'Casa Ana', fase: 'en_casa' },
      { id: 'c2', animal: 'Luna', familia: 'Casa Luis', cierre: true, anulada: true }
    ];
    Dashboard.familias = [{ id: 'f1', nombre: 'Casa Ana', email: 'ana@example.org', capacidad: 2 }];
    try {
      Dashboard.exportAcogidasExcel('activas');
      assert.equal(out.base, 'acogidas_activas');
      assert.deepEqual(out.hojas[0].filas.map(f => f[0]), ['c1']);
      Dashboard.exportAcogidasExcel('anuladas');
      assert.deepEqual(out.hojas[0].filas.map(f => f[0]), ['c2']);
      Dashboard.exportFamiliasExcel();
      assert.equal(out.base, 'familias_acogida');
      assert.deepEqual(out.hojas[0].filas[0].slice(0, 2), ['f1', 'Casa Ana']);
    } finally {
      Dashboard._acogidaCerrada = prev.cerrada;
      Dashboard._acogidaAnulada = prev.anulada;
    }
  });

  it('voluntariado y encuestas exportan filas con estado y respuestas', () => {
    const out = capturar();
    prev.grupos = Dashboard._voluntariosGrupos;
    prev.blacklist = Dashboard.checkBlacklist;
    Dashboard._voluntariosGrupos = () => ({ activos: { estados: ['ACTIVO'] } });
    Dashboard.checkBlacklist = () => false;
    Dashboard.voluntarios = [
      { id: 'v1', nombre: 'Ana', email: 'ana@example.org', estado: 'ACTIVO', dni_nie: '12345678A' },
      { id: 'v2', nombre: 'Luis', estado: 'BAJA' }
    ];
    Dashboard.surveys = [{ id: 'pre-adopcion-perros', name: 'Pre-adopción perros' }];
    Dashboard.responses = {
      'pre-adopcion-perros': [
        { id: 'r1', nombre: 'Marta', apellidos: 'Ruiz', email: 'm@example.org', fecha_creacion: '2026-12-01', '¿Tiene patio?': 'Sí' },
        { id: 'r2', nombre: 'Vieja', email: 'v@example.org', fecha_creacion: '2026-11-01' }
      ]
    };
    Dashboard.states = { 'pre-adopcion-perros::r1': 'pendiente', 'pre-adopcion-perros::r2': 'descartada' };
    Dashboard.notes = {};
    try {
      Dashboard.exportVoluntariosExcel('activos');
      assert.equal(out.base, 'voluntarios_activos');
      assert.deepEqual(out.hojas[0].filas.map(f => f[0]), ['v1']);
      Dashboard.exportEncuestasExcel('pre-adopcion-perros');
      assert.equal(out.base, 'encuestas_pre-adopcion-perros');
      assert.deepEqual(out.hojas[0].filas.map(f => f[0]), ['r1']);
      assert.ok(out.hojas[0].cabeceras.includes('¿Tiene patio?'));
      assert.ok(out.hojas[0].cabeceras.includes('Estado'));
      const zip = leerZip(ExcelExport.crearLibro(out.hojas));
      assert.match(zip['xl/worksheets/sheet1.xml'].datos, /Marta/);
    } finally {
      Dashboard._voluntariosGrupos = prev.grupos;
      Dashboard.checkBlacklist = prev.blacklist;
    }
  });
});
