/**
 * GN-Encuestas · Ayuntamiento de Irun
 * ---------------------------------------------------------------------------
 * Configuración y generación del cartel de adopción (CartelConfig.gs y
 * Cartel.gs) y revisión de adopciones municipales (AdopcionesIrun.gs).
 */

/**
 * Configuración del cartel de adopción del Ayuntamiento de Irun.
 *
 * Aquí viven los textos fijos, los teléfonos, los nombres de los elementos de
 * la plantilla y la geometría de la rejilla. Los **identificadores** (plantilla
 * y carpeta de PDFs) no se escriben aquí: llegan de `Config.gs`, que se genera
 * desde `.env` (`APPS_SCRIPT_CARTEL_PLANTILLA_ID` y `APPS_SCRIPT_CARTEL_CARPETA_ID`).
 *
 * Este archivo NO se genera: se puede editar sin que `npm run build` lo pise.
 */
var CARTEL_CONFIG = {
  // Encuadre de la foto dentro de su marco.
  //  · 'recorte': llena el marco y recorta lo que sobra, centrado y sin deformar.
  //  · 'completo': la foto cabe entera y deja bandas del color del fondo.
  // La API de Slides no permite desplazar el recorte (cropProperties es de solo
  // lectura), así que el recorte siempre va centrado: el sujeto debe estar en
  // el centro de la foto. Con 'completo' no se corta nada pero la foto sale
  // más pequeña.
  encuadre: {
    modo: 'recorte'
  },

  // Textos que se inyectan en los marcadores. Si la plantilla no tiene el
  // marcador, el texto de la propia diapositiva se queda como está.
  textos: {
    subtitulo: 'Su historia no termina aquí.\nPuede empezar contigo: pregunta por',
    // La franja de contacto de la plantilla ya lleva los teléfonos dibujados;
    // este texto solo se usa si la plantilla incluye el marcador {{CONTACTO}}.
    contacto: 'Contacto: 600 04 25 94 - 625 14 05 88'
  },

  // Marcadores de texto de la plantilla.
  marcadores: {
    nombre: '{{NOMBRE}}',
    subtitulo: '{{SUBTITULO}}',
    contacto: '{{CONTACTO}}',
    foto: 'FOTO'
  },

  // Casillas de datos, en orden de lectura. `titulo` es el texto alternativo
  // del grupo que forma cada casilla (icono + rótulo + valor + borde).
  celdas: [
    { clave: 'referencia', marcador: '{{REFERENCIA}}', titulo: 'CELDA_REFERENCIA', rotulo: 'Referencia' },
    { clave: 'sexo',       marcador: '{{SEXO}}',       titulo: 'CELDA_SEXO',       rotulo: 'Sexo' },
    { clave: 'tipo',       marcador: '{{TIPO}}',       titulo: 'CELDA_TIPO',       rotulo: 'Tipo' },
    { clave: 'raza',       marcador: '{{RAZA}}',       titulo: 'CELDA_RAZA',       rotulo: 'Raza' }
  ],

  // Rejilla de la tabla de datos (en puntos PostScript, A4 = 595,32 x 841,92).
  rejilla: {
    x: 104.2,
    y: 221.6,
    ancho: 193.3,
    alto: 40.75,
    columnas: 2,
    huecoX: 0,
    huecoY: 0,
    // Desvío admitido (pt) entre la rejilla real y la configurada. Por encima,
    // `diagnosticoCartel()` avisa antes de que se recoloquen las casillas.
    tolerancia: 3
  },

  // Ajuste del nombre: baja de cuerpo hasta que quepa en el ancho disponible.
  tipografia: {
    nombreTamanos: [36, 30, 24, 20],
    nombreAncho: 300,        // pt útiles junto al título
    factorAncho: 0.52        // ancho medio de un carácter de Calibri Bold (em)
  },

  // Iconos del tipo: imágenes con estos nombres en el texto alternativo.
  iconos: {
    prefijo: 'ICONO_',
    perro: 'PERRO',
    gato: 'GATO',
    otro: 'OTRO'
  },

  // Nombre del archivo y comportamiento en Drive.
  archivo: {
    sinReferencia: 'SIN-REF',
    maxLargo: 120
  },
  compartir: true,           // PDF visible para cualquiera con el enlace
  esperaLockMs: 30000
};

/** ID guardado en las propiedades del script, o '' si no hay o no se puede leer. */
function cartelPropiedad_(clave) {
  if (typeof PropertiesService === 'undefined') return '';
  try {
    return String(PropertiesService.getScriptProperties().getProperty(clave) || '').trim();
  } catch (e) {
    return '';
  }
}

/**
 * Configuración resuelta. Los IDs se leen en cada llamada (no al cargar el
 * archivo) porque `Config.gs` puede evaluarse después que este.
 */
function cartelConfig() {
  var cfg = (typeof CONFIG !== 'undefined' && CONFIG) ? CONFIG : {};
  var base = (typeof CARTEL_CONFIG !== 'undefined' && CARTEL_CONFIG) ? CARTEL_CONFIG : {};
  var out = {};
  for (var k in base) {
    if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
  }
  // Los IDs salen de Config.gs o, si esa clave no está, de las propiedades
  // del script (`crearPlantillaCartel`, `fijarPlantillaCartel`,
  // `fijarCarpetaCartel`).
  out.plantillaId = String(cfg.CARTEL_PLANTILLA_ID || '').trim() || cartelPropiedad_('CARTEL_PLANTILLA_ID');
  out.carpetaId = String(cfg.CARTEL_CARPETA_ID || '').trim() || cartelPropiedad_('CARTEL_CARPETA_ID');
  out.origenId = String(cfg.CARTEL_ORIGEN_ID || '').trim();
  out.compartir = base.compartir !== false;
  return out;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CARTEL_CONFIG: CARTEL_CONFIG, cartelConfig: cartelConfig };
}


// ============================================================================
// Cartel de adopción en PDF (antes Cartel.gs)
// ============================================================================

/**
 * Cartel de adopción en PDF · Ayuntamiento de Irun.
 *
 * Solo se genera para animales con `contrato_ayuntamiento` (los mismos que el
 * filtro «Procedencia: Ayuntamiento de Irun» del panel), que son los que tienen
 * referencia municipal.
 *
 * Flujo: se copia la presentación plantilla, se sustituyen los marcadores, se
 * quitan y recolocan las casillas vacías, se cambia el icono del tipo y se
 * inserta la foto (ya recortada por el navegador si se eligió encuadre); después se exporta a PDF, se guarda en
 * la carpeta de carteles (sustituyendo el anterior si existe) y se borra la
 * copia temporal.
 *
 * La lógica pura (`cartelPlan`, `cartelNombreArchivo`, `cartelCeldas`...) no
 * toca Drive ni Slides: se prueba en `tests/cartel.test.js`.
 *
 * CONTRATO DE LA PLANTILLA (Presentación de Google nativa, A4 vertical):
 *   · Texto con {{NOMBRE}}, y dentro de cada casilla {{REFERENCIA}}, {{SEXO}},
 *     {{TIPO}} y {{RAZA}}.
 *   · Opcionales: {{SUBTITULO}} y {{CONTACTO}} (si no están, manda el texto de
 *     la propia diapositiva; así los teléfonos dibujados no se duplican).
 *   · Un rectángulo (forma) con texto alternativo «FOTO»: ahí va la imagen,
 *     recortada al marco.
 *   · Cuatro grupos independientes (icono + rótulo + valor + borde) con texto
 *     alternativo CELDA_REFERENCIA, CELDA_SEXO, CELDA_TIPO y CELDA_RAZA. Al
 *     faltar un dato se quita el grupo y los demás se recolocan.
 *   · Imágenes ICONO_PERRO, ICONO_GATO e ICONO_OTRO dentro de la casilla de
 *     tipo; se conserva la que corresponde y se borran las otras dos.
 * `diagnosticoCartel()` comprueba todo esto y dice qué falta.
 */

// ==================== LÓGICA PURA ====================

/** Error con código, para que el frontend pueda distinguir el motivo. */
function cartelError(mensaje, codigo) {
  var err = new Error(mensaje);
  err.code = codigo || 'CARTEL_ERROR';
  return err;
}

/** ¿El animal procede del Ayuntamiento de Irun? Misma regla que el panel. */
function cartelEsAyuntamiento(animal) {
  var v = animal && animal.contrato_ayuntamiento;
  return v === true || v === 1 || v === '1' || v === 'TRUE' || v === 'true' || v === 'SI' || v === 'Si' || v === 'si';
}

/** Icono del tipo: perro, gato o genérico. */
function cartelIcono(especie) {
  var e = String(especie || '').trim().toLowerCase();
  if (e === 'perro') return 'PERRO';
  if (e === 'gato') return 'GATO';
  return 'OTRO';
}

/** Texto de una casilla en la forma en que se imprime (mayúsculas). */
function cartelMayusculas(valor) {
  return String(valor == null ? '' : valor).replace(/\s+/g, ' ').trim().toUpperCase();
}

/** Nombre de archivo seguro: [Referencia]_[Nombre].pdf. */
function cartelNombreArchivo(animal) {
  var cfg = cartelConfig();
  var ref = String((animal && animal.referencia) || '').trim();
  if (!ref) ref = (cfg.archivo && cfg.archivo.sinReferencia) || 'SIN-REF';
  var nombre = String((animal && animal.nombre) || '').trim() || 'Animal';
  var base = (ref + '_' + nombre)
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  var max = (cfg.archivo && cfg.archivo.maxLargo) || 120;
  if (base.length > max) base = base.slice(0, max).replace(/[\s.-]+$/, '');
  return base + '.pdf';
}

/**
 * Casillas del cartel con su valor ya normalizado. `visible` es falso cuando
 * no hay dato: entonces no se imprime ni el rótulo ni la casilla.
 */
function cartelCeldas(animal) {
  var cfg = cartelConfig();
  var defs = cfg.celdas || [];
  var out = [];
  for (var i = 0; i < defs.length; i++) {
    var d = defs[i];
    var bruto = d.clave === 'tipo'
      ? (animal && animal.especie)
      : (animal && animal[d.clave]);
    var valor = cartelMayusculas(bruto);
    out.push({
      clave: d.clave,
      marcador: d.marcador,
      titulo: d.titulo,
      rotulo: d.rotulo,
      valor: valor,
      visible: !!valor
    });
  }
  return out;
}

/** Ancho aproximado de un texto en Calibri Bold, en puntos. */
function cartelAnchoTexto(texto, pt) {
  var cfg = cartelConfig();
  var factor = (cfg.tipografia && cfg.tipografia.factorAncho) || 0.52;
  return String(texto || '').length * pt * factor;
}

/** Cuerpo del nombre: el mayor de la escala que quepa en el ancho útil. */
function cartelTamanoNombre(nombre) {
  var cfg = cartelConfig();
  var tamanos = (cfg.tipografia && cfg.tipografia.nombreTamanos) || [36, 30, 24, 20];
  var ancho = (cfg.tipografia && cfg.tipografia.nombreAncho) || 300;
  for (var i = 0; i < tamanos.length; i++) {
    if (cartelAnchoTexto(nombre, tamanos[i]) <= ancho) return tamanos[i];
  }
  return tamanos[tamanos.length - 1];
}

/** ID de Drive de la foto principal (campo directo o URL de Drive). */
function cartelFotoId(animal) {
  var id = String((animal && animal.foto_drive_id) || '').trim();
  if (id) return id;
  var url = String((animal && (animal.foto || animal.foto_url || animal.portada_url)) || '');
  var m = url.match(/[?&]id=([A-Za-z0-9_-]{10,})/) || url.match(/\/d\/([A-Za-z0-9_-]{10,})/);
  return m ? m[1] : '';
}

/**
 * Modelo del cartel. Todo lo que el renderizador necesita saber, ya decidido:
 * textos, casillas visibles con su posición, icono, cuerpo del nombre y nombre
 * de archivo. Sin Drive ni Slides.
 */
function cartelPlan(animal) {
  var cfg = cartelConfig();
  var a = animal || {};
  var nombre = String(a.nombre || '').replace(/\s+/g, ' ').trim();
  var celdas = cartelCeldas(a);
  var rejilla = cfg.rejilla || {};
  var columnas = Number(rejilla.columnas || 2);
  var visibles = [];
  for (var i = 0; i < celdas.length; i++) {
    if (!celdas[i].visible) continue;
    var col = visibles.length % columnas;
    var fila = Math.floor(visibles.length / columnas);
    visibles.push({
      clave: celdas[i].clave,
      titulo: celdas[i].titulo,
      marcador: celdas[i].marcador,
      valor: celdas[i].valor,
      izquierda: Number(rejilla.x || 0) + col * (Number(rejilla.ancho || 0) + Number(rejilla.huecoX || 0)),
      arriba: Number(rejilla.y || 0) + fila * (Number(rejilla.alto || 0) + Number(rejilla.huecoY || 0))
    });
  }
  return {
    nombre: nombre,
    nombrePt: cartelTamanoNombre(nombre),
    tipo: cartelIcono(a.especie),
    celdas: celdas,
    visibles: visibles,
    archivo: cartelNombreArchivo(a)
  };
}

