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
