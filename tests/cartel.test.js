/**
 * Cartel de adopción (Ayuntamiento de Irun).
 *
 * Carga `apps-script/CartelConfig.gs` y `apps-script/Cartel.gs` reales en un
 * contexto aislado y ejercita la lógica pura y el renderizado con Drive y
 * Slides simulados: nombre de archivo, casillas visibles y recolocadas, icono
 * del tipo, foto con recorte, sustitución del PDF existente y rechazo de todo
 * lo que no sea un animal del Ayuntamiento.
 *
 * No sustituye a la prueba con la plantilla real (un test no puede abrir una
 * Presentación de Google): fija el contrato para que un cambio no rompa el
 * cartel en silencio.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const FICHEROS = ['CartelConfig.gs', 'Cartel.gs'].map(f => path.join(RAIZ, 'apps-script', f));
if (!FICHEROS.every(f => fs.existsSync(f))) {
  const { test } = require('node:test');
  test('backend del cartel no disponible (omitido)', { skip: true }, () => {});
  return;
}

/** Drive + Slides simulados, con registro de lo que se hace. */
function entorno(opciones = {}) {
  const o = opciones;
  const log = [];
  const archivos = new Map();
  const carpetas = new Map();
  let seq = 0;

  const nuevoBlob = (nombre, mime) => ({
    _nombre: nombre,
    _mime: mime || '',
    getName() { return this._nombre; },
    setName(n) { this._nombre = n; return this; },
    getBytes() { return new Array(o.bytes != null ? o.bytes : 1024); }
  });

  function nuevoArchivo(datos) {
    const f = {
      id: 'file' + (++seq),
      nombre: datos.nombre,
      mime: datos.mime || 'image/jpeg',
      trashed: false,
      contenido: null,
      getId() { return this.id; },
      getName() { return this.nombre; },
      getMimeType() { return this.mime; },
      getBlob() { return nuevoBlob(this.nombre); },
      getLastUpdated() { return this.fecha || '2026-12-01T00:00:00Z'; },
      getUrl() { return 'https://drive.example/' + this.id; },
      setTrashed(v) { this.trashed = !!v; log.push('trash:' + this.id); },
      setContent(b) { this.contenido = b; log.push('setContent:' + this.id); },
      setName(n) { this.nombre = n; },
      setSharing() { log.push('compartir:' + this.id); },
      makeCopy(nombre) {
        const copia = nuevoArchivo({ nombre: nombre, mime: 'application/vnd.google-apps.presentation' });
        log.push('copia:' + copia.id);
        return copia;
      },
      // Solo se usa para exportar el cartel a PDF; para convertir un .pptx no sirve.
      getAs(tipo) {
        log.push('exportar:' + tipo);
        return nuevoBlob(this.nombre + '.pdf', 'application/pdf');
      }
    };
    archivos.set(f.id, f);
    return f;
  }

  function nuevaCarpeta(id) {
    const c = {
      id: id,
      archivos: [],
      getId() { return this.id; },
      getName() { return 'Carteles'; },
      getUrl() { return 'https://drive.example/folder/' + this.id; },
      getFilesByName(nombre) {
        const lista = this.archivos.filter(a => a.nombre === nombre);
        let i = 0;
        return { hasNext: () => i < lista.length, next: () => lista[i++] };
      },
      createFile(blob) {
        const f = nuevoArchivo({ nombre: blob && blob.getName ? blob.getName() : 'archivo', mime: (blob && blob._mime) || 'application/pdf' });
        this.archivos.push(f);
        log.push('createFile:' + f.id);
        return f;
      }
    };
    carpetas.set(id, c);
    return c;
  }

  function nuevoElemento(titulo, extra) {
    const el = {
      _titulo: titulo,
      removido: false,
      getTitle() { return this._titulo; },
      getText() { return this._texto || ''; },
      getChildren() { return []; },
      remove() { this.removido = true; log.push('remove:' + this._titulo); },
      setLeft(v) { this.izquierda = v; },
      setTop(v) { this.arriba = v; },
      getLeft() { return this.izquierda || 0; },
      getTop() { return this.arriba || 0; },
      getWidth() { return this._ancho || 193.3; },
      getHeight() { return this._alto || 40.75; },
      getObjectId() { return 'obj-' + titulo; },
      getCropProperties() {
        return {
          getLeftOffset: () => 0,
          getRightOffset: () => 0.2,
          getTopOffset: () => 0.1,
          getBottomOffset: () => 0.1
        };
      },
      replaceWithImage(blob, crop) { this.foto = blob; this.recorte = crop; log.push('foto:' + titulo); return this; }
    };
    return Object.assign(el, extra || {});
  }

  const elementos = [
    nuevoElemento('NOMBRE', { _texto: '{{NOMBRE}}' }),
    nuevoElemento('CELDA_REFERENCIA'),
    nuevoElemento('CELDA_SEXO'),
    nuevoElemento('CELDA_TIPO'),
    nuevoElemento('CELDA_RAZA'),
    nuevoElemento('FOTO', { _ancho: 300, _alto: 400 }),
    nuevoElemento('ICONO_PERRO'),
    nuevoElemento('ICONO_GATO'),
    nuevoElemento('ICONO_OTRO')
  ];
  // Diseño alternativo: el marco de la foto se marca con el texto «{{FOTO}}»
  // en vez de con el alt-text «FOTO».
  if (o.fotoPorTexto) {
    const iFoto = elementos.findIndex(e => e._titulo === 'FOTO');
    elementos[iFoto] = nuevoElemento('', { _texto: '{{FOTO}}' });
  }
  const reemplazos = [];
  const presentacion = {
    replaceAllText(encuentra, pon) { reemplazos.push([encuentra, pon]); },
    saveAndClose() { log.push('saveAndClose'); },
    getPageWidth() { return 595.32; },
    getPageHeight() { return 841.92; },
    getSlides() { return [{ getPageElements: () => elementos }]; }
  };

  const carpeta = nuevaCarpeta('carpeta1');
  const foto = nuevoArchivo({ nombre: 'foto.jpg', mime: o.mimeFoto || 'image/jpeg' });
  const plantilla = nuevoArchivo({ nombre: 'plantilla', mime: o.origenMime || 'application/vnd.google-apps.presentation' });

  // Cadena …/Animales/<Nombre - id>/fotos, como la crea `carpetaAnimalMedia`.
  const iter = (lista) => { let i = 0; return { hasNext: () => i < lista.length, next: () => lista[i++] }; };
  let fotoBbdd = null;
  if (o.bbdd) {
    fotoBbdd = nuevoArchivo({ nombre: 'junior.jpg', mime: 'image/jpeg' });
    const fotos = { getFiles: () => iter([fotoBbdd]), getFoldersByName: () => iter([]) };
    const ficha = { getFoldersByName: (n) => iter(n === 'fotos' ? [fotos] : []) };
    const deAnimales = { getFoldersByName: () => iter([ficha]) };
    carpetas.set('bbdd1', { getName: () => 'BBDD', getFoldersByName: () => iter([deAnimales]) });
  }

  const DriveApp = {
    Access: { ANYONE_WITH_LINK: 'anyone' },
    Permission: { VIEW: 'view' },
    getFileById(id) {
      if (!archivos.has(id)) throw new Error('no existe ' + id);
      return archivos.get(id);
    },
    createFile(blob) {
      const f = nuevoArchivo({ nombre: blob && blob.getName ? blob.getName() : 'archivo', mime: (blob && blob._mime) || 'application/pdf' });
      log.push('createFile:' + f.id);
      return f;
    },
    getFolderById(id) {
      if (!carpetas.has(id)) throw new Error('no existe ' + id);
      return carpetas.get(id);
    }
  };

  const contexto = {
    CONFIG: {
      CAR: '',
      sheets: { animales: { sheetId: 'x', sheetName: 'Animales' } }
    },
    Logger: { log: () => {} },
    DriveApp: DriveApp,
    SlidesApp: { openById: () => presentacion },
    ScriptApp: { getOAuthToken: () => 'token-de-prueba' },
    Utilities: {
      base64Decode: (texto) => {
        if (String(texto).indexOf('malo') !== -1) throw new Error('base64 inválido');
        return new Array(256).fill(0);
      },
      newBlob: (bytes, mime, nombre) => nuevoBlob(nombre, mime)
    },
    PropertiesService: {
      _props: {},
      getScriptProperties() {
        const props = this._props;
        return {
          setProperty(k, v) { props[k] = String(v); },
          getProperty(k) { return Object.prototype.hasOwnProperty.call(props, k) ? props[k] : null; }
        };
      }
    },
    UrlFetchApp: {
      fetch(url, params) {
        log.push('fetch:' + url);
        const r = (o.responderFetch && o.responderFetch(url, params)) || { codigo: 200, body: {} };
        return {
          getResponseCode: () => r.codigo,
          getContentText: () => JSON.stringify(r.body || {})
        };
      }
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    }
  };
  vm.createContext(contexto);
  for (const f of FICHEROS) {
    vm.runInContext(fs.readFileSync(f, 'utf8'), contexto, { filename: path.basename(f) });
  }
  contexto.CONFIG.CARTEL_PLANTILLA_ID = plantilla.id;
  contexto.CONFIG.CARTEL_CARPETA_ID = carpeta.id;
  if (o.bbdd) contexto.CONFIG.DRIVE_ANIMALES_FOLDER_ID = 'bbdd1';

  return { ctx: contexto, log, elementos, reemplazos, archivos, carpeta, foto, fotoBbdd, plantilla, presentacion, nuevoArchivo, nuevoBlob };
}