/** Comprueba lo imprescindible antes de tocar Drive. Lanza con mensaje claro. */
function cartelValidar(animal, cfg) {
  var c = cfg || cartelConfig();
  if (!c.plantillaId) {
    throw cartelError('Falta la plantilla del cartel: define APPS_SCRIPT_CARTEL_PLANTILLA_ID en .env y regenera Config.gs, o ejecuta fijarPlantillaCartel("<id de la presentación>").', 'CARTEL_SIN_PLANTILLA');
  }
  if (!c.carpetaId) {
    throw cartelError('Falta la carpeta de carteles: define APPS_SCRIPT_CARTEL_CARPETA_ID en .env y regenera Config.gs.', 'CARTEL_SIN_CARPETA');
  }
  if (!animal || !animal.id) {
    throw cartelError('Falta el animal del que generar el cartel.', 'CARTEL_SIN_ANIMAL');
  }
  if (!cartelEsAyuntamiento(animal)) {
    throw cartelError('El cartel de adopción solo se genera para animales del Ayuntamiento de Irun.', 'CARTEL_NO_AYUNTAMIENTO');
  }
  if (!String(animal.nombre || '').trim()) {
    throw cartelError('El animal no tiene nombre: complétalo en la ficha.', 'CARTEL_SIN_NOMBRE');
  }
  // La foto puede venir del campo de la ficha o de la carpeta del animal en
  // BBDD (…/Animales/<Nombre - id>/fotos). Aquí solo se rechaza si no hay ni
  // campo ni carpeta base, para avisar antes de tocar Drive.
  if (!cartelFotoId(animal) && !cartelBaseFotos()) {
    throw cartelError('El animal no tiene foto principal: súbela en la ficha y vuelve a intentarlo.', 'CARTEL_SIN_FOTO');
  }
  return true;
}

// ==================== RENDERIZADO ====================

/**
 * Genera el PDF del cartel de un animal del Ayuntamiento.
 * Devuelve { fileId, nombre, url, carpeta, reemplazado }.
 */
function generarCartelAdopcion(animal, devolverPdf, fotoRecorte) {
  var cfg = cartelConfig();
  cartelValidar(animal, cfg);
  var plan = cartelPlan(animal);

  var lock = null;
  var bloqueado = false;
  try {
    if (typeof LockService !== 'undefined' && LockService.getScriptLock) {
      lock = LockService.getScriptLock();
      try { bloqueado = lock.tryLock(Number(cfg.esperaLockMs || 30000)); } catch (e) { bloqueado = false; }
      if (!bloqueado) {
        throw cartelError('Hay otra generación de carteles en curso: espera unos segundos y vuelve a intentarlo.', 'CARTEL_OCUPADO');
      }
    }
    return cartelRender(plan, animal, cfg, !!devolverPdf, fotoRecorte || null);
  } finally {
    if (lock && bloqueado) {
      try { lock.releaseLock(); } catch (e) { /* ya liberado */ }
    }
  }
}

/** Copia, sustituye, exporta y guarda. El borrado de la copia va en `finally`. */
function cartelRender(plan, animal, cfg, devolverPdf, fotoRecorte) {
  Logger.log('[cartel] ' + animal.id + ' · ' + plan.archivo + ' · ' + (plan.visibles.length) + ' casillas');

  var carpeta;
  try {
    carpeta = DriveApp.getFolderById(cfg.carpetaId);
  } catch (err) {
    throw cartelError('No se encuentra la carpeta de carteles en Drive. Revisa APPS_SCRIPT_CARTEL_CARPETA_ID.', 'CARTEL_CARPETA');
  }

  var foto = fotoRecorte || cartelFotoBlob(animal);
  var copia = null;
  var pdf = null;
  try {
    try {
      copia = DriveApp.getFileById(cfg.plantillaId).makeCopy('cartel-' + animal.id + '-' + new Date().getTime());
    } catch (err) {
      throw cartelError('No se puede copiar la plantilla del cartel. Revisa APPS_SCRIPT_CARTEL_PLANTILLA_ID.', 'CARTEL_PLANTILLA');
    }

    var pres;
    try {
      pres = SlidesApp.openById(copia.getId());
    } catch (err) {
      throw cartelError('La plantilla del cartel no es una Presentación de Google. Ábrela en Drive y usa «Guardar como Presentaciones de Google».', 'CARTEL_PLANTILLA_FORMATO');
    }

    cartelComprobarMarcadores(pres, cfg);
    cartelSustituirTextos(pres, plan, cfg);
    cartelAjustarNombre(pres, plan);
    cartelQuitarIconosNoUsados(pres, plan.tipo, cfg);
    cartelColocarCeldas(pres, plan, cfg);
    cartelPonerFoto(pres, foto, cfg);
    try { pres.saveAndClose(); } catch (e) { /* ya cerrada */ }

    try {
      pdf = DriveApp.getFileById(copia.getId()).getAs('application/pdf');
    } catch (err) {
      throw cartelError('No se pudo exportar el cartel a PDF: ' + err.message, 'CARTEL_PDF');
    }
  } finally {
    if (copia) {
      try { copia.setTrashed(true); } catch (e) { Logger.log('[cartel] copia no borrada: ' + e.message); }
    }
  }

  var guardado = cartelGuardarPdf(carpeta, plan.archivo, pdf, cfg);
  Logger.log('[cartel] listo · ' + plan.archivo + ' · ' + (guardado.reemplazado ? 'sustituido' : 'nuevo'));

  var generadoEn = new Date().toISOString();
  // Persiste el enlace del cartel en la fila del animal para que el botón
  // «Descargar cartel» aparezca en cualquier navegador/sesión (no solo localStorage).
  // updateSheetRow añade las columnas si no existen todavía en la hoja.
  try {
    if (typeof updateSheetRow === 'function' && CONFIG && CONFIG.sheets && CONFIG.sheets.animales) {
      updateSheetRow(CONFIG.sheets.animales, animal.id, {
        cartel_pdf_id: guardado.archivo.getId(),
        cartel_pdf_url: guardado.archivo.getUrl(),
        cartel_pdf_nombre: plan.archivo,
        cartel_generado_en: generadoEn
      });
    }
  } catch (e) { Logger.log('[cartel] no se pudo persistir el enlace: ' + e.message); }

  var resultado = {
    fileId: guardado.archivo.getId(),
    nombre: plan.archivo,
    url: guardado.archivo.getUrl(),
    carpeta: carpeta.getUrl ? carpeta.getUrl() : '',
    reemplazado: guardado.reemplazado,
    cartel_generado_en: generadoEn,
    foto_recortada: !!fotoRecorte
  };
  if (devolverPdf && pdf) {
    try { resultado.pdfBase64 = Utilities.base64Encode(pdf.getBytes()); } catch (e) { Logger.log('[cartel] base64: ' + e.message); }
  }
  return resultado;
}

/**
 * Sin `{{NOMBRE}}` el cartel saldría con el nombre de ejemplo de la plantilla
 * (el «JUNIOR» del diseño) y nadie lo notaría hasta verlo impreso: se aborta
 * antes de escribir nada. La copia temporal la borra el `finally` de siempre.
 */
function cartelComprobarMarcadores(pres, cfg) {
  var m = cfg.marcadores || {};
  var marcador = m.nombre || '{{NOMBRE}}';
  if (cartelTextosPlantilla(pres).indexOf(marcador) !== -1) return true;
  throw cartelError('La plantilla no tiene el marcador ' + marcador + ': el nombre del animal no se sustituiría y el cartel saldría con el de ejemplo. Ejecuta diagnosticoCartel().', 'CARTEL_PLANTILLA_NOMBRE');
}

/**
 * Aplica al nombre ya sustituido el cuerpo que calculó `cartelTamanoNombre`.
 * `replaceAllText` cambia el texto pero no el tamaño, así que sin esto un
 * nombre largo se sale de la caja.
 */
function cartelAjustarNombre(pres, plan) {
  var objetivo = String((plan && plan.nombre) || '').trim();
  if (!objetivo) return false;
  var diapositivas = (pres && pres.getSlides ? pres.getSlides() : []) || [];
  for (var i = 0; i < diapositivas.length; i++) {
    var formas = (diapositivas[i] && typeof diapositivas[i].getShapes === 'function') ? diapositivas[i].getShapes() : [];
    for (var j = 0; j < (formas || []).length; j++) {
      var forma = formas[j];
      if (!forma || typeof forma.getText !== 'function') continue;
      var texto = '';
      try { texto = String(forma.getText().asString() || '').trim(); } catch (e) { continue; }
      if (texto !== objetivo) continue;
      try {
        forma.getText().getRange(0, texto.length).getTextStyle().setFontSize(plan.nombrePt);
      } catch (e) {
        Logger.log('[cartel] nombre sin ajustar de cuerpo: ' + e.message);
      }
      return true;
    }
  }
  Logger.log('[cartel] no se localizó el texto del nombre para ajustar el cuerpo');
  return false;
}

/** Textos: nombre, valores de cada casilla, subtítulo y contacto si existen. */
function cartelSustituirTextos(pres, plan, cfg) {
  var m = cfg.marcadores || {};
  pres.replaceAllText(m.nombre || '{{NOMBRE}}', plan.nombre, false);
  // La plantilla puede usar «{{ICONO_TIPO}}» como marcador del icono del tipo;
  // se quita el texto (el icono real es la imagen, no este marcador).
  pres.replaceAllText('{{ICONO_TIPO}}', '', false);
  for (var i = 0; i < plan.celdas.length; i++) {
    var c = plan.celdas[i];
    if (!c.marcador) continue;
    // En plantillas con tabla (no grupos), la casilla vacía deja el rótulo
    // colgado («Raza: »); se limpia toda la celda (rótulo + marcador) antes de
    // sustituir el marcador suelto, o ya no habría nada que limpiar.
    if (!c.visible && c.rotulo) {
      pres.replaceAllText(c.rotulo + ': ' + c.marcador + ' ', '', false);
      pres.replaceAllText(c.rotulo + ': ' + c.marcador, '', false);
    }
    pres.replaceAllText(c.marcador, c.visible ? c.valor : '', false);
  }
  var textos = cfg.textos || {};
  if (textos.subtitulo) pres.replaceAllText(m.subtitulo || '{{SUBTITULO}}', textos.subtitulo, false);
  if (textos.contacto) pres.replaceAllText(m.contacto || '{{CONTACTO}}', textos.contacto, false);
}

/** Deja solo el icono del tipo que corresponde (perro, gato u otro). */
function cartelQuitarIconosNoUsados(pres, tipo, cfg) {
  var ic = cfg.iconos || {};
  var prefijo = ic.prefijo || 'ICONO_';
  var usar = prefijo + tipo;
  var posibles = [prefijo + (ic.perro || 'PERRO'), prefijo + (ic.gato || 'GATO'), prefijo + (ic.otro || 'OTRO')];
  for (var i = 0; i < posibles.length; i++) {
    if (posibles[i] === usar) continue;
    var el = cartelBuscarElemento(pres, [posibles[i]]);
    if (el) {
      try { el.remove(); } catch (e) { Logger.log('[cartel] icono no quitado: ' + e.message); }
    }
  }
}

/**
 * Quita las casillas sin dato y recoloca las demás en la rejilla, en orden de
 * lectura: sin rótulo huérfano ni hueco en medio.
 */
function cartelColocarCeldas(pres, plan, cfg) {
  for (var i = 0; i < plan.celdas.length; i++) {
    var c = plan.celdas[i];
    if (c.visible || !c.titulo) continue;
    var vacia = cartelBuscarElemento(pres, [c.titulo]);
    if (vacia) {
      try { vacia.remove(); } catch (e) { Logger.log('[cartel] casilla no quitada: ' + e.message); }
    }
  }
  for (var j = 0; j < plan.visibles.length; j++) {
    var v = plan.visibles[j];
    var el = cartelBuscarElemento(pres, [v.titulo]);
    if (!el) {
      Logger.log('[cartel] casilla sin localizar en la plantilla: ' + v.titulo);
      continue;
    }
    try {
      el.setLeft(v.izquierda);
      el.setTop(v.arriba);
    } catch (e) {
      Logger.log('[cartel] casilla no recolocada (' + v.clave + '): ' + e.message);
    }
  }
}

