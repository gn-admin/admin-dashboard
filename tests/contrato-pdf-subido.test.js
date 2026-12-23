/**
 * Contrato de adopción subido a mano como PDF firmado.
 *
 * El flujo permite crear el contrato sin rellenar la firma ni el resto de
 * datos y, sobre todo, que la descarga use el PDF subido en lugar de generar
 * uno nuevo con campos vacíos.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Dashboard = require('../src/js/dashboard.js');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

const adopcion = {
  id: 'adp_1',
  animal_id: 'ani_1',
  animal: 'Luna',
  adoptante: 'Ana Pérez',
  email: 'ana@example.test',
  telefono: '600111222',
  fase: 'Contrato'
};

const contratoPdf = {
  id: 'ctr_pdf_1',
  adopcion_id: 'adp_1',
  animal: 'Luna',
  animal_id: 'ani_1',
  f1_nombre: 'Ana Pérez',
  fecha: '2026-12-02',
  pdf_file_id: 'FILE_PDF',
  pdf_url: 'https://drive.example/FILE_PDF'
};

function conEntorno(fn) {
  const prev = {
    adopciones: Dashboard.adopciones,
    contratos: Dashboard.contratos,
    animales: Dashboard.animales,
    showFormModal: Dashboard.showFormModal,
    showSnackbar: Dashboard.showSnackbar,
    showContratoForm: Dashboard.showContratoForm,
    showSubirContratoForm: Dashboard.showSubirContratoForm,
    irAContrato: Dashboard.irAContrato,
    ensureListas: Dashboard._ensureListas,
    contratoDe: Dashboard._contratoDeAdopcion,
    contratoAcogidaDe: Dashboard._contratoAcogidaDe,
    acogidas: Dashboard.acogidas,
    descargarPdf: Dashboard._descargarPdfContrato,
    descargarBase64: Dashboard._descargarBase64,
    asegurarFoto: Dashboard._asegurarFotoContrato,
    ayuntamiento: Dashboard._contratoAyuntamiento,
    api: global.API,
    pdf: global.PdfExport,
    doc: global.document
  };
  Dashboard.adopciones = [adopcion];
  Dashboard.contratos = [];
  Dashboard.animales = [];
  Dashboard._ultimoModal = null;
  Dashboard._ultimoSnack = null;
  Dashboard.showFormModal = function (titulo, html) { Dashboard._ultimoModal = { titulo, html }; };
  Dashboard.showSnackbar = function (msg, tipo) { Dashboard._ultimoSnack = { msg, tipo }; };
  Dashboard._ensureListas = async () => {};
  Dashboard._asegurarFotoContrato = async () => true;
  Dashboard._contratoAyuntamiento = () => false;
  return Promise.resolve(fn()).finally(() => {
    Dashboard.adopciones = prev.adopciones;
    Dashboard.contratos = prev.contratos;
    Dashboard.animales = prev.animales;
    Dashboard.showFormModal = prev.showFormModal;
    Dashboard.showSnackbar = prev.showSnackbar;
    Dashboard.showContratoForm = prev.showContratoForm;
    Dashboard.showSubirContratoForm = prev.showSubirContratoForm;
    Dashboard.irAContrato = prev.irAContrato;
    Dashboard._ensureListas = prev.ensureListas;
    Dashboard._contratoDeAdopcion = prev.contratoDe;
    Dashboard._contratoAcogidaDe = prev.contratoAcogidaDe;
    Dashboard.acogidas = prev.acogidas;
    Dashboard._descargarPdfContrato = prev.descargarPdf;
    Dashboard._descargarBase64 = prev.descargarBase64;
    Dashboard._asegurarFotoContrato = prev.asegurarFoto;
    Dashboard._contratoAyuntamiento = prev.ayuntamiento;
    global.API = prev.api;
    global.PdfExport = prev.pdf;
    global.document = prev.doc;
  });
}

describe('nombre del PDF del contrato', () => {
  it('usa animal, persona y fecha y limpia caracteres no válidos', () => conEntorno(async () => {
    assert.equal(
      Dashboard._nombrePdfContrato('Luna', 'Ana / Pérez: tutora', '2026-12-02'),
      'Luna - Ana Pérez tutora - 2026-12-02.pdf'
    );
  }));

  it('funciona sin nombres y con una fecha inválida', () => conEntorno(async () => {
    const nombre = Dashboard._nombrePdfContrato('', '', '');
    assert.match(nombre, /^Animal - Persona - \d{4}-\d{2}-\d{2}\.pdf$/);
  }));
});

describe('contrato solo con PDF', () => {
  it('se reconoce por tener PDF y no tener firma ni datos congelados', () => conEntorno(async () => {
    assert.equal(Dashboard._contratoPdfSubido({ pdf_file_id: 'F' }), true);
    assert.equal(Dashboard._contratoPdfSubido({ pdf_file_id: 'F', f1_firma: 'data:image/png' }), false);
    assert.equal(Dashboard._contratoPdfSubido({ f1_firma: 'data:image/png' }), false);
    assert.equal(Dashboard._contratoPdfSubido({ pdf_file_id: 'F', datos_json: '{}' }), false);
  }));

  it('la fila guarda los datos mínimos y el PDF, sin firma inventada', () => conEntorno(async () => {
    const fila = Dashboard._filaContratoPdf(adopcion, { fecha: '2026-12-02', pdf_file_id: 'FILE_PDF', pdf_url: 'https://drive.example/x' });
    assert.match(fila.id, /^ctr_/);
    assert.equal(fila.adopcion_id, 'adp_1');
    assert.equal(fila.animal, 'Luna');
    assert.equal(fila.f1_nombre, 'Ana Pérez');
    assert.equal(fila.fecha, '2026-12-02');
    assert.equal(fila.pdf_file_id, 'FILE_PDF');
    assert.equal(fila.estado, 'firmado');
    assert.equal('f1_firma' in fila, false);
    assert.equal('terminos_aceptados' in fila, false);
  }));

  it('la ficha enseña el PDF y oculta las acciones de generar documento', () => conEntorno(async () => {
    const html = Dashboard._contratoFicha(adopcion, contratoPdf, {});
    assert.match(html, /PDF subido/);
    assert.match(html, /Descargar contrato/);
    assert.match(html, /Los datos están en el PDF/);
    assert.doesNotMatch(html, /Ver documento/);
    assert.doesNotMatch(html, /Descargar estipulaciones/);
    assert.doesNotMatch(html, /Enviar por email/);
    assert.doesNotMatch(html, /Foto \/ nombre/);
  }));

  it('en Contrato ofrece las opciones directas de formalización', () => conEntorno(async () => {
    const html = Dashboard._contratoFicha(adopcion, null, {});
    assert.match(html, /contrato-opciones/);
    assert.match(html, /Firmar en pantalla/);
    assert.match(html, /Enviar para firma online/);
    assert.match(html, /Subir PDF ya firmado/);
    assert.match(html, /data-action="showContratoForm"/);
    assert.match(html, /data-action="showSubirContratoForm"/);
  }));

  it('antes de Contrato solo permite adelantar la firma, no subir un PDF', () => conEntorno(async () => {
    const html = Dashboard._contratoFicha({ ...adopcion, fase: 'Visita domiciliaria' }, null, {});
    assert.match(html, /data-action="showContratoForm"/);
    assert.doesNotMatch(html, /contrato-eleccion/);
    assert.doesNotMatch(html, /value="pdf"/);
  }));

  it('la guía de fase lleva a elegir y no abre la firma directamente', () => conEntorno(async () => {
    const g = Dashboard._faseGuia(adopcion, null);
    assert.equal(g.cta, 'contratoOpciones');
    assert.equal(g.ctaLabel, 'Ir al contrato');
    assert.match(g.text, /la fase no cambia/);
    assert.equal(Dashboard._faseCtaAction(g.cta), 'irAContrato');
  }));

  it('con tutor exige la firma del tutor antes de avanzar', () => conEntorno(async () => {
    const p = { ...adopcion, fase: 'Contrato' };
    const conTutor = { ...contratoPdf, pdf_file_id: '', pdf_url: '', f1_firma: 'data:image/png', f2_nombre: 'Tutora', f2_rol: 'Tutor', f2_firma: '' };
    assert.match(Dashboard._requisitoAvance(p, conTutor, []), /firma del tutor/i);
    assert.equal(Dashboard._requisitoAvance(p, { ...conTutor, f2_firma: 'data:image/png' }, []), null);
    // Un PDF subido no se puede inspeccionar: se revisa a mano y no bloquea por firmas.
    assert.equal(Dashboard._requisitoAvance(p, { ...contratoPdf, f2_nombre: 'Tutora', f2_firma: '' }, []), null);
  }));

  it('sin firma del adoptante no deja avanzar', () => conEntorno(async () => {
    const p = { ...adopcion, fase: 'Contrato' };
    assert.match(Dashboard._requisitoAvance(p, { ...contratoPdf, pdf_file_id: '', pdf_url: '', f1_firma: '' }, []), /firma del adoptante/i);
  }));

  it('un contrato antiguo con solo pdf_url cuenta como revisado y deja avanzar', () => conEntorno(async () => {
    const p = { ...adopcion, fase: 'Contrato' };
    const viejo = { id: 'ctr_viejo', adopcion_id: 'adp_1', animal: 'Luna', pdf_url: 'https://drive.example/viejo', fecha: '2025-01-01' };
    assert.equal(Dashboard._contratoTienePdf(viejo), true);
    assert.equal(Dashboard._requisitoAvance(p, viejo, []), null);
    const g = Dashboard._faseGuia(p, viejo);
    assert.equal(g.cta, 'avanzar');
    assert.match(g.text, /pendiente de revisión/);
  }));

  it('la firma pendiente distingue adoptante, tutor y PDF revisado', () => conEntorno(async () => {
    assert.equal(Dashboard._contratoFirmaPendiente(null), '');
    assert.equal(Dashboard._contratoFirmaPendiente({ f1_firma: 'data:image/png' }), '');
    assert.equal(Dashboard._contratoFirmaPendiente({ f1_firma: 'data:image/png', f2_nombre: 'Tutora' }), 'tutor');
    assert.equal(Dashboard._contratoFirmaPendiente({ f1_firma: 'data:image/png', f2_nombre: 'Tutora', f2_firma: 'data:image/png' }), '');
    // Cualquier PDF cuenta como documento revisado, también el antiguo con solo pdf_url.
    assert.equal(Dashboard._contratoFirmaPendiente({ pdf_url: 'https://drive.example/viejo' }), '');
  }));

  it('sin PDF y sin firma sigue bloqueado', () => conEntorno(async () => {
    const p = { ...adopcion, fase: 'Contrato' };
    assert.match(Dashboard._requisitoAvance(p, { id: 'ctr_sin', animal: 'Luna' }, []), /firma del adoptante/i);
  }));

  it('la guía avisa si falta la firma del tutor', () => conEntorno(async () => {
    const g = Dashboard._faseGuia(adopcion, { ...contratoPdf, pdf_file_id: '', pdf_url: '', f1_firma: 'data:image/png', f2_nombre: 'Tutora', f2_rol: 'Tutor', f2_firma: '' });
    assert.equal(g.cta, 'contratoOpciones');
    assert.match(g.text, /firma del tutor/i);
  }));

  it('la guía de fase no ofrece email si el contrato es un PDF subido', () => conEntorno(async () => {
    const g = Dashboard._faseGuia(adopcion, contratoPdf);
    assert.equal(g.cta, 'avanzar');
    assert.equal(Dashboard._faseCtaAction(g.cta), 'showAvanzarFaseForm');
    assert.doesNotMatch(g.text, /email/i);
    assert.match(g.text, /pendiente de revisión/i);
    const normal = Dashboard._faseGuia(adopcion, { ...contratoPdf, pdf_file_id: '', pdf_url: '', f1_firma: 'data:image/png' });
    assert.equal(normal.cta, 'avanzar');
  }));
});

describe('navegación del contrato', () => {
  it('ir al contrato desplaza la ficha hasta el bloque', async () => conEntorno(async () => {
    let desplazado = 0;
    global.document = { getElementById: () => ({ scrollIntoView: () => { desplazado++; } }), querySelector: () => null };
    Dashboard.irAContrato('adp_1');
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(desplazado, 1);
  }));
});

describe('alta del contrato con PDF', () => {
  it('el modal solo pide PDF y fecha y muestra el nombre final', () => conEntorno(async () => {
    Dashboard.showSubirContratoForm('adp_1');
    assert.match(Dashboard._ultimoModal.titulo, /Subir contrato firmado/);
    const html = Dashboard._ultimoModal.html;
    assert.match(html, /data-submit="guardarContratoPdf"/);
    assert.match(html, /accept="application\/pdf/);
    assert.match(html, /id="ct-pdf-fecha"/);
    assert.match(html, /Luna - Ana Pérez - \d{4}-\d{2}-\d{2}\.pdf/);
    assert.match(html, /no hace falta rellenar la ficha/);
    assert.doesNotMatch(html, /f1-firma/);
  }));

  it('sin archivo avisa y no sube nada', () => conEntorno(async () => {
    global.document = { getElementById: () => null };
    let subidas = 0;
    global.API = { uploadContratoPdf: async () => { subidas++; return { data: {} }; } };
    await Dashboard.guardarContratoPdf({ preventDefault() {} }, 'adp_1');
    assert.equal(subidas, 0);
    assert.match(Dashboard._ultimoSnack.msg, /Selecciona el PDF/);
  }));
});

describe('descarga del contrato', () => {
  it('si hay PDF subido descarga ese archivo y no genera otro', () => conEntorno(async () => {
    Dashboard._contratoDeAdopcion = () => contratoPdf;
    let usado = null;
    Dashboard._descargarPdfContrato = async (c, nombre) => { usado = { c, nombre }; };
    let generados = 0;
    global.PdfExport = { exportContracto: () => { generados++; } };
    await Dashboard.descargarContrato('adp_1');
    assert.equal(generados, 0);
    assert.equal(usado.c.id, 'ctr_pdf_1');
    assert.equal(usado.nombre, 'Luna - Ana Pérez - 2026-12-02.pdf');
  }));

  it('el PDF se pide al backend por id de contrato', () => conEntorno(async () => {
    // Este caso usa el flujo antiguo (sin partes) y comprueba que sigue disponible.
    let pedido = null;
    let descargado = null;
    global.API = {
      getDocumentoArchivo: async (origen, id) => {
        pedido = { origen, id };
        return { data: { base64: 'JVBERi0=', nombre: 'Luna - Ana - 2026-12-02.pdf' } };
      }
    };
    global.document = {};
    Dashboard._descargarBase64 = (d, nombre) => { descargado = { d, nombre }; };
    await Dashboard._descargarPdfContrato(contratoPdf);
    assert.deepEqual(pedido, { origen: 'contrato', id: 'ctr_pdf_1' });
    assert.equal(descargado.nombre, 'Luna - Ana - 2026-12-02.pdf');
  }));

  it('descarga por partes y une los trozos en orden', () => conEntorno(async () => {
    const pedidas = [];
    const prev = { showLoading: Dashboard.showLoading, hideLoading: Dashboard.hideLoading, loadingProgreso: Dashboard.loadingProgreso };
    Dashboard.showLoading = () => {};
    Dashboard.loadingProgreso = () => {};
    Dashboard.hideLoading = () => {};
    try {
      global.API = {
        getDocumentoArchivoParte: async (origen, id, tipo, parte) => {
          pedidas.push({ origen, id, parte });
          if (parte === 0) return { data: { base64: 'JVBERi0=', nombre: 'Luna - Ana - 2026-12-02.pdf', mime: 'application/pdf', totalPartes: 2 } };
          return { data: { base64: 'MS4w', totalPartes: 2 } };
        }
      };
      const d = await Dashboard._descargarArchivoPrivado('contrato', 'ctr_pdf_1');
      assert.deepEqual(pedidas, [
        { origen: 'contrato', id: 'ctr_pdf_1', parte: 0 },
        { origen: 'contrato', id: 'ctr_pdf_1', parte: 1 }
      ]);
      assert.equal(d.nombre, 'Luna - Ana - 2026-12-02.pdf');
      assert.equal(d.mime, 'application/pdf');
      assert.equal(Buffer.from(d.bytes).toString(), '%PDF-1.0');
      assert.equal(d.legado, undefined);
    } finally {
      Dashboard.showLoading = prev.showLoading;
      Dashboard.hideLoading = prev.hideLoading;
      Dashboard.loadingProgreso = prev.loadingProgreso;
    }
  }));

  it('el contrato de acogida también prefiere el PDF firmado', () => conEntorno(async () => {
    const caso = { id: 'acg_1', animal: 'Luna', familia: 'Familia Pérez' };
    Dashboard.acogidas = [caso];
    Dashboard._contratoAcogidaDe = () => ({ id: 'ctr_acg', pdf_file_id: 'FILE_ACG', familia: 'Familia Pérez', fecha: '2026-11-01' });
    let usado = null;
    Dashboard._descargarPdfContrato = async (c, nombre) => { usado = { c, nombre }; };
    await Dashboard.descargarContratoAcogida('acg_1');
    assert.equal(usado.c.id, 'ctr_acg');
    assert.equal(usado.nombre, 'Luna - Familia Pérez - 2026-11-01.pdf');
  }));
});

describe('contrato del frontend', () => {
  it('la subida manual usa el nombre animal - persona - fecha', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', 'dashboard.js'), 'utf8');
    assert.match(src, /_nombrePdfContrato\(contrato\.animal, contrato\.f1_nombre \|\| contrato\.familia/);
    assert.match(src, /_nombrePdfContrato\(p\.animal, p\.adoptante, fecha\)/);
  });
});
