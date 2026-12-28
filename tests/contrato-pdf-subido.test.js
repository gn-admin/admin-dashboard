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

function conEntornoGuardadoPdf(api, fn) {
  const prev = {
    adopciones: Dashboard.adopciones,
    contratos: Dashboard.contratos,
    animales: Dashboard.animales,
    contratoDe: Dashboard._contratoDeAdopcion,
    guardando: Dashboard._guardando,
    busyStart: Dashboard._busyStart,
    busyEnd: Dashboard._busyEnd,
    showLoading: Dashboard.showLoading,
    hideLoading: Dashboard.hideLoading,
    saveLocal: Dashboard.saveLocal,
    cacheSet: Dashboard._cacheSet,
    apiCreateRow: Dashboard._apiCreateRow,
    updateLocalYApi: Dashboard._updateLocalYApi,
    limpiarOps: Dashboard._limpiarOpsContrato_,
    subirArchivo: Dashboard._subirContratoPdfArchivo,
    subidaDirecta: Dashboard._subidaDirectaActiva,
    closeFormModal: Dashboard.closeFormModal,
    viewAdopcion: Dashboard.viewAdopcion,
    showContratoAcogida: Dashboard.showContratoAcogida,
    regLog: Dashboard._regLog,
    showSnackbar: Dashboard.showSnackbar,
    snackErr: Dashboard._snackErr,
    api: global.API,
    doc: global.document
  };
  Dashboard.adopciones = [{ ...adopcion }];
  Dashboard.contratos = [];
  Dashboard.animales = [];
  Dashboard._contratoDeAdopcion = () => null;
  Dashboard._guardando = () => () => {};
  Dashboard._busyStart = () => true;
  Dashboard._busyEnd = () => {};
  Dashboard.showLoading = () => {};
  Dashboard.hideLoading = () => {};
  Dashboard.saveLocal = () => {};
  Dashboard._cacheSet = () => {};
  Dashboard._apiCreateRow = async () => { Dashboard._malUso.push('apiCreateRow'); };
  Dashboard._updateLocalYApi = async () => { Dashboard._malUso.push('updateLocalYApi'); };
  Dashboard._limpiarOpsContrato_ = () => {};
  Dashboard._subidaDirectaActiva = () => false;
  Dashboard._subirContratoPdfArchivo = async () => ({ data: { fileId: 'FILE_NUEVO', webViewLink: 'https://drive.example/FILE_NUEVO' } });
  Dashboard.closeFormModal = () => { Dashboard._llamadas.push('closeFormModal'); };
  Dashboard.viewAdopcion = () => { Dashboard._llamadas.push('viewAdopcion'); };
  Dashboard.showContratoAcogida = async () => {};
  Dashboard._regLog = () => {};
  Dashboard._ultimoSnack = null;
  Dashboard._malUso = [];
  Dashboard._llamadas = [];
  Dashboard.showSnackbar = (msg, tipo) => { Dashboard._ultimoSnack = { msg, tipo, origen: 'snack' }; };
  Dashboard._snackErr = (err, msg) => { Dashboard._ultimoSnack = { msg, tipo: 'error', origen: 'error', error: String((err && err.message) || err) }; };
  global.document = {
    getElementById(id) {
      if (id === 'ct-pdf-file') return { files: [{ name: 'firmado.pdf', type: 'application/pdf', size: 1024 }] };
      if (id === 'ct-pdf-fecha') return { value: '2026-12-13' };
      return null;
    }
  };
  global.API = api;
  return Promise.resolve(fn()).finally(() => {
    Dashboard.adopciones = prev.adopciones;
    Dashboard.contratos = prev.contratos;
    Dashboard.animales = prev.animales;
    Dashboard._contratoDeAdopcion = prev.contratoDe;
    Dashboard._guardando = prev.guardando;
    Dashboard._busyStart = prev.busyStart;
    Dashboard._busyEnd = prev.busyEnd;
    Dashboard.showLoading = prev.showLoading;
    Dashboard.hideLoading = prev.hideLoading;
    Dashboard.saveLocal = prev.saveLocal;
    Dashboard._cacheSet = prev.cacheSet;
    Dashboard._apiCreateRow = prev.apiCreateRow;
    Dashboard._updateLocalYApi = prev.updateLocalYApi;
    Dashboard._limpiarOpsContrato_ = prev.limpiarOps;
    Dashboard._subirContratoPdfArchivo = prev.subirArchivo;
    Dashboard._subidaDirectaActiva = prev.subidaDirecta;
    Dashboard.closeFormModal = prev.closeFormModal;
    Dashboard.viewAdopcion = prev.viewAdopcion;
    Dashboard.showContratoAcogida = prev.showContratoAcogida;
    Dashboard._regLog = prev.regLog;
    Dashboard.showSnackbar = prev.showSnackbar;
    Dashboard._snackErr = prev.snackErr;
    global.API = prev.api;
    global.document = prev.doc;
    delete Dashboard._ultimoSnack;
    delete Dashboard._malUso;
    delete Dashboard._llamadas;
  });
}