function animal(extra) {
  return Object.assign({
    id: 'ani1',
    nombre: 'Junior',
    especie: 'Perro',
    raza: 'Pit Bull Terrier',
    sexo: 'Macho',
    referencia: '16790',
    contrato_ayuntamiento: true,
    foto_drive_id: ''
  }, extra || {});
}

describe('cartel · lógica pura', () => {
  it('reconoce al Ayuntamiento con las mismas formas que el panel', () => {
    const { ctx } = entorno();
    for (const v of [true, 1, '1', 'TRUE', 'true', 'SI', 'Si', 'si']) {
      assert.equal(ctx.cartelEsAyuntamiento({ contrato_ayuntamiento: v }), true, String(v));
    }
    for (const v of [false, 0, '', null, undefined, 'no', '0']) {
      assert.equal(ctx.cartelEsAyuntamiento({ contrato_ayuntamiento: v }), false, String(v));
    }
  });

  it('elige el icono por especie', () => {
    const { ctx } = entorno();
    assert.equal(ctx.cartelIcono('Perro'), 'PERRO');
    assert.equal(ctx.cartelIcono(' gato '), 'GATO');
    assert.equal(ctx.cartelIcono('Conejo'), 'OTRO');
    assert.equal(ctx.cartelIcono(''), 'OTRO');
  });

  it('nombra el archivo [Referencia]_[Nombre].pdf', () => {
    const { ctx } = entorno();
    assert.equal(ctx.cartelNombreArchivo(animal()), '16790_Junior.pdf');
    assert.equal(ctx.cartelNombreArchivo(animal({ referencia: '' })), 'SIN-REF_Junior.pdf');
    assert.equal(ctx.cartelNombreArchivo(animal({ nombre: 'Zeus y Hera' })), '16790_Zeus y Hera.pdf');
    assert.equal(ctx.cartelNombreArchivo(animal({ nombre: 'A/B:C*D' })), '16790_A B C D.pdf');
    const largo = ctx.cartelNombreArchivo(animal({ nombre: 'x'.repeat(300) }));
    assert.ok(largo.endsWith('.pdf'));
    assert.ok(largo.length <= 124, 'el nombre se recorta: ' + largo.length);
  });

  it('baja el cuerpo del nombre cuando no cabe', () => {
    const { ctx } = entorno();
    assert.equal(ctx.cartelTamanoNombre('Junior'), 36);
    assert.ok(ctx.cartelTamanoNombre('Gatitos en adopción') < 36);
    assert.equal(ctx.cartelTamanoNombre('x'.repeat(80)), 20);
  });

  it('marca qué casillas tienen dato y las imprime en mayúsculas', () => {
    const { ctx } = entorno();
    const celdas = ctx.cartelCeldas(animal({ referencia: '', raza: ' mestizo ' }));
    const porClave = {};
    celdas.forEach(c => { porClave[c.clave] = c; });
    assert.equal(porClave.referencia.visible, false);
    assert.equal(porClave.sexo.valor, 'MACHO');
    assert.equal(porClave.tipo.valor, 'PERRO');
    assert.equal(porClave.raza.valor, 'MESTIZO');
    assert.equal(porClave.raza.visible, true);
  });

  it('coloca las casillas visibles en rejilla y sin huecos', () => {
    const { ctx } = entorno();
    const plan = ctx.cartelPlan(animal({ referencia: '' }));
    assert.equal(plan.visibles.length, 3);
    const orden = plan.visibles.map(c => c.clave);
    // Array del contexto del vm: se compara como texto, no por prototipo.
    assert.equal(orden.join(','), 'sexo,tipo,raza');
    // Primera fila: sexo | tipo; segunda: raza, en la columna izquierda.
    assert.equal(plan.visibles[0].izquierda, 104.2);
    assert.equal(plan.visibles[1].izquierda, 104.2 + 193.3);
    assert.equal(plan.visibles[2].izquierda, 104.2);
    assert.ok(plan.visibles[2].arriba > plan.visibles[0].arriba);
  });

  it('encuentra el id de la foto en el campo o en la URL de Drive', () => {
    const { ctx } = entorno();
    assert.equal(ctx.cartelFotoId({ foto_drive_id: 'abc123456789' }), 'abc123456789');
    assert.equal(ctx.cartelFotoId({ foto: 'https://drive.google.com/thumbnail?id=xyz987654321&sz=w800' }), 'xyz987654321');
    assert.equal(ctx.cartelFotoId({ foto_url: 'https://drive.google.com/file/d/AAA111bbb222/view' }), 'AAA111bbb222');
    assert.equal(ctx.cartelFotoId({}), '');
  });
});

