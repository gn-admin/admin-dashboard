/**
 * Subida resumible directa a Google Drive.
 *
 * Frontend (`src/js/subidas.js`): sesión, trozos con 308, último trozo sin CORS,
 * reanudación con consulta de rango, cancelación y límites centralizados.
 * Backend (`apps-script/SubidasDrive.gs`): límites, flag, permisos de destino,
 * sesiones caducadas/ajenas y limpieza solo-admin, con Drive simulado.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const SUBIDAS_JS = fs.readFileSync(path.join(RAIZ, 'src/js/subidas.js'), 'utf8');
const SUBIDAS_GS_PATH = path.join(RAIZ, 'apps-script/SubidasDrive.gs');
const PUSH_GS_PATH = path.join(RAIZ, 'apps-script/Push.gs');
const MB = 1024 * 1024;

function cargarFrontend(env) {
  const ctx = Object.assign({ console, setTimeout, clearTimeout, TextDecoder }, env || {});
  vm.createContext(ctx);
  vm.runInContext(SUBIDAS_JS + '\n;globalThis.__SubidasDrive = SubidasDrive;', ctx);
  return ctx.__SubidasDrive;
}

function archivoMock(bytes, name, type) {
  const buf = Buffer.alloc(bytes, 0x41);
  return {
    name: name || 'archivo.pdf',
    type: type || 'application/pdf',
    size: bytes,
    slice(start, end) { return buf.subarray(start, end); }
  };
}

function resp(status, headers) {
  return {
    status,
    headers: {
      get(name) {
        const k = String(name || '').toLowerCase();
        if (k === 'range') return (headers && headers.range) || '';
        return '';
      }
    },
    text: async () => ''
  };
}

function apiMock(opts) {
  opts = opts || {};
  const calls = { sesion: [], fin: [], cancel: [] };
  return {
    calls,
    crearSesionSubida: async (body) => {
      calls.sesion.push(body);
      if (opts.sesionError) throw opts.sesionError;
      return {
        status: 'success',
        data: {
          uploadId: opts.uploadId || 'up_12345678',
          sessionUrl: 'https://drive.example/session/1',
          total: body.size,
          chunkBytes: opts.chunkBytes || 256 * 1024
        }
      };
    },
    finalizarSubida: async (body) => {
      calls.fin.push(body);
      if (opts.fin) return opts.fin(body, calls.fin.length);
      return { status: 'success', data: { fileId: 'FILE_X', nombre: 'x.pdf', url: 'https://drive.example/FILE_X' } };
    },
    cancelarSubida: async (id) => {
      calls.cancel.push(id);
      if (opts.cancelError) throw opts.cancelError;
      return { status: 'success', data: { cancelado: true, uploadId: id } };
    }
  };
}

function conEntornoFrontend(opts, fn) {
  const api = apiMock(opts && opts.api);
  const config = Object.assign({ subidaDirectaDrive: true, limitesSubida: {} }, (opts && opts.config) || {});
  const fetchImpl = (opts && opts.fetch) || (async () => { throw new TypeError('Failed to fetch'); });
  try {
    const sd = cargarFrontend({ CONFIG: config, API: api, fetch: fetchImpl });
    return Promise.resolve(fn(api, sd));
  } catch (err) {
    return Promise.reject(err);
  }
}

describe('subida directa: frontend', () => {
  it('sube en un trozo y confirma con upload-finalizar si el último PUT falla por CORS', () => {
    return conEntornoFrontend({
      fetch: async () => { throw new TypeError('Failed to fetch'); }
    }, async (api, sd) => {
      const res = await sd.subir(archivoMock(1024, 'cartilla.pdf', 'application/pdf'), {
        destino: 'documento', tipo: 'documento', animal_id: 'A1', nombre: 'cartilla.pdf'
      });
      assert.equal(res.data.fileId, 'FILE_X');
      assert.equal(api.calls.sesion.length, 1);
      assert.equal(api.calls.sesion[0].destino, 'documento');
      assert.equal(api.calls.sesion[0].size, 1024);
      assert.equal(api.calls.fin.length, 1);
      assert.equal(api.calls.fin[0].uploadId, 'up_12345678');
      assert.equal(api.calls.cancel.length, 0);
    });
  });

  it('envía por trozos, sigue el 308 y confirma el último trozo sin CORS', () => {
    const headers = [];
    const fetch = async (url, o) => {
      headers.push(o.headers['Content-Range']);
      if (headers.length === 1) return resp(308, { range: 'bytes=0-524287' });
      throw new TypeError('Failed to fetch');
    };
    return conEntornoFrontend({ api: { chunkBytes: 512 * 1024 }, fetch }, async (api, sd) => {
      const vistas = [];
      const res = await sd.subir(archivoMock(600 * 1024, 'contrato.pdf', 'application/pdf'), {
        destino: 'contrato-pdf', nombre: 'contrato.pdf'
      }, { onProgreso: (p) => vistas.push(p.porcentaje) });
      assert.equal(res.data.fileId, 'FILE_X');
      assert.deepEqual(headers, [
        'bytes 0-524287/614400',
        'bytes 524288-614399/614400'
      ]);
      assert.equal(api.calls.fin.length, 1);
      assert.equal(vistas[vistas.length - 1], 100);
    });
  });

  it('reanuda consultando el rango aceptado tras un corte de red', () => {
    const llamadas = [];
    const fetch = async (url, o) => {
      const cr = o.headers['Content-Range'];
      llamadas.push({ cr, tieneBody: !!o.body });
      if (llamadas.length === 1) throw new TypeError('Failed to fetch');
      if (llamadas.length === 2) return resp(308, { range: 'bytes=0-524287' });
      throw new TypeError('Failed to fetch');
    };
    return conEntornoFrontend({ api: { chunkBytes: 512 * 1024 }, fetch }, async (api, sd) => {
      const res = await sd.subir(archivoMock(1024 * 1024, 'doc.pdf', 'application/pdf'), {
        destino: 'documento', tipo: 'documento', animal_id: 'A1'
      });
      assert.equal(res.data.fileId, 'FILE_X');
      assert.equal(llamadas.length, 3);
      assert.equal(llamadas[0].cr, 'bytes 0-524287/1048576');
      assert.equal(llamadas[1].cr, 'bytes */1048576');
      assert.equal(llamadas[1].tieneBody, false);
      assert.equal(llamadas[2].cr, 'bytes 524288-1048575/1048576');
      assert.equal(api.calls.fin.length, 1);
    });
  });

  it('espera si upload-finalizar responde procesando y termina cuando llega el resultado', () => {
    let llamadas = 0;
    return conEntornoFrontend({
      api: {
        fin: () => {
          llamadas++;
          if (llamadas < 3) return { status: 'success', data: { procesando: true } };
          return { status: 'success', data: { fileId: 'FILE_X', nombre: 'x.pdf', url: 'u' } };
        }
      }
    }, async (api, sd) => {
      const res = await sd.subir(archivoMock(1024, 'x.pdf', 'application/pdf'), {
        destino: 'voluntario-doc', id: 'V1', tipo: 'curso', nombre: 'x.pdf'
      }, { esperaProcesandoMs: 5 });
      assert.equal(res.data.fileId, 'FILE_X');
      assert.equal(api.calls.fin.length, 3);
      assert.equal(api.calls.cancel.length, 0);
    });
  });

  it('no cancela la sesión si upload-finalizar agota el plazo', () => {
    const red = new Error('sin respuesta');
    red.code = 'TIMEOUT_RED';
    return conEntornoFrontend({
      api: { fin: () => { throw red; } }
    }, async (api, sd) => {
      await assert.rejects(
        () => sd.subir(archivoMock(1024, 'x.pdf', 'application/pdf'), {
          destino: 'voluntario-doc', id: 'V1', tipo: 'curso', nombre: 'x.pdf'
        }, { plazoFinalizarMs: 30, esperaProcesandoMs: 5 }),
        (err) => err && err.code === 'FINALIZAR_TIMEOUT'
      );
      assert.ok(api.calls.fin.length >= 1);
      assert.equal(api.calls.cancel.length, 0);
    });
  });

  it('cancela la sesión en el backend si se aborta antes de subir', () => {
    const ctrl = new AbortController();
    ctrl.abort();
    return conEntornoFrontend({}, async (api, sd) => {
      await assert.rejects(
        () => sd.subir(archivoMock(1024, 'x.pdf', 'application/pdf'), { destino: 'documento' }, { signal: ctrl.signal }),
        (err) => err && err.code === 'CANCELADO'
      );
      assert.deepEqual(api.calls.cancel, ['up_12345678']);
    });
  });

  it('rechaza el archivo que supera el límite configurado antes de crear la sesión', () => {
    return conEntornoFrontend({
      config: { limitesSubida: { documentoImagenBytes: 1000, webImagenBytes: 2000, contratoPdfBytes: 3000 } }
    }, async (api, sd) => {
      assert.equal(sd.limitePara('documento', 'application/pdf'), 100 * MB);
      assert.equal(sd.limitePara('documento', 'image/png'), 1000);
      assert.equal(sd.limitePara('web-documento', 'image/png'), 2000);
      assert.equal(sd.limitePara('web-documento', 'video/mp4', 'galeria'), 2000);
      assert.equal(sd.limitePara('web-documento', 'video/mp4', 'video'), 15 * MB);
      assert.equal(sd.limitePara('contrato-pdf', 'application/pdf'), 3000);
      assert.equal(sd.limitePara('voluntario-doc', 'image/jpeg'), 15 * MB);
      await assert.rejects(
        () => sd.subir(archivoMock(1001, 'foto.png', 'image/png'), { destino: 'documento', mime_type: 'image/png' }),
        (err) => err && err.code === 'TAMANO_EXCEDIDO'
      );
      assert.equal(api.calls.sesion.length, 0);
    });
  });

  it('respeta la flag local y solo permite fallback con SUBIDA_DESACTIVADA/NO_DISPONIBLE', () => {
    return conEntornoFrontend({ config: { subidaDirectaDrive: false } }, async (api, sd) => {
      assert.equal(sd.disponible(), false);
      assert.equal(sd.esFallback({ code: 'SUBIDA_DESACTIVADA' }), true);
      assert.equal(sd.esFallback({ code: 'SUBIDA_NO_DISPONIBLE' }), true);
      assert.equal(sd.esFallback({ code: 'CANCELADO' }), false);
      assert.equal(sd.esFallback({ code: 500 }), false);
    });
  });

  it('mimeDeArchivo reconoce AVIF por extensión', () => {
    const sd = cargarFrontend({ CONFIG: {} });
    assert.equal(sd.mimeDeArchivo({ name: 'foto.avif', type: '' }), 'image/avif');
    assert.equal(sd.mimeDeArchivo({ name: 'foto.bin', type: 'image/avif' }), 'image/avif');
  });

  it('formatea velocidad, ETA y texto de progreso', () => {
    const sd = cargarFrontend({ CONFIG: {} });
    assert.equal(sd.formatoVelocidad(0), '');
    assert.equal(sd.formatoVelocidad(850 * 1024), '850 KB/s');
    assert.equal(sd.formatoVelocidad(1.2 * MB), '1,2 MB/s');
    assert.equal(sd.formatoEta(35), '35 s');
    assert.equal(sd.formatoEta(130), '2 min 10 s');
    assert.equal(sd.formatoEta(3900), '1 h 5 min');
    assert.equal(sd.formatoEta(-1), '');
    assert.equal(sd.formatoEta(0), '');
    assert.equal(sd.formatoEta(null), '');
    assert.equal(sd.formatoEta(undefined), '');
    assert.equal(sd.textoProgreso({ velocidad: 850 * 1024, etaSegundos: 35, estado: 'subiendo' }), '850 KB/s · faltan 35 s');
    assert.equal(sd.textoProgreso({ velocidad: 850 * 1024, etaSegundos: 35, estado: 'pausado' }), '850 KB/s · en pausa');
  });

  it('la clave de sesión reconoce el mismo archivo por destino, mime y huella', () => {
    const sd = cargarFrontend({ CONFIG: {} });
    const a = archivoMock(2048, 'cartilla.pdf', 'application/pdf');
    a.lastModified = 1700000000000;
    const b = Object.assign({}, a, { lastModified: 1700000000001 });
    const k1 = sd._claveSesion(a, { destino: 'documento', tipo: 'documento' }, 'application/pdf');
    const k2 = sd._claveSesion(a, { destino: 'documento', tipo: 'documento' }, 'application/pdf');
    const k3 = sd._claveSesion(b, { destino: 'documento', tipo: 'documento' }, 'application/pdf');
    assert.equal(k1, k2);
    assert.notEqual(k1, k3);
    assert.match(k1, /^documento\|documento\|application\/pdf\|cartilla\.pdf\|2048\|1700000000000$/);
  });

  it('reanuda una sesión guardada del mismo archivo sin crear otra sesión', () => {
    const headers = [];
    const fetch = async (url, o) => {
      const cr = o.headers['Content-Range'];
      headers.push(cr);
      if (String(cr).indexOf('bytes */') === 0) return resp(308, { range: 'bytes=0-524287' });
      throw new TypeError('Failed to fetch');
    };
    let n = 0;
    const fin = () => {
      n++;
      if (n === 1) return { status: 'success', data: { incompleto: true, subido: 512 * 1024 } };
      return { status: 'success', data: { fileId: 'FILE_RESUME', nombre: 'doc.pdf', url: 'u' } };
    };
    return conEntornoFrontend({ api: { chunkBytes: 512 * 1024, fin }, fetch }, async (apiRef, sd) => {
      const archivo = archivoMock(1024 * 1024, 'doc.pdf', 'application/pdf');
      const datos = { destino: 'documento', tipo: 'documento', animal_id: 'A1' };
      const clave = sd._claveSesion(archivo, datos, 'application/pdf');
      const guardado = { uploadId: 'up_guardada123', sessionUrl: 'https://drive.example/session/9', chunkBytes: 512 * 1024, total: archivo.size, subido: 512 * 1024 };
      const almacen = {
        leer: async (k) => (k === clave ? Object.assign({ actualizado: Date.now() }, guardado) : null),
        guardar: async () => true,
        borrar: async () => true
      };
      const res = await sd.subir(archivo, datos, { almacen });
      assert.equal(res.data.fileId, 'FILE_RESUME');
      assert.equal(apiRef.calls.sesion.length, 0);
      assert.equal(apiRef.calls.fin[0].uploadId, 'up_guardada123');
      assert.equal(headers[0], 'bytes 524288-1048575/1048576');
      assert.equal(apiRef.calls.fin.length, 2);
      assert.ok(headers.every(h => String(h).indexOf('bytes 0-') !== 0));
    });
  });

  it('calcula velocidad y ETA al confirmar un trozo intermedio', async () => {
    let n = 0;
    const fetch = async () => {
      n++;
      if (n === 1) {
        await new Promise((r) => setTimeout(r, 320));
        return resp(308, { range: 'bytes=0-524287' });
      }
      throw new TypeError('Failed to fetch');
    };
    return conEntornoFrontend({ api: { chunkBytes: 512 * 1024 }, fetch }, async (api, sd) => {
      const vistas = [];
      await sd.subir(archivoMock(1024 * 1024, 'x.pdf', 'application/pdf'), { destino: 'documento', nombre: 'x.pdf' }, {
        onProgreso: (p) => vistas.push(p)
      });
      const medio = vistas.find((p) => p.porcentaje === 50);
      assert.ok(medio, 'debe haber un progreso del 50 %');
      assert.ok(medio.velocidad > 0, 'la velocidad debe ser mayor que cero');
      assert.ok(medio.etaSegundos >= 1, 'la ETA debe calcularse tras el primer trozo');
    });
  });

  it('el panel global se repinta con el progreso y al completar', async () => {
    const panel = {
      id: 'gn-subidas-panel', className: '', hidden: true, innerHTML: '',
      setAttribute() {},
      addEventListener() {},
      querySelector() { return null; },
      classList: { contains() { return false; }, toggle() { return false; } }
    };
    let montado = false;
    const documento = {
      body: { appendChild() { montado = true; } },
      getElementById(id) { return montado && id === 'gn-subidas-panel' ? panel : null; },
      createElement() { return panel; }
    };
    let nFetch = 0;
    const fetch = async () => {
      nFetch++;
      if (nFetch === 1) return resp(308, { range: 'bytes=0-524287' });
      throw new TypeError('Failed to fetch');
    };
    const api = apiMock({ chunkBytes: 512 * 1024 });
    const sd = cargarFrontend({ CONFIG: { subidaDirectaDrive: true, limitesSubida: {} }, API: api, fetch, document: documento });
    const pintados = [];
    await sd.subir(archivoMock(600 * 1024, 'x.pdf', 'application/pdf'), { destino: 'documento', nombre: 'x.pdf' }, {
      onProgreso: (p) => { if (p.porcentaje > 0 && p.porcentaje < 100) pintados.push(panel.innerHTML); }
    });
    assert.ok(pintados.length > 0, 'debe haber un progreso intermedio');
    assert.match(pintados[0], /85 %/);
    assert.match(panel.innerHTML, /Completado/);
  });

  it('pausa sin cancelar la sesión y continúa al reanudar', async () => {
    const pausa = { pausado: true };
    const vistas = [];
    const fetch = async () => { throw new TypeError('Failed to fetch'); };
    const api = apiMock({});
    const sd = cargarFrontend({ CONFIG: { subidaDirectaDrive: true, limitesSubida: {} }, API: api, fetch });
    const promesa = sd.subir(archivoMock(1024, 'x.pdf', 'application/pdf'), { destino: 'documento', nombre: 'x.pdf' }, {
      pausa,
      onProgreso: (p) => vistas.push(p)
    });
    await new Promise(r => setTimeout(r, 40));
    assert.equal(api.calls.fin.length, 0);
    assert.ok(vistas.some(p => p.estado === 'pausado'));
    assert.ok(vistas.every(p => typeof p.velocidad === 'number' && 'etaSegundos' in p));
    pausa.pausado = false;
    const res = await promesa;
    assert.equal(res.data.fileId, 'FILE_X');
    assert.equal(api.calls.fin.length, 1);
    assert.equal(api.calls.cancel.length, 0);
    assert.ok(vistas.some(p => p.estado === 'subiendo'));
  });
});

