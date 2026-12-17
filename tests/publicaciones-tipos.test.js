/**
 * Publicaciones · tipos, validación por tipo, SEO automático y migración.
 * Carga el backend real (`apps-script/WebPublicaciones.gs`) en un contexto VM
 * mínimo; se omite si el `.gs` no está en la copia de trabajo.
 */
const { describe, it, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RUTA = path.join(__dirname, '..', 'apps-script', 'WebPublicaciones.gs');
if (!fs.existsSync(RUTA)) {
  test('WebPublicaciones.gs no disponible (omitido)', { skip: true }, () => {});
  return;
}
const FUENTE = fs.readFileSync(RUTA, 'utf8');

function cargar(extra) {
  const contexto = vm.createContext(Object.assign({
    CONFIG: { sheets: {}, CONTACT_EMAIL: '', PUBLIC_WEB_BASE_URL: 'https://gruponebak.net' },
    console,
    Utilities: { formatDate: () => '', newBlob: () => ({}), base64Decode: () => [] },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) }
  }, extra || {}));
  vm.runInContext(FUENTE, contexto, { filename: 'WebPublicaciones.gs' });
  return contexto;
}

describe('Publicaciones · normalización de tipos', () => {
  it('el legado historia se normaliza a recuerdo', () => {
    const c = cargar();
    assert.equal(c.webTipoEditorialNorm('historia'), 'recuerdo');
    assert.equal(c.webTipoEditorialNorm('recuerdo'), 'recuerdo');
    assert.equal(c.webTipoEditorialNorm('final_feliz'), 'final_feliz');
    assert.equal(c.webTipoEditorialNorm('evento'), 'evento');
    assert.equal(c.webTipoEditorialNorm('desconocido'), '');
  });

  it('webFilaAPublicacion limpia slug, categoría y SEO de un final feliz', () => {
    const c = cargar();
    const p = c.webFilaAPublicacion({
      id: 'web_ff', tipo: 'final_feliz', slug: 'no-debe-quedar', titulo: 'Luna',
      categoria: 'Recuerdos', extracto: 'texto', contenido_html: '<p>largo</p>',
      seo_json: '{"metaTitle":"x"}', media_json: '{"coverImage":{"src":"https://x/a.jpg"}}',
      estado_publicacion: 'publicado'
    });
    assert.equal(p.tipo, 'final_feliz');
    assert.equal(p.slug, '');
    assert.equal(p.categoria, '');
    assert.equal(p.indexable, false);
    assert.equal(p.extracto, '');
    assert.equal(p.contenido_html, '');
    assert.equal(JSON.stringify(p.seo), '{}');
  });

  it('webFilaAPublicacion convierte una fila historia en recuerdo', () => {
    const c = cargar();
    const p = c.webFilaAPublicacion({ id: 'web_h', tipo: 'historia', titulo: 'Un recuerdo', slug: 'un-recuerdo' });
    assert.equal(p.tipo, 'recuerdo');
    assert.equal(p.slug, 'un-recuerdo');
  });
});

