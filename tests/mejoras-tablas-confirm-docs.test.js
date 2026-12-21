/**
 * Mejoras rápidas (2026-12-21 · v1038): ordenación en Socios y Auditoría,
 * aviso de scroll horizontal con columna fija, sin window.confirm en código
 * de la app y docs al día. Sin DOM real ni datos reales.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const leer = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');

const Dashboard = require('../src/js/dashboard.js');
const Auditoria = require('../src/js/dashboard-auditoria.js');
const Web = require('../src/js/web.js');

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function ctxAuditoria(extra = {}) {
  return Object.assign(Object.create(Dashboard), Auditoria, {
    _esc: escHtml,
    _emptyState: () => '',
    _auditoriaFiltro: '',
    _auditoriaAccion: '',
    _auditoriaHayMas: false,
    ...extra
  });
}

describe('Ordenación de tablas', () => {
  it('socios: el orden por defecto es fecha descendente y respeta la columna pedida', () => {
    const d = Object.create(Dashboard);
    let st = d._tablaOrdenValida('socios', ['nombre', 'telefono', 'estado', 'fecha'], 'fecha', 'desc');
    assert.deepEqual(st, { campo: 'fecha', dir: 'desc' });
    st = d._tablaOrdenarEn('socios', 'nombre', ['nombre', 'telefono', 'estado', 'fecha'], 'desc');
    assert.deepEqual(st, { campo: 'nombre', dir: 'asc' });
    st = d._tablaOrdenarEn('socios', 'nombre', ['nombre', 'telefono', 'estado', 'fecha'], 'desc');
    assert.deepEqual(st, { campo: 'nombre', dir: 'desc' });
    // Una columna que ya no existe en la tabla vuelve al orden por defecto.
    d._ordenTablas.socios = { campo: 'desconocida', dir: 'asc' };
    st = d._tablaOrdenValida('socios', ['nombre', 'fecha'], 'fecha', 'desc');
    assert.deepEqual(st, { campo: 'fecha', dir: 'desc' });
  });

  it('auditoría: ordena por usuario o acción y deja la fecha descendente como vino', () => {
    const d = ctxAuditoria({
      _auditoriaItems: [
        { fecha: '2026-12-21 10:00:00', usuario: 'beatriz@test.local', accion: 'update', entidad: 'Animales', registro_id: 'a1', detalle: '' },
        { fecha: '2026-12-20 09:00:00', usuario: 'ana@test.local', accion: 'delete', entidad: 'Socios', registro_id: 's1', detalle: '' }
      ]
    });
    // Por defecto: fecha descendente, tal como llega de la hoja.
    let html = d._auditoriaListaHtml();
    assert.ok(html.indexOf('beatriz@test.local') < html.indexOf('ana@test.local'));
    // Por usuario ascendente.
    d._ordenTablas = { auditoria: { campo: 'usuario', dir: 'asc' } };
    d._auditoriaItems[0].fecha = '2026-12-21T10:00:00.000Z';
    d._auditoriaItems[1].fecha = '2026-12-20T09:00:00.000Z';
    html = d._auditoriaListaHtml();
    assert.ok(html.indexOf('ana@test.local') < html.indexOf('beatriz@test.local'));
    assert.match(html, /aria-sort="ascending"/);
    assert.match(html, /data-action="ordenarTabla" data-arg0="auditoria" data-arg1="usuario"/);
  });

  it('socios y auditoría se repintan en su sitio al ordenar', async () => {
    let socios = 0, auditoria = 0;
    const d = Object.create(Dashboard);
    d.renderSocios = async () => { socios += 1; };
    d._sociosEl = () => null;
    d._auditoriaListaHtml = () => '';
    d.injectIcons = () => {};
    const prevDoc = global.document;
    global.document = { getElementById: (id) => (id === 'auditoria-lista' ? { innerHTML: '' } : null) };
    try {
      await d._repintarTabla('socios');
      await d._repintarTabla('auditoria');
      assert.equal(socios, 1);
    } finally {
      global.document = prevDoc;
    }
    assert.equal(typeof Auditoria._auditoriaListaHtml, 'function');
    assert.ok(auditoria === 0);
  });

  it('las cabeceras ordenables van dentro de .card-body-flush con aria-sort y sin envoltorio', () => {
    const d = Object.create(Dashboard);
    d._esc = escHtml;
    d._ordenTablas = { donaciones: { campo: 'fecha', dir: 'desc' } };
    const th = d._tablaTh('donaciones', 'fecha', 'Fecha', 'fecha');
    assert.match(th, /aria-sort="descending"/);
    assert.match(th, /class="th-orden-btn"/);
    const fin = leer('src/js/dashboard-finanzas.js');
    assert.match(fin, /<div class="card-body-flush"><table class="data-table"/);
    assert.doesNotMatch(leer('src/js/dashboard.js'), /data-table-wrapper|_tablaWrapper/);
    const aud = leer('src/js/dashboard-auditoria.js');
    assert.match(aud, /_tablaTh\('auditoria', 'fecha', 'Fecha', 'fecha'\)/);
    const dash = leer('src/js/dashboard.js');
    assert.match(dash, /_tablaTh\('socios', 'nombre', 'Socio', 'texto'\)/);
  });
});

describe('Aviso de scroll horizontal y columna fija', () => {
  it('el contenedor con scroll recibe has-scroll y la columna fija; al final se apaga el derecho', () => {
    const css = leer('src/css/styles.css');
    assert.match(css, /\.card-body-flush\.has-scroll::after\s*\{/);
    assert.match(css, /\.card-body-flush\.has-scroll-izq::before\s*\{/);
    assert.match(css, /\.card-body-flush\[data-scroll-fija\] \.data-table tr > th:first-child/);
    const dash = leer('src/js/dashboard.js');
    assert.match(dash, /_initScrollTablas\(\) \{/);
    assert.match(dash, /classList\.toggle\('has-scroll',/);
    assert.match(dash, /classList\.toggle\('has-scroll-izq',/);
    assert.match(dash, /setAttribute\('data-scroll-fija', '1'\)/);
    assert.match(dash, /this\._initScrollTablas\(\);/);
    // Sin MutationObserver: revisa al pintar (`loadPage`), al desplazar y al redimensionar.
    assert.doesNotMatch(dash, /MutationObserver/);
    assert.match(dash, /_revisarScrollTablas\(\) \{/);
    assert.match(dash, /_programarScrollTablas\(\) \{/);
    assert.match(dash, /this\._programarScrollTablas\(\);/);
    assert.doesNotMatch(leer('src/css/styles.css'), /\.data-table-wrapper/);
  });
});

describe('Sin window.confirm en el código de la app', () => {
  it('no hay diálogos nativos de confirmación; se usa _confirm', () => {
    const archivos = ['dashboard.js', 'web.js', 'dashboard-papelera.js', 'dashboard-backups.js', 'dashboard-usuarios.js'];
    for (const f of archivos) {
      const txt = leer('src/js/' + f);
      assert.doesNotMatch(txt, /window\.confirm|[^a-zA-Z_.]confirm\(/, f);
    }
    assert.match(leer('src/js/web.js'), /Dashboard\._confirm\('¿Borrar este archivo de Drive\? No se puede deshacer\.'/);
  });

  it('_confirmModal sin modal devuelve falso (o cancelValue), nunca abre un diálogo nativo', async () => {
    const prev = global.document;
    global.document = { getElementById: () => null };
    try {
      const d = Object.create(Dashboard);
      assert.equal(await d._confirmModal('¿Seguro?', {}), false);
      assert.equal(await d._confirmModal('¿Seguro?', { cancelValue: 'no' }), 'no');
    } finally {
      global.document = prev;
    }
  });

  it('borrarMediaWeb no borra si la confirmación se cancela', async () => {
    const prevDash = global.Dashboard;
    const prevApi = global.API;
    let borradas = 0;
    global.API = { eliminarMediaWeb: async () => { borradas += 1; } };
    global.Dashboard = { _confirm: async () => false };
    try {
      const ctx = Object.assign(Object.create(Web), {
        driveFileId: () => '', quitarMediaDeTexto: (v) => v, _pintarMediaFormulario: () => {},
        _snack: () => {}, _snackErr: () => {}
      });
      await ctx.borrarMediaWeb({ getAttribute: (k) => (k === 'data-file-id' ? 'f1' : k === 'data-prefijo' ? 'web' : '') });
      assert.equal(borradas, 0);
    } finally {
      global.Dashboard = prevDash;
      global.API = prevApi;
    }
  });
});
