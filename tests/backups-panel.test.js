/**
 * Pantalla de Copias de seguridad (`#backups`): ruta, permiso solo admin,
 * listado, generación por pasos y descarga por fragmentos.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const RAIZ = path.join(__dirname, '..');
const leer = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');
const Icons = require(path.join(RAIZ, 'src/js/icons.js'));
const Dashboard = require(path.join(RAIZ, 'src/js/dashboard.js'));
const mod = require(path.join(RAIZ, 'src/js/dashboard-backups.js'));

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let k = 0; k < 8; k++) crc = (crc & 1) ? (0xEDB88320 ^ (crc >>> 1)) : (crc >>> 1);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

/** ZIP de prueba independiente del visor: un archivo por entrada con deflate real. */
function zipPrueba(entradas) {
  const trozos = [];
  const central = [];
  let offset = 0;
  for (const e of entradas) {
    const nombre = Buffer.from(e.nombre, 'utf8');
    const datos = Buffer.isBuffer(e.datos) ? e.datos : Buffer.from(e.datos || []);
    const comp = zlib.deflateRawSync(datos);
    const usarDeflate = comp.length < datos.length;
    const metodo = usarDeflate ? 8 : 0;
    const cuerpo = usarDeflate ? comp : datos;
    const crc = crc32(datos);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(metodo, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(cuerpo.length, 18); lh.writeUInt32LE(datos.length, 22);
    lh.writeUInt16LE(nombre.length, 26);
    trozos.push(lh, nombre, cuerpo);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(metodo, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(cuerpo.length, 20); ch.writeUInt32LE(datos.length, 24);
    ch.writeUInt16LE(nombre.length, 28); ch.writeUInt32LE(offset, 42);
    central.push(ch, nombre);
    offset += lh.length + nombre.length + cuerpo.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entradas.length, 8); eocd.writeUInt16LE(entradas.length, 10);
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...trozos, cd, eocd]);
}