describe('Publicaciones · validación por tipo', () => {
  const base = (extra) => Object.assign({
    id: 'web_1', titulo: 'Título', slug: 'titulo', categoria: 'Recuerdos',
    estado_publicacion: 'publicado', estado_publico: 'publicado',
    contenido_html: '<p>' + 'x'.repeat(50) + '</p>',
    media: { coverImage: { src: 'https://x/a.jpg' } },
    seo: { metaDescription: 'desc' }, evento: {}
  }, extra || {});

  it('final_feliz solo exige nombre y portada', () => {
    const c = cargar();
    const ok = c.webValidarPublicacion(base({ tipo: 'final_feliz', slug: '', categoria: '', contenido_html: '', seo: {} }), null);
    assert.equal(ok.ok, true);
    const sinFoto = c.webValidarPublicacion(base({ tipo: 'final_feliz', media: {}, slug: '', categoria: '', contenido_html: '', seo: {} }), null);
    assert.equal(sinFoto.ok, false);
    assert.ok(sinFoto.faltan.some(f => f.campo === 'coverImage'));
  });

  it('recuerdo exige título y contenido; no exige slug, categoría, portada ni SEO', () => {
    const c = cargar();
    const ok = c.webValidarPublicacion(base({ tipo: 'recuerdo', slug: '', categoria: '', media: {}, seo: {} }), null);
    assert.equal(ok.ok, true);
    const corto = c.webValidarPublicacion(base({ tipo: 'recuerdo', contenido_html: '<p>corto</p>' }), null);
    assert.equal(corto.ok, false);
    assert.ok(corto.faltan.some(f => f.campo === 'contenido_html'));
  });

  it('evento exige fecha, extracto, contenido y portada; no exige slug ni categoría', () => {
    const c = cargar();
    const ok = c.webValidarPublicacion(base({
      tipo: 'evento', slug: '', categoria: '', extracto: 'Una jornada de puertas abiertas.',
      evento: { startDate: '2026-06-10' }
    }), null);
    assert.equal(ok.ok, true);
    const sinFecha = c.webValidarPublicacion(base({ tipo: 'evento', extracto: 'Una jornada.', evento: {} }), null);
    assert.equal(sinFecha.ok, false);
    assert.ok(sinFecha.faltan.some(f => f.campo === 'startDate'));
    const sinExtracto = c.webValidarPublicacion(base({ tipo: 'evento', extracto: '', evento: { startDate: '2026-06-10' } }), null);
    assert.equal(sinExtracto.ok, false);
    assert.ok(sinExtracto.faltan.some(f => f.campo === 'extracto'));
    const finAnterior = c.webValidarPublicacion(base({
      tipo: 'evento', extracto: 'Una jornada.', evento: { startDate: '2026-06-10', endDate: '2026-06-09' }
    }), null);
    assert.equal(finAnterior.ok, false);
    assert.ok(finAnterior.faltan.some(f => f.campo === 'endDate'));
  });

  it('editar un recuerdo conserva datos antiguos y descarta el canonical si cambia el slug', () => {
    const c = cargar();
    const previa = c.webFilaAPublicacion({
      id: 'web_r', tipo: 'recuerdo', version: 'v1', titulo: 'Viejo', slug: 'viejo',
      estado_publicacion: 'borrador', contenido_html: '<p>' + 'x'.repeat(50) + '</p>',
      especie: 'gato', animal_json: '{"nombre":"Luna"}', evento_json: '{"startDate":"2026-01-01"}',
      media_json: '{}', seo_json: '{"canonical":"https://gruponebak.net/historias/viejo"}', slug_historial: '[]'
    });
    c.webSheetConfig = () => ({ sheetId: 'x', sheetName: 'WebPublicaciones' });
    c.webPublicacionPorId = (id) => (id === 'web_r' ? previa : null);
    c.readSheet = () => [];
    let guardado = null;
    c.webGuardarFilaPublicacion = (cfg, id, registro) => { guardado = registro; return true; };
    const res = c.webUpsertEventoBloqueado({
      id: 'web_r', version: 'v1', tipo: 'recuerdo', titulo: 'Nuevo', slug: 'nuevo',
      estado_publicacion: 'borrador', contenido_html: '<p>' + 'y'.repeat(50) + '</p>',
      seo: { autoSlug: false, autoMetaTitle: true, autoMetaDescription: true }, media: {}
    }, null);
    assert.equal(res.status, 'success');
    assert.equal(guardado.especie, 'gato');
    assert.equal(guardado.animal_json, '{"nombre":"Luna"}');
    assert.equal(guardado.evento_json, '{"startDate":"2026-01-01"}');
    assert.equal(JSON.parse(guardado.seo_json).canonical, undefined);
  });
});

