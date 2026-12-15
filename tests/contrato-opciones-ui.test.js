/**
 * Contrato de adopción: opciones explícitas en la ficha (sin «Continuar») y
 * modal adaptado a «Firmar en pantalla» o «Enviar para firma online».
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');

async function montar(browser, viewport) {
  const context = await browser.newContext({ viewport, bypassCSP: true });
  const page = await context.newPage();
  const errores = [];
  page.on('pageerror', (err) => errores.push(err));
  await page.setContent('<!DOCTYPE html><html lang="es"><body><div id="zona"></div></body></html>');
  await page.addStyleTag({ path: path.join(RAIZ, 'src/css/styles.css') });
  await page.addScriptTag({ path: path.join(RAIZ, 'src/js/icons.js') });
  await page.addScriptTag({ path: path.join(RAIZ, 'src/js/dashboard.js') });
  await page.evaluate(() => {
    const d = Object.create(Dashboard);
    d._esc = Dashboard._esc.bind(d);
    d.contratos = [];
    d.animales = [];
    d.adopciones = [{ id: 'a1', animal: 'Félix', adoptante: 'Ana Pérez', email: 'ana@example.com', fase: 'Contrato', fecha: '2026-12-01' }];
    const p = d.adopciones[0];
    document.getElementById('zona').innerHTML = d._contratoFicha(p, null, { faseTemprana: false, cerrado: false });
  });
  return { context, page, errores };
}

describe('Contrato de adopción · opciones de la ficha', () => {
  it('en escritorio muestra las tres opciones en fila, sin botón Continuar', async (t) => {
    let browser;
    try { browser = await chromium.launch({ headless: true }); } catch (err) { t.skip(`Chromium no disponible: ${err.message}`); return; }
    try {
      const { context, page, errores } = await montar(browser, { width: 1280, height: 900 });
      const r = await page.evaluate(() => {
        const zona = document.getElementById('zona');
        const opciones = [...zona.querySelectorAll('.contrato-opciones-list .contrato-opcion')];
        const rects = opciones.map(b => b.getBoundingClientRect());
        return {
          textos: opciones.map(b => b.querySelector('b').textContent),
          continuar: /(^|\s)Continuar(\s|$)/.test(zona.textContent),
          accionContinuar: !!zona.querySelector('[data-action="continuarContrato"]'),
          columnas: getComputedStyle(zona.querySelector('.contrato-opciones-list')).gridTemplateColumns.split(' ').length,
          tops: rects.map(x => Math.round(x.top)),
          derechas: rects.map(x => Math.round(x.right)),
          papel: [...zona.querySelectorAll('.contrato-papel-acciones .btn')].map(b => b.textContent.trim()),
          overflow: document.documentElement.scrollWidth - window.innerWidth
        };
      });
      assert.deepEqual(r.textos, ['Firmar en pantalla', 'Enviar para firma online', 'Subir PDF ya firmado']);
      assert.equal(r.continuar, false);
      assert.equal(r.accionContinuar, false);
      assert.equal(r.columnas, 3);
      assert.ok(r.tops.every(v => Math.abs(v - r.tops[0]) <= 2), 'Las tres opciones comparten fila');
      assert.equal(r.papel.length, 2);
      assert.ok(r.papel.some(x => /Descargar PDF para firmar/.test(x)));
      assert.ok(r.papel.some(x => /Enviar PDF para firmar/.test(x)));
      assert.ok(r.overflow <= 1);
      assert.deepEqual(errores, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });

  for (const [nombre, viewport] of [['tablet', { width: 768, height: 1024 }], ['móvil', { width: 390, height: 844 }]]) {
    it(`en ${nombre} las opciones se apilan y caben en pantalla`, async (t) => {
      let browser;
      try { browser = await chromium.launch({ headless: true }); } catch (err) { t.skip(`Chromium no disponible: ${err.message}`); return; }
      try {
        const { context, page, errores } = await montar(browser, viewport);
        const r = await page.evaluate(() => {
          const zona = document.getElementById('zona');
          const opciones = [...zona.querySelectorAll('.contrato-opciones-list .contrato-opcion')];
          const rects = opciones.map(b => b.getBoundingClientRect());
          return {
            columnas: getComputedStyle(zona.querySelector('.contrato-opciones-list')).gridTemplateColumns.split(' ').length,
            apiladas: rects.every((x, i) => i === 0 || x.top >= rects[i - 1].bottom - 1),
            dentro: rects.every(x => x.left >= 0 && x.right <= window.innerWidth + 1),
            overflow: document.documentElement.scrollWidth - window.innerWidth
          };
        });
        assert.equal(r.columnas, 1);
        assert.equal(r.apiladas, true);
        assert.equal(r.dentro, true);
        assert.ok(r.overflow <= 1);
        assert.deepEqual(errores, []);
        await context.close();
      } finally {
        await browser.close().catch(() => {});
      }
    });
  }

  it('el modal cambia según se firme en pantalla o se envíe para firma online', async (t) => {
    let browser;
    try { browser = await chromium.launch({ headless: true }); } catch (err) { t.skip(`Chromium no disponible: ${err.message}`); return; }
    try {
      const { context, page, errores } = await montar(browser, { width: 1280, height: 900 });
      const r = await page.evaluate(() => {
        const modal = document.createElement('div');
        modal.id = 'contrato-modal';
        modal.innerHTML = '<div id="contrato-title"></div><div id="contrato-content"></div>';
        document.body.appendChild(modal);
        const d = Object.create(Dashboard);
        d._esc = Dashboard._esc.bind(d);
        d.contratos = [];
        d.animales = [];
        d.adopciones = [{ id: 'a1', animal: 'Félix', adoptante: 'Ana Pérez', email: 'ana@example.com', fase: 'Contrato', fecha: '2026-12-01' }];
        d._programarContratoPreview = () => {};
        d._modalCaptureFocus = () => {};
        d._modalScrollLock = () => {};
        d._modalPush = () => {};
        d._setupFirmaCanvas = () => {};
        d.injectIcons = () => {};
        d.showSnackbar = () => {};
        d.showContratoForm('a1', 'online');
        const online = {
          titulo: document.getElementById('contrato-title').textContent,
          submit: document.querySelector('#contrato-modal form.contrato-form-pane').dataset.submit,
          primario: document.querySelector('#contrato-modal .contrato-actions .btn-primary').textContent.trim(),
          pad: !!document.getElementById('f1-firma')
        };
        d.showContratoForm('a1', 'firma');
        const firma = {
          titulo: document.getElementById('contrato-title').textContent,
          submit: document.querySelector('#contrato-modal form.contrato-form-pane').dataset.submit,
          primario: document.querySelector('#contrato-modal .contrato-actions .btn-primary').textContent.trim(),
          pad: !!document.getElementById('f1-firma'),
          onlineSecundario: !!document.querySelector('#contrato-modal .contrato-actions [data-action="enviarContratoFirmaOnline"]')
        };
        return { online, firma };
      });
      assert.match(r.online.titulo, /Enviar para firma online/);
      assert.equal(r.online.submit, 'enviarContratoFirmaOnline');
      assert.match(r.online.primario, /Enviar para firma online/);
      assert.equal(r.online.pad, false, 'En firma online no se pide dibujar la firma');
      assert.match(r.firma.titulo, /Firmar en pantalla/);
      assert.equal(r.firma.submit, 'guardarContrato');
      assert.match(r.firma.primario, /Firmar y guardar/);
      assert.equal(r.firma.pad, true);
      assert.equal(r.firma.onlineSecundario, false, 'En firma en pantalla no se repite el envío online');
      assert.deepEqual(errores, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });
});