function dashboardFake(extra = {}) {
  const base = {
    _esc(v) {
      return String(v == null ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },
    _screenHead(o) { return `<section class="screen-head"><h2>${this._esc(o.title)}</h2><div class="screen-actions">${o.acciones || ''}</div></section>`; },
    puedeAccederPagina() { return true; },
    _sinPermisoPage(el) { el.innerHTML = 'SIN_PERMISO'; },
    injectIcons() {},
    showSnackbar(msg, tipo) { this._snack = { msg, tipo }; },
    _snackErr(err, msg) { this._error = { err, msg }; },
    _backups: [],
  };
  return Object.assign(base, mod, extra);
}

describe('backups · pantalla de Copias de seguridad', () => {
  it('ruta #backups en HTML, menú, script y caché versionada', () => {
    const html = leer('src/index.html');
    assert.match(html, /data-page="backups"[^>]*href="#backups"/);
    assert.match(html, /id="page-backups"/);
    assert.match(html, /<script defer src="js\/dashboard-backups\.js"><\/script>/);
    assert.match(leer('src/js/app.js'), /backups:\s*'Copias de seguridad'/);
    assert.match(leer('src/js/dashboard.js'), /backups:\s*\(\)\s*=>\s*this\.renderBackups\(el\)/);
    assert.match(leer('src/js/dashboard.js'), /page:\s*'backups'[\s\S]*?Copias de seguridad/);
    const sw = leer('src/sw.js');
    assert.match(sw, /const CACHE_NAME = 'gn-encuestas-v1011';/);
    assert.match(sw, /'\.\/js\/dashboard-backups\.js'/);
  });

  it('queda fuera del rol coordinador (solo admin)', () => {
    const dash = leer('src/js/dashboard.js');
    const m = dash.match(/coordinador:\s*\[([^\]]*)\]/);
    assert.ok(m, 'lista de páginas de coordinador');
    assert.ok(!/['"]backups['"]/.test(m[1]), 'coordinador no debe incluir backups');
    for (const rol of ['coordinador', 'voluntario', 'tesoreria', 'consulta', 'sin_acceso', 'usuario']) {
      Dashboard.userProfile = { role: rol };
      assert.equal(Dashboard.puedeAccederPagina('backups'), false, rol);
    }
    Dashboard.userProfile = { role: 'admin' };
    assert.equal(Dashboard.puedeAccederPagina('backups'), true, 'admin');
  });

  it('un rol sin permiso no llama al endpoint', async () => {
    let llamadas = 0;
    const d = dashboardFake({ puedeAccederPagina: () => false });
    const el = { innerHTML: '' };
    const prevApi = global.API;
    global.API = { getBackups: async () => { llamadas++; return { data: [] }; } };
    try {
      await d.renderBackups(el);
      assert.equal(el.innerHTML, 'SIN_PERMISO');
      assert.equal(llamadas, 0);
    } finally { global.API = prevApi; }
  });

  it('lista los backups con hora, tamaño, partes y botón de descarga', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    global.Icons = Icons;
    global.API = {
      getBackups: async () => ({
        status: 'success',
        data: [
          {
            id: 'man-2', nombre: 'backup-bbdd-2026-12-18_11-30-00.zip', generado_en: '18/12/2026 11:30', tamano: 2048,
            contenido: { hojas: 12, archivos: 340, carpetas: 25 }, errores_count: 2, aviso: 'Backup generado con 2 aviso(s).',
            partes: [
              { id: 'p-1', nombre: 'backup-bbdd-2026-12-18_11-30-00-part001.zip', tamano: 1024 },
              { id: 'p-2', nombre: 'backup-bbdd-2026-12-18_11-30-00-part002.zip', tamano: 1024 }
            ]
          },
          { id: 'zip-1', nombre: 'backup-bbdd-2026-12-17.zip', generado_en: '17/12/2026 00:00', tamano: 1024, partes: [{ id: 'zip-1', nombre: 'backup-bbdd-2026-12-17.zip', tamano: 1024 }] }
        ]
      })
    };
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-lista' ? cont : null };
    const d = dashboardFake();
    try {
      await d.renderBackups(el);
      assert.match(el.innerHTML, /Copias de seguridad/);
      assert.match(el.innerHTML, /data-action="generarBackup"/);
      assert.match(el.innerHTML, /data-action="recargarBackups"/);
      assert.match(el.innerHTML, /id="backups-progreso"/);
      assert.match(cont.innerHTML, /backup-bbdd-2026-12-18_11-30-00\.zip/);
      assert.match(cont.innerHTML, /18\/12\/2026 11:30/);
      assert.match(cont.innerHTML, /2 partes/);
      assert.match(cont.innerHTML, /12 hojas · 340 archivos · 25 carpetas/);
      assert.match(cont.innerHTML, /Con avisos \(2\)/);
      assert.match(cont.innerHTML, /data-action="descargarBackupParte" data-arg0="man-2" data-arg1="0"/);
      assert.match(cont.innerHTML, /data-action="descargarBackup" data-arg0="man-2"/);
      assert.match(cont.innerHTML, /data-action="eliminarBackup" data-arg0="man-2"/);
      assert.match(cont.innerHTML, /Descargar todo/);
      assert.match(cont.innerHTML, /Eliminar/);
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
    }
  });

  it('«Descargar» pide la parte por fragmentos al backend y la recompone sin enlazar a Drive', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    const prevDoc = global.document;
    global.Icons = Icons;
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-lista' ? cont : null };
    global.document = { getElementById: (id) => id === 'page-backups' ? el : null };
    const pedidos = [];
    let descargado = null;
    const chunks = [[0x50, 0x4b, 0x03, 0x04], [0x00, 0x01, 0x02, 0x03]];
    global.API = {
      descargarBackup: async (id, offset) => {
        pedidos.push({ id, offset });
        if (offset === 0) {
          return { status: 'success', data: { nombre: 'backup-bbdd-2026-12-18.zip', mime: 'application/zip', size: 8, offset: 0, length: 4, next_offset: 4, eof: false, base64: Buffer.from(chunks[0]).toString('base64') } };
        }
        return { status: 'success', data: { nombre: 'backup-bbdd-2026-12-18.zip', mime: 'application/zip', size: 8, offset: 4, length: 4, next_offset: 8, eof: true, base64: Buffer.from(chunks[1]).toString('base64') } };
      }
    };
    const d = dashboardFake({
      _backups: [{ id: 'man-1', nombre: 'backup-bbdd-2026-12-18.zip', generado_en: '18/12/2026 11:30', tamano: 8, partes: [{ id: 'part-1', nombre: 'backup-bbdd-2026-12-18-part001.zip', tamano: 8 }] }],
      _backupDescargarBlob: (blob, nombre) => { descargado = { blob, nombre }; }
    });
    try {
      await d.descargarBackup('man-1');
      assert.deepEqual(pedidos, [{ id: 'part-1', offset: 0 }, { id: 'part-1', offset: 4 }]);
      assert.ok(descargado && descargado.blob instanceof Blob);
      assert.equal(descargado.blob.size, 8);
      assert.equal(descargado.nombre, 'backup-bbdd-2026-12-18.zip');
      assert.equal(d._backupDescargando, '');
      assert.equal(d._snack.tipo, 'success');
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
      global.document = prevDoc;
    }
  });

  it('«Descargar todo» une las partes en un solo ZIP con carpetas y archivos, sin ZIP dentro', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    const prevDoc = global.document;
    global.Icons = Icons;
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-lista' ? cont : null };
    global.document = { getElementById: (id) => id === 'page-backups' ? el : null };
    const pedidos = [];
    const parteZip = zipPrueba([
      { nombre: 'BBDD/Animales/foto.jpg', datos: Buffer.from('foto-jpg') },
      { nombre: 'BBDD/notas.txt', datos: Buffer.from('hola') }
    ]);
    const directa = Buffer.from('%PDF-1.4 documento');
    global.API = {
      descargarBackup: async (id, offset) => {
        pedidos.push({ id, offset });
        const buf = id === 'part-1' ? parteZip : directa;
        const mime = id === 'part-1' ? 'application/zip' : 'application/pdf';
        return { status: 'success', data: { nombre: id === 'part-1' ? 'backup-part001.zip' : 'backup-part002-doc.pdf', mime, size: buf.length, offset: 0, next_offset: buf.length, eof: true, base64: buf.toString('base64') } };
      }
    };
    let descargado = null;
    const d = dashboardFake({
      _backups: [{ id: 'man-1', nombre: 'backup.zip', generado_en: '18/12/2026 11:30', tamano: 100, partes: [
        { id: 'part-1', nombre: 'backup-part001.zip', tamano: parteZip.length, mime: 'application/zip', tipo: 'zip' },
        { id: 'part-2', nombre: 'backup-part002-doc.pdf', tamano: directa.length, mime: 'application/pdf', tipo: 'directo', ruta: 'BBDD/docs/doc.pdf' }
      ] }],
      _backupDescargarBlob: (blob, nombre) => { descargado = { blob, nombre }; }
    });
    try {
      await d.descargarBackup('man-1');
      assert.deepEqual(pedidos, [{ id: 'part-1', offset: 0 }, { id: 'part-2', offset: 0 }]);
      assert.ok(descargado && descargado.blob instanceof Blob);
      assert.equal(descargado.nombre, 'backup.zip');
      assert.equal(d._backupDescargando, '');
      assert.equal(d._backupDescargaProgreso, null);
      assert.equal(d._snack.tipo, 'success');
      assert.match(d._snack.msg, /Descarga iniciada: backup\.zip/);
      const bytes = new Uint8Array(await descargado.blob.arrayBuffer());
      const entradas = await mod._backupLeerZip(bytes);
      const porNombre = Object.fromEntries(entradas.map(e => [e.nombre, Buffer.from(e.datos).toString('utf8')]));
      assert.equal(porNombre['BBDD/Animales/foto.jpg'], 'foto-jpg');
      assert.equal(porNombre['BBDD/notas.txt'], 'hola');
      assert.equal(porNombre['BBDD/docs/doc.pdf'], '%PDF-1.4 documento');
      assert.ok(entradas.some(e => e.nombre === 'BBDD/' && e.esCarpeta), 'incluye las carpetas');
      assert.ok(!entradas.some(e => /\.zip$/i.test(e.nombre)), 'no debe haber partes ZIP dentro del ZIP');
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
      global.document = prevDoc;
    }
  });

  it('una parte directa única se descarga envuelta en un ZIP con su ruta', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    const prevDoc = global.document;
    global.Icons = Icons;
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-lista' ? cont : null };
    global.document = { getElementById: (id) => id === 'page-backups' ? el : null };
    const contenido = Buffer.from('video-grande');
    global.API = {
      descargarBackup: async () => ({ status: 'success', data: { nombre: 'backup-part001-video.mp4', mime: 'video/mp4', size: contenido.length, offset: 0, next_offset: contenido.length, eof: true, base64: contenido.toString('base64') } })
    };
    let descargado = null;
    const d = dashboardFake({
      _backups: [{ id: 'man-2', nombre: 'backup-video.zip', partes: [{ id: 'part-1', nombre: 'backup-video-part001-video.mp4', mime: 'video/mp4', tipo: 'directo', ruta: 'BBDD/videos/video.mp4' }] }],
      _backupDescargarBlob: (blob, nombre) => { descargado = { blob, nombre }; }
    });
    try {
      await d.descargarBackup('man-2');
      assert.equal(descargado.nombre, 'backup-video.zip');
      const entradas = await mod._backupLeerZip(new Uint8Array(await descargado.blob.arrayBuffer()));
      const archivo = entradas.find(e => e.nombre === 'BBDD/videos/video.mp4');
      assert.ok(archivo, 'el archivo va dentro de su carpeta');
      assert.equal(Buffer.from(archivo.datos).toString('utf8'), 'video-grande');
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
      global.document = prevDoc;
    }
  });

  it('«Eliminar» pregunta antes y cancelar no llama al backend', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    const prevDoc = global.document;
    global.Icons = Icons;
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-lista' ? cont : null };
    global.document = { getElementById: (id) => id === 'page-backups' ? el : null };
    let llamadas = 0;
    let pregunta = null;
    global.API = { eliminarBackup: async () => { llamadas++; return { status: 'success' }; } };
    const d = dashboardFake({
      _backups: [{ id: 'man-1', nombre: 'backup-bbdd-2026-12-18.zip', partes: [{ id: 'p-1' }] }],
      _confirm: async (msg, title, okLabel) => { pregunta = { msg, title, okLabel }; return false; }
    });
    try {
      await d.eliminarBackup('man-1');
      assert.ok(pregunta, 'debe pedir confirmación');
      assert.match(pregunta.msg, /backup-bbdd-2026-12-18\.zip/);
      assert.equal(pregunta.title, 'Eliminar copia de seguridad');
      assert.equal(pregunta.okLabel, 'Eliminar');
      assert.equal(llamadas, 0, 'cancelar no llama al backend');
      assert.equal(d._backups.length, 1);
      assert.equal(d._backupEliminando, undefined);
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
      global.document = prevDoc;
    }
  });

  it('«Eliminar» confirmado borra en backend, quita la fila y avisa', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    const prevDoc = global.document;
    global.Icons = Icons;
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-lista' ? cont : null };
    global.document = { getElementById: (id) => id === 'page-backups' ? el : null };
    const pedidos = [];
    global.API = {
      eliminarBackup: async (id) => { pedidos.push(id); return { status: 'success', data: { id } }; }
    };
    const d = dashboardFake({
      _backups: [
        { id: 'man-1', nombre: 'backup-bbdd-2026-12-18.zip', partes: [{ id: 'p-1' }] },
        { id: 'man-2', nombre: 'backup-bbdd-2026-12-17.zip', partes: [] }
      ],
      _confirm: async () => true
    });
    try {
      await d.eliminarBackup('man-1');
      assert.deepEqual(pedidos, ['man-1']);
      assert.deepEqual(d._backups.map((x) => x.id), ['man-2']);
      assert.equal(d._backupEliminando, '');
      assert.equal(d._snack.tipo, 'success');
      assert.match(d._snack.msg, /eliminada/i);
      assert.match(cont.innerHTML, /backup-bbdd-2026-12-17\.zip/);
      assert.doesNotMatch(cont.innerHTML, /backup-bbdd-2026-12-18\.zip/);
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
      global.document = prevDoc;
    }
  });

  it('muestra el progreso de generación y de descarga en el panel', () => {
    const prevDoc = global.document;
    const progBox = { hidden: true, innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-progreso' ? progBox : null };
    global.document = { getElementById: (id) => id === 'page-backups' ? el : null };
    try {
      const d = dashboardFake({
        _backupGenerando: true,
        _backupProgreso: { fase: 'empaquetado', porcentaje: 50, entradas: 10, procesadas: 5, partes: 1 }
      });
      d._backupPintarProgreso();
      assert.equal(progBox.hidden, false);
      assert.match(progBox.innerHTML, /Empaquetando la copia/);
      assert.match(progBox.innerHTML, /5\/10 entradas/);
      assert.match(progBox.innerHTML, /50 %/);
      assert.match(progBox.innerHTML, /role="progressbar"/);
      d._backupGenerando = false;
      d._backupDescargando = 'man-1';
      d._backupDescargaProgreso = { id: 'man-1', parte: 2, partes: 3, porcentaje: 40 };
      d._backupPintarProgreso();
      assert.equal(progBox.hidden, false);
      assert.match(progBox.innerHTML, /parte 2 de 3/);
      assert.match(progBox.innerHTML, /40 %/);
      d._backupDescargando = '';
      d._backupDescargaProgreso = null;
      d._backupPintarProgreso();
      assert.equal(progBox.hidden, true);
      assert.equal(progBox.innerHTML, '');
    } finally {
      global.document = prevDoc;
    }
  });

  it('«Generar backup» pide pasos hasta completar y añade el nuevo item', async () => {
    const prevApi = global.API;
    const prevIcons = global.Icons;
    const prevDoc = global.document;
    global.Icons = Icons;
    const btn = { disabled: false, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, innerHTML: '' };
    const cont = { innerHTML: '' };
    const el = { innerHTML: '', querySelector: (s) => s === '#backups-lista' ? cont : (s === '[data-action="generarBackup"]' ? btn : null) };
    global.document = { getElementById: (id) => id === 'page-backups' ? el : null };
    let pasos = 0;
    global.API = {
      getBackups: async () => ({ data: [] }),
      generarBackup: async () => ({
        status: 'success',
        data: { job: 'job-1', estado: 'generando', progreso: { fase: 'inventario', porcentaje: 0 } }
      }),
      pasoBackup: async (job) => {
        assert.equal(job, 'job-1');
        pasos++;
        if (pasos === 1) {
          return { status: 'success', data: { job: 'job-1', estado: 'generando', progreso: { fase: 'empaquetado', porcentaje: 50, partes: 1 } } };
        }
        return {
          status: 'success',
          data: {
            job: 'job-1', estado: 'completo', aviso: '',
            item: { id: 'man-nuevo', nombre: 'backup-bbdd-2026-12-18_12-05-00.zip', generado_en: '18/12/2026 12:05', tamano: 4096, partes: [{ id: 'p-1', nombre: 'backup-bbdd-2026-12-18_12-05-00-part001.zip', tamano: 4096 }] }
          }
        };
      }
    };
    const d = dashboardFake({ _backups: [{ id: 'zip-viejo', nombre: 'backup-bbdd-2026-12-17.zip', generado_en: '17/12/2026 00:00', tamano: 1000, partes: [{ id: 'zip-viejo', nombre: 'backup-bbdd-2026-12-17.zip', tamano: 1000 }] }] });
    try {
      await d.generarBackup();
      assert.equal(pasos, 2);
      assert.match(cont.innerHTML, /backup-bbdd-2026-12-18_12-05-00\.zip/);
      assert.match(cont.innerHTML, /18\/12\/2026 12:05/);
      assert.match(cont.innerHTML, /data-action="descargarBackup" data-arg0="man-nuevo"/);
      assert.match(cont.innerHTML, /backup-bbdd-2026-12-17\.zip/);
      assert.equal(d._backups[0].id, 'man-nuevo');
      assert.equal(d._backupGenerando, false);
      assert.equal(btn.disabled, false);
      assert.equal(d._snack.msg, 'Backup generado');
      assert.equal(d._snack.tipo, 'success');
    } finally {
      global.API = prevApi;
      global.Icons = prevIcons;
      global.document = prevDoc;
    }
  });
});
