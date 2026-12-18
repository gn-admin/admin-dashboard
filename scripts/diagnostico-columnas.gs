/**
 * Diagnóstico de SOLO LECTURA para el runbook de despliegue (DEPLOY_GS §2.3).
 *
 * Ejecutar `diagnosticoColumnasWeb` desde el editor de Apps Script y copiar el
 * JSON del log a `test-results/columnas.json`. No escribe, no publica y no
 * despliega: solo abre las hojas y lee la fila 1.
 *
 * Devuelve:
 *   - `ok`: true si todas las columnas aditivas exigidas están presentes.
 *   - `sheets`: { WebPublicaciones: { pestana, presentes, missing },
 *                 Animales:         { pestana, presentes, missing } }
 *   - `pestanas` / `resumen_pestanas`: pestaña esperada (Config.gs) y real de
 *     cada hoja configurada y de cada encuesta.
 */

var DIAG_COLUMNAS = {
  WebPublicaciones: { clave: 'webPublicaciones', requeridas: ['ficha_json', 'documents_json', 'media_folder_id', 'origen_tipo'] },
  Animales: { clave: 'animales', requeridas: ['portada_url', 'portada_alt', 'galeria', 'videos', 'documentos_internos'] }
};

function _diagNombresPestanas_(doc) {
  var hojas = (doc && doc.getSheets) ? (doc.getSheets() || []) : [];
  var nombres = [];
  for (var i = 0; i < hojas.length; i++) {
    try { nombres.push(String(hojas[i].getName())); } catch (e) {}
  }
  return nombres;
}

function _diagAbrirDoc_(sheetId) {
  if (!sheetId) return { estado: 'sin_configurar' };
  try {
    return { estado: 'ok', doc: SpreadsheetApp.openById(sheetId) };
  } catch (e) {
    return { estado: 'error', error: String((e && e.message) || e) };
  }
}

function _diagClasificarPestana_(sheetId, nombreEsperado) {
  if (!sheetId) return { resultado: 'sin_configurar', real: '', pestanas: [] };
  var apertura = _diagAbrirDoc_(sheetId);
  if (apertura.estado !== 'ok') return { resultado: 'error', real: '', pestanas: [], error: apertura.error };
  var nombres = _diagNombresPestanas_(apertura.doc);
  if (nombreEsperado && nombres.indexOf(nombreEsperado) !== -1) {
    return { resultado: 'nombre', real: nombreEsperado, pestanas: nombres };
  }
  if (nombres.length === 1) return { resultado: 'unica_pestana', real: nombres[0], pestanas: nombres };
  if (nombres.length > 1) return { resultado: 'ambigua', real: nombres.join(' | '), pestanas: nombres };
  return { resultado: 'error', real: '', pestanas: nombres };
}

function _diagHojaParaColumnas_(sheetId, nombreEsperado) {
  if (!sheetId) return { hoja: null, pestana: '', error: 'sin_configurar' };
  var apertura = _diagAbrirDoc_(sheetId);
  if (apertura.estado !== 'ok') return { hoja: null, pestana: '', error: apertura.error };
  var doc = apertura.doc;
  var hoja = null;
  try { hoja = doc.getSheetByName(nombreEsperado); } catch (e) { hoja = null; }
  if (!hoja) {
    var nombres = _diagNombresPestanas_(doc);
    if (nombres.length === 1) {
      try { hoja = doc.getSheets()[0]; } catch (e) { hoja = null; }
    }
  }
  if (!hoja) return { hoja: null, pestana: '', error: 'No existe la pestaña ' + nombreEsperado };
  return { hoja: hoja, pestana: String(hoja.getName() || '') };
}

function _diagColumnasDeHoja_(hoja, requeridas) {
  var cabeceras = [];
  try {
    var ancho = Math.max(1, hoja.getLastColumn());
    var valores = hoja.getRange(1, 1, 1, ancho).getValues();
    cabeceras = (valores && valores[0]) || [];
  } catch (e) {}
  var mapa = {};
  for (var i = 0; i < cabeceras.length; i++) mapa[String(cabeceras[i] || '').trim()] = true;
  var presentes = [];
  var missing = [];
  for (var j = 0; j < requeridas.length; j++) {
    if (mapa[requeridas[j]]) presentes.push(requeridas[j]);
    else missing.push(requeridas[j]);
  }
  return { presentes: presentes, missing: missing };
}

