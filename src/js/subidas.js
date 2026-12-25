/**
 * Subida resumible directa a Google Drive (frontend).
 *
 * Flujo: upload-sesion (GAS) -> PUT por trozos a Drive -> upload-finalizar (GAS).
 * La respuesta 200 final de Drive no trae cabecera CORS (comprobado en el PoC),
 * así que el último trozo se da por enviado y quien confirma el archivo es
 * `upload-finalizar` en el servidor. Si la subida se corta, se consulta el
 * rango aceptado y se continúa sin volver a enviar los trozos ya aceptados.
 *
 * Mejoras de fluidez:
 *  - La sesión (uploadId + URL resumible + trozo) se guarda en IndexedDB. Si
 *    se recarga la página y se vuelve a elegir el mismo archivo, la subida
 *    sigue donde estaba (consulta a `upload-finalizar` el offset aceptado).
 *  - `onProgreso` recibe `velocidad` (bytes/s) y `etaSegundos`.
 *  - Se puede pausar y reanudar sin cancelar la sesión (`opciones.pausa`).
 *  - Panel flotante global con todas las subidas en curso: progreso, velocidad,
 *    tiempo restante, pausar/reanudar y cancelar.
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
  // La sesión del backend (CacheService) dura 6 h: pasado ese plazo no sirve.
  var SESION_MAX_MS = 6 * 60 * 60 * 1000;
  var VELOCIDAD_MIN_MS = 250;
  var IDB_NOMBRE = 'gn-subidas';
  var IDB_STORE = 'sesiones';

  // Respaldo en memoria (pruebas o navegadores sin IndexedDB ni localStorage).
  var _memSesiones = {};
  var _idbPromesa = null;
  // Subidas registradas para el panel global.
  var _registro = [];
  var _registroSeq = 0;
  var _panelListo = false;

  function cfg() {
    try { if (typeof CONFIG !== 'undefined' && CONFIG) return CONFIG; } catch (e) {}
    return (global && global.CONFIG) || {};
  }

  function ahora() { return Date.now(); }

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

  /** Velocidad legible: «850 KB/s», «1,2 MB/s». Vacío si no hay dato. */
  function formatoVelocidad(bytesPorSeg) {
    var n = Number(bytesPorSeg) || 0;
    if (n <= 0) return '';
    if (n < 1024) return Math.round(n) + ' B/s';
    if (n < MB) return Math.max(1, Math.round(n / 1024)) + ' KB/s';
    return (n / MB).toFixed(n >= 10 * MB ? 0 : 1).replace('.', ',') + ' MB/s';
  }

  /** Tiempo restante legible: «35 s», «2 min 10 s», «1 h 5 min». */
  function formatoEta(segundos) {
    // null/undefined/'' no son 0: Number(null) es 0 y mostraba «1 s» sin datos.
    if (segundos === null || segundos === undefined || segundos === '') return '';
    var s = Number(segundos);
    if (!isFinite(s) || s <= 0) return '';
    if (s < 1) return '1 s';
    if (s < 60) return Math.round(s) + ' s';
    var m = Math.floor(s / 60);
    var r = Math.round(s % 60);
    if (m >= 60) return Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
    return m + ' min' + (r ? ' ' + r + ' s' : '');
  }

  /** Texto corto de velocidad y tiempo restante para las barras de progreso. */
  function textoProgreso(p) {
    if (!p) return '';
    var partes = [];
    var v = formatoVelocidad(p.velocidad);
    if (v) partes.push(v);
    var eta = formatoEta(p.etaSegundos);
    if (eta && p.estado === 'subiendo') partes.push('faltan ' + eta);
    if (p.estado === 'pausado') partes.push('en pausa');
    return partes.join(' · ');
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

  // ==================== Sesiones guardadas (IndexedDB) ====================

  function tieneIdb() {
    try {
      return typeof indexedDB !== 'undefined' && !!indexedDB && typeof indexedDB.open === 'function';
    } catch (e) { return false; }
  }

  function abrirIdb() {
    if (!tieneIdb()) return Promise.resolve(null);
    if (_idbPromesa) return _idbPromesa;
    _idbPromesa = new Promise(function (resolve) {
      try {
        var req = indexedDB.open(IDB_NOMBRE, 1);
        req.onupgradeneeded = function () {
          try {
            var db = req.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath: 'clave' });
          } catch (e) {}
        };
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
        req.onblocked = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
    return _idbPromesa;
  }

  async function idbOperacion(modo, ejecutar) {
    var db = await abrirIdb();
    if (!db) return { ok: false, valor: null };
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(IDB_STORE, modo);
        var store = tx.objectStore(IDB_STORE);
        var req = ejecutar(store);
        if (req && typeof req === 'object' && 'onsuccess' in req) {
          req.onsuccess = function () { resolve({ ok: true, valor: req.result }); };
          req.onerror = function () { resolve({ ok: false, valor: null }); };
        } else {
          tx.oncomplete = function () { resolve({ ok: true, valor: true }); };
          tx.onerror = function () { resolve({ ok: false, valor: null }); };
          tx.onabort = function () { resolve({ ok: false, valor: null }); };
        }
      } catch (e) { resolve({ ok: false, valor: null }); }
    });
  }

  async function leerSesion(clave) {
    if (!clave) return null;
    if (tieneIdb()) {
      var r = await idbOperacion('readonly', function (store) { return store.get(clave); });
      if (r.ok) return r.valor || null;
    }
    try {
      if (typeof localStorage !== 'undefined') {
        var raw = localStorage.getItem('gn_subida_sesion_' + clave);
        if (raw) return JSON.parse(raw);
      }
    } catch (e) {}
    return _memSesiones[clave] || null;
  }

  async function guardarSesion(clave, reg) {
    if (!clave || !reg) return false;
    var copia = {};
    Object.keys(reg).forEach(function (k) { copia[k] = reg[k]; });
    copia.clave = clave;
    copia.actualizado = ahora();
    _memSesiones[clave] = copia;
    if (tieneIdb()) {
      var r = await idbOperacion('readwrite', function (store) { return store.put(copia); });
      if (r.ok) {
        try { if (typeof localStorage !== 'undefined') localStorage.removeItem('gn_subida_sesion_' + clave); } catch (e) {}
        return true;
      }
    }
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem('gn_subida_sesion_' + clave, JSON.stringify(copia));
    } catch (e) {}
    return true;
  }

  async function borrarSesion(clave) {
    if (!clave) return;
    delete _memSesiones[clave];
    if (tieneIdb()) {
      await idbOperacion('readwrite', function (store) { return store.delete(clave); });
    }
    try { if (typeof localStorage !== 'undefined') localStorage.removeItem('gn_subida_sesion_' + clave); } catch (e) {}
  }

  /** Clave estable para reconocer el mismo archivo en otra carga de la página. */
  function claveSesion(archivo, datos, mime) {
    var nombre = String((archivo && archivo.name) || (datos && datos.nombre) || '').trim();
    var lm = Number(archivo && archivo.lastModified) || 0;
    return [
      String((datos && datos.destino) || ''),
      String((datos && datos.tipo) || ''),
      normalizarMime(mime),
      nombre,
      String(Number(archivo && archivo.size) || 0),
      String(lm)
    ].join('|');
  }

  // ==================== Panel global de subidas ====================

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function estadoEtiqueta(e) {
    if (e.estado === 'pausado' || e.pausado) return 'En pausa';
    if (e.estado === 'procesando') return 'Procesando…';
    if (e.estado === 'completado') return 'Completado';
    if (e.estado === 'error') return 'Error';
    if (e.estado === 'cancelado') return 'Cancelada';
    if (e.estado === 'preparando') return 'Preparando…';
    return 'Subiendo…';
  }

  function panelHtml() {
    var items = _registro.map(function (e) {
      var pct = Math.max(0, Math.min(100, Math.round(Number(e.porcentaje) || 0)));
      var activa = e.estado !== 'completado' && e.estado !== 'error' && e.estado !== 'cancelado';
      var meta = [];
      if (e.estado === 'completado') meta.push('Completado');
      else if (e.estado === 'error') meta.push(e.error || 'No se pudo subir');
      else {
        meta.push(formatoPeso(e.subido) + ' de ' + formatoPeso(e.total));
        var txt = textoProgreso(e);
        if (txt) meta.push(txt);
      }
      var botones = '';
      if (activa) {
        if (e.estado === 'pausado' || e.pausado) botones += '<button type="button" class="subidas-btn" data-subida-accion="reanudar">Reanudar</button>';
        else botones += '<button type="button" class="subidas-btn" data-subida-accion="pausar"' + (e.estado === 'procesando' ? ' disabled' : '') + '>Pausar</button>';
        botones += '<button type="button" class="subidas-btn subidas-btn--danger" data-subida-accion="cancelar">Cancelar</button>';
      }
      return '<li class="subidas-item" data-subida-id="' + escHtml(e.id) + '">' +
        '<div class="subidas-item-top"><span class="subidas-item-nombre">' + escHtml(e.nombre || 'Archivo') + '</span>' +
        '<span class="subidas-item-pct">' + (e.estado === 'completado' ? '100 %' : pct + ' %') + '</span></div>' +
        '<div class="subidas-barra" role="progressbar" aria-label="Progreso de ' + escHtml(e.nombre || 'archivo') + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><span style="width:' + pct + '%"></span></div>' +
        '<div class="subidas-item-meta"><span class="subidas-item-estado">' + escHtml(meta.join(' · ')) + '</span>' +
        '<span class="subidas-item-btns">' + botones + '</span></div>' +
        '</li>';
    }).join('');
    return '<div class="subidas-panel-head">' +
      '<button type="button" class="subidas-panel-toggle" data-subida-accion="plegar" aria-expanded="true" aria-label="Plegar o desplegar el panel de subidas">' +
      '<strong>Subidas</strong><span class="subidas-panel-count">' + _registro.length + '</span></button>' +
      '</div>' +
      '<ul class="subidas-panel-lista">' + items + '</ul>';
  }

  function entradaPorId(id) {
    for (var i = 0; i < _registro.length; i++) if (_registro[i].id === id) return _registro[i];
    return null;
  }

  function montarPanel() {
    if (typeof document === 'undefined' || !document.body) return null;
    // Devuelve siempre el panel existente: pintarPanel() repinta su contenido en
    // cada progreso, pausa o cambio de estado. Antes se devolvía null a partir
    // del segundo render y el panel se quedaba congelado en el primer estado.
    var panel = document.getElementById('gn-subidas-panel');
    if (!panel) {
      panel = document.createElement('aside');
      panel.id = 'gn-subidas-panel';
      panel.className = 'subidas-panel';
      panel.setAttribute('role', 'region');
      panel.setAttribute('aria-label', 'Subidas en curso');
      panel.hidden = true;
      document.body.appendChild(panel);
      panel.addEventListener('click', function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest('[data-subida-accion]') : null;
        if (!btn) return;
        var accion = btn.getAttribute('data-subida-accion');
        if (accion === 'plegar') {
          var plegado = panel.classList.toggle('is-collapsed');
          btn.setAttribute('aria-expanded', plegado ? 'false' : 'true');
          return;
        }
        var item = btn.closest('.subidas-item');
        var entrada = item ? entradaPorId(item.getAttribute('data-subida-id')) : null;
        if (!entrada) return;
        if (accion === 'pausar' && typeof entrada.pausar === 'function') entrada.pausar();
        else if (accion === 'reanudar' && typeof entrada.reanudar === 'function') entrada.reanudar();
        else if (accion === 'cancelar' && typeof entrada.cancelar === 'function') entrada.cancelar();
      });
      _panelListo = true;
    }
    return panel;
  }

  function pintarPanel() {
    if (typeof document === 'undefined' || !document.body) return;
    var panel = montarPanel();
    if (!panel) return;
    if (!_registro.length) {
      panel.hidden = true;
      panel.innerHTML = '';
      return;
    }
    var plegado = panel.classList.contains('is-collapsed');
    panel.innerHTML = panelHtml();
    var toggle = panel.querySelector('.subidas-panel-toggle');
    if (toggle) toggle.setAttribute('aria-expanded', plegado ? 'false' : 'true');
    panel.hidden = false;
  }

  function crearEntrada(datos) {
    var entrada = {
      id: 'sub_' + (++_registroSeq).toString(36) + '_' + ahora().toString(36),
      nombre: datos.nombre || 'Archivo',
      destino: datos.destino || '',
      total: Number(datos.total) || 0,
      subido: 0,
      porcentaje: 0,
      estado: 'preparando',
      velocidad: 0,
      etaSegundos: null,
      pausado: false,
      error: '',
      _pausa: datos.pausa || null,
      _cancelar: datos.cancelar || null,
      _timerQuitar: null,
      pausar: function () {
        if (!entrada._pausa) return;
        if (entrada.estado === 'completado' || entrada.estado === 'error' || entrada.estado === 'cancelado') return;
        entrada._pausa.pausado = true;
        entrada.pausado = true;
        entrada.estado = 'pausado';
        pintarPanel();
      },
      reanudar: function () {
        if (!entrada._pausa) return;
        entrada._pausa.pausado = false;
        entrada.pausado = false;
        if (entrada.estado === 'pausado') entrada.estado = 'subiendo';
        pintarPanel();
      },
      cancelar: function () {
        if (entrada.estado === 'completado' || entrada.estado === 'error' || entrada.estado === 'cancelado') return;
        try { if (typeof entrada._cancelar === 'function') entrada._cancelar(); } catch (e) {}
      }
    };
    _registro.push(entrada);
    pintarPanel();
    return entrada;
  }

  function quitarEntrada(entrada, demoraMs) {
    if (!entrada) return;
    var quitar = function () {
      var i = _registro.indexOf(entrada);
      if (i !== -1) _registro.splice(i, 1);
      pintarPanel();
    };
    if (demoraMs > 0 && typeof setTimeout === 'function') {
      if (entrada._timerQuitar) return;
      entrada._timerQuitar = setTimeout(quitar, demoraMs);
    } else quitar();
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
   * opciones: {onProgreso({subido,total,porcentaje,estado,velocidad,etaSegundos}),
   *            signal, pausa:{pausado}, API?, fetch?, almacen?, sinReanudar?}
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
    var signalExterno = opciones.signal || null;
    var ctrlInterno = (typeof AbortController !== 'undefined' && AbortController) ? new AbortController() : null;
    var senal = ctrlInterno ? ctrlInterno.signal : signalExterno;
    if (ctrlInterno && signalExterno) {
      try {
        if (signalExterno.aborted) ctrlInterno.abort();
        else if (signalExterno.addEventListener) signalExterno.addEventListener('abort', function () { try { ctrlInterno.abort(); } catch (e) {} }, { once: true });
      } catch (e) {}
    }
    var pausa = opciones.pausa || {};
    var almacen = opciones.almacen || { leer: leerSesion, guardar: guardarSesion, borrar: borrarSesion };

    var nombreVisible = String((datos && datos.nombre) || archivo.name || 'archivo');
    var clave = claveSesion(archivo, datos, mime);

    var velocidad = 0;
    var ultimaMuestra = { t: ahora(), b: 0 };
    var entrada = null;
    var progreso = function (subido, estado) {
      var s = Math.max(0, Math.min(totalArchivo, Number(subido) || 0));
      var st = estado || 'subiendo';
      var t = ahora();
      if (st === 'subiendo') {
        if (s > ultimaMuestra.b) {
          var dt = t - ultimaMuestra.t;
          if (dt >= VELOCIDAD_MIN_MS) {
            var inst = (s - ultimaMuestra.b) / (dt / 1000);
            velocidad = velocidad > 0 ? (velocidad * 0.65 + inst * 0.35) : inst;
            ultimaMuestra = { t: t, b: s };
          }
        } else if (s < ultimaMuestra.b) {
          ultimaMuestra = { t: t, b: s };
        }
      }
      var eta = null;
      if (st === 'completado') eta = 0;
      else if (velocidad > 0 && s < totalArchivo) eta = Math.max(1, Math.round((totalArchivo - s) / velocidad));
      var datosProgreso = {
        subido: s,
        total: totalArchivo,
        porcentaje: totalArchivo ? Math.round((s / totalArchivo) * 100) : 0,
        estado: st,
        velocidad: Math.round(velocidad),
        etaSegundos: eta
      };
      if (entrada) {
        entrada.subido = s;
        entrada.porcentaje = datosProgreso.porcentaje;
        entrada.estado = st;
        entrada.pausado = st === 'pausado';
        entrada.velocidad = datosProgreso.velocidad;
        entrada.etaSegundos = eta;
        pintarPanel();
      }
      try { onProgreso(datosProgreso); } catch (e) {}
    };

    var payloadSesion = {};
    Object.keys(datos || {}).forEach(function (k) { payloadSesion[k] = datos[k]; });
    payloadSesion.destino = destino;
    payloadSesion.nombre = (datos && datos.nombre) || archivo.name || 'archivo';
    payloadSesion.mime_type = mime;
    payloadSesion.size = totalArchivo;

    var saliendo = false;
    var antesDeSalir = function (ev) {
      saliendo = true;
      try { ev.preventDefault(); ev.returnValue = ''; } catch (e) {}
      return '';
    };
    var conAvisoSalida = false;

    var uploadId = '';
    var sessionUrl = '';
    var chunk = Math.max(256 * 1024, Number(c.subidaChunkBytes) || 5 * MB);
    var total = totalArchivo;
    var offset = 0;
    var sha256 = '';
    var sesionViva = false;
    var terminado = false;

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

    var recordarProgreso = async function (subido, extra) {
      if (!uploadId || !sessionUrl) return;
      var reg = {
        uploadId: uploadId,
        sessionUrl: sessionUrl,
        chunkBytes: chunk,
        total: total,
        mime: mime,
        destino: destino,
        tipo: String((datos && datos.tipo) || ''),
        nombre: nombreVisible,
        subido: Math.max(0, Math.min(total, Number(subido) || 0))
      };
      if (extra) Object.keys(extra).forEach(function (k) { reg[k] = extra[k]; });
      try { await almacen.guardar(clave, reg); } catch (e) {}
    };

    try {
      // Reanudar una sesión guardada de una carga anterior con el mismo archivo.
      var guardada = null;
      if (!opciones.sinReanudar) {
        try {
          var cand = await almacen.leer(clave);
          var tCand = Number(cand && cand.total) || 0;
          var sCand = Number(cand && cand.subido) || 0;
          var edad = cand ? (ahora() - Number(cand.actualizado || 0)) : Infinity;
          if (cand && cand.uploadId && cand.sessionUrl && tCand === totalArchivo && sCand > 0 && edad >= 0 && edad < SESION_MAX_MS) guardada = cand;
        } catch (e) { guardada = null; }
      }
      if (guardada) {
        uploadId = String(guardada.uploadId);
        sessionUrl = String(guardada.sessionUrl);
        chunk = Math.max(256 * 1024, Number(guardada.chunkBytes) || chunk);
        chunk = Math.floor(chunk / (256 * 1024)) * (256 * 1024) || 5 * MB;
        var seguirGuardada = true;
        try {
          var finG = await finalizarUnaVez();
          if (finG.procesando) {
            offset = total;
            sesionViva = true;
          } else if (!finG.incompleto && finG.res) {
            await almacen.borrar(clave);
            progreso(totalArchivo, 'completado');
            return finG.res;
          } else if (finG.offset !== null && finG.offset !== undefined) {
            offset = finG.offset;
            sesionViva = true;
          } else {
            offset = Math.min(total, Number(guardada.subido) || 0);
            sesionViva = true;
          }
        } catch (errG) {
          if (abortada(senal)) throw errorCancelado();
          var caducada = !!(errG && (errG.code === 'SESION_CADUCADA' || errG.code === 'CANCELADA' || errG.code === 'SESION_INVALIDA'));
          var falloRed = !!(errG && (errG.code === 'TIMEOUT_RED' || errG.code === 408 || (typeof errG.code === 'number' && errG.code >= 500)));
          if (caducada || !falloRed) {
            seguirGuardada = false;
          } else {
            offset = Math.min(total, Number(guardada.subido) || 0);
            sesionViva = true;
          }
        }
        if (!seguirGuardada) {
          try { await almacen.borrar(clave); } catch (e) {}
          uploadId = '';
          sessionUrl = '';
          offset = 0;
          sesionViva = false;
          guardada = null;
        }
      }

      if (!sesionViva) {
        var sesRes = await api.crearSesionSubida(payloadSesion);
        var s = (sesRes && sesRes.data) || {};
        uploadId = String(s.uploadId || '');
        if (!uploadId || !s.sessionUrl) throw crearError('El servidor no devolvió una sesión de subida válida', 'SESION_INVALIDA');
        total = Number(s.total || totalArchivo);
        if (total !== totalArchivo) throw crearError('El tamaño de la sesión no coincide con el archivo', 'TAMANO_NO_COINCIDE');
        chunk = Math.max(256 * 1024, Number(s.chunkBytes) || Number(c.subidaChunkBytes) || 5 * MB);
        chunk = Math.floor(chunk / (256 * 1024)) * (256 * 1024) || 5 * MB;
        sessionUrl = String(s.sessionUrl);
        sesionViva = true;
        offset = 0;
      }

      sha256 = await sha256Hex(archivo);

      if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('beforeunload', antesDeSalir);
        if (window.addEventListener) window.addEventListener('pagehide', antesDeSalir);
        conAvisoSalida = true;
      }

      entrada = crearEntrada({
        nombre: nombreVisible,
        destino: destino,
        total: total,
        pausa: pausa,
        cancelar: function () {
          if (ctrlInterno) { try { ctrlInterno.abort(); } catch (e) {} }
        }
      });
      entrada.estado = 'subiendo';
      entrada.subido = offset;
      entrada.porcentaje = total ? Math.round((offset / total) * 100) : 0;
      pintarPanel();
      ultimaMuestra = { t: ahora(), b: offset };

      var cancelarSilencioso = async function () {
        if (!uploadId) return;
        try { await api.cancelarSubida(uploadId); } catch (e) {}
      };

      var intentos = 0;
      var finalizandoDesde = 0;
      var intentosFinalizar = 0;
      var enPausa = false;
      progreso(offset, 'subiendo');

      while (true) {
        if (abortada(senal)) throw errorCancelado();
        if (pausa.pausado) {
          if (!enPausa) {
            enPausa = true;
            progreso(offset, 'pausado');
            try { await recordarProgreso(offset); } catch (e) {}
          }
          await esperar(300, senal);
          continue;
        }
        if (enPausa) {
          enPausa = false;
          velocidad = 0;
          ultimaMuestra = { t: ahora(), b: offset };
          progreso(offset, 'subiendo');
        }
        if (offset >= total) {
          if (!finalizandoDesde) {
            finalizandoDesde = Date.now();
            progreso(total, 'procesando');
          }
          var fin;
          try {
            fin = await finalizarUnaVez();
          } catch (errFin) {
            if (abortada(senal)) throw errorCancelado();
            if (!reintentableFinalizar(errFin)) throw errFin;
            intentosFinalizar++;
            if (intentosFinalizar > MAX_REINTENTOS || (Date.now() - finalizandoDesde) >= plazoFinalizar) {
              var eFin = crearError('El servidor no pudo confirmar la subida a tiempo. Vuelve a intentarlo.', 'FINALIZAR_TIMEOUT');
              eFin.cause = errFin;
              throw eFin;
            }
            var esperaFin = Math.min(5000, 600 * Math.pow(2, Math.min(intentosFinalizar - 1, 3)));
            await esperar(Math.min(esperaFin, Math.max(1, plazoFinalizar - (Date.now() - finalizandoDesde))), senal);
            continue;
          }
          if (fin.procesando) {
            if ((Date.now() - finalizandoDesde) >= plazoFinalizar) {
              throw crearError('El servidor sigue procesando la subida. Vuelve a intentarlo en unos segundos.', 'FINALIZAR_TIMEOUT');
            }
            await esperar(Math.min(esperaProcesando, Math.max(1, plazoFinalizar - (Date.now() - finalizandoDesde))), senal);
            continue;
          }
          if (!fin.incompleto) {
            terminado = true;
            try { await almacen.borrar(clave); } catch (e) {}
            progreso(total, 'completado');
            if (entrada) quitarEntrada(entrada, 2200);
            return fin.res;
          }
          if (fin.offset !== null && fin.offset >= total) {
            intentosFinalizar++;
            if (intentosFinalizar > MAX_REINTENTOS || (Date.now() - finalizandoDesde) >= plazoFinalizar) {
              throw crearError('El servidor no pudo confirmar la subida. Inténtalo de nuevo.', 'FINALIZAR_TIMEOUT');
            }
            await esperar(800, senal);
            continue;
          }
          offset = fin.offset || 0;
          intentos = 0;
          finalizandoDesde = 0;
          intentosFinalizar = 0;
          ultimaMuestra = { t: ahora(), b: offset };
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
            signal: senal || undefined
          });
        } catch (errFetch) {
          if (abortada(senal) || (errFetch && errFetch.name === 'AbortError')) throw errorCancelado();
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
              signal: senal || undefined
            });
            if (rq.status === 308) {
              var nuevo = offsetDeRange(cabeceraRange(rq), offset);
              if (nuevo > offset) { offset = nuevo; intentos = 0; ultimaMuestra = { t: ahora(), b: offset }; progreso(offset, 'subiendo'); try { await recordarProgreso(offset); } catch (e) {} }
              else {
                intentos++;
                if (intentos > MAX_REINTENTOS) throw crearError('No se pudo reanudar la subida. Comprueba la conexión y vuelve a intentarlo.', 'RED');
                await esperar(500 * Math.pow(2, Math.min(intentos - 1, 4)), senal);
              }
              continue;
            }
            if (rq.status === 200 || rq.status === 201) { offset = total; intentos = 0; progreso(total, 'procesando'); continue; }
            if (rq.status === 429 || rq.status >= 500) {
              intentos++;
              if (intentos > MAX_REINTENTOS) throw crearError('Drive no respondió al consultar la subida (' + rq.status + ')', rq.status);
              await esperar(500 * Math.pow(2, Math.min(intentos - 1, 4)), senal);
              continue;
            }
            var msgEstado = await textoRespuesta(rq);
            throw crearError('No se pudo consultar la subida (' + rq.status + ')' + (msgEstado ? ': ' + msgEstado : ''), rq.status);
          } catch (errEstado) {
            if (abortada(senal) || (errEstado && errEstado.name === 'AbortError')) throw errorCancelado();
            if (errEstado && typeof errEstado.code === 'number' && errEstado.code >= 400 && errEstado.code < 500 && errEstado.code !== 429 && errEstado.code !== 409) throw errEstado;
            // La consulta también puede fallar por CORS si la subida ya está
            // completa (200 sin Access-Control-Allow-Origin). Resolver con el backend.
            try {
              var finRed = await finalizarUnaVez();
              if (finRed.procesando) { offset = total; intentos = 0; progreso(total, 'procesando'); continue; }
              if (!finRed.incompleto) {
                terminado = true;
                try { await almacen.borrar(clave); } catch (e) {}
                progreso(total, 'completado');
                if (entrada) quitarEntrada(entrada, 2200);
                return finRed.res;
              }
              if (finRed.offset !== null) { offset = finRed.offset; intentos = 0; ultimaMuestra = { t: ahora(), b: offset }; progreso(offset, 'subiendo'); continue; }
            } catch (errFinRed) {
              if (abortada(senal) || (errFinRed && errFinRed.name === 'AbortError')) throw errorCancelado();
              if (errFinRed && !reintentableFinalizar(errFinRed)) throw errFinRed;
            }
            intentos++;
            if (intentos > MAX_REINTENTOS) throw crearError('No se pudo reanudar la subida. Comprueba la conexión y vuelve a intentarlo.', 'RED');
            await esperar(500 * Math.pow(2, Math.min(intentos - 1, 4)), senal);
            continue;
          }
        }

        if (res.status === 308) {
          var rng = cabeceraRange(res);
          var sig = offsetDeRange(rng, end + 1);
          if (sig <= offset) sig = end + 1;
          offset = Math.min(total, sig);
          intentos = 0;
          // No se reinicia ultimaMuestra aquí: progreso() necesita el tramo
          // recorrido desde la muestra anterior para calcular velocidad y ETA.
          progreso(offset, 'subiendo');
          try { await recordarProgreso(offset); } catch (e) {}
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
          await esperar(500 * Math.pow(2, Math.min(intentos - 1, 4)), senal);
          continue;
        }
        var msg = await textoRespuesta(res);
        throw crearError('No se pudo subir el archivo (' + res.status + ')' + (msg ? ': ' + msg : ''), res.status);
      }
    } catch (err) {
      if (err && (err.code === 'CANCELADO' || err.name === 'AbortError')) {
        if (uploadId && !saliendo) { try { await api.cancelarSubida(uploadId); } catch (e) {} }
        if (!saliendo) { try { await almacen.borrar(clave); } catch (e) {} }
        if (entrada) quitarEntrada(entrada, 0);
        throw errorCancelado();
      }
      // No cancelar una subida completa o en finalización: el servidor puede
      // seguir trabajando y aplicar el cambio aunque la petición ya venció.
      var noCancelar = !!(err && (err.code === 'OCUPADO' || err.code === 409 || err.code === 'TIMEOUT_RED' || err.code === 'FINALIZAR_TIMEOUT'));
      if (saliendo) {
        // La página se está cerrando: se conserva la sesión guardada para
        // continuar la subida al volver a elegir el mismo archivo.
        if (entrada) quitarEntrada(entrada, 0);
        throw err;
      }
      if (uploadId && !noCancelar) {
        try { await api.cancelarSubida(uploadId); } catch (e2) {}
      }
      if (!noCancelar) { try { await almacen.borrar(clave); } catch (e3) {} }
      if (entrada) {
        entrada.estado = 'error';
        entrada.error = (err && err.message) ? String(err.message) : 'No se pudo subir';
        pintarPanel();
        quitarEntrada(entrada, 4500);
      }
      throw err;
    } finally {
      if (conAvisoSalida && typeof window !== 'undefined' && window.removeEventListener) {
        window.removeEventListener('beforeunload', antesDeSalir);
        window.removeEventListener('pagehide', antesDeSalir);
      }
      if (!terminado && entrada && saliendo) quitarEntrada(entrada, 0);
    }
  }

  /** Pausa, reanuda o cancela una subida por su id (las del panel). */
  function pausar(id) { var e = entradaPorId(id); if (e) e.pausar(); }
  function reanudar(id) { var e = entradaPorId(id); if (e) e.reanudar(); }
  function cancelar(id) { var e = entradaPorId(id); if (e) e.cancelar(); }

  var SubidasDrive = {
    disponible: disponible,
    esFallback: esFallback,
    subir: subir,
    limitePara: limitePara,
    limitesConfig: limitesConfig,
    mimeDeArchivo: mimeDeArchivo,
    normalizarMime: normalizarMime,
    formatoPeso: formatoPeso,
    formatoVelocidad: formatoVelocidad,
    formatoEta: formatoEta,
    textoProgreso: textoProgreso,
    pausar: pausar,
    reanudar: reanudar,
    cancelar: cancelar,
    activas: function () { return _registro.slice(); },
    _claveSesion: claveSesion,
    _sha256Hex: sha256Hex
  };

  global.SubidasDrive = SubidasDrive;
  if (typeof module !== 'undefined' && module.exports) module.exports = SubidasDrive;
})(typeof globalThis !== 'undefined' ? globalThis : this);
