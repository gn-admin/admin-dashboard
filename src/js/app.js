// Rutas antiguas que conservan los enlaces guardados de curso y compromiso.
const ALIAS_VOLUNTARIADO = {
  'voluntarios-curso': 'voluntarios-formacion',
  'voluntarios-compromiso': 'voluntarios-formacion'
};

// Subsecciones que comparten la pestaña «Más» en la navegación inferior.
const GRUPOS_MAS = ['adopciones', 'acogidas', 'apadrinamientos', 'voluntarios', 'socios', 'web'];

const App = {
  currentPage: null,
  _hashPendiente: null,
  _navToken: 0,

  // C13: registro mínimo de errores de cliente (sin datos personales). Guarda
  // solo tipo, hora y mensaje corto; los últimos 30 en localStorage.
  _registrarErrorCliente(tipo, err) {
    try {
      const msg = String((err && err.message) || err || '').replace(/\s+/g, ' ').slice(0, 200);
      if (!msg) return;
      let lista = [];
      try { lista = JSON.parse(localStorage.getItem('gn_client_errors') || '[]'); } catch (e) { lista = []; }
      if (!Array.isArray(lista)) lista = [];
      lista.push({ ts: Date.now(), tipo: String(tipo || 'error'), msg });
      localStorage.setItem('gn_client_errors', JSON.stringify(lista.slice(-30)));
    } catch (e) { /* sin almacenamiento: no bloquear */ }
  },

  erroresCliente() {
    try {
      const lista = JSON.parse(localStorage.getItem('gn_client_errors') || '[]');
      return Array.isArray(lista) ? lista : [];
    } catch (e) { return []; }
  },

  limpiarErroresCliente() {
    try { localStorage.removeItem('gn_client_errors'); } catch (e) {}
  },

  _cargarScript(src) {
    this._scripts = this._scripts || {};
    if (this._scripts[src]) return this._scripts[src];
    const p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { delete this._scripts[src]; reject(new Error('No se pudo cargar ' + src)); };
      document.head.appendChild(s);
    });
    this._scripts[src] = p;
    return p;
  },

  init() {
    if (typeof Pwa !== 'undefined') Pwa.init();
    window.addEventListener('error', (ev) => this._registrarErrorCliente('error', ev && (ev.message || ev.error)));
    window.addEventListener('unhandledrejection', (ev) => this._registrarErrorCliente('promesa', ev && ev.reason));
    this.initSidebarCollapse();
    this.initSidebarSections();
    this.initSidebarGroups();
    this.initSidebarPeek();
    this._routed = false;
    Auth.init();
    let previa = false;
    try { previa = localStorage.getItem('gn_session') === '1'; } catch {}
    if (previa) {
      // Hubo login previo: loading directo, sin pintar el login (pareceria deslogueo).
      document.getElementById('login-view')?.classList.remove('active');
      document.getElementById('loading')?.classList.add('active');
    }
    Auth.onAuthChange(async user => {
      if (!Auth._resolved && !user) return; // aun verificando sesion
      if (user) await this.showDashboard();
      else this.showLogin();
    });
    this.setupEventListeners();
    this.initPushNavigation();
    window.addEventListener('hashchange', () => this.onHashChange());
    setTimeout(() => {
      if (!this._routed) {
        document.getElementById('loading')?.classList.remove('active');
        this.showLogin();
      }
    }, 25000);
  },

  initSidebarCollapse() {
    const stored = localStorage.getItem('gn_sidebar_collapsed');
    const isTablet = window.matchMedia('(min-width: 768px) and (max-width: 1023px)').matches;
    const collapsed = stored === 'true' || (stored === null && isTablet);
    const sidebar = document.getElementById('sidebar');
    if (collapsed) sidebar?.classList.add('collapsed');
    const btn = document.getElementById('sidebar-collapse-btn');
    if (btn) {
      btn.innerHTML = collapsed ? Icons.arrowRight : Icons.sidebarCollapse;
      btn.setAttribute('aria-label', collapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral');
      btn.setAttribute('title', collapsed ? 'Expandir menú' : 'Colapsar menú');
    }
  },

  async showDashboard() {
    this._routed = true;
    document.getElementById('login-view').classList.remove('active');
    document.getElementById('dashboard-view').classList.add('active');
    // Si Firebase cambia de cuenta, no se puede reutilizar ni la cache ni el
    // DOM de la cuenta anterior. `setUser` devuelve true solo en ese cambio.
    const uid = (typeof Auth !== 'undefined' && Auth.currentUser) ? Auth.currentUser.uid : '';
    const changed = typeof Dashboard !== 'undefined' && typeof Dashboard.setUser === 'function'
      ? Dashboard.setUser(uid)
      : false;
    if (changed) this.currentPage = null;
    await Dashboard.init();
    const pendiente = this._hashPendiente;
    this._hashPendiente = null;
    if (pendiente) {
      // Actualiza la URL sin disparar `hashchange`: abajo se navega una vez.
      try { history.replaceState(null, '', '#' + pendiente); }
      catch (e) { location.hash = pendiente; }
    }
    const hash = pendiente || location.hash.replace('#', '') || 'dashboard';
    this.navigateTo(hash);
    // Sugerencias de hoy: modal una vez al día por usuario, solo si hay tareas.
    if (typeof Dashboard !== 'undefined' && typeof Dashboard._autoAbrirSugerenciasHoy === 'function') {
      Dashboard._autoAbrirSugerenciasHoy();
    }
  },

  showLogin() {
    this._routed = true;
    if (typeof Dashboard !== 'undefined' && typeof Dashboard.setUser === 'function') Dashboard.setUser(null);
    this.currentPage = null;
    document.getElementById('loading')?.classList.remove('active');
    document.getElementById('dashboard-view').classList.remove('active');
    document.getElementById('login-view').classList.add('active');
    const loginBtn = document.getElementById('login-submit-btn');
    if (loginBtn) {
      loginBtn.style.display = '';
      loginBtn.removeAttribute('aria-hidden');
      loginBtn.removeAttribute('tabindex');
      loginBtn.disabled = false;
    }
  },

  // Pestana de la bottom-nav que corresponde a una pagina (incluye subpaginas).
  _bottomParent(page) {
    const p = String(page || '');
    if (p === 'dashboard' || p === 'animales') return p;
    if (p.indexOf('encuestas') === 0) return 'encuestas';
    if (GRUPOS_MAS.some(g => p.startsWith(g))) return 'mas';
    const mas = ['blacklist', 'reportes', 'redes', 'donaciones', 'almacen', 'push', 'otras-funciones', 'herramientas', 'recordatorios', 'irun', 'milanuncios', 'backups', 'papelera', 'usuarios', 'auditoria'];
    return mas.includes(p) ? 'mas' : '';
  },

  _parseHash(raw) {
    const h = String(raw || '').replace(/^#/, '');
    const i = h.indexOf('?');
    const page = (i === -1 ? h : h.slice(0, i)).trim() || 'dashboard';
    const id = i === -1 ? '' : String(new URLSearchParams(h.slice(i + 1)).get('id') || '').trim();
    return { page, id };
  },

  async navigateTo(rawPage) {
    const parsed = this._parseHash(rawPage);
    let page = parsed.page;
    const deepId = parsed.id;
    // Curso y compromiso comparten ahora una sola pantalla de formación.
    const alias = ALIAS_VOLUNTARIADO[page];
    if (alias) { location.hash = alias; return; }
    // «Hoy» ya no es una pantalla: los enlaces antiguos abren el modal de
    // sugerencias sobre el inicio.
    if (page === 'hoy') {
      page = 'dashboard';
      try { history.replaceState(null, '', '#dashboard'); } catch (e) { location.hash = 'dashboard'; }
      setTimeout(() => {
        if (typeof Dashboard !== 'undefined' && typeof Dashboard.openHoySugerencias === 'function') Dashboard.openHoySugerencias();
      }, 150);
    }
    // Carga diferida: web.js solo se descarga al abrir #web.
    if (page === 'web' || page.startsWith('web-')) {
      try { await this._cargarScript('js/web.js'); } catch (e) {}
    }
    // Cada navegación invalida las esperas anteriores: si el usuario pulsa otra
    // sección mientras se resuelve el perfil, manda la última pulsación.
    const token = ++this._navToken;
    const puede = typeof Dashboard !== 'undefined' && typeof Dashboard.puedeAccederPagina === 'function';
    // Mientras el perfil aún se está resolviendo el rol provisional es
    // 'consulta': denegar aquí rebotaba al dashboard a quien pulsaba una
    // sección justo después de entrar. Esperamos al perfil y decidimos luego.
    if (puede && !Dashboard.puedeAccederPagina(page) && Dashboard._profileResolved === false && Dashboard._profilePromise) {
      try { await Dashboard._profilePromise; } catch {}
      if (token !== this._navToken) return;
    }
    if (puede && !Dashboard.puedeAccederPagina(page)) {
      const fallback = (typeof Dashboard.primeraPaginaPermitida === 'function') ? Dashboard.primeraPaginaPermitida() : 'dashboard';
      if (page !== fallback) { location.hash = fallback; return; }
      page = fallback;
    }
    if (this.currentPage === page) {
      // Misma pantalla con otro deep-link (p. ej. un push): abrir la ficha.
      // Si la pantalla aún está pintando, `loadPage` lo hará al terminar.
      const el = document.getElementById('page-' + page);
      const cargando = !!(el && el.getAttribute('aria-busy') === 'true');
      if (deepId && !cargando && typeof Dashboard !== 'undefined' && typeof Dashboard.abrirDeepLink === 'function') {
        try { await Dashboard.abrirDeepLink(page, deepId); } catch (e) {}
      }
      return;
    }
    const aplicar = () => {
      document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
      const target = document.getElementById('page-' + page);
      if (target) {
        target.classList.add('active');
        this.currentPage = page;
      } else {
        // Ruta no existente: no quedarse en pantalla blanca, redirigir a dashboard
        console.warn(`Ruta no encontrada: #${page}. Redirigiendo a #dashboard`);
        location.hash = 'dashboard';
        return;
      }
      // Cada vista interna tiene su propio enlace (Voluntarios incluido), así
      // que se marca la ruta exacta. El padre solo se marca si esa vista no
      // tiene enlace propio (rutas heredadas o pantallas sin entrada de menú).
      const tieneEnlaceExacto = [...document.querySelectorAll('.sidebar-link')].some(l => l.dataset.page === page);
      const sidebarPage = tieneEnlaceExacto ? page : (page.indexOf('voluntarios') === 0 ? 'voluntarios' : page);
      document.querySelectorAll('.sidebar-link').forEach(l => {
        const active = l.dataset.page === sidebarPage;
        l.classList.toggle('active', active);
        if (active) l.setAttribute('aria-current', 'page');
        else l.removeAttribute('aria-current');
      });
      this._syncSidebarGroups(page);
      const bottomParent = this._bottomParent(page);
      document.querySelectorAll('.bottom-nav-item').forEach(l => {
        const active = l.id === 'mas-menu-toggle' ? bottomParent === 'mas' : l.dataset.page === bottomParent;
        l.classList.toggle('active', active);
        if (active) l.setAttribute('aria-current', 'page');
        else l.removeAttribute('aria-current');
      });
      const masParent = p => {
        const s = String(p || '');
        if (s.startsWith('apadrinamientos') || s.startsWith('socios')) return 'otras-funciones';
        if (['blacklist', 'reportes', 'donaciones', 'almacen', 'otras-funciones'].includes(s)) return 'otras-funciones';
        if (['herramientas', 'usuarios', 'auditoria', 'push', 'irun', 'milanuncios', 'backups', 'papelera', 'recordatorios'].includes(s)) return 'herramientas';
        return GRUPOS_MAS.find(g => s.startsWith(g)) || s;
      };
      const masPage = masParent(page);
      const masExacto = [...document.querySelectorAll('.mas-menu-item[data-page]')].some(i => i.dataset.page === page);
      document.querySelectorAll('.mas-menu-item').forEach(i => {
        const active = i.dataset.page === page || (!masExacto && i.dataset.page === masPage);
        i.classList.toggle('active', active);
        if (active) i.setAttribute('aria-current', 'page');
        else i.removeAttribute('aria-current');
      });
      const titles = {
        dashboard: 'Dashboard',
        encuestas: 'Encuestas',
        'encuestas-perros': 'Pre-adopción Perros',
        'encuestas-gatos': 'Pre-adopción Gatos',
        'encuestas-acogida': 'Solicitudes de Acogida',
        'encuestas-descartadas': 'Históricos',
        animales: 'Animales',
        acogidas: 'Acogidas',
        'acogidas-familias': 'Familias de Acogida',
        'acogidas-activas': 'Acogidas Activas',
        'acogidas-historicas': 'Acogidas Históricas',
        'acogidas-anuladas': 'Acogidas Anuladas',
        apadrinamientos: 'Apadrinamientos',
        'apadrinamientos-pagos': 'Pagos de Apadrinamientos',
        'apadrinamientos-historico': 'Histórico de Apadrinamientos',
        adopciones: 'Adopciones',
        'adopciones-activas': 'Adopciones Activas',
        'adopciones-historicas': 'Adopciones Históricas',
        'adopciones-anuladas': 'Adopciones Anuladas',
        socios: 'Socios',
        'socios-solicitudes': 'Socios · Solicitudes',
        'socios-activos': 'Socios · Activos',
        'socios-historico': 'Socios · Histórico',
        voluntarios: 'Voluntarios',
        'voluntarios-solicitudes': 'Voluntarios · Solicitudes',
        'voluntarios-formacion': 'Voluntarios · Formación',
        'voluntarios-activos': 'Voluntarios · Activos',
        'voluntarios-eventos': 'Voluntarios · Eventos',
        'voluntarios-historico': 'Voluntarios · Histórico',
        blacklist: 'Lista Negra',
        reportes: 'Reportes',
        redes: 'Redes Sociales',
        donaciones: 'Donaciones',
        almacen: 'Almacén',
        push: 'Avisos push',
        'otras-funciones': 'Otras funciones',
        herramientas: 'Herramientas',
        irun: 'Informe Ayuntamiento Irun',
        milanuncios: 'Informe Milanuncios',
        backups: 'Copias de seguridad',
        papelera: 'Papelera de reciclaje',
        usuarios: 'Usuarios y roles',
        auditoria: 'Visor de auditoría',
        recordatorios: 'Recordatorios',
        web: 'Web Contenido',
        'web-publicaciones': 'Publicaciones',
        'web-consultas': 'Consultas web'
      };
      const title = titles[page] || 'Dashboard';
      const pageTitle = document.getElementById('page-title');
      if (pageTitle) pageTitle.textContent = title;
      document.title = title + ' - Grupo Nebak';
      this.closeSidebar();
      this.closeMasMenu();
      Dashboard.loadPage(page, deepId ? { id: deepId } : undefined);
      if (pageTitle) pageTitle.focus({ preventScroll: true });
    };
    // Nota: se probo envolver `aplicar` en document.startViewTransition para
    // un cross-fade entre paginas, pero en navegadores con la API presente
    // pero inestable la transicion fallaba y `aplicar` no se llegaba a
    // ejecutar (pantallas en blanco). Se navega siempre de forma directa.
    aplicar();
  },

  // Navegacion desde una notificacion push. El service worker manda
  // GN_NAVEGAR porque `WindowClient.navigate()` no siempre cambia el hash de
  // una ventana ya abierta (y puede fallar si no esta controlada).
  initPushNavigation() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.addEventListener('message', event => {
      const data = event.data;
      if (!data || data.type !== 'GN_NAVEGAR' || !data.url) return;
      let destino = '';
      try {
        const u = new URL(data.url, location.href);
        if (u.origin !== location.origin) return;
        destino = u.hash.replace('#', '');
      } catch {
        return;
      }
      if (!destino) return;
      if (typeof Auth !== 'undefined' && Auth.currentUser) location.hash = destino;
      else this._hashPendiente = destino;
    });
  },

  onHashChange() {
    const hash = location.hash.replace('#', '') || 'dashboard';
    // Sin sesion no se enruta ni se corrige el hash: una notificacion puede
    // abrir #encuestas-* y no debe acabar en dashboard antes de iniciar sesion.
    if (typeof Auth === 'undefined' || !Auth.currentUser) {
      if (hash !== 'dashboard') this._hashPendiente = hash;
      return;
    }
    this.navigateTo(hash);
  },

  closeSidebar() {
    const sidebar = document.getElementById('sidebar');
    const wasOpen = !!sidebar && sidebar.classList.contains('open');
    sidebar?.classList.remove('open');
    sidebar?.classList.remove('sidebar--peek');
    if (sidebar) sidebar._peekSuppressed = false;
    document.querySelector('.sidebar-overlay')?.classList.remove('active');
    if (wasOpen) this._lockBg(false);
  },

  // Bloquea el scroll del fondo mientras drawer o menu cubren la pantalla.
  _lockBg(open) {
    if (typeof Dashboard !== 'undefined' && typeof Dashboard._modalScrollLock === 'function') {
      Dashboard._modalScrollLock(open);
    }
  },

  toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.querySelector('.sidebar-overlay');
    const willOpen = !!sidebar && !sidebar.classList.contains('open');
    sidebar?.classList.toggle('open');
    overlay?.classList.toggle('active');
    this._lockBg(willOpen);
  },

  toggleSidebarCollapse() {
    const sidebar = document.getElementById('sidebar');
    const desktop = window.matchMedia('(min-width: 1024px)');
    const autoRail = window.matchMedia('(max-width: 1280px)');
    // En el rail automático, el botón fija o suelta la expansión temporal.
    // Así el menú completo, con sus submenús, también se abre con clic o toque.
    if (desktop.matches && autoRail.matches && !sidebar?.classList.contains('open')) {
      const expanded = !sidebar?.classList.contains('sidebar--peek');
      sidebar?.classList.toggle('sidebar--peek', expanded);
      // Evita que el hover vuelva a abrirlo justo después de pulsar «colapsar».
      if (sidebar) sidebar._peekSuppressed = !expanded;
      const btn = document.getElementById('sidebar-collapse-btn');
      if (btn) {
        btn.innerHTML = expanded ? Icons.sidebarCollapse : Icons.arrowRight;
        btn.setAttribute('aria-label', expanded ? 'Colapsar menú lateral' : 'Expandir menú lateral');
        btn.setAttribute('title', expanded ? 'Colapsar menú' : 'Expandir menú');
      }
      return;
    }
    sidebar?.classList.toggle('collapsed');
    const isCollapsed = !!sidebar?.classList.contains('collapsed');
    localStorage.setItem('gn_sidebar_collapsed', isCollapsed ? 'true' : 'false');
    const btn = document.getElementById('sidebar-collapse-btn');
    if (btn) {
      btn.innerHTML = isCollapsed ? Icons.arrowRight : Icons.sidebarCollapse;
      btn.setAttribute('aria-label', isCollapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral');
      btn.setAttribute('title', isCollapsed ? 'Expandir menú' : 'Colapsar menú');
    }
  },

  initSidebarSections() {
    let collapsed = [];
    try { collapsed = JSON.parse(localStorage.getItem('gn_sidebar_sections') || '[]'); } catch {}
    document.querySelectorAll('.sidebar-section[data-section]').forEach(sec => {
      const key = sec.dataset.section;
      const toggle = sec.querySelector('[data-section-toggle]');
      if (collapsed.includes(key)) sec.classList.add('collapsed');
      if (toggle) {
        toggle.setAttribute('aria-expanded', collapsed.includes(key) ? 'false' : 'true');
        toggle.addEventListener('click', () => this.toggleSidebarSection(key));
      }
    });
  },

  toggleSidebarSection(key) {
    const sec = document.querySelector('.sidebar-section[data-section="' + key + '"]');
    if (!sec) return;
    sec.classList.toggle('collapsed');
    const isCollapsed = sec.classList.contains('collapsed');
    sec.querySelector('[data-section-toggle]')?.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
    let collapsed = [];
    try { collapsed = JSON.parse(localStorage.getItem('gn_sidebar_sections') || '[]'); } catch {}
    const i = collapsed.indexOf(key);
    if (isCollapsed && i === -1) collapsed.push(key);
    if (!isCollapsed && i !== -1) collapsed.splice(i, 1);
    localStorage.setItem('gn_sidebar_sections', JSON.stringify(collapsed));
  },

  // Grupos de navegacion con subitems: el enlace padre abre su dashboard y el
  // chevron solo despliega la lista. El estado se conserva entre sesiones.
  initSidebarGroups() {
    let collapsed = [];
    let sembrado = false;
    try { sembrado = localStorage.getItem('gn_sidebar_groups_seeded') === '1'; } catch {}
    try { collapsed = JSON.parse(localStorage.getItem('gn_sidebar_groups') || '[]'); } catch { collapsed = []; }
    if (!Array.isArray(collapsed)) collapsed = [];
    const grupos = [...document.querySelectorAll('.sidebar-group[data-group]')];
    // Primera visita: el menú arranca plegado salvo el grupo de la página
    // abierta. Con los cinco grupos desplegados (unas 35 filas) había que
    // hacer scroll para llegar a Socios, Voluntariado o Reportes.
    if (!sembrado) {
      const pagina = String(location.hash || '').replace('#', '').split('?')[0];
      const activo = grupos.find(g => g.dataset.group === pagina || [...g.querySelectorAll('.sidebar-link--child')].some(l => l.dataset.page === pagina));
      collapsed = grupos.map(g => g.dataset.group).filter(k => !activo || k !== activo.dataset.group);
      try {
        localStorage.setItem('gn_sidebar_groups', JSON.stringify(collapsed));
        localStorage.setItem('gn_sidebar_groups_seeded', '1');
      } catch {}
    }
    grupos.forEach(group => {
      const key = group.dataset.group;
      const toggle = group.querySelector('[data-group-toggle]');
      const isCollapsed = collapsed.includes(key);
      group.classList.toggle('collapsed', isCollapsed);
      if (toggle) {
        toggle.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
        toggle.addEventListener('click', e => {
          const sidebar = document.getElementById('sidebar');
          if (!sidebar) return;
          const desktop = window.matchMedia('(min-width: 1024px)');
          const autoRail = window.matchMedia('(max-width: 1280px)');
          const rail = desktop.matches &&
            (sidebar.classList.contains('collapsed') || autoRail.matches) &&
            !sidebar.classList.contains('open');
          // En el rail, el chevrón abre el menú completo; no solo cambia el grupo.
          if (rail && !sidebar.classList.contains('sidebar--peek')) {
            e.preventDefault();
            e.stopPropagation();
            sidebar._peekSuppressed = false;
            sidebar.classList.add('sidebar--peek');
            group.classList.remove('collapsed');
            toggle.setAttribute('aria-expanded', 'true');
            return;
          }
          this.toggleSidebarGroup(key);
        });
      }
    });
  },

  // El rail colapsado se expande al pasar el ratón o al entrar con teclado.
  // Así los submenús siguen siendo alcanzables sin obligar a expandir el menú.
  initSidebarPeek() {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar || typeof window.matchMedia !== 'function') return;
    // Tablet y escritorio comparten el rail: en ambos el hover abre el menú
    // completo como capa, sin mover el contenido que hay debajo.
    const railViewport = window.matchMedia('(min-width: 768px)');
    const autoRail = window.matchMedia('(max-width: 1280px)');
    const canPeek = () => railViewport.matches &&
      (sidebar.classList.contains('collapsed') || autoRail.matches) &&
      !sidebar.classList.contains('open');
    const show = () => {
      if (sidebar._peekSuppressed) return;
      if (canPeek()) sidebar.classList.add('sidebar--peek');
    };
    const hide = () => {
      sidebar._peekSuppressed = false;
      if (!sidebar.contains(document.activeElement)) sidebar.classList.remove('sidebar--peek');
    };
    // En táctil no hay hover real: el primer toque debe abrir con el clic.
    sidebar.addEventListener('pointerenter', e => {
      if (e.pointerType === 'touch') return;
      show();
    });
    sidebar.addEventListener('pointerleave', hide);
    sidebar.addEventListener('focusin', e => {
      // El botón superior gestiona su propia expansión en el rail automático.
      if (e.target && e.target.id === 'sidebar-collapse-btn') return;
      show();
    });
    sidebar.addEventListener('focusout', e => {
      if (!sidebar.contains(e.relatedTarget)) sidebar.classList.remove('sidebar--peek');
    });
    window.addEventListener('resize', () => { if (!canPeek()) sidebar.classList.remove('sidebar--peek'); });
  },

  toggleSidebarGroup(key) {
    const group = document.querySelector('.sidebar-group[data-group="' + key + '"]');
    if (!group) return;
    group.classList.toggle('collapsed');
    const isCollapsed = group.classList.contains('collapsed');
    group.querySelector('[data-group-toggle]')?.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
    let collapsed = [];
    try { collapsed = JSON.parse(localStorage.getItem('gn_sidebar_groups') || '[]'); } catch {}
    const i = collapsed.indexOf(key);
    if (isCollapsed && i === -1) collapsed.push(key);
    if (!isCollapsed && i !== -1) collapsed.splice(i, 1);
    try { localStorage.setItem('gn_sidebar_groups', JSON.stringify(collapsed)); } catch {}
  },

  _syncSidebarGroups(page) {
    const p = String(page || '');
    document.querySelectorAll('.sidebar-group[data-group]').forEach(group => {
      const key = group.dataset.group;
      const hasChild = [...group.querySelectorAll('.sidebar-link--child')].some(l => l.dataset.page === p);
      group.classList.toggle('is-active', p === key || hasChild);
      // Al entrar en una subpagina, su grupo se abre y los demas se pliegan:
      // el menu se mantiene corto y el foco queda donde estas.
      if (!hasChild) return;
      document.querySelectorAll('.sidebar-group[data-group]').forEach(otro => {
        if (otro === group) return;
        otro.classList.add('collapsed');
        otro.querySelector('[data-group-toggle]')?.setAttribute('aria-expanded', 'false');
      });
      group.classList.remove('collapsed');
      group.querySelector('[data-group-toggle]')?.setAttribute('aria-expanded', 'true');
      let collapsed = [];
      try { collapsed = JSON.parse(localStorage.getItem('gn_sidebar_groups') || '[]'); } catch {}
      if (!Array.isArray(collapsed)) collapsed = [];
      document.querySelectorAll('.sidebar-group[data-group]').forEach(otro => {
        const k = otro.dataset.group;
        const i = collapsed.indexOf(k);
        if (k === key && i !== -1) collapsed.splice(i, 1);
        if (k !== key && i === -1) collapsed.push(k);
      });
      try { localStorage.setItem('gn_sidebar_groups', JSON.stringify(collapsed)); } catch {}
    });
  },

  toggleMasMenu() {
    const popup = document.getElementById('mas-menu-popup');
    const overlay = document.getElementById('mas-menu-overlay');
    const toggle = document.getElementById('mas-menu-toggle');
    const isOpen = popup?.style.display === 'block';
    if (isOpen) { this.closeMasMenu({ restoreFocus: true }); }
    else {
      if (popup) popup.style.display = 'block';
      overlay?.classList.add('active');
      toggle?.setAttribute('aria-expanded', 'true');
      this._lockBg(true);
      const first = popup?.querySelector('.mas-menu-item:not([style*="display: none"]):not([aria-hidden="true"])');
      if (first && typeof first.focus === 'function') {
        try { first.focus({ preventScroll: true }); } catch (_) { first.focus(); }
      }
    }
  },

  closeMasMenu(opts = {}) {
    const popup = document.getElementById('mas-menu-popup');
    const overlay = document.getElementById('mas-menu-overlay');
    const toggle = document.getElementById('mas-menu-toggle');
    const wasOpen = popup?.style.display === 'block';
    if (popup) popup.style.display = 'none';
    overlay?.classList.remove('active');
    toggle?.setAttribute('aria-expanded', 'false');
    if (wasOpen) this._lockBg(false);
    if (wasOpen && opts.restoreFocus !== false && toggle && document.activeElement && popup?.contains(document.activeElement)) {
      try { toggle.focus({ preventScroll: true }); } catch (_) { toggle.focus(); }
    } else if (wasOpen && opts.restoreFocus === true && toggle) {
      try { toggle.focus({ preventScroll: true }); } catch (_) { toggle.focus(); }
    }
  },

  setupEventListeners() {
    document.getElementById('login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;
      const btn = document.getElementById('login-submit-btn');
      const errorEl = document.getElementById('login-error');
      errorEl.classList.remove('active');
      btn.classList.add('loading');
      btn.disabled = true;

      // Sin gate de reCAPTCHA: Firebase Auth ya valida las credenciales y el
      // chequeo previo quedaba fuera del flujo real de autenticación, además de
      // bloquear accesos legítimos cuando el score del navegador era bajo.
      try {
        await Auth.loginWithEmail(email, password);
      }
      catch (err) {
        // `loginWithEmail` ya traduce el error a una frase propia y segura;
        // volver a pasarlo por `_msgLogin` perdía el detalle (p. ej. «Demasiados
        // intentos» quedaba como un mensaje genérico).
        const msg = (err && err.code === 'LOGIN_FAILED' && err.message)
          ? err.message
          : 'No se pudo iniciar sesión. Inténtalo de nuevo.';
        errorEl.textContent = msg;
        errorEl.classList.add('active');
      }
      finally { btn.classList.remove('loading'); btn.disabled = false; }
    });

    document.getElementById('logout-btn')?.addEventListener('click', () => Auth.logout());
    document.getElementById('mobile-logout-btn')?.addEventListener('click', () => Auth.logout());

    document.getElementById('password-toggle')?.addEventListener('click', () => {
      const input = document.getElementById('password');
      const btn = document.getElementById('password-toggle');
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn?.setAttribute('title', show ? 'Ocultar contrasena' : 'Mostrar contrasena');
      btn?.setAttribute('aria-label', show ? 'Ocultar contrasena' : 'Mostrar contrasena');
    });

    document.addEventListener('keydown', (e) => {
      const popup = document.getElementById('mas-menu-popup');
      const masOpen = popup?.style.display === 'block';

      if (masOpen && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
        const items = [...popup.querySelectorAll('.mas-menu-item')].filter(el =>
          el.offsetParent !== null && getComputedStyle(el).display !== 'none' && el.getAttribute('aria-hidden') !== 'true'
        );
        if (items.length) {
          e.preventDefault();
          const idx = items.indexOf(document.activeElement);
          let nextIdx = 0;
          if (e.key === 'Home') nextIdx = 0;
          else if (e.key === 'End') nextIdx = items.length - 1;
          else if (e.key === 'ArrowDown') nextIdx = idx < 0 ? 0 : (idx + 1) % items.length;
          else if (e.key === 'ArrowUp') nextIdx = idx < 0 ? items.length - 1 : (idx - 1 + items.length) % items.length;
          try { items[nextIdx].focus({ preventScroll: true }); } catch (_) { items[nextIdx].focus(); }
        }
        return;
      }

      if (e.key === 'Tab') {
        const open = [...document.querySelectorAll('.modal-overlay')].filter(m => m.style.display === 'flex');
        if (!open.length) {
          if (masOpen) {
            const items = [...popup.querySelectorAll('.mas-menu-item')].filter(el =>
              el.offsetParent !== null && getComputedStyle(el).display !== 'none' && el.getAttribute('aria-hidden') !== 'true'
            );
            if (items.length) {
              const first = items[0], last = items[items.length - 1];
              if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
              else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            }
          }
          return;
        }
        const top = open[open.length - 1];
        const f = [...top.querySelectorAll('button, input, select, textarea, a[href], [tabindex]')].filter(x => !x.disabled && x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        return;
      }

      if (e.key !== 'Escape' && e.key !== 'Enter' && e.key !== ' ') return;
      if (e.key === 'Enter' || e.key === ' ') {
        const t = e.target?.closest?.('[role="button"]');
        if (t && !['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA'].includes(t.tagName)) {
          e.preventDefault();
          t.click();
        }
        return;
      }
      if (typeof Dashboard !== 'undefined' && typeof Dashboard._modalCloseTop === 'function' && Dashboard._modalCloseTop()) return;
      this.closeMasMenu({ restoreFocus: true });
      this.closeSidebar();
    });
    document.getElementById('sidebar-toggle')?.addEventListener('click', () => this.toggleSidebar());
    document.getElementById('sidebar-collapse-btn')?.addEventListener('click', () => this.toggleSidebarCollapse());

    // Botón "Ir arriba" (móvil)
    const scrollBtn = document.getElementById('scroll-to-top');
    if (scrollBtn) {
      window.addEventListener('scroll', () => {
        if (window.scrollY > 2 * window.innerHeight) {
          scrollBtn.classList.add('visible');
        } else {
          scrollBtn.classList.remove('visible');
        }
      }, { passive: true });
      scrollBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    document.querySelectorAll('.sidebar-link[data-page]').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        location.hash = link.dataset.page;
      });
    });

    document.querySelectorAll('.bottom-nav-item[data-page]').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        location.hash = link.dataset.page;
      });
    });

    document.getElementById('mas-menu-toggle')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.toggleMasMenu();
    });

    document.getElementById('mas-menu-overlay')?.addEventListener('click', () => this.closeMasMenu());

    document.querySelectorAll('.mas-menu-item[data-page]').forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        this.closeMasMenu({ restoreFocus: false });
        location.hash = item.dataset.page;
      });
    });

    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('sidebar-overlay')) this.closeSidebar();
    });
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
