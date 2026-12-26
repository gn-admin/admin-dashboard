/**
 * Indicador discreto de recarga en segundo plano.
 * Comprueba el comportamiento con reloj falso: no aparece en recargas rápidas,
 * sale a los 1,5 s, respeta el tiempo mínimo visible, no parpadea con recargas
 * solapadas y se libera cuando la promesa falla.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const raiz = path.join(__dirname, '..');
const fuenteUtils = fs.readFileSync(path.join(raiz, 'src/js/utils.js'), 'utf8');
const leer = (rel) => fs.readFileSync(path.join(raiz, rel), 'utf8');

function crearReloj() {
  let ahora = 0;
  let seq = 0;
  const timers = new Map();
  return {
    ahora: () => ahora,
    setTimeout(fn, ms) {
      const id = ++seq;
      timers.set(id, { fn, at: ahora + Math.max(0, Number(ms) || 0) });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    avanzar(ms) {
      const objetivo = ahora + ms;
      for (let guardia = 0; guardia < 1000; guardia++) {
        let siguiente = null;
        for (const [id, t] of timers) {
          if (t.at <= objetivo && (!siguiente || t.at < siguiente.t.at)) siguiente = { id, t };
        }
        if (!siguiente) break;
        timers.delete(siguiente.id);
        ahora = siguiente.t.at;
        siguiente.t.fn();
      }
      ahora = objetivo;
    }
  };
}

function crearDom() {
  const clases = new Set();
  const texto = { textContent: '' };
  const el = {
    id: 'indicador-recarga',
    className: 'indicador-recarga',
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; },
    querySelector(sel) { return sel === '.indicador-recarga-texto' ? texto : null; },
    classList: {
      add(c) { clases.add(c); },
      remove(c) { clases.delete(c); },
      contains(c) { return clases.has(c); }
    }
  };
  const document = {
    getElementById(id) { return id === 'indicador-recarga' ? el : null; },
    createElement() { return el; },
    body: { appendChild() {} }
  };
  return { el, texto, clases, document };
}

function cargarIndicador() {
  const reloj = crearReloj();
  const dom = crearDom();
  const ctx = {
    Date: { now: () => reloj.ahora() },
    setTimeout: reloj.setTimeout,
    clearTimeout: reloj.clearTimeout,
    document: dom.document
  };
  vm.createContext(ctx);
  vm.runInContext(fuenteUtils + '\n;globalThis.IndicadorRecarga = IndicadorRecarga;', ctx);
  return { indicador: ctx.IndicadorRecarga, reloj, dom };
}

describe('IndicadorRecarga: tiempos', () => {
  it('no aparece si la recarga acaba antes de 1,5 s', () => {
    const { indicador, reloj, dom } = cargarIndicador();
    const fin = indicador.iniciar();
    reloj.avanzar(1200);
    fin();
    reloj.avanzar(3000);
    assert.equal(dom.clases.has('is-visible'), false);
    assert.equal(dom.texto.textContent, '');
  });

  it('aparece a los 1,5 s y se queda al menos 0,6 s después de terminar', () => {
    const { indicador, reloj, dom } = cargarIndicador();
    const fin = indicador.iniciar();
    reloj.avanzar(1499);
    assert.equal(dom.clases.has('is-visible'), false);
    reloj.avanzar(1);
    assert.equal(dom.clases.has('is-visible'), true);
    assert.equal(dom.texto.textContent, 'Actualizando…');
    reloj.avanzar(100); // 1,6 s: termina justo después de aparecer
    fin();
    reloj.avanzar(499); // 2,099 s: aún dentro del mínimo visible
    assert.equal(dom.clases.has('is-visible'), true);
    reloj.avanzar(1); // 2,1 s: se oculta
    assert.equal(dom.clases.has('is-visible'), false);
  });

  it('varias recargas solapadas comparten un solo aviso y se oculta al acabar todas', () => {
    const { indicador, reloj, dom } = cargarIndicador();
    const a = indicador.iniciar();
    reloj.avanzar(1000);
    const b = indicador.iniciar();
    reloj.avanzar(600);
    assert.equal(dom.clases.has('is-visible'), true);
    a();
    a(); // terminar dos veces no descuenta dos veces
    reloj.avanzar(1500);
    assert.equal(dom.clases.has('is-visible'), true, 'b sigue en curso');
    b();
    reloj.avanzar(600);
    assert.equal(dom.clases.has('is-visible'), false);
    assert.equal(indicador._pendientes, 0);
  });

  it('rastrear libera el indicador si la promesa falla y propaga el error', async () => {
    const { indicador, reloj, dom } = cargarIndicador();
    const p = indicador.rastrear(() => new Promise((_, reject) => reject(new Error('red caída'))));
    reloj.avanzar(1500);
    assert.equal(dom.clases.has('is-visible'), true);
    await assert.rejects(p, /red caída/);
    reloj.avanzar(600);
    assert.equal(dom.clases.has('is-visible'), false);
    assert.equal(indicador._pendientes, 0);
  });
});

describe('IndicadorRecarga: contrato en la interfaz', () => {
  it('el aviso es una región viva oculta con opacidad, no con display:none', () => {
    const html = leer('src/index.html');
    assert.match(html, /id="indicador-recarga"[^>]*role="status"[^>]*aria-live="polite"/);
    const css = leer('src/css/styles.css');
    assert.match(css, /\.indicador-recarga\s*\{[^}]*opacity:\s*0;/);
    assert.match(css, /\.indicador-recarga\.is-visible\s*\{[^}]*opacity:\s*1;/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\.indicador-recarga-spinner\s*\{\s*animation:\s*none;/);
    assert.match(css, /@media \(max-width: 1023px\)\s*\{\s*\.indicador-recarga\s*\{[^}]*top:\s*auto;/);
  });

  it('el panel y el gestor web envuelven sus recargas en segundo plano', () => {
    const dash = leer('src/js/dashboard.js');
    assert.match(dash, /_conIndicadorRecarga\(\(\) => this\._refrescarListaVisibleBase\(cambios\)\)/);
    assert.match(dash, /_conIndicadorRecarga\(\(\) => this\.renderWebDashboard\(el, \{ silencioso: true \}\)\)/);
    const web = leer('src/js/web.js');
    assert.match(web, /async recargar\(\)\s*\{\s*return this\._conIndicadorRecarga\(/);
    assert.match(web, /async refrescarDesdeSync\(\)\s*\{[\s\S]{0,160}?return this\._conIndicadorRecarga\(/);
    assert.match(web, /cache \? this\._conIndicadorRecarga\(\(\) => this\.cargarEsencial\(\)\)/);
  });
});