describe('Publicaciones · SEO automático y payload', () => {
  it('extracto automático de recuerdo: texto plano y máximo 160', () => {
    const c = cargar();
    const html = '<p>Hola <b>mundo</b></p><p>' + 'a'.repeat(200) + '</p>';
    const out = c.webExtractoAutomatico(html);
    assert.equal(out.length, 160);
    assert.ok(out.startsWith('Hola mundo'));
    assert.ok(!out.includes('<'));
  });

  it('slug automático de evento usa la fecha local de startDate', () => {
    const c = cargar();
    assert.equal(c.webSlugAutoEvento('Jornada de adopción', { startDate: '2026-06-10' }), 'jornada-de-adopcion-2026-06-10');
    assert.equal(c.webSlugAutoEvento('Jornada', { startDate: '2026-06-10T23:30:00-05:00' }), 'jornada-2026-06-10');
  });

  it('slug único prueba -2, -3 y cuenta históricos', () => {
    const c = cargar();
    c.webFilasWeb = () => ([
      { id: 'a', tipo: 'recuerdo', slug: 'recuerdo', slug_historial: [] },
      { id: 'b', tipo: 'recuerdo', slug: 'recuerdo-2', slug_historial: [{ slug: 'recuerdo-3' }] }
    ]);
    assert.equal(c.webSlugAutoUnico('recuerdo', 'recuerdo', ''), 'recuerdo-4');
    assert.equal(c.webSlugAutoUnico('recuerdo', 'recuerdo', 'a'), 'recuerdo');
    c.webFilasWeb = () => ([{ id: 'a', tipo: 'recuerdo', slug: 'recuerdo', slug_historial: [] }]);
    assert.equal(c.webSlugAutoUnico('recuerdo', 'recuerdo', 'a'), 'recuerdo');
  });

  it('final_feliz se compone como payload mínimo sin slug, SEO ni URL', () => {
    const c = cargar();
    const out = c.webConstruirPublicacion({
      id: 'web_ff', tipo: 'final_feliz', titulo: 'Luna', slug: 'luna', categoria: 'Recuerdos',
      estado_publicacion: 'publicado', media: { coverImage: { src: 'https://x/luna.jpg', alt: 'Luna' } },
      seo: { metaTitle: 'x' }, contenido_html: '<p>no</p>', extracto: 'no'
    }, null, { ficha: true, acogidas: [] });
    assert.deepEqual(Object.keys(out).sort(), ['coverImage', 'gallery', 'id', 'orden', 'publishedAt', 'title', 'type']);
    assert.ok(Array.isArray(out.gallery));
    assert.equal(out.gallery.length, 0);
    assert.equal(out.type, 'final_feliz');
    assert.equal(out.slug, undefined);
    assert.equal(out.seo, undefined);
    assert.equal(out.url, undefined);
    assert.equal(out.canonical, undefined);
  });

  it('recuerdo: excerpt y meta description automáticos, ruta /historias/ y sin bloque event', () => {
    const c = cargar();
    const contenido = '<p>' + 'Un recuerdo muy bonito de la protectora. '.repeat(8) + '</p>';
    const out = c.webConstruirPublicacion({
      id: 'web_r', tipo: 'recuerdo', titulo: 'Un recuerdo', slug: 'un-recuerdo',
      estado_publicacion: 'publicado', estado_publico: 'publicado',
      contenido_html: contenido, media: {}, seo: {}, evento: { startDate: '2026-01-01' }
    }, null, { ficha: true, acogidas: [] });
    assert.equal(out.type, 'recuerdo');
    assert.equal(out.url, '/historias/un-recuerdo');
    assert.equal(out.canonical, 'https://gruponebak.net/historias/un-recuerdo');
    assert.equal(out.excerpt, c.webExtractoAutomatico(contenido));
    assert.equal(out.seo.metaDescription, out.excerpt);
    assert.equal(out.event, undefined);
  });
});