/** Inserta la foto recortada al marco, conservando la proporción. */
function cartelPonerFoto(pres, blob, cfg) {
  var m = cfg.marcadores || {};
  var el = cartelBuscarElemento(pres, [m.foto || 'FOTO']);
  if (!el) {
    throw cartelError('La plantilla no tiene el marco de la foto: ponle «FOTO» como texto alternativo.', 'CARTEL_PLANTILLA_FOTO');
  }
  var recorta = cartelRecortaFoto(cfg);
  // En la API real, replaceWithImage/replace viven en Shape/Image, no en el
  // PageElement: se obtiene el shape vía asShape(). En los tests, el elemento
  // simulado expone el método directamente.
  var objetivos = [el];
  try { if (typeof el.asShape === 'function') objetivos.push(el.asShape()); } catch (e) { /* no es shape */ }
  try { if (typeof el.asImage === 'function') objetivos.push(el.asImage()); } catch (e) { /* no es imagen */ }
  for (var i = 0; i < objetivos.length; i++) {
    var obj = objetivos[i];
    if (!obj) continue;
    try {
      if (typeof obj.replaceWithImage === 'function') { obj.replaceWithImage(blob, recorta); return; }
      if (typeof obj.replace === 'function') { obj.replace(blob, recorta); return; }
    } catch (err) {
      throw cartelError('No se pudo insertar la foto en el cartel: ' + err.message, 'CARTEL_FOTO');
    }
  }
  throw cartelError('El marco de la foto de la plantilla no admite imágenes.', 'CARTEL_PLANTILLA_FOTO');
}

/**
 * Encuadre de la foto: `true` recorta lo que sobra (llena el marco, centrado y
 * sin deformar); `false` la mete entera y deja bandas.
 *
 * El navegador puede enviar la foto ya recortada al marco elegido. Sin esa
 * foto se mantiene el recorte centrado de la plantilla; con 'completo' la
 * foto no se recorta.
 */
function cartelRecortaFoto(cfg) {
  var modo = String((cfg && cfg.encuadre && cfg.encuadre.modo) || 'recorte').toLowerCase();
  return modo !== 'completo';
}

/** Carpeta base de la BBDD de animales (la que contiene «Animales»). */
function cartelBaseFotos() {
  var c = (typeof CONFIG !== 'undefined' && CONFIG) || {};
  var id = String(c.DRIVE_ANIMALES_FOLDER_ID || c.DRIVE_FOTOS_FOLDER_ID || '').trim();
  return id === 'TU_CARPETA_DRIVE_ID_AQUI' ? '' : id;
}

