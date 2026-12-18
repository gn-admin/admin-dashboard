/**
 * Voluntariado · Eventos: interfaz del listado y de la ficha.
 *
 * Comprueba que no quedan restos de publicación web en los eventos internos,
 * que las acciones principales quedan fuera de «Más» y que cada estado de la
 * convocatoria ofrece las acciones que tocan.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const HTML_INDEX = fs.readFileSync(path.join(RAIZ, 'src/index.html'), 'utf8')
  .replace(/<script\b[\s\S]*?<\/script>/gi, '');

const EVENTOS = [
  {
    id: 'ev-abierto', titulo: 'Evento abierto', estado_publicacion: 'publicado',
    estado_voluntariado: 'abierto', proximo: true,
    evento: { startDate: '2026-12-20' },
    resumen_voluntariado: { inscritos: 1, asistieron: 0, ocupacion: 1 },
    plazas_voluntarios: 5
  },
  {
    id: 'ev-completo', titulo: 'Evento completo',
    estado_voluntariado: 'completo', proximo: true,
    evento: { startDate: '2026-12-20' },
    resumen_voluntariado: { inscritos: 5, asistieron: 0, ocupacion: 5 },
    plazas_voluntarios: 5
  },
  {
    id: 'ev-cerrado', titulo: 'Evento cerrado',
    estado_voluntariado: 'cerrado',
    evento: { startDate: '2026-12-20' },
    resumen_voluntariado: { inscritos: 0, asistieron: 0, ocupacion: 0 },
    plazas_voluntarios: 5
  },
  {
    id: 'ev-retirado', titulo: 'Evento retirado', estado_publicacion: 'retirado',
    estado_voluntariado: 'abierto',
    evento: { startDate: '2026-12-20' },
    resumen_voluntariado: { inscritos: 0, asistieron: 0, ocupacion: 0 },
    plazas_voluntarios: 5
  }
];

describe('Voluntarios · Eventos · interfaz', () => {
  it('quita los restos de publicación web y reparte las acciones entre cabecera, siguiente paso y Más', async (t) => {
    let browser;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      t.skip(`Chromium no disponible: ${err.message}`);
      return;
    }

    try {
      const context = await browser.newContext({ bypassCSP: true });
      const page = await context.newPage();
      const errores = [];
      page.on('pageerror', (err) => errores.push(err));

      await page.setContent(HTML_INDEX, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => {
        document.querySelectorAll('.page.active').forEach((pagina) => pagina.classList.remove('active'));
        const pagina = document.getElementById('page-voluntarios-eventos');
        pagina.classList.add('active');
        pagina.innerHTML = '<div class="page-list-container"></div><div class="page-detail-container"></div>';
      });
      await page.addScriptTag({ path: path.join(RAIZ, 'src/js/icons.js') });
      await page.addScriptTag({ path: path.join(RAIZ, 'src/js/dashboard.js') });
      await page.addScriptTag({ path: path.join(RAIZ, 'src/js/web.js') });

      // Listado: sin badge «Privado», acciones principales fuera y peligrosas en «Más».
      await page.evaluate(async (eventos) => {
        Dashboard._cargarVoluntarioEventos = async () => eventos;
        Dashboard._loadList = async () => [];
        Dashboard.voluntarios = [];
        Dashboard._voluntariosGrupo = 'eventos';
        Dashboard._currentVoluntarioFilter = 'all';
        Dashboard._currentVoluntarioSearch = '';
        Dashboard.puedeEditar = () => true;
        Dashboard.puedeAccederPagina = () => true;
        Dashboard._voluntarioEventosLista = eventos;
        await Dashboard.renderVoluntarios(document.getElementById('page-voluntarios-eventos'), 'eventos');
      }, EVENTOS);

      const listado = await page.evaluate(() => {
        const filas = [...document.querySelectorAll('#page-voluntarios-eventos tr[data-vol-row]')];
        return filas.map((tr) => ({
          texto: tr.innerText,
          directas: [...tr.querySelectorAll('.personas-row-actions > button')].map((b) => b.dataset.action),
          menu: [...tr.querySelectorAll('.action-menu-list button')].map((b) => b.dataset.action),
          menuResumen: tr.querySelector('summary[data-action="toggleActionMenu"]')?.dataset.action || ''
        }));
      });
      assert.equal(listado.length, 4);
      listado.forEach((fila) => assert.doesNotMatch(fila.texto, /Privado|Publicado|Publicación/));
      assert.ok(listado[0].directas.includes('viewVoluntarioEvento'));
      assert.ok(listado[0].directas.includes('abrirEventoVoluntariado'));
      assert.ok(!listado[0].directas.includes('duplicarEventoVoluntariado'));
      assert.ok(!listado[0].directas.includes('eliminarEventoVoluntariado'));
      assert.deepEqual(listado[0].menu, ['duplicarEventoVoluntariado', 'eliminarEventoVoluntariado']);
      assert.equal(listado[0].menuResumen, 'toggleActionMenu');
      assert.deepEqual(listado[3].directas, ['viewVoluntarioEvento'], 'un evento retirado solo se consulta');
      assert.deepEqual(listado[3].menu, [], 'un evento retirado no se edita, duplica ni elimina');

      // El clic real en «Más» abre y cierra el menú sin activar la fila.
      await page.evaluate(() => {
        Dashboard._fichaAbierta = null;
        Dashboard._initActionDelegation();
      });
      const resumen = page.locator('#page-voluntarios-eventos summary[data-action="toggleActionMenu"]').first();
      await resumen.click();
      assert.equal(await page.locator('#page-voluntarios-eventos details.action-menu[open]').count(), 1);
      assert.equal(await page.evaluate(() => !!document.querySelector('#page-voluntarios-eventos .ficha-hero')), false);
      await resumen.click();
      assert.equal(await page.locator('#page-voluntarios-eventos details.action-menu[open]').count(), 0);
      // El menú se cierra al pulsar fuera.
      await resumen.click();
      await page.locator('#page-voluntarios-eventos .screen-head').click();
      assert.equal(await page.locator('#page-voluntarios-eventos details.action-menu[open]').count(), 0);

      // Formulario: sin rastros de publicación web ni textos de otros módulos.
      const formulario = await page.evaluate(() => {
        let host = document.getElementById('form-body');
        const creado = !host;
        if (!host) { host = document.createElement('div'); host.id = 'form-body'; document.body.appendChild(host); }
        const orig = Dashboard.showFormModal;
        Dashboard.showFormModal = (titulo, html) => { host.innerHTML = html; window.__formTitulo = titulo; };
        try { Web._mostrarFormEventoVoluntariado(null); } finally { Dashboard.showFormModal = orig; }
        const form = host.querySelector('form');
        const datos = { titulo: window.__formTitulo, submit: form?.getAttribute('data-submit') || '', texto: form?.textContent || '' };
        if (creado) host.remove(); else host.innerHTML = '';
        return datos;
      });
      assert.equal(formulario.titulo, 'Nuevo evento de voluntariado');
      assert.equal(formulario.submit, 'saveEventoVoluntariado');
      assert.match(formulario.texto, /Evento interno/);
      assert.match(formulario.texto, /Fechas rápidas/);
      assert.doesNotMatch(formulario.texto, /web|publicaci|privado|borrador/i);

      // Ficha de evento abierto.
      const abierto = await page.evaluate(async (eventos) => {
        const evento = eventos[0];
        window.API = {
          getVoluntarioEventoResumen: async () => ({ data: { evento, resumen: { inscritos: 1 }, cupo: { ocupacion: 1, plazas: 5 }, actividades: [] } })
        };
        Dashboard._voluntarioEventosLista = eventos;
        Dashboard.voluntarios = [];
        Dashboard.puedeEditar = () => true;
        Dashboard._loadList = async () => [];
        await Dashboard.viewVoluntarioEvento(evento.id);
        const sec = document.getElementById('page-voluntarios-eventos');
        const hero = sec.querySelector('.ficha-hero');
        return {
          heroTexto: hero?.innerText || '',
          heroDirectas: [...hero.querySelectorAll('.ficha-head-actions .detail-actions-wrap > button')].map((b) => b.dataset.action),
          heroMenu: [...hero.querySelectorAll('.ficha-head-actions .action-menu-list button')].map((b) => b.dataset.action),
          heroBadges: [...hero.querySelectorAll('.estado-badge')].map((b) => b.innerText.trim()),
          siguiente: [...sec.querySelectorAll('.ficha-next-actions > button')].map((b) => ({ accion: b.dataset.action, clase: b.className, texto: b.innerText.trim() })),
          tarjetas: [...sec.querySelectorAll('.ficha-card h3')].map((h) => h.innerText.trim()),
          datos: [...sec.querySelectorAll('.ficha-data dt')].map((dt) => dt.innerText.trim()),
          texto: sec.innerText
        };
      }, EVENTOS);
      assert.doesNotMatch(abierto.texto, /Publicación|Privado|Publicado|eventos públicos/i);
      assert.doesNotMatch(abierto.heroTexto, /Privado/);
      assert.deepEqual(abierto.heroBadges, ['Abierta']);
      assert.ok(!abierto.tarjetas.includes('Publicación web'));
      assert.ok(!abierto.datos.includes('Publicación'));
      assert.ok(abierto.heroDirectas.includes('abrirEventoVoluntariado'));
      assert.ok(abierto.heroDirectas.includes('showAsignarVoluntarioEventoForm'));
      assert.ok(!abierto.heroMenu.includes('abrirEventoVoluntariado'));
      assert.ok(!abierto.heroMenu.includes('showAsignarVoluntarioEventoForm'));
      assert.ok(abierto.heroMenu.includes('setVoluntarioEventoEstado'));
      assert.ok(abierto.heroMenu.includes('showCerrarVoluntarioEventoForm'));
      assert.ok(!abierto.heroMenu.includes('abrirLectorQR'));
      assert.ok(!abierto.heroMenu.includes('showRegistrarAsistenciaVoluntarioForm'));
      assert.deepEqual(abierto.siguiente.map((b) => b.accion), ['showRegistrarAsistenciaVoluntarioForm', 'abrirLectorQR']);
      assert.match(abierto.siguiente[0].clase, /btn-primary/);

      // Ficha completa: cerrar es la acción principal y asistencia/QR quedan al lado.
      const completo = await page.evaluate(async (eventos) => {
        const evento = eventos[1];
        window.API = {
          getVoluntarioEventoResumen: async () => ({ data: { evento, resumen: { inscritos: 5 }, cupo: { ocupacion: 5, plazas: 5, completo: true }, actividades: [] } })
        };
        Dashboard._voluntarioEventosLista = eventos;
        await Dashboard.viewVoluntarioEvento(evento.id);
        const sec = document.getElementById('page-voluntarios-eventos');
        const hero = sec.querySelector('.ficha-hero');
        return {
          heroDirectas: [...hero.querySelectorAll('.ficha-head-actions .detail-actions-wrap > button')].map((b) => b.dataset.action),
          heroMenu: [...hero.querySelectorAll('.ficha-head-actions .action-menu-list button')].map((b) => b.dataset.action),
          siguiente: [...sec.querySelectorAll('.ficha-next-actions > button')].map((b) => ({ accion: b.dataset.action, clase: b.className }))
        };
      }, EVENTOS);
      assert.ok(completo.heroDirectas.includes('showAsignarVoluntarioEventoForm'));
      assert.deepEqual(completo.heroMenu, ['setVoluntarioEventoEstado']);
      assert.deepEqual(completo.siguiente.map((b) => b.accion), [
        'showCerrarVoluntarioEventoForm', 'showRegistrarAsistenciaVoluntarioForm', 'abrirLectorQR'
      ]);
      assert.match(completo.siguiente[0].clase, /btn-primary/);

      // Ficha cerrada: solo editar en cabecera y reabrir como siguiente paso.
      const cerrado = await page.evaluate(async (eventos) => {
        const evento = eventos[2];
        window.API = {
          getVoluntarioEventoResumen: async () => ({ data: { evento, resumen: {}, cupo: {}, actividades: [] } })
        };
        Dashboard._voluntarioEventosLista = eventos;
        await Dashboard.viewVoluntarioEvento(evento.id);
        const sec = document.getElementById('page-voluntarios-eventos');
        const hero = sec.querySelector('.ficha-hero');
        return {
          heroDirectas: [...hero.querySelectorAll('.ficha-head-actions .detail-actions-wrap > button')].map((b) => b.dataset.action),
          heroMenu: [...hero.querySelectorAll('.ficha-head-actions .action-menu-list button')].map((b) => b.dataset.action),
          siguiente: [...sec.querySelectorAll('.ficha-next-actions > button')].map((b) => b.dataset.action)
        };
      }, EVENTOS);
      assert.deepEqual(cerrado.heroDirectas, ['abrirEventoVoluntariado']);
      assert.deepEqual(cerrado.heroMenu, []);
      assert.deepEqual(cerrado.siguiente, ['reabrirVoluntarioEvento']);

      // Ficha retirada: sin acciones y con un único estado.
      const retirado = await page.evaluate(async (eventos) => {
        const evento = eventos[3];
        window.API = {
          getVoluntarioEventoResumen: async () => ({ data: { evento, resumen: {}, cupo: {}, actividades: [] } })
        };
        Dashboard._voluntarioEventosLista = eventos;
        await Dashboard.viewVoluntarioEvento(evento.id);
        const sec = document.getElementById('page-voluntarios-eventos');
        const hero = sec.querySelector('.ficha-hero');
        return {
          acciones: hero.querySelectorAll('.ficha-head-actions button').length,
          badges: [...hero.querySelectorAll('.estado-badge')].map((b) => b.innerText.trim()),
          texto: sec.innerText
        };
      }, EVENTOS);
      assert.equal(retirado.acciones, 0);
      assert.deepEqual(retirado.badges, ['Retirado']);
      assert.doesNotMatch(retirado.texto, /web|publicaci/i);

      assert.equal(errores.length, 0, errores.map((e) => e.message).join('\n'));
    } finally {
      await browser.close();
    }
  });
});