function _diagInformePestanas_() {
  var pestanas = [];
  var sheetsCfg = (CONFIG && CONFIG.sheets) || {};
  var claves = Object.keys(sheetsCfg);
  for (var i = 0; i < claves.length; i++) {
    var clave = claves[i];
    var cfg = sheetsCfg[clave] || {};
    var esperada = String(cfg.sheetName || '');
    var cls = _diagClasificarPestana_(cfg.sheetId, esperada);
    var item = { clave: clave, esperada: esperada, real: cls.real, resultado: cls.resultado };
    if (cls.error) item.error = cls.error;
    if (cls.pestanas && cls.pestanas.length > 1) item.pestanas = cls.pestanas;
    pestanas.push(item);
  }
  var surveys = (CONFIG && CONFIG.surveys) || {};
  var sclaves = Object.keys(surveys);
  for (var s = 0; s < sclaves.length; s++) {
    var sk = sclaves[s];
    var scfg = surveys[sk] || {};
    var sesp = String(scfg.sheetName || '');
    var scls = _diagClasificarPestana_(scfg.sheetId, sesp);
    var sitem = { clave: 'encuesta:' + sk, esperada: sesp, real: scls.real, resultado: scls.resultado };
    if (scls.error) sitem.error = scls.error;
    if (scls.pestanas && scls.pestanas.length > 1) sitem.pestanas = scls.pestanas;
    pestanas.push(sitem);
  }
  var conNombreExacto = 0;
  var porUnicaPestana = 0;
  var noResueltas = 0;
  for (var p = 0; p < pestanas.length; p++) {
    var r = pestanas[p].resultado;
    if (r === 'nombre') conNombreExacto++;
    else if (r === 'unica_pestana') porUnicaPestana++;
    else noResueltas++;
  }
  var total = pestanas.length;
  return {
    pestanas: pestanas,
    resumen_pestanas: {
      total: total,
      con_nombre_exacto: conNombreExacto,
      por_unica_pestana: porUnicaPestana,
      desajustadas: total - conNombreExacto,
      no_resueltas: noResueltas
    }
  };
}

function diagnosticoColumnasWeb() {
  var sheets = {};
  var ok = true;
  var nombres = ['WebPublicaciones', 'Animales'];
  for (var i = 0; i < nombres.length; i++) {
    var nombre = nombres[i];
    var def = DIAG_COLUMNAS[nombre];
    var cfg = (CONFIG && CONFIG.sheets && CONFIG.sheets[def.clave]) || {};
    var abierta = _diagHojaParaColumnas_(cfg.sheetId, String(cfg.sheetName || ''));
    var entrada;
    if (!abierta.hoja) {
      entrada = { pestana: '', presentes: [], missing: def.requeridas.slice(), error: abierta.error || 'No disponible' };
    } else {
      var cols = _diagColumnasDeHoja_(abierta.hoja, def.requeridas);
      entrada = { pestana: abierta.pestana, presentes: cols.presentes, missing: cols.missing };
    }
    if (entrada.missing && entrada.missing.length) ok = false;
    sheets[nombre] = entrada;
  }
  var pest = _diagInformePestanas_();
  var informe = {
    ok: ok,
    generado_en: new Date().toISOString(),
    diagnostico: 'columnas-aditivas',
    sheets: sheets,
    pestanas: pest.pestanas,
    resumen_pestanas: pest.resumen_pestanas
  };
  Logger.log(JSON.stringify(informe));
  return informe;
}

function diagnosticoPestanasWeb() {
  var pest = _diagInformePestanas_();
  return {
    generado_en: new Date().toISOString(),
    diagnostico: 'pestanas-hojas',
    pestanas: pest.pestanas,
    resumen_pestanas: pest.resumen_pestanas
  };
}
