'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', 'src');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

const CONTRATO = {
  id: 'ctr_test',
  animal: 'Nube',
  animal_id: 'ani_1',
  animal_especie: 'Perra',
  animal_raza: 'Mestiza',
  animal_sexo: 'Hembra',
  animal_microchip: '123456789012345',
  animal_fecha_nacimiento: '2023-01-01',
  animal_capa: 'Canela',
  animal_color: 'Canela',
  animal_tamano: 'Mediana',
  animal_esterilizada: true,
  animal_descripcion: 'Perra sociable y juguetona.',
  animal_foto: '',
  f1_nombre: 'Ana Prueba',
  f1_dni: '12345678Z',
  f1_email: 'ana@example.test',
  f1_direccion: 'Calle Prueba 1',
  f1_telefono: '600000000',
  f2_nombre: '',
  fecha: '2026-12-12',
  ciudad: 'Irun',
  donacion_adoptante: 100,
  indemnizacion_importe: 900,
  firma_estado: 'pendiente',
  entidad_nombre: 'Asociacion Pro-Bienestar Animal, Grupo Nebak',
  entidad_cif: 'G75203562',
  entidad_domicilio: 'Calle Santiago 27, Irun',
  entidad_email: 'nebakadopciones@gmail.com',
  entidad_telefono: '600000000'
};

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = decodeURIComponent((req.url || '/').split('?')[0]);
      const requested = url === '/' ? '/firma.html' : url;
      const file = path.resolve(ROOT, '.' + requested);
      if (!file.startsWith(ROOT + path.sep)) {
        res.statusCode = 403;
        res.end();
        return;
      }
      fs.readFile(file, (err, data) => {
        if (err) {
          res.statusCode = 404;
          res.end();
          return;
        }
        res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream');
        res.end(data);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

function stopServer(server) {
  return new Promise((resolve) => server.close(() => resolve()));
}

test('firma online: verificacion, dibujo y envio', { timeout: 120000 }, async () => {
  const { server, port } = await startServer();
  const browser = await chromium.launch();
  const requests = [];
  let page = null;

  try {
    page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errores = [];
    page.on('pageerror', (err) => errores.push(err.message));

    await page.route('https://script.google.com/**', async (route) => {
      const url = new URL(route.request().url());
      const endpoint = url.searchParams.get('endpoint');
      let body = {};
      try {
        body = JSON.parse(route.request().postData() || '{}');
      } catch (e) {
        body = {};
      }
      requests.push({ endpoint, body });

      if (endpoint === 'contrato-firma-verificar') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ status: 'success', data: CONTRATO })
        });
        return;
      }

      if (endpoint === 'contrato-firma-guardar') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ status: 'success', data: { contrato_id: 'ctr_test' } })
        });
        return;
      }

      await route.fulfill({
        status: 404,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({ status: 'error', error: 'endpoint desconocido' })
      });
    });

    await page.goto(`http://127.0.0.1:${port}/firma.html?token=token-prueba`, {
      waitUntil: 'networkidle'
    });

    await page.fill('#dni', '12345678Z');
    await page.fill('#email', 'ana@example.test');
    await page.fill('#otp', '123456');
    await page.click('#btn-verificar');
    await page.waitForSelector('#paso-firmar:not([hidden])', { timeout: 15000 });
    await page.waitForFunction(() => {
      const frame = document.getElementById('firma-preview');
      return frame && frame.contentDocument && frame.contentDocument.body &&
        frame.contentDocument.body.innerText.includes('Ana Prueba');
    }, { timeout: 15000 });

    const frame = page.frameLocator('#firma-preview');
    const texto = await frame.locator('body').innerText();
    assert.match(texto, /Contrato de adopci[oó]n/);
    assert.match(texto, /Ana Prueba/);
    assert.match(texto, /Nube/);

    const canvas = page.locator('#firma-canvas');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    assert.ok(box, 'El canvas debe tener tamaño');
    await page.mouse.move(box.x + 60, box.y + 80);
    await page.mouse.down();
    await page.mouse.move(box.x + 180, box.y + 110, { steps: 8 });
    await page.mouse.move(box.x + 260, box.y + 70, { steps: 8 });
    await page.mouse.up();

    const tieneTinta = await canvas.evaluate((el) => {
      const ctx = el.getContext('2d');
      const datos = ctx.getImageData(0, 0, el.width, el.height).data;
      for (let i = 3; i < datos.length; i += 4) {
        if (datos[i] > 0) return true;
      }
      return false;
    });
    assert.equal(tieneTinta, true, 'El trazo debe quedar en el canvas');

    await page.click('#btn-firmar');
    await page.waitForSelector('#paso-hecho:not([hidden])', { timeout: 20000 });

    const verificacion = requests.find((r) => r.endpoint === 'contrato-firma-verificar');
    const guardado = requests.find((r) => r.endpoint === 'contrato-firma-guardar');
    assert.ok(verificacion, 'Debe llamar a la verificación');
    assert.equal(verificacion.body.token, 'token-prueba');
    assert.equal(verificacion.body.dni, '12345678Z');
    assert.equal(verificacion.body.email, 'ana@example.test');
    assert.equal(verificacion.body.otp, '123456');
    assert.ok(guardado, 'Debe enviar el contrato firmado');
    assert.match(guardado.body.firma, /^data:image\/png;base64,/);
    assert.ok(Array.isArray(guardado.body.contrato_modelo.bloques));
    assert.match(guardado.body.contrato_html, /Ana Prueba/);
    assert.deepEqual(errores, [], 'No debe haber errores de página');
  } finally {
    if (page) await page.close().catch(() => {});
    await browser.close().catch(() => {});
    await stopServer(server).catch(() => {});
  }
});
