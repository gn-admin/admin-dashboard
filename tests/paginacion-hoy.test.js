/**
 * Primeras mejoras sin historial sanitario:
 * - Paginación cliente en los listados largos (animales, socios, voluntarios,
 *   donaciones) sin cambiar el backend.
 * - Pantalla «Hoy» con bandeja de tareas urgentes y acción directa.
 * - Estilos de paginación, panel de subidas y «Hoy».
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const leer = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');

describe('paginación de listados largos', () => {
  const dash = leer('src/js/dashboard.js');
  const fin = leer('src/js/dashboard-finanzas.js');

  it('declara la configuración y el estado de paginación', () => {
    assert.match(dash, /_listaPaginas:\s*\{\}/);
    assert.match(dash, /_paginasConfig:\s*\{/);
    assert.match(dash, /animales:\s*\{[^}]*porPagina:\s*24/);
    assert.match(dash, /socios:\s*\{[^}]*porPagina:\s*25/);
    assert.match(dash, /voluntarios:\s*\{[^}]*porPagina:\s*25/);
    assert.match(dash, /donaciones:\s*\{[^}]*porPagina:\s*25/);
  });

  it('pinta paginación en animales, socios, voluntarios y donaciones', () => {
    assert.match(dash, /data-pag-lista="animales"/);
    assert.match(dash, /data-pag-lista="socios"/);
    assert.match(dash, /data-pag-lista="voluntarios"/);
    assert.match(fin, /data-pag-lista="donaciones"/);
    assert.match(dash, /this\._paginarLista\('animales', el\.querySelector\('\.page-list-container'\), \{ reiniciarMatch: true \}\);/);
    assert.match(dash, /this\._paginarLista\('socios', el\.querySelector\('\.page-list-container'\), \{ reiniciarMatch: true \}\);/);
    assert.match(dash, /this\._paginarLista\('voluntarios', el\.querySelector\('\.page-list-container'\), \{ reiniciarMatch: true \}\);/);
    assert.match(fin, /this\._paginarLista\('donaciones', el\.querySelector\('\.page-list-container'\), \{ reiniciarMatch: true \}\);/);
    assert.match(fin, /<tr data-don-row="1">/);
  });

  it('los filtros reinician a la página 1 y marcan las filas que coinciden', () => {
    assert.match(dash, /_paginarLista\('animales', cont, \{ pagina: 1 \}\)/);
    assert.match(dash, /_paginarLista\('socios', cont, \{ pagina: 1 \}\)/);
    assert.match(dash, /_paginarLista\('voluntarios', cont, \{ pagina: 1 \}\)/);
    assert.match(dash, /dataset\.pagMatch\s*=\s*ok \? '1' : '0'/);
    assert.match(dash, /r\.dataset\.pagMatch = '1'/);
    assert.match(dash, /paginaLista\(clave,\s*pagina\)/);
    assert.match(dash, /data-action="paginaLista"/);
  });

  it('expone estilos accesibles de paginación', () => {
    const css = leer('src/css/styles.css');
    assert.match(css, /\.lista-paginacion\s*\{/);
    assert.match(css, /\.lista-paginacion-nav\s*\{/);
    assert.match(css, /\.pagina-btn\s*\{/);
    assert.match(css, /\.pagina-btn\.is-active\s*\{/);
    assert.match(css, /\.pagina-puntos\s*\{/);
  });
});

describe('pantalla «Hoy»', () => {
  const dash = leer('src/js/dashboard.js');
  const html = leer('src/index.html');
  const app = leer('src/js/app.js');
  const css = leer('src/css/styles.css');

  it('tiene página, enlace en el menú, título y ruta de carga', () => {
    assert.match(html, /<div id="page-hoy" class="page"><\/div>/);
    assert.match(html, /data-page="hoy"[^>]*href="#hoy"/);
    assert.match(html, /data-page="hoy"[\s\S]{0,160}Hoy/);
    assert.match(app, /hoy:\s*'Hoy'/);
    assert.match(dash, /hoy:\s*\(\)\s*=>\s*this\.renderHoy\(el\)/);
    assert.match(dash, /async renderHoy\(el\)/);
    assert.match(dash, /hoy:\s*Icons\.calendar/);
  });

  it('cualquier rol con acceso al panel puede abrir «Hoy»', () => {
    assert.match(dash, /if \(p === 'hoy'\) return true;/);
    assert.match(dash, /coordinador:\s*\['dashboard','hoy',/);
    assert.match(dash, /voluntario:\s*\['dashboard','hoy',/);
    assert.match(dash, /tesoreria:\s*\['dashboard','hoy',/);
    assert.match(dash, /consulta:\s*\['dashboard','hoy',/);
  });

  it('reutiliza la lógica existente para las tareas urgentes', () => {
    assert.match(dash, /_tareasHoy\(\)/);
    assert.match(dash, /_hoyHtml\(\)/);
    for (const fn of ['getEstado', '_diasEspera', '_socioEstado', '_cuotaEstado', '_contratoAcogidaDe', '_adopcionAvisos', '_voluntarioEventoFecha', '_diasHasta', 'openCuestionarioEnPagina', 'toggleRecordatorio']) {
      assert.ok(dash.includes(fn), 'falta ' + fn);
    }
    assert.match(dash, /data-action="\$\{this\._esc\(acc\.action\)\}"/);
    assert.match(dash, /Todo al día/);
    assert.match(dash, /_ensureListas\(keys\)/);
    assert.match(dash, /loadEstados\(\)/);
    assert.match(dash, /_cargarEncuestas\(\)/);
    assert.match(dash, /_cargarVoluntarioEventos\(true\)/);
  });

  it('marca el recordatorio como hecho al instante y protege el cambio de un refresco viejo', () => {
    assert.match(dash, /_edicionesLocales\['recordatorios:' \+ String\(id\)\] = \{ hasta: Date\.now\(\) \+ 45000, campos: \{ hecho: r\.hecho \} \};/);
    assert.match(dash, /Object\.assign\(\{\}, f, e\.campos \|\| \{\}\)/);
  });

  it('usa las clases de «Hoy» con estilos propios y responsive', () => {
    for (const cls of ['.hoy-page', '.hoy-grid', '.hoy-card', '.hoy-card-head', '.hoy-item', '.hoy-vacio']) {
      assert.ok(css.includes(cls), 'falta ' + cls);
    }
    assert.match(css, /@media \(max-width: 640px\)[\s\S]{0,200}\.hoy-grid/);
  });
});

describe('subidas y caché', () => {
  it('el panel de subidas tiene estilos fijos, plegables y móviles', () => {
    const css = leer('src/css/styles.css');
    assert.match(css, /\.subidas-panel\s*\{[\s\S]*position:\s*fixed/);
    assert.match(css, /\.subidas-panel\.is-collapsed \.subidas-panel-lista\s*\{\s*display:\s*none;/);
    assert.match(css, /\.subidas-barra\s*\{/);
    assert.match(css, /@media \(max-width: 768px\)[\s\S]{0,200}\.subidas-panel/);
    assert.match(css, /var\(--bottomnav-height/);
  });

  it('la caché del service worker sube a v1079 y precachea el portal', () => {
    const sw = leer('src/sw.js');
    assert.match(sw, /const CACHE_NAME = 'gn-encuestas-v1079';/);
    assert.match(sw, /'\.\/portal\.html'/);
    assert.match(sw, /'\.\/css\/portal\.css'/);
    assert.match(sw, /'\.\/js\/portal\.js'/);
  });
});
