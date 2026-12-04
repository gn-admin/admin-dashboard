const Dashboard = {
  surveys: [], responses: {}, states: {}, blacklist: [], notes: {}, userProfile: null, _userUid: null,
  animales: [], familias: [], adopciones: [], socios: [], voluntarios: [], actividad: [], publicaciones: [], apadrinamientos: [],
  gastos: [], recordatorios: [], donaciones: [], seguimientos: [], documentos: [], inventario: [], historialFasesAdopcion: [],
  // Apadrinamientos contra el backend real (endpoints apadrinamientos/*).
  APADRINAMIENTOS_REMOTE: true,
  _currentAnimalFilter: 'all', _currentFosterFilter: 'all', _currentAcogidaFilter: 'abiertas', _currentEspecieFilter: 'all', _currentSocioTipoFilter: 'all',
  _currentVoluntarioFilter: 'all', _currentVoluntarioSearch: '',
  // Pagina de lista sobre la que se abren fichas y formularios de cada area.
  _adopcionPage: 'adopciones-activas', _adopcionModo: 'activos', _acogidaPage: 'acogidas-activas',
  // Prioridad (urgent): 'all' | 'solo' — combinable con estado y especie.
  _currentPrioridadFilter: 'all', _currentProcedenciaFilter: 'all', _currentAnimalSearch: '', _currentSocioSearch: '',
  _loaded: {}, _loading: {}, _cached: {}, _pageToken: 0, _snackbarTimer: null, _shown: {},

  async init() {
    this.loadLocal();
    this._hydrateCache();
    // Rol del último inicio correcto: con él se adelantan las lecturas del
    // home mientras llega el perfil (ver `_precargarHome`).
    try { this._rolCacheado = String(localStorage.getItem('gn_rol') || '').toLowerCase(); } catch { this._rolCacheado = ''; }
    this._renderTopbarAlerts();
    this.injectIcons();
    this._initActionDelegation();
    this.showLoading();
    // Evitar filtrar menús del rol anterior: ocultar navegación hasta resolver perfil/rol.
    this._profileResolved = false;
    if (typeof this.aplicarPermisosUI === 'function') this.aplicarPermisosUI();
    // El perfil no bloquea el primer pintado: la UI arranca con cache local
    // y el nombre llega en segundo plano. Si falla, la app sigue usable.
    const _fetchProfile = async () => {
      try {
        const user = await this._cargarArranque();
        this.userProfile = user;
        this._profileResolved = true;
        this._guardarRolCacheado(this._rolActual());
        this.updateUserUI();
        const actual = (location.hash || '').replace('#', '') || 'dashboard';
        if (!this.puedeAccederPagina(actual)) {
          location.hash = this.primeraPaginaPermitida();
        } else if (typeof App !== 'undefined' && App.currentPage === actual) {
          // Reaplicar por si el render se hizo antes de resolver el rol
          this.loadPage(actual);
        }
        const home = document.getElementById('page-dashboard');
        if (home && home.classList.contains('active') && this._hasHomeCache()) this._paintHome(home);
        return user;
      } catch (err) {
        console.error('Error init:', err);
        // Si hay sesión activa, reintentar (posible race con Firebase auth)
        if (typeof Auth !== 'undefined' && Auth.currentUser) {
          try {
            await new Promise(r => setTimeout(r, 1500));
            const user = await this._cargarArranque();
            this.userProfile = user;
            this._profileResolved = true;
            this._guardarRolCacheado(this._rolActual());
            this.updateUserUI();
            const actual = (location.hash || '').replace('#', '') || 'dashboard';
            if (!this.puedeAccederPagina(actual)) location.hash = this.primeraPaginaPermitida();
            else if (typeof App !== 'undefined' && App.currentPage === actual) this.loadPage(actual);
            return user;
          } catch (err2) {
            console.error('Error init (reintento):', err2);
          }
        }
        this.userProfile = this.userProfile || null;
        this._profileResolved = true;
        this._snackErr(err, 'No se pudieron cargar los datos iniciales');
        return null;
      }
    };
    this._profilePromise = _fetchProfile();
    // El perfil tarda ~1,5-2 s y hasta ahora todo lo demás lo esperaba en
    // serie. Las lecturas del home no dependen de él, así que se adelantan en
    // paralelo; el backend sigue autorizando cada llamada.
    this._precargarHome();
    this.hideLoading();
    // Cargas diferidas: se condicionan por permisos cuando el perfil esté resuelto
    this._startBackgroundLoads();
    this._renderPendingBadge();
    this.flushPendingOps();
    // Inicializar swipe + teclado para carrusel de galería
    this._galeriaSwipeInit();
    if (!this._onlineHook) {
      this._onlineHook = true;
      window.addEventListener('online', () => { this.flushPendingOps(); });
      // Intentar flush antes de cerrar la pestaña (best-effort, no bloquea)
      window.addEventListener('beforeunload', () => { this.flushPendingOps(); });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') this.flushPendingOps();
      });
      // Invalidar caché cuando otra pestaña modifica datos (evento storage)
      window.addEventListener('storage', (e) => {
        if (e.key && (e.key.startsWith('gn_cache_') || e.key.startsWith('gn_'))) {
          const k = e.key.replace('gn_cache_', '').replace('gn_', '');
          if (this._loaded) this._loaded[k] = false;
          // Revalidar en segundo plano si la página actual muestra ese listado
          if (typeof this.refreshData === 'function') {
            // Solo revalidar, no forzar re-render inmediato
            this._cacheDirty = this._cacheDirty || new Set();
            this._cacheDirty.add(k);
          }
        }
      });
    }
  },

  _puedeCargarListaKey(key) {
    if (typeof this.puedeAccederPagina !== 'function') return true;
    const k = String(key || '');
    const can = (p) => this.puedeAccederPagina(p);
    const any = (...ps) => ps.some(can);
    const rol = typeof this._rolActual === 'function' ? this._rolActual() : '';
    const map = {
      donaciones: () => can('donaciones') || can('apadrinamientos'),
      inventario: () => can('almacen'),
      socios: () => can('socios'),
      voluntarios: () => can('voluntarios'),
      blacklist: () => can('blacklist'),
      animales: () => can('animales'),
      familias: () => any('acogidas', 'acogidas-activas'),
      acogidas: () => any('acogidas', 'acogidas-activas'),
      candidaturas: () => can('adopciones'),
      adopciones: () => can('adopciones'),
      contratos: () => can('adopciones'),
      seguimientos: () => any('adopciones', 'acogidas', 'acogidas-activas'),
      historialFasesAdopcion: () => can('adopciones'),
      grupos: () => can('animales') && rol !== 'tesoreria' && rol !== 'consulta',
      documentos: () => any('animales', 'adopciones') && rol !== 'tesoreria' && rol !== 'consulta',
      apadrinamientos: () => can('apadrinamientos') || can('socios'),
      recordatorios: () => can('animales') && rol !== 'consulta' && rol !== 'tesoreria',
      gastos: () => can('donaciones'),
      actividad: () => any('actividad', 'reportes')
    };
    if (Object.prototype.hasOwnProperty.call(map, k)) {
      try { return !!map[k](); } catch { return false; }
    }
    return true;
  },

  _listasPermitidas(keys) {
    return (keys || []).filter(k => this._puedeCargarListaKey(k));
  },

  // Asegura listas en memoria (best-effort: nunca lanza; usa caché si ya están).
  async _ensureListas(keys, force) {
    // Al arrancar, el primer lote viaja con el perfil (`inicio`). Si esa llamada
    // está en vuelo, se espera a que aplique sus listas en vez de pedirlas otra
    // vez: el home pinta antes del perfil y si no, duplicaba animales/familias.
    if (!force && this._arranqueEnCurso) {
      try { await this._arranqueEnCurso; } catch (e) {}
    }
    const fns = {
      candidaturas: () => API.getCandidaturas(),
      acogidas: () => API.getAcogidas(),
      contratos: () => API.getContratos(),
      apadrinamientos: () => API.getApadrinamientos(),
      documentos: () => API.getDocumentos(),
      inventario: () => API.getInventario(),
      gastos: () => API.getGastos(),
      recordatorios: () => API.getRecordatorios(),
      donaciones: () => API.getDonaciones(),
      seguimientos: () => API.getSeguimientos(),
      historialFasesAdopcion: () => API.getHistorialFasesAdopcion(),
      animales: () => API.getAnimales(),
      familias: () => API.getFamilias(),
      adopciones: () => API.getAdopciones(),
      socios: () => API.getSocios(),
      voluntarios: () => API.getVoluntarios(),
      blacklist: () => API.getBlacklist(),
      grupos: () => API.getGrupos(),
      actividad: () => API.getActividad()
    };
    const allowed = (this._listasPermitidas(keys) || []).filter(k => !!fns[k]);
    // El primer pintado del home fuerza refresco justo después de que `inicio`
    // haya traído estas listas: la marca de un solo uso evita repetirlas.
    const faltan = allowed.filter(k => (force && !(this._loaded[k] && this._frescaDeArranque(k))) || !this._loaded[k]);
    if (!faltan.length) return;
    // Una ejecución de Apps Script cuesta 2-4 s: si faltan varias listas se
    // piden en una sola llamada (`listas`), que el backend autoriza clave a
    // clave con la misma tabla que cada endpoint suelto.
    const agrupables = faltan.filter(k => !this._loading[k]);
    if (agrupables.length > 1 && typeof API !== 'undefined' && typeof API.getListas === 'function' && this._listasAgrupadasDisponibles()) {
      // El home y un refresco pueden pedir el mismo lote a la vez: se comparte
      // la petición en curso para no pagar dos ejecuciones del Web App.
      const clave = agrupables.slice().sort().join(',');
      const enCurso = this._listasBundleEnCurso;
      // Vale también para un refresco forzado: si el mismo lote salió hace un
      // instante, sus datos son igual de frescos que los de una petición nueva.
      if (enCurso && enCurso.clave === clave) {
        await enCurso.promesa;
        return;
      }
      // Dentro de una ejecución las hojas se leen en serie (~1 s cada una). El
      // home pide 10 listas secundarias y antes iban en dos ejecuciones de 5 en
      // paralelo; ahora van en una sola (el backend admite 20 claves). Por
      // encima de 10 se trocea para no acercarse al límite de ejecución.
      const lotes = [];
      for (let i = 0; i < agrupables.length; i += 10) lotes.push(agrupables.slice(i, i + 10));
      const promesa = (async () => {
        try {
          const respuestas = await Promise.all(lotes.map(lote => API.getListas(lote)));
          const traidas = [];
          const denegadas = [];
          respuestas.forEach((res, i) => {
            const data = (res && res.data) || {};
            lotes[i].forEach(k => {
              if (!Array.isArray(data[k])) return;
              traidas.push(k);
              this._aplicarLista(k, data[k]);
            });
            if (Array.isArray(res && res.denegadas)) denegadas.push(...res.denegadas);
          });
          if (!traidas.length) throw new Error('respuesta sin listas');
          this._marcarListasAgrupadas(true);
          // Denegadas por rol o sin configurar: no se reintentan sueltas.
          const resto = faltan.filter(k => traidas.indexOf(k) === -1 && denegadas.indexOf(k) === -1);
          await Promise.all(resto.map(k => this._loadListBestEffort(k, fns[k], force)));
        } catch (err) {
          // Despliegue antiguo (sin `listas`) o fallo puntual: no se insiste en
          // esta sesión y se sigue por el camino de siempre.
          this._marcarListasAgrupadas(false);
          await Promise.all(faltan.map(k => this._loadListBestEffort(k, fns[k], force)));
        }
      })();
      this._listasBundleEnCurso = { clave, promesa };
      try {
        await promesa;
      } finally {
        if (this._listasBundleEnCurso && this._listasBundleEnCurso.promesa === promesa) this._listasBundleEnCurso = null;
      }
      return;
    }
    await Promise.all(faltan.map(k => this._loadListBestEffort(k, fns[k], force)));
  },

  // Memoria de sesión: si el backend desplegado todavía no tiene `listas`, no
  // se repite la llamada fallida en cada carga. Se reintenta en una pestaña nueva.
  _listasAgrupadasDisponibles() {
    try { return sessionStorage.getItem('gn_listas_bundle') !== '0'; } catch { return true; }
  },

  _marcarListasAgrupadas(ok) {
    try { sessionStorage.setItem('gn_listas_bundle', ok ? '1' : '0'); } catch {}
  },

  // Perfil + primer lote de listas en una sola ejecución: el home no espera dos
  // viajes de 2-4 s para sus contadores. El lote es fijo y el backend autoriza
  // clave a clave (`denegadas`), así que no hay que adivinar el rol antes de
  // tenerlo; una clave denegada no cuesta ninguna ejecución extra.
  // Si el `.gs` desplegado aún no tiene `inicio`, se sigue por el perfil de
  // siempre sin repetir el intento en esta pestaña.
  async _cargarArranque() {
    const soloPerfil = () => API.getUserProfile();
    if (typeof API === 'undefined' || typeof API.getInicio !== 'function' || !this._arranqueAgrupadoDisponible()) return soloPerfil();
    const keys = ['animales', 'familias'];
    const extras = [];
    if (typeof this._puedeLeerEstadosNotas !== 'function' || this._puedeLeerEstadosNotas()) extras.push('estados', 'notas');
    if (typeof this._puedeLeerEncuestas !== 'function' || this._puedeLeerEncuestas()) extras.push('encuestas-datos');
    const pedir = (async () => {
      try {
        const res = await API.getInicio(keys, extras);
        if (!res || !res.role) throw new Error('inicio sin perfil');
        const data = res.data || {};
        const frescas = [];
        keys.forEach(k => { if (Array.isArray(data[k])) { this._aplicarLista(k, data[k]); frescas.push(k); } });
        const mas = res.extras || {};
        if (mas.estados && typeof mas.estados === 'object') { this._aplicarEstados(mas.estados); frescas.push('estados'); }
        if (mas.notas && typeof mas.notas === 'object') { this._aplicarNotas(mas.notas); frescas.push('notas'); }
        if (mas['encuestas-datos'] && this._aplicarEncuestasDatos(mas['encuestas-datos'])) frescas.push('encuestas');
        this._frescasDelArranque = new Set(frescas);
        this._marcarArranque(true);
        return { uid: res.uid, email: res.email, role: res.role, name: res.name || res.email };
      } catch (err) {
        // Un timeout no condena la sesión: el backend puede ir lento y el
        // arranque agrupado sigue valiendo la pena en la próxima carga. Solo se
        // deja de intentar si el endpoint responde mal (despliegue antiguo).
        if (!(err && err.code === 'TIMEOUT_RED')) this._marcarArranque(false);
        return soloPerfil();
      }
    })();
    // `_ensureListas` lo espera antes de pedir nada (ver allí).
    this._arranqueEnCurso = pedir;
    try {
      return await pedir;
    } finally {
      if (this._arranqueEnCurso === pedir) this._arranqueEnCurso = null;
    }
  },

  // Memoria de sesión: un despliegue antiguo del `.gs` no paga el fallo en cada
  // carga de esta pestaña.
  _arranqueAgrupadoDisponible() {
    try { return sessionStorage.getItem('gn_inicio_bundle') !== '0'; } catch { return true; }
  },

  _marcarArranque(ok) {
    try { sessionStorage.setItem('gn_inicio_bundle', ok ? '1' : '0'); } catch {}
  },

  async _startBackgroundLoads() {
    if (typeof Auth !== 'undefined' && Auth.currentUser && this._profilePromise && !this._profileResolved) {
      try { await this._profilePromise; } catch {}
    }
    if (this._rolEsSinAcceso && this._rolEsSinAcceso()) return;
    const token = this._pageToken;
    // Si la sesión cambió/navegó fuertemente, evitar trabajo innecesario
    if (token !== this._pageToken) return;
    this.loadEstados().catch(() => {});
    this.loadNotas().catch(() => {});
    const puedeEncuestas = typeof this.puedeAccederPagina === 'function' ? this.puedeAccederPagina('encuestas') : true;
    if (puedeEncuestas) this._cargarEncuestas().catch(() => {});
    // Sin precarga de listas: cada pantalla pide lo suyo al abrirse y
    // `refreshData` fuerza red cuando se pulsa actualizar.
  },

  // Refresco manual para varias personas trabajando a la vez. Fuerza red y
  // vuelve a pintar la pagina actual sin recargar la PWA.
  async refreshData() {
    if (this._refreshing) return;
    // Refresco manual: pide red aunque `inicio` acabe de traer los datos.
    this._consumirArranque();
    if (this._rolEsSinAcceso && this._rolEsSinAcceso()) {
      this.showSnackbar && this.showSnackbar('Tu cuenta no tiene acceso autorizado.', 'warning');
      return;
    }
    this._refreshing = true;
    const btn = typeof document !== 'undefined' ? document.getElementById('refresh-btn') : null;
    if (btn) { btn.disabled = true; btn.classList.add('is-loading'); }
    if (typeof API !== 'undefined' && API.cargaInicio) API.cargaInicio('refresh');
    try {
      if (typeof Auth !== 'undefined' && Auth.currentUser && this._profilePromise && !this._profileResolved) {
        try { await this._profilePromise; } catch {}
      }
      const puedeEncuestas = typeof this.puedeAccederPagina === 'function' ? this.puedeAccederPagina('encuestas') : true;
      const jobs = [
        this.loadEstados(true),
        this.loadNotas(true),
        this._ensureListas([
          'animales', 'familias', 'adopciones', 'socios', 'blacklist', 'candidaturas',
          'acogidas', 'contratos', 'apadrinamientos', 'gastos', 'recordatorios',
          'donaciones', 'seguimientos', 'documentos', 'inventario', 'grupos', 'actividad', 'historialFasesAdopcion'
        ], true)
      ];
      await Promise.all(jobs);
      if (puedeEncuestas) await this._cargarEncuestas(true);
      const page = (typeof App !== 'undefined' && App.currentPage) || 'dashboard';
      if (typeof App !== 'undefined') {
        App.currentPage = null;
        App.navigateTo(page);
      } else {
        await this.loadPage(page);
      }
      this.showSnackbar('Datos actualizados', 'success');
    } catch (err) {
      this._snackErr(err, 'No se pudieron actualizar los datos');
    } finally {
      this._refreshing = false;
      if (btn) { btn.disabled = false; btn.classList.remove('is-loading'); }
      if (typeof API !== 'undefined' && API.cargaFin) API.cargaFin();
    }
  },

  async loadPage(page) {
    const el = document.getElementById('page-' + page);
    if (!el) return;
    // Fase 4: esperar perfil/rol cuando hay sesión para aplicar permisos reales.
    // El esqueleto se pinta antes de esperar: el perfil tarda 2-4 s y, si no,
    // la zona de contenido se queda en blanco todo ese rato tras el login.
    if (typeof Auth !== 'undefined' && Auth.currentUser && this._profilePromise && !this._profileResolved) {
      el.innerHTML = this._pageSkeleton(page);
      el.setAttribute('aria-busy', 'true');
      try { await this._profilePromise; } catch {}
    }
    if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina(page)) {
      this._sinPermisoPage(el);
      this.injectIcons();
      return;
    }
    const token = ++this._pageToken;
    // Salir del dashboard cierra la marca del arranque: si se vuelve más tarde,
    // el home pide red como siempre.
    if (page !== 'dashboard') this._consumirArranque();
    const pages = {
      dashboard: () => this.renderDashboardHome(el),
      encuestas: () => this.renderEncuestasHub(el),
      'encuestas-perros': () => this.renderEncuesta(el, 'pre-adopcion-perros'),
      'encuestas-gatos': () => this.renderEncuesta(el, 'pre-adopcion-gatos'),
      'encuestas-acogida': () => this.renderEncuesta(el, 'pre-acogida'),
      'encuestas-descartadas': () => this.renderDescartes(el),
      animales: () => this.renderAnimales(el),
      acogidas: () => this.renderAcogidasHub(el),
      'acogidas-familias': () => this.renderAcogidas(el),
      'acogidas-activas': () => this.renderAcogidasActivas(el),
      'acogidas-historicas': () => this.renderAcogidasActivas(el),
      'acogidas-anuladas': () => this.renderAcogidasActivas(el),
      apadrinamientos: () => this.renderApadrinamientosHub(el),
      'apadrinamientos-pagos': () => this.renderApadrinamientosPagos(el),
      'apadrinamientos-historico': () => this.renderApadrinamientosHistorico(el),
      adopciones: () => this.renderAdopcionesHub(el),
      'adopciones-activas': () => this.renderAdopciones(el),
      'adopciones-historicas': () => this.renderAdopciones(el),
      'adopciones-anuladas': () => this.renderAdopciones(el),
      socios: () => this.renderSocios(el, null),
      'socios-solicitudes': () => this.renderSocios(el, 'solicitudes'),
      'socios-activos': () => this.renderSocios(el, 'activos'),
      'socios-historico': () => this.renderSocios(el, 'historico'),
      voluntarios: () => this.renderVoluntarios(el, null),
      'voluntarios-solicitudes': () => this.renderVoluntarios(el, 'solicitudes'),
      'voluntarios-curso': () => this.renderVoluntarios(el, 'curso'),
      'voluntarios-compromiso': () => this.renderVoluntarios(el, 'compromiso'),
      'voluntarios-activos': () => this.renderVoluntarios(el, 'activos'),
      'voluntarios-historico': () => this.renderVoluntarios(el, 'historico'),
      blacklist: () => this.renderBlacklist(el),
      reportes: () => this.renderReportes(el),
      actividad: () => this.renderActividad(el),
      redes: () => this.renderRedes(el),
      donaciones: () => this.renderDonaciones(el),
      almacen: () => this.renderAlmacen(el),
      web: () => (typeof Web !== 'undefined' ? Web.render(el) : Promise.resolve()),
    };
    el.innerHTML = this._pageSkeleton(page);
    el.setAttribute('aria-busy', 'true');
    try {
      const renderFn = pages[page] || (async () => {});
      await renderFn(el);
      if (token !== this._pageToken) return;
      if (typeof this.aplicarPermisosUI === 'function') this.aplicarPermisosUI();
    } catch (err) {
      console.error('Error cargando ' + page + ':', err);
      if (token !== this._pageToken) return;
      this._snackErr(err, 'No se pudo cargar esta pantalla');
      el.innerHTML = `<div class="empty-state empty-state-illustrated" role="alert"><div class="empty-state-icon">${Icons.alertTriangle}</div><h3>Error al cargar</h3><p>${this._esc(err.message || 'Error desconocido')}</p><button type="button" class="btn btn-primary btn-sm" style="margin-top:12px" data-action="loadPage" data-arg0="${page}">Reintentar</button></div>`;
      return;
    } finally {
      if (token === this._pageToken) el.removeAttribute('aria-busy');
    }
    this.injectIcons();
  },

  // Esqueleto contextual mientras llega la primera respuesta. Mantiene la
  // sensacion de avance (en vez de una pantalla vacia) y reserva el layout.
  _pageSkeleton(page) {
    const _skelLabel = {
      dashboard: 'Cargando dashboard',
      animales: 'Cargando animales',
      acogidas: 'Cargando acogidas',
      'acogidas-familias': 'Cargando familias de acogida',
      'acogidas-activas': 'Cargando acogidas activas',
      'acogidas-historicas': 'Cargando acogidas históricas',
      'acogidas-anuladas': 'Cargando acogidas anuladas',
      apadrinamientos: 'Cargando apadrinamientos',
      'apadrinamientos-pagos': 'Cargando pagos de apadrinamientos',
      'apadrinamientos-historico': 'Cargando histórico de apadrinamientos',
      adopciones: 'Cargando adopciones',
      'adopciones-activas': 'Cargando adopciones activas',
      'adopciones-historicas': 'Cargando adopciones históricas',
      'adopciones-anuladas': 'Cargando adopciones anuladas',
      web: 'Cargando publicaciones',
      socios: 'Cargando socios',
      voluntarios: 'Cargando voluntariado',
      'voluntarios-solicitudes': 'Cargando solicitudes de voluntariado',
      'voluntarios-curso': 'Cargando curso de voluntariado',
      'voluntarios-compromiso': 'Cargando compromiso de voluntariado',
      'voluntarios-activos': 'Cargando voluntariado activo',
      'voluntarios-historico': 'Cargando histórico de voluntariado',
      reportes: 'Cargando reportes'
    }[page] || 'Cargando contenido';
    if (page === 'web') {
      return `<div class="page-skeleton" role="status" aria-label="${_skelLabel}">
        <div>
          <div class="skeleton-line skeleton-line--title"></div>
          <div class="skeleton-line skeleton-line--sub"></div>
        </div>
        <div class="skeleton-toolbar" style="margin:12px 0 4px"><span class="skeleton-chip"></span><span class="skeleton-chip"></span><span class="skeleton-chip skeleton-chip--wide"></span></div>
        <div class="skeleton-toolbar" style="margin:8px 0 16px"><span class="skeleton-chip"></span><span class="skeleton-chip"></span><span class="skeleton-chip"></span></div>
        <div class="skeleton-grid">${Array.from({ length: 3 }, () => `<div class="skeleton-card"><div class="skeleton-line skeleton-line--short"></div><div class="skeleton-line"></div><div class="skeleton-line skeleton-line--medium"></div></div>`).join('')}</div>
      </div>`;
    }
    if (page === 'dashboard') {
      return `<div class="page-skeleton" role="status" aria-label="${_skelLabel}">
        <div>
          <div class="skeleton-line skeleton-line--title"></div>
          <div class="skeleton-line skeleton-line--sub"></div>
          <div class="skeleton-toolbar" style="margin:12px 0 4px"><span class="skeleton-chip"></span><span class="skeleton-chip"></span></div>
        </div>
        <div class="skeleton-grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));margin:16px 0;gap:12px">
          ${Array.from({ length: 4 }, () => `<div class="skeleton-card" style="min-height:92px"><div class="skeleton-line skeleton-line--short"></div><div class="skeleton-line skeleton-line--medium"></div></div>`).join('')}
        </div>
        <div class="skeleton-grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
          <div class="skeleton-card" style="min-height:220px"><div class="skeleton-line skeleton-line--title" style="width:40%"></div><div class="skeleton-line"></div><div class="skeleton-line"></div><div class="skeleton-line skeleton-line--medium"></div><div class="skeleton-line"></div></div>
          <div class="skeleton-card" style="min-height:220px"><div class="skeleton-line skeleton-line--title" style="width:50%"></div><div class="skeleton-line"></div><div class="skeleton-line skeleton-line--short"></div><div class="skeleton-line"></div></div>
        </div>
      </div>`;
    }
    const cards = 3;
    return `<div class="page-skeleton" role="status" aria-label="${_skelLabel}">
      <div class="skeleton-line skeleton-line--title"></div>
      <div class="skeleton-line skeleton-line--sub"></div>
      <div class="skeleton-toolbar"><span class="skeleton-chip"></span><span class="skeleton-chip"></span><span class="skeleton-chip skeleton-chip--wide"></span></div>
      <div class="skeleton-grid">${Array.from({ length: cards }, () => `<div class="skeleton-card"><div class="skeleton-line skeleton-line--short"></div><div class="skeleton-line"></div><div class="skeleton-line skeleton-line--medium"></div></div>`).join('')}</div>
    </div>`;
  },

  _modalSkeleton() {
    return `<div class="modal-loading" role="status" aria-label="Cargando detalle">
      <div class="skeleton-line skeleton-line--title"></div>
      <div class="skeleton-line"></div>
      <div class="skeleton-line skeleton-line--medium"></div>
      <div class="skeleton-line skeleton-line--short"></div>
      <div class="skeleton-line"></div>
      <div class="skeleton-line skeleton-line--medium"></div>
    </div>`;
  },

  injectIcons() {
    const set = (id, svg) => { const el = document.getElementById(id); if (el) el.innerHTML = (svg || '').replace('<svg', '<svg aria-hidden="true"'); };
    set('sidebar-toggle', Icons.menu);
    set('sidebar-collapse-btn', Icons.sidebarCollapse);
    set('mas-menu-icon', Icons.menu);
    set('mas-icon-acogidas', Icons.home);
    set('mas-icon-apadrinamientos', Icons.paw);
    set('refresh-btn', Icons.refresh);
    set('mobile-refresh-btn-icon', Icons.refresh);
    set('tutorial-btn-icon', Icons.helpCircle);
    set('profile-btn', Icons.user);
    set('mas-icon-adopciones', Icons.fileText);
    set('mas-icon-socios', Icons.users);
    set('mas-icon-voluntarios', Icons.heart || Icons.users);
    set('sidebar-icon-socios', Icons.users);
    set('mas-icon-reportes', Icons.barChart);
    set('mas-icon-actividad', Icons.activity);
    set('mas-icon-redes', Icons.eye);
    set('mas-icon-donaciones', Icons.trendingUp);
    set('mas-icon-almacen', Icons.box);
    set('mas-icon-web', Icons.eye);
    set('mas-icon-blacklist', Icons.ban);
    document.querySelectorAll('.sidebar-link-icon').forEach(el => {
      const p = el.closest('.sidebar-link')?.dataset.page;
      const m = { dashboard: Icons.dashboard, encuestas: Icons.clipboard, 'encuestas-perros': Icons.dog, 'encuestas-gatos': Icons.cat, 'encuestas-acogida': Icons.clipboard, 'encuestas-descartadas': Icons.trash, animales: Icons.animals || Icons.paw || Icons.heart, acogidas: Icons.home, 'acogidas-familias': Icons.users, 'acogidas-activas': Icons.activity, 'acogidas-historicas': Icons.clock, 'acogidas-anuladas': Icons.ban, apadrinamientos: Icons.paw, 'apadrinamientos-pagos': Icons.trendingUp, 'apadrinamientos-historico': Icons.clock, adopciones: Icons.fileText, 'adopciones-activas': Icons.activity, 'adopciones-historicas': Icons.clock, 'adopciones-anuladas': Icons.ban, socios: Icons.users, voluntarios: Icons.heart || Icons.users, 'voluntarios-solicitudes': Icons.users, 'voluntarios-curso': Icons.fileText, 'voluntarios-compromiso': Icons.checkCircle, 'voluntarios-activos': Icons.activity, 'voluntarios-historico': Icons.clock, blacklist: Icons.ban, reportes: Icons.barChart, actividad: Icons.activity, redes: Icons.eye, donaciones: Icons.trendingUp, almacen: Icons.box, web: Icons.eye };
      el.innerHTML = m[p] || Icons.clipboard;
    });
    document.querySelectorAll('.bottom-nav-icon').forEach(el => {
      const p = el.closest('.bottom-nav-item')?.dataset.page;
      if (!p) return;
      const m = { dashboard: Icons.dashboard, encuestas: Icons.clipboard, animales: Icons.animals || Icons.paw || Icons.heart, blacklist: Icons.ban };
      el.innerHTML = m[p] || Icons.clipboard;
    });
    document.querySelectorAll('.input-icon').forEach((el, i) => { el.innerHTML = (i === 0 ? Icons.mail : Icons.lock).replace('<svg ', '<svg aria-hidden="true" '); });
    document.querySelectorAll('.search-icon').forEach(el => { el.innerHTML = Icons.search.replace('<svg ', '<svg aria-hidden="true" '); });
    // Accesibilidad teclado: todo lo clicable no-nativo, enfocable y activable.
    document.querySelectorAll('[onclick]:not(button):not(a):not(input):not(select):not(textarea)').forEach(el => {
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
      if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
    });
    try { if (typeof this.aplicarPermisosUI === 'function') this.aplicarPermisosUI(); } catch (e) {}
  },

  _roleLabel(role) {
    const raw = String(role || '').trim();
    const key = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_');
    if (!key) return 'Consulta';
    return {
      admin: 'Administrador',
      coordinador: 'Coordinador/a',
      voluntario: 'Voluntario/a',
      tesoreria: 'Tesorería',
      consulta: 'Consulta',
      sin_acceso: 'Sin acceso',
      usuario: 'Usuario'
    }[key] || raw;
  },

  _rolActual() {
    const r = String((this._currentUser() && this._currentUser().role) || 'consulta').toLowerCase().trim();
    return r || 'consulta';
  },

  _paginasPorRol: {
    admin: '*',
    coordinador: ['dashboard','encuestas','encuestas-perros','encuestas-gatos','encuestas-acogida','encuestas-descartadas','animales','acogidas','acogidas-activas','apadrinamientos','adopciones','socios','socios-solicitudes','socios-activos','socios-historico','voluntarios','voluntarios-solicitudes','voluntarios-curso','voluntarios-compromiso','voluntarios-activos','voluntarios-historico','blacklist','reportes','actividad','web'],
    voluntario: ['dashboard','animales','reportes','actividad'],
    // Tesorería no tiene `reportes` (necesita `estados`/`acogidas`, que el
    // backend le niega) ni puede editar animales: sus páginas son las que el
    // backend le permite leer de verdad y piden solo esas listas.
    tesoreria: ['dashboard','animales','donaciones','apadrinamientos','almacen','actividad'],
    consulta: ['dashboard','animales'],
    sin_acceso: []
  },

  _rolEsSinAcceso() {
    return this._rolActual() === 'sin_acceso';
  },

  // `estados` y `notas` los deniega el backend a tesorería (y a sin_acceso).
  // Pedirlos igualmente era una ejecución de Apps Script perdida en cada
  // arranque y en cada refresco; se corta aquí, que es el único punto de carga.
  _puedeLeerEstadosNotas() {
    const rol = this._rolActual();
    return rol !== 'sin_acceso' && rol !== 'tesoreria';
  },

  // `encuestas-datos` sustituye a `surveys` + `responses`, y el backend se lo
  // niega a tesorería aunque esos dos endpoints sueltos sí los pueda leer. Si
  // algún día lo pide otra pantalla, se corta aquí en vez de pagar un 403.
  _puedeLeerEncuestas() {
    const rol = this._rolActual();
    return rol !== 'sin_acceso' && rol !== 'tesoreria';
  },

  puedeAccederPagina(page) {
    const p = String(page || 'dashboard');
    if (p === 'redes') return false;
    const rol = this._rolActual();
    if (rol === 'sin_acceso') return false;
    const allow = this._paginasPorRol[rol] || this._paginasPorRol.consulta || ['dashboard'];
    if (allow === '*') return true;
    if (allow.indexOf(p) !== -1) return true;
    // Los subitems heredan el permiso de su area: quien puede entrar en
    // Adopciones/Acogidas/Encuestas puede abrir sus listados filtrados.
    const areas = ['encuestas', 'adopciones', 'acogidas', 'apadrinamientos', 'socios', 'voluntarios'];
    return areas.some(a => p.indexOf(a + '-') === 0 && allow.indexOf(a) !== -1);
  },

  primeraPaginaPermitida() {
    if (this._rolEsSinAcceso()) return 'dashboard';
    const orden = ['dashboard','encuestas','animales','adopciones','acogidas-activas','acogidas','reportes','actividad','donaciones','almacen','socios','blacklist'];
    for (let i = 0; i < orden.length; i++) if (this.puedeAccederPagina(orden[i])) return orden[i];
    return 'dashboard';
  },

  puedeEditar(modulo) {
    const rol = this._rolActual();
    if (rol === 'admin') return true;
    if (rol === 'consulta') return false;
    if (rol === 'coordinador') return ['encuestas','animales','acogidas','apadrinamientos','adopciones','socios','voluntarios','blacklist','reportes','actividad','web'].indexOf(modulo) !== -1;
    if (rol === 'voluntario') return ['animales','reportes','actividad'].indexOf(modulo) !== -1;
    if (rol === 'tesoreria') return ['donaciones','apadrinamientos','almacen'].indexOf(modulo) !== -1;
    return false;
  },

  _setNavSkeleton(on) {
    const root = document.getElementById('dashboard-view');
    if (!root) return;
    root.classList.toggle('nav-pending', !!on);
    const side = document.getElementById('sidebar-nav-skeleton');
    const bottom = document.getElementById('bottom-nav-skeleton');
    if (side) side.style.display = on ? '' : 'none';
    if (bottom) bottom.style.display = on ? '' : 'none';
  },

  aplicarPermisosUI() {
    const pending = typeof this._perfilPendienteNav === 'function' && this._perfilPendienteNav();
    this._setNavSkeleton(pending);
    const puede = (p) => !pending && this.puedeAccederPagina(p);
    const puedeEditMod = (m) => !pending && this.puedeEditar(m);

    document.querySelectorAll('.sidebar-link[data-page], .mas-menu-item[data-page], .bottom-nav-item[data-page]').forEach(el => {
      const page = el.dataset.page;
      if (!page) return;
      const ok = !pending && puede(page) && page !== 'redes';
      el.style.display = ok ? '' : 'none';
      if (!ok) { el.setAttribute('aria-hidden', 'true'); el.setAttribute('tabindex', '-1'); }
      else { el.removeAttribute('aria-hidden'); if (el.classList.contains('mas-menu-item') || el.classList.contains('sidebar-link')) el.removeAttribute('tabindex'); }
    });
    document.querySelectorAll('.sidebar-section[data-section]').forEach(sec => {
      const links = [...sec.querySelectorAll('.sidebar-link[data-page]')].filter(l => l.style.display !== 'none');
      sec.style.display = pending ? 'none' : (links.length ? '' : 'none');
    });
    document.querySelectorAll('.sidebar-group[data-group]').forEach(group => {
      const links = [...group.querySelectorAll('.sidebar-link[data-page]')].filter(l => l.style.display !== 'none');
      group.style.display = pending ? 'none' : (links.length ? '' : 'none');
      const toggle = group.querySelector('[data-group-toggle]');
      if (toggle) {
        const children = [...group.querySelectorAll('.sidebar-link--child[data-page]')].filter(l => l.style.display !== 'none');
        toggle.style.display = children.length ? '' : 'none';
      }
    });
    document.querySelectorAll('.mas-menu-sep').forEach(sep => {
      let next = sep.nextElementSibling;
      let visible = false;
      while (next && !next.classList.contains('mas-menu-sep')) {
        if (next.classList.contains('mas-menu-item') && next.style.display !== 'none') { visible = true; break; }
        next = next.nextElementSibling;
      }
      sep.style.display = pending ? 'none' : (visible ? '' : 'none');
    });
    // Lector QR: solo tiene sentido para quien puede consultar socios o
    // voluntarios; el resto de roles no ve el boton en la topbar.
    const qrBtn = document.getElementById('qr-scan-btn');
    if (qrBtn) {
      const okQr = !pending && (this.puedeAccederPagina('socios') || this.puedeAccederPagina('voluntarios'));
      qrBtn.style.display = okQr ? '' : 'none';
      if (!okQr) { qrBtn.setAttribute('aria-hidden', 'true'); qrBtn.setAttribute('tabindex', '-1'); }
      else { qrBtn.removeAttribute('aria-hidden'); qrBtn.removeAttribute('tabindex'); }
    }
    const bottomEncuestas = document.querySelector('.bottom-nav-item[data-page="encuestas"]');
    if (bottomEncuestas) {
      if (pending || !(puede('encuestas') || puede('encuestas-perros') || puede('encuestas-gatos') || puede('encuestas-acogida'))) {
        bottomEncuestas.style.display = 'none';
      }
    }
    const masToggle = document.getElementById('mas-menu-toggle');
    if (masToggle) {
      const anyMas = !pending && [...document.querySelectorAll('.mas-menu-item[data-page]')].some(i => i.style.display !== 'none');
      masToggle.style.display = anyMas ? '' : 'none';
    }

    // Ocultar acciones de creaci?n/edici?n/borrado seg?n permisos por m?dulo
    try {
      // Mientras el perfil/rol está pendiente, solo se aplica skeleton de navegación.
      // No ocultar acciones de contenido: no se restauran al resolver y pueden desaparecer (p.ej. admin).
      if (pending) return;
      const rol = this._rolActual ? this._rolActual() : 'consulta';
      const hash = String(location.hash || '#dashboard').replace('#','');
      const pageToMod = {
        dashboard: 'dashboard',
        encuestas: 'encuestas', 'encuestas-perros': 'encuestas', 'encuestas-gatos': 'encuestas', 'encuestas-acogida': 'encuestas', 'encuestas-descartadas': 'encuestas',
        animales: 'animales', grupos: 'animales',
        acogidas: 'acogidas', 'acogidas-familias': 'acogidas', 'acogidas-activas': 'acogidas', 'acogidas-historicas': 'acogidas', 'acogidas-anuladas': 'acogidas',
        adopciones: 'adopciones', 'adopciones-activas': 'adopciones', 'adopciones-historicas': 'adopciones', 'adopciones-anuladas': 'adopciones',
        apadrinamientos: 'apadrinamientos', 'apadrinamientos-pagos': 'apadrinamientos', 'apadrinamientos-historico': 'apadrinamientos',
        socios: 'socios', 'socios-solicitudes': 'socios', 'socios-activos': 'socios', 'socios-historico': 'socios',
        voluntarios: 'voluntarios', 'voluntarios-solicitudes': 'voluntarios', 'voluntarios-curso': 'voluntarios', 'voluntarios-compromiso': 'voluntarios', 'voluntarios-activos': 'voluntarios', 'voluntarios-historico': 'voluntarios',
        blacklist: 'blacklist',
        donaciones: 'donaciones',
        almacen: 'almacen',
        web: 'web',
        reportes: 'reportes', actividad: 'actividad'
      };
      const currentMod = pageToMod[hash] || hash;
      const actionToMod = {
        showAnimalForm: 'animales', showCamadaForm: 'animales', showAnimalFormById: 'animales', showAnimalFormInGroup: 'animales',
        saveAnimal: 'animales', saveCamada: 'animales', deleteAnimal: 'animales',
        showGastoForm: 'animales', saveGasto: 'animales', deleteGasto: 'animales',
        showDocumentoForm: 'animales', saveDocumento: 'animales', deleteDocumento: 'animales',
        showApadrinamientoForm: 'apadrinamientos', saveApadrinamiento: 'apadrinamientos', deleteApadrinamiento: 'apadrinamientos', finalizarApadrinamiento: 'apadrinamientos', convertirPadrino: 'socios',
        showEditApadrinamiento: 'apadrinamientos', saveApadrinamientoEditar: 'apadrinamientos',
        showPagoApadrinamientoForm: 'apadrinamientos', savePagoApadrinamiento: 'apadrinamientos', deletePagoApadrinamiento: 'apadrinamientos',
        showTeamingForm: 'donaciones', saveTeaming: 'donaciones',
        showGrupoForm: 'animales', showGrupoFormFromInfo: 'animales', saveGrupo: 'animales', separarDelGrupo: 'animales',
        showFamiliaForm: 'acogidas', showFamiliaFormById: 'acogidas', saveFamilia: 'acogidas', deleteFamilia: 'acogidas',
        showAcogidaForm: 'acogidas', saveAcogida: 'acogidas', showCerrarAcogidaForm: 'acogidas', guardarCierreAcogida: 'acogidas', showActivarAcogidaForm: 'acogidas', guardarActivacionAcogida: 'acogidas', crearFamiliaCandidatura: 'acogidas', showSeguimientoAcogidaForm: 'acogidas', guardarSeguimientoAcogida: 'acogidas',
        showAdopcionForm: 'adopciones', showAdopcionFormById: 'adopciones', saveAdopcion: 'adopciones',
        showNuevaAdopcionPaso1: 'adopciones', showAdopcionCuestionarios: 'adopciones', elegirCuestionarioAdopcion: 'adopciones',
        showAdopcionAnimalPaso: 'adopciones', elegirAnimalAdopcion: 'adopciones', abrirAdopcionConCuestionario: 'adopciones', showAdopcionManual: 'adopciones',
        showSeguimientoForm: 'adopciones', saveSeguimiento: 'adopciones', deleteSeguimiento: 'adopciones',
        showAvanzarFaseForm: 'adopciones', showRetrocederFaseForm: 'adopciones', showDevolucionForm: 'adopciones', anularCaso: 'adopciones', showAnularCasoForm: 'adopciones',
        guardarAvanceFase: 'adopciones', guardarRetrocesoFase: 'adopciones', guardarDevolucion: 'adopciones', guardarAnulacionCaso: 'adopciones',
        showCerrarAdopcionForm: 'adopciones', guardarCierreAdopcion: 'adopciones', showCederAyuntamientoForm: 'adopciones', guardarCesionAyuntamiento: 'adopciones',
        showNotaFaseForm: 'adopciones', guardarNotaFase: 'adopciones', showEntregaForm: 'adopciones', saveEntrega: 'adopciones',
        showPruebaForm: 'adopciones', savePrueba: 'adopciones',
        showContratoForm: 'adopciones', saveContrato: 'adopciones', anularContrato: 'adopciones', showContratoEmailForm: 'adopciones', enviarContratoEmail: 'adopciones',
        showSubirContratoForm: 'adopciones', guardarContratoPdf: 'adopciones', quitarContratoPdf: 'adopciones', continuarContrato: 'adopciones',
        showSocioForm: 'socios', showSocioFormById: 'socios', saveSocio: 'socios', deleteSocio: 'socios', toggleSocio: 'socios', aprobarSocio: 'socios', rechazarSocio: 'socios', bajaSocio: 'socios', reactivarSocio: 'socios', deleteSocio: 'socios',
        showVoluntarioForm: 'voluntarios', showVoluntarioFormById: 'voluntarios', saveVoluntario: 'voluntarios', deleteVoluntario: 'voluntarios',
        showAprobarVoluntarioForm: 'voluntarios', saveAprobarVoluntario: 'voluntarios', aprobarVoluntarioDesdeRespuesta: 'voluntarios', saveAprobarVoluntarioDesdeRespuesta: 'voluntarios', descartarVoluntarioRespuesta: 'voluntarios',
        confirmarVoluntario: 'voluntarios', showRechazarVoluntarioForm: 'voluntarios', saveRechazoVoluntario: 'voluntarios',
        showBajaVoluntarioForm: 'voluntarios', saveBajaVoluntario: 'voluntarios', copiarTextoVoluntario: 'voluntarios',
        reenviarEmailVoluntario: 'voluntarios', copiarEnlaceVoluntario: 'voluntarios',
        showCarnetVoluntario: 'voluntarios', descargarCarnetVoluntario: 'voluntarios', enviarCarnetVoluntario: 'voluntarios',
        verEnlaceVoluntario: 'voluntarios', nuevaSolicitudVoluntario: 'voluntarios', sincronizarForm1Voluntarios: 'voluntarios',
        showAddBlacklist: 'blacklist', showEditBlacklistItem: 'blacklist', saveBlacklist: 'blacklist', removeBlacklistItem: 'blacklist',
        showBlacklistFromSolicitud: 'blacklist', saveBlacklistFromSolicitud: 'blacklist',
        showDonacionForm: 'donaciones', saveDonacion: 'donaciones', deleteDonacion: 'donaciones',
        abrirAnimalWeb: 'web', abrirEventoWeb: 'web', saveWebAnimal: 'web', saveWebEvento: 'web',
        cambiarEstadoWeb: 'web', archivarWeb: 'web', recargarWeb: 'web', abrirPublicacionWebAnimal: 'web', abrirGrupoWeb: 'web',
        nuevaPublicacionWeb: 'web', cerrarPickerWeb: 'web', crearPublicacionWeb: 'web',
        showInventarioForm: 'almacen', saveInventario: 'almacen', deleteInventario: 'almacen',
        showRecordatorioForm: 'reportes', saveRecordatorio: 'reportes', deleteRecordatorio: 'reportes',
        descartar2025: 'reportes'
      };
      const hideEl = (el) => {
        if (!el) return;
        el.style.display = 'none';
        el.setAttribute('aria-hidden', 'true');
        el.setAttribute('tabindex', '-1');
        if ('disabled' in el) el.disabled = true;
      };
      const isMutating = (a) => {
        if (!a) return false;
        if (actionToMod[a]) return true;
        return /^(save|delete|remove|anular|finalizar|separar|convertir|guardar|eliminar|descartar|add|create)/i.test(a);
      };

      // Borrados de registros: el backend los reserva a estos roles.
      const borradoPorRol = {
        deleteAnimal: ['admin', 'coordinador'], deleteFamilia: ['admin', 'coordinador'],
        deleteAdopcion: ['admin', 'coordinador'], deleteAcogida: ['admin', 'coordinador'],
        deleteRecordatorio: ['admin', 'coordinador'], deleteSocio: ['admin'], deleteVoluntario: ['admin']
      };
      document.querySelectorAll('[data-action]').forEach(el => {
        const a = el.getAttribute('data-action') || '';
        if (!a) return;
        if (borradoPorRol[a] && borradoPorRol[a].indexOf(rol) === -1) { hideEl(el); return; }
        const mod = actionToMod[a] || null;
        if (mod) {
          if (!puedeEditMod(mod)) hideEl(el);
          return;
        }
        if (/^(save|delete|remove|anular|finalizar|separar|convertir|descartar)/i.test(a)) {
          if (currentMod === 'dashboard') return;
          if (!puedeEditMod(currentMod)) hideEl(el);
        }
      });

      document.querySelectorAll('form[data-submit]').forEach(form => {
        const submitAction = form.getAttribute('data-submit') || '';
        const mod = actionToMod[submitAction] || (currentMod !== 'dashboard' ? currentMod : null);
        if (mod && !puedeEditMod(mod)) {
          form.querySelectorAll('button[type="submit"], input[type="submit"]').forEach(hideEl);
          form.querySelectorAll('input,select,textarea').forEach(inp => {
            if (inp.type === 'hidden') return;
            inp.disabled = true;
            inp.setAttribute('aria-readonly', 'true');
          });
        }
      });

      // Consulta: solo lectura estricta en UI (nunca afectar a la pantalla de login)
      if (rol === 'consulta') {
        const inLogin = (el) => !!(el && el.closest && el.closest('#login-view'));
        document.querySelectorAll('[data-action]').forEach(el => {
          if (inLogin(el)) return;
          const a = el.getAttribute('data-action') || '';
          if (!a) return;
          const allowed = /^(view|open|openCuestionario|export|showTutorial|showTutorialFromProfile|goHash|goAnimales|chartTip|loadPage|loadMore|close|hide|toggle|showProfile|doLogout|refreshData|filter|search|sort|nota)/i.test(a);
          if (allowed) return;
          if (isMutating(a) || /edit|form|delete|remove|save|anular|create|add|nuevo|nueva|guardar|eliminar/i.test(a)) hideEl(el);
        });
        document.querySelectorAll('button[type="submit"]').forEach(el => { if (!inLogin(el)) hideEl(el); });
      }

      // Un menú sin acciones visibles no debe quedar como un ⋮ vacío.
      document.querySelectorAll('details.action-menu').forEach(menu => {
        const items = [...menu.querySelectorAll('.action-menu-list button, .action-menu-list a')];
        const visibles = items.filter(el => el.style.display !== 'none' && !el.disabled && !el.hasAttribute('aria-hidden'));
        menu.style.display = visibles.length ? '' : 'none';
        if (!visibles.length) menu.removeAttribute('open');
      });
    } catch (e) { /* ignore */ }
  },

  _sinPermisoPage(el) {
    if (!el) return;
    const sinAcceso = this._rolEsSinAcceso && this._rolEsSinAcceso();
    el.innerHTML = `<div class="empty-state empty-state-illustrated">
      <div class="empty-state-icon">${Icons.lock || Icons.alertTriangle || ''}</div>
      <h3>${sinAcceso ? 'Sin acceso autorizado' : 'Sin permisos'}</h3>
      <p>${sinAcceso ? 'Tu cuenta no está autorizada para acceder a este panel. Si crees que es un error, contacta con un administrador.' : 'Tu rol no tiene acceso a esta sección.'}</p>
    </div>`;
  },

  // Identidad actual: nombre, email y avatar, priorizando el perfil guardado.
  _currentUser() {
    return this._identity(this.userProfile, typeof Auth !== 'undefined' ? Auth.currentUser : null);
  },

  // Identidad visible: perfil del backend o, mientras llega, la cuenta de
  // Firebase. Sirve para que un cambio de usuario no muestre el nombre viejo.
  _identity(profile, authUser) {
    const u = profile || authUser || {};
    const name = String(u.name || (authUser && authUser.email) || u.email || 'Usuario').trim() || 'Usuario';
    const email = String(u.email || (authUser && authUser.email) || '').trim();
    // El rol lo define el backend (user-profile/Roles.gs). Si no hay perfil resuelto,
    // usar un rol mínimo por seguridad; nunca asumir admin por defecto.
    const role = String((profile && profile.role) || u.role || 'consulta').trim().toLowerCase() || 'consulta';
    return { name, email, role, roleLabel: this._roleLabel(role), avatar: name.charAt(0).toUpperCase() || 'U' };
  },

  // Prepara el singleton para una cuenta. Devuelve true si la cuenta cambio
  // (login, cambio de usuario o logout), no en un simple refresco de token.
  setUser(uid) {
    const id = String(uid || '');
    if (this._userUid === id) return false;
    // En el primer arranque con sesión (recarga) NO se borra el rol cacheado:
    // es lo que permite adelantar las lecturas del home. Solo se invalida si
    // de verdad cambia la cuenta o hay logout.
    const cambioDeCuenta = !!this._userUid || !id;
    this.resetUserState();
    if (cambioDeCuenta) this._limpiarRolCacheado();
    this._userUid = id;
    return true;
  },

  resetUserState() {
    this.surveys = [];
    this.responses = {};
    this.states = {};
    this.notes = {};
    this.blacklist = [];
    this.animales = [];
    this.familias = [];
    this.adopciones = [];
    this.socios = [];
    this.voluntarios = [];
    this.actividad = [];
    this.publicaciones = [];
    this.apadrinamientos = [];
    this.gastos = [];
    this.recordatorios = [];
    this.donaciones = [];
    this.seguimientos = [];
    this.documentos = [];
    this.inventario = [];
    this.historialFasesAdopcion = [];
    this.userProfile = null;
    this._profileResolved = false;
    this._profilePromise = null;
    this._loaded = {};
    this._loading = {};
    this._cached = {};
    this._shown = {};
    this._pageToken = (this._pageToken || 0) + 1;
    this._busyOps = new Set();
    this._modalLocks = 0;
    this._refreshing = false;
    this._currentAnimalFilter = 'all';
    this._currentFosterFilter = 'all';
    this._currentAcogidaFilter = 'abiertas';
    this._currentEspecieFilter = 'all';
    this._currentSocioTipoFilter = 'all';
    this._currentProcedenciaFilter = 'all';
    this._currentPrioridadFilter = 'all';
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
      document.querySelectorAll('.page').forEach(el => { el.innerHTML = ''; });
      document.querySelectorAll('.modal-overlay').forEach(el => {
        if (el.id === 'pwa-modal') return;
        el.style.display = 'none';
        el.onclick = null;
      });
      if (typeof this._setNavSkeleton === 'function') this._setNavSkeleton(true);
      this.updateUserUI();
      if (typeof this.aplicarPermisosUI === 'function') this.aplicarPermisosUI();
    }
    if (typeof this.closeNotifPanel === 'function') this.closeNotifPanel();
    if (typeof this.closeTopbarMenu === 'function') this.closeTopbarMenu();
  },

  // Rol del último inicio correcto. Solo sirve para adelantar lecturas antes
  // de que llegue el perfil; nunca decide qué se pinta ni qué menús se ven.
  _limpiarRolCacheado() {
    this._rolCacheado = '';
    try { localStorage.removeItem('gn_rol'); } catch {}
  },

  _guardarRolCacheado(rol) {
    const r = String(rol || '').toLowerCase().trim();
    if (!r) return;
    this._rolCacheado = r;
    try { localStorage.setItem('gn_rol', r); } catch {}
  },

  // Permiso para adelantar una lectura antes de resolver el perfil. Con rol
  // cacheado aplica la misma tabla que la UI; sin caché (primer login en este
  // dispositivo) solo `animales`, que pueden leer todos los roles.
  _puedePrecargar(page) {
    if (this._profileResolved) return this.puedeAccederPagina(page);
    const p = String(page || '');
    if (!this._rolCacheado) return p === 'animales' || p === 'dashboard';
    const permitidas = this._paginasPorRol[this._rolCacheado];
    if (permitidas === '*') return true;
    return Array.isArray(permitidas) && permitidas.includes(p);
  },

  updateUserUI() {
    const n = document.getElementById('sidebar-user-name');
    const r = document.getElementById('sidebar-user-role');
    const a = document.getElementById('sidebar-avatar');
    const tn = document.getElementById('topbar-user-name');
    const u = this._currentUser();
    if (n) n.textContent = u.name;
    if (r) r.textContent = u.roleLabel;
    if (a) a.textContent = u.avatar;
    if (tn) tn.textContent = u.name;
    if (typeof this.aplicarPermisosUI === 'function') this.aplicarPermisosUI();
    if (typeof this._renderTopbarAlerts === 'function') this._renderTopbarAlerts();
    // El botón de push depende del rol: se reevalúa al resolver el perfil.
    if (typeof Push !== 'undefined' && Push.refrescarPermiso) Push.refrescarPermiso();
  },

  loadLocal() {
    if (!this._canPersistUserData()) return;
    const norm = (arr) => (arr || []).map(x => (x && x.id !== undefined && x.id !== null) ? { ...x, id: String(x.id) } : x);
    const allow = (k) => !this._cachePermitido || this._cachePermitido(k);
    try { this.blacklist = allow('blacklist') ? norm(JSON.parse(localStorage.getItem('gn_blacklist') || '[]')) : []; } catch { this.blacklist = []; }
    try { this.candidaturas = allow('candidaturas') ? norm(JSON.parse(localStorage.getItem('gn_candidaturas') || '[]')) : []; } catch { this.candidaturas = []; }
    try { this.contratos = allow('contratos') ? norm(JSON.parse(localStorage.getItem('gn_contratos') || '[]')) : []; } catch { this.contratos = []; }
    try { this.acogidas = allow('acogidas') ? norm(JSON.parse(localStorage.getItem('gn_acogidas') || '[]')) : []; } catch { this.acogidas = []; }
    try { this.publicaciones = norm(JSON.parse(localStorage.getItem('gn_publicaciones') || '[]')); } catch { this.publicaciones = []; }
    try { this.apadrinamientos = allow('apadrinamientos') ? norm(JSON.parse(localStorage.getItem('gn_apadrinamientos') || '[]')) : []; } catch { this.apadrinamientos = []; }
    try { this.gastos = allow('gastos') ? norm(JSON.parse(localStorage.getItem('gn_gastos') || '[]')) : []; } catch { this.gastos = []; }
    try { this.recordatorios = allow('recordatorios') ? norm(JSON.parse(localStorage.getItem('gn_recordatorios') || '[]')) : []; } catch { this.recordatorios = []; }
    try { this.donaciones = allow('donaciones') ? norm(JSON.parse(localStorage.getItem('gn_donaciones') || '[]')) : []; } catch { this.donaciones = []; }
    try { this.seguimientos = allow('seguimientos') ? norm(JSON.parse(localStorage.getItem('gn_seguimientos') || '[]')) : []; } catch { this.seguimientos = []; }
    try { this.historialFasesAdopcion = allow('historialFasesAdopcion') ? norm(JSON.parse(localStorage.getItem('gn_historial_fases_adopcion') || '[]')) : []; } catch { this.historialFasesAdopcion = []; }
    try { this.documentos = allow('documentos') ? JSON.parse(localStorage.getItem('gn_documentos') || '[]') : []; } catch { this.documentos = []; }
    try { this.inventario = allow('inventario') ? norm(JSON.parse(localStorage.getItem('gn_inventario') || '[]')) : []; } catch { this.inventario = []; }
  },

  // Evita que una pestana que aun tiene la cuenta anterior escriba encima de
  // los datos de la cuenta nueva (Firebase comparte localStorage entre pestanas).
  _canPersistUserData() {
    if (typeof document === 'undefined') return true;
    if (!this._userUid) return true;
    try {
      const uid = localStorage.getItem('gn_data_uid');
      return !uid || uid === this._userUid;
    } catch { return false; }
  },

  saveLocal() {
    if (!this._canPersistUserData()) return;
    const allow = (k) => !this._cachePermitido || this._cachePermitido(k);
    if (allow('blacklist')) localStorage.setItem('gn_blacklist', JSON.stringify(this.blacklist || [])); else try { localStorage.removeItem('gn_blacklist'); } catch {}
    if (allow('candidaturas')) localStorage.setItem('gn_candidaturas', JSON.stringify(this.candidaturas || [])); else try { localStorage.removeItem('gn_candidaturas'); } catch {}
    if (allow('contratos')) localStorage.setItem('gn_contratos', JSON.stringify(this.contratos || [])); else try { localStorage.removeItem('gn_contratos'); } catch {}
    if (allow('acogidas')) localStorage.setItem('gn_acogidas', JSON.stringify(this.acogidas || [])); else try { localStorage.removeItem('gn_acogidas'); } catch {}
    localStorage.setItem('gn_publicaciones', JSON.stringify(this.publicaciones || []));
    if (allow('apadrinamientos')) localStorage.setItem('gn_apadrinamientos', JSON.stringify(this.apadrinamientos || [])); else try { localStorage.removeItem('gn_apadrinamientos'); } catch {}
    if (allow('gastos')) localStorage.setItem('gn_gastos', JSON.stringify(this.gastos || [])); else try { localStorage.removeItem('gn_gastos'); } catch {}
    if (allow('recordatorios')) localStorage.setItem('gn_recordatorios', JSON.stringify(this.recordatorios || [])); else try { localStorage.removeItem('gn_recordatorios'); } catch {}
    if (allow('donaciones')) localStorage.setItem('gn_donaciones', JSON.stringify(this.donaciones || [])); else try { localStorage.removeItem('gn_donaciones'); } catch {}
    if (allow('seguimientos')) localStorage.setItem('gn_seguimientos', JSON.stringify(this.seguimientos || [])); else try { localStorage.removeItem('gn_seguimientos'); } catch {}
    if (allow('historialFasesAdopcion')) localStorage.setItem('gn_historial_fases_adopcion', JSON.stringify(this.historialFasesAdopcion || [])); else try { localStorage.removeItem('gn_historial_fases_adopcion'); } catch {}
    if (allow('documentos')) localStorage.setItem('gn_documentos', JSON.stringify(this.documentos || [])); else try { localStorage.removeItem('gn_documentos'); } catch {}
    if (allow('inventario')) localStorage.setItem('gn_inventario', JSON.stringify(this.inventario || [])); else try { localStorage.removeItem('gn_inventario'); } catch {}
  },

  // Busqueda por id tolerante a tipos (la hoja puede devolver numeros y el
  // DOM siempre strings). Las filas SIN id nunca coinciden: asi un registro
  // fantasma no abre un form vacio haciendose pasar por edicion.
  _byId(list, id) {
    if (id === undefined || id === null || id === '') return null;
    const want = String(id);
    return (list || []).find(x => x && x.id !== undefined && x.id !== null && x.id !== '' && String(x.id) === want) || null;
  },

  _cacheGet(key) {
    try {
      if (this._cacheSoloMemoria && this._cacheSoloMemoria(key)) {
        try { localStorage.removeItem('gn_cache_' + key); } catch {}
        return null;
      }
      const raw = localStorage.getItem('gn_cache_' + key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const ttlMs = 7 * 24 * 60 * 60 * 1000; // 7 dias (minimizar exposición de caché sensible)
      if (parsed && typeof parsed === 'object' && Object.prototype.hasOwnProperty.call(parsed, '_t') && Object.prototype.hasOwnProperty.call(parsed, 'v')) {
        if (typeof parsed._t === 'number' && (Date.now() - parsed._t) > ttlMs) {
          try { localStorage.removeItem('gn_cache_' + key); } catch {}
          return null;
        }
        return parsed.v;
      }
      // Formato legacy (sin TTL): se acepta para compatibilidad y se migra en próximo set.
      return parsed;
    } catch { return null; }
  },

  _cachePermitido(key) {
    // Mientras el perfil no está resuelto, permitir caché para no romper el primer pintado;
    // si el rol ya es sin_acceso (resuelto), bloquear siempre.
    if (this._profileResolved === false && !(this._rolEsSinAcceso && this._rolEsSinAcceso())) return true;
    if (this._rolEsSinAcceso && this._rolEsSinAcceso()) return false;
    const k = String(key || '');
    const map = {
      surveys: () => this.puedeAccederPagina('encuestas'),
      responses: () => this.puedeAccederPagina('encuestas'),
      estados: () => this.puedeAccederPagina('encuestas'),
      notas: () => true,
      animales: () => this.puedeAccederPagina('animales'),
      familias: () => this.puedeAccederPagina('acogidas') || this.puedeAccederPagina('acogidas-activas'),
      actividad: () => this.puedeAccederPagina('actividad') || this.puedeAccederPagina('reportes'),
      candidaturas: () => this.puedeAccederPagina('adopciones'),
      acogidas: () => this.puedeAccederPagina('acogidas') || this.puedeAccederPagina('acogidas-activas'),
      contratos: () => this.puedeAccederPagina('adopciones') || this.puedeAccederPagina('acogidas'),
      blacklist: () => this.puedeAccederPagina('blacklist'),
      socios: () => this.puedeAccederPagina('socios'),
      adopciones: () => this.puedeAccederPagina('adopciones'),
      grupos: () => this.puedeAccederPagina('animales'),
      apadrinamientos: () => this.puedeAccederPagina('apadrinamientos') || this.puedeAccederPagina('socios'),
      gastos: () => this.puedeAccederPagina('donaciones') || this.puedeAccederPagina('reportes') || this.puedeAccederPagina('animales'),
      recordatorios: () => this.puedeAccederPagina('animales'),
      donaciones: () => this.puedeAccederPagina('donaciones') || this.puedeAccederPagina('apadrinamientos'),
      seguimientos: () => this.puedeAccederPagina('adopciones') || this.puedeAccederPagina('acogidas') || this.puedeAccederPagina('acogidas-activas'),
      historialFasesAdopcion: () => this.puedeAccederPagina('adopciones'),
      documentos: () => this.puedeAccederPagina('animales') || this.puedeAccederPagina('adopciones'),
      inventario: () => this.puedeAccederPagina('almacen')
    };
    if (Object.prototype.hasOwnProperty.call(map, k)) {
      try { return !!map[k](); } catch { return false; }
    }
    return true;
  },

  _cacheSoloMemoria(key) {
    // Datos con mayor sensibilidad: mantener en memoria de sesión, no persistir en disco local.
    return ['responses', 'notas'].indexOf(String(key || '')) !== -1;
  },

  _cacheSet(key, val) {
    if (!this._canPersistUserData()) return;
    if (!this._cachePermitido(key)) return;
    if (this._cacheSoloMemoria(key)) {
      try { localStorage.removeItem('gn_cache_' + key); } catch {}
      return;
    }
    try { localStorage.setItem('gn_cache_' + key, JSON.stringify({ _t: Date.now(), v: val })); } catch {}
  },

  // Hidratacion instantanea al arrancar. `_cached` recuerda que hay una
  // copia local valida: el primer render puede pintarla y la red refresca
  // despues sin bloquear. `_loaded` se marca solo cuando responde la red.
  _hydrateCache() {
    if (!this._canPersistUserData()) return;
    const h = (k, cacheKey) => {
      const ck = cacheKey || k;
      if (!this._cachePermitido(ck)) return;
      const v = this._cacheGet(ck);
      if (v !== null && v !== undefined) {
        this[k] = v;
        this._cached[ck] = true;
      }
    };
    h('surveys', 'surveys');
    h('responses', 'responses');
    h('states', 'estados');
    h('notes', 'notas');
    h('animales', 'animales');
    h('familias', 'familias');
    h('actividad', 'actividad');
    h('candidaturas', 'candidaturas');
    h('acogidas', 'acogidas');
    h('contratos', 'contratos');
    h('blacklist', 'blacklist');
    h('socios', 'socios');
    h('adopciones', 'adopciones');
    h('grupos', 'grupos');
    h('apadrinamientos', 'apadrinamientos');
    h('gastos', 'gastos');
    h('recordatorios', 'recordatorios');
    h('donaciones', 'donaciones');
    h('seguimientos', 'seguimientos');
    h('historialFasesAdopcion', 'historialFasesAdopcion');
    h('documentos', 'documentos');
    h('inventario', 'inventario');
    // Listas que loadLocal ya rescató de localStorage: se pueden pintar al
    // instante aunque aún no haya cache de API; la red las revalida detrás.
    ['blacklist', 'candidaturas', 'contratos', 'acogidas'].forEach(k => {
      if (!this._cachePermitido(k)) return;
      if (!this._cached[k] && Array.isArray(this[k]) && this[k].length) this._cached[k] = true;
    });
  },

  async loadEstados(force) {
    if (this._rolEsSinAcceso && this._rolEsSinAcceso()) return this.states || {};
    if (typeof this._puedeLeerEstadosNotas === 'function' && !this._puedeLeerEstadosNotas()) return this.states || {};
    if (this._loaded.estados && !force) return this.states;
    if (force && this._loaded.estados && this._frescaDeArranque('estados')) return this.states;
    if (this._loading.estados) {
      if (this._cached.estados && !force) return this.states;
      return this._loading.estados;
    }
    // La cache local vale aunque este vacia: una lista sin registros tambien
    // es un dato valido y no debe obligar a esperar ~2 s en cada visita.
    const hasCache = this._cached.estados === true && !!this.states;
    const load = (async () => this._aplicarEstados((await API.getEstados()).data))();
    this._loading.estados = load;
    const done = () => { if (this._loading.estados === load) this._loading.estados = null; };
    load.then(done, done);
    if (hasCache && !force) {
      this._bgRefresh(load, 'estados');
      return this.states;
    }
    return load;
  },

  async loadNotas(force) {
    if (this._rolEsSinAcceso && this._rolEsSinAcceso()) return this.notes || {};
    if (typeof this._puedeLeerEstadosNotas === 'function' && !this._puedeLeerEstadosNotas()) return this.notes || {};
    if (this._loaded.notas && !force) return this.notes;
    if (force && this._loaded.notas && this._frescaDeArranque('notas')) return this.notes;
    if (this._loading.notas) {
      if (this._cached.notas && !force) return this.notes;
      return this._loading.notas;
    }
    const hasCache = this._cached.notas === true && !!this.notes;
    const load = (async () => this._aplicarNotas((await API.getNotas()).data))();
    this._loading.notas = load;
    const done = () => { if (this._loading.notas === load) this._loading.notas = null; };
    load.then(done, done);
    if (hasCache && !force) {
      this._bgRefresh(load, 'notas');
      return this.notes;
    }
    return load;
  },

  // Encuestas + respuestas de todas en una sola ejecución de Apps Script. El
  // arranque pedía `surveys` y una `responses` por encuesta: hasta 4 llamadas
  // para unos contadores.
  _aplicarEstados(estados) {
    this.states = estados || {};
    this._cacheSet('estados', this.states);
    this._cached.estados = true;
    this._loaded.estados = true;
    this._scheduleTopbarAlerts();
    return this.states;
  },

  _aplicarNotas(notas) {
    this.notes = notas || {};
    this._cacheSet('notas', this.notes);
    this._cached.notas = true;
    this._loaded.notas = true;
    return this.notes;
  },

  // Marca del primer pintado: lo que trajo `inicio` no se repite en los
  // refrescos forzados mientras dure. La consumen dos cosas explícitas: el
  // refresco manual (`refreshData`) y salir del dashboard; no cada carga por
  // separado, porque el primer pintado fuerza varias veces.
  _frescaDeArranque(k) {
    const set = this._frescasDelArranque;
    return !!(set && set.has(k));
  },

  _consumirArranque() {
    this._frescasDelArranque = null;
  },

  async _loadEncuestasDatos(force) {
    if (typeof Auth !== 'undefined' && !Auth.currentUser) return false;
    if (typeof this._puedeLeerEncuestas === 'function' && !this._puedeLeerEncuestas()) return false;
    if (this._loaded.encuestasDatos && !force) return true;
    if (typeof API === 'undefined' || typeof API.getEncuestasDatos !== 'function' || !this._encuestasAgrupadasDisponibles()) return false;
    if (this._loading.encuestasDatos) return this._loading.encuestasDatos;
    const load = (async () => {
      try {
        if (!this._aplicarEncuestasDatos(await API.getEncuestasDatos())) throw new Error('respuesta incompleta');
        return true;
      } catch (err) {
        // Despliegue antiguo (sin `encuestas-datos`) o fallo puntual: no se
        // insiste en esta sesión y se sigue por el camino de siempre.
        this._encuestasMarcarFallback();
        return false;
      }
    })();
    this._loading.encuestasDatos = load;
    const done = () => { if (this._loading.encuestasDatos === load) this._loading.encuestasDatos = null; };
    load.then(done, done);
    return load;
  },

  _aplicarEncuestasDatos(res) {
    const surveys = res && Array.isArray(res.surveys) ? res.surveys : null;
    const responses = (res && res.responses) || null;
    if (!surveys || !responses) return false;
    this.surveys = surveys;
    this._cacheSet('surveys', this.surveys);
    this._cached.surveys = true;
    this._loaded.surveys = true;
    Object.keys(responses).forEach(sid => {
      this.responses[sid] = (responses[sid] || []).map(r => ({ ...r, _surveyId: sid }));
      this._loaded['responses_' + sid] = true;
    });
    this._cacheSet('responses', this.responses);
    this._cached.responses = true;
    this._loaded.encuestasDatos = true;
    this._scheduleTopbarAlerts();
    return true;
  },

  // Memoria de sesión: si el `.gs` desplegado aún no tiene el endpoint, la
  // llamada fallida no se repite en cada carga de esta pestaña.
  _encuestasAgrupadasDisponibles() {
    try { return sessionStorage.getItem('gn_encuestas_bundle') !== '0'; } catch { return true; }
  },

  _encuestasMarcarFallback() {
    try { sessionStorage.setItem('gn_encuestas_bundle', '0'); } catch {}
  },

  // Punto único de carga de encuestas: lote si el backend lo tiene, y si no
  // `surveys` + una `responses` por encuesta. Comparte la operación en curso
  // para que el arranque y el home no la pidan dos veces.
  _cargarEncuestas(force) {
    if (this._loading.encuestas) return this._loading.encuestas;
    if (force && this._loaded.encuestasDatos && this._frescaDeArranque('encuestas')) return Promise.resolve();
    const load = (async () => {
      if (await this._loadEncuestasDatos(force)) return;
      await this._loadSurveys(force);
      await Promise.all(this._surveyIds().map(sid => this._loadResponses(sid, force)));
    })();
    this._loading.encuestas = load;
    const done = () => { if (this._loading.encuestas === load) this._loading.encuestas = null; };
    load.then(done, done);
    return load;
  },

  async _loadSurveys(force) {
    if (this._loaded.surveys && !force) return this.surveys;
    if (typeof Auth !== 'undefined' && !Auth.currentUser) return Array.isArray(this.surveys) ? this.surveys : [];
    if (this._loading.surveys) {
      if (this._cached.surveys && Array.isArray(this.surveys) && !force) return this.surveys;
      return this._loading.surveys;
    }
    const hasCache = this._cached.surveys === true && Array.isArray(this.surveys);
    const load = (async () => {
      const res = await API.getSurveys();
      this.surveys = res.data || [];
      this._cacheSet('surveys', this.surveys);
      this._cached.surveys = true;
      this._loaded.surveys = true;
      this._scheduleTopbarAlerts();
      return this.surveys;
    })();
    this._loading.surveys = load;
    const done = () => { if (this._loading.surveys === load) this._loading.surveys = null; };
    load.then(done, done);
    if (hasCache && !force) {
      this._bgRefresh(load, 'surveys');
      return this.surveys;
    }
    return load;
  },

  async _loadResponses(surveyId, force) {
    const key = 'responses_' + surveyId;
    if (this._loaded[key] && !force) return this.responses[surveyId] || [];
    if (typeof Auth !== 'undefined' && !Auth.currentUser) return Array.isArray(this.responses[surveyId]) ? this.responses[surveyId] : [];
    if (this._loading[key]) {
      if (this._cached.responses && Array.isArray(this.responses[surveyId]) && !force) return this.responses[surveyId] || [];
      return this._loading[key];
    }
    const hasCache = this._cached.responses === true && Array.isArray(this.responses[surveyId]);
    const load = (async () => {
      const res = await API.getResponses(surveyId);
      this.responses[surveyId] = (res.data || []).map(r => ({ ...r, _surveyId: surveyId }));
      this._cacheSet('responses', this.responses);
      this._cached.responses = true;
      this._loaded[key] = true;
      this._scheduleTopbarAlerts();
      return this.responses[surveyId];
    })();
    this._loading[key] = load;
    const done = () => { if (this._loading[key] === load) this._loading[key] = null; };
    load.then(done, done);
    if (hasCache && !force) {
      this._bgRefresh(load, key);
      return this.responses[surveyId] || [];
    }
    return load;
  },

  // Los ids que solo existen en local porque su operacion sigue pendiente de
  // sincronizar. Sin esto, un registro borrado por otro usuario resucitaba en
  // cada carga al concatenar todo lo que no venia del servidor.
  _pendingKey(method) {
    const suffix = String(method || '').replace(/^(create|update|delete)/, '');
    const map = {
      Animal: 'animales', Familia: 'familias', Adopcion: 'adopciones', Candidatura: 'candidaturas',
      Acogida: 'acogidas', Contrato: 'contratos', Apadrinamiento: 'apadrinamientos', Gasto: 'gastos',
      Recordatorio: 'recordatorios', Donacion: 'donaciones', Seguimiento: 'seguimientos', Socio: 'socios',
      Blacklist: 'blacklist', Documento: 'documentos', Inventario: 'inventario', Grupo: 'grupos'
    };
    return map[suffix] || '';
  },

  _pendingLocalIds(key) {
    const uid = (typeof Auth !== 'undefined' && Auth.currentUser?.uid) || this._userUid || '';
    const ids = new Set();
    this._queueOps().forEach(op => {
      if (!op || !op.m || (op.uid && uid && op.uid !== uid)) return;
      if (this._pendingKey(op.m) !== key) return;
      const args = op.a || [];
      const id = /^create/.test(op.m) ? (args[0] && args[0].id) : args[0];
      if (id !== undefined && id !== null && id !== '') ids.add(String(id));
    });
    return ids;
  },

  // Ids de encuesta que existen siempre, aunque la hoja Surveys tarde en
  // responder. Asi las respuestas se piden en paralelo con _loadSurveys y no
  // en una segunda ronda secuencial (cada ronda a Apps Script cuesta ~1-2 s).
  _surveyIds() {
    const conocidas = ['pre-adopcion-perros', 'pre-adopcion-gatos', 'pre-acogida'];
    const ids = (this.surveys || []).map(s => s && s.id).filter(Boolean);
    return [...new Set([...ids, ...conocidas])];
  },

  _loadList(key, apiFn, force) {
    if (this._loaded[key] && !force) return this[key];
    if (typeof Auth !== 'undefined' && !Auth.currentUser) return Array.isArray(this[key]) ? this[key] : [];
    if (this._loading[key]) {
      if (this._cached[key] && Array.isArray(this[key]) && !force) return this[key];
      return this._loading[key];
    }
    const hasCache = this._cached[key] === true && Array.isArray(this[key]);
    const load = (async () => {
      const res = await apiFn();
      return this._aplicarLista(key, res.data || []);
    })();
    this._loading[key] = load;
    const done = () => { if (this._loading[key] === load) this._loading[key] = null; };
    load.then(done, done);
    if (hasCache && !force) {
      this._bgRefresh(load, key);
      return this[key];
    }
    return load;
  },

  // Vuelca una lista ya descargada (suelta o dentro de `listas`) conservando
  // los registros locales pendientes de sincronizar.
  _aplicarLista(key, remote) {
    const filas = Array.isArray(remote) ? remote : [];
    const ids = new Set(filas.map(r => String(r.id)));
    const pendingIds = this._pendingLocalIds(key);
    const localOnly = (this[key] || []).filter(l =>
      l && l.id !== undefined && l.id !== null && l.id !== '' &&
      !ids.has(String(l.id)) && pendingIds.has(String(l.id))
    );
    this[key] = filas.concat(localOnly);
    this._cacheSet(key, this[key]);
    this._cached[key] = true;
    const sinId = (this[key] || []).filter(r => !r || r.id === undefined || r.id === null || r.id === '');
    if (sinId.length) console.warn('Registros sin id en ' + key + ': ' + sinId.length + ' (no se pueden editar; revisa la cabecera id en la hoja)');
    this._loaded[key] = true;
    if (key === 'recordatorios') this._scheduleTopbarAlerts();
    return this[key];
  },

  _bgRefresh(promise, key) {
    promise.catch(err => console.warn('Refresh en segundo plano (' + key + '):', err));
  },

  async _loadListBestEffort(key, apiFn, force) {
    // Defensa final: ningún rol pide listas que no puede leer, venga la llamada
    // del dashboard, de una pantalla o de un refresco en segundo plano.
    if (typeof this._puedeCargarListaKey === 'function' && !this._puedeCargarListaKey(key)) {
      return Array.isArray(this[key]) ? this[key] : [];
    }
    try { await this._loadList(key, apiFn, force); } catch (err) { console.warn('Load local-only:', key, err); }
  },

  getEstado(id, surveyId) { return this.states[(surveyId || '') + '::' + id] || 'pendiente'; },

  estadoMap: {
    pendiente: { label: 'Pendiente', cls: '' },
    en_proceso: { label: 'En proceso', cls: 'en_proceso' },
    aprobada: { label: 'Aprobada', cls: 'aprobada' },
    finalizada: { label: 'Finalizada', cls: 'finalizada' },
    descartada: { label: 'Descartada', cls: 'descartada' }
  },

  _estadoLabel(e) { return (this.estadoMap[e] || { label: e }).label; },

  _estadoCls(e) { return (this.estadoMap[e] || { cls: '' }).cls || e; },

  _syncCard(surveyId, id) {
    const card = document.querySelector(`.response-card[data-card="${surveyId}::${id}"]`);
    if (!card) return;
    const badge = card.querySelector('.estado-badge');
    if (!badge) return;
    const e = this.getEstado(id, surveyId);
    badge.className = 'estado-badge ' + this._estadoCls(e);
    badge.textContent = this._estadoLabel(e);
  },

  // Devuelve true si el estado se guardo en el backend; false si fallo (en
  // ese caso se revierte el optimista). Los llamantes que pintan exito
  // (aprobarEncuesta, descartar2025...) deben comprobarlo.
  async setEstado(id, estado, surveyId) {
    const key = (surveyId || '') + '::' + id;
    const anterior = this.states[key];
    this.states[key] = estado;
    this._syncCard(surveyId, id);
    // El cambio se pinta al instante (optimista). La tarjeta queda marcada
    // mientras el backend confirma: asi se ve que esta guardando sin tapar
    // toda la pantalla con el overlay de carga.
    const card = (typeof document !== 'undefined')
      ? document.querySelector('.response-card[data-card="' + key + '"]')
      : null;
    if (card) card.classList.add('is-pending');
    try {
      await API.setEstado(id, surveyId || '', estado);
      return true;
    } catch (err) {
      console.error('Error setEstado:', err);
      this.states[key] = anterior;
      this._syncCard(surveyId, id);
      this._snackErr(err, 'No se pudo guardar el estado');
      return false;
    } finally {
      if (card) card.classList.remove('is-pending');
      // El badge de la campana excluye las descartadas: se recalcula tanto si
      // el estado se guardó como si hubo que revertirlo.
      this._scheduleTopbarAlerts();
    }
  },

  // Pone un boton en estado de carga y devuelve la funcion que lo restaura.
  _btnBusy(btn, label) {
    if (!btn || btn.dataset.busy === '1') return () => {};
    const prev = btn.innerHTML;
    btn.dataset.busy = '1';
    btn.disabled = true;
    btn.classList.add('is-loading');
    btn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span><span>' + this._esc(label || 'Guardando...') + '</span>';
    return () => {
      if (!btn.isConnected) return;
      btn.disabled = false;
      btn.classList.remove('is-loading');
      btn.innerHTML = prev;
      delete btn.dataset.busy;
    };
  },

  // Cambia el estado de una solicitud desde un boton: feedback inmediato en el
  // propio boton y repintado de la ficha solo si sigue abierta.
  async cambiarEstado(btn, id, estado, surveyId) {
    const fin = this._btnBusy(btn, 'Guardando...');
    const enFicha = !!(btn && btn.closest('.page-detail-container'));
    try {
      this.showLoading();
      const ok = await this.setEstado(id, estado, surveyId);
      this.hideLoading();
      if (ok) {
        if (enFicha) this.viewDetail(surveyId, id);
        this.showSnackbar('Estado actualizado: ' + this._estadoLabel(estado), 'success');
      }
      return ok;
    } finally {
      fin();
      this.hideLoading();
    }
  },

  // Pasar a En proceso pidiendo fecha y nota en el momento, en vez de cambiar
  // el estado y luego recorrer la ficha hasta el panel de notas.
  showEnProcesoForm(surveyId, responseId) {
    const r = (this.responses[surveyId] || []).find(x => x.id === responseId);
    if (!r) { this.showSnackbar('Solicitud no encontrada', 'warning'); return; }
    const estado = this.getEstado(responseId, surveyId);
    if (estado === 'en_proceso') return;
    const nombre = ((r.nombre || '') + ' ' + (r.apellidos || '')).trim();
    this.showFormModal('Poner en proceso' + (nombre ? ' · ' + nombre : ''), `
      <form data-submit="guardarEnProceso" data-sarg0="${this._esc(surveyId)}" data-sarg1="${this._esc(responseId)}">
        <div class="form-group"><label>Estado</label>
          <div class="estado-cambio"><span class="estado-badge ${this._estadoCls(estado)}">${this._estadoLabel(estado)}</span><span class="estado-cambio-flecha" aria-hidden="true">${Icons.arrowRight}</span><span class="estado-badge en_proceso">En proceso</span></div>
        </div>
        <div class="form-group"><label for="ep-fecha">Fecha de la nota *</label><input type="date" id="ep-fecha" value="${this._hoyInput()}" required></div>
        <div class="form-group"><label for="ep-nota">Nota</label><textarea id="ep-nota" rows="4" placeholder="Llamada hecha, visita acordada, documentación recibida..."></textarea><div style="font-size:var(--text-xs);color:var(--gray-500);margin-top:4px">Opcional. Se guarda con tu usuario y la fecha indicada; después la ficha queda lista para aprobar.</div></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar y poner en proceso</button></div>
      </form>`);
  },

  async guardarEnProceso(e, surveyId, responseId) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const fecha = (document.getElementById('ep-fecha')?.value || '').trim() || this._hoyInput();
    const nota = (document.getElementById('ep-nota')?.value || '').trim();
    const ok = await this.setEstado(responseId, 'en_proceso', surveyId);
    if (!ok) { finGuardar(); return; }
    // La nota va después del estado: si falla, el cambio ya está hecho y el
    // aviso de error lo muestra _notasPersistir.
    const notaOk = nota ? await this.agregarNota(surveyId, responseId, nota, fecha) : false;
    finGuardar();
    this.closeFormModal();
    this.viewDetail(surveyId, responseId);
    this.showSnackbar(nota && notaOk ? 'Solicitud en proceso, con nota' : 'Solicitud en proceso', 'success');
  },

  // ==================== CANDIDATURAS / FLUJO COMPLETO ====================

  _candidaturasDe(surveyId, id) {
    const key = surveyId + '::' + id;
    return (this.candidaturas || []).filter(c => c.solicitud_id === key && this.getEstado(id, surveyId) === 'aprobada');
  },

  _crearCandidatura(surveyId, id, tipo) {
    const r = (this.responses[surveyId] || []).find(x => x.id === id);
    const cand = {
      id: 'cand_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      solicitud_id: surveyId + '::' + id,
      survey_id: surveyId,
      response_id: id,
      tipo: tipo,
      nombre: (r?.nombre || '') + (r?.apellidos ? ' ' + r.apellidos : ''),
      email: r?.email || '',
      animal_id: null,
      familia_id: null,
      estado: 'en_lista',
      fecha: new Date().toISOString()
    };
    this.candidaturas.push(cand);
    this.saveLocal();
    this._apiCreateRow(() => API.createCandidatura(cand), { m: 'createCandidatura', a: [cand] });
    return cand;
  },

  async aprobarEncuesta(surveyId, id) {
    const tipo = surveyId === 'pre-acogida' ? 'acogida' : 'adopcion';
    const ok = await this.setEstado(id, 'aprobada', surveyId);
    if (!ok) { this.viewDetail(surveyId, id); return; }
    if (!this._candidaturasDe(surveyId, id).length) this._crearCandidatura(surveyId, id, tipo);
    if (surveyId === 'pre-acogida') await this._autoFamiliaDeEncuesta(surveyId, id);
    this.viewDetail(surveyId, id);
    this.showSnackbar('Solicitud aprobada. Candidatura en espera.', 'success');
  },

  async _autoFamiliaDeEncuesta(surveyId, id, opts) {
    if (!this._loaded.familias) await this._loadList('familias', () => API.getFamilias());
    const r = (this.responses[surveyId] || []).find(x => x.id === id);
    if (!r) return null;
    const email = (r.email || '').toLowerCase().trim();
    const nombre = ((r.nombre || '') + ' ' + (r.apellidos || '')).trim();
    const exists = this.familias.find(f => (f.email || '').toLowerCase().trim() && f.email.toLowerCase().trim() === email) || this.familias.find(f => (f.nombre || '').toLowerCase().trim() === nombre.toLowerCase().trim());
    if (exists) return exists;
    const data = {
      // Id generado aquí: el alta es idempotente en el backend (upsert por id).
      id: 'fam_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      nombre: nombre || (r.nombre || 'Persona'),
      email: r.email || '',
      telefono: r.telefono || '',
      ubicacion: r.ciudad || r.domicilio || '',
      especialidad: '',
      max_capacity: Math.max(1, parseInt(opts && opts.minCapacity, 10) || 1),
      notas: 'Auto-registrada desde encuesta pre-acogida ' + r.id,
      capacidad: 'Libre',
      animales_actuales: 0,
      origen: 'encuesta'
    };
    try {
      const res = await API.createFamilia(data);
      if (res && res.data) this.familias.push(res.data);
      return res && res.data;
    } catch (err) {
      const fallback = { ...data, fecha_registro: new Date().toISOString().slice(0, 10) };
      this.familias.push(fallback);
      this.showSnackbar('Familia registrada localmente (backend sin hoja)', 'warning');
      return fallback;
    }
  },

  _blacklistMatch(r) {
    if (!r) return null;
    const n = (r.nombre || '').toLowerCase().trim();
    const e = (r.email || '').toLowerCase().trim();
    return (this.blacklist || []).find(bl => {
      if (!bl) return false;
      const blN = (bl.nombre || '').toLowerCase().trim();
      const blA = (bl.apellidos || '').toLowerCase().trim();
      const blE = (bl.email || '').toLowerCase().trim();
      return (n && (n === blN || n === blA || n === (blN + ' ' + blA).trim())) || (e && blE && e === blE);
    }) || null;
  },

  checkBlacklist(nombre, email) {
    return !!this._blacklistMatch({ nombre, email });
  },

  _esc(str) {
    if (typeof Utils !== 'undefined' && Utils.esc) return Utils.esc(str);
    if (str == null) return '';
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  },

  // Bloquea el scroll del body mientras hay modales abiertos (contador para
  // apilar). Sin esto, en movil se puede hacer scroll del fondo tras el modal.
  _modalScrollLock(open) {
    this._modalLocks = Math.max(0, (this._modalLocks || 0) + (open ? 1 : -1));
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('modal-open', this._modalLocks > 0);
    }
  },

  // Pila LIFO de modales abiertos: Escape cierra siempre el más reciente.
  _modalStackInit() { if (!Array.isArray(this._modalStack)) this._modalStack = []; },
  _modalFocusInit() { if (!this._modalFocusReturn || typeof this._modalFocusReturn !== 'object') this._modalFocusReturn = {}; },
  _modalCaptureFocus(id) {
    this._modalFocusInit();
    if (this._modalFocusReturn[id]) return;
    const ae = typeof document !== 'undefined' ? document.activeElement : null;
    if (ae && ae !== document.body) this._modalFocusReturn[id] = ae;
  },
  _modalRestoreFocus(id) {
    this._modalFocusInit();
    const el = this._modalFocusReturn[id];
    delete this._modalFocusReturn[id];
    if (el && typeof el.focus === 'function' && (typeof document === 'undefined' || document.contains(el))) {
      try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
    }
  },
  _modalPush(id) {
    this._modalStackInit();
    this._modalStack = this._modalStack.filter(x => x !== id);
    this._modalStack.push(id);
  },
  _modalRemove(id) {
    this._modalStackInit();
    this._modalStack = this._modalStack.filter(x => x !== id);
  },
  _modalCloseTop() {
    this._modalStackInit();
    const top = this._modalStack[this._modalStack.length - 1];
    if (!top) return false;
    const map = {
      'confirm-modal': () => this.cancelConfirm(false),
      'contrato-modal': () => this.closeContratoForm(),
      'form-modal': () => this.closeFormModal(),
      'info-modal': () => this.closeInfoModal(),
      'profile-modal': () => this.closeProfile(),
      'tutorial-modal': () => this.closeTutorial(),
      'carnet-modal': () => this.closeCarnetModal(),
      'qr-modal': () => this.cerrarLectorQR(),
    };
    const fn = map[top];
    if (fn) { fn(); return true; }
    this._modalRemove(top);
    return false;
  },

  _initActionDelegation() {
    if (this._actionDelegationInit) return;
    this._actionDelegationInit = true;
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      if (!action || typeof this[action] !== 'function') return;
      e.preventDefault();
      const d = el.dataset || {};
      try {
        if (d.stopPropagation === '1') e.stopPropagation();
        if (d.closeInfo === '1') this.closeInfoModal();
        if (d.pass === 'el') {
          if (d.args) { this[action].apply(this, [el, ...JSON.parse(d.args)]); }
          else { const args=[]; for(let i=0;i<6;i++){const k='arg'+i; if(d[k]===undefined) break; args.push(d[k]);} this[action].apply(this,[el,...args]); }
        } else if (d.args) {
          this[action].apply(this, JSON.parse(d.args));
        } else if (d.arg0 !== undefined) {
          const args=[]; for(let i=0;i<6;i++){const k='arg'+i; if(d[k]===undefined) break; let v=d[k]; if(v==='true') v=true; else if(v==='false') v=false; args.push(v);} this[action].apply(this,args);
        } else {
          this[action].call(this);
        }
      } catch (err) {
        console.error('Acción delegada fallida:', action, err);
        this._snackErr(err, 'No se pudo completar la acción');
      }
    });
    // Cerrar el panel de alertas al pulsar fuera de la campana.
    document.addEventListener('click', (e) => {
      const wrap = document.getElementById('notif-wrap');
      const panel = document.getElementById('notif-panel');
      if (!wrap || !panel || panel.hidden) return;
      if (!wrap.contains(e.target)) this.closeNotifPanel();
    });
    // El menú de acciones se cierra al elegir una opción o al pulsar fuera.
    document.addEventListener('click', (e) => {
      const wrap = document.getElementById('topbar-menu-wrap');
      const panel = document.getElementById('topbar-menu');
      if (!wrap || !panel || panel.hidden) return;
      if (!wrap.contains(e.target) || e.target.closest('.topbar-menu-item')) this.closeTopbarMenu();
    });
    // Puntos del gráfico: la CSP bloquea onmouseenter/onfocus inline, así que el
    // tooltip se engancha por delegación (ratón y teclado).
    const puntoDe = e => e.target && e.target.closest ? e.target.closest('.dash-chart-dot, .dash-multichart-dot') : null;
    document.addEventListener('mouseover', e => { const d = puntoDe(e); if (d) this._chartTip(d); });
    document.addEventListener('mouseout', e => { if (puntoDe(e)) this._chartTipHide(); });
    document.addEventListener('focusin', e => { const d = puntoDe(e); if (d) this._chartTip(d); });
    document.addEventListener('focusout', e => { if (puntoDe(e)) this._chartTipHide(); });
    // Reintento de imagen de Drive con la variante normal (antes `onerror` inline,
    // bloqueado por la CSP). El evento `error` no burbujea: se captura.
    document.addEventListener('error', e => {
      const img = e.target;
      if (!img || img.tagName !== 'IMG' || !img.dataset || !img.dataset.fallback) return;
      const alternativa = img.dataset.fallback;
      delete img.dataset.fallback;
      img.src = alternativa;
    }, true);

    document.addEventListener('submit', (e) => {
      const form = e.target.closest('form[data-submit]');
      if (!form) return;
      const action = form.dataset.submit;
      if (!action || typeof this[action] !== 'function') return;
      e.preventDefault();
      const d = form.dataset || {};
      try {
        this._syncHtmlEditors(form);
        const args = [e];
        for (let i = 0; i < 8; i++) {
          const k = 'sarg' + i;
          if (d[k] === undefined) break;
          let v = d[k];
          if (v === 'true') v = true; else if (v === 'false') v = false;
          args.push(v);
        }
        this[action].apply(this, args);
      } catch (err) {
        console.error('Submit delegado fallido:', action, err);
        this._snackErr(err, 'No se pudo completar la acción');
      }
    });
    document.addEventListener('change', (e) => {
      const el = e.target.closest('[data-change]');
      if (!el) return;
      const action = el.dataset.change;
      if (!action || typeof this[action] !== 'function') return;
      const d = el.dataset || {};
      try {
        if (d.cpass === 'el') {
          if (d.carg0 !== undefined) {
            const args=[el]; for(let i=0;i<6;i++){const k='carg'+i; if(d[k]===undefined) break; let v=d[k]; if(v==='true') v=true; else if(v==='false') v=false; args.push(v);} this[action].apply(this,args);
          } else this[action].call(this, el);
        } else if (d.cpass === 'value') {
          if (d.carg0 !== undefined) {
            const args=[el.value]; for(let i=0;i<6;i++){const k='carg'+i; if(d[k]===undefined) break; let v=d[k]; if(v==='true') v=true; else if(v==='false') v=false; args.push(v);} this[action].apply(this,args);
          } else this[action].call(this, el.value);
        } else if (d.cpass === 'checked') {
          this[action].call(this, el.checked);
        } else if (d.carg0 !== undefined) {
          const args=[]; for(let i=0;i<6;i++){const k='carg'+i; if(d[k]===undefined) break; let v=d[k]; if(v==='true') v=true; else if(v==='false') v=false; args.push(v);} this[action].apply(this,args);
        } else this[action].call(this, el);
      } catch (err) {
        console.error('Change delegado fallido:', action, err);
      }
    });
    document.addEventListener('input', (e) => {
      const el = e.target.closest('[data-input]');
      if (!el) return;
      const action = el.dataset.input;
      if (!action || typeof this[action] !== 'function') return;
      try { this[action].call(this, el); } catch (err) { console.error('Input delegado fallido:', action, err); }
    });
    document.addEventListener('focusin', (e) => {
      const el = e.target.closest('[data-focus]');
      if (!el) return;
      const action = el.dataset.focus;
      if (!action || typeof this[action] !== 'function') return;
      try { this[action].call(this, el); } catch (err) { console.error('Focus delegado fallido:', action, err); }
    });
    // El pegado en el editor visual se limpia: conserva negritas, listas y
    // enlaces, pero no estilos de Word ni etiquetas peligrosas.
    document.addEventListener('paste', (e) => {
      const surface = e.target && e.target.closest ? e.target.closest('.html-editor-surface') : null;
      if (!surface || !e.clipboardData) return;
      e.preventDefault();
      const html = e.clipboardData.getData('text/html');
      const texto = e.clipboardData.getData('text/plain');
      const limpio = html ? this._sanitizePastedHtml(html) : '';
      if (limpio) document.execCommand('insertHTML', false, limpio);
      else if (texto) document.execCommand('insertText', false, texto);
      this.htmlEditorInput(surface);
    });
    // El rango dentro del editor se recuerda: al tocar la barra o el selector
    // de formato el foco sale del contenteditable y el rango se perdería.
    document.addEventListener('selectionchange', () => {
      const sel = document.getSelection();
      if (!sel || !sel.rangeCount) return;
      const nodo = sel.anchorNode;
      const host = nodo && (nodo.nodeType === 1 ? nodo : nodo.parentElement);
      const surface = host && host.closest ? host.closest('.html-editor-surface') : null;
      if (surface) this._recordarSeleccion(surface);
    });

    // En ratón se evita que el botón robe el foco; en táctil no se puede (anularía
    // el tap), así que se guarda el rango antes de que el foco salga del editor.
    document.addEventListener('pointerdown', (e) => {
      const dentro = e.target && e.target.closest ? e.target.closest('.html-editor-surface') : null;
      if (dentro) this._htmlCursorUsuario = true;
      const btn = e.target && e.target.closest ? e.target.closest('.html-editor-btn, .html-editor-select') : null;
      if (!btn) return;
      const editor = btn.closest('[data-html-editor]');
      const surface = editor && editor.querySelector('.html-editor-surface');
      if (surface) this._recordarSeleccion(surface);
      if (e.pointerType === 'mouse') e.preventDefault();
    });
    document.addEventListener('keydown', (e) => {
      if (e.target && e.target.closest && e.target.closest('.html-editor-surface')) this._htmlCursorUsuario = true;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const el = e.target.closest('[data-action]');
      if (!el) return;
      // Evitar interferir con controles nativos interactivos
      const tag = (el.tagName || '').toLowerCase();
      if (tag === 'button' || tag === 'a' || tag === 'input' || tag === 'select' || tag === 'textarea') return;
      if (!el.hasAttribute('tabindex')) return;
      e.preventDefault();
      el.click();
    });
  },

  resetPrioridadFilter() {
    this._currentPrioridadFilter = 'all';
    this.renderAnimales(document.getElementById('page-animales'));
  },

  goHash(hash) {
    if (hash) location.hash = hash;
  },

  goAnimalesEnAcogida() {
    this._currentAnimalFilter = 'en_acogida';
    location.hash = 'animales';
  },

  clearBlacklistForm() {
    const c = document.getElementById('blacklist-form-container');
    if (c) c.innerHTML = '';
  },

  onAnimalEstadoFilterChange(el) { this._currentAnimalFilter = el.value; this.renderAnimales(document.getElementById('page-animales')); },
  onAnimalEspecieFilterChange(el) { this._currentEspecieFilter = el.value; this.renderAnimales(document.getElementById('page-animales')); },
  onAnimalPrioridadFilterChange(el) { this._currentPrioridadFilter = el.value; this.renderAnimales(document.getElementById('page-animales')); },
  onAnimalProcedenciaFilterChange(el) { this._currentProcedenciaFilter = el.value; this.renderAnimales(document.getElementById('page-animales')); },
  onFosterFilterChange(el) { this._currentFosterFilter = el.value; this.renderAcogidas(document.getElementById('page-acogidas-familias')); },
  onAcogidaFilterChange(el) { this._currentAcogidaFilter = el.value; this.renderAcogidasActivas(document.getElementById('page-acogidas-activas')); },
  onSocioTipoFilterChange(el) { this._currentSocioTipoFilter = el.value; this.renderSocios(document.getElementById('page-socios')); },
  onActividadFilterChange(el) { this.filterActividad(el.closest('.page')); },
  onMemoriaAnioChange() { this._pintarMemoria(); },
  onEncuestaSearchInput(el) {
    const surveyId = el.dataset.survey || (el.closest('[data-survey]') && el.closest('[data-survey]').dataset.survey) || '';
    this._debounceFilter(el, () => this.filterEncuesta(el.closest('.page'), surveyId));
  },
  onEncuestaFilterChange(el) {
    const surveyId = el.dataset.survey || (el.closest('[data-survey]') && el.closest('[data-survey]').dataset.survey) || '';
    this.filterEncuesta(el.closest('.page'), surveyId);
  },
  onAnimalesSearchInput(el) { this._debounceFilter(el, () => this.filterAnimales(el)); },
  onSociosSearchInput(el) { this._debounceFilter(el, () => this.filterSocios(el)); },
  onBlacklistSearchInput(el) { this._debounceFilter(el, () => this.filterBlacklist(el)); },
  onActividadSearchInput(el) { this._debounceFilter(el, () => this.filterActividad(el.closest('.page'))); },

  showTutorialFromProfile() {
    this.closeProfile();
    this.showTutorial();
  },

  doLogout() {
    if (typeof Auth !== 'undefined' && Auth.logout) Auth.logout();
  },

  openAnimalFichaFromInfo(id) {
    this.closeInfoModal();
    this.openAnimalFicha(id);
  },

  showGrupoFormFromInfo(gid) {
    this.closeInfoModal();
    this.showGrupoForm(gid);
  },

  closeCarnetModal() {
    if (typeof CarnetGenerator !== 'undefined' && CarnetGenerator.closeCarnetModal) {
      return CarnetGenerator.closeCarnetModal();
    }
  },

  downloadCarnetById(id, perfil) {
    if (typeof CarnetGenerator !== 'undefined' && CarnetGenerator.downloadCarnetById) {
      return CarnetGenerator.downloadCarnetById(id, perfil);
    }
  },

  _confirm(msg, title, okLabel) {
    return new Promise(resolve => {
      const modal = document.getElementById('confirm-modal');
      if (!modal) { resolve(window.confirm(msg)); return; }
      const titleEl = document.getElementById('confirm-title');
      const msgEl = document.getElementById('confirm-message');
      const ok = document.getElementById('confirm-ok');
      const cancel = document.getElementById('confirm-cancel');
      if (titleEl) titleEl.textContent = title || 'Confirmar';
      if (msgEl) msgEl.textContent = msg;
      modal._resolve = resolve;
      if (ok) { ok.textContent = okLabel || 'Confirmar'; ok.onclick = () => this._closeConfirm(true); }
      if (cancel) cancel.onclick = () => this._closeConfirm(false);
      modal.onclick = (e) => { if (e.target === modal) this._closeConfirm(false); };
      if (modal.style.display !== 'flex') this._modalCaptureFocus('confirm-modal');
      if (modal.style.display !== 'flex') this._modalScrollLock(true);
      modal.style.display = 'flex';
      this._modalPush('confirm-modal');
      this._focusModal(modal);
    });
  },

  _closeConfirm(val) {
    const modal = document.getElementById('confirm-modal');
    if (!modal || modal.style.display === 'none') return;
    modal.style.display = 'none';
    this._modalScrollLock(false);
    this._modalRemove('confirm-modal');
    this._modalRestoreFocus('confirm-modal');
    const r = modal._resolve; modal._resolve = null;
    const ok = document.getElementById('confirm-ok');
    const cancel = document.getElementById('confirm-cancel');
    if (ok) ok.onclick = null;
    if (cancel) cancel.onclick = null;
    modal.onclick = null;
    if (r) r(val === true);
  },

  cancelConfirm(val) { this._closeConfirm(val === true); },

  _focusModal(modal) {
    if (!modal) return;
    const btn = modal.querySelector('.modal-box button:not([disabled])');
    if (!btn) return;
    try { btn.focus({ preventScroll: true }); } catch (err) { try { btn.focus(); } catch (e2) {} }
  },

  // Reglas de transicion ficha <-> formulario (puras, testeable).
  // 'from-list'   : se abre desde el listado (se oculta la lista).
  // 'from-detail' : se abre desde la ficha (la ficha se sustituye por el form).
  _renderFormMode(listHidden, detailActive) {
    if (!listHidden) return 'from-list';
    return detailActive ? 'from-detail' : 'none';
  },

  // Que hace Cancelar/Guardar tras un form (pura, testeable):
  // 'restore'       -> volver a la ficha anterior (form abierto desde la ficha)
  // 'clear-detail'  -> cerrar la ficha y volver al listado (form abierto desde la lista)
  // 'remove-form'   -> quitar el form sin tocar el resto
  // 'clear-container' -> limpiar el contenedor de forms suelto
  _formCancelAction(opts) {
    const o = opts || {};
    if (!o.active) return 'clear-container';
    if (o.hasPrev) return 'restore';
    if (o.hasForm && o.listHidden) return 'clear-detail';
    if (o.hasForm) return 'remove-form';
    return 'clear-container';
  },

  cancelForm(pageId) {
    const page = document.getElementById('page-' + pageId);
    if (!page) return;
    const listContainer = page.querySelector('.page-list-container');
    const detailContainer = page.querySelector('.page-detail-container');
    const active = !!(detailContainer && detailContainer.classList.contains('active'));
    const listHidden = !!listContainer && listContainer.classList.contains('hidden');
    const formCard = detailContainer ? detailContainer.querySelector('.form-card') : null;
    const action = this._formCancelAction({
      active,
      hasPrev: !!(detailContainer && detailContainer._prevHTML),
      hasForm: !!formCard,
      listHidden
    });
    // El form se abrio desde la ficha: se restaura la ficha anterior
    // (el form la habia sustituido; antes convivia con ella).
    if (action === 'restore') {
      const prev = detailContainer._prevHTML;
      detailContainer._prevHTML = null;
      detailContainer.classList.add('active');
      if (listContainer) listContainer.classList.add('hidden');
      detailContainer.innerHTML = prev;
      this.injectIcons();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (action === 'clear-detail' && listContainer) {
      detailContainer.classList.remove('active');
      detailContainer.innerHTML = '';
      detailContainer._prevHTML = null;
      listContainer.classList.remove('hidden');
      // Voluntariado muta la ficha en memoria (aprobar, confirmar, baja): al
      // volver hay que repintar la lista para que el estado y los contadores
      // no se queden con el valor anterior. Usa la lista cacheada, sin red.
      return;
    }
    if (action === 'remove-form' && formCard) formCard.remove();
    const fc = page.querySelector('[id$="-form-container"]');
    if (fc) fc.innerHTML = '';
  },

  _renderForm(pageId, html) {
    const page = document.getElementById('page-' + pageId);
    if (!page) return;
    // Higiene central (todas las entidades CRUD): nunca puede haber dos
    // forms visibles a la vez. Purga restos de forms/containers previos.
    page.querySelectorAll('.form-card').forEach(f => f.remove());
    page.querySelectorAll('[id$="-form-container"]').forEach(fc => { fc.innerHTML = ''; });
    const listContainer = page.querySelector('.page-list-container');
    const detailContainer = page.querySelector('.page-detail-container');
    const mode = this._renderFormMode(
      // Sin listado (imposible) se comporta como si estuviera oculto.
      !listContainer || listContainer.classList.contains('hidden'),
      !!(detailContainer && detailContainer.classList.contains('active'))
    );
    if (mode === 'from-list' && listContainer) {
      listContainer.classList.add('hidden');
      if (detailContainer) {
        detailContainer.classList.add('active');
        detailContainer._prevHTML = null;
        detailContainer.innerHTML = `<div class="detail-actions"><button type="button" class="btn btn-outline-green btn-sm" data-action="cancelForm" data-arg0="${pageId}">${Icons.arrowLeft} Volver</button></div>${html}`;
        detailContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    if (mode === 'from-detail') {
      // Editar desde la ficha: se muestra SOLO el formulario. La ficha se
      // guarda para restaurarla en cancelForm (antes seguia por debajo).
      if (!detailContainer._prevHTML) detailContainer._prevHTML = detailContainer.innerHTML;
      const titleEl = detailContainer.querySelector('.detail-actions span');
      const title = titleEl ? titleEl.innerHTML : '';
      detailContainer.innerHTML = `<div class="detail-actions"><button type="button" class="btn btn-outline-green btn-sm" data-action="cancelForm" data-arg0="${pageId}">${Icons.arrowLeft} Volver</button><span class="detail-toolbar-title">${title}</span></div>${html}`;
      const formCard = detailContainer.querySelector('.form-card');
      if (formCard) formCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else detailContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
      this.injectIcons();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  },

  // Secciones plegables en fichas (desglose progresivo): abiertas por
  // defecto solo las marcadas; el resto colapsan. Estado en memoria.
  _collapsibleSection(id, titleHtml, bodyHtml, defOpen) {
    if (!this._openSections) this._openSections = new Set(['info', 'galeria']);
    const open = !!defOpen || this._openSections.has(id);
    return `<div class="detail-section collapsible${open ? ' open' : ''}" data-sec="${id}">
      <button type="button" class="detail-section-head" data-action="_toggleSection" data-pass="el" data-arg0="${id}">
        <span class="detail-section-title" style="margin:0">${titleHtml}</span>
        <span class="section-chevron">${Icons.chevronDown}</span>
      </button>
      <div class="detail-section-body"${open ? '' : ' style="display:none"'}>${bodyHtml}</div>
    </div>`;
  },

  _toggleSection(btn, id) {
    if (!this._openSections) this._openSections = new Set(['info']);
    const sec = btn.closest('.detail-section');
    const open = sec ? !sec.classList.contains('open') : true;
    if (open) this._openSections.add(id); else this._openSections.delete(id);
    if (!sec) return;
    sec.classList.toggle('open', open);
    const body = sec.querySelector('.detail-section-body');
    if (body) body.style.display = open ? '' : 'none';
  },

  // ==================== GALERIA DE FOTOS/VIDEOS (animal) ====================
  // Usa la hoja "Documentos" con tipo 'galeria-foto' / 'galeria-video'.
  // Límite de 10 archivos por animal.

  _galeriaFotos(animalId) {
    return (this.documentos || []).filter(d =>
      String(d.animal_id) === String(animalId) &&
      (d.tipo === 'galeria-foto' || d.tipo === 'galeria-video')
    ).sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0) || String(a.fecha || '').localeCompare(String(b.fecha || '')));
  },

  _galeriaIndex(animalId) {
    if (!this._galeriaState) this._galeriaState = {};
    if (this._galeriaState[animalId] === undefined) this._galeriaState[animalId] = 0;
    return this._galeriaState[animalId];
  },

  _galeriaSetIndex(animalId, idx) {
    if (!this._galeriaState) this._galeriaState = {};
    this._galeriaState[animalId] = idx;
  },

  // La galería es una sección propia y visible de la ficha (antes vivía dentro
  // del desplegable de actividad y no se veía). `data-sec` lo usa
  // `_galeriaRepintar` para refrescar el contador; `data-animal` es el
  // contenedor que se repinta al subir o borrar un archivo.
  _galeriaSeccionHtml(animalId) {
    return `<div class="detail-section" data-sec="galeria">
      <div class="detail-section-title">${Icons.fileText} Galería (${this._galeriaFotos(animalId).length}/10)</div>
      <div data-animal="${this._esc(animalId)}">${this._galeriaHtml(animalId)}</div>
    </div>`;
  },

  _galeriaHtml(animalId) {
    const fotos = this._galeriaFotos(animalId);
    const idx = Math.min(this._galeriaIndex(animalId), Math.max(0, fotos.length - 1));
    this._galeriaSetIndex(animalId, Math.max(0, idx));
    const total = fotos.length;

    if (!total) {
      return `<div class="galeria-vacio">
        <div class="empty-state-icon">${Icons.fileText}</div>
        <h4>Sin fotos ni videos</h4>
        <p>Añade hasta 10 fotos o videos a la galería de este animal.</p>
        <div class="galeria-progress" style="display:none">
          <div class="progress-text">Subiendo 0 de 0...</div>
          <div class="progress-bar-track"><div class="progress-bar" style="width:0%"></div></div>
        </div>
        <div class="galeria-actions" style="margin-top:12px">
          <button type="button" class="btn btn-primary btn-sm" data-action="_galeriaSubir" data-arg0="${this._esc(animalId)}" data-arg1="foto">+ Foto</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="_galeriaSubir" data-arg0="${this._esc(animalId)}" data-arg1="video">+ Video</button>
        </div>
      </div>`;
    }

    const dots = fotos.map((_, i) =>
      `<button type="button" class="galeria-dot ${i === idx ? 'galeria-dot--active' : ''}" data-action="_galeriaIr" data-arg0="${this._esc(animalId)}" data-arg1="${i}" aria-label="Ir a ${i + 1}"></button>`
    ).join('');

    const slides = fotos.map((f, i) => {
      const isVideo = f.tipo === 'galeria-video';
      const guardada = f.url || f.webViewLink || f.webContentLink || '';
      // El enlace del visor de Drive no carga en un <img>: se normaliza a
      // thumbnail (también las filas antiguas ya guardadas). El vídeo conserva
      // su enlace de vista, que es lo que entiende el reproductor.
      const url = isVideo
        ? guardada
        : (guardada ? this._mediaDriveSrc(guardada, 'w1600') : this._driveThumb(f.file_id, 'w1600'));
      const media = isVideo
        ? `<video controls preload="metadata" style="max-width:100%;max-height:100%"><source src="${this._esc(url)}">Tu navegador no soporta video.</video>`
        // Sin `loading="lazy"`: dentro del carrusel (pista con overflow y
        // transform) el navegador no llega a pedir las imágenes y las
        // diapositivas salían en blanco. Son como mucho 10 por animal.
        : `<img src="${this._esc(url)}" alt="Archivo ${i + 1} de la galería" style="max-width:100%;max-height:100%;object-fit:contain" decoding="async">`;
      return `<div class="galeria-slide">${media}</div>`;
    }).join('');

    return `
      <div class="galeria-carrusel" data-animal="${this._esc(animalId)}" tabindex="0" role="region" aria-label="Galería de fotos y videos" style="outline:none">
        <div class="galeria-counter">${idx + 1} de ${total}</div>
        <div class="galeria-track" style="transform: translateX(-${idx * 100}%)">
          ${slides}
        </div>
        ${total > 1 ? `
          <button type="button" class="galeria-btn galeria-btn--prev" data-action="_galeriaPrev" data-arg0="${this._esc(animalId)}" aria-label="Anterior">&#10094;</button>
          <button type="button" class="galeria-btn galeria-btn--next" data-action="_galeriaNext" data-arg0="${this._esc(animalId)}" aria-label="Siguiente">&#10095;</button>
        ` : ''}
        <div class="galeria-dots">${dots}</div>
      </div>
      <div class="galeria-progress" style="display:none">
        <div class="progress-text">Subiendo 0 de 0...</div>
        <div class="progress-bar-track"><div class="progress-bar" style="width:0%"></div></div>
      </div>
      <div class="galeria-actions">
        ${total < 10 ? `
          <button type="button" class="btn btn-primary btn-sm" data-action="_galeriaSubir" data-arg0="${this._esc(animalId)}" data-arg1="foto">+ Foto</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="_galeriaSubir" data-arg0="${this._esc(animalId)}" data-arg1="video">+ Video</button>
        ` : '<span class="galeria-limite">Límite de 10 archivos alcanzado</span>'}
        ${total > 0 ? `<button type="button" class="btn btn-danger btn-sm" data-action="_galeriaBorrar" data-arg0="${this._esc(animalId)}">Borrar actual</button>` : ''}
      </div>
    `;
  },

  _galeriaPrev(animalId) {
    const fotos = this._galeriaFotos(animalId);
    if (!fotos.length) return;
    let idx = this._galeriaIndex(animalId);
    idx = (idx - 1 + fotos.length) % fotos.length;
    this._galeriaSetIndex(animalId, idx);
    this._galeriaRepintar(animalId);
  },

  _galeriaNext(animalId) {
    const fotos = this._galeriaFotos(animalId);
    if (!fotos.length) return;
    let idx = this._galeriaIndex(animalId);
    idx = (idx + 1) % fotos.length;
    this._galeriaSetIndex(animalId, idx);
    this._galeriaRepintar(animalId);
  },

  _galeriaIr(animalId, idx) {
    this._galeriaSetIndex(animalId, idx);
    this._galeriaRepintar(animalId);
  },

  // Swipe + teclado para el carrusel de galería
  _galeriaSwipeInit() {
    if (this._galeriaSwipeHook) return;
    this._galeriaSwipeHook = true;

    let startX = 0, startY = 0, swiping = false, carousel = null;

    document.addEventListener('touchstart', (e) => {
      const c = e.target.closest('.galeria-carrusel');
      if (!c) return;
      carousel = c;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      swiping = true;
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
      if (!swiping || !carousel) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      if (Math.abs(dy) > Math.abs(dx)) { swiping = false; return; }
      const track = carousel.querySelector('.galeria-track');
      if (track) {
        const animalId = carousel.dataset.animal;
        const idx = animalId ? this._galeriaIndex(animalId) : 0;
        track.style.transform = 'translateX(' + (-idx * 100 + (dx / (carousel.offsetWidth || 1) * 100)) + '%)';
        track.style.transition = 'none';
      }
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
      if (!swiping || !carousel) return;
      swiping = false;
      const dx = e.changedTouches[0].clientX - startX;
      const animalId = carousel.dataset.animal;
      const track = carousel.querySelector('.galeria-track');
      if (track) { track.style.transition = ''; track.style.transform = ''; }
      if (Math.abs(dx) > 50 && animalId) {
        if (dx > 0) this._galeriaPrev(animalId); else this._galeriaNext(animalId);
      }
      carousel = null;
    }, { passive: true });

    document.addEventListener('keydown', (e) => {
      const c = document.activeElement?.closest?.('.galeria-carrusel') || document.querySelector('.galeria-carrusel:focus-within');
      if (!c) return;
      const animalId = c.dataset.animal;
      if (!animalId) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); this._galeriaPrev(animalId); }
      if (e.key === 'ArrowRight') { e.preventDefault(); this._galeriaNext(animalId); }
    });
  },

  _galeriaRepintar(animalId) {
    const el = document.querySelector(`[data-animal="${animalId}"]`);
    if (el) el.innerHTML = this._galeriaHtml(animalId);
    // Actualizar contador en el título de la sección si existe
    try {
      const sec = el ? el.closest('[data-sec]') : null;
      if (sec) {
        const title = sec.querySelector('.detail-section-title');
        if (title) title.innerHTML = `${Icons.fileText} Galería (${this._galeriaFotos(animalId).length}/10)`;
      }
    } catch {}
  },

  async _galeriaSubir(animalId, tipo) {
    const a = this._byId(this.animales, animalId);
    if (!a) { this.showSnackbar('Animal no encontrado', 'warning'); return; }
    await this._ensureListas(['documentos']);
    const fotos = this._galeriaFotos(animalId);
    const restantes = 10 - fotos.length;
    if (restantes <= 0) {
      this.showSnackbar('Límite de 10 archivos alcanzado', 'warning');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = tipo === 'video' ? 'video/mp4,video/webm' : 'image/*';
    input.multiple = true;
    input.onchange = async (e) => {
      const files = Array.from(e.target.files || []).slice(0, restantes);
      if (!files.length) return;
      const invalidos = files.filter(f => f.size > 5 * 1024 * 1024);
      if (invalidos.length) this.showSnackbar(invalidos.length + ' archivo(s) superan 5MB y se omitirán', 'warning');
      const validos = files.filter(f => f.size <= 5 * 1024 * 1024);
      if (!validos.length) return;

      const cont = document.querySelector(`[data-animal="${animalId}"]`);
      const progressEl = cont ? cont.querySelector('.galeria-progress') : null;
      const setProgress = (done, totalCount, visible) => {
        if (!progressEl) return;
        progressEl.style.display = visible ? 'block' : 'none';
        const txt = progressEl.querySelector('.progress-text');
        const bar = progressEl.querySelector('.progress-bar');
        if (txt) txt.textContent = 'Subiendo ' + done + ' de ' + totalCount + '...';
        if (bar) bar.style.width = (totalCount ? Math.round((done / totalCount) * 100) : 0) + '%';
      };
      setProgress(0, validos.length, true);

      const LOTE = 3;
      let subidos = 0;
      let fallidos = 0;
      for (let i = 0; i < validos.length; i += LOTE) {
        const lote = validos.slice(i, i + LOTE);
        const resultados = await Promise.allSettled(lote.map((file) => new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
          reader.onload = async (ev) => {
            try {
              const raw = ev.target.result;
              if (!raw) throw new Error('Archivo vacío');
              const base64 = String(raw).indexOf(',') !== -1 ? String(raw).split(',')[1] : raw;
              const safeOrig = (file.name || (tipo === 'video' ? 'video.mp4' : 'foto.jpg')).replace(/\s+/g, '_');
              const upName = 'galeria_' + (a.nombre || 'animal').replace(/\s+/g, '_') + '_' + Date.now().toString(36) + '_' + safeOrig;
              const mimeType = file.type || (tipo === 'video' ? 'video/mp4' : 'image/jpeg');
              const up = await API.uploadDocumento(base64, upName, mimeType, 'galeria-' + tipo, a.id, a.nombre || '');
              if (!up || !up.data || !up.data.fileId) throw new Error('Sin respuesta del servidor al subir');
              const row = this._galeriaDocRow(a, file, up.data, tipo);
              try {
                await API.createDocumento(row);
              } catch (errCreate) {
                // Si ya se subió a Drive pero falló guardar el registro, avisar claramente
                throw new Error('Archivo subido pero no se pudo guardar en la ficha: ' + this._errMsg(errCreate));
              }
              if (!this.documentos) this.documentos = [];
              this.documentos.push(row);
              resolve(true);
            } catch (err) { reject(err); }
          };
          reader.readAsDataURL(file);
        })));
        resultados.forEach(r => { if (r.status === 'fulfilled') subidos++; else { fallidos++; console.warn('Galería upload error:', r.reason); } });
        setProgress(subidos + fallidos, validos.length, true);
        this.saveLocal();
        this._galeriaRepintar(animalId);
      }

      setProgress(validos.length, validos.length, false);
      if (fallidos > 0) this.showSnackbar(fallidos + ' archivo(s) no se pudieron añadir', 'warning');
      if (subidos > 0) this.showSnackbar(subidos + ' archivo(s) añadidos a la galería', 'success');
      if (subidos === 0 && fallidos === 0) this.showSnackbar('No se añadió ningún archivo', 'warning');
      // Refrescar documentos desde backend para confirmar persistencia
      try {
        await this._ensureListas(['documentos'], true);
        this._galeriaRepintar(animalId);
      } catch {}
    };
    input.click();
  },

  async _galeriaBorrar(animalId) {
    const fotos = this._galeriaFotos(animalId);
    const idx = this._galeriaIndex(animalId);
    const current = fotos[idx];
    if (!current) return;
    const ok = await this._confirm('¿Borrar este archivo de la galería?', 'Borrar archivo', 'Borrar');
    if (!ok) return;
    try {
      await API.deleteDocumento(current.id);
      this.documentos = (this.documentos || []).filter(d => d.id !== current.id);
      this.saveLocal();
      const newTotal = this._galeriaFotos(animalId).length;
      if (newTotal > 0 && idx >= newTotal) this._galeriaSetIndex(animalId, newTotal - 1);
      if (newTotal === 0) this._galeriaSetIndex(animalId, 0);
      this._galeriaRepintar(animalId);
      this.showSnackbar('Archivo borrado', 'success');
    } catch (err) {
      this._snackErr(err, 'Error al borrar archivo');
    }
  },

  // ==================== INLINE DETAIL SYSTEM ====================
  // Ejecuta fn directamente. Se probo envolverlo en document.startViewTransition
  // para un cross-fade, pero con la API presente pero inestable la transicion
  // fallaba y fn no se llegaba a ejecutar (fichas/detalles en blanco); se
  // ejecuta siempre de forma directa. La entrada de listados la aporta
  // _animaListado (CSS puro), sin depender de la View Transition API.
  _withViewTransition(fn) {
    fn();
  },

  // Anyade temporalmente la clase .list-fresh al contenedor para que las
  // tarjetas recien pintadas entren con un fadeIn suave. Solo en renders de
  // pantalla; los filtros no la llaman (asi no parpadea con cada tecla).
  _animaListado(container) {
    if (!container) return;
    container.classList.add('list-fresh');
    clearTimeout(container._freshT);
    container._freshT = setTimeout(() => container.classList.remove('list-fresh'), 250);
  },

  _showDetail(pageId, title, contentHTML, detailKey) {
    const page = document.getElementById('page-' + pageId);
    if (!page) return;
    const listEl = page.querySelector('.page-list-container');
    const detailEl = page.querySelector('.page-detail-container');
    if (!listEl || !detailEl) return;
    this._withViewTransition(() => {
      listEl.classList.add('hidden');
      detailEl.classList.add('active');
      detailEl._prevHTML = null;
      detailEl.dataset.detailKey = detailKey || '';
      detailEl.innerHTML = `
      <div class="detail-actions">
        <button type="button" class="btn btn-outline-green btn-sm" data-action="_hideDetail" data-arg0="${pageId}">${Icons.arrowLeft} Volver</button>
        <span class="detail-toolbar-title">${this._esc(title)}</span>
      </div>
      ${contentHTML}`;
      this.injectIcons();
      try { if (typeof this.aplicarPermisosUI === 'function') this.aplicarPermisosUI(); } catch (e) {}
      window.scrollTo({ top: 0, behavior: 'auto' });
    });
  },

  // True si la ficha indicada sigue abierta (evita repintar otra pantalla
  // cuando llega una carga en segundo plano).
  _detailVigente(pageId, detailKey) {
    const page = document.getElementById('page-' + pageId);
    const d = page && page.querySelector('.page-detail-container');
    return !!(d && d.classList.contains('active') && (!detailKey || d.dataset.detailKey === detailKey));
  },
  _hideDetail(pageId) {
    const page = document.getElementById('page-' + pageId);
    if (!page) return;
    const listEl = page.querySelector('.page-list-container');
    const detailEl = page.querySelector('.page-detail-container');
    if (listEl && listEl.classList.contains('hidden')) {
      this._withViewTransition(() => {
        listEl.classList.remove('hidden');
        if (detailEl) { detailEl.classList.remove('active'); detailEl.innerHTML = ''; detailEl._prevHTML = null; detailEl.dataset.detailKey = ''; }
      });
    } else if (detailEl) {
      detailEl.classList.remove('active'); detailEl.innerHTML = ''; detailEl._prevHTML = null; detailEl.dataset.detailKey = '';
    }
    // Al volver del detalle en Descartes se repinta el listado: una solicitud
    // restaurada desde la ficha ya no debe seguir apareciendo como descartada.
    if (pageId === 'encuestas-descartadas') this.renderDescartes(page).catch(() => {});
    // Voluntariado muta la ficha en memoria (aprobar, confirmar, rechazar, baja):
    // al volver se repinta la lista cacheada para refrescar estado y contadores.
    if (pageId.indexOf('voluntarios') === 0 && typeof this.renderVoluntarios === 'function') {
      this.renderVoluntarios(page, pageId === 'voluntarios' ? undefined : pageId.slice('voluntarios-'.length));
    }
  },

  // ==================== DASHBOARD HOME ====================
  async renderDashboardHome(el) {
    if (!this._hasHomeCache()) {
      el.innerHTML = this._pageSkeleton('dashboard');
      await this._refreshHomeTier1(true);
      this._paintHome(el);
      // Los datos secundarios llegan despues y repintan la home.
      this._refreshHomeTier2(true).then(() => {
        if (document.getElementById('page-dashboard')?.classList.contains('active')) this._paintHome(el);
      }).catch(() => {});
      return;
    }
    this._paintHome(el);
    this._refreshHome().then(() => {
      if (document.getElementById('page-dashboard')?.classList.contains('active')) this._paintHome(el);
    }).catch(() => {});
  },

  _homeDataReady() {
    const puedeEncuestas = typeof this.puedeAccederPagina === 'function' ? this.puedeAccederPagina('encuestas') : true;
    if (!puedeEncuestas) {
      return !!this._cached.animales || !!(this._loaded && this._loaded.animales) || Array.isArray(this.animales);
    }
    if (!Array.isArray(this.surveys) || !this.surveys.length) return false;
    const hasResponses = !!this._cached.responses
      || (this.surveys || []).every(s => this._loaded && this._loaded['responses_' + s.id]);
    const hasStates = !!this._cached.estados || !!(this._loaded && this._loaded.estados);
    return hasResponses && hasStates;
  },
  _hasHomeCache() {
    return this._homeDataReady();
  },
  // Cabecera comun de pantalla: mismo lenguaje visual que Publicaciones.
  _screenHead(opts) {
    const o = opts || {};
    const pills = (o.pills || []).filter(Boolean).join('');
    return `<section class="screen-head">
      <div class="screen-copy">
        ${o.eyebrow ? `<span class="screen-eyebrow">${this._esc(o.eyebrow)}</span>` : ''}
        <h2 class="screen-title">${this._esc(o.title || '')}</h2>
        ${o.sub ? `<p class="screen-sub">${this._esc(o.sub)}</p>` : ''}
      </div>
      ${pills ? `<div class="screen-summary" aria-label="Resumen de ${this._esc(o.title || 'la pantalla')}">${pills}</div>` : ''}
    </section>`;
  },

  _screenPill(valor, etiqueta, tono) {
    const t = tono ? ' is-' + tono : '';
    return `<span class="screen-pill${t}"><b>${this._esc(String(valor == null ? 0 : valor))}</b> ${this._esc(etiqueta || '')}</span>`;
  },

  _nombreVisible(profile, user) {
    // Solo se usa un nombre real. Del email no se inventa uno ("gn.test.admin"
    // acababa saludando como "Gn"); sin nombre, el saludo va sin destinatario.
    const real = String(profile?.name || profile?.nombre || user?.displayName || '').trim();
    if (!real || real.includes('@')) return '';
    const token = real.split(/[\s._-]+/).filter(Boolean)[0] || '';
    return token ? token.charAt(0).toUpperCase() + token.slice(1) : '';
  },

  // Adelanta la red del home sin esperar al perfil (ver `init`). Si el rol
  // real resulta distinto, `loadPage` completa lo que falte al resolverlo.
  _precargarHome() {
    if (typeof Auth === 'undefined' || !Auth.currentUser) return;
    if (this._rolEsSinAcceso && this._rolEsSinAcceso()) return;
    this._refreshHomeTier1(false).catch(() => {});
  },

  async _refreshHomeTier1(force) {
    if (this._rolEsSinAcceso && this._rolEsSinAcceso()) return;
    // Datos criticos para pintar el home: encuestas, estados, animales y
    // familias. Todo sale en paralelo. `_puedePrecargar` usa el rol cacheado
    // solo antes de resolver el perfil.
    const puede = (p) => (typeof this._puedePrecargar === 'function' ? this._puedePrecargar(p) : true);
    const puedeEncuestas = puede('encuestas');
    const puedeAcogidas = puede('acogidas');
    const jobs = [];
    if (puedeEncuestas) {
      jobs.push(this.loadEstados(force).catch(() => {}));
      // Misma ruta que `_startBackgroundLoads`: una sola llamada si el backend
      // tiene `encuestas-datos`, y compartida si las dos coinciden.
      jobs.push(this._cargarEncuestas(force).catch(() => {}));
    }
    // animales y familias son lo único que el home pinta de estas dos hojas:
    // van juntas en una sola ejecución.
    const listasHome = [];
    if (puede('animales')) listasHome.push('animales');
    if (puedeAcogidas) listasHome.push('familias');
    if (listasHome.length) jobs.push(this._ensureListas(listasHome, force));
    await Promise.all(jobs);
  },
  async _refreshHomeTier2(force) {
    if (this._rolEsSinAcceso && this._rolEsSinAcceso()) return;
    // Datos secundarios (best-effort): solo los que necesita el dashboard del
    // rol. Así consulta no pide endpoints que el backend le deniega y tesorería
    // no espera encuestas que no va a mostrar.
    const puede = (p) => (typeof this.puedeAccederPagina === 'function' ? this.puedeAccederPagina(p) : true);
    // Las listas secundarias van en una sola llamada agrupada. Las reglas de
    // rol (recordatorios fuera de consulta/tesorería, etc.) viven solo en
    // `_puedeCargarListaKey`, que es lo que filtra `_ensureListas`.
    const keys = [];
    if (puede('animales')) {
      keys.push('recordatorios');
      if (puede('socios')) keys.push('apadrinamientos');
    }
    if (puede('donaciones')) keys.push('gastos', 'donaciones');
    if (puede('almacen')) keys.push('inventario');
    if (puede('socios')) keys.push('socios');
    if (puede('voluntarios')) keys.push('voluntarios');
    // `contratos` se queda porque alimenta el KPI «Adopciones mes» del home;
    // `candidaturas` y `seguimientos` solo los usan las páginas de adopciones y
    // acogidas, así que se cargan al abrirlas.
    if (puede('adopciones')) keys.push('contratos', 'adopciones');
    if (puede('acogidas') || puede('acogidas-activas')) keys.push('acogidas');
    if (puede('actividad')) keys.push('actividad');
    const tareas = [];
    if (keys.length) tareas.push(this._ensureListas(keys, force));
    if (puede('voluntarios')) {
      tareas.push(Promise.all([this._loadResponses('voluntariado-solicitud'), this.loadEstados()]).catch(() => {}));
    }
    if (tareas.length) await Promise.all(tareas);
  },
  async _refreshHome(force) {
    if (this._rolEsSinAcceso && this._rolEsSinAcceso()) return;
    // Fuerza red: si ya se pinto cache, esto corre en segundo plano y
    // repinta al terminar; si no hay cache, el esqueleto espera esta promesa.
    await this._refreshHomeTier1(force);
    await this._refreshHomeTier2(force);
  },

  _paintHome(el) {
    const puede = (p) => (typeof this.puedeAccederPagina === 'function' ? this.puedeAccederPagina(p) : true);
    const puedeEdit = (m) => (typeof this.puedeEditar === 'function' ? this.puedeEditar(m) : true);
    const rol = (typeof this._rolActual === 'function') ? this._rolActual() : 'consulta';
    if (rol === 'sin_acceso') { this._sinPermisoPage(el); return; }
    if (rol === 'coordinador') { this._paintCoordinadorHome(el); return; }
    if (rol === 'voluntario') { this._paintVoluntarioHome(el); return; }
    if (rol === 'tesoreria') { this._paintTesoreriaHome(el); return; }
    if (rol === 'consulta') { this._paintConsultaHome(el); return; }
    const isAdmin = rol === 'admin';
    const isCoord = rol === 'coordinador';
    const showEncuestas = puede('encuestas') || puede('encuestas-perros') || puede('encuestas-gatos') || puede('encuestas-acogida');
    const showAdopciones = puede('adopciones');
    const showAnimales = puede('animales');
    const showAcogidas = puede('acogidas') || puede('acogidas-activas');
    const showSocios = puede('socios');
    const showVoluntarios = puede('voluntarios');
    const showDonaciones = puede('donaciones');
    const showAlmacen = puede('almacen');
    const showReportes = puede('reportes');
    const showActividad = puede('actividad');
    const showWeb = puede('web');
    const showTesoreriaPanel = showDonaciones || showAlmacen || (isAdmin && (showDonaciones || showAlmacen || showReportes));

    const all = Object.entries(this.responses || {}).filter(([k]) => k !== 'voluntariado-solicitud').flatMap(([,v]) => v || []);
    const activas = all.filter(r => this.getEstado(r.id, r._surveyId) !== 'descartada');
    const pendientes = activas.filter(r => this.getEstado(r.id, r._surveyId) === 'pendiente').length;
    const enProceso = activas.filter(r => this.getEstado(r.id, r._surveyId) === 'en_proceso').length;
    const enAcogida = this._animalesEnAcogida().length;
    const familiasLibres = (this.familias || []).filter(f => f.capacidad === 'Libre').length;
    const apadActivos = (this.apadrinamientos || []).filter(p => p.estado === 'activo');
    const apadEuros = this._totalAportes(this.apadrinamientos);
    const solNuevas = this._cuentaMes(activas, r => r.fecha_creacion);
    const adopMes = this._cuentaMes(this._contratosAdopcion(), c => c.fecha);
    const donMes = this._sumaMes(this.donaciones, d => d.fecha, d => d.importe);
    const gastoMes = this._sumaMes(this.gastos, g => g.fecha, g => g.importe);
    const balance = donMes.cur - gastoMes.cur;
    const cuotasPend = (this.socios || []).filter(s => (this._cuotaEstado(s) || {}).label === 'Pendiente').length;
    const vencidos = (this.recordatorios || []).filter(r => !r.hecho && (this._diasHasta(r.fecha) ?? 99) < 0).length;
    const sociosTodos = Array.isArray(this.socios) ? this.socios : [];
    const socioEst = s => (typeof this._socioEstado === 'function') ? this._socioEstado(s) : (s.activo ? 'ACTIVO' : 'BAJA');
    const sociosActivos = sociosTodos.filter(s => socioEst(s) === 'ACTIVO').length;
    const sociosSolicitudes = sociosTodos.filter(s => socioEst(s) === 'SOLICITUD').length;
    const vols = Array.isArray(this.voluntarios) ? this.voluntarios : [];
    const volEst = v => String(v.estado || '').toUpperCase();
    const volsActivos = vols.filter(v => volEst(v) === 'ACTIVO').length;
    const volsCurso = vols.filter(v => ['PENDIENTE_CURSO','CURSO_PENDIENTE_VALIDACION'].includes(volEst(v))).length;
    const volsCompromiso = vols.filter(v => ['PENDIENTE_COMPROMISO','COMPROMISO_PENDIENTE_VALIDACION'].includes(volEst(v))).length;
    let volsSolicitudesPend = 0;
    if (showVoluntarios) {
      const f1 = (this.responses?.['voluntariado-solicitud'] || []).filter(r => !this.checkBlacklist(r.nombre, r.email));
      const estF1 = r => this.getEstado(r.id, 'voluntariado-solicitud') || 'pendiente';
      volsSolicitudesPend = f1.filter(r => estF1(r) === 'pendiente').length;
    }
    const nombre = this._nombreVisible(this.userProfile, typeof Auth !== 'undefined' ? Auth.currentUser : null);
    const fechaHoy = this._fechaCorta(new Date(), false);
    const serie = showEncuestas ? this._serieSolicitudes() : [];
    const totalSerie = serie.reduce((a, b) => a + b.count, 0);
    const stages = (showEncuestas || showAdopciones) ? this._funnelStages() : [];
    const totalEmbudo = stages.reduce((a, s) => a + s[1], 0);
    const dSol = this._deltaInfo(solNuevas.cur, solNuevas.prev);
    const dAdop = this._deltaInfo(adopMes.cur, adopMes.prev);
    const euro = n => this._eur(n);

    const heroStats = [];
    if (showEncuestas) {
      heroStats.push(`<div class="dash-hero-stat"><span class="dash-hero-stat-value">${pendientes}</span><span class="dash-hero-stat-label">Pendientes</span></div>`);
      heroStats.push(`<div class="dash-hero-stat"><span class="dash-hero-stat-value">${enProceso}</span><span class="dash-hero-stat-label">En proceso</span></div>`);
    }
    if (showAnimales) {
      heroStats.push(`<div class="dash-hero-stat"><span class="dash-hero-stat-value">${enAcogida}</span><span class="dash-hero-stat-label">En acogida</span></div>`);
    }
    if (isAdmin) {
      heroStats.push(`<div class="dash-hero-stat"><span class="dash-hero-stat-value${vencidos ? ' dash-hero-stat-value--alert' : ''}">${vencidos}</span><span class="dash-hero-stat-label">Vencidos</span></div>`);
    } else if (isCoord) {
      heroStats.push(`<div class="dash-hero-stat"><span class="dash-hero-stat-value">${adopMes.cur}</span><span class="dash-hero-stat-label">Adopciones mes</span></div>`);
    }
    if (!heroStats.length) {
      heroStats.push(`<div class="dash-hero-stat"><span class="dash-hero-stat-value">${(this.animales || []).length}</span><span class="dash-hero-stat-label">Animales</span></div>`);
    }

    const heroBtns = [];
    if (isCoord && showEncuestas) heroBtns.push(`<a class="dash-hero-btn" href="#encuestas">${Icons.clipboard} Solicitudes</a>`);
    if (showWeb) heroBtns.push(`<a class="dash-hero-btn" href="#web">${Icons.eye} Publicaciones</a>`);
    if (showAnimales) heroBtns.push(`<a class="dash-hero-btn dash-hero-btn--ghost" href="#animales">${Icons.paw} Ver animales</a>`);
    if (isAdmin && showReportes) heroBtns.push(`<a class="dash-hero-btn dash-hero-btn--ghost" href="#reportes">${Icons.barChart} Reportes</a>`);
    if (!heroBtns.length && showActividad) heroBtns.push(`<a class="dash-hero-btn dash-hero-btn--ghost" href="#actividad">${Icons.activity} Actividad</a>`);
    if (!heroBtns.length) heroBtns.push(`<a class="dash-hero-btn dash-hero-btn--ghost" href="#dashboard">${Icons.dashboard} Inicio</a>`);

    const kpis = [];
    if (showEncuestas) {
      kpis.push(`<button type="button" class="dash-kpi" data-action="goHash" data-arg0="encuestas">
          <span class="dash-kpi-top"><span class="dash-kpi-icon green">${Icons.clipboard}</span><span class="dash-delta ${dSol.cls}">${dSol.text}</span></span>
          <span class="dash-kpi-value">${solNuevas.cur}</span>
          <span class="dash-kpi-label">Solicitudes este mes</span>
          <span class="dash-kpi-foot">${this._sparkline(serie.map(b => b.count))}</span>
        </button>`);
    }
    if (showAnimales || showAcogidas) {
      kpis.push(`<button type="button" class="dash-kpi" data-action="${showAnimales ? 'goAnimalesEnAcogida' : 'goHash'}" data-arg0="${showAcogidas ? 'acogidas-activas' : 'animales'}">
          <span class="dash-kpi-top"><span class="dash-kpi-icon blue">${Icons.heart}</span><span class="dash-delta flat">en casa</span></span>
          <span class="dash-kpi-value">${enAcogida}</span>
          <span class="dash-kpi-label">Animales en acogida</span>
          <span class="dash-kpi-foot">${showAcogidas ? `${familiasLibres} familias libres` : 'Seguimiento'}</span>
        </button>`);
    }
    if (showAdopciones) {
      kpis.push(`<button type="button" class="dash-kpi" data-action="goHash" data-arg0="adopciones">
          <span class="dash-kpi-top"><span class="dash-kpi-icon green">${Icons.checkCircle}</span><span class="dash-delta ${dAdop.cls}">${dAdop.text}</span></span>
          <span class="dash-kpi-value">${adopMes.cur}</span>
          <span class="dash-kpi-label">Adopciones este mes</span>
          <span class="dash-kpi-foot">${adopMes.prev} el mes pasado</span>
        </button>`);
    }
    if (showSocios) {
      kpis.push(`<button type="button" class="dash-kpi" data-action="goHash" data-arg0="socios">
          <span class="dash-kpi-top"><span class="dash-kpi-icon orange">${Icons.users}</span><span class="dash-delta ${cuotasPend ? 'down' : 'up'}">${cuotasPend ? cuotasPend + ' pendientes' : 'al día'}</span></span>
          <span class="dash-kpi-value">${apadActivos.length}</span>
          <span class="dash-kpi-label">Apadrinamientos activos</span>
          <span class="dash-kpi-foot">${euro(apadEuros)} / mes</span>
        </button>`);
    }
    if (showDonaciones && !showSocios && !showAdopciones && !showEncuestas) {
      kpis.push(`<button type="button" class="dash-kpi" data-action="goHash" data-arg0="donaciones">
          <span class="dash-kpi-top"><span class="dash-kpi-icon green">${Icons.trendingUp}</span><span class="dash-delta ${balance >= 0 ? 'up' : 'down'}">${balance >= 0 ? 'positivo' : 'negativo'}</span></span>
          <span class="dash-kpi-value">${euro(donMes.cur)}</span>
          <span class="dash-kpi-label">Donaciones este mes</span>
          <span class="dash-kpi-foot">Balance ${euro(balance)}</span>
        </button>`);
    }

    const canAddRecordatorio = puedeEdit('reportes') || puedeEdit('actividad');
    const quickLinks = [];
    if (showEncuestas) quickLinks.push(`<a class="dash-quick-card" href="#encuestas"><span class="dash-quick-icon">${Icons.clipboard}</span><span class="dash-quick-label">Encuestas</span></a>`);
    if (showDonaciones) quickLinks.push(`<a class="dash-quick-card" href="#donaciones"><span class="dash-quick-icon">${Icons.trendingUp}</span><span class="dash-quick-label">Donaciones</span></a>`);
    if (showAlmacen) quickLinks.push(`<a class="dash-quick-card" href="#almacen"><span class="dash-quick-icon">${Icons.box}</span><span class="dash-quick-label">Almacén</span></a>`);
    if (showActividad) quickLinks.push(`<a class="dash-quick-card" href="#actividad"><span class="dash-quick-icon">${Icons.activity}</span><span class="dash-quick-label">Actividad</span></a>`);
    if (showAcogidas) quickLinks.push(`<a class="dash-quick-card" href="#acogidas"><span class="dash-quick-icon">${Icons.home}</span><span class="dash-quick-label">Acogidas</span></a>`);
    if (showAnimales && !quickLinks.some(q => q.includes('#animales'))) quickLinks.push(`<a class="dash-quick-card" href="#animales"><span class="dash-quick-icon">${Icons.paw || Icons.heart}</span><span class="dash-quick-label">Animales</span></a>`);
    if (showReportes && !quickLinks.some(q => q.includes('#reportes'))) quickLinks.push(`<a class="dash-quick-card" href="#reportes"><span class="dash-quick-icon">${Icons.barChart}</span><span class="dash-quick-label">Reportes</span></a>`);
    if (showWeb) quickLinks.push(`<a class="dash-quick-card" href="#web"><span class="dash-quick-icon">${Icons.eye}</span><span class="dash-quick-label">Publicaciones</span></a>`);

    const showChart = showEncuestas;
    const showFunnel = showEncuestas || showAdopciones;
    const showRecent = showEncuestas;
    const showActionPanel = showEncuestas || showReportes || showActividad || vencidos > 0;
    const hoyResumen = showEncuestas ? (pendientes + vencidos + enProceso) : vencidos;
    const adopcionAvisos = showAdopciones ? this._adopcionAvisos(5) : [];

    el.innerHTML = `
      <section class="dash-hero${isCoord ? ' dash-hero--coordinador' : ''}">
        <div class="dash-hero-copy">
          <span class="dash-hero-eyebrow">${isAdmin ? 'Administración' : 'Coordinación'} · Grupo Nebak</span>
          <h2 class="dash-hero-title">${this._saludo()}${nombre ? `, ${this._esc(nombre)}` : ''}</h2>
          <p class="dash-hero-sub">${this._esc(fechaHoy)} · ${isAdmin ? 'Control completo de operación, personas, finanzas y contenido público' : `${hoyResumen} ${hoyResumen === 1 ? 'asunto' : 'asuntos'} de operación por revisar`}</p>
          <div class="dash-hero-actions">${heroBtns.join('')}</div>
        </div>
        <div class="dash-hero-stats">${heroStats.join('')}</div>
      </section>

      ${kpis.length ? `<div class="dash-kpis">${kpis.join('')}</div>` : ''}

      <div class="dash-grid">
        ${showChart ? `<section class="dash-panel dash-panel--wide">
          <header class="dash-panel-head">
            <div>
              <h3 class="dash-panel-title">Solicitudes</h3>
              <p class="dash-panel-sub">Últimos 12 meses</p>
            </div>
            <span class="dash-panel-total">${totalSerie}<small>recibidas</small></span>
          </header>
          <div class="dash-chart">${this._chartSvg(serie)}</div>
        </section>` : ''}

        ${showFunnel ? `<section class="dash-panel">
          <header class="dash-panel-head">
            <div>
              <h3 class="dash-panel-title">Embudo de adopción</h3>
              <p class="dash-panel-sub">Estado de los procesos</p>
            </div>
          </header>
          <div class="dash-donut-wrap">
            <div class="dash-donut" style="background:${this._donaGradiente(stages)}" role="img" aria-label="Distribución de procesos">
              <div class="dash-donut-hole">
                <span class="dash-donut-value">${totalEmbudo}</span>
                <span class="dash-donut-label">procesos</span>
              </div>
            </div>
            <ul class="dash-legend">
              ${stages.map(([label, n, color]) => `<li class="dash-legend-item"><span class="dash-legend-dot" style="background:${color}"></span><span class="dash-legend-label">${label}</span><span class="dash-legend-value">${n}</span></li>`).join('')}
            </ul>
          </div>
        </section>` : ''}

        ${showActionPanel ? `<section class="dash-panel dash-panel--wide" id="accion-card">
          <header class="dash-panel-head">
            <div>
              <h3 class="dash-panel-title">Acción requerida</h3>
              <p class="dash-panel-sub">Lo que toca revisar</p>
            </div>
            ${canAddRecordatorio ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="showRecordatorioForm">${Icons.plus} Recordatorio</button>` : ''}
          </header>
          <div class="dash-actions">${this._accionListHtml()}</div>
        </section>` : ''}

        ${(showSocios || showVoluntarios) ? `<section class="dash-panel">
          <header class="dash-panel-head">
            <div>
              <h3 class="dash-panel-title">Socios y voluntarios</h3>
              <p class="dash-panel-sub">Personas, solicitudes y estado del alta</p>
            </div>
          </header>
          <div class="dash-money">
            ${showSocios ? `<a class="dash-money-row" href="#socios" style="text-decoration:none;color:inherit"><span class="dash-money-label">Socios activos</span><span class="dash-money-value">${sociosActivos}</span></a>
            <a class="dash-money-row" href="#socios-solicitudes" style="text-decoration:none;color:inherit"><span class="dash-money-label">Solicitudes de socio</span><span class="dash-money-value ${sociosSolicitudes ? 'dash-money-value--neg' : ''}">${sociosSolicitudes}</span></a>
            <div class="dash-money-row"><span class="dash-money-label">Cuotas pendientes</span><span class="dash-money-value ${cuotasPend ? 'dash-money-value--neg' : 'dash-money-value--pos'}">${cuotasPend}</span></div>` : ''}
            ${showVoluntarios ? `<a class="dash-money-row" href="#voluntarios-solicitudes" style="text-decoration:none;color:inherit"><span class="dash-money-label">Solicitudes voluntariado</span><span class="dash-money-value ${volsSolicitudesPend ? 'dash-money-value--neg' : ''}">${volsSolicitudesPend}</span></a>
            <a class="dash-money-row" href="#voluntarios-curso" style="text-decoration:none;color:inherit"><span class="dash-money-label">Voluntarios en curso</span><span class="dash-money-value">${volsCurso}</span></a>
            <a class="dash-money-row" href="#voluntarios-compromiso" style="text-decoration:none;color:inherit"><span class="dash-money-label">Voluntarios en compromiso</span><span class="dash-money-value">${volsCompromiso}</span></a>
            <a class="dash-money-row" href="#voluntarios-activos" style="text-decoration:none;color:inherit"><span class="dash-money-label">Voluntarios activos</span><span class="dash-money-value dash-money-value--pos">${volsActivos}</span></a>` : ''}
          </div>
        </section>` : ''}

        ${adopcionAvisos.length ? `<section class="dash-panel dash-panel--full">
          <header class="dash-panel-head">
            <div>
              <h3 class="dash-panel-title">Pruebas y seguimiento</h3>
              <p class="dash-panel-sub">Pruebas de adaptación y seguimiento post-adopción pendientes</p>
            </div>
            <a class="dash-panel-link" href="#adopciones">Ver adopciones ${Icons.chevronRight}</a>
          </header>
          <div class="dash-actions">${this._adopcionAvisosHtml(adopcionAvisos)}</div>
        </section>` : ''}

        ${showTesoreriaPanel ? `<section class="dash-panel">
          <header class="dash-panel-head">
            <div>
              <h3 class="dash-panel-title">Tesorería del mes</h3>
              <p class="dash-panel-sub">Donaciones y gastos</p>
            </div>
          </header>
          <div class="dash-money">
            ${showDonaciones ? `<div class="dash-money-row"><span class="dash-money-label">Donaciones</span><span class="dash-money-value dash-money-value--pos">${euro(donMes.cur)}</span></div>` : ''}
            ${(showDonaciones || isAdmin) ? `<div class="dash-money-row"><span class="dash-money-label">Gastos</span><span class="dash-money-value dash-money-value--neg">${euro(gastoMes.cur)}</span></div>` : ''}
            ${(showDonaciones || isAdmin) ? `<div class="dash-money-row dash-money-row--total"><span class="dash-money-label">Balance</span><span class="dash-money-value ${balance >= 0 ? 'dash-money-value--pos' : 'dash-money-value--neg'}">${euro(balance)}</span></div>` : (!showDonaciones && showAlmacen ? `<div class="dash-money-row"><span class="dash-money-label">Acceso</span><span class="dash-money-value">Almacén disponible</span></div>` : '')}
          </div>
          ${quickLinks.length ? `<div class="dash-quick">${quickLinks.join('')}</div>` : ''}
        </section>` : (quickLinks.length ? `<section class="dash-panel">
          <header class="dash-panel-head">
            <div>
              <h3 class="dash-panel-title">Accesos rápidos</h3>
              <p class="dash-panel-sub">Módulos disponibles para tu rol</p>
            </div>
          </header>
          <div class="dash-quick">${quickLinks.join('')}</div>
        </section>` : '')}

        ${showRecent ? `<section class="dash-panel dash-panel--full">
          <header class="dash-panel-head">
            <div>
              <h3 class="dash-panel-title">Solicitudes recientes</h3>
              <p class="dash-panel-sub">Últimas entradas de las encuestas</p>
            </div>
            <a class="dash-panel-link" href="#encuestas">Ver todas ${Icons.chevronRight}</a>
          </header>
          <div class="dash-recent">${this._recentListHtml()}</div>
        </section>` : ''}
      </div>`;
  },

  // ==================== DASHBOARD POR ROL ====================
  // Cada rol tiene su propia composicion. No es el dashboard de admin con
  // secciones ocultas: cambian el hero, los indicadores y los paneles.
  _homeKpi(href, icono, tono, valor, etiqueta, pie) {
    return `<a class="dash-kpi" href="#${this._esc(href)}">
      <span class="dash-kpi-top"><span class="dash-kpi-icon ${tono || 'green'}">${icono || Icons.clipboard}</span></span>
      <span class="dash-kpi-value">${this._esc(String(valor == null ? 0 : valor))}</span>
      <span class="dash-kpi-label">${this._esc(etiqueta || '')}</span>
      <span class="dash-kpi-foot">${this._esc(pie || '')}</span>
    </a>`;
  },

  _homePanel(opts) {
    const o = opts || {};
    const cls = 'dash-panel' + (o.wide ? ' dash-panel--wide' : '') + (o.full ? ' dash-panel--full' : '');
    return `<section class="${cls}">
      <header class="dash-panel-head"><div><h3 class="dash-panel-title">${this._esc(o.title || '')}</h3>${o.sub ? `<p class="dash-panel-sub">${this._esc(o.sub)}</p>` : ''}</div>${o.action || ''}</header>
      ${o.body || ''}
    </section>`;
  },

  _homeQuick(links) {
    return `<div class="dash-quick">${(links || []).map(l => `<a class="dash-quick-card" href="#${this._esc(l.href)}"><span class="dash-quick-icon">${l.icon || Icons.clipboard}</span><span class="dash-quick-label">${this._esc(l.label)}</span></a>`).join('')}</div>`;
  },

  _homeShell(opts) {
    const o = opts || {};
    const stats = (o.stats || []).join('');
    const actions = (o.actions || []).join('');
    const kpis = (o.kpis || []).filter(Boolean);
    return `<section class="dash-hero dash-hero--${this._esc(o.rol || 'consulta')}">
      <div class="dash-hero-copy">
        <span class="dash-hero-eyebrow">${this._esc(o.eyebrow || 'Panel')} · Grupo Nebak</span>
        <h2 class="dash-hero-title">${this._saludo()}${o.nombre ? `, ${this._esc(o.nombre)}` : ''}</h2>
        <p class="dash-hero-sub">${this._esc(o.sub || '')}</p>
        <div class="dash-hero-actions">${actions}</div>
      </div>
      <div class="dash-hero-stats">${stats}</div>
    </section>
    ${kpis.length ? `<div class="dash-kpis">${kpis.join('')}</div>` : ''}
    <div class="dash-grid">${(o.panels || []).join('')}</div>`;
  },

  _homeAnimalList(list, limite) {
    const vistos = new Set();
    const items = (list || []).filter(a => a && a.id != null && !vistos.has(String(a.id)) && vistos.add(String(a.id)))
      .slice(0, limite || 6);
    if (!items.length) return `<div class="home-list-empty">No hay animales que necesiten atención ahora mismo.</div>`;
    return `<div class="home-list">${items.map(a => {
      const urgente = this._esPrioritario(a);
      return `<a class="dash-action" href="#animales">
        <span class="dash-action-icon ${urgente ? 'orange' : ''}">${Icons.paw || Icons.heart}</span>
        <span class="dash-action-main"><span class="dash-action-title">${this._esc(a.nombre || 'Animal')}</span><span class="dash-action-sub">${this._esc(a.especie || '')} · ${this._esc(this._animalEstadoLabel(a.estado))}</span></span>
        <span class="home-list-value">${urgente ? 'Urgente' : ''}</span>
        <span class="dash-action-chevron">${Icons.chevronRight}</span>
      </a>`;
    }).join('')}</div>`;
  },

  _homeActividadList(limite) {
    const tv = f => { const d = Date.parse(String(f || '').replace(' ', 'T')); return isNaN(d) ? 0 : d; };
    const rows = [...(this.actividad || [])].sort((a, b) => tv(b.fecha) - tv(a.fecha)).slice(0, limite || 6);
    if (!rows.length) return `<div class="home-list-empty">Todavía no hay movimientos registrados.</div>`;
    return `<div class="home-list">${rows.map(r => `<a class="dash-action" href="#actividad">
      <span class="dash-action-icon">${Icons.activity}</span>
      <span class="dash-action-main"><span class="dash-action-title">${this._esc(r.detalle || r.descripcion || 'Movimiento')}</span><span class="dash-action-sub">${this._esc(r.usuario || '—')} · ${this._esc(this._fmtLogFecha(r.fecha))}</span></span>
      <span class="estado-badge ${this._tipoLogCls(r.tipo)}">${this._esc(this._tipoLogLabel(r.tipo))}</span>
    </a>`).join('')}</div>`;
  },

  _homeFinanceList(limite) {
    const movs = [
      ...(this.donaciones || []).map(d => ({ fecha: d.fecha, nombre: d.donante || 'Donación', tipo: 'Donación', importe: parseFloat(String(d.importe).replace(',', '.')) || 0, signo: 1 })),
      ...(this.gastos || []).map(g => ({ fecha: g.fecha, nombre: g.concepto || g.descripcion || g.categoria || 'Gasto', tipo: 'Gasto', importe: parseFloat(String(g.importe).replace(',', '.')) || 0, signo: -1 }))
    ].filter(m => m.fecha).sort((a, b) => this._tsFecha(b.fecha) - this._tsFecha(a.fecha)).slice(0, limite || 6);
    if (!movs.length) return `<div class="home-list-empty">No hay movimientos registrados.</div>`;
    return `<div class="home-list">${movs.map(m => `<div class="dash-action">
      <span class="dash-action-icon ${m.signo > 0 ? '' : 'orange'}">${Icons.trendingUp}</span>
      <span class="dash-action-main"><span class="dash-action-title">${this._esc(m.nombre)}</span><span class="dash-action-sub">${this._esc(m.tipo)} · ${this._esc(this._fmtFecha(m.fecha))}</span></span>
      <span class="home-list-value ${m.signo > 0 ? 'home-list-value--pos' : 'home-list-value--neg'}">${m.signo > 0 ? '+' : '−'}${this._esc(this._eur(m.importe))}</span>
    </div>`).join('')}</div>`;
  },

  _homeStockList(limite) {
    const items = (this.inventario || []).filter(it => this._bajoStock(it)).slice(0, limite || 6);
    if (!items.length) return `<div class="home-list-empty">Todo el almacén está por encima del mínimo.</div>`;
    return `<div class="home-list">${items.map(it => `<a class="dash-action" href="#almacen">
      <span class="dash-action-icon orange">${Icons.box}</span>
      <span class="dash-action-main"><span class="dash-action-title">${this._esc(it.nombre || 'Artículo')}</span><span class="dash-action-sub">Mínimo ${this._esc(String(it.minimo ?? 0))} ${this._esc(it.unidad || '')}</span></span>
      <span class="home-list-value home-list-value--neg">${this._esc(String(it.cantidad ?? 0))}</span>
    </a>`).join('')}</div>`;
  },

  _homeConsultaGrid(limite) {
    const items = (this.animales || []).filter(a => a && a.estado === 'disponible').slice(0, limite || 6);
    if (!items.length) return `<div class="home-list-empty">No hay fichas disponibles en este momento.</div>`;
    return `<div class="home-consulta-grid">${items.map(a => {
      const foto = this._fotoSrc(a, 'w200');
      return `<a class="home-consulta-animal" href="#animales">
        ${foto ? `<img class="home-consulta-foto" src="${this._esc(foto)}" alt="${this._esc(a.nombre || 'Animal')}" loading="lazy">` : `<span class="home-consulta-foto">${this._esc(String(a.nombre || '?').charAt(0).toUpperCase())}</span>`}
        <span class="home-consulta-datos"><span class="home-consulta-nombre">${this._esc(a.nombre || 'Animal')}</span><span class="home-consulta-meta">${this._esc(a.especie || '')}${a.raza ? ' · ' + this._esc(a.raza) : ''}</span></span>
      </a>`;
    }).join('')}</div>`;
  },

  _paintCoordinadorHome(el) {
    const activas = Object.values(this.responses || {}).flat().filter(r => this.getEstado(r.id, r._surveyId) !== 'descartada');
    const pendientes = activas.filter(r => this.getEstado(r.id, r._surveyId) === 'pendiente').length;
    const enProceso = activas.filter(r => this.getEstado(r.id, r._surveyId) === 'en_proceso').length;
    const animales = this.animales || [];
    const enAcogida = this._animalesEnAcogida();
    const familiasLibres = (this.familias || []).filter(f => f.capacidad === 'Libre').length;
    const tareas = (this.recordatorios || []).filter(r => !r.hecho);
    const vencidos = tareas.filter(r => (this._diasHasta(r.fecha) ?? 99) < 0).length;
    const adopMes = this._cuentaMes(this._contratosAdopcion(), c => c.fecha);
    const prioridad = [...animales.filter(a => this._esPrioritario(a)), ...enAcogida];
    const avisosAdopcion = this._adopcionAvisos(5);
    const nombre = this._nombreVisible(this.userProfile, typeof Auth !== 'undefined' ? Auth.currentUser : null);
    const fecha = this._fechaCorta(new Date(), false);
    el.innerHTML = this._homeShell({
      rol: 'coordinador', eyebrow: 'Coordinación', nombre,
      sub: `${fecha} · ${pendientes} ${pendientes === 1 ? 'solicitud pendiente' : 'solicitudes pendientes'} y ${vencidos} ${vencidos === 1 ? 'vencimiento por revisar' : 'vencimientos por revisar'}`,
      stats: [
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value${pendientes ? ' dash-hero-stat-value--alert' : ''}">${pendientes}</span><span class="dash-hero-stat-label">Pendientes</span></div>`,
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value">${enAcogida.length}</span><span class="dash-hero-stat-label">En acogida</span></div>`,
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value">${adopMes.cur}</span><span class="dash-hero-stat-label">Adopciones mes</span></div>`,
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value${vencidos ? ' dash-hero-stat-value--alert' : ''}">${vencidos}</span><span class="dash-hero-stat-label">Vencidos</span></div>`
      ],
      actions: [
        `<a class="dash-hero-btn" href="#encuestas">${Icons.clipboard} Solicitudes</a>`,
        `<a class="dash-hero-btn dash-hero-btn--ghost" href="#acogidas">${Icons.home} Acogidas</a>`,
        `<a class="dash-hero-btn dash-hero-btn--ghost" href="#animales">${Icons.paw || Icons.heart} Animales</a>`
      ],
      kpis: [
        this._homeKpi('encuestas', Icons.clipboard, 'green', pendientes, 'Solicitudes pendientes', `${enProceso} en proceso`),
        this._homeKpi('acogidas-activas', Icons.home, 'blue', enAcogida.length, 'Animales en acogida', `${familiasLibres} familias libres`),
        this._homeKpi('adopciones', Icons.checkCircle, 'green', adopMes.cur, 'Adopciones este mes', `${adopMes.prev} el mes pasado`),
        this._homeKpi('actividad', Icons.alertTriangle, vencidos ? 'orange' : 'green', vencidos, 'Tareas vencidas', `${tareas.length} ${tareas.length === 1 ? 'abierta' : 'abiertas'}`)
      ],
      panels: [
        this._homePanel({ title: 'Cola de trabajo', sub: 'Solicitudes y vencimientos que requieren acción', body: this._accionListHtml(), wide: true }),
        ...(avisosAdopcion.length ? [this._homePanel({ title: 'Pruebas y seguimiento', sub: 'Pruebas de adaptación y seguimiento post-adopción pendientes', body: this._adopcionAvisosHtml(avisosAdopcion) })] : []),
        this._homePanel({ title: 'Acogidas y urgencias', sub: 'Seguimiento operativo del equipo', body: this._homeAnimalList(prioridad) }),
        this._homePanel({ title: 'Actividad reciente', sub: 'Últimos movimientos del equipo', body: this._homeActividadList(5) }),
        this._homePanel({ title: 'Accesos rápidos', sub: 'Operación diaria', body: this._homeQuick([
          { href: 'encuestas', label: 'Encuestas', icon: Icons.clipboard },
          { href: 'animales', label: 'Animales', icon: Icons.paw || Icons.heart },
          { href: 'acogidas', label: 'Acogidas', icon: Icons.home },
          { href: 'adopciones', label: 'Adopciones', icon: Icons.checkCircle },
          { href: 'socios', label: 'Socios', icon: Icons.users },
          { href: 'actividad', label: 'Actividad', icon: Icons.activity }
        ]) }),
        this._homePanel({ title: 'Solicitudes recientes', sub: 'Últimas entradas de las encuestas', body: this._recentListHtml(), full: true })
      ]
    });
  },

  _paintVoluntarioHome(el) {
    const animales = this.animales || [];
    const enAcogida = this._animalesEnAcogida();
    const disponibles = animales.filter(a => a.estado === 'disponible');
    const urgentes = animales.filter(a => this._esPrioritario(a));
    const tareas = (this.recordatorios || []).filter(r => !r.hecho);
    const vencidos = tareas.filter(r => (this._diasHasta(r.fecha) ?? 99) < 0).length;
    const nombre = this._nombreVisible(this.userProfile, typeof Auth !== 'undefined' ? Auth.currentUser : null);
    const fecha = this._fechaCorta(new Date(), false);
    el.innerHTML = this._homeShell({
      rol: 'voluntario', eyebrow: 'Voluntariado', nombre,
      sub: `${fecha} · ${urgentes.length} ${urgentes.length === 1 ? 'urgente' : 'urgentes'} y ${tareas.length} ${tareas.length === 1 ? 'tarea abierta' : 'tareas abiertas'}`,
      stats: [
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value${urgentes.length ? ' dash-hero-stat-value--alert' : ''}">${urgentes.length}</span><span class="dash-hero-stat-label">Urgentes</span></div>`,
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value">${enAcogida.length}</span><span class="dash-hero-stat-label">En acogida</span></div>`,
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value">${disponibles.length}</span><span class="dash-hero-stat-label">Disponibles</span></div>`,
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value${vencidos ? ' dash-hero-stat-value--alert' : ''}">${tareas.length}</span><span class="dash-hero-stat-label">Tareas</span></div>`
      ],
      actions: [
        `<a class="dash-hero-btn" href="#animales">${Icons.paw || Icons.heart} Ver animales</a>`,
        `<a class="dash-hero-btn dash-hero-btn--ghost" href="#actividad">${Icons.activity} Actividad</a>`,
        `<a class="dash-hero-btn dash-hero-btn--ghost" href="#reportes">${Icons.barChart} Reportes</a>`
      ],
      kpis: [
        this._homeKpi('animales', Icons.heart, 'blue', enAcogida.length, 'Animales en acogida', `${disponibles.length} disponibles`),
        this._homeKpi('animales', Icons.alertTriangle, 'orange', urgentes.length, 'Urgentes', 'Prioridad de acogida'),
        this._homeKpi('actividad', Icons.activity, 'green', tareas.length, 'Tareas abiertas', `${vencidos} ${vencidos === 1 ? 'vencida' : 'vencidas'}`),
        this._homeKpi('animales', Icons.paw || Icons.heart, 'green', animales.length, 'Animales en el refugio', 'Fichas activas')
      ],
      panels: [
        this._homePanel({ title: 'Prioridad de hoy', sub: 'Urgentes y animales en acogida', body: this._homeAnimalList([...urgentes, ...enAcogida]), wide: true }),
        this._homePanel({ title: 'Actividad reciente', sub: 'Últimos movimientos del equipo', body: this._homeActividadList(5) }),
        this._homePanel({ title: 'Accesos rápidos', sub: 'Tu trabajo diario', body: this._homeQuick([
          { href: 'animales', label: 'Animales', icon: Icons.paw || Icons.heart },
          { href: 'actividad', label: 'Actividad', icon: Icons.activity },
          { href: 'reportes', label: 'Reportes', icon: Icons.barChart }
        ]) })
      ]
    });
  },

  _paintTesoreriaHome(el) {
    const donMes = this._sumaMes(this.donaciones, d => d.fecha, d => d.importe);
    const gastoMes = this._sumaMes(this.gastos, g => g.fecha, g => g.importe);
    const balance = donMes.cur - gastoMes.cur;
    const bajo = (this.inventario || []).filter(it => this._bajoStock(it));
    const nombre = this._nombreVisible(this.userProfile, typeof Auth !== 'undefined' ? Auth.currentUser : null);
    const fecha = this._fechaCorta(new Date(), false);
    el.innerHTML = this._homeShell({
      rol: 'tesoreria', eyebrow: 'Tesorería', nombre,
      sub: `${fecha} · ${this._eur(donMes.cur)} donados y ${this._eur(gastoMes.cur)} gastados este mes`,
      stats: [
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value">${this._esc(this._eur(donMes.cur))}</span><span class="dash-hero-stat-label">Donado</span></div>`,
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value">${this._esc(this._eur(gastoMes.cur))}</span><span class="dash-hero-stat-label">Gastado</span></div>`,
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value${balance < 0 ? ' dash-hero-stat-value--alert' : ''}">${this._esc(this._eur(balance))}</span><span class="dash-hero-stat-label">Balance</span></div>`,
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value${bajo.length ? ' dash-hero-stat-value--alert' : ''}">${bajo.length}</span><span class="dash-hero-stat-label">Bajo mínimo</span></div>`
      ],
      actions: [
        `<a class="dash-hero-btn" href="#donaciones">${Icons.trendingUp} Donaciones</a>`,
        `<a class="dash-hero-btn dash-hero-btn--ghost" href="#almacen">${Icons.box} Almacén</a>`,
        `<a class="dash-hero-btn dash-hero-btn--ghost" href="#actividad">${Icons.activity} Actividad</a>`
      ],
      kpis: [
        this._homeKpi('donaciones', Icons.trendingUp, 'green', this._eur(donMes.cur), 'Donaciones este mes', `${donMes.prev.toFixed(2)} € el mes pasado`),
        this._homeKpi('donaciones', Icons.trendingUp, 'orange', this._eur(gastoMes.cur), 'Gastos este mes', `${gastoMes.prev.toFixed(2)} € el mes pasado`),
        this._homeKpi('donaciones', Icons.trendingUp, balance >= 0 ? 'green' : 'orange', this._eur(balance), 'Balance del mes', balance >= 0 ? 'Positivo' : 'Negativo'),
        this._homeKpi('almacen', Icons.box, bajo.length ? 'orange' : 'green', bajo.length, 'Artículos bajo mínimo', `${(this.inventario || []).length} ${(this.inventario || []).length === 1 ? 'artículo' : 'artículos'} en total`)
      ],
      panels: [
        this._homePanel({ title: 'Movimientos recientes', sub: 'Donaciones y gastos', body: this._homeFinanceList(7), wide: true }),
        this._homePanel({ title: 'Almacén bajo mínimo', sub: 'Repón antes de quedarte sin stock', body: this._homeStockList(6) }),
        this._homePanel({ title: 'Accesos rápidos', sub: 'Finanzas y recursos', body: this._homeQuick([
          { href: 'donaciones', label: 'Donaciones', icon: Icons.trendingUp },
          { href: 'almacen', label: 'Almacén', icon: Icons.box },
          { href: 'actividad', label: 'Actividad', icon: Icons.activity }
        ]) })
      ]
    });
  },

  _paintConsultaHome(el) {
    const animales = this.animales || [];
    const disponibles = animales.filter(a => a.estado === 'disponible');
    const enAcogida = this._animalesEnAcogida();
    const adoptados = animales.filter(a => a.estado === 'adoptado');
    const nombre = this._nombreVisible(this.userProfile, typeof Auth !== 'undefined' ? Auth.currentUser : null);
    const fecha = this._fechaCorta(new Date(), false);
    el.innerHTML = this._homeShell({
      rol: 'consulta', eyebrow: 'Consulta', nombre,
      sub: `${fecha} · Catálogo en solo lectura. Puedes consultar fichas, no editarlas.`,
      stats: [
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value">${animales.length}</span><span class="dash-hero-stat-label">Animales</span></div>`,
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value">${disponibles.length}</span><span class="dash-hero-stat-label">Disponibles</span></div>`,
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value">${enAcogida.length}</span><span class="dash-hero-stat-label">En acogida</span></div>`,
        `<div class="dash-hero-stat"><span class="dash-hero-stat-value">${adoptados.length}</span><span class="dash-hero-stat-label">Adoptados</span></div>`
      ],
      actions: [`<a class="dash-hero-btn" href="#animales">${Icons.paw || Icons.heart} Ver animales</a>`],
      kpis: [
        this._homeKpi('animales', Icons.paw || Icons.heart, 'green', animales.length, 'Fichas de animales', 'Catálogo completo'),
        this._homeKpi('animales', Icons.checkCircle, 'green', disponibles.length, 'Disponibles', 'Buscan hogar'),
        this._homeKpi('animales', Icons.home, 'blue', enAcogida.length, 'En acogida', 'Seguimiento temporal'),
        this._homeKpi('animales', Icons.heart, 'orange', adoptados.length, 'Adoptados', 'Con su familia')
      ],
      panels: [
        this._homePanel({ title: 'Fichas disponibles', sub: 'Animales que buscan hogar', body: this._homeConsultaGrid(6), full: true }),
        this._homePanel({ title: 'Acceso de consulta', sub: 'Solo lectura', body: `<p class="home-note">Tu cuenta puede consultar el catálogo y las fichas de los animales, pero no crear, editar ni eliminar registros. Si necesitas colaborar, pide a administración que amplíe tu rol.</p>`, full: true })
      ]
    });
  },

  // Serie mensual de los ultimos 12 meses para cualquier lista (solicitudes,
  // procesos de adopcion o casos de acogida).
  _seriePorFecha(items, getFecha) {
    const months = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    const buckets = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
      buckets.push({
        key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'),
        label: months[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2),
        count: 0
      });
    }
    const idx = {};
    buckets.forEach((b, i) => idx[b.key] = i);
    (items || []).forEach(item => {
      const fecha = typeof getFecha === 'function' ? getFecha(item) : '';
      if (!fecha) return;
      const dt = new Date(String(fecha).replace(' ', 'T'));
      if (isNaN(dt.getTime())) return;
      const k = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
      if (k in idx) buckets[idx[k]].count++;
    });
    return buckets;
  },

  // Serie de solicitudes de los ultimos 12 meses (sin descartadas).
  _serieSolicitudes() {
    const activas = Object.entries(this.responses || {}).filter(([k]) => k !== 'voluntariado-solicitud').flatMap(([,v]) => v || []).filter(r =>
      this.getEstado(r.id, r._surveyId) !== 'descartada'
    );
    return this._seriePorFecha(activas, r => r.fecha_creacion);
  },

  _diasDesde(fecha) {
    const dt = new Date(String(fecha || '').replace(' ', 'T'));
    if (isNaN(dt.getTime())) return null;
    const hoy = new Date();
    dt.setHours(0, 0, 0, 0);
    hoy.setHours(0, 0, 0, 0);
    return Math.round((hoy - dt) / 86400000);
  },

  // Sparkline SVG minima (sin librerias) para las tarjetas KPI.
  _sparkline(values, w, h) {
    const v = (values || []).map(n => Number(n) || 0);
    if (!v.length) return '';
    const W = w || 96, H = h || 30, max = Math.max(...v, 1);
    const step = v.length > 1 ? (W - 4) / (v.length - 1) : 0;
    const pts = v.map((n, i) => `${(2 + i * step).toFixed(1)},${(H - 3 - (n / max) * (H - 6)).toFixed(1)}`).join(' ');
    // Área bajo la línea (sin comas: el test cuenta los puntos de la polilínea).
    const area = `M2 ${H - 3} ` + v.map((n, i) => `L${(2 + i * step).toFixed(1)} ${(H - 3 - (n / max) * (H - 6)).toFixed(1)}`).join(' ') + ` L${(2 + (v.length - 1) * step).toFixed(1)} ${H - 3} Z`;
    return `<svg class="dash-spark-svg" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="dashSparkFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1FC95B" stop-opacity="0.22"/><stop offset="100%" stop-color="#1FC95B" stop-opacity="0"/></linearGradient></defs><path class="dash-spark-area" d="${area}"/><polyline points="${pts}"/></svg>`;
  },

  // Grafico de area con lineas guia y puntos con tooltip nativo.
  _chartSvg(buckets, opts) {
    const o = opts || {};
    const unit = o.unit || 'solicitud';
    const plural = o.plural || (unit === 'solicitud' ? 'solicitudes' : unit + 's');
    const label = o.label || 'Solicitudes de los ultimos 12 meses';
    const W = 560, H = 210, P = 16;
    const max = Math.max(...buckets.map(b => b.count), 1);
    const x = i => buckets.length > 1 ? P + i * (W - 2 * P) / (buckets.length - 1) : W / 2;
    const y = n => H - P - (n / max) * (H - 2 * P);
    const pts = buckets.map((b, i) => `${x(i).toFixed(1)},${y(b.count).toFixed(1)}`).join(' ');
    const area = `${P},${H - P} ${pts} ${W - P},${H - P}`;
    const grid = [0.25, 0.5, 0.75, 1].map(f => {
      const gy = (H - P - f * (H - 2 * P)).toFixed(1);
      return `<line class="dash-chart-grid" x1="${P}" x2="${W - P}" y1="${gy}" y2="${gy}"/>`;
    }).join('');
    return `<div class="dash-chart-wrap"><svg class="dash-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${this._esc(label)}">
      <defs><linearGradient id="dashAreaFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1FC95B" stop-opacity="0.35"/><stop offset="100%" stop-color="#1FC95B" stop-opacity="0"/></linearGradient></defs>
      ${grid}
      <polygon class="dash-chart-area" points="${area}"/>
      <polyline class="dash-chart-line" points="${pts}"/>
      ${buckets.map((b, i) => `<circle class="dash-chart-dot" data-label="${this._esc(b.label)}" data-count="${b.count}" data-unit="${this._esc(unit)}" data-plural="${this._esc(plural)}" cx="${x(i).toFixed(1)}" cy="${y(b.count).toFixed(1)}" r="4.5" tabindex="0" role="button" aria-label="${this._esc(b.label)}: ${b.count} ${this._esc(b.count === 1 ? unit : plural)}" data-action="_chartTip" data-pass="el"><title>${this._esc(b.label)}: ${b.count}</title></circle>`).join('')}
    </svg>
    <div class="dash-chart-tooltip" id="dash-chart-tooltip" aria-live="polite"></div>
    <div class="dash-chart-labels">${buckets.map(b => `<span class="dash-chart-label">${b.label}</span>`).join('')}</div>
  </div>`;
  },

  // Grafico comparativo de varias series mensuales. Cada linea mantiene sus
  // propios puntos y el tooltip indica la encuesta ademas del mes.
  _multiChartSvg(series, opts) {
    const o = opts || {};
    const base = (series[0] && series[0].buckets) || [];
    const W = 620, H = 230, P = 20;
    const max = Math.max(1, ...series.flatMap(s => (s.buckets || []).map(b => b.count)));
    const x = i => base.length > 1 ? P + i * (W - 2 * P) / (base.length - 1) : W / 2;
    const y = n => H - P - (n / max) * (H - 2 * P);
    const grid = [0.25, 0.5, 0.75, 1].map(f => {
      const gy = (H - P - f * (H - 2 * P)).toFixed(1);
      return `<line class="dash-chart-grid" x1="${P}" x2="${W - P}" y1="${gy}" y2="${gy}"/>`;
    }).join('');
    const lines = series.map(s => {
      const pts = s.buckets.map((b, i) => `${x(i).toFixed(1)},${y(b.count).toFixed(1)}`).join(' ');
      const dots = s.buckets.map((b, i) => `<circle class="dash-multichart-dot" data-label="${this._esc(b.label)} · ${this._esc(s.short)}" data-count="${b.count}" data-unit="solicitud" data-plural="solicitudes" cx="${x(i).toFixed(1)}" cy="${y(b.count).toFixed(1)}" r="3.8" tabindex="0" role="button" style="stroke:${s.color}" aria-label="${this._esc(b.label)} · ${this._esc(s.short)}: ${b.count} ${b.count === 1 ? 'solicitud' : 'solicitudes'}" data-action="_chartTip" data-pass="el"><title>${this._esc(s.short)} · ${this._esc(b.label)}: ${b.count}</title></circle>`).join('');
      return `<polyline class="dash-multichart-line" points="${pts}" style="stroke:${s.color}"/>${dots}`;
    }).join('');
    return `<div class="dash-chart-wrap">
      <div class="dash-multichart-legend">${series.map(s => `<span class="dash-multichart-key"><span class="dash-multichart-swatch" style="background:${s.color}"></span>${this._esc(s.short)}</span>`).join('')}</div>
      <svg class="dash-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${this._esc(o.label || 'Evolución mensual por encuesta')}">
        ${grid}${lines}
      </svg>
      <div class="dash-chart-tooltip" id="dash-chart-tooltip" aria-live="polite"></div>
      <div class="dash-chart-labels">${base.map(b => `<span class="dash-chart-label">${b.label}</span>`).join('')}</div>
    </div>`;
  },

  _chartTip(dot) {
    const tip = document.getElementById('dash-chart-tooltip');
    if (!tip || !dot) return;
    const label = dot.getAttribute('data-label') || '';
    const count = dot.getAttribute('data-count') || '0';
    const unit = dot.getAttribute('data-unit') || 'solicitud';
    const plural = dot.getAttribute('data-plural') || 'solicitudes';
    const n = parseInt(count, 10) || 0;
    tip.textContent = label + ': ' + n + ' ' + (n === 1 ? unit : plural);
    tip.classList.add('is-visible');
    const wrap = dot.closest('.dash-chart-wrap');
    const r = dot.getBoundingClientRect();
    const wr = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0 };
    tip.style.left = (r.left - wr.left + r.width / 2) + 'px';
    tip.style.top = (r.top - wr.top - 6) + 'px';
  },
  _chartTipHide() {
    const tip = document.getElementById('dash-chart-tooltip');
    if (tip) tip.classList.remove('is-visible');
  },

  // Etapas del embudo (compartidas por el donut y por _funnelAdopcion).
  _funnelStages() {
    const acts = Object.entries(this.responses || {}).filter(([k]) => k !== 'voluntariado-solicitud').flatMap(([,v]) => v || []).filter(r => this.getEstado(r.id, r._surveyId) !== 'descartada');
    const st = (e) => acts.filter(r => this.getEstado(r.id, r._surveyId) === e).length;
    return [
      ['Pendientes', st('pendiente'), '#9aa0a6'],
      ['En proceso', st('en_proceso'), '#3498db'],
      ['Aprobadas', st('aprobada'), '#1FC95B'],
      ['Adoptados', (this.animales || []).filter(a => a.estado === 'adoptado').length, '#0A431E']
    ];
  },

  // conic-gradient con los tramos del embudo (sin dependencias).
  _donaGradiente(stages) {
    const total = (stages || []).reduce((a, s) => a + (Number(s[1]) || 0), 0);
    if (!total) return 'conic-gradient(var(--gray-200) 0% 100%)';
    let acc = 0;
    const parts = [];
    (stages || []).forEach(([, n, color]) => {
      const p = (Number(n) || 0) / total * 100;
      if (p <= 0) return;
      parts.push(`${color} ${acc.toFixed(2)}% ${(acc + p).toFixed(2)}%`);
      acc += p;
    });
    if (acc < 100) parts.push(`var(--gray-200) ${acc.toFixed(2)}% 100%`);
    return `conic-gradient(${parts.join(', ')})`;
  },

  _recentItems(max) {
    const all = [];
    this.surveys.forEach(s => {
      if (s.id === 'voluntariado-solicitud') return;
      (this.responses[s.id] || []).forEach(r => {
        // Las descartadas solo se ven en la pantalla Descartes.
        if (this.getEstado(r.id, s.id) === 'descartada') return;
        all.push({ ...r, _survey: s.name, _surveyId: s.id });
      });
    });
    all.sort((a, b) => (b.fecha_creacion || '').localeCompare(a.fecha_creacion || ''));
    return all.slice(0, max || 5);
  },

  _recentListHtml() {
    const items = this._recentItems(5);
    if (!items.length) return `<div class="dash-action-empty">Sin solicitudes todavia</div>`;
    const pageMap = { 'pre-adopcion-perros': 'encuestas-perros', 'pre-adopcion-gatos': 'encuestas-gatos', 'pre-acogida': 'encuestas-acogida' };
    return items.map(r => {
      const e = this.getEstado(r.id, r._surveyId);
      const page = pageMap[r._surveyId] || 'dashboard';
      const nombre = (((r.nombre || '') + ' ' + (r.apellidos || '')).trim()) || 'Sin nombre';
      const inicial = nombre.charAt(0).toUpperCase();
      const d = r.fecha_creacion ? this._fmtFecha(r.fecha_creacion) : '';
      return `<a class="dash-recent-row" href="#${page}">
        <span class="dash-recent-avatar">${this._esc(inicial)}</span>
        <span class="dash-recent-main"><span class="dash-recent-name">${this._esc(nombre)}</span><span class="dash-recent-survey">${this._esc(r._survey || '')}</span></span>
        <span class="estado-badge ${e}">${this._esc(this._estadoLabel(e))}</span>
        <span class="dash-recent-date">${this._esc(d)}</span>
      </a>`;
    }).join('');
  },

  _accionListHtml() {
    const puede = (p) => (typeof this.puedeAccederPagina === 'function' ? this.puedeAccederPagina(p) : true);
    const puedeEdit = (m) => (typeof this.puedeEditar === 'function' ? this.puedeEditar(m) : true);
    const canVerEncuestas = puede('encuestas') || puede('encuestas-perros') || puede('encuestas-gatos') || puede('encuestas-acogida');
    const canVerSocios = puede('socios');
    const canToggleRecordatorio = puedeEdit('reportes') || puedeEdit('actividad');
    let items = this._accionItems(6);
    items = items.filter(it => {
      if (it.kind === 'vencimiento') return true;
      if (it.kind === 'socio_solicitud') return canVerSocios;
      return canVerEncuestas;
    });
    if (!items.length) return `<div class="dash-action-empty">No hay acciones pendientes para tu rol.</div>`;
    return items.map(it => {
      if (it.kind === 'vencimiento') {
        const e = this._estadoRecordatorio({ fecha: it.fecha, hecho: false });
        const action = canToggleRecordatorio ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="toggleRecordatorio" data-arg0="${this._esc(it.ref.id)}">Hecho</button>` : `<span class="dash-action-wait">${this._esc(e.label)}</span>`;
        return `<div class="dash-action">
          <span class="dash-action-icon orange">${Icons.clock}</span>
          <span class="dash-action-main"><span class="dash-action-title">${this._esc(it.titulo)}</span><span class="dash-action-sub">Vencimiento · ${this._esc(e.label)} · ${this._esc(this._autorRecordatorio(it.ref))}</span></span>
          ${action}
        </div>`;
      }
      if (it.kind === 'socio_solicitud') {
        return `<div class="dash-action" role="button" tabindex="0" aria-label="Abrir solicitud de socio de ${this._esc(it.nombre || 'socio')}" data-action="notifGo" data-arg0="socios-solicitudes">
          <span class="dash-action-icon">${Icons.users}</span>
          <span class="dash-action-main"><span class="dash-action-title">${this._esc(it.nombre)}</span><span class="dash-action-sub">${this._esc(it.survey)}</span></span>
          <span class="dash-action-meta"><span class="estado-badge pendiente">Pendiente</span><span class="dash-action-wait">${this._diasEspera(it.fecha)}</span></span>
          <span class="dash-action-chevron">${Icons.chevronRight}</span>
        </div>`;
      }
      if (!canVerEncuestas) return '';
      return `<div class="dash-action" role="button" tabindex="0" aria-label="Abrir cuestionario de ${this._esc(it.nombre || 'solicitud')}" data-action="openCuestionarioEnPagina" data-arg0="${it.surveyId}" data-arg1="${it.id}">
        <span class="dash-action-icon">${Icons.clipboard}</span>
        <span class="dash-action-main"><span class="dash-action-title">${this._esc(it.nombre)}</span><span class="dash-action-sub">${this._esc(it.survey)}</span></span>
        <span class="dash-action-meta"><span class="estado-badge ${this._estadoCls(it.estado)}">${this._estadoLabel(it.estado)}</span><span class="dash-action-wait">${this._diasEspera(it.fecha)}</span></span>
        <span class="dash-action-chevron">${Icons.chevronRight}</span>
      </div>`;
    }).join('');
  },

  // Avisos compactos de adopciones abiertas: prueba de adaptación sin cerrar
  // y primer hito de seguimiento pendiente. Solo se calculan con las dos
  // listas cargadas para no inventar pendientes mientras llegan los datos.
  _adopcionAvisos(max) {
    const puede = (p) => (typeof this.puedeAccederPagina === 'function' ? this.puedeAccederPagina(p) : true);
    if (!puede('adopciones')) return [];
    if (!this._loaded || !this._loaded.adopciones || !this._loaded.seguimientos) return [];
    const avisos = [];
    (this.adopciones || []).forEach(p => {
      if (!p || !p.id || this._adopcionCerrada(p)) return;
      const animal = p.animal || 'Animal';
      const adoptante = p.adoptante || 'Sin adoptante';
      if (p.fase === 'Prueba') {
        const registrada = this._pruebaRegistrada(p.id);
        const vence = p.fecha_entrega ? this._sumaMeses(p.fecha_entrega, 1) : '';
        const dias = this._diasHasta(vence);
        const vencida = !registrada && dias !== null && dias < 0;
        avisos.push({
          id: p.id,
          prioridad: registrada || vencida ? 0 : 1,
          fecha: vence,
          titulo: registrada ? 'Prueba registrada, pendiente de cerrar' : (vencida ? 'Prueba de adaptación vencida' : 'Prueba de adaptación pendiente'),
          sub: animal + ' · ' + adoptante + (vencida ? ' · plazo superado desde ' + this._fmtFecha(vence) : (vence ? ' · hasta ' + this._fmtFecha(vence) : ' · sin fecha de entrega')),
          badge: registrada ? 'Por cerrar' : (vencida ? 'Vencida' : 'En curso'),
          badgeCls: registrada ? 'en_proceso' : (vencida ? 'descartada' : 'pendiente'),
          icon: registrada ? Icons.checkCircle : Icons.calendar
        });
        return;
      }
      if (p.fase === 'Seguimiento') {
        const pendiente = this._seguimientoHitos(p).find(h => !h.hecho);
        if (!pendiente) return;
        const dias = this._diasHasta(pendiente.fecha);
        const vencido = dias !== null && dias < 0;
        avisos.push({
          id: p.id,
          prioridad: vencido ? 0 : 1,
          fecha: pendiente.fecha || '',
          titulo: 'Seguimiento ' + pendiente.etiqueta + ' pendiente',
          sub: animal + ' · ' + adoptante + (pendiente.fecha ? ' · ' + (vencido ? 'desde ' : 'previsto para ') + this._fmtFecha(pendiente.fecha) : ' · sin fecha de entrega'),
          badge: vencido ? 'Vencido' : 'Pendiente',
          badgeCls: vencido ? 'descartada' : 'pendiente',
          icon: Icons.calendar
        });
      }
    });
    avisos.sort((a, b) => a.prioridad - b.prioridad || String(a.fecha || '9999').localeCompare(String(b.fecha || '9999')));
    return avisos.slice(0, max || 5);
  },

  _adopcionAvisosHtml(avisos) {
    const list = avisos || [];
    if (!list.length) return `<div class="dash-action-empty">Sin pruebas ni seguimientos pendientes.</div>`;
    return list.map(a => `<div class="dash-action" role="button" tabindex="0" aria-label="Abrir caso: ${this._esc(a.titulo)}" data-action="openAdopcionFicha" data-arg0="${this._esc(a.id)}">
      <span class="dash-action-icon ${a.prioridad === 0 ? 'orange' : ''}">${a.icon}</span>
      <span class="dash-action-main"><span class="dash-action-title">${this._esc(a.titulo)}</span><span class="dash-action-sub">${this._esc(a.sub)}</span></span>
      <span class="dash-action-meta"><span class="estado-badge ${a.badgeCls}">${this._esc(a.badge)}</span></span>
      <span class="dash-action-chevron">${Icons.chevronRight}</span>
    </div>`).join('');
  },

  // Texto de variacion mes actual vs anterior.
  _deltaInfo(cur, prev) {
    const d = (Number(cur) || 0) - (Number(prev) || 0);
    if (!d) return { cls: 'flat', text: 'sin cambios' };
    return { cls: d > 0 ? 'up' : 'down', text: (d > 0 ? '+' : '') + d };
  },

  _saludo(hora) {
    const h = Number.isFinite(hora) ? hora : new Date().getHours();
    if (h < 6) return 'Buenas noches';
    if (h < 13) return 'Buenos días';
    if (h < 20) return 'Buenas tardes';
    return 'Buenas noches';
  },

  _eur(n) {
    return (Number(n) || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  },

  _buildBarChart() {
    const now = new Date();
    const buckets = this._serieSolicitudes();
    const curKey = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
    const max = Math.max(...buckets.map(b => b.count), 1);
    return `<div class="bar-chart">${buckets.map(b=>{const h=(b.count/max*120);return`<div class="bar-chart-col"><div class="bar-chart-value">${b.count}</div><div class="bar-chart-bar" style="height:${h}px${b.key===curKey?';background:var(--primary-hover)':''}"><span class="bar-tooltip">${b.label}: ${b.count}</span></div><span class="bar-chart-label">${b.label}</span></div>`;}).join('')}</div>`;
  },

  _recentRows() {
    const pageMap={'pre-adopcion-perros':'encuestas-perros','pre-adopcion-gatos':'encuestas-gatos','pre-acogida':'encuestas-acogida'};
    return this._recentItems(5).map(r=>{const e=this.getEstado(r.id, r._surveyId);const d=r.fecha_creacion?this._fmtFecha(r.fecha_creacion):'';const page=pageMap[r._surveyId]||'dashboard';return`<tr style="cursor:pointer" data-action="goHash" data-arg0="${page}"><td>${this._esc(r.nombre||'')} ${this._esc(r.apellidos||'')}</td><td>${this._esc(r._survey)}</td><td><span class="estado-badge ${e}">${e}</span></td><td>${d}</td></tr>`;}).join('');
  },

  // Conteo/suma por mes natural (actual vs anterior) para KPIs.
  _cuentaMes(items, getFecha) {
    const now = new Date();
    const cur = { y: now.getFullYear(), m: now.getMonth() };
    const pv = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prev = { y: pv.getFullYear(), m: pv.getMonth() };
    let c = 0, p = 0;
    (items || []).forEach(it => {
      const f = getFecha(it);
      if (!f) return;
      const d = new Date(String(f).replace(' ', 'T'));
      if (isNaN(d.getTime())) return;
      if (d.getFullYear() === cur.y && d.getMonth() === cur.m) c++;
      else if (d.getFullYear() === prev.y && d.getMonth() === prev.m) p++;
    });
    return { cur: c, prev: p };
  },

  _sumaMes(items, getFecha, getEuros) {
    const now = new Date();
    const cur = { y: now.getFullYear(), m: now.getMonth() };
    const pv = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prev = { y: pv.getFullYear(), m: pv.getMonth() };
    let c = 0, p = 0;
    (items || []).forEach(it => {
      const f = getFecha(it);
      if (!f) return;
      const d = new Date(String(f).replace(' ', 'T'));
      if (isNaN(d.getTime())) return;
      const v = parseFloat(String(getEuros(it)).replace(',', '.')) || 0;
      if (d.getFullYear() === cur.y && d.getMonth() === cur.m) c += v;
      else if (d.getFullYear() === prev.y && d.getMonth() === prev.m) p += v;
    });
    return { cur: c, prev: p };
  },

  _deltaTexto(cur, prev) {
    if (cur === prev) return 'igual que el mes pasado';
    const d = cur - prev;
    return (d > 0 ? '+' : '') + d + ' vs mes pasado';
  },

  // Cola unica de accion: vencidos primero, luego por antiguedad.
  _accionItems(max) {
    const items = [];
    (this.recordatorios || []).forEach(r => {
      if (r.hecho) return;
      items.push({ kind: 'vencimiento', fecha: r.fecha || '', titulo: r.titulo || 'Recordatorio', ref: r });
    });
    (this.surveys || []).forEach(s => {
      if (s.id === 'voluntariado-solicitud') return;
      (this.responses[s.id] || []).forEach(r => {
        const e = this.getEstado(r.id, s.id);
        if (e !== 'pendiente' && e !== 'en_proceso') return;
        items.push({ kind: 'solicitud', fecha: r.fecha_creacion || '', nombre: (((r.nombre || '') + ' ' + (r.apellidos || '')).trim()), survey: s.name, surveyId: s.id, id: r.id, estado: e });
      });
    });
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const t0 = hoy.getTime();
    const t = (x) => { const d = new Date(String(x.fecha || '').replace(' ', 'T')).getTime(); return isNaN(d) ? Infinity : d; };
    items.sort((a, b) => {
      const ao = a.kind === 'vencimiento' && t(a) < t0, bo = b.kind === 'vencimiento' && t(b) < t0;
      if (ao !== bo) return ao ? -1 : 1;
      return t(a) - t(b);
    });
    return items.slice(0, max || 8);
  },

  _accionRows() {
    const items = this._accionItems(8);
    if (!items.length) return `<tr><td colspan="3" style="text-align:center;color:var(--gray-400);padding:16px">Todo al día</td></tr>`;
    return items.map(it => {
      if (it.kind === 'vencimiento') {
        const e = this._estadoRecordatorio({ fecha: it.fecha, hecho: false });
        return `<tr><td>${this._esc(it.titulo)}<div style="font-size:var(--text-xs);color:var(--gray-500)">Vencimiento · ${this._esc(this._autorRecordatorio(it.ref))}</div></td><td><span class="estado-badge ${e.cls}">${e.label}</span></td><td style="white-space:nowrap"><button type="button" class="btn btn-outline-green btn-sm" data-action="toggleRecordatorio" data-arg0="${this._esc(it.ref.id)}">Hecho</button></td></tr>`;
      }
      if (it.kind === 'socio_solicitud') {
        return `<tr style="cursor:pointer" data-action="notifGo" data-arg0="socios-solicitudes"><td>${this._esc(it.nombre)}<div style="font-size:var(--text-xs);color:var(--gray-500)">${this._esc(it.survey)}</div></td><td><span class="estado-badge pendiente">Pendiente</span></td><td>${this._diasEspera(it.fecha)}</td></tr>`;
      }
      return `<tr style="cursor:pointer" data-action="openCuestionarioEnPagina" data-arg0="${it.surveyId}" data-arg1="${it.id}"><td>${this._esc(it.nombre)}<div style="font-size:var(--text-xs);color:var(--gray-500)">${this._esc(it.survey)}</div></td><td><span class="estado-badge ${this._estadoCls(it.estado)}">${this._estadoLabel(it.estado)}</span></td><td>${this._diasEspera(it.fecha)}</td></tr>`;
    }).join('');
  },

  _summaryBarRows(rows) {
    const max = Math.max(...rows.map(r => r.n || 0), 1);
    return `<div style="display:flex;flex-direction:column;gap:10px">${rows.map(r => `
      <div style="display:flex;align-items:center;gap:10px">
        <div style="width:120px;min-width:0;font-size:.78rem;color:var(--gray-600);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${this._esc(r.label)}</div>
        <div style="flex:1;background:var(--gray-100);border-radius:6px;height:22px;overflow:hidden"><div style="width:${Math.max(r.n ? 4 : 0, Math.round((r.n||0)/max*100))}%;background:${r.color || 'var(--primary)'};height:100%;border-radius:6px;transition:width .3s"></div></div>
        <div style="width:34px;text-align:right;font-weight:800;color:var(--gray-800)">${r.n || 0}</div>
      </div>`).join('')}</div>`;
  },

  _funnelAdopcion() {
    const stages = this._funnelStages();
    const max = Math.max(...stages.map(s => s[1]), 1);
    return stages.map(([label, n, color]) => `<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><div style="width:92px;font-size:.78rem;color:var(--gray-600)">${label}</div><div style="flex:1;background:var(--gray-100);border-radius:6px;height:22px"><div style="width:${Math.round(n / max * 100)}%;background:${color};height:100%;border-radius:6px"></div></div><div style="width:34px;text-align:right;font-weight:800">${n}</div></div>`).join('');
  },

  _diasEspera(fecha) {
    if (!fecha) return '—';
    const m = String(fecha).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '—';
    const t = new Date(+m[1], +m[2] - 1, +m[3]);
    if (isNaN(t.getTime())) return '—';
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const d = Math.floor((hoy - t) / 86400000);
    return d <= 0 ? 'hoy' : (d === 1 ? '1 día' : d + ' días');
  },

  // ==================== ALERTAS DEL TOPBAR ====================
  // La campana agrupa dos avisos que ya viven en memoria: solicitudes de
  // encuesta recibidas hoy y recordatorios abiertos. No hay push ni cron:
  // se actualiza al cargar datos o al pulsar actualizar.
  _puedeVerEncuestasAlertas() {
    const puede = (p) => (typeof this.puedeAccederPagina === 'function' ? this.puedeAccederPagina(p) : false);
    return puede('encuestas') || puede('encuestas-perros') || puede('encuestas-gatos') || puede('encuestas-acogida');
  },

  _puedeGestionarRecordatorios() {
    const rol = typeof this._rolActual === 'function' ? this._rolActual() : 'consulta';
    if (rol !== 'admin' && rol !== 'coordinador' && rol !== 'voluntario') return false;
    if (typeof this._puedeCargarListaKey === 'function' && !this._puedeCargarListaKey('recordatorios')) return false;
    return true;
  },

  _puedeBorrarRecordatorios() {
    const rol = typeof this._rolActual === 'function' ? this._rolActual() : 'consulta';
    return rol === 'admin' || rol === 'coordinador';
  },

  // Fecha local en AAAA-MM-DD. Acepta ISO, Date, dd/mm/aaaa y dd-mm-aaaa.
  // Se usa para comparar "hoy" sin que la zona horaria cambie el día.
  _fechaDia(v) {
    if (v instanceof Date) {
      if (isNaN(v.getTime())) return '';
      const pad = n => String(n).padStart(2, '0');
      return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
    }
    if (v === undefined || v === null) return '';
    const s = String(v).trim();
    if (!s) return '';
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
    if (m) return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
    if (m) return `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
    return '';
  },

  _esHoy(v) {
    const dia = this._fechaDia(v);
    return !!dia && dia === this._fechaDia(new Date());
  },

  _alertasEncuestasHoy() {
    const puede = (p) => (typeof this.puedeAccederPagina === 'function' ? this.puedeAccederPagina(p) : false);
    const canEnc = this._puedeVerEncuestasAlertas();
    const defs = [
      { surveyId: 'pre-adopcion-perros', page: 'encuestas-perros', label: 'Pre-adopción perros', icon: 'dog', ok: canEnc },
      { surveyId: 'pre-adopcion-gatos', page: 'encuestas-gatos', label: 'Pre-adopción gatos', icon: 'cat', ok: canEnc },
      { surveyId: 'pre-acogida', page: 'encuestas-acogida', label: 'Solicitudes de acogida', icon: 'home', ok: canEnc },
      { surveyId: 'voluntariado-solicitud', page: 'voluntarios-solicitudes', label: 'Solicitudes de voluntariado', icon: 'users', ok: puede('voluntarios') }
    ];
    return defs.filter(d => d.ok).map(d => {
      const lista = (this.responses && this.responses[d.surveyId]) || [];
      const count = lista.filter(r => r && this.getEstado(r.id, d.surveyId) !== 'descartada' && this._esHoy(r.fecha_creacion)).length;
      return { ...d, count };
    }).filter(d => d.count > 0);
  },

  _alertasSociosHoy() {
    const puede = (p) => (typeof this.puedeAccederPagina === 'function' ? this.puedeAccederPagina(p) : false);
    if (!puede('socios')) return [];
    const estadoDe = (s) => (typeof this._socioEstado === 'function') ? this._socioEstado(s) : String(s?.estado || (s?.activo ? 'ACTIVO' : 'BAJA')).toUpperCase();
    const fechaDe = (s) => s?.fecha_solicitud || s?.fecha_registro || s?.fecha_creacion || s?.fecha_alta || '';
    const pendientes = (this.socios || []).filter(s => estadoDe(s) === 'SOLICITUD');
    const hoy = pendientes.filter(s => this._esHoy(fechaDe(s))).length;
    if (!pendientes.length) return [];
    return [{ page: 'socios-solicitudes', label: 'Solicitudes de socio', icon: 'users', count: hoy, pending: pendientes.length }];
  },

  _alertasRecordatorios() {
    if (!this._puedeGestionarRecordatorios()) return [];
    return (this.recordatorios || [])
      .filter(r => r && !r.hecho)
      .slice()
      .sort((a, b) => this._compararRecordatorios(a, b));
  },

  _compararRecordatorios(a, b) {
    const da = this._diasHasta(a && a.fecha);
    const db = this._diasHasta(b && b.fecha);
    if (da === null && db !== null) return 1;
    if (da !== null && db === null) return -1;
    if (da !== db) return (da ?? 0) - (db ?? 0);
    return String((a && a.titulo) || '').localeCompare(String((b && b.titulo) || ''), 'es');
  },

  _recordatoriosUrgentes() {
    return this._alertasRecordatorios().filter(r => {
      const d = this._diasHasta(r.fecha);
      return d !== null && d <= 0;
    });
  },

  _scheduleTopbarAlerts() {
    if (typeof document === 'undefined' || this._notifTimer) return;
    this._notifTimer = setTimeout(() => {
      this._notifTimer = null;
      if (typeof this._renderTopbarAlerts === 'function') this._renderTopbarAlerts();
    }, 50);
  },

  _renderTopbarAlerts() {
    if (typeof document === 'undefined') return;
    const wrap = document.getElementById('notif-wrap');
    const btn = document.getElementById('notif-btn');
    const panel = document.getElementById('notif-panel');
    if (!wrap || !btn || !panel) return;
    const puede = (p) => (typeof this.puedeAccederPagina === 'function' ? this.puedeAccederPagina(p) : false);
    const visible = this._puedeVerEncuestasAlertas() || this._puedeGestionarRecordatorios() || puede('socios') || puede('voluntarios');
    wrap.hidden = !visible;
    if (!visible) { this.closeNotifPanel(); return; }
    const encuestas = this._alertasEncuestasHoy();
    const sociosAlertas = this._alertasSociosHoy();
    const recordatorios = this._alertasRecordatorios();
    const totalEncuestas = encuestas.reduce((n, s) => n + s.count, 0);
    const totalSociosPend = sociosAlertas.reduce((n, s) => n + (s.pending || 0), 0);
    const totalUrgentes = this._recordatoriosUrgentes().length;
    const total = totalEncuestas + totalSociosPend + totalUrgentes;
    const badge = document.getElementById('notif-badge');
    if (badge) {
      badge.hidden = total <= 0;
      badge.textContent = total > 9 ? '9+' : String(total);
    }
    const etiqueta = total > 0 ? `Alertas, ${total} ${total === 1 ? 'pendiente' : 'pendientes'}` : 'Alertas';
    btn.setAttribute('aria-label', etiqueta);
    btn.title = etiqueta;
    panel.setAttribute('aria-label', etiqueta);
    panel.innerHTML = this._notifPanelHtml(encuestas, recordatorios, sociosAlertas);
    this.injectIcons();
  },

  _notifPanelHtml(encuestas, recordatorios, sociosAlertas) {
    const enc = encuestas || [];
    const recs = recordatorios || [];
    const socios = sociosAlertas || [];
    const totalEnc = enc.reduce((n, s) => n + s.count, 0);
    const totalSociosPend = socios.reduce((n, s) => n + (s.pending || 0), 0);
    const bloques = [];
    if (enc.length) {
      bloques.push(`<section class="notif-section">
        <div class="notif-section-head"><span>Encuestas nuevas hoy</span><span class="notif-pill">${totalEnc}</span></div>
        ${enc.map(s => `<button type="button" class="notif-item" data-action="notifGo" data-arg0="${this._esc(s.page)}">
          <span class="notif-icon">${Icons[s.icon] || Icons.clipboard}</span>
          <span class="notif-main"><span class="notif-title">${s.count} ${s.count === 1 ? 'nueva solicitud' : 'nuevas solicitudes'}</span><span class="notif-sub">${this._esc(s.label)} · hoy</span></span>
          <span class="notif-chevron">${Icons.chevronRight}</span>
        </button>`).join('')}
      </section>`);
    }
    if (socios.length) {
      bloques.push(`<section class="notif-section">
        <div class="notif-section-head"><span>Solicitudes de socios</span><span class="notif-pill">${totalSociosPend}</span></div>
        ${socios.map(s => {
          const n = s.count || 0;
          const pend = s.pending || 0;
          const title = n > 0 ? (n + ' ' + (n === 1 ? 'nueva solicitud' : 'nuevas solicitudes')) : (pend + ' ' + (pend === 1 ? 'solicitud pendiente' : 'solicitudes pendientes'));
          const sub = n > 0 ? (this._esc(s.label) + ' · hoy') : (this._esc(s.label) + ' · pendientes de revisar');
          return `<button type="button" class="notif-item" data-action="notifGo" data-arg0="${this._esc(s.page)}">
          <span class="notif-icon">${Icons[s.icon] || Icons.users}</span>
          <span class="notif-main"><span class="notif-title">${title}</span><span class="notif-sub">${sub}</span></span>
          <span class="notif-chevron">${Icons.chevronRight}</span>
        </button>`;
        }).join('')}
      </section>`);
    }
    if (this._puedeGestionarRecordatorios()) {
      const visibles = recs.slice(0, 4);
      bloques.push(`<section class="notif-section">
        <div class="notif-section-head"><span>Recordatorios</span><span class="notif-pill">${recs.length}</span></div>
        ${visibles.length ? visibles.map(r => {
          const e = this._estadoRecordatorio(r);
          return `<div class="notif-reminder">
            <button type="button" class="notif-check" data-action="toggleRecordatorio" data-arg0="${this._esc(r.id)}" title="Marcar como hecho" aria-label="Marcar ${this._esc(r.titulo || 'recordatorio')} como hecho">${Icons.check}</button>
            <button type="button" class="notif-main notif-main--button" data-action="showRecordatorioForm" data-arg0="${this._esc(r.id)}">
              <span class="notif-title">${this._esc(r.titulo || 'Recordatorio')}</span>
                             <span class="notif-sub">${this._esc(e.label)} · ${this._esc(this._autorRecordatorio(r))}</span>
               ${r.notas ? `<span class="notif-note">${this._esc(r.notas)}</span>` : ''}
            </button>
          </div>`;
        }).join('') : `<div class="notif-mini-empty">Sin recordatorios abiertos.</div>`}
        <div class="notif-footer">
          <button type="button" class="notif-footer-btn" data-action="openRecordatoriosManager">${Icons.calendar} Gestionar</button>
          <button type="button" class="notif-footer-btn notif-footer-btn--primary" data-action="showRecordatorioForm">${Icons.plus} Nuevo</button>
        </div>
      </section>`);
    }
    if (!bloques.length) {
      return `<div class="notif-empty">${Icons.checkCircle}<b>Todo al día</b><span>No hay solicitudes nuevas ni recordatorios pendientes.</span></div>`;
    }
    return bloques.join('');
  },

  toggleNotifPanel() {
    if (typeof document === 'undefined') return;
    const panel = document.getElementById('notif-panel');
    if (!panel) return;
    if (!panel.hidden) { this.closeNotifPanel(); return; }
    if (typeof this.closeTopbarMenu === 'function') this.closeTopbarMenu();
    this._renderTopbarAlerts();
    panel.hidden = false;
    const btn = document.getElementById('notif-btn');
    if (btn) btn.setAttribute('aria-expanded', 'true');
  },

  closeNotifPanel() {
    if (typeof document === 'undefined') return;
    const panel = document.getElementById('notif-panel');
    if (panel) panel.hidden = true;
    const btn = document.getElementById('notif-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  },

  toggleTopbarMenu() {
    if (typeof document === 'undefined') return;
    const panel = document.getElementById('topbar-menu');
    if (!panel) return;
    if (!panel.hidden) { this.closeTopbarMenu(); return; }
    this.closeNotifPanel();
    panel.hidden = false;
    const btn = document.getElementById('topbar-menu-btn');
    if (btn) btn.setAttribute('aria-expanded', 'true');
  },

  closeTopbarMenu(restoreFocus) {
    if (typeof document === 'undefined') return;
    const panel = document.getElementById('topbar-menu');
    if (panel) panel.hidden = true;
    const btn = document.getElementById('topbar-menu-btn');
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      if (restoreFocus) btn.focus();
    }
  },

  notifGo(page) {
    this.closeNotifPanel();
    if (page) location.hash = page;
  },

  openRecordatoriosManager() {
    if (!this._puedeGestionarRecordatorios()) {
      this.showSnackbar('Tu rol no tiene acceso a los recordatorios', 'warning');
      return;
    }
    this.closeNotifPanel();
    this.showInfoModal('Recordatorios', this._recordatoriosModalHtml());
    const body = document.getElementById('info-body');
    if (body) body.dataset.manager = 'recordatorios';
    this.injectIcons();
  },

  _recordatoriosModalHtml() {
    const abiertos = (this.recordatorios || [])
      .filter(r => r && !r.hecho)
      .slice()
      .sort((a, b) => this._compararRecordatorios(a, b));
    const hechos = (this.recordatorios || [])
      .filter(r => r && r.hecho)
      .slice()
      .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')) || String(b.creado || '').localeCompare(String(a.creado || '')));
    const puedeBorrar = this._puedeBorrarRecordatorios();
    const fila = (r, hecho) => {
      const e = hecho ? { label: 'Hecho' } : this._estadoRecordatorio(r);
      const dia = this._fechaDia(r.fecha);
      const fecha = dia ? this._fmtFecha(dia) : 'Sin fecha';
      const detalle = e.label === fecha ? fecha : e.label + ' · ' + fecha;
      return `<div class="rec-row${hecho ? ' rec-row--done' : ''}">
        <button type="button" class="rec-check" data-action="toggleRecordatorio" data-arg0="${this._esc(r.id)}" title="${hecho ? 'Reabrir' : 'Marcar como hecho'}" aria-label="${hecho ? 'Reabrir' : 'Marcar como hecho'}: ${this._esc(r.titulo || 'recordatorio')}">${hecho ? Icons.checkCircle : Icons.check}</button>
        <div class="rec-main"><div class="rec-title">${this._esc(r.titulo || 'Recordatorio')}</div><div class="rec-sub">${this._esc(detalle)}</div>${r.notas ? `<div class="rec-notes">${this._esc(r.notas)}</div>` : ''}<div class="rec-author">${this._esc(this._autorRecordatorio(r))}</div></div>
        <button type="button" class="rec-action" data-action="showRecordatorioForm" data-arg0="${this._esc(r.id)}" title="Editar" aria-label="Editar ${this._esc(r.titulo || 'recordatorio')}">${Icons.pencil}</button>
        ${puedeBorrar ? `<button type="button" class="rec-action rec-action--danger" data-action="deleteRecordatorio" data-arg0="${this._esc(r.id)}" title="Eliminar" aria-label="Eliminar ${this._esc(r.titulo || 'recordatorio')}">${Icons.trash}</button>` : ''}
      </div>`;
    };
    return `<div class="rec-manager">
      <div class="rec-manager-head">
        <div class="rec-manager-count"><b>${abiertos.length}</b> ${abiertos.length === 1 ? 'abierto' : 'abiertos'}${hechos.length ? ` · ${hechos.length} ${hechos.length === 1 ? 'hecho' : 'hechos'}` : ''}</div>
        <button type="button" class="btn btn-primary btn-sm" data-action="showRecordatorioForm">${Icons.plus} Nuevo</button>
      </div>
      <div class="rec-list">${abiertos.length ? abiertos.map(r => fila(r, false)).join('') : `<div class="rec-empty">${Icons.checkCircle}<span>No hay recordatorios abiertos.</span></div>`}</div>
      ${hechos.length ? `<div class="rec-section-title">Hechos recientes</div><div class="rec-list">${hechos.slice(0, 10).map(r => fila(r, true)).join('')}</div>` : ''}
      <p class="rec-note">${Icons.info} Los recordatorios son compartidos por el equipo y aparecen en la campana del panel.</p>
    </div>`;
  },

  _refreshRecordatoriosUI() {
    this._scheduleTopbarAlerts();
    if (typeof document === 'undefined') return;
    const home = document.getElementById('page-dashboard');
    if (home && home.classList.contains('active')) {
      try { this.renderDashboardHome(home); } catch (e) { /* la vista se repinta en el siguiente acceso */ }
    }
    const modal = document.getElementById('info-modal');
    const body = document.getElementById('info-body');
    if (modal && body && modal.style.display === 'flex' && body.dataset.manager === 'recordatorios') {
      body.innerHTML = this._recordatoriosModalHtml();
      this.injectIcons();
      try { this.aplicarPermisosUI(); } catch (e) { /* permisos ya aplicados */ }
    }
  },

  // ==================== RECORDATORIOS ====================
  _diasHasta(fecha) {
    if (!fecha) return null;
    const m = String(fecha).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const t = new Date(+m[1], +m[2] - 1, +m[3]);
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    return Math.round((t - hoy) / 86400000);
  },

  _autorRecordatorio(r) {
    const autor = r && (r.creado_por || r.creador || r.autor);
    const limpio = String(autor == null ? '' : autor).trim();
    return limpio ? 'Creado por ' + limpio : 'Autor no registrado';
  },

  _estadoRecordatorio(r) {
    if (!r) return { label: '—', cls: '' };
    if (r.hecho) return { label: 'Hecho', cls: 'aprobada' };
    const d = this._diasHasta(r.fecha);
    if (d === null) return { label: 'Sin fecha', cls: '' };
    if (d < 0) return { label: 'Vencido', cls: 'descartada' };
    if (d === 0) return { label: 'Hoy', cls: 'en_proceso' };
    // Más de dos meses: la fecha concreta se lee mejor que "En 400 días".
    if (d > 60) return { label: this._fmtFecha(this._fechaDia(r.fecha)), cls: '' };
    return { label: 'En ' + d + (d === 1 ? ' día' : ' días'), cls: '' };
  },

  showRecordatorioForm(id) {
    const r = id ? this._byId(this.recordatorios, id) : null;
    if (id && !r) {
      this.showSnackbar('Recordatorio no encontrado. Recarga e inténtalo de nuevo.', 'warning');
      return;
    }
    const editando = !!r;
    const titulo = r ? r.titulo || '' : '';
    const notas = r ? r.notas || '' : '';
    const fecha = r ? (this._fechaDia(r.fecha) || this._fechaDia(new Date())) : this._fechaDia(new Date());
    this.showFormModal(editando ? 'Editar recordatorio' : 'Nuevo recordatorio', `
      <form data-submit="saveRecordatorio">
      ${editando ? `<input type="hidden" id="rc-id" value="${this._esc(r.id)}">` : ''}
      <div class="form-group"><label for="rc-titulo">Título *</label><input type="text" id="rc-titulo" required placeholder="Ej: Vacuna anual Luna" value="${this._esc(titulo)}"></div>
      <div class="form-row"><div class="form-group"><label for="rc-fecha">Fecha *</label><input type="date" id="rc-fecha" required value="${this._esc(fecha)}"></div>
      <div class="form-group"><label for="rc-nota">Nota</label><input type="text" id="rc-nota" placeholder="Opcional" value="${this._esc(notas)}"></div></div>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar</button></div>
      </form>`);
  },

  _nuevoRecordatorio(titulo, fecha, notas) {
    return {
      id: 'rec_' + Date.now().toString(36),
      titulo,
      fecha,
      notas,
      hecho: false,
      creado: new Date().toISOString(),
      creado_por: this._usuarioActual()
    };
  },

  async saveRecordatorio(e) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const titulo = document.getElementById('rc-titulo').value.trim();
    const fecha = document.getElementById('rc-fecha').value;
    const notas = document.getElementById('rc-nota').value.trim();
    if (!titulo || !fecha) { this.showSnackbar('Completa título y fecha', 'warning'); finGuardar(); return; }
    const idInput = document.getElementById('rc-id');
    const id = idInput ? idInput.value : '';
    if (id) {
      const r = this._byId(this.recordatorios, id);
      if (!r) {
        this.showSnackbar('Recordatorio no encontrado. Recarga e inténtalo de nuevo.', 'warning');
        finGuardar();
        return;
      }
      r.titulo = titulo;
      r.fecha = fecha;
      r.notas = notas;
      this.saveLocal();
      await this._updateLocalYApi('recordatorios', r);
      finGuardar();
      this.closeFormModal();
      this._refreshRecordatoriosUI();
      this.showSnackbar('Recordatorio actualizado', 'success');
      return;
    }
    const row = this._nuevoRecordatorio(titulo, fecha, notas);
    this.recordatorios.push(row);
    this.saveLocal();
    this._apiCreateRow(() => API.createRecordatorio(row), { m: 'createRecordatorio', a: [row] });
    finGuardar();
    this.closeFormModal();
    this._refreshRecordatoriosUI();
    this.showSnackbar('Recordatorio guardado', 'success');
  },

  async toggleRecordatorio(id) {
    const busyKey = 'toggle-rec:' + id;
    if (!this._busyStart(busyKey)) return;
    try {
      const r = this._byId(this.recordatorios, id);
      if (!r) return;
      r.hecho = !r.hecho;
      this.saveLocal();
      await this._updateLocalYApi('recordatorios', r);
      this._refreshRecordatoriosUI();
    } finally {
      this._busyEnd(busyKey);
    }
  },

  async deleteRecordatorio(id) {
    if (!this._puedeBorrarRecordatorios()) {
      this.showSnackbar('Tu rol no puede eliminar recordatorios', 'warning');
      return;
    }
    const busyKey = 'del-rec:' + id;
    if (!this._busyStart(busyKey)) return;
    try {
      if (!(await this._confirm('¿Eliminar este recordatorio?', 'Eliminar'))) return;
      try {
        const res = await API.deleteRecordatorio(id);
        this._assertDeleted(res, 'El recordatorio');
      } catch (err) { this._snackErr(err, 'No se pudo eliminar: ' + this._errMsg(err)); return; }
      this.recordatorios = (this.recordatorios || []).filter(x => x.id !== id);
      this.saveLocal();
      this._refreshRecordatoriosUI();
      this.showSnackbar('Recordatorio eliminado', 'success');
    } finally {
      this._busyEnd(busyKey);
    }
  },

  // ==================== ENCUESTAS ====================
  // Solo hay 3 encuestas. Los animales de otras especies (conejos, aves,
  // roedores...) NO tienen formulario propio: adopcion y acogida se tramitan
  // con estas mismas encuestas (el selector de asignacion no filtra por especie).
  async renderEncuestasHub(el) {
    await Promise.all([
      this._loadSurveys(),
      this._loadResponses('pre-adopcion-perros'),
      this._loadResponses('pre-adopcion-gatos'),
      this._loadResponses('pre-acogida'),
      this.loadEstados()
    ]);
    const defs = [
      { surveyId: 'pre-adopcion-perros', page: 'encuestas-perros', icon: Icons.dog, title: 'Pre-adopción Perros', short: 'Perros', color: '#15863D' },
      { surveyId: 'pre-adopcion-gatos', page: 'encuestas-gatos', icon: Icons.cat, title: 'Pre-adopción Gatos', short: 'Gatos', color: '#2563eb' },
      { surveyId: 'pre-acogida', page: 'encuestas-acogida', icon: Icons.home, title: 'Solicitudes de Acogida', short: 'Acogida', color: '#d97706' }
    ];
    const stats = defs.map(d => {
      const list = this.responses[d.surveyId] || [];
      const activas = list.filter(r => this.getEstado(r.id, d.surveyId) !== 'descartada');
      const pendientes = activas.filter(r => this.getEstado(r.id, d.surveyId) === 'pendiente');
      const enProceso = activas.filter(r => this.getEstado(r.id, d.surveyId) === 'en_proceso');
      const aprobadas = activas.filter(r => this.getEstado(r.id, d.surveyId) === 'aprobada');
      const ultima = list.reduce((max, r) => ((r.fecha_creacion || '') > (max || '') ? r.fecha_creacion : max), '');
      return { ...d, list, activas, pendientes, enProceso, aprobadas, ultima };
    });
    const all = stats.flatMap(s => s.activas.map(r => ({ ...r, _surveyId: s.surveyId })));
    const totalActivas = all.length;
    const totalPend = stats.reduce((n, s) => n + s.pendientes.length, 0);
    const totalProceso = stats.reduce((n, s) => n + s.enProceso.length, 0);
    const totalAprobadas = stats.reduce((n, s) => n + s.aprobadas.length, 0);
    const nuevas7 = all.filter(r => { const d = this._diasDesde(r.fecha_creacion); return d !== null && d <= 7; }).length;
    // Acceso directo a Descartes desde el hub: en movil el menu lateral no
    // existe y esta es la unica puerta a las descartadas.
    const totalDescartadas = stats.reduce((n, s) => n + s.list.filter(r => this.getEstado(r.id, s.surveyId) === 'descartada').length, 0);
    const series = stats.map(s => ({
      ...s,
      buckets: this._seriePorFecha(s.list, r => r.fecha_creacion)
    }));
    const totalSerie = series.reduce((n, s) => n + s.buckets.reduce((m, b) => m + b.count, 0), 0);
    const carga = stats.map(s => {
      const viejas = s.pendientes.filter(r => { const d = this._diasDesde(r.fecha_creacion); return d !== null && d > 7; }).length;
      const pct = s.activas.length ? Math.round(s.pendientes.length / s.activas.length * 100) : 0;
      return `<a class="survey-load-row" href="#${s.page}" style="--survey-color:${s.color}" aria-label="Abrir ${this._esc(s.title)}">
        <span class="survey-load-icon">${s.icon}</span>
        <span class="survey-load-main">
          <span class="survey-load-title">${this._esc(s.short)}</span>
          <span class="survey-load-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>
          <span class="survey-load-meta">${s.pendientes.length} pendientes · ${viejas} con +7 días</span>
        </span>
        <span class="survey-load-count">${s.activas.length}<small>activas</small></span>
      </a>`;
    }).join('');
    const pendientes = [];
    stats.forEach(s => s.pendientes.forEach(r => pendientes.push({ ...r, _page: s.page, _surveyShort: s.short, _dias: this._diasDesde(r.fecha_creacion) })));
    const prioritarias = pendientes.filter(r => r._dias !== null).sort((a, b) => b._dias - a._dias).slice(0, 5);
    const prioridadHtml = prioritarias.map(r => {
      const nombre = (((r.nombre || '') + ' ' + (r.apellidos || '')).trim()) || 'Sin nombre';
      const fecha = r.fecha_creacion ? this._fmtFecha(r.fecha_creacion) : '';
      return `<div class="dash-action" role="button" tabindex="0" aria-label="Abrir ${this._esc(nombre)} en ${this._esc(r._surveyShort)}" data-action="goHash" data-arg0="${r._page}">
        <span class="dash-action-icon orange">${Icons.clock}</span>
        <span class="dash-action-main"><span class="dash-action-title">${this._esc(nombre)}</span><span class="dash-action-sub">${this._esc(r._surveyShort)}${fecha ? ' · recibida ' + this._esc(fecha) : ''}</span></span>
        <span class="dash-action-meta"><span class="estado-badge pendiente">${r._dias} ${r._dias === 1 ? 'día' : 'días'}</span></span>
        <span class="dash-action-chevron">${Icons.chevronRight}</span>
      </div>`;
    }).join('');
    el.innerHTML = `<div class="page-list-container hub-dashboard">
      ${this._screenHead({
        eyebrow: 'Encuestas',
        title: 'Gestión de encuestas',
        sub: 'Solicitudes de pre-adopción y acogida, pendientes de revisión y evolución mensual.',
        pills: [
          this._screenPill(totalActivas, 'solicitudes activas'),
          this._screenPill(totalPend, 'pendientes', totalPend ? 'warn' : 'live'),
          this._screenPill(nuevas7, 'nuevas esta semana')
        ]
      })}
      ${this.puedeAccederPagina('encuestas-descartadas') ? `<a class="hub-descartes" href="#encuestas-descartadas" aria-label="Abrir Descartes, ${totalDescartadas} ${totalDescartadas === 1 ? 'solicitud descartada' : 'solicitudes descartadas'}">
        <span class="dash-action-icon">${Icons.trash}</span>
        <span class="dash-action-main">
          <span class="dash-action-title">Descartes</span>
          <span class="dash-action-sub">Recupera descartadas por error</span>
        </span>
        <span class="hub-descartes-count">${totalDescartadas}<small>${totalDescartadas === 1 ? 'descartada' : 'descartadas'}</small></span>
        <span class="dash-action-chevron">${Icons.chevronRight}</span>
      </a>` : ''}
      <div class="dash-kpis">
        <div class="dash-kpi dash-kpi--static">
          <span class="dash-kpi-top"><span class="dash-kpi-icon green">${Icons.clipboard}</span><span class="dash-delta flat">3 encuestas</span></span>
          <span class="dash-kpi-value">${totalActivas}</span>
          <span class="dash-kpi-label">Solicitudes activas</span>
          <span class="dash-kpi-foot">Perros, gatos y acogida</span>
        </div>
        <div class="dash-kpi dash-kpi--static">
          <span class="dash-kpi-top"><span class="dash-kpi-icon orange">${Icons.clock}</span><span class="dash-delta ${totalPend ? 'down' : 'up'}">${totalPend ? 'por revisar' : 'al día'}</span></span>
          <span class="dash-kpi-value">${totalPend}</span>
          <span class="dash-kpi-label">Pendientes</span>
          <span class="dash-kpi-foot">${stats.filter(s => s.pendientes.length).length} encuestas con cola</span>
        </div>
        <div class="dash-kpi dash-kpi--static">
          <span class="dash-kpi-top"><span class="dash-kpi-icon blue">${Icons.activity}</span><span class="dash-delta flat">en revisión</span></span>
          <span class="dash-kpi-value">${totalProceso}</span>
          <span class="dash-kpi-label">En proceso</span>
          <span class="dash-kpi-foot">${totalAprobadas} aprobadas en total</span>
        </div>
        <div class="dash-kpi dash-kpi--static">
          <span class="dash-kpi-top"><span class="dash-kpi-icon green">${Icons.checkCircle}</span><span class="dash-delta flat">últimos 7 días</span></span>
          <span class="dash-kpi-value">${nuevas7}</span>
          <span class="dash-kpi-label">Nuevas esta semana</span>
          <span class="dash-kpi-foot">${totalSerie} recibidas en 12 meses</span>
        </div>
      </div>
      <div class="dash-grid">
        <section class="dash-panel dash-panel--wide">
          <header class="dash-panel-head"><div><h3 class="dash-panel-title">Evolución por encuesta</h3><p class="dash-panel-sub">Respuestas recibidas cada mes · últimos 12 meses</p></div><span class="dash-panel-total">${totalSerie}<small>recibidas</small></span></header>
          <div class="dash-chart">${this._multiChartSvg(series, { label: 'Solicitudes recibidas cada mes por encuesta' })}</div>
        </section>
        <section class="dash-panel">
          <header class="dash-panel-head"><div><h3 class="dash-panel-title">Carga por encuesta</h3><p class="dash-panel-sub">Pendientes sobre el total activo</p></div><span class="dash-panel-total">${totalPend}<small>pendientes</small></span></header>
          <div class="survey-load-list">${carga}</div>
        </section>
        <section class="dash-panel dash-panel--full">
          <header class="dash-panel-head"><div><h3 class="dash-panel-title">Cola más antigua</h3><p class="dash-panel-sub">Solicitudes pendientes que llevan más tiempo esperando</p></div></header>
          <div class="dash-actions">${prioridadHtml || `<div class="dash-action-empty">Sin solicitudes pendientes. Todo revisado.</div>`}</div>
        </section>
      </div>
    </div>`;
  },

  // ==================== SELECCIÓN MÚLTIPLE DE SOLICITUDES ====================
  // Descartar o mandar a lista negra varias solicitudes de una vez. La
  // selección vive por encuesta y sobrevive al filtrado/repintado del listado.
  _selDe(surveyId) {
    this._selEncuestas = this._selEncuestas || {};
    if (!(this._selEncuestas[surveyId] instanceof Set)) this._selEncuestas[surveyId] = new Set();
    return this._selEncuestas[surveyId];
  },

  _idsSeleccionados(surveyId) { return Array.from(this._selDe(surveyId)); },

  _modoSeleccionActivo(surveyId) {
    this._modoSeleccion = this._modoSeleccion || {};
    return !!this._modoSeleccion[surveyId];
  },

  // La seleccion multiple es un modo aparte: por defecto el listado sirve para
  // abrir fichas y no muestra casillas. «Cambiar estado» lo enciende y saca la
  // barra de acciones en lote; al apagarlo se limpia la seleccion.
  toggleModoSeleccion(btn, surveyId) {
    const activo = !this._modoSeleccionActivo(surveyId);
    this._modoSeleccion[surveyId] = activo;
    if (!activo) this._selDe(surveyId).clear();
    if (typeof document !== 'undefined') {
      const bar = document.getElementById('bulk-bar-' + surveyId);
      if (bar) bar.hidden = !activo;
      const lista = document.getElementById('response-list-' + surveyId);
      if (lista) lista.classList.toggle('is-selecting', activo);
      const boton = (btn && btn.isConnected) ? btn : document.querySelector('[data-action="toggleModoSeleccion"][data-arg0="' + surveyId + '"]');
      if (boton) {
        boton.classList.toggle('is-active', activo);
        boton.setAttribute('aria-pressed', activo ? 'true' : 'false');
        boton.innerHTML = Icons.check + (activo ? ' Cancelar' : ' Cambiar estado');
      }
    }
    this._pintarSeleccion(surveyId);
  },

  _bulkBarHtml(surveyId) {
    // Misma puerta que el botón de la ficha: la lista negra solo la escribe un
    // admin (Code.gs la marca adminOnly).
    const puedeBlacklist = typeof this._rolActual === 'function' && this._rolActual() === 'admin';
    return `<div class="bulk-bar is-empty" id="bulk-bar-${surveyId}"${this._modoSeleccionActivo(surveyId) ? '' : ' hidden'}>
      <span class="bulk-hint">Ninguna seleccionada</span>
      <span class="bulk-count" aria-live="polite">0 seleccionadas</span>
      <button type="button" class="btn btn-sm btn-outline-green bulk-all" data-action="selectAllResponses" data-pass="el" data-arg0="${surveyId}">Seleccionar todas</button>
      <div class="bulk-actions">
        <button type="button" class="btn btn-sm btn-outline-danger" data-action="bulkDescartar" data-pass="el" data-arg0="${surveyId}" data-bulk="1">${Icons.xCircle} Descartar</button>
        ${puedeBlacklist ? `<button type="button" class="btn btn-sm btn-danger" data-action="bulkListaNegra" data-pass="el" data-arg0="${surveyId}" data-bulk="1">${Icons.ban} Lista negra</button>` : ''}
        <button type="button" class="btn btn-sm bulk-clear" data-action="clearSelection" data-pass="el" data-arg0="${surveyId}" data-bulk="1" aria-label="Limpiar selección">${Icons.x} Limpiar</button>
      </div>
    </div>`;
  },

  onResponseSelect(el) {
    if (!el || !el.dataset) return;
    const surveyId = el.dataset.csurvey;
    const id = el.dataset.cid;
    if (!surveyId || !id) return;
    const set = this._selDe(surveyId);
    if (el.checked) set.add(String(id)); else set.delete(String(id));
    // Repinta casillas y filas: el clic puede venir de una fila concreta, pero
    // el estado se mantiene en un solo sitio y así no se desincroniza.
    this._pintarSeleccion(surveyId);
  },

  selectAllResponses(btn, surveyId) {
    const set = this._selDe(surveyId);
    const visibles = (this._visiblesEncuesta && this._visiblesEncuesta[surveyId]) || [];
    const todos = visibles.length > 0 && visibles.every(id => set.has(String(id)));
    if (todos) set.clear(); else visibles.forEach(id => set.add(String(id)));
    this._pintarSeleccion(surveyId);
  },

  clearSelection(btn, surveyId) {
    this._selDe(surveyId).clear();
    this._pintarSeleccion(surveyId);
  },

  _pintarSeleccion(surveyId) {
    const set = this._selDe(surveyId);
    if (typeof document !== 'undefined') {
      document.querySelectorAll('.response-select[data-csurvey="' + surveyId + '"]').forEach(chk => {
        const marcada = set.has(String(chk.dataset.cid));
        chk.checked = marcada;
        const fila = chk.closest('.response-row');
        if (fila) fila.classList.toggle('is-selected', marcada);
      });
    }
    this._updateBulkBar(surveyId);
  },

  _updateBulkBar(surveyId) {
    if (typeof document === 'undefined') return;
    const bar = document.getElementById('bulk-bar-' + surveyId);
    if (!bar) return;
    const set = this._selDe(surveyId);
    const n = set.size;
    bar.classList.toggle('is-empty', n === 0);
    const count = bar.querySelector('.bulk-count');
    if (count) count.textContent = n + (n === 1 ? ' seleccionada' : ' seleccionadas');
    bar.querySelectorAll('[data-bulk]').forEach(b => { b.disabled = n === 0; });
    const todas = bar.querySelector('[data-action="selectAllResponses"]');
    if (todas) {
      const visibles = (this._visiblesEncuesta && this._visiblesEncuesta[surveyId]) || [];
      const todos = visibles.length > 0 && visibles.every(id => set.has(String(id)));
      todas.textContent = todos ? 'Quitar selección' : 'Seleccionar todas';
    }
  },

  async bulkDescartar(btn, surveyId) {
    const ids = this._idsSeleccionados(surveyId);
    if (!ids.length) { this.showSnackbar('Selecciona al menos una solicitud', 'warning'); return; }
    const fin = this._btnBusy(btn, 'Descartando...');
    let ok = 0;
    try {
      // Cada solicitud es una fila de `estados`: el endpoint no tiene lote.
      // setEstado ya pinta de forma optimista y revierte la que falle.
      const res = await Promise.all(ids.map(id => this.setEstado(id, 'descartada', surveyId)));
      ok = res.filter(Boolean).length;
    } finally {
      fin();
    }
    const fallos = ids.length - ok;
    this._selDe(surveyId).clear();
    // Tras una accion en lote se vuelve al listado normal.
    if (this._modoSeleccion) this._modoSeleccion[surveyId] = false;
    this._repintarListaEncuesta(surveyId);
    this.showSnackbar(ok + (ok === 1 ? ' solicitud descartada' : ' solicitudes descartadas') + (fallos ? ' · ' + fallos + ' con error' : ''), fallos ? 'warning' : 'success');
  },

  _repintarListaEncuesta(surveyId) {
    this._pintarSeleccion(surveyId);
    if (typeof document === 'undefined') return;
    const desc = document.getElementById('page-encuestas-descartadas');
    if (desc && desc.classList.contains('active')) { this.renderDescartes(desc).catch(() => {}); return; }
    const page = this._encuestaPage(surveyId);
    const cont = document.getElementById('page-' + page);
    if (cont && cont.querySelector('.response-list')) { this.renderEncuesta(cont, surveyId).catch(() => {}); }
  },

  async renderEncuesta(el, surveyId) {
    await Promise.all([this._loadSurveys(), this._loadResponses(surveyId), this.loadEstados()]);
    const responses = this._sortEncuestas((this.responses[surveyId]||[])
      .filter(r=>!this.checkBlacklist(r.nombre,r.email))
      .filter(r=>this.getEstado(r.id, surveyId)!=='descartada'));
    this._selEncuestas = this._selEncuestas || {};
    this._selEncuestas[surveyId] = new Set();
    this._visiblesEncuesta = this._visiblesEncuesta || {};
    this._visiblesEncuesta[surveyId] = responses.map(r => String(r.id));
    this._shown[surveyId] = 20;
    const meta = {
      'pre-adopcion-perros': { eyebrow: 'Pre-adopción', title: 'Solicitudes · Perros' },
      'pre-adopcion-gatos': { eyebrow: 'Pre-adopción', title: 'Solicitudes · Gatos' },
      'pre-acogida': { eyebrow: 'Acogida', title: 'Solicitudes de acogida' }
    }[surveyId] || { eyebrow: 'Encuestas', title: 'Solicitudes' };
    const pendientesEnc = responses.filter(r => this.getEstado(r.id, surveyId) === 'pendiente').length;
    const procesoEnc = responses.filter(r => this.getEstado(r.id, surveyId) === 'en_proceso').length;
    const aprobadasEnc = responses.filter(r => this.getEstado(r.id, surveyId) === 'aprobada').length;
    el.innerHTML = `
      <div class="page-list-container">
        ${this._screenHead({
          eyebrow: meta.eyebrow,
          title: meta.title,
          sub: 'Revisa cada solicitud, cambia su estado y exporta el listado cuando lo necesites.',
          pills: [
            this._screenPill(responses.length, 'solicitudes'),
            this._screenPill(pendientesEnc, 'pendientes', pendientesEnc ? 'warn' : 'live'),
            this._screenPill(procesoEnc, 'en proceso'),
            this._screenPill(aprobadasEnc, 'aprobadas')
          ]
        })}
        <div class="filters-bar screen-toolbar"><div class="search-box"><span class="search-icon" aria-hidden="true"></span><input type="text" aria-label="Buscar nombre o email" placeholder="Buscar nombre o email..." data-input="onEncuestaSearchInput" data-survey="${surveyId}"></div><div class="filter-row"><select aria-label="Filtrar por estado" data-change="onEncuestaFilterChange" data-cpass="el" data-survey="${surveyId}"><option value="">Todos</option><option value="pendiente">Pendientes</option><option value="en_proceso">En proceso</option><option value="aprobada">Aprobadas</option></select></div></div>
        <div class="list-header screen-list-head"><span class="response-count" aria-live="polite" aria-atomic="true">${responses.length} solicitudes</span><div class="list-header-actions"><button type="button" class="btn btn-sm btn-outline-green seleccion-toggle${this._modoSeleccionActivo(surveyId) ? ' is-active' : ''}" data-action="toggleModoSeleccion" data-pass="el" data-arg0="${surveyId}" aria-pressed="${this._modoSeleccionActivo(surveyId) ? 'true' : 'false'}">${Icons.check} ${this._modoSeleccionActivo(surveyId) ? 'Cancelar' : 'Cambiar estado'}</button><button type="button" class="btn btn-primary btn-sm" data-action="exportSurvey" data-arg0="${surveyId}">${Icons.download} Exportar</button></div></div>
        ${this._bulkBarHtml(surveyId)}
        <div class="response-list${this._modoSeleccionActivo(surveyId) ? ' is-selecting' : ''}" id="response-list-${surveyId}">${this._renderResponseList(responses,surveyId)}</div>
      </div>
      <div class="page-detail-container"></div>`;
    this._animaListado(document.getElementById('response-list-' + surveyId));
    this._updateBulkBar(surveyId);
  },

  // ==================== DESCARTES ====================
  // Las solicitudes descartadas no salen en los listados normales: se recogen
  // aqui para poder recuperarlas si se descartaron por error. Se pueden filtrar
  // y restaurar de una en una o varias a la vez.
  _descartesFiltros: { texto: '', surveyId: '', desde: '', hasta: '', orden: 'recientes' },

  async renderDescartes(el) {
    await Promise.all([
      this._loadSurveys(),
      this._loadResponses('pre-adopcion-perros'),
      this._loadResponses('pre-adopcion-gatos'),
      this._loadResponses('pre-acogida'),
      this.loadEstados()
    ]);
    const defs = [
      { surveyId: 'pre-adopcion-perros', short: 'Perros', icon: Icons.dog },
      { surveyId: 'pre-adopcion-gatos', short: 'Gatos', icon: Icons.cat },
      { surveyId: 'pre-acogida', short: 'Acogida', icon: Icons.home }
    ];
    const items = [];
    defs.forEach(d => {
      (this.responses[d.surveyId] || []).forEach(r => {
        if (this.getEstado(r.id, d.surveyId) !== 'descartada') return;
        items.push({ ...r, _surveyId: d.surveyId, _surveyShort: d.short });
      });
    });
    this._descartes = items.slice().sort((a, b) => this._fechaDescartesTs(b.fecha_creacion) - this._fechaDescartesTs(a.fecha_creacion));
    this._selDescartes = this._selDescartes instanceof Set ? this._selDescartes : new Set();
    // Tras restaurar, las claves que ya no son descartadas dejan de contar.
    const existentes = new Set(this._descartes.map(r => this._descartesKey(r)));
    Array.from(this._selDescartes).forEach(k => { if (!existentes.has(k)) this._selDescartes.delete(k); });
    const f = this._descartesFiltros;
    const visibles = this._aplicarFiltrosDescartes(f);
    this._descartesVisibles = visibles.map(r => this._descartesKey(r));
    el.innerHTML = `
      <div class="page-list-container">
        ${this._screenHead({
          eyebrow: 'Encuestas',
          title: 'Descartes',
          sub: 'Solicitudes descartadas de las tres encuestas. Si se descartó alguna por error, puedes abrirla, restaurarla o seleccionar varias y restaurarlas a la vez.',
          pills: [
            this._screenPill(this._descartes.length, 'descartadas'),
            ...defs.map(d => this._screenPill(this._descartes.filter(r => r._surveyId === d.surveyId).length, d.short.toLowerCase()))
          ]
        })}
        <div class="filters-bar screen-toolbar">
          <div class="search-box"><span class="search-icon" aria-hidden="true"></span><input type="text" aria-label="Buscar nombre, email o encuesta" placeholder="Buscar nombre o email..." value="${this._esc(f.texto || '')}" data-input="onDescartesSearchInput"></div>
          <div class="filter-row">
            <select aria-label="Filtrar por encuesta" data-change="onDescartesFilterChange" data-campo="surveyId"><option value="">Todas</option>${defs.map(d => `<option value="${d.surveyId}"${f.surveyId === d.surveyId ? ' selected' : ''}>${this._esc(d.short)}</option>`).join('')}</select>
            <input type="date" aria-label="Desde" title="Recibidas desde" data-change="onDescartesFilterChange" data-campo="desde" value="${this._esc(f.desde || '')}">
            <input type="date" aria-label="Hasta" title="Recibidas hasta" data-change="onDescartesFilterChange" data-campo="hasta" value="${this._esc(f.hasta || '')}">
            <select aria-label="Ordenar" data-change="onDescartesFilterChange" data-campo="orden">
              <option value="recientes"${f.orden === 'recientes' ? ' selected' : ''}>Más recientes</option>
              <option value="antiguas"${f.orden === 'antiguas' ? ' selected' : ''}>Más antiguas</option>
              <option value="nombre"${f.orden === 'nombre' ? ' selected' : ''}>Nombre A-Z</option>
              <option value="nombre-desc"${f.orden === 'nombre-desc' ? ' selected' : ''}>Nombre Z-A</option>
            </select>
          </div>
        </div>
        <div class="list-header screen-list-head"><span class="response-count" id="descartes-count" aria-live="polite" aria-atomic="true">${this._textoCuentaDescartes(visibles.length)}</span><div class="list-header-actions"><button type="button" class="btn btn-sm btn-outline-green seleccion-toggle${this._modoDescartesSel ? ' is-active' : ''}" data-action="toggleModoSeleccionDescartes" data-pass="el" aria-pressed="${this._modoDescartesSel ? 'true' : 'false'}">${Icons.check} ${this._modoDescartesSel ? 'Cancelar' : 'Restaurar múltiples'}</button></div></div>
        ${this._descartesBulkHtml()}
        <div class="response-list${this._modoDescartesSel ? ' is-selecting' : ''}" id="descartes-list">${this._renderDescartesCards(visibles)}</div>
      </div>
      <div class="page-detail-container"></div>`;
    this._animaListado(document.getElementById('descartes-list'));
    this._updateDescartesBulk();
  },

  _descartesKey(r) { return r._surveyId + '::' + r.id; },

  // Igual que en las encuestas, la seleccion multiple es un modo aparte: por
  // defecto el listado sirve para abrir fichas y no muestra casillas.
  // «Restaurar múltiples» lo enciende y saca la barra con Restaurar/Limpiar.
  toggleModoSeleccionDescartes(btn) {
    this._modoDescartesSel = !this._modoDescartesSel;
    const activo = !!this._modoDescartesSel;
    if (!activo) this._selDescartes = new Set();
    if (typeof document !== 'undefined') {
      const bar = document.getElementById('descartes-bulk');
      if (bar) bar.hidden = !activo;
      const lista = document.getElementById('descartes-list');
      if (lista) lista.classList.toggle('is-selecting', activo);
      const boton = (btn && btn.isConnected) ? btn : document.querySelector('[data-action="toggleModoSeleccionDescartes"]');
      if (boton) {
        boton.classList.toggle('is-active', activo);
        boton.setAttribute('aria-pressed', activo ? 'true' : 'false');
        boton.innerHTML = Icons.check + (activo ? ' Cancelar' : ' Restaurar múltiples');
      }
    }
    this._pintarSeleccionDescartes();
  },

  _nombreCompleto(r) { return ((r.nombre || '') + ' ' + (r.apellidos || '')).trim(); },

  _fechaDescartesISO(f) {
    // Las respuestas llegan como 2026/11/27 09:40 AM (año primero, con barras).
    const s = String(f || '');
    const m = s.match(/^([0-9]{4})[/-]([0-9]{1,2})[/-]([0-9]{1,2})(?:[ T]([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))? *([AaPp][Mm])?)?/);
    if (m) return m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0');
    const p = this._partesFecha(s);
    return p ? p.y + '-' + String(p.m + 1).padStart(2, '0') + '-' + String(p.d).padStart(2, '0') : '';
  },

  _fechaDescartesTs(f) {
    // Timestamp real de la solicitud. El formato 2026/11/27 09:40 AM no lo
    // entiende Date.parse; se parsea a mano (fecha + hora + AM/PM).
    const s = String(f || '');
    const m = s.match(/^([0-9]{4})[/-]([0-9]{1,2})[/-]([0-9]{1,2})(?:[ T]([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))? *([AaPp][Mm])?)?/);
    if (m) {
      let h = +(m[4] || 0);
      const mi = +(m[5] || 0), se = +(m[6] || 0);
      const ap = (m[7] || '').toUpperCase();
      if (ap === 'PM' && h < 12) h += 12;
      if (ap === 'AM' && h === 12) h = 0;
      return Date.UTC(+m[1], +m[2] - 1, +m[3], h, mi, se);
    }
    const p = this._partesFecha(s);
    return p ? Date.UTC(p.y, p.m, p.d) : 0;
  },

  _aplicarFiltrosDescartes(f) {
    const filtros = f || this._descartesFiltros || {};
    // Orden real por fecha de la solicitud: el formato 2026/11/27 09:40 AM no
    // lo entiende Date.parse, asi que se compara el timestamp ya normalizado.
    let r = (this._descartes || []).slice().sort((a, b) => this._fechaDescartesTs(b.fecha_creacion) - this._fechaDescartesTs(a.fecha_creacion));
    const s = String(filtros.texto || '').toLowerCase().trim();
    if (s) {
      r = r.filter(x => {
        const encuesta = (x._surveyShort || '') + ' ' + (x._surveyId || '');
        return (this._nombreCompleto(x) + ' ' + (x.email || '') + ' ' + encuesta).toLowerCase().includes(s);
      });
    }
    if (filtros.surveyId) r = r.filter(x => x._surveyId === filtros.surveyId);
    if (filtros.desde) r = r.filter(x => { const d = this._fechaDescartesISO(x.fecha_creacion); return !!d && d >= filtros.desde; });
    if (filtros.hasta) r = r.filter(x => { const d = this._fechaDescartesISO(x.fecha_creacion); return !!d && d <= filtros.hasta; });
    const orden = filtros.orden || 'recientes';
    if (orden === 'antiguas') r = r.slice().reverse();
    if (orden === 'nombre') r = r.slice().sort((a, b) => this._nombreCompleto(a).localeCompare(this._nombreCompleto(b), 'es', { sensitivity: 'base' }));
    if (orden === 'nombre-desc') r = r.slice().sort((a, b) => this._nombreCompleto(b).localeCompare(this._nombreCompleto(a), 'es', { sensitivity: 'base' }));
    return r;
  },

  _textoCuentaDescartes(n) {
    const total = (this._descartes || []).length;
    return n === total ? total + ' descartadas' : n + ' de ' + total + ' descartadas';
  },

  _descartesBulkHtml() {
    return `<div class="bulk-bar is-empty" id="descartes-bulk"${this._modoDescartesSel ? '' : ' hidden'}>
      <span class="bulk-hint">Ninguna seleccionada</span>
      <span class="bulk-count" aria-live="polite">0 seleccionadas</span>
      <button type="button" class="btn btn-sm btn-outline-green bulk-all" data-action="selectAllDescartes">Seleccionar todas</button>
      <div class="bulk-actions">
        <button type="button" class="btn btn-sm btn-outline-green" data-pass="el" data-action="restaurarSeleccionadas" data-bulk="1">${Icons.refresh} Restaurar</button>
        <button type="button" class="btn btn-sm bulk-clear" data-action="clearSelectionDescartes" data-bulk="1" aria-label="Limpiar selección">${Icons.x} Limpiar</button>
      </div>
    </div>`;
  },

  _renderDescartesCards(items) {
    if (!items.length) {
      const f = this._descartesFiltros || {};
      const hayFiltros = !!(f.texto || f.surveyId || f.desde || f.hasta);
      if (hayFiltros) return '<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">' + Icons.search + '</div><h3>Sin resultados</h3><p>No hay descartadas que coincidan con estos filtros.</p><button type="button" class="btn btn-outline-green btn-sm" style="margin-top:12px" data-action="limpiarFiltrosDescartes">Limpiar filtros</button></div>';
      return '<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">' + Icons.trash + '</div><h3>No hay solicitudes descartadas</h3></div>';
    }
    const sel = this._selDescartes instanceof Set ? this._selDescartes : new Set();
    return items.map(r => {
      const i = this._esc((r.nombre?.[0] || '') + (r.apellidos?.[0] || ''));
      const d = r.fecha_creacion ? this._fmtFecha(r.fecha_creacion) : '';
      const nombre = this._nombreCompleto(r);
      const key = this._descartesKey(r);
      const marcada = sel.has(key);
      return `<div class="response-row descarte-row${marcada ? ' is-selected' : ''}">
        <label class="response-select-wrap" title="Seleccionar"><input type="checkbox" class="response-select" aria-label="Seleccionar solicitud de ${this._esc(nombre || 'esta persona')}" data-change="onDescarteSelect" data-csurvey="${r._surveyId}" data-cid="${r.id}"${marcada ? ' checked' : ''}></label>
        <div class="response-card" data-solicitud="descartada" role="button" tabindex="0" aria-label="Abrir solicitud descartada de ${this._esc(nombre || 'esta persona')}" data-action="viewDescartesDetail" data-arg0="${r._surveyId}" data-arg1="${r.id}">
          <div class="response-card-header">
            <div class="response-avatar">${i}</div>
            <div class="response-info">
              <div class="response-name">${this._esc(r.nombre || '')} ${this._esc(r.apellidos || '')} <span class="estado-badge descartada">${this._estadoLabel('descartada')}</span> <span class="chip-neutral">${this._esc(r._surveyShort)}</span></div>
              <div class="response-email">${this._esc(r.email || '')}</div>
            </div>
            <div class="response-date">${d}</div>
            <button type="button" class="btn btn-sm btn-outline-green descarte-restaurar" data-action="restaurarEncuesta" data-arg0="${r._surveyId}" data-arg1="${r.id}">${Icons.refresh} Restaurar</button>
          </div>
        </div>
      </div>`;
    }).join('');
  },

  viewDescartesDetail(surveyId, responseId) {
    this.viewDetail(surveyId, responseId, { pageId: 'encuestas-descartadas' });
  },

  onDescartesSearchInput(el) {
    this._debounceFilter(el, () => {
      this._descartesFiltros.texto = el.value || '';
      this._refrescarDescartes();
    });
  },

  limpiarFiltrosDescartes() {
    this._descartesFiltros = { texto: '', surveyId: '', desde: '', hasta: '', orden: 'recientes' };
    const el = document.getElementById('page-encuestas-descartadas');
    if (el) this.renderDescartes(el).catch(() => {});
  },

  onDescartesFilterChange(el) {
    const campo = el.dataset.campo;
    if (!campo) return;
    this._descartesFiltros[campo] = el.value || '';
    this._refrescarDescartes();
  },

  _refrescarDescartes() {
    if (typeof document === 'undefined') return;
    const visibles = this._aplicarFiltrosDescartes(this._descartesFiltros);
    this._descartesVisibles = visibles.map(r => this._descartesKey(r));
    const c = document.getElementById('descartes-list');
    if (c) c.innerHTML = this._renderDescartesCards(visibles);
    const count = document.getElementById('descartes-count');
    if (count) count.textContent = this._textoCuentaDescartes(visibles.length);
    this._updateDescartesBulk();
  },

  onDescarteSelect(el) {
    if (!el || !el.dataset || !el.dataset.csurvey || !el.dataset.cid) return;
    this._selDescartes = this._selDescartes instanceof Set ? this._selDescartes : new Set();
    const key = el.dataset.csurvey + '::' + el.dataset.cid;
    if (el.checked) this._selDescartes.add(key); else this._selDescartes.delete(key);
    this._pintarSeleccionDescartes();
  },

  selectAllDescartes() {
    this._selDescartes = this._selDescartes instanceof Set ? this._selDescartes : new Set();
    const visibles = this._descartesVisibles || [];
    const todos = visibles.length > 0 && visibles.every(k => this._selDescartes.has(k));
    if (todos) visibles.forEach(k => this._selDescartes.delete(k));
    else visibles.forEach(k => this._selDescartes.add(k));
    this._pintarSeleccionDescartes();
  },

  clearSelectionDescartes() {
    if (this._selDescartes) this._selDescartes.clear();
    this._pintarSeleccionDescartes();
  },

  _pintarSeleccionDescartes() {
    if (typeof document === 'undefined') return;
    const sel = this._selDescartes instanceof Set ? this._selDescartes : new Set();
    document.querySelectorAll('#descartes-list .response-select').forEach(chk => {
      const key = chk.dataset.csurvey + '::' + chk.dataset.cid;
      const marcada = sel.has(key);
      chk.checked = marcada;
      const fila = chk.closest('.response-row');
      if (fila) fila.classList.toggle('is-selected', marcada);
    });
    this._updateDescartesBulk();
  },

  _updateDescartesBulk() {
    if (typeof document === 'undefined') return;
    const bar = document.getElementById('descartes-bulk');
    if (!bar) return;
    const set = this._selDescartes instanceof Set ? this._selDescartes : new Set();
    const n = set.size;
    bar.classList.toggle('is-empty', n === 0);
    const count = bar.querySelector('.bulk-count');
    if (count) count.textContent = n + (n === 1 ? ' seleccionada' : ' seleccionadas');
    bar.querySelectorAll('[data-bulk]').forEach(b => { b.disabled = n === 0; });
    const todas = bar.querySelector('[data-action="selectAllDescartes"]');
    if (todas) {
      const visibles = this._descartesVisibles || [];
      todas.textContent = visibles.length > 0 && visibles.every(k => set.has(k)) ? 'Quitar selección' : 'Seleccionar todas';
    }
  },

  async restaurarEncuesta(surveyId, id) {
    this.showLoading();
    const ok = await this.setEstado(id, 'en_proceso', surveyId);
    this.hideLoading();
    if (!ok) return false;
    this.showSnackbar('Solicitud restaurada: vuelve a estar en proceso', 'success');
    const el = document.getElementById('page-encuestas-descartadas');
    if (el) await this.renderDescartes(el);
    return true;
  },

  async restaurarSeleccionadas(btn) {
    const claves = Array.from(this._selDescartes || []);
    if (!claves.length) { this.showSnackbar('Selecciona al menos una solicitud', 'warning'); return; }
    const fin = this._btnBusy(btn, 'Restaurando...');
    let ok = 0;
    try {
      // Cada solicitud es una fila de `estados`: una ejecucion de Apps Script
      // por fila. Se restauran en tandas de 5 para no lanzar 100+ a la vez;
      // setEstado revierte sola la que falle.
      const TANDA = 5;
      for (let i = 0; i < claves.length; i += TANDA) {
        const res = await Promise.all(claves.slice(i, i + TANDA).map(k => {
          const sep = k.lastIndexOf('::');
          return this.setEstado(k.slice(sep + 2), 'en_proceso', k.slice(0, sep));
        }));
        ok += res.filter(Boolean).length;
      }
    } finally {
      fin();
    }
    this._selDescartes.clear();
    // Tras una accion en lote se vuelve al listado normal, como en encuestas.
    this._modoDescartesSel = false;
    const fallos = claves.length - ok;
    const el = document.getElementById('page-encuestas-descartadas');
    if (el) await this.renderDescartes(el);
    this.showSnackbar(ok + (ok === 1 ? ' solicitud restaurada' : ' solicitudes restauradas') + (fallos ? ' · ' + fallos + ' con error' : ''), fallos ? 'warning' : 'success');
  },

  filterEncuesta(container, surveyId) {
    const s = container?.querySelector('.search-box input')?.value?.toLowerCase() || '';
    const st = container?.querySelector('.filter-row select')?.value || '';
    const c = document.getElementById('response-list-'+surveyId);
    if (!c) return;
    let r = this._sortEncuestas((this.responses[surveyId]||[])
      .filter(x=>!this.checkBlacklist(x.nombre,x.email))
      .filter(x=>this.getEstado(x.id, surveyId)!=='descartada'));
    if (s) r = r.filter(x=>((x.nombre||'')+' '+(x.apellidos||'')+' '+(x.email||'')).toLowerCase().includes(s));
    if (st) r = r.filter(x=>this.getEstado(x.id, surveyId)===st);
    this._visiblesEncuesta = this._visiblesEncuesta || {};
    this._visiblesEncuesta[surveyId] = r.map(x => String(x.id));
    c.innerHTML = this._renderResponseList(r,surveyId, (s||st) ? 'Sin resultados' : undefined);
    this._updateBulkBar(surveyId);
  },

  loadMore(surveyId) {
    this._shown[surveyId] = (this._shown[surveyId] || 20) + 20;
    const container = document.getElementById('response-list-' + surveyId)?.closest('.page');
    if (container) this.filterEncuesta(container, surveyId);
  },

  _sortEncuestas(list) {
    const tv = (f) => { const d = Date.parse(String(f||'').replace(' ', 'T')); return isNaN(d) ? 0 : d; };
    return [...list].sort((a,b)=>{
      const ta = tv(a.fecha_creacion);
      const tb = tv(b.fecha_creacion);
      if (ta === tb) return 0;
      if (ta === 0) return 1;
      if (tb === 0) return -1;
      return tb - ta;
    });
  },

  _renderResponseList(responses, surveyId, emptyMsg) {
    const shown = this._shown[surveyId] || 20;
    let html = this._renderResponseCards(responses.slice(0, shown), surveyId, emptyMsg);
    const rest = responses.length - shown;
    if (rest > 0) html += `<div class="load-more-wrap"><button type="button" class="btn btn-outline-green btn-sm" data-action="loadMore" data-arg0="${surveyId}">+ Cargar más (${rest} restantes)</button></div>`;
    return html;
  },

  _renderResponseCards(responses, surveyId, emptyMsg) {
    if(!responses.length) return '<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">'+Icons.clipboard+'</div><h3>'+(emptyMsg||'No hay solicitudes')+'</h3></div>';
    const sel = this._selDe(surveyId);
    return responses.map(r=>{const i=this._esc((r.nombre?.[0]||'')+(r.apellidos?.[0]||''));const d=r.fecha_creacion?this._fmtFecha(r.fecha_creacion):'';const e=this.getEstado(r.id, surveyId);const l=this._estadoLabel(e);const cls=this._estadoCls(e);const nombre=((r.nombre||'')+' '+(r.apellidos||'')).trim();return`<div class="response-row${sel.has(String(r.id))?' is-selected':''}"><label class="response-select-wrap" title="Seleccionar"><input type="checkbox" class="response-select" aria-label="Seleccionar solicitud de ${this._esc(nombre||'esta persona')}" data-change="onResponseSelect" data-csurvey="${surveyId}" data-cid="${this._esc(String(r.id))}"${sel.has(String(r.id))?' checked':''}></label><div class="response-card" data-solicitud="${e}" role="button" tabindex="0" data-card="${surveyId}::${r.id}" data-action="viewDetail" data-arg0="${surveyId}" data-arg1="${r.id}"><div class="response-card-header"><div class="response-avatar">${i}</div><div class="response-info"><div class="response-name">${this._esc(r.nombre||'')} ${this._esc(r.apellidos||'')} <span class="estado-badge ${cls}">${l}</span></div><div class="response-email">${this._esc(r.email||'')}</div></div><div class="response-date">${d}</div></div></div></div>`;}).join('');
  },

  async viewDetail(surveyId, responseId, opts) {
    const detailKey = 'solicitud:' + surveyId + '::' + responseId;
    // La ficha puede abrirse desde su listado normal o desde Descartes; el
    // pageId decide en que pagina se pinta el detalle.
    const pageMap={'pre-adopcion-perros':'encuestas-perros','pre-adopcion-gatos':'encuestas-gatos','pre-acogida':'encuestas-acogida'};
    const pageId=(opts && opts.pageId) || pageMap[surveyId] || surveyId;
    const faltan = ['candidaturas', 'animales', 'blacklist'].filter(k => !this._loaded[k]);
    // La devolución vive en la fila de adopción: para pintar su motivo en la
    // solicitud hay que tener esa lista cargada (se repinta al llegar).
    if (String(surveyId).indexOf('pre-adopcion') === 0 && !this._loaded.adopciones) faltan.push('adopciones');
    if (faltan.length && !(opts && opts.ready)) {
      // La ficha se pinta al instante; si faltan listas, se completan detras.
      this._ensureListas(faltan).then(() => {
        if (this._detailVigente(pageId, detailKey)) this.viewDetail(surveyId, responseId, { ready: true, pageId });
      }).catch(() => {});
    }
    const r=(this.responses[surveyId]||[]).find(x=>x.id===responseId);
    if(!r) return;
    const blMatch = this._blacklistMatch(r);
    const blBanner = blMatch ? `<div class="alert-item danger" style="margin-bottom:16px">${Icons.ban} <span>Esta persona esta en la <b>lista negra</b>${blMatch.motivo?': '+this._esc(blMatch.motivo):''}.</span></div>` : '';
    const sections=this._buildSections(r,surveyId);
    const e=this.getEstado(r.id, surveyId);
    const devolucionBanner = e==='descartada' ? this._devolucionSolicitudBanner(surveyId, responseId) : '';
    // La nota del paso a En proceso se ve arriba, para decidir si aprobar sin
    // tener que bajar a la linea temporal; ya aprobada, deja a la vista la
    // ultima nota (por ejemplo, la de la asignacion).
    const notasSolicitud = this._notasDe(surveyId + '::' + responseId);
    const ultimaNota = (e === 'en_proceso' || e === 'aprobada') && notasSolicitud.length ? notasSolicitud[notasSolicitud.length - 1] : null;
    const notaDestacada = ultimaNota ? `<div class="solicitud-nota-destacada${e === 'en_proceso' ? ' is-decision' : ''}">
        <div class="solicitud-nota-cabecera"><span class="solicitud-nota-etiqueta">${e === 'en_proceso' ? 'Última nota · revisar antes de aprobar' : 'Última nota de la solicitud'}</span><span class="solicitud-nota-meta">${this._esc(ultimaNota.autor || 'Nota anterior')}${ultimaNota.fecha ? ' · ' + this._fmtFecha(ultimaNota.fecha) : ''}</span></div>
        <div class="solicitud-nota-texto">${this._esc(ultimaNota.texto)}</div>
      </div>` : '';
    const cands=this._candidaturasDe(surveyId, responseId);
    const asig = cands.length ? !!cands[0].animal_id : false;
    const blacklistBtn = typeof this._btnListaNegraSolicitud === 'function' ? this._btnListaNegraSolicitud(surveyId, r.id, !!blMatch) : '';
    const candCls={en_lista:'',elegido:'aprobada',descartado:'descartada'};
    const actionButtons = e==='descartada'
      ? `<button type="button" class="btn btn-primary btn-sm" data-action="cambiarEstado" data-pass="el" data-arg0="${r.id}" data-arg1="en_proceso" data-arg2="${surveyId}">${Icons.check} Restaurar</button>`
      : e==='aprobada'
        ? `${!asig ? `<button type="button" class="btn btn-primary btn-sm" data-action="showAssignForm" data-arg0="${surveyId}" data-arg1="${r.id}">${Icons.checkCircle} Asignar animal</button>` : ''}
           <button type="button" class="btn btn-sm btn-outline-green" data-action="cambiarEstado" data-pass="el" data-arg0="${r.id}" data-arg1="en_proceso" data-arg2="${surveyId}">${Icons.arrowRight} Reabrir</button>
           <button type="button" class="btn btn-outline-danger btn-sm" data-action="cambiarEstado" data-pass="el" data-arg0="${r.id}" data-arg1="descartada" data-arg2="${surveyId}">${Icons.xCircle} Descartar</button>`
        : e==='en_proceso'
          ? `<button type="button" class="btn btn-primary btn-sm" data-action="aprobarEncuesta" data-arg0="${surveyId}" data-arg1="${r.id}">${Icons.checkCircle} Aprobar</button>
             <button type="button" class="btn btn-sm" data-action="cambiarEstado" data-pass="el" data-arg0="${r.id}" data-arg1="pendiente" data-arg2="${surveyId}">${Icons.arrowRight} Pendiente</button>
             <button type="button" class="btn btn-outline-danger btn-sm" data-action="cambiarEstado" data-pass="el" data-arg0="${r.id}" data-arg1="descartada" data-arg2="${surveyId}">${Icons.xCircle} Descartar</button>`
          : `<button type="button" class="btn btn-primary btn-sm" data-action="showEnProcesoForm" data-arg0="${surveyId}" data-arg1="${r.id}">${Icons.arrowRight} En proceso</button>
             <button type="button" class="btn btn-outline-danger btn-sm" data-action="cambiarEstado" data-pass="el" data-arg0="${r.id}" data-arg1="descartada" data-arg2="${surveyId}">${Icons.xCircle} Descartar</button>`;
    const candHtml = cands.length ? `<div class="detail-section detail-section--fields solicitud-seccion"><div class="detail-section-title">${Icons.users} Candidaturas</div>${cands.map(c=>`<div class="detail-field"><div class="detail-question">${c.tipo==='acogida'?'Acogida':'Adopción'}</div><div class="detail-answer">${c.animal_id?`${this._esc(this._animalName(c.animal_id))} · `:''}<span class="estado-badge ${candCls[c.estado]||''}">${c.estado==='en_lista'?'En lista':c.estado}</span> · desde ${c.fecha ? this._fmtFecha(c.fecha) : '—'}</div></div>`).join('')}</div>` : '';
    const surveyName = ((this.surveys || []).find(s => s.id === surveyId) || {}).name || surveyId;
    const iniciales = this._esc(((r.nombre || '')[0] || '') + ((r.apellidos || '')[0] || '')) || '?';
    this._showDetail(pageId, (r.nombre||'')+' '+(r.apellidos||''), `
      <div class="responder-hero solicitud-hero">
        <div class="response-avatar solicitud-avatar" aria-hidden="true">${iniciales}</div>
        <div class="responder-hero-info">
          <div class="responder-hero-title">${this._esc(((r.nombre || '') + ' ' + (r.apellidos || '')).trim())}</div>
          <div class="responder-hero-sub solicitud-contacto">
            ${r.email ? `<span class="solicitud-dato"><span class="solicitud-dato-label">Email</span>${this._esc(r.email)}</span>` : ''}
            ${r.telefono ? `<span class="solicitud-dato"><span class="solicitud-dato-label">Teléfono</span>${this._esc(r.telefono)}</span>` : ''}
            ${r.fecha_creacion ? `<span class="solicitud-dato"><span class="solicitud-dato-label">Recibida</span>${this._fmtFecha(r.fecha_creacion)}</span>` : ''}
          </div>
          <div class="animal-card-pills solicitud-hero-pills"><span class="estado-badge ${this._estadoCls(e)}">${this._estadoLabel(e)}</span><span class="chip-neutral">${this._esc(surveyName)}</span></div>
        </div>
      </div>
      <div class="detail-actions-wrap">
        ${actionButtons}
        ${blacklistBtn}
        <button type="button" class="btn btn-sm detail-actions-pdf" data-action="exportSingle" data-arg0="${surveyId}" data-arg1="${r.id}">${Icons.download} PDF</button>
      </div>
      ${blBanner}
      ${devolucionBanner}
      ${notaDestacada}
      ${e==='aprobada'?`<div class="alert-item info" style="margin-bottom:16px">${Icons.checkCircle} <span>${asig?'Solicitud aprobada · Animal asignado: '+this._esc(this._animalName(cands[0].animal_id))+'.':'Solicitud aprobada: asigna un animal para continuar.'}</span></div>`:''}
      ${this._seccionesHtml(sections)}
      ${candHtml}
      ${this._notasFichaHtml(surveyId, r.id)}`, detailKey);
  },

  // HTML de las secciones de un cuestionario, ya escapeado. El PDF escapa por
  // su cuenta (pdf-export._esc), por lo que NO se escapea en _buildSections:
  // aqui, en los puntos de render del front.
  _seccionesHtml(sections) {
    return (sections || []).map(s => {
      const fields = (s.fields || []).map(f => {
        const valor = f.value ?? '—';
        const wide = typeof valor === 'string' && (valor.length > 90 || valor.includes('\n'));
        return `<div class="detail-field${wide ? ' detail-field--wide' : ''}"><div class="detail-question">${this._esc(f.label)}</div><div class="detail-answer">${this._esc(valor)}</div></div>`;
      }).join('');
      return `<div class="detail-section detail-section--fields solicitud-seccion"><div class="detail-section-title">${this._esc(s.title)}</div>${fields}</div>`;
    }).join('');
  },

  _animalName(id) { const a=this.animales.find(x=>x.id===id); return a?a.nombre:'(sin animal)'; },

  _animalEstadoLabel(e) { const m={disponible:'Disponible',en_acogida:'En acogida',en_adopcion:'En adopcion',adoptado:'Adoptado',fallecido:'Fallecido'}; return m[e]||e||'Sin estado'; },

  // ==================== GUIA DE PROCESOS / PERFIL / ASIGNACION ====================

  showTutorial(tab) {
    const el = document.getElementById('tutorial-modal');
    const body = document.getElementById('tutorial-content');
    if (!el || !body) return;
    if (!tab) {
      body.innerHTML = this._tutorialMenu();
    } else {
      const titles = { general: 'Flujo general', adopcion: 'Adopcion (perros/gatos)', acogida: 'Acogida', animales: 'Animales, camadas y grupos', redes: 'Redes sociales', apadrinamiento: 'Apadrinamiento', gestion: 'Gestion diaria', estados: 'Estados y consejos' };
      const panels = {
        general: this._tutorialGeneral(),
        adopcion: this._tutorialAdopcion(),
        acogida: this._tutorialAcogida(),
      animales: this._tutorialAnimales(),
      redes: this._tutorialRedes(),
      apadrinamiento: this._tutorialApadrinamiento(),
      gestion: this._tutorialGestion(),
      estados: this._tutorialEstados()
      };
      body.innerHTML = `<button type="button" class="btn btn-outline-green btn-sm tutorial-back" data-action="showTutorial">${Icons.arrowLeft} Todas las guías</button><h3 class="tutorial-guide-title">${titles[tab] || ''}</h3><div class="tutorial-panel">${panels[tab] || ''}</div>`;
    }
    const opening = el.style.display !== 'flex';
    if (opening) this._modalCaptureFocus('tutorial-modal');
    if (opening) this._modalScrollLock(true);
    el.style.display = 'flex';
    this._modalPush('tutorial-modal');
    el.onclick = (e) => { if (e.target === el) this.closeTutorial(); };
    body.scrollTop = 0;
    this.injectIcons();
    this._focusModal(el);
  },

  _tutorialMenu() {
    const guides = [
      ['general', 'Flujo general', 'Vision global del proceso.', Icons.dashboard, 'var(--primary-lighter)', 'var(--success)'],
      ['adopcion', 'Adopcion (perros/gatos)', 'De la solicitud al contrato firmado.', Icons.heart, 'var(--primary-lighter)', 'var(--success)'],
      ['acogida', 'Acogida', 'Familias, casos y cierre.', Icons.home, 'var(--info-light)', 'var(--info-strong)'],
      ['animales', 'Animales, camadas y grupos', 'Alta individual y alta masiva.', Icons.paw, 'var(--primary-lighter)', 'var(--success)'],
      ['apadrinamiento', 'Apadrinamiento', 'Padrinos, aportes e historial.', Icons.paw, '#f3e8ff', '#7c3aed'],
      ['gestion', 'Gestion diaria', 'Gastos, vencimientos, donaciones y socios.', Icons.calendar, 'var(--info-light)', 'var(--info-strong)'],
      ['estados', 'Estados y consejos', 'Que significa cada estado.', Icons.checkCircle, 'var(--primary-lighter)', 'var(--success)']
    ];
    return `<div class="guide-menu">${guides.map(([k, t, d, ic, bg, fg]) => `<button type="button" class="guide-menu-item" data-action="showTutorial" data-arg0="${k}"><span class="guide-menu-icon" style="background:${bg};color:${fg}">${ic}</span><span class="guide-menu-text"><b>${t}</b><small>${d}</small></span><span class="guide-menu-chevron">${Icons.chevronRight}</span></button>`).join('')}</div>
    <div class="guide-note">${Icons.info} <span>Los estados se pueden mover hacia delante y hacia atras en cualquier momento desde la ficha de cada solicitud.</span></div>
    <h4 class="tutorial-section-title">Accesos directos</h4>
    ${this._tutorialIndex()}`;
  },

  _flowDiagram(nodes, accent) {
    const X = 16, W = 312, H = 54, GAP = 24, NUM = 13, TOP = 14;
    const h = TOP + nodes.length * (H + GAP) + 4;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${X + W + X} ${h}" role="img" aria-label="Diagrama del flujo de procesos">`;
    nodes.forEach((n, i) => {
      const y = TOP + i * (H + GAP);
      const cy = y + H / 2;
      const cxNum = X + NUM + 4;
      const cx = cxNum + NUM + 12;
      const branch = i >= 3;
      s += `<rect x="${X}" y="${y}" width="${W}" height="${H}" rx="12" fill="#ffffff" stroke="${branch ? accent : '#d1d5db'}" stroke-width="1.5"/>`;
      s += `<circle cx="${cxNum}" cy="${cy}" r="${NUM}" fill="${branch ? accent : 'var(--gray-400)'}"/><text x="${cxNum}" y="${cy + 4.5}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#ffffff">${i + 1}</text>`;
      s += `<text x="${cx}" y="${cy - 1}" font-size="13.5" font-weight="700" fill="#1f2937">${n[0]}</text>`;
      if (n[1]) s += `<text x="${cx}" y="${cy + 15}" font-size="10.5" fill="#6b7280">${n[1]}</text>`;
      if (i < nodes.length - 1) {
        const y1 = y + H, y2 = y1 + GAP;
        s += `<line x1="${X + W / 2}" y1="${y1}" x2="${X + W / 2}" y2="${y2}" stroke="#cbd5e1" stroke-width="2"/>`;
        s += `<path d="M ${X + W / 2 - 5} ${y2 - 5} L ${X + W / 2} ${y2} L ${X + W / 2 + 5} ${y2 - 5}" fill="none" stroke="#cbd5e1" stroke-width="2"/>`;
      }
    });
    return s + '</svg>';
  },

  _guideStep(icon, title, text, loc, green) {
    const bg = green ? 'var(--primary-lighter)' : 'var(--info-light)';
    const fg = green ? 'var(--success)' : 'var(--info-strong)';
    return `<div class="guide-step"><div class="guide-step-icon" style="background:${bg};color:${fg}">${icon}</div><div class="guide-step-body"><h4>${title}</h4><p>${text}</p>${loc ? `<span class="guide-step-loc">${Icons.mapPin} ${loc}</span>` : ''}</div></div>`;
  },

  _jumpTo(page) {
    this.closeTutorial();
    this.closeProfile();
    location.hash = '#' + page;
  },

  _tutorialGeneral() {
    return `
      <div class="guide-diagram">${this._flowDiagram([
        ['Solicitud llega', 'pre-adopcion perros / gatos / acogida'],
        ['Revisa y toma notas', 'Pendiente → En proceso'],
        ['Aprueba o descarta', 'Aprobar crea la candidatura'],
        ['Asigna animal (y familia)', 'desde la ficha de la solicitud'],
        ['Proceso por fases', 'contrato, entrega, prueba y seguimiento'],
        ['Cierre', 'adoptado / familia libre']
      ], '#1FC95B')}</div>
      <div class="guide-note">${Icons.info} <span>La barra de estado del detalle te deja mover la solicitud hacia delante y hacia atras en cualquier momento: <b>Pendiente</b>, <b>En proceso</b>, <b>Aprobar</b> y <b>Descartar</b>.</span></div>
      <div class="guide-note">${Icons.info} <span>Sin red no pasa nada: los cambios se encolan (insignia "N pendientes" arriba) y se envian solos al volver la conexion. El boton <b>Guardar</b> se bloquea con "Guardando..." para no duplicar.</span></div>
      <div class="guide-cols">
        <div class="guide-card"><div class="guide-card-icon" style="background:var(--info-light);color:var(--info-strong)">${Icons.home}</div><h4>Ruta de acogida</h4><p>La encuesta de <b>pre-acogida</b> aprobada crea la familia acogedora con su capacidad (<b>max. de animales configurable</b>; 1 si no se indica). Se asigna animal y familia, y el caso se sigue en <b>Acogidas activas</b>: Entrega → En casa → Finalizada. El <b>contrato de acogida</b> es opcional.</p><button type="button" class="btn btn-sm btn-outline-green" data-action="showTutorial" data-arg0="acogida">Ver guia de acogida</button></div>
        <div class="guide-card"><div class="guide-card-icon" style="background:var(--primary-lighter);color:var(--success)">${Icons.heart}</div><h4>Ruta de adopcion</h4><p>La encuesta <b>pre-adopcion</b> (perros/gatos) aprobada permite asignar un animal disponible y abrir el caso en <b>Adopciones</b>. El caso avanza por <b>7 fases</b> (Encuesta recibida → Revision → Visita domiciliaria → Contrato → Entrega → Prueba → Seguimiento): el contrato exige <b>foto y nombre del animal</b>, firma y terminos aceptados, y cada fase bloquea el avance hasta cumplir su requisito.</p><button type="button" class="btn btn-sm btn-outline-green" data-action="showTutorial" data-arg0="adopcion">Ver guia de adopcion</button></div>
      </div>`;
  },

  _tutorialAdopcion() {
    return `
      <div class="guide-diagram">${this._flowDiagram([
        ['Encuesta recibida', 'solicitud pre-adopcion'],
        ['Revision', 'contacto y valoracion'],
        ['Visita domiciliaria', 'entorno y convivencia'],
        ['Contrato', 'foto + firma + terminos'],
        ['Entrega', 'fecha + checklist'],
        ['Prueba', 'adaptacion 15-30 dias'],
        ['Seguimiento', 'hitos 1, 3, 6 y 12 meses'],
        ['Adoptado', 'animal fuera de disponibles']
      ], 'var(--success)')}</div>
      ${this._guideStep(Icons.dog, '1. La solicitud llega', 'Cada persona que completa la encuesta de pre-adopcion (perros o gatos) aparece en su listado con estado <b>Pendiente</b>. Todo se gestiona desde el detalle de la persona (pulsando sobre ella).', 'Encuestas > Perros / Gatos', true)}
      ${this._guideStep(Icons.clipboard, '2. Revisa la solicitud', 'En el detalle puedes leer sus respuestas, dejar una <b>nota</b> y pasarla a <b>En proceso</b> mientras la valoras. Usa el buscador y los filtros para ordenar la lista (pendientes, aprobadas, etc.).', 'Detalle: botones Nota y En proceso', true)}
      ${this._guideStep(Icons.checkCircle, '3. Aprueba o descarta', 'Cuando termines pulsa <b>Aprobar</b>: se crea su candidatura automaticamente y pasa a la lista de aprobados. Con <b>Descartar</b> se aparta. <br><b>Importante:</b> si la solicitud vuelve a Pendiente (o se descarta), deja de ser candidata y ya no podra asignarsele animal.', 'Detalle: botones Aprobar / Descartar', true)}
      ${this._guideStep(Icons.paw, '4. Asigna el animal', 'Reabre el detalle de la persona ya aprobada: veras el bloque <b>Asignar animal</b>. Elige un animal disponible y guarda. El estado pasa a <b>Elegida</b> y se crea el caso en Adopciones.', 'Ficha de la solicitud aprobada', true)}
      ${this._guideStep(Icons.fileText, '5. Contrato de adopcion', 'En <b>Adopciones</b>, abre el caso y pulsa <b>Nuevo contrato</b>. El documento exige la <b>foto del animal</b> (si no tiene, se sube ahi) y permite corregir su <b>nombre</b>; despues se firma en pantalla, se marcan los <b>terminos y condiciones</b> y, si hay tutor, se anaden sus datos y firma. El PDF incluye el anexo de terminos y <b>Enviar por email</b> manda contrato + terminos.', 'Adopciones > caso > Contrato', true)}
      ${this._guideStep(Icons.checkCircle, '6. Entrega, prueba y seguimiento', 'El caso avanza por el <b>stepper de 7 fases</b> y cada salto tiene requisito: desde <b>Contrato</b> hace falta el contrato firmado; desde <b>Entrega</b>, la fecha y el <b>checklist obligatorio</b> (los opcionales no bloquean); desde <b>Prueba</b>, registrar la adaptacion de <b>15-30 dias</b>. En <b>Seguimiento</b> se marcan los hitos de <b>1, 3, 6 y 12 meses</b>. <b>Retroceder</b> pide confirmacion y conserva los datos.', 'Adopciones > caso > fases', true)}
      ${this._guideStep(Icons.eye, '7. Ver el cuestionario desde el caso', 'En el detalle del caso, el bloque <b>Solicitud de origen</b> tiene el boton <b>Ver cuestionario</b>: abre las respuestas tal cual se ven en Encuestas, con opcion a PDF o a saltar a su ficha.', 'Adopciones > caso', true)}
      ${this._guideStep(Icons.trash, '8. Anular un caso', 'Con <b>Eliminar</b> se borra el caso (y su contrato si lo hay) con rollback automatico: el animal vuelve a <b>Disponible</b>, la solicitud pasa de Aprobada a <b>En proceso</b> y la candidatura se libera. Puedes reasignar desde cero.', 'Adopciones > caso > Eliminar', false)}
      ${this._guideStep(Icons.plus, '9. Alta manual (sin encuesta)', 'Con <b>Nuevo</b> creas un caso a mano; usa <b>Vincular animal</b> para reservarlo (si no, queda solo texto). El detalle llega del contrato y del cuestionario si lo hay.', 'Adopciones > Nuevo', false)}
      ${this._guideStep(Icons.eye, '10. Ejemplo de contrato', 'El documento real se previsualiza en <b>Adopciones > caso > Contrato</b>: ahi puedes verlo, descargarlo en PDF y enviarlo por email.', 'Adopciones > caso > Contrato', true)}`;
  },

  _tutorialAcogida() {
    return `
      <div class="guide-diagram">${this._flowDiagram([
        ['Solicitud llega', 'encuesta pre-acogida'],
        ['Revisa y toma notas', 'Pendiente → En proceso'],
        ['Aprueba: crea la familia', 'capacidad configurable'],
        ['Asigna animal y familia', 'estado → Elegida'],
        ['Seguimiento del caso', 'Entrega → En casa → Finalizada'],
        ['Cierre', 'animal Disponible, familia Libre'],
        ['Caso eliminado', 'animal Disponible · solicitud En proceso']
      ], 'var(--info-strong)')}</div>
      ${this._guideStep(Icons.home, '1. La solicitud llega', 'Cada persona que completa la encuesta de <b>pre-acogida</b> aparece en el listado con estado <b>Pendiente</b>.', 'Encuestas > Acogida', false)}
      ${this._guideStep(Icons.clipboard, '2. Revisa la solicitud', 'Abre el detalle, lee sus respuestas, deja <b>notas</b> y marca <b>En proceso</b> mientras la valoras.', 'Detalle: botones Nota y En proceso', false)}
      ${this._guideStep(Icons.checkCircle, '3. Aprueba (crea la familia)', 'Al aprobar se crea la <b>familia acogedora</b> a partir de los datos de la encuesta (con la <b>capacidad</b> de la familia; si no se indica, 1) y la candidatura de la persona. Si ya existe coincidira automaticamente.', 'Detalle: boton Aprobar', false)}
      ${this._guideStep(Icons.paw, '4. Asigna animal y familia', 'En el detalle de la persona aprobada usa el bloque <b>Asignar animal</b>: elige el animal disponible y confirma la familia acogedora (verde = libre). El estado pasa a <b>Elegida</b> y se crea el caso.', 'Ficha de la solicitud aprobada', false)}
      ${this._guideStep(Icons.clock, '5. Seguimiento del caso', 'El caso se controla en <b>Acogidas activas</b> con los botones de fase: <b>Entrega → En casa → Finalizada</b>.', 'Acogidas activas', false)}
      ${this._guideStep(Icons.fileText, '6. Contrato de acogida (opcional)', 'En cada caso tienes <b>Contrato de acogida</b>: documento con los datos del animal, la familia y las condiciones para firmar en papel. Exige <b>foto del animal</b> (y permite corregir su nombre); se puede <b>guardar una copia de los datos</b> y reemplazarla con <b>Actualizar copia</b> aunque la ficha cambie. <b>No es obligatorio</b> ni bloquea las fases.', 'Acogidas activas > Contrato de acogida', false)}
      ${this._guideStep(Icons.checkCircle, '7. Cierre', 'Al marcar <b>Finalizada</b> (pide confirmacion) el animal vuelve a <b>Disponible</b> y la familia vuelve a <b>Libre</b> si queda por debajo de su capacidad (Ocupada solo al llenarla), lista para otra acogida.', 'Acogidas activas', false)}
      ${this._guideStep(Icons.checkCircle, '8. Cerrar un caso', 'Al cerrar una acogida eliges <b>Finalizada</b> o <b>Anulada</b> y dejas un motivo. El caso <b>no se borra</b>: queda en el historial del animal y de la familia, y puedes consultarlo en el filtro <b>Cerradas</b>. Al eliminar una familia, sus acogidas abiertas se cierran igual y se conservan.', 'Acogidas activas', false)}`;
  },

  _tutorialAnimales() {
    return `
      <div class="guide-diagram">${this._flowDiagram([
        ['Elige el camino', 'Nuevo (1) o Alta de camada (N)'],
        ['Datos basicos', 'nombre, especie, raza, sexo'],
        ['Grupo / Camada', 'elige existente o crea uno'],
        ['Estado inicial', 'Disponible'],
        ['Ficha animal', 'foto, grupo, hermanos, documentos'],
        ['Sale a adopcion o acogida', 'desde la solicitud aprobada']
      ], 'var(--success)')}</div>
      ${this._guideStep(Icons.paw, '1. Donde se crean', 'Entra en <b>Animales</b>: arriba hay dos botones. <b>Nuevo</b> registra un animal a la vez; <b>Alta de camada</b> crea varios de golpe con el mismo grupo. Los filtros de <b>estado</b> y <b>especie</b> ordenan el inventario.', 'Animales', true)}
      ${this._guideStep(Icons.plus, '2. Nuevo animal', 'Obligatorios: <b>Nombre, Especie, Raza, Sexo</b> y <b>Estado</b>. En Especie eliges entre las <b>10 domesticas</b> (Perro, Gato, Conejo, Hamster, Pajaro, Tortuga, Huron, Cobaya, Erizo, Pez) u <b>Otro...</b> (y escribes la tuya). Edad, peso, microchip y descripcion pueden rellenarse despues con <b>Editar</b>.', 'Animales > Nuevo', true)}
      ${this._guideStep(Icons.users, '3. Crear un grupo (no hay pantalla aparte)', 'Los grupos <b>se crean al dar de alta un animal</b>: en <b>Grupo / Camada</b> elige <b>Crear grupo nuevo...</b> y escribe el nombre (p. ej. <i>Camada Luna Mayo 2026</i>); al guardar ya existe. Si prefieres varios de golpe, usa <b>Alta de camada</b>: el <b>Nombre del grupo</b> crea el grupo y sus N animales a la vez. Tambien puedes crearlo desde la <b>ficha de un animal ya dado de alta</b> con <b>Editar</b>.', 'Animales > Nuevo > Grupo / Camada', true)}
      ${this._guideStep(Icons.checkCircle, '4. Unirse a un grupo existente', '<b>Grupo / Camada</b> es un <b>selector con todos los grupos existentes</b> (con el numero de miembros): no hace falta teclear el nombre. Al elegirlo el animal se une <b>y se rellenan solos especie, raza, edad y sexo</b> con los del primer miembro (solo al crear, no al editar). Dos animales con el mismo nombre (mayusculas y acentos no importan) forman un solo grupo; si escribes un nombre que ya existia, al salir del campo te lo selecciona solo.', 'Nuevo Animal > Grupo / Camada', true)}
      ${this._guideStep(Icons.check, '5. Grupo obligatorio', 'El check <b>Grupo obligatorio</b> marca que el grupo es parte del seguimiento (no un dato decorativo): en la ficha aparece el aviso al lado del nombre. En el alta de camada viene <b>activado</b> por defecto.', 'Nuevo Animal', false)}
      ${this._guideStep(Icons.paw, '6. Alta de camada (varios de golpe)', 'Boton <b>Alta de camada</b>: <b>Nombre del grupo</b> + <b>Nombre base</b> + <b>Cantidad</b> (de 1 a 12) + especie, raza, edad y sexo. Crea los N animales con el mismo grupo, estado <b>Disponible</b>, descripcion <b>Camada: ...</b> y fecha de ingreso de hoy. Los nombres se numeran con romanos: <b>Luna I, Luna II, Luna III</b> (con cantidad 1 solo sale <i>Luna</i>). <b>Necesita conexion</b>: son varias altas seguidas.', 'Animales > Alta de camada', true)}
      ${this._guideStep(Icons.users, '7. Como se ven los grupos', 'En el listado, un grupo con 2 o mas miembros se pinta como un <b>bloque con cabecera</b>: foto (collage de los miembros o foto propia), nombre, cuantos son, cuantos disponibles y un boton <b>Ver grupo</b>. Dentro estan sus tarjetas. Los grupos de un solo animal salen como tarjeta normal con su insignia, que tambien abre el grupo.', 'Animales', true)}
      ${this._guideStep(Icons.eye, '8. Ficha de grupo', 'Pulsar <b>Ver grupo</b> abre su ficha con <b>foto</b>, descripcion, notas y la lista de miembros con su estado (clic en un miembro abre su ficha). Con <b>Editar grupo</b> cambias nombre, foto, descripcion y notas; <b>renombrar</b> lo aplica a todos los miembros y, si el nombre ya existia, unifica los dos grupos en uno. <b>Anadir animal</b> abre el formulario ya rellenado con los datos del grupo.', 'Animales > Ver grupo', true)}
      ${this._guideStep(Icons.users, '9. Separar del grupo', 'En la ficha del animal, campo <b>Grupo / Camada</b>, los botones <b>Ver grupo</b> y <b>Separar</b>. Separar quita el animal del grupo (con confirmacion): queda con su propia ficha y, si era el ultimo, la ficha del grupo se elimina.', 'Animales > ficha > Grupo / Camada', false)}
      ${this._guideStep(Icons.heart, '10. Estado, urgencia y asignacion', 'Estados: <b>Disponible</b>, <b>En acogida</b>, <b>Reservado</b> (reservado por un caso de adopcion), <b>Adoptado</b> y <b>Fallecido</b>. Solo los <b>Disponibles</b> se pueden elegir al asignar animal desde la solicitud aprobada; al firmar el contrato el animal queda <b>Adoptado</b> y deja de salir en las opciones. El check <b>Necesita acogida/adopcion urgente</b> del formulario muestra la insignia roja <b>Urgente</b> y coloca el animal el primero en el selector de asignacion.', 'Animales > ficha > Estado', false)}
      ${this._guideStep(Icons.clipboard, '11. Foto y seguimiento', 'La <b>foto principal</b> se sube a Drive desde el propio formulario (opcional en la ficha, <b>obligatoria para firmar un contrato</b>) o puedes poner una ruta tipo <code>assets/animales/luna.jpg</code>. Desde la ficha se gestionan ademas apadrinamientos, gastos veterinarios, documentos y publicaciones de Redes.', 'Animales > ficha', false)}
      ${this._guideStep(Icons.paw, '12. Especies admitidas', 'Ademas de <b>Perro</b> y <b>Gato</b> puedes registrar <b>Conejo, Hámster, Pájaro, Tortuga, Hurón, Cobaya, Erizo</b> y <b>Pez</b> (cualquier otra con <b>Otro...</b>). Se gestionan igual: grupos, urgencias, acogida y adopcion. <b>No hay encuesta propia</b>: las solicitudes de cualquier especie se tramitan con las encuestas de <b>perros, gatos</b> y la de <b>acogida</b>.', 'Animales > Nuevo', false)}
      <div class="guide-note">${Icons.info} <span><b>Resumen en una linea:</b> para crear un grupo elige <b>Crear grupo nuevo</b> en el selector <b>Grupo / Camada</b> (o escribe el mismo nombre en dos o mas animales). <b>Los grupos se unen por nombre</b> (mayusculas y acentos no importan), asi que aunque estuvieran partidos, al abrir Animales se corrigen solos. En la cabecera, <b>CSV</b> descarga el inventario con las columnas <b>grupo</b> y <b>grupo_id</b> para revisarlos en Excel.</span></div>`;
  },

  _tutorialRedes() {
    return `
      <div class="guide-diagram">${this._flowDiagram([
        ['Elige animal', 'foto + datos'],
        ['Revisa plantilla', 'caption editable'],
        ['Publica (simulado)', 'historial local'],
        ['Conecta Instagram', 'Meta: cuenta + App'],
        ['Historial real', 'enlaces en la ficha']
      ], '#e91e63')}</div>
      ${this._guideStep(Icons.heart, '1. Elige animal y tipo', 'En <b>Redes</b> selecciona el animal y el tipo (<b>Adopcion</b> con contrato o <b>Acogida</b> temporal): veras su foto y el texto <b>plantilla</b> ya rellenado (datos, iconos, telefonos de contacto y hashtags). Tambien se llega con el boton <b>Publicar</b> de su ficha.', 'Redes', true)}
      ${this._guideStep(Icons.pencil, '2. Ajusta y previsualiza', 'Edita el caption (contador hasta 2200) o usa <b>Copiar texto</b>. La <b>vista previa</b> muestra como quedaria el post.', 'Redes > Vista previa', true)}
      ${this._guideStep(Icons.checkCircle, '3. Publica', 'Pulsa <b>Publicar</b>: de momento se guarda como <b>simulada</b> (naranja) con su enlace de ejemplo en el historial. Aparece tambien en la ficha del animal.', 'Redes > Publicar', true)}
      ${this._guideStep(Icons.info, '4. Conexion real (pendiente)', 'Para publicar de verdad hace falta cuenta de Empresa/Creador vinculada a Facebook + App de Meta. Entonces cada post guardara su enlace real y saldra en la ficha como "Ver post".', 'Meta Business', false)}`;
  },

  _tutorialApadrinamiento() {
    return `
      <div class="guide-diagram">${this._flowDiagram([
        ['Animal apadrinable', 'check + disponible/en acogida'],
        ['Nuevo apadrinamiento', 'socio o externo + aporte'],
        ['Varios padrinos', 'total €/mes en ficha'],
        ['Convertir a socio', 'externo pasa a Socios'],
        ['Finalizar', 'se libera, queda historial']
      ], '#7c3aed')}</div>
      ${this._guideStep(Icons.paw, '1. Marca el animal', 'En nuevo/editar animal activa <b>Acepta apadrinamiento</b>. Solo con el check y estado disponible/en acogida sale el boton de apadrinar.', 'Animales > ficha', true)}
      ${this._guideStep(Icons.users, '2. Socio o externo', 'Al apadrinar elige un <b>socio existente</b> o crea un <b>externo</b> (nombre + contacto + aporte €/mes). Un animal puede tener varios padrinos a la vez.', 'Ficha animal > Apadrinamientos', true)}
      ${this._guideStep(Icons.checkCircle, '3. Seguimiento', 'La ficha suma el total mensual. En la ficha del socio veras "Apadrina a" con su historial.', 'Fichas', true)}
      ${this._guideStep(Icons.trash, '4. Finalizar o convertir', '<b>Finalizar</b> cierra el apadrinamiento (queda en historial). Un externo se <b>convierte a socio</b> con un toque, enlazando su historial.', 'Ficha animal', false)}`;
  },

  _tutorialGestion() {
    return `
      <div class="guide-diagram">${this._flowDiagram([
        ['Gasto veterinario', 'ficha del animal'],
        ['Vencimiento', 'widget + aviso'],
        ['Donacion', 'pantalla Donaciones'],
        ['Socio / voluntario', 'cuota + carnet'],
        ['Documento', 'referencia en ficha'],
        ['Actividad', 'traza + CSV'],
        ['Horas de voluntariado', 'ficha del socio'],
        ['Memoria anual', 'Reportes por ejercicio'],
        ['Almacen', 'inventario compartido']
      ], 'var(--info-strong)')}</div>
      ${this._guideStep(Icons.activity, '1. Gastos veterinarios', 'En la ficha del animal, seccion <b>Gastos</b>: fecha, concepto e importe, con total acumulado.', 'Animales > ficha', false)}
      ${this._guideStep(Icons.calendar, '2. Vencimientos', 'El widget del dashboard avisa (Vencido/Hoy/En N dias). Marca <b>Hecho</b> o elimina desde ahi mismo.', 'Dashboard', false)}
      ${this._guideStep(Icons.heart, '3. Donaciones', 'Pantalla propia con total, alta y baja. Cada donacion queda en su hoja.', 'Donaciones', false)}
      ${this._guideStep(Icons.users, '4. Socios y voluntarios', 'Perfiles <b>Socio</b>, <b>Voluntario</b> o <b>Ambos</b> (la cuota solo aplica a socios). El carnet cambia de color por perfil.', 'Socios', false)}
      ${this._guideStep(Icons.fileText, '5. Documentos', 'En la ficha, seccion <b>Documentos</b> > <b>Añadir documento</b>: nombre, tipo (Cartilla/Vacunas/Analitica/Otro) y fichero <b>PDF o imagen</b>. Requiere conexion: se sube a la carpeta de Drive y queda enlazado con <b>Ver</b>. Borrar elimina la fila <b>y</b> el fichero de Drive.', 'Animales > ficha', false)}
      ${this._guideStep(Icons.barChart, '6. Memoria anual', 'En <b>Reportes</b>, tarjeta <b>Memoria anual</b>: elige ejercicio y revisa adopciones, altas, donaciones, gastos, balance, socios y apadrinamientos.', 'Reportes', false)}
      ${this._guideStep(Icons.clipboard, '7. Almacén', 'Pantalla <b>Almacén</b>: <b>Nuevo</b> con nombre, unidad, cantidad y minimo. Los botones <b>+1/−1</b> descuentan al momento (compartido entre dispositivos). En rojo lo que esta bajo minimo. <b>Editar</b> corrige datos, la papelera elimina.', 'Almacén', false)}
      ${this._guideStep(Icons.clipboard, '8. Registro de actividad', 'La pantalla <b>Actividad</b> guarda una traza de los cambios importantes (estados, fases, contratos, voluntariado) con filtro y <b>exportacion CSV</b>.', 'Más > Registro de actividad', false)}
       ${this._guideStep(Icons.users, '9. Voluntariado', 'En la ficha de un socio <b>Voluntario</b> o <b>Ambos</b>, se registran las fechas de inicio y fin del voluntariado y las anotaciones. La lista de Socios muestra el periodo.', 'Socios > ficha', false)}
      ${this._guideStep(Icons.barChart, '10. Analitica', 'En <b>Reportes</b>, la tarjeta de analitica resume respuestas por encuesta y estado, duracion media de acogidas y voluntariado con periodos registrados.', 'Reportes', false)}`;
  },

  _contratoEjemploHtml() {
    if (typeof PdfExport === 'undefined') return '';
    const demo = { adopcion_id: 'EJEMPLO', animal: 'Max (Labrador)', nombre_definitivo: 'Max', especie: 'Perro', raza: 'Labrador', edad: '2 años', animal_capa: 'Amarilla', animal_color: 'Crema', animal_tamano: 'Grande', donacion_adoptante: 100, indemnizacion_importe: 900, ciudad: 'Irun', fecha: new Date().toISOString().slice(0, 10), f1_nombre: 'Nombre Apellido', f1_dni: '12345678A', f1_email: 'ejemplo@email.com', f1_telefono: '600123123', f1_firma: '', f2_nombre: '', f2_rol: '', f2_firma: '' };
    const html = PdfExport._buildContracto(demo, PdfExport._logoFallback);
    return `<iframe title="Ejemplo de contrato" srcdoc="${html.replace(/"/g, '&quot;')}" style="width:100%;height:420px;border:1px solid var(--gray-200);border-radius:8px;background:#fff;margin-top:8px"></iframe>`;
  },

  _tutorialEstados() {
    const estados = [
      ['pendiente', 'Pendiente', 'Acaba de llegar o se ha vuelto a desmarcar. Aun no se asigna nada.'],
      ['en_proceso', 'En proceso', 'Se esta valorando: se revisan respuestas y se dejan notas.'],
      ['aprobada', 'Aprobada', 'Candidata: desde su ficha se le puede asignar animal (y familia en acogida).'],
      ['descartada', 'Descartada', 'Apartada del proceso. No cuenta en el total activo.'],
      ['elegida', 'Elegida', 'Tiene animal asignado y un caso abierto (adopcion o acogida).']
    ];
    return `
      <div class="guide-note">${Icons.info} <span>Los estados se guardan <b>por solicitud</b> y se muestran siempre como etiqueta de color junto a cada persona. Cambiar de estado es <b>reversible</b> en cualquier momento.</span></div>
      <h4 class="guide-subtitle">Que significa cada estado</h4>
      <div class="guide-estados">${estados.map(e=>`<div class="guide-estado"><span class="estado-badge ${e[0]}">${e[1]}</span><p>${e[2]}</p></div>`).join('')}</div>
      <h4 class="guide-subtitle">Estados del animal</h4>
      <div class="guide-estados">${[['Disponible','Listo para asignar a adopcion, acogida o apadrinamiento.'],['En acogida','Vive con una familia acogedora.'],['En adopcion','Reservado: asignado a un caso de adopcion.'],['Adoptado','Contrato firmado; fuera de disponibles.'],['Fallecido','Baja: conserva el historial pero no se asigna.']].map(e=>`<div class="guide-estado"><span class="estado-badge">${e[0]}</span><p>${e[1]}</p></div>`).join('')}</div>
      <h4 class="guide-subtitle">Fases de la adopcion</h4>
      <div class="guide-estados">${[['Encuesta recibida','Solicitud recibida: revisa contacto y animal.'],['Revision','Cuestionario, contacto y valoracion.'],['Visita domiciliaria','Comprueba el entorno donde vivira.'],['Contrato','Obligatorio: foto, firma y terminos.'],['Entrega','Fecha de entrega + checklist.'],['Prueba','Adaptacion de 15-30 dias.'],['Seguimiento','Hitos a 1, 3, 6 y 12 meses.']].map(e=>`<div class="guide-estado"><span class="estado-badge">${e[0]}</span><p>${e[1]}</p></div>`).join('')}</div>
      <div class="guide-note">${Icons.info} <span><b>Prueba</b> es el periodo corto de adaptacion (15-30 dias); <b>Seguimiento</b> es el acompanamiento a largo plazo. Cada fase bloquea el avance hasta cumplir su requisito.</span></div>`;
  },

  _tutorialIndex() {
    return `
      <div class="guide-index">
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="encuestas-perros"><span class="guide-index-icon" style="background:var(--primary-lighter);color:var(--success)">${Icons.dog}</span><div><b>Encuestas > Perros</b><small>Revisar solicitudes, aprobar/descartar, notas y asignar animal en la ficha.</small></div></button>
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="encuestas-gatos"><span class="guide-index-icon" style="background:var(--primary-lighter);color:var(--success)">${Icons.cat}</span><div><b>Encuestas > Gatos</b><small>Igual que perros, para la encuesta de gatos.</small></div></button>
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="encuestas-acogida"><span class="guide-index-icon" style="background:var(--info-light);color:var(--info-strong)">${Icons.home}</span><div><b>Encuestas > Acogida</b><small>Solicitudes de acogida. Al aprobar se crea la familia.</small></div></button>
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="animales"><span class="guide-index-icon" style="background:var(--primary-lighter);color:var(--success)">${Icons.heart}</span><div><b>Animales</b><small>Registrar animales, camadas/grupos y ver disponibilidad (Disponible / En acogida / Adoptado).</small></div></button>
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="acogidas"><span class="guide-index-icon" style="background:var(--info-light);color:var(--info-strong)">${Icons.home}</span><div><b>Acogidas (resumen)</b><small>Dashboard de familias, casos activos, cierres y alertas.</small></div></button>
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="acogidas-familias"><span class="guide-index-icon" style="background:var(--info-light);color:var(--info-strong)">${Icons.users}</span><div><b>Familias de acogida</b><small>Familias acogedoras, su capacidad y animales que tienen.</small></div></button>
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="acogidas-activas"><span class="guide-index-icon" style="background:var(--info-light);color:var(--info-strong)">${Icons.home}</span><div><b>Acogidas activas</b><small>Casos en curso: avanzar la fase y generar el contrato de acogida opcional.</small></div></button>
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="adopciones"><span class="guide-index-icon" style="background:var(--primary-lighter);color:var(--success)">${Icons.fileText}</span><div><b>Adopciones</b><small>Casos de adopcion y contratos con firma en pantalla + PDF.</small></div></button>
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="socios"><span class="guide-index-icon" style="background:var(--primary-lighter);color:var(--success)">${Icons.users}</span><div><b>Socios</b><small>Socios activos/inactivos con generacion del carnet.</small></div></button>
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="blacklist"><span class="guide-index-icon" style="background:#fee2e2;color:#dc2626">${Icons.ban}</span><div><b>Lista negra</b><small>Personas apartadas: apareceran avisos al abrir su solicitud.</small></div></button>
        <!-- Redes oculto temporalmente -->
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="reportes"><span class="guide-index-icon" style="background:var(--info-light);color:var(--info-strong)">${Icons.barChart}</span><div><b>Reportes</b><small>Analitica, memoria anual y exportaciones por ejercicio.</small></div></button>
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="actividad"><span class="guide-index-icon" style="background:var(--primary-lighter);color:var(--success)">${Icons.clipboard}</span><div><b>Registro de actividad</b><small>Traza de cambios con filtro y exportacion CSV.</small></div></button>
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="donaciones"><span class="guide-index-icon" style="background:var(--primary-lighter);color:var(--success)">${Icons.heart}</span><div><b>Donaciones</b><small>Libro de donaciones puntuales con total.</small></div></button>
        <button type="button" class="guide-index-item" data-action="_jumpTo" data-arg0="almacen"><span class="guide-index-icon" style="background:var(--info-light);color:var(--info-strong)">${Icons.box}</span><div><b>Almacén</b><small>Inventario compartido con aviso de bajo stock.</small></div></button>
        <button type="button" class="guide-index-item" data-action="showTutorial" data-arg0="apadrinamiento"><span class="guide-index-icon" style="background:#f3e8ff;color:#7c3aed">${Icons.paw}</span><div><b>Apadrinamiento</b><small>Varios padrinos (socios o externos) por animal, con aporte mensual.</small></div></button>
      </div>`;
  },

  closeTutorial() {
    const el = document.getElementById('tutorial-modal');
    if (!el || el.style.display === 'none') return;
    el.style.display = 'none';
    el.onclick = null;
    this._modalScrollLock(false);
    this._modalRemove('tutorial-modal');
    this._modalRestoreFocus('tutorial-modal');
  },

  showProfile() {
    const el = document.getElementById('profile-modal');
    const body = document.getElementById('profile-content');
    if (!el || !body) return;
    const u = this._identity(this.userProfile, typeof Auth !== 'undefined' ? Auth.currentUser : null);
    body.innerHTML = `
      <div class="profile-hero">
        <div class="profile-avatar">${this._esc(u.avatar)}</div>
        <div class="profile-name">${this._esc(u.name)}</div>
        <div class="profile-email">${u.email ? this._esc(u.email) : ''}</div>
        <div><span class="estado-badge en_proceso">${this._esc(u.roleLabel)}</span></div>
      </div>
      <div class="profile-actions">
        <button type="button" class="btn btn-primary btn-sm" data-action="showTutorialFromProfile">${Icons.helpCircle} Guia de procesos</button>
        <button type="button" class="btn btn-danger btn-sm" data-action="doLogout">${Icons.xCircle} Cerrar sesion</button>
      </div>`;
    this._modalCaptureFocus('profile-modal');
    if (el.style.display !== 'flex') this._modalScrollLock(true);
    el.style.display = 'flex';
    this._modalPush('profile-modal');
    el.onclick = (e) => { if (e.target === el) this.closeProfile(); };
    this.injectIcons();
    this._focusModal(el);
  },

  closeProfile() {
    const el = document.getElementById('profile-modal');
    if (!el || el.style.display === 'none') return;
    el.style.display = 'none';
    el.onclick = null;
    this._modalScrollLock(false);
    this._modalRemove('profile-modal');
    this._modalRestoreFocus('profile-modal');
  },

  showInfoModal(title, html) {
    const modal = document.getElementById('info-modal');
    const titleEl = document.getElementById('info-title');
    const body = document.getElementById('info-body');
    if (!modal || !body) return;
    if (titleEl) titleEl.textContent = title || 'Detalle';
    body.innerHTML = html;
    body.removeAttribute('data-manager');
    const opening = modal.style.display !== 'flex';
    if (opening) this._modalCaptureFocus('info-modal');
    if (opening) this._modalScrollLock(true);
    modal.style.display = 'flex';
    this._modalPush('info-modal');
    modal.onclick = (e) => { if (e.target === modal) this.closeInfoModal(); };
    this.injectIcons();
    try { if (typeof this.aplicarPermisosUI === 'function') this.aplicarPermisosUI(); } catch (e) {}
    this._focusModal(modal);
  },

  closeInfoModal() {
    const modal = document.getElementById('info-modal');
    if (!modal || modal.style.display === 'none') return;
    modal.style.display = 'none';
    modal.onclick = null;
    const body = document.getElementById('info-body');
    if (body) body.removeAttribute('data-manager');
    this._modalScrollLock(false);
    this._modalRemove('info-modal');
    this._modalRestoreFocus('info-modal');
  },

  showFormModal(title, html) {
    const modal = document.getElementById('form-modal');
    const titleEl = document.getElementById('form-title');
    const body = document.getElementById('form-body');
    if (!modal || !body) return;
    if (titleEl) titleEl.textContent = title || 'Formulario';
    body.innerHTML = html;
    this._initHtmlEditors(body);
    body.classList.add('modal-body--form');
    // Sombra del pie sticky solo cuando hay contenido por encima (pie 'pegado').
    if (!body._faScrollBound) {
      body._faScrollBound = true;
      body.addEventListener('scroll', () => {
        const fa = body.querySelector('.form-actions');
        if (fa) fa.classList.toggle('is-stuck', body.scrollTop > 0);
      }, { passive: true });
    }
    const opening = modal.style.display !== 'flex';
    if (opening) this._modalCaptureFocus('form-modal');
    if (opening) this._modalScrollLock(true);
    modal.style.display = 'flex';
    this._modalPush('form-modal');
    this.injectIcons();
    try { if (typeof this.aplicarPermisosUI === 'function') this.aplicarPermisosUI(); } catch (e) {}
    this._focusModal(modal);
  },

  closeFormModal() {
    const modal = document.getElementById('form-modal');
    if (!modal || modal.style.display === 'none') return;
    modal.style.display = 'none';
    const body = document.getElementById('form-body');
    if (body) body.classList.remove('modal-body--form');
    this._modalScrollLock(false);
    this._modalRemove('form-modal');
    this._modalRestoreFocus('form-modal');
  },

  // ==================== EDITOR VISUAL DE HTML ====================
  // Componente local (sin CDN) para las descripciones de Publicaciones: la
  // barra escribe HTML en un contenteditable y el textarea oculto conserva el
  // contrato de guardado que ya espera el backend.

  _htmlSeleccion: new Map(),
  _htmlCursorUsuario: false,

  _htmlEditor(id) {
    return document.querySelector('[data-html-editor][data-editor-id="' + String(id || '').replace(/"/g, '') + '"]');
  },

  _initHtmlEditors(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-html-editor]').forEach(editor => {
      if (editor.dataset.ready === '1') return;
      const surface = editor.querySelector('.html-editor-surface');
      const source = editor.querySelector('.html-editor-source');
      if (!surface || !source) return;
      if (!this._valorHtml(surface.innerHTML)) surface.innerHTML = source.value;
      editor.dataset.ready = '1';
    });
  },

  _syncHtmlEditors(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-html-editor]').forEach(editor => {
      if (editor.classList.contains('is-source')) return;
      const surface = editor.querySelector('.html-editor-surface');
      const source = editor.querySelector('.html-editor-source');
      if (surface && source) source.value = this._valorHtml(surface.innerHTML);
    });
  },

  htmlEditorInput(el) {
    if (!el) return;
    const editor = el.closest('[data-html-editor]');
    const source = editor && editor.querySelector('.html-editor-source');
    if (source) source.value = this._valorHtml(el.innerHTML);
  },

  htmlEditorToggle(btn, id) {
    const editor = this._htmlEditor(id);
    if (!editor) return;
    const surface = editor.querySelector('.html-editor-surface');
    const source = editor.querySelector('.html-editor-source');
    if (!surface || !source) return;
    const aCodigo = !editor.classList.contains('is-source');
    if (aCodigo) source.value = this._valorHtml(surface.innerHTML);
    else surface.innerHTML = source.value;
    editor.classList.toggle('is-source', aCodigo);
    surface.hidden = aCodigo;
    source.hidden = !aCodigo;
    const campo = editor.closest('.html-editor-field');
    const hint = campo && campo.querySelector('.html-editor-help');
    if (hint) hint.textContent = aCodigo ? 'Modo código: aquí editas el HTML tal cual.' : 'Selecciona texto y usa la barra. El botón «HTML» muestra el código.';
    if (btn) {
      btn.textContent = aCodigo ? 'Visual' : 'HTML';
      btn.title = aCodigo ? 'Volver al editor visual' : 'Ver el código HTML';
      btn.setAttribute('aria-pressed', aCodigo ? 'true' : 'false');
    }
    try {
      if (aCodigo) { source.focus(); source.setSelectionRange(0, 0); }
      else surface.focus();
    } catch (e) {}
  },

  htmlEditorCmd(btn, cmd, id, arg) {
    const editor = this._htmlEditor(id);
    if (!editor || editor.classList.contains('is-source')) return;
    const surface = editor.querySelector('.html-editor-surface');
    if (!surface) return;
    surface.focus();
    this._seleccionEditor(surface);
    try {
      if (cmd === 'createLink') {
        const sel = window.getSelection();
        const haySeleccion = sel && sel.rangeCount > 0 && !sel.isCollapsed;
        const pedida = window.prompt('Dirección del enlace', 'https://');
        if (!pedida) return;
        const url = pedida.trim();
        const href = /^(https?:|mailto:|tel:|\/|#)/i.test(url) ? url : 'https://' + url;
        if (haySeleccion) document.execCommand('createLink', false, href);
        else document.execCommand('insertHTML', false, '<a href="' + this._esc(href) + '">' + this._esc(href) + '</a>');
      } else if (cmd === 'removeFormat') {
        document.execCommand('removeFormat', false, null);
        document.execCommand('formatBlock', false, 'p');
      } else {
        document.execCommand(cmd, false, null);
      }
    } catch (e) {
      console.error('Editor HTML:', e);
    }
    this.htmlEditorInput(surface);
    this._recordarSeleccion(surface, true);
  },

  _sanitizePastedHtml(html) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const permitidas = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'H2', 'H3', 'UL', 'OL', 'LI', 'A', 'DIV']);
    const bloquesPeligrosos = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'BASE', 'IFRAME', 'OBJECT', 'EMBED', 'IMG', 'VIDEO', 'AUDIO', 'FORM', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'MATH']);
    const limpiar = nodo => {
      [...nodo.childNodes].forEach(hijo => {
        if (hijo.nodeType === 3) return;
        if (hijo.nodeType !== 1) { hijo.remove(); return; }
        if (bloquesPeligrosos.has(hijo.tagName)) { hijo.remove(); return; }
        if (!permitidas.has(hijo.tagName)) {
          limpiar(hijo);
          hijo.replaceWith(...hijo.childNodes);
          return;
        }
        [...hijo.attributes].forEach(attr => {
          if (hijo.tagName === 'A' && attr.name.toLowerCase() === 'href') {
            if (!/^(https?:|mailto:|tel:|\/|#)/i.test(attr.value)) hijo.removeAttribute(attr.name);
            else {
              hijo.setAttribute('target', '_blank');
              hijo.setAttribute('rel', 'noopener noreferrer');
            }
          } else {
            hijo.removeAttribute(attr.name);
          }
        });
        limpiar(hijo);
      });
    };
    limpiar(doc.body);
    return doc.body.innerHTML.trim();
  },

  // La selección se recuerda por editor: al tocar la barra (o el selector de
  // formato) el foco sale del contenteditable y el rango se perdería.
  _recordarSeleccion(surface, forzar) {
    const sel = document.getSelection();
    if (!surface || !sel || !sel.rangeCount) return;
    const nodo = sel.anchorNode;
    const host = nodo && (nodo.nodeType === 1 ? nodo : nodo.parentElement);
    if (!host || !host.closest || host.closest('.html-editor-surface') !== surface) return;
    const rango = sel.getRangeAt(0);
    // Un cursor vacío no pisa una selección de texto: solo lo hace si viene de
    // un gesto del usuario (clic o tecla) o de un comando recién aplicado.
    const guardada = this._htmlSeleccion.get(surface);
    if (!forzar && rango.collapsed && guardada && !guardada.collapsed && !this._htmlCursorUsuario) return;
    this._htmlCursorUsuario = false;
    this._htmlSeleccion.set(surface, rango.cloneRange());
  },

  _seleccionEditor(surface) {
    const sel = document.getSelection();
    if (!surface || !sel) return;
    const guardada = this._htmlSeleccion.get(surface);
    if (!guardada || !surface.contains(guardada.startContainer)) return;
    const viva = sel.rangeCount ? sel.getRangeAt(0) : null;
    const dentroViva = !!(viva && sel.anchorNode && surface.contains(sel.anchorNode));
    // Una selección viva manda: el rango guardado solo vuelve cuando el foco
    // del botón la ha colapsado o la ha dejado fuera del editor.
    if (dentroViva && !viva.collapsed) return;
    if (dentroViva && guardada.collapsed) return;
    sel.removeAllRanges();
    sel.addRange(guardada);
  },

  // Un contenteditable vacío devuelve `<br>` o `&nbsp;`; para el contrato de
  // guardado eso no es contenido y se normaliza a cadena vacía.
  _valorHtml(html) {
    const texto = String(html || '');
    const soloRelleno = /^(?:\s|&nbsp;|<br\s*\/?>|<p>(?:\s|<br\s*\/?>)*<\/p>|<div>(?:\s|<br\s*\/?>)*<\/div>)*$/i;
    return soloRelleno.test(texto) ? '' : texto.trim();
  },

  htmlEditorBlock(block, id) {
    const editor = this._htmlEditor(id);
    if (!editor || editor.classList.contains('is-source')) return;
    const surface = editor.querySelector('.html-editor-surface');
    if (!surface) return;
    const select = editor.querySelector('.html-editor-select');
    if (select) select.value = '';
    surface.focus();
    this._seleccionEditor(surface);
    try { document.execCommand('formatBlock', false, block || 'p'); } catch (e) {}
    this.htmlEditorInput(surface);
    this._recordarSeleccion(surface, true);
  },

  async viewCuestionarioModal(surveyId, responseId) {
    // Abrimos el modal de inmediato con esqueleto: nunca bloquea toda la app.
    const titleBase = 'Cuestionario';
    const req = (this._cuestionarioReq || 0) + 1;
    this._cuestionarioReq = req;
    this.showInfoModal(titleBase, this._modalSkeleton());
    // Si el usuario cierra el modal o abre otro mientras carga, no lo reabrimos
    // ni pisamos el contenido nuevo cuando llegue la respuesta.
    const sigueAbierto = () => req === this._cuestionarioReq &&
      document.getElementById('info-modal')?.style.display === 'flex' &&
      !!document.getElementById('info-body')?.querySelector('.modal-loading');
    try {
      await Promise.all([
        this._loadSurveys(),
        this._loadResponses(surveyId),
        this.loadEstados(),
        this.loadNotas(),
        this._loadListBestEffort('animales', () => API.getAnimales()),
        this._rolActual() === 'admin' ? this._loadListBestEffort('blacklist', () => API.getBlacklist()) : Promise.resolve()
      ]);
    } catch (err) {
      if (!sigueAbierto()) return;
      this.showInfoModal(titleBase, `<div class="empty-state empty-state-illustrated">
        <div class="empty-state-icon">${Icons.alertTriangle}</div>
        <h3>No se pudo cargar</h3>
        <p>${this._esc(this._errMsg(err))}</p>
        <button type="button" class="btn btn-primary btn-sm" style="margin-top:12px" data-action="viewCuestionarioModal" data-arg0="${surveyId}" data-arg1="${responseId}">Reintentar</button>
      </div>`);
      return;
    }
    if (!sigueAbierto()) return;
    const r = (this.responses[surveyId] || []).find(x => String(x.id) === String(responseId));
    if (!r) {
      this.showInfoModal(titleBase, `<div class="empty-state empty-state-illustrated">
        <div class="empty-state-icon">${Icons.search}</div>
        <h3>Cuestionario no encontrado</h3>
        <p>Puede que se haya eliminado o que aun no se haya sincronizado.</p>
      </div>`);
      return;
    }
    const sections = this._buildSections(r, surveyId);
    const e = this.getEstado(r.id, surveyId);
    const blMatch = this._blacklistMatch(r);
    const blBanner = blMatch ? `<div class="alert-item danger" style="margin-bottom:16px">${Icons.ban} <span>Esta persona esta en la <b>lista negra</b>${blMatch.motivo?': '+this._esc(blMatch.motivo):''}.</span></div>` : '';
    const blacklistBtn = typeof this._btnListaNegraSolicitud === 'function' ? this._btnListaNegraSolicitud(surveyId, r.id, !!blMatch) : '';
    const devolucionBanner = e==='descartada' ? this._devolucionSolicitudBanner(surveyId, responseId) : '';
    const surveyName = ((this.surveys || []).find(s => s.id === surveyId) || {}).name || surveyId;
    this.showInfoModal('Cuestionario · ' + surveyName, `
      <div class="detail-field"><div class="detail-question">Solicitante</div><div class="detail-answer">${this._esc(((r.nombre || '') + ' ' + (r.apellidos || '')).trim())} · ${this._esc(r.email || '')}</div></div>
      <div class="detail-field"><div class="detail-question">Estado</div><div class="detail-answer"><span class="estado-badge ${this._estadoCls(e)}">${this._estadoLabel(e)}</span></div></div>
      ${blBanner}
      ${devolucionBanner}
      ${this._seccionesHtml(sections)}
      ${this._notasFichaHtml(surveyId, r.id, { readonly: true, ctx: 'modal' })}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
        <button type="button" class="btn btn-sm" data-action="exportSingle" data-arg0="${surveyId}" data-arg1="${r.id}">${Icons.download} PDF</button>
        <button type="button" class="btn btn-outline-green btn-sm" data-action="openCuestionarioEnPagina" data-arg0="${surveyId}" data-arg1="${r.id}">${Icons.arrowRight} Abrir en Encuestas</button>
        ${blacklistBtn}
      </div>`);
  },

  openCuestionarioEnPagina(surveyId, responseId) {
    this.closeInfoModal();
    const page = this._encuestaPage(surveyId);
    if (location.hash === '#' + page) { this.viewDetail(surveyId, responseId); return; }
    location.hash = page;
    const iv = setInterval(() => {
      const el = document.getElementById('page-' + page);
      if (el && el.querySelector('.response-list')) {
        clearInterval(iv);
        this.viewDetail(surveyId, responseId);
      }
    }, 150);
    setTimeout(() => clearInterval(iv), 6000);
  },

  // La asignacion vive en un modal: la ficha queda limpia y el formulario no
  // empuja el cuestionario hacia abajo.
  async showAssignForm(surveyId, responseId) {
    const r = (this.responses[surveyId] || []).find(x => x.id === responseId);
    if (!r) { this.showSnackbar('Solicitud no encontrada', 'warning'); return; }
    if (this.getEstado(responseId, surveyId) !== 'aprobada') { this.showSnackbar('La solicitud no esta aprobada', 'warning'); return; }
    const cands = this._candidaturasDe(surveyId, responseId);
    if (cands.length && cands[0].animal_id) { this.showSnackbar('Ya hay un animal asignado', 'warning'); return; }
    const nombre = ((r.nombre || '') + ' ' + (r.apellidos || '')).trim();
    this.showFormModal('Asignar animal' + (nombre ? ' · ' + nombre : ''), `<div id="assign-box-${responseId}" class="assign-modal-body"><div class="page-loader"><div class="spinner"></div><p>Cargando animales...</p></div></div>`);
    await this._renderAssignForm(surveyId, responseId);
  },

  async _renderAssignForm(surveyId, responseId) {
    try {
      await Promise.all([
        this._loadList('animales', () => API.getAnimales()),
        this._loadList('familias', () => API.getFamilias()),
        this._loadList('adopciones', () => API.getAdopciones())
      ]);
    } catch (err) { /* backend opcional, cae a local */ }
    const box = document.getElementById('assign-box-' + responseId);
    if (!box) return;
    if (this.getEstado(responseId, surveyId) !== 'aprobada') { box.innerHTML = ''; return; }
    let c = this._candidaturasDe(surveyId, responseId)[0];
    if (!c) c = this._crearCandidatura(surveyId, responseId, surveyId === 'pre-acogida' ? 'acogida' : 'adopcion');
    if (!c) { box.innerHTML = '<div style="color:var(--gray-400);font-size:0.85rem">No se pudo crear la candidatura para esta solicitud.</div>'; return; }
    if (c.animal_id) { box.innerHTML = '<div class="detail-field"><div class="detail-question">Estado</div><div class="detail-answer"><span class="estado-badge aprobada">Animal asignado</span></div></div>'; return; }
    const selKey = surveyId + '-' + responseId;
    const disp = this._ordenaUrgentes(this.animales.filter(a => a.estado === 'disponible'));
    const fams = this.familias.filter(f => this._capacidadEfectiva(f) !== 'Ocupada');
    const needsFam = c.tipo === 'acogida';
    // En acogida los grupos obligatorios se asignan como unidad indivisible:
    // solo se listan grupos cuyos miembros estén todos disponibles.
    let opcionesAnimal = disp.map(a => ({ value: a.id, label: this._animalOpcionLabel(a) }));
    if (needsFam) {
      const grupos = new Map();
      disp.forEach(a => {
        const gid = String(a.grupo_id || a.grupo || '').trim();
        if (gid && a.grupo_obligatorio) {
          if (!grupos.has(gid)) grupos.set(gid, []);
          grupos.get(gid).push(a);
        }
      });
      const usados = new Set();
      const lista = [];
      for (const [gid, members] of grupos) {
        if (members.length && members.every(m => m.estado === 'disponible')) {
          lista.push({ value: members[0].id, label: 'Camada ' + (members[0].grupo || gid) + ' (' + members.length + ' miembros)' });
          members.forEach(m => usados.add(m.id));
        }
      }
      // Animales individuales que no forman parte de un grupo obligatorio.
      disp.forEach(a => {
        const gid = String(a.grupo_id || a.grupo || '').trim();
        const enOblig = gid && this.animales.some(x => String(x.grupo_id || x.grupo) === gid && x.grupo_obligatorio);
        if (!enOblig) lista.push({ value: a.id, label: this._animalOpcionLabel(a) });
      });
      if (lista.length) opcionesAnimal = lista;
    }
    const totalOpciones = opcionesAnimal.length;
    // Selector con buscador: con decenas de animales el select plano obligaba
    // a recorrer la lista entera para encontrar uno concreto.
    const animalPickerHtml = totalOpciones ? `
        <div class="animal-picker" data-picker-key="${selKey}">
          <div class="animal-picker-search">${Icons.search}
            <input type="search" id="asg-animal-buscar-${selKey}" class="form-input" placeholder="Buscar por nombre, raza, especie o camada" autocomplete="off" aria-label="Buscar animal disponible" aria-controls="asg-animal-opciones-${selKey}" aria-expanded="false" data-input="filtrarAnimalAsignacion" data-focus="abrirPickerAnimalAsignacion" data-action="abrirPickerAnimalAsignacion" data-arg0="${selKey}" data-picker-key="${selKey}">
          </div>
          <input type="hidden" id="asg-animal-${selKey}" value="">
          <div class="animal-picker-list" id="asg-animal-opciones-${selKey}" role="listbox" aria-label="Animales disponibles" hidden>
            ${opcionesAnimal.map(o => `<button type="button" class="animal-picker-option" role="option" aria-selected="false" data-action="elegirAnimalAsignacion" data-arg0="${surveyId}" data-arg1="${responseId}" data-arg2="${this._esc(o.value)}" data-buscar="${this._esc(String(o.label).toLowerCase())}"><span class="animal-picker-option-label">${this._esc(o.label)}</span><span class="animal-picker-option-check" aria-hidden="true">${Icons.check}</span></button>`).join('')}
          </div>
          <div class="animal-picker-empty" hidden>Sin coincidencias. Prueba con otro nombre, raza o camada.</div>
          <div class="animal-picker-foot"><span class="animal-picker-elegido" id="asg-animal-elegido-${selKey}">Ningún animal elegido</span><span>${totalOpciones} disponibles</span></div>
        </div>` : `<div class="animal-picker-vacio">${Icons.info || ''}<span>No hay animales disponibles ahora mismo.</span></div>`;
    box.innerHTML = `
      <div class="detail-field"><div class="detail-question">Animal disponible</div>${animalPickerHtml}</div>
      <div class="detail-field"><div class="detail-question">Fecha de inicio del caso</div><input type="date" id="asg-fecha-${selKey}" class="form-input" value="${this._hoyInput()}"></div>
      ${needsFam ? `<div class="detail-field"><div class="detail-question">Familia de acogida</div><select id="asg-familia-${selKey}" class="form-input">${fams.length ? fams.map(f=>`<option value="${f.id}">${this._esc(f.nombre)}${f.ubicacion?' · '+this._esc(f.ubicacion):''}</option>`).join('') : `<option value="">(Sin familias libres)</option>`}</select></div>` : ''}
      <div class="detail-field"><div class="detail-question">Nota de la asignación</div><textarea id="asg-nota-${selKey}" class="form-input" rows="3" placeholder="Entrega, acuerdo con la familia, observaciones..."></textarea><div style="font-size:var(--text-xs);color:var(--gray-500);margin-top:4px">Opcional: quedará en las notas de la solicitud con la fecha de inicio.</div></div>
      <div class="form-actions">
        ${needsFam ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="crearFamiliaCandidatura" data-arg0="${surveyId}" data-arg1="${responseId}">${Icons.plus} Crear familia</button>` : ''}
        <button type="button" class="btn btn-sm" data-action="closeFormModal">Cancelar</button>
        <button type="button" class="btn btn-primary btn-sm" ${totalOpciones?'':'disabled'} data-action="asignarCandidatura" data-arg0="${surveyId}" data-arg1="${responseId}">${Icons.checkCircle} Asignar animal</button>
      </div>`;
  },

  // Marca el animal elegido sin cerrar la lista: se ve la selección y se
  // puede cambiar sin volver a buscar.
  abrirPickerAnimalAsignacion(inputOrKey) {
    let selKey = '';
    let input = null;
    if (typeof inputOrKey === 'string') {
      selKey = inputOrKey;
      input = (typeof document !== 'undefined') ? document.getElementById('asg-animal-buscar-' + selKey) : null;
    } else if (inputOrKey && inputOrKey.dataset) {
      input = inputOrKey;
      selKey = input.dataset.pickerKey || '';
    } else if (typeof document !== 'undefined' && document.activeElement && document.activeElement.dataset && document.activeElement.dataset.pickerKey) {
      input = document.activeElement;
      selKey = input.dataset.pickerKey;
    }
    const lista = (typeof document !== 'undefined') ? document.getElementById('asg-animal-opciones-' + selKey) : null;
    if (lista) lista.hidden = false;
    const buscador = input && (typeof input.getAttribute === 'function') ? input : ((typeof document !== 'undefined') ? document.getElementById('asg-animal-buscar-' + selKey) : null);
    if (buscador) buscador.setAttribute('aria-expanded', 'true');
    this.filtrarAnimalAsignacion(buscador || input);
  },

  elegirAnimalAsignacion(surveyId, responseId, value) {
    const selKey = surveyId + '-' + responseId;
    const hidden = document.getElementById('asg-animal-' + selKey);
    const lista = document.getElementById('asg-animal-opciones-' + selKey);
    if (!hidden || !lista) return;
    hidden.value = value;
    let etiqueta = '';
    lista.querySelectorAll('.animal-picker-option').forEach(op => {
      const on = op.getAttribute('data-arg2') === String(value);
      op.classList.toggle('is-selected', on);
      op.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) etiqueta = (op.querySelector('.animal-picker-option-label')?.textContent || '').trim();
    });
    const elegido = document.getElementById('asg-animal-elegido-' + selKey);
    if (elegido) elegido.textContent = etiqueta || 'Ningún animal elegido';
    // Se vuelve a plegar al elegir, conservando la búsqueda y la selección.
    if (lista) lista.hidden = true;
    const buscador = document.getElementById('asg-animal-buscar-' + selKey);
    if (buscador) buscador.setAttribute('aria-expanded', 'false');
  },

  // Filtro sin mayúsculas ni tildes: «canela» encuentra «Canela» y «camada»
  // sigue encontrando «Camada Luna».
  filtrarAnimalAsignacion(input) {
    if (!input) return;
    const selKey = (input.dataset && input.dataset.pickerKey) || '';
    const lista = document.getElementById('asg-animal-opciones-' + selKey);
    if (!lista) return;
    lista.hidden = false;
    const buscador = input && input.getAttribute ? input : document.getElementById('asg-animal-buscar-' + selKey);
    if (buscador) buscador.setAttribute('aria-expanded', 'true');
    const q = this._normBusqueda(buscador ? buscador.value.trim() : (input ? String(input.value || '').trim() : ''));
    let visibles = 0;
    lista.querySelectorAll('.animal-picker-option').forEach(op => {
      const coincide = !q || this._normBusqueda(op.getAttribute('data-buscar') || '').includes(q);
      op.hidden = !coincide;
      if (coincide) visibles++;
    });
    const vacio = lista.parentElement.querySelector('.animal-picker-empty');
    if (vacio) vacio.hidden = visibles > 0;
  },

  async crearFamiliaCandidatura(surveyId, responseId) {
    const selKey = surveyId + '-' + responseId;
    const sel = document.getElementById('asg-animal-' + selKey);
    const a = sel ? this.animales.find(x => x.id === sel.value) : null;
    if (!a) {
      this.showSnackbar('Elige primero el animal o la camada', 'warning');
      document.getElementById('asg-animal-buscar-' + selKey)?.focus();
      return;
    }
    const count = String(a.grupo_id || a.grupo || '').trim() && a.grupo_obligatorio ? this.animales.filter(x => String(x.grupo_id || x.grupo) === String(a.grupo_id || a.grupo)).length : 1;
    const fam = await this._autoFamiliaDeEncuesta(surveyId, responseId, { minCapacity: count });
    if (fam) {
      await this._loadList('familias', () => API.getFamilias());
      await this._renderAssignForm(surveyId, responseId);
      const fs = document.getElementById('asg-familia-' + selKey);
      if (fs && fam.id) fs.value = fam.id;
      this.showSnackbar('Familia creada y seleccionada', 'success');
    }
  },

  async asignarCandidatura(surveyId, responseId) {
    if (this.getEstado(responseId, surveyId) !== 'aprobada') {
      this.showSnackbar('La solicitud no esta aprobada', 'warning');
      this.viewDetail(surveyId, responseId);
      return;
    }
    let c = this._candidaturasDe(surveyId, responseId)[0];
    if (!c) c = this._crearCandidatura(surveyId, responseId, surveyId === 'pre-acogida' ? 'acogida' : 'adopcion');
    if (!c) return;
    const selKey = surveyId + '-' + responseId;
    const animalSel = document.getElementById('asg-animal-' + selKey);
    const a = animalSel ? this.animales.find(x => x.id === animalSel.value) : null;
    if (!a) {
      this.showSnackbar('Busca y selecciona un animal', 'warning');
      document.getElementById('asg-animal-buscar-' + selKey)?.focus();
      return;
    }
    let familiaId = null;
    if (c.tipo === 'acogida') {
      const fs = document.getElementById('asg-familia-' + selKey);
      familiaId = fs ? fs.value : c.familia_id;
        if (!familiaId) { this.showSnackbar('Selecciona una familia de acogida', 'warning'); return; }
    }
    const fechaInput = document.getElementById('asg-fecha-' + selKey);
    const fechaInicio = (fechaInput && fechaInput.value) || this._hoyInput();
    const ok = await this._crearCasoDesdeCandidatura(c, a, familiaId, fechaInicio);
    if (!ok) return;
    c.animal_id = a.id;
    c.familia_id = familiaId;
    c.estado = 'elegido';
    this.saveLocal();
    await this._updateLocalYApi('candidaturas', c);
    // La nota de la asignacion entra en la linea temporal con la fecha de
    // inicio, y la ficha ya aprobada la muestra arriba.
    const notaAsignacion = (document.getElementById('asg-nota-' + selKey)?.value || '').trim();
    if (notaAsignacion) await this.agregarNota(surveyId, responseId, notaAsignacion, fechaInicio);
    this.closeFormModal();
    this.viewDetail(surveyId, responseId);
    this._regLog(c.tipo === 'acogida' ? 'acogida' : 'adopcion', (c.tipo === 'acogida' ? 'Caso de acogida' : 'Candidato asignado') + ': ' + a.nombre + (c.tipo === 'acogida' && familiaId ? ' a familia' : ''), 'candidatura', c.id);
    this.showSnackbar('Candidato asignado. Caso creado.', 'success');
  },

  async _crearCasoDesdeCandidatura(c, a, familiaId, fechaInicio) {
    const hoy = String(fechaInicio || '').trim() || this._hoyInput();
    if (c.tipo === 'acogida') {
      const fam = this.familias.find(f => f.id === familiaId);
      if (!fam) { this.showSnackbar('Familia no encontrada', 'warning'); return false; }
      // Grupo/camada: se acoge como unidad. El selector puede pasar un animal
      // suelto o un grupo; si el animal tiene grupo obligatorio, se toma el
      // grupo completo y se valida la capacidad para todos los miembros.
      const gid = String(a.grupo_id || a.grupo || '').trim();
      const grupoOblig = !!(a.grupo_obligatorio) || (gid && this.animales.some(x => String(x.grupo_id || x.grupo) === gid && x.grupo_obligatorio));
      const miembros = grupoOblig && gid
        ? this.animales.filter(x => String(x.grupo_id || x.grupo) === gid)
        : [a];
      const plazas = miembros.length || 1;
      const actuales = parseInt(fam.animales_actuales, 10) || 0;
      const max = parseInt(fam.max_capacity, 10) || 1;
      if (actuales + plazas > max) {
        this.showSnackbar(fam.nombre + ' no tiene capacidad para ' + plazas + ' animal(es) (' + actuales + '/' + max + '). Elige otra familia o amplía su capacidad.', 'warning');
        return false;
      }
      // El caso nace `pendiente`: no toca el estado del animal ni la familia.
      // Solo se activa cuando haya contrato firmado + entrega (ver activar).
      const caso = {
        id: 'acg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        animal_id: grupoOblig ? (miembros[0] ? miembros[0].id : a.id) : a.id,
        grupo_id: grupoOblig ? gid : '',
        miembros_count: plazas,
        familia_id: familiaId,
        animal: grupoOblig ? ('Camada ' + (a.grupo || gid) + ' (' + plazas + ')') : (a.nombre + (a.raza ? ' (' + a.raza + ')' : '')),
        familia: fam.nombre,
        fase: 'entrega',
        estado: 'pendiente',
        inicio: hoy,
        fecha_entrega: '',
        survey_response_id: c.response_id || c.id,
        solicitud_id: c.solicitud_id,
        notas: 'Desde candidatura ' + c.nombre
      };
      this.acogidas.push(caso);
      this.saveLocal();
      this._apiCreateRow(() => API.createAcogida(caso), { m: 'createAcogida', a: [caso] });
      // No se modifica el animal ni la familia hasta la activación.
      return true;
    }
    const adopcion = {
      animal: a.nombre + (a.raza ? ' (' + a.raza + ')' : ''),
      adoptante: c.nombre || c.email || 'Candidato',
      email: c.email || '',
      telefono: '',
      fase: 'Revision',
      estado: 'Candidato elegido',
      notas: 'Desde candidatura ' + c.solicitud_id,
      fecha: hoy,
      solicitud_id: c.solicitud_id,
      animal_id: a.id
    };
    let adopcionId = null;
    try {
      const res = await API.createAdopcion(adopcion);
      if (res.data) { this.adopciones.push(res.data); adopcionId = res.data.id; }
      else adopcionId = 'adp_' + Date.now().toString(36);
    } catch (err) {
      adopcionId = 'adp_' + Date.now().toString(36);
      this._pushLocal('adopciones', { ...adopcion, id: adopcionId });
      this._enqueueOp({ m: 'createAdopcion', a: [{ ...adopcion, id: adopcionId }] });
    }
    if (adopcionId) {
      const localRow = this.adopciones.find(x => x.id === adopcionId);
      if (localRow) adopcionId = localRow.id;
      a.estado = 'en_adopcion';
      a.adopcion_id = adopcionId;
      await this._updateLocalYApi('animales', a);
    }
    return true;
  },

  async _updateLocalYApi(col, item) {
    const map = { animales: 'updateAnimal', familias: 'updateFamilia', candidaturas: 'updateCandidatura', acogidas: 'updateAcogida', contratos: 'updateContrato', apadrinamientos: 'updateApadrinamiento', gastos: 'updateGasto', recordatorios: 'updateRecordatorio', donaciones: 'updateDonacion', seguimientos: 'updateSeguimiento', inventario: 'updateInventario' };
    const m = map[col];
    if (!m) return;
    try { await API[m](item.id, item); }
    catch (err) { this._enqueueOp({ m, a: [item.id, item] }); }
  },

  async _apiCreateRow(apiFn, op) {
    try { await apiFn(); }
    catch (err) {
      console.warn('API create fallback local:', err);
      if (op) this._enqueueOp(op);
    }
  },

  // Cola de operaciones pendientes (offline): se reintenta al volver la red.
  // El backend hace upsert por id, asi reintentar nunca duplica filas.
  _queueOps() {
    try { return JSON.parse(localStorage.getItem('gn_pending_ops') || '[]'); } catch { return []; }
  },

  _enqueueOp(op) {
    if (!op || !op.m || !this._canPersistUserData()) return;
    const uid = (typeof Auth !== 'undefined' && Auth.currentUser?.uid) || this._userUid || '';
    const q = this._queueOps();
    q.push({ m: op.m, a: op.a || [], ts: Date.now(), uid });
    try { localStorage.setItem('gn_pending_ops', JSON.stringify(q.slice(-200))); } catch {}
    this._renderPendingBadge();
  },

  async flushPendingOps() {
    const q = this._queueOps();
    if (!q.length) return 0;
    const rest = [];
    let done = 0;
    const uid = (typeof Auth !== 'undefined' && Auth.currentUser?.uid) || this._userUid || '';
    if (!uid) return 0;
    for (const op of q) {
      if (op.uid && op.uid !== uid) { rest.push(op); continue; }
      try {
        const fn = API[op.m];
        if (typeof fn !== 'function') continue;
        await fn.apply(API, op.a || []);
        done++;
      } catch (err) { rest.push(op); }
    }
    try { localStorage.setItem('gn_pending_ops', JSON.stringify(rest)); } catch {}
    this._renderPendingBadge();
    if (done) this.showSnackbar('Sincronizadas ' + done + ' operaciones pendientes', 'success');
    return done;
  },

  _renderPendingBadge() {
    let n = 0;
    try { n = this._queueOps().length; } catch {}
    document.querySelectorAll('.pending-sync-badge').forEach(el => {
      el.style.display = n ? '' : 'none';
      el.textContent = n ? n + ' pendientes' : '';
    });
  },

  _regLog(tipo, detalle, entidad, entidadId) {
    const row = { id: 'log_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), fecha: new Date().toISOString(), usuario: Auth.currentUser?.email || 'admin', tipo: tipo, detalle: detalle, entidad: entidad || '', entidad_id: entidadId || '', descripcion: detalle };
    (this.actividad || []).unshift(row);
    this.saveLocal();
    this._cacheSet('actividad', this.actividad);
    this._apiCreateRow(() => API.createActividad(row), { m: 'createActividad', a: [row] });
  },

  _pushLocal(col, row) {
    if (col === 'adopciones') this.adopciones.push(row);
    if (col === 'candidaturas') this.candidaturas.push(row);
    if (col === 'acogidas') this.acogidas.push(row);
    if (col === 'contratos') this.contratos.push(row);
  },

  // ==================== NOTAS CON AUTOR (LINEA TEMPORAL) ====================
  // La hoja notas guarda un unico texto por clave (survey_id + response_id).
  // Para no romper ni el backend ni los datos existentes, ese texto puede ser:
  //   - una nota antigua en texto plano (se trata como una entrada sin autor), o
  //   - un JSON con [{ id, texto, autor, fecha }] que se pinta como linea
  //     temporal y conserva quien la escribio y cuando.
  _usuarioActual() {
    const u = this._identity(this.userProfile, typeof Auth !== 'undefined' ? Auth.currentUser : null);
    return (u && u.name) || 'Usuario';
  },

  _notasParse(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return [];
    if (s.charAt(0) === '[') {
      try {
        const arr = JSON.parse(s);
        if (Array.isArray(arr)) {
          return arr
            .filter(n => n && String(n.texto != null ? n.texto : n.nota || '').trim())
            .map((n, i) => ({
              id: String(n.id || 'n' + i),
              texto: String(n.texto != null ? n.texto : n.nota || '').trim(),
              autor: String(n.autor || '').trim(),
              fecha: String(n.fecha || '').trim()
            }));
        }
      } catch (e) { /* texto plano que empieza por corchete */ }
    }
    return [{ id: 'legacy', texto: s, autor: '', fecha: '' }];
  },

  _notasDe(key) { return this._notasParse((this.notes || {})[key]); },

  _notasTexto(key) { return this._notasDe(key).map(n => n.texto).join('\n\n'); },

  _notasGuardarLocal(key, lista) {
    if (!this.notes) this.notes = {};
    this.notes[key] = lista.length ? JSON.stringify(lista) : '';
    this._cacheSet('notas', this.notes);
  },

  // Persiste la linea temporal completa en la hoja de notas (una fila por
  // response_id/survey_id, sin columnas nuevas).
  async _notasPersistir(key, lista) {
    const sep = key.indexOf('::');
    const kind = sep === -1 ? '' : key.slice(0, sep);
    const id = sep === -1 ? key : key.slice(sep + 2);
    this._notasGuardarLocal(key, lista);
    try {
      await API.setNota(id, kind, (this.notes || {})[key] || '');
      return true;
    } catch (err) {
      this._snackErr(err, 'No se pudo guardar la nota');
      return false;
    }
  },

  async agregarNota(kind, id, texto, fecha) {
    const limpio = String(texto == null ? '' : texto).trim();
    if (!limpio) return false;
    const key = kind + '::' + id;
    const lista = this._notasDe(key);
    lista.push({
      id: 'n_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      texto: limpio,
      autor: this._usuarioActual(),
      fecha: this._fechaEventoISO(fecha)
    });
    return this._notasPersistir(key, lista);
  },

  async borrarNota(kind, id, notaId) {
    const key = kind + '::' + id;
    const lista = this._notasDe(key).filter(n => String(n.id) !== String(notaId));
    return this._notasPersistir(key, lista);
  },

  _notasCtxId(kind, id, ctx) {
    return 'notas-' + String(ctx || 'main') + '-' + (kind + '-' + id).replace(/[^a-zA-Z0-9_-]/g, '_');
  },

  // Linea temporal + caja para anadir. En modo `readonly` (modal de solo
  // lectura) solo muestra las notas.
  _notasFichaHtml(kind, id, opts) {
    const o = opts || {};
    const key = kind + '::' + id;
    const lista = this._notasDe(key);
    const ctx = o.ctx || 'main';
    const cid = this._notasCtxId(kind, id, ctx);
    const items = lista.length ? lista.slice().reverse().map(n => {
      const autor = n.autor || 'Nota anterior';
      const inicial = (autor.charAt(0) || '?').toUpperCase();
      return `<article class="nota-item">
        <div class="nota-avatar" aria-hidden="true">${this._esc(inicial)}</div>
        <div class="nota-cuerpo">
          <div class="nota-head">
            <span class="nota-autor">${this._esc(autor)}</span>
            ${n.fecha ? `<span class="nota-fecha">${this._esc(this._fmtFecha(n.fecha))}</span>` : ''}
            ${o.readonly || n.id === 'legacy' ? '' : `<button type="button" class="nota-del" title="Eliminar nota" aria-label="Eliminar nota de ${this._esc(autor)}" data-action="notaEliminarUI" data-arg0="${this._esc(kind)}" data-arg1="${this._esc(id)}" data-arg2="${this._esc(n.id)}" data-arg3="${this._esc(ctx)}">${Icons.trash}</button>`}
          </div>
          <div class="nota-texto">${this._esc(n.texto)}</div>
        </div>
      </article>`;
    }).join('') : `<div class="notas-vacio">${Icons.pencil}<span>Aún no hay notas. Anota aquí llamadas, visitas o acuerdos: queda registrado quién y cuándo.</span></div>`;
    const compose = o.readonly ? '' : `<div class="notas-compose">
        <textarea id="nota-input-${this._esc(cid)}" rows="3" placeholder="Añadir una nota (llamada, visita, acuerdo...)"></textarea>
        <div class="notas-compose-actions">
          <span class="notas-compose-hint">${Icons.info} Se guarda con tu nombre y la fecha.</span>
          <button type="button" class="btn btn-primary btn-sm" data-action="notaAddUI" data-pass="el" data-arg0="${this._esc(kind)}" data-arg1="${this._esc(id)}" data-arg2="${this._esc(ctx)}">${Icons.plus} Añadir nota</button>
        </div>
      </div>`;
    return `<div class="detail-section notas-panel" id="${this._esc(cid)}">
      <div class="detail-section-title">${Icons.pencil} ${this._esc(o.title || 'Notas')}${lista.length ? ` <span class="notas-count">${lista.length}</span>` : ''}</div>
      <div class="notas-timeline">${items}</div>
      ${compose}
    </div>`;
  },

  _notasRepintar(kind, id, ctx, readonly) {
    const el = document.getElementById(this._notasCtxId(kind, id, ctx));
    if (!el) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = this._notasFichaHtml(kind, id, { ctx: ctx, readonly: readonly });
    const fresh = tmp.firstElementChild;
    if (fresh) el.replaceWith(fresh);
  },

  async notaAddUI(kind, id, ctx, btn) {
    if (kind === 'adopcion') {
      const p = this._byId(this.adopciones, id);
      if (p && p.desenlace) { this.showSnackbar('El caso está cerrado; no se pueden añadir notas.', 'warning'); return; }
    }
    const input = document.getElementById('nota-input-' + this._notasCtxId(kind, id, ctx));
    if (!input) return;
    const texto = input.value;
    if (!String(texto || '').trim()) { input.focus(); return; }
    if (btn) { btn.disabled = true; btn.innerHTML = 'Guardando...'; }
    const ok = await this.agregarNota(kind, id, texto);
    if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = Icons.plus + ' Añadir nota'; }
    if (!ok) return;
    input.value = '';
    this._notasRepintar(kind, id, ctx);
    this.showSnackbar('Nota guardada', 'success');
  },

  async notaEliminarUI(kind, id, notaId, ctx) {
    if (kind === 'adopcion') {
      const p = this._byId(this.adopciones, id);
      if (p && p.desenlace) { this.showSnackbar('El caso está cerrado; no se pueden eliminar notas.', 'warning'); return; }
    }
    if (!(await this._confirm('¿Eliminar esta nota? No se puede deshacer.', 'Eliminar nota'))) return;
    const ok = await this.borrarNota(kind, id, notaId);
    if (!ok) return;
    this._notasRepintar(kind, id, ctx);
    this.showSnackbar('Nota eliminada', 'success');
  },

  async saveNote(id, surveyId) {
    const ta = document.getElementById('note-' + id);
    const nota = ta ? ta.value : (this._notasDe(surveyId + '::' + id).slice(-1)[0] || {}).texto;
    if (!String(nota || '').trim()) return;
    const ok = await this.agregarNota(surveyId, id, nota);
    if (ok) {
      if (ta) ta.value = '';
      this.showSnackbar('Nota guardada', 'success');
    }
  },

  exportSurvey(surveyId) {
    const survey = this.surveys.find(s => s.id === surveyId);
    const rows = (this.responses[surveyId] || []).filter(r => this.getEstado(r.id, surveyId) !== 'descartada');
    PdfExport.exportAllResponses(rows, survey);
  },
  exportSingle(surveyId, id) {
    const row = (this.responses[surveyId] || []).find(r => r.id === id);
    const survey = this.surveys.find(s => s.id === surveyId);
    if (row) PdfExport.exportSingleResponse(row, survey, this._notasTexto(surveyId + '::' + id));
  },

  // Formato visual unico: AAAA/MM/DD y, si hay hora, hh:mm AM/PM.
  // Acepta ISO, Date, dd/mm/aaaa, dd-mm-aaaa y texto es-ES de las hojas.
  // Conservador: lo que no es fecha inequivoca se devuelve tal cual
  // (un "2024" suelto o un microchip no se tocan). Vacio -> "—".
  _fmtFecha(v) {
    if (typeof Utils !== 'undefined' && Utils.fmtFecha) return Utils.fmtFecha(v);
    if (v === undefined || v === null || v === '') return '—';
    if (v instanceof Date) return isNaN(v.getTime()) ? '—' : this._fechaCorta(v, !!(v.getHours() || v.getMinutes()));
    const s = String(v).trim();
    if (!s) return '—';
    let d = null, conHora = false;
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) { d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)); conHora = !!m[4]; }
    else if ((m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/))) { d = new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)); conHora = !!m[4]; }
    else { const p = this._partesFecha(s); if (p) d = new Date(p.y, p.m, p.d); }
    if (!d || isNaN(d.getTime())) return s;
    return this._fechaCorta(d, conHora);
  },

  _fechaCorta(d, conHora) {
    if (typeof Utils !== 'undefined' && Utils.fechaCorta) return Utils.fechaCorta(d, conHora);
    const pad = n => String(n).padStart(2, '0');
    const fecha = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
    if (!conHora) return fecha;
    const h = d.getHours();
    const sufijo = h >= 12 ? 'PM' : 'AM';
    return `${fecha} ${pad(h % 12 || 12)}:${pad(d.getMinutes())} ${sufijo}`;
  },

  // Fecha de un movimiento del caso. El input date trabaja en AAAA-MM-DD;
  // el historial guarda ISO para conservar orden y hora legible.
  _fechaEventoISO(fecha) {
    const f = String(fecha || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(f)) return f + 'T12:00:00.000Z';
    return f || new Date().toISOString();
  },

  _hoyInput() {
    return this._fechaDia(new Date());
  },

  _adopcionFinalizada(p) {
    return !!(p && p.desenlace === 'finalizada');
  },

  _adopcionPageId() {
    return this._adopcionPage || 'adopciones-activas';
  },

  _adopcionCerrada(p) {
    return !!(p && (p.desenlace === 'devuelto' || p.desenlace === 'anulado' || p.desenlace === 'finalizada'));
  },

  _datosCierreAdopcion(fecha, motivo) {
    const f = String(fecha || '').trim() || this._hoyInput();
    return {
      desenlace: 'finalizada',
      estado: 'Finalizada',
      fin: f,
      fecha_cierre: f,
      motivo_cierre: String(motivo || '').trim()
    };
  },

  _buildSections(row, sid) {
    const f = (l, v) => (v !== undefined && v !== null && v !== '') ? { label: l, value: v } : null;
    const s = [];
    const personal = [
      f('Nombre completo', [row.nombre, row.apellidos].filter(Boolean).join(' ').trim()),
      f('Email', row.email),
      f('Telefono', row.telefono),
      f('DNI', row.dni),
      f('Domicilio', row.domicilio),
      f('Ciudad', row.ciudad),
      f('Codigo postal', row.codigo_postal),
      f('Fecha de nacimiento', row.fecha_nacimiento ? this._fmtFecha(row.fecha_nacimiento) : null)
    ].filter(Boolean);
    if (personal.length) s.push({ title: 'Datos personales', fields: personal });

    const excl = new Set([
      '_row', 'id', '_survey', '_surveyId',
      'Marca temporal', 'Marca de tiempo', 'Timestamp',
      'Direcci\u00f3n de correo electr\u00f3nico', 'Direccion de correo electronico', 'Correo',
      'Nombre', 'Apellido(s)', 'Apellidos', 'DNI', 'Fecha de Nacimiento',
      'Telefono principal', 'Tel\u00e9fono', 'Domicilio',
      'C\u00f3digo Postal', 'Codigo Postal', 'Pueblo o Ciudad', 'Ciudad',
      'nombre', 'apellidos', 'email', 'telefono', 'dni', 'domicilio', 'ciudad', 'codigo_postal', 'fecha_creacion', 'fecha_nacimiento'
    ]);
    const questions = [];
    Object.keys(row).forEach(k => {
      if (k.charAt(0) === '_') return;
      if (excl.has(k)) return;
      const val = row[k];
      if (val === undefined || val === null || val === '') return;
      questions.push(f(k, this._fmtFecha(String(val).replace(/^(-?\d+)\.0+$/, '$1'))));
    });
    if (questions.length) s.push({ title: 'Cuestionario', fields: questions });
    return s;
  },

  // ==================== REDES SOCIALES (dummy local hasta conectar Meta) ====================
  // Corte a real (TODO Meta): _pushPublicacion/_removePublicacion pasaran a
  // llamar a API.createPublicacion/getPublicaciones/deletePublicacion y la
  // hoja Publicaciones sera la fuente (hoy: localStorage gn_publicaciones).
  _plantillaPublicacion(a, tipo, contacto) {
    a = a || {};
    tipo = tipo === 'acogida' ? 'acogida' : 'adopcion';
    const icon = a.especie === 'Gato' ? '🐱' : (a.especie === 'Perro' ? '🐶' : '🐾');
    const nombre = (String(a.nombre || '').trim()) || 'este peludo';
    const bits = [a.especie, a.raza, a.edad, a.sexo].map(x => String(x || '').trim()).filter(x => x);
    const desc = String(a.descripcion || '').trim();
    const sit = a.estado === 'en_acogida'
      ? 'Estoy en una casa de acogida y busco mi hogar definitivo.'
      : (a.estado === 'adoptado'
        ? 'Ya encontre mi hogar. Gracias por difundir.'
        : 'Estoy disponible para adopcion.');
    const legal = tipo === 'acogida'
      ? 'La acogida es temporal y se formaliza con acuerdo de acogida.'
      : 'La adopcion se formaliza con contrato de adopcion.';
    const cfg = contacto || ((typeof CONFIG !== 'undefined' && CONFIG.contacto) || {});
    const tel = String(cfg.telefono || '').trim();
    const mail = String(cfg.email || '').trim();
    const tags = ['#AdoptaNoCompres', '#GrupoNebak', '#AdopcionResponsable'];
    const esp = String(a.especie || '').replace(/[^A-Za-z]/g, '');
    if (esp) tags.push('#' + esp + 'EnAdopcion');
    const out = [icon + ' Hola! Soy ' + nombre + ' ' + icon];
    if (bits.length) out.push('❤️ ' + bits.join(' · '));
    if (desc) out.push('📝 ' + desc);
    out.push('');
    out.push('🏠 ' + sit);
    out.push('📋 ' + legal);
    out.push('');
    if (tel) out.push('📞 ' + tel);
    if (mail) out.push('📩 ' + mail);
    if (!tel && !mail) out.push('Escribenos por MD o email.');
    out.push('');
    out.push(tags.join(' '));
    return out.join('\n');
  },

  _dummyPermalink(id) {
    const code = String(id || '').replace(/^pub_/, '') || 'post';
    return 'https://www.instagram.com/p/' + code + '/';
  },

  _publicacionesDe(animalId) {
    return (this.publicaciones || []).filter(x => String(x.animal_id) === String(animalId));
  },

  _pushPublicacion(pub) {
    this.publicaciones.push(pub);
    this.saveLocal();
    return pub;
  },

  _removePublicacion(id) {
    this.publicaciones = (this.publicaciones || []).filter(x => x.id !== id);
    this.saveLocal();
  },

  publicarAnimal(animalId) {
    this._redesAnimalId = animalId;
    location.hash = 'redes';
  },

  async renderRedes(el) {
    await this._loadList('animales', () => API.getAnimales());
    const preset = this._redesAnimalId ? this._byId(this.animales, this._redesAnimalId) : null;
    this._redesAnimalId = null;
    const selId = preset ? preset.id : ((this.animales[0] || {}).id || '');
    el.innerHTML = `
      <div class="page-list-container">
        <div class="alert-item info" style="margin-bottom:16px">${Icons.info} <span>Modo <b>simulado</b>: las publicaciones se guardan en este dispositivo hasta conectar Instagram.</span></div>
        <div class="form-card" style="margin-bottom:16px"><h3>Nueva publicacion · Instagram</h3>
          <div class="form-row"><div class="form-group"><label for="rd-animal">Animal *</label><select id="rd-animal" data-change="_rellenarPlantilla">${this.animales.map(a => `<option value="${this._esc(a.id)}" ${String(a.id) === String(selId) ? 'selected' : ''}>${this._esc(a.nombre)} · ${this._esc(a.especie || '')}</option>`).join('')}</select></div>
          <div class="form-group"><label for="rd-tipo">Tipo *</label><select id="rd-tipo" data-change="_rellenarPlantilla"><option value="adopcion">Adopcion (contrato)</option><option value="acogida">Acogida (acuerdo temporal)</option></select></div></div>
          <div class="form-group"><span class="form-label">Foto principal</span><div id="rd-foto"></div></div>
          <div class="form-group"><label for="rd-caption">Texto (plantilla editable)</label><textarea id="rd-caption" rows="8" maxlength="2200" data-input="_actualizarPreviewRedes"></textarea><div style="text-align:right;font-size:var(--text-xs);color:var(--gray-400)"><span id="rd-count">0</span>/2200</div></div>
          <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="_copiarCaption">Copiar texto</button><button type="button" class="btn btn-primary" data-action="publicarRedes">${Icons.check} Publicar (simulado)</button></div>
        </div>
        <div class="card" style="margin-bottom:16px"><div class="card-header"><h3>Vista previa</h3></div><div class="card-body"><div id="rd-preview"></div></div></div>
        <div class="card"><div class="card-header"><h3>Historial</h3></div><div class="card-body-flush"><div id="redes-historial">${this._renderRedesHistorial()}</div></div></div>
      </div>
      <div class="page-detail-container"></div>`;
    this._rellenarPlantilla();
  },

  _redesTipo() {
    const sel = document.getElementById('rd-tipo');
    return sel && sel.value === 'acogida' ? 'acogida' : 'adopcion';
  },

  _rellenarPlantilla() {
    const sel = document.getElementById('rd-animal');
    const a = sel ? this._byId(this.animales, sel.value) : null;
    const ta = document.getElementById('rd-caption');
    if (ta) ta.value = this._plantillaPublicacion(a, this._redesTipo());
    const fv = document.getElementById('rd-foto');
    if (fv) fv.innerHTML = a && this._fotoSrc(a) ? `<img src="${this._esc(this._fotoSrc(a))}" alt="" style="width:120px;height:120px;border-radius:8px;object-fit:cover;border:2px solid var(--primary)">` : '<span style="color:var(--gray-400);font-size:.8rem">Sin foto</span>';
    this._actualizarPreviewRedes();
  },

  _actualizarPreviewRedes() {
    const pv = document.getElementById('rd-preview');
    const ta = document.getElementById('rd-caption');
    const cnt = document.getElementById('rd-count');
    const txt = ta ? ta.value : '';
    if (cnt) {
      cnt.textContent = txt.length;
      cnt.style.color = txt.length > 2200 ? 'var(--danger)' : 'var(--gray-400)';
    }
    if (!pv) return;
    const sel = document.getElementById('rd-animal');
    const a = sel ? this._byId(this.animales, sel.value) : null;
    const foto = a ? this._fotoSrc(a) : '';
    const cab = txt.split('\n').filter(l => l.trim())[0] || 'Nueva publicacion';
    pv.innerHTML = `
      <div style="border:1px solid var(--gray-200);border-radius:12px;overflow:hidden;max-width:420px">
        <div style="display:flex;align-items:center;gap:10px;padding:10px 12px">
          <img src="assets/icons/logo-nebak.jpg" alt="Grupo Nebak" style="width:32px;height:32px;border-radius:50%;object-fit:cover">
          <div><div style="font-weight:700;font-size:.85rem">grupo_nebak</div><div style="font-size:var(--text-xs);color:var(--gray-500)">Publicidad · Simulado</div></div>
        </div>
        ${foto ? `<img src="${this._esc(foto)}" alt="" style="width:100%;aspect-ratio:1/1;min-height:240px;object-fit:cover;display:block">` : `<div style="aspect-ratio:1/1;min-height:240px;display:flex;align-items:center;justify-content:center;background:var(--gray-100);color:var(--gray-400);font-size:.85rem">Sin foto</div>`}
        <div style="padding:10px 12px;font-size:.85rem;white-space:pre-wrap">${this._esc(cab)}${txt.split('\n').filter(l => l.trim()).length > 1 ? ' <span style="color:var(--gray-500)">...más</span>' : ''}</div>
        <div style="padding:0 12px 10px;font-size:var(--text-xs);color:var(--gray-400)">Vista previa aproximada · ${this._esc((a && a.nombre) || '')}</div>
      </div>`;
  },

  async _copiarCaption() {
    const ta = document.getElementById('rd-caption');
    const txt = ta ? ta.value : '';
    try {
      await navigator.clipboard.writeText(txt);
      this.showSnackbar('Texto copiado', 'success');
    } catch (err) { this._snackErr(err, 'No se pudo copiar'); }
  },

  publicarRedes() {
    const sel = document.getElementById('rd-animal');
    const a = sel ? this._byId(this.animales, sel.value) : null;
    if (!a) { this.showSnackbar('Elige un animal', 'warning'); return; }
    const ta = document.getElementById('rd-caption');
    const tipo = this._redesTipo();
    const id = 'pub_' + Date.now().toString(36);
    this._pushPublicacion({
      id,
      fecha: new Date().toISOString(),
      red: 'instagram',
      tipo,
      animal_id: a.id,
      animal: a.nombre,
      caption: ta ? ta.value : this._plantillaPublicacion(a, tipo),
      media: this._fotoSrc(a),
      permalink: this._dummyPermalink(id),
      estado: 'simulado'
    });
    const h = document.getElementById('redes-historial');
    if (h) h.innerHTML = this._renderRedesHistorial();
    this.showSnackbar('Publicacion guardada (simulada)', 'success');
  },

  _renderRedesHistorial() {
    const items = (this.publicaciones || []).slice().reverse();
    if (!items.length) return '<div style="text-align:center;padding:16px;color:var(--gray-400)">Sin publicaciones todavia</div>';
    return `<table class="data-table"><thead><tr><th scope="col"><span class="sr-only">Imagen</span></th><th scope="col">Fecha</th><th scope="col">Animal</th><th scope="col">Tipo</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead><tbody>${items.map(p => `<tr><td data-label="Imagen">${p.media ? `<img loading="lazy" src="${this._esc(p.media)}" alt="Imagen de ${this._esc(p.animal || 'publicación')}" style="width:40px;height:40px;border-radius:8px;object-fit:cover">` : '<span style="color:var(--gray-300)">—</span>'}</td><td data-label="Fecha">${this._fmtFecha(p.fecha)}</td><td data-label="Animal">${this._esc(p.animal || '')}</td><td data-label="Tipo">${p.tipo === 'acogida' ? 'Acogida' : 'Adopción'}</td><td data-label="Estado"><span class="estado-badge en_proceso">${this._esc(p.estado)}</span></td><td data-label="Acciones" class="table-actions" style="white-space:nowrap"><a class="btn btn-outline-green btn-sm" href="${this._esc(p.permalink)}" target="_blank" rel="noopener noreferrer">Ver</a> <button type="button" class="btn btn-danger btn-sm" data-action="borrarPublicacion" data-arg0="${this._esc(p.id)}" aria-label="Eliminar publicación" title="Eliminar">${Icons.trash}</button></td></tr>`).join('')}</tbody></table>`;
  },

  async borrarPublicacion(id) {
    if (!(await this._confirm('Eliminar esta publicacion simulada?', 'Eliminar publicacion'))) return;
    this._removePublicacion(id);
    const h = document.getElementById('redes-historial');
    if (h) h.innerHTML = this._renderRedesHistorial();
  },

  _publicacionesFicha(animalId) {
    const pubs = this._publicacionesDe(animalId);
    const items = pubs.length
      ? pubs.slice().reverse().map(p => `<div class="detail-field"><div class="detail-question">${this._fmtFecha(p.fecha)} · Instagram</div><div class="detail-answer">${p.permalink ? `<a href="${this._esc(p.permalink)}" target="_blank" rel="noopener noreferrer">Ver post</a>` : '<span style="color:var(--gray-400)">Simulada (sin enlace)</span>'} · <span class="estado-badge en_proceso">${this._esc(p.estado)}</span></div></div>`).join('')
      : `<div class="detail-field"><div class="detail-answer" style="color:var(--gray-400)">Sin publicaciones todavia</div></div>`;
    const badgePubs = pubs.length ? ` · ${pubs.length}` : '';
    return this._collapsibleSection('pubs', `${Icons.heart} Publicaciones${badgePubs}`, `${items}<div style="padding:0 16px 16px"><button type="button" class="btn btn-primary btn-sm" data-action="publicarAnimal" data-arg0="${animalId}">${Icons.plus} Publicar</button></div>`);
  },

  _apadrinamientosFicha(animalId) {
    const a = this._byId(this.animales, animalId);
    const list = this._apadrinamientosDe(animalId);
    const activos = list.filter(p => p.estado === 'activo');
    const total = this._totalAportes(list);
    const rows = list.length
      ? list.slice().reverse().map(p => {
        const quien = p.padrino_id
          ? `<a href="javascript:void(0)" data-action="openSocioFicha" data-arg0="${this._esc(p.padrino_id)}">${this._esc(p.padrino_nombre || 'Socio')}</a>`
          : this._esc(p.padrino_nombre || 'Padrino');
        const acc = [];
        acc.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="showEditApadrinamiento" data-arg0="${this._esc(p.id)}" title="Editar padrino, aporte y fecha de inicio">${Icons.pencil} Editar</button>`);
        if (p.estado === 'activo') acc.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="finalizarApadrinamiento" data-arg0="${this._esc(p.id)}">Finalizar</button>`);
        if (!p.padrino_id) acc.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="convertirPadrino" data-arg0="${this._esc(p.id)}">A socio</button>`);
        acc.push(`<button type="button" class="btn btn-danger btn-sm" data-action="deleteApadrinamiento" data-arg0="${this._esc(p.id)}">${Icons.trash}</button>`);
        return `<div class="detail-field"><div class="detail-question">${quien} · ${p.aporte_mensual ? this._esc(p.aporte_mensual) + ' €/mes' : 'sin aporte'} · desde ${p.fecha_inicio ? this._fmtFecha(p.fecha_inicio) : '—'}</div><div class="detail-answer"><span class="estado-badge ${p.estado === 'activo' ? 'aprobada' : ''}">${p.estado === 'activo' ? 'Activo' : 'Finalizado'}</span><div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">${acc.join('')}</div></div></div>`;
      }).join('')
      : `<div class="detail-field"><div class="detail-answer" style="color:var(--gray-400)">Sin apadrinamientos todavia</div></div>`;
    const totalHtml = activos.length ? `<div class="detail-field"><div class="detail-question">Total</div><div class="detail-answer">${total} €/mes entre ${activos.length}</div></div>` : '';
    const nuevo = (a && this._esApadrinable(a))
      ? `<div style="padding:0 16px 16px"><button type="button" class="btn btn-primary btn-sm" data-action="showApadrinamientoForm" data-arg0="${animalId}">${Icons.plus} Nuevo apadrinamiento</button></div>`
      : `<div class="detail-field"><div class="detail-answer" style="color:var(--gray-400)">No apadrinable (requiere check + disponible/en acogida)</div></div>`;
    const badgeApad = activos.length ? ` · ${activos.length}` : '';
    return this._collapsibleSection('apad', `${Icons.paw} Apadrinamientos${badgeApad}`, `${rows}${totalHtml}${nuevo}`);
  },

  async showApadrinamientoForm(animalId, apId) {
    const p = apId ? this._byId(this.apadrinamientos || [], apId) : null;
    if (apId && !p) { this.showSnackbar('Apadrinamiento no encontrado. Recarga la lista.', 'warning'); return; }
    const a = this._byId(this.animales, animalId) || (p ? { id: p.animal_id || '', nombre: p.animal || 'Animal' } : null);
    if (!p && (!a || !this._esApadrinable(a))) { this.showSnackbar('Este animal no es apadrinable (check + disponible/en acogida).', 'warning'); return; }
    await this._ensureListas(['socios']);
    const tipo = p ? (p.padrino_id ? 'Socio' : 'Externo') : 'Socio';
    const socios = this.socios || [];
    let opts = socios.map(s => `<option value="${this._esc(s.id)}"${p && String(p.padrino_id) === String(s.id) ? ' selected' : ''}>${this._esc(s.nombre)} · ${this._esc(s.tipo || '')}</option>`).join('');
    if (p && p.padrino_id && !this._byId(socios, p.padrino_id)) {
      opts = `<option value="${this._esc(p.padrino_id)}" selected>${this._esc(p.padrino_nombre || 'Socio actual')} · actual</option>` + opts;
    }
    const partes = p ? this._partesFecha(p.fecha_inicio) : null;
    const inicio = partes
      ? `${partes.y}-${String(partes.m + 1).padStart(2, '0')}-${String(partes.d).padStart(2, '0')}`
      : this._hoyInput();
    const aporte = p ? p.aporte_mensual || '' : '';
    this.showFormModal((p ? 'Editar' : 'Nuevo') + ' apadrinamiento · ' + (a && a.nombre ? a.nombre : 'Animal'), `
      <form data-submit="${p ? 'saveApadrinamientoEditar' : 'saveApadrinamiento'}" data-sarg0="${this._esc(a && a.id ? a.id : '')}" data-sarg1="${p ? this._esc(p.id) : ''}">
      ${p ? '<p class="apadrinamiento-nota">Los cobros ya registrados se conservan. Cambiar la fecha de inicio recalcula las cuotas pendientes.</p>' : ''}
      <div class="form-group"><label for="ap-tipo">Tipo de padrino *</label><select id="ap-tipo" data-change="_togglePadrino"><option value="Socio"${tipo === 'Socio' ? ' selected' : ''}>Socio existente</option><option value="Externo"${tipo === 'Externo' ? ' selected' : ''}>Externo</option></select></div>
      <div class="form-group" id="ap-socio-wrap" style="${tipo === 'Externo' ? 'display:none' : ''}"><label for="ap-socio">Socio *</label><select id="ap-socio">${opts || '<option value="">Sin socios</option>'}</select></div>
      <div id="ap-externo-wrap" style="${tipo === 'Externo' ? '' : 'display:none'}">
        <div class="form-row"><div class="form-group"><label for="ap-nombre">Nombre *</label><input type="text" id="ap-nombre" value="${this._esc((p && p.padrino_nombre) || '')}"></div><div class="form-group"><label for="ap-email">Email</label><input type="email" id="ap-email" value="${this._esc((p && p.padrino_email) || '')}"></div></div>
        <div class="form-row"><div class="form-group"><label for="ap-telefono">Telefono</label><input type="text" id="ap-telefono" value="${this._esc((p && p.padrino_telefono) || '')}"></div><div class="form-group"><label for="ap-aporte-e">Aporte (€/mes)</label><input type="text" id="ap-aporte-e" value="${this._esc(aporte)}" placeholder="Ej: 10"></div></div>
      </div>
      <div class="form-row" id="ap-comun-row"><div class="form-group" id="ap-aporte-wrap" style="${tipo === 'Externo' ? 'display:none' : ''}"><label for="ap-aporte">Aporte (€/mes)</label><input type="text" id="ap-aporte" value="${this._esc(aporte)}" placeholder="Ej: 10"></div><div class="form-group"><label for="ap-inicio">Inicio *</label><input type="date" id="ap-inicio" value="${this._esc(inicio)}" required></div></div>
      <div class="form-group"><label for="ap-notas">Notas</label><textarea id="ap-notas" rows="2">${this._esc(p ? p.notas || '' : '')}</textarea></div>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">${p ? 'Guardar cambios' : 'Guardar'}</button></div>
      </form>`);
  },

  showEditApadrinamiento(id) {
    const p = this._byId(this.apadrinamientos || [], id);
    if (!p) { this.showSnackbar('Apadrinamiento no encontrado. Recarga la lista.', 'warning'); return; }
    return this.showApadrinamientoForm(p.animal_id, p.id);
  },

  saveApadrinamientoEditar(e, animalId, apId) {
    return this.saveApadrinamiento(e, animalId, apId);
  },

  _togglePadrino() {
    const t = document.getElementById('ap-tipo');
    const ext = t && t.value === 'Externo';
    const sw = document.getElementById('ap-socio-wrap');
    const ew = document.getElementById('ap-externo-wrap');
    const aw = document.getElementById('ap-aporte-wrap');
    if (sw) sw.style.display = ext ? 'none' : '';
    if (ew) ew.style.display = ext ? '' : 'none';
    if (aw) aw.style.display = ext ? 'none' : '';
  },

  async saveApadrinamiento(e, animalId, apId) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const p = apId ? this._byId(this.apadrinamientos || [], apId) : null;
    if (apId && !p) { this.showSnackbar('Apadrinamiento no encontrado. Recarga la lista.', 'warning'); finGuardar(); return; }
    const a = this._byId(this.animales, animalId) || (p ? { id: p.animal_id || '', nombre: p.animal || 'Animal' } : null);
    if (!p && (!a || !this._esApadrinable(a))) { this.showSnackbar('Este animal ya no es apadrinable.', 'warning'); finGuardar(); return; }
    const ext = document.getElementById('ap-tipo').value === 'Externo';
    let pid = '', pnom = '', pmail = '', ptel = '';
    if (!ext) {
      const socioSel = document.getElementById('ap-socio').value;
      const s = this._byId(this.socios || [], socioSel) || (p && p.padrino_id && String(p.padrino_id) === String(socioSel)
        ? { id: p.padrino_id, nombre: p.padrino_nombre || 'Socio', email: p.padrino_email || '', telefono: p.padrino_telefono || '' }
        : null);
      if (!s) { this.showSnackbar('Elige un socio', 'warning'); finGuardar(); return; }
      pid = s.id; pnom = s.nombre; pmail = s.email || ''; ptel = s.telefono || '';
    } else {
      pnom = document.getElementById('ap-nombre').value.trim();
      if (!pnom) { this.showSnackbar('Indica el nombre del padrino', 'warning'); finGuardar(); return; }
      pmail = document.getElementById('ap-email').value.trim();
      ptel = document.getElementById('ap-telefono').value.trim();
    }
    const datos = {
      padrino_tipo: ext ? 'externo' : 'socio',
      padrino_id: pid,
      padrino_nombre: pnom,
      padrino_email: pmail,
      padrino_telefono: ptel,
      aporte_mensual: (ext ? document.getElementById('ap-aporte-e') : document.getElementById('ap-aporte')).value.trim(),
      fecha_inicio: document.getElementById('ap-inicio').value || (p ? p.fecha_inicio : this._hoyInput()),
      notas: document.getElementById('ap-notas').value.trim()
    };
    if (p) {
      Object.assign(p, this._apdAplicarEdicion(p, datos));
      this.saveLocal();
      if (this.APADRINAMIENTOS_REMOTE) await this._updateLocalYApi('apadrinamientos', p);
      this._regLog('apadrinamiento-edit', 'Apadrinamiento actualizado de ' + p.padrino_nombre + ' a ' + (p.animal || ''), 'apadrinamiento', p.id);
      finGuardar();
      this.closeFormModal();
      const page = (typeof App !== 'undefined' && App.currentPage) || '';
      if (page.indexOf('apadrinamientos') === 0 && this._apdPintarPagina) this._apdPintarPagina(page);
      else this.viewAnimal(p.animal_id || animalId);
      this.showSnackbar('Apadrinamiento actualizado', 'success');
      return;
    }
    const row = {
      id: 'apd_' + Date.now().toString(36),
      animal_id: a.id,
      animal: a.nombre,
      ...datos,
      fecha_fin: '',
      estado: 'activo'
    };
    this.apadrinamientos.push(row);
    this.saveLocal();
    if (this.APADRINAMIENTOS_REMOTE) this._apiCreateRow(() => API.createApadrinamiento(row), { m: 'createApadrinamiento', a: [row] });
    this._regLog('apadrinamiento', 'Nuevo apadrinamiento de ' + pnom + ' a ' + a.nombre, 'apadrinamiento', row.id);
    finGuardar();
    this.closeFormModal();
    this.viewAnimal(animalId);
    this.showSnackbar('Apadrinamiento creado', 'success');
  },

  // Cierra los apadrinamientos activos cuando el animal causa baja (adopción,
  // fallecimiento o eliminación). No se borra nada: la fila queda finalizada
  // con su fecha_fin y los cobros siguen en Donaciones.
  async _cerrarApadrinamientosDeAnimal(animalId, motivo) {
    if (!animalId) return 0;
    if (!this._loaded || !this._loaded.apadrinamientos) {
      // Voluntariado puede leer apadrinamientos aunque no pueda escribirlos.
      // El cierre remoto lo hace update-animal en el backend; aquí solo
      // actualizamos la copia local para que la ficha no muestre datos viejos.
      try { await this._loadList('apadrinamientos', () => API.getApadrinamientos()); } catch { /* best effort */ }
    }
    const list = (this.apadrinamientos || []).filter(p =>
      String(p.animal_id) === String(animalId) && p.estado === 'activo'
    );
    if (!list.length) return 0;
    const hoy = this._hoyInput();
    list.forEach(p => {
      p.estado = 'finalizada';
      p.fecha_fin = hoy;
    });
    this.saveLocal();
    const puedeEscribirApadrinamientos = typeof this.puedeEditar !== 'function' || this.puedeEditar('apadrinamientos');
    for (const p of list) {
      // Sin permiso de escritura la fila remota ya la cierra update-animal;
      // no se encola un update que el backend rechazaría siempre.
      if (this.APADRINAMIENTOS_REMOTE && puedeEscribirApadrinamientos) await this._updateLocalYApi('apadrinamientos', p);
      const animal = typeof this._apdNombreAnimal === 'function' ? this._apdNombreAnimal(p) : (p.animal || '');
      try { this._regLog('apadrinamiento-fin', 'Fin apadrinamiento de ' + (p.padrino_nombre || '') + ' a ' + animal + (motivo ? ' · ' + motivo : ''), 'apadrinamiento', p.id); } catch { /* el cierre ya está guardado */ }
    }
    return list.length;
  },

  async finalizarApadrinamiento(id) {
    const busyKey = 'fin-ap:' + id;
    if (!this._busyStart(busyKey)) return;
    try {
      const p = this._byId(this.apadrinamientos, id);
      if (!p) return;
      if (!(await this._confirm('Finalizar este apadrinamiento?', 'Finalizar'))) return;
      p.estado = 'finalizada';
      p.fecha_fin = new Date().toISOString().slice(0, 10);
      this.saveLocal();
      if (this.APADRINAMIENTOS_REMOTE) await this._updateLocalYApi('apadrinamientos', p);
      this._regLog('apadrinamiento-fin', 'Fin apadrinamiento de ' + (p.padrino_nombre || '') + ' a ' + (p.animal || ''), 'apadrinamiento', p.id);
      this.viewAnimal(p.animal_id);
      this.showSnackbar('Apadrinamiento finalizado', 'success');
    } finally {
      this._busyEnd(busyKey);
    }
  },

  async deleteApadrinamiento(id) {
    const busyKey = 'del-ap:' + id;
    if (!this._busyStart(busyKey)) return;
    try {
      const p = this._byId(this.apadrinamientos, id);
      if (!p) { this.showSnackbar('Apadrinamiento no encontrado.', 'warning'); return; }
      await this._ensureListas(['donaciones']);
      if (!this._loaded || !this._loaded.donaciones) {
        this.showSnackbar('No se pudieron comprobar los cobros. Recarga antes de eliminar.', 'warning');
        return;
      }
      const pagos = typeof this._apdPagosDe === 'function' ? this._apdPagosDe(id) : [];
      if (pagos.length) {
        this.showSnackbar('Este apadrinamiento tiene ' + pagos.length + ' cobro(s) registrado(s). Finalízalo para conservar el historial de pagos.', 'warning');
        return;
      }
      if (!(await this._confirm('Eliminar este apadrinamiento?', 'Eliminar'))) return;
      if (this.APADRINAMIENTOS_REMOTE) {
        try {
          const res = await API.deleteApadrinamiento(id);
          this._assertDeleted(res, 'El apadrinamiento');
        } catch (err) { this._snackErr(err, 'No se pudo eliminar: ' + this._errMsg(err)); return; }
      }
      this.apadrinamientos = (this.apadrinamientos || []).filter(x => x.id !== id);
      this.saveLocal();
      if (p) this.viewAnimal(p.animal_id);
      this.showSnackbar('Apadrinamiento eliminado', 'success');
    } finally {
      this._busyEnd(busyKey);
    }
  },

  async convertirPadrino(id) {
    const p = this._byId(this.apadrinamientos, id);
    if (!p) return;
    if (p.padrino_id) { this.showSnackbar('Ya esta vinculado a un socio', 'warning'); return; }
    const email = (p.padrino_email || '').toLowerCase().trim();
    const ya = email ? (this.socios || []).find(s => (s.email || '').toLowerCase().trim() === email) : null;
    if (!(await this._confirm(ya ? ('Vincular con el socio existente ' + ya.nombre + '?') : ('Crear socio ' + (p.padrino_nombre || '') + '?'), 'Convertir a socio'))) return;
    this.showLoading();
    try {
      if (ya) {
        p.padrino_id = ya.id;
        p.padrino_tipo = 'socio';
      } else {
        const data = { nombre: p.padrino_nombre, email: p.padrino_email || '', telefono: p.padrino_telefono || '', tipo: 'Socio', cuota: '', area: '', foto: null, carnet_id: CarnetGenerator.generateCarnetId('SOC'), activo: true, fecha_registro: new Date().toISOString().slice(0, 10), horas_mes: 0, ultima_actividad: new Date().toISOString().slice(0, 10) };
        const res = await API.createSocio(data);
        const row = res && res.data ? res.data : { ...data, id: 'soc_' + Date.now().toString(36) };
        this.socios.push(row);
        p.padrino_id = row.id;
        p.padrino_tipo = 'socio';
      }
      if (this.APADRINAMIENTOS_REMOTE) await this._updateLocalYApi('apadrinamientos', p);
      this.saveLocal();
      this._regLog('padrino-convertido', 'Padrino ' + (p.padrino_nombre || '') + ' convertido a socio; apadrino a ' + (p.animal || ''), 'socio', p.padrino_id);
    } catch (err) {
      this._snackErr(err, 'No se pudo convertir: ' + this._errMsg(err));
      return;
    } finally {
      this.hideLoading();
    }
    this.viewAnimal(p.animal_id);
    this.showSnackbar('Padrino convertido a socio', 'success');
  },

  openSocioFicha(id) {
    location.hash = 'socios';
    const iv = setInterval(() => {
      const el = document.getElementById('page-socios');
      if (el && el.querySelector('.page-list-container')) { clearInterval(iv); this.viewSocio(id); }
    }, 150);
    setTimeout(() => clearInterval(iv), 6000);
  },

  openAnimalFicha(id) {
    location.hash = 'animales';
    const iv = setInterval(() => {
      const el = document.getElementById('page-animales');
      if (el && el.querySelector('.animal-grid')) { clearInterval(iv); this.viewAnimal(id); }
    }, 150);
    setTimeout(() => clearInterval(iv), 6000);
  },

  // Abre una ficha de caso desde otra pantalla (ficha de animal, familia...).
  // Sin esto, `viewAdopcion`/`viewAcogida` pintaban el detalle de una pagina
  // que no estaba visible y el boton "Ver caso" parecia no hacer nada.
  openAdopcionFicha(id) {
    const p = this._byId(this.adopciones || [], id);
    const page = p && p.desenlace === 'anulado' ? 'adopciones-anuladas' : (p && this._adopcionCerrada(p) ? 'adopciones-historicas' : 'adopciones-activas');
    this._adopcionPage = page;
    this._abrirFichaEnPagina(page, '.response-list', () => this.viewAdopcion(id, { page }));
  },

  openAcogidaFicha(id) {
    const c = this._byId(this.acogidas || [], id);
    const page = c && this._acogidaAnulada(c) ? 'acogidas-anuladas' : (c && this._acogidaCerrada(c) ? 'acogidas-historicas' : 'acogidas-activas');
    this._acogidaPage = page;
    this._abrirFichaEnPagina(page, '.response-list', () => this.viewAcogida(id, { page }));
  },

  _abrirFichaEnPagina(page, selector, paint) {
    const pintar = () => {
      const el = document.getElementById('page-' + page);
      if (el && el.querySelector(selector)) { clearInterval(iv); paint(); }
    };
    const iv = setInterval(pintar, 150);
    if (location.hash === '#' + page) { pintar(); return; }
    location.hash = page;
    pintar();
    setTimeout(() => clearInterval(iv), 6000);
  },

  _apadrinaFicha(socioId) {
    const list = (this.apadrinamientos || []).filter(x => String(x.padrino_id) === String(socioId));
    const items = list.length
      ? list.slice().reverse().map(p => {
        const an = this._byId(this.animales, p.animal_id);
        const nom = an ? `<a href="javascript:void(0)" data-action="openAnimalFicha" data-arg0="${this._esc(p.animal_id)}">${this._esc(p.animal || an.nombre)}</a>` : this._esc(p.animal || '—');
        return `<div class="detail-field"><div class="detail-question">${nom}</div><div class="detail-answer">${p.aporte_mensual ? this._esc(p.aporte_mensual) + ' €/mes · ' : ''}<span class="estado-badge ${p.estado === 'activo' ? 'aprobada' : ''}">${p.estado === 'activo' ? 'Activo' : 'Finalizado'}</span></div></div>`;
      }).join('')
      : `<div class="detail-field"><div class="detail-answer" style="color:var(--gray-400)">No apadrina ningun animal</div></div>`;
    const total = this._totalAportes(list.filter(p => String(p.padrino_id) === String(socioId)));
    return `<div class="detail-section"><div class="detail-section-title">${Icons.paw} Apadrina a</div>${items}${list.length ? `<div class="detail-field"><div class="detail-question">Total</div><div class="detail-answer">${total} €/mes</div></div>` : ''}</div>`;
  },

  // ==================== GASTOS VETERINARIOS ====================
  _gastosDe(animalId) {
    return (this.gastos || []).filter(x => String(x.animal_id) === String(animalId));
  },

  _totalGastos(list) {
    return (list || []).reduce((s, g) => s + (parseFloat(String(g.importe).replace(',', '.')) || 0), 0);
  },

  _gastosFicha(animalId) {
    const list = this._gastosDe(animalId);
    const total = this._totalGastos(list);
    const rows = list.length
      ? list.slice().reverse().map(g => `<div class="detail-field"><div class="detail-question">${g.fecha ? this._fmtFecha(g.fecha) : '—'} · ${this._esc(g.concepto || 'Gasto')}</div><div class="detail-answer">${this._euros(g.importe)} €${(g.factura_file_id || g.factura_url) ? ` · <button type="button" class="btn btn-outline-green btn-sm" data-action="abrirDocumento" data-arg0="gasto" data-arg1="${this._esc(g.id)}">${Icons.fileText} Ver factura</button>` : ''} <button type="button" class="btn btn-danger btn-sm" style="margin-left:8px" data-action="deleteGasto" data-arg0="${this._esc(g.id)}">${Icons.trash}</button></div></div>`).join('')
      : `<div class="detail-field"><div class="detail-answer" style="color:var(--gray-400)">Sin gastos registrados</div></div>`;
    const badgeGastos = list.length ? ` · ${total.toFixed(2)} €` : '';
    return this._collapsibleSection('gastos', `${Icons.activity} Gastos veterinarios${badgeGastos}`, `${rows}<div style="padding:0 16px 16px"><button type="button" class="btn btn-primary btn-sm" data-action="showGastoForm" data-arg0="${animalId}">${Icons.plus} Nuevo gasto</button></div>`);
  },

  showGastoForm(animalId) {
    const a = this._byId(this.animales, animalId);
    if (!a) { this.showSnackbar('Animal no encontrado. Recarga la lista.', 'warning'); return; }
    this.showFormModal('Nuevo gasto · ' + a.nombre, `
      <form data-submit="saveGasto" data-sarg0="${a.id}">
      <div class="form-row"><div class="form-group"><label for="gs-fecha">Fecha *</label><input type="date" id="gs-fecha" value="${new Date().toISOString().slice(0, 10)}" required></div>
      <div class="form-group"><label for="gs-importe">Importe (€) *</label><input type="text" id="gs-importe" required placeholder="Ej: 45.50" inputmode="decimal"></div></div>
      <div class="form-group"><label for="gs-concepto">Concepto *</label><input type="text" id="gs-concepto" required placeholder="Ej: Vacuna rabia"></div>
      <div class="form-group"><label for="gs-factura">Factura / justificante (opcional)</label><input type="file" id="gs-factura" accept="application/pdf,image/*"><p style="font-size:var(--text-xs);color:var(--gray-500)">Se guarda en Drive y queda vinculada al gasto. Requiere conexion.</p></div>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar</button></div>
      </form>`);
  },

  async saveGasto(e, animalId) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const a = this._byId(this.animales, animalId);
    if (!a) { this.showSnackbar('Animal no encontrado. Recarga la lista.', 'warning'); finGuardar(); return; }
    const concepto = document.getElementById('gs-concepto').value.trim();
    const importe = document.getElementById('gs-importe').value.trim().replace(',', '.');
    if (!concepto || isNaN(parseFloat(importe))) { this.showSnackbar('Completa concepto e importe válido', 'warning'); finGuardar(); return; }
    let justificante = null;
    const factInput = document.getElementById('gs-factura');
    if (factInput && factInput.files && factInput.files[0]) {
      justificante = await this._subirFichero(factInput.files[0], 'Factura_' + concepto.replace(/\s+/g, '_'), 'factura', a.id, a.nombre);
      if (!justificante) this.showSnackbar('El gasto se guarda sin factura: no se pudo subir el justificante', 'warning');
    }
    const row = {
      id: 'gst_' + Date.now().toString(36),
      animal_id: a.id,
      animal: a.nombre,
      fecha: document.getElementById('gs-fecha').value || new Date().toISOString().slice(0, 10),
      concepto,
      importe,
      ...(justificante ? { factura_file_id: justificante.fileId, factura_url: justificante.url, factura_nombre: factInput.files[0].name || '' } : {})
    };
    this.gastos.push(row);
    this.saveLocal();
    this._apiCreateRow(() => API.createGasto(row), { m: 'createGasto', a: [row] });
    this._regLog('gasto', 'Gasto ' + concepto + ' (' + importe + ' €) en ' + a.nombre, 'gasto', row.id);
    finGuardar();
    this.closeFormModal();
    this.viewAnimal(animalId);
    this.showSnackbar('Gasto guardado', 'success');
  },

  async deleteGasto(id) {
    const busyKey = 'del-gasto:' + id;
    if (!this._busyStart(busyKey)) return;
    try {
    const g = this._byId(this.gastos, id);
    if (!(await this._confirm('Eliminar este gasto?', 'Eliminar'))) return;
    try {
      const res = await API.deleteGasto(id);
      this._assertDeleted(res, 'El gasto');
    } catch (err) { this._snackErr(err, 'No se pudo eliminar: ' + this._errMsg(err)); return; }
    this.gastos = (this.gastos || []).filter(x => x.id !== id);
    this.saveLocal();
    if (g) this.viewAnimal(g.animal_id);
    this.showSnackbar('Gasto eliminado', 'success');
  
    } finally {
      this._busyEnd(busyKey);
    }
  },

  // Lee un fichero del input y lo sube a Drive. `tipo` decide la carpeta
  // ('factura' -> carpeta propia). Devuelve {fileId,url} o null.
  async _subirFichero(file, nombreBase, tipo, animalId, animalNombre) {
    if (!file) return null;
    try {
      const raw = await new Promise((resolve) => {
        const r = new FileReader();
        r.onload = (ev) => resolve(ev.target.result);
        r.onerror = () => resolve(null);
        r.readAsDataURL(file);
      });
      if (!raw) return null;
      const b64 = raw.indexOf(',') !== -1 ? raw.split(',')[1] : raw;
      const safe = (file.name || 'adjunto').replace(/\s+/g, '_');
      const up = await API.uploadDocumento(b64, (nombreBase || 'adjunto') + '_' + Date.now().toString(36) + '_' + safe, file.type || 'application/pdf', tipo, animalId, animalNombre);
      if (!up || !up.data || !up.data.fileId) return null;
      return { fileId: up.data.fileId, url: up.data.webViewLink || up.data.webContentLink || '' };
    } catch (err) { return null; }
  },

  // ==================== DOCUMENTOS (dummy local: referencias sin fichero) ====================
  _documentosDe(animalId) {
    return (this.documentos || []).filter(x => String(x.animal_id) === String(animalId));
  },

  _documentosFicha(animalId) {
    const list = this._documentosDe(animalId);
    const rows = list.length
      ? list.slice().reverse().map(d => `<div class="detail-field"><div class="detail-question">${this._esc(d.tipo || 'Documento')}</div><div class="detail-answer">${d.id ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="abrirDocumento" data-arg0="documento" data-arg1="${this._esc(d.id)}">${Icons.fileText} ${this._esc(d.nombre || 'Abrir')}</button>` : this._esc(d.nombre || '—')} · ${d.fecha ? this._fmtFecha(d.fecha) : '—'} <button type="button" class="btn btn-danger btn-sm" style="margin-left:8px" data-action="deleteDocumento" data-arg0="${this._esc(d.id)}">${Icons.trash}</button></div></div>`).join('')
      : `<div class="detail-field"><div class="detail-answer" style="color:var(--gray-400)">Sin documentos</div></div>`;
    const badgeDocs = list.length ? ` · ${list.length}` : '';
    return this._collapsibleSection('docs', `${Icons.fileText} Documentos${badgeDocs}`, `${rows}<div style="padding:0 16px 16px"><button type="button" class="btn btn-primary btn-sm" data-action="showDocumentoForm" data-arg0="${animalId}">${Icons.plus} Añadir documento</button></div>`);
  },

  showDocumentoForm(animalId) {
    const a = this._byId(this.animales, animalId);
    if (!a) { this.showSnackbar('Animal no encontrado. Recarga la lista.', 'warning'); return; }
    this.showFormModal('Nuevo documento · ' + a.nombre, `
      <form data-submit="saveDocumento" data-sarg0="${a.id}">
      <div class="form-row"><div class="form-group"><label for="dc-nombre">Nombre *</label><input type="text" id="dc-nombre" required placeholder="Ej: Cartilla 2026"></div>
      <div class="form-group"><label for="dc-tipo">Tipo *</label><select id="dc-tipo" required><option value="Cartilla">Cartilla</option><option value="Vacunas">Vacunas</option><option value="Analitica">Analitica</option><option value="Otro">Otro</option></select></div></div>
      <div class="form-group"><label for="dc-archivo">Fichero (PDF o imagen) *</label><input type="file" id="dc-archivo" accept="application/pdf,image/*" required><p style="font-size:var(--text-xs);color:var(--gray-500)">Se guarda en la carpeta de Drive y requiere conexion.</p></div>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Subir y guardar</button></div>
      </form>`);
  },

  /**
   * Abre un archivo privado (documento del animal o factura) pidiéndolo al
   * backend con el token: el enlace de Drive ya no es público. La ventana se
   * abre antes del await para que el navegador no la bloquee.
   * Si el navegador bloquea la ventana, avisa al usuario y ofrece reintentar.
   */
  async abrirDocumento(origen, id, tipo) {
    const busyKey = 'abrir-doc:' + id;
    if (!this._busyStart(busyKey)) return;
    let win = null;
    try { win = window.open('', '_blank'); } catch (e) { win = null; }
    try {
      const res = await API.getDocumentoArchivo(origen, id, tipo);
      const d = (res && res.data) || {};
      if (!d.base64) throw new Error((res && res.error) || 'El servidor no devolvió el archivo');
      const bin = atob(d.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: d.mime || 'application/pdf' }));
      if (win && !win.closed) { win.opener = null; win.location = url; }
      else {
        // Si no hubo ventana ni se pudo abrir, mostramos aviso y ofrecemos
        // descargar haciendo clic en un enlace temporal.
        this.showSnackbar('El navegador bloqueó la ventana emergente; se ofrece descarga directa.', 'warning');
        const a = document.createElement('a');
        a.href = url;
        a.download = d.nombre || 'documento.pdf';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        // No revocar la URL aquí: el navegador necesita que siga válida
        // mientras dura la descarga. La revocación la gestiona el timeout
        // de 120 s de abajo.
        setTimeout(() => { if (a.parentNode) document.body.removeChild(a); }, 100);
      }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (err) {
      if (win && !win.closed) win.close();
      this._snackErr(err, 'No se pudo abrir: ' + this._errMsg(err));
    } finally {
      this._busyEnd(busyKey);
    }
  },

  async saveDocumento(e, animalId) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const a = this._byId(this.animales, animalId);
    if (!a) { this.showSnackbar('Animal no encontrado. Recarga la lista.', 'warning'); finGuardar(); return; }
    const nombre = document.getElementById('dc-nombre').value.trim();
    const fileInput = document.getElementById('dc-archivo');
    if (!nombre) { this.showSnackbar('Indica el nombre del documento', 'warning'); finGuardar(); return; }
    if (!fileInput || !fileInput.files || !fileInput.files[0]) { this.showSnackbar('Elige el fichero a subir', 'warning'); finGuardar(); return; }
    const f = fileInput.files[0];
    const raw = await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = (ev) => resolve(ev.target.result);
      r.onerror = () => resolve(null);
      r.readAsDataURL(f);
    });
    if (!raw) { this.showSnackbar('No se pudo leer el fichero', 'error'); finGuardar(); return; }
    const b64 = raw.indexOf(',') !== -1 ? raw.split(',')[1] : raw;
    const safeOrig = (f.name || 'doc').replace(/\s+/g, '_');
    const upName = nombre.replace(/\s+/g, '_') + '_' + Date.now().toString(36) + '_' + safeOrig;
    let fileId = '', fileUrl = '';
    try {
      const up = await API.uploadDocumento(b64, upName, f.type || 'application/pdf', 'documento', animalId, a?.nombre || '');
      if (!up.data || !up.data.fileId) throw new Error('sin fileId');
      fileId = up.data.fileId;
      fileUrl = up.data.webViewLink || up.data.webContentLink || '';
    } catch (err) {
      this._snackErr(err, 'No se pudo subir: ' + this._errMsg(err));
      finGuardar();
      return;
    }
    const row = {
      id: 'doc_' + Date.now().toString(36),
      animal_id: a.id,
      animal: a.nombre,
      nombre,
      tipo: document.getElementById('dc-tipo').value,
      file_id: fileId,
      url: fileUrl,
      fecha: new Date().toISOString().slice(0, 10)
    };
    this.documentos.push(row);
    this.saveLocal();
    this._apiCreateRow(() => API.createDocumento(row), { m: 'createDocumento', a: [row] });
    finGuardar();
    this.closeFormModal();
    this.viewAnimal(animalId);
    this.showSnackbar('Documento subido', 'success');
  },

  async deleteDocumento(id) {
    const busyKey = 'del-doc:' + id;
    if (!this._busyStart(busyKey)) return;
    try {
    const d = this._byId(this.documentos, id);
    if (!(await this._confirm('Eliminar este documento? Se borra tambien de Drive.', 'Eliminar'))) return;
    try {
      const res = await API.deleteDocumento(id);
      this._assertDeleted(res, 'El documento');
    } catch (err) { this._snackErr(err, 'No se pudo eliminar: ' + this._errMsg(err)); return; }
    this.documentos = (this.documentos || []).filter(x => x.id !== id);
    this.saveLocal();
    if (d) this.viewAnimal(d.animal_id);
    this.showSnackbar('Referencia eliminada', 'success');
  
    } finally {
      this._busyEnd(busyKey);
    }
  },

  // ==================== ANIMALES CRUD ====================
  // La marca de «Ayuntamiento de Irun» sale del check de contrato de la ficha
  // (contrato_ayuntamiento), no de la procedencia ni del texto de la
  // descripción. La hoja devuelve booleanos o texto (TRUE/SI/1), igual que urgencia.
  _contratoAyuntamiento(a) {
    if (!a) return false;
    const v = a.contrato_ayuntamiento;
    return v === true || v === 1 || v === '1' || v === 'TRUE' || v === 'true' || v === 'SI' || v === 'Si';
  },

  _esAyuntamiento(a) {
    return this._contratoAyuntamiento(a);
  },

  async renderAnimales(el) {
    await Promise.all([
      this._loadList('animales', () => API.getAnimales()),
      // Best-effort: tesorería puede leer animales pero no familias (403); el
      // listado debe salir igual, solo sin el nombre de la familia de acogida.
      this._loadListBestEffort('familias', () => API.getFamilias()),
      // Best-effort: si el backend aun no tiene el endpoint `grupos` (404) no
      // debe romper el listado; los bloques salen igual, solo falta la foto/notas.
      this._loadListBestEffort('grupos', () => API.getGrupos())
    ]);
    this._repairGrupos();
    const filter = this._currentAnimalFilter;
    let especie = this._currentEspecieFilter;
    const prioridad = this._currentPrioridadFilter;
    const procedencia = this._currentProcedenciaFilter;
    // Filtro de especie dinamico: Perro/Gato primero y luego cualquier otra
    // especie que haya en el inventario (conejo, pajaro, tortuga...).
    const conocidas = this._especiesDomesticas();
    const presentes = Array.from(new Set((this.animales || []).map(a => a.especie).filter(Boolean)));
    const rank = s => { const i = conocidas.indexOf(s); return i === -1 ? 999 : i; };
    const listaEsp = presentes.slice().sort((a, b) => rank(a) - rank(b) || String(a).localeCompare(String(b), 'es'));
    const nEsp = sp => this.animales.filter(a => a.especie === sp).length;
    const nAyto = this.animales.filter(a => this._esAyuntamiento(a)).length;
    if (especie !== 'all' && listaEsp.indexOf(especie) === -1) especie = 'all';
    // «En acogida» incluye el estado y los casos activos (disponible + acogida),
    // igual que el contador del dashboard que enlaza a este filtro.
    const enAcogidaIds = new Set(this._animalesEnAcogida().map(a => String(a.id)));
    let filtered = filter==='all'
      ? this.animales
      : (filter==='en_acogida' ? this.animales.filter(a=>enAcogidaIds.has(String(a.id))) : this.animales.filter(a=>a.estado===filter));
    if (especie!=='all') filtered = filtered.filter(a=>(a.especie||'')===especie);
    if (prioridad==='solo') filtered = filtered.filter(a=>this._esPrioritario(a));
    if (procedencia === 'ayuntamiento') filtered = filtered.filter(a => this._esAyuntamiento(a));
    else if (procedencia === 'propios') filtered = filtered.filter(a => !this._esAyuntamiento(a));
    const qAnimal = String(this._currentAnimalSearch || '').toLowerCase().trim();
    if (qAnimal) filtered = filtered.filter(a => [a.nombre, a.raza, a.especie, a.microchip, a.grupo].join(' ').toLowerCase().includes(qAnimal));
    const counts = {all:this.animales.length, disponible:this.animales.filter(a=>a.estado==='disponible').length, en_acogida:enAcogidaIds.size, en_adopcion:this.animales.filter(a=>a.estado==='en_adopcion').length, adoptado:this.animales.filter(a=>a.estado==='adoptado').length, fallecido:this.animales.filter(a=>a.estado==='fallecido').length};
    const nUrgentes=this.animales.filter(a=>this._esPrioritario(a)).length;
    // Los urgentes se adelantan dentro de cada bloque (no muta el original).
    filtered = this._ordenaUrgentes(filtered);
    const { bloques, sueltos } = this._bloquesDeGrupo(filtered);
    const tarjeta = (a, enBloque) => `
          <div class="animal-card" role="button" tabindex="0" data-action="viewAnimal" data-arg0="${a.id}">
            ${this._fotoSrc(a) ? `<div class="animal-card-img"><img loading="lazy" src="${this._esc(this._fotoSrc(a, 'w200'))}" alt="${this._esc(a.nombre)}" style="width:100%;height:100%;object-fit:cover"></div>` : `<div class="animal-card-img" style="display:flex;align-items:center;justify-content:center;background:${a.especie==='Perro'?'var(--primary-lighter)':'var(--info-light)'};color:${a.especie==='Perro'?'var(--primary-hover)':'var(--info)'}">${a.especie==='Perro'?Icons.dog:(a.especie==='Gato'?Icons.cat:Icons.paw)}</div>`}
            <div class="animal-card-body">
              <div class="animal-card-name">${this._esc(a.nombre)}</div>
              <div class="animal-card-breed">${this._esc(a.raza)} &middot; ${this._esc(a.edad)} &middot; ${this._esc(a.sexo)}</div>
              <div class="animal-card-pills">${this._esAyuntamiento(a)?`<span class="origen-badge" title="Procede del Ayuntamiento de Irun" aria-label="Procede del Ayuntamiento de Irun">Ayuntamiento de Irun</span>`:''}${this._esPrioritario(a)?`<span class="urgente-badge" title="Necesita acogida o adopcion urgente" aria-label="Necesita acogida o adopcion urgente">Urgente</span>`:''}<span class="animal-card-status ${a.estado}">${this._animalEstadoLabel(a.estado)}</span></div>
              ${(!enBloque && a.grupo && a.grupo_id)?`<div class="animal-group-badge" role="button" tabindex="0" style="cursor:pointer" data-action="viewGrupo" data-arg0="${a.grupo_id}" data-stop-propagation="1" title="Ver grupo">${Icons.users} ${this._esc(a.grupo)} · ${this._grupoSize(a.grupo_id)}</div>`:''}
            </div>
          </div>`;
    const bloquesHtml = bloques.map(b => `
        <section class="animal-group-block">
          <div class="animal-group-head">
            ${this._grupoCollage(b.gid)}
            <div class="animal-group-info"><b>${this._esc(b.nombre)}</b><small>${this._esc(this._grupoResumen(b.gid))}</small></div>
            <button type="button" class="btn btn-outline-green btn-sm" data-action="viewGrupo" data-arg0="${b.gid}">${Icons.eye} Ver grupo</button>
          </div>
          <div class="animal-group-body"><div class="animal-grid">${b.items.map(a => tarjeta(a, true)).join('')}</div></div>
        </section>`).join('');
    const sueltosHtml = sueltos.length ? `<div class="animal-grid">${sueltos.map(a => tarjeta(a, false)).join('')}</div>` : '';
    const vacio = filtered.length ? '' : (this.animales.length
      ? `<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">${Icons.dog}</div><h3>Sin animales para este filtro</h3><p>${prioridad==='solo' ? 'Ningún animal de este filtro es urgente.' : 'Prueba otro estado, especie o procedencia.'}</p></div>`
      : `<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">${Icons.dog}</div><h3>Aun no hay animales</h3><p>Registra el primer animal o usa el alta de camada.</p></div>`);
    el.innerHTML = `
      <div class="page-list-container">
        ${this._screenHead({
          eyebrow: 'Gestión de animales',
          title: 'Animales',
          sub: 'Fichas, estados, grupos y acogidas. Los urgentes se muestran primero.',
          pills: [
            this._screenPill(this.animales.length, 'en total'),
            this._screenPill(counts.disponible, 'disponibles', counts.disponible ? 'live' : ''),
            this._screenPill(nUrgentes, 'urgentes', nUrgentes ? 'warn' : ''),
            this._screenPill(counts.en_acogida, 'en acogida')
          ]
        })}
        <div class="list-header screen-list-head"><span class="response-count" aria-live="polite" aria-atomic="true">${filtered.length} animales</span><div class="list-header-actions"><button type="button" class="btn-icon" title="Exportar a CSV" aria-label="Exportar animales a CSV" data-action="exportAnimalesCsv">${Icons.download}</button><button type="button" class="btn btn-outline-green btn-sm" aria-label="Alta de camada" title="Alta de camada" data-action="showCamadaForm">${Icons.plus}<span class="btn-text">Alta de camada</span></button><button type="button" class="btn btn-primary btn-sm" data-action="showAnimalForm">${Icons.plus} Nuevo</button></div></div>
        <div class="filters-bar screen-toolbar"><div class="search-box"><span class="search-icon" aria-hidden="true"></span><input type="text" aria-label="Buscar animal por nombre, raza, especie o microchip" placeholder="Buscar por nombre, raza, especie o microchip..." value="${this._esc(this._currentAnimalSearch||'')}" data-input="onAnimalesSearchInput"></div><div class="filter-row">
          <select aria-label="Filtrar animales por estado" data-change="onAnimalEstadoFilterChange" data-cpass="el">
            <option value="all" ${filter==='all'?'selected':''}>Estado: Todos (${counts.all})</option>
            <option value="disponible" ${filter==='disponible'?'selected':''}>Disponibles (${counts.disponible})</option>
            <option value="en_acogida" ${filter==='en_acogida'?'selected':''}>En acogida (${counts.en_acogida})</option>
            <option value="en_adopcion" ${filter==='en_adopcion'?'selected':''}>Reservados (${counts.en_adopcion})</option>
            <option value="adoptado" ${filter==='adoptado'?'selected':''}>Adoptados (${counts.adoptado})</option>
            <option value="fallecido" ${filter==='fallecido'?'selected':''}>Fallecidos (${counts.fallecido})</option>
          </select>
          <select data-change="onAnimalEspecieFilterChange" data-cpass="el" aria-label="Filtrar por especie">
            <option value="all" ${especie==='all'?'selected':''}>Especie: Todas (${this.animales.length})</option>
            ${listaEsp.map(sp=>`<option value="${this._esc(sp)}" ${especie===sp?'selected':''}>${this._esc(sp)} (${nEsp(sp)})</option>`).join('')}
          </select>
          <select data-change="onAnimalProcedenciaFilterChange" data-cpass="el" aria-label="Filtrar por procedencia">
            <option value="all" ${procedencia==='all'?'selected':''}>Procedencia: Todas (${this.animales.length})</option>
            <option value="ayuntamiento" ${procedencia==='ayuntamiento'?'selected':''}>Ayuntamiento de Irun (${nAyto})</option>
            <option value="propios" ${procedencia==='propios'?'selected':''}>Propios (${this.animales.length - nAyto})</option>
          </select>
          <select data-change="onAnimalPrioridadFilterChange" data-cpass="el" aria-label="Filtrar por prioridad">
            <option value="all" ${prioridad==='all'?'selected':''}>Prioridad: Todas</option>
            <option value="solo" ${prioridad==='solo'?'selected':''}>Solo urgentes (${nUrgentes})</option>
          </select>
          ${prioridad==='solo'?`<button type="button" class="btn btn-outline-green btn-sm" data-action="resetPrioridadFilter">Ver todas</button>`:''}
        </div></div>
        <div id="animales-form-container"></div>
        ${bloquesHtml}
        ${sueltosHtml}
        ${vacio}
      </div>
      <div class="page-detail-container"></div>`;
    this._animaListado(el.querySelector('.page-list-container'));
  },

  // Helper de debounce para filtros de texto (evita re-render en cada tecla)
  _debounceFilter(input, fn, delay = 300) {
    if (!input) return;
    clearTimeout(input._debounceTimer);
    input._debounceTimer = setTimeout(() => { if (typeof fn === 'function') fn(); }, delay);
  },

  filterAnimales(input) {
    const q = String(input?.value || '').toLowerCase().trim();
    this._currentAnimalSearch = q;
    const page = document.getElementById('page-animales');
    const cont = page?.querySelector('.page-list-container');
    if (!cont) return;
    let visibles = 0;
    cont.querySelectorAll('.animal-card').forEach(card => {
      const ok = !q || (card.textContent || '').toLowerCase().includes(q);
      card.style.display = ok ? '' : 'none';
      if (ok) visibles++;
    });
    cont.querySelectorAll('.animal-group-block').forEach(b => {
      const any = [...b.querySelectorAll('.animal-card')].some(c => c.style.display !== 'none');
      b.style.display = any ? '' : 'none';
    });
    const count = cont.querySelector('.response-count');
    if (count) count.textContent = visibles + (visibles === 1 ? ' animal' : ' animales');
    let empty = cont.querySelector('.animal-search-empty');
    if (!q) { if (empty) empty.remove(); return; }
    if (!visibles) {
      if (!empty) { empty = document.createElement('div'); empty.className = 'animal-search-empty'; cont.appendChild(empty); }
      empty.innerHTML = `<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">${Icons.dog}</div><h3>Sin resultados</h3><p>Ningun animal coincide con la busqueda.</p></div>`;
    } else if (empty) empty.remove();
  },

  _grupoSize(gid) { return (this.animales||[]).filter(x=>x.grupo_id===gid).length; },

  // Nombre de grupo normalizado: mayusculas, acentos y espacios dobles no deben
  // partir en dos lo que el usuario escribe como un mismo grupo.
  _normGrupo(s) {
    return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  },

  _newGrupoId() {
    return 'gpo_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  },

  // Un mismo nombre de grupo => un mismo grupo_id (opción A).
  // keepId = id del animal que se está guardando (si su nombre no cambió, se
  // conserva su id para no reescribir la hoja en cada guardado).
  _resolveGrupoId(nombre, keepId) {
    const n = this._normGrupo(nombre);
    if (!n) return '';
    const self = keepId ? (this.animales || []).find(a => a.id === keepId) : null;
    if (self && this._normGrupo(self.grupo) === n && self.grupo_id) return self.grupo_id;
    const ref = (this.animales || []).find(a => a.id !== keepId && this._normGrupo(a.grupo) === n && a.grupo_id);
    return ref ? ref.grupo_id : this._newGrupoId();
  },

  // Reparación de grupos ya partidos: animales con el mismo nombre de grupo pero
  // distinto grupo_id pasan a compartir el id más frecuente. Idempotente.
  async _repairGrupos() {
    if (this._gruposFixTried || !this.animales || !this.animales.length) return 0;
    this._gruposFixTried = true;
    const byName = {};
    this.animales.forEach(a => {
      const n = this._normGrupo(a.grupo);
      if (!n) return;
      (byName[n] = byName[n] || []).push(a);
    });
    const changed = [];
    Object.keys(byName).forEach(n => {
      const arr = byName[n];
      const counts = {};
      arr.forEach(a => { if (a.grupo_id) counts[a.grupo_id] = (counts[a.grupo_id] || 0) + 1; });
      let canon = '';
      let max = 0;
      Object.keys(counts).forEach(gid => { if (counts[gid] > max) { max = counts[gid]; canon = gid; } });
      if (!canon) canon = this._newGrupoId();
      arr.forEach(a => { if (a.grupo_id !== canon) { a.grupo_id = canon; changed.push(a); } });
    });
    if (!changed.length) return 0;
    await Promise.all(changed.map(a => API.updateAnimal(a.id, { grupo_id: a.grupo_id })
      .catch(err => { console.warn('Reparacion de grupo pendiente:', a.id, err); })));
    this._cacheSet('animales', this.animales);
    this.showSnackbar(changed.length + ' animal(es) unidos a su grupo por nombre', 'success');
    if (location.hash.replace('#', '') === 'animales') this.renderAnimales(document.getElementById('page-animales'));
    return changed.length;
  },

  // Export de diagnostico: una fila por animal con las columnas de grupo, para
  // ver en Excel que nombres estan repetidos con ids distintos.
  exportAnimalesCsv() {
    const list = this.animales || [];
    const cols = ['id', 'nombre', 'especie', 'raza', 'edad', 'sexo', 'estado', 'peso', 'microchip', 'grupo', 'grupo_id', 'grupo_obligatorio', 'apadrinable', 'fecha_ingreso'];
    const esc = v => {
      const s = (v === undefined || v === null) ? '' : String(v);
      return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const rows = [cols.join(';')];
    list.forEach(a => rows.push(cols.map(c => esc(a[c])).join(';')));
    const blob = new Blob(['\uFEFF' + rows.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'animales_' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    this.showSnackbar('CSV descargado (' + list.length + ' animales)', 'success');
  },

  // ==================== GRUPOS DE ANIMALES ====================

  _grupoInfo(gid) { return (this.grupos || []).find(g => String(g.id) === String(gid)) || null; },

  _grupoMiembros(gid) { return (this.animales || []).filter(a => a.grupo_id === gid); },

  // Grupos existentes para el selector del formulario: los de la entidad `grupos`
  // (nombre canónico) + los que ya tienen al menos un animal, unidos por nombre
  // normalizado. Elige el nombre más corto como etiqueta y cuenta los miembros.
  _listaGrupos() {
    const mapa = {};
    const ensure = (nombre, gid) => {
      const n = this._normGrupo(nombre);
      if (!n) return null;
      if (!mapa[n]) mapa[n] = { nombre: String(nombre).trim(), gid: gid ? String(gid) : '', n: 0, norm: n };
      else if (String(nombre).trim().length < mapa[n].nombre.length) mapa[n].nombre = String(nombre).trim();
      if (!mapa[n].gid && gid) mapa[n].gid = String(gid);
      return mapa[n];
    };
    // La entidad `grupos` da el nombre canónico (sin contar miembros).
    (this.grupos || []).forEach(g => ensure(g.nombre, g.id));
    // Cada animal cuenta una sola vez, aun si su nombre viene de la entidad.
    (this.animales || []).forEach(a => {
      const r = ensure(a.grupo || ((this._grupoInfo(a.grupo_id) || {}).nombre) || '', a.grupo_id);
      if (r) r.n++;
    });
    return Object.keys(mapa).map(k => mapa[k]).sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
  },

  // Selector "Grupo / Camada": al elegir "Crear grupo nuevo" se despliega el input;
  // con un grupo existente se oculta y se precargan sus datos (solo en alta).
  _onChangeGrupo(valor, isEdit) {
    const nuevo = document.getElementById('an-grupo-nuevo');
    const esNuevo = valor === '__nuevo__';
    if (nuevo) {
      nuevo.style.display = esNuevo ? '' : 'none';
      if (esNuevo) nuevo.focus(); else nuevo.value = '';
    }
    if (!esNuevo) this._prefillGrupo(valor, isEdit);
  },

  // Al salir del input "grupo nuevo": si el nombre ya existe, se selecciona esa
  // opción en vez de dar de alta un grupo partido.
  _onChangeGrupoNuevo(isEdit) {
    const el = document.getElementById('an-grupo-nuevo');
    const sel = document.getElementById('an-grupo');
    if (!el || !sel) return;
    const n = this._normGrupo(el.value);
    if (!n) return;
    let hit = null;
    for (let i = 0; i < sel.options.length; i++) {
      const o = sel.options[i];
      if (o.value && o.value !== '__nuevo__' && this._normGrupo(o.value) === n) { hit = o; break; }
    }
    if (hit) {
      sel.value = hit.value;
      this._onChangeGrupo(sel.value, isEdit);
      this.showSnackbar('Ese grupo ya existe: seleccionado', 'success');
      return;
    }
    this._prefillGrupo(el.value, isEdit);
  },

  _grupoFoto(gid) {
    const g = this._grupoInfo(gid);
    return g ? this._fotoSrc(g) : '';
  },

  // Retrato del grupo: la foto propia si existe, si no un collage 2x2 de miembros.
  _grupoCollage(gid) {
    const foto = this._grupoFoto(gid);
    if (foto) return `<img class="animal-collage-foto" loading="lazy" src="${this._esc(foto)}" alt="">`;
    const celdas = this._grupoMiembros(gid).slice(0, 4).map(a => {
      const src = this._fotoSrc(a, 'w80');
      return src
        ? `<img loading="lazy" src="${this._esc(src)}" alt="">`
        : `<span class="collage-ph${a.especie === 'Perro' ? ' perro' : ''}">${a.especie === 'Perro' ? Icons.dog : (a.especie === 'Gato' ? Icons.cat : Icons.paw)}</span>`;
    });
    while (celdas.length < 4) celdas.push('<span class="collage-ph empty"></span>');
    return `<span class="animal-collage">${celdas.join('')}</span>`;
  },

  _grupoResumen(gid) {
    const ms = this._grupoMiembros(gid);
    const disp = ms.filter(m => m.estado === 'disponible').length;
    const esp = [...new Set(ms.map(m => m.especie).filter(Boolean))];
    let s = ms.length + (ms.length === 1 ? ' animal' : ' animales') + ' · ' + disp + ' disponible' + (disp === 1 ? '' : 's');
    if (esp.length) s += ' · ' + esp.join(' / ');
    return s;
  },

  // La lista visible se parte en bloques de grupo (2+ miembros visibles) y el resto.
  _bloquesDeGrupo(list) {
    const visibles = {};
    list.forEach(a => { if (a.grupo_id && a.grupo) (visibles[a.grupo_id] = visibles[a.grupo_id] || []).push(a); });
    const bloques = [];
    const enBloque = new Set();
    Object.keys(visibles).forEach(gid => {
      const items = visibles[gid];
      if (items.length < 2) return;
      bloques.push({ gid, nombre: items[0].grupo, items });
      items.forEach(a => enBloque.add(a.id));
    });
    return { bloques, sueltos: list.filter(a => !enBloque.has(a.id)) };
  },

  _prefillGrupo(valor, isEdit) {
    if (isEdit) return;
    const n = this._normGrupo(valor);
    if (!n) return;
    const ref = (this.animales || []).find(a => this._normGrupo(a.grupo) === n);
    if (!ref) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
    set('an-raza', ref.raza);
    set('an-edad', ref.edad);
    set('an-sexo', ref.sexo);
    const esp = document.getElementById('an-especie');
    if (esp && ref.especie) {
      const opts = Array.prototype.map.call(esp.options, o => o.value);
      if (opts.indexOf(ref.especie) !== -1) { esp.value = ref.especie; }
      else { esp.value = '__otro__'; set('an-especie-otra', ref.especie); }
      this._toggleEspecieOtra(esp.value);
    }
    this.showSnackbar('Datos del grupo "' + ref.grupo + '" aplicados al formulario', 'success');
  },

  async separarDelGrupo(id) {
    const busyKey = 'sep-grupo:' + id;
    if (!this._busyStart(busyKey)) return;
    try {
    const a = this._byId(this.animales, id);
    if (!a || !a.grupo_id) return;
    const gid = a.grupo_id;
    if (!(await this._confirm('Quitar a ' + a.nombre + ' de "' + a.grupo + '"? Cada animal queda con su propia ficha.', 'Separar del grupo'))) return;
    try {
      await API.updateAnimal(id, { grupo_id: '', grupo: '' });
    } catch (err) { this._snackErr(err, 'No se pudo separar: ' + this._errMsg(err)); return; }
    a.grupo_id = '';
    a.grupo = '';
    this._cacheSet('animales', this.animales);
    if (!this._grupoMiembros(gid).length) {
      const g = this._grupoInfo(gid);
      if (g) {
        try { await API.deleteGrupo(gid); } catch (err) { console.warn('Grupo huerfano sin limpiar:', err); }
        this.grupos = (this.grupos || []).filter(x => String(x.id) !== String(gid));
        this._cacheSet('grupos', this.grupos);
      }
    }
    this.showSnackbar(a.nombre + ' separado del grupo', 'success');
    await this._repintarAnimales();
    this.viewAnimal(id);
  
    } finally {
      this._busyEnd(busyKey);
    }
  },

  viewGrupo(gid) {
    const ms = this._grupoMiembros(gid);
    if (!ms.length) { this.showSnackbar('Grupo no encontrado', 'warning'); return; }
    const g = this._grupoInfo(gid);
    const nombre = (g && g.nombre) || ms[0].grupo || gid;
    const cabecera = this._grupoCollage(gid);
    const filas = ms.map(x => `
      <div class="grupo-miembro" role="button" tabindex="0" data-action="openAnimalFichaFromInfo" data-arg0="${x.id}" style="cursor:pointer">
        <span class="grupo-miembro-foto">${this._fotoSrc(x) ? `<img loading="lazy" src="${this._esc(this._fotoSrc(x, 'w80'))}" alt="">` : (x.especie === 'Perro' ? Icons.dog : (x.especie === 'Gato' ? Icons.cat : Icons.paw))}</span>
        <span class="grupo-miembro-nombre"><b>${this._esc(x.nombre)}</b><small>${this._esc(x.raza || '')}${x.edad ? ' · ' + this._esc(x.edad) : ''} · ${this._esc(x.sexo || '')}</small></span>
        <span class="animal-card-status ${x.estado}">${this._animalEstadoLabel(x.estado)}</span>
      </div>`).join('');
    this.showInfoModal('Grupo · ' + nombre, `
      <div class="grupo-hero">
        ${cabecera}
        <div class="grupo-hero-txt"><h4>${this._esc(nombre)}</h4><p>${this._esc(this._grupoResumen(gid))}</p></div>
      </div>
      <div style="display:flex;gap:8px;margin:14px 0 18px;flex-wrap:wrap">
        <button type="button" class="btn btn-primary btn-sm" data-action="showGrupoFormFromInfo" data-arg0="${gid}">${Icons.pencil} Editar grupo</button>
        <button type="button" class="btn btn-outline-green btn-sm" data-action="showAnimalFormInGroup" data-arg0="${gid}" data-close-info="1">${Icons.plus} Anadir animal</button>
      </div>
      ${g && g.descripcion ? `<div class="detail-section"><div class="detail-section-title">${Icons.info} Descripcion</div><p style="font-size:.9rem;color:var(--gray-700);line-height:1.5">${this._esc(g.descripcion)}</p></div>` : ''}
      ${g && g.notas ? `<div class="detail-section"><div class="detail-section-title">${Icons.pencil} Notas</div><p style="font-size:.9rem;color:var(--gray-700);line-height:1.5;white-space:pre-wrap">${this._esc(g.notas)}</p></div>` : ''}
      <div class="detail-section"><div class="detail-section-title">${Icons.users} Miembros (${ms.length})</div>${filas}</div>`);
  },

  showAnimalFormInGroup(gid) {
    const ms = this._grupoMiembros(gid);
    this.showAnimalForm(null);
    const inp = document.getElementById('an-grupo');
    if (!inp) return;
    const nombre = (ms.length && ms[0].grupo) || ((this._grupoInfo(gid) || {}).nombre) || '';
    const n = this._normGrupo(nombre);
    if (n) {
      for (let i = 0; i < inp.options.length; i++) {
        const o = inp.options[i];
        if (o.value && o.value !== '__nuevo__' && this._normGrupo(o.value) === n) { inp.value = o.value; break; }
      }
    }
    this._prefillGrupo(inp.value, false);
  },

  showGrupoForm(gid) {
    const ms = this._grupoMiembros(gid);
    if (!ms.length) return;
    const g = this._grupoInfo(gid) || {};
    const nombre = g.nombre || ms[0].grupo || '';
    const fotoActual = this._grupoFoto(gid) || '';
    this.showFormModal('Editar grupo', `<form data-submit="saveGrupo" data-sarg0="${gid}">
      <div class="form-row"><div class="form-group"><label for="gr-nombre">Nombre del grupo *</label><input type="text" id="gr-nombre" value="${this._esc(nombre)}" required><p style="font-size:var(--text-xs);color:var(--gray-500)">Cambiarlo renombra los ${ms.length} animales del grupo.</p></div><div class="form-group"><label for="gr-foto">Foto del grupo (opcional)</label><input type="file" id="gr-foto" accept="image/*" data-change="_previewFoto" data-cpass="el" data-carg0="gr-foto-preview"><div id="gr-foto-preview">${fotoActual ? `<img src="${this._esc(fotoActual)}" style="max-width:140px;max-height:140px;border-radius:8px;border:2px solid var(--primary)">` : ''}</div></div></div>
      <div class="form-group"><label for="gr-descripcion">Descripcion</label><textarea id="gr-descripcion" rows="2" placeholder="De donde viene la camada, caracteristicas...">${this._esc(g.descripcion || '')}</textarea></div>
      <div class="form-group"><label for="gr-notas">Notas</label><textarea id="gr-notas" rows="3" placeholder="Seguimiento, tratamientos, acuerdos...">${this._esc(g.notas || '')}</textarea></div>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar</button></div>
    </form>`);
  },

  // Al renombrar un grupo puede chocar con otro ya existente: en ese caso todos
  // los miembros convergen en el id del grupo que ya tenia ese nombre.
  _grupoDestino(gid, nombre) {
    const n = this._normGrupo(nombre);
    const choque = (this.animales || []).find(x => x.grupo_id && x.grupo_id !== gid && this._normGrupo(x.grupo) === n);
    return { destino: choque ? choque.grupo_id : gid, choque: !!choque };
  },

  async saveGrupo(e, gid) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const ms = this._grupoMiembros(gid);
    const nombre = (document.getElementById('gr-nombre').value || '').trim();
    if (!nombre) { this.showSnackbar('Pon un nombre para el grupo', 'warning'); finGuardar(); return; }
    const nNombre = this._normGrupo(nombre);
    const { destino, choque } = this._grupoDestino(gid, nombre);
    const payload = {
      id: destino,
      nombre,
      descripcion: (document.getElementById('gr-descripcion').value || '').trim(),
      notas: (document.getElementById('gr-notas').value || '').trim()
    };
    const inputFoto = document.getElementById('gr-foto');
    if (inputFoto && inputFoto.files && inputFoto.files[0]) {
      try {
        const b64 = await new Promise(resolve => {
          const r = new FileReader();
          r.onload = async ev => resolve(await this._downscaleImage(ev.target.result, 800, 600, 0.78));
          r.onerror = () => resolve(null);
          r.readAsDataURL(inputFoto.files[0]);
        });
        if (b64) {
          const up = await API.uploadFotoAnimal(b64.split(',')[1], 'grupo_' + destino + '_' + Date.now() + '.jpg', 'image/jpeg');
          if (up.data && up.data.fileId) {
            payload.foto_drive_id = up.data.fileId;
            payload.foto_url = up.data.webViewLink || up.data.webContentLink || '';
            payload.foto = 'https://drive.google.com/thumbnail?id=' + up.data.fileId + '&sz=w800';
          }
        }
      } catch (err) { this._snackErr(err, 'Foto del grupo no subida: ' + this._errMsg(err)); }
    }
    // La ficha del grupo (foto/descripcion/notas) es auxiliar: si falla se
    // avisa, pero no se bloquea renombrar a los miembros (es lo importante).
    let aviso = '';
    const prev = this._grupoInfo(destino);
    let guardado = false;
    if (prev) {
      try {
        const r = await API.updateGrupo(destino, payload);
        Object.assign(prev, (r && r.data) || payload);
        guardado = true;
      } catch (err) { console.warn('updateGrupo, se reintenta como alta:', err); }
    }
    if (!guardado) {
      // POST `grupos` hace upsert por id en el backend: sirve para crear y
      // tambien para resucitar una fila que hubiera desaparecido de la hoja.
      if (!prev) payload.fecha_creacion = payload.fecha_creacion || new Date().toISOString().slice(0, 10);
      try {
        const r = await API.createGrupo(payload);
        if (prev) Object.assign(prev, (r && r.data) || payload);
        else { this.grupos = this.grupos || []; this.grupos.push((r && r.data) || payload); }
      } catch (err) {
        aviso = (err && err.message) || 'No se pudo guardar la ficha del grupo';
      }
    }
    if (choque || (ms.length && nNombre !== this._normGrupo(ms[0].grupo))) {
      try {
        await Promise.all(ms.map(x => API.updateAnimal(x.id, { grupo: nombre, grupo_id: destino }).then(() => { x.grupo = nombre; x.grupo_id = destino; })));
        this._cacheSet('animales', this.animales);
      } catch (err) { finGuardar(); this._snackErr(err, 'Nombre no aplicado a los animales: ' + this._errMsg(err)); return; }
    }
    if (choque) {
      try { await API.deleteGrupo(gid); } catch (err) { console.warn('Grupo absorbido sin limpiar:', err); }
      this.grupos = (this.grupos || []).filter(x => String(x.id) !== String(gid));
      aviso = (aviso ? aviso + ' · ' : '') + 'Ya existia otro grupo con ese nombre: se han unificado en uno solo.';
    }
    this._cacheSet('grupos', this.grupos || []);
    finGuardar();
    this.closeFormModal();
    this.showSnackbar(aviso ? ('Grupo con avisos: ' + aviso) : 'Grupo actualizado', aviso ? 'warning' : 'success');
    await this._repintarAnimales();
  },

  _repintarAnimales() {
    const el = document.getElementById('page-animales');
    return el ? this.renderAnimales(el) : Promise.resolve();
  },


  // Thumbnail de un fichero de Drive a partir de su id.
  _driveThumb(id, sz) {
    const limpio = String(id || '').trim();
    return limpio ? 'https://drive.google.com/thumbnail?id=' + limpio + '&sz=' + (sz || 'w800') : '';
  },

  // URL servible en <img>: un fichero de Drive (enlace del visor `file/d/...`,
  // `uc?id=`, `open?id=`, un thumbnail ya guardado o un fileId suelto) pasa a
  // thumbnail del tamaño pedido; lo que no es de Drive (rutas, URLs externas,
  // enlaces de carpeta) se devuelve tal cual. Es el único normalizador: lo usan
  // la foto principal y la galería, al guardar y al pintar.
  _mediaDriveSrc(valor, sz) {
    const size = sz || 'w800';
    const raw = String(valor || '').trim();
    if (!raw) return '';
    if (/^[A-Za-z0-9_-]{20,}$/.test(raw)) return this._driveThumb(raw, size);
    if (!/^https?:\/\/(?:drive|docs)\.google\.com\//i.test(raw)) return raw;
    const m = raw.match(/[?&]id=([A-Za-z0-9_-]+)/) || raw.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
    if (m) return this._driveThumb(m[1], size);
    return raw;
  },

  // Fila de la hoja "Documentos" para un archivo de galería. `url` guarda
  // siempre algo que se pinta en el carrusel: thumbnail para fotos (w1600) y
  // vista del fichero para vídeos (el enlace del visor no vale para <img>).
  _galeriaDocRow(a, file, up, tipo) {
    const datos = up || {};
    return {
      id: 'doc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      animal_id: a.id,
      animal: a.nombre || '',
      nombre: (file && file.name) || datos.nombre || '',
      tipo: 'galeria-' + tipo,
      file_id: datos.fileId,
      url: tipo === 'video'
        ? (datos.webViewLink || datos.webContentLink || '')
        : this._driveThumb(datos.fileId, 'w1600'),
      fecha: new Date().toISOString().slice(0, 10)
    };
  },

  // Foto principal normalizada para <img>. `portada_url` es la portada que se
  // sube a Drive desde el gestor/importador; hasta ahora se ignoraba aquí y los
  // animales que solo la tenían (sin `foto`) salían con el icono de especie.
  _fotoSrc(a, sz) {
    if (!a) return '';
    const size = sz || 'w800';
    if (a.foto_drive_id) return this._driveThumb(a.foto_drive_id, size);
    return this._mediaDriveSrc(a.foto || a.foto_url || a.portada_url || '', size);
  },

  // Placeholder gris con silueta de pata para imagenes rotas o sin foto.
  _fotoPlaceholder() {
    return "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200' viewBox='0 0 200 200'%3E%3Crect width='200' height='200' fill='%23f4f5f7'/%3E%3Ccircle cx='100' cy='80' r='28' fill='%23d1d5db'/%3E%3Cellipse cx='100' cy='140' rx='42' ry='32' fill='%23d1d5db'/%3E%3Ccircle cx='72' cy='52' r='11' fill='%23d1d5db'/%3E%3Ccircle cx='128' cy='52' r='11' fill='%23d1d5db'/%3E%3Ccircle cx='58' cy='78' r='11' fill='%23d1d5db'/%3E%3Ccircle cx='142' cy='78' r='11' fill='%23d1d5db'/%3E%3C/svg%3E";
  },

  // Avatar de la ficha de animal. Con foto es un boton que abre el modal a
  // tamaño completo (verFotoAnimal); sin foto, el icono de especie.
  _fotoHero(a) {
    const src = a ? this._fotoSrc(a) : '';
    const altFoto = a && (a.portada_alt || a.nombre);
    if (!src) {
      const perro = a && a.especie === 'Perro';
      const gato = a && a.especie === 'Gato';
      return `<div style="width:72px;height:72px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${perro ? 'var(--primary-lighter)' : 'var(--info-light)'};color:${perro ? 'var(--primary-hover)' : 'var(--info)'};flex-shrink:0">${gato ? Icons.cat : (perro ? Icons.dog : Icons.paw)}</div>`;
    }
    const nombre = (a && a.nombre) || '';
    return `<button type="button" class="foto-hero" title="Ver foto completa" aria-label="Ver foto de ${this._esc(nombre)}" data-action="verFotoAnimal" data-arg0="${this._esc(a.id)}" style="position:relative"><img src="${this._esc(src)}" alt="${this._esc(altFoto)}"><span class="foto-principal-badge">Principal</span></button>`;
  },

  // Especies domesticas del selector de la ficha de animal. "Otro..." sigue
  // disponible para cualquier otra; adopcion/acogida de todas ellas se tramita
  // con las encuestas de perros, gatos y acogida (no hay formulario propio).
  _especiesDomesticas() {
    return ['Perro', 'Gato', 'Conejo', 'Hámster', 'Pájaro', 'Tortuga', 'Hurón', 'Cobaya', 'Erizo', 'Pez'];
  },

  _mediaLineas(valor, tipo) {
    let arr = valor;
    if (typeof arr === 'string') {
      try { arr = JSON.parse(arr); } catch (e) { arr = []; }
    }
    if (!Array.isArray(arr)) return '';
    return arr.map(x => {
      if (!x) return '';
      if (tipo === 'video') return [x.title || x.titulo || '', x.url || ''].filter(Boolean).join('|');
      if (tipo === 'doc') return [x.name || x.nombre || '', x.url || ''].filter(Boolean).join('|');
      if (typeof x === 'string') return x;
      return [x.src || x.url || '', x.alt || '', x.caption || x.pie || ''].filter(Boolean).join('|');
    }).filter(Boolean).join('\n');
  },

  _parseMediaLineas(texto, tipo, previo) {
    const t = String(texto || '').trim();
    if (!t) return [];
    const lineas = t.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (tipo === 'video') {
      return lineas.map(l => {
        const [a, b] = l.split('|');
        const url = (b || a || '').trim();
        if (!url) return null;
        return { title: b ? (a || '').trim() : '', url };
      }).filter(Boolean);
    }
    if (tipo === 'doc') {
      return lineas.map(l => {
        const [a, b] = l.split('|');
        const url = (b || a || '').trim();
        if (!url) return null;
        return { name: b ? (a || '').trim() : '', url };
      }).filter(Boolean);
    }
    return lineas.map((l, idx) => {
      const [src, alt, caption] = l.split('|');
      const s = String(src || '').trim();
      if (!s) return null;
      return { src: s, alt: String(alt || '').trim(), caption: String(caption || '').trim(), order: idx };
    }).filter(Boolean);
  },

  showAnimalForm(data) {
    const isEdit = !!data;
    const especies = this._especiesDomesticas();
    const custom = data?.especie && !especies.includes(data.especie) ? data.especie : null;
    const especieOpts = especies.map(s=>`<option value="${s}" ${data?.especie===s?'selected':''}>${s}</option>`).join('') + (custom ? `<option value="${this._esc(custom)}" selected>${this._esc(custom)}</option>` : '') + (custom ? '' : `<option value="__otro__">Otro...</option>`);
    const listaGrupos = this._listaGrupos();
    const grupoVal = data?.grupo || (data?.grupo_id ? ((this._grupoInfo(data.grupo_id) || {}).nombre || '') : '') || data?.grupo_id || '';
    const normVal = this._normGrupo(grupoVal);
    const enLista = !!grupoVal && listaGrupos.some(g => g.norm === normVal);
    const grupoOpts = `<option value="">(Sin grupo)</option>`
      + listaGrupos.map(g => `<option value="${this._esc(g.nombre)}" ${enLista && g.norm === normVal ? 'selected' : ''}>${this._esc(g.nombre)}${g.n ? ` (${g.n})` : ''}</option>`).join('')
      + (grupoVal && !enLista ? `<option value="${this._esc(grupoVal)}" selected>${this._esc(grupoVal)}</option>` : '')
      + `<option value="__nuevo__">Crear grupo nuevo...</option>`;
    const tamLista = ['Pequeño', 'Mediano', 'Grande'];
    const tamActual = data?.tamano || '';
    const tamOpts = `<option value="">(Sin especificar)</option>`
      + tamLista.map(t => `<option value="${t}" ${tamActual === t ? 'selected' : ''}>${t}</option>`).join('')
      + (tamActual && !tamLista.includes(tamActual) ? `<option value="${this._esc(tamActual)}" selected>${this._esc(tamActual)}</option>` : '');
    this.showFormModal(isEdit ? 'Editar Animal' : 'Nuevo Animal', `<form data-submit="saveAnimal" data-sarg0="${isEdit?'true':'false'}" data-sarg1="${data?.id||''}">
      <div class="form-row"><div class="form-group"><label for="an-nombre">Nombre *</label><input type="text" id="an-nombre" value="${this._esc(data?.nombre||'')}" required></div><div class="form-group"><label for="an-especie">Especie *</label><select id="an-especie" required data-change="_toggleEspecieOtra" data-cpass="value">${especieOpts}</select><input type="text" id="an-especie-otra" style="display:none;margin-top:4px" placeholder="Otra especie" aria-label="Otra especie"><p style="font-size:var(--text-xs);color:var(--gray-500);margin-top:6px">Si no aparece, elige <b>Otro...</b> y escribe la especie. De momento, adopcion y acogida de <b>cualquier especie</b> se tramitan con las encuestas de perros, gatos y acogida.</p></div></div>
      <div class="form-row"><div class="form-group"><label for="an-raza">Raza *</label><input type="text" id="an-raza" value="${this._esc(data?.raza||'')}" required></div><div class="form-group"><label for="an-edad">Edad</label><input type="text" id="an-edad" value="${this._esc(data?.edad||'')}" placeholder="Ej: 2 anios"></div></div>
      <div class="form-row"><div class="form-group"><label for="an-peso">Peso</label><input type="text" id="an-peso" value="${this._esc(data?.peso||'')}" placeholder="Ej: 4.2 kg"></div><div class="form-group"><label for="an-sexo">Sexo *</label><select id="an-sexo" required><option value="Macho" ${data?.sexo==='Macho'?'selected':''}>Macho</option><option value="Hembra" ${data?.sexo==='Hembra'?'selected':''}>Hembra</option></select></div></div>
      <div class="form-row"><div class="form-group"><label for="an-capa">Capa</label><input type="text" id="an-capa" value="${this._esc(data?.capa||'')}" placeholder="Ej: atigrada"></div><div class="form-group"><label for="an-color">Color</label><input type="text" id="an-color" value="${this._esc(data?.color||'')}" placeholder="Ej: negro y blanco"></div><div class="form-group"><label for="an-tamano">Tamaño</label><select id="an-tamano">${tamOpts}</select></div></div>
      <div class="form-row"><div class="form-group"><label for="an-marcas">Marcas / señas</label><input type="text" id="an-marcas" value="${this._esc(data?.marcas||'')}" placeholder="Ej: mancha blanca en el pecho"><div class="form-hint">Rasgos que identifican al animal. Salen en el contrato de acogida.</div></div><div class="form-group"><label for="an-pasaporte">Pasaporte n.º</label><input type="text" id="an-pasaporte" value="${this._esc(data?.pasaporte||'')}" placeholder="N.º del pasaporte europeo"></div></div>
      <div class="form-row"><div class="form-group"><label for="an-grupo">Grupo / Camada</label><select id="an-grupo" data-change="_onChangeGrupo" data-cpass="value" data-carg0="${isEdit?'true':'false'}">${grupoOpts}</select><input type="text" id="an-grupo-nuevo" style="display:none;margin-top:6px" placeholder="Nombre del grupo nuevo" aria-label="Nombre del grupo nuevo" data-change="_onChangeGrupoNuevo" data-carg0="${isEdit?'true':'false'}"><p style="font-size:var(--text-xs);color:var(--gray-500)">${isEdit?'Al cambiar de grupo se actualiza la relacion del animal.':'Elige un grupo existente (se rellenan especie, raza, edad y sexo) o "Crear grupo nuevo".'}</p></div><div class="form-group"><label style="display:flex;align-items:center;gap:6px;padding-top:22px"><input type="checkbox" id="an-grupo-obl" ${data?.grupo_obligatorio?'checked':''}> Grupo obligatorio</label></div></div>
      <div class="form-row"><div class="form-group"><label style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="an-apadrinable" ${data?.apadrinable?'checked':''}> Acepta apadrinamiento</label></div><div class="form-group"><label style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="an-urgente" ${this._esUrgente(data)?'checked':''}> Necesita acogida/adopcion urgente</label></div></div>
      <div class="form-group"><label style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="an-contrato-ayto" ${this._contratoAyuntamiento(data)?'checked':''}> Contrato de adopción cedible al Ayuntamiento de Irun</label><div class="form-hint">Si está activo, al llegar a la fase Contrato se podrá elegir entre nuestro protocolo o cerrar el caso y ceder la contratación al Ayuntamiento.</div></div>
      <div class="form-row"><div class="form-group"><label for="an-foto">Foto principal (opcional)</label><input type="file" id="an-foto" accept="image/*" data-change="_previewFoto" data-cpass="el" data-carg0="an-foto-preview"><div id="an-foto-preview">${this._fotoSrc(data) ? `<img src="${this._esc(this._fotoSrc(data))}" style="max-width:140px;max-height:140px;border-radius:8px;border:2px solid var(--primary)">` : ''}</div><p style="font-size:var(--text-xs);color:var(--gray-500)">Opcional. Tambien puedes colocarla en <code>src/assets/animales/</code> y referenciarla por ruta en el campo Foto (URL) del carnet.</p></div><div class="form-group"><label for="an-foto-url">Foto (URL/ruta opcional)</label><input type="text" id="an-foto-url" value="${this._esc(data?.foto_url||'')}" placeholder="Ej: assets/animales/luna.jpg"></div></div>
      <div class="form-row"><div class="form-group"><label for="an-estado">Estado *</label><select id="an-estado" required><option value="disponible" ${data?.estado==='disponible'?'selected':''}>Disponible</option><option value="en_acogida" ${data?.estado==='en_acogida'?'selected':''}>En acogida</option><option value="en_adopcion" ${data?.estado==='en_adopcion'?'selected':''} ${!data?'disabled':''}>Reservado</option><option value="adoptado" ${data?.estado==='adoptado'?'selected':''}>Adoptado</option><option value="fallecido" ${data?.estado==='fallecido'?'selected':''}>Fallecido (baja)</option></select></div><div class="form-group"><label for="an-microchip">Microchip</label><input type="text" id="an-microchip" value="${this._esc(data?.microchip||'')}"></div></div>
      <div class="form-group"><label for="an-descripcion">Descripcion</label><textarea id="an-descripcion" rows="2">${this._esc(data?.descripcion||'')}</textarea></div>
      <details class="detail-collapse" style="margin-top:8px"><summary>Media interna (para publicación web)</summary>
        <div class="detail-collapse-body">
          <p class="web-nota" style="margin-top:0">Opcional. Se guarda en la ficha del animal y se usa como pre-relleno al crear su publicación web. Los documentos internos son privados y no se publican.</p>
          <div class="form-row"><div class="form-group"><label for="an-portada-url">Portada interna (URL)</label><input type="text" id="an-portada-url" value="${this._esc(data?.portada_url||'')}" placeholder="https://..."></div><div class="form-group"><label for="an-portada-alt">Texto alternativo portada</label><input type="text" id="an-portada-alt" value="${this._esc(data?.portada_alt||'')}"></div></div>
          <div class="form-group"><label for="an-galeria-int">Galería interna (url|alt|pie por línea)</label><textarea id="an-galeria-int" class="form-input" rows="3">${this._esc(this._mediaLineas(data?.galeria))}</textarea></div>
          <div class="form-group"><label for="an-videos-int">Vídeos internos (título|url por línea)</label><textarea id="an-videos-int" class="form-input" rows="2">${this._esc(this._mediaLineas(data?.videos, 'video'))}</textarea></div>
          <div class="form-group"><label for="an-docs-int">Documentos internos privados (nombre|url por línea)</label><textarea id="an-docs-int" class="form-input" rows="2">${this._esc(this._mediaLineas(data?.documentos_internos, 'doc'))}</textarea></div>
        </div>
      </details>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar</button></div>
    </form>`);
  },

  showAnimalFormById(id) {
    if (!id) { this.showAnimalForm(null); return; }
    const data = this._byId(this.animales, id);
    if (!data) { this.showSnackbar('Animal no encontrado (id ' + id + '). Recarga la lista.', 'warning'); return; }
    this.showAnimalForm(data);
  },

  _toggleEspecieOtra(val) {
    const el = document.getElementById('an-especie-otra');
    if (el) el.style.display = val === '__otro__' ? 'block' : 'none';
  },

  // Estado de cuota del socio. Al día = pago hace <=365 días.
  _cuotaEstado(s) {
    if (!s) return null;
    if (!s.ultimo_pago) return { label: 'Sin pagos', cls: '' };
    const t = new Date(String(s.ultimo_pago).replace(' ', 'T')).getTime();
    if (isNaN(t)) return { label: 'Sin datos', cls: '' };
    const dias = Math.floor((Date.now() - t) / 86400000);
    if (dias < 0) return { label: 'Al día', cls: 'aprobada' };
    return dias <= 365 ? { label: 'Al día', cls: 'aprobada' } : { label: 'Pendiente', cls: 'descartada' };
  },

  showCamadaForm() {
    this.showFormModal('Alta de camada', `<form data-submit="saveCamada">
      <div class="form-row"><div class="form-group"><label for="cm-grupo">Nombre del grupo *</label><input type="text" id="cm-grupo" required placeholder="Ej: Camada Luna Mayo 2026"></div><div class="form-group"><label for="cm-base">Nombre base *</label><input type="text" id="cm-base" required placeholder="Ej: Luna"></div></div>
      <div class="form-row"><div class="form-group"><label for="cm-cantidad">Cantidad *</label><input type="number" id="cm-cantidad" min="1" max="12" value="3" required></div><div class="form-group"><label for="cm-especie">Especie *</label><select id="cm-especie" required>${this._especiesDomesticas().map(s=>`<option value="${s}">${s}</option>`).join('')}</select></div></div>
      <div class="form-row"><div class="form-group"><label for="cm-raza">Raza</label><input type="text" id="cm-raza" placeholder="Ej: Mestizo"></div><div class="form-group"><label for="cm-edad">Edad</label><input type="text" id="cm-edad" placeholder="Ej: 2 meses"></div></div>
      <div class="form-row"><div class="form-group"><label for="cm-sexo">Sexo *</label><select id="cm-sexo"><option value="Macho">Macho</option><option value="Hembra">Hembra</option></select></div><div class="form-group"><label style="display:flex;align-items:center;gap:6px;padding-top:22px"><input type="checkbox" id="cm-obl" checked> Grupo obligatorio</label></div></div>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Crear camada</button></div>
    </form>`);
  },

  async saveCamada(e) {
    e.preventDefault();
    const grupo = document.getElementById('cm-grupo').value.trim();
    const base = document.getElementById('cm-base').value.trim();
    const cantidad = parseInt(document.getElementById('cm-cantidad').value, 10) || 1;
    const especie = document.getElementById('cm-especie').value;
    const raza = document.getElementById('cm-raza').value.trim();
    const edad = document.getElementById('cm-edad').value.trim();
    const sexo = document.getElementById('cm-sexo').value;
    const obl = document.getElementById('cm-obl').checked;
    if (!grupo || !base) { this.showSnackbar('Completa grupo y nombre base', 'warning'); return; }
    const grupo_id = this._resolveGrupoId(grupo, null);
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    try {
      for (let i = 1; i <= cantidad; i++) {
        const nombre = cantidad > 1 ? base + ' ' + this._romano(i) : base;
        const row = { id: 'ani_' + Date.now().toString(36) + i, nombre, especie, raza, edad, sexo, estado: 'disponible', grupo_id, grupo, grupo_obligatorio: obl, descripcion: 'Camada: ' + grupo, esterilizada: false, vacunas: 'Pendientes', microchip: '', fecha_ingreso: new Date().toISOString().slice(0, 10) };
        try {
          const res = await API.createAnimal(row);
          if (res && res.data) this.animales.push(res.data);
          else this.animales.push({ ...row });
        } catch (err) {
          this.animales.push({ ...row });
        }
      }
    } finally { finGuardar(); }
    this.closeFormModal();
    this.renderAnimales(document.getElementById('page-animales'));
    this.showSnackbar('Camada ' + grupo + ' creada (' + cantidad + ' animales)', 'success');
  },

  _romano(n) {
    const r = [[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
    let s = ''; let x = n;
    r.forEach(([v, l]) => { while (x >= v) { s += l; x -= v; } });
    return s;
  },

  async saveAnimal(e, isEdit, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const existing = isEdit ? this._byId(this.animales, id) : null;
    let especie = document.getElementById('an-especie').value;
    if (especie === '__otro__') especie = document.getElementById('an-especie-otra').value.trim() || especie;
    const selGrupo = document.getElementById('an-grupo');
    const nuevoGrupo = document.getElementById('an-grupo-nuevo');
    const esNuevoGrupo = !!selGrupo && selGrupo.value === '__nuevo__';
    const gv = String((esNuevoGrupo ? (nuevoGrupo ? nuevoGrupo.value : '') : (selGrupo ? selGrupo.value : '')) || '').trim();
    if (esNuevoGrupo && !gv) {
      finGuardar();
      this.showSnackbar('Escribe el nombre del grupo nuevo', 'warning');
      return;
    }
    const grupo_id = this._resolveGrupoId(gv, isEdit ? id : null);
    const data = {
      nombre: document.getElementById('an-nombre').value.trim(),
      especie,
      raza: document.getElementById('an-raza').value.trim(),
      edad: document.getElementById('an-edad').value.trim(),
      peso: document.getElementById('an-peso').value.trim(),
      capa: ((document.getElementById('an-capa') || {}).value || '').trim(),
      color: ((document.getElementById('an-color') || {}).value || '').trim(),
      tamano: (document.getElementById('an-tamano') || {}).value || '',
      marcas: ((document.getElementById('an-marcas') || {}).value || '').trim(),
      pasaporte: ((document.getElementById('an-pasaporte') || {}).value || '').trim(),
      sexo: document.getElementById('an-sexo').value,
      estado: document.getElementById('an-estado').value,
      microchip: document.getElementById('an-microchip').value.trim(),
      descripcion: document.getElementById('an-descripcion').value.trim(),
      grupo_id: grupo_id,
      grupo: gv ? gv : '',
      grupo_obligatorio: document.getElementById('an-grupo-obl').checked,
      apadrinable: document.getElementById('an-apadrinable').checked,
      urgente: document.getElementById('an-urgente').checked,
      contrato_ayuntamiento: document.getElementById('an-contrato-ayto').checked,
      esterilizada: existing?.esterilizada || false,
      vacunas: existing?.vacunas || 'Pendientes',
      fecha_ingreso: existing?.fecha_ingreso || new Date().toISOString().slice(0,10),
      foto_drive_id: existing?.foto_drive_id || '',
      foto_url: existing?.foto_url || '',
      foto: existing?.foto || '',
      portada_url: (document.getElementById('an-portada-url') ? document.getElementById('an-portada-url').value.trim() : '') || existing?.portada_url || '',
      portada_alt: (document.getElementById('an-portada-alt') ? document.getElementById('an-portada-alt').value.trim() : '') || existing?.portada_alt || '',
      galeria: this._parseMediaLineas(document.getElementById('an-galeria-int') ? document.getElementById('an-galeria-int').value : '', 'gallery', existing?.galeria),
      videos: this._parseMediaLineas(document.getElementById('an-videos-int') ? document.getElementById('an-videos-int').value : '', 'video', existing?.videos),
      documentos_internos: this._parseMediaLineas(document.getElementById('an-docs-int') ? document.getElementById('an-docs-int').value : '', 'doc', existing?.documentos_internos)
    };
    const quitaCheck = !!(isEdit && existing && this._esApadrinable(existing) && !data.apadrinable);
    const fotoUrlInput = document.getElementById('an-foto-url');
    const fotoInput = document.getElementById('an-foto');
    let fotoBase64 = null;
    if (fotoInput && fotoInput.files && fotoInput.files[0]) {
      fotoBase64 = await new Promise(resolve => {
        const r = new FileReader();
        r.onload = async ev => resolve(await this._downscaleImage(ev.target.result, 800, 600, 0.78));
        r.onerror = () => resolve(null);
        r.readAsDataURL(fotoInput.files[0]);
      });
    } else if (fotoUrlInput && fotoUrlInput.value.trim()) {
      data.foto_url = fotoUrlInput.value.trim();
      data.foto = fotoUrlInput.value.trim();
    } else if (existing?.foto) {
      data.foto = existing.foto;
    }

    if (fotoBase64) {
      try {
        const rawB64 = fotoBase64.indexOf(',') !== -1 ? fotoBase64.split(',')[1] : fotoBase64;
        const up = await API.uploadFotoAnimal(rawB64, `animal_${data.nombre.replace(/\s+/g,'_')}_${Date.now()}.jpg`, 'image/jpeg', id || existing?.id || '', data.nombre || '');
        if (up.data && up.data.fileId) {
          data.foto_drive_id = up.data.fileId;
          data.foto_url = up.data.webViewLink || up.data.webContentLink;
          data.foto = 'https://drive.google.com/thumbnail?id=' + up.data.fileId + '&sz=w800';
        }
      } catch (err) {
        this.showSnackbar('Foto guardada en Drive falló, se usa URL local: ' + this._errMsg(err), 'warning');
      }
    }
    try {
      if (isEdit) {
        await API.updateAnimal(id, data);
        const item = this._byId(this.animales, id); if (item) Object.assign(item, data);
      } else {
        // El id viaja en el alta: `appendToSheet` hace upsert por id y así un
        // reintento (cola offline o guardado repetido) no duplica la fila.
        data.id = 'ani_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const res = await API.createAnimal(data);
        if (res.data) { this.animales.push(res.data); id = res.data.id || id; }
      }
    } catch (err) {
      this._snackErr(err, 'No se pudo guardar: ' + this._errMsg(err));
      finGuardar();
      return;
    }
    let cerrados = 0;
    if (isEdit && (data.estado === 'adoptado' || data.estado === 'fallecido')) {
      cerrados = await this._cerrarApadrinamientosDeAnimal(id, data.estado === 'fallecido' ? 'animal fallecido' : 'animal adoptado');
    }
    finGuardar();
    this.closeFormModal();
    if (isEdit) this.viewAnimal(id);
    else this.renderAnimales(document.getElementById('page-animales'));
    const aviso = !isEdit ? 'Animal creado'
      : cerrados ? 'Animal actualizado · ' + cerrados + ' apadrinamiento(s) cerrado(s)'
      : quitaCheck ? 'Animal actualizado. El check de apadrinamiento se retiró; los apadrinamientos existentes y sus cobros se conservan.'
      : 'Animal actualizado';
    this.showSnackbar(aviso, quitaCheck && !cerrados ? 'warning' : 'success');
    // D3: un animal fallecido propone retirar su publicación (con confirmación).
    if (data.estado === 'fallecido' && typeof API.retirarWebAnimal === 'function'
        && (typeof this.puedeAccederPagina !== 'function' || this.puedeAccederPagina('web'))) {
      const quiere = await this._confirm(
        'El animal está marcado como fallecido. ¿Quieres retirar también su publicación web (410)? El slug quedará reservado y podrás restaurarla.',
        'Sí, retirar',
        'Retirar publicación web'
      );
      if (quiere) {
        try { await API.retirarWebAnimal(id); }
        catch (err) { /* sin publicación web: no hay nada que retirar */ }
      }
    }
  },

  // Apadrinable = check activo Y estado disponible/en_acogida.
  _esApadrinable(a) {
    if (!a) return false;
    const ok = a.apadrinable === true || a.apadrinable === 'TRUE' || a.apadrinable === 'true' || a.apadrinable === 1;
    return ok && (a.estado === 'disponible' || a.estado === 'en_acogida');
  },

  // Animal marcado como urgente (acogida/adopcion prioritaria). La hoja puede
  // devolver TRUE como boolean, como texto o como 1.
  _esUrgente(a) {
    if (!a) return false;
    const v = a.urgente;
    return v === true || v === 1 || v === '1' || v === 'TRUE' || v === 'true' || v === 'SI' || v === 'Si';
  },

  // Lo que se muestra como "Urgente": ademas de la marca, el animal tiene que
  // seguir necesitando hogar. Adoptado/fallecido/reservado ya no, aunque en la
  // hoja siga puesto el check.
  _esPrioritario(a) {
    return !!a && this._esUrgente(a) && (a.estado === 'disponible' || a.estado === 'en_acogida');
  },

  // Urgentes primero; dentro de cada tramo se conserva el orden original.
  // Solo cuenta lo que sigue necesitando hogar (ver _esPrioritario).
  _ordenaUrgentes(lista) {
    return (lista || []).slice().sort((x, y) => (this._esPrioritario(y) ? 1 : 0) - (this._esPrioritario(x) ? 1 : 0));
  },

  /**
   * Estado web del animal en su ficha interna (F2). Solo para roles con acceso
   * al gestor web; si no hay publicación se muestra como «Sin publicar».
   * Si el animal va en un grupo se añade el estado del grupo (H-3): cuando ese
   * grupo ya se publica, la ficha lo dice en vez de ofrecer una ficha individual
   * que el backend rechazaría.
   */
  _webEstadoChipHtml(pub, comp, grupo, virtual) {
    const p = pub || {};
    const faltan = (comp && comp.faltan) || [];
    const estado = String(p.estado_publicacion || '');
    // Sin publicación propia (`virtual`) la ficha del animal es la del grupo.
    const cubierto = !!virtual && String((grupo && grupo.estado_publicacion) || '') === 'publicado';
    const etiqueta = cubierto ? 'Publicado con el grupo' : (estado === 'retirado' ? 'Retirada' : Web.estadoLabel(estado));
    const publico = p.estado_publico_efectivo || p.estado_publico_derivado || '';
    // El backend manda `{campo, mensaje}`; se pinta el nombre legible del campo
    // (antes se juntaba el objeto y salía «[object Object]»).
    const pendiente = faltan
      .map(f => (f && typeof f === 'object' ? f.campo : f))
      .filter(f => f && f !== 'publicacion')
      .map(f => Web._campoLabel(f));
    const partePendiente = pendiente.length && !cubierto ? `<div class="web-sub">Para publicar: ${this._esc(pendiente.join(', '))}</div>` : '';
    const aviso = estado === 'retirado'
      ? `<div class="web-sub">Enlace retirado (410); el slug sigue reservado.</div>`
      : (p.estado_publico_modo === 'manual'
        ? `<div class="web-sub">Estado manual fijado: ${this._esc(Web._estadoPublicoLabel(publico))}</div>`
        : '');
    const boton = cubierto ? '' : `<button type="button" class="btn btn-outline-green btn-sm" data-action="abrirPublicacionWebAnimal" data-arg0="${this._esc(p.origen_id || '')}">${Icons.pencil} Abrir publicación web</button>`;
    return `<div class="animal-web-chip">
      <span class="animal-web-chip-titulo">${Icons.eye} Web:</span>
      <span class="estado-badge ${cubierto ? 'aprobada' : Web.estadoCls(estado)}">${this._esc(etiqueta)}</span>
      ${publico && !cubierto ? `<span class="chip-neutral">${this._esc(Web._estadoPublicoLabel(publico))}</span>` : ''}
      ${partePendiente}${aviso}${boton}
      ${this._webGrupoLineaHtml(grupo)}
    </div>`;
  },

  /** Línea con el grupo del animal en la ficha interna (H-3). */
  _webGrupoLineaHtml(grupo) {
    if (!grupo || !grupo.id) return '';
    const estado = String(grupo.estado_publicacion || 'sin_publicar');
    return `<div class="animal-web-grupo">
      <span class="animal-web-chip-titulo">Grupo:</span>
      <span class="chip-neutral">${this._esc(grupo.nombre || '')}</span>
      <span class="estado-badge ${Web.estadoCls(estado)}">${this._esc(Web.estadoLabel(estado))}</span>
      <button type="button" class="btn btn-outline-green btn-sm" data-action="abrirGrupoWeb" data-arg0="${this._esc(grupo.id)}">${Icons.pencil} Abrir publicación del grupo</button>
    </div>`;
  },

  async _cargarEstadoWebAnimal(id) {
    if (typeof API === 'undefined' || typeof API.getWebAnimal !== 'function') return;
    if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina('web')) return;
    const cont = document.getElementById('animal-web-estado');
    if (!cont) return;
    try {
      const res = await API.getWebAnimal(id);
      const pub = (res && res.data) || {};
      pub.origen_id = pub.origen_id || id;
      cont.innerHTML = this._webEstadoChipHtml(pub, res && res.completitud, res && res.grupo, !!(res && res.virtual));
    } catch (err) {
      // Sin gestor web o sin permisos no se muestra nada: no es un error de la ficha.
      cont.innerHTML = '';
    }
  },

  _apadrinamientosDe(animalId) {
    return (this.apadrinamientos || []).filter(x => String(x.animal_id) === String(animalId));
  },

  _totalAportes(list) {
    return (list || []).filter(p => p.estado === 'activo').reduce((s, p) => s + (parseFloat(p.aporte_mensual) || 0), 0);
  },

  // Abre la foto de la ficha en modal a tamaño completo. El src usa la
  // variante grande de Drive (w1600); si esa no carga, se vuelve al tamaño
  // habitual (w800) con un solo reintento.
  verFotoAnimal(id) {
    const a = this._byId(this.animales, id);
    if (!a) { this.showSnackbar('Animal no encontrado', 'warning'); return; }
    const grande = this._fotoSrc(a, 'w1600');
    if (!grande) return;
    const normal = this._fotoSrc(a);
    const alt = this._esc(a.nombre || '');
    // El reintento lo hace la delegación global: la CSP bloquea los handlers inline.
    const fb = normal && normal !== grande ? ` data-fallback="${this._esc(normal)}"` : '';
    this.showInfoModal(a.nombre || 'Foto', `<img class="modal-foto" src="${this._esc(grande)}" alt="${alt}" loading="lazy" decoding="async"${fb}>`);
  },

  async viewAnimal(id, opts) {
    const a = this._byId(this.animales, id);
    if(!a) { this.showSnackbar('Animal no encontrado (id ' + id + '). Recarga la lista.', 'warning'); return; }
    const detailKey = 'animal:' + id;
    const faltan = ['apadrinamientos', 'gastos', 'documentos', 'adopciones', 'acogidas', 'familias'].filter(k => !this._loaded[k]);
    if (faltan.length && !(opts && opts.ready)) {
      // La ficha se pinta con lo que hay; el historial llega detras.
      this._ensureListas(faltan).then(() => {
        if (this._detailVigente('animales', detailKey)) this.viewAnimal(id, { ready: true });
      }).catch(() => {});
    }
    const foster = a.acogida_familia ? this.familias.find(f => f.id === a.acogida_familia) : null;
    const siblings = a.grupo_id ? this.animales.filter(x => x.grupo_id === a.grupo_id && x.id !== a.id) : [];
    const fotoHero = this._fotoHero(a);
    // Caso activo (adopcion o acogida) para dar contexto desde la ficha.
    const casoAdopcion = (this.adopciones || []).find(p => String(p.animal_id) === String(a.id) && !p.desenlace && p.fase !== 'Seguimiento');
    const casoAcogida = (this.acogidas || []).find(c => this._acogidaCoincideAnimal(c, a) && !this._acogidaCerrada(c));
    const estadoBanner = casoAdopcion
      ? `<div class="animal-context-banner"><span class="estado-badge en_proceso">En adopcion</span><span>${this._esc(casoAdopcion.adoptante)} · fase <b>${this._esc(casoAdopcion.fase)}</b></span><button type="button" class="btn btn-outline-green btn-sm" data-action="openAdopcionFicha" data-arg0="${this._esc(casoAdopcion.id)}">${Icons.eye} Ver caso</button></div>`
      : (casoAcogida
        ? `<div class="animal-context-banner"><span class="estado-badge aprobada">En acogida</span><span>${this._esc(casoAcogida.familia)} · fase <b>${this._esc(this._faseAcogidaLabel(casoAcogida.fase))}</b></span><button type="button" class="btn btn-outline-green btn-sm" data-action="openAcogidaFicha" data-arg0="${this._esc(casoAcogida.id)}">${Icons.eye} Ver caso</button></div>`
        : (foster ? `<div class="animal-context-banner"><span class="estado-badge aprobada">En acogida</span><span>Familia <b>${this._esc(foster.nombre)}</b> · ${this._esc(foster.ubicacion || '')}</span></div>` : ''));
    this._showDetail('animales', a.nombre, `
      <div class="responder-hero">
        ${fotoHero}
        <div class="responder-hero-info">
          <div class="responder-hero-title">${this._esc(a.nombre)}</div>
          <div class="animal-card-pills" style="margin:6px 0 0"><span class="animal-card-status ${a.estado}">${this._animalEstadoLabel(a.estado)}</span>${this._esPrioritario(a)?'<span class="urgente-badge" title="Necesita acogida o adopcion urgente" aria-label="Necesita acogida o adopcion urgente">Urgente</span>':''}${this._esAyuntamiento(a)?'<span class="origen-badge" title="Procede del Ayuntamiento de Irun">Ayuntamiento de Irun</span>':''}${a.grupo ? `<span class="chip-neutral">${this._esc(a.grupo)}</span>` : ''}</div>
          <div class="responder-hero-sub">${this._esc(a.especie||'')}${a.raza?' &middot; '+this._esc(a.raza):''}${a.edad?' &middot; '+this._esc(a.edad):''}${a.sexo?' &middot; '+this._esc(a.sexo):''}</div>
        </div>
      </div>
      ${estadoBanner}
      <div id="animal-web-estado" class="animal-web-estado" aria-live="polite"></div>
      <div class="detail-actions-wrap">
        <button type="button" class="btn btn-primary btn-sm" data-action="showAnimalFormById" data-arg0="${a.id}">${Icons.pencil} Editar</button>
        <details class="action-menu"><summary class="btn btn-outline-green btn-sm" aria-label="Más acciones" title="Más acciones">⋮</summary><div class="action-menu-list">
          <button type="button" class="btn btn-outline-green btn-sm" data-action="abrirPublicacionWebAnimal" data-arg0="${a.id}">${Icons.eye} Publicación web</button>
          <button type="button" class="btn btn-danger btn-sm" data-action="deleteAnimal" data-arg0="${a.id}">${Icons.trash} Eliminar</button>
        </div></details>
      </div>
      <div class="detail-section detail-section--fields">
        <div class="detail-section-title">${Icons.paw} Datos del animal</div>
        <div class="detail-field"><div class="detail-question">Especie</div><div class="detail-answer">${this._esc(a.especie)||'—'}</div></div>
        <div class="detail-field"><div class="detail-question">Raza</div><div class="detail-answer">${this._esc(a.raza)||'—'}</div></div>
        <div class="detail-field"><div class="detail-question">Edad</div><div class="detail-answer">${this._esc(a.edad)||'—'}</div></div>
        <div class="detail-field"><div class="detail-question">Sexo</div><div class="detail-answer">${this._esc(a.sexo)||'—'}</div></div>
        <div class="detail-field"><div class="detail-question">Peso</div><div class="detail-answer">${this._esc(a.peso)||'—'}</div></div>
        <div class="detail-field"><div class="detail-question">Capa</div><div class="detail-answer">${this._esc(a.capa)||'—'}</div></div>
        <div class="detail-field"><div class="detail-question">Color</div><div class="detail-answer">${this._esc(a.color)||'—'}</div></div>
        <div class="detail-field"><div class="detail-question">Tamaño</div><div class="detail-answer">${this._esc(a.tamano)||'—'}</div></div>
        <div class="detail-field"><div class="detail-question">Fecha ingreso</div><div class="detail-answer">${this._fmtFecha(a.fecha_ingreso)}</div></div>
        <div class="detail-field"><div class="detail-question">Microchip</div><div class="detail-answer">${this._esc(a.microchip)||'—'}</div></div>
        <div class="detail-field"><div class="detail-question">Pasaporte n.º</div><div class="detail-answer">${this._esc(a.pasaporte)||'—'}</div></div>
        <div class="detail-field"><div class="detail-question">Marcas / señas</div><div class="detail-answer">${this._esc(a.marcas)||'—'}</div></div>
        <div class="detail-field"><div class="detail-question">Esterilizado/a</div><div class="detail-answer">${a.esterilizada?'Si':'No'}</div></div>
        <div class="detail-field"><div class="detail-question">Vacunas</div><div class="detail-answer">${this._esc(a.vacunas)||'—'}</div></div>
        <div class="detail-field"><div class="detail-question">Prioridad</div><div class="detail-answer">${this._esPrioritario(a)?'<span class="urgente-badge">Urgente</span>':'Normal'}</div></div>
        <div class="detail-field"><div class="detail-question">Contrato de adopción</div><div class="detail-answer">${this._contratoAyuntamiento(a)?'<span class="contrato-ayto-badge">Cedible al Ayuntamiento de Irun</span>':'Protocolo de la asociación'}</div></div>
        <div class="detail-field detail-field--wide"><div class="detail-question">Descripción</div><div class="detail-answer">${this._esc(a.descripcion)||'—'}</div></div>
        ${a.grupo_id ? `<div class="detail-field detail-field--wide"><div class="detail-question">Grupo / Camada</div><div class="detail-answer">${this._esc(a.grupo||a.grupo_id)}${a.grupo_obligatorio?' <span class="estado-badge aprobada">Grupo obligatorio</span>':''} <button type="button" class="btn btn-outline-green btn-sm" data-action="viewGrupo" data-arg0="${a.grupo_id}">${Icons.eye} Ver grupo</button> <button type="button" class="btn btn-outline-green btn-sm" data-action="separarDelGrupo" data-arg0="${a.id}">${Icons.users} Separar</button></div></div>` : ''}
      </div>
      ${this._historialCasosAnimalHtml(a.id)}
      ${this._notasFichaHtml('animal', a.id, { title: 'Notas del animal' })}
      ${this._galeriaSeccionHtml(a.id)}
      <details class="detail-collapse">
        <summary>${Icons.activity} Actividad, padrinos, gastos y documentos</summary>
        <div class="detail-collapse-body">
          ${this._apadrinamientosFicha(a.id)}
          ${this._gastosFicha(a.id)}
          ${this._documentosFicha(a.id)}
          ${siblings.length?`<div class="detail-section"><div class="detail-section-title">${Icons.users} Grupo (${siblings.length+1})</div><div class="detail-grid-chips">${siblings.map(x=>`<button type="button" class="chip-link" data-action="viewAnimal" data-arg0="${this._esc(x.id)}">${this._esc(x.nombre)} <span class="animal-card-status ${x.estado}">${this._animalEstadoLabel(x.estado)}</span></button>`).join('')}</div></div>`:''}
          ${foster?`<div class="detail-section"><div class="detail-section-title">${Icons.home} Familia acogedora</div>
            <div class="detail-field"><div class="detail-question">Familia</div><div class="detail-answer">${this._esc(foster.nombre)}</div></div>
            <div class="detail-field"><div class="detail-question">Ubicación</div><div class="detail-answer">${this._esc(foster.ubicacion)||'—'}</div></div>
            <div class="detail-field"><div class="detail-question">Especialidad</div><div class="detail-answer">${this._esc(foster.especialidad)||'—'}</div></div>
          </div>`:''}
        </div>
      </details>`, detailKey);
    this._cargarEstadoWebAnimal(a.id);
  },

  // El backend devuelve {success:false} si la fila no existe (p. ej. id no
  // sincronizado con la hoja). Sin este chequeo el borrado parecia OK en
  // pantalla pero el registro reaparecia al recargar.
  _assertDeleted(res, what) {
    if (res && res.success === false) {
      throw new Error((what || 'El registro') + ' no existe en la hoja (id sin sincronizar). Revisa la hoja o recarga.');
    }
  },

  async deleteAnimal(id) {
    const busyKey = 'del-animal:' + id;
    if (!this._busyStart(busyKey)) return;
    try {
    if (!(await this._confirm('Eliminar este animal permanentemente? Su historial de adopciones y acogidas se conserva (los casos abiertos se cierran) y las candidaturas quedan sin animal.'))) return;
    await this._ensureListas(['acogidas', 'candidaturas', 'adopciones', 'contratos', 'apadrinamientos']);
    try { const res = await API.deleteAnimal(id); this._assertDeleted(res, 'El animal'); }
    catch (err) { this._snackErr(err, 'No se pudo eliminar: ' + this._errMsg(err)); return; }
    const hoy = new Date().toISOString().slice(0, 10);
    // El historial no se borra: los casos abiertos se cierran como anulados y
    // las filas (con sus contratos) se conservan para poder consultarlos.
    await this._cerrarApadrinamientosDeAnimal(id, 'animal eliminado');
    const aDel = this._byId(this.animales, id);
    const casos = this.acogidas.filter(x => this._acogidaCoincideAnimal(x, aDel) && !this._acogidaCerrada(x));
    const familiasTocadas = new Set();
    for (const c of casos) {
      const data = { fase: 'finalizada', estado: 'anulada', desenlace: 'anulada', fin: hoy, fecha_cierre: hoy, motivo_cierre: 'Animal eliminado' };
      try { await API.updateAcogida(c.id, data); Object.assign(c, data); }
      catch (err) { this._enqueueOp({ m: 'updateAcogida', a: [c.id, data] }); Object.assign(c, data); }
      if (c.familia_id) familiasTocadas.add(String(c.familia_id));
      const animalesCaso = this._acogidaAnimales(c);
      for (const ac of animalesCaso) {
        if (!ac) continue;
        if (ac.estado === 'en_acogida') ac.estado = 'disponible';
        ac.acogida_familia = '';
        await this._updateLocalYApi('animales', ac);
      }
      await this._rollbackSolicitud(c.solicitud_id);
    }
    familiasTocadas.forEach(fid => {
      const fam = (this.familias || []).find(f => String(f.id) === fid);
      if (fam) {
        const casosFam = casos.filter(c => String(c.familia_id) === fid);
        const plazas = casosFam.reduce((s, c) => s + this._acogidaPlazas(c), 0) || 1;
        fam.animales_actuales = Math.max(0, (parseInt(fam.animales_actuales, 10) || 0) - plazas);
        fam.capacidad = this._capacidadFamilia(fam.animales_actuales, fam.max_capacity);
        this._updateLocalYApi('familias', fam);
      }
    });
    const adps = this.adopciones.filter(x => String(x.animal_id) === String(id) && !x.desenlace);
    for (const p of adps) {
      const data = { desenlace: 'anulado', motivo_devolucion: 'Animal eliminado', fecha_devolucion: hoy, estado: 'Anulado' };
      try { await API.updateAdopcion(p.id, data); Object.assign(p, data); }
      catch (err) { this._enqueueOp({ m: 'updateAdopcion', a: [p.id, data] }); Object.assign(p, data); }
      await this._rollbackSolicitud(p.solicitud_id);
    }
    const cands = this.candidaturas.filter(x => String(x.animal_id) === String(id));
    for (const cd of cands) {
      cd.animal_id = '';
      cd.estado = 'en_lista';
      await this._updateLocalYApi('candidaturas', cd);
    }
    this.animales = this.animales.filter(a => a.id !== id);
    this.saveLocal();
    this._hideDetail('animales');
    this.renderAnimales(document.getElementById('page-animales'));
    this.showSnackbar('Animal eliminado; sus casos quedan en el historial', 'success');
  
    } finally {
      this._busyEnd(busyKey);
    }
  },

  // ==================== ACOGIDAS · HUB ====================
  async renderAcogidasHub(el) {
    await Promise.all([
      this._loadList('familias', () => API.getFamilias()),
      this._loadList('animales', () => API.getAnimales()),
      this._loadListBestEffort('acogidas', () => API.getAcogidas()),
      this._loadListBestEffort('contratos', () => API.getContratos())
    ]);
    const familias = this.familias || [];
    const casos = this.acogidas || [];
    const abiertas = casos.filter(c => !this._acogidaCerrada(c));
    const pendientes = abiertas.filter(c => this._acogidaPendiente(c));
    const activas = abiertas.filter(c => this._acogidaActiva(c));
    const finalizadas = casos.filter(c => this._acogidaCerrada(c) && !this._acogidaAnulada(c));
    const anuladas = casos.filter(c => this._acogidaAnulada(c));
    const libres = familias.filter(f => this._capacidadEfectiva(f) === 'Libre');
    const serie = this._seriePorFecha(casos, c => c.inicio);
    const totalSerie = serie.reduce((n, b) => n + b.count, 0);
    const stages = [
      ['Activas', activas.length, '#1FC95B'],
      ['Pendientes', pendientes.length, '#f39c12'],
      ['Finalizadas', finalizadas.length, '#3498db'],
      ['Anuladas', anuladas.length, '#9aa0a6']
    ];
    const avisos = [];
    if (pendientes.length) {
      avisos.push(`<div class="dash-action" role="button" tabindex="0" data-action="goHash" data-arg0="acogidas-activas">
        <span class="dash-action-icon orange">${Icons.clock}</span>
        <span class="dash-action-main"><span class="dash-action-title">${pendientes.length} ${pendientes.length === 1 ? 'acogida pendiente' : 'acogidas pendientes'} de activar</span><span class="dash-action-sub">Revisa la entrega y activa el caso cuando esté todo listo.</span></span>
        <span class="dash-action-meta"><span class="estado-badge pendiente">Pendiente</span></span><span class="dash-action-chevron">${Icons.chevronRight}</span>
      </div>`);
    }
    const sinContrato = abiertas.filter(c => !this._contratoAcogidaDe(c.id));
    if (sinContrato.length) {
      avisos.push(`<div class="dash-action" role="button" tabindex="0" data-action="goHash" data-arg0="acogidas-activas">
        <span class="dash-action-icon">${Icons.fileText}</span>
        <span class="dash-action-main"><span class="dash-action-title">${sinContrato.length} ${sinContrato.length === 1 ? 'caso abierto sin contrato' : 'casos abiertos sin contrato'}</span><span class="dash-action-sub">El contrato de acogida es opcional, pero conviene dejarlo guardado.</span></span>
        <span class="dash-action-meta"><span class="estado-badge en_proceso">Sin contrato</span></span><span class="dash-action-chevron">${Icons.chevronRight}</span>
      </div>`);
    }
    const proximas = abiertas.filter(c => {
      const d = c.fin ? this._diasHasta(c.fin) : null;
      return d !== null && d >= 0 && d <= 14;
    });
    if (proximas.length) {
      avisos.push(`<div class="dash-action" role="button" tabindex="0" data-action="goHash" data-arg0="acogidas-activas">
        <span class="dash-action-icon orange">${Icons.calendar}</span>
        <span class="dash-action-main"><span class="dash-action-title">${proximas.length} ${proximas.length === 1 ? 'acogida termina' : 'acogidas terminan'} en los próximos 14 días</span><span class="dash-action-sub">Prepara el cierre o la renovación del caso.</span></span>
        <span class="dash-action-meta"><span class="estado-badge pendiente">Próxima</span></span><span class="dash-action-chevron">${Icons.chevronRight}</span>
      </div>`);
    }
    const recientes = casos.slice().sort((a, b) => String(b.inicio || '').localeCompare(String(a.inicio || ''))).slice(0, 4);
    const recientesHtml = recientes.map(c => `<div class="dash-action" role="button" tabindex="0" data-action="openAcogidaFicha" data-arg0="${this._esc(c.id)}">
      <span class="dash-action-icon">${Icons.home}</span>
      <span class="dash-action-main"><span class="dash-action-title">${this._esc(c.animal || 'Caso de acogida')}</span><span class="dash-action-sub">${this._esc(c.familia || 'Familia')} · desde ${this._esc(this._fmtFecha(c.inicio))}</span></span>
      <span class="dash-action-meta"><span class="estado-badge ${this._acogidaEstadoCls(c)}">${this._esc(this._acogidaEstadoLabel(c))}</span></span><span class="dash-action-chevron">${Icons.chevronRight}</span>
    </div>`).join('');
    const accesos = `
      <a class="hub-card" href="#acogidas-familias"><div class="hub-card-icon">${Icons.users}</div><div class="hub-card-body"><div class="hub-card-title">Familias de acogida</div><div class="hub-card-meta">${familias.length} familias · ${libres.length} libres</div></div><span class="hub-card-chevron">${Icons.chevronRight}</span></a>
      <a class="hub-card" href="#acogidas-activas"><div class="hub-card-icon">${Icons.home}</div><div class="hub-card-body"><div class="hub-card-title">Acogidas activas</div><div class="hub-card-meta">${abiertas.length} casos abiertos · ${pendientes.length} pendientes</div></div><span class="hub-card-chevron">${Icons.chevronRight}</span></a>
      <a class="hub-card" href="#acogidas-historicas"><div class="hub-card-icon">${Icons.clock}</div><div class="hub-card-body"><div class="hub-card-title">Históricas</div><div class="hub-card-meta">${finalizadas.length} finalizadas</div></div><span class="hub-card-chevron">${Icons.chevronRight}</span></a>
      <a class="hub-card" href="#acogidas-anuladas"><div class="hub-card-icon">${Icons.ban}</div><div class="hub-card-body"><div class="hub-card-title">Anuladas</div><div class="hub-card-meta">${anuladas.length} casos anulados</div></div><span class="hub-card-chevron">${Icons.chevronRight}</span></a>`;
    el.innerHTML = `<div class="page-list-container hub-dashboard">
      ${this._screenHead({
        eyebrow: 'Acogidas',
        title: 'Gestión de acogidas',
        sub: 'Familias, casos en curso y cierres. Todo el circuito de acogida en una sola vista.',
        pills: [
          this._screenPill(familias.length, 'familias'),
          this._screenPill(abiertas.length, 'casos abiertos', abiertas.length ? 'live' : ''),
          this._screenPill(pendientes.length, 'pendientes', pendientes.length ? 'warn' : '')
        ]
      })}
      <div class="dash-kpis">
        <div class="dash-kpi dash-kpi--static">
          <span class="dash-kpi-top"><span class="dash-kpi-icon green">${Icons.users}</span><span class="dash-delta flat">${libres.length} libres</span></span>
          <span class="dash-kpi-value">${familias.length}</span>
          <span class="dash-kpi-label">Familias de acogida</span>
          <span class="dash-kpi-foot">${familias.length - libres.length} sin plaza libre</span>
        </div>
        <div class="dash-kpi dash-kpi--static">
          <span class="dash-kpi-top"><span class="dash-kpi-icon blue">${Icons.home}</span><span class="dash-delta flat">en curso</span></span>
          <span class="dash-kpi-value">${abiertas.length}</span>
          <span class="dash-kpi-label">Casos abiertos</span>
          <span class="dash-kpi-foot">${activas.length} activos · ${pendientes.length} pendientes</span>
        </div>
        <div class="dash-kpi dash-kpi--static">
          <span class="dash-kpi-top"><span class="dash-kpi-icon green">${Icons.heart}</span><span class="dash-delta flat">en casa</span></span>
          <span class="dash-kpi-value">${this._animalesEnAcogida().length}</span>
          <span class="dash-kpi-label">Animales en acogida</span>
          <span class="dash-kpi-foot">${totalSerie} acogidas iniciadas en 12 meses</span>
        </div>
        <div class="dash-kpi dash-kpi--static">
          <span class="dash-kpi-top"><span class="dash-kpi-icon blue">${Icons.clock}</span><span class="dash-delta flat">histórico</span></span>
          <span class="dash-kpi-value">${finalizadas.length}</span>
          <span class="dash-kpi-label">Acogidas finalizadas</span>
          <span class="dash-kpi-foot">${anuladas.length} anuladas</span>
        </div>
      </div>
      <div class="dash-grid">
        <section class="dash-panel dash-panel--wide">
          <header class="dash-panel-head"><div><h3 class="dash-panel-title">Acogidas iniciadas</h3><p class="dash-panel-sub">Últimos 12 meses</p></div><span class="dash-panel-total">${totalSerie}<small>casos</small></span></header>
          <div class="dash-chart">${this._chartSvg(serie, { unit: 'caso', plural: 'casos', label: 'Acogidas iniciadas en los últimos 12 meses' })}</div>
        </section>
        <section class="dash-panel">
          <header class="dash-panel-head"><div><h3 class="dash-panel-title">Estado de los casos</h3><p class="dash-panel-sub">${casos.length} casos registrados</p></div></header>
          <div class="dash-donut-wrap">
            <div class="dash-donut" style="background:${this._donaGradiente(stages)}" role="img" aria-label="Distribución de acogidas por estado">
              <div class="dash-donut-hole"><span class="dash-donut-value">${casos.length}</span><span class="dash-donut-label">casos</span></div>
            </div>
            <ul class="dash-legend">${stages.map(([label, n, color]) => `<li class="dash-legend-item"><span class="dash-legend-dot" style="background:${color}"></span><span class="dash-legend-label">${label}</span><span class="dash-legend-value">${n}</span></li>`).join('')}</ul>
          </div>
        </section>
        <section class="dash-panel dash-panel--full">
          <header class="dash-panel-head"><div><h3 class="dash-panel-title">Alertas de acogida</h3><p class="dash-panel-sub">Lo que necesita seguimiento</p></div></header>
          <div class="dash-actions">${avisos.join('') || `<div class="dash-action-empty">Sin alertas. Todas las acogidas al día.</div>`}</div>
        </section>
        <section class="dash-panel dash-panel--full">
          <header class="dash-panel-head"><div><h3 class="dash-panel-title">Accesos</h3><p class="dash-panel-sub">Familias y casos por estado</p></div></header>
          <div class="hub-grid hub-grid--four hub-panel-grid">${accesos}</div>
        </section>
        <section class="dash-panel dash-panel--full">
          <header class="dash-panel-head"><div><h3 class="dash-panel-title">Últimos casos</h3><p class="dash-panel-sub">Actividad reciente de acogida</p></div><a class="dash-panel-link" href="#acogidas-activas">Ver todos ${Icons.chevronRight}</a></header>
          <div class="dash-actions">${recientesHtml || `<div class="dash-action-empty">Aún no hay casos de acogida.</div>`}</div>
        </section>
      </div>
    </div>`;
  },

  // ==================== ACOGIDAS CRUD ====================
  async renderAcogidas(el) {
    await Promise.all([
      this._loadList('familias', () => API.getFamilias()),
      this._loadList('animales', () => API.getAnimales())
    ]);
    const filter = this._currentFosterFilter;
    const capacidadDe = f => this._capacidadEfectiva(f);
    const filtered = filter==='all' ? this.familias : this.familias.filter(f=>capacidadDe(f)===filter);
    const counts = {all:this.familias.length, Libre:this.familias.filter(f=>capacidadDe(f)==='Libre').length, Ocupada:this.familias.filter(f=>capacidadDe(f)==='Ocupada').length};
    el.innerHTML = `
      <div class="page-list-container">
        ${this._screenHead({
          eyebrow: 'Acogidas',
          title: 'Familias de acogida',
          sub: 'Capacidad, especialidad y disponibilidad de cada familia colaboradora.',
          pills: [
            this._screenPill(counts.all, 'familias'),
            this._screenPill(counts.Libre, 'libres', counts.Libre ? 'live' : ''),
            this._screenPill(counts.Ocupada, 'ocupadas', counts.Ocupada ? 'warn' : '')
          ]
        })}
        <div class="list-header screen-list-head"><span class="response-count" aria-live="polite" aria-atomic="true">${filtered.length} familias</span><button type="button" class="btn btn-primary btn-sm" data-action="showFamiliaForm">${Icons.plus} Nueva</button></div>
      <div class="filters-bar screen-toolbar"><div class="filter-row">
        <select aria-label="Filtrar familias de acogida" data-change="onFosterFilterChange" data-cpass="el">
          <option value="all" ${filter==='all'?'selected':''}>Todas (${counts.all})</option>
          <option value="Libre" ${filter==='Libre'?'selected':''}>Libres (${counts.Libre})</option>
          <option value="Ocupada" ${filter==='Ocupada'?'selected':''}>Ocupadas (${counts.Ocupada})</option>
        </select>
      </div></div>
      <div id="familias-form-container"></div>
      <div class="response-list">${filtered.length ? filtered.map(f=>`          <div class="response-card" role="button" tabindex="0" data-action="viewFosterFamily" data-arg0="${f.id}">
          <div class="response-card-header">
            <div class="response-avatar" style="background:var(--info-light);color:var(--info)">${this._esc(String(f.nombre).charAt(0))}</div>
            <div class="response-info">
              <div class="response-name">${this._esc(f.nombre)} <span class="estado-badge ${capacidadDe(f)==='Libre'?'en_proceso':'pendiente'}">${this._esc(capacidadDe(f))}</span></div>
              <div class="response-email">${this._esc(f.email)} &middot; ${this._esc(f.especialidad)} &middot; ${this._esc(f.ubicacion)}</div>
            </div>
            <div class="response-date">${f.animales_actuales}/${f.max_capacity}</div>
          </div>
        </div>`).join('') : (this.familias.length ? `<div class="empty-state empty-state-illustrated" style="grid-column:1/-1"><div class="empty-state-icon">${Icons.home}</div><h3>Sin familias para este filtro</h3><p>Prueba a mostrar todas o libres.</p></div>` : `<div class="empty-state empty-state-illustrated" style="grid-column:1/-1"><div class="empty-state-icon">${Icons.home}</div><h3>Aun no hay familias</h3><p>Registra una nueva familia acogedora.</p></div>`)}</div>
      </div>
      <div class="page-detail-container"></div>`;
    this._animaListado(el.querySelector('.response-list'));
  },

  // Capacidad de una familia acogedora: 'Ocupada' solo cuando ya no cabe
  // otro animal (animales_actuales >= max_capacity). Antes se marcaba
  // 'Ocupada' con cualquier animal, lo que dejaba inutil una familia con
  // max_capacity=2 tras la primera acogida. Si falta el max se asume 1.
  _capacidadFamilia(actuales, max) {
    const m = parseInt(max, 10);
    const tope = m > 0 ? m : 1;
    return ((actuales || 0) >= tope) ? 'Ocupada' : 'Libre';
  },

  // Capacidad efectiva de una familia. Se calcula con los numeros actuales y
  // no se confia en la columna `capacidad` de la hoja, que puede venir
  // desfasada (por ejemplo 'Ocupada' con hueco libre o al reves).
  _capacidadEfectiva(f) {
    const actuales = parseInt(f && f.animales_actuales, 10) || 0;
    return this._capacidadFamilia(actuales, f && f.max_capacity);
  },

  showFamiliaForm(data) {
    const isEdit = !!data;
    this._renderForm('acogidas-familias', `<div class="form-card" style="margin-bottom:16px"><h3>${isEdit?'Editar':'Nueva'} Familia Acogedora</h3><form data-submit="saveFamilia" data-sarg0="${isEdit?'true':'false'}" data-sarg1="${data?.id||''}">
      <div class="form-row"><div class="form-group"><label for="fa-nombre">Nombre *</label><input type="text" id="fa-nombre" value="${this._esc(data?.nombre||'')}" required></div><div class="form-group"><label for="fa-email">Email *</label><input type="email" id="fa-email" value="${this._esc(data?.email||'')}" required></div></div>
      <div class="form-row"><div class="form-group"><label for="fa-telefono">Telefono</label><input type="text" id="fa-telefono" value="${this._esc(data?.telefono||'')}"></div><div class="form-group"><label for="fa-ubicacion">Ubicacion *</label><input type="text" id="fa-ubicacion" value="${this._esc(data?.ubicacion||'')}" required></div></div>
      <div class="form-row"><div class="form-group"><label for="fa-especialidad">Especialidad</label><input type="text" id="fa-especialidad" value="${this._esc(data?.especialidad||'')}" placeholder="Ej: Gatos, Perros pequenos"></div><div class="form-group"><label for="fa-max">Max animales</label><input type="number" id="fa-max" value="${this._esc(data?.max_capacity||2)}" min="1"></div></div>
      <div class="form-group"><label for="fa-notas">Notas</label><textarea id="fa-notas" rows="2">${this._esc(data?.notas||'')}</textarea></div>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="cancelForm" data-arg0="acogidas-familias">Cancelar</button><button type="submit" class="btn btn-primary">Guardar</button></div>
    </form></div>`);
  },

  showFamiliaFormById(id) {
    if (!id) { this.showFamiliaForm(null); return; }
    const data = this._byId(this.familias, id);
    if (!data) { this.showSnackbar('Familia no encontrada (id ' + id + '). Recarga la lista.', 'warning'); return; }
    this.showFamiliaForm(data);
  },

  async saveFamilia(e, isEdit, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const existing = isEdit ? this._byId(this.familias, id) : null;
    const data = {
      nombre: document.getElementById('fa-nombre').value.trim(),
      email: document.getElementById('fa-email').value.trim(),
      telefono: document.getElementById('fa-telefono').value.trim(),
      ubicacion: document.getElementById('fa-ubicacion').value.trim(),
      especialidad: document.getElementById('fa-especialidad').value.trim(),
      max_capacity: parseInt(document.getElementById('fa-max').value) || 2,
      notas: document.getElementById('fa-notas').value.trim(),
      capacidad: existing ? (existing.capacidad || 'Libre') : 'Libre',
      animales_actuales: existing ? (existing.animales_actuales || 0) : 0
    };
    try {
      if (isEdit) {
        await API.updateFamilia(id, data);
        Object.assign(existing, data);
      } else {
        // Id generado aquí para que el backend deduplice por id (upsert).
        data.id = 'fam_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const res = await API.createFamilia(data);
        if (res.data) this.familias.push(res.data);
      }
    } catch (err) {
      this._snackErr(err, 'No se pudo guardar: ' + this._errMsg(err));
      finGuardar();
      return;
    }
    finGuardar();
    this.cancelForm('acogidas-familias');
    if (isEdit) this.viewFosterFamily(id);
    else this.renderAcogidas(document.getElementById('page-acogidas-familias'));
    this.showSnackbar(isEdit ? 'Familia actualizada' : 'Familia creada', 'success');
  },

  viewFosterFamily(id) {
    const f = this._byId(this.familias, id);
    if(!f) { this.showSnackbar('Familia no encontrada (id ' + id + '). Recarga la lista.', 'warning'); return; }
    const animalesEnAcogida = this.animales.filter(a => a.acogida_familia === id);
    const capacidad = this._capacidadEfectiva(f);
    const casos = (this.acogidas || []).filter(c => String(c.familia_id) === String(id));
    const activos = casos.filter(c => c && !this._acogidaCerrada(c));
    const cerrados = casos.filter(c => c && this._acogidaCerrada(c));
    this._showDetail('acogidas-familias', f.nombre, `
      <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap">
        <button type="button" class="btn btn-primary btn-sm" data-action="showFamiliaFormById" data-arg0="${f.id}">${Icons.pencil} Editar</button>
        <details class="action-menu"><summary class="btn btn-outline-green btn-sm" aria-label="Más acciones" title="Más acciones">⋮</summary><div class="action-menu-list"><button type="button" class="btn btn-danger btn-sm" data-action="deleteFamilia" data-arg0="${f.id}">${Icons.trash} Eliminar</button></div></details>
      </div>
      <div class="detail-section detail-section--fields"><div class="detail-section-title">Informacion de la Familia</div>
        <div class="detail-field"><div class="detail-question">Nombre</div><div class="detail-answer">${this._esc(f.nombre)}</div></div>
        <div class="detail-field"><div class="detail-question">Email</div><div class="detail-answer">${this._esc(f.email)}</div></div>
        <div class="detail-field"><div class="detail-question">Teléfono</div><div class="detail-answer">${this._esc(f.telefono)||'—'}</div></div>
        <div class="detail-field"><div class="detail-question">Ubicación</div><div class="detail-answer">${this._esc(f.ubicacion)}</div></div>
        <div class="detail-field"><div class="detail-question">Especialidad</div><div class="detail-answer">${this._esc(f.especialidad)}</div></div>
        <div class="detail-field"><div class="detail-question">Capacidad</div><div class="detail-answer">${this._esc(String(f.animales_actuales || 0))}/${this._esc(String(f.max_capacity || 1))} animales</div></div>
        <div class="detail-field"><div class="detail-question">Estado</div><div class="detail-answer"><span class="estado-badge ${capacidad==='Libre'?'en_proceso':'pendiente'}">${capacidad}</span></div></div>
        <div class="detail-field"><div class="detail-question">Fecha registro</div><div class="detail-answer">${this._esc(this._fmtFecha(f.fecha_registro))}</div></div>
      </div>
      ${f.notas?`<div class="detail-section"><div class="detail-section-title">Notas</div><div class="detail-field"><div class="detail-answer">${this._esc(f.notas)}</div></div></div>`:''}
      ${activos.length?`<div class="detail-section"><div class="detail-section-title">${Icons.home} Casos activos (${activos.length})</div>${activos.map(c=>`<div class="detail-field"><div class="detail-question">${this._esc(c.animal)} · <span class="estado-badge ${this._faseAcogidaCls(c.fase)}">${this._esc(this._faseAcogidaLabel(c.fase))}</span></div><div class="detail-answer">Desde ${this._esc(this._fmtFecha(c.inicio))} <button type="button" class="btn btn-outline-green btn-sm" data-action="openAcogidaFicha" data-arg0="${this._esc(c.id)}">${Icons.eye} Ver caso</button></div></div>`).join('')}</div>`:''}
      ${cerrados.length?`<div class="detail-section"><div class="detail-section-title">${Icons.activity} Historial de acogidas (${cerrados.length})</div>${cerrados.map(c=>`<div class="detail-field"><div class="detail-question">${this._esc(c.animal)} · <span class="estado-badge ${this._acogidaEstadoCls(c)}">${this._esc(this._acogidaEstadoLabel(c))}</span></div><div class="detail-answer">${this._esc(this._fmtFecha(c.inicio))}${c.fin ? ' → ' + this._esc(this._fmtFecha(c.fin)) : ''}${c.motivo_cierre ? ' · ' + this._esc(c.motivo_cierre) : ''} <button type="button" class="btn btn-outline-green btn-sm" data-action="openAcogidaFicha" data-arg0="${this._esc(c.id)}">${Icons.eye} Ver caso</button></div></div>`).join('')}</div>`:''}
      ${animalesEnAcogida.length?`<div class="detail-section"><div class="detail-section-title">${Icons.home} Animales en Acogida</div>${animalesEnAcogida.map(a=>`<div class="detail-field"><div class="detail-question">${this._esc(a.nombre)}</div><div class="detail-answer">${this._esc(a.especie)} &middot; ${this._esc(a.raza)} &middot; ${this._esc(a.edad||'')}</div></div>`).join('')}</div>`:''}
      `);
  },

  async deleteFamilia(id) {
    const busyKey = 'del-familia:' + id;
    if (!this._busyStart(busyKey)) return;
    try {
    if (!(await this._confirm('Eliminar esta familia acogedora permanentemente? El historial de acogidas se conserva (los casos abiertos se cierran) y los animales quedan disponibles.'))) return;
    await this._ensureListas(['acogidas', 'contratos']);
    try { const res = await API.deleteFamilia(id); this._assertDeleted(res, 'La familia'); }
    catch (err) { this._snackErr(err, 'No se pudo eliminar: ' + this._errMsg(err)); return; }
    const hoy = new Date().toISOString().slice(0, 10);
    const casos = this.acogidas.filter(x => x && String(x.familia_id) === String(id) && !this._acogidaCerrada(x));
    for (const c of casos) {
      const data = { fase: 'finalizada', estado: 'anulada', desenlace: 'anulada', fin: hoy, fecha_cierre: hoy, motivo_cierre: 'Familia eliminada' };
      try { await API.updateAcogida(c.id, data); Object.assign(c, data); }
      catch (err) { this._enqueueOp({ m: 'updateAcogida', a: [c.id, data] }); Object.assign(c, data); }
      const animalesCaso = this._acogidaAnimales(c);
      for (const a of animalesCaso) {
        if (!a || (a.acogida_familia && String(a.acogida_familia) !== String(id))) continue;
        if (a.estado === 'en_acogida') a.estado = 'disponible';
        a.acogida_familia = '';
        await this._updateLocalYApi('animales', a);
      }
      await this._rollbackSolicitud(c.solicitud_id);
    }
    this.familias = this.familias.filter(f => f.id !== id);
    this.saveLocal();
    this._hideDetail('acogidas-familias');
    this.renderAcogidas(document.getElementById('page-acogidas-familias'));
    this.showSnackbar('Familia eliminada; sus acogidas quedan en el historial', 'success');
  
    } finally {
      this._busyEnd(busyKey);
    }
  },

  // ==================== ACOGIDAS ACTIVAS ====================
  _faseAcogidaLabel(f) {
    return ({ entrega: 'Entrega', en_casa: 'En casa', finalizada: 'Finalizada', pendiente: 'Pendiente' })[f] || f || '';
  },

  _faseAcogidaCls(f) {
    return ({ entrega: 'en_proceso', en_casa: 'aprobada', finalizada: 'finalizada' })[f] || '';
  },

  // Una acogida cerrada se conserva siempre: es historial del animal y de la
  // familia. No hay borrado de casos en la UI; se cierran como finalizada o
  // cancelada y quedan consultables. El estado canónico es `pendiente` →
  // `activa` → `finalizada`/`cancelada` (plan de acogida + adopción simultánea).
  _acogidaActiva(c) {
    if (!c || this._acogidaCerrada(c)) return false;
    const estado = String(c.estado || '').trim().toLowerCase();
    if (estado) return estado === 'activa';
    // Legado: sin `estado` solo cuenta si ya se entregó (`en_casa`). Una fila
    // en `entrega` es un caso creado pero no entregado: no es acogida real.
    const fase = String(c.fase || '').trim().toLowerCase();
    return fase === 'en_casa';
  },
  _acogidaPendiente(c) {
    if (!c || this._acogidaCerrada(c)) return false;
    return String(c.estado || '').trim().toLowerCase() === 'pendiente';
  },
  _acogidaCerrada(c) {
    if (!c) return false;
    const estado = String(c.estado || '').trim().toLowerCase();
    return c.fase === 'finalizada' || c.desenlace === 'finalizada' || c.desenlace === 'anulada' ||
      c.desenlace === 'cancelada' || estado === 'finalizada' || estado === 'cancelada' ||
      estado === 'anulada';
  },
  _acogidaAnulada(c) {
    const estado = String((c && c.estado) || '').trim().toLowerCase();
    return !!(c && (c.desenlace === 'anulada' || c.desenlace === 'cancelada' ||
      estado === 'anulada' || estado === 'cancelada'));
  },

  _acogidaEstadoLabel(c) {
    if (this._acogidaAnulada(c)) return 'Anulada';
    const estado = String((c && c.estado) || '').trim().toLowerCase();
    if (estado === 'pendiente') return 'Pendiente';
    if (estado === 'activa') return 'Activa';
    return this._faseAcogidaLabel(c && c.fase) || '—';
  },

  _acogidaEstadoCls(c) {
    if (this._acogidaAnulada(c)) return 'descartada';
    if (this._acogidaPendiente(c)) return 'pendiente';
    if (this._acogidaActiva(c)) return 'aprobada';
    return this._faseAcogidaCls(c && c.fase);
  },
  // ---- Casos por grupo (unidad obligatoria) ----
  _acogidaGrupoId(c) {
    return String((c && (c.grupo_id || c.grupo)) || '').trim();
  },
  _acogidaPlazas(c) {
    const n = parseInt(c && c.miembros_count, 10);
    if (n > 0) return n;
    const gid = this._acogidaGrupoId(c);
    if (gid) {
      const ms = this.animales.filter(a => String(a.grupo_id || a.grupo) === gid);
      if (ms.length) return ms.length;
    }
    return 1;
  },
  _acogidaAnimales(c) {
    if (!c) return [];
    const gid = this._acogidaGrupoId(c);
    if (gid) return this.animales.filter(a => String(a.grupo_id || a.grupo) === gid);
    return c.animal_id ? [this._byId(this.animales, c.animal_id)].filter(Boolean) : [];
  },
  _acogidaCoincideAnimal(c, a) {
    if (!c || !a) return false;
    if (c.animal_id && String(c.animal_id) === String(a.id)) return true;
    const gid = this._acogidaGrupoId(c);
    const agid = String(a.grupo_id || a.grupo || '').trim();
    return !!(gid && agid && gid === agid);
  },
  // Otra acogida ya activa que comparte animal o grupo con el caso `c`.
  // El plan admite una sola acogida activa por animal y por grupo_id.
  _acogidaActivaConflicto(c) {
    if (!c) return null;
    const gid = this._acogidaGrupoId(c);
    const propios = new Set(this._acogidaAnimales(c).map(a => String(a.id)));
    if (c.animal_id) propios.add(String(c.animal_id));
    return (this.acogidas || []).find(x => {
      if (!x || String(x.id) === String(c.id) || !this._acogidaActiva(x)) return false;
      const xgid = this._acogidaGrupoId(x);
      if (gid && xgid && gid === xgid) return true;
      return this._acogidaAnimales(x).some(a => propios.has(String(a.id)));
    }) || null;
  },
  // Miembros del caso que no pueden entrar en acogida (adoptados o fallecidos).
  _acogidaMiembrosBloqueados(c) {
    return this._acogidaAnimales(c).filter(a => {
      const estado = String((a && a.estado) || '').toLowerCase();
      return estado === 'adoptado' || estado === 'fallecido';
    });
  },
  // Animales que cuentan como «en acogida»: los que tienen ese estado y los
  // que están en un caso activo aunque sigan disponibles (acogida + adopción).
  // Se deduplica por id y se excluyen adoptados y fallecidos. Si el rol no
  // puede leer Acogidas, se usa la familia guardada en la ficha del animal.
  _animalesEnAcogida() {
    const out = new Map();
    const add = a => {
      if (!a) return;
      const estado = String(a.estado || '').toLowerCase();
      if (estado === 'adoptado' || estado === 'fallecido') return;
      out.set(String(a.id), a);
    };
    (this.animales || []).forEach(a => { if (a && a.estado === 'en_acogida') add(a); });
    if (this._loaded && this._loaded.acogidas) {
      (this.acogidas || []).forEach(c => {
        if (!this._acogidaActiva(c)) return;
        this._acogidaAnimales(c).forEach(add);
      });
    } else {
      (this.animales || []).forEach(a => { if (a && a.acogida_familia) add(a); });
    }
    return Array.from(out.values());
  },
  // Guardián único de la activación: avisa y devuelve true si no se puede.
  _acogidaActivacionBloqueada(c) {
    const bloqueados = this._acogidaMiembrosBloqueados(c);
    if (bloqueados.length) {
      const nombres = bloqueados.map(a => a.nombre || 'un animal').join(', ');
      this.showSnackbar('No se puede activar: ' + nombres + ' está adoptado o fallecido.', 'warning');
      return true;
    }
    const otra = this._acogidaActivaConflicto(c);
    if (otra) {
      this.showSnackbar('Ya hay una acogida activa para ' + (otra.animal || 'este animal') + '. Finalízala antes de activar esta.', 'warning');
      return true;
    }
    return false;
  },
  async _cerrarAcogidasPorAdopcion(adopcion, animal) {
    if (!animal) return;
    const casos = (this.acogidas || []).filter(c => this._acogidaCoincideAnimal(c, animal) && this._acogidaActiva(c));
    if (!casos.length) return;
    const hoy = new Date().toISOString().slice(0, 10);
    // Si el grupo queda parcialmente adoptado, se cancela; si todos están
    // adoptados, se finaliza. Para simplificar: finalizada si todos los
    // miembros del caso están adoptados; si no, cancelada.
    for (const c of casos) {
      const miembros = this._acogidaAnimales(c);
      const todosAdoptados = miembros.length > 0 && miembros.every(m => String(m.estado || '').toLowerCase() === 'adoptado');
      const resultado = todosAdoptados ? 'finalizada' : 'anulada';
      const motivo = todosAdoptados ? 'Adopción completada' : 'Adopción parcial de un miembro del grupo';
      const data = { fase: 'finalizada', estado: resultado, desenlace: resultado, fin: hoy, fecha_cierre: hoy, motivo_cierre: motivo };
      Object.assign(c, data);
      try { await API.updateAcogida(c.id, data); } catch (err) { this._enqueueOp({ m: 'updateAcogida', a: [c.id, data] }); }
      // Solo liberar si cancelada? Si adoptado, el animal no vuelve a disponible.
      // La familia se libera en ambos casos (el animal ya no está en acogida).
      if (c.familia_id) {
        const fam = this._byId(this.familias, c.familia_id);
        if (fam) {
          const plazas = this._acogidaPlazas(c);
          fam.animales_actuales = Math.max(0, (parseInt(fam.animales_actuales, 10) || 0) - plazas);
          fam.capacidad = this._capacidadFamilia(fam.animales_actuales, fam.max_capacity);
          await this._updateLocalYApi('familias', fam);
        }
      }
      // El adoptado conserva su estado; el resto de miembros del grupo vuelve a
      // disponible porque la unidad de acogida ya no existe.
      for (const a of this._acogidaAnimales(c)) {
        if (!a) continue;
        if (a.acogida_familia && String(a.acogida_familia) !== String(c.familia_id)) continue;
        if (a.estado === 'en_acogida') a.estado = 'disponible';
        a.acogida_familia = '';
        await this._updateLocalYApi('animales', a);
      }
    }
    this.saveLocal();
    try { await API.dispararDeployAcogida(); } catch (err) { /* throttled */ }
  },

  // Tarjeta de caso de acogida con foto del animal, familia, progreso y
  // estado del contrato opcional. Mantiene las acciones de fase y cierre.
  _acogidaCardHtml(c, pageId) {
    const detallePagina = pageId || this._acogidaPage || 'acogidas-activas';
    const a = c.animal_id ? this._byId(this.animales || [], c.animal_id) : null;
    const foto = a ? this._fotoSrc(a, 'w200') : '';
    const guardado = this._contratoAcogidaDe(c.id);
    const snapshot = guardado && this._contratoAcogidaSnapshot(guardado);
    const fases = ['entrega', 'en_casa', 'finalizada'];
    const idx = Math.max(0, fases.indexOf(c.fase));
    const pct = Math.round((idx / (fases.length - 1)) * 100);
    const cerrada = this._acogidaCerrada(c);
    return `<div class="acogida-card">
      <div class="acogida-card-head">
        <div class="acogida-card-foto">${foto ? `<img loading="lazy" src="${this._esc(foto)}" alt="${this._esc(c.animal)}">` : Icons.home}</div>
        <div class="acogida-card-info">
          <div class="response-name">${this._esc(c.animal)} <span class="estado-badge ${this._acogidaEstadoCls(c)}">${this._esc(this._acogidaEstadoLabel(c))}</span>${snapshot ? ' <span class="estado-badge aprobada">Contrato</span>' : ''}</div>
          <div class="response-email">${this._esc(c.familia)} &middot; desde ${this._esc(this._fmtFecha(c.inicio))}${c.fin ? ' &middot; hasta ' + this._esc(this._fmtFecha(c.fin)) : ''}</div>
        </div>
        <div class="acogida-card-pct">${cerrada ? (this._acogidaAnulada(c) ? '—' : '100%') : pct + '%'}</div>
      </div>
      <div class="acogida-progress" aria-hidden="true"><span style="width:${this._acogidaAnulada(c) ? 0 : (cerrada ? 100 : pct)}%"></span></div>
      <div class="acogida-card-actions">
        ${!cerrada && c.fase === 'entrega' ? `<button type="button" class="btn btn-sm btn-outline-green" data-action="showActivarAcogidaForm" data-arg0="${this._esc(c.id)}">${Icons.checkCircle} Activar acogida</button>` : ''}
        ${!cerrada ? `<button type="button" class="btn btn-sm ${c.fase === 'en_casa' ? 'btn-primary' : 'btn-outline-green'}" data-action="showCerrarAcogidaForm" data-arg0="${c.id}">${Icons.check} Cerrar acogida</button>` : ''}
        <button type="button" class="btn btn-sm btn-outline-green" data-action="viewAcogida" data-arg0="${this._esc(c.id)}" data-arg1="${this._esc(detallePagina)}">${Icons.eye} Ver caso</button>
        <details class="action-menu"><summary class="btn btn-sm btn-outline-green" aria-label="Más acciones" title="Más acciones">⋮</summary><div class="action-menu-list">
          <button type="button" class="btn btn-sm btn-outline-green" data-action="showContratoAcogida" data-arg0="${this._esc(c.id)}">${snapshot ? Icons.checkCircle : Icons.fileText} ${snapshot ? 'Contrato guardado' : 'Contrato de acogida'}</button>
        </div></details>
        ${c.notas ? `<span class="acogida-card-nota">${this._esc(c.notas)}</span>` : ''}
      </div>
    </div>`;
  },

  async renderAcogidasActivas(el) {
    const id = el && el.id;
    const modo = id === 'page-acogidas-historicas' ? 'historicas' : id === 'page-acogidas-anuladas' ? 'anuladas' : 'activas';
    return this.renderAcogidasLista(el, modo);
  },

  async renderAcogidasLista(el, modo) {
    await Promise.all([
      this._loadList('animales', () => API.getAnimales()),
      this._loadList('familias', () => API.getFamilias()),
      this._loadListBestEffort('acogidas', () => API.getAcogidas()),
      this._loadListBestEffort('contratos', () => API.getContratos())
    ]);
    const cfg = {
      activas: {
        page: 'acogidas-activas', eyebrow: 'Seguimiento', title: 'Acogidas activas',
        sub: 'Casos en curso, entregas y contratos de acogida.',
        empty: 'Sin acogidas activas', emptySub: 'Aprueba una encuesta de acogida y asigna un animal desde su ficha.'
      },
      historicas: {
        page: 'acogidas-historicas', eyebrow: 'Historial', title: 'Acogidas históricas',
        sub: 'Casos finalizados que se conservan como trazabilidad del animal y de la familia.',
        empty: 'Sin acogidas históricas', emptySub: 'Cuando cierres una acogida como finalizada aparecerá aquí.'
      },
      anuladas: {
        page: 'acogidas-anuladas', eyebrow: 'Historial', title: 'Acogidas anuladas',
        sub: 'Casos que no llegaron a producirse y se conservan con su motivo de cierre.',
        empty: 'Sin acogidas anuladas', emptySub: 'Los casos anulados se mantienen en el historial, no se borran.'
      }
    }[modo] || null;
    if (!cfg) return this.renderAcogidasLista(el, 'activas');
    this._acogidaPage = cfg.page;
    const casos = (this.acogidas || []).slice().reverse();
    const abiertas = casos.filter(c => !this._acogidaCerrada(c));
    const pendientes = abiertas.filter(c => this._acogidaPendiente(c));
    const finalizadas = casos.filter(c => this._acogidaCerrada(c) && !this._acogidaAnulada(c));
    const anuladas = casos.filter(c => this._acogidaAnulada(c));
    const visibles = modo === 'activas' ? abiertas : (modo === 'historicas' ? finalizadas : anuladas);
    const fases = ['entrega', 'en_casa'];
    const faseLabel = { entrega: 'Entrega', en_casa: 'En casa' };
    const pipeline = modo === 'activas' ? `<div class="card pipeline-card" style="margin-bottom:16px"><div class="card-body">
      <div class="pipeline" role="list" aria-label="Casos por fase">${fases.map(ff => {
        const n = abiertas.filter(c => c.fase === ff).length;
        return `<div class="pipeline-step${n ? ' is-active' : ''}" role="listitem"><span class="pipeline-value">${n}</span><span class="pipeline-label">${faseLabel[ff]}</span></div>`;
      }).join('')}<div class="pipeline-step${pendientes.length ? ' is-active' : ''}" role="listitem"><span class="pipeline-value">${pendientes.length}</span><span class="pipeline-label">Pendientes</span></div></div>
    </div></div>` : '';
    const pills = modo === 'activas'
      ? [
        this._screenPill(abiertas.length, 'en curso', abiertas.length ? 'live' : ''),
        this._screenPill(pendientes.length, 'pendientes', pendientes.length ? 'warn' : ''),
        this._screenPill(abiertas.filter(c => this._acogidaActiva(c)).length, 'en casa')
      ]
      : [
        this._screenPill(visibles.length, modo === 'historicas' ? 'finalizadas' : 'anuladas'),
        this._screenPill(casos.length, 'casos en total'),
        this._screenPill(abiertas.length, 'abiertos')
      ];
    el.innerHTML = `
      <div class="page-list-container">
        ${this._screenHead({
          eyebrow: cfg.eyebrow,
          title: cfg.title,
          sub: cfg.sub,
          pills
        })}
        <div class="list-header screen-list-head"><span class="response-count" aria-live="polite" aria-atomic="true">${visibles.length} casos</span><button type="button" class="btn btn-sm btn-outline-green" data-action="showTutorial">${Icons.helpCircle} Guía</button></div>
        ${pipeline}
        <div class="response-list">${visibles.length ? visibles.map(c => this._acogidaCardHtml(c, cfg.page)).join('') : `<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">${Icons.home}</div><h3>${cfg.empty}</h3><p>${cfg.emptySub}</p></div>`}
        </div>
      </div>
      <div class="page-detail-container"></div>`;
    this._animaListado(el.querySelector('.response-list'));
  },

  // Ficha del caso de acogida: mismo lenguaje que la de adopcion (hero,
  // progreso, siguiente paso y notas con autor) para no tener que adivinar el
  // estado desde una tarjeta.
  _acogidaPageId() {
    return this._acogidaPage || 'acogidas-activas';
  },

  async viewAcogida(id, opts) {
    const c = this._byId(this.acogidas || [], id);
    if (!c) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); return; }
    const pageId = (typeof opts === 'string' ? opts : (opts && opts.page)) || this._acogidaPageId();
    this._acogidaPage = pageId;
    const detailKey = 'acogida:' + id;
    const faltan = ['animales', 'familias', 'contratos'].filter(k => !this._loaded[k]);
    if (faltan.length && !(opts && opts.ready)) {
      this._ensureListas(faltan).then(() => {
        if (this._detailVigente(pageId, detailKey)) this.viewAcogida(id, { ready: true, page: pageId });
      }).catch(() => {});
    }
    const a = c.animal_id ? this._byId(this.animales, c.animal_id) : null;
    const fam = c.familia_id ? this._byId(this.familias || [], c.familia_id) : null;
    const foto = a ? this._fotoSrc(a, 'w400') : '';
    const guardado = this._contratoAcogidaDe(id);
    const fases = ['entrega', 'en_casa', 'finalizada'];
    const idx = Math.max(0, fases.indexOf(c.fase));
    const pct = Math.round((idx / (fases.length - 1)) * 100);
    const cerrada = this._acogidaCerrada(c);
    const anulada = this._acogidaAnulada(c);
    const finalizada = cerrada && !anulada;
    this._showDetail(pageId, c.animal || 'Caso de acogida', `
      <div class="proceso-hero">
        <div class="proceso-hero-foto">${foto ? `<img src="${this._esc(foto)}" alt="${this._esc(c.animal)}">` : Icons.home}</div>
        <div class="proceso-hero-info">
          <div class="proceso-hero-title">${this._esc(c.animal || 'Animal')} <span class="estado-badge ${this._acogidaEstadoCls(c)}">${this._esc(this._acogidaEstadoLabel(c))}</span>${guardado ? ' <span class="estado-badge aprobada">Contrato</span>' : ''}</div>
          <div class="proceso-hero-sub">${this._esc(c.familia || 'Familia')} &middot; desde ${this._esc(this._fmtFecha(c.inicio))}${c.fin ? ' &middot; hasta ' + this._esc(this._fmtFecha(c.fin)) : ''}</div>
          <div class="proceso-progress" aria-hidden="true"><span style="width:${pct}%"></span></div>
        </div>
        <div class="proceso-hero-pct">${pct}%<small>${idx + 1}/${fases.length}</small></div>
      </div>
      ${anulada ? `<div class="alert-item warning" style="margin-bottom:16px">${Icons.alertTriangle} <span>Acogida anulada${c.fecha_cierre ? ' el ' + this._fmtFecha(c.fecha_cierre) : ''}${c.motivo_cierre ? ': ' + this._esc(c.motivo_cierre) : ''}. El caso se conserva en el historial y el animal volvió a <b>Disponible</b>.</span></div>` : (finalizada ? `<div class="alert-item info" style="margin-bottom:16px">${Icons.checkCircle} <span>Acogida finalizada${c.fecha_cierre ? ' el ' + this._fmtFecha(c.fecha_cierre) : ''}. El animal volvió a <b>Disponible</b> y la familia quedó libre.</span></div>` : '')}
      <div class="detail-actions-wrap">
        ${!cerrada && c.fase === 'entrega' ? `<button type="button" class="btn btn-primary btn-sm" data-action="showActivarAcogidaForm" data-arg0="${this._esc(c.id)}">${Icons.checkCircle} Activar acogida</button>` : ''}
        ${!cerrada ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="showCerrarAcogidaForm" data-arg0="${this._esc(c.id)}">${Icons.check} Cerrar acogida</button>` : ''}
        <details class="action-menu"><summary class="btn btn-outline-green btn-sm" aria-label="Más acciones" title="Más acciones">⋮</summary><div class="action-menu-list">
          <button type="button" class="btn btn-outline-green btn-sm" data-action="showContratoAcogida" data-arg0="${this._esc(c.id)}">${guardado ? Icons.checkCircle : Icons.fileText} ${guardado ? 'Ver contrato' : 'Contrato de acogida'}</button>
          ${a ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="openAnimalFicha" data-arg0="${this._esc(a.id)}">${Icons.paw} Ver ficha del animal</button>` : ''}
        </div></details>
      </div>
      <div class="detail-section fase-stepper-card">
        <div class="fase-stepper-head">
          <div class="fase-stepper-title"><b>Acogida</b><span>${this._esc(this._faseAcogidaLabel(c.fase))}</span></div>
          <div class="fase-progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
        </div>
        ${this._faseStepperHtml(fases.map(f => this._faseAcogidaLabel(f)), this._faseAcogidaLabel(c.fase))}
      </div>
      <div class="detail-section detail-section--fields">
        <div class="detail-section-title">${Icons.home} Animal y familia</div>
        <div class="detail-field"><div class="detail-question">Animal</div><div class="detail-answer">${a ? `<a href="javascript:void(0)" data-action="openAnimalFicha" data-arg0="${this._esc(a.id)}">${this._esc(a.nombre)}</a>` : this._esc(c.animal) || '—'}</div></div>
        <div class="detail-field"><div class="detail-question">Familia</div><div class="detail-answer">${this._esc(c.familia) || '—'}</div></div>
        <div class="detail-field"><div class="detail-question">Ubicación</div><div class="detail-answer">${this._esc((fam && fam.ubicacion) || '') || '—'}</div></div>
        <div class="detail-field"><div class="detail-question">Contacto</div><div class="detail-answer">${this._esc((fam && (fam.telefono || fam.email)) || '') || '—'}</div></div>
        <div class="detail-field"><div class="detail-question">Inicio</div><div class="detail-answer">${this._fmtFecha(c.inicio)}</div></div>
        <div class="detail-field"><div class="detail-question">Fin</div><div class="detail-answer">${c.fin ? this._fmtFecha(c.fin) : '—'}</div></div>
        <div class="detail-field"><div class="detail-question">Resultado</div><div class="detail-answer">${this._esc(this._acogidaEstadoLabel(c)) || '—'}</div></div>
        <div class="detail-field detail-field--wide"><div class="detail-question">Motivo / observaciones de cierre</div><div class="detail-answer">${this._esc(c.motivo_cierre) || '—'}</div></div>
      </div>
      <div class="detail-section"><div class="detail-section-title">${Icons.calendar} Seguimientos de acogida · ${this._seguimientosAcogida(c.id).length}</div>
        ${this._seguimientosAcogida(c.id).length ? this._seguimientosAcogida(c.id).slice().reverse().map(s => `<div class="detail-field"><div class="detail-question">${this._fmtFecha(s.fecha)} · <span class="estado-badge ${s.fase === 'prueba' ? 'en_proceso' : 'pendiente'}">${this._esc(s.fase || 'seguimiento')}</span></div><div class="detail-answer">${this._esc(s.resultado || s.nota || '—')}</div></div>`).join('') : `<div class="detail-field"><div class="detail-answer" style="color:var(--gray-400)">Sin seguimientos todavía</div></div>`}
        ${!cerrada ? `<div style="padding:10px 0 0"><button type="button" class="btn btn-primary btn-sm" data-action="showSeguimientoAcogidaForm" data-arg0="${this._esc(c.id)}">${Icons.plus} Nuevo seguimiento</button></div>` : ''}
      </div>
      ${this._notasFichaHtml('acogida', c.id, { title: 'Notas del caso' })}
      <details class="detail-collapse">
        <summary>${Icons.info} Datos del caso</summary>
        <div class="detail-collapse-body">
          <div class="detail-section detail-section--fields">
            <div class="detail-field"><div class="detail-question">Estado</div><div class="detail-answer">${this._esc(c.estado) || '—'}</div></div>
            <div class="detail-field"><div class="detail-question">Fase</div><div class="detail-answer">${this._esc(this._faseAcogidaLabel(c.fase))}</div></div>
            ${c.notas ? `<div class="detail-field detail-field--wide"><div class="detail-question">Notas antiguas</div><div class="detail-answer">${this._esc(c.notas)}</div></div>` : ''}
          </div>
        </div>
      </details>`, detailKey);
  },

  showActivarAcogidaForm(id) {
    const c = this._byId(this.acogidas, id);
    if (!c) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); return; }
    if (this._acogidaCerrada(c)) { this.showSnackbar('Este caso ya está cerrado', 'warning'); return; }
    if (this._acogidaActivacionBloqueada(c)) return;
    const guardado = this._contratoAcogidaDe(c.id);
    const snapshot = guardado ? this._contratoAcogidaSnapshot(guardado) : null;
    if (!snapshot) {
      this.showSnackbar('Guarda primero el contrato de acogida para activar el caso', 'warning');
      this.showContratoAcogida(c.id);
      return;
    }
    const hoy = new Date().toISOString().slice(0, 10);
    this.showFormModal('Activar acogida · ' + (c.animal || ''), `
      <form data-submit="guardarActivacionAcogida" data-sarg0="${this._esc(c.id)}">
        <div class="alert-item info" style="margin-bottom:14px">${Icons.info} <span>La activación registra la entrega del animal y publica la acogida en la web (deploy automático). Exige contrato guardado y fecha de entrega.</span></div>
        <div class="detail-section" style="margin-bottom:12px">
          <div class="detail-field"><div class="detail-question">Animal</div><div class="detail-answer">${this._esc(c.animal || '—')}</div></div>
          <div class="detail-field"><div class="detail-question">Familia</div><div class="detail-answer">${this._esc(c.familia || '—')}</div></div>
          <div class="detail-field"><div class="detail-question">Contrato</div><div class="detail-answer"><span class="estado-badge aprobada">Guardado</span></div></div>
        </div>
        <div class="form-group"><label for="ac-activar-fecha">Fecha de entrega *</label><input type="date" id="ac-activar-fecha" value="${hoy}" required></div>
        <div class="form-group"><label for="ac-activar-notas">Notas</label><textarea id="ac-activar-notas" rows="2" placeholder="Incidencias de la entrega, material prestado..."></textarea></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">${Icons.checkCircle} Activar acogida</button></div>
      </form>`);
  },

  async guardarActivacionAcogida(e, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const c = this._byId(this.acogidas, id);
    if (!c) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); finGuardar(); return; }
    if (this._acogidaCerrada(c)) { this.showSnackbar('Este caso ya está cerrado', 'warning'); finGuardar(); return; }
    const fechaEntrega = (document.getElementById('ac-activar-fecha')?.value || '').trim();
    if (!fechaEntrega) { this.showSnackbar('Indica la fecha de entrega', 'warning'); finGuardar(); return; }
    const guardado = this._contratoAcogidaDe(c.id);
    const snapshot = guardado ? this._contratoAcogidaSnapshot(guardado) : null;
    if (!snapshot) { this.showSnackbar('Falta el contrato de acogida guardado', 'warning'); finGuardar(); return; }
    const notas = (document.getElementById('ac-activar-notas')?.value || '').trim();
    // Segunda comprobación: entre abrir el modal y enviar pudo activarse otra.
    if (this._acogidaActivacionBloqueada(c)) { finGuardar(); return; }
    const busyKey = 'activar-acogida:' + id;
    if (!this._busyStart(busyKey)) { finGuardar(); return; }
    this.showLoading();
    try {
      const plazas = this._acogidaPlazas(c);
      const data = {
        estado: 'activa',
        fase: 'en_casa',
        fecha_entrega: fechaEntrega,
        activada_en: new Date().toISOString(),
        notas: notas || c.notas
      };
      Object.assign(c, data);
      await this._updateLocalYApi('acogidas', c);
      // El estado principal no se toca: un animal disponible sigue ofrecido en
      // adopción y además aparece en acogida por el flag derivado. Solo se
      // marca la familia para que la ficha muestre el contexto de acogida.
      const animalesCaso = this._acogidaAnimales(c);
      for (const a of animalesCaso) {
        if (a) {
          a.acogida_familia = c.familia_id;
          await this._updateLocalYApi('animales', a);
        }
      }
      const fam = c.familia_id ? this._byId(this.familias, c.familia_id) : null;
      if (fam) {
        fam.animales_actuales = (parseInt(fam.animales_actuales, 10) || 0) + plazas;
        fam.capacidad = this._capacidadFamilia(fam.animales_actuales, fam.max_capacity);
        await this._updateLocalYApi('familias', fam);
      }
      this.saveLocal();
      // Deploy fluido: acogida activa cambia foster.active en la web.
      try { await API.dispararDeployAcogida(); } catch (err) { /* throttled */ }
      this.closeFormModal();
      const abierta = this._detailVigente(this._acogidaPageId(), 'acogida:' + id);
      await this.renderAcogidasActivas(document.getElementById('page-' + this._acogidaPageId()));
      if (abierta) this.viewAcogida(id, { ready: true });
      this._regLog('acogida', 'Acogida activada de ' + (c.animal || 'animal'), 'acogida', c.id);
      this.showSnackbar('Acogida activada: el animal aparece en la web', 'success');
    } finally {
      finGuardar();
      this.hideLoading();
      this._busyEnd(busyKey);
    }
  },

  async avanzarFaseAcogida(id, btn) {
    // Los botones de la tarjeta llevan `data-pass="el"`: el primer argumento es
    // el propio botón y el id viaja en `data-arg0`. Se aceptan ambas formas.
    if (id && typeof id === 'object' && id.dataset) { btn = id; id = btn.dataset.arg0; }
    const c = this._byId(this.acogidas, id);
    if (!c || this._acogidaCerrada(c)) return;
    const next = ({ entrega: 'en_casa' })[c.fase];
    if (!next) { this.showCerrarAcogidaForm(id); return; }
    const busyKey = 'fase-acogida:' + id;
    if (!this._busyStart(busyKey)) return;
    const fin = this._btnBusy(btn, 'Actualizando...');
    try {
      this.showLoading();
      c.fase = next;
      // Persistir el cambio de fase (antes se perdia al recargar).
      await this._updateLocalYApi('acogidas', c);
      this.saveLocal();
      const abierta = this._detailVigente(this._acogidaPageId(), 'acogida:' + id);
      await this.renderAcogidasActivas(document.getElementById('page-' + this._acogidaPageId()));
      if (abierta) this.viewAcogida(id, { ready: true });
      this.showSnackbar('Fase actualizada: en casa', 'success');
    } finally {
      fin();
      this.hideLoading();
      this._busyEnd(busyKey);
    }
  },

  // Seguimientos de acogida (reutiliza la tabla Seguimientos con tipo='acogida').
  _seguimientosAcogida(acogidaId) {
    return (this.seguimientos || []).filter(x => String(x.acogida_id || x.referencia_id) === String(acogidaId) && String(x.tipo || '').toLowerCase() === 'acogida');
  },
  showSeguimientoAcogidaForm(acogidaId) {
    const c = this._byId(this.acogidas, acogidaId);
    if (!c) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); return; }
    if (this._acogidaCerrada(c)) { this.showSnackbar('El caso está cerrado; no se puede registrar seguimiento.', 'warning'); return; }
    if (!c.fecha_entrega && !this._acogidaActiva(c)) { this.showSnackbar('Activa la acogida (entrega) para registrar seguimientos.', 'warning'); return; }
    const hoy = new Date().toISOString().slice(0, 10);
    this.showFormModal('Nuevo seguimiento de acogida · ' + (c.animal || ''), `
      <form data-submit="guardarSeguimientoAcogida" data-sarg0="${this._esc(c.id)}">
        <div class="form-row"><div class="form-group"><label for="sga-fecha">Fecha *</label><input type="date" id="sga-fecha" value="${hoy}" required></div>
        <div class="form-group"><label for="sga-fase">Fase *</label><select id="sga-fase" required><option value="prueba">Prueba (adaptación)</option><option value="seguimiento">Seguimiento (rutina)</option></select></div></div>
        <div class="form-group"><label for="sga-resultado">Resultado / observaciones</label><textarea id="sga-resultado" rows="3" placeholder="Estado del animal, incidencias, acuerdos..."></textarea></div>
        <div class="form-group"><label for="sga-notas">Notas</label><textarea id="sga-notas" rows="2"></textarea></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar seguimiento</button></div>
      </form>`);
  },
  async guardarSeguimientoAcogida(e, acogidaId) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const c = this._byId(this.acogidas, acogidaId);
    if (!c) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); finGuardar(); return; }
    const fase = document.getElementById('sga-fase')?.value || 'seguimiento';
    const resultado = (document.getElementById('sga-resultado')?.value || '').trim();
    const notas = (document.getElementById('sga-notas')?.value || '').trim();
    const row = {
      id: 'seg_' + Date.now().toString(36),
      tipo: 'acogida',
      referencia_id: c.id,
      acogida_id: c.id,
      animal: c.animal || '',
      familia: c.familia || '',
      fecha: document.getElementById('sga-fecha')?.value || new Date().toISOString().slice(0, 10),
      fase: fase,
      resultado: resultado,
      nota: resultado,
      notas: notas
    };
    this.seguimientos.push(row);
    this.saveLocal();
    this._apiCreateRow(() => API.createSeguimiento(row), { m: 'createSeguimiento', a: [row] });
    this._regLog('seguimiento', 'Seguimiento de acogida (' + fase + ') de ' + (c.animal || ''), 'seguimiento', row.id);
    finGuardar();
    this.closeFormModal();
    this.viewAcogida(acogidaId, { ready: true });
    this.showSnackbar('Seguimiento de acogida guardado', 'success');
  },

  // Cierre de una acogida: se elige resultado y motivo. La fila no se borra
  // nunca; queda en el historial del animal, de la familia y del listado de
  // acogidas cerradas.
  showCerrarAcogidaForm(id) {
    const c = this._byId(this.acogidas, id);
    if (!c) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); return; }
    if (this._acogidaCerrada(c)) { this.showSnackbar('Este caso ya está cerrado', 'warning'); return; }
    const hoy = new Date().toISOString().slice(0, 10);
    this.showFormModal('Cerrar acogida · ' + (c.animal || ''), `
      <form data-submit="guardarCierreAcogida" data-sarg0="${this._esc(id)}">
        <div class="alert-item info" style="margin-bottom:14px">${Icons.info} <span>El caso <b>no se elimina</b>: quedará en el historial con su resultado y motivo. El animal volverá a <b>Disponible</b> y la familia quedará libre.</span></div>
        <div class="detail-section" style="margin-bottom:12px">
          <div class="detail-field"><div class="detail-question">Animal</div><div class="detail-answer">${this._esc(c.animal || '—')}</div></div>
          <div class="detail-field"><div class="detail-question">Familia</div><div class="detail-answer">${this._esc(c.familia || '—')}</div></div>
          <div class="detail-field"><div class="detail-question">Fase actual</div><div class="detail-answer">${this._esc(this._faseAcogidaLabel(c.fase) || '—')}</div></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label for="ac-cerrar-resultado">Resultado *</label><select id="ac-cerrar-resultado"><option value="finalizada">Finalizada (terminó el periodo)</option><option value="anulada">Anulada (no llegó a producirse)</option></select></div>
          <div class="form-group"><label for="ac-cerrar-fecha">Fecha de cierre</label><input type="date" id="ac-cerrar-fecha" value="${hoy}"></div>
        </div>
        <div class="form-group"><label for="ac-cerrar-motivo">Motivo / observaciones</label><textarea id="ac-cerrar-motivo" rows="3" placeholder="Ej.: fin del periodo acordado, devolución anticipada, cambio de circunstancias..."></textarea><div style="font-size:var(--text-xs);color:var(--gray-500);margin-top:4px">Obligatorio si el caso se anula. Queda guardado en el historial.</div></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">${Icons.check} Cerrar acogida</button></div>
      </form>`);
  },

  async guardarCierreAcogida(e, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const c = this._byId(this.acogidas, id);
    if (!c) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); finGuardar(); return; }
    if (this._acogidaCerrada(c)) { this.showSnackbar('Este caso ya está cerrado', 'warning'); finGuardar(); return; }
    const resultadoRaw = document.getElementById('ac-cerrar-resultado')?.value;
    const resultado = (resultadoRaw === 'anulada' || resultadoRaw === 'cancelada') ? 'anulada' : 'finalizada';
    const motivo = (document.getElementById('ac-cerrar-motivo')?.value || '').trim();
    if (resultado === 'anulada' && !motivo) {
      this.showSnackbar('Indica el motivo de la anulación', 'warning'); finGuardar(); return;
    }
    const fecha = (document.getElementById('ac-cerrar-fecha')?.value || '').trim() || new Date().toISOString().slice(0, 10);
    const busyKey = 'cerrar-acogida:' + id;
    if (!this._busyStart(busyKey)) { finGuardar(); return; }
    this.showLoading();
    try {
      const eraActiva = this._acogidaActiva(c);
      const plazas = this._acogidaPlazas(c);
      const data = {
        fase: 'finalizada',
        estado: resultado,
        desenlace: resultado,
        fin: fecha,
        fecha_cierre: fecha,
        motivo_cierre: motivo
      };
      Object.assign(c, data);
      await this._updateLocalYApi('acogidas', c);
      // Efectos del cierre solo si el caso estaba activo: un caso pendiente no
      // había tocado el animal ni la familia.
      if (eraActiva) {
        const animalesCaso = this._acogidaAnimales(c);
        for (const a of animalesCaso) {
          if (!a || (a.acogida_familia && String(a.acogida_familia) !== String(c.familia_id))) continue;
          // Si estaba solo en acogida vuelve a disponible; si ya estaba
          // disponible (acogida + adopción) se queda así y solo se limpia la
          // familia.
          if (a.estado === 'en_acogida') a.estado = 'disponible';
          a.acogida_familia = '';
          await this._updateLocalYApi('animales', a);
        }
        const fam = c.familia_id ? this._byId(this.familias, c.familia_id) : null;
        if (fam) {
          fam.animales_actuales = Math.max(0, (parseInt(fam.animales_actuales, 10) || 0) - plazas);
          fam.capacidad = this._capacidadFamilia(fam.animales_actuales, fam.max_capacity);
          await this._updateLocalYApi('familias', fam);
        }
      }
      let estadoOk = true;
      if (resultado === 'anulada') {
        await this._rollbackSolicitud(c.solicitud_id);
      } else {
        const sol = this._parseSolicitud(c.solicitud_id);
        if (sol) estadoOk = await this.setEstado(sol.responseId, 'finalizada', sol.surveyId);
      }
      this.saveLocal();
      this.closeFormModal();
      const abierta = this._detailVigente(this._acogidaPageId(), 'acogida:' + id);
      try { await API.dispararDeployAcogida(); } catch (err) { /* throttled */ }
      await this.renderAcogidasActivas(document.getElementById('page-' + this._acogidaPageId()));
      if (abierta) this.viewAcogida(id, { ready: true, page: this._acogidaPageId() });
      this._regLog('acogida', (resultado === 'cancelada' ? 'Acogida cancelada de ' : 'Acogida finalizada de ') + (c.animal || 'animal'), 'acogida', c.id);
      if (!estadoOk) this.showSnackbar('Acogida cerrada, pero no se pudo actualizar el estado de la solicitud.', 'warning');
      else this.showSnackbar(resultado === 'cancelada' ? 'Acogida cancelada: el caso queda en el historial' : 'Acogida finalizada: el caso queda en el historial', 'success');
    } finally {
      finGuardar();
      this._busyEnd(busyKey);
    }
  },

  // Lista de material a partir de las casillas marcadas y del texto de
  // "Otros". Se guarda como lista de nombres; "Otros" solo entra si hay texto.
  _materialAcogidaLista(marcados, otros) {
    const lista = (marcados || []).map(x => String(x == null ? '' : x).trim()).filter(Boolean);
    const o = String(otros == null ? '' : otros).trim();
    if (o && !lista.some(x => x.toLowerCase() === 'otros')) lista.push('Otros');
    return lista;
  },

  // Material vigente del caso: manda lo guardado en la fila de `acogidas`;
  // si no hay nada, lo que quedó en la copia del contrato.
  _acogidaMaterialDatos(caso, guardado) {
    const snap = guardado ? this._contratoAcogidaSnapshot(guardado) : null;
    const crudo = (caso && caso.material !== undefined && caso.material !== '')
      ? caso.material
      : (snap && snap.material);
    // La hoja guarda listas como JSON o como texto separado: se aceptan ambas.
    const lista = Array.isArray(crudo)
      ? crudo
      : String(crudo || '').split(/[|,;]/).map(x => x.trim()).filter(Boolean);
    const texto = caso && caso.material_otros !== undefined && caso.material_otros !== ''
      ? caso.material_otros
      : (snap && snap.material_otros) || '';
    return {
      material: lista.map(x => String(x)),
      otros: String(texto || ''),
      devuelto: !!(caso && (caso.material_devuelto === true || /^(1|si|sí|true|x)$/i.test(String(caso.material_devuelto || '')))),
      devueltoEn: (caso && caso.material_devuelto_en) || '',
      finPrevisto: (caso && caso.fecha_fin_prevista) || (snap && snap.fecha_fin_prevista) || ''
    };
  },

  // Casillas del material prestado dentro del contrato de acogida. Lo que se
  // marca aquí se guarda en el caso y en la copia del contrato, así que el PDF
  // y la ficha no pueden contar cosas distintas.
  _acogidaMaterialEditorHtml(caso, guardado) {
    const T = (typeof AcogidaTextos !== 'undefined') ? AcogidaTextos : null;
    if (!T) return '';
    const m = this._acogidaMaterialDatos(caso, guardado);
    const snap = guardado ? this._contratoAcogidaSnapshot(guardado) : null;
    const fechaContrato = (snap && snap.fecha) || (this._contratoAcogidaDatos ? (this._contratoAcogidaDatos(caso).fecha || '') : '') || '';
    const tiene = n => m.material.some(x => x.toLowerCase() === String(n).toLowerCase());
    const items = (T.material || []).filter(n => n.toLowerCase() !== 'otros');
    const casillas = items.map(n => `<label style="display:flex;align-items:flex-start;gap:6px"><input type="checkbox" value="${this._esc(n)}" ${tiene(n) ? 'checked' : ''}><span>${this._esc(n)}</span></label>`).join('');
    return `<div class="detail-section" style="margin-top:10px">
      <div class="detail-section-title">Material prestado</div>
      <div class="detail-section-note">Marca lo que se entrega con el animal. Sale en el contrato de acogida y sirve para reclamarlo al finalizar.</div>
      <div class="form-row" style="margin-bottom:10px"><div class="form-group"><label for="ac-fecha">Fecha del contrato</label><input type="date" id="ac-fecha" value="${this._esc(fechaContrato)}"></div></div>
      <div id="acogida-material-list" style="display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;font-size:var(--text-sm)">${casillas}</div>
      <div class="form-row" style="margin-top:10px"><div class="form-group"><label for="mat-otros">Otros (detallar)</label><input type="text" id="mat-otros" value="${this._esc(m.otros)}" placeholder="Ej: cama, arnés"></div><div class="form-group"><label for="mat-fin">Devolución prevista</label><input type="date" id="mat-fin" value="${this._esc(m.finPrevisto)}"></div></div>
      <label class="contrato-acepta"><input type="checkbox" id="mat-devuelto" ${m.devuelto ? 'checked' : ''}><span>Material devuelto</span></label>
      <div class="form-row"><div class="form-group"><label for="mat-devuelto-en">Fecha de devolución</label><input type="date" id="mat-devuelto-en" value="${this._esc(m.devueltoEn)}"></div></div>
      <div class="acuerdo-preview-tools">
        <button type="button" class="btn btn-primary btn-sm" data-action="guardarMaterialAcogida" data-arg0="${this._esc(caso.id)}">${Icons.checkCircle} Guardar material</button>
        <span class="acuerdo-preview-hint">Se guarda en el caso y en la copia del contrato.</span>
      </div>
    </div>`;
  },

  async guardarMaterialAcogida(id) {
    const c = this._byId(this.acogidas, id);
    if (!c) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); return; }
    const marcados = [...document.querySelectorAll('#acogida-material-list input[type="checkbox"]:checked')].map(el => el.value);
    const otros = ((this._el('mat-otros') || {}).value || '').trim();
    const devuelto = !!(this._el('mat-devuelto') || {}).checked;
    const devueltoEn = ((this._el('mat-devuelto-en') || {}).value || '').trim();
          const finPrevisto = ((this._el('mat-fin') || {}).value || '').trim();
      const fechaInput = ((this._el('ac-fecha') || {}).value || '').trim();
      const lista = this._materialAcogidaLista(marcados, otros);
    c.material = lista;
    c.material_otros = otros;
    c.material_devuelto = devuelto;
    c.material_devuelto_en = devuelto ? (devueltoEn || new Date().toISOString().slice(0, 10)) : '';
    c.fecha_fin_prevista = finPrevisto;
    const key = 'material-acogida:' + id;
    if (!this._busyStart(key)) return;
    try {
      await this._updateLocalYApi('acogidas', c);
      // La copia guardada del contrato lleva el material: se actualiza para
      // que el PDF reimprimible muestre lo mismo que la ficha.
      const guardado = this._contratoAcogidaDe(id);
      const snapshot = guardado ? this._contratoAcogidaSnapshot(guardado) : null;
      if (snapshot) {
        snapshot.material = lista;
        snapshot.material_otros = otros;
        snapshot.fecha_fin_prevista = finPrevisto;
        if (fechaInput) snapshot.fecha = fechaInput;
        await this._guardarContratoAcogida(c, snapshot);
      }
      this.showSnackbar(devuelto && devueltoEn ? 'Material devuelto guardado' : 'Material de la acogida guardado', 'success');
      this._regLog('acogida', 'Material de acogida actualizado (' + lista.length + ' ítems)', 'acogida', id);
      await this.showContratoAcogida(id);
    } catch (err) {
      this._snackErr(err, 'No se pudo guardar el material: ' + this._errMsg(err));
    } finally {
      this._busyEnd(key);
    }
  },

  // Documento de apoyo para la acogida temporal. Es opcional: no condiciona
  // `avanzarFaseAcogida`. Se genera con los datos actuales y se puede guardar
  // una copia (snapshot) para reimprimirlo mas adelante.
  _contratoAcogidaDatos(c) {
    const caso = c || {};
    const fam = caso.familia_id ? this._byId(this.familias || [], caso.familia_id) : null;
    const sol = this._contratoSolicitudDatos({ solicitud_id: caso.solicitud_id });
    const animal = this._contratoAnimalDatos(null, caso);
    const aViva = caso.animal_id ? this._byId(this.animales || [], caso.animal_id) : null;
    const val = (...xs) => {
      for (const x of xs) {
        if (x !== undefined && x !== null && String(x).trim() !== '') return x;
      }
      return '';
    };
    const hoy = new Date();
    const fechaHoy = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    // La fecha del contrato debe ser la del dia en que se hizo, no la de
    // hoy al regenerar/actualizar: se preserva la del contrato guardado.
    const guardado = this._contratoAcogidaDe ? this._contratoAcogidaDe(caso.id) : null;
    const snapshotGuardado = guardado ? this._contratoAcogidaSnapshot(guardado) : null;
    const fechaContrato = (snapshotGuardado && snapshotGuardado.fecha) || (guardado && guardado.fecha) || '';
    return {
      id: caso.id || '',
      animal_id: caso.animal_id || '',
      familia_id: caso.familia_id || '',
      animal: {
        ...animal,
        nombre: val(animal && animal.nombre, caso.animal),
        // Campos que solo usa el documento de acogida (el de adopción no los pide).
        marcas: val(animal && animal.marcas, aViva && aViva.marcas),
        pasaporte: val(animal && animal.pasaporte, aViva && aViva.pasaporte),
        otros_rasgos: val(animal && animal.otros_rasgos, aViva && aViva.otros_rasgos)
      },
      familia: {
        nombre: val(fam && fam.nombre, caso.familia),
        dni: val(fam && fam.dni, sol.dni),
        nif: val(fam && fam.nif, fam && fam.dni, sol.dni),
        direccion: val(fam && fam.direccion, sol.direccion, sol.domicilio),
        email: val(fam && fam.email, sol.email),
        telefono: val(fam && fam.telefono, sol.telefono),
        ubicacion: val(fam && fam.ubicacion, sol.ciudad),
        poblacion: val(fam && fam.poblacion, fam && fam.ubicacion, sol.ciudad),
        provincia: val(fam && fam.provincia),
        codigo_postal: val(fam && fam.codigo_postal)
      },
      // Material prestado: se guarda con la copia del contrato para poder
      // reclamar la devolución; sin marcar, el documento sale con casillas.
      material: Array.isArray(caso.material) ? caso.material : String(caso.material || '').split(/[|,;]/).map(x => x.trim()).filter(Boolean),
      material_otros: caso.material_otros || '',
      fecha_fin_prevista: caso.fecha_fin_prevista || '',
      inicio: caso.inicio || '',
      fase: caso.fase || '',
      ciudad: val(sol.ciudad, fam && fam.ubicacion),
      fecha: fechaContrato || fechaHoy
    };
  },

  // Copia persistida del contrato. Se guarda en la hoja Contratos como una
  // fila mas (tipo 'acogida'), con el snapshot completo en datos_json.
  _contratoAcogidaDe(acogidaId) {
    return (this.contratos || []).find(c => c && c.tipo === 'acogida' && String(c.acogida_id) === String(acogidaId)) || null;
  },

  _contratoAcogidaSnapshot(contrato) {
    if (!contrato || contrato.tipo !== 'acogida') return null;
    try {
      const datos = typeof contrato.datos_json === 'string' ? JSON.parse(contrato.datos_json) : contrato.datos_json;
      return datos && datos.animal && datos.familia ? datos : null;
    } catch { return null; }
  },

  _contratoAcogidaFila(caso, datos) {
    const existente = this._contratoAcogidaDe(caso.id);
    return {
      id: (existente && existente.id) || ('ctr_acg_' + Date.now().toString(36)),
      tipo: 'acogida',
      acogida_id: caso.id,
      animal_id: caso.animal_id || '',
      familia_id: caso.familia_id || '',
      animal: (datos && datos.animal && datos.animal.nombre) || caso.animal || '',
      familia: (datos && datos.familia && datos.familia.nombre) || caso.familia || '',
      inicio: (datos && datos.inicio) || caso.inicio || '',
      fase: (datos && datos.fase) || caso.fase || '',
      ciudad: (datos && datos.ciudad) || '',
      fecha: (datos && datos.fecha) || '',
      // El PDF escaneado no depende del snapshot: se conserva al reguardar.
      pdf_url: (existente && existente.pdf_url) || '',
      pdf_file_id: (existente && existente.pdf_file_id) || '',
      guardado_en: new Date().toISOString(),
      estado: 'guardado',
      datos_json: JSON.stringify(datos || {})
    };
  },

  async _guardarContratoAcogida(caso, datos) {
    if (!caso || !caso.id) return null;
    if (!this.contratos) this.contratos = [];
    const fila = this._contratoAcogidaFila(caso, datos);
    const prev = this._contratoAcogidaDe(caso.id);
    if (prev) Object.assign(prev, fila);
    else this.contratos.push(fila);
    this.saveLocal();
    this._cacheSet('contratos', this.contratos);
    try {
      const res = await API.createContrato(fila);
      if (prev && res && res.data) Object.assign(prev, res.data);
      return { fila: prev || (res && res.data) || fila, local: false };
    } catch (err) {
      this._enqueueOp({ m: 'createContrato', a: [fila] });
      return { fila: prev || fila, local: true, err };
    }
  },

  async guardarContratoAcogida(id) {
    const key = 'contrato-acogida:' + id;
    if (!this._busyStart(key)) return;
    try {
      await this._ensureListas(['contratos']);
      const c = this._byId(this.acogidas, id);
      if (!c) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); return; }
      const datos = this._contratoAcogidaDatos(c);
      const fechaInput = ((this._el('ac-fecha') || {}).value || '').trim();
      if (fechaInput) datos.fecha = fechaInput;
      const prev = this._contratoAcogidaDe(id);
      const prevDatos = prev ? this._contratoAcogidaSnapshot(prev) : null;
      const foto = (datos.animal && datos.animal.foto) || (prevDatos && prevDatos.animal && prevDatos.animal.foto) || '';
      if (!foto) {
        this.showSnackbar('El contrato de acogida debe incluir una foto: súbela en el bloque del animal y pulsa Guardar foto y nombre.', 'warning');
        const inp = this._el('ac-animal-foto');
        if (inp) inp.focus();
        return;
      }
      datos.animal = Object.assign({}, datos.animal, { foto });
      const res = await this._guardarContratoAcogida(c, datos);
      if (!res) return;
      if (res.local) this._snackErr(res.err, 'Contrato guardado en este dispositivo; se sincronizará al volver la conexión.');
      else this.showSnackbar('Datos del contrato guardados', 'success');
      this._regLog('contrato', 'Contrato de acogida guardado para ' + (c.animal || ''), 'contrato', res.fila.id);
      await this.showContratoAcogida(id);
    } finally {
      this._busyEnd(key);
    }
  },

  async actualizarContratoAcogida(id) {
    if (!this._byId(this.acogidas, id)) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); return; }
    if (!(await this._confirm('Actualizar la copia guardada? Se reemplazaran los datos del contrato por los actuales.', 'Actualizar contrato'))) return;
    await this.guardarContratoAcogida(id);
  },

  // Corrige el nombre o sube la foto del animal desde el contrato de acogida.
  // Se guarda en la ficha, en el caso y en la copia del contrato.
  async guardarIdentidadContratoAcogida(id) {
    const key = 'identidad-acogida:' + id;
    if (!this._busyStart(key)) return;
    try {
      const c = this._byId(this.acogidas, id);
      if (!c) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); return; }
      const guardado = this._contratoAcogidaDe(id);
      const snapshot = guardado ? this._contratoAcogidaSnapshot(guardado) : null;
      const live = this._contratoAcogidaDatos(c);
      const datos = snapshot || live;
      const identidad = await this._aplicarIdentidadAnimalContrato({
        animalId: c.animal_id || '',
        acogidaId: id,
        // Sin `prefix` se leian los campos `ct-animal` (los de adopcion):
        // raza, edad, sexo y microchip no se guardaban en la acogida.
        prefix: 'ac-animal',
        nombre: (this._el('ac-animal-nombre') || {}).value || (datos.animal && datos.animal.nombre) || c.animal,
        raza: (this._el('ac-animal-raza') || {}).value || (datos.animal && datos.animal.raza) || '',
        edad: (this._el('ac-animal-edad') || {}).value || (datos.animal && datos.animal.edad) || '',
        sexo: (this._el('ac-animal-sexo') || {}).value || (datos.animal && datos.animal.sexo) || '',
        microchip: (this._el('ac-animal-microchip') || {}).value || (datos.animal && datos.animal.microchip) || '',
        actualizarFicha: !!(this._el('ac-animal-actualizar') || {}).checked,
        fotoActual: (datos.animal && datos.animal.foto) || (live.animal && live.animal.foto) || '',
        fotoFile: ((this._el('ac-animal-foto') || {}).files || [])[0] || null
      });
      const nuevos = Object.assign({}, datos, {
        animal: Object.assign({}, datos.animal || {}, { nombre: identidad.nombre, foto: identidad.foto, raza: identidad.raza || (datos.animal && datos.animal.raza), edad: identidad.edad || (datos.animal && datos.animal.edad), sexo: identidad.sexo || (datos.animal && datos.animal.sexo), microchip: identidad.microchip || (datos.animal && datos.animal.microchip) })
      });
      const fechaInputIdentidad = ((this._el('ac-fecha') || {}).value || '').trim();
      if (fechaInputIdentidad) nuevos.fecha = fechaInputIdentidad;
      const res = await this._guardarContratoAcogida(c, nuevos);
      if (res && res.local) this._snackErr(res.err, 'Datos guardados en este dispositivo; se sincronizaran al volver la conexion.');
      else this.showSnackbar('Foto y nombre guardados en el contrato y en la ficha', 'success');
      this._regLog('contrato', 'Identidad del animal actualizada en contrato de acogida de ' + identidad.nombre, 'contrato', res && res.fila ? res.fila.id : '');
      await this.showContratoAcogida(id);
    } catch (err) {
      this._snackErr(err, 'No se pudieron guardar los datos del animal: ' + this._errMsg(err));
    } finally {
      this._busyEnd(key);
    }
  },

  async showContratoAcogida(id) {
    const inicial = this._byId(this.acogidas, id);
    if (!inicial) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); return; }
    const sol = this._parseSolicitud(inicial.solicitud_id);
    await Promise.all([
      this._ensureListas(['animales', 'familias', 'contratos']),
      // El DNI, domicilio y ciudad suelen venir de la encuesta de acogida;
      // se cargan si esta pantalla se abrio antes que Encuestas.
      sol ? this._loadResponses(sol.surveyId).catch(() => {}) : Promise.resolve()
    ]);
    const c = this._byId(this.acogidas, id);
    if (!c) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); return; }
    if (typeof PdfExport === 'undefined' || typeof PdfExport._contratoAcogidaBody !== 'function') {
      this.showSnackbar('No se pudo preparar el contrato de acogida.', 'warning');
      return;
    }
    const guardado = this._contratoAcogidaDe(c.id);
    const snapshot = guardado ? this._contratoAcogidaSnapshot(guardado) : null;
    const live = this._contratoAcogidaDatos(c);
    const datos = snapshot || live;
    // Una copia antigua puede no tener foto: se completa con la ficha viva
    // para que el documento y el editor siempre muestren una imagen.
    const animalContrato = Object.assign({}, datos.animal || {}, {
      nombre: (datos.animal && datos.animal.nombre) || live.animal.nombre || c.animal || '',
      foto: (datos.animal && datos.animal.foto) || live.animal.foto || ''
    });
    const datosContrato = Object.assign({}, datos, { animal: animalContrato });
    const body = PdfExport._contratoAcogidaBody(datosContrato, 'assets/contratos/logo-nebak-horizontal.jpg');
    const fechaGuardado = snapshot ? this._fmtFecha(guardado.guardado_en || guardado.fecha) : '';
    const hint = snapshot
      ? `Copia guardada${fechaGuardado && fechaGuardado !== '—' ? ' el ' + this._esc(fechaGuardado) : ''}. El PDF se genera con estos datos aunque cambie la ficha; usa Actualizar copia para reemplazarlos.`
      : 'Documento de apoyo para firmar en papel. Guarda una copia de los datos para poder regenerarlo mas adelante; al descargar el PDF tambien se guarda.';
    const acciones = snapshot
      ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="actualizarContratoAcogida" data-arg0="${this._esc(c.id)}">${Icons.refresh} Actualizar copia</button>
         <button type="button" class="btn btn-primary btn-sm" data-action="descargarContratoAcogida" data-arg0="${this._esc(c.id)}">${Icons.download} Descargar PDF</button>`
      : `<button type="button" class="btn btn-primary btn-sm" data-action="guardarContratoAcogida" data-arg0="${this._esc(c.id)}">${Icons.checkCircle} Guardar contrato</button>
         <button type="button" class="btn btn-outline-green btn-sm" data-action="descargarContratoAcogida" data-arg0="${this._esc(c.id)}">${Icons.download} Descargar PDF</button>`;
    const pdfFirmado = snapshot ? `<div class="detail-field" style="margin:10px 0"><div class="detail-question">PDF firmado</div><div class="detail-answer"><span class="acuerdo-preview-hint">Escanea el papel firmado y adjúntalo: se guarda privado en Drive.</span>
        <div class="acuerdo-preview-btns">
          ${guardado.pdf_url ? `<a class="btn btn-outline-green btn-sm" href="${this._esc(guardado.pdf_url)}" target="_blank" rel="noopener noreferrer">${Icons.eye} Abrir PDF firmado</a>` : ''}
          <label class="btn btn-outline-green btn-sm">${Icons.fileText} ${guardado.pdf_url ? 'Cambiar PDF firmado' : 'Adjuntar PDF firmado'}<input type="file" accept="application/pdf" data-change="subirPdfFirmado" data-cpass="el" data-carg0="${this._esc(guardado.id)}" hidden></label>
        </div></div></div>` : '';
    this.showInfoModal('Contrato de acogida · ' + (c.animal || 'animal'), `
      <div class="acuerdo-preview-actions">
        <span class="acuerdo-preview-chip">Opcional</span>
        <span class="acuerdo-preview-chip ${snapshot ? 'is-saved' : 'is-unsaved'}">${snapshot ? 'Guardado' : 'Sin guardar'}</span>
        <span class="acuerdo-preview-hint">${hint}</span>
        <div class="acuerdo-preview-btns">${acciones}</div>
      </div>
      ${pdfFirmado}
      ${this._contratoAnimalEditorHtml({ prefix: 'ac-animal', nombre: animalContrato.nombre, foto: animalContrato.foto, raza: animalContrato.raza || '', edad: animalContrato.edad || '', sexo: animalContrato.sexo || '', microchip: animalContrato.microchip || '' })}
      <div class="acuerdo-preview-tools">
        <button type="button" class="btn btn-primary btn-sm" data-action="guardarIdentidadContratoAcogida" data-arg0="${this._esc(c.id)}">${Icons.checkCircle} Guardar foto y nombre</button>
        <span class="acuerdo-preview-hint">Se guardan en la ficha del animal y en la copia del contrato.</span>
      </div>
      ${this._acogidaMaterialEditorHtml(c, guardado)}
      <div class="acuerdo-preview"><div class="contrato-doc">${body}</div></div>`);
  },

  descargarContratoAcogida(id) {
    const c = this._byId(this.acogidas, id);
    if (!c) { this.showSnackbar('Caso de acogida no encontrado. Recarga la lista.', 'warning'); return; }
    // Igual que en adopción: si el contrato tiene un PDF firmado, se descarga
    // ese archivo en vez de regenerar el documento.
    const conPdf = this._contratoAcogidaDe(id);
    if (conPdf && (conPdf.pdf_file_id || conPdf.pdf_url)) {
      this._descargarPdfContrato(conPdf, this._nombrePdfContrato(c.animal, conPdf.familia || c.familia, conPdf.fecha || this._hoyInput()));
      return;
    }
    if (typeof PdfExport === 'undefined' || typeof PdfExport.exportContratoAcogida !== 'function') {
      this.showSnackbar('No se pudo preparar el PDF del contrato.', 'warning');
      return;
    }
    // La apertura de la ventana de impresion debe ocurrir en el mismo gesto
    // del usuario; no esperamos red aqui. La copia local se guarda antes de
    // que termine la peticion y la cola offline la sincroniza si falla.
    const guardado = this._contratoAcogidaDe(id);
    const snapshot = guardado ? this._contratoAcogidaSnapshot(guardado) : null;
    const live = this._contratoAcogidaDatos(c);
    const datos = snapshot || live;
    const fechaInputDescarga = ((typeof document !== 'undefined' && document.getElementById('ac-fecha')) ? document.getElementById('ac-fecha').value : '').trim();
    if (fechaInputDescarga && datos) datos.fecha = fechaInputDescarga;
    if (snapshot) {
      datos.animal = Object.assign({}, datos.animal || {}, {
        nombre: (datos.animal && datos.animal.nombre) || live.animal.nombre || c.animal || '',
        foto: (datos.animal && datos.animal.foto) || live.animal.foto || ''
      });
    }
    const foto = (datos.animal && datos.animal.foto) || '';
    if (!foto) {
      this.showSnackbar('El contrato de acogida debe incluir una foto: súbela en el bloque del animal y pulsa Guardar foto y nombre.', 'warning');
      return;
    }
    datos.animal = Object.assign({}, datos.animal, { foto });
    if (!snapshot) {
      this._guardarContratoAcogida(c, datos).then(res => {
        if (res && res.local) this._snackErr(res.err, 'Contrato generado; la copia se sincronizará al volver la conexión.');
      }).catch(() => {});
    }
    PdfExport.exportContratoAcogida(datos);
  },

  // Los casos de acogida no se borran desde la interfaz: se cierran con
  // `showCerrarAcogidaForm` y quedan como historial del animal y de la familia.
  // El endpoint `delete-acogida` se conserva solo para reparaciones manuales.

  // ==================== ADOPCIONES · HUB ====================
  async renderAdopcionesHub(el) {
    await Promise.all([
      this._loadList('adopciones', () => API.getAdopciones()),
      this._ensureListas(['contratos', 'animales', 'seguimientos'])
    ]);
    const all = this.adopciones || [];
    const activos = all.filter(p => !this._adopcionCerrada(p));
    const historicos = all.filter(p => this._adopcionCerrada(p) && p.desenlace !== 'anulado');
    const anulados = all.filter(p => p.desenlace === 'anulado');
    const finalizados = historicos.filter(p => p.desenlace === 'finalizada').length;
    const devueltos = historicos.filter(p => p.desenlace === 'devuelto').length;
    const fases = this._fasesAdopcion();
    const colores = ['#9aa0a6', '#3498db', '#8b5cf6', '#f39c12', '#0ea5e9', '#1FC95B', '#0A431E'];
    const stages = fases.map((f, i) => [f, activos.filter(p => p.fase === f).length, colores[i] || '#9aa0a6']);
    const serie = this._seriePorFecha(all, p => p.fecha);
    const totalSerie = serie.reduce((n, b) => n + b.count, 0);
    const mes = this._cuentaMes(all, p => p.fecha);
    const avisos = this._adopcionAvisos(4);
    const recientes = activos.slice().sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || ''))).slice(0, 4);
    const recientesHtml = recientes.map(p => `<div class="dash-action" role="button" tabindex="0" data-action="openAdopcionFicha" data-arg0="${this._esc(p.id)}">
      <span class="dash-action-icon">${Icons.heart}</span>
      <span class="dash-action-main"><span class="dash-action-title">${this._esc(p.animal || 'Proceso')}</span><span class="dash-action-sub">${this._esc(p.adoptante || 'Sin adoptante')} · ${this._esc(p.fase || '')}</span></span>
      <span class="dash-action-meta"><span class="estado-badge ${p.fase === 'Contrato' ? 'en_proceso' : 'pendiente'}">${this._esc(p.fase || '—')}</span></span><span class="dash-action-chevron">${Icons.chevronRight}</span>
    </div>`).join('');
    const accesos = `
      <a class="hub-card" href="#adopciones-activas"><div class="hub-card-icon">${Icons.activity}</div><div class="hub-card-body"><div class="hub-card-title">Activos</div><div class="hub-card-meta">${activos.length} procesos en curso</div></div><span class="hub-card-chevron">${Icons.chevronRight}</span></a>
      <a class="hub-card" href="#adopciones-historicas"><div class="hub-card-icon">${Icons.clock}</div><div class="hub-card-body"><div class="hub-card-title">Históricos</div><div class="hub-card-meta">${finalizados} finalizados · ${devueltos} devueltos</div></div><span class="hub-card-chevron">${Icons.chevronRight}</span></a>
      <a class="hub-card" href="#adopciones-anuladas"><div class="hub-card-icon">${Icons.ban}</div><div class="hub-card-body"><div class="hub-card-title">Anulados</div><div class="hub-card-meta">${anulados.length} casos anulados</div></div><span class="hub-card-chevron">${Icons.chevronRight}</span></a>`;
    el.innerHTML = `<div class="page-list-container hub-dashboard">
      ${this._screenHead({
        eyebrow: 'Adopciones',
        title: 'Gestión de adopciones',
        sub: 'Embudo completo: solicitudes, entregas, seguimiento y cierres.',
        pills: [
          this._screenPill(activos.length, 'activos', activos.length ? 'live' : ''),
          this._screenPill(historicos.length, 'históricos'),
          this._screenPill(anulados.length, 'anulados', anulados.length ? 'warn' : '')
        ]
      })}
      <div class="dash-kpis">
        <div class="dash-kpi dash-kpi--static">
          <span class="dash-kpi-top"><span class="dash-kpi-icon green">${Icons.activity}</span><span class="dash-delta flat">en curso</span></span>
          <span class="dash-kpi-value">${activos.length}</span>
          <span class="dash-kpi-label">Procesos activos</span>
          <span class="dash-kpi-foot">${activos.filter(p => p.fase === 'Prueba').length} en prueba · ${activos.filter(p => p.fase === 'Seguimiento').length} en seguimiento</span>
        </div>
        <div class="dash-kpi dash-kpi--static">
          <span class="dash-kpi-top"><span class="dash-kpi-icon blue">${Icons.trendingUp}</span><span class="dash-delta ${this._deltaInfo(mes.cur, mes.prev).cls}">${this._deltaInfo(mes.cur, mes.prev).text}</span></span>
          <span class="dash-kpi-value">${mes.cur}</span>
          <span class="dash-kpi-label">Altas este mes</span>
          <span class="dash-kpi-foot">${mes.prev} el mes pasado</span>
        </div>
        <div class="dash-kpi dash-kpi--static">
          <span class="dash-kpi-top"><span class="dash-kpi-icon green">${Icons.checkCircle}</span><span class="dash-delta flat">histórico</span></span>
          <span class="dash-kpi-value">${historicos.length}</span>
          <span class="dash-kpi-label">Procesos históricos</span>
          <span class="dash-kpi-foot">${finalizados} finalizados · ${devueltos} devueltos</span>
        </div>
        <div class="dash-kpi dash-kpi--static">
          <span class="dash-kpi-top"><span class="dash-kpi-icon orange">${Icons.ban}</span><span class="dash-delta flat">cerrados</span></span>
          <span class="dash-kpi-value">${anulados.length}</span>
          <span class="dash-kpi-label">Procesos anulados</span>
          <span class="dash-kpi-foot">${totalSerie} procesos en 12 meses</span>
        </div>
      </div>
      <div class="dash-grid">
        <section class="dash-panel dash-panel--wide">
          <header class="dash-panel-head"><div><h3 class="dash-panel-title">Altas de procesos</h3><p class="dash-panel-sub">Últimos 12 meses</p></div><span class="dash-panel-total">${totalSerie}<small>procesos</small></span></header>
          <div class="dash-chart">${this._chartSvg(serie, { unit: 'proceso', plural: 'procesos', label: 'Procesos de adopción iniciados en los últimos 12 meses' })}</div>
        </section>
        <section class="dash-panel">
          <header class="dash-panel-head"><div><h3 class="dash-panel-title">Procesos activos por fase</h3><p class="dash-panel-sub">${activos.length} en curso</p></div></header>
          <div class="dash-donut-wrap">
            <div class="dash-donut" style="background:${this._donaGradiente(stages)}" role="img" aria-label="Distribución de procesos activos por fase">
              <div class="dash-donut-hole"><span class="dash-donut-value">${activos.length}</span><span class="dash-donut-label">activos</span></div>
            </div>
            <ul class="dash-legend">${stages.map(([label, n, color]) => `<li class="dash-legend-item"><span class="dash-legend-dot" style="background:${color}"></span><span class="dash-legend-label">${this._esc(label)}</span><span class="dash-legend-value">${n}</span></li>`).join('')}</ul>
          </div>
        </section>
        <section class="dash-panel dash-panel--full">
          <header class="dash-panel-head"><div><h3 class="dash-panel-title">Pruebas y seguimiento</h3><p class="dash-panel-sub">Avisos de los procesos abiertos</p></div><a class="dash-panel-link" href="#adopciones-activas">Ver activos ${Icons.chevronRight}</a></header>
          <div class="dash-actions">${this._adopcionAvisosHtml(avisos)}</div>
        </section>
        <section class="dash-panel dash-panel--full">
          <header class="dash-panel-head"><div><h3 class="dash-panel-title">Accesos</h3><p class="dash-panel-sub">Procesos por estado</p></div></header>
          <div class="hub-grid hub-panel-grid">${accesos}</div>
        </section>
        <section class="dash-panel dash-panel--full">
          <header class="dash-panel-head"><div><h3 class="dash-panel-title">Últimos procesos activos</h3><p class="dash-panel-sub">Casos abiertos recientes</p></div><a class="dash-panel-link" href="#adopciones-activas">Ver todos ${Icons.chevronRight}</a></header>
          <div class="dash-actions">${recientesHtml || `<div class="dash-action-empty">Sin procesos activos ahora mismo.</div>`}</div>
        </section>
      </div>
    </div>`;
  },

  // ==================== ADOPCIONES CRUD ====================
  async renderAdopciones(el) {
    const id = el && el.id;
    const modo = id === 'page-adopciones-historicas' ? 'historicos' : id === 'page-adopciones-anuladas' ? 'anulados' : 'activos';
    return this.renderAdopcionesLista(el, modo);
  },

  async renderAdopcionesLista(el, modo) {
    await Promise.all([
      this._loadList('adopciones', () => API.getAdopciones()),
      this._ensureListas(['contratos', 'animales'])
    ]);
    const cfg = {
      activos: {
        page: 'adopciones-activas', eyebrow: 'Adopciones', title: 'Adopciones activas',
        sub: 'Casos abiertos: de la solicitud a la entrega y el seguimiento.',
        empty: 'Sin procesos activos', emptySub: 'Las solicitudes aprobadas aparecen aquí al asignarles un animal.'
      },
      historicos: {
        page: 'adopciones-historicas', eyebrow: 'Historial', title: 'Adopciones históricas',
        sub: 'Procesos finalizados y devueltos que se conservan como trazabilidad.',
        empty: 'Sin procesos históricos', emptySub: 'Cuando cierres una adopción aparecerá aquí.'
      },
      anulados: {
        page: 'adopciones-anuladas', eyebrow: 'Historial', title: 'Adopciones anuladas',
        sub: 'Casos anulados con su motivo, conservados para consulta.',
        empty: 'Sin procesos anulados', emptySub: 'Los casos anulados no se borran: quedan en el historial.'
      }
    }[modo] || null;
    if (!cfg) return this.renderAdopcionesLista(el, 'activos');
    this._adopcionPage = cfg.page;
    this._adopcionModo = modo;
    const all = this.adopciones || [];
    const activos = all.filter(p => !this._adopcionCerrada(p));
    const historicos = all.filter(p => this._adopcionCerrada(p) && p.desenlace !== 'anulado');
    const anulados = all.filter(p => p.desenlace === 'anulado');
    const lista = modo === 'activos' ? activos : (modo === 'historicos' ? historicos : anulados);
    const fases = this._fasesAdopcion();
    const pipeline = modo === 'activos' ? `<div class="card pipeline-card" style="margin-bottom:16px"><div class="card-body">
      <div class="pipeline" role="list" aria-label="Procesos por fase">${fases.map(f => {
        const count = activos.filter(p => p.fase === f).length;
        return `<div class="pipeline-step${count ? ' is-active' : ''}" role="listitem"><span class="pipeline-value">${count}</span><span class="pipeline-label">${this._esc(f)}</span></div>`;
      }).join('')}</div>
    </div></div>` : '';
    const pills = modo === 'activos'
      ? [
        this._screenPill(activos.length, 'activos', activos.length ? 'live' : ''),
        this._screenPill(activos.filter(p => p.fase === 'Prueba').length, 'en prueba'),
        this._screenPill(activos.filter(p => p.fase === 'Seguimiento').length, 'en seguimiento')
      ]
      : [
        this._screenPill(lista.length, modo === 'historicos' ? 'históricos' : 'anulados'),
        this._screenPill(all.length, 'procesos en total'),
        this._screenPill(activos.length, 'activos')
      ];
    const accion = modo === 'activos'
      ? `<button type="button" class="btn btn-primary btn-sm" data-action="showNuevaAdopcionPaso1">${Icons.plus} Nueva</button>`
      : `<a class="btn btn-outline-green btn-sm" href="#adopciones-activas">Ver activos ${Icons.arrowRight}</a>`;
    el.innerHTML = `
      <div class="page-list-container">
        ${this._screenHead({ eyebrow: cfg.eyebrow, title: cfg.title, sub: cfg.sub, pills })}
        <div class="list-header screen-list-head"><span class="response-count" aria-live="polite" aria-atomic="true">${lista.length} procesos</span>${accion}</div>
        ${pipeline}
        <div id="adopciones-form-container"></div>
        <div class="response-list">${lista.length ? lista.map(p => this._adopcionCardHtml(p, cfg.page)).join('') : `<div class="empty-state empty-state-illustrated" style="grid-column:1/-1"><div class="empty-state-icon">${Icons.heart}</div><h3>${cfg.empty}</h3><p>${cfg.emptySub}</p></div>`}</div>
      </div>
      <div class="page-detail-container"></div>`;
    this._animaListado(el.querySelector('.response-list'));
  },

  // Tarjeta de proceso con foto del animal, estado del contrato y progreso.
  _adopcionCardHtml(p, pageId) {
    const detallePagina = pageId || this._adopcionPage || 'adopciones-activas';
    const av = p.animal_id ? this._byId(this.animales || [], p.animal_id) : null;
    const foto = av ? this._fotoSrc(av, 'w200') : '';
    const ct = this._contratoDeAdopcion(p.id);
    const prog = this._faseProgreso(p);
    const finalizada = p.desenlace === 'finalizada';
    const faseCls = finalizada ? 'aprobada' : ((p.desenlace === 'devuelto' || p.desenlace === 'anulado') ? 'descartada' : (p.fase === 'Contrato' ? 'en_proceso' : 'pendiente'));
    return `<div class="response-card proceso-card" role="button" tabindex="0" data-action="viewAdopcion" data-arg0="${p.id}" data-arg1="${this._esc(detallePagina)}">
      <div class="response-card-header">
        <div class="response-avatar proceso-avatar">${foto ? `<img loading="lazy" src="${this._esc(foto)}" alt="${this._esc(p.animal)}">` : Icons.heart}</div>
        <div class="response-info">
          <div class="response-name">${this._esc(p.animal)} <span class="estado-badge ${faseCls}">${this._esc(p.fase)}</span>${ct && this._faseIdx(p.fase) >= this._faseIdx('Contrato') ? ' <span class="estado-badge aprobada">Contrato</span>' : ''}${p.desenlace === 'devuelto' ? ' <span class="estado-badge descartada">Devuelto</span>' : ''}${p.desenlace === 'anulado' ? ' <span class="estado-badge descartada">Anulado</span>' : ''}${finalizada ? ' <span class="estado-badge aprobada">Finalizada</span>' : ''}${p.contrato_cedido_ayuntamiento && p.desenlace === 'finalizada' ? ' <span class="estado-badge aprobada">Cedida al Ayto.</span>' : ''}</div>
          <div class="response-email">${this._esc(p.adoptante)}</div>
          <div class="proceso-progress" aria-hidden="true"><span style="width:${prog.pct}%"></span></div>
        </div>
        <div class="response-date">${this._esc(this._fmtFecha(p.fecha))}<small>${prog.idx + 1}/${prog.total}</small></div>
      </div>
    </div>`;
  },

  // Alta guiada: primero se pregunta si la persona ya rellenó un cuestionario.
  // Con cuestionario se reutilizan sus datos y solo hay que elegir animal; sin
  // él se abre el formulario en blanco con el animal vinculable por buscador.
  showNuevaAdopcionPaso1() {
    this.showFormModal('Nueva adopción', `
      <div class="adopcion-paso">
        <p class="adopcion-paso-intro">¿La persona adoptante ya rellenó el cuestionario de pre-adopción?</p>
        <div class="adopcion-eleccion">
          <button type="button" class="adopcion-opcion" data-action="showAdopcionCuestionarios">
            <span class="adopcion-opcion-icon">${Icons.clipboard}</span>
            <span class="adopcion-opcion-title">Sí, tiene cuestionario</span>
            <span class="adopcion-opcion-text">Búscalo por nombre o email, elige el animal y el formulario se rellena con sus datos.</span>
          </button>
          <button type="button" class="adopcion-opcion" data-action="showAdopcionManual">
            <span class="adopcion-opcion-icon">${Icons.pencil}</span>
            <span class="adopcion-opcion-title">No, rellenar a mano</span>
            <span class="adopcion-opcion-text">Abre el formulario en blanco para una persona que no está en los cuestionarios.</span>
          </button>
        </div>
      </div>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button></div>`);
  },

  async showAdopcionCuestionarios() {
    await Promise.all([
      this._loadResponses('pre-adopcion-perros'),
      this._loadResponses('pre-adopcion-gatos')
    ]).catch(() => {});
    this.showFormModal('Buscar cuestionario', `
      <div class="adopcion-cuestionarios">
        <div class="adopcion-buscador">${Icons.search}
          <input type="search" id="adop-cuestionario-buscar" class="form-input" placeholder="Buscar por nombre o email" autocomplete="off" aria-label="Buscar cuestionario por nombre o email" aria-controls="adop-cuestionarios-lista" data-input="filtrarCuestionariosAdopcion">
        </div>
        <div class="adopcion-cuestionarios-lista" id="adop-cuestionarios-lista">${this._cuestionariosAdopcionHtml('')}</div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline-green" data-action="showNuevaAdopcionPaso1">Volver</button>
        <button type="button" class="btn btn-sm" data-action="closeFormModal">Cancelar</button>
      </div>`);
  },

  _normBusqueda(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  },

  _cuestionariosAdopcionHtml(q) {
    const etiquetas = { 'pre-adopcion-perros': 'Pre-adopción perros', 'pre-adopcion-gatos': 'Pre-adopción gatos' };
    const peso = { aprobada: 0, en_proceso: 1, pendiente: 2, descartada: 3 };
    const qn = this._normBusqueda(q);
    const filas = [];
    Object.keys(etiquetas).forEach(sid => {
      (this.responses[sid] || []).forEach(r => {
        const nombre = ((r.nombre || '') + ' ' + (r.apellidos || '')).trim();
        const email = String(r.email || '').trim();
        if (!nombre && !email) return;
        if (qn && !this._normBusqueda(nombre + ' ' + email).includes(qn)) return;
        filas.push({ sid, etiqueta: etiquetas[sid], r, nombre, email, estado: this.getEstado(r.id, sid) });
      });
    });
    filas.sort((a, b) => (peso[a.estado] ?? 9) - (peso[b.estado] ?? 9) || (Date.parse(b.r.fecha_creacion || '') || 0) - (Date.parse(a.r.fecha_creacion || '') || 0));
    if (!filas.length) {
      return `<div class="adopcion-cuestionarios-vacio">${Icons.search}<span>${qn ? 'Ningún cuestionario coincide con la búsqueda.' : 'No hay cuestionarios cargados.'}</span></div>`;
    }
    return `<div class="adopcion-cuestionarios-count">${filas.length} cuestionario${filas.length === 1 ? '' : 's'}</div>` + filas.map(f => {
      const inicial = (f.nombre.charAt(0) || '?').toUpperCase();
      return `<button type="button" class="adopcion-cuestionario" data-action="elegirCuestionarioAdopcion" data-arg0="${this._esc(f.sid)}" data-arg1="${this._esc(String(f.r.id))}">
        <span class="adopcion-cuestionario-avatar" aria-hidden="true">${this._esc(inicial)}</span>
        <span class="adopcion-cuestionario-info">
          <span class="adopcion-cuestionario-nombre">${this._esc(f.nombre || '(sin nombre)')} <span class="estado-badge ${this._estadoCls(f.estado)}">${this._estadoLabel(f.estado)}</span></span>
          <span class="adopcion-cuestionario-meta">${this._esc(f.email || 'Sin email')} · ${this._esc(f.etiqueta)}${f.r.fecha_creacion ? ' · ' + this._fmtFecha(f.r.fecha_creacion) : ''}</span>
        </span>
        <span class="adopcion-cuestionario-go" aria-hidden="true">${Icons.chevronRight}</span>
      </button>`;
    }).join('');
  },

  filtrarCuestionariosAdopcion(input) {
    const lista = document.getElementById('adop-cuestionarios-lista');
    if (!lista) return;
    lista.innerHTML = this._cuestionariosAdopcionHtml(input ? input.value : '');
  },

  elegirCuestionarioAdopcion(surveyId, responseId) {
    const r = (this.responses[surveyId] || []).find(x => String(x.id) === String(responseId));
    if (!r) { this.showSnackbar('Cuestionario no encontrado', 'warning'); return; }
    this._adopcionSolicitud = { surveyId, responseId: r.id };
    this.showAdopcionAnimalPaso();
  },

  async showAdopcionAnimalPaso() {
    const sol = this._adopcionSolicitud;
    if (!sol) { this.showAdopcionCuestionarios(); return; }
    await this._ensureListas(['animales']).catch(() => {});
    const r = (this.responses[sol.surveyId] || []).find(x => String(x.id) === String(sol.responseId));
    if (!r) { this.showAdopcionCuestionarios(); return; }
    const nombre = ((r.nombre || '') + ' ' + (r.apellidos || '')).trim();
    this.showFormModal('Elegir animal' + (nombre ? ' · ' + nombre : ''), `
      <p class="adopcion-paso-intro"><b>${this._esc(nombre || 'Solicitud')}</b>${r.email ? ' · ' + this._esc(r.email) : ''}<br>Cuestionario de pre-adopción. Elige el animal que se lleva.</p>
      <div class="adopcion-animal-paso">${this._adopcionAnimalPickerHtml()}</div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline-green" data-action="showAdopcionCuestionarios">Volver</button>
        <button type="button" class="btn btn-primary" data-action="abrirAdopcionConCuestionario" disabled>Continuar</button>
      </div>`);
  },

  _animalOpcionLabel(a) {
    const detalle = [a.especie, a.raza].filter(Boolean).join(' · ') || 'Sin datos';
    return (this._esPrioritario(a) ? 'URGENTE · ' : '') + a.nombre + ' (' + detalle + ')';
  },

  // Picker reutilizado en el alta de adopción: animal disponible (o el ya
  // vinculado al editar), con buscador por nombre, raza, especie o camada.
  _adopcionAnimalPickerHtml(data) {
    const actual = String(data?.animal_id || '');
    const disp = this._ordenaUrgentes((this.animales || []).filter(a => a.estado === 'disponible' || String(a.id) === actual));
    const hidden = `<input type="hidden" id="ad-animal-id" value="${this._esc(actual)}">`;
    if (!disp.length) {
      return hidden + `<div class="animal-picker-vacio">${Icons.info || ''}<span>No hay animales disponibles para vincular. Puedes escribir el nombre a mano.</span></div>`;
    }
    const elegido = actual ? this._byId(this.animales, actual) : null;
    return hidden + `<div class="animal-picker" data-picker-key="adopcion">
      <div class="animal-picker-search">${Icons.search}
        <input type="search" id="ad-animal-buscar" class="form-input" placeholder="Buscar por nombre, raza, especie o camada" autocomplete="off" aria-label="Buscar animal del sistema" aria-controls="ad-animal-opciones" aria-expanded="false" data-input="filtrarAnimalAdopcion" data-focus="abrirPickerAnimalAdopcion" data-action="abrirPickerAnimalAdopcion">
      </div>
      <div class="animal-picker-list" id="ad-animal-opciones" role="listbox" aria-label="Animales disponibles" hidden>
        ${disp.map(a => { const on = String(a.id) === actual; return `<button type="button" class="animal-picker-option${on ? ' is-selected' : ''}" role="option" aria-selected="${on ? 'true' : 'false'}" data-action="elegirAnimalAdopcion" data-arg0="${this._esc(a.id)}" data-buscar="${this._esc(this._animalOpcionLabel(a).toLowerCase())}"><span class="animal-picker-option-label">${this._esc(this._animalOpcionLabel(a))}</span><span class="animal-picker-option-check" aria-hidden="true">${Icons.check}</span></button>`; }).join('')}
      </div>
      <div class="animal-picker-empty" hidden>Sin coincidencias. Prueba con otro nombre, raza o camada.</div>
      <div class="animal-picker-foot"><span class="animal-picker-elegido" id="ad-animal-elegido">${elegido ? 'Vinculado: ' + this._esc(elegido.nombre) : 'Ningún animal vinculado'}</span><span>${disp.length} disponibles</span></div>
    </div>`;
  },

  abrirPickerAnimalAdopcion(input) {
    const lista = document.getElementById('ad-animal-opciones');
    if (lista) lista.hidden = false;
    const buscador = input || document.getElementById('ad-animal-buscar');
    if (buscador) buscador.setAttribute('aria-expanded', 'true');
    this.filtrarAnimalAdopcion(buscador);
  },

  filtrarAnimalAdopcion(input) {
    const lista = document.getElementById('ad-animal-opciones');
    if (!lista) return;
    lista.hidden = false;
    const buscador = input && input.getAttribute ? input : document.getElementById('ad-animal-buscar');
    if (buscador) buscador.setAttribute('aria-expanded', 'true');
    const q = this._normBusqueda(buscador ? buscador.value.trim() : (input ? String(input.value || '').trim() : ''));
    let visibles = 0;
    lista.querySelectorAll('.animal-picker-option').forEach(op => {
      const coincide = !q || this._normBusqueda(op.getAttribute('data-buscar') || '').includes(q);
      op.hidden = !coincide;
      if (coincide) visibles++;
    });
    const vacio = lista.parentElement.querySelector('.animal-picker-empty');
    if (vacio) vacio.hidden = visibles > 0;
  },

  elegirAnimalAdopcion(value) {
    const a = this._byId(this.animales, value);
    if (!a) return;
    const hidden = document.getElementById('ad-animal-id');
    if (hidden) hidden.value = a.id;
    const texto = document.getElementById('ad-animal');
    if (texto) texto.value = a.nombre;
    const lista = document.getElementById('ad-animal-opciones');
    if (lista) {
      lista.querySelectorAll('.animal-picker-option').forEach(op => {
        const on = String(op.getAttribute('data-arg0')) === String(a.id);
        op.classList.toggle('is-selected', on);
        op.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    const elegido = document.getElementById('ad-animal-elegido');
    if (elegido) elegido.textContent = 'Vinculado: ' + a.nombre;
    if (lista) lista.hidden = true;
    const buscador = document.getElementById('ad-animal-buscar');
    if (buscador) buscador.setAttribute('aria-expanded', 'false');
    const continuar = document.querySelector('[data-action="abrirAdopcionConCuestionario"]');
    if (continuar) continuar.disabled = false;
  },

  // Si se escribe otro nombre a mano, deja de estar vinculado al animal elegido.
  onAnimalAdopcionTexto(input) {
    const hidden = document.getElementById('ad-animal-id');
    if (!hidden || !hidden.value || !input) return;
    const a = this._byId(this.animales, hidden.value);
    if (a && input.value.trim() === a.nombre) return;
    hidden.value = '';
    const lista = document.getElementById('ad-animal-opciones');
    if (lista) lista.querySelectorAll('.animal-picker-option').forEach(op => { op.classList.remove('is-selected'); op.setAttribute('aria-selected', 'false'); });
    const elegido = document.getElementById('ad-animal-elegido');
    if (elegido) elegido.textContent = 'Ningún animal vinculado';
  },

  async abrirAdopcionConCuestionario() {
    const sol = this._adopcionSolicitud;
    if (!sol) { this.showAdopcionCuestionarios(); return; }
    const animalId = (document.getElementById('ad-animal-id')?.value || '').trim();
    if (!animalId) { this.showSnackbar('Elige un animal para continuar', 'warning'); return; }
    const r = (this.responses[sol.surveyId] || []).find(x => String(x.id) === String(sol.responseId));
    if (!r) { this.showSnackbar('Cuestionario no encontrado', 'warning'); return; }
    const a = this._byId(this.animales, animalId);
    const nombre = ((r.nombre || '') + ' ' + (r.apellidos || '')).trim();
    this._adopcionSolicitud = null;
    this.closeFormModal();
    await this.showAdopcionForm({
      adoptante: nombre,
      email: r.email || '',
      telefono: r.telefono || '',
      animal: a ? a.nombre : '',
      animal_id: animalId,
      fecha: this._hoyInput(),
      fase: this._fasesAdopcion()[0]
    }, false);
    const cont = document.getElementById('adopciones-form-container');
    if (cont) cont.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },

  async showAdopcionManual() {
    this._adopcionSolicitud = null;
    this.closeFormModal();
    await this.showAdopcionForm(null);
    const cont = document.getElementById('adopciones-form-container');
    if (cont) cont.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const adoptante = document.getElementById('ad-adoptante');
    if (adoptante) adoptante.focus();
  },

  async showAdopcionForm(data, editMode) {
    // editMode permite prellenar el alta desde un cuestionario sin que el
    // formulario se trate como edición (título y guardado).
    const isEdit = editMode === undefined ? !!data : !!editMode;
    const fases = this._fasesAdopcion();
    await this._ensureListas(['animales']);
    this._renderForm('adopciones-activas', `<div class="form-card" style="margin-bottom:16px"><h3>${isEdit?'Editar':'Nueva'} Adopción</h3><form data-submit="saveAdopcion" data-sarg0="${isEdit?'true':'false'}" data-sarg1="${data?.id||''}">
      <div class="form-row"><div class="form-group"><label for="ad-animal">Animal *</label><input type="text" id="ad-animal" value="${this._esc(data?.animal||'')}" required placeholder="Ej: Max" data-input="onAnimalAdopcionTexto"></div><div class="form-group"><label for="ad-adoptante">Adoptante *</label><input type="text" id="ad-adoptante" value="${this._esc(data?.adoptante||'')}" required></div></div>
      <div class="form-group adopcion-animal-campo"><label for="ad-animal-buscar">Animal del sistema</label>${this._adopcionAnimalPickerHtml(data)}<div style="font-size:var(--text-xs);color:var(--gray-500);margin-top:6px">Al elegirlo se vincula y reserva su estado; si no está en el sistema, deja el nombre escrito a mano.</div></div>
      <div class="form-row"><div class="form-group"><label for="ad-email">Email</label><input type="email" id="ad-email" value="${this._esc(data?.email||'')}"></div><div class="form-group"><label for="ad-telefono">Teléfono</label><input type="text" id="ad-telefono" value="${this._esc(data?.telefono||'')}"></div></div>
      <div class="form-row"><div class="form-group"><label for="ad-fecha">Fecha de inicio</label><input type="date" id="ad-fecha" value="${this._esc(data?.fecha || this._hoyInput())}"></div><div class="form-group"><label for="ad-fase">Fase *</label><select id="ad-fase" required>${fases.map(f=>`<option value="${f}" ${data?.fase===f?'selected':''}>${f}</option>`).join('')}</select></div></div>
      <div class="form-group"><label for="ad-estado">Estado</label><input type="text" id="ad-estado" value="${this._esc(data?.estado||'')}" placeholder="Descripción del estado actual"></div>
      <div class="form-group"><label for="ad-notas">Notas</label><textarea id="ad-notas" rows="2">${this._esc(data?.notas||'')}</textarea></div>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="cancelForm" data-arg0="adopciones-activas">Cancelar</button><button type="submit" class="btn btn-primary">Guardar</button></div>
    </form></div>`);
  },

  showAdopcionFormById(id) {
    if (!id) { this.showNuevaAdopcionPaso1(); return; }
    const data = this._byId(this.adopciones, id);
    if (!data) { this.showSnackbar('Caso no encontrado (id ' + id + '). Recarga la lista.', 'warning'); return; }
    this.showAdopcionForm(data);
  },

  async saveAdopcion(e, isEdit, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const data = {
      animal: document.getElementById('ad-animal').value.trim(),
      adoptante: document.getElementById('ad-adoptante').value.trim(),
      email: document.getElementById('ad-email').value.trim(),
      telefono: document.getElementById('ad-telefono').value.trim(),
      fase: document.getElementById('ad-fase').value,
      estado: document.getElementById('ad-estado').value.trim(),
      notas: document.getElementById('ad-notas').value.trim(),
      fecha: (document.getElementById('ad-fecha')?.value || '').trim() || this._hoyInput(),
      animal_id: document.getElementById('ad-animal-id').value
    };
    try {
      if (isEdit) {
        const prevAnimal = (this._byId(this.adopciones, id) || {}).animal_id || '';
        await API.updateAdopcion(id, data);
        const item = this._byId(this.adopciones, id); if (item) Object.assign(item, data);
        if (prevAnimal !== (data.animal_id || '')) {
          await this._liberarAnimal(prevAnimal, id);
          if (data.animal_id) await this._reservarAnimal(data.animal_id, id);
        }
      } else {
        const res = await API.createAdopcion(data);
        if (res.data) {
          this.adopciones.push(res.data);
          if (data.animal_id) await this._reservarAnimal(data.animal_id, res.data.id);
        }
      }
    } catch (err) {
      this._snackErr(err, 'No se pudo guardar: ' + this._errMsg(err));
      finGuardar();
      return;
    }
    finGuardar();
    this.cancelForm('adopciones-activas');
    if (isEdit) this.viewAdopcion(id, { page: 'adopciones-activas' });
    else this.renderAdopciones(document.getElementById('page-adopciones-activas'));
    this.showSnackbar(isEdit ? 'Adopcion actualizada' : 'Adopcion creada', 'success');
  },

  // Reserva/libera animal para casos (idempotente y seguro ante ausencias).
  async _reservarAnimal(animalId, adopcionId) {
    const a = animalId ? this._byId(this.animales, animalId) : null;
    if (!a) return;
    a.estado = 'en_adopcion';
    a.adopcion_id = adopcionId;
    await this._updateLocalYApi('animales', a);
  },

  async _liberarAnimal(animalId, adopcionId) {
    const a = animalId ? this._byId(this.animales, animalId) : null;
    if (!a) return;
    if ((a.estado === 'en_adopcion' || a.estado === 'adoptado') && (!a.adopcion_id || a.adopcion_id === adopcionId)) {
      a.estado = 'disponible';
      a.adopcion_id = '';
      await this._updateLocalYApi('animales', a);
    }
  },

  // solicitud_id tiene forma "surveyId::responseId" (viene de la candidatura).
  _parseSolicitud(solicitudId) {
    if (!solicitudId || String(solicitudId).indexOf('::') === -1) return null;
    const parts = String(solicitudId).split('::');
    const surveyId = parts[0], responseId = parts.slice(1).join('::');
    if (!surveyId || !responseId) return null;
    return { surveyId, responseId };
  },

  _encuestaPage(surveyId) {
    return { 'pre-adopcion-perros': 'encuestas-perros', 'pre-adopcion-gatos': 'encuestas-gatos', 'pre-acogida': 'encuestas-acogida' }[surveyId] || 'encuestas';
  },

  // Devolución más reciente vinculada a una solicitud de preadopción. El
  // motivo y la fecha se guardan en la adopción, no se duplican en la
  // candidatura; así la solicitud siempre enseña el dato real del caso.
  _devolucionSolicitud(surveyId, responseId) {
    if (String(surveyId || '').indexOf('pre-adopcion') !== 0) return null;
    const key = surveyId + '::' + responseId;
    return (this.adopciones || [])
      .filter(p => p && String(p.solicitud_id) === key && p.desenlace === 'devuelto')
      .sort((a, b) => (this._tsFecha(b.fecha_devolucion) || 0) - (this._tsFecha(a.fecha_devolucion) || 0))[0] || null;
  },

  _devolucionSolicitudBanner(surveyId, responseId) {
    const p = this._devolucionSolicitud(surveyId, responseId);
    if (!p) return '';
    const fecha = p.fecha_devolucion ? ' el ' + this._esc(this._fmtFecha(p.fecha_devolucion)) : '';
    const motivo = p.motivo_devolucion ? this._esc(p.motivo_devolucion) : 'Sin motivo indicado';
    const ver = p.id ? ` <button type="button" class="btn btn-outline-green btn-sm" data-action="openAdopcionFicha" data-arg0="${this._esc(p.id)}">${Icons.eye} Ver adopción</button>` : '';
    return `<div class="alert-item warning" style="margin-bottom:16px">${Icons.alertTriangle} <span><b>Solicitud descartada por devolución</b>${fecha}: ${motivo}.${ver}</span></div>`;
  },

  // Rollback compartido adopcion/acogida. Por defecto deja la solicitud en
  // `en_proceso` y la candidatura en `en_lista` (sin animal). Con `estado` y
  // `candidaturaEstado` se usa para descartar una solicitud tras la devolución
  // de su adopción. Idempotente.
  async _rollbackSolicitud(solicitudId, opts) {
    const o = opts || {};
    const estadoDestino = o.estado || 'en_proceso';
    const estadoCandidatura = o.candidaturaEstado || 'en_lista';
    const sol = this._parseSolicitud(solicitudId);
    if (!sol) return false;
    // La ficha del caso puede abrirse sin haber precargado candidaturas.
    // Sin esta carga el rollback cambiaba el estado pero dejaba la
    // candidatura con animal y bloqueaba la siguiente asignación.
    if (!this._loaded || !this._loaded.candidaturas) {
      await this._ensureListas(['candidaturas']);
    }
    let estadoOk = true;
    const estadoActual = this.getEstado(sol.responseId, sol.surveyId);
    const debeCambiar = o.estado
      ? estadoActual !== o.estado
      : (estadoActual === 'aprobada' || estadoActual === 'finalizada');
    if (debeCambiar) {
      estadoOk = await this.setEstado(sol.responseId, estadoDestino, sol.surveyId);
    }
    let tocadas = false;
    for (const cand of (this.candidaturas || [])) {
      const vinculada = cand.solicitud_id === (sol.surveyId + '::' + sol.responseId);
      if (vinculada && (cand.animal_id || (o.estado && cand.estado !== estadoCandidatura))) {
        cand.estado = estadoCandidatura;
        cand.animal_id = '';
        await this._updateLocalYApi('candidaturas', cand);
        tocadas = true;
      }
    }
    if (tocadas) this.saveLocal();
    return estadoOk || tocadas;
  },

  // Ficha del caso de adopcion. Muestra solo lo que toca en la fase actual:
  // contrato a partir de la visita domiciliaria, entrega desde Entrega y
  // prueba desde Prueba. El resto queda plegado en "Datos del caso" para que
  // la pantalla no acumule bloques que aun no aplican.
  async viewAdopcion(id, opts) {
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado (id ' + id + '). Recarga la lista.', 'warning'); return; }
    const pageId = (typeof opts === 'string' ? opts : (opts && opts.page)) || this._adopcionPage || 'adopciones-activas';
    this._adopcionPage = pageId;
    const detailKey = 'adopcion:' + id;
    const faltan = ['contratos', 'seguimientos', 'animales', 'historialFasesAdopcion', 'notas'].filter(k => !this._loaded[k]);
    if (faltan.length && !(opts && opts.ready)) {
      // Se pinta ya con lo que hay en memoria y se repinta cuando llega el
      // resto: abrir una ficha no espera a la red.
      this._ensureListas(faltan.filter(k => k !== 'notas')).catch(() => {});
      if (faltan.indexOf('notas') !== -1) this.loadNotas().catch(() => {});
      Promise.all([
        ...faltan.filter(k => k !== 'notas').map(k => this._ensureListas([k]).catch(() => {})),
        faltan.indexOf('notas') !== -1 ? this.loadNotas().catch(() => {}) : Promise.resolve()
      ]).then(() => {
        if (this._detailVigente(pageId, detailKey)) this.viewAdopcion(id, { ready: true, page: pageId });
      }).catch(() => {});
    }
    const fases = this._fasesAdopcion();
    const currentIdx = Math.max(0, fases.indexOf(p.fase));
    const contrato = this._contratoDeAdopcion(p.id);
    const av = p.animal_id ? this._byId(this.animales, p.animal_id) : null;
    const foto = av ? this._fotoSrc(av, 'w200') : '';
    const prog = this._faseProgreso(p);
    const sol = this._parseSolicitud(p.solicitud_id);
    const bloqueo = this._requisitoAvance(p, contrato, this.seguimientos);
    const puedeAvanzar = currentIdx < fases.length - 1;
    const devuelto = p.desenlace === 'devuelto';
    const anulado = p.desenlace === 'anulado';
    const finalizada = p.desenlace === 'finalizada';
    const cerrado = this._adopcionCerrada(p);
    const heroCls = finalizada ? 'aprobada' : (devuelto || anulado ? 'descartada' : 'en_proceso');
    const idxEntrega = this._faseIdx('Entrega');
    const idxPrueba = this._faseIdx('Prueba');
    const faseTemprana = currentIdx <= this._faseIdx('Visita domiciliaria');
    const avanceBtn = (!puedeAvanzar || cerrado) ? '' : (bloqueo
      ? `<button type="button" class="btn btn-outline-green btn-sm" disabled aria-disabled="true" title="${this._esc(bloqueo)}">${Icons.lock} Avanzar fase</button>`
      : `<button type="button" class="btn btn-primary btn-sm" title="Pasar a la siguiente fase" data-action="showAvanzarFaseForm" data-arg0="${p.id}">${Icons.arrowRight} Avanzar a ${this._esc(fases[currentIdx + 1])}</button>`);
    const cerrarBtn = (!cerrado && currentIdx === fases.length - 1 && contrato)
      ? `<button type="button" class="btn btn-primary btn-sm" data-action="showCerrarAdopcionForm" data-arg0="${p.id}">${Icons.checkCircle} Cerrar adopción</button>`
      : '';
    // Cada bloque aparece cuando ya tiene sentido en el flujo.
    const verContrato = !!contrato || currentIdx >= this._faseIdx('Visita domiciliaria');
    const verEntrega = !!p.fecha_entrega || currentIdx >= idxEntrega;
    const verPrueba = this._pruebaRegistrada(p.id) || currentIdx >= idxPrueba;
    // Un caso finalizado también puede devolverse: la vida cambia después del
    // cierre. Se conserva el cierre en el historial y se añade la devolución.
    const puedeDevolucion = (!cerrado || finalizada) && (currentIdx >= idxEntrega || !!p.fecha_entrega);
    // Seguimiento post-adopción: visible después de la fase de Entrega (Prueba/Seguimiento) o si ya hay seguimientos registrados.
    const verSeguimiento = currentIdx >= idxPrueba || (this.seguimientos || []).some(x => String(x.adopcion_id) === String(p.id) && String(x.tipo || '').toLowerCase() !== 'prueba');
    const devueltoBanner = finalizada
      ? `<div class="alert-item info" style="margin-bottom:16px">${Icons.checkCircle} <span><b>Adopción finalizada</b>${p.fecha_cierre ? ' el ' + this._fmtFecha(p.fecha_cierre) : ''}${p.motivo_cierre ? ': ' + this._esc(p.motivo_cierre) : ''}. El animal queda adoptado y el caso se conserva como historial.</span></div>`
      : (devuelto
        ? `<div class="alert-item danger" style="margin-bottom:16px">${Icons.alertTriangle} <span><b>Caso devuelto</b>${p.fecha_devolucion ? ' el ' + this._fmtFecha(p.fecha_devolucion) : ''}${p.motivo_devolucion ? ': ' + this._esc(p.motivo_devolucion) : ''}. El animal está disponible para una nueva adopción.${p.fecha_cierre ? ' <span style="color:var(--gray-600)">Cierre anterior: ' + this._esc(this._fmtFecha(p.fecha_cierre)) + '.</span>' : ''}</span></div>`
        : (anulado ? `<div class="alert-item warning" style="margin-bottom:16px">${Icons.alertTriangle} <span><b>Caso anulado</b>${p.fecha_devolucion ? ' el ' + this._fmtFecha(p.fecha_devolucion) : ''}${p.motivo_devolucion ? ': ' + this._esc(p.motivo_devolucion) : ''}. El caso se conserva en el historial.</span></div>` : ''));

    const notasSol = sol ? this._notasDe(sol.surveyId + '::' + sol.responseId) : [];
    const origenAccion = sol ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="viewCuestionarioModal" data-arg0="${sol.surveyId}" data-arg1="${sol.responseId}">${Icons.clipboard} ${faseTemprana ? 'Ver cuestionario de origen' : 'Cuestionario'}</button>` : '';
    const origenNotasHtml = sol
      ? (notasSol.length
        ? this._notasFichaHtml(sol.surveyId, sol.responseId, { readonly: true, ctx: 'adopcion-origen', title: 'Notas del cuestionario de origen' })
        : `<div class="detail-section"><div class="detail-section-title">${Icons.clipboard} Notas del cuestionario de origen</div><div class="detail-section-note">No hay notas registradas en la solicitud de origen.</div>${origenAccion ? `<div style="padding:0 16px 16px">${origenAccion}</div>` : ''}</div>`)
      : '';

    const notasCasoKey = 'adopcion::' + p.id;
    const tieneNotasCaso = this._notasDe(notasCasoKey).length > 0 || !!(p.notas && String(p.notas).trim());
    const notasCasoReadonly = cerrado;
    const notasCasoSection = this._notasFichaHtml('adopcion', p.id, { title: 'Bitácora general del caso', readonly: notasCasoReadonly });
    const notasCasoHtml = (faseTemprana && !tieneNotasCaso && !cerrado)
      ? `<details class="detail-collapse"><summary>${Icons.pencil} Bitácora general del caso</summary><div class="detail-collapse-body">${notasCasoSection}</div></details>`
      : notasCasoSection;

    const seguimientoHtml = verSeguimiento
      ? this._seguimientosFicha(p, { cerrado })
      : (currentIdx >= idxEntrega
        ? `<details class="detail-collapse"><summary>${Icons.calendar} Seguimiento post-adopción</summary><div class="detail-collapse-body"><div class="detail-section-note">El seguimiento a largo plazo (1, 3, 6 y 12 meses) se habilita tras completar la fase de <b>Entrega</b> (en fases de Prueba/Seguimiento).</div></div></details>`
        : '');

    const accionesPeligro = !cerrado
      ? `<div class="detail-actions-inline detail-actions-inline--danger" style="margin-top:8px">
          <button type="button" class="btn btn-danger btn-sm" data-anular="${p.id}" data-action="showAnularCasoForm" data-arg0="${p.id}">${Icons.ban} Anular caso</button>
        </div>`
      : '';
    const accionesSecundarias = puedeDevolucion
      ? `<details class="detail-collapse"><summary>${Icons.settings || Icons.info} Más acciones del caso</summary><div class="detail-collapse-body"><div class="detail-actions-inline" style="padding:8px 0 0">
          <button type="button" class="btn btn-sm btn-outline-green" data-action="showDevolucionForm" data-arg0="${p.id}">${Icons.arrowLeft} Registrar devolución</button>
        </div></div></details>`
      : '';

    this._showDetail(pageId, p.animal, `
      <div class="proceso-hero">
        <div class="proceso-hero-foto">${foto ? `<img src="${this._esc(foto)}" alt="${this._esc(p.animal)}">` : Icons.heart}</div>
        <div class="proceso-hero-info">
          <div class="proceso-hero-title">${this._esc(p.animal)} <span class="estado-badge ${heroCls}">${this._esc(p.fase)}</span>${contrato && this._faseIdx(p.fase) >= this._faseIdx('Contrato') ? ' <span class="estado-badge aprobada">Contrato</span>' : ''}${finalizada ? ' <span class="estado-badge aprobada">Finalizada</span>' : ''}${p.contrato_cedido_ayuntamiento && p.desenlace === 'finalizada' ? ' <span class="estado-badge aprobada">Cedida al Ayto.</span>' : ''}</div>
          <div class="proceso-hero-sub">${this._esc(p.adoptante)} &middot; ${this._esc(this._fmtFecha(p.fecha))}</div>
          <div class="proceso-progress" aria-hidden="true"><span style="width:${prog.pct}%"></span></div>
        </div>
        <div class="proceso-hero-pct">${prog.pct}%<small>${prog.idx + 1}/${prog.total}</small></div>
      </div>
      ${devueltoBanner}
      <div class="detail-actions-wrap">
        ${!cerrado ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="showAdopcionFormById" data-arg0="${p.id}">${Icons.pencil} Editar</button>` : ''}
        ${avanceBtn}
        ${cerrarBtn}
        ${(currentIdx > 0 && !cerrado) || (faseTemprana && origenAccion) ? `<details class="action-menu"><summary class="btn btn-outline-green btn-sm" aria-label="Más acciones" title="Más acciones">⋮</summary><div class="action-menu-list">
          ${currentIdx > 0 && !cerrado ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="showRetrocederFaseForm" data-arg0="${p.id}">${Icons.arrowLeft} Retroceder</button>` : ''}
          ${faseTemprana && origenAccion ? origenAccion : ''}
        </div></details>` : ''}
      </div>
      ${this._faseGuiaHtml(p, contrato)}
      ${this._faseStepperCardHtml(p, fases, currentIdx)}
      ${this._historialFasesAdopcionHtml(p)}
      ${verContrato ? this._contratoFicha(p, contrato, { faseTemprana, cerrado }) : ''}
      ${verEntrega ? this._entregaFicha(p, contrato, { cerrado }) : ''}
      ${verPrueba ? this._pruebaFicha(p, { cerrado }) : ''}
      ${seguimientoHtml}
      ${origenNotasHtml}
      ${notasCasoHtml}
      ${accionesPeligro}
      ${accionesSecundarias}
      <details class="detail-collapse">
        <summary>${Icons.info} Datos del caso y solicitud de origen</summary>
        <div class="detail-collapse-body">
          <div class="detail-section detail-section--fields">
            <div class="detail-field"><div class="detail-question">Animal</div><div class="detail-answer">${p.animal_id ? `<a href="javascript:void(0)" data-action="openAnimalFicha" data-arg0="${this._esc(p.animal_id)}">${this._esc(p.animal)}</a>` : this._esc(p.animal)}</div></div>
            <div class="detail-field"><div class="detail-question">Adoptante</div><div class="detail-answer">${this._esc(p.adoptante)}</div></div>
            <div class="detail-field"><div class="detail-question">Email</div><div class="detail-answer">${this._esc(p.email) || '—'}</div></div>
            <div class="detail-field"><div class="detail-question">Teléfono</div><div class="detail-answer">${this._esc(p.telefono) || '—'}</div></div>
            <div class="detail-field"><div class="detail-question">Fecha inicio</div><div class="detail-answer">${this._fmtFecha(p.fecha)}</div></div>
            <div class="detail-field"><div class="detail-question">Estado</div><div class="detail-answer">${this._esc(p.estado) || '—'}</div></div>
            ${p.notas ? `<div class="detail-field"><div class="detail-question">Notas antiguas</div><div class="detail-answer">${this._esc(p.notas)}</div></div>` : ''}
          </div>
          ${sol ? `<div class="detail-section"><div class="detail-section-title">${Icons.clipboard} Solicitud de origen</div><div class="detail-field"><div class="detail-question">Cuestionario</div><div class="detail-answer"><button type="button" class="btn btn-outline-green btn-sm" data-action="viewCuestionarioModal" data-arg0="${sol.surveyId}" data-arg1="${sol.responseId}">${Icons.eye} Ver cuestionario</button></div></div></div>` : ''}
        </div>
      </details>`, detailKey);
  },

  // Tarjeta compacta de progreso: fase actual, barra y pasos.
  _faseStepperCardHtml(p, fases, currentIdx) {
    const pct = Math.round((currentIdx / Math.max(1, fases.length - 1)) * 100);
    return `<div class="detail-section fase-stepper-card">
      <div class="fase-stepper-head">
        <div class="fase-stepper-title"><b>Fase ${currentIdx + 1} de ${fases.length}</b><span>${this._esc(p.fase)}</span></div>
        <div class="fase-progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
      </div>
      ${this._faseStepperHtml(fases, p.fase)}
      <div class="detail-section-note">${this._esc(this._faseInfo(p.fase).desc)}</div>
    </div>`;
  },

  _fmtFechaHora(v) {
    if (typeof Utils !== 'undefined' && Utils.fmtFechaHora) return Utils.fmtFechaHora(v);
    if (!v) return '';
    try {
      const d = new Date(String(v).replace(' ', 'T'));
      if (isNaN(d.getTime())) return this._fmtFecha(v);
      const pad = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } catch { return this._fmtFecha(v); }
  },

  // Historial de todos los casos del animal (abiertos y cerrados). Los casos
  // no se borran al cerrarse: esta lista es la trazabilidad que se consulta
  // después, aunque el animal cambie de familia o se elimine.
  _historialCasosAnimalHtml(animalId) {
    const adps = (this.adopciones || []).filter(p => String(p.animal_id) === String(animalId));
    const acgs = (this.acogidas || []).filter(c => String(c.animal_id) === String(animalId));
    if (!adps.length && !acgs.length) return '';
    const filas = [];
    adps.forEach(p => {
      const cierre = p.desenlace === 'devuelto'
        ? (p.fecha_cierre ? ' · Finalizada y devuelta' : ' · Devuelto')
        : (p.desenlace === 'anulado' ? ' · Anulado' : (p.desenlace === 'finalizada' ? ' · Finalizada' : ''));
      const motivos = [];
      if (p.motivo_cierre && (p.desenlace === 'finalizada' || p.fecha_cierre)) motivos.push('Cierre: ' + this._esc(p.motivo_cierre));
      if (p.desenlace === 'devuelto' && p.motivo_devolucion) motivos.push('Devolución: ' + this._esc(p.motivo_devolucion));
      const motivo = motivos.length ? ' · ' + motivos.join(' · ') : '';
      filas.push(`<div class="detail-field"><div class="detail-question">Adopción · ${this._esc(p.adoptante || '—')}</div><div class="detail-answer">${this._esc(this._fmtFecha(p.fecha))} · ${this._esc(p.fase || '—')}${cierre}${motivo} <button type="button" class="btn btn-outline-green btn-sm" data-action="openAdopcionFicha" data-arg0="${this._esc(p.id)}">${Icons.eye} Ver caso</button></div></div>`);
    });
    acgs.forEach(c => {
      const fin = c.fin ? ' → ' + this._esc(this._fmtFecha(c.fin)) : '';
      const motivo = c.motivo_cierre ? ' · ' + this._esc(c.motivo_cierre) : '';
      filas.push(`<div class="detail-field"><div class="detail-question">Acogida · ${this._esc(c.familia || '—')}</div><div class="detail-answer">${this._esc(this._fmtFecha(c.inicio))}${fin} · ${this._esc(this._acogidaEstadoLabel(c) || '—')}${motivo} <button type="button" class="btn btn-outline-green btn-sm" data-action="openAcogidaFicha" data-arg0="${this._esc(c.id)}">${Icons.eye} Ver caso</button></div></div>`);
    });
    return `<div class="detail-section"><div class="detail-section-title">${Icons.activity} Historial de casos</div>${filas.join('')}</div>`;
  },

  _historialFasesAdopcionHtml(p) {
    const id = p && p.id;
    const eventos = (this._historialFasesDe(id) || []).slice().sort((a, b) => String(a.fecha || a.created_at || '').localeCompare(String(b.fecha || b.created_at || '')));
    const fases = this._fasesAdopcion();
    const actual = p ? p.fase : '';
    const actualIdx = Math.max(0, fases.indexOf(actual));
    const finalizada = this._adopcionFinalizada(p);
    const cerrada = this._adopcionCerrada(p);
    const badgeCierreCls = finalizada ? 'aprobada' : (cerrada ? 'descartada' : 'en_proceso');
    const textoCierre = cerrada ? 'Caso cerrado' : 'En curso';

    const esc = (s) => this._esc(s);
    const fmtFecha = (v) => this._fmtFechaHora(v) || this._fmtFecha(v) || 'No registrado';
    const badge = (txt, cls) => `<span class="estado-badge ${cls || ''}">${esc(txt)}</span>`;

    let body = '';
    if (!eventos.length) {
      // Estado legacy: sin historial persistido. Mostramos info conocida sin inventar cierres.
      const conocidos = [];
      if (p && p.fecha) conocidos.push(`<div class="detail-field"><div class="detail-question">Inicio del caso</div><div class="detail-answer">${esc(this._fmtFecha(p.fecha))} · <span style="color:var(--gray-500)">Usuario no registrado (histórico)</span></div></div>`);
      if (p && p.fecha_entrega) conocidos.push(`<div class="detail-field"><div class="detail-question">Entrega registrada</div><div class="detail-answer">${esc(this._fmtFecha(p.fecha_entrega))} · <span style="color:var(--gray-500)">Usuario no registrado (histórico)</span></div></div>`);
      if (p && p.desenlace === 'anulado') conocidos.push(`<div class="detail-field"><div class="detail-question">Anulación</div><div class="detail-answer">${esc(this._fmtFecha(p.fecha_devolucion))} · ${esc(p.motivo_devolucion || 'Sin motivo')} · <span style="color:var(--gray-500)">Usuario no registrado (histórico)</span></div></div>`);
      if (p && p.desenlace === 'devuelto') conocidos.push(`<div class="detail-field"><div class="detail-question">Devolución</div><div class="detail-answer">${esc(this._fmtFecha(p.fecha_devolucion))} · ${esc(p.motivo_devolucion || 'Sin motivo')} · <span style="color:var(--gray-500)">Usuario no registrado (histórico)</span></div></div>`);
      if (p && p.desenlace === 'finalizada') conocidos.push(`<div class="detail-field"><div class="detail-question">Cierre</div><div class="detail-answer">${esc(this._fmtFecha(p.fecha_cierre))} · ${esc(p.motivo_cierre || 'Sin motivo')} · <span style="color:var(--gray-500)">Usuario no registrado (histórico)</span></div></div>`);
      body = `
        <div class="alert-item info" style="margin:0 0 12px">${Icons.info} <span>Aún no hay historial por fases registrado para este caso. A partir de ahora, cada avance, retroceso, anulación, cierre o nota de fase guardará <b>quién</b>, <b>cuándo</b> y la <b>nota</b> (o “Sin nota”).</span></div>
        ${conocidos.join('') || `<div class="detail-field"><div class="detail-answer" style="color:var(--gray-500)">Sin eventos registrados.</div></div>`}
        <div class="detail-field" style="margin-top:8px"><div class="detail-question">Fase actual</div><div class="detail-answer">${badge(actual || '—', badgeCierreCls)} · ${textoCierre}${!cerrada ? ' · <span style="color:var(--gray-500)">Cierre pendiente al cambiar de fase</span>' : ''}</div></div>`;
    } else {
      const items = eventos.map(ev => {
        const accion = ev.accion || 'evento';
        const esNota = accion === 'nota';
        const fase = ev.fase || ev.fase_origen || '—';
        const destino = ev.fase_destino ? ` → ${esc(ev.fase_destino)}` : '';
        const titulo = esNota ? `Nota de fase: ${esc(fase)}` : `${esc(this._historialEventoLabel(ev))}: ${esc(fase)}${destino}`;
        const cls = accion === 'anulacion' || accion === 'devolucion' ? 'descartada' : (accion === 'retroceso' ? 'pendiente' : ((accion === 'avance' || accion === 'cierre') ? 'aprobada' : 'en_proceso'));
        const notaTxt = (ev.nota && String(ev.nota).trim()) ? esc(ev.nota) : '<span style="color:var(--gray-500)">Sin nota</span>';
        const usuario = ev.usuario ? esc(ev.usuario) : '<span style="color:var(--gray-500)">Usuario no registrado</span>';
        const fecha = fmtFecha(ev.fecha || ev.created_at);
        return `<article class="nota-item fase-hist-item fase-hist-item--${esc(accion)}">
          <div class="nota-avatar" aria-hidden="true">${esc(String(ev.usuario || 'U').charAt(0).toUpperCase() || 'U')}</div>
          <div class="nota-cuerpo">
            <div class="nota-head">
              <span class="nota-autor">${titulo}</span>
              ${badge(this._historialEventoLabel(ev), cls)}
            </div>
            <div class="nota-fecha" style="margin:2px 0 6px;color:var(--gray-500);font-size:var(--text-xs)"><b>Quién:</b> ${usuario} · <b>Fecha:</b> ${esc(fecha)}</div>
            <div class="nota-texto"><b>Nota:</b> ${notaTxt}</div>
          </div>
        </article>`;
      }).join('');
      body = `<div class="notas-timeline fase-hist-timeline">${items}</div>
        <div class="detail-field" style="margin-top:8px"><div class="detail-question">Fase actual</div><div class="detail-answer">${badge(actual || '—', badgeCierreCls)} · ${textoCierre}${!cerrada ? ' · <span style="color:var(--gray-500)">Se registrará cierre al avanzar, retroceder, anular o cerrar la adopción</span>' : ''}</div></div>`;
    }

    const puedeNota = p && !p.desenlace;
    const notaAccion = puedeNota ? `<div style="padding:0 16px 16px"><button type="button" class="btn btn-outline-green btn-sm" data-action="showNotaFaseForm" data-arg0="${esc(id)}">${Icons.pencil} Añadir nota a la fase actual</button></div>` : '';
    return `<div class="detail-section historial-fases-panel">
      <div class="detail-section-title">${Icons.activity} Historial por fases</div>
      <div class="detail-section-note">Registro acumulativo por fases: cada evento guarda quién lo realizó, fecha y nota (o “Sin nota”). Los datos históricos anteriores pueden no tener usuario/fecha de cierre registrados.</div>
      <div style="padding:0 16px 8px">${body}</div>
      ${notaAccion}
    </div>`;
  },

  showNotaFaseForm(adopcionId) {
    const p = this._byId(this.adopciones, adopcionId);
    if (!p) { this.showSnackbar('Caso no encontrado', 'warning'); return; }
    if (p.desenlace) { this.showSnackbar('El caso está cerrado; no se pueden añadir notas de fase.', 'warning'); return; }
    const hoy = this._hoyInput();
    this.showFormModal('Nota de fase · ' + (p.fase || ''), `
      <form data-submit="guardarNotaFase" data-sarg0="${adopcionId}">
        <div class="form-group"><label for="hf-fase-actual">Fase actual</label><input type="text" id="hf-fase-actual" value="${this._esc(p.fase || '')}" disabled></div>
        <div class="form-group"><label for="hf-fecha">Fecha de la nota *</label><input type="date" id="hf-fecha" value="${hoy}" required></div>
        <div class="form-group"><label for="hf-nota">Nota</label><textarea id="hf-nota" rows="4" placeholder="Escribe una nota para esta fase (opcional pero recomendada)"></textarea><div style="font-size:var(--text-xs);color:var(--gray-500);margin-top:4px">Se guardará con tu usuario y la fecha indicada.</div></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar nota</button></div>
      </form>`);
  },

  async guardarNotaFase(e, adopcionId) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const p = this._byId(this.adopciones, adopcionId);
    if (!p) { finGuardar(); this.showSnackbar('Caso no encontrado', 'warning'); return; }
    const fecha = (document.getElementById('hf-fecha')?.value || '').trim() || this._hoyInput();
    const nota = (document.getElementById('hf-nota')?.value || '').trim();
    await this._registrarHistorialFase({ adopcion_id: p.id, fase: p.fase || '', accion: 'nota', nota, usuario: this._usuarioActual(), fecha: this._fechaEventoISO(fecha), fase_origen: p.fase || '', fase_destino: p.fase || '' });
    this.saveLocal();
    finGuardar();
    this.closeFormModal();
    this.viewAdopcion(adopcionId, { ready: true });
    this.showSnackbar('Nota de fase guardada', 'success');
  },

  _checklistMarks(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try { const o = JSON.parse(raw); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
  },

  _contratoFicha(p, contrato, opts) {
    if (p && p.contrato_cedido_ayuntamiento && p.desenlace === 'finalizada') {
      return `<div class="detail-section"><div class="detail-section-title">${Icons.fileText} Contrato de adopción</div>
        <div class="detail-field"><div class="detail-question">Contratación</div><div class="detail-answer"><span class="estado-badge aprobada">Cedida al Ayuntamiento de Irun</span>${p.fecha_cierre ? ' · ' + this._fmtFecha(p.fecha_cierre) : ''}. El caso se cerró sin generar contrato propio; la contratación la gestiona el Ayuntamiento.</div></div>
        ${p.motivo_cierre ? `<div class="detail-field"><div class="detail-question">Motivo del cierre</div><div class="detail-answer">${this._esc(p.motivo_cierre)}</div></div>` : ''}</div>`;
    }
    const o = opts || {};
    const firmado = !!contrato;
    const soloPdf = firmado && this._contratoPdfSubido(contrato);
    const adelantado = this._faseIdx(p.fase) < this._faseIdx('Contrato');
    const cerrado = !!o.cerrado;
    const emails = (firmado && !soloPdf) ? this._contratoEmails(p) : [];
    const pdfUrl = firmado ? String(contrato.pdf_url || '') : '';
    const pdfFirmado = firmado ? `<div class="detail-actions-inline">
          ${pdfUrl
            ? `<a class="btn btn-outline-green btn-sm" href="${this._esc(pdfUrl)}" target="_blank" rel="noopener noreferrer">${Icons.eye} Abrir PDF firmado</a>`
            : '<span class="chip-pending">Sin PDF escaneado</span>'}
          ${cerrado ? '' : `<label class="btn btn-outline-green btn-sm">${Icons.upload} ${pdfUrl ? 'Cambiar PDF firmado' : 'Adjuntar PDF firmado'}<input type="file" accept="application/pdf" data-change="subirPdfFirmado" data-cpass="el" data-carg0="${this._esc(contrato.id)}" hidden></label>`}
          <span class="detail-section-note" style="margin:0">El papel firmado se guarda privado en Drive; solo se enlaza desde aquí.</span>
        </div>` : '';
    const accionesFirmado = soloPdf ? `
        <div class="detail-actions-inline">
          <button type="button" class="btn btn-primary btn-sm" data-action="descargarContrato" data-arg0="${p.id}">${Icons.download} Descargar contrato</button>
          ${cerrado ? '' : `<button type="button" class="btn btn-danger btn-sm" data-action="anularContrato" data-arg0="${p.id}">${Icons.xCircle} Anular firma</button>`}
        </div>` : (cerrado ? `
        <div class="detail-actions-inline">
          <button type="button" class="btn btn-primary btn-sm" data-action="descargarContrato" data-arg0="${p.id}">${Icons.download} Descargar contrato</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="descargarTerminosAdopcion" data-arg0="${p.id}">${Icons.download} Descargar estipulaciones</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="showContratoDoc" data-arg0="${p.id}">${Icons.eye} Ver documento</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="showTerminosAdopcion" data-arg0="${p.id}">${Icons.fileText} Ver estipulaciones</button>
        </div>` : `
        <div class="detail-actions-inline">
          <button type="button" class="btn btn-primary btn-sm" data-action="descargarContrato" data-arg0="${p.id}">${Icons.download} Descargar contrato</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="descargarTerminosAdopcion" data-arg0="${p.id}">${Icons.download} Descargar estipulaciones</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="showContratoEmailForm" data-arg0="${p.id}">${Icons.mail} Enviar por email</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="showContratoDoc" data-arg0="${p.id}">${Icons.eye} Ver documento</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="showTerminosAdopcion" data-arg0="${p.id}">${Icons.fileText} Ver estipulaciones</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="showContratoIdentidad" data-arg0="${p.id}">${Icons.pencil} Foto / nombre</button>
          <button type="button" class="btn btn-danger btn-sm" data-action="anularContrato" data-arg0="${p.id}">${Icons.xCircle} Anular firma</button>
        </div>`);
    return `<div class="detail-section contrato-seccion" id="contrato-${p.id}"><div class="detail-section-title">${Icons.fileText} Contrato de adopcion</div>
      ${firmado ? `
        <div class="detail-field"><div class="detail-question">Estado</div><div class="detail-answer"><span class="estado-badge aprobada">Contrato firmado</span>${soloPdf ? ' · PDF subido' : ''} · ${this._fmtFecha(contrato.fecha)}</div></div>
        <div class="detail-field"><div class="detail-question">Adoptante</div><div class="detail-answer">${this._esc(contrato.f1_nombre) || '—'}${contrato.f1_email ? ` · ${this._esc(contrato.f1_email)}` : ''}</div></div>
        ${(soloPdf || !this._contratoTutor(contrato)) ? '' : `<div class="detail-field"><div class="detail-question">Tutor / persona de apoyo</div><div class="detail-answer">${this._esc(contrato.f2_nombre)}${contrato.f2_email ? ` · ${this._esc(contrato.f2_email)}` : ''}</div></div>`}
        ${emails.length ? `<div class="detail-field"><div class="detail-question">Email del contrato</div><div class="detail-answer">${emails.map(e => this._esc(e.label)).join(' · ')}</div></div>` : ''}
        ${soloPdf ? `<div class="detail-field"><div class="detail-question">Documento</div><div class="detail-answer">Contrato firmado en papel o aportado por el Ayuntamiento. Los datos están en el PDF: este caso no genera un contrato desde la aplicación.</div></div>` : ''}
        <div class="detail-field"><div class="detail-question">${soloPdf ? 'PDF firmado' : 'PDF firmado (escaneado)'}</div><div class="detail-answer">${pdfFirmado}</div></div>
        ${accionesFirmado}`
      : `<div class="detail-field"><div class="detail-answer" style="color:var(--gray-400)">Contrato pendiente de firma.${adelantado ? ' Se firma en la fase Contrato (puede adelantarse si ya está todo revisado), pero es obligatorio antes de Entrega.' : ' Es obligatorio firmarlo para pasar a Entrega.'}</div></div>
        ${(!adelantado && !firmado && !cerrado && this._contratoAyuntamiento(p.animal_id ? this._byId(this.animales, p.animal_id) : null)) ? `<div class="detail-field"><div class="detail-question">Ayuntamiento de Irun</div><div class="detail-answer">La ficha tiene activado el contrato cedible. Si la contratación la asume el Ayuntamiento, ciérrala aquí. Si seguís con nuestro protocolo, elige abajo cómo formalizar el contrato.<div style="margin-top:8px"><button type="button" class="btn btn-outline-green btn-sm" data-action="showCederAyuntamientoForm" data-arg0="${p.id}">${Icons.checkCircle} Ceder al Ayuntamiento</button></div></div></div>` : ''}
        ${cerrado ? '' : (adelantado
          ? `<div style="padding:0 16px 16px"><button type="button" class="btn btn-primary btn-sm" data-action="showContratoForm" data-arg0="${p.id}">${Icons.pencil} Firmar contrato</button></div>`
          : `<fieldset class="contrato-eleccion" id="contrato-eleccion-${p.id}">
              <legend class="contrato-eleccion-title">¿Cómo quieres formalizar el contrato?</legend>
              <p class="contrato-eleccion-hint">Elige una opción y pulsa Continuar.</p>
              <label class="decision-option contrato-eleccion-opcion"><input type="radio" name="contrato-formalizar" value="pdf"><span><b>Subir el PDF ya firmado</b><small>Contrato en papel o aportado por el Ayuntamiento. No hay que rellenar datos ni firmar en pantalla.</small></span></label>
              <label class="decision-option contrato-eleccion-opcion"><input type="radio" name="contrato-formalizar" value="crear" checked><span><b>Crear y firmar ahora</b><small>Se rellenan los datos del contrato y se firma en pantalla.</small></span></label>
              <div class="contrato-eleccion-actions"><button type="button" class="btn btn-primary btn-sm" data-action="continuarContrato" data-arg0="${p.id}">${Icons.arrowRight} Continuar</button></div>
            </fieldset>`)}`}
    </div>`;
  },

  _entregaFicha(p, contrato, opts) {
    const o = opts || {};
    const cerrado = !!o.cerrado;
    const fecha = p.fecha_entrega;
    const marcas = this._checklistMarks(p.entrega_checklist);
    const requeridos = this._entregaChecklist().filter(it => !it.opcional);
    const total = requeridos.length;
    const hechos = requeridos.filter(it => marcas[it.id]).length;
    const faltan = this._entregaFaltantes(p);
    const chips = this._entregaChecklist().map(it => `<span class="${marcas[it.id] ? 'chip-ok' : 'chip-pending'}">${marcas[it.id] ? Icons.check : Icons.x} ${this._esc(it.label)}${it.opcional ? ' (opcional)' : ''}</span>`).join('');
    const foto = p.entrega_foto_url
      ? `<div class="detail-field"><div class="detail-question">Foto de la entrega</div><div class="detail-answer"><a href="${this._esc(p.entrega_foto_url)}" target="_blank" rel="noopener noreferrer"><img class="entrega-foto" src="${this._esc(p.entrega_foto_url)}" alt="Foto de la entrega" loading="lazy" decoding="async"></a></div></div>`
      : '';
    return `<div class="detail-section"><div class="detail-section-title">${Icons.home} Entrega</div>
      ${fecha ? `
        <div class="detail-field"><div class="detail-question">Fecha de entrega</div><div class="detail-answer">${this._fmtFecha(fecha)}</div></div>
        ${p.entrega_recibe ? `<div class="detail-field"><div class="detail-question">Persona que recibe</div><div class="detail-answer">${this._esc(p.entrega_recibe)}</div></div>` : ''}
        <div class="detail-field"><div class="detail-question">Checklist de entrega</div><div class="detail-answer"><div class="check-chips">${chips || '<span class="chip-pending">Sin checklist</span>'}</div><div class="check-progress">${hechos}/${total} comprobaciones${faltan.length ? ` · faltan ${faltan.length}` : ' · completo'}</div></div></div>
        ${faltan.length ? `<div class="fase-bloqueo fase-bloqueo--inline">${Icons.alertTriangle}<span>No se puede avanzar a Prueba hasta completar: ${this._esc(faltan.map(x => x.label).join(', '))}.</span></div>` : ''}
        ${p.entrega_observaciones ? `<div class="detail-field"><div class="detail-question">Observaciones</div><div class="detail-answer">${this._esc(p.entrega_observaciones)}</div></div>` : ''}
        ${foto}
        ${cerrado ? '' : `<div style="padding:0 16px 16px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-outline-green btn-sm" data-action="showEntregaForm" data-arg0="${p.id}">${Icons.pencil} Editar entrega</button>${contrato ? '' : '<span class="chip-pending">Contrato pendiente</span>'}</div>`}`
      : `<div class="detail-field"><div class="detail-answer" style="color:var(--gray-400)">Entrega pendiente. Registra la fecha y el checklist cuando el animal se entregue.</div></div>
        ${cerrado ? '' : `<div style="padding:0 16px 16px">${contrato
          ? `<button type="button" class="btn btn-primary btn-sm" data-action="showEntregaForm" data-arg0="${p.id}">${Icons.checkCircle} Registrar entrega</button>`
          : `<button type="button" class="btn btn-outline-green btn-sm" data-action="showContratoForm" data-arg0="${p.id}">${Icons.lock} Firma el contrato para registrar la entrega</button>`}</div>`}`}
    </div>`;
  },

  _pruebaFicha(p, opts) {
    const o = opts || {};
    const cerrado = !!o.cerrado;
    const list = (this.seguimientos || []).filter(x => String(x.adopcion_id) === String(p.id) && String(x.tipo || '').toLowerCase() === 'prueba');
    const ventana = p.fecha_entrega ? this._sumaMeses(p.fecha_entrega, 1) : '';
    const rows = list.length ? list.slice().reverse().map(r => {
      const marcas = this._checklistMarks(r.checklist);
      const chips = this._pruebaChecklist().map(it => `<span class="${marcas[it.id] ? 'chip-ok' : 'chip-pending'}">${marcas[it.id] ? Icons.check : Icons.x} ${this._esc(it.label)}</span>`).join('');
      const delBtn = cerrado ? '' : `<div style="margin-top:6px"><button type="button" class="btn btn-danger btn-sm" data-action="deleteSeguimiento" data-arg0="${this._esc(r.id)}">${Icons.trash} Eliminar prueba</button></div>`;
      return `<div class="prueba-row">
        <div class="detail-field"><div class="detail-question">${this._fmtFecha(r.fecha)} · <span class="estado-badge en_proceso">${this._esc(r.resultado || 'Sin resultado')}</span></div><div class="detail-answer"><div class="check-chips">${chips}</div>${r.nota ? `<div style="margin-top:8px">${this._esc(r.nota)}</div>` : ''}${delBtn}</div></div>
      </div>`;
    }).join('') : `<div class="detail-field"><div class="detail-answer" style="color:var(--gray-400)">Sin prueba registrada todavia.</div></div>`;
    const canAdd = !cerrado && !!p.fecha_entrega;
    const addBtn = cerrado
      ? ''
      : (canAdd
        ? `<div style="padding:0 16px 16px"><button type="button" class="btn btn-primary btn-sm" data-action="showPruebaForm" data-arg0="${p.id}">${Icons.plus} Registrar prueba</button></div>`
        : `<div style="padding:0 16px 16px"><button type="button" class="btn btn-outline-green btn-sm" disabled aria-disabled="true" title="Registra primero la entrega">${Icons.lock} Registrar prueba</button><div class="detail-section-note" style="padding:8px 0 0">La prueba de adaptación se registra tras la entrega del animal.</div></div>`);
    return `<div class="detail-section"><div class="detail-section-title">${Icons.activity} Prueba de adaptacion <span class="section-chip">15-30 dias</span></div>
      <div class="detail-section-note">Periodo corto para comprobar que el animal se adapta. No es lo mismo que el seguimiento a largo plazo (1, 3, 6 y 12 meses), que se gestiona en la sección de seguimiento post-adopción.</div>
      ${p.fecha_entrega ? `<div class="detail-field"><div class="detail-question">Periodo orientativo</div><div class="detail-answer">${this._fmtFecha(p.fecha_entrega)} → ${ventana ? this._fmtFecha(ventana) : '30 dias'}</div></div>` : '<div class="detail-section-note">Registra primero la entrega para calcular el periodo orientativo de adaptacion.</div>'}
      ${rows}
      ${addBtn}
    </div>`;
  },

  // Datos del animal que se imprimen en el contrato. El contrato firmado
  // manda sobre la ficha viva para que el documento no cambie si luego se
  // edita el animal; mientras se firma se usa la ficha enlazada al caso.
  _contratoAnimalDatos(p, c) {
    const link = (c && c.animal_id) || (p && p.animal_id) || '';
    const a = link ? this._byId(this.animales, link) : null;
    const val = (saved, live) => {
      if (saved !== undefined && saved !== null && saved !== '') return saved;
      if (live !== undefined && live !== null && live !== '') return live;
      return '';
    };
    return {
      nombre: val(c && c.animal, a && a.nombre) || (p && p.animal) || '',
      nombre_definitivo: (c && c.nombre_definitivo) || '',
      foto: val(c && c.animal_foto, a ? this._fotoSrc(a, 'w800') : ''),
      especie: val(c && c.especie, a && a.especie),
      raza: val(c && c.raza, a && a.raza),
      edad: val(c && c.edad, a && a.edad),
      sexo: val(c && c.animal_sexo, a && a.sexo),
      microchip: val(c && c.animal_microchip, a && a.microchip),
      fecha_nacimiento: val(c && c.animal_fecha_nacimiento, a && a.fecha_nacimiento),
      peso: val(c && c.animal_peso, a && a.peso),
      capa: val(c && c.animal_capa, a && a.capa),
      color: val(c && c.animal_color, a && a.color),
      tamano: val(c && c.animal_tamano, a && a.tamano),
      marcas: val(c && c.animal_marcas, a && a.marcas),
      pasaporte: val(c && c.animal_pasaporte, a && a.pasaporte),
      esterilizada: c && c.animal_esterilizada !== undefined && c.animal_esterilizada !== '' ? c.animal_esterilizada : (a ? a.esterilizada : ''),
      descripcion: val(c && c.animal_descripcion, a && a.descripcion)
    };
  },

  _contratoAnimalFichaHtml(p, c) {
    const a = this._contratoAnimalDatos(p, c);
    const siNo = v => (v === true || /^(si|sí|true|1)$/i.test(String(v)))
      ? 'Si'
      : ((v === false || /^(no|false|0)$/i.test(String(v))) ? 'No' : '—');
    const field = (label, value) => `<div><div class="label">${label}</div>${this._esc(value || '—')}</div>`;
    const foto = a.foto
      ? `<img src="${this._esc(a.foto)}" alt="${this._esc(a.nombre || 'Animal')}" loading="lazy" decoding="async">`
      : `<div class="contrato-doc-foto-vacia">${Icons.paw}<span>Sin foto</span></div>`;
    return `<div class="contrato-doc-animal">
      <div class="contrato-doc-foto">${foto}</div>
      <div class="contrato-doc-datos contrato-doc-grid">
        ${field('Nombre', a.nombre)}
        ${field('Nombre definitivo', a.nombre_definitivo)}
        ${field('Especie', a.especie)}
        ${field('N.º microchip', a.microchip)}
        ${field('Raza', a.raza)}
        ${field('Sexo', a.sexo)}
        ${field('Fecha de nacimiento', a.fecha_nacimiento ? this._fmtFecha(a.fecha_nacimiento) : '')}
        ${field('Capa', a.capa)}
        ${field('Color', a.color)}
        ${field('Tamaño', a.tamano)}
        ${field('Esterilización', siNo(a.esterilizada))}
        ${field('Otras reseñas', a.descripcion)}
      </div>
    </div>`;
  },

  // Bloque de identidad del animal que comparten los contratos de adopcion y
  // acogida. La foto y el nombre se guardan en la ficha del animal: si falta
  // foto, el contrato no se puede cerrar (el documento siempre lleva una).
  _contratoAnimalEditorHtml(opts) {
    const o = opts || {};
    const prefix = o.prefix || 'ct-animal';
    const nombre = o.nombre || '';
    const foto = o.foto || '';
    const paw = (typeof Icons !== 'undefined' && Icons.paw) || '';
    const fotoHtml = foto
      ? `<img src="${this._esc(foto)}" alt="${this._esc(nombre || 'Animal')}" loading="lazy" decoding="async">`
      : `<div class="contrato-animal-editor-foto-vacia">${paw}<span>Sin foto</span></div>`;
    return `<div class="contrato-animal-editor">
      <div class="contrato-animal-editor-head">
        <div>
          <div class="contrato-animal-editor-title">${paw} Animal del contrato</div>
          <div class="contrato-animal-editor-note">Revisa la identidad que aparecera en el documento. El nombre y la foto se guardan tambien en la ficha del animal.</div>
        </div>
        <span class="section-chip" id="${prefix}-foto-chip">${foto ? 'Foto incluida' : 'Falta foto'}</span>
      </div>
      <div class="contrato-animal-editor-grid">
        <div class="contrato-animal-editor-foto" id="${prefix}-foto-preview">${fotoHtml}</div>
        <div class="contrato-animal-editor-fields">
          <label class="contrato-acepta" style="margin:0 0 10px"><input type="checkbox" id="${prefix}-actualizar" checked><span>Actualizar la ficha del animal con estos datos (nombre, raza, edad, sexo, microchip y foto)</span></label>
          <div class="form-group"><label for="${prefix}-nombre">Nombre en el contrato *</label><input type="text" id="${prefix}-nombre" value="${this._esc(nombre)}" required><div class="form-hint">Si el animal va a tener un nombre nuevo o hay que corregir el actual, cambialo aqui: se actualizara tambien en su ficha y en el caso.</div></div>
          <div class="form-row"><div class="form-group"><label for="${prefix}-raza">Raza</label><input type="text" id="${prefix}-raza" value="${this._esc(o.raza || '')}" placeholder="Raza"></div><div class="form-group"><label for="${prefix}-edad">Edad</label><input type="text" id="${prefix}-edad" value="${this._esc(o.edad || '')}" placeholder="Ej: 2 años"></div></div>
          <div class="form-row"><div class="form-group"><label for="${prefix}-sexo">Sexo</label><select id="${prefix}-sexo"><option value="">—</option><option value="Macho" ${o.sexo === 'Macho' ? 'selected' : ''}>Macho</option><option value="Hembra" ${o.sexo === 'Hembra' ? 'selected' : ''}>Hembra</option></select></div><div class="form-group"><label for="${prefix}-microchip">Microchip</label><input type="text" id="${prefix}-microchip" value="${this._esc(o.microchip || '')}" placeholder="Numero de microchip"></div></div>
          <div class="form-group"><label for="${prefix}-foto">Foto del animal ${foto ? '' : '*'}</label><input type="file" id="${prefix}-foto" accept="image/*" data-change="_previewFotoAnimalContrato" data-cpass="el" data-carg0="${prefix}-foto-preview" data-carg1="${prefix}-foto-chip"><div class="form-hint">${foto ? 'Puedes mantener la foto actual o sustituirla.' : 'Obligatoria: el contrato debe incluir una imagen del animal.'} Se guarda en su ficha.</div></div>
        </div>
      </div>
    </div>`;
  },

  _previewFotoAnimalContrato(input, previewId, chipId) {
    const preview = this._el(previewId);
    const chip = this._el(chipId);
    if (!preview || !input || !input.files || !input.files[0]) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      preview.innerHTML = `<img src="${String(e.target.result || '').replace(/"/g, '&quot;')}" alt="Foto del animal">`;
      if (chip) chip.textContent = 'Foto nueva';
      if (previewId === 'ct-animal-foto-preview') {
        this._contratoAnimalFotoPreview = String(e.target.result || '');
        this._programarContratoPreview(0);
      }
    };
    reader.readAsDataURL(input.files[0]);
  },

  async _leerImagenContrato(file, maxW, maxH, quality) {
    if (!file) return null;
    return new Promise(resolve => {
      const r = new FileReader();
      r.onload = async ev => resolve(await this._downscaleImage(ev.target.result, maxW || 900, maxH || 900, quality || 0.8));
      r.onerror = () => resolve(null);
      r.readAsDataURL(file);
    });
  },

  // Aplica el nombre y la foto del animal al contrato y a la ficha viva.
  // Devuelve { nombre, foto, foto_drive_id }. Lanza si falta la foto.
  async _aplicarIdentidadAnimalContrato(opts) {
    const o = opts || {};
    const nombre = String(o.nombre || '').trim();
    if (!nombre) throw new Error('Indica el nombre del animal para el contrato');
    const prefix = o.prefix || 'ct-animal';
    const raza = String((this._el(prefix + '-raza') || {}).value || o.raza || '').trim();
    const edad = String((this._el(prefix + '-edad') || {}).value || o.edad || '').trim();
    const sexo = String((this._el(prefix + '-sexo') || {}).value || o.sexo || '').trim();
    const microchip = String((this._el(prefix + '-microchip') || {}).value || o.microchip || '').trim();
    let foto = String(o.fotoActual || '').trim();
    let fotoDriveId = '';
    let fotoUrl = '';
    let nueva = false;
    if (o.fotoFile) {
      const dataUrl = await this._leerImagenContrato(o.fotoFile, 900, 900, 0.8);
      if (!dataUrl) throw new Error('No se pudo leer la foto seleccionada');
      const raw = dataUrl.indexOf(',') !== -1 ? dataUrl.split(',')[1] : dataUrl;
      const up = await API.uploadFotoAnimal(raw, 'animal_' + nombre.replace(/\s+/g, '_') + '_' + Date.now() + '.jpg', 'image/jpeg', o.animalId || o.id || o.animal_id || '', nombre);
      if (!up || !up.data || !up.data.fileId) throw new Error('No se pudo subir la foto del animal');
      fotoDriveId = up.data.fileId;
      fotoUrl = up.data.webViewLink || up.data.webContentLink || '';
      foto = 'https://drive.google.com/thumbnail?id=' + fotoDriveId + '&sz=w800';
      nueva = true;
    }
    if (!foto) throw new Error('Sube una foto del animal: el contrato debe incluirla');
    const a = o.animalId ? this._byId(this.animales, o.animalId) : null;
    if (a && o.actualizarFicha !== false) {
      a.nombre = nombre;
      if (raza) a.raza = raza;
      if (edad) a.edad = edad;
      if (sexo) a.sexo = sexo;
      if (microchip) a.microchip = microchip;
      if (nueva) {
        a.foto_drive_id = fotoDriveId;
        a.foto_url = fotoUrl || foto;
        a.foto = foto;
      } else if (foto && !a.foto) {
        // Un contrato antiguo puede traer la foto y la ficha no: se copia.
        const m = foto.match(/[?&]id=([^&]+)/);
        a.foto_drive_id = m ? decodeURIComponent(m[1]) : '';
        a.foto_url = foto;
        a.foto = foto;
      }
      await this._updateLocalYApi('animales', a);
    }
    if (o.p && o.p.animal !== nombre) {
      o.p.animal = nombre;
      if (o.adopcionId) {
        try { await API.updateAdopcion(o.adopcionId, { animal: nombre }); }
        catch (err) { this._enqueueOp({ m: 'updateAdopcion', a: [o.adopcionId, { animal: nombre }] }); }
      }
    }
    if (o.acogidaId) {
      const c = this._byId(this.acogidas, o.acogidaId);
      if (c) {
        c.animal = nombre;
        try { await API.updateAcogida(o.acogidaId, { animal: nombre }); }
        catch (err) { this._enqueueOp({ m: 'updateAcogida', a: [o.acogidaId, { animal: nombre }] }); }
      }
    }
    this.saveLocal();
    return { nombre, foto, foto_drive_id: fotoDriveId, raza, edad, sexo, microchip };
  },

  // Datos de la entidad para los documentos. Los contratos nuevos guardan una
  // copia (entidad_*); los antiguos y los borradores usan la configuracion.
  // La precedencia vive en `PdfExport._entidadDatos`: el papel, el PDF del
  // servidor y este panel no pueden contar datos distintos.
  _contratoEntidadDatos(c) {
    if (typeof PdfExport !== 'undefined' && PdfExport._entidadDatos) return PdfExport._entidadDatos(c);
    return require('./pdf-export.js')._entidadDatos(c);
  },

  _contratoEntidadHtml(c, logo) {
    const e = this._contratoEntidadDatos(c);
    const dato = (label, value) => value
      ? `<span><b>${this._esc(label)}:</b> ${this._esc(value)}</span>`
      : '';
    const logoSrc = logo || 'assets/icons/logo-nebak.jpg';
    return `<div class="contrato-doc-entidad">
      <div class="contrato-doc-entidad-datos">
        <b>${this._esc(e.nombre)}</b>
        <span class="contrato-doc-entidad-rol">Entidad de protección animal</span>
        ${dato('CIF', e.cif)}
        ${dato('Domicilio', e.domicilio)}
        ${dato('Registro', e.registro)}
        ${dato('Email', e.email)}
        ${dato('Teléfono', e.telefono)}
        ${dato('Web', e.web)}
      </div>
      ${this._selloHtml(e, logoSrc)}
    </div>`;
  },

  // Hoja de estipulaciones que el adoptante firma junto al contrato (anexo).
  // Comparte texto y version con el contrato (ContratoTextos): la hoja, el
  // documento del modal y el PDF no pueden contar cosas distintas.
  _terminosAdopcionCuerpo(p, c, logo) {
    const cc = c || {};
    const T = this._contratoTextos();
    const nombre = cc.f1_nombre || (p && p.adoptante) || '[adoptante]';
    const animal = cc.animal || (p && p.animal) || '[animal]';
    const fecha = cc.fecha ? this._fmtFecha(cc.fecha) : '[fecha]';
    const ent = this._contratoEntidadDatos(cc);
    const tutor = this._contratoTutor(cc);
    const def = this._contratoImportesPorDefecto ? this._contratoImportesPorDefecto() : { donacion: 100, indemnizacion: 900 };
    // Misma regla que el contrato y el formulario: con vacio o texto, el valor del documento.
    const importe = (v, porDefecto) => this._contratoImporte
      ? this._contratoImporte(v, porDefecto)
      : (v != null && v !== '' ? v : porDefecto);
    const importes = {
      donacion: importe(cc.donacion_adoptante, def.donacion),
      indemnizacion: importe(cc.indemnizacion_importe, def.indemnizacion)
    };
    const version = T ? T.version : '2.0';
    const versionFecha = T ? T.fecha : '2026/11/18';
    const logoSrc = logo || 'assets/icons/logo-nebak.jpg';
    const firmaImg = (f, alt) => f && String(f).indexOf('data:') === 0
      ? `<img class="contrato-doc-firma-img" src="${this._esc(f)}" alt="${alt}">`
      : '';
    const tutorHtml = tutor ? `<div class="contrato-doc-firma">
          <div class="contrato-doc-firma-label">Tutor / persona de apoyo</div>
          ${firmaImg(tutor.f2_firma, 'Firma del tutor')}
          <b>${this._esc(tutor.f2_nombre)}</b><small>DNI ${this._esc(tutor.f2_dni || '—')}</small>
        </div>` : '';
    // El numero va dentro del primer parrafo: si no, queda solo en su linea.
    const estipulaciones = (T ? T.estipulaciones : []).map(est => {
      const x = T.texto(est, importes);
      const parrafos = x.parrafos.map((t, i) => `<p>${i === 0 ? `<b>${est.n}ª.</b> ` : ''}${this._esc(t)}</p>`).join('');
      const lista = x.lista.length
        ? `<ol class="contrato-doc-lista">${x.lista.map(t => `<li>${this._esc(t)}</li>`).join('')}</ol>`
        : '';
      return `<div class="contrato-doc-estipulacion">${parrafos}${lista}</div>`;
    }).join('');
    // Anexo de condiciones complementarias (D-C5): periodo de prueba,
    // seguimiento, microchip y datos personales. Va al final de la hoja para
    // que el adoptante lo firme junto a las estipulaciones.
    const anexo = (T && T.anexo) ? `<h3>${this._esc(T.anexo.titulo)}</h3>
      <p class="contrato-doc-nota">${this._esc(T.anexo.intro)}</p>
      ${(T.anexo.clausulas || []).map(cl => `<div class="contrato-doc-estipulacion">${cl.parrafos.map((t, i) => `<p>${i === 0 ? `<b>${this._esc(cl.titulo)}.</b> ` : ''}${this._esc(t)}</p>`).join('')}</div>`).join('')}` : '';
    return `<div class="contrato-doc-header">
        <img src="${this._esc(logoSrc)}" alt="${this._esc(ent.nombre)}">
        <div><div class="contrato-doc-title">Hoja de estipulaciones</div><div class="contrato-doc-sub">Anexo del contrato · ${this._esc(ent.nombre)} · Versión ${this._esc(version)} (${this._esc(versionFecha)})</div></div>
      </div>
      <div class="contrato-doc-meta">
        <div><div class="label">Adoptante</div><b>${this._esc(nombre)}</b></div>
        <div><div class="label">Animal</div><b>${this._esc(animal)}</b></div>
        <div><div class="label">Fecha</div>${this._esc(fecha)}</div>
        <div><div class="label">Documento</div>Hoja de estipulaciones (anexo)</div>
      </div>
      <p class="contrato-doc-intro">El Adoptante declara haber leído y aceptado las estipulaciones que se recogen a continuación, que forman parte del contrato de adopción firmado con la Asociación y que se adjuntan a él revisadas y firmadas.</p>
      ${this._contratoEntidadHtml(cc, logo)}
      ${estipulaciones}
      ${anexo}
      <div class="contrato-doc-firmas contrato-doc-firmas--aceptacion">
        <div class="contrato-doc-firma">
          <div class="contrato-doc-firma-label">Aceptado por el adoptante</div>
          ${firmaImg(cc.f1_firma, 'Firma del adoptante')}
          <b>${this._esc(nombre)}</b><small>DNI ${this._esc(cc.f1_dni || '—')} · ${this._esc(fecha)}</small>
        </div>
        ${tutorHtml}
      </div>
      <div class="contrato-doc-nota">Hoja de estipulaciones · versión ${this._esc(version)} (${this._esc(versionFecha)}). Se entrega junto al contrato de adopción y forma parte del expediente.</div>`;
  },

  _terminosAdopcionHtml(p, c, logo) {
    return `<div class="contrato-doc">${this._terminosAdopcionCuerpo(p, c, logo)}</div>`;
  },

  // Un segundo firmante solo es tutor si no representa a la propia entidad.
  // Asi el bloque de Grupo Nebak se pinta siempre y el tutor no lo sustituye.
  _contratoTutor(c) {
    if (!c || !String(c.f2_nombre || '').trim()) return null;
    const rol = String(c.f2_rol || '');
    const nombre = String(c.f2_nombre || '');
    if (/entidad|asociaci[oó]n|grupo\s*nebak/i.test(rol + ' ' + nombre)) return null;
    return c;
  },

  // Persona responsable de la cláusula 65 (adoptantes mayores de 65 años).
  // Solo hay cláusula si se marca la edad o si ya hay datos guardados.
  _contratoResponsable65(c) {
    const x = c || {};
    const marcado = /^(1|si|sí|true|on|x)$/i.test(String(x.adoptante_mayor_65 == null ? '' : x.adoptante_mayor_65));
    const datos = ['responsable_nombre', 'responsable_dni', 'responsable_telefono', 'responsable_email', 'responsable_direccion']
      .some(k => String(x[k] == null ? '' : x[k]).trim());
    return (marcado || datos) ? x : null;
  },

  // Bloque de la cláusula 65 en el documento del modal, con las mismas clases
  // que el resto del contrato. Devuelve '' si el adoptante no es mayor de 65.
  _contratoClausula65Html(c, T) {
    const r65 = this._contratoResponsable65(c);
    if (!r65 || !T || !T.clausula65) return '';
    const k = T.clausula65;
    const field = (label, value) => `<div><div class="label">${this._esc(label)}</div>${this._esc(value || '—')}</div>`;
    return `<div class="contrato-doc-tutor-page contrato-doc-clausula65">
        <h3>${this._esc(k.titulo)}</h3>
        ${k.parrafos.map(p => `<p>${this._esc(p)}</p>`).join('')}
        <h3>Datos de la persona responsable designada</h3>
        <div class="contrato-doc-grid">
          ${field('Nombre completo', r65.responsable_nombre)}
          ${field('DNI/NIE', r65.responsable_dni)}
          ${field('Teléfono de contacto', r65.responsable_telefono)}
          ${field('Correo electrónico', r65.responsable_email)}
          ${field('Dirección', r65.responsable_direccion)}
        </div>
        <div class="contrato-doc-firmas">
          <div class="contrato-doc-firma">
            <div class="contrato-doc-firma-label">Firma del adoptante</div>
            <b>${this._esc(c.f1_nombre || '[adoptante]')}</b><small>DNI ${this._esc(c.f1_dni || '—')}</small>
          </div>
          <div class="contrato-doc-firma">
            <div class="contrato-doc-firma-label">Firma de la persona responsable</div>
            <b>${this._esc(r65.responsable_nombre || '—')}</b><small>DNI/NIE ${this._esc(r65.responsable_dni || '—')}</small>
          </div>
        </div>
      </div>`;
  },

  // Sello de la entidad: si el usuario ha subido una imagen de sello (o la
  // config la aporta) se usa esa; si no, se pinta el sello real de la
  // asociación que viaja con la app. Asi el documento y el PDF llevan el mismo
  // sello que el papel de la entidad (no un sello dibujado con CSS).
  _selloUrl() {
    try {
      const cfg = (typeof CONFIG !== 'undefined' && CONFIG.contrato && CONFIG.contrato.sello_url) || '';
      return localStorage.getItem('gn_sello_url') || cfg || '';
    } catch (e) { return ''; }
  },
  _selloHtml(ent, logo) {
    let url = this._selloUrl() || 'assets/contratos/sello-nebak.jpg';
    // El mismo markup se usa en el modal y en el PDF (ventana de impresion):
    // se resuelve a URL absoluta para que la ruta relativa tambien cargue ahi.
    if (!/^(data:|https?:|blob:)/i.test(url) && typeof document !== 'undefined' && document.baseURI) {
      try { url = new URL(url, document.baseURI).href; } catch (e) { /* se deja tal cual */ }
    }
    const nombre = (ent && ent.nombre) || 'la entidad';
    return `<div class="contrato-doc-sello contrato-doc-sello--img" aria-label="Sello de la entidad"><img src="${this._esc(url)}" alt="Sello de ${this._esc(nombre)}"></div>`;
  },

  // Textos legales compartidos (contrato y hoja de estipulaciones). Se pide
  // siempre por aqui para que guardado, modal y PDF lean la misma version.
  _contratoTextos() {
    return (typeof module !== 'undefined' && module.exports)
      ? require('./contrato-textos.js')
      : (typeof ContratoTextos !== 'undefined' ? ContratoTextos : null);
  },

  // Documento que se muestra en el modal de contrato. El PDF definitivo lo
  // genera PdfExport con el mismo texto de ContratoTextos: aqui solo cambia
  // el envoltorio (clases del modal), nunca las estipulaciones.
  _contratoTerminosHtml(p, contrato) {
    const c = contrato || {};
    const T = this._contratoTextos();
    const a = this._contratoAnimalDatos(p, c);
    const nombre = c.f1_nombre || (p && p.adoptante) || '[adoptante]';
    const fecha = c.fecha ? this._fmtFecha(c.fecha) : '[fecha]';
    const ciudad = c.ciudad || 'Irún';
    const ent = this._contratoEntidadDatos(c);
    const def = this._contratoImportesPorDefecto ? this._contratoImportesPorDefecto() : { donacion: 100, indemnizacion: 900 };
    // Misma regla que el PDF y el formulario: con vacio o texto, el valor del documento.
    const importe = (v, porDefecto) => this._contratoImporte
      ? this._contratoImporte(v, porDefecto)
      : (v != null && v !== '' ? v : porDefecto);
    const importes = {
      donacion: importe(c.donacion_adoptante, def.donacion),
      indemnizacion: importe(c.indemnizacion_importe, def.indemnizacion)
    };
    const tutor = this._contratoTutor(c);
    const firmaImg = (f, alt) => f && String(f).indexOf('data:') === 0
      ? `<img class="contrato-doc-firma-img" src="${this._esc(f)}" alt="${alt}">`
      : '';
    const f1Block = `<div class="contrato-doc-firma">
      <div class="contrato-doc-firma-label">Adoptante</div>
      ${firmaImg(c.f1_firma, 'Firma del adoptante')}
      <b>${this._esc(nombre)}</b><small>DNI ${this._esc(c.f1_dni || '—')}</small>
    </div>`;
    const tutorBlock = tutor ? `<div class="contrato-doc-firma">
      <div class="contrato-doc-firma-label">Tutor / persona de apoyo</div>
      ${firmaImg(c.f2_firma, 'Firma del tutor')}
      <b>${this._esc(c.f2_nombre)}</b><small>DNI ${this._esc(c.f2_dni || '—')}</small>
    </div>` : '';
    const entidadFirma = firmaImg(c.entidad_firma, 'Firma de la entidad')
      || (!tutor ? firmaImg(c.f2_firma, 'Firma de la entidad') : '');
    const entidadBlock = `<div class="contrato-doc-firma">
      <div class="contrato-doc-firma-label">Firma Asociación</div>
      ${entidadFirma}
      ${this._selloHtml(ent, 'assets/icons/logo-nebak.jpg')}
      <b>${this._esc(ent.nombre)}</b><small>Entidad</small>
    </div>`;
    const tutorHtml = tutor ? `
      <div class="contrato-doc-tutor-page">
        <h3>Anexo I. Datos del tutor o persona de apoyo</h3>
        <div class="contrato-doc-grid contrato-doc-tutor">
          <div><div class="label">Nombre</div>${this._esc(c.f2_nombre)}</div>
          <div><div class="label">DNI</div>${this._esc(c.f2_dni || '—')}</div>
          <div><div class="label">Relación con el adoptante</div>${this._esc(c.f2_relacion || c.f2_rol || '—')}</div>
          <div><div class="label">Domicilio</div>${this._esc(c.f2_direccion || '—')}</div>
          <div><div class="label">Email</div>${this._esc(c.f2_email || '—')}</div>
          <div><div class="label">Teléfono</div>${this._esc(c.f2_telefono || '—')}</div>
        </div>
        <p>La persona tutora se compromete a asumir el cuidado del animal si el adoptante no pudiera hacerlo. Su firma es obligatoria y firma este contrato junto al adoptante.</p>
      </div>` : '';
    const estipulaciones = (T ? T.estipulaciones : []).map(est => {
      const x = T.texto(est, importes);
      // El numero va dentro del primer parrafo: si no, queda solo en su linea.
      const parrafos = x.parrafos.map((t, i) => `<p>${i === 0 ? `<b>${est.n}ª.</b> ` : ''}${this._esc(t)}</p>`).join('');
      const lista = x.lista.length
        ? `<ol class="contrato-doc-lista">${x.lista.map(t => `<li>${this._esc(t)}</li>`).join('')}</ol>`
        : '';
      return `<div class="contrato-doc-estipulacion">${parrafos}${lista}</div>`;
    }).join('');
    return `<div class="contrato-doc">
      <div class="contrato-doc-header">
        <img src="assets/icons/logo-nebak.jpg" alt="Grupo Nebak">
        <div><div class="contrato-doc-title">${this._esc(T ? T.titulo : 'Contrato de adopción')}</div><div class="contrato-doc-sub">${this._esc(ent.nombre)} · Documento de ${this._esc(fecha)}</div></div>
      </div>
      <p>En <b>${this._esc(ciudad)}</b>, a <b>${this._esc(fecha)}</b>.</p>
      <p>De una parte, <b>${this._esc(ent.nombre)}</b>${ent.cif ? `, con CIF <b>${this._esc(ent.cif)}</b>` : ''}${ent.domicilio ? `, con domicilio en <b>${this._esc(ent.domicilio)}</b>` : ''}${ent.telefono ? `, con teléfonos de contacto <b>${this._esc(ent.telefono)}</b>` : ''}, en adelante, <b>la Asociación</b>.</p>
      <p>De otra parte, <b>${this._esc(nombre)}</b>, mayor de edad, que actúa en su propio nombre y derecho, con DNI <b>${this._esc(c.f1_dni || '[DNI]')}</b>${c.f1_direccion ? `, con domicilio en <b>${this._esc(c.f1_direccion)}</b>` : ''}${c.f1_telefono ? `, teléfono <b>${this._esc(c.f1_telefono)}</b>` : ''}${c.f1_email ? `, y correo electrónico <b>${this._esc(c.f1_email)}</b>` : ''}, en adelante, <b>el Adoptante</b>.</p>
      <p>Ambas partes acuerdan celebrar el presente contrato, de acuerdo con los siguientes <b>datos de adopción</b>.</p>
      <h3>Datos de adopción</h3>
      ${this._contratoAnimalFichaHtml(p, c)}
      <div class="contrato-doc-nota">${this._esc(T ? T.notaEstipulaciones : '')}</div>
      <h3>Estipulaciones</h3>
      ${estipulaciones}
      ${tutorHtml}
      ${this._contratoClausula65Html(c, T)}
      <div class="contrato-doc-firmas">
        ${f1Block}
        ${tutorBlock}
        ${entidadBlock}
      </div>
      <div class="contrato-doc-nota">${contrato ? 'Documento firmado. El PDF definitivo incluye las firmas y los datos completos de todas las partes.' : 'Este es el documento base. Al firmar se genera el PDF definitivo con los datos de todas las partes.'}</div>
    </div>`;
  },

  async showEntregaForm(id) {
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado. Recarga la lista.', 'warning'); return; }
    if (p.desenlace) { this.showSnackbar('El caso está cerrado; no se puede editar la entrega.', 'warning'); return; }
    await this._ensureListas(['contratos']);
    if (!this._contratoDeAdopcion(id)) {
      this.showSnackbar('Firma el contrato de adopcion antes de registrar la entrega.', 'warning');
      this.showContratoForm(id);
      return;
    }
    const marcas = this._checklistMarks(p.entrega_checklist);
    this.showFormModal('Registrar entrega · ' + (p.animal || ''), `
      <form data-submit="saveEntrega" data-sarg0="${id}">
        <div class="alert-item info" style="margin-bottom:14px">${Icons.info} <span>Registra la entrega fisica del animal. El checklist ayuda a comprobar que todo esta listo.</span></div>
        <div class="form-row"><div class="form-group"><label for="en-fecha">Fecha de entrega *</label><input type="date" id="en-fecha" value="${this._esc(p.fecha_entrega || new Date().toISOString().slice(0,10))}" required></div><div class="form-group"><label for="en-recibe">Persona que recibe</label><input type="text" id="en-recibe" value="${this._esc(p.adoptante || '')}" placeholder="Nombre del adoptante"></div></div>
        <div class="form-group"><label>Checklist de entrega</label><div class="check-grid">${this._entregaChecklist().map(it => { const fijo = it.id === 'contrato'; return `<label class="check-item"><input type="checkbox" id="en-chk-${it.id}" ${(fijo || marcas[it.id]) ? 'checked' : ''} ${fijo ? 'disabled' : ''}><span>${this._esc(it.label)}${fijo ? ' (ya verificado)' : ''}${it.opcional ? ' (opcional)' : ''}</span></label>`; }).join('')}</div></div>
        <div class="form-group"><label for="en-foto">Foto de la entrega (opcional)</label><input type="file" id="en-foto" accept="image/*"><div style="font-size:var(--text-xs);color:var(--gray-400);margin-top:4px">Se sube a Drive y queda enlazada al caso.</div></div>
        <div class="form-group"><label for="en-obs">Observaciones</label><textarea id="en-obs" rows="3" placeholder="Estado del animal, acuerdos, material entregado...">${this._esc(p.entrega_observaciones || '')}</textarea></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar entrega</button></div>
      </form>`);
  },

  async saveEntrega(e, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado. Recarga la lista.', 'warning'); finGuardar(); return; }
    if (p.desenlace) { this.showSnackbar('El caso está cerrado; no se puede editar la entrega.', 'warning'); finGuardar(); return; }
    const fecha = (document.getElementById('en-fecha').value || '').trim();
    if (!fecha) { this.showSnackbar('Indica la fecha de entrega', 'warning'); finGuardar(); return; }
    const marcas = {};
    this._entregaChecklist().forEach(it => {
      const el = document.getElementById('en-chk-' + it.id);
      if (it.id === 'contrato' || (el && el.checked)) marcas[it.id] = true;
    });
    const data = {
      fecha_entrega: fecha,
      entrega_checklist: JSON.stringify(marcas),
      entrega_observaciones: (document.getElementById('en-obs').value || '').trim(),
      entrega_recibe: (document.getElementById('en-recibe').value || '').trim()
    };
    const fotoInput = document.getElementById('en-foto');
    if (fotoInput && fotoInput.files && fotoInput.files[0]) {
      try {
        const dataUrl = await new Promise(resolve => {
          const r = new FileReader();
          r.onload = async ev => resolve(await this._downscaleImage(ev.target.result, 1200, 1200, 0.8));
          r.onerror = () => resolve(null);
          r.readAsDataURL(fotoInput.files[0]);
        });
        if (dataUrl) {
          const raw = dataUrl.indexOf(',') !== -1 ? dataUrl.split(',')[1] : dataUrl;
          const up = await API.uploadDocumento(raw, `entrega_${(p.animal || 'animal').replace(/\s+/g,'_')}_${Date.now()}.jpg`, 'image/jpeg', 'entrega', p.animal_id || '', p.animal || '');
          if (up.data && (up.data.webViewLink || up.data.fileId)) {
            data.entrega_foto_url = up.data.webViewLink || ('https://drive.google.com/thumbnail?id=' + up.data.fileId + '&sz=w800');
            data.entrega_foto_id = up.data.fileId || '';
          }
        }
      } catch (err) {
        this.showSnackbar('La foto de entrega no se pudo subir: ' + this._errMsg(err), 'warning');
      }
    }
    try { await API.updateAdopcion(id, data); }
    catch (err) { this._snackErr(err, 'No se pudo guardar la entrega: ' + this._errMsg(err)); finGuardar(); return; }
    Object.assign(p, data);
    this.saveLocal();
    this._regLog('adopcion', 'Entrega registrada (' + (p.animal || '') + ')', 'adopcion', id);
    const faltan = this._entregaFaltantes({ entrega_checklist: data.entrega_checklist });
    finGuardar();
    this.closeFormModal();
    this.viewAdopcion(id);
    this.showSnackbar(faltan.length
      ? 'Entrega guardada. Faltan ' + faltan.length + ' comprobaciones del checklist para avanzar.'
      : 'Entrega registrada. Checklist completo.', faltan.length ? 'warning' : 'success');
  },

  async showPruebaForm(id) {
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado. Recarga la lista.', 'warning'); return; }
    if (p.desenlace) { this.showSnackbar('El caso está cerrado; no se puede registrar la prueba.', 'warning'); return; }
    if (!p.fecha_entrega) { this.showSnackbar('Registra primero la fecha de entrega para poder añadir la prueba de adaptación.', 'warning'); return; }
    await this._ensureListas(['seguimientos']);
    this.showFormModal('Prueba de adaptacion · ' + (p.animal || ''), `
      <form data-submit="savePrueba" data-sarg0="${id}">
        <div class="alert-item info" style="margin-bottom:14px">${Icons.info} <span>La <b>prueba</b> es el periodo corto de adaptacion (15-30 dias). El <b>seguimiento</b> se registra despues, a 1, 3, 6 y 12 meses.</span></div>
        <div class="form-row"><div class="form-group"><label for="pb-fecha">Fecha *</label><input type="date" id="pb-fecha" value="${new Date().toISOString().slice(0,10)}" required></div><div class="form-group"><label for="pb-resultado">Resultado *</label><select id="pb-resultado" required><option value="Continua la adopcion">Continua la adopcion</option><option value="Seguimiento especial">Seguimiento especial</option><option value="Devolucion recomendada">Devolucion recomendada</option></select></div></div>
        <div class="form-group"><label>Checklist de adaptacion</label><div class="check-grid">${this._pruebaChecklist().map(it => `<label class="check-item"><input type="checkbox" id="pb-chk-${it.id}"><span>${this._esc(it.label)}</span></label>`).join('')}</div></div>
        <div class="form-group"><label for="pb-nota">Observaciones</label><textarea id="pb-nota" rows="3" placeholder="Como esta el animal, incidencias, acuerdos..."></textarea></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar prueba</button></div>
      </form>`);
  },

  async savePrueba(e, adopcionId) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const p = this._byId(this.adopciones, adopcionId);
    if (!p) { this.showSnackbar('Caso no encontrado. Recarga la lista.', 'warning'); finGuardar(); return; }
    if (p.desenlace) { this.showSnackbar('El caso está cerrado; no se puede registrar la prueba.', 'warning'); finGuardar(); return; }
    if (!p.fecha_entrega) { this.showSnackbar('Registra primero la fecha de entrega para poder añadir la prueba de adaptación.', 'warning'); finGuardar(); return; }
    const marcas = {};
    this._pruebaChecklist().forEach(it => {
      const el = document.getElementById('pb-chk-' + it.id);
      if (el && el.checked) marcas[it.id] = true;
    });
    const resultado = document.getElementById('pb-resultado').value;
    const row = {
      id: 'seg_' + Date.now().toString(36),
      adopcion_id: p.id,
      adoptante: p.adoptante || '',
      animal: p.animal || '',
      fecha: document.getElementById('pb-fecha').value || new Date().toISOString().slice(0, 10),
      tipo: 'Prueba',
      resultado,
      checklist: JSON.stringify(marcas),
      nota: (document.getElementById('pb-nota').value || '').trim() || ('Prueba de adaptacion: ' + resultado)
    };
    if (!this.seguimientos) this.seguimientos = [];
    this.seguimientos.push(row);
    this.saveLocal();
    this._apiCreateRow(() => API.createSeguimiento(row), { m: 'createSeguimiento', a: [row] });
    this._regLog('seguimiento', 'Prueba de adaptacion (' + resultado + ') en adopcion de ' + (p.animal || ''), 'seguimiento', row.id);
    finGuardar();
    this.closeFormModal();
    this.viewAdopcion(adopcionId);
    this.showSnackbar('Prueba guardada', 'success');
  },

  _fasesAdopcion() {
    return ['Encuesta recibida', 'Revision', 'Visita domiciliaria', 'Contrato', 'Entrega', 'Prueba', 'Seguimiento'];
  },

  _usuarioActual() {
    try {
      if (typeof Auth !== 'undefined' && Auth.currentUser) {
        return Auth.currentUser.name || Auth.currentUser.email || 'Usuario';
      }
    } catch {}
    try {
      if (this.userProfile && (this.userProfile.name || this.userProfile.email)) {
        return this.userProfile.name || this.userProfile.email;
      }
    } catch {}
    return 'Usuario';
  },

  _historialFasesDe(adopcionId) {
    return (this.historialFasesAdopcion || []).filter(h => String(h.adopcion_id) === String(adopcionId));
  },

  _historialEventoLabel(ev) {
    const map = { avance: 'Avance', retroceso: 'Retroceso', anulacion: 'Anulación', devolucion: 'Devolución', cierre: 'Cierre', nota: 'Nota' };
    return map[ev && ev.accion] || (ev && ev.accion) || 'Evento';
  },

  async _registrarHistorialFase(data) {
    const row = Object.assign({
      id: 'hfa_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      fecha: new Date().toISOString(),
      usuario: this._usuarioActual(),
      nota: '',
      fase_origen: '',
      fase_destino: '',
      accion: 'evento',
      created_at: new Date().toISOString()
    }, data || {});
    if (!Array.isArray(this.historialFasesAdopcion)) this.historialFasesAdopcion = [];
    this.historialFasesAdopcion.push(row);
    this.saveLocal();
    try {
      await API.createHistorialFaseAdopcion(row);
    } catch (err) {
      // Se mantiene en local y se reintentará en flujos manuales si aplica; no bloquear UX principal
      console.warn('No se pudo guardar historial de fase en backend:', err);
    }
    return row;
  },

  _faseIdx(fase) { return this._fasesAdopcion().indexOf(fase); },

  // Progreso del caso dentro de la pipeline historica. `pct` se usa para la
  // barra visual (0% en la primera fase, 100% en Seguimiento).
  _faseProgreso(p) {
    const fases = this._fasesAdopcion();
    const idx = Math.max(0, fases.indexOf(p && p.fase));
    return { idx, total: fases.length, pct: fases.length > 1 ? Math.round((idx / (fases.length - 1)) * 100) : 0 };
  },

  // Stepper accesible de fases. `mini` se usa en tarjetas compactas.
  _faseStepperHtml(fases, actual, opts) {
    const list = fases || [];
    const idx = Math.max(0, list.indexOf(actual));
    const mini = !!(opts && opts.mini);
    const check = (typeof Icons !== 'undefined' && Icons.check) || '';
    return `<ol class="fase-stepper${mini ? ' fase-stepper--mini' : ''}" role="list" aria-label="Fases del proceso">${list.map((f, i) => {
      const estado = i < idx ? 'is-done' : (i === idx ? 'is-current' : 'is-pending');
      return `<li class="fase-stepper-step ${estado}" role="listitem"${i === idx ? ' aria-current="step"' : ''}><span class="fase-stepper-dot">${i < idx ? check : (i + 1)}</span><span class="fase-stepper-label">${this._esc(f)}</span></li>`;
    }).join('')}</ol>`;
  },

  // Texto y enfoque de cada fase. `Prueba` es el periodo corto de adaptacion
  // (15-30 dias) y `Seguimiento` el acompanamiento a largo plazo (1, 3, 6 y 12
  // meses). Se mantienen los nombres historicos para no romper los datos.
  _faseInfo(fase) {
    const map = {
      'Encuesta recibida': { desc: 'Solicitud recibida desde el formulario. Revisa los datos de contacto y el animal solicitado.', tono: 'info' },
      'Revision': { desc: 'Revisa el cuestionario, contacta con el adoptante y valora la idoneidad antes de la visita.', tono: 'info' },
      'Visita domiciliaria': { desc: 'Comprueba el entorno donde vivirá el animal. Anota fecha y observaciones en las notas del caso.', tono: 'info' },
      'Contrato': { desc: 'Firma del contrato de adopción. Es obligatorio firmarlo antes de pasar a Entrega.', tono: 'warning' },
      'Entrega': { desc: 'Entrega física del animal. Registra la fecha, completa el checklist (los opcionales no bloquean) y adjunta una foto si quieres.', tono: 'warning' },
      'Prueba': { desc: 'Periodo de adaptación (15-30 días). Comprueba alimentación, descanso, convivencia y salud. Registra la prueba antes de pasar a Seguimiento.', tono: 'info' },
      'Seguimiento': { desc: 'Seguimiento post-adopción a largo plazo (1, 3, 6 y 12 meses). Registra llamadas, visitas o emails en cada hito.', tono: 'success' }
    };
    return Object.assign({ fase, label: fase }, map[fase] || { desc: '', tono: 'info' });
  },

  // Requisito que hay que cumplir ANTES de avanzar desde la fase actual.
  // Devuelve null cuando se puede avanzar. Puro para poder testearlo.
  _requisitoAvance(p, contrato, seguimientos) {
    const fase = p && p.fase;
    if (fase === 'Contrato' && !contrato) return 'Firma el contrato de adopcion antes de pasar a la fase Entrega.';
    if (fase === 'Entrega') {
      if (!(p && p.fecha_entrega)) return 'Registra la fecha de entrega antes de pasar a la fase Prueba.';
      const faltan = this._entregaFaltantes(p);
      if (faltan.length) return 'Completa el checklist de entrega antes de pasar a Prueba (faltan: ' + faltan.map(x => x.label).join(', ') + ').';
    }
    if (fase === 'Prueba' && !this._pruebaRegistrada(p && p.id, seguimientos)) return 'Registra la prueba de adaptación (15-30 días) antes de pasar a Seguimiento.';
    return null;
  },

  // Items obligatorios del checklist de entrega que aun no estan marcados.
  // Los marcados como `opcional` no bloquean el avance de fase.
  _entregaFaltantes(p) {
    const marcas = this._checklistMarks(p && p.entrega_checklist);
    return this._entregaChecklist().filter(it => !it.opcional && !marcas[it.id]);
  },

  _pruebaRegistrada(adopcionId, seguimientos) {
    return (seguimientos || this.seguimientos || []).some(x =>
      String(x.adopcion_id) === String(adopcionId) && String(x.tipo || '').toLowerCase() === 'prueba'
    );
  },

  // Suma meses a una fecha ISO/dd-mm-aaaa y devuelve ISO (o '' si no es fecha).
  _sumaMeses(fecha, meses) {
    const partes = this._partesFecha(fecha);
    if (!partes) return '';
    const d = new Date(Date.UTC(partes.y, partes.m + Number(meses || 0), partes.d));
    return d.toISOString().slice(0, 10);
  },

  // Hitos de seguimiento a largo plazo calculados desde la fecha de entrega.
  // `hecho` se marca con el campo `hito` (1m/3m/6m/12m) o, como respaldo, con
  // una fila de seguimiento cercana a la fecha prevista.
  _seguimientoHitos(p, seguimientos) {
    const base = p && p.fecha_entrega;
    const rows = (seguimientos || this.seguimientos || []).filter(x =>
      String(x.adopcion_id) === String(p && p.id) && String(x.tipo || '').toLowerCase() !== 'prueba'
    );
    return [1, 3, 6, 12].map(mes => {
      const hito = mes + 'm';
      const fecha = base ? this._sumaMeses(base, mes) : '';
      let row = rows.find(r => String(r.hito || '').toLowerCase() === hito);
      if (!row && fecha) {
        const due = this._tsFecha(fecha);
        row = rows.find(r => {
          const ts = this._tsFecha(r.fecha);
          return ts && due && Math.abs(ts - due) <= 20 * 86400000;
        });
      }
      return { mes, hito, etiqueta: mes + ' mes' + (mes === 1 ? '' : 'es'), fecha, hecho: !!row, row: row || null };
    });
  },

  _entregaChecklist() {
    return [
      { id: 'contrato', label: 'Contrato de adopcion firmado' },
      { id: 'microchip', label: 'Microchip implantado y registrado' },
      { id: 'vacunas', label: 'Vacunas al dia' },
      { id: 'desparasitacion', label: 'Desparasitacion al dia' },
      { id: 'esterilizacion', label: 'Esterilizacion (si procede)', opcional: true },
      { id: 'cartilla', label: 'Cartilla sanitaria entregada' },
      { id: 'pienso', label: 'Pienso de transicion entregado' },
      { id: 'transportin', label: 'Transportin / arnes entregado', opcional: true },
      { id: 'consejos', label: 'Consejos de adaptacion entregados' }
    ];
  },

  _pruebaChecklist() {
    return [
      { id: 'alimentacion', label: 'Come y bebe con normalidad' },
      { id: 'descanso', label: 'Duerme y descansa bien' },
      { id: 'hogar', label: 'Se adapta al hogar y a las rutinas' },
      { id: 'convivencia', label: 'Convivencia con ninos / personas' },
      { id: 'animales', label: 'Convivencia con otros animales' },
      { id: 'salud', label: 'Salud y visitas al veterinario' },
      { id: 'comportamiento', label: 'Comportamiento y paseos' }
    ];
  },

  // Siguiente paso recomendado segun la fase (tarjeta guia de la ficha).
  _faseGuia(p, contrato) {
    const fase = p && p.fase;
    if (fase === 'Contrato') {
      if (!contrato) return { tono: 'warning', title: 'Firma pendiente', text: 'Elige en la sección Contrato si subes el PDF ya firmado o creas el contrato ahora.', cta: 'contratoOpciones', ctaLabel: 'Ir al contrato' };
      // El PDF subido ya es el documento firmado: no se ofrece generar ni
      // enviar un contrato nuevo con datos que quizá no se rellenaron.
      if (this._contratoPdfSubido(contrato)) {
        return { tono: 'success', title: 'Contrato firmado', text: 'PDF firmado subido. Puedes avanzar a Entrega cuando quieras.' };
      }
      return { tono: 'success', title: 'Contrato firmado', text: 'Documento listo. Puedes enviarlo por email o avanzar a Entrega.', cta: 'email', ctaLabel: 'Enviar por email' };
    }
    if (fase === 'Entrega') {
      const faltan = this._entregaFaltantes(p);
      if (p && p.fecha_entrega && !faltan.length) {
        return { tono: 'success', title: 'Entrega completa', text: 'Fecha ' + this._fmtFecha(p.fecha_entrega) + '. Checklist completo. Puedes avanzar a Prueba.', cta: 'entrega', ctaLabel: 'Ver entrega' };
      }
      return { tono: 'warning', title: 'Entrega pendiente', text: p && p.fecha_entrega ? 'Faltan ' + faltan.length + ' comprobaciones del checklist para poder avanzar.' : 'Registra la fecha de entrega y completa el checklist antes de continuar.', cta: 'entrega', ctaLabel: 'Registrar entrega' };
    }
    if (fase === 'Prueba') {
      return this._pruebaRegistrada(p && p.id)
        ? { tono: 'success', title: 'Prueba registrada', text: 'La adaptación está documentada. Puedes avanzar a Seguimiento.', cta: 'prueba', ctaLabel: 'Registrar otra prueba' }
        : { tono: 'warning', title: 'Prueba pendiente', text: 'Registra la prueba de adaptación (15-30 días) para poder pasar a Seguimiento.', cta: 'prueba', ctaLabel: 'Registrar prueba' };
    }
    if (fase === 'Seguimiento') {
      const hitos = this._seguimientoHitos(p);
      const pend = hitos.filter(h => !h.hecho);
      return { tono: pend.length ? 'info' : 'success', title: 'Seguimiento post-adopción', text: pend.length ? 'Próximo hito: ' + pend[0].etiqueta + (pend[0].fecha ? ' (' + this._fmtFecha(pend[0].fecha) + ')' : '') + '. Registra llamadas, visitas o emails.' : 'Hitos de 1, 3, 6 y 12 meses completados.', cta: 'seguimiento', ctaLabel: 'Nuevo seguimiento' };
    }
    const info = this._faseInfo(fase);
    return { tono: info.tono, title: info.label, text: info.desc, cta: null, ctaLabel: '' };
  },

  _faseCtaAction(cta) {
    const map = { contrato: 'showContratoForm', contratoOpciones: 'irAContrato', entrega: 'showEntregaForm', prueba: 'showPruebaForm', seguimiento: 'showSeguimientoForm', email: 'showContratoEmailForm' };
    return map[cta] || 'viewAdopcion';
  },

  _faseGuiaHtml(p, contrato) {
    if (this._adopcionCerrada(p)) return '';
    const g = this._faseGuia(p, contrato);
    if (!g) return '';
    const icon = g.tono === 'success' ? Icons.checkCircle : (g.tono === 'warning' ? Icons.alertTriangle : Icons.info);
    const cta = g.cta
      ? `<button type="button" class="btn btn-sm ${g.tono === 'warning' ? 'btn-primary' : 'btn-outline-green'}" data-action="${this._faseCtaAction(g.cta)}" data-arg0="${this._esc(p.id)}">${this._esc(g.ctaLabel)}</button>`
      : '';
    return `<div class="fase-guia ${g.tono}"><div class="fase-guia-icon">${icon}</div><div class="fase-guia-body"><div class="fase-guia-title">${this._esc(g.title)}</div><div class="fase-guia-text">${this._esc(g.text)}</div></div>${cta}</div>`;
  },

  async avanzarFase(id, btn) {
    // Compat: se mantiene por si hay llamadas antiguas; el flujo principal usa modal.
    return this.showAvanzarFaseForm(id);
  },

  async showAvanzarFaseForm(id) {
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado', 'warning'); return; }
    if (p.desenlace) { this.showSnackbar('El caso está cerrado', 'warning'); return; }
    const fases = this._fasesAdopcion();
    const idx = fases.indexOf(p.fase);
    if (idx >= fases.length - 1) return;
    await this._ensureListas(['contratos', 'seguimientos', 'historialFasesAdopcion']);
    const bloqueo = this._requisitoAvance(p, this._contratoDeAdopcion(id), this.seguimientos);
    if (bloqueo) { this.showSnackbar(bloqueo, 'warning'); return; }
    const next = fases[idx + 1];
    const av = p.animal_id ? this._byId(this.animales, p.animal_id) : null;
    const decideAyto = next === 'Contrato' && this._contratoAyuntamiento(av);
    const decisionAyto = decideAyto ? `<div class="detail-section" style="margin-bottom:12px">
          <div class="detail-section-title">${Icons.fileText} Contrato con el Ayuntamiento de Irun</div>
          <div class="detail-section-note">Esta ficha tiene activado el contrato cedible al Ayuntamiento. Elige cómo continuar antes de pasar a Contrato.</div>
          <label class="decision-option"><input type="radio" name="af-destino-contrato" value="protocolo" checked><span><b>Continuar con nuestro protocolo</b><small>Se avanza a Contrato y se firma el contrato de la asociación.</small></span></label>
          <label class="decision-option"><input type="radio" name="af-destino-contrato" value="ayuntamiento"><span><b>Cerrar el caso y ceder la contratación al Ayuntamiento</b><small>El caso queda finalizado, sin contrato propio, y el animal adoptado.</small></span></label>
        </div>` : '';
    const hoy = this._hoyInput();
    this.showFormModal('Avanzar fase · ' + (p.animal || ''), `
      <form data-submit="guardarAvanceFase" data-sarg0="${id}">
        <div class="alert-item info" style="margin-bottom:14px">${Icons.info} <span>Vas a cerrar <b>${this._esc(p.fase)}</b> y avanzar a <b>${this._esc(next)}</b>. Se guardará quién realiza el cambio y la fecha indicada.</span></div>
        <div class="detail-section" style="margin-bottom:12px"><div class="detail-field"><div class="detail-question">Fase actual</div><div class="detail-answer">${this._esc(p.fase)}</div></div><div class="detail-field"><div class="detail-question">Siguiente fase</div><div class="detail-answer">${this._esc(next)}</div></div></div>
        ${decisionAyto}
        <div class="form-group"><label for="af-fecha">Fecha del movimiento *</label><input type="date" id="af-fecha" value="${hoy}" required></div>
        <div class="form-group"><label for="af-nota">Nota de cierre de fase (opcional)</label><textarea id="af-nota" rows="4" placeholder="Observaciones, acuerdos, incidencias... Si no hay nota, se registrará como &quot;Sin nota&quot;."></textarea></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">${Icons.arrowRight} Confirmar</button></div>
      </form>`);
  },

  async guardarAvanceFase(e, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const busyKey = 'fase:' + id;
    if (!this._busyStart(busyKey)) { finGuardar(); return; }
    this.showLoading();
    try {
      const p = this._byId(this.adopciones, id);
      if (!p) throw new Error('Caso no encontrado');
      const fases = this._fasesAdopcion();
      const idx = fases.indexOf(p.fase);
      if (idx >= fases.length - 1) throw new Error('Ya estás en la última fase');
      await this._ensureListas(['contratos', 'seguimientos', 'historialFasesAdopcion']);
      const bloqueo = this._requisitoAvance(p, this._contratoDeAdopcion(id), this.seguimientos);
      if (bloqueo) { this.showSnackbar(bloqueo, 'warning'); return; }
      const prevFase = p.fase;
      const newFase = fases[idx + 1];
      const fecha = (document.getElementById('af-fecha')?.value || '').trim() || this._hoyInput();
      const nota = (document.getElementById('af-nota')?.value || '').trim();
      const av = p.animal_id ? this._byId(this.animales, p.animal_id) : null;
      const destino = (document.querySelector('input[name="af-destino-contrato"]:checked') || {}).value || '';
      if (newFase === 'Contrato' && this._contratoAyuntamiento(av) && destino === 'ayuntamiento') {
        const solicitudOk = await this._cerrarCesionAyuntamiento(p, fecha, nota);
        finGuardar();
        this.closeFormModal();
        const abiertaC = this._detailVigente(this._adopcionPageId(), 'adopcion:' + id);
        const listaC = document.getElementById('page-' + this._adopcionPageId());
        if (listaC) await this.renderAdopciones(listaC);
        if (abiertaC) this.viewAdopcion(id, { ready: true });
        if (!solicitudOk) this.showSnackbar('Caso cerrado y cedido al Ayuntamiento, pero no se pudo actualizar la solicitud de origen.', 'warning');
        else this.showSnackbar('Caso cerrado: contratación cedida al Ayuntamiento de Irun', 'success');
        return;
      }
      try { await API.updateAdopcion(id, { fase: newFase, estado: `Fase: ${newFase}` }); }
      catch (err) { this._snackErr(err, 'No se pudo avanzar de fase'); return; }
      p.fase = newFase;
      p.estado = `Fase: ${newFase}`;
      await this._registrarHistorialFase({ adopcion_id: id, fase: prevFase, accion: 'avance', nota, usuario: this._usuarioActual(), fecha: this._fechaEventoISO(fecha), fase_origen: prevFase, fase_destino: newFase });
      this._regLog('adopcion', 'Fase avanzada a ' + newFase + ' (' + (p.animal || '') + ')', 'adopcion', id);
      this.saveLocal();
      finGuardar();
      this.closeFormModal();
      const abierta = this._detailVigente(this._adopcionPageId(), 'adopcion:' + id);
      const lista = document.getElementById('page-' + this._adopcionPageId());
      if (lista) await this.renderAdopciones(lista);
      if (abierta) this.viewAdopcion(id, { ready: true });
      this.showSnackbar('Fase actualizada: ' + newFase, 'success');
    } catch (err) {
      this._snackErr(err, 'No se pudo avanzar de fase: ' + this._errMsg(err));
    } finally {
      this.hideLoading();
      this._busyEnd(busyKey);
    }
  },

  async retrocederFase(id, btn) {
    // Compat: redirige al modal
    return this.showRetrocederFaseForm(id);
  },

  async showRetrocederFaseForm(id) {
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado', 'warning'); return; }
    if (p.desenlace) { this.showSnackbar('El caso está cerrado', 'warning'); return; }
    const fases = this._fasesAdopcion();
    const idx = fases.indexOf(p.fase);
    if (idx <= 0) return;
    const prev = fases[idx - 1];
    await this._ensureListas(['contratos', 'historialFasesAdopcion']);
    const conserva = [];
    if (this._contratoDeAdopcion(id)) conserva.push('contrato firmado');
    if (p.fecha_entrega) conserva.push('entrega registrada');
    const extra = conserva.length
      ? 'Se conservan los datos ya registrados (' + conserva.join(' y ') + '), pero el caso volverá a una fase anterior.'
      : 'No se borran datos, pero el caso volverá a la fase anterior.';
    const hoy = this._hoyInput();
    this.showFormModal('Retroceder fase · ' + (p.animal || ''), `
      <form data-submit="guardarRetrocesoFase" data-sarg0="${id}">
        <div class="alert-item warning" style="margin-bottom:14px">${Icons.alertTriangle} <span>Vas a retroceder de <b>${this._esc(p.fase)}</b> a <b>${this._esc(prev)}</b>. ${this._esc(extra)} Se guardará quién realiza el cambio y la fecha indicada.</span></div>
        <div class="detail-section" style="margin-bottom:12px"><div class="detail-field"><div class="detail-question">Fase actual</div><div class="detail-answer">${this._esc(p.fase)}</div></div><div class="detail-field"><div class="detail-question">Fase destino</div><div class="detail-answer">${this._esc(prev)}</div></div></div>
        <div class="form-group"><label for="rf-fecha">Fecha del movimiento *</label><input type="date" id="rf-fecha" value="${hoy}" required></div>
        <div class="form-group"><label for="rf-nota">Nota del retroceso (opcional)</label><textarea id="rf-nota" rows="4" placeholder="Motivo del retroceso, observaciones... Si no hay nota, se registrará como &quot;Sin nota&quot;."></textarea></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">${Icons.arrowLeft} Confirmar retroceso</button></div>
      </form>`);
  },

  async guardarRetrocesoFase(e, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const busyKey = 'fase:' + id;
    if (!this._busyStart(busyKey)) { finGuardar(); return; }
    this.showLoading();
    try {
      const p = this._byId(this.adopciones, id);
      if (!p) throw new Error('Caso no encontrado');
      const fases = this._fasesAdopcion();
      const idx = fases.indexOf(p.fase);
      if (idx <= 0) throw new Error('Ya estás en la primera fase');
      const prevFase = p.fase;
      const prev = fases[idx - 1];
      const fecha = (document.getElementById('rf-fecha')?.value || '').trim() || this._hoyInput();
      const nota = (document.getElementById('rf-nota')?.value || '').trim();
      try { await API.updateAdopcion(id, { fase: prev, estado: `Fase: ${prev}` }); }
      catch (err) { this._snackErr(err, 'No se pudo retroceder de fase'); return; }
      p.fase = prev;
      p.estado = `Fase: ${prev}`;
      await this._registrarHistorialFase({ adopcion_id: id, fase: prevFase, accion: 'retroceso', nota, usuario: this._usuarioActual(), fecha: this._fechaEventoISO(fecha), fase_origen: prevFase, fase_destino: prev });
      this._regLog('adopcion', 'Fase retrocedida a ' + prev + ' (' + (p.animal || '') + ')', 'adopcion', id);
      this.saveLocal();
      finGuardar();
      this.closeFormModal();
      const abierta = this._detailVigente(this._adopcionPageId(), 'adopcion:' + id);
      const lista = document.getElementById('page-' + this._adopcionPageId());
      if (lista) await this.renderAdopciones(lista);
      if (abierta) this.viewAdopcion(id, { ready: true });
      this.showSnackbar('Fase actualizada: ' + prev, 'success');
    } catch (err) {
      this._snackErr(err, 'No se pudo retroceder de fase: ' + this._errMsg(err));
    } finally {
      this.hideLoading();
      this._busyEnd(busyKey);
    }
  },

  // Devolucion: conserva el caso con desenlace y revierte los efectos
  showDevolucionForm(id) {
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado', 'warning'); return; }
    if (p.desenlace === 'devuelto' || p.desenlace === 'anulado') { this.showSnackbar('El caso ya está cerrado', 'warning'); return; }
    const hoy = this._hoyInput();
    const vinculada = !!this._parseSolicitud(p.solicitud_id);
    this.showFormModal('Registrar devolución · ' + (p.animal || ''), `
      <form data-submit="guardarDevolucion" data-sarg0="${id}">
        <div class="alert-item warning" style="margin-bottom:14px">${Icons.alertTriangle} <span>El caso <b>no se elimina</b>: quedará con desenlace <b>Devuelto</b> y se conservará en el historial. El animal volverá a <b>Disponible</b>.${vinculada ? ' La solicitud de preadopción vinculada quedará <b>Descartada</b> con este motivo y fecha.' : ''}</span></div>
        <div class="detail-section" style="margin-bottom:12px"><div class="detail-field"><div class="detail-question">Fase actual</div><div class="detail-answer">${this._esc(p.fase || '—')}</div></div><div class="detail-field"><div class="detail-question">Adoptante</div><div class="detail-answer">${this._esc(p.adoptante || '—')}</div></div></div>
        <div class="form-group"><label for="dv-fecha">Fecha de la devolución *</label><input type="date" id="dv-fecha" value="${hoy}" required></div>
        <div class="form-group"><label for="dv-motivo">Motivo de la devolución *</label><textarea id="dv-motivo" rows="4" required placeholder="Ej.: No se ha adaptado al hogar, cambio de circunstancias del adoptante..."></textarea>${vinculada ? '<div style="font-size:var(--text-xs);color:var(--gray-500);margin-top:4px">Este motivo y la fecha quedarán visibles en la solicitud de preadopción.</div>' : ''}</div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Registrar devolución</button></div>
      </form>`);
  },

  async guardarDevolucion(e, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado', 'warning'); finGuardar(); return; }
    if (p.desenlace === 'devuelto' || p.desenlace === 'anulado') { this.showSnackbar('El caso ya está cerrado', 'warning'); finGuardar(); return; }
    const motivo = (document.getElementById('dv-motivo').value || '').trim();
    if (!motivo) { this.showSnackbar('Indica el motivo de la devolución', 'warning'); finGuardar(); return; }
    const fecha = (document.getElementById('dv-fecha')?.value || '').trim() || this._hoyInput();
    const faseOrigen = p.fase || '';
    const data = { desenlace: 'devuelto', motivo_devolucion: motivo, fecha_devolucion: fecha, estado: 'Devuelto' };
    try { await API.updateAdopcion(id, data); }
    catch (err) { this._snackErr(err, 'No se pudo registrar: ' + this._errMsg(err)); finGuardar(); return; }
    Object.assign(p, data);
    await this._ensureListas(['contratos', 'historialFasesAdopcion']);
    await this._registrarHistorialFase({ adopcion_id: id, fase: faseOrigen, accion: 'devolucion', nota: motivo, usuario: this._usuarioActual(), fecha: this._fechaEventoISO(fecha), fase_origen: faseOrigen, fase_destino: 'Devuelto' });
    await this._liberarAnimal(p.animal_id, id);
    await this._rollbackSolicitud(p.solicitud_id, { estado: 'descartada', candidaturaEstado: 'descartado' });
    this.saveLocal();
    finGuardar();
    this.closeFormModal();
    const abierta = this._detailVigente(this._adopcionPageId(), 'adopcion:' + id);
    const lista = document.getElementById('page-' + this._adopcionPageId());
    if (lista) await this.renderAdopciones(lista);
    if (abierta) this.viewAdopcion(id, { ready: true }); else this.viewAdopcion(id);
    this._regLog('adopcion', 'Devolución registrada (' + (p.animal || '') + ')', 'adopcion', id);
    this.showSnackbar('Devolución registrada: el animal vuelve a Disponible', 'success');
  },

  _seguimientosFicha(adopcionIdOrP, opts) {
    const o = opts || {};
    const p = adopcionIdOrP && typeof adopcionIdOrP === 'object' ? adopcionIdOrP : this._byId(this.adopciones, adopcionIdOrP);
    const adopcionId = p ? p.id : adopcionIdOrP;
    const cerrado = !!o.cerrado;
    const list = (this.seguimientos || []).filter(x =>
      String(x.adopcion_id) === String(adopcionId) && String(x.tipo || '').toLowerCase() !== 'prueba'
    );
    const hitos = p ? this._seguimientoHitos(p, list) : [];
    const labels = { '1m': '1 mes', '3m': '3 meses', '6m': '6 meses', '12m': '12 meses', extra: 'Extra' };
    const timeline = `<div class="seguimiento-hitos">${hitos.map(h => `
      <div class="seguimiento-hito ${h.hecho ? 'hecho' : ''}">
        <span class="seguimiento-hito-mes">${h.etiqueta}</span>
        <span class="seguimiento-hito-fecha">${h.fecha ? this._fmtFecha(h.fecha) : 'Sin fecha de entrega'}</span>
        <span class="estado-badge ${h.hecho ? 'aprobada' : 'pendiente'}">${h.hecho ? 'Hecho' : 'Pendiente'}</span>
      </div>`).join('')}</div>`;
    const rows = list.length
      ? list.slice().reverse().map(s => {
        const tipo = s.tipo || 'Seguimiento';
        const hito = s.hito ? `<span class="section-chip">${this._esc(labels[s.hito] || s.hito)}</span>` : '';
        const delBtn = cerrado ? '' : `<div style="margin-top:6px"><button type="button" class="btn btn-danger btn-sm" data-action="deleteSeguimiento" data-arg0="${this._esc(s.id)}">${Icons.trash} Eliminar</button></div>`;
        return `<div class="detail-field"><div class="detail-question">${s.fecha ? this._fmtFecha(s.fecha) : '—'} · <span class="estado-badge pendiente">${this._esc(tipo)}</span>${hito}</div><div class="detail-answer">${this._esc(s.nota || '—')}${delBtn}</div></div>`;
      }).join('')
      : `<div class="detail-field"><div class="detail-answer" style="color:var(--gray-400)">Sin seguimientos todavia</div></div>`;
    const puedeNuevo = !cerrado && !!(p && p.fecha_entrega);
    const nuevoBtn = cerrado
      ? ''
      : (puedeNuevo
        ? `<div style="padding:0 16px 16px"><button type="button" class="btn btn-primary btn-sm" data-action="showSeguimientoForm" data-arg0="${adopcionId}">${Icons.plus} Nuevo seguimiento</button></div>`
        : `<div style="padding:0 16px 16px"><div class="detail-section-note" style="padding:0">Podrás registrar seguimientos a largo plazo cuando conste la fecha de entrega.</div></div>`);
    return `<div class="detail-section"><div class="detail-section-title">${Icons.calendar} Seguimiento post-adopcion · ${list.length}</div>
      <div class="detail-section-note">Seguimiento a largo plazo (1, 3, 6 y 12 meses) calculado desde la entrega. La prueba de adaptacion (15-30 días) se registra en su propia sección.</div>
      ${p && p.fecha_entrega ? timeline : `<div class="detail-section-note">Registra la fecha de entrega para calcular los hitos de 1, 3, 6 y 12 meses.</div>`}
      ${rows}
      ${nuevoBtn}</div>`;
  },

  showSeguimientoForm(adopcionId) {
    const p = this._byId(this.adopciones, adopcionId);
    if (!p) { this.showSnackbar('Caso no encontrado. Recarga la lista.', 'warning'); return; }
    if (p.desenlace) { this.showSnackbar('El caso está cerrado; no se puede registrar seguimiento.', 'warning'); return; }
    if (!p.fecha_entrega) { this.showSnackbar('Registra primero la fecha de entrega para habilitar el seguimiento post-adopción.', 'warning'); return; }
    const hitos = this._seguimientoHitos(p);
    const siguiente = p.fecha_entrega ? (hitos.find(h => !h.hecho) || hitos[0]) : null;
    const opciones = [['', 'Sin hito (extra)'], ['1m', '1 mes'], ['3m', '3 meses'], ['6m', '6 meses'], ['12m', '12 meses']]
      .map(([v, l]) => `<option value="${v}" ${siguiente && siguiente.hito === v ? 'selected' : ''}>${l}</option>`).join('');
    this.showFormModal('Nuevo seguimiento', `
      <form data-submit="saveSeguimiento" data-sarg0="${p.id}">
      <div class="alert-item info" style="margin-bottom:14px">${Icons.calendar} <span>El <b>seguimiento</b> es el acompanamiento a largo plazo (1, 3, 6 y 12 meses). La <b>prueba</b> de adaptacion es el periodo corto de 15-30 dias y se registra en su propia seccion.</span></div>
      <div class="form-row"><div class="form-group"><label for="sg-fecha">Fecha *</label><input type="date" id="sg-fecha" value="${new Date().toISOString().slice(0, 10)}" required></div>
      <div class="form-group"><label for="sg-tipo">Tipo *</label><select id="sg-tipo" required><option value="Llamada">Llamada</option><option value="Visita">Visita</option><option value="Email">Email</option><option value="Otro">Otro</option></select></div></div>
      <div class="form-group"><label for="sg-hito">Hito</label><select id="sg-hito">${opciones}</select><div style="font-size:var(--text-xs);color:var(--gray-500);margin-top:4px">Selecciona el hito para marcarlo como hecho en la ficha.</div></div>
      <div class="form-group"><label for="sg-nota">Nota *</label><textarea id="sg-nota" rows="3" required placeholder="Como esta el animal, acuerdos..."></textarea></div>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar seguimiento</button></div>
      </form>`);
  },

  async saveSeguimiento(e, adopcionId) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const p = this._byId(this.adopciones, adopcionId);
    if (!p) { this.showSnackbar('Caso no encontrado. Recarga la lista.', 'warning'); finGuardar(); return; }
    if (p.desenlace) { this.showSnackbar('El caso está cerrado; no se puede registrar seguimiento.', 'warning'); finGuardar(); return; }
    if (!p.fecha_entrega) { this.showSnackbar('Registra primero la fecha de entrega para habilitar el seguimiento post-adopción.', 'warning'); finGuardar(); return; }
    const nota = document.getElementById('sg-nota').value.trim();
    if (!nota) { this.showSnackbar('Escribe la nota del seguimiento', 'warning'); finGuardar(); return; }
    const row = {
      id: 'seg_' + Date.now().toString(36),
      adopcion_id: p.id,
      adoptante: p.adoptante || '',
      animal: p.animal || '',
      fecha: document.getElementById('sg-fecha').value || new Date().toISOString().slice(0, 10),
      tipo: document.getElementById('sg-tipo').value,
      hito: (document.getElementById('sg-hito') || {}).value || '',
      nota
    };
    this.seguimientos.push(row);
    this.saveLocal();
    this._apiCreateRow(() => API.createSeguimiento(row), { m: 'createSeguimiento', a: [row] });
    this._regLog('seguimiento', 'Seguimiento (' + row.tipo + ') en adopcion de ' + (p.animal || ''), 'seguimiento', row.id);
    finGuardar();
    this.closeFormModal();
    this.viewAdopcion(adopcionId);
    this.showSnackbar('Seguimiento guardado', 'success');
  },

  async deleteSeguimiento(id) {
    const busyKey = 'del-seg:' + id;
    if (!this._busyStart(busyKey)) return;
    try {
    const s = this._byId(this.seguimientos, id);
    const p = s ? this._byId(this.adopciones, s.adopcion_id) : null;
    if (p && p.desenlace) { this.showSnackbar('El caso está cerrado; no se pueden eliminar registros.', 'warning'); return; }
    if (!(await this._confirm('Eliminar este seguimiento?', 'Eliminar'))) return;
    try {
      const res = await API.deleteSeguimiento(id);
      this._assertDeleted(res, 'El seguimiento');
    } catch (err) { this._snackErr(err, 'No se pudo eliminar: ' + this._errMsg(err)); return; }
    this.seguimientos = (this.seguimientos || []).filter(x => x.id !== id);
    this.saveLocal();
    if (s) this.viewAdopcion(s.adopcion_id);
    this.showSnackbar('Seguimiento eliminado', 'success');
  
    } finally {
      this._busyEnd(busyKey);
    }
  },

  async anularCaso(id) {
    // Compat: redirige al modal
    return this.showAnularCasoForm(id);
  },

  showAnularCasoForm(id) {
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado', 'warning'); return; }
    if (this._adopcionCerrada(p)) { this.showSnackbar('El caso ya está cerrado', 'warning'); return; }
    const hoy = this._hoyInput();
    this.showFormModal('Anular caso · ' + (p.animal || ''), `
      <form data-submit="guardarAnulacionCaso" data-sarg0="${id}">
        <div class="alert-item warning" style="margin-bottom:14px">${Icons.alertTriangle} <span>Vas a <b>anular</b> este caso. El caso se conservará en el historial con el motivo indicado. El animal volverá a <b>Disponible</b> y la solicitud/candidatura se liberarán según corresponda.</span></div>
        <div class="detail-section" style="margin-bottom:12px">
          <div class="detail-field"><div class="detail-question">Animal</div><div class="detail-answer">${this._esc(p.animal || '—')}</div></div>
          <div class="detail-field"><div class="detail-question">Adoptante</div><div class="detail-answer">${this._esc(p.adoptante || '—')}</div></div>
          <div class="detail-field"><div class="detail-question">Fase actual</div><div class="detail-answer">${this._esc(p.fase || '—')}</div></div>
          <div class="detail-field"><div class="detail-question">Estado</div><div class="detail-answer">${this._esc(p.estado || '—')}</div></div>
        </div>
        <div class="form-group"><label for="an-fecha">Fecha de la anulación *</label><input type="date" id="an-fecha" value="${hoy}" required></div>
        <div class="form-group"><label for="an-motivo">Motivo de anulación *</label><textarea id="an-motivo" rows="4" required placeholder="Indica por qué se anula el caso..."></textarea><div style="font-size:var(--text-xs);color:var(--gray-500);margin-top:4px">El motivo es obligatorio y quedará registrado en el historial.</div></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-danger">${Icons.ban} Anular caso</button></div>
      </form>`);
  },

  async guardarAnulacionCaso(e, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado', 'warning'); finGuardar(); return; }
    if (this._adopcionCerrada(p)) { this.showSnackbar('El caso ya está cerrado', 'warning'); finGuardar(); return; }
    const motivo = (document.getElementById('an-motivo')?.value || '').trim();
    if (!motivo) { this.showSnackbar('Debes indicar un motivo', 'warning'); finGuardar(); return; }
    const fecha = (document.getElementById('an-fecha')?.value || '').trim() || this._hoyInput();
    const busyKey = 'anular:' + id;
    if (!this._busyStart(busyKey)) { finGuardar(); return; }
    this.showLoading();
    try {
      const faseOrigen = p.fase || '';
      const data = {
        desenlace: 'anulado',
        motivo_devolucion: motivo,
        fecha_devolucion: fecha,
        estado: 'Anulado'
      };
      try { await API.updateAdopcion(id, data); }
      catch (err) { this._snackErr(err, 'No se pudo anular: ' + this._errMsg(err)); return; }
      Object.assign(p, data);
      await this._ensureListas(['historialFasesAdopcion']);
      await this._registrarHistorialFase({ adopcion_id: id, fase: faseOrigen, accion: 'anulacion', nota: motivo, usuario: this._usuarioActual(), fecha: this._fechaEventoISO(fecha), fase_origen: faseOrigen, fase_destino: 'Anulado' });
      await this._liberarAnimal(p.animal_id, id);
      await this._rollbackSolicitud(p.solicitud_id);
      this.saveLocal();
      finGuardar();
      this.closeFormModal();
      const abierta = this._detailVigente(this._adopcionPageId(), 'adopcion:' + id);
      const lista = document.getElementById('page-' + this._adopcionPageId());
      if (lista) await this.renderAdopciones(lista);
      if (abierta) this.viewAdopcion(id, { ready: true }); else this.viewAdopcion(id);
      this.showSnackbar('Caso anulado. Animal disponible de nuevo.', 'success');
      this._regLog('adopcion', 'Caso anulado: ' + motivo + ' (' + (p.animal || '') + ')', 'adopcion', id);
    } catch (err) {
      this._snackErr(err, 'No se pudo anular: ' + this._errMsg(err));
    } finally {
      this.hideLoading();
      this._busyEnd(busyKey);
    }
  },

  // Cierre definitivo de una adopción satisfactoria. No libera al animal ni
  // toca la solicitud: el animal sigue adoptado y el caso queda en el historial
  // con su fecha y valoración. Es el equivalente a «Cerrar acogida», pero sin
  // devolver el animal a Disponible.
  // Cesión de la contratación al Ayuntamiento de Irun: el caso se cierra sin
  // generar contrato propio y el animal queda adoptado. El motivo queda en el
  // historial y la solicitud de origen se marca como finalizada.
  async _cerrarCesionAyuntamiento(p, fecha, nota) {
    const id = p.id;
    const faseOrigen = p.fase || '';
    const motivo = 'Contratación cedida al Ayuntamiento de Irun' + (nota ? ': ' + nota : '');
    const data = Object.assign(this._datosCierreAdopcion(fecha, motivo), { contrato_cedido_ayuntamiento: true });
    if (this._faseIdx(faseOrigen) < this._faseIdx('Contrato')) data.fase = 'Contrato';
    await API.updateAdopcion(id, data);
    Object.assign(p, data);
    await this._ensureListas(['historialFasesAdopcion']);
    await this._registrarHistorialFase({
      adopcion_id: id,
      fase: faseOrigen,
      accion: 'cierre',
      nota: motivo,
      usuario: this._usuarioActual(),
      fecha: this._fechaEventoISO(fecha),
      fase_origen: faseOrigen,
      fase_destino: 'Ayuntamiento de Irun'
    });
    const av = p.animal_id ? this._byId(this.animales, p.animal_id) : null;
    if (av) {
      av.estado = 'adoptado';
      av.adopcion_id = id;
      await this._updateLocalYApi('animales', av);
      await this._cerrarApadrinamientosDeAnimal(av.id, 'adopción cedida al Ayuntamiento');
    }
    let estadoOk = true;
    const sol = this._parseSolicitud(p.solicitud_id);
    if (sol) {
      try { estadoOk = await this.setEstado(sol.responseId, 'finalizada', sol.surveyId); }
      catch (err) { estadoOk = false; }
    }
    this.saveLocal();
    this._regLog('adopcion', 'Contratación cedida al Ayuntamiento de Irun (' + (p.animal || '') + ')', 'adopcion', id);
    return estadoOk;
  },

  showCederAyuntamientoForm(id) {
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado', 'warning'); return; }
    if (this._adopcionCerrada(p)) { this.showSnackbar('El caso ya está cerrado', 'warning'); return; }
    if (this._contratoDeAdopcion(id)) { this.showSnackbar('Este caso ya tiene un contrato firmado.', 'warning'); return; }
    const av = p.animal_id ? this._byId(this.animales, p.animal_id) : null;
    if (!this._contratoAyuntamiento(av)) { this.showSnackbar('La ficha del animal no tiene activado el contrato con el Ayuntamiento.', 'warning'); return; }
    const hoy = this._hoyInput();
    this.showFormModal('Ceder contratación al Ayuntamiento · ' + (p.animal || ''), `
      <form data-submit="guardarCesionAyuntamiento" data-sarg0="${id}">
        <div class="alert-item warning" style="margin-bottom:14px">${Icons.alertTriangle} <span>El caso quedará <b>finalizado</b> sin generar contrato propio y el animal constará como <b>adoptado</b>. La contratación la gestionará el <b>Ayuntamiento de Irun</b>. El caso se conserva en el historial.</span></div>
        <div class="detail-section" style="margin-bottom:12px">
          <div class="detail-field"><div class="detail-question">Animal</div><div class="detail-answer">${this._esc(p.animal || '—')}</div></div>
          <div class="detail-field"><div class="detail-question">Adoptante</div><div class="detail-answer">${this._esc(p.adoptante || '—')}</div></div>
          <div class="detail-field"><div class="detail-question">Fase actual</div><div class="detail-answer">${this._esc(p.fase || '—')}</div></div>
        </div>
        <div class="form-group"><label for="ca-fecha">Fecha de la cesión *</label><input type="date" id="ca-fecha" value="${hoy}" required></div>
        <div class="form-group"><label for="ca-nota">Nota (opcional)</label><textarea id="ca-nota" rows="3" placeholder="Referencia del expediente, contacto del Ayuntamiento..."></textarea></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">${Icons.checkCircle} Cerrar y ceder al Ayuntamiento</button></div>
      </form>`);
  },

  async guardarCesionAyuntamiento(e, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado', 'warning'); finGuardar(); return; }
    if (this._adopcionCerrada(p)) { this.showSnackbar('El caso ya está cerrado', 'warning'); finGuardar(); return; }
    const fecha = (document.getElementById('ca-fecha')?.value || '').trim() || this._hoyInput();
    const nota = (document.getElementById('ca-nota')?.value || '').trim();
    const busyKey = 'ceder-ayto:' + id;
    if (!this._busyStart(busyKey)) { finGuardar(); return; }
    this.showLoading();
    try {
      const solicitudOk = await this._cerrarCesionAyuntamiento(p, fecha, nota);
      finGuardar();
      this.closeFormModal();
      const abierta = this._detailVigente(this._adopcionPageId(), 'adopcion:' + id);
      const lista = document.getElementById('page-' + this._adopcionPageId());
      if (lista) await this.renderAdopciones(lista);
      if (abierta) this.viewAdopcion(id, { ready: true }); else this.viewAdopcion(id);
      if (!solicitudOk) this.showSnackbar('Caso cerrado y cedido al Ayuntamiento, pero no se pudo actualizar la solicitud de origen.', 'warning');
      else this.showSnackbar('Caso cerrado: contratación cedida al Ayuntamiento de Irun', 'success');
    } catch (err) {
      this._snackErr(err, 'No se pudo ceder la contratación: ' + this._errMsg(err));
    } finally {
      this.hideLoading();
      this._busyEnd(busyKey);
    }
  },

  showCerrarAdopcionForm(id) {
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado', 'warning'); return; }
    if (this._adopcionCerrada(p)) { this.showSnackbar('El caso ya está cerrado', 'warning'); return; }
    const fases = this._fasesAdopcion();
    if (fases.indexOf(p.fase) !== fases.length - 1) {
      this.showSnackbar('Solo se puede cerrar una adopción desde la fase Seguimiento', 'warning');
      return;
    }
    if (!this._contratoDeAdopcion(id)) {
      this.showSnackbar('Firma el contrato antes de cerrar la adopción', 'warning');
      return;
    }
    const hoy = this._hoyInput();
    this.showFormModal('Cerrar adopción · ' + (p.animal || ''), `
      <form data-submit="guardarCierreAdopcion" data-sarg0="${id}">
        <div class="alert-item info" style="margin-bottom:14px">${Icons.checkCircle} <span>El caso <b>no se elimina</b>: quedará cerrado en el historial con su fecha y valoración. El animal <b>sigue adoptado</b> y no vuelve a Disponible.</span></div>
        <div class="detail-section" style="margin-bottom:12px">
          <div class="detail-field"><div class="detail-question">Animal</div><div class="detail-answer">${this._esc(p.animal || '—')}</div></div>
          <div class="detail-field"><div class="detail-question">Adoptante</div><div class="detail-answer">${this._esc(p.adoptante || '—')}</div></div>
          <div class="detail-field"><div class="detail-question">Fase actual</div><div class="detail-answer">${this._esc(p.fase || '—')}</div></div>
        </div>
        <div class="form-group"><label for="adc-fecha">Fecha de cierre *</label><input type="date" id="adc-fecha" value="${hoy}" required></div>
        <div class="form-group"><label for="adc-motivo">Motivo / valoración</label><textarea id="adc-motivo" rows="4" placeholder="Ej.: Adaptación completada, seguimiento cerrado sin incidencias..."></textarea><div style="font-size:var(--text-xs);color:var(--gray-500);margin-top:4px">Queda en el historial como cierre del caso; si se deja vacío se guardará «Sin nota».</div></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">${Icons.checkCircle} Cerrar adopción</button></div>
      </form>`);
  },

  async guardarCierreAdopcion(e, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const p = this._byId(this.adopciones, id);
    if (!p) { this.showSnackbar('Caso no encontrado', 'warning'); finGuardar(); return; }
    if (this._adopcionCerrada(p)) { this.showSnackbar('El caso ya está cerrado', 'warning'); finGuardar(); return; }
    const fases = this._fasesAdopcion();
    if (fases.indexOf(p.fase) !== fases.length - 1) {
      this.showSnackbar('Solo se puede cerrar una adopción desde la fase Seguimiento', 'warning');
      finGuardar();
      return;
    }
    const fecha = (document.getElementById('adc-fecha')?.value || '').trim() || this._hoyInput();
    const motivo = (document.getElementById('adc-motivo')?.value || '').trim();
    const data = this._datosCierreAdopcion(fecha, motivo);
    const busyKey = 'cerrar-adopcion:' + id;
    if (!this._busyStart(busyKey)) { finGuardar(); return; }
    this.showLoading();
    try {
      try { await API.updateAdopcion(id, data); }
      catch (err) { this._snackErr(err, 'No se pudo cerrar la adopción: ' + this._errMsg(err)); return; }
      Object.assign(p, data);
      await this._ensureListas(['historialFasesAdopcion']);
      await this._registrarHistorialFase({
        adopcion_id: id,
        fase: p.fase || 'Seguimiento',
        accion: 'cierre',
        nota: motivo,
        usuario: this._usuarioActual(),
        fecha: this._fechaEventoISO(fecha),
        fase_origen: p.fase || '',
        fase_destino: 'Finalizada'
      });
      // El cierre no toca el animal (sigue adoptado). La respuesta de origen,
      // si existe, se marca como finalizada para cerrar también la solicitud.
      let estadoOk = true;
      const sol = this._parseSolicitud(p.solicitud_id);
      if (sol) {
        try { estadoOk = await this.setEstado(sol.responseId, 'finalizada', sol.surveyId); }
        catch (err) { estadoOk = false; }
      }
      this.saveLocal();
      finGuardar();
      this.closeFormModal();
      const abierta = this._detailVigente(this._adopcionPageId(), 'adopcion:' + id);
      const lista = document.getElementById('page-' + this._adopcionPageId());
      if (lista) await this.renderAdopciones(lista);
      if (abierta) this.viewAdopcion(id, { ready: true }); else this.viewAdopcion(id);
      this._regLog('adopcion', 'Adopción finalizada (' + (p.animal || '') + ')', 'adopcion', id);
      if (!estadoOk) this.showSnackbar('Adopción cerrada, pero no se pudo actualizar el estado de la solicitud.', 'warning');
      else this.showSnackbar('Adopción finalizada: el caso queda en el historial', 'success');
    } catch (err) {
      this._snackErr(err, 'No se pudo cerrar la adopción: ' + this._errMsg(err));
    } finally {
      this.hideLoading();
      this._busyEnd(busyKey);
    }
  },

  // Los casos de adopción tampoco se borran desde la interfaz: se cierran con
  // «Cerrar adopción», «Anular caso» o «Registrar devolución» y quedan como
  // historial. El endpoint `delete-adopcion` se conserva solo para reparaciones
  // manuales.

  // ==================== CONTRATOS DE ADOPCION ====================
  // La hoja Contratos se comparte con las copias de acogida (tipo
  // 'acogida'); los indicadores y helpers de adopcion deben ignorarlas.
  _contratosAdopcion() {
    return (this.contratos || []).filter(c => c && c.tipo !== 'acogida');
  },

  _contratoDeAdopcion(adopcionId) {
    return this._contratosAdopcion().find(c => c.adopcion_id === adopcionId);
  },

  // Contrato que existe solo como PDF firmado subido a mano: no se rellenó la
  // firma ni los datos, así que no se puede regenerar ni enviar por email.
  _contratoPdfSubido(c) {
    return !!(c && c.pdf_file_id && !c.f1_firma && !c.datos_json);
  },

  // Nombre legible y estable para el PDF: «Animal - Persona - fecha.pdf».
  _nombrePdfContrato(animal, persona, fecha) {
    const limpia = (s, max) => String(s || '')
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[.\s]+|[.\s]+$/g, '')
      .slice(0, max)
      .trim();
    const a = limpia(animal, 40) || 'Animal';
    const p = limpia(persona, 60) || 'Persona';
    const f = /^\d{4}-\d{2}-\d{2}$/.test(String(fecha || '')) ? fecha : this._hoyInput();
    return a + ' - ' + p + ' - ' + f + '.pdf';
  },

  _filaContratoPdf(p, opts) {
    const o = opts || {};
    return {
      id: 'ctr_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      adopcion_id: p.id,
      animal_id: p.animal_id || null,
      animal: p.animal || '',
      f1_nombre: p.adoptante || '',
      f1_email: p.email || '',
      f1_telefono: p.telefono || '',
      fecha: o.fecha || this._hoyInput(),
      pdf_url: o.pdf_url || '',
      pdf_file_id: o.pdf_file_id || '',
      estado: 'firmado',
      creado: new Date().toISOString()
    };
  },

  continuarContrato(adopcionId) {
    const box = document.getElementById('contrato-eleccion-' + adopcionId);
    const elegida = box ? box.querySelector('input[name="contrato-formalizar"]:checked') : null;
    if (elegida && elegida.value === 'pdf') this.showSubirContratoForm(adopcionId);
    else this.showContratoForm(adopcionId);
  },

  showSubirContratoForm(adopcionId) {
    const p = this._byId(this.adopciones, adopcionId);
    if (!p) { this.showSnackbar('Caso no encontrado', 'warning'); return; }
    if (this._contratoDeAdopcion(adopcionId)) {
      this.showSnackbar('Este caso ya tiene un contrato. Cambia el PDF desde la ficha del contrato.', 'warning');
      return;
    }
    const hoy = this._hoyInput();
    const nombre = this._nombrePdfContrato(p.animal, p.adoptante, hoy);
    this.showFormModal('Subir contrato firmado', `
      <form data-submit="guardarContratoPdf" data-sarg0="${this._esc(adopcionId)}">
        <div class="alert-item info" style="margin-bottom:14px">${Icons.info} <span>Sube el contrato ya firmado. Es la opción para contratos firmados en papel o aportados por el Ayuntamiento: no hace falta rellenar la ficha ni firmar en pantalla.</span></div>
        <label class="contrato-pdf-drop" for="ct-pdf-file">
          <span class="contrato-pdf-drop-icon">${Icons.upload}</span>
          <span class="contrato-pdf-drop-title">Selecciona el PDF firmado</span>
          <span class="contrato-pdf-drop-hint">PDF · máximo 10 MB · se guarda privado en Drive</span>
          <input type="file" id="ct-pdf-file" class="contrato-pdf-input" accept="application/pdf,.pdf" required data-change="previsualizarContratoPdf" data-cpass="el">
        </label>
        <div class="contrato-pdf-filename" id="ct-pdf-filename" hidden></div>
        <div class="form-row">
          <div class="form-group"><label for="ct-pdf-fecha">Fecha del contrato *</label><input type="date" id="ct-pdf-fecha" value="${hoy}" required data-change="_actualizarNombrePdfContrato" data-cpass="el" data-carg0="${this._esc(adopcionId)}"></div>
        </div>
        <div class="contrato-pdf-name-box">
          <span class="contrato-pdf-name-label">Se guardará como</span>
          <code class="contrato-pdf-name" id="ct-pdf-nombre">${this._esc(nombre)}</code>
          <span class="contrato-pdf-name-hint">Carpeta privada «Contratos» de Drive. Este PDF será el que se descargue desde el caso.</span>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button>
          <button type="submit" class="btn btn-primary">${Icons.upload} Guardar contrato</button>
        </div>
      </form>`);
  },

  _actualizarNombrePdfContrato(input, adopcionId) {
    const p = this._byId(this.adopciones, adopcionId);
    const el = document.getElementById('ct-pdf-nombre');
    if (!p || !el) return;
    el.textContent = this._nombrePdfContrato(p.animal, p.adoptante, (input && input.value) || this._hoyInput());
  },

  previsualizarContratoPdf(input) {
    const file = (input && input.files && input.files[0]) || null;
    const box = document.getElementById('ct-pdf-filename');
    if (!box) return;
    if (!file) { box.hidden = true; box.innerHTML = ''; return; }
    const esPdf = /application\/pdf/i.test(file.type || '') || /\.pdf$/i.test(file.name || '');
    if (!esPdf) {
      input.value = ''; box.hidden = true; box.innerHTML = '';
      this.showSnackbar('Adjunta el contrato en PDF', 'warning');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      input.value = ''; box.hidden = true; box.innerHTML = '';
      this.showSnackbar('El PDF supera el máximo de 10 MB', 'warning');
      return;
    }
    const kb = file.size / 1024;
    const peso = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`;
    box.hidden = false;
    box.innerHTML = `${Icons.fileText}<span class="contrato-pdf-filename-info"><b>${this._esc(file.name || 'contrato.pdf')}</b><small>${peso}</small></span><button type="button" class="btn-icon" data-action="quitarContratoPdf" aria-label="Quitar el archivo">${Icons.x}</button>`;
  },

  quitarContratoPdf() {
    const input = document.getElementById('ct-pdf-file');
    if (input) input.value = '';
    const box = document.getElementById('ct-pdf-filename');
    if (box) { box.hidden = true; box.innerHTML = ''; }
  },

  // Alta de un contrato solo con el PDF firmado. No pasa por la firma en
  // pantalla ni exige foto: el documento es el que se descarga después.
  async guardarContratoPdf(e, adopcionId) {
    e.preventDefault();
    const p = this._byId(this.adopciones, adopcionId);
    if (!p) { this.showSnackbar('Caso no encontrado', 'warning'); return; }
    if (this._contratoDeAdopcion(adopcionId)) {
      this.showSnackbar('Este caso ya tiene un contrato. Cambia el PDF desde la ficha del contrato.', 'warning');
      return;
    }
    const input = document.getElementById('ct-pdf-file');
    const file = (input && input.files && input.files[0]) || null;
    if (!file) { this.showSnackbar('Selecciona el PDF firmado', 'warning'); return; }
    const esPdf = /application\/pdf/i.test(file.type || '') || /\.pdf$/i.test(file.name || '');
    if (!esPdf) { this.showSnackbar('Adjunta el contrato en PDF', 'warning'); return; }
    if (file.size > 10 * 1024 * 1024) { this.showSnackbar('El PDF supera el máximo de 10 MB', 'warning'); return; }
    const fecha = ((document.getElementById('ct-pdf-fecha') || {}).value || '').trim() || this._hoyInput();
    const nombre = this._nombrePdfContrato(p.animal, p.adoptante, fecha);
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const key = 'contrato-pdf:' + adopcionId;
    if (!this._busyStart(key)) { finGuardar(); return; }
    try {
      const base64 = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || '').replace(/^data:[^,]*,/, ''));
        r.onerror = () => reject(new Error('No se pudo leer el PDF'));
        r.readAsDataURL(file);
      });
      const res = await API.uploadContratoPdf(base64, nombre, 'application/pdf');
      const datos = (res && res.data) || {};
      if (!datos.fileId) throw new Error(datos.error || 'Drive no devolvió el archivo');
      const fila = this._filaContratoPdf(p, { fecha, pdf_url: datos.webViewLink || '', pdf_file_id: datos.fileId });
      if (!this.contratos) this.contratos = [];
      this.contratos.push(fila);
      this.saveLocal();
      this._cacheSet('contratos', this.contratos);
      await this._apiCreateRow(() => API.createContrato(fila), { m: 'createContrato', a: [fila] });
      p.estado = 'Contrato firmado';
      p.estado_firma = 'firmado';
      try { await API.updateAdopcion(adopcionId, { estado: 'Contrato firmado', estado_firma: 'firmado' }); } catch (err) { /* local */ }
      const a = p.animal_id ? this._byId(this.animales, p.animal_id) : null;
      if (a && a.estado !== 'adoptado') {
        a.estado = 'adoptado';
        await this._updateLocalYApi('animales', a);
        await this._cerrarAcogidasPorAdopcion(p, a);
      }
      if (a) await this._cerrarApadrinamientosDeAnimal(a.id, 'animal adoptado');
      this._regLog('contrato', 'Contrato firmado subido en PDF para ' + (p.animal || ''), 'contrato', fila.id);
      this.closeFormModal();
      this.viewAdopcion(adopcionId);
      this.showSnackbar('Contrato guardado: se descargará el PDF subido', 'success');
    } catch (err) {
      this._snackErr(err, 'No se pudo guardar el contrato: ' + this._errMsg(err));
    } finally {
      this._busyEnd(key);
      finGuardar();
    }
  },

  _descargarBase64(datos, nombre) {
    const bin = atob(datos.base64 || '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: datos.mime || 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre || datos.nombre || 'contrato.pdf';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { if (a.parentNode) document.body.removeChild(a); URL.revokeObjectURL(url); }, 30000);
  },

  // Descarga el PDF privado del contrato: primero por el endpoint autenticado
  // (saca el file_id de la fila) y, si el backend aún no lo soporta, por el
  // enlace de descarga de Drive de la cuenta con acceso.
  async _descargarPdfContrato(c, nombre) {
    const nombreFinal = nombre || this._nombrePdfContrato(c && c.animal, (c && (c.f1_nombre || c.familia)) || '', c && c.fecha);
    if (!c || !c.pdf_file_id) {
      if (c && c.pdf_url) { window.open(c.pdf_url, '_blank', 'noopener'); return; }
      throw new Error('El contrato no tiene PDF adjunto');
    }
    try {
      const res = await API.getDocumentoArchivo('contrato', c.id);
      const d = (res && res.data) || {};
      if (!d.base64) throw new Error((res && res.error) || 'El servidor no devolvió el archivo');
      this._descargarBase64(d, d.nombre || nombreFinal);
    } catch (err) {
      const url = 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(c.pdf_file_id);
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { if (a.parentNode) document.body.removeChild(a); }, 1000);
      this.showSnackbar('Abriendo el PDF firmado desde Drive', 'warning');
    }
  },

  _contratoSolicitudDatos(p) {
    const sol = this._parseSolicitud(p && p.solicitud_id);
    if (!sol) return {};
    return (this.responses[sol.surveyId] || []).find(x => String(x.id) === String(sol.responseId)) || {};
  },

  /** Importes que trae el contrato por defecto (editables en el formulario). */
  _contratoImportesPorDefecto() {
    return { donacion: 100, indemnizacion: 900 };
  },

  /** Importe del contrato: respeta el 0 y solo cae al valor por defecto si no es un numero valido. */
  _contratoImporte(valor, porDefecto) {
    const n = parseFloat(String(valor == null ? '' : valor).replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? n : porDefecto;
  },

  irAContrato(id) {
    const el = document.getElementById('contrato-' + id);
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },

  showContratoForm(adopcionId) {
    const p = this.adopciones.find(x => x.id === adopcionId);
    if (!p) return;
    if (this._contratoDeAdopcion(adopcionId)) {
      this.showSnackbar('Este caso ya tiene un contrato firmado. Anula la firma si quieres rehacerlo.', 'warning');
      return;
    }
    const modal = document.getElementById('contrato-modal');
    const body = document.getElementById('contrato-content');
    const title = document.getElementById('contrato-title');
    if (!modal || !body) return;
    if (title) title.textContent = 'Contrato de adopcion · ' + (p.animal || '');
    const sol = this._contratoSolicitudDatos(p);
    const animal = this._contratoAnimalDatos(p);
    const imp = this._contratoImportesPorDefecto();
    body.innerHTML = `
      <div class="contrato-shell">
        <div class="contrato-topbar">
          <div class="contrato-topbar-meta">${Icons.fileText} <span><b>${this._esc(p.animal || 'Animal')}</b> · ${this._esc(p.adoptante || 'Adoptante')}</span> <span class="estado-badge pendiente">Pendiente de firma</span></div>
          <div class="contrato-topbar-actions">
            <button type="button" class="btn btn-sm btn-outline-green" id="contrato-doc-toggle" data-action="_toggleContratoDoc">${Icons.eye} Ver documento</button>
          </div>
        </div>
        <div class="contrato-layout">
          <aside class="contrato-doc-pane" id="contrato-doc-pane">
            <button type="button" class="btn btn-sm btn-outline-green contrato-doc-back" data-action="_toggleContratoDoc" data-arg0="false">${Icons.arrowLeft} Volver a la firma</button>
            <iframe class="contrato-doc-frame" id="contrato-doc-frame" title="Vista previa del contrato"></iframe>
          </aside>
          <form class="contrato-form-pane" data-submit="guardarContrato" data-sarg0="${adopcionId}">
            <div class="alert-item info" style="margin-bottom:14px">${Icons.pencil} <span>Revisa el documento, completa los datos y firma en los recuadros. Los campos con * son obligatorios.</span></div>
            ${this._contratoAnimalEditorHtml({ prefix: 'ct-animal', nombre: animal.nombre || p.animal || '', foto: animal.foto || '', raza: animal.raza || '', edad: animal.edad || '', sexo: animal.sexo || '', microchip: animal.microchip || '' })}
            <div class="form-row"><div class="form-group"><label for="ct-nombre-definitivo">Nombre definitivo</label><input type="text" id="ct-nombre-definitivo" placeholder="Nombre con el que se adopta (opcional)"><div class="form-hint">Si el adoptante ya le ha puesto nombre, se usara en el contrato. En blanco, se mantiene el nombre de la ficha.</div></div></div>
            <div class="form-row"><div class="form-group"><label for="ct-fecha">Fecha de adopcion</label><input type="date" id="ct-fecha" value="${new Date().toISOString().slice(0,10)}"></div><div class="form-group"><label for="ct-ciudad">Ciudad</label><input type="text" id="ct-ciudad" value="${this._esc(sol.ciudad || '')}" placeholder="Localidad del contrato"></div></div>
            <div class="form-row"><div class="form-group"><label for="ct-donacion">Donacion del adoptante (€)</label><input type="text" id="ct-donacion" value="${imp.donacion}" inputmode="decimal" placeholder="${imp.donacion}"><div class="form-hint">Cantidad que el adoptante entrega a Grupo Nebak con la adopcion. Editable; por defecto ${imp.donacion} €.</div></div><div class="form-group"><label for="ct-indemnizacion">Indemnizacion (€)</label><input type="text" id="ct-indemnizacion" value="${imp.indemnizacion}" inputmode="decimal" placeholder="${imp.indemnizacion}"><div class="form-hint">Importe que el contrato fija para los supuestos de indemnizacion. Editable; por defecto ${imp.indemnizacion} €.</div></div></div>

            <div class="detail-section" style="margin-top:6px"><div class="detail-section-title">Adoptante</div>
              <div class="form-row"><div class="form-group"><label for="f1-nombre">Nombre completo *</label><input type="text" id="f1-nombre" value="${this._esc(p.adoptante || '')}" required></div><div class="form-group"><label for="f1-dni">DNI</label><input type="text" id="f1-dni" value="${this._esc(sol.dni || '')}" placeholder="12345678A"></div></div>
              <div class="form-group"><label for="f1-direccion">Domicilio</label><input type="text" id="f1-direccion" value="${this._esc(sol.domicilio || '')}" placeholder="Calle, numero, piso, ciudad"></div>
              <div class="form-row"><div class="form-group"><label for="f1-email">Email</label><input type="email" id="f1-email" value="${this._esc(p.email || sol.email || '')}" placeholder="Se usa para enviar el contrato"><div style="font-size:var(--text-xs);color:var(--gray-500);margin-top:4px">El contrato se enviara a este email y al de Grupo Nebak.</div></div><div class="form-group"><label for="f1-telefono">Telefono</label><input type="text" id="f1-telefono" value="${this._esc(p.telefono || sol.telefono || '')}"></div></div>
              <div class="form-group"><label for="f1-firma" class="detail-question" style="margin-bottom:6px">Firma del adoptante *</label><canvas id="f1-firma" width="560" height="240" style="width:100%;border:1px dashed var(--gray-300);border-radius:8px;background:var(--white);touch-action:none" aria-label="Área de firma del adoptante"></canvas><button type="button" class="btn btn-sm btn-outline-green" style="margin-top:6px" data-action="_clearFirmaCanvas" data-arg0="f1-firma">Limpiar firma</button></div>
            </div>

            <label class="contrato-acepta contrato-acepta--tutor"><input type="checkbox" id="ct-tutor" data-change="_toggleContratoTutor" data-cpass="checked"><span>El adoptante tiene tutor legal o persona de apoyo. Se añadirá una página con sus datos y deberá firmar.</span></label>

            <div class="detail-section" id="contrato-tutor-section" style="display:none"><div class="detail-section-title">Tutor / persona de apoyo</div>
              <div class="detail-section-note">Rellena esta seccion solo si el adoptante tiene tutor legal o una persona de apoyo. Sus datos y su firma apareceran en una pagina nueva del contrato y en el PDF.</div>
              <div class="form-row"><div class="form-group"><label for="f2-nombre">Nombre completo *</label><input type="text" id="f2-nombre" placeholder="Nombre del tutor o persona de apoyo"></div><div class="form-group"><label for="f2-dni">DNI</label><input type="text" id="f2-dni" placeholder="12345678A"></div></div>
              <div class="form-row"><div class="form-group"><label for="f2-relacion">Relacion con el adoptante</label><input type="text" id="f2-relacion" placeholder="Ej: tutor legal, madre, pareja"></div><div class="form-group"><label for="f2-firma">Firma del tutor *</label><canvas id="f2-firma" width="560" height="240" style="width:100%;border:1px dashed var(--gray-300);border-radius:8px;background:var(--white);touch-action:none" aria-label="Área de firma del tutor"></canvas><button type="button" class="btn btn-sm btn-outline-green" style="margin-top:6px" data-action="_clearFirmaCanvas" data-arg0="f2-firma">Limpiar firma</button></div></div>
              <div class="form-group"><label for="f2-direccion">Domicilio</label><input type="text" id="f2-direccion" placeholder="Calle, numero, piso, ciudad"></div>
              <div class="form-row"><div class="form-group"><label for="f2-email">Email</label><input type="email" id="f2-email"></div><div class="form-group"><label for="f2-telefono">Telefono</label><input type="text" id="f2-telefono"></div></div>
            </div>

            <label class="contrato-acepta contrato-acepta--tutor"><input type="checkbox" id="ct-mayor-65" data-change="_toggleClausula65" data-cpass="checked"><span>El adoptante es mayor de 65 años. Se añadirá la cláusula especial con la persona responsable.</span></label>

            <div class="detail-section" id="contrato-clausula65-section" style="display:none"><div class="detail-section-title">Persona responsable (cláusula 65)</div>
              <div class="detail-section-note">Indica quién asume la custodia del animal si el adoptante fallece. Sus datos aparecen en una página propia del contrato, con la cláusula que obliga a avisar a la entidad en 48 horas.</div>
              <div class="form-row"><div class="form-group"><label for="r65-nombre">Nombre completo</label><input type="text" id="r65-nombre" placeholder="Nombre y apellidos"></div><div class="form-group"><label for="r65-dni">DNI/NIE</label><input type="text" id="r65-dni"></div></div>
              <div class="form-row"><div class="form-group"><label for="r65-telefono">Teléfono de contacto</label><input type="text" id="r65-telefono"></div><div class="form-group"><label for="r65-email">Correo electrónico</label><input type="email" id="r65-email"></div></div>
              <div class="form-group"><label for="r65-direccion">Dirección</label><input type="text" id="r65-direccion"></div>
            </div>

            <label class="contrato-acepta"><input type="checkbox" id="ct-acepta" required><span>He leído y acepto la <a href="#" class="contrato-link" data-action="showTerminosAdopcion" data-arg0="${adopcionId}" data-stop-propagation="1">hoja de estipulaciones</a> del contrato de adopción.</span></label>
            <div class="detail-section" style="margin-top:6px"><div class="detail-section-title">Firma de la entidad</div>
              <div class="detail-section-note">Por defecto se usa la firma manuscrita que aparece en el documento. Puedes subir otra imagen o firmar a mano.</div>
              <div class="contrato-firma-opciones">
                <div class="contrato-firma-default"><img src="assets/contratos/firma-nebak.jpg" alt="Firma de la asociación"><span>Firma del documento (por defecto)</span></div>
                <div class="form-group"><label for="ct-firma-archivo">Usar otra firma (imagen)</label><input type="file" id="ct-firma-archivo" accept="image/*" data-change="_previewFirmaEntidad" data-cpass="el"><div id="ct-firma-archivo-preview" class="contrato-firma-preview"></div><div class="form-hint">Si no subes ninguna, el contrato lleva la firma manuscrita del documento.</div></div>
              </div>
              <div class="form-group"><label><input type="checkbox" id="ct-firma-entidad" data-change="_toggleEntidadFirma" data-cpass="checked"> Firmar a mano (sustituye la firma del documento)</label><canvas id="entidad-firma" width="560" height="200" style="width:100%;border:1px dashed var(--gray-300);border-radius:8px;background:var(--white);touch-action:none;display:none;margin-top:6px" aria-label="Firma de la entidad"></canvas><button type="button" class="btn btn-sm btn-outline-green" style="margin-top:6px;display:none" id="entidad-firma-clear" data-action="_clearFirmaCanvas" data-arg0="entidad-firma">Limpiar firma</button></div>
            </div>
            <label class="contrato-acepta"><input type="checkbox" id="ct-enviar" checked><span>Enviar una copia por email al adoptante y a Grupo Nebak al firmar.</span></label>
            <div class="contrato-actions"><button type="button" class="btn btn-outline-green" data-action="closeContratoForm">Cancelar</button><button type="submit" class="btn btn-primary">${Icons.checkCircle} Firmar y guardar</button></div>
          </form>
        </div>
      </div>`;
    const opening = modal.style.display !== 'flex';
    if (opening) this._modalCaptureFocus('contrato-modal');
    if (opening) this._modalScrollLock(true);
    modal.style.display = 'flex';
    this._modalPush('contrato-modal');
    const shell = modal.querySelector('.contrato-shell');
    if (shell) shell.classList.remove('doc-open');
    const toggle = document.getElementById('contrato-doc-toggle');
    if (toggle) toggle.innerHTML = Icons.eye + ' Ver documento';
    if (opening) this._modalScrollLock(true);
    this.injectIcons();
    this._setupFirmaCanvas('f1-firma');
    this._setupFirmaCanvas('f2-firma');
    this._contratoPreviewP = p;
    this._contratoFirmaArchivo = '';
    this._contratoAnimalFotoPreview = '';
    this._programarContratoPreview(0);
    const form = body.querySelector('.contrato-form-pane');
    if (form) {
      form.addEventListener('input', () => this._programarContratoPreview());
      form.addEventListener('change', () => this._programarContratoPreview());
    }
    ['f1-firma', 'f2-firma', 'entidad-firma'].forEach((id) => {
      const cv = document.getElementById(id);
      if (!cv) return;
      ['mouseup', 'pointerup', 'touchend'].forEach((ev) => cv.addEventListener(ev, () => this._programarContratoPreview(0)));
    });
    this._focusModal(modal);
  },

  // La vista previa se construye con el MISMO modelo y el MISMO HTML que el
  // PDF. Así el gestor no puede enseñar un contrato distinto del que se firma.
  _programarContratoPreview(delay) {
    clearTimeout(this._contratoPreviewTimer);
    const espera = typeof delay === 'number' ? delay : 120;
    this._contratoPreviewTimer = setTimeout(() => this._actualizarContratoPreview(), espera);
  },

  _firmaCanvasValue(id) {
    const cv = document.getElementById(id);
    if (!cv) return '';
    try {
      const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 0) return cv.toDataURL('image/png');
    } catch (e) { /* canvas no disponible */ }
    return '';
  },

  _contratoPreviewData(p) {
    const v = (id) => {
      const el = document.getElementById(id);
      return el ? String(el.value == null ? '' : el.value).trim() : '';
    };
    const checked = (id) => !!(document.getElementById(id) || {}).checked;
    const base = this._contratoAnimalDatos(p);
    const tutorActivo = checked('ct-tutor');
    const r65Activo = checked('ct-mayor-65');
    return {
      id: 'preview',
      adopcion_id: p.id,
      animal_id: p.animal_id || null,
      animal: v('ct-animal-nombre') || p.animal || base.nombre || '',
      animal_foto: this._contratoAnimalFotoPreview || base.foto || '',
      especie: base.especie || '',
      raza: v('ct-animal-raza') || base.raza || '',
      edad: v('ct-animal-edad') || base.edad || '',
      animal_sexo: v('ct-animal-sexo') || base.sexo || '',
      animal_microchip: v('ct-animal-microchip') || base.microchip || '',
      animal_fecha_nacimiento: base.fecha_nacimiento || '',
      animal_capa: base.capa || '',
      animal_color: base.color || '',
      animal_tamano: base.tamano || '',
      animal_esterilizada: base.esterilizada,
      animal_descripcion: base.descripcion || '',
      nombre_definitivo: v('ct-nombre-definitivo'),
      fecha: v('ct-fecha'),
      ciudad: v('ct-ciudad'),
      donacion_adoptante: v('ct-donacion'),
      indemnizacion_importe: v('ct-indemnizacion'),
      f1_nombre: v('f1-nombre'),
      f1_dni: v('f1-dni'),
      f1_direccion: v('f1-direccion'),
      f1_email: v('f1-email'),
      f1_telefono: v('f1-telefono'),
      f1_firma: this._firmaCanvasValue('f1-firma'),
      f2_nombre: tutorActivo ? v('f2-nombre') : '',
      f2_dni: tutorActivo ? v('f2-dni') : '',
      f2_relacion: tutorActivo ? v('f2-relacion') : '',
      f2_direccion: tutorActivo ? v('f2-direccion') : '',
      f2_email: tutorActivo ? v('f2-email') : '',
      f2_telefono: tutorActivo ? v('f2-telefono') : '',
      f2_rol: tutorActivo ? 'Tutor' : '',
      f2_firma: tutorActivo ? this._firmaCanvasValue('f2-firma') : '',
      entidad_firma: this._contratoFirmaArchivo || (checked('ct-firma-entidad') ? this._firmaCanvasValue('entidad-firma') : ''),
      adoptante_mayor_65: r65Activo ? '1' : '',
      responsable_nombre: r65Activo ? v('r65-nombre') : '',
      responsable_dni: r65Activo ? v('r65-dni') : '',
      responsable_telefono: r65Activo ? v('r65-telefono') : '',
      responsable_email: r65Activo ? v('r65-email') : '',
      responsable_direccion: r65Activo ? v('r65-direccion') : ''
    };
  },

  _actualizarContratoPreview() {
    const p = this._contratoPreviewP;
    const frame = document.getElementById('contrato-doc-frame');
    if (!p || !frame) return;
    try {
      const c = this._contratoPreviewData(p);
      const html = PdfExport._buildContracto(c, PdfExport._logoFallback);
      frame.srcdoc = html;
    } catch (err) {
      frame.srcdoc = '<!DOCTYPE html><html lang="es"><body style="font:13px Arial;padding:24px;color:#b91c1c">No se pudo generar la vista previa: ' + this._esc(this._errMsg(err)) + '</body></html>';
    }
  },

  _previewFirmaEntidad(input) {
    const file = input && input.files && input.files[0];
    if (!file) { this._contratoFirmaArchivo = ''; this._programarContratoPreview(0); return; }
    const reader = new FileReader();
    reader.onload = () => {
      this._contratoFirmaArchivo = String(reader.result || '');
      const box = document.getElementById('ct-firma-archivo-preview');
      if (box) box.innerHTML = `<img src="${this._contratoFirmaArchivo.replace(/"/g, '&quot;')}" alt="Firma alternativa">`;
      this._programarContratoPreview(0);
    };
    reader.readAsDataURL(file);
  },

  // En escritorio el documento y el formulario conviven en dos paneles. En
  // movil/tablet el documento ocupa toda la pantalla y se vuelve a la firma
  // con el boton inferior (asi no se comprime el formulario).
  _toggleContratoDoc(force) {
    const shell = document.querySelector('#contrato-modal .contrato-shell');
    const pane = document.getElementById('contrato-doc-pane');
    const toggle = document.getElementById('contrato-doc-toggle');
    if (!shell || !pane) return;
    const abrir = typeof force === 'boolean' ? force : !shell.classList.contains('doc-open');
    shell.classList.toggle('doc-open', abrir);
    pane.classList.toggle('is-open', abrir);
    if (toggle) toggle.innerHTML = abrir ? (Icons.arrowLeft + ' Volver a la firma') : (Icons.eye + ' Ver documento');
    if (abrir) {
      pane.scrollTop = 0;
      const layout = shell.querySelector('.contrato-layout');
      if (layout) layout.scrollTop = 0;
    }
  },

  _setupFirmaCanvas(canvasId) {
    const cv = document.getElementById(canvasId);
    if (!cv) return;
    const ctx = cv.getContext('2d');
    let drawing = false;
    const pos = (e) => {
      const r = cv.getBoundingClientRect();
      const xRatio = cv.width / (r.width || 1);
      const yRatio = cv.height / (r.height || 1);
      const cx = e.touches ? e.touches[0].clientX : e.clientX;
      const cy = e.touches ? e.touches[0].clientY : e.clientY;
      return { x: (cx - r.left) * xRatio, y: (cy - r.top) * yRatio };
    };
    const start = (e) => { e.preventDefault(); drawing = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
    const move = (e) => { if (!drawing) return; e.preventDefault(); const p = pos(e); ctx.lineTo(p.x, p.y); ctx.strokeStyle = '#191919'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); };
    const stop = () => { drawing = false; ctx.beginPath(); };
    cv.addEventListener('mousedown', start);
    cv.addEventListener('mousemove', move);
    cv.addEventListener('mouseup', stop);
    cv.addEventListener('mouseleave', stop);
    cv.addEventListener('touchstart', start, { passive: false });
    cv.addEventListener('touchmove', move, { passive: false });
    cv.addEventListener('touchend', stop);
  },

  _clearFirmaCanvas(canvasId) {
    const cv = document.getElementById(canvasId);
    if (!cv) return;
    cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
    if (this._contratoPreviewP) this._programarContratoPreview(0);
  },

  _toggleEntidadFirma(show) {
    const cv = document.getElementById('entidad-firma');
    const btn = document.getElementById('entidad-firma-clear');
    if (cv) cv.style.display = show ? '' : 'none';
    if (btn) btn.style.display = show ? '' : 'none';
    if (show) this._setupFirmaCanvas('entidad-firma');
    else this._clearFirmaCanvas('entidad-firma');
  },

  _toggleContratoTutor(show) {
    const sec = document.getElementById('contrato-tutor-section');
    if (sec) sec.style.display = show ? '' : 'none';
    if (!show) {
      this._clearFirmaCanvas('f2-firma');
    }
  },

  _toggleClausula65(show) {
    const sec = document.getElementById('contrato-clausula65-section');
    if (sec) sec.style.display = show ? '' : 'none';
  },

  closeContratoForm() {
    const el = document.getElementById('contrato-modal');
    if (!el) return;
    if (el.style.display === 'none') return;
    clearTimeout(this._contratoPreviewTimer);
    this._contratoPreviewP = null;
    this._contratoFirmaArchivo = '';
    this._contratoAnimalFotoPreview = '';
    el.style.display = 'none';
    const shell = el.querySelector('.contrato-shell');
    if (shell) shell.classList.remove('doc-open');
    const pane = document.getElementById('contrato-doc-pane');
    if (pane) pane.classList.remove('is-open');
    const toggle = document.getElementById('contrato-doc-toggle');
    if (toggle) toggle.innerHTML = Icons.eye + ' Ver documento';
    this._modalScrollLock(false);
    this._modalRemove('contrato-modal');
    this._modalRestoreFocus('contrato-modal');
  },

  async guardarContrato(e, adopcionId) {
    e.preventDefault();
    const p = this._byId(this.adopciones, adopcionId);
    if (!p) return;
    const acepta = document.getElementById('ct-acepta');
    if (!acepta || !acepta.checked) {
      this.showSnackbar('Marca que has leido y aceptas los terminos del contrato', 'warning');
      return;
    }
    const f1Nombre = (document.getElementById('f1-nombre').value || '').trim();
    if (!f1Nombre) { this.showSnackbar('Indica el nombre del adoptante', 'warning'); return; }
    const tutorActivo = !!(document.getElementById('ct-tutor') || {}).checked;
    const f2Nombre = tutorActivo ? (document.getElementById('f2-nombre').value || '').trim() : '';
    if (tutorActivo && !f2Nombre) { this.showSnackbar('Indica el nombre del tutor o desmarca la opción de tutor', 'warning'); return; }
    const enviarCopia = !!(document.getElementById('ct-enviar') || {}).checked;
    const firmaEntidadActiva = !!(document.getElementById('ct-firma-entidad') || {}).checked;
    let entidadFirmaArchivo = this._contratoFirmaArchivo || '';
    if (!entidadFirmaArchivo) {
      const archivoFirma = ((document.getElementById('ct-firma-archivo') || {}).files || [])[0] || null;
      if (archivoFirma) entidadFirmaArchivo = (await this._leerImagenContrato(archivoFirma, 900, 360, 0.9)) || '';
    }
    const firma = async (id) => {
      const cv = document.getElementById(id);
      if (!cv) return '';
      const ctx = cv.getContext('2d');
      const px = ctx.getImageData(0, 0, cv.width, cv.height).data;
      let hasInk = false;
      for (let p = 0; p < px.length; p += 4) { if (px[p + 3] > 0) { hasInk = true; break; } }
      if (!hasInk) return '';
      return await this._downscaleImage(cv.toDataURL('image/png'), 256, 256, 0.85);
    };
    const c = {
      id: 'ctr_' + Date.now().toString(36),
      adopcion_id: adopcionId,
      animal: p.animal,
      animal_id: p.animal_id || null,
      nombre_definitivo: ((document.getElementById('ct-nombre-definitivo') || {}).value || '').trim(),
      fecha: document.getElementById('ct-fecha').value || new Date().toISOString().slice(0, 10),
      ciudad: document.getElementById('ct-ciudad').value.trim(),
      donacion_adoptante: this._contratoImporte((document.getElementById('ct-donacion') || {}).value, this._contratoImportesPorDefecto().donacion),
      indemnizacion_importe: this._contratoImporte((document.getElementById('ct-indemnizacion') || {}).value, this._contratoImportesPorDefecto().indemnizacion),
      f1_nombre: f1Nombre,
      f1_dni: document.getElementById('f1-dni').value.trim(),
      f1_direccion: document.getElementById('f1-direccion').value.trim(),
      f1_email: document.getElementById('f1-email').value.trim(),
      f1_telefono: document.getElementById('f1-telefono').value.trim(),
      f1_firma: await firma('f1-firma'),
      f2_nombre: f2Nombre,
      f2_dni: tutorActivo ? document.getElementById('f2-dni').value.trim() : '',
      f2_relacion: tutorActivo ? document.getElementById('f2-relacion').value.trim() : '',
      f2_direccion: tutorActivo ? document.getElementById('f2-direccion').value.trim() : '',
      f2_email: tutorActivo ? document.getElementById('f2-email').value.trim() : '',
      f2_telefono: tutorActivo ? document.getElementById('f2-telefono').value.trim() : '',
      f2_rol: tutorActivo ? 'Tutor' : '',
      f2_firma: tutorActivo ? await firma('f2-firma') : '',
      entidad_firma: entidadFirmaArchivo || (firmaEntidadActiva ? await firma('entidad-firma') : ''),
      adoptante_mayor_65: (document.getElementById('ct-mayor-65') || {}).checked ? '1' : '',
      responsable_nombre: (document.getElementById('r65-nombre') || {}).value ? document.getElementById('r65-nombre').value.trim() : '',
      responsable_dni: (document.getElementById('r65-dni') || {}).value ? document.getElementById('r65-dni').value.trim() : '',
      responsable_telefono: (document.getElementById('r65-telefono') || {}).value ? document.getElementById('r65-telefono').value.trim() : '',
      responsable_email: (document.getElementById('r65-email') || {}).value ? document.getElementById('r65-email').value.trim() : '',
      responsable_direccion: (document.getElementById('r65-direccion') || {}).value ? document.getElementById('r65-direccion').value.trim() : '',
      terminos_aceptados: true,
      terminos_version: (this._contratoTextos() || {}).version || '2.0',
      terminos_fecha: new Date().toISOString(),
      estado: 'firmado',
      creado: new Date().toISOString()
    };
    const entidad = this._contratoEntidadDatos();
    c.entidad_nombre = entidad.nombre;
    c.entidad_cif = entidad.cif;
    c.entidad_domicilio = entidad.domicilio;
    c.entidad_email = entidad.email;
    c.entidad_telefono = entidad.telefono;
    c.entidad_registro = entidad.registro;
    c.entidad_web = entidad.web;
    if (!c.f1_firma) { this.showSnackbar('Falta la firma del adoptante: dibujala en el recuadro', 'warning'); return; }
    if (tutorActivo && !c.f2_firma) { this.showSnackbar('Falta la firma del tutor: dibujala en el recuadro', 'warning'); return; }
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    let identidad;
    try {
      identidad = await this._aplicarIdentidadAnimalContrato({
        animalId: p.animal_id || '',
        adopcionId,
        p,
        prefix: 'ct-animal',
        nombre: (this._el('ct-animal-nombre') || {}).value || p.animal,
        raza: (this._el('ct-animal-raza') || {}).value || this._contratoAnimalDatos(p).raza || '',
        edad: (this._el('ct-animal-edad') || {}).value || this._contratoAnimalDatos(p).edad || '',
        sexo: (this._el('ct-animal-sexo') || {}).value || this._contratoAnimalDatos(p).sexo || '',
        microchip: (this._el('ct-animal-microchip') || {}).value || this._contratoAnimalDatos(p).microchip || '',
        fotoActual: this._contratoAnimalDatos(p).foto,
        actualizarFicha: !!(this._el('ct-animal-actualizar') || {}).checked,
        fotoFile: ((this._el('ct-animal-foto') || {}).files || [])[0] || null
      });
    } catch (err) {
      finGuardar();
      this._snackErr(err, this._errMsg(err));
      return;
    }
    c.animal = identidad.nombre;
    c.animal_foto = identidad.foto;
    const a = p.animal_id ? this._byId(this.animales, p.animal_id) : null;
    if (a) {
      c.especie = a.especie || '';
      c.raza = a.raza || '';
      c.edad = a.edad || '';
      c.animal_sexo = a.sexo || '';
      c.animal_microchip = a.microchip || '';
      c.animal_fecha_nacimiento = a.fecha_nacimiento || '';
      c.animal_peso = a.peso || '';
      c.animal_capa = a.capa || '';
      c.animal_color = a.color || '';
      c.animal_tamano = a.tamano || '';
      c.animal_esterilizada = a.esterilizada;
      c.animal_descripcion = a.descripcion || '';
    }
    if (!this.contratos) this.contratos = [];
    this.contratos.push(c);
    this.saveLocal();
    await this._apiCreateRow(() => API.createContrato(c), { m: 'createContrato', a: [c] });
    if (p) {
      p.estado = 'Contrato firmado';
      p.estado_firma = 'firmado';
      try { await API.updateAdopcion(adopcionId, { estado: 'Contrato firmado', estado_firma: 'firmado' }); } catch (err) { /* local only */ }
    }
    if (a && a.estado !== 'adoptado') {
      a.estado = 'adoptado';
      await this._updateLocalYApi('animales', a);
      // La adopción completada cierra la acogida activa vinculada (si la hay).
      await this._cerrarAcogidasPorAdopcion(p, a);
    }
    if (a) await this._cerrarApadrinamientosDeAnimal(a.id, 'animal adoptado');
    let enviado = false;
    let envioError = null;
    let envioPruebas = '';
    let envioSinPdf = '';
    const to = this._contratoEmails(p).map(x => x.email);
    if (enviarCopia && to.length) {
      try {
        const sinPermiso = await this._permisoCorreoError();
        if (sinPermiso) throw sinPermiso;
        const modelo = await this._modeloContratoPayload(c);
        const payload = { contrato_id: c.id, adopcion_id: adopcionId, to };
        if (modelo) payload.contrato_modelo = modelo;
        const r = await API.sendContratoEmail(payload);
        enviado = true;
        if (r && r.data && r.data.modo_pruebas) envioPruebas = (r.data.enviado_a || []).join(', ');
        if (r && r.data && !r.data.pdf_adjunto) envioSinPdf = r.data.pdf_error || 'no se pudo generar el PDF';
        this._regLog('contrato', 'Contrato y términos enviados por email (' + to.join(', ') + ')', 'contrato', c.id);
      } catch (err) { envioError = err; }
    }
    this.closeContratoForm();
    this.viewAdopcion(adopcionId);
    this._regLog('contrato', 'Contrato firmado para ' + (p.animal || ''), 'contrato', c.id);
    finGuardar();
    const conPdf = enviado && !envioSinPdf;
    if (envioError) this._snackErr(envioError, 'Contrato firmado, pero no se pudo enviar por email: ' + this._errMsg(envioError) + ' Puedes reintentarlo desde Enviar por email.');
    else if (envioSinPdf) this.showSnackbar('Contrato firmado y enviado, pero sin PDF: ' + envioSinPdf, 'warning');
    else if (enviado && envioPruebas) this.showSnackbar('Contrato firmado; correo de PRUEBA enviado a ' + envioPruebas + (conPdf ? ' (PDF adjunto)' : ''), 'warning');
    else this.showSnackbar(enviado ? 'Contrato firmado y enviado por email' + (conPdf ? ' (PDF adjunto)' : '') : 'Contrato firmado y guardado', 'success');
  },

  // Asegura que el contrato tenga la foto del animal. Los contratos antiguos
  // pueden no guardarla; se toma de la ficha y se persiste si es posible.
  async _asegurarFotoContrato(c, adopcionId) {
    if (!c) return false;
    if (c.animal_foto) return true;
    const p = this._byId(this.adopciones, adopcionId || c.adopcion_id);
    const a = p && p.animal_id ? this._byId(this.animales, p.animal_id) : null;
    const foto = a ? this._fotoSrc(a, 'w800') : '';
    if (!foto) return false;
    c.animal_foto = foto;
    try { await this._updateLocalYApi('contratos', c); } catch (e) { /* el PDF se genera igual */ }
    return true;
  },

  async descargarContrato(adopcionId) {
    await this._ensureListas(['contratos', 'animales']);
    const c = this._contratoDeAdopcion(adopcionId);
    if (!c) { this.showSnackbar('No hay contrato firmado', 'warning'); return; }
    // Si hay un PDF firmado (subido a mano o escaneado), es el documento que
    // se descarga: no se regenera con datos que pueden estar vacíos.
    if (c.pdf_file_id || c.pdf_url) {
      await this._descargarPdfContrato(c, this._nombrePdfContrato(c.animal, c.f1_nombre, c.fecha));
      return;
    }
    if (!(await this._asegurarFotoContrato(c, adopcionId))) {
      this.showSnackbar('Este contrato no tiene foto del animal. Añádela con Foto / nombre antes de descargarlo.', 'warning');
      return;
    }
    PdfExport.exportContracto(c);
  },

  // PDF escaneado del contrato firmado a mano (D-C10). Va a Drive como archivo
  // privado (lleva DNI y firmas, no puede quedar compartido) y el enlace se
  // guarda en la misma fila del contrato.
  async subirPdfFirmado(input, contratoId) {
    const file = (input && input.files && input.files[0]) || null;
    if (input) input.value = '';
    if (!file) return;
    const contrato = this._byId(this.contratos, contratoId);
    if (!contrato) { this.showSnackbar('Contrato no encontrado. Recarga la lista.', 'warning'); return; }
    const esPdf = /application\/pdf/i.test(file.type || '') || /\.pdf$/i.test(file.name || '');
    if (!esPdf) { this.showSnackbar('Adjunta el contrato escaneado en PDF', 'warning'); return; }
    if (file.size > 10 * 1024 * 1024) { this.showSnackbar('El PDF supera el máximo de 10 MB', 'warning'); return; }
    const key = 'pdf-firmado:' + contratoId;
    if (!this._busyStart(key)) return;
    this.showLoading();
    try {
      const base64 = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || '').replace(/^data:[^,]*,/, ''));
        r.onerror = () => reject(new Error('No se pudo leer el archivo'));
        r.readAsDataURL(file);
      });
      const nombre = this._nombrePdfContrato(contrato.animal, contrato.f1_nombre || contrato.familia, contrato.fecha || this._hoyInput());
      const res = await API.uploadContratoPdf(base64, nombre);
      const datos = (res && res.data) || {};
      if (!datos.fileId) throw new Error(datos.error || 'Drive no devolvió el archivo');
      contrato.pdf_url = datos.webViewLink || '';
      contrato.pdf_file_id = datos.fileId;
      await this._updateLocalYApi('contratos', contrato);
      this.showSnackbar('PDF firmado guardado en el contrato', 'success');
      if (contrato.tipo === 'acogida') await this.showContratoAcogida(contrato.acogida_id);
      else if (contrato.adopcion_id) await this.viewAdopcion(contrato.adopcion_id, { ready: true });
    } catch (err) {
      this._snackErr(err, 'No se pudo subir el PDF firmado: ' + this._errMsg(err));
    } finally {
      this.hideLoading();
      this._busyEnd(key);
    }
  },

  async descargarTerminosAdopcion(adopcionId) {
    await this._ensureListas(['contratos']);
    const p = this._byId(this.adopciones, adopcionId);
    const c = this._contratoDeAdopcion(adopcionId) || {};
    PdfExport.exportTerminosAdopcion(Object.assign({ animal: p && p.animal, f1_nombre: p && p.adoptante }, c));
  },

  async showTerminosAdopcion(adopcionId) {
    await this._ensureListas(['contratos']);
    const p = this._byId(this.adopciones, adopcionId) || {};
    const c = this._contratoDeAdopcion(adopcionId) || {};
    this.showInfoModal('Hoja de estipulaciones', `
      <div class="terminos-preview-actions">
        <button type="button" class="btn btn-primary btn-sm" data-action="descargarTerminosAdopcion" data-arg0="${this._esc(adopcionId)}">${Icons.download} Descargar PDF</button>
        <button type="button" class="btn btn-outline-green btn-sm" data-action="closeInfoModal">Cerrar</button>
      </div>
      ${this._terminosAdopcionHtml(p, c)}`);
  },

  // Visor del documento base (o firmado) a pantalla completa, sin el
  // formulario de firma. Sirve para ensenar los terminos y condiciones.
  async showContratoDoc(adopcionId) {
    await this._ensureListas(['contratos']);
    const p = this._byId(this.adopciones, adopcionId);
    const c = this._contratoDeAdopcion(adopcionId);
    if (!p) { this.showSnackbar('Caso no encontrado. Recarga la lista.', 'warning'); return; }
    const modal = document.getElementById('contrato-modal');
    const body = document.getElementById('contrato-content');
    const title = document.getElementById('contrato-title');
    if (!modal || !body) return;
    if (title) title.textContent = 'Documento del contrato · ' + (p.animal || '');
    body.innerHTML = `
      <div class="contrato-shell contrato-shell--readonly">
        <div class="contrato-topbar">
          <div class="contrato-topbar-meta">${Icons.fileText} <span><b>${this._esc(p.animal || 'Animal')}</b> · ${this._esc(p.adoptante || '')}</span> ${c ? '<span class="estado-badge aprobada">Firmado</span>' : '<span class="estado-badge pendiente">Pendiente de firma</span>'}</div>
          <div class="contrato-topbar-actions">
            ${c ? `<button type="button" class="btn btn-sm btn-primary" data-action="descargarContrato" data-arg0="${p.id}">${Icons.download} PDF contrato</button>` : ''}
            ${c ? `<button type="button" class="btn btn-sm btn-outline-green" data-action="descargarTerminosAdopcion" data-arg0="${p.id}">${Icons.download} PDF estipulaciones</button>` : ''}
            <button type="button" class="btn btn-sm btn-outline-green" data-action="showTerminosAdopcion" data-arg0="${p.id}">${Icons.fileText} Ver estipulaciones</button>
            ${c ? `<button type="button" class="btn btn-sm btn-outline-green" data-action="showContratoEmailForm" data-arg0="${p.id}">${Icons.mail} Enviar</button>` : ''}
            <button type="button" class="btn btn-sm btn-outline-green" data-action="closeContratoForm">Cerrar</button>
          </div>
        </div>
        <div class="contrato-layout contrato-layout--doc">
          <aside class="contrato-doc-pane is-open contrato-doc-pane--full"><iframe class="contrato-doc-frame" id="contrato-doc-frame" title="Documento del contrato"></iframe></aside>
        </div>
      </div>`;
    const frame = document.getElementById('contrato-doc-frame');
    if (frame) {
      const datos = Object.assign({ adopcion_id: p.id, animal: p.animal, f1_nombre: p.adoptante, fecha: p.fecha_contrato || '' }, c || {});
      try { frame.srcdoc = PdfExport._buildContracto(datos, PdfExport._logoFallback); }
      catch (err) { frame.srcdoc = '<!DOCTYPE html><html lang="es"><body style="font:13px Arial;padding:24px;color:#b91c1c">No se pudo generar el documento.</body></html>'; }
    }
    modal.style.display = 'flex';
    this._modalScrollLock(true);
    this.injectIcons();
    this._focusModal(modal);
  },

  // Corrige la foto o el nombre del animal en un contrato ya firmado sin
  // anular la firma. Se sincroniza con la ficha y con el caso.
  showContratoIdentidad(adopcionId) {
    const p = this._byId(this.adopciones, adopcionId);
    const c = this._contratoDeAdopcion(adopcionId);
    if (!p || !c) { this.showSnackbar('No hay contrato firmado', 'warning'); return; }
    const animal = this._contratoAnimalDatos(p, c);
    this.showFormModal('Foto y nombre del contrato · ' + (p.animal || ''), `
      <form data-submit="guardarContratoIdentidad" data-sarg0="${adopcionId}">
        <div class="alert-item info" style="margin-bottom:14px">${Icons.info} <span>Corrige el nombre o la foto del animal en el contrato firmado. Tambien se actualizan en su ficha y en el caso.</span></div>
        ${this._contratoAnimalEditorHtml({ prefix: 'ci-animal', nombre: animal.nombre || '', foto: animal.foto || '', raza: animal.raza || '', edad: animal.edad || '', sexo: animal.sexo || '', microchip: animal.microchip || '' })}
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar cambios</button></div>
      </form>`);
  },

  async guardarContratoIdentidad(e, adopcionId) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const p = this._byId(this.adopciones, adopcionId);
    const c = this._contratoDeAdopcion(adopcionId);
    if (!p || !c) { this.showSnackbar('No hay contrato firmado', 'warning'); finGuardar(); return; }
    try {
      const animal = this._contratoAnimalDatos(p, c);
      const identidad = await this._aplicarIdentidadAnimalContrato({
        animalId: p.animal_id || c.animal_id || '',
        adopcionId,
        p,
        prefix: 'ci-animal',
        nombre: (this._el('ci-animal-nombre') || {}).value || animal.nombre || p.animal,
        raza: (this._el('ci-animal-raza') || {}).value || animal.raza || '',
        edad: (this._el('ci-animal-edad') || {}).value || animal.edad || '',
        sexo: (this._el('ci-animal-sexo') || {}).value || animal.sexo || '',
        microchip: (this._el('ci-animal-microchip') || {}).value || animal.microchip || '',
        fotoActual: animal.foto || c.animal_foto || '',
        actualizarFicha: true,
        fotoFile: ((this._el('ci-animal-foto') || {}).files || [])[0] || null
      });
      c.animal = identidad.nombre;
      c.animal_foto = identidad.foto;
      if (identidad.raza) c.raza = identidad.raza;
      if (identidad.edad) c.edad = identidad.edad;
      if (identidad.sexo) c.animal_sexo = identidad.sexo;
      if (identidad.microchip) c.animal_microchip = identidad.microchip;
      await this._updateLocalYApi('contratos', c);
      this.saveLocal();
      this._regLog('contrato', 'Foto y nombre actualizados en el contrato de ' + identidad.nombre, 'contrato', c.id);
      finGuardar();
      this.closeFormModal();
      this.viewAdopcion(adopcionId);
      this.showSnackbar('Contrato actualizado con la nueva foto y nombre', 'success');
    } catch (err) {
      finGuardar();
      this._snackErr(err, 'No se pudo actualizar el contrato: ' + this._errMsg(err));
    }
  },

  // Destinatarios disponibles segun el caso: adoptante (firmante 1), segundo
  // firmante/titular y una copia al Grupo Nebak (email de contacto o el del
  // usuario que ha iniciado sesion).
  /** Modelo de documento que comparte PdfExport/ContratoTextos con el PDF del servidor. */
  async _modeloContratoPayload(c) {
    try {
      if (typeof PdfExport !== 'undefined' && PdfExport.modeloContrato) {
        return await PdfExport.modeloContrato(c);
      }
    } catch (err) {
      console.warn('No se pudo construir el modelo del contrato:', err);
    }
    return null;
  },

  _contratoEmails(p) {
    const c = p ? this._contratoDeAdopcion(p.id) : null;
    if (!c) return [];
    const out = [];
    const add = (email, label) => {
      const e = String(email || '').trim();
      if (!e) return;
      if (out.some(x => x.email.toLowerCase() === e.toLowerCase())) return;
      out.push({ email: e, label, checked: true });
    };
    add(c.f1_email, 'Adoptante');
    add(c.f2_email, 'Tutor / persona de apoyo');
    const grupo = ((typeof CONFIG !== 'undefined' && CONFIG.contacto && CONFIG.contacto.email) || (typeof Auth !== 'undefined' && Auth.currentUser && Auth.currentUser.email) || '');
    add(grupo, 'Grupo Nebak (copia)');
    return out;
  },

  _mailtoHref(c, to, p) {
    const animal = (c && c.animal) || (p && p.animal) || 'animal';
    const subject = 'Contrato de adopcion · ' + animal;
    const body = [
      'Hola,',
      '',
      'Te enviamos el contrato de adopcion de ' + animal + ' y el anexo de clausulas de adopcion.',
      'Puedes descargar ambos PDF desde el panel de Grupo Nebak (ficha del caso > Contrato > Descargar contrato / Descargar terminos).',
      '',
      'Grupo Nebak'
    ].join('\n');
    return 'mailto:' + (to || []).join(',') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  },

  // Si el backend aun no tiene el endpoint de envio, se ofrece el cliente de
  // correo como plan B para no dejar al usuario bloqueado.
  _debeOfrecerMailto(err) {
    const m = String((err && (err.message || err.error)) || '').toLowerCase();
    return /endpoint no encontrado|404|no configurado|sin configurar|mailapp|gmailapp/.test(m);
  },

  // Comprobación previa del permiso de correo. Si el backend todavía no tiene
  // el endpoint (o la red falla), devuelve null y el envío sigue su curso: la
  // comprobación nunca debe impedir enviar por un fallo propio.
  async _estadoCorreo() {
    if (typeof API === 'undefined' || typeof API.emailStatus !== 'function') return null;
    try {
      const r = await API.emailStatus();
      return (r && r.data) || null;
    } catch (err) {
      return null;
    }
  },

  async _permisoCorreoError() {
    const estado = await this._estadoCorreo();
    if (!estado || estado.autorizado !== false) return null;
    const err = new Error('Permisos pendientes en el servidor.');
    err.status = 'warning';
    err.code = 'EMAIL_SIN_PERMISO';
    err.detail = [estado.detalle, estado.modo_pruebas_error].filter(Boolean).join(' · ') || ('Estado de autorización: ' + (estado.estado || 'desconocido'));
    return err;
  },

  _avisoCorreo(estado) {
    if (!estado) return '';
    if (estado.autorizado === false) {
      const detalle = estado.detalle || ('Estado de autorización: ' + (estado.estado || 'desconocido'));
      return `<div class="alert-item warning" id="ce-permiso-correo" role="alert">${Icons.alertTriangle} <span><b>Faltan permisos en el servidor.</b> ${this._esc(detalle)} No se enviará hasta autorizarlos.</span></div>`;
    }
    if (estado.modo_pruebas) {
      return `<div class="alert-item info" id="ce-permiso-correo">${Icons.mail} <span>Modo pruebas activo: los correos se enviarán a <b>${this._esc(estado.pruebas_a || '')}</b>.</span></div>`;
    }
    return '';
  },

  async showContratoEmailForm(adopcionId) {
    await this._ensureListas(['contratos', 'animales']);
    const p = this._byId(this.adopciones, adopcionId);
    if (!p) { this.showSnackbar('Caso no encontrado. Recarga la lista.', 'warning'); return; }
    const c = this._contratoDeAdopcion(adopcionId);
    if (!c) { this.showSnackbar('Firma el contrato antes de enviarlo', 'warning'); return; }
    if (!(await this._asegurarFotoContrato(c, adopcionId))) {
      this.showSnackbar('Este contrato no tiene foto del animal. Añádela con Foto / nombre antes de enviarlo.', 'warning');
      return;
    }
    const avisoCorreo = this._avisoCorreo(await this._estadoCorreo());
    const emails = this._contratoEmails(p);
    this.showFormModal('Enviar contrato y términos · ' + (p.animal || ''), `
      <form data-submit="enviarContratoEmail" data-sarg0="${adopcionId}">
        <div class="alert-item info" style="margin-bottom:14px">${Icons.mail} <span>Se generará un PDF con el contrato y la hoja de estipulaciones y se adjuntará al correo de los destinatarios marcados. Por seguridad, el servidor solo admite emails del contrato (adoptante y tutor) y el de Grupo Nebak.</span></div>
        <div class="form-group"><label>Destinatarios</label>
          ${emails.length ? `<div class="check-grid">${emails.map((e, i) => `<label class="check-item"><input type="checkbox" id="ce-to-${i}" value="${this._esc(e.email)}" ${e.checked ? 'checked' : ''}><span>${this._esc(e.label)}<br><b>${this._esc(e.email)}</b></span></label>`).join('')}</div>` : `<div class="alert-item warning">${Icons.alertTriangle} <span>El contrato no tiene emails guardados. Escribe uno abajo.</span></div>`}
        </div>
        <div class="form-group"><label>Otro email del contrato (opcional)</label><input type="email" id="ce-otro" placeholder="otro@email.com"><div style="font-size:var(--text-xs);color:var(--gray-500);margin-top:4px">Solo se enviara si pertenece al contrato o a Grupo Nebak.</div></div>
        ${avisoCorreo}
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="button" class="btn btn-outline-green" data-action="_mailtoContrato" data-arg0="${adopcionId}">${Icons.mail} Abrir en mi correo</button><button type="submit" class="btn btn-primary">${Icons.mail} Enviar</button></div>
      </form>`);
  },

  _emailsSeleccionados() {
    const out = [];
    document.querySelectorAll('#form-body input[type="checkbox"][id^="ce-to-"]').forEach(el => {
      if (el.checked && el.value) out.push(el.value);
    });
    const otro = document.getElementById('ce-otro');
    if (otro && otro.value.trim()) out.push(otro.value.trim());
    return out;
  },

  _mailtoContrato(adopcionId, to) {
    const p = this._byId(this.adopciones, adopcionId);
    const c = this._contratoDeAdopcion(adopcionId);
    let dest = (to || []).slice();
    if (!dest.length) dest = this._emailsSeleccionados();
    if (!dest.length) dest = this._contratoEmails(p).map(x => x.email);
    window.location.href = this._mailtoHref(c || {}, dest, p || {});
  },

  async enviarContratoEmail(e, adopcionId) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const p = this._byId(this.adopciones, adopcionId);
    const c = this._contratoDeAdopcion(adopcionId);
    const to = this._emailsSeleccionados();
    if (!c || !to.length) {
      this.showSnackbar('Selecciona al menos un destinatario', 'warning');
      finGuardar();
      return;
    }
    try {
      const sinPermiso = await this._permisoCorreoError();
      if (sinPermiso) throw sinPermiso;
      const modelo = await this._modeloContratoPayload(c);
      const payload = { contrato_id: c.id, adopcion_id: adopcionId, to };
      if (modelo) payload.contrato_modelo = modelo;
      const r = await API.sendContratoEmail(payload);
      const pruebas = r && r.data && r.data.modo_pruebas ? (r.data.enviado_a || []).join(', ') : '';
      const conPdf = !!(r && r.data && r.data.pdf_adjunto);
      const sinPdf = r && r.data && !r.data.pdf_adjunto ? (r.data.pdf_error || 'no se pudo generar el PDF') : '';
      this._regLog('contrato', 'Contrato enviado por email (' + to.join(', ') + ')' + (pruebas ? ' [modo pruebas → ' + pruebas + ']' : '') + (conPdf ? ' [PDF adjunto]' : ''), 'contrato', c.id);
      finGuardar();
      this.closeFormModal();
      if (sinPdf) this.showSnackbar('Contrato enviado, pero sin PDF: ' + sinPdf, 'warning');
      else if (pruebas) this.showSnackbar('Correo de PRUEBA enviado a ' + pruebas + ' (PDF adjunto)', 'warning');
      else this.showSnackbar('Contrato enviado por email (PDF adjunto)', 'success');
    } catch (err) {
      finGuardar();
      if (this._debeOfrecerMailto(err)) {
        this.closeFormModal();
        this._mailtoContrato(adopcionId, to);
        this.showSnackbar('No se pudo enviar desde el servidor. Se ha abierto tu cliente de correo.', 'warning');
      } else {
        this._snackErr(err, 'No se pudo enviar el contrato: ' + this._errMsg(err));
      }
    }
  },

  async anularContrato(adopcionId) {
    const busyKey = 'anular-contrato:' + adopcionId;
    if (!this._busyStart(busyKey)) return;
    try {
      if (!(await this._confirm('Anular la firma del contrato?'))) return;
      await this._ensureListas(['contratos']);
      const c = (this.contratos || []).find(x => x.adopcion_id === adopcionId);
      if (!c) { this.showSnackbar('No hay contrato que anular', 'warning'); return; }
      this.contratos = this.contratos.filter(x => x.id !== c.id);
      this.saveLocal();
      if (c) { try { await API.deleteContrato(c.id); } catch (err) { /* local only */ } }
      const p = this._byId(this.adopciones, adopcionId);
      if (p) {
        p.estado = 'Fase: Contrato';
        p.estado_firma = '';
        try { await API.updateAdopcion(adopcionId, { estado: 'Fase: Contrato', estado_firma: '' }); } catch (err) { /* local only */ }
      }
      const a = p && p.animal_id ? this._byId(this.animales, p.animal_id) : null;
      if (a && a.estado === 'adoptado') {
        a.estado = 'en_adopcion';
        await this._updateLocalYApi('animales', a);
      }
      this._regLog('contrato', 'Firma anulada para ' + (p ? p.animal : ''), 'contrato', c.id);
      this.viewAdopcion(adopcionId);
      this.showSnackbar('Firma anulada', 'success');
    } finally {
      this._busyEnd(busyKey);
    }
  },

  // ==================== SOCIOS ====================
  // Entidad separada de Voluntarios. Flujo: SOLICITUD -> ACTIVO (o RECHAZADO/BAJA).
  // Sin curso ni compromiso. De momento las solicitudes se crean a mano;
  // cuando exista formulario de socios, se conectará aquí.

  _inicialesNombre(nombre) {
    const t = String(nombre || '').trim();
    return (t.charAt(0) || '?').toUpperCase();
  },

  _sociosGrupos() {
    return {
      solicitudes: { titulo: 'Solicitudes', sub: 'Solicitudes de socio pendientes de revisión. Apruébalas para darlas de alta.', estados: ['SOLICITUD'] },
      activos: { titulo: 'Activos', sub: 'Socios con alta activa. Aquí puedes dar altas manuales, editar o dar de baja.', estados: ['ACTIVO'] },
      historico: { titulo: 'Histórico', sub: 'Solicitudes rechazadas y bajas; se conservan como historial.', estados: ['RECHAZADO', 'BAJA'] }
    };
  },

  _socioEstado(s) {
    const e = String(s?.estado || '').toUpperCase().trim();
    if (['SOLICITUD','ACTIVO','RECHAZADO','BAJA'].includes(e)) return e;
    return s?.activo === false || String(s?.activo).toLowerCase() === 'false' ? 'BAJA' : 'ACTIVO';
  },

  _socioEstadoInfo(estado) {
    const e = String(estado || '').toUpperCase();
    const mapa = {
      SOLICITUD: { label: 'Solicitud', cls: 'pendiente', desc: 'Solicitud recibida. Revísala y apruébala para darla de alta.' },
      ACTIVO: { label: 'Activo', cls: 'aprobada', desc: 'Socio dado de alta.' },
      RECHAZADO: { label: 'Rechazado', cls: 'descartada', desc: 'Solicitud rechazada. Se conserva como historial.' },
      BAJA: { label: 'Baja', cls: 'descartada', desc: 'Socio dado de baja. Se conserva como historial.' }
    };
    return mapa[e] || { label: e || 'Sin estado', cls: '', desc: '' };
  },

  _sociosPageId() { return this._sociosGrupo ? 'socios-' + this._sociosGrupo : 'socios'; },
  _sociosEl() { return document.getElementById('page-' + this._sociosPageId()) || document.getElementById('page-socios'); },

  async renderSocios(el, grupo) {
    if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina('socios')) {
      this._sinPermisoPage(el); this.injectIcons(); return;
    }
    await this._loadList('socios', () => API.getSocios());
    const grupos = this._sociosGrupos();
    const grupoPedido = grupo === undefined ? (this._sociosGrupo || '') : (grupo || '');
    const grupoDef = grupos[grupoPedido] || null;
    if (grupoPedido !== (this._sociosGrupo || '')) { this._currentSocioFilter = 'all'; this._currentSocioSearch = ''; }
    this._sociosGrupo = grupoPedido;
    const todos = Array.isArray(this.socios) ? this.socios : [];
    const estadoDe = s => this._socioEstado(s);
    const cuentaGlobal = e => todos.filter(s => estadoDe(s) === e).length;
    const solicitudes = cuentaGlobal('SOLICITUD');
    const activos = cuentaGlobal('ACTIVO');
    const historico = cuentaGlobal('RECHAZADO') + cuentaGlobal('BAJA');

    if (!grupoDef) {
      const ultimas = todos.filter(s => estadoDe(s) === 'SOLICITUD')
        .slice().sort((a,b)=>String(b.fecha_solicitud||b.fecha_registro||b.fecha_creacion||'').localeCompare(String(a.fecha_solicitud||a.fecha_registro||a.fecha_creacion||'')))
        .slice(0, 6);
      const rechazados = todos.filter(s => estadoDe(s) === 'RECHAZADO').length;
      const bajas = todos.filter(s => estadoDe(s) === 'BAJA').length;
      const recientes = todos.slice().sort((a,b)=>String(b.fecha_alta||b.fecha_solicitud||b.fecha_registro||b.fecha_creacion||'').localeCompare(String(a.fecha_alta||a.fecha_solicitud||a.fecha_registro||a.fecha_creacion||''))).slice(0, 5);
      const distBars = this._summaryBarRows([
        { label: 'Solicitudes', n: solicitudes, color: '#f59e0b' },
        { label: 'Activos', n: activos, color: '#16a34a' },
        { label: 'Rechazados', n: rechazados, color: '#ef4444' },
        { label: 'Bajas', n: bajas, color: '#6b7280' }
      ]);
      const quick = [
        { href:'#socios-solicitudes', icon: Icons.fileText, label:'Solicitudes', desc:'Revisar y aprobar solicitudes', n: solicitudes, tone: solicitudes ? 'warn' : '' },
        { href:'#socios-activos', icon: Icons.checkCircle, label:'Activos', desc:'Altas manuales y gestión de socios', n: activos, tone: 'ok' },
        { href:'#socios-historico', icon: Icons.clock, label:'Histórico', desc:'Rechazados y bajas', n: historico, tone: '' }
      ];
      el.innerHTML = `
        <div class="page-list-container">
          ${this._screenHead({
            eyebrow: 'Personas',
            title: 'Socios',
            sub: 'Gestiona solicitudes, altas, bajas e información de socios desde un único flujo.',
            pills: [this._screenPill(solicitudes, solicitudes === 1 ? 'solicitud' : 'solicitudes', solicitudes ? 'warn' : 'live'), this._screenPill(activos, activos === 1 ? 'activo' : 'activos', activos ? 'live' : ''), this._screenPill(historico, 'histórico')]
          })}
          <div class="stats-grid screen-stats" style="margin-bottom:20px">
            <a class="stat-card screen-stat screen-stat--amber" href="#socios-solicitudes" style="text-decoration:none;color:inherit">
              <div class="stat-card-icon orange">${Icons.fileText}</div>
              <div class="stat-card-info"><div class="stat-card-label">Solicitudes</div><div class="stat-card-value">${solicitudes}</div><div class="stat-card-change">Pendientes de revisión</div></div>
            </a>
            <a class="stat-card screen-stat screen-stat--blue" href="#socios-activos" style="text-decoration:none;color:inherit">
              <div class="stat-card-icon blue">${Icons.checkCircle}</div>
              <div class="stat-card-info"><div class="stat-card-label">Activos</div><div class="stat-card-value">${activos}</div><div class="stat-card-change">Socios dados de alta</div></div>
            </a>
            <a class="stat-card screen-stat screen-stat--gray" href="#socios-historico" style="text-decoration:none;color:inherit">
              <div class="stat-card-icon">${Icons.clock}</div>
              <div class="stat-card-info"><div class="stat-card-label">Histórico</div><div class="stat-card-value">${historico}</div><div class="stat-card-change">${rechazados} ${rechazados === 1 ? 'rechazado' : 'rechazados'} · ${bajas} ${bajas === 1 ? 'baja' : 'bajas'}</div></div>
            </a>
          </div>

          <div class="personas-hub">
            <div class="card">
              <div class="card-header"><h3 style="margin:0">Distribución</h3></div>
              <div class="card-body" style="padding:16px">${distBars}</div>
            </div>
            <div class="card">
              <div class="card-header"><h3 style="margin:0">Accesos directos</h3></div>
              <div class="card-body" style="padding:16px">
                <div class="personas-quick">
                  ${quick.map(q => `
                    <a href="${q.href}" class="personas-quick-link">
                      <span class="personas-quick-icon" aria-hidden="true">${q.icon}</span>
                      <span class="personas-quick-text">
                        <span class="personas-quick-title">${this._esc(q.label)} ${q.n ? `<span class="estado-badge ${q.tone==='warn'?'pendiente':'en_proceso'}" style="font-size:.72rem">${q.n}</span>` : ''}</span>
                        <span class="personas-quick-desc">${this._esc(q.desc)}</span>
                      </span>
                      <span class="personas-quick-arrow" aria-hidden="true">${Icons.chevronRight}</span>
                    </a>`).join('')}
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
              <div><h3 style="margin:0">Solicitudes recientes</h3><div style="font-size:.82rem;color:var(--gray-500);margin-top:2px">Últimas solicitudes pendientes de revisión</div></div>
              <a href="#socios-solicitudes" class="btn btn-outline-green btn-sm">Ver todas</a>
            </div>
                          <div class="card-body-flush">
              ${ultimas.length ? `<table class="data-table personas-table"><thead><tr><th scope="col">Solicitante</th><th scope="col">Fecha</th><th scope="col">Estado</th></tr></thead><tbody>${ultimas.map(s => {
                const info = this._socioEstadoInfo(estadoDe(s));
                const fecha = this._fmtFecha(s.fecha_solicitud || s.fecha_registro || s.fecha_creacion || '');
                return `<tr role="button" tabindex="0" data-action="viewSocio" data-arg0="${this._esc(s.id)}" style="cursor:pointer"><td class="personas-name-cell" data-label="Solicitante"><div class="personas-name-cell-inner"><span class="personas-avatar personas-avatar--sm" aria-hidden="true">${this._esc(this._inicialesNombre(s.nombre))}</span><span style="min-width:0"><span class="personas-name-main">${this._esc(s.nombre || '—')}</span><span class="personas-name-sub">${this._esc(s.email || 'Sin email')}</span></span></div></td><td data-label="Fecha">${this._esc(fecha || '—')}</td><td data-label="Estado"><span class="estado-badge voluntario-estado ${info.cls}">${this._esc(info.label)}</span></td></tr>`;
              }).join('')}</tbody></table>` : `<div class="personas-empty personas-empty--compact"><span class="personas-empty-icon" aria-hidden="true">${Icons.fileText}</span><h3>Sin solicitudes pendientes</h3><p>Cuando alguien solicite el alta, aparecerá aquí para revisarla.</p><a class="btn btn-outline-green btn-sm" href="#socios-activos">Ver socios activos</a></div>`}
            </div>
          </div>
        </div>
        <div class="page-detail-container"></div>`;
      this.injectIcons();
      return;
    }

    const base = todos.filter(s => grupoDef.estados.includes(estadoDe(s)));
    const cuenta = e => base.filter(s => estadoDe(s) === e).length;
    const definiciones = [['SOLICITUD','Solicitudes'],['ACTIVO','Activos'],['RECHAZADO','Rechazados'],['BAJA','Bajas']];
    const visiblesEstados = definiciones.filter(([v]) => grupoDef.estados.includes(v));
    const etiquetas = [['all','Todos',base.length]].concat(visiblesEstados.map(([v,t]) => [v,t,cuenta(v)]));
    const pedido = this._currentSocioFilter || 'all';
    const f = etiquetas.some(([v]) => v === pedido) ? pedido : 'all';
    this._currentSocioFilter = f;
    let visibles = f === 'all' ? base : base.filter(s => estadoDe(s) === f);
    const q = String(this._currentSocioSearch || '').toLowerCase().trim();
    if (q) visibles = visibles.filter(s => [s.nombre,s.email,s.telefono,s.dni,s.notas,s.anotacion].join(' ').toLowerCase().includes(q));
    visibles = visibles.slice().sort((a,b)=>String(b.fecha_solicitud||b.fecha_registro||b.fecha_creacion||'').localeCompare(String(a.fecha_solicitud||a.fecha_registro||a.fecha_creacion||'')));
    const puedeEditar = typeof this.puedeEditar !== 'function' || this.puedeEditar('socios');
    const nuevaLbl = grupoPedido === 'solicitudes' ? 'Nueva solicitud' : 'Nuevo socio';
    const sinResultados = base.length > 0 && visibles.length === 0;
    const filas = visibles.map(s => {
      const est = estadoDe(s);
      const info = this._socioEstadoInfo(est);
      const fecha = this._fmtFecha(s.fecha_solicitud || s.fecha_registro || s.fecha_alta || s.fecha_creacion || '');
      return `<tr role="button" tabindex="0" data-action="viewSocio" data-arg0="${this._esc(s.id)}" style="cursor:pointer">
        <td class="personas-name-cell" data-label="Nombre"><div class="personas-name-cell-inner"><span class="personas-avatar" aria-hidden="true">${this._esc(this._inicialesNombre(s.nombre))}</span><span style="min-width:0"><span class="personas-name-main">${this._esc(s.nombre || '—')}</span><span class="personas-name-sub">${this._esc(s.email || 'Sin email')}</span></span></div></td>
        <td data-label="Teléfono">${this._esc(s.telefono || '—')}</td>
        <td data-label="Estado"><span class="estado-badge voluntario-estado ${info.cls}">${this._esc(info.label)}</span></td>
        <td data-label="Fecha">${this._esc(fecha || '—')}</td>
      </tr>`;
    }).join('');
    el.innerHTML = `
      <div class="page-list-container">
        ${this._screenHead({
          eyebrow: 'Socios',
          title: grupoDef.titulo,
          sub: grupoDef.sub,
          pills: [this._screenPill(base.length, base.length === 1 ? 'registro' : 'registros')]
        })}
        <div class="list-header screen-list-head">
          <span class="response-count" aria-live="polite" aria-atomic="true">${visibles.length} ${visibles.length === 1 ? 'registro' : 'registros'}</span>
          ${puedeEditar ? `<button type="button" class="btn btn-primary btn-sm" data-action="showSocioForm" data-arg0="" data-arg1="${this._esc(grupoPedido)}">${Icons.plus} ${nuevaLbl}</button>` : ''}
        </div>
        <div class="filters-bar screen-toolbar">
          <div class="search-box"><span class="search-icon" aria-hidden="true"></span><input type="search" aria-label="Buscar por nombre, email o DNI" placeholder="Buscar por nombre, email o DNI..." value="${this._esc(this._currentSocioSearch || '')}" data-input="onSociosSearchInput" enterkeyhint="search" autocomplete="off" spellcheck="false"></div>
          <div class="filter-row"><select aria-label="Filtrar por estado" data-change="onSocioEstadoFilterChange" data-cpass="el">
            ${etiquetas.map(([v,t,n]) => `<option value="${v}" ${f===v?'selected':''}>${this._esc(t)} (${n})</option>`).join('')}
          </select></div>
        </div>
        <div id="socios-form-container"></div>
        <div class="card"><div class="card-body-flush"><table class="data-table personas-table">
          <thead><tr><th scope="col">Socio</th><th scope="col">Teléfono</th><th scope="col">Estado</th><th scope="col">Fecha</th></tr></thead>
          <tbody>${filas}${!base.length ? `<tr><td colspan="4"><div class="personas-empty"><span class="personas-empty-icon" aria-hidden="true">${Icons.users}</span><h3>Sin socios en esta sección</h3><p>Todavía no hay registros que mostrar aquí.</p>${puedeEditar ? `<button type="button" class="btn btn-primary btn-sm" data-action="showSocioForm" data-arg0="" data-arg1="${this._esc(grupoPedido)}">${Icons.plus} ${nuevaLbl}</button>` : ''}</div></td></tr>` : ''}
            <tr data-role="socios-no-results" style="display:${sinResultados ? '' : 'none'}"><td colspan="4"><div class="personas-empty personas-empty--compact" role="status"><span class="personas-empty-icon" aria-hidden="true">${Icons.search}</span><h3>Sin resultados</h3><p>Prueba con otro nombre, email o DNI, o limpia los filtros.</p><button type="button" class="btn btn-outline-green btn-sm" data-action="resetSociosFiltros">Limpiar filtros</button></div></td></tr>
          </tbody>
        </table></div></div>
      </div>
      <div class="page-detail-container"></div>`;
    this.injectIcons();
  },

  onSociosSearchInput(input) { this._debounceFilter(input, () => { this._currentSocioSearch = String(input && input.value || ''); this.filterSocios(input); }); },
  onSocioEstadoFilterChange(el) { this._currentSocioFilter = (el && el.value) || 'all'; this.renderSocios(this._sociosEl(), undefined); },
  resetSociosFiltros() {
    this._currentSocioFilter = 'all';
    this._currentSocioSearch = '';
    this.renderSocios(this._sociosEl(), undefined);
  },
  filterSocios(input) {
    const q = String(input?.value || '').toLowerCase().trim();
    this._currentSocioSearch = q;
    const cont = this._sociosEl()?.querySelector('.page-list-container');
    if (!cont) return;
    let visibles = 0;
    const filas = cont.querySelectorAll('.data-table tbody tr[data-action="viewSocio"]');
    filas.forEach(tr => { const ok = !q || (tr.textContent || '').toLowerCase().includes(q); tr.style.display = ok ? '' : 'none'; if (ok) visibles++; });
    const vacio = cont.querySelector('[data-role="socios-no-results"]');
    if (vacio) vacio.style.display = (q && visibles === 0 && filas.length) ? '' : 'none';
    const count = cont.querySelector('.response-count');
    if (count) count.textContent = visibles + (visibles === 1 ? ' registro' : ' registros');
  },

  showSocioForm(data, grupo) {
    const isEdit = !!(data && data.id);
    const g = grupo || this._sociosGrupo || 'activos';
    const estadoActual = isEdit ? this._socioEstado(data) : (g === 'solicitudes' ? 'SOLICITUD' : 'ACTIVO');
    const fotoPreview = data?.foto ? `<img src="${this._esc(data.foto)}" style="width:80px;height:80px;border-radius:50%;object-fit:cover;border:2px solid var(--primary);margin-bottom:8px;display:block">` : '';
    this._renderForm(this._sociosPageId(), `<div class="form-card" style="margin-bottom:16px"><h3>${isEdit ? 'Editar socio' : (estadoActual === 'SOLICITUD' ? 'Nueva solicitud de socio' : 'Nuevo socio')}</h3><form data-submit="saveSocio" data-sarg0="${isEdit?'true':'false'}" data-sarg1="${data?.id||''}" data-sarg2="${this._esc(g)}">
      <div class="personas-form-section"><div class="personas-form-section-title">Datos personales</div>
        <div class="form-group"><label for="so-foto">Foto</label>${fotoPreview}<input type="file" id="so-foto" accept="image/*" data-change="_previewFoto" data-cpass="el" data-carg0="so-foto-preview"><p class="personas-form-hint">Opcional. Se recorta a un tamaño cuadrado para el carnet.</p><div id="so-foto-preview"></div></div>
        <div class="form-row"><div class="form-group"><label for="so-nombre">Nombre *</label><input type="text" id="so-nombre" value="${this._esc(data?.nombre||'')}" autocomplete="name" required></div><div class="form-group"><label for="so-email">Email</label><input type="email" id="so-email" value="${this._esc(data?.email||'')}" autocomplete="email" inputmode="email"></div></div>
        <div class="form-row"><div class="form-group"><label for="so-telefono">Teléfono</label><input type="text" id="so-telefono" value="${this._esc(data?.telefono||'')}" autocomplete="tel" inputmode="tel"></div><div class="form-group"><label for="so-dni">DNI/NIE</label><input type="text" id="so-dni" value="${this._esc(data?.dni||data?.dni_nie||'')}" autocomplete="off" autocapitalize="characters" spellcheck="false"></div></div>
      </div>
      <div class="personas-form-section"><div class="personas-form-section-title">Membresía</div>
        <div class="form-row"><div class="form-group"><label for="so-cuota">Cuota (€/año)</label><input type="text" id="so-cuota" value="${this._esc(data?.cuota||'')}" placeholder="Ej: 30" inputmode="decimal"></div><div class="form-group"><label for="so-ultimo-pago">Último pago</label><input type="date" id="so-ultimo-pago" value="${this._esc(data?.ultimo_pago||'')}"></div></div>
        <p class="personas-form-hint">${estadoActual === 'SOLICITUD' ? 'Se guardará como solicitud pendiente de revisión.' : (estadoActual === 'ACTIVO' ? 'Se guardará como socio activo.' : 'El estado se conserva al editar la ficha.')}</p>
      </div>
      <div class="personas-form-section"><div class="personas-form-section-title">Notas</div>
        <div class="form-group"><label for="so-notas">Notas</label><textarea id="so-notas" rows="3" placeholder="Notas sobre el socio">${this._esc(data?.notas||data?.anotacion||'')}</textarea></div>
      </div>
      <input type="hidden" id="so-estado" value="${this._esc(estadoActual)}">
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="cancelForm" data-arg0="${this._sociosPageId()}">Cancelar</button><button type="submit" class="btn btn-primary">Guardar</button></div>
    </form></div>`);
  },

  showSocioFormById(id) { if (!id) { this.showSocioForm(null); return; } const data = this._byId(this.socios, id); if (!data) { this.showSnackbar('Socio no encontrado (id ' + id + '). Recarga la lista.', 'warning'); return; } this.showSocioForm(data); },

  async saveSocio(e, isEdit, id, grupo) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const estado = String(document.getElementById('so-estado')?.value || 'ACTIVO').toUpperCase();
    const data = {
      nombre: (document.getElementById('so-nombre')?.value || '').trim(),
      email: (document.getElementById('so-email')?.value || '').trim(),
      telefono: (document.getElementById('so-telefono')?.value || '').trim(),
      dni: (document.getElementById('so-dni')?.value || '').trim(),
      cuota: (document.getElementById('so-cuota')?.value || '').trim(),
      ultimo_pago: document.getElementById('so-ultimo-pago')?.value || '',
      notas: (document.getElementById('so-notas')?.value || '').trim(),
      estado
    };
    if (!data.nombre) { this.showSnackbar('El nombre es obligatorio', 'warning'); finGuardar(); return; }
    const fotoInput = document.getElementById('so-foto');
    if (fotoInput && fotoInput.files[0]) {
      const raw = await new Promise((resolve) => { const reader = new FileReader(); reader.onload = (ev) => resolve(ev.target.result); reader.onerror = () => resolve(null); reader.readAsDataURL(fotoInput.files[0]); });
      data.foto = await this._downscaleImage(raw, 128, 128);
    } else if (isEdit) { const existing = this._byId(this.socios, id); data.foto = existing?.foto || null; }
    const hoy = new Date().toISOString().slice(0,10);
    if (!isEdit) {
      data.carnet_id = CarnetGenerator.generateCarnetId('Socio');
      data.fecha_registro = hoy; data.activo = estado === 'ACTIVO'; data.horas_mes = 0; data.ultima_actividad = hoy;
      if (estado === 'SOLICITUD') data.fecha_solicitud = hoy;
      if (estado === 'ACTIVO') data.fecha_alta = hoy;
    } else {
      const existing = this._byId(this.socios, id) || {};
      data.carnet_id = existing.carnet_id || CarnetGenerator.generateCarnetId('Socio');
      data.fecha_registro = existing.fecha_registro || hoy;
      data.activo = estado === 'ACTIVO';
      data.fecha_solicitud = existing.fecha_solicitud || (estado === 'SOLICITUD' ? hoy : '');
      data.fecha_alta = estado === 'ACTIVO' ? (existing.fecha_alta || hoy) : (existing.fecha_alta || '');
      data.fecha_baja = (estado === 'BAJA' || estado === 'RECHAZADO') ? (existing.fecha_baja || hoy) : (estado === 'ACTIVO' ? '' : (existing.fecha_baja || ''));
      data.horas_mes = existing.horas_mes || 0;
      data.ultima_actividad = existing.ultima_actividad || hoy;
    }
    data.tipo = '';
    try {
      if (isEdit) { await API.updateSocio(id, data); const item = this._byId(this.socios, id); if (item) Object.assign(item, data); }
      else { const res = await API.createSocio(data); if (res?.data) this.socios.push(res.data); }
    } catch (err) { this._snackErr(err, 'No se pudo guardar: ' + this._errMsg(err)); finGuardar(); return; }
    finGuardar();
    this.cancelForm(this._sociosPageId());
    if (isEdit) this.viewSocio(id); else this.renderSocios(this._sociosEl(), grupo || this._sociosGrupo || null);
    this.showSnackbar(isEdit ? 'Socio actualizado' : 'Socio creado', 'success');
  },

  async viewSocio(id, opts) {
    const s = this._byId(this.socios, id);
    if (!s) { this.showSnackbar('Socio no encontrado (id ' + id + '). Recarga la lista.', 'warning'); return; }
    const detailKey = 'socio:' + id;
    const faltan = ['apadrinamientos', 'animales'].filter(k => !this._loaded[k]);
    if (faltan.length && !(opts && opts.ready)) {
      this._ensureListas(faltan).then(() => { if (this._detailVigente('socios', detailKey)) this.viewSocio(id, { ready: true }); }).catch(() => {});
    }
    const est = this._socioEstado(s);
    const info = this._socioEstadoInfo(est);
    const fotoHero = s.foto
      ? `<img src="${this._esc(s.foto)}" alt="${this._esc(s.nombre)}" class="personas-avatar personas-avatar--lg" style="object-fit:cover;display:block;border:1px solid var(--gray-200)" loading="lazy" decoding="async">`
      : `<div class="personas-avatar personas-avatar--lg" aria-hidden="true">${this._esc(this._inicialesNombre(s.nombre))}</div>`;
    const cuotaEstado = typeof this._cuotaEstado === 'function' ? this._cuotaEstado(s) : null;
    const puedeEditar = typeof this.puedeEditar !== 'function' || this.puedeEditar('socios');
    const acciones = [];
    if (puedeEditar && est === 'SOLICITUD') acciones.push(`<button type="button" class="btn btn-primary btn-sm" data-action="aprobarSocio" data-arg0="${s.id}">${Icons.checkCircle} Aprobar</button>`);
    if (puedeEditar && est === 'SOLICITUD') acciones.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="rechazarSocio" data-arg0="${s.id}">Rechazar</button>`);
    if (puedeEditar && est === 'ACTIVO') acciones.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="bajaSocio" data-arg0="${s.id}">${Icons.ban} Dar de baja</button>`);
    if (puedeEditar && (est === 'BAJA' || est === 'RECHAZADO')) acciones.push(`<button type="button" class="btn btn-primary btn-sm" data-action="reactivarSocio" data-arg0="${s.id}">Reactivar</button>`);
    if (puedeEditar) acciones.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="showSocioFormById" data-arg0="${s.id}">${Icons.pencil} Editar</button>`);
    this._showDetail(this._sociosPageId(), s.nombre || 'Socio', `
      <div class="detail-actions-wrap personas-detail-actions">
        ${acciones.join('')}
        <details class="action-menu"><summary class="btn btn-outline-green btn-sm" aria-label="Más acciones" title="Más acciones"><span aria-hidden="true">⋮</span><span class="personas-more-label">Más</span></summary><div class="action-menu-list">
          <button type="button" class="btn btn-sm" style="background:var(--gray-900);color:var(--white)" data-action="showCarnet" data-arg0="${s.id}">${Icons.download} Ver Carnet</button>
          ${this._rolActual() === "admin" ? `<button type="button" class="btn btn-danger btn-sm" data-action="deleteSocio" data-arg0="${s.id}">${Icons.trash} Eliminar</button>` : ''}
        </div></details>
      </div>
      <div class="personas-hero">
        ${fotoHero}
        <div class="personas-hero-info" style="flex:1;min-width:180px">
          <div style="font-size:1.15rem;font-weight:800;color:var(--gray-900)">${this._esc(s.nombre)}</div>
          <div class="animal-card-pills" style="margin:4px 0">
            <span class="estado-badge voluntario-estado ${info.cls}">${this._esc(info.label)}</span>
            ${cuotaEstado ? `<span class="estado-badge ${cuotaEstado.cls}">${cuotaEstado.label}</span>` : ''}
          </div>
          <div class="personas-contacto" style="font-size:.82rem;color:var(--gray-500)">${this._esc(s.email||'')}${s.telefono?`<span class="personas-contacto-tel">${this._esc(s.telefono)}</span>`:''}</div>
        </div>
      </div>
      <div class="detail-section detail-section--fields"><div class="detail-section-title">Contacto</div>
        <div class="detail-field"><div class="detail-question">Nombre</div><div class="detail-answer">${this._esc(s.nombre||'—')}</div></div>
        <div class="detail-field"><div class="detail-question">Email</div><div class="detail-answer">${this._esc(s.email||'—')}</div></div>
        <div class="detail-field"><div class="detail-question">Teléfono</div><div class="detail-answer">${this._esc(s.telefono||'—')}</div></div>
        <div class="detail-field"><div class="detail-question">DNI/NIE</div><div class="detail-answer">${this._esc(s.dni||s.dni_nie||'—')}</div></div>
      </div>
      <div class="detail-section detail-section--fields"><div class="detail-section-title">Membresía</div>
        <div class="detail-field"><div class="detail-question">Estado</div><div class="detail-answer"><span class="estado-badge voluntario-estado ${info.cls}">${this._esc(info.label)}</span></div></div>
        <div class="detail-field"><div class="detail-question">Cuota</div><div class="detail-answer">${this._esc(s.cuota||'—')}${s.cuota ? ' €/año' : ''}</div></div>
        <div class="detail-field"><div class="detail-question">Último pago</div><div class="detail-answer">${s.ultimo_pago ? this._fmtFecha(s.ultimo_pago) : '—'}</div></div>
        <div class="detail-field"><div class="detail-question">ID Carnet</div><div class="detail-answer" style="font-family:monospace;font-size:13px">${this._esc(s.carnet_id||'Sin generar')}</div></div>
      </div>
      <div class="detail-section detail-section--fields"><div class="detail-section-title">Fechas</div>
        <div class="detail-field"><div class="detail-question">Fecha registro</div><div class="detail-answer">${s.fecha_registro ? this._fmtFecha(s.fecha_registro) : '—'}</div></div>
        <div class="detail-field"><div class="detail-question">Fecha solicitud</div><div class="detail-answer">${s.fecha_solicitud ? this._fmtFecha(s.fecha_solicitud) : '—'}</div></div>
        <div class="detail-field"><div class="detail-question">Fecha alta</div><div class="detail-answer">${s.fecha_alta ? this._fmtFecha(s.fecha_alta) : '—'}</div></div>
        <div class="detail-field"><div class="detail-question">Fecha baja</div><div class="detail-answer">${s.fecha_baja ? this._fmtFecha(s.fecha_baja) : '—'}</div></div>
      </div>
      <div class="detail-section"><div class="detail-section-title">Notas</div>
        <div class="detail-field"><div class="detail-answer">${(s.notas || s.anotacion) ? this._esc(s.notas || s.anotacion).replace(/\n/g,'<br>') : '—'}</div></div>
      </div>
      ${typeof this._apadrinaFicha === 'function' ? this._apadrinaFicha(s.id) : ''}`, detailKey);
  },

  async _setSocioEstado(id, estado, extra) {
    const s = this._byId(this.socios, id);
    if (!s) return;
    const hoy = new Date().toISOString().slice(0,10);
    const data = Object.assign({ estado, activo: estado === 'ACTIVO' }, extra || {});
    if (estado === 'ACTIVO') data.fecha_alta = data.fecha_alta || s.fecha_alta || hoy;
    if (estado === 'BAJA') data.fecha_baja = data.fecha_baja || hoy;
    if (estado === 'RECHAZADO') data.fecha_baja = data.fecha_baja || s.fecha_baja || hoy;
    try { await API.updateSocio(id, data); } catch (err) { this._snackErr(err, 'No se pudo actualizar el estado'); return; }
    Object.assign(s, data);
    this.viewSocio(id);
  },

  async aprobarSocio(id) { await this._setSocioEstado(id, 'ACTIVO'); this.showSnackbar('Socio aprobado y dado de alta', 'success'); },
  async rechazarSocio(id) { if (!(await this._confirm('¿Rechazar esta solicitud de socio?'))) return; await this._setSocioEstado(id, 'RECHAZADO'); this.showSnackbar('Solicitud rechazada', 'success'); },
  async bajaSocio(id) { if (!(await this._confirm('¿Dar de baja a este socio?'))) return; await this._setSocioEstado(id, 'BAJA'); this.showSnackbar('Socio dado de baja', 'success'); },
  async reactivarSocio(id) { await this._setSocioEstado(id, 'ACTIVO'); this.showSnackbar('Socio reactivado', 'success'); },

  showCarnet(id) { const s = this._byId(this.socios, id); if (s) CarnetGenerator.showCarnetModal(s); },

  async deleteSocio(id) {
    const busyKey = 'del-socio:' + id;
    if (!this._busyStart(busyKey)) return;
    try {
      if (!(await this._confirm('¿Eliminar este socio permanentemente?'))) return;
      try { const res = await API.deleteSocio(id); this._assertDeleted(res, 'El socio'); }
      catch (err) { this._snackErr(err, 'No se pudo eliminar: ' + this._errMsg(err)); return; }
      this.socios = this.socios.filter(s => s.id !== id);
      this._hideDetail(this._sociosPageId());
      this.renderSocios(this._sociosEl(), undefined);
      this.showSnackbar('Socio eliminado', 'success');
    } finally { this._busyEnd(busyKey); }
  },

  // ==================== VOLUNTARIADO (onboarding legal) ====================
  // Flujo: SOLICITUD -> PENDIENTE_CURSO -> CURSO_PENDIENTE_VALIDACION
  // -> PENDIENTE_COMPROMISO -> COMPROMISO_PENDIENTE_VALIDACION -> ACTIVO
  // (o RECHAZADO / BAJA). Cada fase tiene su enlace y su documento firmado;
  // aquí se revisa, se valida y se genera el enlace de la siguiente fase.

  _voluntarioEstadoInfo(estado) {
    const e = String(estado || '').toUpperCase();
    const mapa = {
      SOLICITUD: { label: 'Solicitud', cls: 'pendiente', desc: 'Solicitud recibida. Revisa los datos y genera el enlace de curso.' },
      PENDIENTE_CURSO: { label: 'Pendiente de curso', cls: 'en_proceso', desc: 'Enlace de curso enviado. Falta que descargue, firme y suba el documento.' },
      CURSO_PENDIENTE_VALIDACION: { label: 'Curso por validar', cls: 'elegida', desc: 'Documento de curso subido. Revísalo y, si está bien, abre la fase de compromiso.' },
      PENDIENTE_COMPROMISO: { label: 'Pendiente de compromiso', cls: 'en_proceso', desc: 'Curso validado. Enlace de compromiso enviado; falta el documento firmado.' },
      COMPROMISO_PENDIENTE_VALIDACION: { label: 'Compromiso por validar', cls: 'elegida', desc: 'Documento de compromiso subido. Revísalo y valida el alta.' },
      ACTIVO: { label: 'Activo', cls: 'aprobada', desc: 'Alta completada. La persona ya forma parte del voluntariado.' },
      RECHAZADO: { label: 'Rechazado', cls: 'descartada', desc: 'Solicitud rechazada. Se conserva como historial.' },
      BAJA: { label: 'Baja', cls: 'descartada', desc: 'Voluntario dado de baja. Se conserva como historial.' }
    };
    return mapa[e] || { label: e || 'Sin estado', cls: '', desc: '' };
  },

  // Subitems del menú de Voluntariado: cada uno acota la misma lista a una
  // fase del alta. Las claves coinciden con `#voluntarios-<clave>`.
  _voluntariosGrupos() {
    return {
      solicitudes: {
        titulo: 'Solicitudes',
        sub: 'Solicitudes recibidas del cuestionario. Apruébalas para abrir el curso.',
        estados: ['SOLICITUD']
      },
      curso: {
        titulo: 'Curso',
        sub: 'Fase de curso: enlace enviado o documento pendiente de validar.',
        estados: ['PENDIENTE_CURSO', 'CURSO_PENDIENTE_VALIDACION']
      },
      compromiso: {
        titulo: 'Compromiso',
        sub: 'Fase de compromiso: enlace enviado o documento pendiente de validar.',
        estados: ['PENDIENTE_COMPROMISO', 'COMPROMISO_PENDIENTE_VALIDACION']
      },
      activos: {
        titulo: 'Activos',
        sub: 'Voluntariado con el alta completada y el compromiso validado.',
        estados: ['ACTIVO']
      },
      historico: {
        titulo: 'Histórico',
        sub: 'Solicitudes rechazadas y bajas; se conservan como historial.',
        estados: ['RECHAZADO', 'BAJA']
      }
    };
  },

  // Contenedor activo de Voluntariado: la vista completa del menú o la fase
  // abierta (`#page-voluntarios-<grupo>`). Las repintadas tras una acción y el
  // filtro deben escribir en el contenedor que se está viendo.
  _voluntariosPageId() {
    return this._voluntariosGrupo ? 'voluntarios-' + this._voluntariosGrupo : 'voluntarios';
  },

  _voluntariosEl() {
    return document.getElementById('page-' + this._voluntariosPageId()) || document.getElementById('page-voluntarios');
  },

  _voluntarioSeccion(v) {
    return [v && v.seccion_asignada, v && v.area_actividad].filter(Boolean).join(' · ') || '—';
  },

  // Una ficha creada por el trigger del Form 1 y la respuesta original
  // representan a la misma persona. Se comparan el id de respuesta y, como
  // respaldo, email + DNI; así la vista de Solicitudes no la pinta dos veces.
  _voluntarioCoincideRespuesta(v, r) {
    if (!v || !r) return false;
    const ids = String(v.form1_response_id || '').toLowerCase().trim();
    const rid = String(r.id || '').toLowerCase().trim();
    if (rid && ids && (ids.split(/\s+/).indexOf(rid) !== -1 || ids.indexOf('form1:' + rid) !== -1)) return true;
    const email = s => String(s || '').trim().toLowerCase();
    const dni = s => String(s || '').replace(/[^0-9a-z]/gi, '').toUpperCase();
    const ve = email(v.email), re = email(r.email);
    const vd = dni(v.dni_nie), rd = dni(r.dni);
    if (ve && re && ve === re) {
      if (vd && rd) return vd === rd;
      return !vd && !rd;
    }
    return false;
  },

  _voluntarioFasesHtml(estado) {
    const e = String(estado || '').toUpperCase();
    const paso = e === 'ACTIVO' ? 3 : (e === 'PENDIENTE_CURSO' || e === 'CURSO_PENDIENTE_VALIDACION' ? 1 : (e === 'PENDIENTE_COMPROMISO' || e === 'COMPROMISO_PENDIENTE_VALIDACION' ? 2 : 0));
    const cancelado = e === 'RECHAZADO' || e === 'BAJA';
    const pasos = ['Solicitud', 'Curso', 'Compromiso', 'Activo'];
    const claseWrap = 'voluntario-fases' + (cancelado ? ' voluntario-fases--cancelado' : '');
    return `<div class="${claseWrap}" aria-label="Fases del alta">${pasos.map((p, i) => {
      const claseFase = 'voluntario-fase' + (!cancelado && i < paso ? ' done' : '') + (!cancelado && i === paso ? ' active' : '');
      return `<div class="${claseFase}"><span>${i + 1}</span>${p}</div>`;
    }).join('')}</div>`;
  },

  _voluntarioPuedeSubirDocumento(estado, tipo) {
    const e = String(estado || '').toUpperCase();
    if (String(tipo || '').toLowerCase() === 'compromiso') {
      return e === 'PENDIENTE_COMPROMISO' || e === 'COMPROMISO_PENDIENTE_VALIDACION';
    }
    return e === 'PENDIENTE_CURSO' || e === 'CURSO_PENDIENTE_VALIDACION';
  },

  _voluntarioDocumentoResumen(v) {
    if (!v) return '—';
    if (v.compromiso_validado_at) return 'Compromiso validado';
    if (v.file_id_doc_compromiso) return 'Compromiso subido' + (v.compromiso_doc_subido_at ? ' · ' + this._fmtFecha(v.compromiso_doc_subido_at) : '');
    if (v.curso_validado_at) return 'Curso validado';
    if (v.file_id_doc_formacion) return 'Curso subido' + (v.curso_doc_subido_at ? ' · ' + this._fmtFecha(v.curso_doc_subido_at) : '');
    return '—';
  },

  // Fase cuyo enlace sigue vivo. Sirve tanto para las acciones del listado
  // como para la ficha; no incluye ACTIVO ni los estados sin enlace.
  _voluntarioFaseEnlace(v) {
    const e = String(v && v.estado || '').toUpperCase();
    if (e === 'PENDIENTE_CURSO' || e === 'CURSO_PENDIENTE_VALIDACION') return 'curso';
    if (e === 'PENDIENTE_COMPROMISO' || e === 'COMPROMISO_PENDIENTE_VALIDACION') return 'compromiso';
    return '';
  },

  // Una solicitud sigue abierta mientras no se haya aprobado, descartado ni
  // finalizado. Es la única que debe aparecer en Voluntariado · Solicitudes.
  _voluntarioSolicitudAbierta(estado) {
    const e = String(estado || 'pendiente').toLowerCase();
    return e === 'pendiente' || e === 'en_proceso';
  },

  _voluntarioEnlaceAccionesHtml(v) {
    const fase = this._voluntarioFaseEnlace(v);
    if (!fase || !v || !v.id) return '';
    const etiqueta = fase === 'compromiso' ? 'compromiso' : 'curso';
    const id = this._esc(v.id);
    return `<span class="personas-link-actions">` +
      `<button type="button" class="btn btn-outline-green btn-sm" data-action="reenviarEmailVoluntario" data-arg0="${id}" data-arg1="${fase}" title="Reenviar por email el enlace de ${etiqueta}">${Icons.mail} Reenviar email</button>` +
      `<button type="button" class="btn btn-outline-green btn-sm" data-action="copiarEnlaceVoluntario" data-arg0="${id}" data-arg1="${fase}" title="Copiar el enlace de ${etiqueta} para enviarlo a mano">${Icons.clipboard} Copiar enlace</button>` +
      `</span>`;
  },

  _voluntarioEnvioEstadoHtml(d) {
    if (!d || d.email_enviado === undefined) return '';
    if (d.email_enviado) {
      return `<p style="margin:0 0 10px;padding:9px 12px;border-radius:8px;background:var(--green-50,#ecfdf5);color:var(--green-800,#166534);font-size:.84rem">Email enviado${d.email_to ? ' a <b>' + this._esc(d.email_to) + '</b>' : ''}.</p>`;
    }
    return `<p style="margin:0 0 10px;padding:9px 12px;border-radius:8px;background:var(--amber-50,#fffbeb);color:var(--amber-800,#92400e);font-size:.84rem">No se pudo enviar el email${d.email_error ? ': ' + this._esc(d.email_error) : ''}. Copia el enlace para enviarlo a mano.</p>`;
  },

  _voluntarioResultadoEnvio(d, emailFallback) {
    const to = (d && d.email_to) || emailFallback || '';
    if (!d || d.email_enviado === undefined) {
      return { ok: null, texto: 'Enlace generado. Comprueba el envío del email antes de cerrar.' };
    }
    if (d.email_enviado) return { ok: true, texto: 'Email enviado' + (to ? ' a ' + to : '') + '.' };
    return { ok: false, texto: 'No se pudo enviar el email' + (d.email_error ? ': ' + d.email_error : '') + '. Copia el enlace para enviarlo a mano.' };
  },

  _voluntarioMensajeAlta(v, url, expira, fase) {
    const nombre = String((v && v.nombre) || '').trim().split(/\s+/)[0] || '';
    const saludo = nombre ? 'Hola ' + nombre + ':' : 'Hola:';
    const caduca = expira ? this._fmtFecha(expira) : '';
    const esCompromiso = String(fase || '').toLowerCase() === 'compromiso';
    return saludo + '\n\n' +
      (esCompromiso
        ? 'Ya has validado la inicialización del curso. Ahora toca la fase de compromiso de tu alta como voluntario/a en Grupo Nebak. Abre este enlace privado e introduce tu DNI/NIE para confirmar tu identidad:\n'
        : 'Ya puedes iniciar el curso de voluntariado de Grupo Nebak. Abre este enlace privado e introduce tu DNI/NIE para confirmar tu identidad:\n') +
      url + '\n\n' +
      (esCompromiso
        ? 'Descarga el documento de compromiso, fírmalo y súbelo en la misma página.\n\n'
        : 'Descarga el documento de inicialización del curso, fírmalo y súbelo en la misma página.\n\n') +
      (caduca ? 'El enlace caduca el ' + caduca + '.\n\n' : '') +
      'Si necesitas ayuda, responde a este mensaje.\n\nGracias por sumarte.';
  },

  async renderVoluntarios(el, grupo) {
    if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina('voluntarios')) {
      this._sinPermisoPage(el); this.injectIcons(); return;
    }
    // El menú lateral abre esta misma pantalla acotada a una fase. `null` es
    // la vista completa; `undefined` conserva la fase actual para las
    // repintadas después de guardar, validar, rechazar o dar de baja.
    const grupos = this._voluntariosGrupos();
    const grupoPedido = grupo === undefined ? (this._voluntariosGrupo || '') : (grupo || '');
    const grupoDef = grupos[grupoPedido] || null;
    if (grupoPedido !== (this._voluntariosGrupo || '')) {
      this._currentVoluntarioFilter = 'all';
      this._currentVoluntarioSearch = '';
    }
    this._voluntariosGrupo = grupoPedido;
    if (grupoPedido === 'solicitudes') return this._renderVoluntariosSolicitudes(el, grupoDef);
    await this._loadList('voluntarios', () => API.getVoluntarios());
    const todos = Array.isArray(this.voluntarios) ? this.voluntarios : [];
    const estadoDe = v => String(v.estado || '').toUpperCase();
    const base = grupoDef ? todos.filter(v => grupoDef.estados.indexOf(estadoDe(v)) !== -1) : todos;
    const cuentaGlobal = e => todos.filter(v => estadoDe(v) === e).length;
    const cuenta = e => base.filter(v => estadoDe(v) === e).length;
    const esperando = cuentaGlobal('PENDIENTE_CURSO') + cuentaGlobal('PENDIENTE_COMPROMISO');
    const porValidar = cuentaGlobal('CURSO_PENDIENTE_VALIDACION') + cuentaGlobal('COMPROMISO_PENDIENTE_VALIDACION');
    const activos = cuentaGlobal('ACTIVO');
    const pendientes = base.filter(v => ['PENDIENTE_CURSO', 'CURSO_PENDIENTE_VALIDACION', 'PENDIENTE_COMPROMISO', 'COMPROMISO_PENDIENTE_VALIDACION'].indexOf(estadoDe(v)) !== -1).length;
    const historicoN = cuentaGlobal('RECHAZADO') + cuentaGlobal('BAJA');
    if (!grupoDef) {
      let form1 = [];
      try {
        await Promise.all([this._loadResponses('voluntariado-solicitud'), this.loadEstados()]);
        form1 = (this.responses['voluntariado-solicitud'] || [])
          .filter(r => !this.checkBlacklist(r.nombre, r.email))
          .filter(r => (this.getEstado(r.id, 'voluntariado-solicitud') || 'pendiente') !== 'descartada');
      } catch (_) {}
      const estF1 = r => this.getEstado(r.id, 'voluntariado-solicitud') || 'pendiente';
      // Una ficha manual nace en SOLICITUD. Las creadas por el trigger del
      // Form 1 ya están representadas por su respuesta y no se duplican aquí.
      const manualesSolicitud = todos.filter(v => estadoDe(v) === 'SOLICITUD' && !form1.some(r => this._voluntarioCoincideRespuesta(v, r)));
      const form1Pend = form1.filter(r => estF1(r) === 'pendiente').length;
      const solicitudesPendientes = form1Pend + manualesSolicitud.length;
      const desgloseSolicitudes = (() => {
        const partes = [];
        if (form1Pend) partes.push(form1Pend + ' del formulario');
        if (manualesSolicitud.length) partes.push(manualesSolicitud.length + (manualesSolicitud.length === 1 ? ' manual' : ' manuales'));
        return partes.length ? partes.join(' · ') : 'Sin solicitudes pendientes';
      })();
      const recientesSolicitud = form1.filter(r => estF1(r) === 'pendiente').map(r => ({
        origen: 'form',
        id: r.id,
        nombre: ((r.nombre || '') + ' ' + (r.apellidos || '')).trim() || '—',
        email: r.email || '',
        fecha: r.fecha_creacion || ''
      })).concat(manualesSolicitud.map(v => ({
        origen: 'manual',
        id: v.id,
        nombre: v.nombre || '—',
        email: v.email || '',
        fecha: v.fecha_solicitud || ''
      }))).sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || ''))).slice(0, 5);
      const cursoPend = cuentaGlobal('PENDIENTE_CURSO') + cuentaGlobal('CURSO_PENDIENTE_VALIDACION');
      const compPend = cuentaGlobal('PENDIENTE_COMPROMISO') + cuentaGlobal('COMPROMISO_PENDIENTE_VALIDACION');
      const distBars = this._summaryBarRows([
        { label: 'Solicitudes', n: solicitudesPendientes, color: '#f59e0b' },
        { label: 'Curso', n: cursoPend, color: '#3b82f6' },
        { label: 'Compromiso', n: compPend, color: '#8b5cf6' },
        { label: 'Activos', n: activos, color: '#16a34a' },
        { label: 'Histórico', n: historicoN, color: '#6b7280' }
      ]);
      const quick = [
        { href:'#voluntarios-solicitudes', icon: Icons.fileText, label:'Solicitudes', desc:'Revisar formulario y altas manuales', n: solicitudesPendientes, warn: solicitudesPendientes>0 },
        { href:'#voluntarios-curso', icon: Icons.activity, label:'Curso', desc:'Seguimiento y validación del curso', n: cursoPend },
        { href:'#voluntarios-compromiso', icon: Icons.checkCircle, label:'Compromiso', desc:'Documentos y validación final', n: compPend },
        { href:'#voluntarios-activos', icon: Icons.users, label:'Activos', desc:'Voluntariado con alta completada', n: activos },
        { href:'#voluntarios-historico', icon: Icons.clock, label:'Histórico', desc:'Rechazados y bajas', n: historicoN }
      ];
      el.innerHTML = `
        <div class="page-list-container">
          ${this._screenHead({
            eyebrow: 'Personas',
            title: 'Voluntarios',
            sub: 'Controla el proceso completo: solicitud, curso, compromiso, alta e histórico.',
            pills: [this._screenPill(solicitudesPendientes, solicitudesPendientes === 1 ? 'solicitud pendiente' : 'solicitudes pendientes', solicitudesPendientes ? 'warn' : 'live'), this._screenPill(activos, activos === 1 ? 'activo' : 'activos', activos ? 'live' : ''), this._screenPill(historicoN, 'histórico')]
          })}
          <div class="stats-grid screen-stats screen-stats--4" style="margin-bottom:20px">
            <a class="stat-card screen-stat" href="#voluntarios-solicitudes" style="text-decoration:none;color:inherit"><div class="stat-card-icon orange">${Icons.fileText}</div><div class="stat-card-info"><div class="stat-card-label">Solicitudes</div><div class="stat-card-value">${solicitudesPendientes}</div><div class="stat-card-change">${this._esc(desgloseSolicitudes)}</div></div></a>
            <a class="stat-card screen-stat screen-stat--amber" href="#voluntarios-curso" style="text-decoration:none;color:inherit"><div class="stat-card-icon orange">${Icons.activity}</div><div class="stat-card-info"><div class="stat-card-label">Curso</div><div class="stat-card-value">${cursoPend}</div><div class="stat-card-change">${cuentaGlobal('CURSO_PENDIENTE_VALIDACION')} por validar</div></div></a>
            <a class="stat-card screen-stat screen-stat--blue" href="#voluntarios-compromiso" style="text-decoration:none;color:inherit"><div class="stat-card-icon blue">${Icons.checkCircle}</div><div class="stat-card-info"><div class="stat-card-label">Compromiso</div><div class="stat-card-value">${compPend}</div><div class="stat-card-change">${cuentaGlobal('COMPROMISO_PENDIENTE_VALIDACION')} por validar</div></div></a>
            <a class="stat-card screen-stat" href="#voluntarios-activos" style="text-decoration:none;color:inherit"><div class="stat-card-icon green">${Icons.users}</div><div class="stat-card-info"><div class="stat-card-label">Activos</div><div class="stat-card-value">${activos}</div><div class="stat-card-change">Alta completada</div></div></a>
          </div>

          <div class="personas-hub">
            <div class="card">
              <div class="card-header"><h3 style="margin:0">Embudo de voluntariado</h3></div>
              <div class="card-body" style="padding:16px">${distBars}</div>
            </div>
            <div class="card">
              <div class="card-header"><h3 style="margin:0">Accesos directos</h3></div>
              <div class="card-body" style="padding:16px">
                <div class="personas-quick">
                  ${quick.map(q => `
                    <a href="${q.href}" class="personas-quick-link">
                      <span class="personas-quick-icon" aria-hidden="true">${q.icon}</span>
                      <span class="personas-quick-text">
                        <span class="personas-quick-title">${this._esc(q.label)} ${q.n ? `<span class="estado-badge ${q.warn?'pendiente':'en_proceso'}" style="font-size:.72rem">${q.n}</span>` : ''}</span>
                        <span class="personas-quick-desc">${this._esc(q.desc)}</span>
                      </span>
                      <span class="personas-quick-arrow" aria-hidden="true">${Icons.chevronRight}</span>
                    </a>`).join('')}
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
              <div><h3 style="margin:0">Solicitudes recientes</h3><div style="font-size:.82rem;color:var(--gray-500);margin-top:2px">Solicitudes pendientes de revisar</div></div>
              <a href="#voluntarios-solicitudes" class="btn btn-outline-green btn-sm">Ver todas</a>
            </div>
            <div class="card-body-flush">
              ${recientesSolicitud.length ? `<table class="data-table personas-table"><thead><tr><th scope="col">Solicitante</th><th scope="col">Fecha</th><th scope="col">Origen</th><th scope="col">Estado</th></tr></thead><tbody>${recientesSolicitud.map(it => {
                const manual = it.origen === 'manual';
                const fecha = it.fecha ? this._fmtFecha(it.fecha) : '—';
                const origen = manual ? '<span class="estado-badge en_proceso" style="font-size:.68rem">Manual</span>' : '<span class="estado-badge elegida" style="font-size:.68rem">Formulario</span>';
                return `<tr role="button" tabindex="0" data-action="${manual ? 'viewVoluntario' : 'notifGo'}" data-arg0="${this._esc(manual ? it.id : 'voluntarios-solicitudes')}" style="cursor:pointer"><td class="personas-name-cell" data-label="Solicitante"><div class="personas-name-cell-inner"><span class="personas-avatar personas-avatar--sm" aria-hidden="true">${this._esc(this._inicialesNombre(it.nombre))}</span><span style="min-width:0"><span class="personas-name-main">${this._esc(it.nombre)}</span><span class="personas-name-sub">${this._esc(it.email || 'Sin email')}</span></span></div></td><td data-label="Fecha">${this._esc(fecha)}</td><td data-label="Origen">${origen}</td><td data-label="Estado"><span class="estado-badge pendiente">Pendiente</span></td></tr>`;
              }).join('')}</tbody></table>` : `<div class="personas-empty personas-empty--compact"><span class="personas-empty-icon" aria-hidden="true">${Icons.fileText}</span><h3>Sin solicitudes pendientes</h3><p>Las altas del formulario y las manuales aparecerán aquí para revisarlas.</p><a class="btn btn-outline-green btn-sm" href="#voluntarios-curso">Ver fase de curso</a></div>`}
            </div>
          </div>
        </div>
        <div class="page-detail-container"></div>`;
      this.injectIcons();
      return;
    }

    const definiciones = [
      ['SOLICITUD', 'Solicitudes'],
      ['PENDIENTE_CURSO', 'Pendientes de curso'],
      ['CURSO_PENDIENTE_VALIDACION', 'Curso por validar'],
      ['PENDIENTE_COMPROMISO', 'Pendientes de compromiso'],
      ['COMPROMISO_PENDIENTE_VALIDACION', 'Compromiso por validar'],
      ['ACTIVO', 'Activos'],
      ['RECHAZADO', 'Rechazados'],
      ['BAJA', 'Bajas']
    ];
    const visiblesEstados = definiciones.filter(([valor]) => grupoDef.estados.indexOf(valor) !== -1);
    const etiquetas = [['all', 'Todos', base.length]]
      .concat(visiblesEstados.map(([valor, texto]) => [valor, texto, cuenta(valor)]));
    const pedido = this._currentVoluntarioFilter || 'all';
    const f = etiquetas.some(([valor]) => valor === pedido) ? pedido : 'all';
    this._currentVoluntarioFilter = f;
    let visibles = f === 'all' ? base : base.filter(v => estadoDe(v) === f);
    const q = String(this._currentVoluntarioSearch || '').toLowerCase().trim();
    if (q) visibles = visibles.filter(v => [v.nombre, v.email, v.seccion_asignada, v.area_actividad, v.dni_nie].join(' ').toLowerCase().includes(q));
    // La columna de acciones solo tiene sentido en curso y compromiso; en
    // activos o histórico no se añade una columna vacía.
    const conEnlace = grupoDef.estados.some(e => !!this._voluntarioFaseEnlace({ estado: e }));
    const filas = visibles.map(v => {
      const info = this._voluntarioEstadoInfo(v.estado);
      const alta = v.fecha_alta ? this._fmtFecha(v.fecha_alta) : (v.token_expira_en ? 'Enlace hasta ' + this._fmtFecha(v.token_expira_en) : '—');
      const enlaceAcciones = this._voluntarioEnlaceAccionesHtml(v);
      const busqueda = this._esc([v.nombre, v.email, this._voluntarioSeccion(v), v.dni_nie, info.label].join(' '));
      return `<tr role="button" tabindex="0" data-action="viewVoluntario" data-vol-row="1" data-vol-search="${busqueda}" data-arg0="${this._esc(v.id)}" style="cursor:pointer">
        <td class="personas-name-cell" data-label="Nombre"><div class="personas-name-cell-inner"><span class="personas-avatar" aria-hidden="true">${this._esc(this._inicialesNombre(v.nombre))}</span><span style="min-width:0"><span class="personas-name-main">${this._esc(v.nombre)}</span><span class="personas-name-sub">${this._esc(v.email || 'Sin email')}${v.recurrente ? ' · Recurrente' : ''}</span></span></div></td>
        <td data-label="Sección">${this._esc(this._voluntarioSeccion(v))}</td>
        <td data-label="Estado"><span class="estado-badge voluntario-estado ${info.cls}">${this._esc(info.label)}</span></td>
        <td data-label="Documento">${this._esc(this._voluntarioDocumentoResumen(v))}</td>
        ${conEnlace ? `<td class="personas-actions-cell" data-label="Enlace">${enlaceAcciones || '—'}</td>` : ''}
        <td data-label="Alta">${this._esc(alta)}</td>
      </tr>`;
    }).join('');
    const porValidarBase = base.filter(v => ['CURSO_PENDIENTE_VALIDACION', 'COMPROMISO_PENDIENTE_VALIDACION'].indexOf(estadoDe(v)) !== -1).length;
    const puedeEditar = typeof this.puedeEditar !== 'function' || this.puedeEditar('voluntarios');
    const puedeCrear = puedeEditar && grupoPedido !== 'historico';
    const sinResultados = base.length > 0 && visibles.length === 0;
    const pillsGrupo = [this._screenPill(base.length, base.length === 1 ? 'ficha' : 'fichas')];
    if (pendientes) pillsGrupo.push(this._screenPill(pendientes, pendientes === 1 ? 'pendiente' : 'pendientes', 'warn'));
    if (porValidarBase) pillsGrupo.push(this._screenPill(porValidarBase, 'por validar'));
    if (grupoDef.estados.length === 1 && grupoDef.estados[0] === 'ACTIVO') pillsGrupo.push(this._screenPill(activos, activos === 1 ? 'activo' : 'activos'));
    el.innerHTML = `
      <div class="page-list-container">
        ${this._screenHead({
          eyebrow: 'Personas',
          title: 'Voluntarios · ' + grupoDef.titulo,
          sub: grupoDef.sub,
          pills: pillsGrupo
        })}
        <div class="list-header screen-list-head"><span class="response-count" aria-live="polite" aria-atomic="true">${visibles.length} ${visibles.length === 1 ? 'registro' : 'registros'}</span>${puedeCrear ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-primary btn-sm" data-action="showVoluntarioForm">${Icons.plus} Nuevo</button></div>` : ''}</div>
        <div class="filters-bar screen-toolbar">
          <div class="search-box"><span class="search-icon" aria-hidden="true"></span><input type="search" aria-label="Buscar por nombre, email, DNI o sección" placeholder="Buscar por nombre, email, DNI o sección..." value="${this._esc(this._currentVoluntarioSearch || '')}" data-input="onVoluntariosSearchInput" enterkeyhint="search" autocomplete="off" spellcheck="false"></div>
          <div class="filter-row"><select aria-label="Filtrar por estado del voluntariado" data-change="onVoluntarioEstadoFilterChange" data-cpass="el">
            ${etiquetas.map(([valor, texto, n]) => `<option value="${valor}" ${f === valor ? 'selected' : ''}>${this._esc(texto)} (${n})</option>`).join('')}
          </select></div>
        </div>
        <div class="card"><div class="card-body-flush"><table class="data-table personas-table">
          <thead><tr><th scope="col">Voluntario/a</th><th scope="col">Sección / Área</th><th scope="col">Estado</th><th scope="col">Documento</th>${conEnlace ? '<th scope="col">Enlace</th>' : ''}<th scope="col">Alta</th></tr></thead>
          <tbody>${filas}${!base.length ? `<tr><td colspan="${conEnlace ? 6 : 5}"><div class="personas-empty"><span class="personas-empty-icon" aria-hidden="true">${Icons.users}</span><h3>Sin fichas en esta fase</h3><p>Cuando haya personas en este punto del proceso aparecerán aquí.</p>${puedeCrear ? `<button type="button" class="btn btn-primary btn-sm" data-action="showVoluntarioForm">${Icons.plus} Nuevo</button>` : ''}</div></td></tr>` : ''}
            <tr data-role="voluntarios-no-results" style="display:${sinResultados ? '' : 'none'}"><td colspan="${conEnlace ? 6 : 5}"><div class="personas-empty personas-empty--compact" role="status"><span class="personas-empty-icon" aria-hidden="true">${Icons.search}</span><h3>Sin resultados</h3><p>Prueba con otro nombre, email o DNI, o limpia los filtros.</p><button type="button" class="btn btn-outline-green btn-sm" data-action="resetVoluntariosFiltros">Limpiar filtros</button></div></td></tr>
          </tbody>
        </table></div></div>
      </div>
      <div class="page-detail-container"></div>`;
    this.injectIcons();
  },

  async _renderVoluntariosSolicitudes(el, grupoDef) {
    const surveyId = 'voluntariado-solicitud';
    await Promise.all([this._loadResponses(surveyId), this.loadEstados()]);
    try { await this._loadList('voluntarios', () => API.getVoluntarios()); } catch (_) {}
    const estadoDeForm = r => this.getEstado(r.id, surveyId) || 'pendiente';
    const respuestas = (this.responses[surveyId] || []).filter(r => !this.checkBlacklist(r.nombre, r.email));
    // Solo se listan solicitudes abiertas; las aprobadas ya viven en Curso y
    // las descartadas/finalizadas en su histórico. La deduplicación de altas
    // manuales sí mira también las respuestas aprobadas para no repetirlas.
    const form1 = respuestas.filter(r => this._voluntarioSolicitudAbierta(estadoDeForm(r)));
    const respuestasParaDedupe = respuestas.filter(r => estadoDeForm(r) !== 'descartada');
    const manuales = (Array.isArray(this.voluntarios) ? this.voluntarios : [])
      .filter(v => String(v.estado || '').toUpperCase() === 'SOLICITUD')
      .filter(v => !respuestasParaDedupe.some(r => this._voluntarioCoincideRespuesta(v, r)));
    const base = form1.map(r => ({
      origen: 'form',
      id: r.id,
      nombre: ((r.nombre || '') + ' ' + (r.apellidos || '')).trim() || '—',
      email: r.email || '',
      dni: r.dni || '',
      fecha: r.fecha_creacion || '',
      estado: estadoDeForm(r),
      raw: r
    })).concat(manuales.map(v => ({
      origen: 'manual',
      id: v.id,
      nombre: v.nombre || '—',
      email: v.email || '',
      dni: v.dni_nie || '',
      fecha: v.fecha_solicitud || '',
      estado: 'pendiente',
      raw: v
    }))).sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
    const cuenta = e => base.filter(i => i.estado === e).length;
    const pendientes = cuenta('pendiente');
    const enProceso = cuenta('en_proceso');
    const pedido = this._currentVoluntarioFilter || 'all';
    const etiquetas = [['all','Todos',base.length],['pendiente','Pendientes',pendientes],['en_proceso','En proceso',enProceso]];
    const f = etiquetas.some(([v]) => v === pedido) ? pedido : 'all';
    this._currentVoluntarioFilter = f;
    let visibles = f === 'all' ? base : base.filter(i => i.estado === f);
    const q = String(this._currentVoluntarioSearch || '').toLowerCase().trim();
    if (q) visibles = visibles.filter(i => [i.nombre, i.email, i.dni].join(' ').toLowerCase().includes(q));
    const puedeEditar = typeof this.puedeEditar !== 'function' || this.puedeEditar('voluntarios');
    const filas = visibles.map(i => {
      const est = i.estado;
      const cls = est === 'en_proceso' ? 'revision' : 'pendiente';
      const label = est === 'en_proceso' ? 'En proceso' : 'Pendiente';
      const fecha = i.fecha ? this._fmtFecha(i.fecha) : '—';
      const origen = i.origen === 'manual'
        ? '<span class="estado-badge en_proceso" title="Alta manual" style="font-size:.68rem">Manual</span>'
        : '<span class="estado-badge elegida" title="Respuesta del cuestionario" style="font-size:.68rem">Formulario</span>';
      let acciones = '';
      if (i.origen === 'form') {
        const ver = `<button type="button" class="btn btn-outline-green btn-sm" data-action="viewVoluntarioSolicitud" data-arg0="${this._esc(i.id)}">${Icons.eye} Ver solicitud</button>`;
        acciones = puedeEditar
          ? `<button type="button" class="btn btn-primary btn-sm" data-action="aprobarVoluntarioDesdeRespuesta" data-arg0="${this._esc(i.id)}">Aprobar</button>${ver}
             <button type="button" class="btn btn-outline-danger btn-sm" data-action="descartarVoluntarioRespuesta" data-arg0="${this._esc(i.id)}">Descartar</button>`
          : ver;
      } else {
        acciones = `<button type="button" class="btn btn-outline-green btn-sm" data-action="viewVoluntario" data-arg0="${this._esc(i.id)}">Ver ficha</button>`;
        if (puedeEditar) {
          acciones = `<button type="button" class="btn btn-primary btn-sm" data-action="showAprobarVoluntarioForm" data-arg0="${this._esc(i.id)}">Aprobar</button>` + acciones +
            `<button type="button" class="btn btn-outline-danger btn-sm" data-action="showRechazarVoluntarioForm" data-arg0="${this._esc(i.id)}">Rechazar</button>`;
        }
      }
      const nAcciones = puedeEditar ? 3 : 1;
      const accionesCls = nAcciones === 3 ? ' personas-row-actions--3' : (nAcciones === 1 ? ' personas-row-actions--1' : '');
      return `<tr data-vol-row="1" data-vol-search="${this._esc([i.nombre, i.email, i.dni].join(' '))}">
        <td class="personas-name-cell" data-label="Nombre"><div class="personas-name-cell-inner"><span class="personas-avatar" aria-hidden="true">${this._esc(this._inicialesNombre(i.nombre))}</span><span style="min-width:0"><span class="personas-name-main">${this._esc(i.nombre)}</span><span class="personas-name-sub">${this._esc(i.email || 'Sin email')}</span></span></div><div style="margin-top:6px">${origen}</div></td>
        <td data-label="DNI">${this._esc(i.dni || '—')}${i.origen === 'manual' && !i.dni ? ' <span class="estado-badge pendiente" style="font-size:.66rem">Falta DNI</span>' : ''}</td>
        <td data-label="Fecha">${this._esc(fecha)}</td>
        <td data-label="Estado"><span class="estado-badge voluntario-estado ${cls}">${this._esc(label)}</span></td>
        <td class="personas-actions-cell" data-label="Acciones"><div class="personas-row-actions${accionesCls}">${acciones}</div></td>
      </tr>`;
    }).join('');
    el.innerHTML = `
      <div class="page-list-container">
        ${this._screenHead({
          eyebrow: 'Personas',
          title: 'Voluntarios · Solicitudes',
          sub: 'Solicitudes abiertas del formulario y altas manuales pendientes. Aprueba para iniciar el curso o descarta si no procede.',
          pills: [this._screenPill(base.length, base.length === 1 ? 'solicitud' : 'solicitudes'), this._screenPill(pendientes, pendientes === 1 ? 'pendiente' : 'pendientes', pendientes ? 'warn' : 'live')].concat(enProceso ? [this._screenPill(enProceso, 'en proceso')] : [])
        })}
        <div class="list-header screen-list-head"><span class="response-count" aria-live="polite" aria-atomic="true">${visibles.length} ${visibles.length === 1 ? 'registro' : 'registros'}</span>${puedeEditar ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-primary btn-sm" data-action="showVoluntarioForm">${Icons.plus} Nueva solicitud</button></div>` : ''}</div>
        <div class="filters-bar screen-toolbar">
          <div class="search-box"><span class="search-icon" aria-hidden="true"></span><input type="search" aria-label="Buscar por nombre, email o DNI" placeholder="Buscar por nombre, email o DNI..." value="${this._esc(this._currentVoluntarioSearch || '')}" data-input="onVoluntariosSearchInput" enterkeyhint="search" autocomplete="off" spellcheck="false"></div>
          <div class="filter-row"><select aria-label="Filtrar por estado" data-change="onVoluntarioEstadoFilterChange" data-cpass="el">
            ${etiquetas.map(([v,t,n]) => `<option value="${v}" ${f===v?'selected':''}>${this._esc(t)} (${n})</option>`).join('')}
          </select></div>
        </div>
        <div class="card"><div class="card-body-flush"><table class="data-table personas-table">
          <thead><tr><th scope="col">Solicitante</th><th scope="col">DNI</th><th scope="col">Fecha</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
          <tbody>${filas}${!base.length ? `<tr><td colspan="5"><div class="personas-empty"><span class="personas-empty-icon" aria-hidden="true">${Icons.fileText}</span><h3>Sin solicitudes pendientes</h3><p>Las solicitudes abiertas del formulario y las altas manuales aparecerán aquí.</p>${puedeEditar ? `<button type="button" class="btn btn-primary btn-sm" data-action="showVoluntarioForm">${Icons.plus} Nueva solicitud</button>` : ''}</div></td></tr>` : ''}
            <tr data-role="voluntarios-no-results" style="display:${base.length > 0 && visibles.length === 0 ? '' : 'none'}"><td colspan="5"><div class="personas-empty personas-empty--compact" role="status"><span class="personas-empty-icon" aria-hidden="true">${Icons.search}</span><h3>Sin resultados</h3><p>Prueba con otro nombre, email o DNI, o limpia los filtros.</p><button type="button" class="btn btn-outline-green btn-sm" data-action="resetVoluntariosFiltros">Limpiar filtros</button></div></td></tr>
          </tbody>
        </table></div></div>
      </div>
      <div class="page-detail-container"></div>`;
    this.injectIcons();
  },

  onVoluntariosSearchInput(input) {
    this._debounceFilter(input, () => {
      this._currentVoluntarioSearch = String(input && input.value || '');
      this.filterVoluntarios(input);
    });
  },

  filterVoluntarios(input) {
    const q = String(input && input.value || '').toLowerCase().trim();
    this._currentVoluntarioSearch = q;
    const page = this._voluntariosEl();
    const cont = page && page.querySelector('.page-list-container');
    if (!cont) return;
    let visibles = 0;
    const filas = cont.querySelectorAll('.data-table tbody tr[data-vol-row], .data-table tbody tr[data-action="viewVoluntario"]');
    filas.forEach(tr => {
      const texto = tr.dataset.volSearch !== undefined ? tr.dataset.volSearch : (tr.textContent || '');
      const ok = !q || String(texto).toLowerCase().includes(q);
      tr.style.display = ok ? '' : 'none';
      if (ok) visibles++;
    });
    const vacio = cont.querySelector('[data-role="voluntarios-no-results"]');
    if (vacio) vacio.style.display = (q && visibles === 0 && filas.length) ? '' : 'none';
    const count = cont.querySelector('.response-count');
    if (count) count.textContent = visibles + (visibles === 1 ? ' registro' : ' registros');
  },

  onVoluntarioEstadoFilterChange(el) {
    this._currentVoluntarioFilter = (el && el.value) || 'all';
    const cont = el && el.closest ? el.closest('.page') : null;
    this.renderVoluntarios(cont || this._voluntariosEl());
  },

  resetVoluntariosFiltros() {
    this._currentVoluntarioFilter = 'all';
    this._currentVoluntarioSearch = '';
    this.renderVoluntarios(this._voluntariosEl(), undefined);
  },

  showVoluntarioForm(data) {
    const isEdit = !!(data && data.id);
    this._renderForm(this._voluntariosPageId(), `<div class="form-card" style="margin-bottom:16px"><h3>${isEdit ? 'Editar ficha de voluntariado' : 'Nueva ficha de voluntariado'}</h3>
      <form data-submit="saveVoluntario" data-sarg0="${isEdit ? 'true' : 'false'}" data-sarg1="${this._esc(data && data.id || '')}">
        <div class="personas-form-section"><div class="personas-form-section-title">Datos personales</div>
          <div class="form-row"><div class="form-group"><label for="vol-nombre">Nombre *</label><input type="text" id="vol-nombre" value="${this._esc(data && data.nombre || '')}" autocomplete="name" required></div><div class="form-group"><label for="vol-email">Email *</label><input type="email" id="vol-email" value="${this._esc(data && data.email || '')}" autocomplete="email" inputmode="email" required></div></div>
          <div class="form-row"><div class="form-group"><label for="vol-telefono">Teléfono</label><input type="text" id="vol-telefono" value="${this._esc(data && data.telefono || '')}" autocomplete="tel" inputmode="tel"></div><div class="form-group"><label for="vol-dni">DNI/NIE</label><input type="text" id="vol-dni" value="${this._esc(data && data.dni_nie || '')}" placeholder="Ej: 12345678Z" autocomplete="off" autocapitalize="characters" spellcheck="false"><p class="personas-form-hint">Se usa para el enlace de alta. Si cambia con un enlace activo, se invalida.</p></div></div>
          <div class="form-row"><div class="form-group"><label for="vol-nacimiento">Fecha de nacimiento</label><input type="date" id="vol-nacimiento" value="${this._esc(data && data.fecha_nacimiento || '')}" autocomplete="bday"></div><div class="form-group"><label for="vol-localidad">Localidad</label><input type="text" id="vol-localidad" value="${this._esc(data && data.localidad || '')}" placeholder="Ej: Irun" autocomplete="address-level2"></div></div>
          <div class="form-group"><label for="vol-direccion">Dirección postal</label><input type="text" id="vol-direccion" value="${this._esc(data && data.direccion_postal || '')}" autocomplete="street-address"></div>
        </div>
        <div class="personas-form-section"><div class="personas-form-section-title">Voluntariado</div>
          <div class="form-row"><div class="form-group"><label for="vol-seccion">Sección asignada</label><input type="text" id="vol-seccion" value="${this._esc(data && data.seccion_asignada || '')}" placeholder="Ej: Perros"></div><div class="form-group"><label for="vol-area">Área de actividad</label><input type="text" id="vol-area" value="${this._esc(data && data.area_actividad || '')}" placeholder="Ej: Paseos"></div></div>
          <div class="form-group"><label for="vol-disponibilidad">Disponibilidad horaria</label><input type="text" id="vol-disponibilidad" value="${this._esc(data && data.disponibilidad_horaria || '')}" placeholder="Ej: tardes de lunes a jueves"></div>
          <div class="form-group"><label for="vol-actividades">Descripción de actividades</label><textarea id="vol-actividades" rows="3">${this._esc(data && data.descripcion_actividades || '')}</textarea></div>
        </div>
        <div class="personas-form-section"><div class="personas-form-section-title">Notas internas</div>
          <div class="form-group"><label for="vol-notas">Notas internas</label><textarea id="vol-notas" rows="3">${this._esc(data && data.notas || '')}</textarea></div>
        </div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="cancelForm" data-arg0="${this._voluntariosPageId()}">Cancelar</button><button type="submit" class="btn btn-primary">Guardar</button></div>
      </form></div>`);
  },

  showVoluntarioFormById(id) {
    const v = this._byId(this.voluntarios, id);
    if (!v) { this.showSnackbar('Ficha no encontrada (id ' + id + '). Recarga la lista.', 'warning'); return; }
    this.showVoluntarioForm(v);
  },

  async saveVoluntario(e, isEdit, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const data = {
      nombre: (document.getElementById('vol-nombre')?.value || '').trim(),
      email: (document.getElementById('vol-email')?.value || '').trim(),
      telefono: (document.getElementById('vol-telefono')?.value || '').trim(),
      dni_nie: (document.getElementById('vol-dni')?.value || '').trim(),
      seccion_asignada: (document.getElementById('vol-seccion')?.value || '').trim(),
      area_actividad: (document.getElementById('vol-area')?.value || '').trim(),
      fecha_nacimiento: document.getElementById('vol-nacimiento')?.value || '',
      localidad: (document.getElementById('vol-localidad')?.value || '').trim(),
      direccion_postal: (document.getElementById('vol-direccion')?.value || '').trim(),
      disponibilidad_horaria: (document.getElementById('vol-disponibilidad')?.value || '').trim(),
      descripcion_actividades: (document.getElementById('vol-actividades')?.value || '').trim(),
      notas: (document.getElementById('vol-notas')?.value || '').trim()
    };
    if (!data.nombre || !data.email) { this.showSnackbar('Nombre y email son obligatorios', 'warning'); finGuardar(); return; }
    try {
      if (isEdit) {
        await API.updateVoluntario(id, data);
        const item = this._byId(this.voluntarios, id);
        if (item) Object.assign(item, data);
      } else {
        const res = await API.createVoluntario(data);
        if (res && res.data) this.voluntarios.push(res.data);
      }
    } catch (err) {
      finGuardar();
      if (err.status === 'warning' && !this._esLockOcupado(err)) {
        // El backend guardó pero avisa (p. ej. enlace invalidado por cambio de
        // email/DNI). Se refresca la ficha y se muestra el aviso.
        this.showSnackbar(err.message, 'warning');
        await this._loadList('voluntarios', () => API.getVoluntarios(), true).catch(() => {});
        this.cancelForm(this._voluntariosPageId());
        if (isEdit) this.viewVoluntario(id); else this.renderVoluntarios(this._voluntariosEl());
        return;
      }
      this._snackErr(err, 'No se pudo guardar: ' + this._errMsg(err));
      return;
    }
    finGuardar();
    this.cancelForm(this._voluntariosPageId());
    if (isEdit) this.viewVoluntario(id);
    else this.renderVoluntarios(this._voluntariosEl());
    this.showSnackbar(isEdit ? 'Ficha actualizada' : 'Ficha creada', 'success');
  },

  async viewVoluntario(id) {
    const v = this._byId(this.voluntarios, id);
    if (!v) { this.showSnackbar('Ficha no encontrada (id ' + id + '). Recarga la lista.', 'warning'); return; }
    const info = this._voluntarioEstadoInfo(v.estado);
    const estado = String(v.estado || '').toUpperCase();
    const puedeEditar = typeof this.puedeEditar !== 'function' || this.puedeEditar('voluntarios');
    const recurrente = v.recurrente ? '<span class="estado-badge elegida">Recurrente</span>' : '';
    const acciones = [];
    const rechazar = `<button type="button" class="btn btn-outline-green btn-sm" data-action="showRechazarVoluntarioForm" data-arg0="${this._esc(v.id)}">Rechazar</button>`;
    if (estado === 'SOLICITUD') acciones.push(`<button type="button" class="btn btn-primary btn-sm" data-action="showAprobarVoluntarioForm" data-arg0="${this._esc(v.id)}">${Icons.checkCircle} Aprobar e iniciar curso</button>`);
    if (estado === 'PENDIENTE_CURSO') {
      acciones.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="showAprobarVoluntarioForm" data-arg0="${this._esc(v.id)}" title="Regenerar el enlace y permitir corregir el DNI">${Icons.refresh} Regenerar enlace de curso</button>`);
      acciones.push(rechazar);
    }
    if (estado === 'CURSO_PENDIENTE_VALIDACION') {
      acciones.push(`<button type="button" class="btn btn-primary btn-sm" data-action="validarCursoVoluntario" data-arg0="${this._esc(v.id)}">${Icons.checkCircle} Validar curso y abrir compromiso</button>`);
      acciones.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="solicitarDocumentoVoluntario" data-arg0="${this._esc(v.id)}" data-arg1="curso">${Icons.refresh} Pedir de nuevo el curso</button>`);
      acciones.push(rechazar);
    }
    if (estado === 'PENDIENTE_COMPROMISO') {
      acciones.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="solicitarDocumentoVoluntario" data-arg0="${this._esc(v.id)}" data-arg1="compromiso">${Icons.refresh} Pedir de nuevo el compromiso</button>`);
      acciones.push(rechazar);
    }
    if (estado === 'COMPROMISO_PENDIENTE_VALIDACION') {
      acciones.push(`<button type="button" class="btn btn-primary btn-sm" data-action="validarCompromisoVoluntario" data-arg0="${this._esc(v.id)}">${Icons.checkCircle} Validar compromiso y activar</button>`);
      acciones.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="solicitarDocumentoVoluntario" data-arg0="${this._esc(v.id)}" data-arg1="compromiso">${Icons.refresh} Pedir de nuevo el compromiso</button>`);
      acciones.push(rechazar);
    }
    if (estado === 'ACTIVO') acciones.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="showBajaVoluntarioForm" data-arg0="${this._esc(v.id)}">${Icons.ban} Dar de baja</button>`);
    if (estado === 'BAJA' || estado === 'RECHAZADO') acciones.push(`<button type="button" class="btn btn-primary btn-sm" data-action="nuevaSolicitudVoluntario" data-arg0="${this._esc(v.id)}">${Icons.plus} Nueva solicitud</button>`);
    const accionesEnlace = this._voluntarioEnlaceAccionesHtml(v);
    if (accionesEnlace) acciones.push(accionesEnlace);
    acciones.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="showVoluntarioFormById" data-arg0="${this._esc(v.id)}">${Icons.pencil} Editar</button>`);
    const faseActual = String(v.fase_enlace || '').toLowerCase() === 'compromiso' || estado === 'PENDIENTE_COMPROMISO' || estado === 'COMPROMISO_PENDIENTE_VALIDACION' ? 'compromiso' : 'curso';
    const enlaceSesion = this._ultimoEnlaceVoluntario && String(this._ultimoEnlaceVoluntario.id) === String(v.id)
      ? `<div class="detail-section"><div class="detail-section-title">Enlace de ${this._ultimoEnlaceVoluntario.fase === 'compromiso' ? 'compromiso' : 'curso'}</div><p style="margin-top:0">Generado en esta sesión${this._ultimoEnlaceVoluntario.expira ? `; caduca el ${this._esc(this._fmtFecha(this._ultimoEnlaceVoluntario.expira))}` : ''}.</p><button type="button" class="btn btn-primary btn-sm" data-action="verEnlaceVoluntario" data-arg0="${this._esc(v.id)}">Ver mensaje y enlace</button></div>`
      : '';
    const doc = (tipo, etiqueta, fileId, subidoEn, validadoEn) => {
      const puedeSubir = puedeEditar && this._voluntarioPuedeSubirDocumento(estado, tipo);
      const subir = puedeSubir
        ? `<label class="btn btn-outline-green btn-sm" style="margin-top:8px">${Icons.upload} ${fileId ? 'Sustituir a mano' : 'Subir a mano'}<input type="file" accept="application/pdf,image/*" data-change="subirDocumentoVoluntarioManual" data-cpass="el" data-carg0="${this._esc(v.id)}" data-carg1="${tipo}" hidden></label>`
        : '';
      const abrir = fileId
        ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="abrirDocumento" data-arg0="voluntario" data-arg1="${this._esc(v.id)}" data-arg2="${tipo}">${Icons.download} Abrir documento</button>`
        : '';
      const detalle = fileId
        ? `<div style="font-size:.8rem;color:var(--gray-500);margin-top:6px">Subido${subidoEn ? ' el ' + this._esc(this._fmtFecha(subidoEn)) : ''} · ${validadoEn ? 'validado el ' + this._esc(this._fmtFecha(validadoEn)) : 'pendiente de validación'}</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${abrir}${subir}</div>`
        : `<span style="color:var(--gray-500)">Sin subir</span>${subir ? `<div style="margin-top:8px">${subir}</div>` : ''}`;
      const nota = puedeSubir ? '<div style="font-size:.75rem;color:var(--gray-400);margin-top:6px">Si te lo han enviado por email o WhatsApp, puedes subirlo tú.</div>' : '';
      return `<div class="detail-field"><div class="detail-question">${etiqueta}</div><div class="detail-answer">${detalle}${nota}</div></div>`;
    };
    const enlaceFase = v.token_alta
      ? `${faseActual === 'compromiso' ? 'Compromiso' : 'Curso'} · ${v.token_expira_en ? 'caduca el ' + this._esc(this._fmtFecha(v.token_expira_en)) : 'activo'}`
      : 'Sin enlace';
    this._showDetail(this._voluntariosPageId(), v.nombre || 'Voluntario/a', `
      <div class="detail-actions-wrap personas-detail-actions">
        ${acciones.join('')}
        <details class="action-menu"><summary class="btn btn-outline-green btn-sm" aria-label="Más acciones" title="Más acciones"><span aria-hidden="true">⋮</span><span class="personas-more-label">Más</span></summary><div class="action-menu-list">
          <button type="button" class="btn btn-danger btn-sm" data-action="deleteVoluntario" data-arg0="${this._esc(v.id)}">${Icons.trash} Eliminar</button>
        </div></details>
      </div>
      <div class="personas-hero">
        <div class="personas-avatar personas-avatar--xl" aria-hidden="true">${this._esc(this._inicialesNombre(v.nombre))}</div>
        <div class="personas-hero-info" style="flex:1;min-width:200px">
          <div style="font-size:1.15rem;font-weight:800;color:var(--gray-900)">${this._esc(v.nombre)}</div>
          <div class="animal-card-pills" style="margin:4px 0"><span class="estado-badge voluntario-estado ${info.cls}">${this._esc(info.label)}</span>${recurrente}</div>
          <div class="personas-contacto" style="font-size:.82rem;color:var(--gray-500)">${this._esc(v.email || '')}${v.telefono ? `<span class="personas-contacto-tel">${this._esc(v.telefono)}</span>` : ''}</div>
          <div style="font-size:.82rem;color:var(--gray-500);margin-top:4px">${this._esc(info.desc)}</div>
        </div>
      </div>
      ${this._voluntarioFasesHtml(v.estado)}
      <div class="detail-section detail-section--fields"><div class="detail-section-title">Documentación y alta legal</div>
        <div class="detail-field"><div class="detail-question">DNI/NIE</div><div class="detail-answer">${this._esc(v.dni_nie || '—')}</div></div>
        <div class="detail-field"><div class="detail-question">Fecha de nacimiento</div><div class="detail-answer">${v.fecha_nacimiento ? this._fmtFecha(v.fecha_nacimiento) : '—'}</div></div>
        <div class="detail-field"><div class="detail-question">Localidad</div><div class="detail-answer">${this._esc(v.localidad || '—')}</div></div>
        <div class="detail-field"><div class="detail-question">Dirección postal</div><div class="detail-answer">${this._esc(v.direccion_postal || '—')}</div></div>
        <div class="detail-field"><div class="detail-question">Consentimiento de privacidad</div><div class="detail-answer">${this._esc(v.consentimiento_privacidad || '—')}</div></div>
        <div class="detail-field"><div class="detail-question">Versión de formación</div><div class="detail-answer">${this._esc(v.version_formacion || '—')}</div></div>
        ${doc('formacion', 'Documento de curso firmado', v.file_id_doc_formacion, v.curso_doc_subido_at, v.curso_validado_at)}
        ${doc('compromiso', 'Documento de compromiso firmado', v.file_id_doc_compromiso, v.compromiso_doc_subido_at, v.compromiso_validado_at)}
        <div class="detail-field"><div class="detail-question">IP de aceptación</div><div class="detail-answer">${this._esc(v.ip_aceptacion || '—')}${v.ip_aceptacion ? ' <span style="color:var(--gray-400);font-size:.75rem">(best-effort, no verificación)</span>' : ''}</div></div>
        <div class="detail-field"><div class="detail-question">Navegador</div><div class="detail-answer" style="font-size:.78rem">${this._esc(v.user_agent_aceptacion || '—')}</div></div>
      </div>
      <div class="detail-section detail-section--fields"><div class="detail-section-title">Solicitud y actividad</div>
        <div class="detail-field"><div class="detail-question">Sección asignada</div><div class="detail-answer">${this._esc(v.seccion_asignada || '—')}</div></div>
        <div class="detail-field"><div class="detail-question">Área de actividad</div><div class="detail-answer">${this._esc(v.area_actividad || '—')}</div></div>
        <div class="detail-field"><div class="detail-question">Disponibilidad</div><div class="detail-answer">${this._esc(v.disponibilidad_horaria || '—')}</div></div>
        <div class="detail-field"><div class="detail-question">Actividades</div><div class="detail-answer">${this._esc(v.descripcion_actividades || '—')}</div></div>
        <div class="detail-field"><div class="detail-question">Fecha de solicitud</div><div class="detail-answer">${v.fecha_solicitud ? this._fmtFecha(v.fecha_solicitud) : '—'}</div></div>
        <div class="detail-field"><div class="detail-question">Fecha de alta</div><div class="detail-answer">${v.fecha_alta ? this._fmtFecha(v.fecha_alta) : '—'}</div></div>
        <div class="detail-field"><div class="detail-question">Fecha de baja</div><div class="detail-answer">${v.fecha_baja ? this._fmtFecha(v.fecha_baja) : '—'}</div></div>
        <div class="detail-field"><div class="detail-question">Enlace actual</div><div class="detail-answer">${this._esc(enlaceFase)}</div></div>
        <div class="detail-field"><div class="detail-question">Notas</div><div class="detail-answer">${v.notas ? this._esc(v.notas).replace(/\n/g, '<br>') : '—'}</div></div>
      </div>
      ${this._voluntarioCarnetHtml(v)}
      ${enlaceSesion}`, 'voluntario:' + id);
  },

  showAprobarVoluntarioForm(id) {
    const v = this._byId(this.voluntarios, id);
    if (!v) { this.showSnackbar('Ficha no encontrada', 'warning'); return; }
    const regenerar = String(v.estado || '').toUpperCase() === 'PENDIENTE_CURSO';
    this._renderForm(this._voluntariosPageId(), `<div class="form-card" style="margin-bottom:16px"><h3>${regenerar ? 'Regenerar enlace de curso' : 'Aprobar e iniciar curso'}</h3>
      <form data-submit="saveAprobarVoluntario" data-sarg0="${this._esc(id)}">
        <p style="margin-top:0;color:var(--gray-600)">Se generará un enlace privado para la fase de curso, con caducidad. Si ya había uno, dejará de funcionar.</p>
        <div class="form-row"><div class="form-group"><label for="vol-ap-dni">DNI/NIE *</label><input type="text" id="vol-ap-dni" value="${this._esc(v.dni_nie || '')}" required><p style="font-size:var(--text-xs);color:var(--gray-500);margin:4px 0 0">La persona lo introducirá en la web para validar el enlace.</p></div><div class="form-group"><label for="vol-ap-seccion">Sección asignada</label><input type="text" id="vol-ap-seccion" value="${this._esc(v.seccion_asignada || '')}" placeholder="Ej: Perros"></div></div>
        <div class="form-group"><label for="vol-ap-area">Área de actividad</label><input type="text" id="vol-ap-area" value="${this._esc(v.area_actividad || '')}" placeholder="Ej: Paseos"></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="cancelForm" data-arg0="${this._voluntariosPageId()}">Cancelar</button><button type="submit" class="btn btn-primary">Generar enlace</button></div>
      </form></div>`);
  },

  async saveAprobarVoluntario(e, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const data = {
      dni_nie: (document.getElementById('vol-ap-dni')?.value || '').trim(),
      seccion_asignada: (document.getElementById('vol-ap-seccion')?.value || '').trim(),
      area_actividad: (document.getElementById('vol-ap-area')?.value || '').trim()
    };
    if (!data.dni_nie) { this.showSnackbar('El DNI/NIE es obligatorio para generar el enlace', 'warning'); finGuardar(); return; }
    let res;
    try { res = await API.aprobarVoluntario(id, data); }
    catch (err) { finGuardar(); this._snackErr(err, 'No se pudo generar el enlace'); return; }
    finGuardar();
    const d = (res && res.data) || {};
    const v = this._byId(this.voluntarios, id);
    if (v) Object.assign(v, { estado: d.estado || 'PENDIENTE_CURSO', dni_nie: data.dni_nie, seccion_asignada: data.seccion_asignada, area_actividad: data.area_actividad, token_expira_en: d.token_expira_en || '', token_alta: v.token_alta || 'activo', fase_enlace: 'curso' });
    this._ultimoEnlaceVoluntario = { id, url: d.url || '', expira: d.token_expira_en || '', fase: 'curso' };
    const aviso = this._voluntarioResultadoEnvio(d, (v && v.email) || '');
    this.cancelForm(this._voluntariosPageId());
    this.viewVoluntario(id);
    this.showInfoModal('Solicitud aprobada · enlace de curso', this._enlaceVoluntarioHtml(v || {}, d.url || '', d.token_expira_en || '', 'curso', d));
    this.showSnackbar(aviso.ok === false ? 'Solicitud aprobada, pero ' + aviso.texto : 'Solicitud aprobada. ' + aviso.texto, aviso.ok === false ? 'warning' : 'success');
  },

  _voluntarioSolicitudClave(k) {
    return String(k || '').trim().replace(/\s+/g, ' ').toLowerCase();
  },

  _voluntarioSolicitudCampo(r, ...claves) {
    if (!r) return '';
    const reales = Object.keys(r);
    for (const clave of claves) {
      const buscada = this._voluntarioSolicitudClave(clave);
      const real = reales.find(k => this._voluntarioSolicitudClave(k) === buscada);
      const valor = real !== undefined ? r[real] : undefined;
      if (valor !== undefined && valor !== null && String(valor).trim() !== '') return String(valor).trim();
    }
    return '';
  },

  // Ficha legible de una respuesta del Form 1. Los campos normalizados que el
  // backend ya reconoce se muestran con etiquetas cortas; el resto de columnas
  // del formulario se conserva para no perder ninguna respuesta nueva.
  _buildVoluntarioSolicitudSections(r) {
    r = r || {};
    const campo = (...claves) => this._voluntarioSolicitudCampo(r, ...claves);
    const fila = (label, value) => {
      const v = value === undefined || value === null ? '' : String(value).trim();
      return v ? { label, value: v } : null;
    };
    const nombre = [r.nombre, r.apellidos].filter(Boolean).join(' ').trim();
    const nacimiento = campo('fecha_nacimiento', 'Fecha de Nacimiento');
    const solicitud = campo('fecha_creacion', 'fecha_solicitud');
    const datos = [
      fila('Nombre completo', nombre),
      fila('Email', campo('email', 'Dirección de correo electrónico', 'Direccion de correo electronico')),
      fila('DNI/NIE', campo('dni', 'DNI')),
      fila('Teléfono / WhatsApp', campo('Telefono / Whatsapp', 'Teléfono / Whatsapp', 'telefono', 'Telefono principal', 'Teléfono')),
      fila('Fecha de nacimiento', nacimiento ? this._fmtFecha(nacimiento) : ''),
      fila('Localidad / municipio', campo('Localidad / Municipio de residencia', 'ciudad', 'Pueblo o Ciudad', 'Ciudad')),
      fila('Domicilio', campo('domicilio', 'Domicilio')),
      fila('Código postal', campo('codigo_postal', 'Código Postal', 'Codigo Postal')),
      fila('Fecha de la solicitud', solicitud ? this._fmtFecha(solicitud) : '')
    ].filter(Boolean);
    const respuestas = [
      fila('Área o tipo de actividad', campo('¿En qué área o tipo de actividad te gustaría colaborar?', 'area_actividad')),
      fila('Disponibilidad habitual', campo('¿Cuál es tu disponibilidad habitual?', 'disponibilidad_horaria')),
      fila('Motivación y experiencia previa', campo('¿Por qué te gustaría hacer voluntariado con nosotros o qué experiencia previa te gustaría aportar?', 'descripcion_actividades')),
      fila('Consentimiento de privacidad', campo('Consentimiento de privacidad', 'consentimiento_privacidad'))
    ].filter(Boolean);
    const vistos = new Set([
      '_row', 'id', '_survey', '_surveyId',
      'Marca temporal', 'Marca de tiempo', 'Timestamp',
      'Dirección de correo electrónico', 'Direccion de correo electronico', 'Correo',
      'Nombre', 'Apellido(s)', 'Apellidos', 'nombre', 'apellidos', 'email',
      'DNI', 'dni', 'Fecha de Nacimiento', 'fecha_nacimiento',
      'Telefono / Whatsapp', 'Teléfono / Whatsapp', 'telefono', 'Telefono principal', 'Teléfono',
      'Localidad / Municipio de residencia', 'ciudad', 'Pueblo o Ciudad', 'Ciudad',
      'domicilio', 'Domicilio', 'codigo_postal', 'Código Postal', 'Codigo Postal',
      '¿En qué área o tipo de actividad te gustaría colaborar?', 'area_actividad',
      '¿Cuál es tu disponibilidad habitual?', 'disponibilidad_horaria',
      '¿Por qué te gustaría hacer voluntariado con nosotros o qué experiencia previa te gustaría aportar?', 'descripcion_actividades',
      'Consentimiento de privacidad', 'consentimiento_privacidad',
      'fecha_creacion', 'fecha_solicitud'
    ]);
    const vistosNormalizados = new Set(Array.from(vistos).map(k => this._voluntarioSolicitudClave(k)));
    Object.keys(r).forEach(k => {
      if (k.charAt(0) === '_' || vistosNormalizados.has(this._voluntarioSolicitudClave(k))) return;
      const val = r[k];
      if (val === undefined || val === null || String(val).trim() === '') return;
      respuestas.push({ label: k, value: String(val).trim() });
    });
    const secciones = [];
    if (datos.length) secciones.push({ title: 'Datos de contacto', fields: datos });
    if (respuestas.length) secciones.push({ title: 'Respuestas del formulario', fields: respuestas });
    return secciones;
  },

  async viewVoluntarioSolicitud(responseId) {
    const surveyId = 'voluntariado-solicitud';
    const r = (this.responses[surveyId] || []).find(x => String(x.id) === String(responseId));
    if (!r) { this.showSnackbar('Solicitud no encontrada. Recarga la lista.', 'warning'); return; }
    const nombre = ((r.nombre || '') + ' ' + (r.apellidos || '')).trim() || 'Solicitud de voluntariado';
    const iniciales = this._esc(((r.nombre || '')[0] || '') + ((r.apellidos || '')[0] || '')) || '?';
    const est = this.getEstado(r.id, surveyId) || 'pendiente';
    const label = est === 'en_proceso' ? 'En proceso' : 'Pendiente';
    const cls = est === 'en_proceso' ? 'revision' : 'pendiente';
    const email = this._voluntarioSolicitudCampo(r, 'email', 'Dirección de correo electrónico', 'Direccion de correo electronico');
    const telefono = this._voluntarioSolicitudCampo(r, 'Telefono / Whatsapp', 'Teléfono / Whatsapp', 'telefono', 'Telefono principal', 'Teléfono');
    const fecha = this._voluntarioSolicitudCampo(r, 'fecha_creacion', 'fecha_solicitud');
    const puedeEditar = typeof this.puedeEditar !== 'function' || this.puedeEditar('voluntarios');
    const acciones = puedeEditar
      ? `<button type="button" class="btn btn-primary btn-sm" data-action="aprobarVoluntarioDesdeRespuesta" data-arg0="${this._esc(r.id)}">${Icons.checkCircle} Aprobar y generar enlace</button>
         <button type="button" class="btn btn-outline-danger btn-sm" data-action="descartarVoluntarioRespuesta" data-arg0="${this._esc(r.id)}">${Icons.xCircle} Descartar</button>`
      : `<span class="chip-neutral">Solo lectura</span>`;
    this._showDetail(this._voluntariosPageId(), nombre, `
      <div class="responder-hero solicitud-hero">
        <div class="response-avatar solicitud-avatar" aria-hidden="true">${iniciales}</div>
        <div class="responder-hero-info">
          <div class="responder-hero-title">${this._esc(nombre)}</div>
          <div class="responder-hero-sub solicitud-contacto">
            ${email ? `<span class="solicitud-dato"><span class="solicitud-dato-label">Email</span>${this._esc(email)}</span>` : ''}
            ${telefono ? `<span class="solicitud-dato"><span class="solicitud-dato-label">Teléfono</span>${this._esc(telefono)}</span>` : ''}
            ${fecha ? `<span class="solicitud-dato"><span class="solicitud-dato-label">Recibida</span>${this._fmtFecha(fecha)}</span>` : ''}
          </div>
          <div class="animal-card-pills solicitud-hero-pills"><span class="estado-badge voluntario-estado ${cls}">${this._esc(label)}</span><span class="chip-neutral">Formulario de voluntariado</span></div>
        </div>
      </div>
      <div class="detail-actions-wrap">${acciones}</div>
      ${this._seccionesHtml(this._buildVoluntarioSolicitudSections(r))}
    `, 'voluntario-solicitud:' + r.id);
  },

  async aprobarVoluntarioDesdeRespuesta(responseId) {
    const surveyId = 'voluntariado-solicitud';
    const r = (this.responses[surveyId] || []).find(x => String(x.id) === String(responseId));
    if (!r) { this.showSnackbar('Solicitud no encontrada. Recarga la lista.', 'warning'); return; }
    const nombre = ((r.nombre || '') + ' ' + (r.apellidos || '')).trim();
    const pageId = this._voluntariosPageId();
    this._renderForm(pageId, `<div class="form-card" style="margin-bottom:16px"><h3>Aprobar solicitud e iniciar curso</h3>
      <form data-submit="saveAprobarVoluntarioDesdeRespuesta" data-sarg0="${this._esc(responseId)}">
        <p style="margin-top:0;color:var(--gray-600)">Se creará la ficha de voluntariado (si no existe) y se generará el enlace privado de curso. La solicitud quedará marcada como aprobada.</p>
        <div class="form-row"><div class="form-group"><label>Nombre</label><input type="text" value="${this._esc(nombre)}" disabled></div><div class="form-group"><label>Email</label><input type="text" value="${this._esc(r.email || '')}" disabled></div></div>
        <div class="form-row"><div class="form-group"><label for="vol-apr-dni">DNI/NIE *</label><input type="text" id="vol-apr-dni" value="${this._esc(r.dni || '')}" required><p style="font-size:var(--text-xs);color:var(--gray-500);margin:4px 0 0">La persona lo introducirá en la web para validar el enlace.</p></div><div class="form-group"><label for="vol-apr-seccion">Sección asignada</label><input type="text" id="vol-apr-seccion" placeholder="Ej: Perros"></div></div>
        <div class="form-group"><label for="vol-apr-area">Área de actividad</label><input type="text" id="vol-apr-area" placeholder="Ej: Paseos"></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="cancelForm" data-arg0="${pageId}">Cancelar</button><button type="submit" class="btn btn-primary">Aprobar y generar enlace</button></div>
      </form></div>`);
  },

  async saveAprobarVoluntarioDesdeRespuesta(e, responseId) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const surveyId = 'voluntariado-solicitud';
    const r = (this.responses[surveyId] || []).find(x => String(x.id) === String(responseId));
    if (!r) { this.showSnackbar('Solicitud no encontrada', 'warning'); finGuardar(); return; }
    const data = {
      response_id: responseId,
      nombre: r.nombre || '',
      apellidos: r.apellidos || '',
      email: r.email || '',
      dni_nie: (document.getElementById('vol-apr-dni')?.value || '').trim(),
      telefono: this._voluntarioSolicitudCampo(r, 'Telefono / Whatsapp', 'Teléfono / Whatsapp', 'telefono', 'Telefono principal', 'Teléfono'),
      fecha_nacimiento: r.fecha_nacimiento || '',
      localidad: this._voluntarioSolicitudCampo(r, 'Localidad / Municipio de residencia', 'ciudad', 'Pueblo o Ciudad', 'Ciudad', 'domicilio'),
      seccion_asignada: (document.getElementById('vol-apr-seccion')?.value || '').trim(),
      area_actividad: (document.getElementById('vol-apr-area')?.value || '').trim(),
      fecha_solicitud: r.fecha_creacion || ''
    };
    if (!data.dni_nie) { this.showSnackbar('El DNI/NIE es obligatorio para generar el enlace', 'warning'); finGuardar(); return; }
    let res;
    try { res = await API.aprobarVoluntarioDesdeForm1(data); }
    catch (err) { finGuardar(); this._snackErr(err, 'No se pudo aprobar la solicitud'); return; }
    finGuardar();
    const d = (res && res.data) || {};
    await this.setEstado(responseId, 'aprobada', surveyId);
    if (d.id) {
      await this._loadList('voluntarios', () => API.getVoluntarios(), true).catch(() => {});
      const v = this._byId(this.voluntarios, d.id);
      if (v) Object.assign(v, { estado: d.estado || 'PENDIENTE_CURSO', token_expira_en: d.token_expira_en || '', fase_enlace: 'curso' });
      this._ultimoEnlaceVoluntario = { id: d.id, url: d.url || '', expira: d.token_expira_en || '', fase: 'curso' };
      this.cancelForm(this._voluntariosPageId());
      await this.renderVoluntarios(this._voluntariosEl());
      this.showInfoModal('Solicitud aprobada · enlace de curso', this._enlaceVoluntarioHtml(v || { email: r.email, nombre: ((r.nombre||'')+' '+(r.apellidos||'')).trim() }, d.url || '', d.token_expira_en || '', 'curso', d));
    } else {
      this.cancelForm(this._voluntariosPageId());
      await this.renderVoluntarios(this._voluntariosEl());
    }
    const aviso = this._voluntarioResultadoEnvio(d, r.email || '');
    this.showSnackbar(aviso.ok === false ? 'Solicitud aprobada, pero ' + aviso.texto : 'Solicitud aprobada. ' + aviso.texto, aviso.ok === false ? 'warning' : 'success');
  },

  async descartarVoluntarioRespuesta(responseId) {
    const surveyId = 'voluntariado-solicitud';
    const r = (this.responses[surveyId] || []).find(x => String(x.id) === String(responseId));
    const nombre = r ? (((r.nombre || '') + ' ' + (r.apellidos || '')).trim() || r.email || 'esta solicitud') : 'esta solicitud';
    if (!(await this._confirm('¿Descartar la solicitud de ' + nombre + '? Ya no se mostrará en el listado.', 'Descartar solicitud', 'Descartar'))) return;
    const ok = await this.setEstado(responseId, 'descartada', surveyId);
    if (!ok) { this.showSnackbar('No se pudo descartar la solicitud', 'error'); return; }
    await this.renderVoluntarios(this._voluntariosEl());
    this.showSnackbar('Solicitud descartada', 'success');
  },

  _enlaceVoluntarioHtml(v, url, expira, fase, envio) {
    const mensaje = this._voluntarioMensajeAlta(v, url, expira, fase);
    const cuerpo = encodeURIComponent(mensaje);
    const esCompromiso = String(fase || '').toLowerCase() === 'compromiso';
    const asunto = encodeURIComponent((esCompromiso ? 'Compromiso de voluntariado' : 'Curso de voluntariado') + ' · Grupo Nebak');
    const wa = 'https://wa.me/?text=' + cuerpo;
    return `${this._voluntarioEnvioEstadoHtml(envio)}<p style="margin-top:0">Copia el mensaje y envíalo a <b>${this._esc(v.email || 'la persona')}</b>. El enlace es personal: incluye su DNI firmado y caduca.</p>
      <textarea id="vol-enlace-texto" readonly rows="9" style="width:100%;font-family:monospace;font-size:.8rem;padding:10px;border:1px solid var(--gray-200);border-radius:8px">${this._esc(mensaje)}</textarea>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button type="button" class="btn btn-primary btn-sm" data-action="copiarTextoVoluntario">Copiar mensaje</button>
        <a class="btn btn-outline-green btn-sm" href="mailto:${this._esc(v.email || '')}?subject=${asunto}&body=${cuerpo}">Enviar por email</a>
        <a class="btn btn-outline-green btn-sm" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>
      </div>
      <p style="margin:12px 0 0;font-size:.8rem;color:var(--gray-500)">${expira ? 'Caduca el ' + this._esc(this._fmtFecha(expira)) + '. ' : ''}<a href="${this._esc(url)}" target="_blank" rel="noopener">Abrir enlace</a> (no lo compartas: identifica a la persona).</p>`;
  },

  verEnlaceVoluntario(id) {
    const e = this._ultimoEnlaceVoluntario;
    if (!e || String(e.id) !== String(id)) { this.showSnackbar('Genera el enlace para verlo aquí', 'warning'); return; }
    this.showInfoModal('Enlace de ' + (e.fase === 'compromiso' ? 'compromiso' : 'curso'), this._enlaceVoluntarioHtml(this._byId(this.voluntarios, id) || {}, e.url, e.expira, e.fase));
  },

  _copiarAlPortapapeles(texto) {
    return new Promise(resolve => {
      const legacy = () => {
        let ta = null;
        try {
          ta = document.createElement('textarea');
          ta.value = String(texto || '');
          ta.setAttribute('readonly', '');
          ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
          document.body.appendChild(ta);
          ta.select();
          const ok = document.execCommand && document.execCommand('copy');
          if (ta.parentNode) ta.parentNode.removeChild(ta);
          resolve(!!ok);
        } catch (err) {
          if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
          resolve(false);
        }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(String(texto || '')).then(() => resolve(true)).catch(legacy);
      } else legacy();
    });
  },

  async reenviarEmailVoluntario(id, tipo) {
    const v = this._byId(this.voluntarios, id);
    if (!v) { this.showSnackbar('Ficha no encontrada', 'warning'); return; }
    const fase = String(tipo || this._voluntarioFaseEnlace(v) || '').toLowerCase() === 'compromiso' ? 'compromiso' : 'curso';
    let res;
    try { res = await API.enlaceVoluntario(id, fase, true); }
    catch (err) { this._snackErr(err, 'No se pudo enviar el email'); return; }
    const d = (res && res.data) || {};
    if (d.token_expira_en) v.token_expira_en = d.token_expira_en;
    if (d.fase) v.fase_enlace = d.fase;
    if (d.renovado) v.token_alta = 'activo';
    this._ultimoEnlaceVoluntario = { id, url: d.url || '', expira: d.token_expira_en || '', fase };
    if (d.email_enviado) {
      this.showSnackbar('Email de ' + fase + ' enviado a ' + (d.email_to || v.email || 'la persona'), 'success');
      return;
    }
    this.showInfoModal('Enlace de ' + fase, this._enlaceVoluntarioHtml(v, d.url || '', d.token_expira_en || '', fase, d));
    this.showSnackbar('No se pudo enviar el email. Copia el enlace y envíalo a mano.', 'warning');
  },

  async copiarEnlaceVoluntario(id, tipo) {
    const v = this._byId(this.voluntarios, id);
    if (!v) { this.showSnackbar('Ficha no encontrada', 'warning'); return; }
    const fase = String(tipo || this._voluntarioFaseEnlace(v) || '').toLowerCase() === 'compromiso' ? 'compromiso' : 'curso';
    let res;
    try { res = await API.enlaceVoluntario(id, fase, false); }
    catch (err) { this._snackErr(err, 'No se pudo obtener el enlace'); return; }
    const d = (res && res.data) || {};
    if (!d.url) { this.showSnackbar('El backend no devolvió el enlace', 'warning'); return; }
    if (d.token_expira_en) v.token_expira_en = d.token_expira_en;
    if (d.fase) v.fase_enlace = d.fase;
    if (d.renovado) v.token_alta = 'activo';
    this._ultimoEnlaceVoluntario = { id, url: d.url, expira: d.token_expira_en || '', fase };
    const copiado = await this._copiarAlPortapapeles(d.url);
    this.showInfoModal('Enlace de ' + fase, this._enlaceVoluntarioHtml(v, d.url, d.token_expira_en || '', fase, d));
    this.showSnackbar(copiado ? 'Enlace de ' + fase + ' copiado' : 'No se pudo copiar automáticamente; usa el mensaje del cuadro', copiado ? 'success' : 'warning');
  },

  copiarTextoVoluntario() {
    const ta = document.getElementById('vol-enlace-texto');
    if (!ta) return;
    const ok = () => this.showSnackbar('Mensaje copiado', 'success');
    const legacy = () => {
      try { ta.focus(); ta.select(); document.execCommand('copy'); ok(); }
      catch (err) { this.showSnackbar('No se pudo copiar; selecciona el texto a mano', 'warning'); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ta.value).then(ok).catch(legacy);
    } else legacy();
  },

  async validarCursoVoluntario(id) {
    if (!(await this._confirm('¿Dar por válido el documento de curso? Se abrirá la fase de compromiso y se generará un enlace nuevo.', 'Validar curso', 'Validar curso'))) return;
    let res;
    try { res = await API.validarCursoVoluntario(id); }
    catch (err) { this._snackErr(err, 'No se pudo validar el curso'); return; }
    const d = (res && res.data) || {};
    const v = this._byId(this.voluntarios, id);
    if (v) Object.assign(v, {
      estado: d.estado || 'PENDIENTE_COMPROMISO',
      curso_validado_at: d.curso_validado_at || new Date().toISOString(),
      fase_enlace: 'compromiso',
      token_alta: 'activo',
      token_expira_en: d.token_expira_en || ''
    });
    this._ultimoEnlaceVoluntario = { id, url: d.url || '', expira: d.token_expira_en || '', fase: 'compromiso' };
    const aviso = this._voluntarioResultadoEnvio(d, (v && v.email) || '');
    this.viewVoluntario(id);
    this.showInfoModal('Curso validado · enlace de compromiso', this._enlaceVoluntarioHtml(v || {}, d.url || '', d.token_expira_en || '', 'compromiso', d));
    this.showSnackbar(aviso.ok === false ? 'Curso validado, pero ' + aviso.texto : 'Curso validado. ' + aviso.texto, aviso.ok === false ? 'warning' : 'success');
  },

  async validarCompromisoVoluntario(id) {
    if (!(await this._confirm('¿Validar el documento de compromiso y marcar a esta persona como voluntaria ACTIVA?', 'Validar compromiso', 'Activar voluntariado'))) return;
    let res;
    try { res = await API.validarCompromisoVoluntario(id); }
    catch (err) { this._snackErr(err, 'No se pudo validar el compromiso'); return; }
    const d = (res && res.data) || {};
    const v = this._byId(this.voluntarios, id);
    if (v) Object.assign(v, {
      estado: 'ACTIVO',
      fecha_alta: d.fecha_alta || new Date().toISOString().slice(0, 10),
      compromiso_validado_at: d.compromiso_validado_at || new Date().toISOString(),
      // El backend emite el carnet en esta misma validación; se conserva para
      // que el email y el PNG usen el identificador ya guardado.
      carnet_id: d.carnet_id || v.carnet_id || '',
      carnet_emitido_en: d.carnet_emitido_en || v.carnet_emitido_en || '',
      token_alta: '',
      token_expira_en: '',
      fase_enlace: ''
    });
    this._ultimoEnlaceVoluntario = null;
    if (v) {
      await this._asegurarCarnetVoluntario(v);
      this.viewVoluntario(id);
      this.showSnackbar('Compromiso validado: alta activa. Preparando el carnet...', 'success');
      await this.enviarCarnetVoluntario(id, { auto: true, repintar: false });
      this.viewVoluntario(id);
    } else {
      this.viewVoluntario(id);
      this.showSnackbar('Compromiso validado: alta activa', 'success');
    }
  },

  async confirmarVoluntario(id) {
    return this.validarCompromisoVoluntario(id);
  },

  _voluntarioEsActivo(v) {
    return String((v && v.estado) || '').toUpperCase() === 'ACTIVO';
  },

  // Garantiza que el voluntario tenga un identificador opaco de carnet. Se
  // persiste con el CRUD existente; si el backend aun no conoce las columnas,
  // el carnet se puede ver y descargar igualmente en esta sesion.
  async _asegurarCarnetVoluntario(v, opts) {
    if (!v) return null;
    const cambios = {};
    if (!v.carnet_id) {
      v.carnet_id = (typeof CarnetGenerator !== 'undefined' && CarnetGenerator.generateCarnetId)
        ? CarnetGenerator.generateCarnetId('Voluntario')
        : 'GN-VOLUNTARIO-' + new Date().getFullYear() + '-' + Math.random().toString(36).slice(2, 10).toUpperCase();
      cambios.carnet_id = v.carnet_id;
    }
    if (!v.carnet_emitido_en) {
      v.carnet_emitido_en = new Date().toISOString();
      cambios.carnet_emitido_en = v.carnet_emitido_en;
    }
    if (Object.keys(cambios).length && !(opts && opts.sinGuardar)) {
      try {
        const res = await API.updateVoluntario(v.id, cambios);
        const d = (res && res.data) || {};
        if (d.carnet_id) v.carnet_id = d.carnet_id;
        if (d.carnet_emitido_en) v.carnet_emitido_en = d.carnet_emitido_en;
      } catch (err) { /* se muestra igualmente con el ID de esta sesion */ }
    }
    return v;
  },

  async showCarnetVoluntario(id) {
    const v = this._byId(this.voluntarios, id);
    if (!v) { this.showSnackbar('Ficha no encontrada', 'warning'); return; }
    await this._asegurarCarnetVoluntario(v);
    if (typeof CarnetGenerator === 'undefined') { this.showSnackbar('No se pudo cargar el generador de carnets', 'error'); return; }
    CarnetGenerator.showCarnetModal(v, { perfil: 'voluntario', activo: this._voluntarioEsActivo(v) });
  },

  async descargarCarnetVoluntario(id) {
    const v = this._byId(this.voluntarios, id);
    if (!v) { this.showSnackbar('Ficha no encontrada', 'warning'); return; }
    await this._asegurarCarnetVoluntario(v);
    if (typeof CarnetGenerator === 'undefined' || !CarnetGenerator.downloadCarnet) return;
    await CarnetGenerator.downloadCarnet(v, { perfil: 'voluntario', activo: this._voluntarioEsActivo(v) });
    this.showSnackbar('Carnet descargado', 'success');
  },

  async enviarCarnetVoluntario(id, opts) {
    const v = this._byId(this.voluntarios, id);
    if (!v) { this.showSnackbar('Ficha no encontrada', 'warning'); return false; }
    if (!this._voluntarioEsActivo(v)) { this.showSnackbar('Solo se puede enviar el carnet a un voluntario activo', 'warning'); return false; }
    if (!v.email) { this.showSnackbar('La ficha no tiene email', 'warning'); return false; }
    await this._asegurarCarnetVoluntario(v);
    if (typeof CarnetGenerator === 'undefined' || !CarnetGenerator.carnetDataUrl) {
      this.showSnackbar('No se pudo generar el carnet', 'error'); return false;
    }
    let dataUrl;
    try {
      dataUrl = await CarnetGenerator.carnetDataUrl(v, { perfil: 'voluntario', activo: true });
    } catch (err) { this._snackErr(err, 'No se pudo generar el carnet'); return false; }
    let res;
    try { res = await API.enviarCarnetVoluntario(v.id, dataUrl); }
    catch (err) {
      const auto = !!(opts && opts.auto);
      this.showInfoModal('Carnet de ' + (v.nombre || 'voluntario/a'), this._carnetVoluntarioFallbackHtml(v));
      this.showSnackbar(auto ? 'Alta completada. No se pudo enviar el carnet automaticamente; descargalo y envialo por email.' : 'No se pudo enviar el carnet: ' + this._errMsg(err), 'warning');
      return false;
    }
    const d = (res && res.data) || {};
    if (d.email_enviado) {
      v.carnet_enviado_email_en = d.enviado_en || new Date().toISOString();
      if (d.carnet_id) v.carnet_id = d.carnet_id;
      this.showSnackbar('Carnet enviado por email a ' + (d.email_to || v.email), 'success');
      if (!(opts && opts.repintar === false)) this.viewVoluntario(v.id);
      return true;
    }
    this.showInfoModal('Carnet de ' + (v.nombre || 'voluntario/a'), this._carnetVoluntarioFallbackHtml(v));
    this.showSnackbar('No se pudo enviar el email del carnet. Descargalo y envialo a mano.', 'warning');
    return false;
  },

  _carnetVoluntarioFallbackHtml(v) {
    return `<p style="margin-top:0">No se pudo enviar el carnet por email. Puedes descargar la imagen y enviarla desde tu correo.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-primary btn-sm" data-action="descargarCarnetVoluntario" data-arg0="${this._esc(v.id)}">${Icons.download} Descargar PNG</button>
        <button type="button" class="btn btn-outline-green btn-sm" data-action="showCarnetVoluntario" data-arg0="${this._esc(v.id)}">${Icons.eye} Ver carnet</button>
      </div>`;
  },

  _voluntarioCarnetHtml(v) {
    const activo = this._voluntarioEsActivo(v);
    if (!activo && !v.carnet_id) return '';
    const puede = typeof this.puedeEditar !== 'function' || this.puedeEditar('voluntarios');
    const id = v.carnet_id || 'Se generara al activar';
    const emitido = v.carnet_emitido_en ? this._fmtFecha(v.carnet_emitido_en) : '-';
    const enviado = v.carnet_enviado_email_en ? this._fmtFecha(v.carnet_enviado_email_en) : 'No enviado';
    const acciones = [];
    if (puede) {
      acciones.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="showCarnetVoluntario" data-arg0="${this._esc(v.id)}">${Icons.eye} Ver carnet</button>`);
      acciones.push(`<button type="button" class="btn btn-outline-green btn-sm" data-action="descargarCarnetVoluntario" data-arg0="${this._esc(v.id)}">${Icons.download} Descargar PNG</button>`);
      if (activo) acciones.push(`<button type="button" class="btn btn-primary btn-sm" data-action="enviarCarnetVoluntario" data-arg0="${this._esc(v.id)}">${Icons.mail} ${v.carnet_enviado_email_en ? 'Reenviar' : 'Enviar'} por email</button>`);
    }
    return `<div class="detail-section"><div class="detail-section-title">Carnet de voluntario/a</div>
      <div class="detail-field"><div class="detail-question">ID del carnet</div><div class="detail-answer" style="font-family:monospace;font-size:13px">${this._esc(id)}</div></div>
      <div class="detail-field"><div class="detail-question">Emitido</div><div class="detail-answer">${this._esc(emitido)}</div></div>
      <div class="detail-field"><div class="detail-question">Ultimo envio por email</div><div class="detail-answer">${this._esc(enviado)}</div></div>
      <div class="detail-actions-wrap" style="margin-top:8px">${acciones.join('')}</div>
    </div>`;
  },

  // ==================== LECTOR QR DE CARNETS ====================
  // Resuelve el codigo contra las listas ya cargadas del gestor. El QR solo
  // lleva el identificador opaco del carnet; aqui se traduce a tipo y estado.
  // No se expone ningun dato personal mas alla de lo que ya ve el gestor.

  _qrNormalizarCodigo(valor) {
    return String(valor == null ? '' : valor).trim().replace(/\s+/g, '').toUpperCase();
  },

  _qrBuscarEnListas(codigo, socios, voluntarios) {
    const code = this._qrNormalizarCodigo(codigo);
    if (!code) return null;
    const coincide = (p) => {
      if (!p) return false;
      const carnet = this._qrNormalizarCodigo(p.carnet_id);
      const id = this._qrNormalizarCodigo(p.id);
      return (carnet && carnet === code) || (id && id === code);
    };
    const socio = (socios || []).find(coincide);
    if (socio) {
      const estado = typeof this._socioEstado === 'function' ? this._socioEstado(socio) : String(socio.estado || '').toUpperCase();
      return { tipo: 'socio', persona: socio, estado, activo: String(estado).toUpperCase() === 'ACTIVO' };
    }
    const voluntario = (voluntarios || []).find(coincide);
    if (voluntario) {
      const estado = String(voluntario.estado || '').toUpperCase();
      return { tipo: 'voluntario', persona: voluntario, estado, activo: estado === 'ACTIVO' };
    }
    return null;
  },

  async _qrResolverCodigo(codigo) {
    const code = this._qrNormalizarCodigo(codigo);
    if (!code) return null;
    this._qrUltimaCargaFallida = false;
    const puedeSocios = typeof this.puedeAccederPagina !== 'function' || this.puedeAccederPagina('socios');
    const puedeVol = typeof this.puedeAccederPagina !== 'function' || this.puedeAccederPagina('voluntarios');
    const cargas = [];
    if (puedeSocios && !(this._loaded && this._loaded.socios)) {
      cargas.push((typeof this._ensureListas === 'function'
        ? this._ensureListas(['socios'], true)
        : Promise.resolve()).catch(() => { this._qrUltimaCargaFallida = true; }));
    }
    if (puedeVol && !(this._loaded && this._loaded.voluntarios)) {
      // Carga directa: la página de voluntarios usa _loadList y _ensureListas
      // puede no traerla en despliegues antiguos del bundle.
      const cargarVol = async () => {
        if (typeof this._loadList === 'function' && typeof API !== 'undefined' && API.getVoluntarios) {
          await this._loadList('voluntarios', () => API.getVoluntarios(), true);
          return;
        }
        if (typeof this._ensureListas === 'function') {
          await this._ensureListas(['voluntarios'], true);
        }
      };
      cargas.push(cargarVol().catch(() => { this._qrUltimaCargaFallida = true; }));
    }
    if (cargas.length) await Promise.all(cargas);
    // Si aun no hay datos cargados (fallo de red), no confundir con "no existe".
    if ((puedeSocios && !(this._loaded && this._loaded.socios)) || (puedeVol && !(this._loaded && this._loaded.voluntarios))) {
      this._qrUltimaCargaFallida = true;
    }
    return this._qrBuscarEnListas(code,
      puedeSocios ? (this.socios || []) : [],
      puedeVol ? (this.voluntarios || []) : []);
  },

  abrirLectorQR() {
    const puedeSocios = typeof this.puedeAccederPagina !== 'function' || this.puedeAccederPagina('socios');
    const puedeVol = typeof this.puedeAccederPagina !== 'function' || this.puedeAccederPagina('voluntarios');
    if (!puedeSocios && !puedeVol) {
      this.showSnackbar('Tu rol no puede consultar carnets', 'warning');
      return;
    }
    this.cerrarLectorQR();
    const modal = document.createElement('div');
    modal.id = 'qr-modal';
    modal.className = 'modal-overlay qr-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'qr-modal-title');
    modal.innerHTML = `
      <div class="modal-box qr-box">
        <div class="modal-header">
          <h3 id="qr-modal-title">Escanear carnet</h3>
          <button type="button" class="btn-icon modal-close" title="Cerrar" aria-label="Cerrar lector QR" data-action="cerrarLectorQR">${typeof Icons !== 'undefined' && Icons.x ? Icons.x : '&times;'}</button>
        </div>
        <div class="modal-body qr-body">
          <div class="qr-layout">
            <div class="qr-camera-panel">
              <div class="qr-video-wrap">
                <video id="qr-video" class="qr-video" playsinline muted autoplay></video>
                <div class="qr-frame" aria-hidden="true"></div>
              </div>
              <p id="qr-status" class="qr-status" role="status" aria-live="polite">Solicitando permiso de camara...</p>
            </div>
            <div class="qr-side-panel">
              <form class="qr-manual" data-submit="qrResolverManual">
                <label for="qr-manual">Introduce el codigo del carnet</label>
                <div class="qr-manual-row">
                  <input type="text" id="qr-manual" class="qr-manual-input" placeholder="GN-SOCIO-2026-..." autocomplete="off" spellcheck="false" />
                  <button type="submit" class="btn btn-primary btn-sm">Buscar</button>
                </div>
                <p class="qr-hint">Tambien puedes escribir el ID que aparece bajo el QR.</p>
              </form>
              <div id="qr-resultado" class="qr-resultado" aria-live="polite"></div>
            </div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => { if (e.target === modal) this.cerrarLectorQR(); });
    if (typeof this._modalScrollLock === 'function') this._modalScrollLock(true);
    if (typeof this._modalPush === 'function') this._modalPush('qr-modal');
    if (typeof this._modalCaptureFocus === 'function') this._modalCaptureFocus('qr-modal');
    if (typeof this._focusModal === 'function') this._focusModal(modal);
    this._qrIniciarCamara();
  },

  cerrarLectorQR() {
    this._qrDetenerCamara();
    const modal = document.getElementById('qr-modal');
    if (modal) modal.remove();
    if (typeof this._modalScrollLock === 'function') this._modalScrollLock(false);
    if (typeof this._modalRemove === 'function') this._modalRemove('qr-modal');
    if (typeof this._modalRestoreFocus === 'function') this._modalRestoreFocus('qr-modal');
    this._qrResolviendo = false;
    this._qrConfirmacion = null;
  },

  _qrEstado(texto, tipo) {
    const el = document.getElementById('qr-status');
    if (!el) return;
    el.textContent = texto;
    el.className = 'qr-status' + (tipo ? ' qr-status--' + tipo : '');
  },

  _qrDetenerCamara() {
    if (this._qrTimer) { clearInterval(this._qrTimer); this._qrTimer = null; }
    if (this._qrStream && this._qrStream.getTracks) {
      try { this._qrStream.getTracks().forEach(t => t.stop()); } catch (err) { /* ignore */ }
    }
    this._qrStream = null;
    this._qrDetector = null;
    this._qrEscaneando = false;
    const video = document.getElementById('qr-video');
    if (video) {
      try { video.pause(); } catch (e) { /* ignore */ }
      try { video.srcObject = null; } catch (e2) { /* ignore */ }
    }
  },

  async _qrIniciarCamara() {
    this._qrDetenerCamara();
    this._qrConfirmacion = null;
    const video = document.getElementById('qr-video');
    if (!video) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this._qrEstado('Este navegador no permite usar la camara. Escribe el codigo del carnet.', 'warning');
      return;
    }
    try {
      this._qrStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    } catch (err) {
      this._qrEstado('No se pudo acceder a la camara. Revisa los permisos o escribe el codigo del carnet.', 'warning');
      return;
    }
    if (!document.getElementById('qr-modal')) { this._qrDetenerCamara(); return; }
    video.srcObject = this._qrStream;
    try { await video.play(); } catch (err) { /* algunos navegadores requieren gesto */ }
    this._qrEstado('Apunta al QR del carnet.', 'ok');

    const soporta = typeof window !== 'undefined' && 'BarcodeDetector' in window;
    if (soporta) {
      try {
        const formatos = typeof window.BarcodeDetector.getSupportedFormats === 'function'
          ? await window.BarcodeDetector.getSupportedFormats()
          : ['qr_code'];
        if (!formatos || formatos.indexOf('qr_code') === -1) throw new Error('sin qr_code');
        this._qrDetector = new window.BarcodeDetector({ formats: ['qr_code'] });
        this._qrTimer = setInterval(() => this._qrEscanearFrame(), 320);
        return;
      } catch (err) { this._qrDetector = null; }
    }
    const ok = await this._qrCargarJsQR();
    if (!ok) {
      this._qrEstado('El escaner no esta disponible en este navegador. Escribe el codigo del carnet.', 'warning');
      return;
    }
    this._qrTimer = setInterval(() => this._qrEscanearFrame(), 320);
  },

  _qrEscanearFrame() {
    if (this._qrEscaneando) return;
    const video = document.getElementById('qr-video');
    if (!video || !video.videoWidth) return;
    this._qrEscaneando = true;
    const fin = () => { this._qrEscaneando = false; };
    const detectado = (raw) => {
      fin();
      if (raw) this._qrProcesarDeteccion(raw);
    };
    if (this._qrDetector) {
      this._qrDetector.detect(video).then((codes) => {
        if (codes && codes.length && codes[0].rawValue) detectado(codes[0].rawValue);
        else fin();
      }).catch(fin);
      return;
    }
    if (typeof jsQR !== 'function') { fin(); return; }
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      if (code && code.data) detectado(code.data);
      else fin();
    } catch (err) { fin(); }
  },

  async _qrCargarJsQR() {
    if (typeof jsQR === 'function') return true;
    if (this._qrJsQR) return this._qrJsQR;
    this._qrJsQR = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
      s.async = true;
      s.onload = () => resolve(typeof jsQR === 'function');
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
    return this._qrJsQR;
  },

  // Un QR puede leerse mal en un fotograma suelto. Antes de consultar el
  // carnet se exige el mismo código varias veces en una ventana corta y se
  // descartan lecturas que no tengan forma de identificador de carnet.
  _qrCodigoValido(codigo) {
    const code = this._qrNormalizarCodigo(codigo);
    if (!code || code.length < 4 || code.length > 120) return false;
    return /^[A-Z0-9._:-]+$/.test(code);
  },

  _qrProcesarDeteccion(raw) {
    if (this._qrResolviendo) return;
    const codigo = this._qrNormalizarCodigo(raw);
    if (!this._qrCodigoValido(codigo)) {
      this._qrConfirmacion = null;
      this._qrEstado('QR detectado, pero no parece un carnet. Acércalo y evita reflejos.', 'warning');
      return;
    }
    const ahora = Date.now();
    const conf = this._qrConfirmacion;
    if (conf && conf.codigo === codigo && (ahora - conf.desde) <= 1500) {
      conf.veces += 1;
      if (conf.veces >= 3 && (ahora - conf.desde) >= 600) {
        this._qrConfirmacion = null;
        this._qrOnDetected(codigo, { confirmado: true });
        return;
      }
    } else {
      this._qrConfirmacion = { codigo, veces: 1, desde: ahora };
    }
    this._qrEstado('QR detectado. Mantén la cámara quieta para confirmarlo...', 'ok');
  },

  async _qrOnDetected(raw, opts) {
    if (this._qrResolviendo) return;
    const codigo = this._qrNormalizarCodigo(raw);
    if (!codigo) return;
    this._qrResolviendo = true;
    this._qrDetenerCamara();
    this._qrEstado(opts && opts.manual ? 'Buscando el carnet...' : 'QR confirmado. Comprobando el carnet...', 'ok');
    let res = null;
    let errCarga = false;
    try { res = await this._qrResolverCodigo(codigo); errCarga = !!this._qrUltimaCargaFallida; }
    catch (err) { res = null; errCarga = true; }
    this._qrResolviendo = false;
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate(80); } catch (e) { /* ignore */ }
    }
    this._qrMostrarResultado(res, codigo, { cargaFallida: errCarga && !res });
  },

  _qrMostrarResultado(res, codigo, opts) {
    const cont = document.getElementById('qr-resultado');
    if (!cont) return;
    if (!res) {
      if (opts && opts.cargaFallida) {
        this._qrEstado('No se pudieron cargar los datos.', 'warning');
        cont.innerHTML = `<div class="qr-result-card qr-result-card--warning">
          <div class="qr-result-icon">${Icons.alertTriangle}</div>
          <div class="qr-result-info">
            <div class="qr-result-nombre">No se pudo comprobar el carnet</div>
            <p>No se han podido cargar los datos de socios/voluntarios. Revisa la conexión y vuelve a intentarlo.</p>
            <code class="qr-result-id">${this._esc(codigo || '')}</code>
          </div>
        </div>
        <div class="qr-result-actions"><button type="button" class="btn btn-outline-green btn-sm" data-action="qrEscanearOtro">Reintentar</button></div>`;
        return;
      }
      this._qrEstado('Carnet no encontrado.', 'error');
      cont.innerHTML = `<div class="qr-result-card qr-result-card--error">
        <div class="qr-result-icon">${Icons.alertTriangle}</div>
        <div class="qr-result-info">
          <div class="qr-result-nombre">Carnet no encontrado</div>
          <p>El QR se ha leído correctamente, pero no corresponde a ningún socio ni voluntario.</p>
          <code class="qr-result-id">${this._esc(codigo || '')}</code>
        </div>
      </div>
      <div class="qr-result-actions"><button type="button" class="btn btn-outline-green btn-sm" data-action="qrEscanearOtro">Escanear otro</button></div>`;
      return;
    }
    const p = res.persona || {};
    const tipoLabel = res.tipo === 'socio' ? 'Socio' : 'Voluntario';
    const estadoLabel = res.tipo === 'socio'
      ? (typeof this._socioEstadoInfo === 'function' ? this._socioEstadoInfo(res.estado).label : res.estado)
      : (typeof this._voluntarioEstadoInfo === 'function' ? this._voluntarioEstadoInfo(res.estado).label : res.estado);
    const activo = !!res.activo;
    const dni = String((p && (p.dni_nie || p.dni || p.nif)) || '').trim();
    const nombre = String((p && p.nombre) || '').trim() || 'Sin nombre';
    this._qrEstado(activo ? 'Carnet valido y activo.' : 'Carnet valido, pero no esta activo.', activo ? 'ok' : 'warning');
    const ficha = res.tipo === 'socio'
      ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="qrAbrirFicha" data-arg0="socio" data-arg1="${this._esc(p.id)}">${Icons.eye} Ver ficha</button>`
      : `<button type="button" class="btn btn-outline-green btn-sm" data-action="qrAbrirFicha" data-arg0="voluntario" data-arg1="${this._esc(p.id)}">${Icons.eye} Ver ficha</button>`;
    cont.innerHTML = `<div class="qr-result-card ${activo ? 'qr-result-card--ok' : 'qr-result-card--warning'}">
      <div class="qr-result-icon">${activo ? Icons.checkCircle : Icons.alertTriangle}</div>
      <div class="qr-result-info">
        <div class="qr-result-tipo">${tipoLabel}</div>
        <div class="qr-result-nombre">${this._esc(nombre)}</div>
        <div class="qr-result-dato"><span class="qr-result-dato-label">DNI/NIE</span><span class="qr-result-dato-value">${dni ? this._esc(dni) : 'No disponible'}</span></div>
        <div class="qr-result-estado"><span class="estado-badge ${activo ? 'aprobada' : 'descartada'}">${this._esc(estadoLabel)}</span><span class="qr-result-activo">${activo ? 'Activo' : 'No activo'}</span></div>
        <code class="qr-result-id">${this._esc(p.carnet_id || p.id || '')}</code>
      </div>
    </div>
    <div class="qr-result-actions">${ficha}<button type="button" class="btn btn-outline-green btn-sm" data-action="qrEscanearOtro">Escanear otro</button></div>`;
  },

  qrResolverManual(e) {
    if (e && e.preventDefault) e.preventDefault();
    const input = document.getElementById('qr-manual');
    const valor = input ? input.value : '';
    const codigo = this._qrNormalizarCodigo(valor);
    if (!codigo) { this._qrEstado('Escribe un codigo de carnet.', 'warning'); return; }
    if (!this._qrCodigoValido(codigo)) { this._qrEstado('El codigo no parece un carnet.', 'warning'); return; }
    this._qrOnDetected(codigo, { manual: true });
  },

  qrEscanearOtro() {
    this._qrResolviendo = false;
    this._qrConfirmacion = null;
    const cont = document.getElementById('qr-resultado');
    if (cont) cont.innerHTML = '';
    const input = document.getElementById('qr-manual');
    if (input) input.value = '';
    this._qrEstado('Apunta al QR del carnet.', 'ok');
    this._qrIniciarCamara();
  },

  qrAbrirFicha(tipo, id) {
    this.cerrarLectorQR();
    if (tipo === 'socio') {
      if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina('socios')) { this.showSnackbar('Sin permiso para ver la ficha', 'warning'); return; }
      location.hash = 'socios';
      setTimeout(() => this.viewSocio(id), 80);
    } else {
      if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina('voluntarios')) { this.showSnackbar('Sin permiso para ver la ficha', 'warning'); return; }
      location.hash = 'voluntarios';
      setTimeout(() => this.viewVoluntario(id), 80);
    }
  },

  async solicitarDocumentoVoluntario(id, tipo) {
    const fase = String(tipo || '').toLowerCase() === 'compromiso' ? 'compromiso' : 'curso';
    const v = this._byId(this.voluntarios, id);
    if (!v) { this.showSnackbar('Ficha no encontrada', 'warning'); return; }
    const esCurso = fase === 'curso';
    const etiqueta = esCurso ? 'curso' : 'compromiso';
    const fileId = esCurso ? v.file_id_doc_formacion : v.file_id_doc_compromiso;
    if (fileId) {
      const ok = await this._confirm(
        'Se archivará el documento de ' + etiqueta + ' ya subido y se pedirá uno nuevo. La persona no podrá volver a subirlo hasta que reciba el enlace. ¿Continuar?',
        'Pedir de nuevo el ' + etiqueta,
        'Archivar y pedir de nuevo'
      );
      if (!ok) return;
    }
    let res;
    try { res = await API.solicitarDocumentoVoluntario(id, fase); }
    catch (err) { this._snackErr(err, 'No se pudo generar el enlace'); return; }
    const d = (res && res.data) || {};
    if (v) {
      Object.assign(v, {
        estado: d.estado || (esCurso ? 'PENDIENTE_CURSO' : 'PENDIENTE_COMPROMISO'),
        fase_enlace: fase,
        token_alta: 'activo',
        token_expira_en: d.token_expira_en || ''
      });
      if (esCurso) Object.assign(v, { url_doc_formacion_firmado: '', file_id_doc_formacion: '', curso_doc_subido_at: '', curso_validado_at: '' });
      else Object.assign(v, { url_doc_compromiso_firmado: '', file_id_doc_compromiso: '', compromiso_doc_subido_at: '', compromiso_validado_at: '' });
    }
    this._ultimoEnlaceVoluntario = { id, url: d.url || '', expira: d.token_expira_en || '', fase };
    this.viewVoluntario(id);
    this.showInfoModal('Enlace de ' + etiqueta + ' generado', this._enlaceVoluntarioHtml(v || {}, d.url || '', d.token_expira_en || '', fase));
    this.showSnackbar(fileId ? 'Documento archivado; enlace nuevo generado' : 'Enlace de ' + etiqueta + ' generado', 'success');
  },

  async subirDocumentoVoluntarioManual(input, id, tipo) {
    const file = (input && input.files && input.files[0]) || null;
    if (input) input.value = '';
    if (!file) return;
    const fase = String(tipo || '').toLowerCase() === 'compromiso' ? 'compromiso' : 'curso';
    const v = this._byId(this.voluntarios, id);
    if (!v) { this.showSnackbar('Ficha no encontrada', 'warning'); return; }
    const esPdf = /application\/pdf/i.test(file.type || '') || /\.pdf$/i.test(file.name || '');
    const esImagen = /^image\//i.test(file.type || '') || /\.(jpe?g|png|webp)$/i.test(file.name || '');
    if (!esPdf && !esImagen) { this.showSnackbar('Adjunta el documento en PDF o una imagen', 'warning'); return; }
    if (file.size > 5 * 1024 * 1024) { this.showSnackbar('El archivo supera el máximo de 5 MB', 'warning'); return; }
    const actual = fase === 'compromiso' ? v.file_id_doc_compromiso : v.file_id_doc_formacion;
    if (actual) {
      const ok = await this._confirm(
        'Ya hay un documento de ' + fase + ' subido. ¿Sustituirlo? El anterior se archivará.',
        'Sustituir documento',
        'Sustituir'
      );
      if (!ok) return;
    }
    const key = 'vol-doc:' + id + ':' + fase;
    if (!this._busyStart(key)) return;
    this.showLoading();
    try {
      const base64 = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || '').replace(/^data:[^,]*,/, ''));
        r.onerror = () => reject(new Error('No se pudo leer el archivo'));
        r.readAsDataURL(file);
      });
      const res = await API.subirDocumentoVoluntarioGestor(id, fase, base64, file.name || (fase + '.pdf'), file.type || 'application/pdf');
      const d = (res && res.data) || {};
      if (!d.fileId) throw new Error(d.error || 'El servidor no devolvió el archivo');
      const ahora = d.subido_en || new Date().toISOString();
      if (fase === 'compromiso') {
        Object.assign(v, {
          estado: d.estado || 'COMPROMISO_PENDIENTE_VALIDACION',
          file_id_doc_compromiso: d.fileId,
          url_doc_compromiso_firmado: d.url || v.url_doc_compromiso_firmado || '',
          compromiso_doc_subido_at: ahora
        });
      } else {
        Object.assign(v, {
          estado: d.estado || 'CURSO_PENDIENTE_VALIDACION',
          file_id_doc_formacion: d.fileId,
          url_doc_formacion_firmado: d.url || v.url_doc_formacion_firmado || '',
          curso_doc_subido_at: ahora
        });
      }
      this.viewVoluntario(id);
      this.showSnackbar(fase === 'compromiso' ? 'Documento de compromiso subido' : 'Documento de curso subido', 'success');
    } catch (err) {
      this._snackErr(err, 'No se pudo subir el documento: ' + this._errMsg(err));
    } finally {
      this.hideLoading();
      this._busyEnd(key);
    }
  },

  showRechazarVoluntarioForm(id) {
    const v = this._byId(this.voluntarios, id);
    if (!v) { this.showSnackbar('Ficha no encontrada', 'warning'); return; }
    this._renderForm(this._voluntariosPageId(), `<div class="form-card" style="margin-bottom:16px"><h3>Rechazar solicitud</h3>
      <form data-submit="saveRechazoVoluntario" data-sarg0="${this._esc(id)}">
        <p style="margin-top:0;color:var(--gray-600)">Se conserva la ficha como historial y el enlace deja de funcionar.</p>
        <div class="form-group"><label for="vol-rechazo-motivo">Motivo</label><textarea id="vol-rechazo-motivo" rows="3" placeholder="Ej: no cumple los requisitos de la fase"></textarea></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="cancelForm" data-arg0="${this._voluntariosPageId()}">Cancelar</button><button type="submit" class="btn btn-danger">Rechazar</button></div>
      </form></div>`);
  },

  async saveRechazoVoluntario(e, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const motivo = (document.getElementById('vol-rechazo-motivo')?.value || '').trim();
    try { await API.rechazarVoluntario(id, motivo); }
    catch (err) { finGuardar(); this._snackErr(err, 'No se pudo rechazar'); return; }
    finGuardar();
    const v = this._byId(this.voluntarios, id);
    if (v) Object.assign(v, { estado: 'RECHAZADO', token_alta: '', token_expira_en: '' });
    this._ultimoEnlaceVoluntario = null;
    this.cancelForm(this._voluntariosPageId());
    this.viewVoluntario(id);
    this.showSnackbar('Solicitud rechazada', 'success');
  },

  showBajaVoluntarioForm(id) {
    const v = this._byId(this.voluntarios, id);
    if (!v) { this.showSnackbar('Ficha no encontrada', 'warning'); return; }
    this._renderForm(this._voluntariosPageId(), `<div class="form-card" style="margin-bottom:16px"><h3>Dar de baja</h3>
      <form data-submit="saveBajaVoluntario" data-sarg0="${this._esc(id)}">
        <p style="margin-top:0;color:var(--gray-600)">Se guarda la fecha de baja y el motivo. La ficha y los documentos se conservan como historial.</p>
        <div class="form-group"><label for="vol-baja-motivo">Motivo</label><textarea id="vol-baja-motivo" rows="3" placeholder="Ej: fin de la etapa de voluntariado"></textarea></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="cancelForm" data-arg0="${this._voluntariosPageId()}">Cancelar</button><button type="submit" class="btn btn-danger">Dar de baja</button></div>
      </form></div>`);
  },

  async saveBajaVoluntario(e, id) {
    e.preventDefault();
    const finGuardar = this._guardando(e.target);
    if (!finGuardar) return;
    const motivo = (document.getElementById('vol-baja-motivo')?.value || '').trim();
    try { await API.bajaVoluntario(id, motivo); }
    catch (err) { finGuardar(); this._snackErr(err, 'No se pudo dar de baja'); return; }
    finGuardar();
    const v = this._byId(this.voluntarios, id);
    if (v) Object.assign(v, { estado: 'BAJA', fecha_baja: new Date().toISOString().slice(0, 10), token_alta: '', token_expira_en: '' });
    this._ultimoEnlaceVoluntario = null;
    this.cancelForm(this._voluntariosPageId());
    this.viewVoluntario(id);
    this.showSnackbar('Voluntario dado de baja', 'success');
  },

  nuevaSolicitudVoluntario(id) {
    const v = this._byId(this.voluntarios, id);
    if (!v) { this.showSnackbar('Ficha no encontrada', 'warning'); return; }
    this.showVoluntarioForm({ nombre: v.nombre, email: v.email, telefono: v.telefono, dni_nie: v.dni_nie, seccion_asignada: v.seccion_asignada, area_actividad: v.area_actividad, localidad: v.localidad });
  },

  async sincronizarForm1Voluntarios() {
    const busyKey = 'sync-form1';
    if (!this._busyStart(busyKey)) return;
    try {
      let preview;
      try { preview = await API.sincronizarForm1Voluntarios(true); }
      catch (err) {
        if (err && err.status === 'warning' && err.data) preview = { data: err.data };
        else { this._snackErr(err, 'No se pudo revisar el cuestionario'); return; }
      }
      const dp = (preview && preview.data) || {};
      const detallePreview = dp.detalle || [];
      const nuevas = detallePreview.filter(x => x && x.estado === 'pendiente').length;
      const completar = detallePreview.filter(x => x && x.estado === 'reutilizable').length;
      if (!nuevas && !completar) {
        this.showSnackbar('No hay respuestas nuevas del cuestionario', 'success');
        return;
      }
      const okImportar = await this._confirm(
        `Se crearán ${nuevas} ${nuevas === 1 ? 'solicitud nueva' : 'solicitudes nuevas'} y se completarán ${completar} ${completar === 1 ? 'ficha en curso' : 'fichas en curso'}. Las respuestas ya procesadas no se tocan. ¿Continuar?`,
        'Importar cuestionario',
        'Importar'
      );
      if (!okImportar) return;

      let res;
      try { res = await API.sincronizarForm1Voluntarios(); }
      catch (err) {
        if (err && err.status === 'warning' && err.data) res = { data: err.data };
        else { this._snackErr(err, 'No se pudo importar el cuestionario'); return; }
      }
      const d = (res && res.data) || {};
      const partes = [];
      if (d.creadas) partes.push(d.creadas + (d.creadas === 1 ? ' solicitud nueva' : ' solicitudes nuevas'));
      if (d.reutilizadas) partes.push(d.reutilizadas + (d.reutilizadas === 1 ? ' ficha completada' : ' fichas completadas'));
      if (d.omitidas) partes.push(d.omitidas + (d.omitidas === 1 ? ' omitida' : ' omitidas'));
      if (d.errores) partes.push(d.errores + (d.errores === 1 ? ' error' : ' errores'));
      this.showSnackbar(partes.length ? 'Cuestionario: ' + partes.join(' · ') : 'No hay respuestas nuevas del cuestionario', d.errores ? 'warning' : 'success');
      if (d.errores) {
        const errores = (d.detalle || []).filter(x => x && x.estado === 'error').slice(0, 8);
        this.showInfoModal('Importación con incidencias', `<p style="margin-top:0">Revisa estas filas del cuestionario; las demás se han procesado.</p><ul>${errores.map(x => `<li>Fila ${this._esc(x.fila)}: ${this._esc(x.error || 'error')}</li>`).join('')}</ul>`);
      }
      await this.renderVoluntarios(this._voluntariosEl());
    } finally {
      this._busyEnd(busyKey);
    }
  },

  async deleteVoluntario(id) {
    const busyKey = 'del-voluntario:' + id;
    if (!this._busyStart(busyKey)) return;
    try {
      if (!(await this._confirm('¿Eliminar esta ficha de voluntariado? También se archivarán sus documentos firmados.', 'Eliminar voluntario', 'Eliminar'))) return;
      try { const res = await API.deleteVoluntario(id); this._assertDeleted(res, 'El voluntario'); }
      catch (err) { this._snackErr(err, 'No se pudo eliminar: ' + this._errMsg(err)); return; }
      this.voluntarios = (this.voluntarios || []).filter(v => String(v.id) !== String(id));
      this._ultimoEnlaceVoluntario = null;
      this._hideDetail(this._voluntariosPageId());
      this.renderVoluntarios(this._voluntariosEl());
      this.showSnackbar('Ficha eliminada', 'success');
    } finally {
      this._busyEnd(busyKey);
    }
  },

  // ==================== REPORTES ====================
  async renderReportes(el) {
    // Encuestas, estados, listas y respuestas salen a la vez: las respuestas
    // se piden con los ids conocidos y el resto en cuanto responde Surveys.
    await Promise.all([
      this._loadSurveys().then(() => Promise.all(this._surveyIds().map(sid => this._loadResponses(sid)))),
      this.loadEstados(),
      this._loadList('animales', () => API.getAnimales()),
      this._loadList('adopciones', () => API.getAdopciones()),
      this._loadList('socios', () => API.getSocios()),
      this._ensureListas(['gastos', 'donaciones', 'apadrinamientos', 'acogidas']),
      this._loadListBestEffort('actividad', () => API.getActividad()),
    ]);
    const all = Object.values(this.responses).flat();
    const activas = all.filter(r => this.getEstado(r.id, r._surveyId) !== 'descartada');
    const total = activas.length;
    const perros = (this.responses['pre-adopcion-perros'] || []).filter(r => this.getEstado(r.id, 'pre-adopcion-perros') !== 'descartada').length;
    const gatos = (this.responses['pre-adopcion-gatos'] || []).filter(r => this.getEstado(r.id, 'pre-adopcion-gatos') !== 'descartada').length;
    const acogida = (this.responses['pre-acogida'] || []).filter(r => this.getEstado(r.id, 'pre-acogida') !== 'descartada').length;
    const adoptados = this.animales.filter(a => a.estado === 'adoptado').length;
    const enAcogida = this._animalesEnAcogida().length;
    const disponibles = this.animales.filter(a => a.estado === 'disponible').length;
    const sociosActivos = this.socios.filter(s => s.activo).length;
    const tasaAdopcion = this.animales.length ? Math.round(adoptados/this.animales.length*100) : 0;
    const enProceso = activas.filter(r => this.getEstado(r.id, r._surveyId)==='en_proceso').length;
    const tasaConversion = total ? Math.round(enProceso/total*100) : 0;

    el.innerHTML = `
      ${this._screenHead({
        eyebrow: 'Analítica',
        title: 'Reportes y actividad',
        sub: 'Resultados de adopción, solicitudes, memoria anual y registro de cambios.',
        pills: [
          this._screenPill(total, 'solicitudes activas'),
          this._screenPill(adoptados, 'animales adoptados', adoptados ? 'live' : ''),
          this._screenPill(sociosActivos, 'socios activos')
        ]
      })}
      <div class="stats-grid" style="margin-bottom:16px">
        <div class="stat-card screen-stat"><div class="stat-card-icon green">${Icons.trendingUp}</div><div class="stat-card-info"><div class="stat-card-label">Tasa de Adopcion</div><div class="stat-card-value">${tasaAdopcion}%</div><div class="stat-card-change">${adoptados} adoptados / ${this.animales.length} total</div></div></div>
        <div class="stat-card screen-stat screen-stat--blue"><div class="stat-card-icon blue">${Icons.clipboard}</div><div class="stat-card-info"><div class="stat-card-label">Total Encuestas</div><div class="stat-card-value">${total}</div><div class="stat-card-change">${perros} perros · ${gatos} gatos · ${acogida} acogida</div></div></div>
        <div class="stat-card screen-stat screen-stat--amber"><div class="stat-card-icon orange">${Icons.heart}</div><div class="stat-card-info"><div class="stat-card-label">Tasa de Conversion</div><div class="stat-card-value">${tasaConversion}%</div><div class="stat-card-change">${enProceso} en proceso de ${total}</div></div></div>
      </div>
      <div class="card" style="margin-bottom:16px"><div class="card-header"><h3>Resumen por Entidad</h3></div><div class="card-body">
        <div class="alert-item info">${Icons.dog} <span>${perros} encuestas perros</span></div>
        <div class="alert-item info">${Icons.cat} <span>${gatos} encuestas gatos</span></div>
        <div class="alert-item info">${Icons.home} <span>${acogida} solicitudes acogida</span></div>
        <div class="alert-item info">${Icons.heart} <span>${this.animales.length} animales (${disponibles} disponibles, ${enAcogida} en acogida, ${adoptados} adoptados)</span></div>
        <div class="alert-item info">${Icons.users} <span>${this.socios.length} socios (${sociosActivos} activos)</span></div>
        <div class="alert-item info">${Icons.calendar} <span>${this.adopciones.length} adopciones en curso</span></div>
      </div></div>
      ${this._cardAnalitica()}
      <div class="card" style="margin-bottom:16px"><div class="card-header"><h3>Memoria anual</h3></div><div class="card-body">
        <div class="filters-bar screen-toolbar" style="margin-bottom:12px"><div class="filter-row">
          <select id="mem-anio" data-change="_pintarMemoria">${this._memoriaAnios().map(y => `<option value="${y}" ${y === new Date().getFullYear() ? 'selected' : ''}>Ejercicio ${y}</option>`).join('')}</select>
          <button type="button" class="btn btn-primary btn-sm" data-action="exportMemoria">${Icons.download} Descargar memoria (PDF)</button>
        </div></div>
        <div id="memoria-resumen"></div>
      </div></div>
      <div class="card"><div class="card-header"><h3>Reportes</h3></div><div class="card-body">
        <div class="alert-item info" style="cursor:pointer" role="button" tabindex="0" data-action="exportSurvey" data-arg0="pre-adopcion-perros">${Icons.download} <span>Exportar encuestas perros (PDF)</span></div>
        <div class="alert-item info" style="cursor:pointer" role="button" tabindex="0" data-action="exportSurvey" data-arg0="pre-adopcion-gatos">${Icons.download} <span>Exportar encuestas gatos (PDF)</span></div>
        <div class="alert-item info" style="cursor:pointer" role="button" tabindex="0" data-action="exportSurvey" data-arg0="pre-acogida">${Icons.download} <span>Exportar solicitudes acogida (PDF)</span></div>
      </div></div>
      <div class="card"><div class="card-header"><h3>Mantenimiento</h3></div><div class="card-body">
        <div class="alert-item warning" style="cursor:pointer" role="button" tabindex="0" data-action="descartar2025">${Icons.alertTriangle} <span>Descartar todas las solicitudes de 2025 (${this._restantes2025().length} pendientes)</span></div>
      </div></div>
      <div class="card" style="margin-top:16px"><div class="card-header"><h3>Registro de actividad</h3></div><div class="card-body">
        <div class="filters-bar screen-toolbar" style="margin-bottom:12px"><div class="search-box"><span class="search-icon" aria-hidden="true"></span><input type="text" aria-label="Buscar en el registro de actividad" placeholder="Buscar en el registro..." data-input="onActividadSearchInput"></div>
          <div class="filter-row">
            <select data-change="onActividadFilterChange" data-cpass="el" aria-label="Filtrar por tipo">
              <option value="">Todos los tipos</option>
              ${Array.from(new Set((this.actividad||[]).map(r=>r.tipo).filter(Boolean))).sort().map(t => `<option value="${this._esc(t)}">${this._esc(this._tipoLogLabel(t))}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-outline-green btn-sm" data-action="loadPage" data-arg0="reportes">${Icons.activity} Actualizar</button>
            <button type="button" class="btn btn-outline-green btn-sm" data-action="exportActividadCsv">${Icons.download} CSV</button>
          </div>
        </div>
        <div class="list-header"><span class="response-count" aria-live="polite" aria-atomic="true">${(this.actividad||[]).length} registros</span></div>
        <div class="card-body-flush actividad-tabla" id="actividad-tabla-reportes">${(this.actividad||[]).length ? this._renderActividadTabla([...(this.actividad||[])].sort((a,b)=>{const tv=f=>{const d=Date.parse(String(f||'').replace(' ','T'));return isNaN(d)?0:d;};return tv(b.fecha)-tv(a.fecha);})) : `<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">${Icons.activity}</div><h3>Sin actividad registrada</h3><p>Cada alta, cambio de fase, contrato o gasto deja aqui su rastro.</p></div>`}</div>
      </div></div>`;
    this._pintarMemoria();
  },

  // ==================== ANALITICA DE REPORTES ====================
  // Reconoce fechas de las hojas: ISO (2025-04-13), dd/mm/aaaa, dd-mm-aaaa
  // y texto es-ES ('13 abr 2025', el formato con el que se guardan las
  // fechas de acogida). Devuelve {y, m (0-11), d} o null si no es reconocible.
  _partesFecha(f) {
    if (typeof Utils !== 'undefined' && Utils.partesFecha) return Utils.partesFecha(f);
    if (!f) return null;
    const s = String(f).trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return { y: +m[1], m: +m[2] - 1, d: +m[3] };
    m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
    if (m) return { y: +m[3], m: +m[2] - 1, d: +m[1] };
    m = s.match(/^(\d{1,2})\s+([a-z]{3,4})\.?\s+(\d{4})/i);
    if (m) {
      const meses = { ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5, jul: 6, ago: 7, sep: 8, sept: 8, oct: 9, nov: 10, dic: 11 };
      const mes = meses[m[2].toLowerCase()];
      if (mes !== undefined) return { y: +m[3], m: mes, d: +m[1] };
    }
    return null;
  },

  // Normaliza fechas de las hojas (ISO, ISO con hora, dd/mm/aaaa, dd-mm-aaaa
  // o '13 abr 2025') a timestamp.
  _tsFecha(f) {
    if (typeof Utils !== 'undefined' && Utils.tsFecha) return Utils.tsFecha(f);
    if (!f) return 0;
    const p = this._partesFecha(f);
    if (p) return Date.UTC(p.y, p.m, p.d);
    const d = Date.parse(String(f).trim().replace(' ', 'T'));
    return isNaN(d) ? 0 : d;
  },

  _cardAnalitica() {
    const orden = ['pendiente', 'en_proceso', 'aprobada', 'finalizada', 'descartada'];
    const bloquesEnc = (this.surveys || []).map(s => {
      const list = this.responses[s.id] || [];
      const chips = orden.map(e => {
        const n = list.filter(r => this.getEstado(r.id, s.id) === e).length;
        if (!n) return '';
        const meta = this.estadoMap[e] || { label: e, cls: '' };
        return `<span class="estado-badge ${meta.cls}">${n} ${meta.label}</span>`;
      }).filter(Boolean).join(' ');
      const descartadas = list.filter(r => this.getEstado(r.id, s.id) === 'descartada').length;
      const vivas = list.length - descartadas;
      return `<div class="detail-field"><div class="detail-question">${this._esc(s.name || s.id)}</div><div class="detail-answer"><b>${vivas}</b> vivas de ${list.length} · ${chips || '<span style="color:var(--gray-400)">sin respuestas</span>'}</div></div>`;
    }).join('');

    const acog = (this.acogidas || []);
    const cerradas = acog.filter(c => this._tsFecha(c.inicio) > 0 && this._tsFecha(c.fin) > 0);
    const dias = cerradas.map(c => Math.round((this._tsFecha(c.fin) - this._tsFecha(c.inicio)) / 86400000)).filter(d => d >= 0);
    const media = dias.length ? Math.round(dias.reduce((a, b) => a + b, 0) / dias.length) : null;
    const maxDia = dias.length ? Math.max.apply(null, dias) : null;
    const minDia = dias.length ? Math.min.apply(null, dias) : null;
    const enCurso = acog.filter(c => c.fase !== 'finalizada' && c.estado !== 'finalizada').length;
    const acogHtml = [
      `<div class="detail-field"><div class="detail-question">Duracion media de la acogida</div><div class="detail-answer">${media === null ? '<span style="color:var(--gray-400)">Todavia sin casos finalizados con fechas</span>' : `<b>${media} dias</b> (min ${minDia} · max ${maxDia}) en ${dias.length} casos cerrados`}</div></div>`,
      `<div class="detail-field"><div class="detail-question">Casos</div><div class="detail-answer">${acog.length} en total · ${enCurso} en curso · ${acog.length - enCurso} cerrados</div></div>`
    ].join('');

    const vols = (this.socios || []).filter(s => s.tipo === 'Voluntario' || s.tipo === 'Ambos');
    const conPeriodo = vols.filter(s => s.voluntariado_inicio || s.voluntariado_fin).length;
    const volHtml = [
      `<div class="detail-field"><div class="detail-question">Voluntarios</div><div class="detail-answer"><b>${vols.length}</b> registrados (${vols.filter(s => s.activo).length} activos)</div></div>`,
      conPeriodo
        ? `<div class="detail-field"><div class="detail-question">Periodos</div><div class="detail-answer">${conPeriodo} con fechas de inicio/fin</div></div>`
        : `<div class="detail-field"><div class="detail-question">Periodos</div><div class="detail-answer"><span style="color:var(--gray-400)">Sin periodos registrados aun. Se indican en la ficha de cada voluntario.</span></div></div>`
    ].join('');

    return `<div class="card" style="margin-bottom:16px"><div class="card-header"><h3>Analitica</h3></div><div class="card-body">
      <div class="detail-section"><div class="detail-section-title">${Icons.clipboard} Analisis de respuestas</div>${bloquesEnc || '<div class="detail-field"><div class="detail-answer">Sin encuestas configuradas</div></div>'}</div>
      <div class="detail-section"><div class="detail-section-title">${Icons.home} Acogidas</div>${acogHtml}</div>
      <div class="detail-section"><div class="detail-section-title">${Icons.users} Voluntariado</div>${volHtml}</div>
    </div></div>`;
  },

  // ==================== MEMORIA ANUAL ====================
  _memoriaAnios() {
    const anios = new Set([new Date().getFullYear()]);
    const push = f => { const y = this._anioFecha(f); if (y) anios.add(y); };
    (this.gastos || []).forEach(g => push(g.fecha));
    (this.donaciones || []).forEach(d => push(d.fecha));
    (this.adopciones || []).forEach(p => push(p.fecha));
    (this.animales || []).forEach(a => push(a.fecha_ingreso));
    (this.socios || []).forEach(s => push(s.fecha_registro));
    return Array.from(anios).sort((a, b) => b - a);
  },

  _memoriaAnio() {
    return parseInt(document.getElementById('mem-anio')?.value, 10) || new Date().getFullYear();
  },

  _importeDe(x) {
    const n = parseFloat(String((x && x.importe) != null ? x.importe : 0).replace(',', '.'));
    return isNaN(n) ? 0 : n;
  },

  _memoriaData(year) {
    const enAnio = f => this._anioFecha(f) === year;
    const suma = arr => arr.reduce((t, x) => t + this._importeDe(x), 0);
    const gastos = (this.gastos || []).filter(g => enAnio(g.fecha));
    const donaciones = (this.donaciones || []).filter(d => enAnio(d.fecha));
    const adopciones = (this.adopciones || []).filter(p => enAnio(p.fecha));
    const altas = (this.animales || []).filter(a => enAnio(a.fecha_ingreso));
    const sociosNuevos = (this.socios || []).filter(s => enAnio(s.fecha_registro));
    // Donacion pactada en el contrato de adopcion (por defecto 100 EUR). Se
    // suma al total de donaciones del ejercicio para que la memoria refleje
    // el dinero aportado por los adoptantes al cerrar la adopcion.
    const contratosAnio = (this.contratos || []).filter(c => enAnio(c.fecha));
    const donacionAdopciones = contratosAnio.reduce((t, c) => {
      const adp = (this.adopciones || []).find(p => p.id === c.adopcion_id);
      if (adp && adp.desenlace === 'devuelto') return t;
      const n = parseFloat(String(c.donacion_adoptante != null ? c.donacion_adoptante : 0).replace(',', '.'));
      return t + (isNaN(n) ? 0 : n);
    }, 0);
    const donacionAdopcionesN = contratosAnio.filter(c => {
      const adp = (this.adopciones || []).find(p => p.id === c.adopcion_id);
      if (adp && adp.desenlace === 'devuelto') return false;
      return (parseFloat(String(c.donacion_adoptante != null ? c.donacion_adoptante : 0).replace(',', '.')) || 0) > 0;
    }).length;
    // El estado real de un apadrinamiento vivo es 'activo' (como en
    // _totalAportes); 'inactivo' no existe en las hojas y el filtro anterior
    // contaba tambien los finalizados/cancelados.
    const apadrinamientos = (this.apadrinamientos || []).filter(a => String(a.estado || '').toLowerCase() === 'activo');
    const donTotal = suma(donaciones) + donacionAdopciones;
    const gasTotal = suma(gastos);
    return {
      year,
      adopciones, adopcionesN: adopciones.length,
      altas, altasN: altas.length,
      donaciones, donacionesN: donaciones.length, donTotal,
      donacionAdopciones, donacionAdopcionesN,
      gastos, gastosN: gastos.length, gasTotal,
      balance: donTotal - gasTotal,
      sociosTotal: (this.socios || []).length,
      sociosActivos: (this.socios || []).filter(s => s.activo).length,
      sociosNuevos: sociosNuevos.length,
      apadrinamientosN: apadrinamientos.length,
      // El aporte de un apadrinamiento vive en `aporte_mensual`, no en
      // `importe` (sin este detalle la memoria salia siempre 0,00 €).
      apadrinaTotal: apadrinamientos.reduce((t, a) => t + this._importeDe({ importe: a.aporte_mensual ?? a.importe }), 0)
    };
  },

  _pintarMemoria() {
    const box = document.getElementById('memoria-resumen');
    if (!box) return;
    const m = this._memoriaData(this._memoriaAnio());
    const fila = (valor, label, extra) => `<div class="detail-field"><div class="detail-question">${label}</div><div class="detail-answer"><b>${valor}</b>${extra ? ` <span style="color:var(--gray-500);font-size:.8rem">${extra}</span>` : ''}</div></div>`;
    box.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:0 24px">
        <div>${fila(m.altasN, 'Altas de animales')}</div>
        <div>${fila(m.adopcionesN, 'Adopciones cerradas')}</div>
        <div>${fila(m.donacionesN, 'Donaciones recibidas', this._euros(m.donTotal) + ' €')}</div>
        <div>${fila(m.donacionAdopcionesN, 'Donaciones por adopcion (contratos)', this._euros(m.donacionAdopciones) + ' €')}</div>
        <div>${fila(m.gastosN, 'Gastos registrados', '−' + this._euros(m.gasTotal) + ' €')}</div>
        <div>${fila(this._euros(m.balance) + ' €', 'Balance del ejercicio')}</div>
        <div>${fila(m.sociosNuevos, 'Socios dados de alta', m.sociosTotal + ' en total · ' + m.sociosActivos + ' activos')}</div>
        <div>${fila(m.apadrinamientosN, 'Apadrinamientos activos', this._euros(m.apadrinaTotal) + ' €')}</div>
      </div>`;
  },

  async exportMemoria() {
    await this._ensureListas(['gastos', 'donaciones', 'apadrinamientos']);
    const m = this._memoriaData(this._memoriaAnio());
    if (!m.altasN && !m.adopcionesN && !m.donacionesN && !m.gastosN && !m.sociosNuevos) {
      this.showSnackbar('No hay datos registrados en el ejercicio ' + m.year, 'warning');
      return;
    }
    await PdfExport.exportMemoria(m);
  },

  _anioFecha(f) {
    if (!f) return null;
    const p = this._partesFecha(f);
    if (p) return p.y;
    const s = String(f).trim();
    const d = new Date(s.replace(' ', 'T'));
    return isNaN(d.getTime()) ? null : d.getFullYear();
  },

  // Solicitudes de 2025 aun no descartadas (todas las encuestas).
  _restantes2025() {
    const out = [];
    (this.surveys || []).forEach(s => (this.responses[s.id] || []).forEach(r => {
      if (this._anioFecha(r.fecha_creacion) !== 2025) return;
      if (this.getEstado(r.id, s.id) === 'descartada') return;
      out.push({ surveyId: s.id, id: r.id });
    }));
    return out;
  },

  async descartar2025() {
    const busyKey = 'descartar-2025';
    if (!this._busyStart(busyKey)) return;
    try {
      const lista = this._restantes2025();
      if (!lista.length) { this.showSnackbar('No hay solicitudes de 2025 por descartar', 'success'); return; }
      if (!(await this._confirm('Descartar ' + lista.length + ' solicitudes de 2025? Ya no contaran en dashboard ni reportes.', 'Descartar 2025'))) return;
      this.showLoading();
      let ok = 0;
      try {
        for (const it of lista) {
          // setEstado ya revierte el estado optimista y pinta el error si falla.
          if (await this.setEstado(it.id, 'descartada', it.surveyId)) ok++;
        }
      } finally {
        this.hideLoading();
      }
      this.renderReportes(document.getElementById('page-reportes'));
      if (ok === lista.length) this.showSnackbar('Descartadas ' + ok + ' solicitudes de 2025', 'success');
      else if (ok > 0) this.showSnackbar('Descartadas ' + ok + ' de ' + lista.length + ' solicitudes de 2025', 'warning');
      // Si ok===0 el ultimo setEstado ya mostro el error; no tapar con exito.
    } finally {
      this._busyEnd(busyKey);
    }
  },

  // Anti-doble-clic en Guardar: deshabilita el boton, pone "Guardando..."
  // y muestra el overlay (con spinner). Devuelve liberador, o null si el
  // form ya esta en curso (segundo submit por Enter) -> el llamante retorna.
  // Anti doble-tap: mientras una accion de fase sigue en vuelo (incluida la
  // espera del dialogo de confirmacion) se ignoran los toques repetidos.
  _busyStart(key) {
    if (!this._busyOps) this._busyOps = new Set();
    if (this._busyOps.has(key)) return false;
    this._busyOps.add(key);
    return true;
  },
  _busyEnd(key) { if (this._busyOps) this._busyOps.delete(key); },

  _guardando(form) {
    if (form && form.dataset && form.dataset.guardando === '1') return null;
    const btn = form ? form.querySelector('button[type="submit"]') : null;
    const prev = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = 'Guardando...'; }
    if (form && form.dataset) form.dataset.guardando = '1';
    this.showLoading();
    let done = false;
    return () => {
      if (done) return; done = true;
      if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = prev; }
      if (form && form.dataset) delete form.dataset.guardando;
      this.hideLoading();
    };
  },

  showLoading() { document.getElementById('loading')?.classList.add('active'); },
  hideLoading() { document.getElementById('loading')?.classList.remove('active'); },

  _errMsg(err) {
    if (!err) return 'Error desconocido';
    const m = err.message || err.error || '';
    const base = (m && m !== 'Error') ? m : 'Error desconocido';
    // El backend manda el motivo técnico en `detail` (p. ej. el permiso de
    // MailApp que falta). Se muestra junto al mensaje para que se pueda actuar.
    const detalle = String(err.detail || '').trim();
    if (detalle && detalle !== base && base.indexOf(detalle) === -1) return base + ' — ' + detalle;
    return base;
  },

  _esLockOcupado(err) {
    return !!(err && String(err.code) === '409');
  },

  // Clasifica el snack a partir de un error (función pura, testeada en tests/).
  // 'error' -> rojo, 'warning' / 'neutral' -> gris neutro, 'success' -> verde.
  // Solo se pinta rojo cuando el backend marca `status: 'error'` o hay un
  // codigo HTTP explicito. Cualquier fallo sin clasificar (red caida, mensaje
  // desconocido) va en gris neutro: nunca un falso error rojo.
  _snackTipo(err) {
    if (typeof Utils !== 'undefined' && Utils.snackTipo) return Utils.snackTipo(err);
    const st = err && err.status;
    if (st === 'warning' || st === 'success' || st === 'error' || st === 'neutral') return st;
    if (err && err.code === 429) return 'warning';
    const m = String((err && (err.message || err.error)) || '').toLowerCase();
    if (m && /sin configurar|no configurado|demasiadas peticiones|espera unos segundos/.test(m)) return 'warning';
    if (m && /http\s*\d{3}/.test(m)) return 'error';
    return 'neutral';
  },

  // Snack que respeta el `status` que devuelve el backend.
  _snackErr(err, msg) {
    this.showSnackbar(msg, this._snackTipo(err));
  },

  showSnackbar(msg, type = 'neutral') {
    const el = document.getElementById('error-message');
    if (!el) { console.error(msg); return; }
    el.textContent = msg;
    // El tipo 'error' usa toast-danger: usar dos veces toast-error hacia que
    // el selector de error coincidiera con todos los snacks y los pintaba rojos.
    const tipo = type === 'error' ? 'danger' : type;
    el.className = 'toast-error toast-' + tipo;
    void el.offsetWidth; // reflow: reinicia la animación de entrada
    el.classList.add('active');
    clearTimeout(this._snackbarTimer);
    const token = (this._snackbarToken = (this._snackbarToken || 0) + 1);
    // Un mensaje con el detalle técnico (permisos, etc.) necesita más tiempo.
    const duracion = String(msg).length > 120 ? 9000 : 5000;
    this._snackbarTimer = setTimeout(() => {
      if (this._snackbarToken !== token) return;
      // Sin .active vuelve a oculto y se vacia la region viva: un mensaje
      // caducado no debe quedar ahi para quien navegue con lector de pantalla.
      el.className = 'toast-error';
      el.textContent = '';
    }, duracion);
  },

};

// Fallback global para imagenes rotas: funciona incluso antes del login.
// Si un <img> falla al cargar (404, red, Drive sin permisos), se sustituye
// por un placeholder gris con silueta de pata.
(function () {
  if (typeof window === 'undefined' || window.__imgFallbackRegistered) return;
  window.__imgFallbackRegistered = true;
  var placeholder = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200' viewBox='0 0 200 200'%3E%3Crect width='200' height='200' fill='%23f4f5f7'/%3E%3Ccircle cx='100' cy='80' r='28' fill='%23d1d5db'/%3E%3Cellipse cx='100' cy='140' rx='42' ry='32' fill='%23d1d5db'/%3E%3Ccircle cx='72' cy='52' r='11' fill='%23d1d5db'/%3E%3Ccircle cx='128' cy='52' r='11' fill='%23d1d5db'/%3E%3Ccircle cx='58' cy='78' r='11' fill='%23d1d5db'/%3E%3Ccircle cx='142' cy='78' r='11' fill='%23d1d5db'/%3E%3C/svg%3E";
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'IMG') return;
    if (t.classList && t.classList.contains('modal-foto')) return;
    if (t.dataset && t.dataset.fallback) return;
    if (t.dataset) t.dataset.fallback = '1';
    t.src = placeholder;
  }, true);
})();

if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = id => document.getElementById(id)?.style.display === 'flex';
    if (open('confirm-modal')) { Dashboard.cancelConfirm(false); return; }
    if (open('info-modal')) { Dashboard.closeInfoModal(); return; }
    if (open('form-modal')) { Dashboard.closeFormModal(); return; }
    if (open('tutorial-modal')) { Dashboard.closeTutorial(); return; }
    if (open('profile-modal')) { Dashboard.closeProfile(); return; }
    if (document.querySelector('#carnet-modal')) { Dashboard.closeCarnetModal(); return; }
    if (document.getElementById('qr-modal')) { Dashboard.cerrarLectorQR(); return; }
    if (!document.getElementById('notif-panel')?.hidden) { Dashboard.closeNotifPanel(); return; }
    if (!document.getElementById('topbar-menu')?.hidden) Dashboard.closeTopbarMenu(true);
  });
}

if (typeof module !== 'undefined' && module.exports) {
  try { Object.assign(Dashboard, require('./dashboard-actividad.js')); } catch (e) { /* browser-only load */ }
  try { Object.assign(Dashboard, require('./dashboard-finanzas.js')); } catch (e) { /* browser-only load */ }
  try { Object.assign(Dashboard, require('./dashboard-apadrinamientos.js')); } catch (e) { /* browser-only load */ }
  try { Object.assign(Dashboard, require('./teaming.js')); } catch (e) { /* browser-only load */ }
  try { Object.assign(Dashboard, require('./dashboard-blacklist.js')); } catch (e) { /* browser-only load */ }
  try { Object.assign(Dashboard, require('./dashboard-web.js')); } catch (e) { /* browser-only load */ }
  module.exports = Dashboard;
}
