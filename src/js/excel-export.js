/**
 * Generador mínimo de libros Excel (.xlsx) sin dependencias externas.
 * ---------------------------------------------------------------------------
 * Construye un paquete ZIP (método «store», sin compresión) con las partes XML
 * que Excel/LibreOffice necesitan: content types, relaciones, workbook, estilos
 * y una hoja por cada lista. Las celdas de texto viajan como inlineStr, así no
 * hace falta tabla de cadenas compartidas; los números se escriben como `<v>`.
 *
 * Se usa desde el panel para exportar listados (animales, adopciones,
 * acogidas, voluntariado y encuestas) en un .xlsx real, no en CSV.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ExcelExport = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MAX_CELDA = 32767;
  const MAX_NOMBRE_HOJA = 31;

  // ---------- utilidades de texto y XML ----------

  function texto(valor) {
    return valor === undefined || valor === null ? '' : String(valor);
  }

  function utf8(str) {
    const s = texto(str);
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
    const bytes = [];
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else {
        bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return new Uint8Array(bytes);
  }

  function xmlEsc(valor) {
    return texto(valor)
      // Caracteres de control no permitidos en XML 1.0 (se conservan tabulador,
      // salto de línea y retorno de carro).
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function valorCelda(v) {
    if (v === undefined || v === null) return '';
    if (typeof v === 'number') return isFinite(v) ? v : '';
    if (typeof v === 'boolean') return v ? 'Sí' : 'No';
    if (v instanceof Date) return isNaN(v.getTime()) ? '' : v.toISOString();
    if (typeof v === 'object') {
      try { return JSON.stringify(v); } catch (e) { return String(v); }
    }
    const s = String(v);
    return s.length > MAX_CELDA ? s.slice(0, MAX_CELDA) : s;
  }

  function colLetra(indice) {
    let n = indice + 1;
    let out = '';
    while (n > 0) {
      const r = (n - 1) % 26;
      out = String.fromCharCode(65 + r) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  function nombreHojaSeguro(nombre, usados, indice) {
    let s = texto(nombre || ('Hoja' + (indice + 1)))
      .replace(/[\\\/\?\*\[\]:]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^'+|'+$/g, '');
    if (!s) s = 'Hoja' + (indice + 1);
    if (s.length > MAX_NOMBRE_HOJA) s = s.slice(0, MAX_NOMBRE_HOJA).replace(/[\s.]+$/, '');
    const base = s;
    let n = 2;
    while (usados.has(s.toLowerCase())) {
      const suf = ' ' + n++;
      s = base.slice(0, MAX_NOMBRE_HOJA - suf.length) + suf;
    }
    usados.add(s.toLowerCase());
    return s;
  }

  // ---------- ZIP (store, sin compresión) ----------

  const TABLA_CRC = (function () {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = TABLA_CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // Fecha/hora DOS fija y válida (2026-01-01 00:00:00) para que el archivo sea
  // determinista entre descargas y fácil de comparar en pruebas.
  const DOS_TIME = 0;
  const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

  function zip(entradas) {
    const locales = [];
    const centrales = [];
    let offset = 0;
    entradas.forEach(ent => {
      const nombre = utf8(ent.nombre);
      const datos = ent.datos instanceof Uint8Array ? ent.datos : utf8(ent.datos);
      const crc = crc32(datos);
      const local = new Uint8Array(30 + nombre.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8
      lv.setUint16(8, 0, true);      // store
      lv.setUint16(10, DOS_TIME, true);
      lv.setUint16(12, DOS_DATE, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, datos.length, true);
      lv.setUint32(22, datos.length, true);
      lv.setUint16(26, nombre.length, true);
      lv.setUint16(28, 0, true);
      local.set(nombre, 30);
      locales.push(local, datos);

      const central = new Uint8Array(46 + nombre.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true); // versión que creó
      cv.setUint16(6, 20, true); // versión necesaria
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, DOS_TIME, true);
      cv.setUint16(14, DOS_DATE, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, datos.length, true);
      cv.setUint32(24, datos.length, true);
      cv.setUint16(28, nombre.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      central.set(nombre, 46);
      centrales.push(central);
      offset += local.length + datos.length;
    });
    let centralSize = 0;
    centrales.forEach(c => { centralSize += c.length; });
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, centrales.length, true);
    ev.setUint16(10, centrales.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    const total = offset + centralSize + eocd.length;
    const out = new Uint8Array(total);
    let pos = 0;
    locales.forEach(p => { out.set(p, pos); pos += p.length; });
    centrales.forEach(p => { out.set(p, pos); pos += p.length; });
    out.set(eocd, pos);
    return out;
  }

  // ---------- XML del libro ----------

  function normalizarHoja(hoja, indice, usados) {
    const h = hoja || {};
    const nombre = nombreHojaSeguro(h.nombre || h.name, usados, indice);
    let cabeceras = Array.isArray(h.cabeceras) ? h.cabeceras.slice() : null;
    let filas = Array.isArray(h.filas) ? h.filas : [];
    if (!cabeceras) {
      if (Array.isArray(h.rows)) filas = h.rows;
      if (Array.isArray(h.headers)) cabeceras = h.headers.slice();
    }
    // Si las filas vienen como objetos, se pasan a matriz usando las cabeceras.
    if (filas.length && filas[0] && !Array.isArray(filas[0]) && typeof filas[0] === 'object') {
      if (!cabeceras) {
        const keys = [];
        filas.forEach(f => Object.keys(f || {}).forEach(k => { if (!keys.includes(k)) keys.push(k); }));
        cabeceras = keys;
      }
      filas = filas.map(f => (Array.isArray(f) ? f : cabeceras.map(k => (f || {})[k])));
    }
    return { nombre, cabeceras: cabeceras || [], filas: filas.map(f => (Array.isArray(f) ? f : [f])) };
  }

  function hojaXml(hoja) {
    const todas = [];
    if (hoja.cabeceras.length) todas.push(hoja.cabeceras.map(c => ({ valor: valorCelda(c), estilo: 1 })));
    hoja.filas.forEach(f => todas.push(f.map(v => ({ valor: valorCelda(v) }))));
    const maxCols = todas.reduce((m, fila) => Math.max(m, fila.length), 0);
    const anchos = [];
    for (let c = 0; c < maxCols; c++) {
      let max = 0;
      todas.forEach(fila => {
        if (fila[c] === undefined) return;
        const v = fila[c].valor;
        const largo = v === '' || v === null || v === undefined ? 0 : String(v).length;
        if (largo > max) max = largo;
      });
      anchos.push(Math.max(10, Math.min(60, max + 2)));
    }
    let filasXml = '';
    todas.forEach((fila, r) => {
      const num = r + 1;
      let celdas = '';
      fila.forEach((celda, c) => {
        const ref = colLetra(c) + num;
        const v = celda.valor;
        const estilo = celda.estilo ? ' s="' + celda.estilo + '"' : '';
        if (v === '' || v === null || v === undefined) {
          // En la cabecera sí se pinta la celda vacía para conservar el estilo.
          if (celda.estilo) celdas += '<c r="' + ref + '"' + estilo + '/>';
          return;
        }
        if (typeof v === 'number' && isFinite(v)) {
          celdas += '<c r="' + ref + '"' + estilo + '><v>' + v + '</v></c>';
        } else {
          celdas += '<c r="' + ref + '" t="inlineStr"' + estilo + '><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>';
        }
      });
      filasXml += '<row r="' + num + '">' + celdas + '</row>';
    });
    const ultimaCol = colLetra(Math.max(0, maxCols - 1));
    const ultimaFila = Math.max(1, todas.length);
    const rango = 'A1:' + ultimaCol + ultimaFila;
    const filtro = todas.length > 1 && hoja.cabeceras.length ? '<autoFilter ref="' + rango + '"/>' : '';
    const cols = maxCols
      ? '<cols>' + anchos.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols>'
      : '';
    const vistas = '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + vistas + cols + '<sheetData>' + filasXml + '</sheetData>' + filtro + '</worksheet>';
  }

  function estiloXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
      + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FFE2EFDA"/><bgColor indexed="64"/></patternFill></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
      + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>'
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
      + '</styleSheet>';
  }

  function crearLibro(hojasEntrada) {
    const lista = Array.isArray(hojasEntrada) ? hojasEntrada : [hojasEntrada];
    const usados = new Set();
    const hojas = (lista.length ? lista : [{ nombre: 'Hoja1', filas: [] }])
      .map((h, i) => normalizarHoja(h, i, usados));
    const n = hojas.length;
    const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + hojas.map((h, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')
      + '</Types>';
    const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
      + '</Relationships>';
    const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + '<sheets>' + hojas.map((h, i) => '<sheet name="' + xmlEsc(h.nombre) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets>'
      + '</workbook>';
    const workbookRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + hojas.map((h, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('')
      + '<Relationship Id="rId' + (n + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
      + '</Relationships>';
    const entradas = [
      { nombre: '[Content_Types].xml', datos: contentTypes },
      { nombre: '_rels/.rels', datos: rootRels },
      { nombre: 'xl/workbook.xml', datos: workbook },
      { nombre: 'xl/_rels/workbook.xml.rels', datos: workbookRels },
      { nombre: 'xl/styles.xml', datos: estiloXml() }
    ];
    hojas.forEach((h, i) => entradas.push({ nombre: 'xl/worksheets/sheet' + (i + 1) + '.xml', datos: hojaXml(h) }));
    return zip(entradas);
  }

  /**
   * Crea una hoja a partir de registros (objetos). Incluye todas las claves
   * presentes en los registros: primero las de `orden` y después el resto, para
   * que no se pierda información aunque el backend añada campos.
   */
  function hojaDesdeRegistros(nombre, registros, opciones) {
    const opts = opciones || {};
    const excluir = new Set(opts.excluir || []);
    const etiquetas = opts.etiquetas || {};
    const formatear = typeof opts.formatear === 'function' ? opts.formatear : null;
    const keys = [];
    const add = k => {
      if (!k || excluir.has(k) || keys.includes(k)) return;
      keys.push(k);
    };
    (opts.orden || []).forEach(add);
    const lista = Array.isArray(registros) ? registros : [];
    lista.forEach(r => {
      if (r && typeof r === 'object') Object.keys(r).forEach(add);
    });
    const cabeceras = keys.map(k => (Object.prototype.hasOwnProperty.call(etiquetas, k) ? etiquetas[k] : k));
    const filas = lista.map((r, i) => keys.map(k => {
      const original = r && typeof r === 'object' ? r[k] : '';
      if (formatear) {
        const out = formatear(k, original, r, i);
        if (out !== undefined) return valorCelda(out);
      }
      return valorCelda(original);
    }));
    return { nombre, cabeceras, filas };
  }

  function crearBlob(hojas) {
    const bytes = crearLibro(hojas);
    return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /**
   * Descarga el libro en el navegador. Devuelve el nombre del archivo usado.
   * En entornos sin DOM (pruebas) devuelve el nombre sin lanzar.
   */
  function descargar(hojas, nombreArchivo) {
    let nombre = texto(nombreArchivo || 'exportacion.xlsx');
    if (!/\.xlsx$/i.test(nombre)) nombre += '.xlsx';
    if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return nombre;
    }
    const blob = crearBlob(hojas);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nombre;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return nombre;
  }

  return {
    crearLibro,
    crearBlob,
    descargar,
    hojaDesdeRegistros,
    _crc32: crc32,
    _colLetra: colLetra,
    _xmlEsc: xmlEsc
  };
});
