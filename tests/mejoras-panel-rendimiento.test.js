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

  it('las pantallas con cabecera propia no se tapan con el esqueleto genérico', () => {
    const dash = leer('src/js/dashboard.js');
    assert.match(dash, /esqueletoPropio = page === 'web' \|\| page === 'web-publicaciones' \|\| page === 'web-consultas' \|\| page === 'irun' \|\| page === 'milanuncios' \|\| page === 'backups'/);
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