/** `<Nombre> - <id>`, igual que `carpetaAnimalMedia` en Code.gs. */
function cartelNombreCarpetaAnimal(animal) {
  function limpiar(valor, max) {
    if (typeof _driveNombreSeguro_ === 'function') {
      try { return _driveNombreSeguro_(valor, max); } catch (e) { /* se limpia abajo */ }
    }
    return String(valor == null ? '' : valor).replace(/[\\/:*?"<>|#\[\]]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Sin nombre';
  }
  var nombre = limpiar((animal && animal.nombre) || 'Animal', 60);
  var id = limpiar((animal && animal.id) || '', 40);
  return nombre + ' - ' + id;
}

/**
 * Foto del animal guardada a mano en su carpeta de BBDD
 * (…/Animales/<Nombre - id>/fotos), para las fichas sin `foto_drive_id`.
 * Solo lee: no crea carpetas.
 */
function cartelFotoEnCarpeta(animal) {
  var base = cartelBaseFotos();
  if (!base || !animal || !animal.id) return null;
  try {
    var raiz = DriveApp.getFolderById(base);
    var animales = raiz.getFoldersByName('Animales');
    if (!animales.hasNext()) return null;
    var fichas = animales.next().getFoldersByName(cartelNombreCarpetaAnimal(animal));
    if (!fichas.hasNext()) return null;
    var ficha = fichas.next();
    var fotos = ficha.getFoldersByName('fotos');
    var destino = fotos.hasNext() ? fotos.next() : ficha;
    var elegida = cartelPortadaDeCarpeta(destino);
    if (!elegida && destino !== ficha) elegida = cartelPortadaDeCarpeta(ficha);
    if (elegida) {
      Logger.log('[cartel] foto de la carpeta BBDD: ' + elegida.getId() + ' · ' + elegida.getName());
      return elegida;
    }
  } catch (err) {
    Logger.log('[cartel] no se pudo leer la carpeta del animal: ' + err.message);
  }
  return null;
}

/**
 * ¿El archivo se llama «portada»? Sin extensión, sin acentos y sin distinguir
 * mayúsculas; admite sufijos («Portada (1).jpg», «portada-perro.jpg»).
 */
function cartelEsPortada(nombre) {
  var limpio = cartelSinAcentos(String(nombre || '').replace(/\.[a-z0-9]+$/i, '')).trim();
  if (!limpio) return false;
  if (limpio === 'portada') return true;
  return /^portada[ _(.-]/.test(limpio);
}

/**
 * Foto de una carpeta: la «portada» si existe; si no, la imagen más reciente.
 * Así una ficha con varias fotos no elige una al azar.
 */
function cartelPortadaDeCarpeta(carpeta) {
  if (!carpeta || typeof carpeta.getFiles !== 'function') return null;
  var portada = null;
  var reciente = null;
  var cuando = -1;
  var archivos = carpeta.getFiles();
  while (archivos.hasNext()) {
    var f = archivos.next();
    var tipo = String(f.getMimeType ? f.getMimeType() : '').toLowerCase();
    if (tipo.indexOf('image/') !== 0) continue;
    if (!portada && cartelEsPortada(f.getName ? f.getName() : '')) portada = f;
    var fecha = 0;
    try { fecha = new Date(f.getLastUpdated ? f.getLastUpdated() : 0).getTime(); } catch (e) { fecha = 0; }
    if (isNaN(fecha)) fecha = 0;
    if (fecha >= cuando) {
      cuando = fecha;
      reciente = f;
    }
  }
  return portada || reciente;
}

/** Archivo de la foto: campo de la ficha, URL de Drive o carpeta de BBDD. */
function cartelArchivoFoto(animal) {
  var id = cartelFotoId(animal);
  if (id) {
    try {
      return DriveApp.getFileById(id);
    } catch (err) {
      Logger.log('[cartel] la foto ' + id + ' no abre (' + err.message + '): se busca en la carpeta del animal');
    }
  }
  var enCarpeta = cartelFotoEnCarpeta(animal);
  if (enCarpeta) return enCarpeta;
  if (id) {
    throw cartelError('No se encuentra la foto del animal en Drive. Vuelve a subirla en la ficha.', 'CARTEL_FOTO');
  }
  throw cartelError('El animal no tiene foto principal: súbela en la ficha o guárdala en su carpeta de fotos.', 'CARTEL_SIN_FOTO');
}

/**
 * Proporción del marco de la foto en la plantilla. El navegador la usa para
 * recortar la imagen antes de enviarla. No modifica la plantilla.
 */
function cartelMarcoInfo() {
  var cfg = cartelConfig();
  if (!cfg.plantillaId) {
    throw cartelError('Falta la plantilla del cartel: define APPS_SCRIPT_CARTEL_PLANTILLA_ID en .env.', 'CARTEL_SIN_PLANTILLA');
  }
  var pres;
  try {
    pres = SlidesApp.openById(cfg.plantillaId);
  } catch (err) {
    throw cartelError('No se puede abrir la plantilla del cartel para medir la foto.', 'CARTEL_PLANTILLA');
  }
  var m = cfg.marcadores || {};
  var el = cartelBuscarElemento(pres, [m.foto || 'FOTO']);
  var ancho = el && el.getWidth ? Number(el.getWidth()) : 0;
  var alto = el && el.getHeight ? Number(el.getHeight()) : 0;
  if (!(ancho > 0) || !(alto > 0)) {
    throw cartelError('No se encuentra el marco de la foto en la plantilla.', 'CARTEL_PLANTILLA_FOTO');
  }
  return { ancho: ancho, alto: alto, ratio: ancho / alto };
}

/** Recorta la foto desde el punto elegido y la devuelve como imagen JPEG. */
function cartelBlobRecorte_(base64) {
  var texto = String(base64 || '').trim();
  if (!texto) return null;
  if (texto.indexOf('data:') === 0) texto = texto.replace(/^data:[^;]+;base64,/, '');
  if (!texto) return null;
  if (texto.length > 9 * 1024 * 1024) {
    throw cartelError('La foto recortada es demasiado grande para el cartel.', 'CARTEL_FOTO_TAMANO');
  }
  var bytes;
  try {
    bytes = Utilities.base64Decode(texto);
  } catch (err) {
    throw cartelError('La foto recortada no es válida.', 'CARTEL_FOTO_FORMATO');
  }
  if (!bytes || bytes.length < 256) {
    throw cartelError('La foto recortada está vacía o no es válida.', 'CARTEL_FOTO_FORMATO');
  }
  return Utilities.newBlob(bytes, 'image/jpeg', 'foto-cartel.jpg');
}

/** Bytes de la foto principal, con los formatos que Slides acepta. */
function cartelFotoBlob(animal) {
  var file = cartelArchivoFoto(animal);
  var tipo = String(file.getMimeType ? file.getMimeType() : '').toLowerCase();
  var validos = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];
  if (tipo && validos.indexOf(tipo) === -1) {
    throw cartelError('La foto está en un formato que el cartel no admite (' + tipo + '). Súbela en JPG o PNG.', 'CARTEL_FOTO_FORMATO');
  }
  var blob = file.getBlob();
  var bytes = blob.getBytes();
  if (bytes.length > 50 * 1024 * 1024) {
    throw cartelError('La foto supera los 50 MB que admite el cartel.', 'CARTEL_FOTO_TAMANO');
  }
  return blob;
}

/** Sobrescribe el contenido binario de un PDF ya existente (setContent solo sirve para texto). */
function cartelSobrescribirContenido_(fileId, blob) {
  if (typeof UrlFetchApp === 'undefined' || typeof ScriptApp === 'undefined' || !ScriptApp.getOAuthToken) {
    throw cartelError('No se puede sobrescribir el PDF: falta la API de Drive.', 'CARTEL_PDF');
  }
  var url = 'https://www.googleapis.com/upload/drive/v3/files/' + encodeURIComponent(fileId) + '?uploadType=media';
  var respuesta = UrlFetchApp.fetch(url, {
    method: 'patch',
    contentType: 'application/pdf',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: blob.getBytes(),
    muteHttpExceptions: true
  });
  var codigo = respuesta.getResponseCode();
  if (codigo < 200 || codigo >= 300) {
    throw cartelError('No se pudo sobrescribir el PDF (' + codigo + ').', 'CARTEL_PDF');
  }
}

/** Guarda el PDF: si ya existe uno con el mismo nombre, lo elimina y crea uno
 * nuevo. Así Drive recibe un PDF real (el PATCH uploadType=media dejaba a veces
 * el fichero vacío/corrupto). El enlace se actualiza en la ficha del animal tras
 * guardar, así que no dependemos de conservar el fileId anterior. */
function cartelGuardarPdf(carpeta, nombre, blob, cfg) {
  var existentes = carpeta.getFilesByName(nombre);
  var archivo = null;
  var reemplazado = false;
  if (existentes.hasNext()) {
    var anterior = existentes.next();
    try { anterior.setTrashed(true); } catch (e) { Logger.log('[cartel] no se pudo retirar PDF anterior: ' + e.message); }
    reemplazado = true;
  }
  archivo = carpeta.createFile(blob.setName(nombre));
  if (cfg.compartir) {
    try {
      archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e) {
      Logger.log('[cartel] PDF sin compartir: ' + e.message);
    }
  }
  return { archivo: archivo, reemplazado: reemplazado };
}

/** Busca un elemento por su texto alternativo (título) en toda la presentación. */
function cartelBuscarElemento(pres, titulos) {
  if (!pres || !pres.getSlides) return null;
  var diapositivas = pres.getSlides() || [];
  for (var i = 0; i < diapositivas.length; i++) {
    var el = cartelBuscarEnElementos(diapositivas[i].getPageElements ? diapositivas[i].getPageElements() : [], titulos);
    if (el) return el;
  }
  return null;
}

function cartelBuscarEnElementos(elementos, titulos) {
  for (var i = 0; i < (elementos || []).length; i++) {
    var el = elementos[i];
    // El texto alternativo puede estar en el Título, en la Descripción (donde
    // lo pone la mayoría de usuarios) o en ambos: en Slides el Título se rellena
    // solo con el nombre del archivo al insertar la imagen y no se vacía al
    // editar la Descripción, así que hay que mirar los dos campos, no solo uno.
    var candidatos = [];
    try { candidatos.push(String(el.getTitle ? el.getTitle() : '')); } catch (e) { /* sin título */ }
    try { candidatos.push(String(el.getDescription ? el.getDescription() : '')); } catch (e) { /* sin descripción */ }
    candidatos = candidatos.map(function (c) { return String(c || '').trim(); }).filter(function (c) { return c; });
    var coincide = false;
    for (var ci = 0; ci < candidatos.length && !coincide; ci++) {
      var candNorm = candidatos[ci].toLowerCase();
      for (var ti = 0; ti < (titulos || []).length && !coincide; ti++) {
        var term = String(titulos[ti] || '').trim();
        if (!term) continue;
        var termNorm = term.toLowerCase();
        if (candNorm === termNorm || candNorm.indexOf(termNorm) !== -1) coincide = true;
      }
    }
    if (coincide) return el;
    // Texto del shape (la plantilla puede usar «{{FOTO}}» en vez de alt text).
    var textoEl = '';
    try {
      if (typeof el.asShape === 'function') {
        var sh = el.asShape();
        if (sh && typeof sh.getText === 'function') {
          var tr = sh.getText();
          textoEl = (tr && typeof tr.asString === 'function') ? tr.asString() : String(tr);
        }
      } else if (typeof el.getText === 'function') {
        var tr2 = el.getText();
        textoEl = (tr2 && typeof tr2.asString === 'function') ? tr2.asString() : String(tr2);
      }
    } catch (e) { textoEl = ''; }
    textoEl = String(textoEl || '').trim();
    for (var t = 0; t < (titulos || []).length; t++) {
      var term = String(titulos[t] || '').trim();
      if (!term) continue;
      if (textoEl === term || textoEl === '{{' + term + '}}') return el;
    }
    if (el.getChildren) {
      var hijo = cartelBuscarEnElementos(el.getChildren(), titulos);
      if (hijo) return hijo;
    }
  }
  return null;
}

// ==================== ENTRADA DEL ENDPOINT ====================

/** Lee el animal de la hoja y genera su cartel. Solo animales del Ayuntamiento. */
/** Filas de la hoja de animales; falla con código claro si no hay hoja. */
function cartelFilasAnimales_() {
  if (typeof readSheet !== 'function' || !CONFIG.sheets || !CONFIG.sheets.animales) {
    throw cartelError('No hay hoja de animales configurada.', 'CARTEL_SIN_HOJA');
  }
  return readSheet(CONFIG.sheets.animales) || [];
}

/**
 * Animal de la hoja por id, referencia del Ayuntamiento o nombre exacto (sin
 * distinguir mayúsculas). `null` si no está.
 */
function cartelBuscarAnimal_(filas, busqueda) {
  var q = String(busqueda || '').trim();
  if (!q) return null;
  var buscado = q.toLowerCase();
  var lista = filas || [];
  for (var i = 0; i < lista.length; i++) {
    var a = lista[i];
    if (String(a.id) === q) return a;
    if (String(a.referencia || '').trim() === q) return a;
    if (String(a.nombre || '').trim().toLowerCase() === buscado) return a;
  }
  return null;
}

/** Guarda un ID en las propiedades del script; si no se puede, no sigue. */
function cartelGuardarPropiedad_(clave, id, que) {
  try {
    PropertiesService.getScriptProperties().setProperty(clave, id);
  } catch (e) {
    throw cartelError('No se pudo guardar ' + que + ' en las propiedades del script: ' + e.message, 'CARTEL_PROPIEDADES');
  }
  return id;
}

function cartelGenerarDesdeId(animalId, devolverPdf, fotoRecorte) {
  var id = String(animalId || '').trim();
  if (!id) throw cartelError('Falta el animal del que generar el cartel.', 'CARTEL_SIN_ANIMAL');
  var animal = cartelBuscarAnimal_(cartelFilasAnimales_(), id);
  if (!animal) {
    throw cartelError('Animal no encontrado (id ' + id + '). Recarga la lista.', 'CARTEL_NO_ENCONTRADO');
  }
  return generarCartelAdopcion(animal, !!devolverPdf, fotoRecorte);
}

// ==================== DIAGNÓSTICO DE LA PLANTILLA ====================

/**
 * Comprueba la plantilla sin generar ningún cartel: tamaño A4, marcadores,
 * marco de la foto, casillas e iconos. Se ejecuta a mano desde el editor de
 * Apps Script y deja el resultado en el registro.
 */
function diagnosticoCartel(plantillaId) {
  var cfg = cartelConfig();
  if (plantillaId) cfg.plantillaId = String(plantillaId);
  var r = { ok: true, problemas: [], avisos: [], datos: {} };
  function problema(m) { r.problemas.push(m); r.ok = false; }
  function aviso(m) { r.avisos.push(m); }

  if (!cfg.plantillaId) problema('Falta APPS_SCRIPT_CARTEL_PLANTILLA_ID.');
  if (!cfg.carpetaId) problema('Falta APPS_SCRIPT_CARTEL_CARPETA_ID.');

  if (cfg.carpetaId) {
    try {
      var carpeta = DriveApp.getFolderById(cfg.carpetaId);
      r.datos.carpeta = carpeta.getName();
    } catch (e) {
      problema('No se accede a la carpeta de carteles: ' + e.message);
    }
  }

  if (!cfg.plantillaId) {
    Logger.log(JSON.stringify(r, null, 2));
    return r;
  }

  var pres = null;
  try {
    pres = SlidesApp.openById(cfg.plantillaId);
  } catch (e) {
    problema('La plantilla no abre como Presentación de Google: conviértela y actualiza el ID.');
  }
  if (!pres) {
    Logger.log(JSON.stringify(r, null, 2));
    return r;
  }

  try {
    var ancho = pres.getPageWidth();
    var alto = pres.getPageHeight();
    r.datos.tamano = { ancho: ancho, alto: alto };
    if (Math.abs(ancho - 595.32) > 2 || Math.abs(alto - 841.92) > 2) {
      problema('La plantilla no es A4 vertical (mide ' + ancho.toFixed(1) + ' x ' + alto.toFixed(1) + ' pt).');
    }
  } catch (e) {
    aviso('No se pudo leer el tamaño de la plantilla: ' + e.message);
  }

  // Una TABLA no se puede quitar ni recolocar: las casillas tienen que ser grupos.
  var tipos = cartelTiposElementos(pres);
  r.datos.elementos = tipos;
  if (tipos.TABLE) {
    aviso('La tabla de datos es un elemento TABLA (' + tipos.TABLE + '): para quitar las casillas vacías hay que convertirla en cuatro grupos, cada uno con su alt-title CELDA_*.');
  }

  var textos = cartelTextosPlantilla(pres);
  var marcadores = [cfg.marcadores.nombre];
  for (var i = 0; i < (cfg.celdas || []).length; i++) marcadores.push(cfg.celdas[i].marcador);
  for (var j = 0; j < marcadores.length; j++) {
    if (!marcadores[j]) continue;
    if (textos.indexOf(marcadores[j]) === -1) problema('Falta el marcador ' + marcadores[j] + '.');
  }

  if (!cartelBuscarElemento(pres, [cfg.marcadores.foto || 'FOTO'])) {
    problema('Falta el marco de la foto (texto alternativo «FOTO»).');
  }

  // Rejilla real: dónde están de verdad las cuatro casillas. Si no coinciden
  // con `CARTEL_CONFIG.rejilla`, recolocarlas las movería de sitio.
  var medidas = [];
  for (var k = 0; k < (cfg.celdas || []).length; k++) {
    var celda = cfg.celdas[k];
    var elemento = cartelBuscarElemento(pres, [celda.titulo]);
    if (!elemento) {
      aviso('La casilla ' + celda.titulo + ' no tiene ese texto alternativo: no se podrá quitar ni recolocar.');
      continue;
    }
    var m = { clave: celda.titulo, indice: k, izquierda: 0, arriba: 0, ancho: 0, alto: 0 };
    try {
      m.izquierda = Number(elemento.getLeft ? elemento.getLeft() : 0);
      m.arriba = Number(elemento.getTop ? elemento.getTop() : 0);
      m.ancho = Number(elemento.getWidth ? elemento.getWidth() : 0);
      m.alto = Number(elemento.getHeight ? elemento.getHeight() : 0);
    } catch (e) { /* sin geometría */ }
    if (m.izquierda || m.arriba) medidas.push(m);
  }
  if (medidas.length) {
    var revision = cartelRevisarRejilla(medidas, cfg.rejilla, cfg.rejilla && cfg.rejilla.tolerancia);
    r.datos.rejilla = revision;
    revision.problemas.forEach(problema);
  }

  var iconos = cfg.iconos || {};
  var prefijo = iconos.prefijo || 'ICONO_';
  ['PERRO', 'GATO', 'OTRO'].forEach(function (t) {
    if (!cartelBuscarElemento(pres, [prefijo + t])) aviso('Falta el icono ' + prefijo + t + '.');
  });

  // Fotos: de dónde salen y cuántas fichas dependen de la carpeta BBDD.
  try {
    var base = cartelBaseFotos();
    r.datos.carpetaAnimales = base || null;
    if (base) {
      try { r.datos.carpetaAnimalesNombre = DriveApp.getFolderById(base).getName(); }
      catch (e) { problema('No se accede a la carpeta de animales (' + base + '): ' + e.message); }
    } else {
      aviso('Sin DRIVE_ANIMALES_FOLDER_ID: la foto tiene que venir del campo de la ficha.');
    }
    if (typeof readSheet === 'function' && CONFIG.sheets && CONFIG.sheets.animales) {
      var filas = readSheet(CONFIG.sheets.animales) || [];
      var disponibles = 0;
      var sinCampo = 0;
      filas.forEach(function (a) {
        if (String(a.estado || '').toLowerCase() !== 'disponible' || !cartelEsAyuntamiento(a)) return;
        disponibles++;
        if (!cartelFotoId(a)) sinCampo++;
      });
      r.datos.animales = { disponiblesAyuntamiento: disponibles, sinFotoEnFicha: sinCampo };
      if (sinCampo) {
        aviso(sinCampo + ' de ' + disponibles + ' animales disponibles del Ayuntamiento no tienen foto_drive_id: se buscarán en su carpeta de BBDD.');
      }
    }
  } catch (e) {
    aviso('No se pudieron revisar las fotos: ' + e.message);
  }

  Logger.log(JSON.stringify(r, null, 2));
  return r;
}

/** Todo el texto de la presentación, para comprobar marcadores. */
function cartelTextosPlantilla(pres) {
  var salida = [];
  (pres.getSlides() || []).forEach(function (diapo) {
    (diapo.getPageElements() || []).forEach(function (el) {
      cartelTextoDeElemento(el, salida);
    });
  });
  return salida.join('\n');
}

function cartelTextoDeElemento(el, salida) {
  if (!el) return;
  // Los shapes exponen el texto vía asShape().getText(), no vía getText() del
  // PageElement (que no existe en la API real). En los tests, los elementos
  // simulados exponen getText() directamente, así que se prueba primero la
  // vía real y se cae a la simulada.
  var textoShape = null;
  try {
    if (typeof el.asShape === 'function') {
      var sh = el.asShape();
      if (sh && typeof sh.getText === 'function') {
        var tr = sh.getText();
        textoShape = (tr && typeof tr.asString === 'function') ? tr.asString() : String(tr);
      }
    }
  } catch (e) { /* sin texto real */ }
  if (textoShape == null && typeof el.getText === 'function') {
    try {
      var tr2 = el.getText();
      textoShape = (tr2 && typeof tr2.asString === 'function') ? tr2.asString() : String(tr2);
    } catch (e) { /* sin texto */ }
  }
  if (textoShape != null) salida.push(textoShape);
  // Las tablas no exponen el texto de sus celdas vía getText() del elemento:
  // se recorren celda por celda. getText() de una celda devuelve un TextRange,
  // así que hay que llamar a .asString().
  try {
    if (el.getPageElementType && String(el.getPageElementType()) === 'TABLE' && typeof el.asTable === 'function') {
      var tabla = el.asTable();
      var filas = tabla.getNumRows();
      var cols = tabla.getNumColumns();
      for (var r = 0; r < filas; r++) {
        for (var c = 0; c < cols; c++) {
          try {
            var celdaTr = tabla.getCell(r, c).getText();
            var celdaTxt = (celdaTr && typeof celdaTr.asString === 'function') ? celdaTr.asString() : String(celdaTr);
            salida.push(celdaTxt);
          } catch (e) { /* sin texto */ }
        }
      }
    }
  } catch (e) { /* no es tabla */ }
  if (el.getChildren) {
    (el.getChildren() || []).forEach(function (hijo) { cartelTextoDeElemento(hijo, salida); });
  }
}

/**
 * Vuelca en el registro todo lo que GAS ve en la plantilla: tipo, título
 * (alt text), descripción, texto y geometría de cada elemento, más las celdas
 * de las tablas. Sirve para diagnosticar por qué un marcador o etiqueta no se
 * detecta. Se ejecuta a mano desde el editor:
 *   cartelVolcarPlantilla()            // usa la plantilla fijada
 *   cartelVolcarPlantilla('<id>')      // otra presentación
 */
function cartelVolcarPlantilla(plantillaId) {
  var cfg = cartelConfig();
  var id = String(plantillaId || cfg.plantillaId || '').trim();
  if (!id) {
    Logger.log('[cartel] sin ID de plantilla');
    return '';
  }
  var pres = null;
  try { pres = SlidesApp.openById(id); }
  catch (e) { Logger.log('[cartel] no abre: ' + e.message); return ''; }
  var out = [];
  out.push('=== PLANTILLA ' + id + ' · ' + pres.getPageWidth().toFixed(1) + ' x ' + pres.getPageHeight().toFixed(1) + ' pt ===');
  var diapos = pres.getSlides() || [];
  diapos.forEach(function (diapo, si) {
    out.push('--- diapositiva ' + (si + 1) + ' ---');
    (diapo.getPageElements() || []).forEach(function (el) { cartelVolcarElemento(el, out, 0); });
  });
  try { pres.saveAndClose(); } catch (e) { /* ya cerrada */ }
  var texto = out.join('\n');
  Logger.log(texto);
  return texto;
}

function cartelVolcarElemento(el, out, nivel) {
  if (!el) return;
  var pad = '';
  for (var i = 0; i < nivel; i++) pad += '  ';
  var tipo = '';
  try { tipo = String(el.getPageElementType ? el.getPageElementType() : ''); } catch (e) { tipo = '?'; }
  var titulo = '', desc = '', texto = '';
  try { titulo = String(el.getTitle ? el.getTitle() : ''); } catch (e) { titulo = ''; }
  try { desc = String(el.getDescription ? el.getDescription() : ''); } catch (e) { desc = ''; }
  try {
    if (typeof el.asShape === 'function') {
      var sh2 = el.asShape();
      if (sh2 && typeof sh2.getText === 'function') {
        var tr2 = sh2.getText();
        texto = (tr2 && typeof tr2.asString === 'function') ? tr2.asString() : String(tr2);
      }
    } else if (typeof el.getText === 'function') {
      var tr3 = el.getText();
      texto = (tr3 && typeof tr3.asString === 'function') ? tr3.asString() : String(tr3);
    }
  } catch (e) { texto = ''; }
  var geo = '';
  try { geo = 'left=' + Number(el.getLeft()).toFixed(1) + ' top=' + Number(el.getTop()).toFixed(1) + ' w=' + Number(el.getWidth()).toFixed(1) + ' h=' + Number(el.getHeight()).toFixed(1); } catch (e) { geo = ''; }
  out.push(pad + '[' + tipo + '] title="' + titulo + '" desc="' + desc + '" text="' + texto.replace(/\n/g, '\\n').slice(0, 120) + '" ' + geo);
  // Tablas: volcar celdas
  try {
    if (tipo === 'TABLE' && typeof el.asTable === 'function') {
      var t = el.asTable();
      var fr = t.getNumRows();
      var fc = t.getNumColumns();
      for (var r = 0; r < fr; r++) {
        var fila = [];
        for (var c = 0; c < fc; c++) {
          try {
            var ctr = t.getCell(r, c).getText();
            var cstr = (ctr && typeof ctr.asString === 'function') ? ctr.asString() : String(ctr);
            fila.push('"' + cstr.replace(/\n/g, ' ') + '"');
          } catch (e) { fila.push('?'); }
        }
        out.push(pad + '  fila ' + (r + 1) + ': ' + fila.join(' | '));
      }
    }
  } catch (e) { /* no es tabla */ }
  if (el.getChildren) {
    (el.getChildren() || []).forEach(function (hijo) { cartelVolcarElemento(hijo, out, nivel + 1); });
  }
}

// ==================== PREPARACIÓN DE LA PLANTILLA ====================

var CARTEL_TIPO_SLIDES = 'application/vnd.google-apps.presentation';

/**
 * Lleva la plantilla a una Presentación de Google NATIVA, que es lo único que
 * `SlidesApp.openById` puede abrir. Un .pptx subido a Drive no sirve en su
 * sitio: hay que convertirlo y quedarse con la copia.
 *
 * Se ejecuta a mano una vez desde el editor. Deja el ID nuevo en las
 * propiedades del script, así que `cartelConfig()` ya lo usa sin copiar nada.
 */
function crearPlantillaCartel(origenId) {
  var cfg = cartelConfig();
  var id = String(origenId || cfg.origenId || cfg.plantillaId || '').trim();
  if (!id) {
    throw cartelError('Falta el ID del archivo de origen: pásalo como argumento o define APPS_SCRIPT_CARTEL_ORIGEN_ID.', 'CARTEL_SIN_ORIGEN');
  }
  var origen;
  try {
    origen = DriveApp.getFileById(id);
  } catch (e) {
    throw cartelError('No se encuentra el archivo de origen (' + id + '). Revisa el enlace.', 'CARTEL_ORIGEN');
  }
  var nombre = 'Cartel adopción · plantilla';
  var nueva = null;
  var via = '';

  if (String(origen.getMimeType()) === CARTEL_TIPO_SLIDES) {
    nueva = origen.makeCopy(nombre);
    via = 'copia directa (ya era nativa)';
  } else {
    // Único camino que convierte un .pptx: files.copy de la API de Drive con el
    // mimeType destino en el cuerpo. `getAs` se probó y no sirve (Drive lanza
    // «Converting from …presentationml.presentation to …google-apps.presentation
    // is not supported»), y el servicio avanzado de Drive es la misma llamada
    // con otra sintaxis: no aporta una vía alternativa, así que no está.
    nueva = cartelCopiarComoSlides_(origen, nombre, cartelPrimerPadreId_(origen));
    if (nueva) via = 'API de Drive (files.copy)';

    if (!nueva) {
      throw cartelError('Drive no ha convertido el archivo a Presentación de Google. Ábrelo en Drive y usa «Archivo → Guardar como Presentaciones de Google»; después ejecuta crearPlantillaCartel con el ID de la copia.', 'CARTEL_CONVERSION');
    }
  }

  // Comprobación real: una Presentación nativa se abre con SlidesApp. Si no
  // abre, la conversión no ha servido y no se deja un archivo roto por ahí.
  var info = cartelInspeccionarPlantilla_(nueva.getId());
  if (!info.ok) {
    try { nueva.setTrashed(true); } catch (e) { /* sin permisos para borrar */ }
    throw cartelError('El archivo creado no abre como Presentación de Google (' + info.error + '). Se ha apartado a la papelera; conviértelo a mano y pasa el ID nuevo.', 'CARTEL_CONVERSION');
  }

  try {
    PropertiesService.getScriptProperties().setProperty('CARTEL_PLANTILLA_ID', nueva.getId());
  } catch (e) { /* sin propiedades: se copia a mano en .env */ }

  Logger.log('[cartel] plantilla nativa por ' + via + ': ' + nueva.getId());
  Logger.log('[cartel] ' + nueva.getUrl());
  Logger.log('[cartel] comprobada: ' + info.diapositivas + ' diapositiva(s), ' + Number(info.ancho || 0).toFixed(1) + ' x ' + Number(info.alto || 0).toFixed(1) + ' pt');
  Logger.log('[cartel] ya se usa sola; para fijarla, APPS_SCRIPT_CARTEL_PLANTILLA_ID=' + nueva.getId());
  return nueva.getId();
}

/** Primer padre del archivo (para dejar la copia al lado), o '' si no se sabe. */
function cartelPrimerPadreId_(archivo) {
  try {
    var padres = archivo.getParents ? archivo.getParents() : null;
    if (padres && padres.hasNext && padres.hasNext()) return String(padres.next().getId() || '');
  } catch (e) { /* sin padres accesibles */ }
  return '';
}

/**
 * Copia un archivo de Office como Presentación nativa con la API de Drive v3:
 * `POST /drive/v3/files/{id}/copy` con `mimeType` destino en el cuerpo. Es la
 * conversión que Google documenta y la que funciona con .pptx.
 * Devuelve el File nuevo o null (la causa queda en el registro).
 */
function cartelCopiarComoSlides_(origen, nombre, carpetaId) {
  if (typeof UrlFetchApp === 'undefined' || typeof ScriptApp === 'undefined' || !ScriptApp.getOAuthToken) return null;
  var cuerpo = { name: nombre, mimeType: CARTEL_TIPO_SLIDES };
  if (carpetaId) cuerpo.parents = [carpetaId];
  var url = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(origen.getId()) +
    '/copy?supportsAllDrives=true&fields=id,name,mimeType';
  var respuesta;
  try {
    respuesta = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      payload: JSON.stringify(cuerpo),
      muteHttpExceptions: true
    });
  } catch (e) {
    Logger.log('[cartel] files.copy no responde: ' + e.message);
    return null;
  }
  var codigo = respuesta.getResponseCode();
  if (codigo !== 200) {
    Logger.log('[cartel] files.copy ' + codigo + ': ' + String(respuesta.getContentText()).slice(0, 300));
    return null;
  }
  var datos = {};
  try { datos = JSON.parse(respuesta.getContentText() || '{}'); } catch (e) { datos = {}; }
  if (!datos.id) return null;
  if (String(datos.mimeType || '') !== CARTEL_TIPO_SLIDES) {
    Logger.log('[cartel] files.copy devolvió ' + datos.mimeType + ' en vez de una Presentación');
    try { DriveApp.getFileById(datos.id).setTrashed(true); } catch (e) { /* ya no está */ }
    return null;
  }
  try {
    return DriveApp.getFileById(datos.id);
  } catch (e) {
    Logger.log('[cartel] no se lee la copia ' + datos.id + ': ' + e.message);
    return null;
  }
}

