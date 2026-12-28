/**
 * Pulido UI/UX (2026-12-21): contadores en singular/plural, detalle legible
 * de auditoría, contraste de subtítulos y acción de borrado discreta en
 * Donaciones. Sin DOM real ni datos reales.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const leer = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');

const Web = require('../src/js/web.js');
const Dashboard = require('../src/js/dashboard.js');
const Auditoria = require('../src/js/dashboard-auditoria.js');
if (typeof global.Icons === 'undefined') global.Icons = require('../src/js/icons.js');

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

describe('UI/UX · contadores en singular y plural', () => {
  it('Web Publicaciones usa singular cuando el contador es 1', () => {
    const ctx = Object.assign({}, Web, {
      _cargando: false,
      resumen: { totales: { publicados: 1, borradores: 1, privados: 1, incompletas: 1, retirados: 1 } },
      _filtros: {}
    });
    const html = ctx._pillsHtml();
    assert.match(html, />visible</);
    assert.match(html, />borrador</);
    assert.match(html, />privada</);
    assert.match(html, />pendiente</);
    assert.match(html, />retirada</);
    assert.doesNotMatch(html, /1 (visibles|borradores|privadas|retiradas)/);
  });

  it('Web Publicaciones usa plural cuando el contador es mayor que 1', () => {
    const ctx = Object.assign({}, Web, {
      _cargando: false,
      resumen: { totales: { publicados: 2, borradores: 2, privados: 2, incompletas: 2, retirados: 2 } },
      _filtros: {}
    });
    const html = ctx._pillsHtml();
    for (const texto of ['visibles', 'borradores', 'privadas', 'pendientes', 'retiradas']) {
      assert.match(html, new RegExp('>' + texto + '<'), texto);
    }
  });

  it('la línea de metadatos de Web Publicaciones no dice «1 privadas»', () => {
    const ctx = Object.assign({}, Web, {
      _cargando: false,
      resumen: { totales: { privados: 1, ocultos: 1, sin_publicar: 1, sin_seo: 1 }, generado_en: '2026-12-21 10:00:00' },
      _haceCuanto: () => 'hace 5 min'
    });
    assert.equal(
      ctx._metaHtml(),
      'Actualizado hace 5 min · 1 privada · 1 oculta · 1 sin configurar · 1 sin SEO'
    );
  });

  it('Dashboard pluraliza y cuenta históricos con singular', () => {
    const d = Object.create(Dashboard);
    assert.equal(d._plural(1, 'solicitud', 'solicitudes'), 'solicitud');
    assert.equal(d._plural(2, 'solicitud', 'solicitudes'), 'solicitudes');

    d._historicos = [{}, {}];
    assert.equal(d._textoCuentaHistoricos(2), '2 históricos');
    assert.equal(d._textoCuentaHistoricos(1), '1 de 2 históricos');

    d._historicos = [{}];
    assert.equal(d._textoCuentaHistoricos(1), '1 histórico');
    assert.equal(d._textoCuentaHistoricos(0), '0 de 1 histórico');
  });

  it('Lista negra pluraliza personas y registros', () => {
    const bl = leer('src/js/dashboard-blacklist.js');
    assert.match(bl, /const totalPersonas = \(this\.blacklist \|\| \[\]\)\.length;/);
    assert.match(bl, /this\._plural\(totalPersonas, 'persona', 'personas'\)/);
    assert.match(bl, /this\._plural\(totalPersonas, 'registro', 'registros'\)/);
    assert.match(bl, /this\._plural\(total, 'registro', 'registros'\)/);
    assert.match(bl, /Añadir<\/button>/);
  });
});

describe('UI/UX · detalle legible en el visor de auditoría', () => {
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

  it('convierte los campos modificados en «campo: antes → después» escapando el HTML', () => {
    const detalle = JSON.stringify({
      campos: {
        nombre: { antes: 'ZZ TEST <b>A</b>', despues: 'ZZ TEST & B' },
        estado: { antes: 'pendiente', despues: 'aprobada' },
        notas: { antes: '', despues: 'Revisado' },
        email: { antes: 'a@example.test', despues: 'b@example.test' }
      }
    });
    const ctx = ctxAuditoria({
      _auditoriaItems: [{ fecha: '2026-12-21T10:00:00.000Z', usuario: 'admin@test.local', accion: 'cambio', entidad: 'Animales', registro_id: 'ZZ TEST-1', detalle }]
    });
    const html = ctx._auditoriaListaHtml();
    assert.match(html, /class="aud-detalle"/);
    assert.match(html, /<span class="aud-campo">Nombre:<\/span>/);
    assert.match(html, /ZZ TEST &lt;b&gt;A&lt;\/b&gt;/);
    assert.match(html, /ZZ TEST &amp; B/);
    assert.match(html, /<span class="aud-flecha" aria-hidden="true">→<\/span>/);
    assert.match(html, /\+1 campo/);
    assert.doesNotMatch(html, /\{"campos"/, 'no debe mostrar el JSON crudo');
  });

  it('un detalle de texto plano se escapa y se conserva como texto', () => {
    const ctx = ctxAuditoria({
      _auditoriaItems: [{ fecha: '2026-12-21T10:00:00.000Z', usuario: 'admin@test.local', accion: 'delete', entidad: 'delete-animal', registro_id: 'a2', detalle: 'Motivo <script>alert(1)</script>' }]
    });
    const html = ctx._auditoriaListaHtml();
    assert.match(html, /class="aud-detalle-texto"/);
    assert.match(html, /Motivo &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>/);
  });

  it('sin detalle muestra un guion y un objeto plano se resume en pares campo/valor', () => {
    const ctx = ctxAuditoria({
      _auditoriaItems: [
        { fecha: '2026-12-21T10:00:00.000Z', usuario: 'admin@test.local', accion: 'cambio', entidad: 'roles', registro_id: 'u1', detalle: '' },
        { fecha: '2026-12-20T10:00:00.000Z', usuario: 'admin@test.local', accion: 'publicacion_web', entidad: 'web_animal', registro_id: 'w1', detalle: '{"estado":"publicado","slug":"luna"}' }
      ]
    });
    const html = ctx._auditoriaListaHtml();
    assert.match(html, /<span class="aud-vacio">—<\/span>/);
    assert.match(html, /<span class="aud-campo">Estado:<\/span>/);
    assert.match(html, /publicado/);
    assert.match(html, /<span class="aud-campo">Slug:<\/span>/);
  });
});

describe('UI/UX · contraste y acciones de tabla', () => {
  it('el subtítulo de las acciones usa el token de texto secundario con contraste AA', () => {
    const css = leer('src/css/styles.css');
    assert.match(css, /\.dash-action-sub\s*\{\s*font-size:\s*var\(--text-xs\);\s*color:\s*var\(--text-muted\);/);
    assert.match(css, /\.aud-detalle\s*\{/);
    assert.match(css, /\.btn-row-action\s*\{/);
    assert.match(css, /\.btn-row-action:hover:not\(:disabled\)[^{]*\{[^}]*color:\s*var\(--danger-text\)/);
  });

  it('el enlace de contacto de Consultas web tiene contraste AA en modo oscuro', () => {
    const css = leer('src/css/styles.css');
    const regla = css.match(/html\[data-theme="dark"\]\s+\.webc-contacto-link\s*\{\s*color:\s*(#[0-9a-fA-F]{6});/);
    assert.ok(regla, 'falta la regla de color oscuro para .webc-contacto-link');
    const fondo = css.match(/:root\[data-theme="dark"\]\s*\{[\s\S]*?--surface:\s*(#[0-9a-fA-F]{6});/);
    assert.ok(fondo, 'falta --surface en el bloque oscuro');
    const lum = (hex) => {
      const rgb = [0, 2, 4].map(i => parseInt(hex.slice(1 + i, 3 + i), 16) / 255)
        .map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
      return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    };
    const l1 = lum(regla[1]);
    const l2 = lum(fondo[1]);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    assert.ok(ratio >= 4.5, `contraste ${ratio.toFixed(2)}:1 menor que AA (4,5:1)`);
  });

  it('Donaciones usa una acción de fila discreta y con etiqueta accesible por donante', () => {
    const fin = leer('src/js/dashboard-finanzas.js');
    assert.match(fin, /class="btn btn-row-action btn-sm" data-action="deleteDonacion"/);
    assert.match(fin, /aria-label="Eliminar donación de \$\{this\._esc\(d\.donante \|\| 'donante'\)\}"/);
    assert.doesNotMatch(fin, /class="btn btn-danger btn-sm" data-action="deleteDonacion"/);
    assert.doesNotMatch(fin, /style="margin-top:8px"/);
  });
});

describe('UI/UX · barra superior y aviso de recarga en tableta y móvil (v1081)', () => {
  it('la búsqueda de la barra puede encogerse para no pisar el estado de actualización', () => {
    const css = leer('src/css/styles.css');
    assert.match(css, /\.topbar-tools\s*\{[^}]*flex:\s*0 1 auto;[^}]*min-width:\s*0;/);
    assert.match(css, /\.topbar-search\s*\{[^}]*flex:\s*0 1 auto;[^}]*min-width:\s*0;/);
    assert.match(css, /@media \(max-width: 1023px\)\s*\{\s*\.topbar-freshness\s*\{\s*display:\s*none;/);
  });

  it('el aviso «Actualizando…» baja en tableta y queda sobre la navegación inferior en móvil', () => {
    const css = leer('src/css/styles.css');
    assert.match(css, /@media \(max-width: 1023px\)\s*\{\s*\.indicador-recarga\s*\{[^}]*top:\s*auto;[^}]*bottom:/);
    assert.match(css, /@media \(max-width: 767px\)\s*\{\s*\.indicador-recarga\s*\{[^}]*var\(--bottomnav-height\)/);
  });
});

describe('UI/UX · lista negra intuitiva y sugerencias en ámbar (v1082 y v1083)', () => {
  it('las tarjetas muestran contacto, motivo, notas, origen y acciones con texto', () => {
    const prev = Dashboard.blacklist;
    Dashboard.blacklist = [{
      id: 'bl_1', nombre: 'Ana', apellidos: 'Pérez', email: 'ana@example.test',
      telefono: '600 123 123', motivo: 'Otros', notas: 'Detalle <b>importante</b>',
      origen: 'manual', fecha: '2026-12-20'
    }, {
      id: 'bl_2', nombre: 'Luis', apellidos: 'Gómez', motivo: 'Otros', origen: 'solicitud', fecha: '2026-12-21'
    }];
    try {
      const html = Dashboard._renderBlacklistCards('');
      assert.match(html, /class="bl-card"/);
      assert.match(html, /href="mailto:ana@example\.test"/);
      assert.match(html, /href="tel:600123123"/);
      assert.match(html, /Detalle &lt;b&gt;importante&lt;\/b&gt;/);
      assert.match(html, /data-action="showEditBlacklistItem" data-arg0="bl_1"/);
      assert.match(html, /data-action="removeBlacklistItem" data-arg0="bl_1"/);
      assert.match(html, /<span>Editar<\/span>/);
      assert.match(html, /<span>Eliminar<\/span>/);
      assert.match(html, /bl-card-motivo-label">Motivo<\/span>/);
      assert.match(html, /bl-card-notas-label">Notas<\/span>/);
      assert.match(html, /Añadido el/);
      assert.match(html, /class="bl-card-origen"[^>]*>Manual<\/span>/);
      assert.match(html, /class="bl-card-origen"[^>]*>Solicitud<\/span>/);
      assert.doesNotMatch(html, /<details class="action-menu"/);
    } finally {
      Dashboard.blacklist = prev;
    }
  });

  it('la búsqueda cubre teléfono, notas, motivo y origen, y el vacío deja limpiar la búsqueda', () => {
    const prev = Dashboard.blacklist;
    Dashboard.blacklist = [
      { id: 'bl_1', nombre: 'Ana', apellidos: 'Pérez', email: 'ana@example.test', telefono: '600123123', motivo: 'Otros', notas: 'Incidente en la feria', origen: 'manual' },
      { id: 'bl_2', nombre: 'Luis', apellidos: 'Gómez', email: 'luis@example.test', telefono: '611222333', motivo: 'Sin compromiso' },
      { id: 'bl_3', nombre: 'Marta', apellidos: 'Ruiz', motivo: 'Otros', origen: 'solicitud' }
    ];
    try {
      assert.equal((Dashboard._renderBlacklistCards('600123').match(/class="bl-card"/g) || []).length, 1);
      assert.equal((Dashboard._renderBlacklistCards('feria').match(/class="bl-card"/g) || []).length, 1);
      assert.equal((Dashboard._renderBlacklistCards('sin compromiso').match(/class="bl-card"/g) || []).length, 1);
      assert.equal((Dashboard._renderBlacklistCards('solicitud').match(/class="bl-card"/g) || []).length, 1);
      assert.match(Dashboard._renderBlacklistCards('solicitud'), /Marta Ruiz/);
      assert.equal((Dashboard._renderBlacklistCards('manual').match(/class="bl-card"/g) || []).length, 2);
      const vacio = Dashboard._renderBlacklistCards('no-existe');
      assert.match(vacio, /Sin resultados/);
      assert.match(vacio, /data-action="clearBlacklistSearch"/);
      assert.match(vacio, /Limpiar búsqueda/);
    } finally {
      Dashboard.blacklist = prev;
    }
  });

  it('alta y edición se abren en un modal con datos precargados y motivos legibles', () => {
    const prev = {
      blacklist: Dashboard.blacklist,
      showFormModal: Dashboard.showFormModal,
      esAdmin: Dashboard._esAdminRol,
      snack: Dashboard.showSnackbar
    };
    let titulo = '';
    let html = '';
    Dashboard.blacklist = [{
      id: 'bl_1', nombre: 'Ana', apellidos: 'Pérez', email: 'ana@example.test',
      telefono: '600123123', motivo: 'Informacion falsa', notas: 'Detalle', origen: 'manual'
    }, { id: 'bl_2', nombre: 'Luis', apellidos: 'Gómez', motivo: 'Motivo antiguo personalizado' }];
    Dashboard.showFormModal = (t, h) => { titulo = t; html = h; };
    Dashboard._esAdminRol = () => true;
    Dashboard.showSnackbar = () => {};
    try {
      Dashboard.showEditBlacklistItem('bl_1');
      assert.match(titulo, /Editar persona/);
      assert.match(html, /data-submit="saveBlacklistItem" data-sarg0="bl_1"/);
      assert.match(html, /id="bl-nombre"[^>]*value="Ana"/);
      assert.match(html, /id="bl-apellidos"[^>]*value="Pérez"/);
      assert.match(html, /id="bl-email"[^>]*value="ana@example\.test"/);
      assert.match(html, /id="bl-telefono"[^>]*value="600123123"/);
      assert.match(html, /id="bl-motivo" required/);
      assert.match(html, /option value="Informacion falsa" selected>Información falsa<\/option>/);
      assert.match(html, /id="bl-notas"[^>]*>Detalle<\/textarea>/);
      assert.match(html, /data-action="closeFormModal"/);
      assert.match(html, /type="submit"[^>]*>Guardar cambios</);

      Dashboard.showAddBlacklist();
      assert.match(titulo, /Añadir a lista negra/);
      assert.match(html, /Selecciona un motivo…/);
      assert.match(html, /type="submit"[^>]*>Añadir a lista negra</);
      assert.match(html, /id="bl-nombre" value="" required/);

      Dashboard.showEditBlacklistItem('bl_2');
      assert.match(html, /option value="Motivo antiguo personalizado" selected>Motivo antiguo personalizado<\/option>/);
    } finally {
      Dashboard.blacklist = prev.blacklist;
      Dashboard.showFormModal = prev.showFormModal;
      Dashboard._esAdminRol = prev.esAdmin;
      Dashboard.showSnackbar = prev.snack;
    }
  });

  it('guardar valida los obligatorios, evita duplicados y actualiza el listado', async () => {
    const prev = {
      blacklist: Dashboard.blacklist,
      api: global.API,
      doc: global.document,
      guardando: Dashboard._guardando,
      saveLocal: Dashboard.saveLocal,
      close: Dashboard.closeFormModal,
      log: Dashboard._regLog,
      snack: Dashboard.showSnackbar,
      pintar: Dashboard._pintarListaBlacklist,
      snackErr: Dashboard._snackErr
    };
    const valores = { 'bl-nombre': 'Ana', 'bl-apellidos': 'Pérez', 'bl-email': 'ana@example.test', 'bl-telefono': '600 123 123', 'bl-motivo': 'Otros', 'bl-notas': 'Detalle' };
    global.document = { getElementById: (id) => Object.prototype.hasOwnProperty.call(valores, id) ? { value: valores[id], setAttribute() {}, focus() {} } : null };
    let creados = 0, actualizados = 0, creado = null, actualizado = null, cerrado = 0, pintadas = 0;
    const snacks = [];
    global.API = {
      createBlacklist: async (d) => { creados++; creado = d; return { data: d }; },
      updateBlacklist: async (id, d) => { actualizados++; actualizado = { id, d }; return { data: d }; }
    };
    Dashboard.blacklist = [{ id: 'bl_1', nombre: 'Luis', apellidos: 'Pérez', email: 'luis@example.test', motivo: 'Otros', origen: 'manual', fecha: '2026-12-01' }];
    Dashboard._guardando = () => () => {};
    Dashboard.saveLocal = () => {};
    Dashboard.closeFormModal = () => { cerrado++; };
    Dashboard._regLog = () => {};
    Dashboard.showSnackbar = (m, t) => snacks.push({ m, t });
    Dashboard._pintarListaBlacklist = () => { pintadas++; };
    Dashboard._snackErr = () => {};
    try {
      valores['bl-motivo'] = '';
      await Dashboard.saveBlacklistItem({ preventDefault() {}, target: {} }, '');
      assert.equal(creados, 0);
      assert.match(snacks[snacks.length - 1].m, /Completa nombre, apellidos y motivo/);
      assert.equal(snacks[snacks.length - 1].t, 'warning');

      valores['bl-motivo'] = 'Otros';
      await Dashboard.saveBlacklistItem({ preventDefault() {}, target: {} }, '');
      assert.equal(creados, 1);
      assert.equal(creado.nombre, 'Ana');
      assert.equal(creado.telefono, '600123123');
      assert.equal(creado.origen, 'manual');
      assert.equal(Dashboard.blacklist.length, 2);
      assert.equal(cerrado, 1);
      assert.equal(pintadas, 1);
      assert.equal(snacks[snacks.length - 1].m, 'Añadido a lista negra');

      valores['bl-nombre'] = 'Otra';
      valores['bl-apellidos'] = 'Persona';
      valores['bl-email'] = 'luis@example.test';
      await Dashboard.saveBlacklistItem({ preventDefault() {}, target: {} }, '');
      assert.equal(creados, 1, 'no debe duplicar por email');
      assert.match(snacks[snacks.length - 1].m, /Ya existe una persona en la lista negra/);

      valores['bl-nombre'] = 'Luis Modificado';
      valores['bl-apellidos'] = 'Pérez';
      valores['bl-email'] = 'luis@example.test';
      valores['bl-motivo'] = 'Sin compromiso';
      valores['bl-telefono'] = '';
      valores['bl-notas'] = 'actualizado';
      await Dashboard.saveBlacklistItem({ preventDefault() {}, target: {} }, 'bl_1');
      assert.equal(actualizados, 1);
      assert.equal(actualizado.id, 'bl_1');
      assert.equal(actualizado.d.motivo, 'Sin compromiso');
      assert.equal(Dashboard.blacklist[0].nombre, 'Luis Modificado');
      assert.equal(snacks[snacks.length - 1].m, 'Guardado en lista negra');
    } finally {
      Dashboard.blacklist = prev.blacklist;
      Dashboard._guardando = prev.guardando;
      Dashboard.saveLocal = prev.saveLocal;
      Dashboard.closeFormModal = prev.close;
      Dashboard._regLog = prev.log;
      Dashboard.showSnackbar = prev.snack;
      Dashboard._pintarListaBlacklist = prev.pintar;
      Dashboard._snackErr = prev.snackErr;
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
      if (prev.api === undefined) delete global.API; else global.API = prev.api;
    }
  });

  it('crear desde una solicitud guarda origen Solicitud y conserva el botón en la ficha', async () => {
    const prev = {
      responses: Dashboard.responses,
      blacklist: Dashboard.blacklist,
      loaded: Dashboard._loaded,
      esAdmin: Dashboard._esAdminRol,
      match: Dashboard._blacklistMatch,
      showFormModal: Dashboard.showFormModal,
      doc: global.document,
      api: global.API,
      guardando: Dashboard._guardando,
      check: Dashboard.checkBlacklist,
      saveLocal: Dashboard.saveLocal,
      close: Dashboard.closeFormModal,
      log: Dashboard._regLog,
      snack: Dashboard.showSnackbar,
      snackErr: Dashboard._snackErr,
      encuestaPage: Dashboard._encuestaPage,
      detailVigente: Dashboard._detailVigente
    };
    let creado = null, cerrado = 0, titulo = '', html = '';
    const valores = { 'bls-nombre': 'Marta', 'bls-apellidos': 'Ruiz', 'bls-email': 'marta@example.test', 'bls-telefono': '600 555 555', 'bls-motivo': 'Otros', 'bls-notas': 'Desde solicitud' };
    global.document = { getElementById: (id) => Object.prototype.hasOwnProperty.call(valores, id) ? { value: valores[id] } : null };
    global.API = { createBlacklist: async (d) => { creado = d; return { data: d }; } };
    Dashboard.responses = { 'enc-perros': [{ id: 'r1', nombre: 'Marta', apellidos: 'Ruiz', email: 'marta@example.test', telefono: '600555555' }] };
    Dashboard.blacklist = [];
    Dashboard._loaded = Object.assign({}, Dashboard._loaded, { blacklist: true });
    Dashboard._esAdminRol = () => true;
    Dashboard._blacklistMatch = () => false;
    Dashboard.showFormModal = (t, h) => { titulo = t; html = h; };
    Dashboard._guardando = () => () => {};
    Dashboard.checkBlacklist = () => false;
    Dashboard.saveLocal = () => {};
    Dashboard.closeFormModal = () => { cerrado++; };
    Dashboard._regLog = () => {};
    Dashboard.showSnackbar = () => {};
    Dashboard._snackErr = () => {};
    Dashboard._encuestaPage = () => 'encuestas-perros';
    Dashboard._detailVigente = () => false;
    try {
      assert.match(Dashboard._btnListaNegraSolicitud('enc-perros', 'r1', false), /data-action="showBlacklistFromSolicitud"/);
      Dashboard.showBlacklistFromSolicitud('enc-perros', 'r1');
      assert.match(titulo, /Añadir a lista negra · Marta Ruiz/);
      assert.match(html, /data-submit="saveBlacklistFromSolicitud"/);
      assert.match(html, /id="bls-nombre"[^>]*value="Marta"/);
      await Dashboard.saveBlacklistFromSolicitud({ preventDefault() {}, target: {} }, 'enc-perros', 'r1');
      assert.ok(creado);
      assert.equal(creado.origen, 'solicitud');
      assert.equal(creado.telefono, '600555555');
      assert.equal(Dashboard.blacklist.length, 1);
      assert.equal(cerrado, 1);
      const lote = Dashboard._bulkBlacklistItems('enc-perros', ['r1'], 'Otros', '');
      assert.equal(lote.items.length, 1);
      assert.equal(lote.items[0].origen, 'solicitud');
    } finally {
      Dashboard.responses = prev.responses;
      Dashboard.blacklist = prev.blacklist;
      Dashboard._loaded = prev.loaded;
      Dashboard._esAdminRol = prev.esAdmin;
      Dashboard._blacklistMatch = prev.match;
      Dashboard.showFormModal = prev.showFormModal;
      Dashboard._guardando = prev.guardando;
      Dashboard.checkBlacklist = prev.check;
      Dashboard.saveLocal = prev.saveLocal;
      Dashboard.closeFormModal = prev.close;
      Dashboard._regLog = prev.log;
      Dashboard.showSnackbar = prev.snack;
      Dashboard._snackErr = prev.snackErr;
      Dashboard._encuestaPage = prev.encuestaPage;
      Dashboard._detailVigente = prev.detailVigente;
      if (prev.doc === undefined) delete global.document; else global.document = prev.doc;
      if (prev.api === undefined) delete global.API; else global.API = prev.api;
    }
  });

  it('la barra lateral tiene cabecera y pie fijos y la navegación con scroll propio', () => {
    const css = leer('src/css/styles.css');
    const regla = (sel) => {
      const i = css.indexOf(sel + ' {');
      assert.ok(i >= 0, 'falta la regla ' + sel);
      return css.slice(i, css.indexOf('}', i));
    };
    assert.match(regla('.sidebar-header'), /flex:\s*0 0 auto/);
    assert.match(regla('.sidebar-footer'), /flex:\s*0 0 auto/);
    const nav = regla('.sidebar-nav');
    assert.match(nav, /min-height:\s*0/);
    assert.match(nav, /overflow-y:\s*auto/);
    assert.match(nav, /padding:\s*8px 8px 16px/);
  });

  it('quitar pide confirmación con el nombre y refresca el listado', async () => {
    const prev = {
      blacklist: Dashboard.blacklist,
      api: global.API,
      busyStart: Dashboard._busyStart,
      busyEnd: Dashboard._busyEnd,
      confirm: Dashboard._confirm,
      saveLocal: Dashboard.saveLocal,
      pintar: Dashboard._pintarListaBlacklist,
      log: Dashboard._regLog,
      snack: Dashboard.showSnackbar,
      snackErr: Dashboard._snackErr
    };
    let borrados = 0, confirmado = '', pintadas = 0;
    global.API = { deleteBlacklist: async () => { borrados++; return { status: 'success' }; } };
    Dashboard.blacklist = [{ id: 'bl_9', nombre: 'Ana', apellidos: 'Pérez', motivo: 'Otros' }];
    Dashboard._busyStart = () => true;
    Dashboard._busyEnd = () => {};
    Dashboard._confirm = async (msg) => { confirmado = msg; return true; };
    Dashboard.saveLocal = () => {};
    Dashboard._pintarListaBlacklist = () => { pintadas++; };
    Dashboard._regLog = () => {};
    Dashboard.showSnackbar = () => {};
    Dashboard._snackErr = () => {};
    try {
      await Dashboard.removeBlacklistItem('bl_9');
      assert.match(confirmado, /Ana Pérez/);
      assert.equal(borrados, 1);
      assert.equal(Dashboard.blacklist.length, 0);
      assert.equal(pintadas, 1);
    } finally {
      Dashboard.blacklist = prev.blacklist;
      Dashboard._busyStart = prev.busyStart;
      Dashboard._busyEnd = prev.busyEnd;
      Dashboard._confirm = prev.confirm;
      Dashboard.saveLocal = prev.saveLocal;
      Dashboard._pintarListaBlacklist = prev.pintar;
      Dashboard._regLog = prev.log;
      Dashboard.showSnackbar = prev.snack;
      Dashboard._snackErr = prev.snackErr;
      if (prev.api === undefined) delete global.API; else global.API = prev.api;
    }
  });
});
