/**
 * PWA: instalacion como app (Android/escritorio via beforeinstallprompt e
 * iOS via guia paso a paso) y registro del service worker.
 *
 * No depende del login: los botones de instalar viven tambien en la pantalla
 * de acceso. Todo es best-effort; si el navegador no soporta instalacion se
 * muestra la guia generica.
 */
const Pwa = {
  deferred: null,
  _inited: false,
  _installed: false,
  _updateReady: false,

  init() {
    if (this._inited) return;
    this._inited = true;

    const icon = (typeof Icons !== 'undefined' && Icons.download) || '';
    const setIcon = id => { const el = document.getElementById(id); if (el) el.innerHTML = icon; };
    setIcon('pwa-install-btn-icon');
    setIcon('pwa-login-install-icon');

    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      this.deferred = e;
      this.refresh();
    });
    window.addEventListener('appinstalled', () => {
      this.deferred = null;
      this._installed = true;
      this.closeGuide();
      this.refresh();
      this._toast('Grupo Nebak instalada. Abrela desde tu pantalla de inicio.', 'success');
    });

    document.getElementById('pwa-install-btn')?.addEventListener('click', () => this.install());
    document.getElementById('pwa-install-side')?.addEventListener('click', () => this.install());
    document.getElementById('pwa-login-install')?.addEventListener('click', () => this.install());
    document.getElementById('pwa-modal-close')?.addEventListener('click', () => this.closeGuide());
    document.getElementById('pwa-modal')?.addEventListener('click', e => {
      if (e.target.id === 'pwa-modal') this.closeGuide();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this._guideOpen()) this.closeGuide();
    });

    try {
      const mq = window.matchMedia('(display-mode: standalone)');
      if (mq.addEventListener) mq.addEventListener('change', () => this.refresh());
    } catch {}

    this.registerSW();
    this.refresh();
  },

  isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
      || (window.matchMedia && window.matchMedia('(display-mode: window-controls-overlay)').matches)
      || window.navigator.standalone === true;
  },

  isIOS() {
    const ua = navigator.userAgent || '';
    const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return iOS && !window.MSStream;
  },

  canInstall() {
    return !this.isStandalone() && !this._installed;
  },

  // Muestra/oculta los accesos de instalacion segun el estado real.
  refresh() {
    const visible = this.canInstall();
    ['pwa-install-btn', 'pwa-login-install'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = visible ? (el.tagName === 'BUTTON' ? '' : 'flex') : 'none';
    });
  },

  async install() {
    if (this.deferred) {
      const prompt = this.deferred;
      this.deferred = null;
      this.closeGuide();
      try {
        prompt.prompt();
        await prompt.userChoice;
      } catch {}
      this.refresh();
      return;
    }
    this.showGuide();
  },

  _guideOpen() {
    return document.getElementById('pwa-modal')?.style.display === 'flex';
  },

  showGuide() {
    const body = document.getElementById('pwa-guide-body');
    const modal = document.getElementById('pwa-modal');
    if (!body || !modal) return;
    const ios = this.isIOS();
    const steps = ios
      ? [
          'Abre esta pagina en <strong>Safari</strong>.',
          'Toca el boton <strong>Compartir</strong> (cuadrado con flecha).',
          'Elige <strong>Anadir a pantalla de inicio</strong>.',
          'Confirma con <strong>Anadir</strong>. La app aparecera junto al resto.'
        ]
      : [
          'Abre el menu del navegador (los tres puntos).',
          'Elige <strong>Instalar aplicacion</strong> o <strong>Instalar Grupo Nebak</strong>.',
          'Confirma con <strong>Instalar</strong>.',
          'La app se abrira en su propia ventana, sin barra del navegador.'
        ];
    body.innerHTML = `
      <div class="pwa-guide">
        <p class="pwa-guide-lead">Instala la app para abrirla a pantalla completa, con su icono en la pantalla de inicio y sin barra del navegador.</p>
        <div class="pwa-guide-brand">
          <img src="assets/icons/icon-192.png" alt="" class="pwa-guide-logo">
          <div>
            <div class="pwa-guide-name">Grupo Nebak</div>
            <div class="pwa-guide-meta">Panel de administración</div>
          </div>
        </div>
        ${this.deferred ? '<button type="button" class="btn btn-primary btn-full" id="pwa-guide-install">Instalar ahora</button>' : ''}
        <ol class="pwa-guide-steps">
          ${steps.map((s, i) => `<li class="pwa-guide-step"><span class="pwa-guide-num">${i + 1}</span><span>${s}</span></li>`).join('')}
        </ol>
        <p class="pwa-guide-note">${ios ? 'En iPhone/iPad la instalacion solo esta disponible desde Safari.' : 'Si no ves la opcion, actualiza el navegador o abrelo en Chrome/Edge.'}</p>
      </div>`;
    modal.style.display = 'flex';
    document.body.classList.add('pwa-modal-open');
    document.getElementById('pwa-guide-install')?.addEventListener('click', () => this.install());
  },

  closeGuide() {
    const modal = document.getElementById('pwa-modal');
    if (modal) modal.style.display = 'none';
    document.body.classList.remove('pwa-modal-open');
  },

  /**
   * La version nueva se recarga sola, sin cerrar la app. El SW nuevo toma el
   * control (skipWaiting) y `controllerchange` dispara la recarga; si en ese
   * momento hay un formulario abierto o el foco en un campo, se espera a que
   * la app quede libre o pase a segundo plano para no perder lo escrito.
   */
  registerSW() {
    if (!('serviceWorker' in navigator)) return;
    const contenedor = navigator.serviceWorker;
    this._huboControlador = !!contenedor.controller;
    contenedor.addEventListener('controllerchange', () => {
      if (!this._huboControlador) { this._huboControlador = true; return; }
      this._programarRecarga();
    });
    navigator.serviceWorker.register('sw.js').then(reg => {
      this._reg = reg;
      // Buscar version nueva al volver a la app, cada 15 minutos y una vez
      // al minuto de abrir. Sin esto, el navegador solo mira en cada visita.
      const comprobar = () => { try { reg.update(); } catch (e) {} };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') comprobar();
      });
      setTimeout(comprobar, 60 * 1000);
      this._cada = setInterval(comprobar, 15 * 60 * 1000);
      const check = () => {
        if (reg.waiting || reg.installing) this._updateReady = true;
      };
      check();
      reg.addEventListener('updatefound', () => {
        const sw = reg.installing;
        if (!sw) return;
        sw.addEventListener('statechange', () => {
          if (sw.state === 'installed' && navigator.serviceWorker.controller) {
            this._updateReady = true;
            this._toast('Version nueva. Se actualiza sola en un momento.', 'warning');
          }
        });
      });
    }).catch(() => {});
  },

  /** Recarga cuando la version nueva toma el control y no hay trabajo en curso. */
  _programarRecarga() {
    if (this._recargando) return;
    if (this._intentarRecarga()) return;
    if (this._recargaTimer) return;
    this._recargaTimer = setInterval(() => { this._intentarRecarga(); }, 3000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this._intentarRecarga();
    });
  },

  _intentarRecarga() {
    if (this._recargando) return true;
    if (!this._puedeRecargar()) {
      if (!this._avisoRecargaPendiente) {
        this._avisoRecargaPendiente = true;
        this._toast('Hay trabajo sin guardar. Se actualizara cuando termines.', 'warning');
      }
      return false;
    }
    this._avisoRecargaPendiente = false;
    this._recargando = true;
    if (this._recargaTimer) { clearInterval(this._recargaTimer); this._recargaTimer = null; }
    this._toast('Actualizando a la version nueva...', 'info');
    setTimeout(() => { try { location.reload(); } catch (e) {} }, 250);
    return true;
  },

  /** Con un formulario abierto o el foco en un campo no se recarga. */
  _puedeRecargar() {
    try {
      // Formularios sucios o guardando: no recargar.
      if (document.querySelector('[data-dirty="true"], [data-guardando]')) return false;
      // Cola offline con operaciones pendientes.
      try {
        const raw = localStorage.getItem('gn_pending_ops');
        if (raw) {
          const ops = JSON.parse(raw);
          if (Array.isArray(ops) && ops.length) return false;
        }
      } catch (e) {}
      const abierto = Array.from(document.querySelectorAll('.modal-overlay')).some(el => {
        const estilo = window.getComputedStyle(el);
        return estilo.display !== 'none' && estilo.visibility !== 'hidden';
      });
      if (abierto) return false;
      const activo = document.activeElement;
      if (activo && /^(INPUT|TEXTAREA|SELECT)$/.test(String(activo.tagName || ''))) return false;
      if (activo && activo.isContentEditable) return false;
      // En pestaña visible con foco en un campo editable, esperar.
      if (document.visibilityState === 'visible' && activo && (activo.tagName === 'INPUT' || activo.tagName === 'TEXTAREA')) return false;
      return true;
    } catch (e) { return false; }
  },

  _toast(msg, tipo) {
    try {
      if (typeof Dashboard !== 'undefined' && Dashboard.showSnackbar) Dashboard.showSnackbar(msg, tipo);
    } catch {}
  }
};

document.addEventListener('DOMContentLoaded', () => Pwa.init());