function cargarBackend(extra) {
  extra = extra || {};
  const cache = Object.create(null);
  const ctx = {
    CONFIG: Object.assign({
      ROLES: { ADMIN: 'admin', CONSULTA: 'consulta', COORDINADOR: 'coordinador', VOLUNTARIO: 'voluntario' },
      ADMIN_EMAILS: [],
      DRIVE_DOCS_FOLDER_ID: 'CARPETA_DOCS'
    }, extra.config || {}),
    Logger: { log() {} },
    Utilities: { getUuid: () => 'uuid-prueba-1234', sleep() {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k === 'SUBIDA_DIRECTA_DRIVE' && extra.prop !== undefined ? String(extra.prop) : null)
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cache[k] !== undefined ? cache[k] : null),
        put: (k, v) => { cache[k] = String(v); },
        remove: (k) => { delete cache[k]; }
      })
    },
    _canWriteEndpoint: (ep, user, body) => (typeof extra.permiso === 'function' ? extra.permiso(ep, user, body) : true),
    _isAdmin: (user) => !!(user && user.role === 'admin')
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(SUBIDAS_GS_PATH, 'utf8'), ctx);
  ctx.__cache = cache;
  return ctx;
}

function cargarPush() {
  const props = Object.create(null);
  const triggers = [];
  const enviadas = [];
  const ctx = {
    CONFIG: { FIREBASE_PROJECT_ID: 'proyecto-prueba', GESTOR_BASE_URL: 'https://example.test', sheets: {} },
    Logger: { log() {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props[k] !== undefined ? props[k] : null),
        setProperty: (k, v) => { props[k] = String(v); },
        deleteProperty: (k) => { delete props[k]; }
      })
    },
    ScriptApp: {
      getProjectTriggers: () => triggers.slice(),
      newTrigger: (handler) => ({
        timeBased: () => ({
          after: () => ({
            create: () => { triggers.push({ getHandlerFunction: () => handler }); }
          })
        })
      })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(PUSH_GS_PATH, 'utf8'), ctx);
  ctx.enviarPushDocumentoVoluntario = (tipo, id) => { enviadas.push(tipo + '|' + id); return { enviados: 1 }; };
  ctx.__props = props;
  ctx.__triggers = triggers;
  ctx.__enviadas = enviadas;
  return ctx;
}