describe('cartel · validación', () => {
  it('rechaza lo que no es un animal del Ayuntamiento', () => {
    const { ctx } = entorno();
    assert.throws(
      () => ctx.cartelValidar(animal({ contrato_ayuntamiento: false }), ctx.cartelConfig()),
      /solo se genera para animales del Ayuntamiento/
    );
  });

  it('rechaza un animal sin foto antes de tocar Drive', () => {
    const { ctx, log } = entorno();
    assert.throws(() => ctx.generarCartelAdopcion(animal()), /no tiene foto principal/);
    assert.deepEqual(log, []);
  });

  it('rechaza la falta de plantilla o carpeta', () => {
    const { ctx } = entorno();
    const cfg = ctx.cartelConfig();
    assert.throws(() => ctx.cartelValidar(animal(), Object.assign({}, cfg, { plantillaId: '' })), /plantilla/);
    assert.throws(() => ctx.cartelValidar(animal(), Object.assign({}, cfg, { carpetaId: '' })), /carpeta/);
  });

  it('no copia la plantilla si el animal no es del Ayuntamiento', () => {
    const { ctx, log } = entorno();
    assert.throws(() => ctx.generarCartelAdopcion(animal({ contrato_ayuntamiento: false })), /Ayuntamiento/);
    assert.ok(!log.some(l => l.indexOf('copia:') === 0));
  });
});

