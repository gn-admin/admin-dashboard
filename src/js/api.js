/**
 * Capa de API - Peticiones reales a Apps Script con JWT.
 */

const API = {
  // Apps Script responde en 2-7 s, pero a veces deja una petición colgada. Sin
  // límite, la promesa no se resuelve nunca y la pantalla se queda en el
  // esqueleto (la lista queda en `_loading[key]`). Con timeout (y reintento en
  // lecturas) la pantalla acaba pintando el error con «Reintentar» en vez de
  // colgarse. Las escrituras no se reintentan: un POST que falla por red pudo
  // llegar al servidor y repetirlo duplicaría filas, ficheros de Drive o
  // correos, que no tienen idempotencia.
  // Se puede ajustar en pruebas.
  _tiemposRed: { lectura: 20000, escritura: 45000, espera: 800, intentos: 2 },

  async _fetch(url, opts = {}) {
    // Permiten afinar por llamada: `inicio` junta varias hojas en una ejecución
    // y no debe reintentarse (un reintento duplicaría el coste de un timeout).
    const { timeoutMs, intentos: intentosLlamada, ...opciones } = opts;
    const escribe = String(opciones.method || 'GET').toUpperCase() !== 'GET';
    const limite = timeoutMs || (escribe ? this._tiemposRed.escritura : this._tiemposRed.lectura);
    // `intentos` solo aplica a las lecturas: las escrituras se envían una vez.
    const intentos = escribe ? 1 : (intentosLlamada || this._tiemposRed.intentos);
    let ultimo = null;
    for (let intento = 1; intento <= intentos; intento++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), limite);
      // Se respeta la señal del llamador cuando la hay.
      let senal = ctrl.signal;
      if (opciones.signal) {
        senal = (typeof AbortSignal !== 'undefined' && AbortSignal.any)
          ? AbortSignal.any([opciones.signal, ctrl.signal])
          : opciones.signal;
      }
      try {
        return await fetch(url, { ...opciones, signal: senal });
      } catch (err) {
        ultimo = err;
        // Un guardado que falla por red o se agota puede haber llegado al
        // servidor. Las altas son idempotentes porque el front manda `id` y
        // `appendToSheet` hace upsert, pero las subidas a Drive (`upload-*`,
        // `web-media-subir`) y el envío de contratos por email
        // (`send-contrato-email`) crean fichero o correo nuevo en cada intento.
        // Por eso ningún POST se reintenta aquí.
        if (escribe) break;
      } finally {
        clearTimeout(timer);
      }
      if (intento < intentos) {
        await new Promise(r => setTimeout(r, this._tiemposRed.espera * intento));
      }
    }
    const err = new Error(
      'El servidor no respondió ' + (escribe ? 'al guardar' : 'al consultar') +
      '. Comprueba la conexión y vuelve a intentarlo.'
    );
    err.status = 'error';
    err.code = 'TIMEOUT_RED';
    err.cause = ultimo;
    throw err;
  },

  // El backend responde siempre HTTP 200 y marca `status`: 'success' | 'warning'
  // | 'error'. Aqui se respeta: warning y error se lanzan con `err.status` para
  // que la UI pinte el snackbar gris neutro o rojo; success devuelve el dato.
  async _resultado(res) {
    if (!res.ok) {
      const e = new Error(`HTTP ${res.status}: ${res.statusText}`);
      e.status = 'error';
      throw e;
    }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (data == null) {
      const e = new Error('Respuesta no valida del servidor');
      e.status = 'error';
      throw e;
    }
    const st = data.status || (data.error ? 'error' : 'success');
    if (st === 'error' || st === 'warning') {
      const e = new Error(data.error || data.aviso || data.message || (st === 'warning' ? 'Aviso del servidor' : 'Error del servidor'));
      e.status = st;
      e.detail = data.detail || '';
      e.aviso = data.aviso || '';
      e.code = data.code;
      // Un warning puede traer el resultado parcial (p. ej. importación con
      // filas erróneas); la UI decide si lo muestra sin perder lo ya hecho.
      e.data = data.data || null;
      throw e;
    }
    return data;
  },

  _authHeaders(token) {
    // S2 (preparado): opt-in para Authorization header cuando el backend/GAS soporte preflight CORS.
    // Por defecto desactivado para evitar romper producción (preflight con headers no simples).
    if (typeof CONFIG !== 'undefined' && CONFIG && CONFIG.useAuthorizationHeader) {
      return { 'Authorization': 'Bearer ' + token };
    }
    return {};
  },

  // Pantalla de carga compartida (#loading). Apps Script tarda 2-6 s en cada
  // escritura: aparece pasados 300 ms (lo rápido no parpadea) y se mantiene al
  // menos 420 ms para que se lea. No crea un overlay propio.
  _carga: { pendientes: 0, timer: null, hideTimer: null, visibleDesde: 0, lentos: [] },

  _cargaTexto(endpoint) {
    const ep = String(endpoint || '');
    if (ep.indexOf('upload-') === 0 || ep === 'web-media-subir') return 'Subiendo el archivo…';
    if (ep === 'web-media-eliminar') return 'Eliminando el archivo…';
    if (ep.indexOf('delete-') === 0) return 'Eliminando…';
    if (ep === 'send-contrato-email') return 'Enviando el correo…';
    if (ep === 'cartel-adopcion') return 'Generando el cartel…';
    if (ep === 'documento-archivo') return 'Descargando el cartel…';
    if (ep === 'web-deploy') return 'Lanzando el despliegue…';
    if (ep === 'web-generar-descripcion') return 'Generando la descripción…';
    if (ep === 'web-generar-descripcion-recuerdo') return 'Generando la descripción…';
    if (ep === 'backup-generar') return 'Generando backup…';
    if (ep === 'backup-eliminar') return 'Eliminando la copia de seguridad…';
    // Leer el estado del deploy es una consulta, no una publicación: sin este
    // caso, el comodín de abajo la anunciaba como «Actualizando la publicación…».
    if (ep === 'web-deploy-estado') return 'Comprobando el estado del deploy…';
    if (ep === 'refresh') return 'Actualizando los datos…';
    if (/-estado$/.test(ep)) return 'Actualizando la publicación…';
    return 'Guardando…';
  },

  _cargaPintar(aviso, texto) {
    const titulo = aviso.querySelector('.loading-texto');
    const nota = aviso.querySelector('.loading-aviso');
    if (titulo) { titulo.textContent = texto; titulo.hidden = false; }
    if (nota) nota.hidden = false;
    aviso.setAttribute('aria-label', texto);
  },

  /** Nota de la espera. Solo cambia el aviso, nunca el título de la acción. */
  _cargaNota(aviso, texto) {
    const nota = aviso.querySelector('.loading-aviso');
    if (!nota || !texto) return;
    nota.textContent = texto;
    nota.hidden = false;
  },

  /**
   * Avisa cuando la espera se alarga. Apps Script tarda 2-6 s de normal y hasta
   * 45 s con hojas grandes: sin este aviso la pantalla parece colgada y la
   * gente cierra o reintenta. No es un error, así que se dice con calma.
   */
  _cargaVigilarEspera(aviso) {
    // En modo progreso la nota la escribe quien abre la barra (copias, subidas).
    if (aviso.classList.contains('is-progress')) return;
    this._cargaLentos();
    const normal = 'Puede tardar unos segundos. No cierres esta pestaña.';
    const t1 = setTimeout(() => {
      if (!aviso.classList.contains('active')) return;
      this._cargaNota(aviso, 'Está tardando más de lo normal. Sigue en marcha; no cierres la pestaña ni pulses otra vez.');
    }, 8000);
    const t2 = setTimeout(() => {
      if (!aviso.classList.contains('active')) return;
      this._cargaNota(aviso, 'Sigue trabajando. El servidor tarda más con hojas grandes; puede llegar a 45 segundos.');
    }, 20000);
    this._carga.lentos = [t1, t2];
    this._carga.notaNormal = normal;
  },

  /** Cancela los avisos de espera larga y deja la nota por defecto. */
  _cargaLentos() {
    (this._carga.lentos || []).forEach(t => clearTimeout(t));
    this._carga.lentos = [];
    if (typeof document === 'undefined') return;
    const aviso = document.getElementById('loading');
    if (!aviso) return;
    this._cargaNota(aviso, this._carga.notaNormal || 'Puede tardar unos segundos. No cierres esta pestaña.');
  },

  _cargaLimpiar(aviso) {
    const titulo = aviso.querySelector('.loading-texto');
    const nota = aviso.querySelector('.loading-aviso');
    if (titulo) { titulo.textContent = ''; titulo.hidden = true; }
    if (nota) nota.hidden = true;
    aviso.setAttribute('aria-label', 'Cargando');
  },

  _cargaInicio(endpoint) {
    this._carga.pendientes += 1;
    if (typeof document === 'undefined') return;
    const aviso = document.getElementById('loading');
    if (!aviso) return;
    const texto = this._cargaTexto(endpoint);
    clearTimeout(this._carga.timer);
    clearTimeout(this._carga.hideTimer);
    if (aviso.classList.contains('active')) this._cargaPintar(aviso, texto);
    this._carga.timer = setTimeout(() => {
      if (this._carga.pendientes <= 0) return;
      if (!aviso.classList.contains('active')) this._carga.visibleDesde = Date.now();
      this._cargaPintar(aviso, texto);
      aviso.classList.add('active');
      this._cargaVigilarEspera(aviso);
    }, 300);
  },

  _cargaFin() {
    this._carga.pendientes = Math.max(0, this._carga.pendientes - 1);
    if (this._carga.pendientes > 0) return;
    clearTimeout(this._carga.timer);
    this._cargaLentos();
    if (typeof document === 'undefined') return;
    const aviso = document.getElementById('loading');
    if (!aviso) return;
    // Si lo abrió showLoading() (sin texto), lo cierra quien lo abrió.
    if (!aviso.classList.contains('active') || !this._carga.visibleDesde) {
      this._cargaLimpiar(aviso);
      return;
    }
    const visible = Date.now() - this._carga.visibleDesde;
    const espera = Math.max(0, 420 - visible);
    clearTimeout(this._carga.hideTimer);
    this._carga.hideTimer = setTimeout(() => {
      if (this._carga.pendientes > 0) return;
      aviso.classList.remove('active');
      this._carga.visibleDesde = 0;
      this._cargaLimpiar(aviso);
    }, espera);
  },

  // Para acciones largas que no pasan por _post (p. ej. refrescar todo).
  cargaInicio(texto) { this._cargaInicio(texto); },
  cargaFin() { this._cargaFin(); },

  // Compatibilidad: token en query (`?token=`). Si CONFIG.useAuthorizationHeader=true,
  // se añade también Authorization (requiere backend con preflight CORS correcto).
  async _get(endpoint, params = {}, opciones) {
    const token = await Auth.getIdToken();
    const qs = new URLSearchParams({ endpoint, ...params, token }).toString();
    const auth = this._authHeaders(token);
    // Sin caché: tras una subida pública, la lista del gestor debe reflejarla.
    const opts = Object.assign({ cache: 'no-store' }, opciones, Object.keys(auth).length ? { headers: auth } : {});
    const res = await this._fetch(`${CONFIG.apiUrl}?${qs}`, opts);
    return this._resultado(res);
  },

  // Tras escribir, los datos que dejó `inicio` en memoria dejan de ser frescos.
  // API no importa Dashboard (scripts clásicos): se avisa por global y, si no
  // está (tests, otras páginas), no pasa nada.
  _invalidarArranque() {
    try {
      if (typeof Dashboard !== 'undefined' && Dashboard && typeof Dashboard._consumirArranque === 'function') {
        Dashboard._consumirArranque();
      }
    } catch (e) { /* la escritura ya se hizo: invalidar es best-effort */ }
  },

  // Aviso no bloqueante de una escritura que sí se guardó. Se pinta en un
  // banner independiente para que un snackbar de éxito posterior no lo tape; si
  // el panel no puede pintarlo (tests), usa el snackbar normal.
  _avisar(msg) {
    if (!msg) return;
    const mostrar = () => {
      try {
        if (typeof Dashboard === 'undefined' || !Dashboard) return;
        if (typeof Dashboard._bannerAvisoVersion === 'function' &&
            Dashboard._bannerAvisoVersion(String(msg))) return;
        if (typeof Dashboard.showSnackbar === 'function') {
          Dashboard.showSnackbar(String(msg), 'warning');
        }
      } catch (e) {}
    };
    if (typeof setTimeout === 'function') setTimeout(mostrar, 0);
    else mostrar();
  },

  // El overlay global se reserva para borrados y subidas (y el cartel, que
  // genera un PDF). Los guardados normales se anuncian en su botón/fila con el
  // patrón `sinCarga`, sin tapar la pantalla varios segundos.
  _conOverlay(endpoint) {
    const e = String(endpoint || '');
    return /^(delete-|upload-|send-)/.test(e)
      || e === 'web-media-subir' || e === 'web-media-eliminar'
      || e === 'voluntarios-enviar-carnet' || e === 'voluntarios-subir-documento-gestor'
      || e === 'cartel-adopcion';
  },

  async _post(endpoint, body = {}, opciones = {}) {
    const token = await Auth.getIdToken();
    const auth = this._authHeaders(token);
    // Las acciones optimistas pintan su propio estado por fila: el overlay
    // global bloquearía la pantalla 2-6 s y anularía la ventaja.
    const sinCarga = !!(opciones && opciones.sinCarga) || !this._conOverlay(endpoint);
    if (!sinCarga) this._cargaInicio(endpoint);
    try {
      const res = await this._fetch(`${CONFIG.apiUrl}?endpoint=${endpoint}&token=${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8', ...auth },
        body: JSON.stringify(body),
        timeoutMs: opciones && opciones.timeoutMs
      });
      const datos = await this._resultado(res);
      // Solo un guardado con éxito: si el POST falla, no cambió nada y la marca
      // sigue valiendo.
      this._invalidarArranque();
      // El backend devuelve la versión exacta que escribió este POST. Se marca
      // para que el poll silencie solo esa versión, no todo el dominio.
      if (datos && datos.sync_versions) {
        try {
          if (typeof Dashboard !== 'undefined' && Dashboard && typeof Dashboard._marcarGuardadoPropio === 'function') {
            Dashboard._marcarGuardadoPropio(datos.sync_versions);
          }
        } catch (e) {}
      }
      // `aviso` llega cuando el dato se guardó pero no se pudo mover la versión
      // de sync. No se lanza: el guardado es correcto y solo se avisa.
      if (datos && datos.aviso) this._avisar(datos.aviso);
      return datos;
    } finally {
      if (!sinCarga) this._cargaFin();
    }
  },

  // Encuestas (RU)
  async getSurveys() { return this._get('surveys'); },
  // Encuestas + respuestas de todas en una sola ejecución (arranque). Es el
  // payload más pesado: más margen y un solo intento para no duplicar la
  // ejecución si el backend tarda.
  async getEncuestasDatos() { return this._get('encuestas-datos', {}, { timeoutMs: 30000, intentos: 1 }); },
  async getResponses(surveyId) { return this._get('responses', { id: surveyId }, { timeoutMs: 30000, intentos: 1 }); },
  async getUserProfile() { return this._get('user-profile'); },

  // Notificaciones push (FCM): alta/baja del token del dispositivo.
  async subscribePush(data) { return this._post('push-subscribe', data, { sinCarga: true }); },
  async unsubscribePush(data) { return this._post('push-unsubscribe', data, { sinCarga: true }); },
  async getPushEstado(limite) { return this._get('push-estado', limite ? { limite } : {}); },
  // Configuración de tiempo real (RTDB): cualquier usuario puede leer el flag;
  // solo el superadmin puede guardarlo.
  async getRealtimeConfig() { return this._get('realtime-config', {}, { sinCarga: true, intentos: 1 }); },
  async guardarRealtimeConfig(habilitado) { return this._post('realtime-config-guardar', { habilitado: !!habilitado }, { sinCarga: true }); },

  // Copias de seguridad (solo admin). La generación avanza por pasos y la
  // descarga pide fragmentos al backend con token; nunca enlaza a Drive.
  async getBackups() { return this._get('backups', {}, { timeoutMs: 30000 }); },
  // Restauración de una copia (solo admin): comprobación previa sin escribir y
  // restauración en sitio por pasos (conserva IDs de libros y pestañas).
  async probarRestauracionBackup(id) { return this._get('backup-probar-restauracion', { id: String(id || '') }, { timeoutMs: 90000, intentos: 1 }); },
  async getEstadoRestauracionBackup() { return this._get('backup-restauracion-estado', {}, { timeoutMs: 30000, intentos: 1 }); },
  async restaurarBackup(id, confirmar) { return this._post('backup-restaurar', { id: String(id || ''), confirmar: confirmar === true }, { sinCarga: true, timeoutMs: 300000 }); },
  async pasoRestaurarBackup(job) { return this._post('backup-restaurar-paso', { job: String(job || '') }, { sinCarga: true, timeoutMs: 300000 }); },
  // Usuarios y roles (solo admin): lista efectiva y cambios guardados desde el panel.
  async getUsuariosRoles() { return this._get('usuarios-roles', {}, { timeoutMs: 30000, intentos: 1 }); },
  async guardarUsuarioRol(data) { return this._post('usuario-rol-guardar', data || {}); },
  async eliminarUsuarioRol(email) { return this._post('usuario-rol-eliminar', { email: String(email || '') }); },
  // Roles configurables (solo admin): definición de pantallas y acciones CRUD.
  async getRolesPermisos() { return this._get('roles-permisos', {}, { timeoutMs: 30000, intentos: 1 }); },
  async guardarRolPermisos(data) { return this._post('rol-permisos-guardar', data || {}); },
  async eliminarRolPermisos(id, rev) { return this._post('rol-permisos-eliminar', { id: String(id || ''), rev: rev }); },
  // Visor de auditoría (solo admin): últimas entradas de la hoja Auditoria.
  async getAuditoria(limit, page, filtros) {
    const params = Object.assign({ limit: String(limit || 200) }, page ? { page: String(page) } : {});
    const f = (filtros && typeof filtros === 'object') ? filtros : {};
    ['q', 'accion', 'desde', 'hasta'].forEach((k) => {
      const v = f[k] === undefined || f[k] === null ? '' : String(f[k]).trim();
      if (v) params[k] = v;
    });
    return this._get('auditoria', params, { timeoutMs: 30000, intentos: 1 });
  },
  // Papelera de reciclaje (solo admin): lista de eliminados y restauración.
  async getPapelera() { return this._get('papelera', {}, { timeoutMs: 30000 }); },
  async restaurarPapelera(hoja, id) { return this._post('restaurar', { hoja: String(hoja || ''), id: String(id || '') }); },
  async generarBackup() { return this._post('backup-generar', {}, { sinCarga: true, timeoutMs: 300000 }); },
  async pasoBackup(id) { return this._post('backup-paso', { id: String(id || '') }, { sinCarga: true, timeoutMs: 300000 }); },
  async eliminarBackup(id) { return this._post('backup-eliminar', { id: String(id || '') }, { sinCarga: true, timeoutMs: 120000 }); },
  async descargarBackup(id, offset, limit) {
    const params = { id: String(id || '') };
    if (offset !== undefined && offset !== null) params.offset = String(offset);
    if (limit !== undefined && limit !== null) params.limit = String(limit);
    return this._get('backup-descargar', params, { timeoutMs: 120000, intentos: 1 });
  },

  // Revisión de adopciones del Ayuntamiento de Irun (mini informe de altas/bajas).
  async getIrunAdopciones() { return this._get('irun-adopciones'); },
  async revisarIrunAdopciones() { return this._post('irun-adopciones-revisar', {}, { sinCarga: true }); },
  async getIrunImagen(url) { return this._post('irun-adopciones-imagen', { url: String(url || '') }, { sinCarga: true }); },

  // Informe Milanuncios: anuncios de la tienda frente al gestor.
  async getMilanunciosInforme() { return this._get('milanuncios-informe'); },
  async revisarMilanuncios() { return this._post('milanuncios-revisar', {}, { sinCarga: true }); },
  async getMilanunciosImagen(url) { return this._post('milanuncios-imagen', { url: String(url || '') }, { sinCarga: true }); },

  // Animales (CRUD)
  async getAnimales(since) {
    const v = (since !== undefined && since !== null && since !== '')
      ? since
      : (typeof Dashboard !== 'undefined' && Dashboard ? Dashboard._animalesVersion : undefined);
    const params = {};
    if (v) params.since = v;
    return this._get('animales', params);
  },
  // Poll barato entre usuarios: la versión global es la puerta y el mapa por
  // dominio solo viaja al sembrar o cuando hay cambios. No lee hojas.
  async getSync(since) {
    const params = {};
    if (since) params.since = since;
    return this._get('sync', params, { timeoutMs: 15000, intentos: 1 });
  },
  // Varias listas en una sola ejecución de Apps Script (arranque del panel).
  async getListas(keys) {
    const lista = keys || [];
    // Un lote grande (el home pide 10 hojas en una ejecución) se acerca al
    // timeout de lectura: mismo trato que `inicio`, más margen y sin reintento.
    const opciones = lista.length > 5 ? { timeoutMs: 25000, intentos: 1 } : undefined;
    return this._get('listas', { keys: lista.join(',') }, opciones);
  },

  // Perfil + primer lote de listas (y extras como estados/notas/encuestas) en
  // una sola ejecución de Apps Script.
  // Una sola ejecución con varias hojas dentro puede tardar; se le da más
  // margen y **un intento**: reintentar un timeout duplicaría el coste y el
  // fallback ya cubre el arranque con los endpoints sueltos.
  async getInicio(keys, extras) {
    const params = { keys: (keys || []).join(',') };
    if (extras && extras.length) params.extras = extras.join(',');
    return this._get('inicio', params, { timeoutMs: 25000, intentos: 1 });
  },
  async createAnimal(data) { return this._post('animales', data); },
  async updateAnimal(id, data) { const r = await this._post('update-animal', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteAnimal(id) { return this._post('delete-animal', { id }); },

  // Cartel de adopción: solo animales del Ayuntamiento de Irun. El backend
  // valida el animal, genera el PDF y devuelve { url, nombre, carpeta }.
  async getCartelMarco() {
    const r = await this._post('cartel-marco', {});
    return (r && r.data) ? r.data : r;
  },

  async generarCartelAnimal(id, opciones) {
    const body = { id };
    if (opciones && opciones.devolverPdf) body.devolverPdf = true;
    if (opciones && opciones.fotoRecorteBase64) {
      body.foto_recorte_base64 = String(opciones.fotoRecorteBase64);
    }
    const r = await this._post('cartel-adopcion', body, { sinCarga: !!(opciones && opciones.sinCarga) });
    return (r && r.data) ? r.data : r;
  },

  // Familias acogedoras (CRUD)
  async getFamilias() { return this._get('familias'); },
  async createFamilia(data) { return this._post('familias', data); },
  async updateFamilia(id, data) { const r = await this._post('update-familia', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteFamilia(id) { return this._post('delete-familia', { id }); },

  // Adopciones (CRUD)
  async getAdopciones() { return this._get('adopciones'); },
  async createAdopcion(data) { return this._post('adopciones', data); },
  async updateAdopcion(id, data) { const r = await this._post('update-adopcion', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteAdopcion(id) { return this._post('delete-adopcion', { id }); },

  // Candidaturas (CRUD)
  async getCandidaturas() { return this._get('candidaturas'); },
  async createCandidatura(data) { return this._post('candidaturas', data); },
  async updateCandidatura(id, data) { const r = await this._post('update-candidatura', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteCandidatura(id) { return this._post('delete-candidatura', { id }); },

  // Acogidas activas (CRUD)
  async getAcogidas() { return this._get('acogidas'); },
  async createAcogida(data) { return this._post('acogidas', data); },
  async updateAcogida(id, data) { const r = await this._post('update-acogida', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteAcogida(id) { return this._post('delete-acogida', { id }); },

  // Apadrinamientos (CRUD)
  async getApadrinamientos() { return this._get('apadrinamientos'); },
  async createApadrinamiento(data) { return this._post('apadrinamientos', data); },
  async updateApadrinamiento(id, data) { const r = await this._post('update-apadrinamiento', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteApadrinamiento(id) { return this._post('delete-apadrinamiento', { id }); },

  // Contratos (CRUD)
  async getContratos() { return this._get('contratos'); },
  async createContrato(data) { return this._post('contratos', data); },
  async updateContrato(id, data) { const r = await this._post('update-contrato', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteContrato(id) { return this._post('delete-contrato', { id }); },
    async sendContratoEmail(data) { return this._post('send-contrato-email', data); },
    async iniciarFirmaContrato(data) { return this._post('contrato-firma-iniciar', data); },
    // Portal de familia (acogida/adoptante): enlace privado con token por caso.
    async crearPortalFamilia(data) { return this._post('portal-enlace', data || {}, { sinCarga: true }); },
    // Lectura de una imagen de Drive en base64 para recortarla sin CORS.
    async leerMediaWeb(data) { return this._post('web-media-leer', data, { sinCarga: true }); },
  // Comprobación previa: indica si la cuenta del despliegue puede usar MailApp
  // y si el modo de pruebas está activo, sin enviar ningún correo.
  async emailStatus() { return this._get('email-status'); },
  // Consultas de adopción de la web: correos sin leer de Gmail (admin y coordinación).
  async getConsultasWeb() { return this._get('consultas-web'); },
  // PDF escaneado del contrato firmado: el backend lo guarda privado en Drive.
  async uploadContratoPdf(base64, nombre, mimeType) {
    // Sin limite de tamaño en frontend para PDFs: el backend valida el máximo real.
    return this._post('upload-contrato-pdf', { archivo_base64: base64, nombre, mime_type: mimeType || 'application/pdf' });
  },

  // Subida resumible directa a Drive: sesión, confirmación y cancelación.
  // No pinta el overlay global: cada pantalla gestiona su barra de progreso.
  async crearSesionSubida(data) {
    return this._post('upload-sesion', data || {}, { sinCarga: true, timeoutMs: 60000 });
  },
  async finalizarSubida(data) {
    return this._post('upload-finalizar', data || {}, { sinCarga: true, timeoutMs: 180000 });
  },
  async cancelarSubida(uploadId) {
    return this._post('upload-cancelar', { uploadId: String(uploadId || '') }, { sinCarga: true, timeoutMs: 30000 });
  },

  // Gastos veterinarios (CRUD)
  async getGastos() { return this._get('gastos'); },
  async createGasto(data) { return this._post('gastos', data); },
  async updateGasto(id, data) { const r = await this._post('update-gasto', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteGasto(id) { return this._post('delete-gasto', { id }); },

  // Recordatorios (CRUD)
  async getRecordatorios() { return this._get('recordatorios'); },
  async createRecordatorio(data) { return this._post('recordatorios', data); },
  async updateRecordatorio(id, data) { const r = await this._post('update-recordatorio', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteRecordatorio(id) { return this._post('delete-recordatorio', { id }); },

  // Donaciones (CRUD)
  async getDonaciones() { return this._get('donaciones'); },
  async createDonacion(data) { return this._post('donaciones', data); },
  async updateDonacion(id, data) { const r = await this._post('update-donacion', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteDonacion(id) { return this._post('delete-donacion', { id }); },

  // Seguimientos post-adopcion (CRUD)
  async getSeguimientos() { return this._get('seguimientos'); },
  async createSeguimiento(data) { return this._post('seguimientos', data); },
  async updateSeguimiento(id, data) { const r = await this._post('update-seguimiento', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteSeguimiento(id) { return this._post('delete-seguimiento', { id }); },

  // Historial por fases de adopciones (append-only, trazabilidad)
  async getHistorialFasesAdopcion() { return this._get('historial-fases-adopcion'); },
  async createHistorialFaseAdopcion(data) { return this._post('historial-fases-adopcion', data); },
  async updateHistorialFaseAdopcion(id, data) { const r = await this._post('update-historial-fase-adopcion', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteHistorialFaseAdopcion(id) { return this._post('delete-historial-fase-adopcion', { id }); },

  // Voluntariado (onboarding legal). El supertoken y los documentos se
  // gestionan en el backend; aquí solo se consume el CRUD interno.
  async getVoluntarios() { return this._get('voluntarios'); },
  async createVoluntario(data) { return this._post('voluntarios', data); },
  async updateVoluntario(id, data) { const r = await this._post('update-voluntario', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteVoluntario(id) { return this._post('delete-voluntario', { id }); },
  async aprobarVoluntario(id, data) { return this._post('voluntarios-aprobar', { id, ...(data || {}) }); },
  async aprobarVoluntarioDesdeForm1(data) { return this._post('voluntarios-aprobar-form1', data || {}); },
  // Recupera el enlace actual y, si se pide, lo envía por email. No archiva
  // documentos ni cambia de fase; solo renueva el token si había caducado.
  async enlaceVoluntario(id, tipo, enviar) { return this._post('voluntarios-enlace', { id, tipo, enviar: !!enviar }); },
  async validarCursoVoluntario(id, data) { return this._post('voluntarios-validar-curso', { id, ...(data || {}) }); },
  async validarCompromisoVoluntario(id) { return this._post('voluntarios-validar-compromiso', { id }); },
  async solicitarDocumentoVoluntario(id, tipo) { return this._post('voluntarios-solicitar-documento', { id, tipo }); },
  // Reabre el compromiso de una ficha ACTIVA: archiva el documento, desactiva
  // el alta y genera un enlace nuevo. Después hay que validar el documento.
  async reabrirCompromisoVoluntario(id, motivo) { return this._post('voluntarios-reabrir-compromiso', { id, motivo: motivo || '' }); },
  // Subida manual desde el gestor (documento recibido por email/WhatsApp).
  // Se guarda privado en Drive y deja la ficha pendiente de validación.
  async subirDocumentoVoluntarioGestor(id, tipo, base64, nombre, mimeType) {
    const esPdf = String(mimeType || '').toLowerCase().includes('pdf') || String(nombre || '').toLowerCase().endsWith('.pdf');
    if (!esPdf && base64 && base64.length > 6800000) {
      throw new Error('El archivo supera el tamaño máximo permitido (5MB)');
    }
    return this._post('voluntarios-subir-documento-gestor', { id, tipo, archivo_base64: base64, nombre, mime_type: mimeType || 'application/pdf' });
  },
  async sincronizarForm1Voluntarios(dryRun) { return this._post('voluntarios-sincronizar-form1', dryRun ? { dry_run: true } : {}); },
  async confirmarVoluntario(id) { return this._post('voluntarios-confirmar', { id }); },
  async rechazarVoluntario(id, motivo) { return this._post('voluntarios-rechazar', { id, motivo: motivo || '' }); },
  async bajaVoluntario(id, motivo) { return this._post('voluntarios-baja', { id, motivo: motivo || '' }); },
  // Envia por email el carnet generado en el navegador (PNG en base64). El
  // backend guarda el identificador, adjunta la imagen y registra la auditoria.
  async enviarCarnetVoluntario(id, pngBase64) {
    if (pngBase64 && pngBase64.length > 5000000) {
      throw new Error('La imagen del carnet es demasiado grande');
    }
    return this._post('voluntarios-enviar-carnet', { id, png_base64: pngBase64 });
  },
  // Reactivación de una ficha en BAJA (misma persona, sin duplicar).
  async reactivarVoluntario(id, data) { return this._post('voluntarios-reactivar', { id, ...(data || {}) }); },

  // Voluntariado · eventos internos (hoja propia, separada de las publicaciones web) y actividades.
  async getVoluntarioActividades(params = {}) { return this._get('voluntario-actividades', params); },
  async getVoluntarioEventos(params = {}) { return this._get('voluntario-eventos', params); },
  async getVoluntarioEvento(id) { return this._get('voluntario-evento', { id }); },
  async saveVoluntarioEvento(data) { return this._post('voluntario-evento', data || {}); },
  async eliminarVoluntarioEvento(id) { return this._post('voluntario-evento-eliminar', { id }); },
  async getVoluntarioEventoResumen(publicacionId) { return this._get('voluntario-evento-resumen', { publicacion_id: publicacionId }); },
  // Asignación: {voluntario_id, publicacion_ids:[]} o {publicacion_id, voluntario_ids:[]}.
  async asignarVoluntarioEventos(data) { return this._post('voluntario-asignar', data || {}); },
  async crearActividadVoluntario(data) { return this._post('voluntario-actividad', data || {}); },
  async registrarAsistenciaVoluntario(data) { return this._post('voluntario-registrar-asistencia', data || {}); },
  async setVoluntarioActividadEstado(id, estado, notas) { return this._post('voluntario-actividad-estado', { id, estado, notas: notas || '' }); },
  async cerrarVoluntarioEvento(publicacionId, data) { return this._post('voluntario-evento-cerrar', { publicacion_id: publicacionId, ...(data || {}) }); },
  async reabrirVoluntarioEvento(publicacionId, motivo) { return this._post('voluntario-evento-reabrir', { publicacion_id: publicacionId, motivo: motivo || '' }); },
  async setVoluntarioEventoEstado(publicacionId, estado) { return this._post('voluntario-evento-estado', { publicacion_id: publicacionId, estado_voluntariado: estado }); },

  // Socios (CRUD)
  async getSocios() { return this._get('socios'); },
  async createSocio(data) { return this._post('socios', data); },
  async updateSocio(id, data) { const r = await this._post('update-socio', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteSocio(id) { return this._post('delete-socio', { id }); },

  // Blacklist (CRUD)
  async getBlacklist() { return this._get('blacklist'); },
  async createBlacklist(data) { return this._post('blacklist', data); },
  async updateBlacklist(id, data) { const r = await this._post('update-blacklist', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteBlacklist(id) { return this._post('delete-blacklist', { id }); },

  // Foto animal a Drive
  async uploadFotoAnimal(base64, nombre, mimeType, animalId, animalNombre) {
    // Validacion de tamano en frontend (max 5MB aprox. -> ~6.800.000 chars base64)
    if (base64 && base64.length > 6800000) {
      throw new Error('La foto supera el tamano maximo permitido (5MB)');
    }
    const body = { foto_base64: base64, nombre, mime_type: mimeType };
    if (animalId) body.animal_id = String(animalId);
    if (animalNombre) body.animal_nombre = String(animalNombre);
    return this._post('upload-foto-animal', body);
  },

  // Borra de Drive la foto anterior al cambiar la portada del animal.
  async deleteFotoAnimal(fileId) {
    if (!fileId) return { ok: true };
    return this._post('delete-foto-animal', { file_id: String(fileId) });
  },

  // Documentos a Drive
  async getDocumentos() { return this._get('documentos'); },
  async createDocumento(data) { return this._post('documentos', data); },
  // Archivo privado (documento del animal o factura): `origen` = documento | gasto.
  async getDocumentoArchivo(origen, id, tipo) { return this._get('documento-archivo', tipo ? { origen, id, tipo } : { origen, id }); },
  // Descarga por partes para abrir documentos grandes sin cargarlos de una vez.
  async getDocumentoArchivoParte(origen, id, tipo, parte, tamano) {
    const params = { origen, id, parte: String(parte || 0) };
    if (tipo) params.tipo = tipo;
    if (tamano) params.tamano = String(tamano);
    return this._get('documento-archivo', params, { timeoutMs: 60000 });
  },
  async getDocumentoArchivoInfo(origen, id, tipo) { return this._get('documento-archivo', { origen, id, tipo, info: '1' }); },
  async uploadDocumento(base64, nombre, mimeType, tipo, animalId, animalNombre) {
    const esPdf = String(mimeType || '').toLowerCase().includes('pdf') || String(nombre || '').toLowerCase().endsWith('.pdf');
    if (!esPdf && base64 && base64.length > 6800000) {
      throw new Error('El archivo supera el tamano maximo permitido (5MB)');
    }
    const body = { archivo_base64: base64, nombre, mime_type: mimeType, tipo: tipo || 'documento' };
    if (animalId) body.animal_id = String(animalId);
    if (animalNombre) body.animal_nombre = String(animalNombre);
    return this._post('upload-documento', body);
  },
  // Media de una publicación web: una carpeta de Drive por ficha.
  async subirMediaWeb(publicacionId, tipo, base64, nombre, mimeType) {
    const limite = tipo === 'video' ? 15 * 1024 * 1024 : (tipo === 'documento' ? Infinity : 10 * 1024 * 1024);
    if (limite !== Infinity && base64 && base64.length > limite * 1.4) {
      throw new Error('El archivo supera el máximo permitido (' + Math.round(limite / 1024 / 1024) + ' MB)');
    }
    return this._post('web-media-subir', { publicacion_id: publicacionId, tipo, archivo_base64: base64, nombre, mime_type: mimeType });
  },
  // Borra de Drive un archivo de la media. Sin publicación solo se acepta si
  // está dentro de la carpeta raíz de media (útil para huérfanos).
  async eliminarMediaWeb(fileId, publicacionId) {
    if (!fileId) throw new Error('Falta el identificador del archivo');
    return this._post('web-media-eliminar', { file_id: fileId, publicacion_id: publicacionId || '' });
  },
  // Deploy de la web: estado de la configuración y disparo manual. El disparo
  // devuelve `{ok:false}` en vez de lanzar para poder enseñar el motivo.
  async estadoDeployWeb() {
    // Consulta de fondo (al abrir la web y en cada reintento): no debe pintar
    // el overlay global ni bloquear la app mientras se comprueba el deploy.
    try { return await this._post('web-deploy-estado', {}, { sinCarga: true }); }
    catch (err) { return { status: 'error', data: null, error: (err && err.message) || 'No disponible' }; }
  },
  // Diagnóstico del backend desplegado (versión real y funciones presentes).
  async estadoCuerpoWeb() {
    try { return await this._post('web-deploy-cuerpo', {}, { sinCarga: true }); }
    catch (err) { return { status: 'error', data: null, error: (err && err.message) || 'No disponible' }; }
  },
  async dispararDeployWeb() {
    try { return await this._post('web-deploy', {}); }
    catch (err) { return { status: 'error', ok: false, codigo: (err && err.code) || null, error: (err && err.message) || 'No se pudo lanzar el deploy' }; }
  },
  // Activación/cierre de acogidas: deploy con el dedupe normal (no fuerza).
  async dispararDeployAcogida() {
    try { return await this._post('web-deploy-acogida', {}); }
    catch (err) { return { status: 'error', ok: false, codigo: (err && err.code) || null, error: (err && err.message) || 'No se pudo lanzar el deploy' }; }
  },
  async updateDocumento(id, data) { const r = await this._post('update-documento', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteDocumento(id) { return this._post('delete-documento', { id }); },

  // Inventario (CRUD)
  async getInventario() { return this._get('inventario'); },
  async createInventario(data) { return this._post('inventario', data); },
  async updateInventario(id, data) { const r = await this._post('update-inventario', { id, ...data }); if (!r.data) throw new Error('El backend no devolvió el registro (id sin sincronizar)'); return r; },
  async deleteInventario(id) { return this._post('delete-inventario', { id }); },

  // Grupos de animales (foto, descripcion y notas comunes)
  async getGrupos() { return this._get('grupos'); },
  async createGrupo(data) { return this._post('grupos', data); },
  async updateGrupo(id, data) { const r = await this._post('update-grupo', { id, ...data }); if (!r.data) throw new Error('El backend no devolvio el registro (id sin sincronizar)'); return r; },
  async deleteGrupo(id) { return this._post('delete-grupo', { id }); },

  // Gestor web: capa publica y metadatos SEO de las publicaciones
  async getWebAnimales(params = {}) { return this._get('web-animales', params); },
  async getWebAnimal(id) { return this._get('web-animales', { id }); },
  async saveWebAnimal(data) { return this._post('web-animales', data); },
  async setWebAnimalEstado(animalId, estado, opciones) { return this._post('web-animales-estado', { animal_id: animalId, estado_publicacion: estado }, opciones); },
  async deleteWebAnimal(animalId) { return this._post('web-animales', { animal_id: animalId, accion: 'eliminar' }); },
  async retirarWebAnimal(animalId) { return this._post('web-animales', { animal_id: animalId, accion: 'retirar' }); },
  async restaurarWebAnimal(animalId) { return this._post('web-animales', { animal_id: animalId, accion: 'restaurar' }); },
  async previewWebAnimal(id) { return this._get('web-animales-preview', { id }); },
  // Generación de la descripción pública de un animal con Groq (la clave vive en el backend).
  async generarDescripcionWebAnimal(animalId, extra) {
    const body = { animal_id: animalId };
    const texto = String(extra == null ? '' : extra).replace(/\s+/g, ' ').trim();
    if (texto) body.extra = texto;
    return this._post('web-generar-descripcion', body, { sinCarga: true, timeoutMs: 60000 });
  },
  // Generación de la descripción pública de un recuerdo/nota de prensa con Groq (la clave vive en el backend). El contexto es obligatorio.
  async generarDescripcionRecuerdoWeb(titulo, contexto) {
    const body = { titulo: String(titulo || '').trim(), contexto: String(contexto || '').trim() };
    return this._post('web-generar-descripcion-recuerdo', body, { sinCarga: true, timeoutMs: 60000 });
  },
  // Etiquetas sugeridas para la ficha de un animal (Groq en el backend).
  async etiquetarAnimal(animal) { return this._post('etiquetar-animal', { animal: animal || {} }, { sinCarga: true, timeoutMs: 60000 }); },
  async getWebGrupos(params = {}) { return this._get('web-grupos', params); },
  async getWebGrupo(id) { return this._get('web-grupos', { id }); },
  async saveWebGrupo(data) { return this._post('web-grupos', data); },
  async setWebGrupoEstado(grupoId, estado, opciones) { return this._post('web-grupos-estado', { grupo_id: grupoId, estado_publicacion: estado }, opciones); },
  async deleteWebGrupo(grupoId) { return this._post('web-grupos', { grupo_id: grupoId, accion: 'eliminar' }); },
  async retirarWebGrupo(grupoId) { return this._post('web-grupos', { grupo_id: grupoId, accion: 'retirar' }); },
  async restaurarWebGrupo(grupoId) { return this._post('web-grupos', { grupo_id: grupoId, accion: 'restaurar' }); },
  async previewWebGrupo(id) { return this._get('web-grupos-preview', { id }); },
  async getWebEventos(params = {}) { return this._get('web-eventos', params); },
  async getWebEvento(id) { return this._get('web-eventos', { id }); },
  async saveWebEvento(data) { return this._post('web-eventos', data); },
  async setWebEventoEstado(id, estado, opciones) { return this._post('web-eventos-estado', { id, estado_publicacion: estado }, opciones); },
  async previewWebEvento(id) { return this._get('web-eventos-preview', { id }); },
  async eliminarWebEvento(id) { return this._post('web-eventos', { id, accion: 'eliminar' }); },
  async deleteWebEvento(id) { return this._post('web-eventos', { id, accion: 'archivar' }); },
  async restaurarWebEvento(id) { return this._post('web-eventos', { id, accion: 'restaurar' }); },
  async checkWebSlug(tipo, slug, id) { return this._get('web-slug-check', { tipo, slug, id: id || '' }); },
  async getWebResumen() { return this._get('web-resumen'); },

  // Actividad
  async getActividad() { return this._get('actividad'); },
  async createActividad(data) { return this._post('actividad', data); },

  // Estados y notas encuestas
  async getEstados() { return this._get('estados'); },
  async setEstado(responseId, surveyId, estado) { return this._post('estados', { response_id: responseId, survey_id: surveyId, estado }); },
  async getNotas() { return this._get('notas'); },
  async setNota(responseId, surveyId, nota) { return this._post('notas', { response_id: responseId, survey_id: surveyId, nota }); }
};

if (typeof module !== 'undefined' && module.exports) module.exports = API;