/**
 * «Otras funciones»: sección de menú antes de Herramientas, acceso móvil en
 * «Más» y pantalla con tarjetas directas a las funciones movidas.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const leer = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');
global.Icons = require('../src/js/icons.js');
const Dashboard = require('../src/js/dashboard.js');

const MOVIL = ['blacklist', 'apadrinamientos', 'socios', 'donaciones', 'almacen', 'reportes'];

function dashboard(rol, cont) {
  const d = Object.create(Dashboard);
  d._currentUser = () => ({ role: rol });
  d.injectIcons = () => {};
  return d;
}

describe('Otras funciones · menú y pantalla', () => {
  it('agrupa las funciones movidas en una sección anterior a Herramientas', () => {
    const html = leer('src/index.html');
    const iOtras = html.indexOf('data-section="otras-funciones"');
    const iHerr = html.indexOf('data-section="herramientas"');
    assert.ok(iOtras !== -1 && iHerr !== -1, 'faltan las secciones');
    assert.ok(iOtras < iHerr, 'Otras funciones debe ir antes que Herramientas');

    const bloqueOtras = html.slice(iOtras, iHerr);
    MOVIL.forEach(p => assert.match(bloqueOtras, new RegExp(`data-page="${p}"`), `falta ${p} en Otras funciones`));

    const bloqueHerr = html.slice(iHerr, html.indexOf('</nav>', iHerr));
    ['herramientas', 'recordatorios', 'irun', 'milanuncios', 'backups', 'push'].forEach(p =>
      assert.match(bloqueHerr, new RegExp(`data-page="${p}"`), `falta ${p} en Herramientas`));
    MOVIL.forEach(p => assert.doesNotMatch(bloqueHerr, new RegExp(`data-page="${p}"`), `${p} no debe seguir en Herramientas`));

    assert.match(html, /<div id="page-otras-funciones" class="page"><\/div>/);
  });

  it('añade «Otras funciones» al menú Más antes de Herramientas', () => {
    const html = leer('src/index.html');
    const popup = html.slice(html.indexOf('id="mas-menu-popup"'));
    const otras = popup.indexOf('data-page="otras-funciones"');
    const herr = popup.indexOf('data-page="herramientas"');
    assert.ok(otras !== -1 && herr !== -1 && otras < herr);
    assert.match(popup, /data-page="otras-funciones" href="#otras-funciones"/);
  });

  it('mapea la pantalla y su título en la navegación', () => {
    const app = leer('src/js/app.js');
    assert.match(app, /'otras-funciones': 'Otras funciones'/);
    assert.match(app, /'otras-funciones'[\s\S]{0,160}return 'otras-funciones'/);
    assert.match(app, /return 'herramientas'/);
    const dash = leer('src/js/dashboard.js');
    assert.match(dash, /'otras-funciones': \(\) => this\.renderOtrasFunciones\(el\)/);
  });

  it('da acceso a admin, coordinador y tesorería, no a voluntario ni consulta', () => {
    const puede = (rol) => dashboard(rol).puedeAccederPagina('otras-funciones');
    assert.equal(puede('admin'), true);
    assert.equal(puede('coordinador'), true);
    assert.equal(puede('tesoreria'), true);
    assert.equal(puede('voluntario'), false);
    assert.equal(puede('consulta'), false);
  });

  it('pinta las tarjetas directas filtradas por rol', () => {
    const render = (rol) => {
      const cont = { innerHTML: '' };
      dashboard(rol).renderOtrasFunciones(cont);
      return cont.innerHTML;
    };
    const admin = render('admin');
    assert.match(admin, /Otras funciones/);
    MOVIL.forEach(p => assert.match(admin, new RegExp(`data-tool-page="${p}"`)));

    const tesoreria = render('tesoreria');
    ['donaciones', 'apadrinamientos', 'almacen'].forEach(p => assert.match(tesoreria, new RegExp(`data-tool-page="${p}"`)));
    ['blacklist', 'socios', 'reportes'].forEach(p => assert.doesNotMatch(tesoreria, new RegExp(`data-tool-page="${p}"`)));

    const consulta = render('consulta');
    assert.doesNotMatch(consulta, /data-tool-page=/);
    assert.match(consulta, /Sin funciones disponibles/);
  });

  it('Herramientas conserva solo sus utilidades propias', () => {
    const cont = { innerHTML: '' };
    dashboard('admin').renderHerramientas(cont);
    const html = cont.innerHTML;
    ['recordatorios', 'irun', 'milanuncios', 'backups', 'push'].forEach(p => assert.match(html, new RegExp(`data-tool-page="${p}"`)));
    MOVIL.forEach(p => assert.doesNotMatch(html, new RegExp(`data-tool-page="${p}"`)));
  });
});