describe('cartel · renderizado', () => {
  it('genera el PDF, sustituye textos, quita huecos y recorta la foto', () => {
    const { ctx, log, elementos, reemplazos, carpeta, foto } = entorno();
    const r = ctx.generarCartelAdopcion(animal({ foto_drive_id: foto.id, referencia: '' }));

    assert.equal(r.nombre, 'SIN-REF_Junior.pdf');
    assert.equal(r.reemplazado, false);
    assert.ok(r.url.indexOf('https://drive.example/') === 0);

    // Textos.
    const mapa = {};
    reemplazos.forEach(([k, v]) => { mapa[k] = v; });
    assert.equal(mapa['{{NOMBRE}}'], 'Junior');
    assert.equal(mapa['{{SEXO}}'], 'MACHO');
    assert.equal(mapa['{{TIPO}}'], 'PERRO');
    assert.equal(mapa['{{RAZA}}'], 'PIT BULL TERRIER');
    assert.equal(mapa['{{REFERENCIA}}'], '');

    // Casilla vacía fuera y las demás recolocadas.
    assert.equal(elementos.find(e => e._titulo === 'CELDA_REFERENCIA').removido, true);
    assert.equal(elementos.find(e => e._titulo === 'CELDA_SEXO').izquierda, 104.2);
    assert.equal(elementos.find(e => e._titulo === 'CELDA_TIPO').izquierda, 104.2 + 193.3);

    // Icono del tipo: se queda el perro.
    assert.equal(elementos.find(e => e._titulo === 'ICONO_PERRO').removido, false);
    assert.equal(elementos.find(e => e._titulo === 'ICONO_GATO').removido, true);
    assert.equal(elementos.find(e => e._titulo === 'ICONO_OTRO').removido, true);

    // Foto recortada al marco.
    const marco = elementos.find(e => e._titulo === 'FOTO');
    assert.equal(marco.recorte, true);

    // PDF guardado y copia temporal borrada.
    assert.ok(log.some(l => l.indexOf('createFile:') === 0));
    assert.equal(carpeta.archivos.length, 1);
    assert.ok(log.some(l => l.indexOf('trash:') === 0));
    assert.ok(log.some(l => l.indexOf('compartir:') === 0));
  });

  it('encuentra el marco de la foto por su texto «{{FOTO}}» sin alt-text', () => {
    const { ctx, elementos, foto } = entorno({ fotoPorTexto: true });
    const r = ctx.generarCartelAdopcion(animal({ foto_drive_id: foto.id }));
    assert.equal(r.nombre, '16790_Junior.pdf');
    const marco = elementos.find(e => e._texto === '{{FOTO}}');
    assert.ok(marco.foto, 'la foto se inserta en el marco marcado por texto');
    assert.equal(marco.recorte, true);
  });

  it('vacía la celda entera (rótulo incluido) antes de sustituir el marcador', () => {
    const { ctx, reemplazos, foto } = entorno();
    ctx.generarCartelAdopcion(animal({ foto_drive_id: foto.id, referencia: '' }));
    const claves = reemplazos.map(([k]) => k);
    const iCelda = claves.indexOf('Referencia: {{REFERENCIA}} ');
    const iMarcador = claves.indexOf('{{REFERENCIA}}');
    assert.ok(iCelda !== -1, 'se limpia la celda completa, con su rótulo');
    assert.ok(iCelda < iMarcador, 'la celda se limpia antes de borrar el marcador suelto');
  });

  it('quita el marcador de texto «{{ICONO_TIPO}}» de la plantilla', () => {
    const { ctx, reemplazos, foto } = entorno();
    ctx.generarCartelAdopcion(animal({ foto_drive_id: foto.id }));
    assert.ok(reemplazos.some(([k, v]) => k === '{{ICONO_TIPO}}' && v === ''));
  });

    it('recrea el PDF existente en vez de parchearlo por upload PATCH', () => {
    const { ctx, log, carpeta, foto } = entorno();
    const a = animal({ foto_drive_id: foto.id, referencia: '16790' });
    const r1 = ctx.generarCartelAdopcion(a);
    const primero = carpeta.archivos[0];
    log.length = 0;
    const r2 = ctx.generarCartelAdopcion(a);
    assert.equal(r2.reemplazado, true);
    assert.notEqual(r2.fileId, r1.fileId, 'el PDF recreado usa un id nuevo');
    assert.equal(carpeta.archivos.filter(x => !x.trashed).length, 1, 'queda un solo PDF visible');
    assert.equal(primero.trashed, true, 'el PDF anterior se retira a papelera');
    assert.ok(log.some(l => l.indexOf('createFile:') === 0), 'crea un PDF nuevo');
  });

it('rechaza una foto en WebP antes de exportar', () => {
    const { ctx, foto } = entorno({ mimeFoto: 'image/webp' });
    assert.throws(
      () => ctx.generarCartelAdopcion(animal({ foto_drive_id: foto.id })),
      /formato que el cartel no admite/
    );
  });
});