function apiGuardadoPdf(opciones = {}) {
  const servidor = opciones.servidor || [];
  const calls = [];
  const api = {
    createContrato: async (c) => {
      calls.push({ m: 'createContrato', contrato: JSON.parse(JSON.stringify(c)) });
      if (opciones.falloCreate) throw new Error(opciones.falloCreate);
      if (!opciones.noGuardarCreate) {
        const copia = JSON.parse(JSON.stringify(c));
        copia.version = 1;
        servidor.push(copia);
      }
      return { status: 'success', data: { id: c.id, version: 1 } };
    },
    updateContrato: async (id, data) => {
      calls.push({ m: 'updateContrato', id, data: JSON.parse(JSON.stringify(data)) });
      if (opciones.falloUpdate) throw new Error(opciones.falloUpdate);
      let version = 1;
      if (!opciones.noGuardarUpdate) {
        const i = servidor.findIndex(x => x.id === id);
        if (i >= 0) {
          version = (Number(servidor[i].version) || 1) + 1;
          servidor[i] = Object.assign({}, servidor[i], JSON.parse(JSON.stringify(data)), { version });
        }
      } else {
        const row = servidor.find(x => x.id === id);
        version = row ? row.version : 1;
      }
      return { status: 'success', data: { id, version } };
    },
    getContratos: async () => {
      calls.push({ m: 'getContratos' });
      return { status: 'success', data: JSON.parse(JSON.stringify(servidor)) };
    },
    updateAdopcion: async (id, data) => {
      calls.push({ m: 'updateAdopcion', id, data: JSON.parse(JSON.stringify(data)) });
      return { status: 'success', data: {} };
    }
  };
  return { api, calls, servidor };
}

