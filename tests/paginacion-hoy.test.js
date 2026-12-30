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
if (typeof global.Icons === 'undefined') global.Icons = new Proxy({}, { get: () => '' });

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

describe('sugerencias «Hoy» como modal', () => {
  const dash = leer('src/js/dashboard.js');
  const html = leer('src/index.html');
  const app = leer('src/js/app.js');
  const css = leer('src/css/styles.css');

  it('ya no hay pantalla ni enlace fijo: existe un modal y un botón en la barra superior', () => {
    assert.doesNotMatch(html, /id="page-hoy"/);
    assert.doesNotMatch(html, /data-page="hoy"/);
    assert.match(html, /id="hoy-modal"/);
    assert.match(html, /id="hoy-modal-body"/);
    assert.match(html, /id="hoy-sug-btn"[^>]*data-action="openHoySugerencias"/);
    assert.match(html, /id="hoy-sug-badge"/);
    assert.doesNotMatch(dash, /renderHoy/);
    assert.doesNotMatch(dash, /hoy:\s*\(\)\s*=>/);
  });

  it('los enlaces antiguos #hoy abren el modal sobre el inicio', () => {
    assert.match(app, /if \(page === 'hoy'\)/);
    assert.match(app, /Dashboard\.openHoySugerencias\(\)/);
    assert.match(app, /Dashboard\._autoAbrirSugerenciasHoy\(\)/);
  });

  it('abre, pinta y cierra el modal, y se cierra al navegar o elegir una tarea', () => {
    assert.match(dash, /async openHoySugerencias\(\)/);
    assert.match(dash, /closeHoySugerencias\(\)/);
    assert.match(dash, /_pintarSugerenciasHoy\(/);
    assert.match(dash, /'hoy-modal': \(\) => this\.closeHoySugerencias\(\)/);
    assert.match(dash, /try \{ this\.closeHoySugerencias\(\); \} catch \(e\) \{\}/);
    assert.match(dash, /el\.closest\('#hoy-modal'\) && action !== 'toggleRecordatorio' && action !== 'closeHoySugerencias'/);
  });

  it('se abre solo una vez al día por usuario y solo si hay tareas', () => {
    assert.match(dash, /_hoyClaveVisto\(\)/);
    assert.match(dash, /_hoyVistoHoy\(\)/);
    assert.match(dash, /localStorage\.setItem\(this\._hoyClaveVisto\(\), this\._hoyFechaLocal\(\)\)/);
    assert.match(dash, /async _autoAbrirSugerenciasHoy\(\)/);
    assert.match(dash, /if \(this\._hoyVistoHoy\(\)\) \{ this\._actualizarBotonHoy\(\); return; \}/);
    assert.match(dash, /if \(total > 0\) await this\.openHoySugerencias\(\);/);
    assert.match(dash, /setInterval\(\(\) => \{[\s\S]{0,200}_autoAbrirSugerenciasHoy\(\)/);
  });

  it('actualiza el contador del botón de la barra superior con las tareas', () => {
    assert.match(dash, /_actualizarBotonHoy\(\)/);
    assert.match(dash, /document\.getElementById\('hoy-sug-badge'\)/);
    assert.match(dash, /badge\.textContent = total > 9 \? '9\+' : String\(total\);/);
  });

  it('el contador de Hoy refleja las tareas, limita a 9+ y se oculta sin tareas', () => {
    const Dashboard = require('../src/js/dashboard.js');
    const prevTareas = Dashboard._tareasHoy;
    const prevDoc = global.document;
    const badge = { hidden: true, textContent: '' };
    const btn = { attrs: {}, title: '', setAttribute(k, v) { this.attrs[k] = v; } };
    global.document = { getElementById: (id) => (id === 'hoy-sug-badge' ? badge : (id === 'hoy-sug-btn' ? btn : null)) };
    try {
      Dashboard._tareasHoy = () => [{ total: 2 }, { total: 1 }];
      Dashboard._actualizarBotonHoy();
      assert.equal(badge.hidden, false);
      assert.equal(badge.textContent, '3');
      assert.equal(btn.attrs['aria-label'], 'Sugerencias para hoy, 3 pendientes');
      Dashboard._tareasHoy = () => [{ total: 12 }];
      Dashboard._actualizarBotonHoy();
      assert.equal(badge.textContent, '9+');
      Dashboard._tareasHoy = () => [];
      Dashboard._actualizarBotonHoy();
      assert.equal(badge.hidden, true);
      assert.equal(btn.attrs['aria-label'], 'Sugerencias para hoy');
      assert.equal(btn.title, 'Sugerencias para hoy');
    } finally {
      Dashboard._tareasHoy = prevTareas;
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
    }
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

  it('no repite el título en el cuerpo y usa la paleta neutra del gestor', () => {
    assert.doesNotMatch(dash, /<h2 class="hoy-title">/);
    assert.doesNotMatch(dash, /Sugerencias para hoy\$\{nombre/);
    const bloque = (css.match(/\/\* ===== Sugerencias «Hoy» \(modal\) ===== \*\/[\s\S]*?\/\* ===== Portal de familia/ ) || [''])[0];
    assert.ok(bloque, 'falta el bloque de estilos de Hoy');
    assert.doesNotMatch(bloque, /var\(--primary\)\s*;/);
    assert.doesNotMatch(bloque, /var\(--primary-light\)/);
    assert.match(bloque, /var\(--ui-ink\)/);
    assert.match(bloque, /var\(--ui-muted\)/);
    assert.match(bloque, /html\[data-theme="dark"\] \.hoy-card-icon/);
  });

  it('una fila de contrato pendiente de firma no se sugiere si el caso ya tiene contrato con PDF o firmado', () => {
    const Dashboard = require('../src/js/dashboard.js');
    const d = Object.create(Dashboard);
    d.contratos = [
      { id: 'ctr_viejo', adopcion_id: 'adp_1', animal: 'Beltza', estado: 'pendiente_firma', firma_estado: 'pendiente' },
      { id: 'ctr_pdf', adopcion_id: 'adp_1', animal: 'Beltza', estado: 'firmado', firma_estado: '', pdf_url: 'https://drive.example/pdf', pdf_file_id: 'FILE' }
    ];
    d.adopciones = [{ id: 'adp_1', animal: 'Beltza', adoptante: 'Titular', fase: 'Seguimiento' }];
    d.acogidas = [];
    d.puedeAccederPagina = (p) => p === 'adopciones';
    d.puedeEditar = () => false;
    const grupos = d._tareasHoy();
    const contratos = grupos.find(g => g.id === 'contratos');
    assert.equal(contratos, undefined, 'no debe sugerir el contrato pendiente de un caso ya firmado');
    // Sin el contrato firmado, el pendiente sí es una tarea.
    d.contratos = [d.contratos[0]];
    const soloPendiente = d._tareasHoy().find(g => g.id === 'contratos');
    assert.equal(soloPendiente.total, 1);
    // Un pendiente de otro caso sigue apareciendo.
    d.contratos = [d.contratos[0], { id: 'ctr_pdf', adopcion_id: 'adp_1', animal: 'Beltza', estado: 'firmado', firma_estado: '', pdf_url: 'https://drive.example/pdf', pdf_file_id: 'FILE' }, { id: 'ctr_otro', adopcion_id: 'adp_2', animal: 'Otro', estado: 'pendiente_firma', firma_estado: 'pendiente' }];
    d.adopciones.push({ id: 'adp_2', animal: 'Otro', adoptante: 'Otra', fase: 'Contrato' });
    const mixto = d._tareasHoy().find(g => g.id === 'contratos');
    assert.equal(mixto.total, 1);
    assert.match(mixto.items[0].titulo, /Otro/);
  });

  it('usa las clases de «Hoy» con estilos propios y responsive', () => {
    for (const cls of ['.hoy-page', '.hoy-grid', '.hoy-card', '.hoy-card-head', '.hoy-item', '.hoy-vacio', '.hoy-modal']) {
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

  it('el contador de «Sugerencias para hoy» es ámbar y no rojo', () => {
    const css = leer('src/css/styles.css');
    const bloque = (css.match(/#hoy-sug-badge\s*\{[^}]*\}/) || [''])[0];
    assert.match(bloque, /background:\s*#f59e0b/);
    assert.match(bloque, /color:\s*#2b1a00/);
    assert.doesNotMatch(bloque, /#b3261e|var\(--danger\)/);
    // El contador rojo de la campana de alertas se mantiene.
    assert.match(css, /\.notif-badge\s*\{[\s\S]*?background:\s*#b3261e;/);
  });

  it('la caché del service worker sube a v1083 y precachea el portal', () => {
    const sw = leer('src/sw.js');
    assert.match(sw, /const CACHE_NAME = 'gn-encuestas-v1123';/);
    assert.match(sw, /'\.\/portal\.html'/);
    assert.match(sw, /'\.\/css\/portal\.css'/);
    assert.match(sw, /'\.\/js\/portal\.js'/);
  });
});