describe('cartel · diagnóstico de la plantilla', () => {
  it('comprueba la rejilla real de las casillas antes de recolocarlas', () => {
    const { ctx, elementos } = entorno();
    const pos = (titulo, izq, arr) => {
      const el = elementos.find(e => e._titulo === titulo);
      el.setLeft(izq);
      el.setTop(arr);
    };
    pos('CELDA_REFERENCIA', 104.2, 221.6);
    pos('CELDA_SEXO', 297.5, 221.6);
    pos('CELDA_TIPO', 104.2, 262.35);
    pos('CELDA_RAZA', 297.5, 262.35);

    const bien = ctx.diagnosticoCartel();
    assert.equal(bien.datos.rejilla.ok, true, JSON.stringify(bien.datos.rejilla));

    elementos.find(e => e._titulo === 'CELDA_SEXO').setLeft(340);
    const mal = ctx.diagnosticoCartel();
    assert.equal(mal.datos.rejilla.ok, false);
    assert.ok(mal.datos.rejilla.problemas.some(p => /CELDA_SEXO/.test(p)), mal.datos.rejilla.problemas.join(' | '));
  });

  it('avisa cuando faltan los IDs', () => {
    const { ctx } = entorno();
    ctx.CONFIG.CARTEL_PLANTILLA_ID = '';
    ctx.CONFIG.CARTEL_CARPETA_ID = '';
    const r = ctx.diagnosticoCartel();
    assert.equal(r.ok, false);
    assert.ok(r.problemas.some(p => /PLANTILLA_ID/.test(p)));
    assert.ok(r.problemas.some(p => /CARPETA_ID/.test(p)));
  });
});

describe('cartel · foto desde la carpeta BBDD', () => {
  it('usa la foto de la carpeta del animal cuando la ficha no tiene foto_drive_id', () => {
    const { ctx, elementos, fotoBbdd } = entorno({ bbdd: true });
    assert.equal(ctx.cartelArchivoFoto(animal()).getId(), fotoBbdd.id);
    const r = ctx.generarCartelAdopcion(animal());
    assert.equal(r.nombre, '16790_Junior.pdf');
    assert.equal(elementos.find(e => e._titulo === 'FOTO').recorte, true);
  });

  it('sin foto en la ficha ni en la carpeta no copia la plantilla', () => {
    const { ctx, log } = entorno({ bbdd: true });
    ctx.CONFIG.DRIVE_ANIMALES_FOLDER_ID = '';
    assert.throws(() => ctx.generarCartelAdopcion(animal()), /no tiene foto principal/);
    assert.ok(!log.some(l => l.indexOf('copia:') === 0));
  });

  it('nombra la carpeta del animal igual que carpetaAnimalMedia', () => {
    const { ctx } = entorno();
    assert.equal(ctx.cartelNombreCarpetaAnimal(animal()), 'Junior - ani1');
  });
});

describe('cartel · encuadre de la foto', () => {
  it('recorta centrado por defecto y permite dejarla entera', () => {
    const { ctx, elementos, foto } = entorno();
    assert.equal(ctx.cartelRecortaFoto({}), true);
    assert.equal(ctx.cartelRecortaFoto({ encuadre: { modo: 'completo' } }), false);
    ctx.generarCartelAdopcion(animal({ foto_drive_id: foto.id }));
    assert.equal(elementos.find(e => e._titulo === 'FOTO').recorte, true);
    ctx.CARTEL_CONFIG.encuadre.modo = 'completo';
    ctx.generarCartelAdopcion(animal({ foto_drive_id: foto.id }));
    assert.equal(elementos.find(e => e._titulo === 'FOTO').recorte, false);
  });

  it('usa la foto ya recortada que envía el navegador', () => {
    const { ctx, elementos, foto, nuevoBlob, log } = entorno();
    const recorte = nuevoBlob('foto-cartel.jpg', 'image/jpeg');
    const r = ctx.generarCartelAdopcion(animal({ foto_drive_id: foto.id }), false, recorte);
    assert.equal(elementos.find(e => e._titulo === 'FOTO').foto, recorte);
    assert.equal(r.foto_recortada, true);
    assert.ok(!log.some(l => l.indexOf('fetch:') === 0), 'no se toca la API REST de Slides');
  });

  it('sin recorte usa la foto original y lo indica en el resultado', () => {
    const { ctx, foto } = entorno();
    const r = ctx.generarCartelAdopcion(animal({ foto_drive_id: foto.id }));
    assert.equal(r.foto_recortada, false);
  });

  it('mide el marco de la foto en la plantilla', () => {
    const { ctx } = entorno();
    const marco = ctx.cartelMarcoInfo();
    assert.equal(Math.round(marco.ancho), 300);
    assert.equal(Math.round(marco.alto), 400);
    assert.equal(marco.ratio, 0.75);
  });

  it('convierte el recorte base64 en una imagen JPEG', () => {
    const { ctx } = entorno();
    const blob = ctx.cartelBlobRecorte_('data:image/jpeg;base64,AAAA');
    assert.ok(blob);
    assert.equal(blob._mime, 'image/jpeg');
    assert.equal(ctx.cartelBlobRecorte_(''), null);
    assert.throws(() => ctx.cartelBlobRecorte_('malo'), /no es válida/);
  });
});

