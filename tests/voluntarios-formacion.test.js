/**
 * Voluntariado · pantalla Formación.
 *
 * Renderiza la pantalla real con `dashboard.js` y datos simulados: los cuatro
 * estados de curso/compromiso, el filtro y las acciones de enlace. Las rutas
 * antiguas y el menú móvil se cubren en `voluntarios-navegacion.test.js`.
 *
 * Si el navegador de Playwright no está instalado, la prueba de navegador se
 * omite; la comprobación de la definición no necesita Chromium.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const HTML_INDEX = fs.readFileSync(path.join(RAIZ, 'src/index.html'), 'utf8')
  .replace(/<script\b[\s\S]*?<\/script>/gi, '');

const VOLUNTARIOS = [
  {
    id: 'v-curso',
    nombre: 'Ana Curso',
    email: 'ana@test.es',
    estado: 'PENDIENTE_CURSO',
    seccion_asignada: 'Perros',
    area_actividad: 'Paseos',
    dni_nie: '11111111A',
    token_expira_en: '2026-12-20',
    file_id_doc_formacion: 'doc-curso-ana'
  },
  {
    id: 'v-compromiso',
    nombre: 'Luis Compromiso',
    email: 'luis@test.es',
    estado: 'PENDIENTE_COMPROMISO',
    seccion_asignada: 'Gatos',
    area_actividad: 'Limpieza',
    dni_nie: '22222222B',
    token_expira_en: '2026-12-21',
    file_id_doc_compromiso: 'doc-compromiso-luis'
  },
  {
    id: 'v-curso-validar',
    nombre: 'Marta Validar Curso',
    email: 'marta@test.es',
    estado: 'CURSO_PENDIENTE_VALIDACION',
    seccion_asignada: 'Perros',
    area_actividad: 'Acogidas',
    dni_nie: '33333333C',
    fecha_alta: '2026-11-20',
    curso_validado_at: '2026-12-02'
  },
  {
    id: 'v-compromiso-validar',
    nombre: 'Pedro Validar Compromiso',
    email: 'pedro@test.es',
    estado: 'COMPROMISO_PENDIENTE_VALIDACION',
    seccion_asignada: 'Gatos',
    area_actividad: 'Eventos',
    dni_nie: '44444444D',
    fecha_alta: '2026-11-21',
    compromiso_validado_at: '2026-12-02'
  },
  {
    id: 'v-activo',
    nombre: 'Activo Fuera',
    email: 'activo@test.es',
    estado: 'ACTIVO',
    seccion_asignada: 'Perros',
    area_actividad: 'Paseos'
  },
  {
    id: 'v-solicitud',
    nombre: 'Solicitud Fuera',
    email: 'solicitud@test.es',
    estado: 'SOLICITUD'
  }
];

describe('Voluntarios · pantalla Formación', () => {
  it('define los cuatro estados de curso y compromiso en una sola ruta', () => {
    const Dashboard = require('../src/js/dashboard.js');
    const grupos = Dashboard._voluntariosGrupos();
    assert.equal(grupos.formacion.titulo, 'Formación');
    assert.deepEqual(grupos.formacion.estados, [
      'PENDIENTE_CURSO',
      'CURSO_PENDIENTE_VALIDACION',
      'PENDIENTE_COMPROMISO',
      'COMPROMISO_PENDIENTE_VALIDACION'
    ]);
    assert.ok(!Object.prototype.hasOwnProperty.call(grupos, 'curso'));
    assert.ok(!Object.prototype.hasOwnProperty.call(grupos, 'compromiso'));
  });

  it('combina los estados, filtra y conserva las acciones de enlace', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }

    try {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        bypassCSP: true
      });
      const page = await context.newPage();
      const errores = [];
      page.on('pageerror', (err) => errores.push(err));

      await page.setContent(HTML_INDEX, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => {
        const pagina = document.getElementById('page-voluntarios-formacion');
        pagina.classList.add('active');
        pagina.innerHTML = '<div class="page-list-container"></div><div class="page-detail-container"></div>';
      });
      await page.addScriptTag({ path: path.join(RAIZ, 'src/js/icons.js') });
      await page.addScriptTag({ path: path.join(RAIZ, 'src/js/dashboard.js') });

      await page.evaluate(async (voluntarios) => {
        Dashboard.voluntarios = voluntarios;
        Dashboard._loadList = async () => voluntarios;
        Dashboard.puedeAccederPagina = () => true;
        Dashboard.puedeEditar = () => true;
        Dashboard._voluntariosGrupo = 'formacion';
        Dashboard._currentVoluntarioFilter = 'all';
        Dashboard._currentVoluntarioSearch = '';
        await Dashboard.renderVoluntarios(
          document.getElementById('page-voluntarios-formacion'),
          'formacion'
        );
      }, VOLUNTARIOS);

      const inicial = await page.evaluate(() => {
        const pagina = document.getElementById('page-voluntarios-formacion');
        const filas = [...pagina.querySelectorAll('tr[data-vol-row]')];
        return {
          titulo: pagina.querySelector('.screen-title')?.textContent,
          subtitulo: pagina.querySelector('.screen-sub')?.textContent,
          contador: pagina.querySelector('.response-count')?.textContent,
          filas: filas.map((fila) => ({
            nombre: fila.querySelector('.personas-name-main')?.textContent,
            estado: fila.querySelector('.voluntario-estado')?.textContent,
            documento: fila.querySelector('[data-label="Documento"]')?.textContent.trim(),
            fases: [...fila.querySelectorAll('[data-action="reenviarEmailVoluntario"]')]
              .map((boton) => boton.dataset.arg1)
          })),
          opciones: [...pagina.querySelectorAll('select option')].map((opcion) => ({
            valor: opcion.value,
            texto: opcion.textContent.trim()
          })),
          enlaces: pagina.querySelectorAll('[data-action="reenviarEmailVoluntario"], [data-action="copiarEnlaceVoluntario"]').length
        };
      });

      assert.equal(inicial.titulo, 'Voluntarios · Formación');
      assert.equal(inicial.subtitulo, 'Curso y compromiso: enlaces, documentos y validación de cada fase.');
      assert.equal(inicial.contador, '4 registros');
      assert.deepEqual(inicial.filas.map((fila) => fila.nombre), [
        'Ana Curso',
        'Luis Compromiso',
        'Marta Validar Curso',
        'Pedro Validar Compromiso'
      ]);
      assert.deepEqual(inicial.filas.map((fila) => fila.estado), [
        'Pendiente de curso',
        'Pendiente de compromiso',
        'Curso por validar',
        'Compromiso por validar'
      ]);
      assert.deepEqual(inicial.filas.map((fila) => fila.documento), [
        'Curso subido',
        'Compromiso subido',
        'Curso validado',
        'Compromiso validado'
      ]);
      assert.deepEqual(inicial.filas.map((fila) => fila.fases), [
        ['curso'],
        ['compromiso'],
        ['curso'],
        ['compromiso']
      ]);
      assert.equal(inicial.enlaces, 8);
      assert.deepEqual(
        inicial.opciones.map((opcion) => opcion.valor),
        ['all', 'PENDIENTE_CURSO', 'CURSO_PENDIENTE_VALIDACION', 'PENDIENTE_COMPROMISO', 'COMPROMISO_PENDIENTE_VALIDACION']
      );
      assert.match(inicial.opciones[1].texto, /Pendientes de curso \(1\)/);
      assert.match(inicial.opciones[4].texto, /Compromiso por validar \(1\)/);

      // El filtro vuelve a pintar solo el estado elegido, sin perder el enlace.
      await page.evaluate(() => {
        const select = document.querySelector('#page-voluntarios-formacion select[data-change="onVoluntarioEstadoFilterChange"]');
        select.value = 'PENDIENTE_COMPROMISO';
        Dashboard.onVoluntarioEstadoFilterChange(select);
      });
      await page.waitForFunction(() => {
        const pagina = document.getElementById('page-voluntarios-formacion');
        return pagina.querySelectorAll('tr[data-vol-row]').length === 1 &&
          pagina.querySelector('tr[data-vol-row] .personas-name-main')?.textContent === 'Luis Compromiso';
      });

      const filtrado = await page.evaluate(() => {
        const pagina = document.getElementById('page-voluntarios-formacion');
        return {
          contador: pagina.querySelector('.response-count')?.textContent,
          seleccionado: pagina.querySelector('select[data-change="onVoluntarioEstadoFilterChange"]')?.value,
          enlaces: pagina.querySelectorAll('tr[data-vol-row] [data-action="reenviarEmailVoluntario"], tr[data-vol-row] [data-action="copiarEnlaceVoluntario"]').length
        };
      });
      assert.equal(filtrado.contador, '1 registro');
      assert.equal(filtrado.seleccionado, 'PENDIENTE_COMPROMISO');
      assert.equal(filtrado.enlaces, 2);
      assert.equal(errores.length, 0, errores.map((e) => e.message).join('\n'));
    } finally {
      await browser.close();
    }
  });

  it('edita datos sensibles en Formación con confirmación en móvil, tablet y escritorio', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }

    const FICHA = {
      id: 'v-form-zz', nombre: 'ZZ TEST Ana Formación', email: 'zz.test.formacion@example.test',
      telefono: '600123123', dni_nie: '12345678Z', estado: 'PENDIENTE_CURSO',
      origen_tipo: 'formulario', form1_response_id: 'resp-zz-test',
      fecha_nacimiento: '1990-12-03', localidad: 'Irun', direccion_postal: 'Calle ZZ TEST 1',
      codigo_postal: '20301', seccion_asignada: 'Perros', area_actividad: 'Paseos',
      disponibilidad_horaria: 'Tardes', descripcion_actividades: 'Paseos', notas: ''
    };
    const TAMANOS = [
      { nombre: 'móvil', width: 390, height: 844 },
      { nombre: 'tablet', width: 768, height: 1024 },
      { nombre: 'escritorio', width: 1280, height: 900 }
    ];

    try {
      for (const tam of TAMANOS) {
        const context = await browser.newContext({ viewport: { width: tam.width, height: tam.height }, bypassCSP: true });
        const page = await context.newPage();
        const errores = [];
        page.on('pageerror', (err) => errores.push(err));

        await page.setContent(HTML_INDEX, { waitUntil: 'domcontentloaded' });
        await page.addStyleTag({ path: path.join(RAIZ, 'src/css/styles.css') });
        await page.evaluate(() => {
          const pagina = document.getElementById('page-voluntarios-formacion');
          pagina.classList.add('active');
          let padre = pagina.parentElement;
          while (padre) { padre.classList.add('active'); padre = padre.parentElement; }
          pagina.innerHTML = '<div class="page-list-container"></div><div class="page-detail-container"></div>';
        });
        await page.addScriptTag({ path: path.join(RAIZ, 'src/js/icons.js') });
        await page.addScriptTag({ path: path.join(RAIZ, 'src/js/dashboard.js') });

        await page.evaluate(async (ficha) => {
          window.__zzEnviados = [];
          Dashboard.voluntarios = [ficha];
          Dashboard._loadList = async () => [ficha];
          Dashboard.puedeAccederPagina = () => true;
          Dashboard.puedeEditar = () => true;
          Dashboard._voluntariosGrupo = 'formacion';
          Dashboard._voluntarioEventosLista = [];
          Dashboard._sinConflictos = async () => true;
          Dashboard._initActionDelegation();
          Dashboard._scheduleTopbarAlerts = () => {};
          Dashboard.cancelForm = () => {};
          Dashboard.viewVoluntario = () => {};
          Dashboard.showSnackbar = () => {};
          window.API = {
            updateVoluntario: async (id, data) => {
              window.__zzEnviados.push({ id, data });
              return { data };
            }
          };
          Dashboard.showVoluntarioForm(ficha);
        }, FICHA);

        const form = page.locator('#page-voluntarios-formacion form[data-submit="saveVoluntario"]');
        assert.equal(await page.locator('#vol-email').isEditable(), true, `${tam.nombre}: email editable`);
        assert.equal(await page.locator('#vol-dni').isEditable(), true, `${tam.nombre}: DNI editable`);
        assert.equal(await page.locator('#vol-nombre').isEditable(), true, `${tam.nombre}: nombre editable`);
        assert.match(await page.locator('.alert-item.info').textContent(), /Puedes corregir los datos personales/);

        const desborde = await page.evaluate(() => {
          const pagina = document.getElementById('page-voluntarios-formacion');
          const card = pagina.querySelector('.form-card');
          const borde = card ? card.getBoundingClientRect() : null;
          return { scroll: pagina.scrollWidth > pagina.clientWidth + 1, derecha: borde ? borde.right > window.innerWidth + 1 : false };
        });
        assert.equal(desborde.scroll, false, `${tam.nombre}: sin scroll horizontal`);
        assert.equal(desborde.derecha, false, `${tam.nombre}: la tarjeta cabe en la pantalla`);

        await page.fill('#vol-email', 'zz.test.nueva@example.test');
        await page.fill('#vol-dni', '87654321X');
        await page.fill('#vol-notas', 'Nota ZZ TEST');

        // Cancelar: no se guarda y el formulario sigue abierto.
        await form.locator('button[type="submit"]').click();
        await page.waitForFunction(() => document.getElementById('confirm-modal')?.style.display === 'flex');
        assert.equal(await page.locator('#confirm-title').textContent(), 'Cambiar datos sensibles');
        assert.equal(await page.locator('#confirm-ok').textContent(), 'Sí, cambiar');
        const mensaje = await page.locator('#confirm-message').textContent();
        assert.match(mensaje, /zz\.test\.formacion@example\.test/);
        assert.match(mensaje, /zz\.test\.nueva@example\.test/);
        assert.match(mensaje, /87654321X/);
        await page.click('#confirm-cancel');
        await page.waitForFunction(() => document.getElementById('confirm-modal')?.style.display !== 'flex');
        assert.equal(await page.evaluate(() => window.__zzEnviados.length), 0, `${tam.nombre}: cancelar no guarda`);
        assert.equal(await form.isVisible(), true, `${tam.nombre}: el formulario sigue abierto tras cancelar`);

        // Confirmar: se guarda con todos los campos personales y de gestión.
        await form.locator('button[type="submit"]').click();
        await page.waitForFunction(() => document.getElementById('confirm-modal')?.style.display === 'flex');
        await page.click('#confirm-ok');
        await page.waitForFunction(() => window.__zzEnviados.length === 1);
        const enviado = await page.evaluate(() => window.__zzEnviados[0]);
        assert.equal(enviado.id, 'v-form-zz');
        assert.equal(enviado.data.email, 'zz.test.nueva@example.test');
        assert.equal(enviado.data.dni_nie, '87654321X');
        assert.equal(enviado.data.notas, 'Nota ZZ TEST');
        assert.equal(enviado.data.seccion_asignada, 'Perros');
        assert.equal(errores.length, 0, `${tam.nombre}: ${errores.map((e) => e.message).join('\n')}`);
        await context.close();
      }
    } finally {
      await browser.close();
    }
  });
});