describe('guardado del PDF firmado sin ocultar errores', () => {
  it('Subir PDF ya firmado guarda directo y comprueba la fila en el servidor', async () => {
    const { api, calls, servidor } = apiGuardadoPdf();
    await conEntornoGuardadoPdf(api, async () => {
      await Dashboard.guardarContratoPdf({ preventDefault() {}, target: {} }, 'adp_1');
      assert.equal(Dashboard.contratos.length, 1);
      assert.equal(servidor.length, 1, 'La fila queda guardada en la hoja');
      assert.equal(servidor[0].pdf_file_id, 'FILE_NUEVO');
      assert.deepEqual(calls.map(c => c.m), ['createContrato', 'getContratos', 'updateAdopcion'], 'Se comprueba el servidor antes de dar éxito');
      assert.equal(Dashboard.contratos[0].version, 1, 'Se guarda la versión devuelta');
      assert.equal(Dashboard._ultimoSnack.tipo, 'success');
      assert.match(Dashboard._ultimoSnack.msg, /PDF guardado/);
      assert.deepEqual(Dashboard._malUso, [], 'No usa el guardado que oculta errores');
      assert.ok(Dashboard._llamadas.includes('viewAdopcion'));
    });
  });

  it('Subir PDF ya firmado muestra el motivo real si falla el guardado y no deja el contrato en local', async () => {
    const { api, calls, servidor } = apiGuardadoPdf({ falloCreate: 'Error de prueba al guardar' });
    await conEntornoGuardadoPdf(api, async () => {
      await Dashboard.guardarContratoPdf({ preventDefault() {}, target: {} }, 'adp_1');
      assert.equal(Dashboard.contratos.length, 0, 'Se quita la fila local si no se guarda');
      assert.equal(servidor.length, 0);
      assert.equal(calls.some(c => c.m === 'getContratos'), false, 'No se comprueba el servidor tras fallar el guardado');
      assert.equal(calls.some(c => c.m === 'updateAdopcion'), false);
      assert.equal(Dashboard._ultimoSnack.tipo, 'error');
      assert.match(Dashboard._ultimoSnack.msg, /Error de prueba al guardar/);
      assert.match(Dashboard._ultimoSnack.msg, /No se pudo guardar el contrato en el servidor/);
      assert.deepEqual(Dashboard._malUso, []);
      assert.equal(Dashboard._llamadas.includes('viewAdopcion'), false);
      assert.equal(Dashboard._llamadas.includes('closeFormModal'), false);
    });
  });

  it('Subir PDF ya firmado no da éxito si la fila no queda en la hoja', async () => {
    const { api, calls } = apiGuardadoPdf({ noGuardarCreate: true });
    await conEntornoGuardadoPdf(api, async () => {
      await Dashboard.guardarContratoPdf({ preventDefault() {}, target: {} }, 'adp_1');
      assert.equal(Dashboard.contratos.length, 0);
      assert.equal(calls.filter(c => c.m === 'getContratos').length, 1, 'Se comprueba el servidor');
      assert.equal(calls.some(c => c.m === 'updateAdopcion'), false);
      assert.equal(Dashboard._ultimoSnack.tipo, 'error');
      assert.match(Dashboard._ultimoSnack.msg, /no quedó guardado en el servidor/);
      assert.deepEqual(Dashboard._malUso, []);
      assert.equal(Dashboard._llamadas.includes('viewAdopcion'), false);
    });
  });

  it('Adjuntar PDF firmado guarda directo, sin versión vieja, y comprueba la fila en el servidor', async () => {
    const base = { id: 'ctr_1', adopcion_id: 'adp_1', animal: 'Luna', f1_nombre: 'Ana Pérez', fecha: '2026-12-02', pdf_url: '', pdf_file_id: '', version: 3, estado: 'firmado' };
    const { api, calls, servidor } = apiGuardadoPdf({ servidor: [{ ...base }] });
    await conEntornoGuardadoPdf(api, async () => {
      Dashboard.contratos = [{ ...base }];
      const input = { files: [{ name: 'firmado.pdf', type: 'application/pdf', size: 100 }], value: '' };
      await Dashboard.subirPdfFirmado(input, 'ctr_1');
      assert.deepEqual(calls.map(c => c.m), ['updateContrato', 'getContratos'], 'Se comprueba el servidor antes de dar éxito');
      const envio = calls.find(c => c.m === 'updateContrato').data;
      assert.equal(Object.prototype.hasOwnProperty.call(envio, 'version'), false, 'No se envía la versión vieja');
      assert.equal(envio.pdf_file_id, 'FILE_NUEVO');
      assert.equal(servidor[0].pdf_file_id, 'FILE_NUEVO');
      assert.equal(servidor[0].version, 4);
      assert.equal(Dashboard.contratos[0].pdf_file_id, 'FILE_NUEVO');
      assert.equal(Dashboard.contratos[0].pdf_url, 'https://drive.example/FILE_NUEVO');
      assert.equal(Dashboard.contratos[0].version, 4);
      assert.equal(Dashboard._ultimoSnack.tipo, 'success');
      assert.match(Dashboard._ultimoSnack.msg, /PDF firmado guardado en el contrato/);
      assert.deepEqual(Dashboard._malUso, []);
      assert.ok(Dashboard._llamadas.includes('viewAdopcion'));
    });
  });

  it('Adjuntar PDF firmado muestra el error real y restaura el PDF local si falla el guardado', async () => {
    const base = { id: 'ctr_1', adopcion_id: 'adp_1', animal: 'Luna', f1_nombre: 'Ana Pérez', fecha: '2026-12-02', pdf_url: 'https://drive.example/VIEJO', pdf_file_id: 'FILE_VIEJO', version: 3, estado: 'firmado' };
    const { api, calls, servidor } = apiGuardadoPdf({ servidor: [{ ...base }], falloUpdate: 'Error de prueba al actualizar' });
    await conEntornoGuardadoPdf(api, async () => {
      Dashboard.contratos = [{ ...base }];
      const input = { files: [{ name: 'firmado.pdf', type: 'application/pdf', size: 100 }], value: '' };
      await Dashboard.subirPdfFirmado(input, 'ctr_1');
      assert.equal(Dashboard._ultimoSnack.tipo, 'error');
      assert.match(Dashboard._ultimoSnack.msg, /No se pudo guardar el PDF en el contrato/);
      assert.match(Dashboard._ultimoSnack.msg, /Error de prueba al actualizar/);
      assert.equal(Dashboard.contratos[0].pdf_file_id, 'FILE_VIEJO', 'Se restaura el PDF anterior en local');
      assert.equal(Dashboard.contratos[0].pdf_url, 'https://drive.example/VIEJO');
      assert.equal(calls.some(c => c.m === 'getContratos'), false);
      assert.equal(servidor[0].pdf_file_id, 'FILE_VIEJO');
      assert.deepEqual(Dashboard._malUso, []);
      assert.equal(Dashboard._llamadas.includes('viewAdopcion'), false);
    });
  });

  it('Adjuntar PDF firmado no da éxito si la fila de la hoja no tiene el PDF nuevo', async () => {
    const base = { id: 'ctr_1', adopcion_id: 'adp_1', animal: 'Luna', f1_nombre: 'Ana Pérez', fecha: '2026-12-02', pdf_url: '', pdf_file_id: '', version: 3, estado: 'firmado' };
    const { api, calls } = apiGuardadoPdf({ servidor: [{ ...base }], noGuardarUpdate: true });
    await conEntornoGuardadoPdf(api, async () => {
      Dashboard.contratos = [{ ...base }];
      const input = { files: [{ name: 'firmado.pdf', type: 'application/pdf', size: 100 }], value: '' };
      await Dashboard.subirPdfFirmado(input, 'ctr_1');
      assert.equal(calls.filter(c => c.m === 'getContratos').length, 1, 'Se comprueba el servidor');
      assert.equal(Dashboard._ultimoSnack.tipo, 'error');
      assert.match(Dashboard._ultimoSnack.msg, /no quedó guardado en el contrato del servidor/);
      assert.equal(Dashboard.contratos[0].pdf_file_id, '', 'Se restaura el PDF anterior en local');
      assert.deepEqual(Dashboard._malUso, []);
      assert.equal(Dashboard._llamadas.includes('viewAdopcion'), false);
    });
  });
});

