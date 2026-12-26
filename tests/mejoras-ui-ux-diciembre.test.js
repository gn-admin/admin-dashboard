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

  it('Lista negra pluraliza personas, registros y manuales', () => {
    const bl = leer('src/js/dashboard-blacklist.js');
    assert.match(bl, /const totalPersonas = \(this\.blacklist \|\| \[\]\)\.length;/);
    assert.match(bl, /this\._plural\(totalPersonas, 'persona', 'personas'\)/);
    assert.match(bl, /this\._plural\(totalPersonas, 'registro', 'registros'\)/);
    assert.match(bl, /this\._plural\(manuales, 'manual', 'manuales'\)/);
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