describe('cartel · plantilla nativa', () => {
  const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

  it('si ya es una Presentación de Google solo hace una copia', () => {
    const { ctx, archivos } = entorno();
    const antes = archivos.size;
    assert.ok(ctx.crearPlantillaCartel());
    assert.equal(archivos.size, antes + 1);
  });

  it('avisa si Drive no convierte el archivo', () => {
    const { ctx } = entorno({ origenMime: PPTX });
    assert.throws(() => ctx.crearPlantillaCartel(), /Guardar como Presentaciones de Google/);
  });

  it('convierte el .pptx con files.copy y no lo intenta con getAs', () => {
    let cuerpo = null;
    const { ctx, archivos, log, nuevoArchivo } = entorno({
      origenMime: PPTX,
      responderFetch: (url, params) => {
        cuerpo = params.payload;
        const f = nuevoArchivo({ nombre: 'Cartel adopción · plantilla', mime: 'application/vnd.google-apps.presentation' });
        return { codigo: 200, body: { id: f.id, mimeType: 'application/vnd.google-apps.presentation', name: f.nombre } };
      }
    });
    const id = ctx.crearPlantillaCartel();
    assert.ok(!log.some(l => l === 'exportar:application/vnd.google-apps.presentation'), 'no pierde el tiempo con getAs');
    assert.ok(log.some(l => /\/copy\?/.test(l)), 'recurre a files.copy');
    const enviado = JSON.parse(cuerpo);
    assert.equal(enviado.mimeType, 'application/vnd.google-apps.presentation');
    assert.ok(archivos.has(id), 'devuelve el id de la copia');
  });

  it('si files.copy falla, pide la conversión manual sin dejar archivos', () => {
    const { ctx, archivos } = entorno({
      origenMime: PPTX,
      responderFetch: () => ({ codigo: 403, body: { error: { message: 'insufficientPermissions' } } })
    });
    assert.throws(() => ctx.crearPlantillaCartel(), /Guardar como Presentaciones de Google/);
    assert.equal(archivos.size, 2, 'solo la foto y la plantilla original');
  });

  it('si la conversión produce algo que no abre, lo aparta y lo dice', () => {
    const { ctx, archivos, nuevoArchivo } = entorno({
      origenMime: PPTX,
      responderFetch: () => {
        const f = nuevoArchivo({ nombre: 'roto', mime: 'application/vnd.google-apps.presentation' });
        return { codigo: 200, body: { id: f.id, mimeType: 'application/vnd.google-apps.presentation' } };
      }
    });
    ctx.SlidesApp.openById = () => { throw new Error('no abre'); };
    assert.throws(() => ctx.crearPlantillaCartel(), /no abre como Presentación de Google/);
    assert.ok([...archivos.values()].some(f => f.trashed === true), 'el archivo roto va a la papelera');
  });

  it('fija una plantilla ya convertida sin volver a convertirla', () => {
    const { ctx } = entorno();
    ctx.CONFIG.CARTEL_PLANTILLA_ID = '';
    assert.equal(ctx.cartelConfig().plantillaId, '');
    assert.equal(ctx.fijarPlantillaCartel('ppt123'), 'ppt123');
    assert.equal(ctx.PropertiesService._props.CARTEL_PLANTILLA_ID, 'ppt123');
    assert.equal(ctx.cartelConfig().plantillaId, 'ppt123', 'la propiedad cubre el Config vacío');
  });

  it('fija la carpeta de carteles en las propiedades del script', () => {
    const { ctx } = entorno();
    ctx.CONFIG.CARTEL_CARPETA_ID = '';
    assert.equal(ctx.cartelConfig().carpetaId, '');
    assert.equal(ctx.fijarCarpetaCartel('carpeta1'), 'carpeta1');
    assert.equal(ctx.PropertiesService._props.CARTEL_CARPETA_ID, 'carpeta1');
    assert.equal(ctx.cartelConfig().carpetaId, 'carpeta1', 'la propiedad cubre el Config vacío');
    assert.throws(() => ctx.fijarCarpetaCartel('no-existe'), /no abre como carpeta/);
  });

  it('no fija un ID que no abre como Presentación', () => {
    const { ctx } = entorno();
    ctx.SlidesApp.openById = () => { throw new Error('not found'); };
    assert.throws(() => ctx.fijarPlantillaCartel('malo'), /no abre como Presentación/);
    assert.equal(ctx.PropertiesService._props.CARTEL_PLANTILLA_ID, undefined);
  });

  it('etiqueta una plantilla pasada por argumento aunque no esté configurada', () => {
    const { ctx } = entorno();
    ctx.CONFIG.CARTEL_PLANTILLA_ID = '';
    delete ctx.PropertiesService._props.CARTEL_PLANTILLA_ID;
    const r = ctx.etiquetarPlantillaCartel('ppt999');
    assert.equal(r.faltan.length, 4, 'la plantilla de prueba no tiene rótulos');
  });

  it('no genera el cartel si la plantilla no tiene {{NOMBRE}}', () => {
    const { ctx, elementos, log, foto } = entorno();
    elementos.splice(elementos.findIndex(e => e._titulo === 'NOMBRE'), 1);
    assert.throws(
      () => ctx.generarCartelAdopcion(animal({ foto_drive_id: foto.id })),
      /marcador \{\{NOMBRE\}\}/
    );
    assert.ok(log.some(l => l.indexOf('trash:') === 0), 'la copia temporal se borra igual');
    assert.ok(!log.some(l => l.indexOf('createFile:') === 0), 'no se guarda ningún PDF');
  });

  it('aplica al nombre el cuerpo calculado para que quepa', () => {
    const { ctx } = entorno();
    const tamanos = [];
    const forma = (texto) => ({
      getText: () => ({
        asString: () => texto,
        getRange: () => ({ getTextStyle: () => ({ setFontSize: (pt) => tamanos.push(pt) }) })
      })
    });
    const pres = { getSlides: () => [{ getShapes: () => [forma('Otra cosa'), forma('Junior')] }] };
    assert.equal(ctx.cartelAjustarNombre(pres, { nombre: 'Junior', nombrePt: 24 }), true);
    assert.deepEqual(tamanos, [24]);
    assert.equal(ctx.cartelAjustarNombre({ getSlides: () => [] }, { nombre: 'Junior', nombrePt: 24 }), false);
  });

  it('prepararCartel encadena conversión, etiquetado y diagnóstico', () => {
    const { ctx } = entorno();
    const r = ctx.prepararCartel();
    assert.equal(r.plantilla, ctx.CONFIG.CARTEL_PLANTILLA_ID);
    assert.equal(r.conversion, 'no hacía falta');
    assert.equal(r.etiquetado.faltan.length, 4, 'la plantilla de prueba no tiene rótulos');
    assert.ok(r.diagnostico, 'devuelve el diagnóstico');
    assert.equal(r.diagnostico.ok, false, 'faltan marcadores en la plantilla de prueba');
  });

  it('etiqueta las cuatro casillas por su rótulo', () => {
    const { ctx, elementos } = entorno();
    elementos.length = 0;
    [['g1', 'Referencia'], ['g2', 'Sexo'], ['g3', 'Tipo'], ['g4', 'Raza']].forEach(([id, texto]) => {
      elementos.push({
        getId: () => id,
        getTitle() { return this.titulo || ''; },
        setTitle(v) { this.titulo = v; },
        getText: () => texto + ':',
        getChildren: () => []
      });
    });
    const r = ctx.etiquetarPlantillaCartel();
    assert.equal(r.ok, true);
    assert.equal(r.etiquetadas.slice().sort().join(','), 'CELDA_RAZA,CELDA_REFERENCIA,CELDA_SEXO,CELDA_TIPO');
    assert.equal(r.faltan.length, 0);
  });

  it('no se salta en silencio dos casillas que caen en el mismo grupo', () => {
    const { ctx, elementos } = entorno();
    elementos.length = 0;
    const el = (id, texto) => ({
      getId: () => id,
      getTitle() { return this.titulo || ''; },
      setTitle(v) { this.titulo = v; },
      getText: () => texto,
      getChildren: () => []
    });
    elementos.push(el('g1', 'Referencia: 16790\nSexo: Macho'));
    elementos.push(el('g2', 'Tipo: Perro'));
    elementos.push(el('g3', 'Raza: Mestizo'));

    const r = ctx.etiquetarPlantillaCartel();
    assert.equal(r.ok, false);
    assert.equal(r.etiquetadas.slice().sort().join(','), 'CELDA_RAZA,CELDA_TIPO');
    assert.equal(elementos[0].titulo, undefined, 'el grupo compartido no se etiqueta');
    assert.ok(r.conflictos.some(c => /Referencia/.test(c) && /Sexo/.test(c)), r.conflictos.join(' | '));
  });
});

