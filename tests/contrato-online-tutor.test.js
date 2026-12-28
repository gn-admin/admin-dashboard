/**
 * Contrato online con adopción inventada.
 *
 * Comprueba que el modal de firma online deja rellenar datos del tutor y que
 * el envío guarda el contrato pendiente con esos datos, sin usar nunca una
 * adopción real ni llamar a la red. La API está simulada.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');

async function abrirModal(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, bypassCSP: true });
  const page = await context.newPage();
  const errores = [];
  const peticiones = [];
  page.on('pageerror', (err) => errores.push(err));
  page.on('request', (req) => { if (/^https?:/i.test(req.url())) peticiones.push(req.url()); });
  await page.setContent('<!DOCTYPE html><html lang="es"><body><div id="contrato-modal" style="display:none"><div id="contrato-title"></div><div id="contrato-content"></div></div></body></html>');
  await page.addStyleTag({ path: path.join(RAIZ, 'src/css/styles.css') });
  await page.addScriptTag({ path: path.join(RAIZ, 'src/js/icons.js') });
  await page.addScriptTag({ path: path.join(RAIZ, 'src/js/dashboard.js') });
  await page.evaluate(() => {
    window.__apiCalls = [];
    window.__snack = null;
    window.__servidorContratos = [];
    window.__falloCreate = '';
    window.__noGuardarContrato = false;
    window.API = {
      createContrato: async (c) => {
        window.__apiCalls.push({ metodo: 'createContrato', contrato: JSON.parse(JSON.stringify(c)) });
        if (window.__falloCreate) throw new Error(window.__falloCreate);
        let version = 1;
        if (!window.__noGuardarContrato) {
          const copia = JSON.parse(JSON.stringify(c));
          const i = window.__servidorContratos.findIndex(x => x.id === copia.id);
          if (i >= 0) {
            const verActual = window.__servidorContratos[i].version || 1;
            if (c.version !== undefined && c.version !== null && c.version !== '' && String(c.version) !== String(verActual)) {
              throw new Error('El registro ha cambiado desde que lo abriste. Recarga antes de guardar.');
            }
            version = verActual + 1;
            copia.version = version;
            window.__servidorContratos[i] = copia;
          } else {
            copia.version = 1;
            window.__servidorContratos.push(copia);
          }
        }
        return { status: 'success', data: { id: c.id, version } };
      },
      getContratos: async () => {
        window.__apiCalls.push({ metodo: 'getContratos' });
        return { status: 'success', data: JSON.parse(JSON.stringify(window.__servidorContratos)) };
      },
      iniciarFirmaContrato: async (args) => {
        window.__apiCalls.push({ metodo: 'iniciarFirmaContrato', args });
        return { status: 'success', data: { email: 'inventada@example.invalid' } };
      }
    };
    const d = window.__dashboard = Object.create(Dashboard);
    d._esc = Dashboard._esc.bind(d);
    d.contratos = [];
    d.animales = [];
    d.adopciones = [{
      id: 'adp_inventada', animal: 'Félix Inventado', animal_id: '',
      adoptante: 'Ana Inventada', email: 'inventada@example.invalid',
      telefono: '600000000', fase: 'Contrato', fecha: '2026-12-15'
    }];
    d.saveLocal = () => {};
    d._updateLocalYApi = async () => {};
    d._apiCreateRow = async (fn) => fn();
    d._guardando = () => () => {};
    d._contratoDeAdopcion = () => null;
    d._contratoBorradorTieneDatos = () => false;
    d._contratoBorradorData = (p) => ({
      animal: p.animal, fecha: '2026-12-15', ciudad: 'Irun',
      f1_nombre: p.adoptante, f1_dni: '00000000T', f1_email: p.email,
      f1_telefono: p.telefono, f1_direccion: 'Calle Inventada 1'
    });
    d._contratoAnimalDatos = () => ({
      nombre: 'Félix Inventado', foto: '', especie: 'Perro', raza: 'Mestizo',
      edad: '2 años', sexo: 'Macho', microchip: '000000000'
    });
    d._contratoAnimalEditorHtml = () => '<div class="contrato-animal-inventado"></div>';
    d._contratoEntidadDatos = () => ({
      nombre: 'Entidad Inventada', cif: 'G00000000', domicilio: 'Calle Inventada 1',
      email: 'entidad@example.invalid', telefono: '600000001', registro: '', web: ''
    });
    d._modalCaptureFocus = () => {};
    d._modalScrollLock = () => {};
    d._modalPush = () => {};
    d._programarContratoPreview = () => {};
    d._setupFirmaCanvas = () => {};
    d.injectIcons = () => {};
    d.showSnackbar = (msg, tipo) => { window.__snack = { msg, tipo }; };
    d.closeContratoForm = () => {};
    d.viewAdopcion = () => {};
    d._snackErr = (err, msg) => { window.__snack = { msg, tipo: 'error', error: String(err) }; };
    d.showContratoForm('adp_inventada', 'online');
    const form = document.querySelector('#contrato-modal form.contrato-form-pane');
    form.addEventListener('submit', (e) => d.enviarContratoFirmaOnline(e, 'adp_inventada'));
  });
  return { context, page, errores, peticiones };
}

describe('Contrato online · modal con adopción inventada', () => {
  it('permite rellenar tutor y guarda el contrato pendiente sin llamar a la red', async (t) => {
    let browser;
    try { browser = await chromium.launch({ headless: true }); } catch (err) { t.skip(`Chromium no disponible: ${err.message}`); return; }
    try {
      const { context, page, errores, peticiones } = await abrirModal(browser);
      assert.equal(await page.isVisible('#ct-tutor'), true);
      assert.equal(await page.locator('#ct-acepta').count(), 0, 'En online la aceptación la hace el adoptante en la web');
      await page.check('#ct-tutor');
      await page.evaluate(() => window.__dashboard._toggleContratoTutor(true));
      await page.fill('#f2-nombre', 'Tutora Inventada');
      await page.fill('#f2-dni', '11111111H');
      await page.fill('#f2-relacion', 'Madre');
      await page.fill('#f2-email', 'tutora@example.invalid');
      await page.click('#contrato-modal button[type="submit"]');
      await page.waitForFunction(() => window.__apiCalls.length >= 2);

      const r = await page.evaluate(() => ({
        calls: window.__apiCalls,
        contrato: window.__dashboard.contratos[0],
        snack: window.__snack
      }));
      const creado = r.calls.find(c => c.metodo === 'createContrato').contrato;
      assert.equal(creado.f2_nombre, 'Tutora Inventada');
      assert.equal(creado.f2_dni, '11111111H');
      assert.equal(creado.f2_rol, 'Tutor');
      assert.equal(creado.terminos_aceptados, false, 'La aceptación se guarda al firmar en la web');
      assert.equal(creado.estado, 'pendiente_firma');
      assert.equal(creado.firma_estado, 'pendiente');
      assert.equal(r.calls.filter(c => c.metodo === 'iniciarFirmaContrato').length, 1);
      assert.equal(r.calls.find(c => c.metodo === 'iniciarFirmaContrato').args.contrato_id, r.contrato.id);
      assert.equal(r.contrato.f2_nombre, 'Tutora Inventada');
      assert.match(r.snack.msg, /Enlace de firma enviado/);
      assert.deepEqual(errores, []);
      assert.deepEqual(peticiones, [], 'No debe hacer ninguna petición real');
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });

  it('no inicia la firma si el guardado falla y muestra el motivo real', async (t) => {
    let browser;
    try { browser = await chromium.launch({ headless: true }); } catch (err) { t.skip(`Chromium no disponible: ${err.message}`); return; }
    try {
      const { context, page, errores, peticiones } = await abrirModal(browser);
      await page.evaluate(() => { window.__falloCreate = 'Error de prueba al guardar'; });
      await page.click('#contrato-modal button[type="submit"]');
      await page.waitForFunction(() => !!window.__snack);
      const r = await page.evaluate(() => ({
        calls: window.__apiCalls,
        contratos: window.__dashboard.contratos.length,
        snack: window.__snack
      }));
      assert.equal(r.calls.filter(c => c.metodo === 'iniciarFirmaContrato').length, 0, 'No se llama a iniciar la firma');
      assert.equal(r.calls.filter(c => c.metodo === 'getContratos').length, 0, 'Ni se comprueba el servidor');
      assert.match(r.snack.msg, /Error de prueba al guardar/);
      assert.doesNotMatch(r.snack.msg, /Contrato no encontrado/);
      assert.equal(r.contratos, 0, 'El contrato fallido no queda como pendiente local');
      assert.deepEqual(errores, []);
      assert.deepEqual(peticiones, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });

  it('no inicia la firma si el contrato no queda en el servidor', async (t) => {
    let browser;
    try { browser = await chromium.launch({ headless: true }); } catch (err) { t.skip(`Chromium no disponible: ${err.message}`); return; }
    try {
      const { context, page, errores, peticiones } = await abrirModal(browser);
      await page.evaluate(() => { window.__noGuardarContrato = true; });
      await page.click('#contrato-modal button[type="submit"]');
      await page.waitForFunction(() => !!window.__snack);
      const r = await page.evaluate(() => ({ calls: window.__apiCalls, snack: window.__snack }));
      assert.equal(r.calls.filter(c => c.metodo === 'getContratos').length, 1, 'Se comprueba el servidor');
      assert.equal(r.calls.filter(c => c.metodo === 'iniciarFirmaContrato').length, 0);
      assert.match(r.snack.msg, /no quedó guardado en el servidor/);
      assert.doesNotMatch(r.snack.msg, /Contrato no encontrado/);
      assert.deepEqual(errores, []);
      assert.deepEqual(peticiones, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });

  it('un pendiente local que no estaba en la hoja se vuelve a guardar antes de iniciar la firma', async (t) => {
    let browser;
    try { browser = await chromium.launch({ headless: true }); } catch (err) { t.skip(`Chromium no disponible: ${err.message}`); return; }
    try {
      const { context, page, errores, peticiones } = await abrirModal(browser);
      await page.evaluate(() => {
        // Un pendiente guardado con id 'preview' por una versión anterior no
        // debe reutilizarse con ese id.
        window.__dashboard.contratos = [{ id: 'preview', adopcion_id: 'adp_inventada', firma_estado: 'pendiente', estado: 'pendiente_firma' }];
      });
      await page.click('#contrato-modal button[type="submit"]');
      await page.waitForFunction(() => window.__apiCalls.some(c => c.metodo === 'iniciarFirmaContrato'));
      const r = await page.evaluate(() => ({
        calls: window.__apiCalls,
        servidor: window.__servidorContratos,
        contratos: window.__dashboard.contratos,
        snack: window.__snack
      }));
      const creado = r.calls.find(c => c.metodo === 'createContrato').contrato;
      assert.match(creado.id, /^ctr_/, 'Se reenvía el pendiente con un id nuevo válido');
      assert.equal(r.servidor.length, 1);
      assert.equal(r.servidor[0].id, creado.id);
      assert.equal(r.contratos.length, 1, 'No quedan pendientes duplicados con id preview');
      assert.equal(r.contratos[0].id, creado.id);
      assert.equal(r.contratos[0].version, 1, 'Se guarda la versión devuelta por el servidor');
      assert.equal(r.calls.find(c => c.metodo === 'iniciarFirmaContrato').args.contrato_id, creado.id);
      assert.match(r.snack.msg, /Enlace de firma enviado/);
      assert.deepEqual(errores, []);
      assert.deepEqual(peticiones, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });

  it('recupera el pendiente de la hoja aunque el navegador tenga id preview y una versión vieja', async (t) => {
    let browser;
    try { browser = await chromium.launch({ headless: true }); } catch (err) { t.skip(`Chromium no disponible: ${err.message}`); return; }
    try {
      const { context, page, errores, peticiones } = await abrirModal(browser);
      await page.evaluate(() => {
        window.__servidorContratos = [{ id: 'ctr_servidor', adopcion_id: 'adp_inventada', firma_estado: 'pendiente', estado: 'pendiente_firma', version: 8 }];
        window.__dashboard.contratos = [{ id: 'preview', adopcion_id: 'adp_inventada', firma_estado: 'pendiente', estado: 'pendiente_firma', version: 7 }];
      });
      await page.click('#contrato-modal button[type="submit"]');
      await page.waitForFunction(() => window.__apiCalls.some(c => c.metodo === 'iniciarFirmaContrato'));
      const r = await page.evaluate(() => ({
        calls: window.__apiCalls,
        servidor: window.__servidorContratos,
        contratos: window.__dashboard.contratos,
        snack: window.__snack
      }));
      const creado = r.calls.find(c => c.metodo === 'createContrato').contrato;
      assert.equal(creado.id, 'ctr_servidor', 'Se reutiliza el id real de la hoja, sin duplicar');
      assert.equal(Object.prototype.hasOwnProperty.call(creado, 'version'), false, 'No se envía la versión vieja');
      assert.equal(r.servidor.length, 1, 'No se crea una fila duplicada');
      assert.equal(r.servidor[0].version, 9);
      assert.equal(r.contratos.length, 1, 'Se limpia el pendiente local con id preview');
      assert.equal(r.contratos[0].id, 'ctr_servidor');
      assert.equal(r.contratos[0].version, 9);
      assert.equal(r.calls.find(c => c.metodo === 'iniciarFirmaContrato').args.contrato_id, 'ctr_servidor');
      assert.match(r.snack.msg, /Enlace de firma enviado/);
      assert.deepEqual(errores, []);
      assert.deepEqual(peticiones, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });

  it('reutiliza el pendiente local con el mismo id aunque tenga versión vieja', async (t) => {
    let browser;
    try { browser = await chromium.launch({ headless: true }); } catch (err) { t.skip(`Chromium no disponible: ${err.message}`); return; }
    try {
      const { context, page, errores, peticiones } = await abrirModal(browser);
      await page.evaluate(() => {
        window.__servidorContratos = [{ id: 'ctr_servidor', adopcion_id: 'adp_inventada', firma_estado: 'pendiente', estado: 'pendiente_firma', version: 8 }];
        window.__dashboard.contratos = [{ id: 'ctr_servidor', adopcion_id: 'adp_inventada', firma_estado: 'pendiente', estado: 'pendiente_firma', version: 7 }];
      });
      await page.click('#contrato-modal button[type="submit"]');
      await page.waitForFunction(() => window.__apiCalls.some(c => c.metodo === 'iniciarFirmaContrato'));
      const r = await page.evaluate(() => ({
        calls: window.__apiCalls,
        servidor: window.__servidorContratos,
        contratos: window.__dashboard.contratos,
        snack: window.__snack
      }));
      const creado = r.calls.find(c => c.metodo === 'createContrato').contrato;
      assert.equal(creado.id, 'ctr_servidor');
      assert.equal(Object.prototype.hasOwnProperty.call(creado, 'version'), false, 'No se envía la versión vieja');
      assert.equal(r.servidor.length, 1);
      assert.equal(r.servidor[0].version, 9);
      assert.equal(r.contratos.length, 1);
      assert.equal(r.contratos[0].version, 9);
      assert.equal(r.calls.find(c => c.metodo === 'iniciarFirmaContrato').args.contrato_id, 'ctr_servidor');
      assert.match(r.snack.msg, /Enlace de firma enviado/);
      assert.deepEqual(errores, []);
      assert.deepEqual(peticiones, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });

  it('avisa si se marca tutor sin nombre y no envía nada', async (t) => {
    let browser;
    try { browser = await chromium.launch({ headless: true }); } catch (err) { t.skip(`Chromium no disponible: ${err.message}`); return; }
    try {
      const { context, page, errores, peticiones } = await abrirModal(browser);
      await page.check('#ct-tutor');
      await page.evaluate(() => window.__dashboard._toggleContratoTutor(true));
      await page.click('#contrato-modal button[type="submit"]');
      const r = await page.evaluate(() => ({ calls: window.__apiCalls, snack: window.__snack }));
      assert.equal(r.calls.length, 0);
      assert.match(r.snack.msg, /Indica el nombre del tutor/);
      assert.deepEqual(errores, []);
      assert.deepEqual(peticiones, []);
      await context.close();
    } finally {
      await browser.close().catch(() => {});
    }
  });
});
