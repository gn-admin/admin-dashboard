// Utilidades compartidas (Fase 3 - modularización incremental)
const Utils = {
  esc(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  debounce(fn, delay = 300) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), delay);
    };
  },

  partesFecha(f) {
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

  tsFecha(f) {
    if (!f) return 0;
    const p = Utils.partesFecha(f);
    if (p) return Date.UTC(p.y, p.m, p.d);
    const d = Date.parse(String(f).trim().replace(' ', 'T'));
    return isNaN(d) ? 0 : d;
  },

  // Formato español: dd/mm/aaaa y hora de 24 horas. Antes salía
  // «2026/12/13 09:12 PM», que no coincide con el resto del panel.
  fechaCorta(d, conHora) {
    const pad = n => String(n).padStart(2, '0');
    const fecha = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
    if (!conHora) return fecha;
    return `${fecha} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  },

  fmtFecha(v) {
    if (v === undefined || v === null || v === '') return '—';
    if (v instanceof Date) {
      return isNaN(v.getTime()) ? '—' : Utils.fechaCorta(v, !!(v.getHours() || v.getMinutes()));
    }
    const s = String(v).trim();
    if (!s) return '—';
    let d = null, conHora = false;
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
      conHora = !!m[4];
    } else if ((m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/))) {
      d = new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
      conHora = !!m[4];
    } else {
      const p = Utils.partesFecha(s);
      if (p) d = new Date(p.y, p.m, p.d);
    }
    if (!d || isNaN(d.getTime())) return s;
    // Un campo que solo guarda el día (p. ej. «2026-12-11 00:00:00») no debe
    // mostrar una hora que no existe.
    if (conHora && !d.getHours() && !d.getMinutes()) conHora = false;
    return Utils.fechaCorta(d, conHora);
  },

  // Fecha y hora local en el formato que guardan las hojas. `toISOString()`
  // pasa a UTC y en invierno la ficha mostraría una hora menos.
  fechaHoraLocal(d = new Date()) {
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  },

  fmtFechaHora(v) {
    if (!v) return '';
    try {
      const d = new Date(String(v).replace(' ', 'T'));
      if (isNaN(d.getTime())) return Utils.fmtFecha(v);
      return Utils.fechaCorta(d, true);
    } catch { return Utils.fmtFecha(v); }
  },

  tipoLogLabel(tipo) {
    const m = {
      adopcion: 'Adopcion', acogida: 'Acogida', candidatura: 'Candidatura',
      apadrinamiento: 'Apadrinamiento', 'apadrinamiento-fin': 'Fin apadrinamiento',
      'padrino-convertido': 'Padrino a socio', gasto: 'Gasto', donacion: 'Donacion',
      contrato: 'Contrato', seguimiento: 'Seguimiento', blacklist: 'Lista negra',
      voluntariado: 'Voluntariado'
    };
    return m[tipo] || tipo || 'General';
  },

  tipoLogCls(tipo) {
    if (tipo === 'blacklist') return 'descartada';
    if (tipo === 'gasto' || tipo === 'donacion') return 'en_proceso';
    if (tipo === 'adopcion' || tipo === 'candidatura' || tipo === 'contrato') return 'aprobada';
    return '';
  },

  euros(v) {
    const n = parseFloat(String(v ?? '').replace(',', '.')) || 0;
    return n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  },

  snackTipo(err) {
    const st = err && err.status;
    if (st === 'warning' || st === 'success' || st === 'error' || st === 'neutral') return st;
    if (err && err.code === 429) return 'warning';
    const m = String((err && (err.message || err.error)) || '').toLowerCase();
    if (m && /sin configurar|no configurado|demasiadas peticiones|espera unos segundos/.test(m)) return 'warning';
    if (m && /http\s*\d{3}/.test(m)) return 'error';
    return 'neutral';
  }
};

// Aviso discreto de recarga en segundo plano (panel y gestor web).
// - Solo aparece si la recarga sigue en curso a los 1,5 s (ESPERA_MS).
// - Si ya apareció, se queda al menos 0,6 s (MIN_VISIBLE_MS) para no parpadear.
// - Varias recargas a la vez comparten un solo aviso: se oculta cuando acaban todas.
// El elemento vive en `index.html` como región viva (`role="status"`), oculto
// con opacidad para que los lectores de pantalla anuncien el texto al mostrarse.
const IndicadorRecarga = {
  ESPERA_MS: 1500,
  MIN_VISIBLE_MS: 600,
  _pendientes: 0,
  _timer: null,
  _ocultarTimer: null,
  _limpiarTimer: null,
  _visibleDesde: 0,

  _el() {
    if (typeof document === 'undefined') return null;
    if (typeof document.getElementById === 'function') {
      const existente = document.getElementById('indicador-recarga');
      if (existente) return existente;
    }
    if (typeof document.createElement !== 'function' || !document.body) return null;
    const el = document.createElement('div');
    el.id = 'indicador-recarga';
    el.className = 'indicador-recarga';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<span class="indicador-recarga-spinner" aria-hidden="true"></span><span class="indicador-recarga-texto"></span>';
    document.body.appendChild(el);
    return el;
  },

  _texto(el) {
    return (el && typeof el.querySelector === 'function') ? el.querySelector('.indicador-recarga-texto') : null;
  },

  /** Empieza a contar una recarga. Devuelve la función que la termina (idempotente). */
  iniciar() {
    let hecho = false;
    if (this._ocultarTimer) { clearTimeout(this._ocultarTimer); this._ocultarTimer = null; }
    if (this._limpiarTimer) { clearTimeout(this._limpiarTimer); this._limpiarTimer = null; }
    this._pendientes += 1;
    if (this._pendientes === 1) {
      const self = this;
      this._timer = setTimeout(() => { self._timer = null; self._mostrar(); }, this.ESPERA_MS);
    }
    return () => {
      if (hecho) return;
      hecho = true;
      this._pendientes = Math.max(0, this._pendientes - 1);
      if (this._pendientes) return;
      if (this._timer) { clearTimeout(this._timer); this._timer = null; }
      this._ocultar();
    };
  },

  _mostrar() {
    if (!this._pendientes) return;
    const el = this._el();
    if (!el) return;
    if (typeof el.classList === 'object' && el.classList && typeof el.classList.contains === 'function' && el.classList.contains('is-visible')) return;
    if (this._limpiarTimer) { clearTimeout(this._limpiarTimer); this._limpiarTimer = null; }
    const txt = this._texto(el);
    if (txt) txt.textContent = 'Actualizando…';
    if (el.classList && typeof el.classList.add === 'function') el.classList.add('is-visible');
    this._visibleDesde = Date.now();
  },

  _ocultar() {
    const el = this._el();
    if (!el) return;
    const visible = el.classList && typeof el.classList.contains === 'function' && el.classList.contains('is-visible');
    if (!visible) return;
    const restante = Math.max(0, this.MIN_VISIBLE_MS - (Date.now() - this._visibleDesde));
    const ocultarYa = () => {
      this._ocultarTimer = null;
      if (this._pendientes) return;
      const actual = this._el();
      if (!actual) return;
      if (actual.classList && typeof actual.classList.remove === 'function') actual.classList.remove('is-visible');
      // El texto se vacía cuando termina el fundido para poder anunciarlo de nuevo.
      this._limpiarTimer = setTimeout(() => {
        this._limpiarTimer = null;
        if (this._pendientes) return;
        const txt = this._texto(this._el());
        if (txt) txt.textContent = '';
      }, 220);
    };
    if (restante <= 0) { ocultarYa(); return; }
    const self = this;
    this._ocultarTimer = setTimeout(ocultarYa, restante);
  },

  /** Envuelve una función o promesa: cuenta como recarga hasta que termina. */
  rastrear(fn) {
    const fin = this.iniciar();
    try {
      const r = fn();
      if (r && typeof r.then === 'function') {
        return r.then(
          (v) => { fin(); return v; },
          (e) => { fin(); throw e; }
        );
      }
      fin();
      return r;
    } catch (e) {
      fin();
      throw e;
    }
  }
};