/**
 * Compara la rejilla real de las casillas con la configurada, antes de que
 * `cartelColocarCeldas` las mueva.
 *
 * Devuelve `{ ok, problemas, esperado, medidas, sugerencia }`. Si la plantilla
 * no está donde dice la configuración, `sugerencia` trae los valores medidos
 * para copiarlos en `CARTEL_CONFIG.rejilla` (o para no mover nada).
 */
function cartelRevisarRejilla(medidas, rejilla, tolerancia) {
  var r = rejilla || {};
  var tol = typeof tolerancia === 'number' ? tolerancia : 3;
  var columnas = Math.max(1, Number(r.columnas || 2));
  var ancho = Number(r.ancho || 0);
  var alto = Number(r.alto || 0);
  var x = Number(r.x || 0);
  var y = Number(r.y || 0);
  var huecoX = Number(r.huecoX || 0);
  var huecoY = Number(r.huecoY || 0);
  var salida = {
    ok: true,
    problemas: [],
    esperado: { x: x, y: y, ancho: ancho, alto: alto, columnas: columnas },
    medidas: [],
    sugerencia: null
  };
  var numero = function (v) { var n = Number(v); return isNaN(n) ? 0 : n; };
  var redondear = function (v) { return Math.round(v * 10) / 10; };

  (medidas || []).forEach(function (m) {
    var izquierda = numero(m.izquierda);
    var arriba = numero(m.arriba);
    var anchoReal = numero(m.ancho);
    var altoReal = numero(m.alto);
    salida.medidas.push({ clave: m.clave, izquierda: redondear(izquierda), arriba: redondear(arriba), ancho: redondear(anchoReal), alto: redondear(altoReal) });

    var indice = numero(m.indice);
    var columna = indice % columnas;
    var fila = Math.floor(indice / columnas);
    var esperadoX = x + columna * (ancho + huecoX);
    var esperadoY = y + fila * (alto + huecoY);

    if (Math.abs(izquierda - esperadoX) > tol || Math.abs(arriba - esperadoY) > tol) {
      salida.ok = false;
      salida.problemas.push(m.clave + ' está en (' + redondear(izquierda) + ', ' + redondear(arriba) + ') y la rejilla configurada la espera en (' + redondear(esperadoX) + ', ' + redondear(esperadoY) + ').');
    }
    if (ancho && alto && (Math.abs(anchoReal - ancho) > tol || Math.abs(altoReal - alto) > tol)) {
      salida.ok = false;
      salida.problemas.push(m.clave + ' mide ' + redondear(anchoReal) + ' × ' + redondear(altoReal) + ' pt y la rejilla es ' + redondear(ancho) + ' × ' + redondear(alto) + ' pt: al recolocarla quedarían huecos o solapes.');
    }
  });

  // Valores medidos, para poder corregir la configuración sin medir a mano.
  if (salida.medidas.length) {
    var izquierdas = salida.medidas.map(function (m) { return m.izquierda; });
    var arribas = salida.medidas.map(function (m) { return m.arriba; });
    salida.sugerencia = {
      x: Math.min.apply(null, izquierdas),
      y: Math.min.apply(null, arribas),
      ancho: salida.medidas[0].ancho,
      alto: salida.medidas[0].alto,
      huecoX: salida.medidas.length > 1 ? redondear(salida.medidas[1].izquierda - (salida.medidas[0].izquierda + salida.medidas[0].ancho)) : huecoX,
      huecoY: salida.medidas.length > columnas ? redondear(salida.medidas[columnas].arriba - (salida.medidas[0].arriba + salida.medidas[0].alto)) : huecoY
    };
  }

  return salida;
}

