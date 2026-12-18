/**
 * Backup completo de la carpeta BBDD por partes y descarga por fragmentos.
 * Carga `apps-script/Mantenimiento.gs` en un contexto VM; se omite en CI si no
 * está la copia local del backend. No toca Drive ni datos reales.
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
const ZIP_BYTES = [0x50, 0x4b, 0x03, 0x04, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05];

function iterador(lista) {
  let i = 0;
  return { hasNext: () => i < lista.length, next: () => lista[i++] };
}

function blob(nombre, tipo, bytes, texto) {
  const b = {
    _nombre: nombre,
    _tipo: tipo || 'application/octet-stream',
    _bytes: Array.from(bytes || [1, 2, 3], v => v & 0xff),
    _texto: texto
  };
  b.setName = (n) => { b._nombre = n; };
  b.getName = () => b._nombre;
  b.getContentType = () => b._tipo;
  b.getBytes = () => b._bytes.slice();
  if (texto !== undefined) b.getDataAsString = () => String(texto);
  return b;
}

function archivo(id, nombre, mime, extra = {}) {
  let actual = blob(nombre, mime, extra.bytes || [1, 2, 3], extra.texto);
  const f = Object.assign({
    getId: () => id,
    getName: () => actual.getName(),
    getMimeType: () => mime,
    getUrl: () => 'https://drive.google.com/open?id=' + id,
    getDateCreated: () => new Date('2026-12-18T10:30:00Z'),
    getLastUpdated: () => new Date('2026-12-18T10:30:00Z'),
    getSize: () => (extra.size !== undefined ? extra.size : actual.getBytes().length),
    isTrashed: () => false,
    getBlob: () => actual,
    getAs: (m) => {
      if (mime === 'application/vnd.google-apps.spreadsheet' && m.indexOf('spreadsheetml') !== -1) return blob(nombre + '.xlsx', m, extra.bytes || [1, 2, 3]);
      if (mime === 'application/vnd.google-apps.document' && m.indexOf('wordprocessingml') !== -1) return blob(nombre + '.docx', m, extra.bytes || [1, 2, 3]);
      throw new Error('export no soportado: ' + m);
    },
    setContent: (txt) => {
      actual = blob(nombre, 'text/plain', Buffer.from(String(txt), 'utf8'), String(txt));
      return f;
    },
    makeCopy: (nuevoNombre, destino) => destino.createFile(blob(nuevoNombre, mime, actual.getBytes()))
  }, extra);
  return f;
}

function carpeta(id, nombre, archivos = [], carpetas = [], extras = {}) {
  return {
    getId: () => id,
    getName: () => nombre,
    getUrl: () => 'https://drive.google.com/drive/folders/' + id,
    getFiles: () => iterador(archivos.slice()),
    getFolders: () => iterador(carpetas.slice()),
    getFilesByName: (n) => iterador(archivos.filter(f => f.getName() === n)),
    createFile: (b) => {
      const nuevo = archivo('nuevo-' + (++extras.seq || 1), b.getName(), b.getContentType(), {
        bytes: b.getBytes(),
        texto: typeof b.getDataAsString === 'function' ? b.getDataAsString() : undefined
      });
      archivos.push(nuevo);
      if (extras.todos) extras.todos[nuevo.getId()] = nuevo;
      return nuevo;
    },
    _archivos: archivos
  };
}

function entorno(configExtra = {}) {
  const secuencia = { n: 0 };
  const foto = archivo('f-foto', 'perro.jpg', 'image/jpeg');
  const doc = archivo('f-doc', 'Contrato', 'application/vnd.google-apps.document');
  const hoja = archivo('f-hoja', 'Datos', 'application/vnd.google-apps.spreadsheet');
  const foto2 = archivo('f-foto2', 'gato.png', 'image/png');
  const foto3 = archivo('f-foto3', 'cachorro.png', 'image/png');
  const sub2 = carpeta('c-2026', '2026', [foto3]);
  const fotos = carpeta('c-fotos', 'Fotos', [foto2], [sub2]);
  const excel = carpeta('c-excel', 'Excel', [hoja]);
  const bbdd = carpeta('bbdd', 'BBDD', [foto, doc], [fotos, excel]);
  const zipViejo = archivo('zip-viejo', 'backup-bbdd-2026-12-17.zip', 'application/zip', { bytes: ZIP_BYTES });
  zipViejo.getDateCreated = () => new Date('2026-12-17T00:00:00Z');
  const externa = archivo('f-externa', 'Animales', 'application/vnd.google-apps.spreadsheet');
  const todos = {};
  [foto, doc, hoja, foto2, foto3, externa, zipViejo].forEach(f => { todos[f.getId()] = f; });
  const destino = carpeta('destino', 'Copias', [zipViejo]);
  const zipsCreados = [];
  const store = {};
  const ctx = vm.createContext({
    console,
    CONFIG: Object.assign({
      BACKUP_DRIVE_FOLDER_ID: 'destino',
      BACKUP_BBDD_FOLDER_ID: 'bbdd',
      BACKUP_EMAIL: '',
      sheets: { animales: { sheetId: 'f-externa', sheetName: 'Animales' }, dentro: { sheetId: 'f-hoja', sheetName: 'Datos' } },
      surveys: {}
    }, configExtra),
    Session: { getScriptTimeZone: () => 'Europe/Madrid' },
    Utilities: {
      base64Encode: (bytes) => Buffer.from(Array.from(bytes, b => b & 0xff)).toString('base64'),
      formatDate: (d, tz, fmt) => {
        if (fmt === 'dd/MM/yyyy HH:mm') return '18/12/2026 11:30';
        if (fmt === 'yyyy-MM-dd_HH-mm-ss') return '2026-12-18_11-30-00';
        if (fmt === 'yyyy-MM-dd') return '2026-12-18';
        return '2026-12-18 11:30:00';
      },
      newBlob: (txt, mime, name) => blob(name, mime, Buffer.from(String(txt), 'utf8'), String(txt)),
      zip: (blobs, nombre) => {
        const z = blob(nombre, 'application/zip', ZIP_BYTES);
        z._nombres = blobs.map(b => b.getName());
        zipsCreados.push(z);
        return z;
      }
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => store[k] || null,
        setProperty: (k, v) => { store[k] = String(v); },
        deleteProperty: k => { delete store[k]; }
      })
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ScriptApp: {
      getProjectTriggers: () => [],
      newTrigger: () => ({ timeBased: () => ({ after: () => ({ create: () => ({ getUniqueId: () => 'trigger-1' }) }) }) })
    },
    DriveApp: {
      getFolderById: (id) => ({ bbdd, destino, 'c-fotos': fotos, 'c-excel': excel, 'c-2026': sub2 }[id] || null),
      getFileById: (id) => todos[id] || null
    }
  });
  // El mock de carpeta usa un contador en extras; se enlaza con el contador local.
  const crearOriginal = destino.createFile;
  let seq = 0;
  destino.createFile = (b) => {
    const nuevo = archivo('nuevo-' + (++seq), b.getName(), b.getContentType(), {
      bytes: b.getBytes(),
      texto: typeof b.getDataAsString === 'function' ? b.getDataAsString() : undefined
    });
    destino._archivos.push(nuevo);
    todos[nuevo.getId()] = nuevo;
    return nuevo;
  };
  void crearOriginal;
  vm.runInContext(FUENTE, ctx, { filename: 'Mantenimiento.gs' });
  return { ctx, destino, bbdd, zipsCreados, externa, todos, store };
}

function ejecutarHastaCompleto(ctx, primera, maxPasos = 100) {
  let res = primera;
  let pasos = 0;
  const estados = [res && res.data && res.data.estado];
  while (res.status === 'success' && res.data && res.data.estado === 'generando' && pasos < maxPasos) {
    res = ctx.backupPasoManual(res.data.job);
    estados.push(res && res.data && res.data.estado);
    pasos++;
  }
  return { res, pasos, estados };
}

describe('backup · ZIP completo de BBDD por partes', () => {
  it('genera todas las partes, conserva rutas y añade las hojas externas', () => {
    const { ctx, zipsCreados, destino } = entorno({ BACKUP_PART_MAX_BYTES: 7 });
    const primera = ctx.generarBackupManual();
    const { res } = ejecutarHastaCompleto(ctx, primera);
    assert.equal(res.status, 'success');
    assert.equal(res.data.estado, 'completo');
    assert.equal(res.data.item.nombre, 'backup-bbdd-2026-12-18_11-30-00.zip');
    assert.ok(res.data.item.partes.length > 1, 'debe dividir en varias partes');
    assert.equal(res.data.item.generado_en, '18/12/2026 11:30');
    assert.equal(zipsCreados.length, res.data.item.partes.length);
    const nombres = [];
    zipsCreados.forEach(z => nombres.push(...z._nombres));
    assert.deepEqual(nombres.slice().sort(), [
      'BBDD/Contrato.docx',
      'BBDD/Excel/Datos.xlsx',
      'BBDD/Fotos/2026/cachorro.png',
      'BBDD/Fotos/gato.png',
      'BBDD/perro.jpg',
      'backup_animales_2026-12-18.xlsx'
    ].sort());
    // La hoja dentro de BBDD no se duplica en la raíz.
    assert.ok(!nombres.includes('backup_dentro_2026-12-18.xlsx'));
    // La carpeta destino conserva el ZIP antiguo y añade el manifiesto y sus partes.
    assert.ok(destino._archivos.length >= 2);
    assert.ok(res.data.item.partes.every(p => p.id && p.nombre && p.tamano > 0));
  });

  it('reanuda inventario y empaquetado entre pasos sin duplicar archivos', () => {
    const { ctx, destino } = entorno({
      BACKUP_PART_MAX_BYTES: 7,
      BACKUP_MAX_INVENTARIO_PASO: 2,
      BACKUP_MAX_ENTRADAS_PASO: 1
    });
    const primera = ctx.generarBackupManual();
    assert.equal(primera.status, 'success');
    assert.equal(primera.data.estado, 'generando');
    const job = primera.data.job;
    // Volver a pulsar «Generar backup» con un trabajo activo reanuda el mismo job.
    const reintento = ctx.generarBackupManual();
    assert.equal(reintento.data.job, job);
    const { res, pasos, estados } = ejecutarHastaCompleto(ctx, reintento);
    assert.equal(res.status, 'success');
    assert.equal(res.data.estado, 'completo');
    assert.ok(pasos >= 3, 'debe necesitar varios pasos');
    assert.ok(estados.filter(e => e === 'generando').length >= 3);
    // Solo hay un manifiesto completo y no quedan partes huérfanas listadas.
    const lista = ctx.backupListar();
    assert.equal(lista.status, 'success');
    const item = lista.data.find(x => x.id === job);
    assert.ok(item, 'el backup reanudado aparece en el listado');
    assert.equal(item.partes.length, res.data.item.partes.length);
    const manifiestos = destino._archivos.filter(f => /\.manifest\.json$/.test(f.getName()));
    assert.equal(manifiestos.length, 1);
  });

  it('reconcilia una parte creada justo antes de un corte', () => {
    const { ctx, destino, todos } = entorno({ BACKUP_PART_MAX_BYTES: 7, BACKUP_MAX_ENTRADAS_PASO: 1 });
    const primera = ctx.generarBackupManual();
    const job = primera.data.job;
    const manifiesto = todos[job];
    // Simula corte después de subir una parte: el manifiesto aún la tiene en curso.
    const m = JSON.parse(manifiesto.getBlob().getDataAsString());
    assert.equal(m.estado, 'generando');
    const parteExistente = destino._archivos.find(f => /-part\d+\.zip$/.test(f.getName()));
    if (parteExistente) {
      // Si ya había una parte, se deja constancia como parte en curso y se borra de partes.
      m.partes = [];
      m.siguiente = 0;
      m.parte_en_curso = { numero: 1, nombre: parteExistente.getName(), desde: 0, hasta: 0, tipo: 'zip' };
      manifiesto.setContent(JSON.stringify(m));
      const res = ctx.backupPasoManual(job);
      assert.equal(res.status, 'success');
      const m2 = JSON.parse(manifiesto.getBlob().getDataAsString());
      assert.ok(m2.partes.some(p => p.id === parteExistente.getId()), 'la parte existente se registra sin duplicarse');
      assert.ok(m2.siguiente > 0);
    }
  });

  it('lista solo backups completos y ZIP antiguos sueltos, con fecha y descarga', () => {
    const { ctx } = entorno();
    const primera = ctx.generarBackupManual();
    const { res } = ejecutarHastaCompleto(ctx, primera);
    const lista = ctx.backupListar();
    assert.equal(lista.status, 'success');
    assert.equal(lista.data.length, 2);
    assert.ok(lista.data.every(x => /\.zip$/i.test(x.nombre)));
    assert.ok(lista.data.every(x => x.download_url.includes('export=download')));
    assert.ok(lista.data.every(x => x.generado_en));
    assert.ok(lista.data.every(x => Array.isArray(x.partes) && x.partes.length >= 1));
    const nuevo = lista.data.find(x => x.id === res.data.item.id);
    assert.ok(nuevo);
    assert.ok(nuevo.partes.length >= 1);
  });

  it('descarga autenticada por fragmentos y solo desde la carpeta de copias', () => {
    const { ctx } = entorno();
    const primera = ctx.generarBackupManual();
    const { res } = ejecutarHastaCompleto(ctx, primera);
    const parte = res.data.item.partes[0];
    const trozos = [];
    let offset = 0;
    let eof = false;
    let vueltas = 0;
    while (!eof && vueltas < 10) {
      const r = ctx.backupDescargar(parte.id, offset, 4);
      assert.equal(r.status, 'success');
      assert.equal(r.data.nombre, parte.nombre);
      assert.equal(r.data.mime, 'application/zip');
      assert.equal(r.data.size, ZIP_BYTES.length);
      assert.equal(r.data.offset, offset);
      assert.ok(r.data.length <= 4);
      const bytes = Array.from(Buffer.from(r.data.base64, 'base64'));
      trozos.push(...bytes);
      offset = r.data.next_offset;
      eof = r.data.eof;
      vueltas++;
    }
    assert.ok(vueltas >= 2, 'debe entregar varios fragmentos');
    assert.deepEqual(trozos, ZIP_BYTES);
    // Un archivo ajeno a las copias se rechaza.
    const ajeno = ctx.backupDescargar('f-externa', 0, 4);
    assert.equal(ajeno.status, 'error');
    assert.equal(ctx.backupDescargar('no-existe', 0, 4).status, 'error');
    assert.equal(ctx.backupDescargar('', 0, 4).status, 'error');
  });

  it('el backup nocturno diario sigue siendo idempotente', () => {
    const { ctx, zipsCreados } = entorno();
    const a = ctx.crearBackupNocturno();
    assert.equal(a.status, 'success');
    assert.equal(a.data.estado, 'completo');
    const b = ctx.crearBackupNocturno();
    assert.equal(b.status, 'success');
    assert.equal(b.data.saltado, true);
    assert.equal(b.archivo.saltado, true);
    assert.equal(zipsCreados.length, 1);
  });
});
