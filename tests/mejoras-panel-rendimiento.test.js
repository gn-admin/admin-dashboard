/**
 * Mejoras de UI/UX y rendimiento del panel y del gestor web (puntos 2-10):
 * esqueletos por bloque, botones al guardar, salida de modales, búsqueda
 * inmediata, carga diferida de imágenes, listas largas y movimiento reducido.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Dashboard = require('../src/js/dashboard.js');
const Web = require('../src/js/web.js');

const raiz = path.join(__dirname, '..');
const leer = (rel) => fs.readFileSync(path.join(raiz, rel), 'utf8');

describe('Botones al guardar', () => {
  it('bloquea todos los botones de envío, muestra spinner y los restaura', () => {
    const crearBoton = (html) => ({
      innerHTML: html, disabled: false, isConnected: true, attrs: {},
      setAttribute(k, v) { this.attrs[k] = v; },
      removeAttribute(k) { delete this.attrs[k]; }
    });
    const b1 = crearBoton('Guardar');
    const b2 = crearBoton('Guardar borrador');
    const form = { dataset: {}, querySelectorAll: () => [b1, b2] };
    const fin = Dashboard._guardando(form);
    assert.ok(fin);
    assert.equal(form.dataset.guardando, '1');
    [b1, b2].forEach((b) => {
      assert.equal(b.disabled, true);
      assert.equal(b.attrs['aria-busy'], 'true');
      assert.match(b.innerHTML, /btn-spinner/);
      assert.match(b.innerHTML, /Guardando…/);
    });
    assert.equal(Dashboard._guardando(form), null, 'un segundo envío no se duplica');
    fin();
    fin();
    assert.equal(form.dataset.guardando, undefined);
    assert.equal(b1.disabled, false);
    assert.equal(b1.innerHTML, 'Guardar');
    assert.equal(b2.innerHTML, 'Guardar borrador');
    assert.equal(b1.attrs['aria-busy'], undefined);
  });
});

describe('Salida suave de modales', () => {
  it('marca is-closing y oculta al terminar; con movimiento reducido oculta al instante', async () => {
    const crearModal = () => {
      const clases = new Set();
      return {
        style: { display: 'flex' },
        classList: {
          add(c) { clases.add(c); },
          remove(c) { clases.delete(c); },
          contains(c) { return clases.has(c); }
        }
      };
    };
    const previoWindow = global.window;
    try {
      const instantaneo = crearModal();
      global.window = { matchMedia: () => ({ matches: true }) };
      Dashboard._cerrarModalConSalida(instantaneo);
      assert.equal(instantaneo.style.display, 'none');
      assert.equal(instantaneo.classList.contains('is-closing'), false);

      const animado = crearModal();
      global.window = { matchMedia: () => ({ matches: false }) };
      Dashboard._cerrarModalConSalida(animado);
      assert.equal(animado.classList.contains('is-closing'), true);
      assert.equal(animado.style.display, 'flex');
      await new Promise(r => setTimeout(r, 200));
      assert.equal(animado.classList.contains('is-closing'), false);
      assert.equal(animado.style.display, 'none');

      const reabierto = crearModal();
      Dashboard._cerrarModalConSalida(reabierto);
      Dashboard._prepararModalParaAbrir(reabierto);
      assert.equal(reabierto.classList.contains('is-closing'), false);
    } finally {
      if (previoWindow === undefined) delete global.window;
      else global.window = previoWindow;
    }
  });
});

describe('Búsqueda del gestor web: local al instante y servidor con retardo', () => {
  it('repinta con lo cargado y pide al servidor solo tras la pausa', async () => {
    const previoDoc = global.document;
    const previoIcons = global.Icons;
    const cont = { innerHTML: 'inicial' };
    global.document = { getElementById: id => (id === 'web-lista' ? cont : null) };
    global.Icons = { plus: 'i', refresh: 'i', eye: 'i', trash: 'i', pencil: 'i', checkCircle: 'i', fileText: 'i', alertTriangle: 'i', search: 'i', users: 'i', paw: 'i', settings: 'i', clipboard: 'i' };
    let servidor = 0;
    try {
      const ctx = Object.assign({}, Web, {
        tab: 'animal', animales: [], eventos: [], grupos: [], resumen: null,
        _filtros: { q: '', estado: '' }, _filtroServidor: true,
        _refrescarServidor: async () => { servidor += 1; }
      });
      ctx.buscar('lun');
      assert.equal(servidor, 0);
      assert.match(cont.innerHTML, /«lun»/, 'pinta al instante lo que ya está cargado');
      await new Promise(r => setTimeout(r, 320));
      assert.equal(servidor, 1, 'consulta el servidor una sola vez tras el retardo');
      ctx._cancelarBusqueda();
    } finally {
      global.document = previoDoc;
      if (previoIcons === undefined) delete global.Icons;
      else global.Icons = previoIcons;
    }
  });
});

describe('Esqueletos por bloque y estados de error', () => {
  it('Irun y Milanuncios muestran esqueleto con su forma, no spinner', () => {
    const irun = Dashboard._irunCargandoHtml('Cargando informe de Irun…');
    const milan = Dashboard._milanCargandoHtml('Cargando informe de Milanuncios…');
    [irun, milan].forEach((html) => {
      assert.match(html, /role="status"/);
      assert.match(html, /skeleton-line/);
      assert.doesNotMatch(html, /-spinner/);
    });
    const dash = leer('src/js/dashboard.js');
    assert.match(dash, /data-arg0="irun">\$\{Icons\.refresh \|\| ''\} Reintentar/);
    assert.match(dash, /data-arg0="milanuncios">\$\{Icons\.refresh \|\| ''\} Reintentar/);
    assert.match(leer('src/js/dashboard-backups.js'), /Cargando copias de seguridad…[\s\S]{0,200}skeleton-line/);
  });

  it('con contenido previo conserva cabecera, filtros y barras y cambia solo la zona de datos', () => {
    const crearHijo = (clase, extra) => Object.assign({
      nodeType: 1, clases: new Set(clase ? [clase] : []), quitado: false,
      classList: { contains(c) { return this._s.has(c); }, add(c) { this._s.add(c); } },
      matches(sel) { return sel.split(',').map(s => s.trim().replace(/^\./, '')).some(c => this.clases.has(c)); },
      remove() { this.quitado = true; }
    }, extra || {});
    const icono = (clase) => {
      const h = crearHijo(clase);
      h.classList._s = h.clases;
      return h;
    };
    const head = icono('screen-head');
    const filtros = icono('filters-bar');
    const cabeceraLista = icono('list-header');
    const datos = icono('card');
    let insertado = '';
    const cont = {
      children: [head, filtros, cabeceraLista, datos],
      classList: { _s: new Set(), add(c) { this._s.add(c); } },
      insertAdjacentHTML(pos, html) { insertado = html; }
    };
    const el = { querySelector: (sel) => sel === '.page-list-container' ? cont : null };
    const ok = Dashboard._esqueletoEnZonaDatos(el, 'socios-activos', null);
    assert.equal(ok, true);
    assert.equal(datos.quitado, true);
    assert.equal(head.quitado, false);
    assert.equal(filtros.quitado, false);
    assert.equal(cabeceraLista.quitado, false);
    assert.match(insertado, /data-esqueleto-bloque="1"/);
    assert.match(insertado, /role="status"/);
    assert.match(insertado, /skeleton-table-row/);
    assert.equal(cont.classList._s.has('carga-bloques'), true);

    let insertadoAnimales = '';
    const contA = {
      children: [icono('screen-head'), icono('filters-bar'), icono('animal-grid')],
      classList: { add() {} },
      insertAdjacentHTML(pos, html) { insertadoAnimales = html; }
    };
    const elA = { querySelector: (sel) => sel === '.page-list-container' ? contA : null };
    assert.equal(Dashboard._esqueletoEnZonaDatos(elA, 'animales', null), true);
    assert.match(insertadoAnimales, /skeleton-grid/);
    assert.match(insertadoAnimales, /skeleton-thumb/);
  });

  it('un hub conserva la cabecera y pinta tarjetas KPI y paneles', () => {
    const crearHijo = (clase) => ({
      nodeType: 1, classes: new Set([clase]), quitado: false,
      classList: { contains: () => false, add() {} },
      matches(sel) { return sel.split(',').map(s => s.trim().replace(/^\./, '')).some(c => this.classes.has(c)); },
      remove() { this.quitado = true; }
    });
    let insertado = '';
    const cont = {
      children: [crearHijo('screen-head'), crearHijo('stats-grid')],
      classList: { add() {} },
      insertAdjacentHTML(pos, html) { insertado = html; }
    };
    const el = { querySelector: () => cont };
    assert.equal(Dashboard._esqueletoEnZonaDatos(el, 'socios', null), true);
    assert.match(insertado, /skeleton-kpis/);
    assert.match(insertado, /skeleton-panels/);
  });

  it('al volver a una pantalla con contenido no se usa el esqueleto de pantalla completa', () => {
    const chrome = { nodeType: 1, classes: new Set(['screen-head']), classList: { contains: () => false, add() {} }, matches(sel) { return sel.includes('screen-head'); }, remove() {} };
    const datos = { nodeType: 1, classes: new Set(['card']), classList: { contains: () => false, add() {} }, matches() { return false; }, remove() {} };
    const cont = { children: [chrome, datos], classList: { add() {} }, insertAdjacentHTML() {} };
    const el = { innerHTML: 'contenido previo', querySelector: (sel) => sel === '.page-list-container' ? cont : null };
    const previo = Dashboard._pageSkeleton;
    Dashboard._pageSkeleton = () => '<div class="page-skeleton">completo</div>';
    try {
      Dashboard._ponerEsqueletoCarga(el, 'socios-activos');
      assert.equal(el.innerHTML, 'contenido previo', 'no tapa la pantalla con el esqueleto completo');
      const vacio = { innerHTML: '', querySelector: () => null };
      Dashboard._ponerEsqueletoCarga(vacio, 'socios-activos');
      assert.match(vacio.innerHTML, /page-skeleton/);
    } finally {
      Dashboard._pageSkeleton = previo;
    }
  });

  it('las pantallas con cabecera propia no se tapan con el esqueleto genérico', () => {
    const dash = leer('src/js/dashboard.js');
    assert.match(dash, /const propio = page === 'web' \|\| page === 'web-publicaciones' \|\| page === 'web-consultas' \|\| page === 'irun' \|\| page === 'milanuncios' \|\| page === 'backups'/);
  });
});

describe('Rendimiento visual y accesibilidad', () => {
  it('portada de la ficha con prioridad alta y miniaturas diferidas', () => {
    const dash = leer('src/js/dashboard.js');
    assert.match(dash, /class="foto-hero"[\s\S]{0,260}fetchpriority="high" decoding="async"/);
    const css = leer('src/css/styles.css');
    assert.match(css, /\.web-tabla tbody tr,\s*\.personas-table tbody tr\s*\{[^}]*content-visibility:\s*auto/);
    assert.match(css, /\.animal-card\s*\{[^}]*content-visibility:\s*auto/);
    assert.match(css, /@media print\s*\{[^}]*content-visibility:\s*visible !important/);
  });

  it('modales tienen salida animada y el movimiento reducido quita animaciones infinitas', () => {
    const css = leer('src/css/styles.css');
    assert.match(css, /\.modal-overlay\.is-closing\s*\{[^}]*animation:\s*modalFadeOut/);
    assert.match(css, /@keyframes modalSlideOut/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]{0,400}\.btn-spinner[\s\S]{0,200}animation:\s*none !important/);
    const dash = leer('src/js/dashboard.js');
    assert.match(dash, /_prepararModalParaAbrir\(modal\);\s*modal\.style\.display = 'flex';/);
  });
});