describe('sin contratos duplicados por adopción', () => {
  it('Subir PDF ya firmado reutiliza el contrato pendiente de firma online', async () => {
    const pendiente = { id: 'ctr_pend', adopcion_id: 'adp_1', estado: 'pendiente_firma', firma_estado: 'pendiente', firma_token: 'tok', version: 4 };
    const servidor = [{ ...pendiente, animal: 'Luna' }];
    let enviado = null;
    const api = {
      createContrato: async (c) => {
        enviado = JSON.parse(JSON.stringify(c));
        servidor[0] = Object.assign({}, servidor[0], c, {
          id: 'ctr_pend', estado: 'firmado', firma_estado: 'firmado', firma_token: '', version: 5
        });
        return { status: 'success', data: { id: 'ctr_pend', version: 5 } };
      },
      getContratos: async () => ({ status: 'success', data: JSON.parse(JSON.stringify(servidor)) }),
      updateAdopcion: async () => ({ status: 'success', data: {} })
    };
    await conEntornoGuardadoPdf(api, async () => {
      Dashboard.contratos = [{ ...pendiente }];
      await Dashboard.guardarContratoPdf({ preventDefault() {}, target: {} }, 'adp_1');
      assert.equal(enviado.id, 'ctr_pend', 'Se pide guardar sobre la fila pendiente, no crear otra');
      assert.equal(enviado.estado, 'firmado');
      assert.equal(enviado.firma_estado, 'firmado');
      assert.equal('firma_token' in enviado, false, 'No se reenvía el token pendiente');
      assert.equal(Dashboard.contratos.length, 1, 'No quedan pendiente y firmado a la vez en local');
      assert.equal(Dashboard.contratos[0].id, 'ctr_pend');
      assert.equal(Dashboard.contratos[0].estado, 'firmado');
      assert.equal(Dashboard.contratos[0].version, 5);
      assert.equal(Dashboard._ultimoSnack.tipo, 'success');
    });
  });

  it('Subir PDF ya firmado usa el id que devuelve el servidor si reutilizó otro pendiente', async () => {
    const api = {
      createContrato: async () => ({ status: 'success', data: { id: 'ctr_servidor', version: 2 } }),
      getContratos: async () => ({ status: 'success', data: [{ id: 'ctr_servidor', adopcion_id: 'adp_1', pdf_file_id: 'FILE_NUEVO', estado: 'firmado', version: 2 }] }),
      updateAdopcion: async () => ({ status: 'success', data: {} })
    };
    await conEntornoGuardadoPdf(api, async () => {
      Dashboard.contratos = [{ id: 'ctr_local', adopcion_id: 'adp_1', estado: 'pendiente_firma', firma_estado: 'pendiente' }];
      await Dashboard.guardarContratoPdf({ preventDefault() {}, target: {} }, 'adp_1');
      assert.equal(Dashboard.contratos.length, 1);
      assert.equal(Dashboard.contratos[0].id, 'ctr_servidor');
      assert.equal(Dashboard.contratos[0].pdf_file_id, 'FILE_NUEVO');
    });
  });

  it('si falla la comprobación en el servidor no se pierde el pendiente local', async () => {
    const pendiente = { id: 'ctr_pend', adopcion_id: 'adp_1', estado: 'pendiente_firma', firma_estado: 'pendiente', firma_token: 'tok', version: 4 };
    const api = {
      createContrato: async () => ({ status: 'success', data: { id: 'ctr_pend', version: 5 } }),
      getContratos: async () => { throw new Error('red caída'); },
      updateAdopcion: async () => ({ status: 'success', data: {} })
    };
    await conEntornoGuardadoPdf(api, async () => {
      Dashboard.contratos = [{ ...pendiente }];
      await Dashboard.guardarContratoPdf({ preventDefault() {}, target: {} }, 'adp_1');
      assert.equal(Dashboard.contratos.length, 1);
      assert.equal(Dashboard.contratos[0].id, 'ctr_pend');
      assert.equal(Dashboard.contratos[0].estado, 'pendiente_firma', 'El pendiente original sigue en local');
      assert.equal(Dashboard.contratos[0].firma_token, 'tok');
      assert.equal(Dashboard._ultimoSnack.tipo, 'error');
      assert.match(Dashboard._ultimoSnack.msg, /red caída/);
      assert.equal(Dashboard._llamadas.includes('viewAdopcion'), false);
    });
  });

  it('Adjuntar PDF a un contrato pendiente lo pasa a firmado y limpia el enlace OTP', async () => {
    const base = {
      id: 'ctr_pend', adopcion_id: 'adp_1', animal: 'Luna', f1_nombre: 'Ana Pérez', fecha: '2026-12-02',
      pdf_url: '', pdf_file_id: '', version: 3, estado: 'pendiente_firma', firma_estado: 'pendiente',
      firma_token: 'tok_pend', firma_expira: '2099-01-01T00:00:00.000Z', firma_otp_hash: 'hash'
    };
    const { api, calls, servidor } = apiGuardadoPdf({ servidor: [{ ...base }] });
    await conEntornoGuardadoPdf(api, async () => {
      Dashboard.contratos = [{ ...base }];
      const input = { files: [{ name: 'firmado.pdf', type: 'application/pdf', size: 100 }], value: '' };
      await Dashboard.subirPdfFirmado(input, 'ctr_pend');
      const envio = calls.find(c => c.m === 'updateContrato').data;
      assert.equal(envio.estado, 'firmado');
      assert.equal(envio.firma_estado, 'firmado');
      assert.equal('firma_token' in envio, false);
      assert.equal('firma_expira' in envio, false);
      assert.equal('firma_otp_hash' in envio, false);
      assert.equal(servidor[0].estado, 'firmado');
      assert.equal(Dashboard.contratos[0].estado, 'firmado');
      assert.equal(Dashboard.contratos[0].firma_estado, 'firmado');
      assert.equal('firma_token' in Dashboard.contratos[0], false);
      assert.equal(Dashboard._ultimoSnack.tipo, 'success');
    });
  });
});

describe('contrato del frontend', () => {
  it('la subida manual usa el nombre animal - persona - fecha', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', 'dashboard.js'), 'utf8');
    assert.match(src, /_nombrePdfContrato\(contrato\.animal, contrato\.f1_nombre \|\| contrato\.familia/);
    assert.match(src, /_nombrePdfContrato\(p\.animal, p\.adoptante, fecha\)/);
  });
});
