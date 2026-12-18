/**
 * Revisión de adopciones del Ayuntamiento de Irun (apps-script/AdopcionesIrun.gs).
 * Carga el `.gs` real con un `UrlFetchApp` y `PropertiesService` simulados:
 * comprueba el parseo de las tarjetas, la primera línea base, las altas/bajas
 * por referencia y que un error no pise la última lista buena.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
// El backend .gs no se versiona: en CI no existe y el test se omite.
const RUTA_FUENTE = path.join(RAIZ, 'apps-script', 'AdopcionesIrun.gs');
const FUENTE = fs.existsSync(RUTA_FUENTE) ? fs.readFileSync(RUTA_FUENTE, 'utf8') : '';
const OMITIR = FUENTE ? false : 'Sin apps-script/AdopcionesIrun.gs en este entorno';

function tarjeta(ref, nombre, tipo, sexo, raza, imagen) {
  return `<div class="col-12 col-md-6 col-xl-4 mb-4">
    <div class="border p-3 p-md-4 h-100 bg-white rounded d-flex flex-column">
      <div class="mb-3"><img src="${imagen || 'http://www.irun.org/images/adopcionperros/imagenes/' + ref + '.jpg'}" alt="Referencia ${ref}" /></div>
      <div><table class="table">
        <thead><tr><th scope="col" class="border-top-0 text-danger">Referencia</th><th scope="col" class="border-top-0 text-danger">${ref}</th></tr></thead>
        <tbody>
          <tr><th scope="row">Nombre</th><td>${nombre}</td></tr>
          <tr><th scope="row">Tipo</th><td>${tipo}</td></tr>
          <tr><th scope="row">Sexo</th><td>${sexo}</td></tr>
          <tr><th scope="row">Raza</th><td>${raza}</td></tr>
        </tbody>
      </table></div>
    </div>
  </div>`;
}

function htmlCon(animales) {
  return `<html><body><div class="editor">${animales.map(a => tarjeta(a.ref, a.nombre, a.tipo, a.sexo, a.raza, a.imagen)).join('\n')}</div></body></html>`;
}

function montar(respuestas, opts = {}) {
  const props = {};
  const fetchLog = [];
  let idx = 0;
  const ctx = {
    CONFIG: { sheets: { animales: {} } },
    readSheet: opts.sinReadSheet ? undefined : () => (opts.gestor || []),
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (k in props ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); },
        deleteProperty: k => { delete props[k]; }
      })
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        fetchLog.push({ url, opts });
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
  vm.runInContext(FUENTE, ctx, { filename: 'AdopcionesIrun.gs' });
  return { ctx, props, fetchLog };
}

describe('Irun · revisión de adopciones', () => {
  it('parsea las tarjetas del listado municipal y normaliza la imagen a https', { skip: OMITIR }, () => {
    const { ctx } = montar([]);
    const html = htmlCon([
      { ref: '18658', nombre: 'Aitanita', tipo: 'GATO', sexo: 'HEMBRA', raza: 'EUROPEO' },
      { ref: '18479', nombre: 'Alaï', tipo: 'GATO', sexo: 'MACHO', raza: 'EUROPEO' }
    ]);
    const items = ctx.irunAdopcionesParsear_(html);
    assert.equal(items.length, 2);
    assert.deepEqual(JSON.parse(JSON.stringify(items[0])), {
      referencia: '18658', nombre: 'Aitanita', tipo: 'GATO', sexo: 'HEMBRA', raza: 'EUROPEO',
      imagen: 'https://www.irun.org/images/adopcionperros/imagenes/18658.jpg'
    });
    assert.equal(items[1].nombre, 'Alaï');
  });

  it('la primera revisión guarda la línea base sin altas ni bajas', { skip: OMITIR }, () => {
    const { ctx, props } = montar([{ code: 200, body: htmlCon([
      { ref: '1', nombre: 'Uno', tipo: 'PERRO', sexo: 'MACHO', raza: 'MESTIZO' },
      { ref: '2', nombre: 'Dos', tipo: 'GATO', sexo: 'HEMBRA', raza: 'COMÚN' }
    ]) }]);
    const res = ctx.revisarAdopcionesIrun();
    assert.equal(res.status, 'success');
    assert.equal(res.data.status, 'success');
    assert.equal(res.data.primera_ejecucion, true);
    assert.equal(res.data.total_actual, 2);
    assert.equal(res.data.altas.length, 0);
    assert.equal(res.data.bajas.length, 0);
    assert.ok(props['IRUN_ADOPCIONES_SNAPSHOT_N']);
    assert.ok(props['IRUN_ADOPCIONES_INFORME_N']);
  });

  it('detecta altas y bajas por referencia frente a la revisión anterior', { skip: OMITIR }, () => {
    const { ctx } = montar([
      { code: 200, body: htmlCon([
        { ref: '1', nombre: 'Uno', tipo: 'PERRO', sexo: 'MACHO', raza: 'MESTIZO' },
        { ref: '2', nombre: 'Dos', tipo: 'GATO', sexo: 'HEMBRA', raza: 'COMÚN' }
      ]) },
      { code: 200, body: htmlCon([
        { ref: '2', nombre: 'Dos', tipo: 'GATO', sexo: 'HEMBRA', raza: 'COMÚN' },
        { ref: '3', nombre: 'Tres', tipo: 'PERRO', sexo: 'HEMBRA', raza: 'LABRADOR' }
      ]) }
    ]);
    ctx.revisarAdopcionesIrun();
    const res = ctx.revisarAdopcionesIrun();
    assert.equal(res.data.primera_ejecucion, false);
    assert.equal(res.data.total_anterior, 2);
    assert.equal(res.data.total_actual, 2);
    assert.deepEqual(JSON.parse(JSON.stringify(res.data.altas.map(x => x.referencia))), ['3']);
    assert.equal(res.data.altas[0].nombre, 'Tres');
    assert.deepEqual(JSON.parse(JSON.stringify(res.data.bajas.map(x => x.referencia))), ['1']);
    assert.equal(res.data.bajas[0].nombre, 'Uno');
  });

  it('un error no pisa la última lista buena y lo deja en el informe', { skip: OMITIR }, () => {
    const { ctx } = montar([
      { code: 200, body: htmlCon([{ ref: '1', nombre: 'Uno', tipo: 'PERRO', sexo: 'MACHO', raza: 'MESTIZO' }]) },
      { code: 500, body: 'error' },
      { code: 200, body: htmlCon([
        { ref: '1', nombre: 'Uno', tipo: 'PERRO', sexo: 'MACHO', raza: 'MESTIZO' },
        { ref: '9', nombre: 'Nueve', tipo: 'GATO', sexo: 'HEMBRA', raza: 'COMÚN' }
      ]) }
    ]);
    ctx.revisarAdopcionesIrun();
    const err = ctx.revisarAdopcionesIrun();
    assert.equal(err.status, 'success');
    assert.equal(err.data.status, 'error');
    assert.match(err.data.error, /HTTP 500/);
    assert.ok(err.data.ultimo_ok_en);
    const ok = ctx.revisarAdopcionesIrun();
    assert.equal(ok.data.status, 'success');
    assert.equal(ok.data.total_anterior, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(ok.data.altas.map(x => x.referencia))), ['9']);
    assert.equal(ok.data.bajas.length, 0);
  });

  it('no interpreta como válido un HTML sin tarjetas', { skip: OMITIR }, () => {
    const { ctx, props } = montar([{ code: 200, body: '<html><body>Mantenimiento</body></html>' }]);
    ctx.revisarAdopcionesIrun();
    const res = ctx.revisarAdopcionesIrun();
    assert.equal(res.data.status, 'error');
    assert.match(res.data.error, /No se han detectado fichas/);
  });

  it('cruza la web con los disponibles del Ayuntamiento del gestor', { skip: OMITIR }, () => {
    const gestor = [
      { id: 'a1', nombre: 'FLEQUI', referencia: '18235/18138', especie: 'Perro', estado: 'disponible', contrato_ayuntamiento: true },
      { id: 'a2', nombre: 'MIMI', referencia: '18236/18205', especie: 'Perro', estado: 'disponible', contrato_ayuntamiento: 'TRUE' },
      { id: 'a3', nombre: 'YUKI', referencia: '18473', especie: 'Gato', estado: 'disponible', contrato_ayuntamiento: true },
      { id: 'a4', nombre: 'ESPERANZA', referencia: '', especie: 'Gato', estado: 'disponible', contrato_ayuntamiento: true },
      { id: 'a5', nombre: 'MIMI', referencia: '18448', especie: 'Gato', estado: 'disponible', contrato_ayuntamiento: true },
      { nombre: 'ADOPTADO', referencia: '99999', especie: 'Perro', estado: 'adoptado', contrato_ayuntamiento: true },
      { nombre: 'NO AYTO', referencia: '88888', especie: 'Perro', estado: 'disponible', contrato_ayuntamiento: false }
    ];
    const web = [
      { ref: '18138', nombre: 'FLEQUI', tipo: 'PERRO', sexo: 'MACHO', raza: 'MESTIZO' },
      { ref: '18448', nombre: 'Mimi', tipo: 'GATO', sexo: 'HEMBRA', raza: 'EUROPEO' },
      { ref: '18661', nombre: 'ESPERANZA', tipo: 'GATO', sexo: 'HEMBRA', raza: 'EUROPEO' },
      { ref: '18575', nombre: 'Ali', tipo: 'GATO', sexo: 'HEMBRA', raza: 'EUROPEO' }
    ];
    const { ctx } = montar([{ code: 200, body: htmlCon(web) }], { gestor });
    const res = ctx.revisarAdopcionesIrun();
    assert.equal(res.data.status, 'success');
    assert.equal(res.data.gestor_disponible, true);
    assert.equal(res.data.gestor_total, 5);
    assert.deepEqual(JSON.parse(JSON.stringify(res.data.gestor_sin_web.map(x => x.nombre))), ['MIMI', 'YUKI']);
    assert.equal(res.data.gestor_sin_web[0].referencia, '18236/18205');
    assert.equal(res.data.gestor_sin_web[0].id, 'a2');
    assert.equal(res.data.gestor_sin_web[1].id, 'a3');
    assert.deepEqual(JSON.parse(JSON.stringify(res.data.web_sin_gestor.map(x => x.referencia))), ['18575']);
    assert.equal(res.data.web_sin_gestor[0].nombre, 'Ali');
    const avisos = JSON.parse(JSON.stringify(res.data.avisos_referencia));
    assert.equal(avisos.length, 3);
    assert.ok(avisos.some(a => a.nombre === 'ESPERANZA' && a.id === 'a4' && /no tiene referencia/i.test(a.aviso) && a.web_referencia === '18661'));
    assert.ok(avisos.some(a => a.nombre === 'FLEQUI' && a.id === 'a1'));
    assert.equal(res.data.coinciden_por_nombre, 1);
  });

  it('cruza referencias combinadas y alias de nombre, y adjunta imágenes del gestor y de la web', { skip: OMITIR }, () => {
    const gestor = [
      { nombre: 'MIMI', referencia: '18236/18205', especie: 'Perro', estado: 'disponible', contrato_ayuntamiento: true, foto_url: 'https://drive.google.com/file/d/MIMI/view' },
      { nombre: 'FLEQUI', referencia: '18239 / 18169', especie: 'Perro', estado: 'disponible', contrato_ayuntamiento: true, portada_url: 'https://drive.google.com/file/d/FLEQUI/view' },
      { nombre: 'NIKITO', referencia: '', especie: 'Perro', estado: 'disponible', contrato_ayuntamiento: true, foto_url: 'https://drive.google.com/file/d/NIKITO/view' }
    ];
    const web = [
      { ref: '18205', nombre: 'Mimi/Luma', tipo: 'PERRO', sexo: 'HEMBRA', raza: 'MESTIZO' },
      { ref: '18169', nombre: 'Bully', tipo: 'PERRO', sexo: 'MACHO', raza: 'MESTIZO' },
      { ref: '18600', nombre: 'NIKITO (2 años aprox.)', tipo: 'PERRO', sexo: 'MACHO', raza: 'MESTIZO' }
    ];
    const { ctx } = montar([{ code: 200, body: htmlCon(web) }], { gestor });
    const res = ctx.revisarAdopcionesIrun();
    assert.equal(res.data.status, 'success');
    assert.equal(res.data.gestor_sin_web.length, 0);
    assert.equal(res.data.web_sin_gestor.length, 0);
    const avisos = JSON.parse(JSON.stringify(res.data.avisos_referencia));
    const mimi = avisos.find(a => a.nombre === 'MIMI');
    assert.ok(mimi, 'MIMI debe aparecer en avisos por llevar varias referencias');
    assert.match(mimi.aviso, /constan varias referencias \(18236 y 18205\)/);
    assert.match(mimi.aviso, /coincide con la web municipal por la referencia 18205/);
    assert.equal(mimi.motivo, 'varias_referencias');
    assert.equal(mimi.coincide_por, 'referencia');
    assert.deepEqual(mimi.referencias_gestor, ['18236', '18205']);
    assert.equal(mimi.imagen_gestor, 'https://drive.google.com/file/d/MIMI/view');
    assert.equal(mimi.imagen_web, 'https://www.irun.org/images/adopcionperros/imagenes/18205.jpg');
    const nikito = avisos.find(a => a.nombre === 'NIKITO');
    assert.ok(nikito, 'NIKITO debe coincidir por nombre aunque la web añada aclaraciones');
    assert.match(nikito.aviso, /no tiene referencia y coincide con la web municipal por nombre \(Ref\. 18600\)/);
    assert.equal(nikito.motivo, 'sin_referencia');
    assert.equal(nikito.coincide_por, 'nombre');
    assert.equal(nikito.imagen_gestor, 'https://drive.google.com/file/d/NIKITO/view');
    assert.equal(nikito.imagen_web, 'https://www.irun.org/images/adopcionperros/imagenes/18600.jpg');
  });

  it('cruza también animales del Ayuntamiento en otro estado para no marcarlos como sin ficha', { skip: OMITIR }, () => {
    const gestor = [
      { id: 'max', nombre: 'MAX', referencia: '17961', especie: 'Perro', estado: 'en_adopcion', contrato_ayuntamiento: true },
      { id: 'sasha', nombre: 'SASHA', referencia: '18000', especie: 'Gato', estado: 'disponible', contrato_ayuntamiento: true },
      { id: 'old', nombre: 'ADOPTADO', referencia: '99999', especie: 'Perro', estado: 'adoptado', contrato_ayuntamiento: true }
    ];
    const web = [
      { ref: '17961', nombre: 'MAX', tipo: 'PERRO', sexo: 'MACHO', raza: 'PASTOR BELGA' },
      { ref: '18000', nombre: 'SASHA', tipo: 'GATO', sexo: 'HEMBRA', raza: 'EUROPEO' },
      { ref: '18575', nombre: 'Ali', tipo: 'GATO', sexo: 'HEMBRA', raza: 'EUROPEO' }
    ];
    const { ctx } = montar([{ code: 200, body: htmlCon(web) }], { gestor });
    const items = ctx._irunAdopcionesLeerGestor_();
    assert.equal(items.length, 3);
    assert.equal(items.find(x => x.id === 'max').disponible, false);
    assert.equal(items.find(x => x.id === 'max').estado, 'en_adopcion');
    const res = ctx.revisarAdopcionesIrun();
    assert.equal(res.data.status, 'success');
    assert.equal(res.data.gestor_total, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(res.data.web_sin_gestor.map(x => x.referencia))), ['18575']);
    assert.deepEqual(JSON.parse(JSON.stringify(res.data.gestor_sin_web)), []);
    assert.deepEqual(JSON.parse(JSON.stringify(res.data.avisos_referencia)), []);
  });

  it('la lectura del gestor incluye el id de cada animal', { skip: OMITIR }, () => {
    const { ctx } = montar([], { gestor: [{ id: 'id-1', nombre: 'A', contrato_ayuntamiento: true, estado: 'disponible' }] });
    const items = ctx._irunAdopcionesLeerGestor_();
    assert.equal(items.length, 1);
    assert.equal(items[0].id, 'id-1');
  });

  it('descarga una imagen de irun.org en base64 y rechaza otros dominios o respuestas no válidas', { skip: OMITIR }, () => {
    const bytes = [0xff, 0xd8, 0xff, 0xe0, 1, 2, 3];
    const { ctx, fetchLog } = montar([
      { code: 200, contentType: 'image/jpeg', bytes },
      { code: 200, contentType: 'application/octet-stream', bytes },
      { code: 404, contentType: 'text/html', bytes: [] },
      { code: 200, contentType: 'text/html', bytes: [60, 104, 116, 109, 108, 62] }
    ]);
    const ok = ctx.irunAdopcionesImagen({ url: 'http://www.irun.org/images/adopcionperros/imagenes/18658.jpg' });
    assert.equal(ok.status, 'success');
    assert.equal(ok.data.mime, 'image/jpeg');
    assert.equal(ok.data.nombre, 'irun_18658.jpg');
    assert.equal(Buffer.from(ok.data.base64, 'base64')[0], 0xff);
    assert.equal(fetchLog[0].url, 'https://www.irun.org/images/adopcionperros/imagenes/18658.jpg');

    const porExt = ctx.irunAdopcionesImagen({ url: 'https://irun.org/images/adopcionperros/imagenes/18659.png' });
    assert.equal(porExt.status, 'success');
    assert.equal(porExt.data.mime, 'image/png');
    assert.equal(porExt.data.nombre, 'irun_18659.png');

    const otro = ctx.irunAdopcionesImagen({ url: 'https://evil.example/a.jpg' });
    assert.equal(otro.status, 'error');
    assert.match(otro.error, /Ayuntamiento de Irun/i);
    assert.equal(fetchLog.length, 2);

    const noEncontrada = ctx.irunAdopcionesImagen({ url: 'https://www.irun.org/no-existe.jpg' });
    assert.equal(noEncontrada.status, 'error');
    assert.match(noEncontrada.error, /HTTP 404/);

    const noImagen = ctx.irunAdopcionesImagen({ url: 'https://www.irun.org/adopciones' });
    assert.equal(noImagen.status, 'error');
    assert.match(noImagen.error, /no es una imagen/i);
  });

  it('lee la imagen del gestor desde foto_drive_id, foto, foto_url o portada_url', { skip: OMITIR }, () => {
    const gestor = [
      { nombre: 'A', contrato_ayuntamiento: true, estado: 'disponible', foto_drive_id: 'FILEID12345678901234567890' },
      { nombre: 'B', contrato_ayuntamiento: true, estado: 'disponible', foto: 'https://x/b.jpg' },
      { nombre: 'C', contrato_ayuntamiento: true, estado: 'disponible', foto_url: 'https://x/c.jpg' },
      { nombre: 'D', contrato_ayuntamiento: true, estado: 'disponible', portada_url: 'https://x/d.jpg' }
    ];
    const { ctx } = montar([], { gestor });
    const items = ctx._irunAdopcionesLeerGestor_();
    assert.deepEqual(JSON.parse(JSON.stringify(items.map(i => i.imagen))), [
      'FILEID12345678901234567890', 'https://x/b.jpg', 'https://x/c.jpg', 'https://x/d.jpg'
    ]);
  });

  it('si no puede leer el gestor mantiene el informe de la web sin romper', { skip: OMITIR }, () => {
    const { ctx } = montar([{ code: 200, body: htmlCon([
      { ref: '1', nombre: 'Uno', tipo: 'PERRO', sexo: 'MACHO', raza: 'MESTIZO' }
    ]) }], { sinReadSheet: true });
    const res = ctx.revisarAdopcionesIrun();
    assert.equal(res.data.status, 'success');
    assert.equal(res.data.gestor_disponible, false);
    assert.equal(res.data.gestor_total, 0);
    assert.deepEqual(JSON.parse(JSON.stringify(res.data.gestor_sin_web)), []);
    assert.deepEqual(JSON.parse(JSON.stringify(res.data.web_sin_gestor)), []);
  });
});
