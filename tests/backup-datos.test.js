/**
 * Backup completo de la carpeta BBDD y listado de copias.
 * Carga `apps-script/Mantenimiento.gs` en un contexto VM; se omite en CI si no
 * está la copia local del backend.
 */
const { describe, it, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RUTA = path.join(__dirname, '..', 'apps-script', 'Mantenimiento.gs');
if (!fs.existsSync(RUTA)) {
  test('Mantenimiento.gs no disponible (omitido)', { skip: true }, () => {});
  return;
}
const FUENTE = fs.readFileSync(RUTA, 'utf8');

function iterador(lista) {
  let i = 0;
  return { hasNext: () => i < lista.length, next: () => lista[i++] };
}

function blob(nombre, tipo) {
  const b = { _nombre: nombre, _tipo: tipo || 'application/octet-stream' };
  b.setName = (n) => { b._nombre = n; };
  b.getName = () => b._nombre;
  b.getContentType = () => b._tipo;
  b.getBytes = () => [1, 2, 3];
  return b;
}

function archivo(id, nombre, mime, extra = {}) {
  const f = Object.assign({
    getId: () => id,
    getName: () => nombre,
    getMimeType: () => mime,
    getUrl: () => 'https://drive.google.com/open?id=' + id,
    getDateCreated: () => new Date('2026-12-18T10:30:00Z'),
    getLastUpdated: () => new Date('2026-12-18T10:30:00Z'),
    getSize: () => 1234,
    isTrashed: () => false,
    getBlob: () => blob(nombre, mime),
    getAs: (m) => {
      if (mime === 'application/vnd.google-apps.spreadsheet' && m.indexOf('spreadsheetml') !== -1) return blob(nombre + '.xlsx', m);
      if (mime === 'application/vnd.google-apps.document' && m.indexOf('wordprocessingml') !== -1) return blob(nombre + '.docx', m);
      throw new Error('export no soportado: ' + m);
    }
  }, extra);
  return f;
}

function carpeta(id, nombre, archivos = [], carpetas = []) {
  return {
    getId: () => id,
    getName: () => nombre,
    getUrl: () => 'https://drive.google.com/drive/folders/' + id,
    getFiles: () => iterador(archivos),
    getFolders: () => iterador(carpetas),
    getFilesByName: (n) => iterador(archivos.filter(f => f.getName() === n)),
    createFile: (b) => {
      const nuevo = archivo('zip-nuevo', b.getName(), 'application/zip');
      archivos.push(nuevo);
      return nuevo;
    }
  };
}

function entorno() {
  const foto = archivo('f-foto', 'perro.jpg', 'image/jpeg');
  const doc = archivo('f-doc', 'Contrato', 'application/vnd.google-apps.document');
  const hoja = archivo('f-hoja', 'Datos', 'application/vnd.google-apps.spreadsheet');
  const foto2 = archivo('f-foto2', 'gato.png', 'image/png');
  const foto3 = archivo('f-foto3', 'cachorro.png', 'image/png');
  const sub2 = carpeta('c-2026', '2026', [foto3]);
  const fotos = carpeta('c-fotos', 'Fotos', [foto2], [sub2]);
  const excel = carpeta('c-excel', 'Excel', [hoja]);
  const bbdd = carpeta('bbdd', 'BBDD', [foto, doc], [fotos, excel]);
  const zipViejo = archivo('zip-viejo', 'backup-bbdd-2026-12-17.zip', 'application/zip');
  zipViejo.getDateCreated = () => new Date('2026-12-17T00:00:00Z');
  const destino = carpeta('destino', 'Copias', [zipViejo]);
  const externa = archivo('f-externa', 'Animales', 'application/vnd.google-apps.spreadsheet');
  const zipsCreados = [];
  const store = {};
  const ctx = vm.createContext({
    console,
    CONFIG: {
      BACKUP_DRIVE_FOLDER_ID: 'destino',
      BACKUP_BBDD_FOLDER_ID: 'bbdd',
      BACKUP_EMAIL: '',
      sheets: { animales: { sheetId: 'f-externa', sheetName: 'Animales' }, dentro: { sheetId: 'f-hoja', sheetName: 'Datos' } },
      surveys: {}
    },
    Session: { getScriptTimeZone: () => 'Europe/Madrid' },
    Utilities: {
      base64Encode: (bytes) => Buffer.from(Array.from(bytes, b => b & 0xff)).toString('base64'),
      formatDate: (d, tz, fmt) => {
        if (fmt === 'dd/MM/yyyy HH:mm') return '18/12/2026 11:30';
        if (fmt === 'yyyy-MM-dd_HH-mm-ss') return '2026-12-18_11-30-00';
        if (fmt === 'yyyy-MM-dd') return '2026-12-18';
        return '2026-12-18 11:30:00';
      },
      newBlob: (txt, mime, name) => blob(name, mime),
      zip: (blobs, nombre) => {
        const z = blob(nombre, 'application/zip');
        z._nombres = blobs.map(b => b.getName());
        zipsCreados.push(z);
        return z;
      }
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => store[k] || null, setProperty: (k, v) => { store[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    DriveApp: {
      getFolderById: (id) => ({ bbdd, destino }[id] || null),
      getFileById: (id) => ([foto, doc, hoja, foto2, foto3, externa].find(f => f.getId() === id) || null)
    }
  });
  vm.runInContext(FUENTE, ctx, { filename: 'Mantenimiento.gs' });
  return { ctx, destino, bbdd, zipsCreados, externa };
}

describe('backup · ZIP completo de BBDD', () => {
  it('genera un ZIP con todos los archivos, subcarpetas y hojas externas', () => {
    const { ctx, zipsCreados, destino } = entorno();
    const res = ctx.generarBackupManual();
    assert.equal(res.status, 'success');
    assert.equal(zipsCreados.length, 1);
    const nombres = Array.from(zipsCreados[0]._nombres);
    assert.deepEqual(nombres.slice().sort(), [
      'BBDD/Contrato.docx',
      'BBDD/Excel/Datos.xlsx',
      'BBDD/Fotos/2026/cachorro.png',
      'BBDD/Fotos/gato.png',
      'BBDD/perro.jpg',
      'backup_animales_2026-12-18.xlsx'
    ].sort());
    // La hoja que ya estaba dentro de BBDD no se duplica en la raíz.
    assert.ok(!nombres.includes('backup_dentro_2026-12-18.xlsx'));
    assert.ok(nombres.includes('BBDD/Excel/Datos.xlsx'));
    // El nuevo ZIP se crea en la carpeta de destino y se devuelve para la pantalla.
    assert.ok(destino.getFiles().hasNext());
    const item = res.data.item;
    assert.equal(item.nombre, 'backup-bbdd-2026-12-18_11-30-00.zip');
    assert.match(item.download_url, /^https:\/\/drive\.google\.com\/uc\?export=download&id=/);
    assert.equal(item.generado_en, '18/12/2026 11:30');
  });

  it('lista solo los ZIP de la carpeta de destino, con fecha y descarga', () => {
    const { ctx } = entorno();
    ctx.generarBackupManual();
    const res = ctx.backupListar();
    assert.equal(res.status, 'success');
    assert.equal(res.data.length, 2);
    assert.ok(res.data.every(x => /\.zip$/i.test(x.nombre)));
    assert.ok(res.data.every(x => x.download_url.includes('export=download')));
    assert.ok(res.data.every(x => x.generado_en));
  });

  it('descarga autenticada: devuelve el ZIP solo si está en la carpeta de copias', () => {
    const { ctx } = entorno();
    ctx.generarBackupManual();
    const ok = ctx.backupDescargar('zip-nuevo');
    assert.equal(ok.status, 'success');
    assert.equal(ok.data.nombre, 'backup-bbdd-2026-12-18_11-30-00.zip');
    assert.equal(ok.data.mime, 'application/zip');
    assert.equal(ok.data.base64, 'AQID');
    const ajeno = ctx.backupDescargar('f-externa');
    assert.equal(ajeno.status, 'error');
    const inexistente = ctx.backupDescargar('no-existe');
    assert.equal(inexistente.status, 'error');
    assert.equal(ctx.backupDescargar('').status, 'error');
  });

  it('el backup nocturno diario sigue siendo idempotente', () => {
    const { ctx, zipsCreados } = entorno();
    const a = ctx.crearBackupNocturno();
    const b = ctx.crearBackupNocturno();
    assert.equal(a.status, 'success');
    assert.equal(b.status, 'success');
    assert.equal(b.archivo.saltado, true);
    assert.equal(zipsCreados.length, 1);
  });
});
