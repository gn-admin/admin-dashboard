/**
 * Informe Milanuncios (apps-script/Milanuncios.gs).
 * Carga el `.gs` real con `UrlFetchApp`, `PropertiesService` y `readSheet`
 * simulados: API v3 de la tienda (anuncios, descripciones y fotos), paginación,
 * cruce con el gestor, nuevos casos, posibles bajas, anuncios de fichas no
 * activas, errores e imágenes.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const RUTA_FUENTE = path.join(RAIZ, 'apps-script', 'Milanuncios.gs');
const FUENTE = fs.existsSync(RUTA_FUENTE) ? fs.readFileSync(RUTA_FUENTE, 'utf8') : '';
const OMITIR = FUENTE ? false : 'Sin apps-script/Milanuncios.gs en este entorno';

function ad(id, title, description, extra = {}) {
  return Object.assign({
    id: String(id),
    title,
    description,
    url: '/adopciones/' + String(id) + '.htm',
    categories: [
      { id: 612, name: 'Mascotas y agricultura', slug: 'mascotas' },
      { id: 2318, name: 'Adopciones', slug: 'adopciones' }
    ],
    price: { cash: { label: '0 €', value: 0 } },
    location: { city: { id: 36, name: 'Irún' }, province: { id: 20, name: 'Gipuzkoa' } },
    publicationDate: '2026-12-15T19:53:10Z',
    updateDate: '2026-12-15T19:53:10Z'
  }, extra);
}

function apiResp(ads, extra = {}) {
  const photos = ads.map(a => ({
    adId: String(a.id),
    imageUrls: [
      'images.milanuncios.com/api/v1/ma-ad-media-pro/images/' + a.id + '-1',
      'images.milanuncios.com/api/v1/ma-ad-media-pro/images/' + a.id + '-2'
    ]
  }));
  const total = extra.total !== undefined ? extra.total : ads.length;
  const pagination = Object.assign({
    page: extra.page || 1,
    resultsPerPage: 30,
    totalHits: { relation: 'eq', value: total }
  }, extra.pagination || {});
  return JSON.stringify(Object.assign({ ads, photos, pagination }, extra.top || {}));
}

function montar(respuestas, opts = {}) {
  const props = {};
  const fetchLog = [];
  let idx = 0;
  const ctx = {
    CONFIG: { sheets: { animales: {} }, MAX_UPLOAD_BYTES: 5 * 1024 * 1024 },
    readSheet: opts.sinReadSheet ? undefined : () => (opts.gestor || []),
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (k in props ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); },
        deleteProperty: k => { delete props[k]; }
      })
    },
    UrlFetchApp: {
      fetch: (url, fetchOpts) => {
        fetchLog.push({ url, opts: fetchOpts });
        const r = typeof respuestas === 'function' ? respuestas(idx, url) : respuestas[idx];
        idx++;
        const code = r && r.code ? r.code : 200;
        const body = r && r.body !== undefined ? r.body : '';
        return {
          getResponseCode: () => code,
          getContentText: () => body,
          getBlob: () => ({
            getContentType: () => (r && r.contentType) || 'text/html',
            getBytes: () => (r && r.bytes) || []
          })
        };
      }
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    Session: { getScriptTimeZone: () => 'Europe/Madrid' },
    Utilities: {
      formatDate: (d, tz, fmt) => new Date(d).toISOString().slice(0, fmt.indexOf('HH') > -1 ? 19 : 10).replace('T', ' '),
      base64Encode: bytes => Buffer.from(Array.from(bytes, b => b & 0xff)).toString('base64')
    },
    console
  };
  vm.createContext(ctx);
  vm.runInContext(FUENTE, ctx, { filename: 'Milanuncios.gs' });
  return { ctx, props, fetchLog };
}

describe('Milanuncios · revisión de la tienda', () => {
  it('lee la API v3, normaliza anuncios y descarta servicios', { skip: OMITIR }, () => {
    const { ctx } = montar([{ code: 200, body: apiResp([
      ad('614950766', 'Perra Joven mezcla de malinois en adopci', 'Zoe preciosa perra de un año mezcla de pastor belga malinois en adopcion. Es muy buena.'),
      ad('630568769', 'Elegancia preciosa pointer en adopcion', 'En adopcion Elegancia,pointer joven. Es muy buena y cariñosa.'),
      ad('606856404', 'Cuidadora a domicilio', 'Servicio de cuidado de animales a domicilio.')
    ]) }]);
    const res = ctx._milanDescargarAnuncios_();
    assert.equal(res.anuncios.length, 2);
    const zoe = res.anuncios[0];
    assert.equal(zoe.id, '614950766');
    assert.equal(zoe.nombre, 'Zoe');
    assert.equal(zoe.especie, 'Perro');
    assert.equal(zoe.sexo, 'Hembra');
    assert.equal(zoe.edad, '1 año');
    assert.equal(zoe.url, 'https://www.milanuncios.com/adopciones/614950766.htm');
    assert.equal(zoe.imagen, 'https://images.milanuncios.com/api/v1/ma-ad-media-pro/images/614950766-1?rule=detail_640x480');
    assert.equal(zoe.galeria.length, 2);
    assert.equal(zoe.ciudad, 'Irún');
    assert.equal(res.anuncios[1].nombre, 'Elegancia');
    assert.equal(res.total_anuncios, 3);
  });

  it('recorre varias páginas del escaparate con offset', { skip: OMITIR }, () => {
    const { ctx, fetchLog } = montar([
      { code: 200, body: apiResp([ad('1', 'Perra en adopcion', 'Zoe preciosa perra.')], { total: 2, page: 1 }) },
      { code: 200, body: apiResp([ad('2', 'Gato en adopcion', 'Panther gato joven.')], { total: 2, page: 2 }) }
    ]);
    const res = ctx._milanDescargarAnuncios_();
    assert.equal(res.anuncios.length, 2);
    assert.equal(res.total_anuncios, 2);
    assert.equal(fetchLog.length, 2);
    assert.match(fetchLog[0].url, /\/v3\/stores\/128461\/ads\?limit=30$/);
    assert.match(fetchLog[1].url, /offset=1/);
  });

  it('detecta nuevos casos y posibles bajas, y separa fichas no activas', { skip: OMITIR }, () => {
    const { ctx } = montar([{ code: 200, body: apiResp([
      ad('614950766', 'Perra en adopcion', 'Zoe preciosa perra de un año.'),
      ad('620076879', 'Zeus y Hera perretes en adopcion', 'Zeus y Hera 5 años. Preciosos perros.')
    ]) }], {
      gestor: [
        { id: 'a1', nombre: 'Zoe', origen: 'milanuncios', origen_id: '614950766', origen_url: 'https://www.milanuncios.com/adopciones/614950766.htm', estado: 'disponible', especie: 'Perro', sexo: 'Hembra', portada_url: 'https://drive.google.com/file/d/ZOE/view' },
        { id: 'a2', nombre: 'Viejo', origen: 'milanuncios', origen_id: '111', origen_url: 'https://www.milanuncios.com/adopciones/viejo-111.htm', estado: 'disponible', especie: 'Perro' },
        { id: 'a3', nombre: 'Adoptado', origen: 'milanuncios', origen_id: '222', estado: 'adoptado', especie: 'Gato' },
        { id: 'a4', nombre: 'Otra', origen: 'propio', origen_id: '18251', estado: 'disponible' }
      ]
    });
    const res = ctx.revisarMilanuncios();
    assert.equal(res.status, 'success');
    const inf = res.data;
    assert.equal(inf.status, 'success');
    assert.equal(inf.primera_ejecucion, true);
    assert.equal(inf.total_actual, 2);
    assert.equal(inf.gestor_disponible, true);
    assert.equal(inf.gestor_total, 2);
    assert.equal(inf.gestor_total_global, 3);
    assert.deepEqual(JSON.parse(JSON.stringify(inf.nuevos_casos.map(x => x.id))), ['620076879']);
    assert.equal(inf.nuevos_casos[0].nombre, 'Zeus y Hera');
    assert.deepEqual(JSON.parse(JSON.stringify(inf.posibles_bajas.map(x => x.nombre))), ['Viejo']);
    assert.equal(inf.posibles_bajas[0].id, 'a2');
    assert.equal(inf.posibles_bajas[0].imagen, '');
    assert.equal(inf.anuncios_no_activos.length, 0);
    assert.equal(inf.coincidencias, 1);
  });

  it('marca anuncios de fichas adoptadas o de baja como no activos', { skip: OMITIR }, () => {
    const { ctx } = montar([{ code: 200, body: apiResp([
      ad('614950766', 'Perra en adopcion', 'Zoe preciosa perra.')
    ]) }], {
      gestor: [
        { id: 'a1', nombre: 'Zoe', origen: 'milanuncios', origen_id: '614950766', estado: 'adoptado', especie: 'Perro', imagen: 'https://drive.google.com/file/d/ZOE/view' }
      ]
    });
    const res = ctx.revisarMilanuncios();
    const inf = res.data;
    assert.equal(inf.nuevos_casos.length, 0);
    assert.equal(inf.posibles_bajas.length, 0);
    assert.equal(inf.anuncios_no_activos.length, 1);
    assert.equal(inf.anuncios_no_activos[0].nombre, 'Zoe');
    assert.equal(inf.anuncios_no_activos[0].estado, 'adoptado');
    assert.equal(inf.anuncios_no_activos[0].anuncio_id, '614950766');
  });

  it('empareja por nombre cuando la ficha no tiene origen_id y no la marca como nuevo caso', { skip: OMITIR }, () => {
    const { ctx } = montar([{ code: 200, body: apiResp([
      ad('573043162', 'Gato joven en adopcion', 'Panther es un gato joven muy bueno.')
    ]) }], {
      gestor: [
        { id: 'p1', nombre: 'Panther', origen: '', origen_id: '17893', estado: 'disponible', especie: 'Gato' }
      ]
    });
    const res = ctx.revisarMilanuncios();
    const inf = res.data;
    assert.equal(inf.nuevos_casos.length, 0);
    assert.equal(inf.posibles_bajas.length, 0);
    assert.equal(inf.coincidencias, 1);
    assert.equal(inf.coinciden_por_nombre, 1);
    assert.equal(inf.gestor_total, 0);
  });

  it('un error no pisa la última lista buena y queda anotado en el informe', { skip: OMITIR }, () => {
    const { ctx } = montar([
      { code: 200, body: apiResp([ad('1', 'Perra en adopcion', 'Zoe preciosa perra.')]) },
      { code: 500, body: 'error' },
      { code: 200, body: apiResp([
        ad('1', 'Perra en adopcion', 'Zoe preciosa perra.'),
        ad('2', 'Gato en adopcion', 'Panther gato joven.')
      ]) }
    ]);
    ctx.revisarMilanuncios();
    const err = ctx.revisarMilanuncios();
    assert.equal(err.status, 'success');
    assert.equal(err.data.status, 'error');
    assert.match(err.data.error, /HTTP 500/);
    assert.ok(err.data.ultimo_ok_en);
    const ok = ctx.revisarMilanuncios();
    assert.equal(ok.data.status, 'success');
    assert.equal(ok.data.total_anterior, 1);
    assert.equal(ok.data.primera_ejecucion, false);
    assert.equal(ok.data.total_actual, 2);
    assert.deepEqual(JSON.parse(JSON.stringify(ok.data.altas.map(x => x.id))), ['2']);
    assert.equal(ok.data.bajas.length, 0);
  });

  it('no interpreta como válido una respuesta sin anuncios', { skip: OMITIR }, () => {
    const { ctx } = montar([
      { code: 200, body: apiResp([ad('1', 'Perra en adopcion', 'Zoe preciosa perra.')]) },
      { code: 200, body: apiResp([]) }
    ]);
    ctx.revisarMilanuncios();
    const res = ctx.revisarMilanuncios();
    assert.equal(res.data.status, 'error');
    assert.match(res.data.error, /No se han detectado anuncios/);
  });

  it('si no puede leer el gestor mantiene el informe de Milanuncios sin romper', { skip: OMITIR }, () => {
    const { ctx } = montar([{ code: 200, body: apiResp([ad('1', 'Perra en adopcion', 'Zoe preciosa perra.')]) }], { sinReadSheet: true });
    const res = ctx.revisarMilanuncios();
    assert.equal(res.data.status, 'success');
    assert.equal(res.data.gestor_disponible, false);
    assert.equal(res.data.gestor_total, 0);
    assert.deepEqual(JSON.parse(JSON.stringify(res.data.nuevos_casos)), []);
    assert.deepEqual(JSON.parse(JSON.stringify(res.data.posibles_bajas)), []);
  });

  it('descarga imágenes solo del dominio de Milanuncios con la regla de tamaño', { skip: OMITIR }, () => {
    const bytes = [0xff, 0xd8, 0xff, 0xe0, 1, 2, 3];
    const { ctx, fetchLog } = montar([
      { code: 200, contentType: 'image/jpeg', bytes },
      { code: 200, contentType: 'image/jpeg', bytes },
      { code: 200, contentType: 'text/html', bytes: [60, 104, 116, 109, 108, 62] }
    ]);
    const ok = ctx.milanunciosImagen({ url: 'https://images.milanuncios.com/api/v1/ma-ad-media-pro/images/abc-123' });
    assert.equal(ok.status, 'success');
    assert.equal(ok.data.mime, 'image/jpeg');
    assert.match(ok.data.nombre, /^milanuncios_abc-123\.jpg$/);
    assert.equal(Buffer.from(ok.data.base64, 'base64')[0], 0xff);
    assert.equal(fetchLog[0].url, 'https://images.milanuncios.com/api/v1/ma-ad-media-pro/images/abc-123?rule=detail_640x480');

    const conRegla = ctx.milanunciosImagen({ url: 'https://images.milanuncios.com/api/v1/x?rule=hw396' });
    assert.equal(conRegla.status, 'success');
    assert.equal(fetchLog[1].url, 'https://images.milanuncios.com/api/v1/x?rule=hw396');

    const otro = ctx.milanunciosImagen({ url: 'https://evil.example/a.jpg' });
    assert.equal(otro.status, 'error');
    assert.match(otro.error, /Milanuncios/i);
    assert.equal(fetchLog.length, 2);

    const noImagen = ctx.milanunciosImagen({ url: 'https://images.milanuncios.com/api/v1/no-es-imagen' });
    assert.equal(noImagen.status, 'error');
    assert.match(noImagen.error, /no es una imagen válida/i);
  });
});