describe('Publicaciones · resumen y contadores', () => {
  it('separa evento, recuerdo y final_feliz y no marca el final feliz por falta de SEO', () => {
    const c = cargar();
    const filas = [
      { id: 'e1', tipo: 'evento', titulo: 'Evento', slug: 'evento', estado_publicacion: 'publicado', extracto: 'Un evento.', contenido_html: '<p>' + 'x'.repeat(50) + '</p>', media_json: '{"coverImage":{"src":"https://x/e.jpg"}}', evento_json: '{"startDate":"2026-06-10"}' },
      { id: 'r1', tipo: 'recuerdo', titulo: 'Recuerdo', slug: 'recuerdo', estado_publicacion: 'publicado', contenido_html: '<p>' + 'y'.repeat(50) + '</p>', media_json: '{}' },
      { id: 'f1', tipo: 'final_feliz', titulo: 'Luna', estado_publicacion: 'publicado', media_json: '{"coverImage":{"src":"https://x/luna.jpg"}}' },
      { id: 'f2', tipo: 'final_feliz', titulo: 'Milo', estado_publicacion: 'borrador', media_json: '{}' }
    ];
    c.webSheetConfig = () => ({ sheetId: 'x', sheetName: 'WebPublicaciones' });
    c.webFilasWeb = () => filas.map(f => c.webFilaAPublicacion(f));
    c.readSheet = () => [];
    const res = c.webResumen();
    assert.equal(res.status, 'success');
    assert.equal(res.data.resumen.evento.total, 1);
    assert.equal(res.data.resumen.recuerdo.total, 1);
    assert.equal(res.data.resumen.final_feliz.total, 2);
    assert.equal(res.data.resumen.final_feliz.publicados, 1);
    assert.equal(res.data.resumen.final_feliz.borradores, 1);
    assert.equal(res.data.totales.finales_felices, 2);
    assert.equal(res.data.totales.sin_seo, 0);
    assert.equal(res.data.totales.incompletas, 1);
  });
});

describe('Publicaciones · migración historia → recuerdo', () => {
  it('dry-run cuenta sin escribir y aplicar usa el helper de guardado', () => {
    const c = cargar();
    const filas = [
      { id: 'web_1', tipo: 'historia', titulo: 'Uno', slug: 'uno' },
      { id: 'web_2', tipo: 'recuerdo', titulo: 'Dos', slug: 'dos' },
      { id: 'web_3', tipo: 'historia', titulo: 'Tres', slug: 'tres' }
    ];
    c.webSheetConfig = () => ({ sheetId: 'x', sheetName: 'WebPublicaciones' });
    c.readSheet = () => filas;
    const dry = c.webMigrarHistoriasARecuerdo(true);
    assert.equal(dry.status, 'success');
    assert.equal(dry.dryRun, true);
    assert.equal(dry.data.afectadas, 2);
    assert.equal(JSON.stringify(dry.data.ids), JSON.stringify(['web_1', 'web_3']));

    const guardados = [];
    c.webGuardarFilaPublicacion = (cfg, id, cambios) => { guardados.push({ id, cambios }); return true; };
    c.webInvalidarCachePublico = () => {};
    const res = c.webMigrarHistoriasARecuerdo(false);
    assert.equal(res.status, 'success');
    assert.equal(res.data.migradas, 2);
    assert.equal(JSON.stringify(guardados.map(g => g.id)), JSON.stringify(['web_1', 'web_3']));
    assert.ok(guardados.every(g => g.cambios.tipo === 'recuerdo'));
  });

  it('si falla la copia previa de la hoja, la migración se aborta sin escribir', () => {
    const c = cargar({
      SpreadsheetApp: {
        openById: () => ({
          getSheetByName: () => ({ copyTo: () => { throw new Error('sin cuota'); } }),
          getSheets: () => []
        })
      }
    });
    c.webSheetConfig = () => ({ sheetId: 'x', sheetName: 'WebPublicaciones' });
    c.readSheet = () => ([{ id: 'web_1', tipo: 'historia', titulo: 'Uno', slug: 'uno' }]);
    let escrituras = 0;
    c.webGuardarFilaPublicacion = () => { escrituras++; return true; };
    const res = c.webMigrarHistoriasARecuerdo(false);
    assert.equal(res.status, 'error');
    assert.match(res.error, /copia previa/i);
    assert.equal(escrituras, 0);
  });

  it('restaurar un final feliz retirado no lo deja indexable', () => {
    const c = cargar();
    let cambios = null;
    c.webSheetConfig = () => ({ sheetId: 'x', sheetName: 'WebPublicaciones' });
    c.webPublicacionPorId = () => ({ id: 'web_ff', tipo: 'final_feliz', estado_publicacion: 'retirado', slug: '' });
    c.webGuardarFilaPublicacion = (cfg, id, cambiosGuardar) => { cambios = cambiosGuardar; return true; };
    const res = c.webRestaurarEvento({ id: 'web_ff' }, null);
    assert.equal(res.status, 'success');
    assert.equal(cambios.indexable, false);
  });
});