describe('cartel · prueba con un animal real', () => {
  it('encuentra por referencia, nombre o id y genera el PDF', () => {
    const { ctx, foto } = entorno();
    ctx.readSheet = () => [
      { id: 'a1', nombre: 'Nico', referencia: '16000', contrato_ayuntamiento: true, foto_drive_id: foto.id, especie: 'Perro' },
      { id: 'a2', nombre: 'Junior', referencia: '16790', contrato_ayuntamiento: true, foto_drive_id: foto.id, especie: 'Perro' }
    ];
    assert.equal(ctx.probarCartel('16790').nombre, '16790_Junior.pdf');
    assert.equal(ctx.probarCartel('nico').nombre, '16000_Nico.pdf');
    assert.equal(ctx.probarCartel('a1').nombre, '16000_Nico.pdf');
    assert.equal(ctx.cartelGenerarDesdeId('16790').nombre, '16790_Junior.pdf', 'el endpoint usa la misma búsqueda');
    assert.throws(() => ctx.probarCartel('99999'), /No encuentro ningún animal/);
  });
});

describe('cartel · rótulos de las casillas', () => {
  it('«Tipo» no casa con «Tipología» ni con «Subtipo»', () => {
    const { ctx } = entorno();
    assert.equal(ctx.cartelRotuloCoincide('Tipo: Perro', 'Tipo'), true);
    assert.equal(ctx.cartelRotuloCoincide('TIPO DE ANIMAL: Perro', 'Tipo'), true);
    assert.equal(ctx.cartelRotuloCoincide('Tipo', 'Tipo:'), true);
    assert.equal(ctx.cartelRotuloCoincide('Tipología: mestizo', 'Tipo'), false);
    assert.equal(ctx.cartelRotuloCoincide('Subtipo: perro', 'Tipo'), false);
    assert.equal(ctx.cartelRotuloCoincide('Tipoloxía', 'Tipo'), false);
    assert.equal(ctx.cartelRotuloCoincide('Raza: mestizo', 'Tipo'), false);
  });

  it('elige la casilla del rótulo y no la que solo se le parece', () => {
    const { ctx } = entorno();
    const el = (id, texto) => ({ getId: () => id, getText: () => texto, getChildren: () => [] });
    const pres = { getSlides: () => [{ getPageElements: () => [el('g1', 'Tipología: mestizo'), el('g2', 'Tipo: Perro')] }] };
    assert.equal(ctx.cartelBuscarPorRotulo(pres, 'Tipo').getId(), 'g2');
  });
});

