/**
 * Pantalla de Recordatorios (`#recordatorios`): ruta en Herramientas, permisos
 * y gestión (listar, crear, editar, marcar como hecho y eliminar).
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const leer = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');
global.Icons = require('../src/js/icons.js');
const Dashboard = require('../src/js/dashboard.js');

function dash(rol, extra = {}) {
  const d = Object.create(Dashboard);
  d._currentUser = () => ({ role: rol });
  d.injectIcons = () => {};
  d.aplicarPermisosUI = () => {};
  d._ensureListas = async () => {};
  return Object.assign(d, extra);
}

describe('Recordatorios · pantalla en Herramientas', () => {
  it('tiene ruta, enlace en Herramientas, título y página versionada', () => {
    const html = leer('src/index.html');
    assert.match(html, /<div id="page-recordatorios" class="page"><\/div>/);
    const iHerr = html.indexOf('data-section="herramientas"');
    assert.ok(iHerr !== -1, 'falta la sección Herramientas');
    const bloque = html.slice(iHerr, html.indexOf('</nav>', iHerr));
    assert.match(bloque, /data-page="recordatorios"[^>]*href="#recordatorios"/);

    const app = leer('src/js/app.js');
    assert.match(app, /recordatorios:\s*'Recordatorios'/);
    assert.match(app, /'herramientas', 'recordatorios'/);
    assert.match(app, /'backups', 'papelera', 'recordatorios'\]\.includes/);

    const dash = leer('src/js/dashboard.js');
    assert.match(dash, /recordatorios:\s*\(\)\s*=>\s*this\.renderRecordatorios\(el\)/);
    assert.match(dash, /page:\s*'recordatorios'[^}]*Recordatorios/);
    assert.match(leer('src/sw.js'), /const CACHE_NAME = 'gn-encuestas-v1083';/);
  });

  it('solo da acceso y gestión a admin y coordinación', () => {
    for (const rol of ['admin', 'coordinador']) {
      const d = dash(rol);
      assert.equal(d.puedeAccederPagina('recordatorios'), true, rol);
      assert.equal(d._puedeCargarListaKey('recordatorios'), true, rol);
      assert.equal(d._puedeGestionarRecordatorios(), true, rol);
      assert.equal(d._puedeBorrarRecordatorios(), true, rol);
    }
    for (const rol of ['voluntario', 'tesoreria', 'consulta', 'sin_acceso']) {
      const d = dash(rol);
      assert.equal(d.puedeAccederPagina('recordatorios'), false, rol);
      assert.equal(d._puedeCargarListaKey('recordatorios'), false, rol);
      assert.equal(d._puedeGestionarRecordatorios(), false, rol);
      assert.equal(d._puedeBorrarRecordatorios(), false, rol);
    }
  });

  it('muestra la tarjeta Recordatorios en Herramientas según el rol', () => {
    const admin = { innerHTML: '' };
    dash('admin').renderHerramientas(admin);
    assert.match(admin.innerHTML, /data-tool-page="recordatorios"/);
    const coordinador = { innerHTML: '' };
    dash('coordinador').renderHerramientas(coordinador);
    assert.match(coordinador.innerHTML, /data-tool-page="recordatorios"/);
    const consulta = { innerHTML: '' };
    dash('consulta').renderHerramientas(consulta);
    assert.doesNotMatch(consulta.innerHTML, /data-tool-page="recordatorios"/);
  });

  it('un rol sin permiso no ve la pantalla y no pide la lista', async () => {
    let peticiones = 0;
    const el = { innerHTML: '' };
    const d = dash('consulta', {
      _sinPermisoPage: (c) => { c.innerHTML = 'SIN_PERMISO'; },
      _ensureListas: async () => { peticiones++; }
    });
    await d.renderRecordatorios(el);
    assert.equal(el.innerHTML, 'SIN_PERMISO');
    assert.equal(peticiones, 0);
  });

  it('admin y coordinación ven abiertos y hechos con todas las acciones', async () => {
    for (const rol of ['admin', 'coordinador']) {
      const el = { innerHTML: '' };
      const d = dash(rol, {
        recordatorios: [
          { id: 'r1', titulo: 'Vacuna Luna', fecha: '2026-12-20', notas: 'Llevar cartilla', hecho: false, creado_por: 'Ana' },
          { id: 'r2', titulo: 'Pedir transportín', fecha: '2026-12-10', hecho: true, creado_por: 'Luis' }
        ]
      });
      await d.renderRecordatorios(el);
      const html = el.innerHTML;
      assert.match(html, /Recordatorios/, rol);
      assert.match(html, /data-action="showRecordatorioForm"/, rol);
      assert.match(html, /Nuevo/, rol);
      assert.match(html, /Vacuna Luna/, rol);
      assert.match(html, /Llevar cartilla/, rol);
      assert.match(html, /Creado por Ana/, rol);
      assert.match(html, /data-action="toggleRecordatorio" data-arg0="r1"/, rol);
      assert.match(html, /data-action="showRecordatorioForm" data-arg0="r1"/, rol);
      assert.match(html, /data-action="deleteRecordatorio" data-arg0="r1"/, rol);
      assert.match(html, /Pedir transportín/, rol);
      assert.match(html, /Hechos/, rol);
      assert.match(html, /data-action="toggleRecordatorio" data-arg0="r2"/, rol);
      assert.match(html, /data-action="deleteRecordatorio" data-arg0="r2"/, rol);
    }
  });

  it('sin recordatorios muestra el estado vacío, el contador a cero y el botón Nuevo', async () => {
    const el = { innerHTML: '' };
    await dash('admin', { recordatorios: [] }).renderRecordatorios(el);
    const html = el.innerHTML;
    assert.match(html, /data-action="showRecordatorioForm"/);
    assert.match(html, /Nuevo/);
    assert.match(html, /<b>0<\/b> abiertos/);
    assert.match(html, /No hay recordatorios abiertos\./);
    assert.doesNotMatch(html, /rec-row/);
    assert.doesNotMatch(html, /toggleRecordatorio|deleteRecordatorio|data-arg0=/);
    assert.doesNotMatch(html, /Hechos/);
  });

  it('al guardar, marcar o eliminar repinta la pantalla activa', () => {
    const cont = { innerHTML: '' };
    const page = { querySelector: (s) => (s === '#recordatorios-contenido' ? cont : null) };
    const prevDoc = global.document;
    global.document = { getElementById: (id) => (id === 'page-recordatorios' ? page : null) };
    try {
      const d = dash('admin', {
        recordatorios: [{ id: 'r1', titulo: 'Vacuna Luna', fecha: '2026-12-20', hecho: false }],
        _scheduleTopbarAlerts: () => {}
      });
      d._refreshRecordatoriosUI();
      assert.match(cont.innerHTML, /Vacuna Luna/);
      d.recordatorios[0].hecho = true;
      d._refreshRecordatoriosUI();
      assert.match(cont.innerHTML, /rec-row--done/);
    } finally {
      global.document = prevDoc;
    }
  });

  it('la pantalla se refresca con el sync cuando cambian los recordatorios', () => {
    const vista = Dashboard._vistaRefresco('recordatorios');
    assert.ok(vista);
    assert.deepEqual(vista.keys, ['recordatorios']);
    assert.deepEqual(vista.versions, ['recordatorios']);
    assert.equal(typeof vista.render, 'function');
  });
});