/** Abre la presentación para comprobar que la conversión es real. */
function cartelInspeccionarPlantilla_(id) {
  try {
    var pres = SlidesApp.openById(id);
    var diapositivas = (pres.getSlides() || []).length;
    var ancho = pres.getPageWidth();
    var alto = pres.getPageHeight();
    try { pres.saveAndClose(); } catch (e) { /* ya cerrada */ }
    return { ok: true, diapositivas: diapositivas, ancho: ancho, alto: alto };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/**
 * Fija una plantilla YA convertida, sin volver a convertirla: comprueba que
 * abre como Presentación y la guarda en las propiedades del script, que es lo
 * que lee `cartelConfig()` cuando `Config.gs` no la trae.
 *
 * Sirve para cuando la presentación nativa se ha creado a mano en Drive
 * («Guardar como Presentaciones de Google»): el ID de la URL
 * `/presentation/d/<ID>/edit` es todo lo que hace falta.
 */
function fijarPlantillaCartel(plantillaId) {
  var id = String(plantillaId || '').trim();
  if (!id) {
    throw cartelError('Pasa el ID de la Presentación: fijarPlantillaCartel("<id>").', 'CARTEL_SIN_PLANTILLA');
  }
  var info = cartelInspeccionarPlantilla_(id);
  if (!info.ok) {
    throw cartelError('Ese ID no abre como Presentación de Google (' + (info.error || 'sin detalle') + '). Copia el que va entre /presentation/d/ y /edit en la URL.', 'CARTEL_PLANTILLA');
  }
  cartelGuardarPropiedad_('CARTEL_PLANTILLA_ID', id, 'la plantilla');
  Logger.log('[cartel] plantilla fijada: ' + id);
  Logger.log('[cartel] comprobada: ' + info.diapositivas + ' diapositiva(s), ' + Number(info.ancho || 0).toFixed(1) + ' x ' + Number(info.alto || 0).toFixed(1) + ' pt');
  return id;
}

/**
 * Fija la carpeta de Drive donde se guardan los PDFs, sin pasar por
 * `Config.gs`: comprueba que el ID abre como carpeta y la deja en las
 * propiedades del script, que es lo que lee `cartelConfig()`.
 *
 * Es el ID que va tras `/folders/` en la URL de la carpeta.
 */
function fijarCarpetaCartel(carpetaId) {
  var id = String(carpetaId || '').trim();
  if (!id) {
    throw cartelError('Pasa el ID de la carpeta de Drive: fijarCarpetaCartel("<id>").', 'CARTEL_SIN_CARPETA');
  }
  var carpeta;
  try {
    carpeta = DriveApp.getFolderById(id);
  } catch (e) {
    throw cartelError('Ese ID no abre como carpeta de Drive (' + e.message + '). Copia el que va tras /folders/ en la URL.', 'CARTEL_CARPETA');
  }
  cartelGuardarPropiedad_('CARTEL_CARPETA_ID', id, 'la carpeta');
  Logger.log('[cartel] carpeta fijada: ' + carpeta.getName() + ' · ' + id);
  return id;
}

/**
 * Genera el cartel de un animal concreto desde el editor, para la primera
 * prueba real sin depender del panel ni del despliegue.
 *
 * Acepta id, referencia del Ayuntamiento o nombre: `probarCartel('16790')`.
 */
function probarCartel(busqueda) {
  var q = String(busqueda || '').trim();
  if (!q) {
    throw cartelError('Pasa una referencia, un nombre o un id: probarCartel("16790").', 'CARTEL_SIN_ANIMAL');
  }
  var animal = cartelBuscarAnimal_(cartelFilasAnimales_(), q);
  if (!animal) {
    throw cartelError('No encuentro ningún animal con «' + q + '». Prueba con la referencia, el nombre exacto o el id.', 'CARTEL_NO_ENCONTRADO');
  }
  Logger.log('[cartel] prueba con ' + (animal.nombre || '') + ' · ' + (animal.referencia || 'sin referencia'));
  var r = generarCartelAdopcion(animal);
  Logger.log(JSON.stringify(r, null, 2));
  return r;
}

/**
 * Todo en uno: convierte la plantilla si aún no sirve, etiqueta las casillas y
 * pasa el diagnóstico. Se ejecuta una vez desde el editor y deja el informe
 * completo en un solo bloque del registro.
 *
 * Uso: `prepararCartel()` si la plantilla ya está creada, o
 * `prepararCartel('<id del .pptx>')` para convertirla en el mismo paso.
 */
function prepararCartel(origenId) {
  var cfg = cartelConfig();
  var informe = { plantilla: '', conversion: 'no hacía falta', etiquetado: null, diagnostico: null };
  var actual = String(cfg.plantillaId || '').trim();
  var estado = actual ? cartelInspeccionarPlantilla_(actual) : { ok: false, error: 'sin plantilla' };

  if (!estado.ok) {
    Logger.log('[cartel] la plantilla configurada no se puede abrir (' + (estado.error || 'sin ID') + '): se genera una nueva');
    informe.plantilla = crearPlantillaCartel(origenId);
    informe.conversion = 'creada';
  } else {
    informe.plantilla = actual;
  }

  informe.etiquetado = etiquetarPlantillaCartel(informe.plantilla);
  informe.diagnostico = diagnosticoCartel(informe.plantilla);

  Logger.log('===== CARTEL · INFORME =====');
  Logger.log(JSON.stringify(informe, null, 2));
  return informe;
}

/** Texto en minúsculas y sin acentos, para comparar rótulos y nombres. */
function cartelSinAcentos(texto) {
  return String(texto == null ? '' : texto)
    .replace(/[áàäâ]/gi, 'a')
    .replace(/[éèëê]/gi, 'e')
    .replace(/[íìïî]/gi, 'i')
    .replace(/[óòöô]/gi, 'o')
    .replace(/[úùüû]/gi, 'u')
    .toLowerCase();
}

/**
 * ¿El texto contiene el rótulo como palabra completa?
 * «Tipo» casa con «Tipo:» y con «Tipo de animal:», pero no con «Tipología»
 * ni con «Subtipo». Evita que dos casillas se confundan por una coincidencia
 * parcial del rótulo.
 */
function cartelRotuloCoincide(texto, rotulo) {
  var t = cartelSinAcentos(texto);
  var r = cartelSinAcentos(rotulo).replace(/:\s*$/, '').trim();
  if (!r) return false;
  var desde = 0;
  while (desde <= t.length) {
    var i = t.indexOf(r, desde);
    if (i === -1) return false;
    var antes = i === 0 ? '' : t.charAt(i - 1);
    var despues = t.charAt(i + r.length);
    var limiteAntes = antes === '' || !/[a-z0-9ñ]/.test(antes);
    var limiteDespues = despues === '' || !/[a-z0-9ñ]/.test(despues);
    if (limiteAntes && limiteDespues) return true;
    desde = i + 1;
  }
  return false;
}

/** ¿Algún elemento (o hijo suyo) contiene ese rótulo como palabra? */
function cartelRotuloEnElemento(el, rotulo) {
  if (!el) return false;
  if (typeof el.getText === 'function') {
    try {
      if (cartelRotuloCoincide(el.getText(), rotulo)) return true;
    } catch (e) { /* sin texto */ }
  }
  if (el.getChildren) {
    var hijos = el.getChildren() || [];
    for (var i = 0; i < hijos.length; i++) {
      if (cartelRotuloEnElemento(hijos[i], rotulo)) return true;
    }
  }
  return false;
}

/** Grupo (o forma) que contiene el rótulo «Referencia», «Sexo», «Tipo»… */
function cartelBuscarPorRotulo(pres, rotulo) {
  var quiero = String(rotulo || '').trim();
  if (!quiero) return null;
  var encontrado = null;
  (pres.getSlides() || []).forEach(function (diapo) {
    if (encontrado) return;
    (diapo.getPageElements() || []).forEach(function (el) {
      if (encontrado) return;
      if (cartelRotuloEnElemento(el, quiero)) encontrado = el;
    });
  });
  return encontrado;
}

/**
 * Etiqueta las cuatro casillas por su rótulo: pone el texto alternativo
 * CELDA_REFERENCIA, CELDA_SEXO, CELDA_TIPO y CELDA_RAZA en el grupo que
 * contiene cada rótulo. Es idempotente y no pisa un alt-title distinto.
 *
 * No toca el nombre, la foto ni los iconos: eso se etiqueta a mano (o ya
 * viene de la plantilla).
 */
function etiquetarPlantillaCartel(plantillaId) {
  var cfg = cartelConfig();
  var id = String(plantillaId || cfg.plantillaId || '').trim();
  if (!id) {
    throw cartelError('Falta la plantilla: ejecuta crearPlantillaCartel("<id del .pptx>") o, si ya está convertida, fijarPlantillaCartel("<id de la presentación>").', 'CARTEL_SIN_PLANTILLA');
  }
  var pres = SlidesApp.openById(id);
  var celdas = cfg.celdas || [];
  var faltan = [];
  var conflictos = [];
  var etiquetadas = [];

  // Primera pasada: resolver cada rótulo sin tocar nada.
  var hallados = [];
  celdas.forEach(function (celda) {
    var el = cartelBuscarPorRotulo(pres, celda.rotulo);
    if (!el) { faltan.push(celda.rotulo); return; }
    var id = '';
    try { id = String(el.getId ? el.getId() : ''); } catch (e) { id = ''; }
    hallados.push({ celda: celda, el: el, id: id || ('sin-id-' + hallados.length) });
  });

  // Segunda pasada: un elemento compartido por varias casillas es un error, no
  // un motivo para saltarse una en silencio. No se etiqueta ninguna de ellas.
  var compartidos = {};
  hallados.forEach(function (h) {
    compartidos[h.id] = compartidos[h.id] || [];
    compartidos[h.id].push(h.celda.rotulo);
  });
  var avisados = {};
  hallados.forEach(function (h) {
    var mismos = compartidos[h.id] || [];
    if (mismos.length > 1) {
      if (!avisados[h.id]) {
        avisados[h.id] = true;
        conflictos.push(mismos.join(' y ') + ' → están en el mismo grupo; sepáralas en grupos independientes para poder quitar cada casilla.');
      }
      return;
    }
    var actual = '';
    try { actual = String(h.el.getTitle ? h.el.getTitle() : ''); } catch (e) { actual = ''; }
    if (actual && actual !== h.celda.titulo) {
      conflictos.push(h.celda.rotulo + ' → ya tenía «' + actual + '»');
      return;
    }
    try {
      h.el.setTitle(h.celda.titulo);
      etiquetadas.push(h.celda.titulo);
    } catch (e) {
      faltan.push(h.celda.rotulo + ' (' + e.message + ')');
    }
  });

  try { pres.saveAndClose(); } catch (e) { /* ya cerrada */ }

  var resumen = { ok: !faltan.length && !conflictos.length, etiquetadas: etiquetadas, faltan: faltan, conflictos: conflictos };
  Logger.log(JSON.stringify(resumen, null, 2));
  if (faltan.length) Logger.log('[cartel] sin etiquetar (a mano): ' + faltan.join(', '));
  if (conflictos.length) Logger.log('[cartel] conflictos (a mano): ' + conflictos.join(' · '));
  return resumen;
}

/** Recuento de tipos de elemento (una TABLA no se puede quitar ni recolocar). */
function cartelTiposElementos(pres) {
  var cuenta = {};
  function suma(tipo) { cuenta[tipo] = (cuenta[tipo] || 0) + 1; }
  function visita(el) {
    if (!el) return;
    var tipo = '';
    try { tipo = String(el.getPageElementType ? el.getPageElementType() : ''); } catch (e) { tipo = ''; }
    suma(tipo || 'DESCONOCIDO');
    if (el.getChildren) (el.getChildren() || []).forEach(visita);
  }
  (pres.getSlides() || []).forEach(function (diapo) { (diapo.getPageElements() || []).forEach(visita); });
  return cuenta;
}


// ============================================================================
// Revisión de adopciones del Ayuntamiento de Irun (antes AdopcionesIrun.gs)
// ============================================================================

/**
 * GESTOR WEB · revisión de adopciones del Ayuntamiento de Irun
 * ---------------------------------------------------------------------------
 * Descarga el listado público de adopción de animales del Ayuntamiento de Irun
 * y guarda un mini informe con las altas y bajas respecto a la revisión
 * anterior. La comparación se hace por la referencia municipal.
 *
 * En esta fase el informe es SOLO INFORMATIVO: no crea animales ni da de baja
 * fichas del gestor. Esas acciones automáticas quedan para una fase posterior.
 *
 * El estado (último informe y última lista vista) se guarda en
 * ScriptProperties troceado para no superar el límite por propiedad. No se
 * guardan secretos ni datos personales.
 */

var IRUN_ADOPCIONES_CFG = {
  BASE: 'https://www.irun.org',
  LISTADO: 'https://www.irun.org/es/policia-local-y-convivencia/proteccion-animal/adopcion-animales',
  HANDLER: 'revisarAdopcionesIrun',
  HORA: 8,
  // Propiedades de script (se trocean en bloques de 8 KB).
  PROP_INFORME: 'IRUN_ADOPCIONES_INFORME',
  PROP_SNAPSHOT: 'IRUN_ADOPCIONES_SNAPSHOT',
  PROP_TRIGGER_ID: 'IRUN_ADOPCIONES_TRIGGER_ID'
};

function _irunAdopcionesProp_() {
  return PropertiesService.getScriptProperties();
}

function _irunAdopcionesChunk_() {
  return 8000;
}

function _irunAdopcionesGuardarJson_(prefijo, valor) {
  var props = _irunAdopcionesProp_();
  var raw = JSON.stringify(valor == null ? null : valor);
  if (!raw) raw = 'null';
  var tam = _irunAdopcionesChunk_();
  var bloques = [];
  for (var i = 0; i < raw.length; i += tam) bloques.push(raw.slice(i, i + tam));
  if (!bloques.length) bloques.push('');
  var previos = Number(props.getProperty(prefijo + '_N') || 0) || 0;
  for (var j = 0; j < bloques.length; j++) props.setProperty(prefijo + '_' + j, bloques[j]);
  for (var k = bloques.length; k < previos; k++) props.deleteProperty(prefijo + '_' + k);
  props.setProperty(prefijo + '_N', String(bloques.length));
  return true;
}

function _irunAdopcionesLeerJson_(prefijo) {
  try {
    var props = _irunAdopcionesProp_();
    var n = Number(props.getProperty(prefijo + '_N') || 0) || 0;
    if (!n) return null;
    var raw = '';
    for (var i = 0; i < n; i++) raw += props.getProperty(prefijo + '_' + i) || '';
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function _irunAdopcionesFecha_() {
  var tz = 'Europe/Madrid';
  try { tz = Session.getScriptTimeZone() || tz; } catch (e) {}
  try { return Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'); }
  catch (e2) { return new Date().toISOString().slice(0, 10); }
}

function _irunAdopcionesTimestamp_() {
  var tz = 'Europe/Madrid';
  try { tz = Session.getScriptTimeZone() || tz; } catch (e) {}
  try { return Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss'); }
  catch (e2) { return new Date().toISOString(); }
}

function _irunAdopcionesLimpiarTexto_(html) {
  var s = String(html == null ? '' : html);
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ');
  s = s.replace(/<[^>]+>/g, ' ');
  var ent = {
    nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>',
    aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú',
    uuml: 'ü', ntilde: 'ñ', ccedil: 'ç',
    Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú',
    Uuml: 'Ü', Ntilde: 'Ñ', Ccedil: 'Ç'
  };
  s = s.replace(/&#x([0-9a-f]+);/gi, function (_, h) {
    try { return String.fromCharCode(parseInt(h, 16)); } catch (e) { return ''; }
  });
  s = s.replace(/&#(\d+);/g, function (_, n) {
    try { return String.fromCharCode(Number(n)); } catch (e) { return ''; }
  });
  s = s.replace(/&([a-z]+);/gi, function (t, n) {
    return ent[n] || ent[n.toLowerCase()] || t;
  });
  return s.replace(/\s+/g, ' ').trim();
}

function _irunAdopcionesAbsoluta_(url) {
  var u = String(url || '').replace(/&amp;/g, '&').trim();
  if (!u) return '';
  if (u.indexOf('//') === 0) u = 'https:' + u;
  else if (u.charAt(0) === '/') u = IRUN_ADOPCIONES_CFG.BASE + u;
  else if (!/^https?:\/\//i.test(u)) u = IRUN_ADOPCIONES_CFG.BASE + '/' + u;
  u = u.replace(/^http:\/\/(?:www\.)?irun\.org/i, 'https://www.irun.org');
  return u;
}

function _irunAdopcionesCampo_(bloque, etiqueta) {
  var re = new RegExp('<th[^>]*>\\s*' + etiqueta + '\\s*</th>\\s*<(?:td|th)[^>]*>([\\s\\S]*?)</(?:td|th)>', 'i');
  var m = String(bloque || '').match(re);
  return m ? _irunAdopcionesLimpiarTexto_(m[1]) : '';
}

function _irunAdopcionesClave_(item) {
  var refs = _irunAdopcionesRefsDe_(item && item.referencia);
  if (refs.length) return 'ref:' + refs.slice().sort().join('|');
  var partes = [
    (item && item.nombre) || '',
    (item && item.tipo) || '',
    (item && item.sexo) || '',
    (item && item.raza) || ''
  ].map(function (x) { return String(x).trim().toLowerCase(); }).filter(Boolean);
  return partes.length ? 'sinref:' + partes.join('|') : '';
}

function _irunAdopcionesEsAyuntamiento_(a) {
  var v = a && a.contrato_ayuntamiento;
  return v === true || v === 1 || v === '1' || v === 'TRUE' || v === 'true' || v === 'SI' || v === 'Si' || v === 'si';
}

function _irunAdopcionesRefsDe_(ref) {
  var s = String(ref || '').trim();
  if (!s) return [];
  // Las referencias son números. Se extraen todos los grupos de dígitos para
  // entender «18236/18205», «18239 /18169», «Ref. 18236» o «18236-18205».
  var nums = s.match(/\d+/g) || [];
  var salida = [];
  var vistos = {};
  for (var i = 0; i < nums.length; i++) {
    var n = String(Number(nums[i]));
    if (!n || n === 'NaN' || vistos[n]) continue;
    vistos[n] = true;
    salida.push(n);
  }
  if (salida.length) return salida;
  return s.split(/[\/;|,\s]+/).map(function (x) {
    return x.trim();
  }).filter(Boolean);
}

function _irunAdopcionesNormNombre_(s) {
  var x = String(s || '').toLowerCase();
  try { x = x.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  catch (e) {
    x = x.replace(/[áàäâã]/g, 'a').replace(/[éèëê]/g, 'e').replace(/[íìïî]/g, 'i')
      .replace(/[óòöôõ]/g, 'o').replace(/[úùüû]/g, 'u').replace(/ñ/g, 'n').replace(/ç/g, 'c');
  }
  return x.replace(/[^a-z0-9]/g, '');
}

/** Nombres comparables: quita aclaraciones entre paréntesis y separa alias «Mimi/Luma». */
function _irunAdopcionesNombresDe_(nombre) {
  var s = String(nombre || '').toLowerCase().replace(/\([^)]*\)/g, ' ');
  var alias = s.split(/[\/,;|]+/).map(function (x) {
    return _irunAdopcionesNormNombre_(x);
  }).filter(Boolean);
  var completo = _irunAdopcionesNormNombre_(s);
  if (completo && alias.indexOf(completo) === -1) alias.unshift(completo);
  return alias;
}

/**
 * Lee los animales del Ayuntamiento del gestor, estén disponibles o en otro
 * estado (reservado, adoptado, etc.). Se cruzan todos para que un animal que
 * ya existe en el gestor no se marque como «falta registrar» solo porque no
 * esté disponible; el campo `disponible` separa los que entran en los paneles
 * de diferencias. Devuelve null si no se puede leer la hoja.
 */
function _irunAdopcionesLeerGestor_() {
  try {
    if (typeof readSheet !== 'function' || typeof CONFIG === 'undefined' ||
        !CONFIG || !CONFIG.sheets || !CONFIG.sheets.animales) return null;
    var filas = readSheet(CONFIG.sheets.animales) || [];
    var salida = [];
    for (var i = 0; i < filas.length; i++) {
      var a = filas[i] || {};
      if (!_irunAdopcionesEsAyuntamiento_(a)) continue;
      var estado = String(a.estado || '').trim().toLowerCase();
      salida.push({
        id: String(a.id || '').trim(),
        referencia: String(a.referencia || '').trim(),
        nombre: String(a.nombre || '').trim(),
        tipo: String(a.especie || '').trim(),
        sexo: String(a.sexo || '').trim(),
        raza: String(a.raza || '').trim(),
        imagen: String(a.foto_drive_id || a.foto || a.foto_url || a.portada_url || '').trim(),
        estado: estado,
        disponible: estado === 'disponible'
      });
    }
    return salida;
  } catch (e) {
    return null;
  }
}

/** Compatibilidad: una lista antigua sin `disponible` ni `estado` era de disponibles. */
function _irunAdopcionesEsDisponible_(g) {
  if (!g) return false;
  if (g.disponible !== undefined) {
    var d = g.disponible;
    return d === true || d === 1 || d === '1' || d === 'TRUE' || d === 'true';
  }
  if (g.estado !== undefined) {
    return String(g.estado || '').trim().toLowerCase() === 'disponible';
  }
  return true;
}

/**
 * Cruza la lista de la web municipal con los animales disponibles del gestor.
 * Empareja primero por referencia (una ficha del gestor puede llevar varias
 * referencias separadas por «/») y después por nombre exacto normalizado entre
 * los que aún no tienen pareja. No modifica nada: solo clasifica diferencias.
 */
function irunAdopcionesConciliar_(web, gestor) {
  var webItems = Array.isArray(web) ? web : [];
  var hayGestor = Array.isArray(gestor);
  if (!hayGestor) {
    return {
      gestor_disponible: false,
      gestor_total: 0,
      gestor_sin_web: [],
      web_sin_gestor: [],
      avisos_referencia: [],
      coinciden_por_nombre: 0
    };
  }
  var gestorItems = gestor;
  var webPorRef = {};
  webItems.forEach(function (w, i) {
    _irunAdopcionesRefsDe_(w.referencia).forEach(function (r) {
      if (webPorRef[r] === undefined) webPorRef[r] = i;
    });
  });
  var usadoWeb = {};
  var usadoGestor = {};
  var parejaPorNombre = {};
  var refCoincidente = {};

  gestorItems.forEach(function (g, gi) {
    var refs = _irunAdopcionesRefsDe_(g.referencia);
    for (var i = 0; i < refs.length; i++) {
      var wi = webPorRef[refs[i]];
      if (wi !== undefined && !usadoWeb[wi]) {
        usadoWeb[wi] = gi + 1;
        usadoGestor[gi] = wi + 1;
        refCoincidente[gi] = refs[i];
        break;
      }
    }
  });

  var webPorNombre = {};
  webItems.forEach(function (w, i) {
    if (usadoWeb[i]) return;
    _irunAdopcionesNombresDe_(w.nombre).forEach(function (n) {
      if (!webPorNombre[n]) webPorNombre[n] = [];
      if (webPorNombre[n].indexOf(i) === -1) webPorNombre[n].push(i);
    });
  });
  gestorItems.forEach(function (g, gi) {
    if (usadoGestor[gi]) return;
    var alias = _irunAdopcionesNombresDe_(g.nombre);
    for (var a = 0; a < alias.length && !usadoGestor[gi]; a++) {
      var lista = webPorNombre[alias[a]] || [];
      while (lista.length) {
        var wi = lista.shift();
        if (usadoWeb[wi]) continue;
        usadoWeb[wi] = gi + 1;
        usadoGestor[gi] = wi + 1;
        parejaPorNombre[gi] = wi;
        break;
      }
    }
  });

  var gestorSinWeb = [];
  var webSinGestor = [];
  var avisos = [];
  var gestorTotalDisponibles = 0;
  gestorItems.forEach(function (g, gi) {
    var esDisponible = _irunAdopcionesEsDisponible_(g);
    if (esDisponible) gestorTotalDisponibles++;
    var refs = _irunAdopcionesRefsDe_(g.referencia);
    var wi = usadoGestor[gi] ? usadoGestor[gi] - 1 : -1;
    var webItem = wi >= 0 ? webItems[wi] : null;
    var webRef = webItem ? webItem.referencia : '';
    if (!usadoGestor[gi] && esDisponible) gestorSinWeb.push(g);
    if (!esDisponible) return;
    if (!refs.length) {
      var sinRefCoincide = wi >= 0;
      avisos.push({
        id: g.id || '',
        nombre: g.nombre,
        referencia: '',
        referencias_gestor: [],
        web_referencia: webRef,
        motivo: 'sin_referencia',
        coincide_por: sinRefCoincide ? 'nombre' : '',
        imagen_gestor: g.imagen || '',
        imagen_web: webItem ? (webItem.imagen || '') : '',
        aviso: sinRefCoincide
          ? 'La ficha del gestor no tiene referencia y coincide con la web municipal por nombre' + (webRef ? ' (Ref. ' + webRef + ')' : '')
          : 'La ficha del gestor no tiene referencia y no aparece en la web municipal'
      });
    } else if (refs.length > 1) {
      var coincideRef = refCoincidente[gi] || '';
      var refsTxt = refs.join(' y ');
      var avisoVarias = '';
      if (wi < 0) avisoVarias = 'En el gestor constan varias referencias (' + refsTxt + ') y ninguna aparece en la web municipal';
      else if (coincideRef) avisoVarias = 'En el gestor constan varias referencias (' + refsTxt + ') y coincide con la web municipal por la referencia ' + coincideRef;
      else avisoVarias = 'En el gestor constan varias referencias (' + refsTxt + ') y coincide con la web municipal por nombre' + (webRef ? ' (Ref. ' + webRef + ')' : '');
      avisos.push({
        id: g.id || '',
        nombre: g.nombre,
        referencia: g.referencia,
        referencias_gestor: refs,
        web_referencia: webRef,
        motivo: 'varias_referencias',
        coincide_por: wi < 0 ? '' : (coincideRef ? 'referencia' : 'nombre'),
        imagen_gestor: g.imagen || '',
        imagen_web: webItem ? (webItem.imagen || '') : '',
        aviso: avisoVarias
      });
    }
  });
  webItems.forEach(function (w, i) {
    if (!usadoWeb[i]) webSinGestor.push(w);
  });

  return {
    gestor_disponible: hayGestor,
    gestor_total: gestorTotalDisponibles,
    gestor_sin_web: gestorSinWeb,
    web_sin_gestor: webSinGestor,
    avisos_referencia: avisos,
    coinciden_por_nombre: Object.keys(parejaPorNombre).length
  };
}

/**
 * Extrae las fichas de animales del HTML del listado municipal.
 * Cada ficha es una tarjeta con imagen, referencia y tabla (nombre, tipo,
 * sexo y raza). Devuelve una lista de objetos.
 */
function irunAdopcionesParsear_(html) {
  var texto = String(html || '');
  var partes = texto.split(/<div\s+class=["'][^"']*\bcol-12\b[^"']*\bcol-md-6\b[^"']*\bcol-xl-4\b[^"']*["'][^>]*>/i);
  var salida = [];
  var vistos = {};
  for (var i = 1; i < partes.length; i++) {
    var bloque = partes[i];
    var imgTag = bloque.match(/<img\b[^>]*>/i);
    var imagen = '';
    if (imgTag) {
      var src = imgTag[0].match(/\s(?:data-src|src)=["']([^"']+)["']/i);
      if (src) imagen = _irunAdopcionesAbsoluta_(src[1]);
    }
    var referencia = _irunAdopcionesCampo_(bloque, 'Referencia');
    var nombre = _irunAdopcionesCampo_(bloque, 'Nombre');
    var tipo = _irunAdopcionesCampo_(bloque, 'Tipo');
    var sexo = _irunAdopcionesCampo_(bloque, 'Sexo');
    var raza = _irunAdopcionesCampo_(bloque, 'Raza');
    if (!referencia && imgTag) {
      var alt = imgTag[0].match(/\salt=["'][^"']*Referencia\s*([^"']+)["']/i);
      if (alt) referencia = _irunAdopcionesLimpiarTexto_(alt[1]);
    }
    if (!referencia && !nombre) continue;
    var item = {
      referencia: referencia,
      nombre: nombre,
      tipo: tipo,
      sexo: sexo,
      raza: raza,
      imagen: imagen
    };
    var clave = _irunAdopcionesClave_(item);
    if (!clave || vistos[clave]) continue;
    vistos[clave] = true;
    salida.push(item);
  }
  return salida;
}

function _irunAdopcionesDescargar_(url) {
  var resp = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    followRedirects: true,
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; GN-Encuestas/1.0; +https://gn-admin.github.io/admin-dashboard/)',
      'Accept-Language': 'es-ES,es;q=0.9'
    }
  });
  var code = resp.getResponseCode();
  if (code !== 200) throw new Error('HTTP ' + code + ' en la web de Irun');
  return resp.getContentText('UTF-8');
}

/**
 * Descarga una imagen del listado municipal para adjuntarla al crear la ficha
 * del animal desde el informe. Solo acepta URLs del propio dominio irun.org
 * (evita que el endpoint sirva como proxy a cualquier dirección) y devuelve
 * la imagen en base64 para que el panel la trate como si se hubiera elegido a
 * mano.
 */
function irunAdopcionesImagen(body) {
  var url = String((body && body.url) || '').trim();
  if (!url) return { status: 'error', error: 'Falta la URL de la imagen' };
  var m = url.match(/^https?:\/\/(?:www\.)?irun\.org(\/[^\s]*)$/i);
  if (!m) return { status: 'error', error: 'Solo se pueden descargar imágenes de la web del Ayuntamiento de Irun' };
  var target = 'https://www.irun.org' + m[1];
  try {
    var resp = UrlFetchApp.fetch(target, {
      muteHttpExceptions: true,
      followRedirects: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; GN-Encuestas/1.0; +https://gn-admin.github.io/admin-dashboard/)',
        'Accept': 'image/*,*/*;q=0.8',
        'Referer': 'https://www.irun.org/'
      }
    });
    var code = resp.getResponseCode();
    if (code !== 200) return { status: 'error', error: 'HTTP ' + code + ' al descargar la imagen de Irun' };
    var blob = resp.getBlob();
    var mime = String((blob && blob.getContentType && blob.getContentType()) || '').split(';')[0].trim().toLowerCase();
    var extUrl = (target.match(/\.([a-z0-9]+)(?:[?#]|$)/i) || ['', ''])[1].toLowerCase();
    var mimeExt = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }[extUrl] || '';
    var permitidos = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (permitidos.indexOf(mime) === -1) mime = mimeExt;
    if (permitidos.indexOf(mime) === -1) {
      return { status: 'error', error: 'El archivo descargado no es una imagen válida' };
    }
    var bytes = (blob && blob.getBytes && blob.getBytes()) || [];
    var maxBytes = Number((typeof CONFIG !== 'undefined' && CONFIG && CONFIG.MAX_UPLOAD_BYTES) || (5 * 1024 * 1024));
    if (!bytes || !bytes.length) return { status: 'error', error: 'La imagen descargada está vacía' };
    if (bytes.length > maxBytes) return { status: 'error', error: 'La imagen supera el máximo permitido' };
    var ext = { 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' }[mime] || '.jpg';
    var base = (target.split('?')[0].split('/').pop() || 'imagen').replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_-]+/g, '_') || 'imagen';
    return {
      status: 'success',
      data: {
        base64: Utilities.base64Encode(bytes),
        mime: mime,
        nombre: 'irun_' + base + ext
      }
    };
  } catch (err) {
    return { status: 'error', error: 'No se pudo descargar la imagen: ' + (err && err.message ? err.message : String(err)) };
  }
}

/**
 * Ejecuta una revisión: descarga la web municipal, compara por referencia con
 * la última lista guardada y guarda el mini informe. Nunca crea ni modifica
 * animales del gestor.
 */
function revisarAdopcionesIrun() {
  var cfg = IRUN_ADOPCIONES_CFG;
  var lock = null;
  try {
    lock = LockService.getScriptLock();
    if (lock && !lock.tryLock(30000)) {
      return { status: 'warning', error: 'Ya hay una revisión de Irun en curso' };
    }
  } catch (e) { lock = null; }

  var inicio = new Date().getTime();
  var generado = _irunAdopcionesTimestamp_();
  var anterior = _irunAdopcionesLeerJson_(cfg.PROP_INFORME);
  var ultimoOk = '';
  if (anterior && anterior.status === 'success' && anterior.generado_en) ultimoOk = anterior.generado_en;
  else if (anterior && anterior.ultimo_ok_en) ultimoOk = anterior.ultimo_ok_en;

  try {
    var html = _irunAdopcionesDescargar_(cfg.LISTADO);
    var actual = irunAdopcionesParsear_(html);
    if (!actual.length) throw new Error('No se han detectado fichas de animales en el listado');

    var snapshot = _irunAdopcionesLeerJson_(cfg.PROP_SNAPSHOT);
    var previos = snapshot && Array.isArray(snapshot.items) ? snapshot.items : null;
    var primera = !previos;
    var altas = [];
    var bajas = [];
    if (previos) {
      var mapaPrev = {};
      previos.forEach(function (x) {
        var k = _irunAdopcionesClave_(x);
        if (k) mapaPrev[k] = x;
      });
      var vistos = {};
      actual.forEach(function (x) {
        var k = _irunAdopcionesClave_(x);
        if (!k) return;
        vistos[k] = true;
        if (!mapaPrev[k]) altas.push(x);
      });
      previos.forEach(function (x) {
        var k = _irunAdopcionesClave_(x);
        if (k && !vistos[k]) bajas.push(x);
      });
    }

    var gestor = _irunAdopcionesLeerGestor_();
    var conc = irunAdopcionesConciliar_(actual, gestor);

    var informe = {
      status: 'success',
      generado_en: generado,
      fecha: _irunAdopcionesFecha_(),
      fuente: cfg.LISTADO,
      total_actual: actual.length,
      total_anterior: previos ? previos.length : 0,
      primera_ejecucion: primera,
      altas: altas,
      bajas: bajas,
      sin_cambios: previos ? Math.max(0, actual.length - altas.length) : actual.length,
      gestor_disponible: conc.gestor_disponible,
      gestor_total: conc.gestor_total,
      gestor_sin_web: conc.gestor_sin_web,
      web_sin_gestor: conc.web_sin_gestor,
      avisos_referencia: conc.avisos_referencia,
      coinciden_por_nombre: conc.coinciden_por_nombre,
      ultimo_ok_en: generado,
      duracion_ms: new Date().getTime() - inicio
    };
    _irunAdopcionesGuardarJson_(cfg.PROP_SNAPSHOT, { actualizado_en: generado, items: actual });
    _irunAdopcionesGuardarJson_(cfg.PROP_INFORME, informe);
    try {
      console.log('Irun adopciones OK: ' + JSON.stringify({
        total: actual.length, altas: altas.length, bajas: bajas.length, primera: primera,
        gestor: conc.gestor_disponible ? conc.gestor_total : null,
        gestor_sin_web: conc.gestor_sin_web.length,
        web_sin_gestor: conc.web_sin_gestor.length
      }));
    } catch (eLog) {}
    return { status: 'success', data: informe };
  } catch (err) {
    var mensaje = (err && err.message) ? err.message : String(err);
    var informeError = {
      status: 'error',
      generado_en: generado,
      fecha: _irunAdopcionesFecha_(),
      fuente: cfg.LISTADO,
      error: 'No se pudo revisar la web de Irun: ' + mensaje,
      total_actual: 0,
      total_anterior: 0,
      primera_ejecucion: false,
      altas: [],
      bajas: [],
      sin_cambios: 0,
      gestor_disponible: false,
      gestor_total: 0,
      gestor_sin_web: [],
      web_sin_gestor: [],
      avisos_referencia: [],
      coinciden_por_nombre: 0,
      ultimo_ok_en: ultimoOk,
      duracion_ms: new Date().getTime() - inicio
    };
    _irunAdopcionesGuardarJson_(cfg.PROP_INFORME, informeError);
    try { console.log('Irun adopciones ERROR: ' + mensaje); } catch (eLog) {}
    return { status: 'success', data: informeError };
  } finally {
    try { if (lock) lock.releaseLock(); } catch (e) {}
  }
}

/** Devuelve el último informe y el estado del activador para el panel. */
function adopcionesIrunInforme() {
  var informe = _irunAdopcionesLeerJson_(IRUN_ADOPCIONES_CFG.PROP_INFORME);
  var triggers = _irunAdopcionesTriggers_();
  return {
    status: 'success',
    data: {
      informe: informe || null,
      trigger_instalado: triggers.length > 0,
      handler: IRUN_ADOPCIONES_CFG.HANDLER,
      hora: IRUN_ADOPCIONES_CFG.HORA
    }
  };
}

function _irunAdopcionesTriggers_() {
  var salida = [];
  try {
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      if (String(triggers[i].getHandlerFunction()) === IRUN_ADOPCIONES_CFG.HANDLER) salida.push(triggers[i]);
    }
  } catch (e) {}
  return salida;
}

/** Instala el activador diario (una sola vez; repetirlo no lo duplica). */
function instalarTriggerAdopcionesIrun() {
  var cfg = IRUN_ADOPCIONES_CFG;
  var previos = _irunAdopcionesTriggers_();
  var borrados = 0;
  for (var i = 0; i < previos.length; i++) {
    ScriptApp.deleteTrigger(previos[i]);
    borrados++;
  }
  var trigger = ScriptApp.newTrigger(cfg.HANDLER)
    .timeBased()
    .everyDays(1)
    .atHour(cfg.HORA)
    .create();
  var id = '';
  try { id = trigger.getUniqueId(); } catch (e) {}
  try { _irunAdopcionesProp_().setProperty(cfg.PROP_TRIGGER_ID, id); } catch (e2) {}
  return {
    status: 'success',
    trigger_id: id,
    handler: cfg.HANDLER,
    hora: cfg.HORA,
    cada_dias: 1,
    borrados: borrados
  };
}

function desinstalarTriggerAdopcionesIrun() {
  var previos = _irunAdopcionesTriggers_();
  for (var i = 0; i < previos.length; i++) ScriptApp.deleteTrigger(previos[i]);
  try { _irunAdopcionesProp_().deleteProperty(IRUN_ADOPCIONES_CFG.PROP_TRIGGER_ID); } catch (e) {}
  return { status: 'success', borrados: previos.length };
}

function estadoAdopcionesIrun() {
  var res = adopcionesIrunInforme();
  var triggers = _irunAdopcionesTriggers_();
  var ids = [];
  for (var i = 0; i < triggers.length; i++) {
    try { ids.push(triggers[i].getUniqueId()); } catch (e) { ids.push(''); }
  }
  res.data.instalado = triggers.length > 0;
  res.data.trigger_ids = ids;
  return res;
}