describe('cartel · rejilla real de las casillas', () => {
  const rejilla = { x: 104.2, y: 221.6, ancho: 193.3, alto: 40.75, columnas: 2, huecoX: 0, huecoY: 0 };
  const casilla = (indice, izquierda, arriba, ancho, alto) => ({
    clave: 'CELDA_' + indice,
    indice: indice,
    izquierda: izquierda,
    arriba: arriba,
    ancho: ancho == null ? 193.3 : ancho,
    alto: alto == null ? 40.75 : alto
  });

  it('da por buena una rejilla que coincide', () => {
    const { ctx } = entorno();
    const r = ctx.cartelRevisarRejilla([
      casilla(0, 104.2, 221.6),
      casilla(1, 297.5, 221.6),
      casilla(2, 104.2, 262.35),
      casilla(3, 297.5, 262.35)
    ], rejilla, 3);
    assert.equal(r.ok, true, r.problemas.join(' | '));
    assert.equal(r.problemas.length, 0);
    assert.equal(r.sugerencia.x, 104.2);
  });

  it('avisa de la casilla desplazada y devuelve lo medido', () => {
    const { ctx } = entorno();
    const r = ctx.cartelRevisarRejilla([
      casilla(0, 104.2, 221.6),
      casilla(1, 320, 221.6),
      casilla(2, 104.2, 262.35),
      casilla(3, 297.5, 262.35)
    ], rejilla, 3);
    assert.equal(r.ok, false);
    assert.ok(r.problemas.some(p => /CELDA_1/.test(p) && /320/.test(p)), r.problemas.join(' | '));
    assert.equal(r.sugerencia.ancho, 193.3);
    assert.equal(r.sugerencia.huecoX, 22.5, 'el hueco real entre columnas');
  });

  it('avisa si las casillas no miden lo que dice la rejilla', () => {
    const { ctx } = entorno();
    const r = ctx.cartelRevisarRejilla([casilla(0, 104.2, 221.6, 150, 40.75)], rejilla, 3);
    assert.equal(r.ok, false);
    assert.ok(r.problemas.some(p => /mide 150/.test(p)), r.problemas.join(' | '));
  });
});

describe('cartel · elección de la foto en la carpeta', () => {
  const archivo = (nombre, fecha, mime) => ({
    getName: () => nombre,
    getId: () => nombre,
    getMimeType: () => mime || 'image/jpeg',
    getLastUpdated: () => fecha
  });
  const carpeta = (lista) => {
    let i = 0;
    return { getFiles: () => ({ hasNext: () => i < lista.length, next: () => lista[i++] }) };
  };

  it('prefiere la portada y, sin ella, la imagen más reciente', () => {
    const { ctx } = entorno();
    const vieja = archivo('junior.jpg', '2026-01-01T00:00:00Z');
    const nueva = archivo('junior-2.jpg', '2026-12-01T00:00:00Z');
    const portada = archivo('Portada.jpg', '2025-01-01T00:00:00Z');

    assert.equal(ctx.cartelPortadaDeCarpeta(carpeta([vieja, nueva])).getName(), 'junior-2.jpg');
    assert.equal(ctx.cartelPortadaDeCarpeta(carpeta([vieja, nueva, portada])).getName(), 'Portada.jpg');
  });

  it('no elige vídeos ni documentos, aunque sean más nuevos', () => {
    const { ctx } = entorno();
    const foto = archivo('junior.jpg', '2026-01-01T00:00:00Z');
    const video = archivo('portada.mp4', '2027-01-01T00:00:00Z', 'video/mp4');
    const pdf = archivo('cartel.pdf', '2027-02-01T00:00:00Z', 'application/pdf');
    assert.equal(ctx.cartelPortadaDeCarpeta(carpeta([video, pdf, foto])).getName(), 'junior.jpg');
    assert.equal(ctx.cartelPortadaDeCarpeta(carpeta([video, pdf])), null);
  });

  it('reconoce el nombre de portada', () => {
    const { ctx } = entorno();
    for (const n of ['portada.jpg', 'Portada (1).PNG', 'portada-perro.jpeg', 'PORTADA.webp', 'portada_2026.png']) {
      assert.equal(ctx.cartelEsPortada(n), true, n);
    }
    for (const n of ['junior.jpg', 'foto-portada.jpg', '', 'portadilla.png', 'portadafinal.jpg']) {
      assert.equal(ctx.cartelEsPortada(n), false, n);
    }
  });
});
