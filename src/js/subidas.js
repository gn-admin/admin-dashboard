/**
 * Subida resumible directa a Google Drive (frontend).
 *
 * Flujo: upload-sesion (GAS) -> PUT por trozos a Drive -> upload-finalizar (GAS).
 * La respuesta 200 final de Drive no trae cabecera CORS (comprobado en el PoC),
 * así que el último trozo se da por enviado y quien confirma el archivo es
 * `upload-finalizar` en el servidor. Si la subida se corta, se consulta el
 * rango aceptado y se continúa sin volver a enviar los trozos ya aceptados.
 */
(function (global) {
  'use strict';

  var MB = 1024 * 1024;
  var LIMITES_DEFECTO = {
    documentoPdfBytes: 100 * MB,
    documentoImagenBytes: 15 * MB,
    documentoVideoBytes: 100 * MB,
    contratoPdfBytes: 100 * MB,
    voluntarioPdfBytes: 100 * MB,
    voluntarioImagenBytes: 15 * MB,
    webDocumentoBytes: 100 * MB,
    webImagenBytes: 10 * MB,
    webVideoBytes: 15 * MB
  };
  var SHA256_MAX_BYTES = 20 * MB;
  var MAX_REINTENTOS = 5;
  // Si upload-finalizar tarda más que el timeout de la petición (180 s), el
  // servidor puede seguir trabajando. El cliente vuelve a preguntar hasta este
  // plazo antes de rendirse, sin cancelar la sesión.
  var FINALIZAR_PLAZO_MS = 7 * 60 * 1000;
  var FINALIZAR_ESPERA_PROCESANDO_MS = 3000;

  function cfg() {
    try { if (typeof CONFIG !== 'undefined' && CONFIG) return CONFIG; } catch (e) {}
    return (global && global.CONFIG) || {};
  }

  function mimeDeArchivo(file) {
    var m = String((file && file.type) || '').toLowerCase().split(';')[0].trim();
    if (m === 'image/jpg') m = 'image/jpeg';
    if (m) return m;
    var n = String((file && file.name) || '').toLowerCase();
    var ext = n.indexOf('.') !== -1 ? n.slice(n.lastIndexOf('.') + 1) : '';
    var porExt = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
    return porExt[ext] || 'application/octet-stream';
  }

  function normalizarMime(mime) {
    var m = String(mime || '').toLowerCase().split(';')[0].trim();
    if (m === 'image/jpg') m = 'image/jpeg';
    return m;
  }

  function categoriaMime(mime) {
    var m = normalizarMime(mime);
    if (m === 'application/pdf') return 'pdf';
    if (m.indexOf('image/') === 0) return 'imagen';
    if (m.indexOf('video/') === 0) return 'video';
    return '';
  }

  function limitesConfig() {
    var l = cfg().limitesSubida || {};
    var out = {};
    Object.keys(LIMITES_DEFECTO).forEach(function (k) {
      var n = Number(l[k]);
      out[k] = (isFinite(n) && n > 0) ? n : LIMITES_DEFECTO[k];
    });
    return out;
  }

  /** Límite en bytes para un destino y un MIME (centralizado en CONFIG). */
  function limitePara(destino, mime, tipo) {
    var lim = limitesConfig();
    var cat = categoriaMime(mime);
    if (destino === 'contrato-pdf') return lim.contratoPdfBytes;
    if (destino === 'voluntario-doc') return cat === 'pdf' ? lim.voluntarioPdfBytes : lim.voluntarioImagenBytes;
    if (destino === 'web-documento') {
      var tw = String(tipo || '').toLowerCase();
      if (tw === 'portada' || tw === 'galeria') return lim.webImagenBytes;
      if (tw === 'video') return lim.webVideoBytes;
      if (cat === 'pdf') return lim.webDocumentoBytes;
      if (cat === 'imagen') return lim.webImagenBytes;
      return lim.webVideoBytes;
    }
    if (destino === 'documento') {
      if (cat === 'pdf') return lim.documentoPdfBytes;
      if (cat === 'imagen') return lim.documentoImagenBytes;
      return lim.documentoVideoBytes;
    }
    return lim.documentoPdfBytes;
  }

  function mb(bytes) {
    return Math.max(0, Math.round(Number(bytes || 0) / MB));
  }

  function formatoPeso(bytes) {
    var b = Number(bytes || 0);
    if (b < 1024) return b + ' B';
    if (b < MB) return Math.max(1, Math.round(b / 1024)) + ' KB';
    return (b / MB).toFixed(b >= 10 * MB ? 0 : 1).replace('.', ',') + ' MB';
  }

  function disponible() {
    var c = cfg();
    if (c && c.subidaDirectaDrive === false) return false;
    var api = (typeof API !== 'undefined' && API) ? API : (global && global.API);
    if (!api || typeof api.crearSesionSubida !== 'function' || typeof api.finalizarSubida !== 'function' || typeof api.cancelarSubida !== 'function') return false;
    return typeof fetch === 'function';
  }

  /** true si el fallo permite volver al flujo base64 (flag apagada en servidor). */
  function esFallback(err) {
    return !!(err && (err.code === 'SUBIDA_DESACTIVADA' || err.code === 'SUBIDA_NO_DISPONIBLE'));
  }

  function crearError(msg, code, data) {
    var e = new Error(msg);
    e.status = 'error';
    if (code !== undefined && code !== null) e.code = code;
    if (data !== undefined) e.data = data;
    return e;
  }

  function errorCancelado() {
    var e = crearError('Subida cancelada', 'CANCELADO');
    e.status = 'warning';
    return e;
  }

  function abortada(signal) {
    return !!(signal && signal.aborted);
  }

  function esperar(ms, signal) {
    return new Promise(function (resolve, reject) {
      if (abortada(signal)) { reject(errorCancelado()); return; }
      var timer = setTimeout(function () {
        if (signal && signal.removeEventListener) signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      function onAbort() {
        clearTimeout(timer);
        reject(errorCancelado());
      }
      if (signal && signal.addEventListener) signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  function cabeceraRange(res) {
    try {
      if (!res || !res.headers) return '';
      if (typeof res.headers.get === 'function') {
        return res.headers.get('range') || res.headers.get('Range') || '';
      }
    } catch (e) {}
    return '';
  }

  function offsetDeRange(range, porDefecto) {
    var m = String(range || '').match(/bytes=0-(\d+)/i);
    if (m) return Number(m[1]) + 1;
    return porDefecto;
  }

  async function textoRespuesta(res) {
    try {
      var t = await res.text();
      try {
        var j = JSON.parse(t);
        if (j && j.error) {
          if (typeof j.error === 'string') return j.error;
          if (j.error.message) return j.error.message;
        }
      } catch (e) {}
      return String(t || '').slice(0, 200);
    } catch (e) { return ''; }
  }

  async function sha256Hex(archivo) {
    try {
      if (!archivo || Number(archivo.size || 0) > SHA256_MAX_BYTES) return '';
      if (typeof crypto === 'undefined' || !crypto.subtle || typeof archivo.arrayBuffer !== 'function') return '';
      var buf = await archivo.arrayBuffer();
      var hash = await crypto.subtle.digest('SHA-256', buf);
      var bytes = new Uint8Array(hash);
      var hex = '';
      for (var i = 0; i < bytes.length; i++) hex += ('0' + bytes[i].toString(16)).slice(-2);
      return hex;
    } catch (e) { return ''; }
  }

  function reintentableFinalizar(err) {
    if (!err) return true;
    if (err.code === 'OCUPADO' || err.code === 409) return true;
    if (err.code === 'TIMEOUT_RED') return true;
    if (typeof err.code === 'number') {
      if (err.code === 429 || err.code >= 500) return true;
      if (err.code >= 400 && err.code < 500) return false;
    }
    if (typeof err.code === 'string' && err.code) return false;
    // Error de red sin código o error genérico del servidor: se puede reintentar.
    return true;
  }

  /**
   * Sube un archivo. Devuelve la respuesta final de `upload-finalizar`
   * ({status:'success', data:{...}}, el mismo contrato que el endpoint antiguo).
   *
   * datos: {destino, nombre?, mime_type?, ...campos del destino}
   * opciones: {onProgreso({subido,total,porcentaje,estado}), signal, API?, fetch?}
   */
  async function subir(archivo, datos, opciones) {
    opciones = opciones || {};
    var plazoFinalizar = (Number(opciones.plazoFinalizarMs) > 0) ? Number(opciones.plazoFinalizarMs) : FINALIZAR_PLAZO_MS;
    var esperaProcesando = (Number(opciones.esperaProcesandoMs) > 0) ? Number(opciones.esperaProcesandoMs) : FINALIZAR_ESPERA_PROCESANDO_MS;
    var api = opciones.API || ((typeof API !== 'undefined' && API) ? API : (global && global.API));
    var fetchImpl = opciones.fetch || ((typeof fetch === 'function') ? fetch.bind(global) : null);
    var c = opciones.CONFIG || cfg();
    if (!archivo) throw crearError('No hay archivo que subir', 'SIN_ARCHIVO');
    if (!api || typeof api.crearSesionSubida !== 'function' || typeof api.finalizarSubida !== 'function' || typeof api.cancelarSubida !== 'function') {
      throw crearError('La subida directa no está disponible', 'SUBIDA_NO_DISPONIBLE');
    }
    if (!fetchImpl) throw crearError('El navegador no permite subir archivos directamente', 'SIN_FETCH');
    if (c && c.subidaDirectaDrive === false) throw crearError('La subida directa está desactivada', 'SUBIDA_DESACTIVADA');

    var mime = normalizarMime(datos && datos.mime_type) || mimeDeArchivo(archivo);
    if (!mime || mime === 'application/octet-stream') mime = mimeDeArchivo(archivo);
    var destino = String((datos && datos.destino) || '').trim();
    var maxBytes = limitePara(destino, mime, datos && datos.tipo);
    var totalArchivo = Number(archivo.size || 0);
    if (!totalArchivo) throw crearError('El archivo está vacío', 'ARCHIVO_VACIO');
    if (maxBytes && totalArchivo > maxBytes) {
      throw crearError('El archivo supera el máximo permitido (' + mb(maxBytes) + ' MB)', 'TAMANO_EXCEDIDO');
    }

    var onProgreso = typeof opciones.onProgreso === 'function' ? opciones.onProgreso : function () {};
    var signal = opciones.signal || null;
    var progreso = function (subido, estado) {
      var s = Math.max(0, Math.min(totalArchivo, Number(subido) || 0));
      try {
        onProgreso({ subido: s, total: totalArchivo, porcentaje: totalArchivo ? Math.round((s / totalArchivo) * 100) : 0, estado: estado || 'subiendo' });
      } catch (e) {}
    };

    var payloadSesion = {};
    Object.keys(datos || {}).forEach(function (k) { payloadSesion[k] = datos[k]; });
    payloadSesion.destino = destino;
    payloadSesion.nombre = (datos && datos.nombre) || archivo.name || 'archivo';
    payloadSesion.mime_type = mime;
    payloadSesion.size = totalArchivo;

    var uploadId = '';
    var antesDeSalir = function (ev) {
      try { ev.preventDefault(); ev.returnValue = ''; } catch (e) {}
      return '';
    };
    var conAvisoSalida = false;

    try {
      var sesRes = await api.crearSesionSubida(payloadSesion);
      var s = (sesRes && sesRes.data) || {};
      uploadId = String(s.uploadId || '');
      if (!uploadId || !s.sessionUrl) throw crearError('El servidor no devolvió una sesión de subida válida', 'SESION_INVALIDA');
      var total = Number(s.total || totalArchivo);
      if (total !== totalArchivo) throw crearError('El tamaño de la sesión no coincide con el archivo', 'TAMANO_NO_COINCIDE');
      var chunk = Math.max(256 * 1024, Number(s.chunkBytes) || Number(c.subidaChunkBytes) || 5 * MB);
      chunk = Math.floor(chunk / (256 * 1024)) * (256 * 1024) || 5 * MB;
      var sessionUrl = String(s.sessionUrl);
      var sha256 = await sha256Hex(archivo);

      if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('beforeunload', antesDeSalir);
        conAvisoSalida = true;
      }

      var finalizarUnaVez = async function () {
        var body = { uploadId: uploadId };
        if (sha256) body.sha256 = sha256;
        var res = await api.finalizarSubida(body);
        var d = (res && res.data) || {};
        if (d.procesando) return { procesando: true };
        if (d.incompleto) {
          var off = Number(d.subido);
          return { incompleto: true, offset: isFinite(off) ? Math.max(0, Math.min(total, off)) : null };
        }
        if (!d.fileId && !d.id) throw crearError('El servidor no confirmó el archivo finalizado', 'FINALIZAR_SIN_DATOS');
        return { incompleto: false, res: res };
      };

      var cancelarSilencioso = async function () {
        if (!uploadId) return;
        try { await api.cancelarSubida(uploadId); } catch (e) {}
      };

      var offset = 0;
      var intentos = 0;
      var finalizandoDesde = 0;
      var intentosFinalizar = 0;
      progreso(0, 'subiendo');

      while (true) {
        if (abortada(signal)) throw errorCancelado();
        if (offset >= total) {
          if (!finalizandoDesde) {
            finalizandoDesde = Date.now();
            progreso(total, 'procesando');
          }
          var fin;
          try {
            fin = await finalizarUnaVez();
          } catch (errFin) {
            if (abortada(signal)) throw errorCancelado();
            if (!reintentableFinalizar(errFin)) throw errFin;
            intentosFinalizar++;
            if (intentosFinalizar > MAX_REINTENTOS || (Date.now() - finalizandoDesde) >= plazoFinalizar) {
              var eFin = crearError('El servidor no pudo confirmar la subida a tiempo. Vuelve a intentarlo.', 'FINALIZAR_TIMEOUT');
              eFin.cause = errFin;
              throw eFin;
            }
            var esperaFin = Math.min(5000, 600 * Math.pow(2, Math.min(intentosFinalizar - 1, 3)));
            await esperar(Math.min(esperaFin, Math.max(1, plazoFinalizar - (Date.now() - finalizandoDesde))), signal);
            continue;
          }
          if (fin.procesando) {
            if ((Date.now() - finalizandoDesde) >= plazoFinalizar) {
              throw crearError('El servidor sigue procesando la subida. Vuelve a intentarlo en unos segundos.', 'FINALIZAR_TIMEOUT');
            }
            await esperar(Math.min(esperaProcesando, Math.max(1, plazoFinalizar - (Date.now() - finalizandoDesde))), signal);
            continue;
          }
          if (!fin.incompleto) {
            progreso(total, 'completado');
            return fin.res;
          }
          if (fin.offset !== null && fin.offset >= total) {
            intentosFinalizar++;
            if (intentosFinalizar > MAX_REINTENTOS || (Date.now() - finalizandoDesde) >= plazoFinalizar) {
              throw crearError('El servidor no pudo confirmar la subida. Inténtalo de nuevo.', 'FINALIZAR_TIMEOUT');
            }
            await esperar(800, signal);
            continue;
          }
          offset = fin.offset || 0;
          intentos = 0;
          finalizandoDesde = 0;
          intentosFinalizar = 0;
          progreso(offset, 'subiendo');
          continue;
        }

        var end = Math.min(offset + chunk, total) - 1;
        var esUltimo = end >= total - 1;
        var res;
        try {
          res = await fetchImpl(sessionUrl, {
            method: 'PUT',
            headers: {
              'Content-Type': mime,
              'Content-Range': 'bytes ' + offset + '-' + end + '/' + total
            },
            body: archivo.slice(offset, end + 1),
            signal: signal || undefined
          });
        } catch (errFetch) {
          if (abortada(signal) || (errFetch && errFetch.name === 'AbortError')) throw errorCancelado();
          if (esUltimo) {
            // La respuesta 200 final de Drive no trae CORS: el fallo de fetch
            // es esperado si el trozo llegó. Lo confirma upload-finalizar.
            offset = total;
            continue;
          }
          // Red caída a mitad: consultar el rango aceptado con un PUT vacío.
          try {
            var rq = await fetchImpl(sessionUrl, {
              method: 'PUT',
              headers: { 'Content-Range': 'bytes */' + total },
              signal: signal || undefined
            });
            if (rq.status === 308) {
              var nuevo = offsetDeRange(cabeceraRange(rq), offset);
              if (nuevo > offset) { offset = nuevo; intentos = 0; progreso(offset, 'subiendo'); }
              else {
                intentos++;
                if (intentos > MAX_REINTENTOS) throw crearError('No se pudo reanudar la subida. Comprueba la conexión y vuelve a intentarlo.', 'RED');
                await esperar(500 * Math.pow(2, Math.min(intentos - 1, 4)), signal);
              }
              continue;
            }
            if (rq.status === 200 || rq.status === 201) { offset = total; intentos = 0; progreso(total, 'procesando'); continue; }
            if (rq.status === 429 || rq.status >= 500) {
              intentos++;
              if (intentos > MAX_REINTENTOS) throw crearError('Drive no respondió al consultar la subida (' + rq.status + ')', rq.status);
              await esperar(500 * Math.pow(2, Math.min(intentos - 1, 4)), signal);
              continue;
            }
            var msgEstado = await textoRespuesta(rq);
            throw crearError('No se pudo consultar la subida (' + rq.status + ')' + (msgEstado ? ': ' + msgEstado : ''), rq.status);
          } catch (errEstado) {
            if (abortada(signal) || (errEstado && errEstado.name === 'AbortError')) throw errorCancelado();
            if (errEstado && typeof errEstado.code === 'number' && errEstado.code >= 400 && errEstado.code < 500 && errEstado.code !== 429 && errEstado.code !== 409) throw errEstado;
            // La consulta también puede fallar por CORS si la subida ya está
            // completa (200 sin Access-Control-Allow-Origin). Resolver con el backend.
            try {
              var finRed = await finalizarUnaVez();
              if (finRed.procesando) { offset = total; intentos = 0; progreso(total, 'procesando'); continue; }
              if (!finRed.incompleto) { progreso(total, 'completado'); return finRed.res; }
              if (finRed.offset !== null) { offset = finRed.offset; intentos = 0; progreso(offset, 'subiendo'); continue; }
            } catch (errFinRed) {
              if (abortada(signal) || (errFinRed && errFinRed.name === 'AbortError')) throw errorCancelado();
              if (errFinRed && !reintentableFinalizar(errFinRed)) throw errFinRed;
            }
            intentos++;
            if (intentos > MAX_REINTENTOS) throw crearError('No se pudo reanudar la subida. Comprueba la conexión y vuelve a intentarlo.', 'RED');
            await esperar(500 * Math.pow(2, Math.min(intentos - 1, 4)), signal);
            continue;
          }
        }

        if (res.status === 308) {
          var rng = cabeceraRange(res);
          var sig = offsetDeRange(rng, end + 1);
          if (sig <= offset) sig = end + 1;
          offset = Math.min(total, sig);
          intentos = 0;
          progreso(offset, 'subiendo');
          continue;
        }
        if (res.status === 200 || res.status === 201) {
          offset = total;
          intentos = 0;
          progreso(total, 'procesando');
          continue;
        }
        if (res.status === 429 || res.status >= 500) {
          intentos++;
          if (intentos > MAX_REINTENTOS) throw crearError('Drive no respondió al subir el archivo (' + res.status + ')', res.status);
          await esperar(500 * Math.pow(2, Math.min(intentos - 1, 4)), signal);
          continue;
        }
        var msg = await textoRespuesta(res);
        throw crearError('No se pudo subir el archivo (' + res.status + ')' + (msg ? ': ' + msg : ''), res.status);
      }
    } catch (err) {
      if (err && (err.code === 'CANCELADO' || err.name === 'AbortError')) {
        if (uploadId) { try { await api.cancelarSubida(uploadId); } catch (e) {} }
        throw errorCancelado();
      }
      // No cancelar una subida completa o en finalización: el servidor puede
      // seguir trabajando y aplicar el cambio aunque la petición ya venció.
      var noCancelar = !!(err && (err.code === 'OCUPADO' || err.code === 409 || err.code === 'TIMEOUT_RED' || err.code === 'FINALIZAR_TIMEOUT'));
      if (uploadId && !noCancelar) {
        try { await api.cancelarSubida(uploadId); } catch (e2) {}
      }
      throw err;
    } finally {
      if (conAvisoSalida && typeof window !== 'undefined' && window.removeEventListener) {
        window.removeEventListener('beforeunload', antesDeSalir);
      }
    }
  }

  var SubidasDrive = {
    disponible: disponible,
    esFallback: esFallback,
    subir: subir,
    limitePara: limitePara,
    limitesConfig: limitesConfig,
    mimeDeArchivo: mimeDeArchivo,
    normalizarMime: normalizarMime,
    formatoPeso: formatoPeso,
    mb: mb,
    _sha256Hex: sha256Hex
  };

  global.SubidasDrive = SubidasDrive;
  if (typeof module !== 'undefined' && module.exports) module.exports = SubidasDrive;
})(typeof globalThis !== 'undefined' ? globalThis : this);