if (!fs.existsSync(SUBIDAS_GS_PATH)) {
  const { test } = require('node:test');
  test('backend .gs no disponible (omitido)', { skip: true }, () => {});
} else {
  describe('subida directa: backend', () => {
    it('aplica límites por defecto y permite sobrescribirlos en CONFIG', () => {
      const ctx = cargarBackend();
      assert.equal(ctx._subidaLimiteBytes_('documentoPdf'), 100 * MB);
      assert.equal(ctx._subidaLimiteBytes_('documentoImagen'), 15 * MB);
      assert.equal(ctx._subidaLimiteBytes_('webImagen'), 10 * MB);
      assert.equal(ctx._subidaLimiteBytes_('webVideo'), 15 * MB);
      assert.equal(ctx._subidaLimitePara_('documento', 'application/pdf'), 100 * MB);
      assert.equal(ctx._subidaLimitePara_('voluntario-doc', 'image/jpeg'), 15 * MB);
      assert.equal(ctx._subidaLimitePara_('web-documento', 'video/mp4'), 15 * MB);
      ctx.CONFIG.MAX_WEB_IMAGEN_BYTES = 123456;
      ctx.CONFIG.MAX_CONTRATO_PDF_BYTES = 654321;
      assert.equal(ctx._subidaLimiteBytes_('webImagen'), 123456);
      assert.equal(ctx._subidaLimitePara_('contrato-pdf', 'application/pdf'), 654321);
    });

    it('normaliza AVIF por extensión y ajusta límites y tipos de media web', () => {
      const ctx = cargarBackend();
      assert.equal(ctx._subidaNormalizarMime_('', 'foto.avif'), 'image/avif');
      assert.equal(ctx._subidaLimitePara_('web-documento', 'image/jpeg', 'portada'), 10 * MB);
      assert.equal(ctx._subidaLimitePara_('web-documento', 'video/mp4', 'video'), 15 * MB);
      assert.equal(ctx._subidaLimitePara_('web-documento', 'application/pdf', 'documento'), 100 * MB);
      assert.equal(ctx._subidaMimePermitido_('documento', 'image/avif', 'galeria-foto'), true);
      assert.equal(ctx._subidaMimePermitido_('documento', 'video/mp4', 'galeria-foto'), false);
      assert.equal(ctx._subidaMimePermitido_('documento', 'image/jpeg', 'galeria-video'), false);
      assert.equal(ctx._subidaMimePermitido_('documento', 'video/mp4', 'galeria-video'), true);
      assert.equal(ctx._subidaMimePermitido_('documento', 'application/pdf', 'galeria-foto'), false);
      assert.equal(ctx._subidaMimePermitido_('web-documento', 'image/avif', 'portada'), true);
    });

    it('la Script Property manda sobre CONFIG y apaga la subida directa', () => {
      const ctx = cargarBackend({ prop: '0' });
      assert.equal(ctx._subidaFlagActiva_(), false);
      const res = ctx.subidaCrearSesion({ destino: 'documento' }, { email: 'persona@example.test' });
      assert.equal(res.code, 'SUBIDA_DESACTIVADA');
      assert.equal(res.status, 'warning');

      const ctx2 = cargarBackend({ config: { SUBIDA_DIRECTA_DRIVE: false } });
      assert.equal(ctx2._subidaFlagActiva_(), false);
      const ctx3 = cargarBackend({ prop: '1', config: { SUBIDA_DIRECTA_DRIVE: false } });
      assert.equal(ctx3._subidaFlagActiva_(), true);
      ctx3._canWriteEndpoint = () => true;
      assert.equal(ctx3.subidaCrearSesion({ destino: 'documento' }, null).code, 401);
    });

    it('valida destino, permisos, tamaño y tipo en el plan', () => {
      const user = { email: 'persona@example.test', role: 'coordinador' };
      const ctx = cargarBackend();
      assert.equal(ctx._subidaPlanificar_('otro', { size: 10 }, user).code, 400);
      assert.equal(ctx._subidaPlanificar_('documento', {}, user).code, 400);
      const sinTamano = ctx._subidaPlanificar_('documento', { mime_type: 'application/pdf', nombre: 'a.pdf' }, user);
      assert.equal(sinTamano.code, 400);
      const grande = ctx._subidaPlanificar_('documento', { size: 101 * MB, mime_type: 'application/pdf', nombre: 'a.pdf', tipo: 'documento' }, user);
      assert.equal(grande.code, 413);
      const mimeMalo = ctx._subidaPlanificar_('contrato-pdf', { size: 100, mime_type: 'image/png', nombre: 'a.png' }, user);
      assert.equal(mimeMalo.code, 415);

      const ctxSinPermiso = cargarBackend({ permiso: () => false });
      const denegado = ctxSinPermiso._subidaPlanificar_('documento', { size: 100, mime_type: 'application/pdf', nombre: 'a.pdf' }, user);
      assert.equal(denegado.code, 403);
    });

    it('finalizar sesión inexistente caduca y cancelar valida dueño y estado', () => {
      const ctx = cargarBackend();
      const user = { email: 'persona@example.test', role: 'coordinador' };
      const fin = ctx.subidaFinalizar({ uploadId: 'up_inexistente' }, user);
      assert.equal(fin.code, 'SESION_CADUCADA');
      assert.equal(fin.status, 410);
      assert.equal(ctx.subidaCancelar({ uploadId: 'x' }, user).code, 400);
      const cancelada = ctx.subidaCancelar({ uploadId: 'up_inexistente' }, user);
      assert.equal(cancelada.status, 'success');
      assert.equal(cancelada.data.cancelado, false);

      const sesion = { uploadId: 'up_12345678', usuario: 'otra@example.test', estado: 'subiendo', stagingFolderId: 'S', stagingFileName: '_subida_up_12345678' };
      ctx.__cache['subida_sesion_up_12345678'] = JSON.stringify(sesion);
      const ajena = ctx.subidaCancelar({ uploadId: 'up_12345678' }, user);
      assert.equal(ajena.code, 403);

      ctx.__cache['subida_sesion_up_12345678'] = JSON.stringify(Object.assign({}, sesion, { usuario: user.email }));
      const sinDrive = ctx.subidaCancelar({ uploadId: 'up_12345678' }, user);
      assert.equal(sinDrive.status, 'success');
      assert.equal(sinDrive.data.cancelado, true);
      const despues = JSON.parse(ctx.__cache['subida_sesion_up_12345678']);
      assert.equal(despues.estado, 'cancelado');
    });

    it('lee solo el fragmento pedido aunque Drive devuelva el archivo entero', () => {
      const ctx = cargarBackend();
      ctx.ScriptApp = { getOAuthToken: () => 'TOK' };
      const cuerpo = new Array(100000);
      for (let i = 0; i < cuerpo.length; i++) cuerpo[i] = i & 255;
      cuerpo[99996] = 37; cuerpo[99997] = 37; cuerpo[99998] = 69; cuerpo[99999] = 79;
      let rango = '';
      ctx.UrlFetchApp = {
        fetch: (url, opts) => {
          rango = opts.headers.Range;
          return { getResponseCode: () => 200, getBlob: () => ({ getBytes: () => cuerpo }) };
        }
      };
      const tail = ctx._subidaLeerRango_('F1', 'bytes=99996-99999', 4);
      assert.equal(rango, 'bytes=99996-99999');
      assert.equal(tail.length, 4);
      assert.equal(tail.join(','), '37,37,69,79');
      ctx.UrlFetchApp = { fetch: () => ({ getResponseCode: () => 206, getBlob: () => ({ getBytes: () => [1, 2, 3, 4, 5, 6] }) }) };
      const head = ctx._subidaLeerRango_('F1', 'bytes=0-63', 4);
      assert.equal(head.join(','), '1,2,3,4');
    });

    it('mientras una ejecución finaliza, upload-finalizar responde procesando sin tocar Drive', () => {
      const ctx = cargarBackend();
      const user = { email: 'persona@example.test', role: 'coordinador' };
      const sesion = {
        v: 1, uploadId: 'up_12345678', usuario: user.email, permisoEndpoint: 'x', payload: {},
        destino: 'voluntario-doc', size: 10, mime: 'application/pdf', categoria: 'pdf',
        nombreFinal: 'a.pdf', stagingFolderId: 'S', stagingFileName: '_subida_up_12345678',
        targetFolderId: 'T', estado: 'procesando', procesando_desde: Date.now()
      };
      ctx.__cache['subida_sesion_up_12345678'] = JSON.stringify(sesion);
      ctx.DriveApp = { getFolderById: () => { throw new Error('no debe abrir Drive'); } };
      const res = ctx.subidaFinalizar({ uploadId: 'up_12345678' }, user);
      assert.equal(res.status, 'success');
      assert.equal(res.data.procesando, true);
    });

    it('marca procesando mientras trabaja y restaura el estado si falla', () => {
      const ctx = cargarBackend();
      const user = { email: 'persona@example.test', role: 'coordinador' };
      const base = {
        v: 1, uploadId: 'up_12345678', usuario: user.email, permisoEndpoint: 'x', payload: {},
        destino: 'documento', size: 10, mime: 'application/pdf', categoria: 'pdf',
        nombreFinal: 'a.pdf', stagingFolderId: 'S', stagingFileName: '_subida_up_12345678',
        targetFolderId: 'T', estado: 'subiendo'
      };
      ctx.__cache['subida_sesion_up_12345678'] = JSON.stringify(base);
      let visto = '';
      ctx._subidaFinalizarTrabajo_ = function (sesion) {
        visto = JSON.parse(ctx.__cache['subida_sesion_up_12345678']).estado;
        return ctx._subidaFinalizarResultado_(sesion, { status: 'success', data: { fileId: 'F1' } }, user, 1);
      };
      const ok = ctx.subidaFinalizar({ uploadId: 'up_12345678' }, user);
      assert.equal(ok.status, 'success');
      assert.equal(visto, 'procesando');
      let tras = JSON.parse(ctx.__cache['subida_sesion_up_12345678']);
      assert.equal(tras.estado, 'finalizado');
      assert.equal(tras.resultado.fileId, 'F1');

      ctx.__cache['subida_sesion_up_12345678'] = JSON.stringify(base);
      ctx._subidaFinalizarTrabajo_ = function () { throw new Error('fallo de prueba'); };
      const mal = ctx.subidaFinalizar({ uploadId: 'up_12345678' }, user);
      assert.equal(mal.status, 'error');
      tras = JSON.parse(ctx.__cache['subida_sesion_up_12345678']);
      assert.equal(tras.estado, 'subiendo');
      assert.equal(tras.procesando_desde, undefined);
    });

    it('el aviso de documento se encola y lo envía un activador fuera de la petición', () => {
      if (!fs.existsSync(PUSH_GS_PATH)) return;
      const ctx = cargarPush();
      assert.equal(ctx._pushDiferirDocumentoVoluntario_('curso', 'V1'), true);
      assert.equal(ctx.__triggers.length, 1);
      ctx._pushDiferirDocumentoVoluntario_('curso', 'V1');
      ctx._pushDiferirDocumentoVoluntario_('compromiso', 'V1');
      assert.equal(ctx.__triggers.length, 1);
      const cola = JSON.parse(ctx.__props.PUSH_DOC_VOLUNTARIOS_PENDIENTES);
      assert.equal(cola.length, 2);
      const res = ctx.enviarPushDocumentosVoluntariosDiferidos();
      assert.equal(res.enviados, 2);
      assert.deepEqual(ctx.__enviadas, ['curso|V1', 'compromiso|V1']);
      assert.equal(ctx.__props.PUSH_DOC_VOLUNTARIOS_PENDIENTES, undefined);
      const otra = ctx.enviarPushDocumentosVoluntariosDiferidos();
      assert.equal(otra.enviados, 0);
      assert.equal(ctx.__enviadas.length, 2);
    });

    it('upload-finalizar encola el aviso y no llama a FCM en la petición', () => {
      const gs = fs.readFileSync(SUBIDAS_GS_PATH, 'utf8');
      assert.match(gs, /_pushDiferirDocumentoVoluntario_\(tipo, fila\.id\)/);
      assert.doesNotMatch(gs, /try \{ enviarPushDocumentoVoluntario\(/);
    });

    it('planifica media web por tipo y galería del animal con sus límites', () => {
      const ctx = cargarBackend();
      const user = { email: 'persona@example.test', role: 'coordinador' };
      const carpetaAnimal = { getId: () => 'CARPETA_FOTOS' };
      ctx._subcarpetaAnimalPorTipo_ = () => 'fotos';
      ctx._safeUploadName = (n) => String(n || 'archivo');
      ctx._documentoCompartible = (tipo) => String(tipo || '').indexOf('galeria') === 0;
      ctx.carpetaAnimalMedia = () => carpetaAnimal;
      ctx.webPublicacionPorId = () => ({ id: 'P1' });
      const folderWeb = { getId: () => 'CARPETA_WEB', getUrl: () => 'https://drive.example/carpeta' };
      ctx.webCarpetaPublicacion = () => ({ folder: folderWeb, folderId: 'CARPETA_WEB', nombre: 'web/animales/luna' });
      ctx.webNombreArchivo = (tipo, nombre) => tipo + '-' + nombre;

      const portada = ctx._subidaPlanificar_('web-documento', { size: 2 * MB, mime_type: 'image/jpeg', nombre: 'portada.jpg', tipo: 'portada', publicacion_id: 'P1' }, user);
      assert.equal(portada.error, undefined);
      assert.equal(portada.payload.tipo, 'portada');
      assert.equal(portada.compartir, true);
      assert.equal(portada.nombreFinal, 'portada-portada.jpg');
      assert.equal(portada.targetFolderId, 'CARPETA_WEB');

      const galeria = ctx._subidaPlanificar_('web-documento', { size: 2 * MB, mime_type: 'image/avif', nombre: 'foto.avif', tipo: 'galeria', publicacion_id: 'P1' }, user);
      assert.equal(galeria.error, undefined);
      assert.equal(galeria.payload.tipo, 'galeria');
      const video = ctx._subidaPlanificar_('web-documento', { size: 2 * MB, mime_type: 'video/mp4', nombre: 'clip.mp4', tipo: 'video', publicacion_id: 'P1' }, user);
      assert.equal(video.error, undefined);
      assert.equal(video.payload.tipo, 'video');
      const doc = ctx._subidaPlanificar_('web-documento', { size: 20 * MB, mime_type: 'application/pdf', nombre: 'info.pdf', tipo: 'documento', publicacion_id: 'P1' }, user);
      assert.equal(doc.error, undefined);
      assert.equal(doc.payload.tipo, 'documento');
      assert.equal(doc.compartir, false);

      assert.equal(ctx._subidaPlanificar_('web-documento', { size: 100, mime_type: 'video/mp4', nombre: 'v.mp4', tipo: 'galeria', publicacion_id: 'P1' }, user).code, 415);
      assert.equal(ctx._subidaPlanificar_('web-documento', { size: 100, mime_type: 'image/jpeg', nombre: 'f.jpg', tipo: 'video', publicacion_id: 'P1' }, user).code, 415);
      assert.equal(ctx._subidaPlanificar_('web-documento', { size: 100, mime_type: 'image/jpeg', nombre: 'f.jpg', tipo: 'otro', publicacion_id: 'P1' }, user).code, 400);
      assert.equal(ctx._subidaPlanificar_('web-documento', { size: 11 * MB, mime_type: 'image/jpeg', nombre: 'f.jpg', tipo: 'portada', publicacion_id: 'P1' }, user).code, 413);
      assert.equal(ctx._subidaPlanificar_('web-documento', { size: 16 * MB, mime_type: 'video/mp4', nombre: 'v.mp4', tipo: 'video', publicacion_id: 'P1' }, user).code, 413);

      const galeriaFoto = ctx._subidaPlanificar_('documento', { size: 12 * MB, mime_type: 'image/avif', nombre: 'luna.avif', tipo: 'galeria-foto', animal_id: 'A1', animal_nombre: 'Luna' }, user);
      assert.equal(galeriaFoto.error, undefined);
      assert.equal(galeriaFoto.payload.tipo, 'galeria-foto');
      assert.equal(galeriaFoto.compartir, true);
      assert.equal(galeriaFoto.targetFolderId, 'CARPETA_FOTOS');
      assert.match(galeriaFoto.nombreFinal, /\.avif$/);
      const galeriaVideo = ctx._subidaPlanificar_('documento', { size: 50 * MB, mime_type: 'video/mp4', nombre: 'luna.mp4', tipo: 'galeria-video', animal_id: 'A1', animal_nombre: 'Luna' }, user);
      assert.equal(galeriaVideo.error, undefined);
      assert.equal(galeriaVideo.compartir, true);
      assert.equal(ctx._subidaPlanificar_('documento', { size: 16 * MB, mime_type: 'image/jpeg', nombre: 'luna.jpg', tipo: 'galeria-foto', animal_id: 'A1' }, user).code, 413);
      const headAvif = [0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0, 0, 0, 0];
      assert.equal(ctx._subidaMagicValido_('imagen', 'image/avif', headAvif), true);
      assert.equal(ctx._subidaMimePermitido_('documento', 'image/avif', 'galeria-foto'), true);
    });

    it('finalizar web conserva el tipo de media y comparte fotos y vídeos', () => {
      const ctx = cargarBackend();
      ctx.DriveApp = { Access: { ANYONE_WITH_LINK: 'anyone', PRIVATE: 'private' }, Permission: { VIEW: 'view', NONE: 'none' } };
      const carpetaWeb = { getId: () => 'CARPETA_WEB', getUrl: () => 'https://drive.example/carpeta' };
      ctx.webPublicacionPorId = () => ({ id: 'P1' });
      ctx.webCarpetaPublicacion = () => ({ folder: carpetaWeb, folderId: 'CARPETA_WEB', nombre: 'web/luna' });
      let compartido = '';
      const archivo = {
        getId: () => 'F9', getUrl: () => 'https://drive.example/file/F9',
        setName() {}, moveTo(f) { this.destino = f; }, setSharing(a, p) { compartido = a + '|' + p; }
      };
      const sesion = {
        payload: { publicacion_id: 'P1', tipo: 'video' }, mime: 'video/mp4',
        nombreFinal: 'video-clip.mp4', compartir: true, carpetaNombre: 'web/luna'
      };
      const res = ctx._subidaFinalizarWebDocumento_(sesion, archivo);
      assert.equal(res.status, 'success');
      assert.equal(res.data.tipo, 'video');
      assert.equal(res.data.url, 'https://drive.example/file/F9');
      assert.equal(archivo.destino, carpetaWeb);
      assert.equal(compartido, 'anyone|view');
      const img = ctx._subidaFinalizarWebDocumento_({ payload: { publicacion_id: 'P1', tipo: 'galeria' }, mime: 'image/jpeg', nombreFinal: 'galeria-f.jpg', compartir: true }, archivo);
      assert.equal(img.data.tipo, 'galeria');
      assert.match(img.data.url, /thumbnail\?id=F9&sz=w1600/);
    });

    it('limpiar subidas huérfanas es solo para administración', () => {
      const ctx = cargarBackend();
      const noAdmin = ctx.limpiarSubidasHuerfanas({}, { email: 'persona@example.test', role: 'consulta' });
      assert.equal(noAdmin.code, 403);
      ctx.DriveApp = { getFolderById: () => { throw new Error('sin Drive'); } };
      const admin = ctx.limpiarSubidasHuerfanas({}, { email: 'admin@example.test', role: 'admin' });
      assert.equal(admin.status, 'success');
      assert.equal(admin.data.eliminados, 0);
    });

    it('la ruta de limpieza va en minúsculas como exige el router', () => {
      const codePath = path.join(RAIZ, 'apps-script/Code.gs');
      const syncPath = path.join(RAIZ, 'apps-script/SyncComun.gs');
      if (!fs.existsSync(codePath) || !fs.existsSync(syncPath)) return;
      const code = fs.readFileSync(codePath, 'utf8');
      const sync = fs.readFileSync(syncPath, 'utf8');
      // `_webNormalizarEndpoint` pasa el endpoint a minúsculas: una ruta con
      // mayúsculas nunca llega a su `case` y responde «Endpoint no encontrado».
      assert.match(code, /case 'limpiarsubidashuerfanas':/);
      assert.match(sync, /'limpiarsubidashuerfanas':\s*1/);
    });
  });
}
