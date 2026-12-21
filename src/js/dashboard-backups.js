(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    const mod = factory();
    const destino = (typeof Dashboard !== 'undefined') ? Dashboard : root.Dashboard;
    if (destino) Object.assign(destino, mod);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  return {
  // ==================== COPIAS DE SEGURIDAD (solo admin) ====================
  _backupIco(nombre) {
    const ic = (typeof Icons !== 'undefined' && Icons) ? Icons[nombre] : '';
    return ic || '';
  },

  _backupFechaTexto(it) {
    if (it && it.generado_en) return String(it.generado_en);
    const raw = it && (it.fecha || it.creado);
    if (!raw) return '—';
    const d = new Date(raw);
    if (isNaN(d.getTime())) return String(raw);
    try {
      return d.toLocaleString('es-ES', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
    } catch (e) { return String(raw); }
  },

  _backupTamanoTexto(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '—';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1).replace('.', ',') + ' KB';
    return (n / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
  },

  _backupContenidoTexto(it) {
    const c = it && it.contenido;
    if (!c || typeof c !== 'object') return '';
    const partes = [];
    const n = (v) => Number(v) || 0;
    if (n(c.hojas)) partes.push(n(c.hojas) + (n(c.hojas) === 1 ? ' hoja' : ' hojas'));
    if (n(c.archivos)) partes.push(n(c.archivos) + (n(c.archivos) === 1 ? ' archivo' : ' archivos'));
    if (n(c.carpetas)) partes.push(n(c.carpetas) + (n(c.carpetas) === 1 ? ' carpeta' : ' carpetas'));
    return partes.join(' · ');
  },

  _backupsPartesHtml(it, id) {
    const partes = Array.isArray(it && it.partes) ? it.partes : [];
    if (partes.length <= 1) return '';
    const descargando = !!this._backupDescargando;
    const filas = partes.map((p, i) => {
      const pid = String((p && p.id) || '');
      const nombre = String((p && p.nombre) || ('parte-' + (i + 1)));
      const tam = this._backupTamanoTexto(p && p.tamano);
      return `<li>
        <span class="backups-parte-nombre">${this._esc(nombre)}</span>
        <span class="backups-parte-tam">${this._esc(tam)}</span>
        <button type="button" class="btn btn-outline-green btn-sm" data-action="descargarBackupParte" data-arg0="${this._esc(id)}" data-arg1="${i}"${!pid || descargando ? ' disabled' : ''}>${this._backupIco('download')} Descargar</button>
      </li>`;
    }).join('');
    return `<details class="backups-partes"><summary>Ver ${partes.length} partes</summary><ul>${filas}</ul></details>`;
  },

  _backupsListaHtml() {
    const items = Array.isArray(this._backups) ? this._backups : [];
    if (!items.length) {
      return `<div class="empty-state empty-state-illustrated">
        <div class="empty-state-icon">${this._backupIco('database') || this._backupIco('fileText')}</div>
        <h3>Sin copias de seguridad</h3>
        <p>Todavía no hay ninguna copia en la carpeta. Pulsa «Generar backup» para crear la primera.</p>
        <button type="button" class="btn btn-primary btn-sm" data-action="generarBackup"${this._backupGenerando ? ' disabled aria-busy="true"' : ''}>Generar backup</button>
      </div>`;
    }
    const filas = items.map(it => {
      const id = String((it && it.id) || '');
      const nombre = String((it && it.nombre) || 'backup.zip');
      const partes = Array.isArray(it && it.partes) ? it.partes : [];
      const descargando = !!this._backupDescargando && String(this._backupDescargando) === id;
      const eliminando = !!this._backupEliminando && String(this._backupEliminando) === id;
      // Restauración de backup desactivada temporalmente: el botón de probar
      // restauración está comentado (ver `probarRestauracionBackup`).
      const bloqueo = !!(this._backupDescargando || this._backupEliminando);
      const ocupado = bloqueo;
      const prog = descargando && this._backupDescargaProgreso ? this._backupDescargaProgreso : null;
      const pct = prog ? Math.max(0, Math.min(100, Number(prog.porcentaje) || 0)) : 0;
      const etiquetaDescarga = descargando
        ? (pct > 0 ? 'Descargando… ' + pct + ' %' : 'Descargando…')
        : (partes.length > 1 ? 'Descargar todo' : 'Descargar');
      const icoDescarga = this._backupIco('download');
      const icoBasura = this._backupIco('trash');
      const meta = [];
      const contenido = this._backupContenidoTexto(it);
      if (contenido) meta.push(contenido);
      if (partes.length > 1) meta.push(partes.length + ' partes');
      else if (partes.length === 1 && partes[0] && partes[0].tamano) meta.push('1 archivo');
      const avisos = Number(it && it.errores_count) || 0;
      const avisoTexto = String((it && it.aviso) || (avisos ? 'La copia se generó con ' + avisos + ' aviso(s).' : ''));
      const alerta = avisoTexto
        ? `<div class="backups-badges"><span class="backups-alerta" title="${this._esc(avisoTexto)}">Con avisos${avisos ? ' (' + avisos + ')' : ''}</span></div>`
        : '';
      const metaHtml = meta.length ? `<span class="backups-meta">${this._esc(meta.join(' · '))}</span>` : '';
      const partesHtml = this._backupsPartesHtml(it, id);
      return `<tr>
        <td data-label="Archivo"><div class="backups-archivo"><b>${this._esc(nombre)}</b>${metaHtml}${alerta}${partesHtml}</div></td>
        <td data-label="Generado" class="nowrap">${this._esc(this._backupFechaTexto(it))}</td>
        <td data-label="Tamaño" class="nowrap">${this._esc(this._backupTamanoTexto(it && it.tamano))}</td>
        <td data-label="Acciones" class="table-actions backups-acciones"><button type="button" class="btn btn-primary btn-sm" data-action="descargarBackup" data-arg0="${this._esc(id)}"${descargando ? ' disabled aria-busy="true"' : ''}>${icoDescarga} ${this._esc(etiquetaDescarga)}</button><!-- Probar restauración desactivada temporalmente --><button type="button" class="btn btn-outline-danger btn-sm" data-action="eliminarBackup" data-arg0="${this._esc(id)}"${ocupado || !id ? ' disabled' : ''}${eliminando ? ' aria-busy="true"' : ''}>${icoBasura} ${eliminando ? 'Eliminando…' : 'Eliminar'}</button></td>
      </tr>`;
    }).join('');
    return `<div class="card"><div class="card-body-flush">
      <table class="data-table backups-tabla">
        <thead><tr>
          <th scope="col">Archivo</th>
          <th scope="col">Generado</th>
          <th scope="col">Tamaño</th>
          <th scope="col"><span class="sr-only">Acciones</span></th>
        </tr></thead>
        <tbody>${filas}</tbody>
      </table>
    </div></div>`;
  },

  _backupBotonHtml(generando, progreso) {
    const ic = this._backupIco('refresh');
    if (!generando) return `${ic} Generar backup`;
    let pct = 0;
    if (progreso && (progreso.fase === 'empaquetado' || progreso.porcentaje)) pct = Number(progreso.porcentaje) || 0;
    return `${ic} ${pct > 0 ? 'Generando… ' + pct + ' %' : 'Generando…'}`;
  },

  _backupBotonRecargarHtml() {
    const ic = this._backupIco('refresh');
    const recargando = !!this._backupRecargando;
    return `<button type="button" class="btn btn-outline-green btn-sm" data-action="recargarBackups"${recargando ? ' disabled aria-busy="true"' : ''}>${ic} ${recargando ? 'Actualizando…' : 'Actualizar'}</button>`;
  },

  _backupPintarProgreso() {
    const el = this._backupPaginaEl();
    const box = el && typeof el.querySelector === 'function' ? el.querySelector('#backups-progreso') : null;
    if (!box) return;
    let texto = '';
    let pct = 0;
    if (this._backupGenerando) {
      const p = this._backupProgreso || {};
      const fase = String(p.fase || '');
      if (fase === 'inventario') {
        texto = 'Inventariando archivos y carpetas de la BBDD…' +
          (Number(p.archivos) ? ' (' + Number(p.archivos) + ' archivos, ' + Number(p.carpetas || 0) + ' carpetas)' : '');
      } else if (fase === 'empaquetado') {
        pct = Math.max(0, Math.min(100, Number(p.porcentaje) || 0));
        const total = Number(p.entradas) || 0;
        const hechas = Number(p.procesadas) || 0;
        const partes = Number(p.partes) || 0;
        texto = 'Empaquetando la copia… ' + hechas + '/' + total + ' entradas' +
          (partes ? ' · ' + partes + (partes === 1 ? ' parte' : ' partes') : '') +
          (pct ? ' · ' + pct + ' %' : '');
      } else if (fase === 'inicio') {
        texto = 'Iniciando la copia de seguridad…';
      } else {
        texto = 'Generando la copia de seguridad…';
      }
      if (Number(p.errores)) texto += ' · ' + Number(p.errores) + ' aviso(s)';
    } else if (this._backupDescargando && this._backupDescargaProgreso) {
      const d = this._backupDescargaProgreso;
      pct = Math.max(0, Math.min(100, Number(d.porcentaje) || 0));
      const partes = Number(d.partes) || 1;
      const parte = Number(d.parte) || 1;
      if (String(d.fase || '') === 'union') {
        texto = 'Uniendo las partes en un solo ZIP…' + (pct ? ' ' + pct + ' %' : '');
      } else {
        texto = 'Descargando ' + (partes > 1 ? 'parte ' + parte + ' de ' + partes : 'la copia') + '…' +
          (pct ? ' ' + pct + ' %' : '');
      }
    }
    if (!texto) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    box.innerHTML = `<div class="backups-progreso-texto">${this._esc(texto)}</div>` +
      (pct > 0 ? `<div class="backups-progreso-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Progreso"><span style="width:${pct}%"></span></div>` : '');
  },

  _backupBytesDesdeBase64(base64) {
    const bin = atob(String(base64 || ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  },

  _backupDescargarBlob(blob, nombre) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre || 'backup.zip';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { if (a.parentNode) document.body.removeChild(a); URL.revokeObjectURL(url); }, 30000);
  },

  _backupDescargarBase64(base64, nombre) {
    const blob = new Blob([this._backupBytesDesdeBase64(base64)], { type: 'application/zip' });
    this._backupDescargarBlob(blob, nombre);
  },

  _backupTablaCrc32() {
    if (this.__backupCrcTabla) return this.__backupCrcTabla;
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    this.__backupCrcTabla = t;
    return t;
  },

  _backupCrc32(bytes) {
    const t = this._backupTablaCrc32();
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) crc = t[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  },

  async _backupDeflate(bytes) {
    if (typeof CompressionStream !== 'function' || !bytes || !bytes.length) return null;
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch (e) { return null; }
  },

  async _backupInflar(bytes) {
    if (!bytes || !bytes.length) return new Uint8Array(0);
    if (typeof DecompressionStream !== 'function') {
      throw new Error('Este navegador no puede leer las partes ZIP de la copia');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  },

  /** Lee un ZIP (métodos almacenar y deflate) y devuelve sus entradas. */
  async _backupLeerZip(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const min = Math.max(0, u8.length - 22 - 65535);
    let eocd = -1;
    for (let i = u8.length - 22; i >= min; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('La parte no es un ZIP válido');
    const total = dv.getUint16(eocd + 10, true);
    const cdOffset = dv.getUint32(eocd + 16, true);
    const dec = new TextDecoder('utf-8');
    const salida = [];
    let p = cdOffset;
    for (let i = 0; i < total; i++) {
      if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) {
        throw new Error('Cabecera central del ZIP no válida');
      }
      const method = dv.getUint16(p + 10, true);
      const compSize = dv.getUint32(p + 20, true);
      const nameLen = dv.getUint16(p + 28, true);
      const extraLen = dv.getUint16(p + 30, true);
      const commentLen = dv.getUint16(p + 32, true);
      const localOffset = dv.getUint32(p + 42, true);
      const nombre = dec.decode(u8.subarray(p + 46, p + 46 + nameLen));
      p += 46 + nameLen + extraLen + commentLen;
      if (localOffset + 30 > u8.length || dv.getUint32(localOffset, true) !== 0x04034b50) {
        throw new Error('Cabecera local del ZIP no válida');
      }
      const lNameLen = dv.getUint16(localOffset + 26, true);
      const lExtraLen = dv.getUint16(localOffset + 28, true);
      const inicio = localOffset + 30 + lNameLen + lExtraLen;
      const comp = u8.subarray(inicio, inicio + compSize);
      let datos;
      if (method === 0) datos = comp.slice();
      else if (method === 8) datos = await this._backupInflar(comp);
      else throw new Error('Método de compresión ZIP no soportado: ' + method);
      salida.push({ nombre, datos, esCarpeta: /\/$/.test(nombre) });
    }
    return salida;
  },

  /** Crea un ZIP nuevo con las entradas indicadas (carpetas y archivos). */
  async _backupCrearZip(entradas, alProgreso) {
    const lista = Array.isArray(entradas) ? entradas : [];
    const ahora = new Date();
    const dosTime = ((ahora.getHours() & 31) << 11) | ((ahora.getMinutes() & 63) << 5) | (Math.floor(ahora.getSeconds() / 2) & 31);
    const dosDate = (((Math.max(1980, ahora.getFullYear()) - 1980) & 127) << 9) | (((ahora.getMonth() + 1) & 15) << 5) | (ahora.getDate() & 31);
    const enc = new TextEncoder();
    const bloques = [];
    const central = [];
    let offset = 0;
    const total = lista.length;
    for (let i = 0; i < total; i++) {
      const e = lista[i] || {};
      let nombre = String(e.nombre || '').replace(/\\/g, '/').replace(/^\/+/, '');
      const esCarpeta = !!e.esCarpeta || /\/$/.test(nombre);
      if (esCarpeta && !/\/$/.test(nombre)) nombre += '/';
      if (!nombre) continue;
      const nameBytes = enc.encode(nombre);
      const datos = esCarpeta ? new Uint8Array(0)
        : (e.datos instanceof Uint8Array ? e.datos : new Uint8Array(e.datos || []));
      const crc = esCarpeta ? 0 : this._backupCrc32(datos);
      let method = 0;
      let comp = datos;
      if (!esCarpeta && datos.length > 0) {
        const z = await this._backupDeflate(datos);
        if (z && z.length < datos.length) { method = 8; comp = z; }
      }
      const flags = 0x0800;
      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, flags, true);
      lv.setUint16(8, method, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, comp.length, true);
      lv.setUint32(22, datos.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lh.set(nameBytes, 30);
      bloques.push(lh, comp);
      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, flags, true);
      cv.setUint16(10, method, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, comp.length, true);
      cv.setUint32(24, datos.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(38, esCarpeta ? 0x10 : 0, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      central.push(ch);
      offset += lh.length + comp.length;
      if (typeof alProgreso === 'function') { try { alProgreso(i + 1, total); } catch (err) {} }
    }
    const cdSize = central.reduce((a, b) => a + b.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, central.length, true);
    ev.setUint16(10, central.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    const out = new Uint8Array(offset + cdSize + 22);
    let pos = 0;
    for (const b of bloques) { out.set(b, pos); pos += b.length; }
    for (const c of central) { out.set(c, pos); pos += c.length; }
    out.set(eocd, pos);
    return new Blob([out], { type: 'application/zip' });
  },

  _backupTipoParte(parte) {
    const t = String((parte && parte.tipo) || '').toLowerCase();
    if (t === 'zip' || t === 'directo') return t;
    const nombre = String((parte && parte.nombre) || '');
    const mime = String((parte && parte.mime) || '');
    if (/-part\d+\.zip$/i.test(nombre)) return 'zip';
    if (/-part\d+-/i.test(nombre)) return 'directo';
    if (mime && mime !== 'application/zip') return 'directo';
    return /\.zip$/i.test(nombre) ? 'zip' : 'directo';
  },

  /** Descarga todas las partes y las une en un único ZIP con carpetas y archivos. */
  async _backupUnirPartes(item, partes) {
    const lista = Array.isArray(partes) ? partes : [];
    const bid = String((item && item.id) || '');
    const entradas = [];
    const vistos = new Set();
    const agregar = (nombre, datos, esCarpeta) => {
      let n = String(nombre || '').replace(/\\/g, '/').replace(/^\/+/, '');
      if (!n) return;
      if (esCarpeta && !/\/$/.test(n)) n += '/';
      if (vistos.has(n)) return;
      vistos.add(n);
      entradas.push({ nombre: n, datos: datos || new Uint8Array(0), esCarpeta: !!esCarpeta });
    };
    for (let i = 0; i < lista.length; i++) {
      const parte = lista[i] || {};
      const pid = String(parte.id || '');
      if (!pid) throw new Error('La parte de la copia no tiene identificador');
      this._backupDescargaProgreso = { id: bid, parte: i + 1, partes: lista.length, porcentaje: 0 };
      this._backupRepintarLista();
      const out = await this._backupDescargarParte(pid, (p) => {
        if (!this._backupDescargaProgreso) return;
        const base = Math.floor((i / lista.length) * 100);
        const tramo = 100 / lista.length;
        this._backupDescargaProgreso.porcentaje = Math.min(100, Math.floor(base + ((Number(p.porcentaje) || 0) * tramo) / 100));
        this._backupRepintarLista();
      });
      const bytes = new Uint8Array(await out.blob.arrayBuffer());
      if (this._backupTipoParte(parte) === 'zip') {
        const hijos = await this._backupLeerZip(bytes);
        hijos.forEach(h => agregar(h.nombre, h.datos, h.esCarpeta));
      } else {
        agregar(String(parte.ruta || parte.nombre || ('parte-' + (i + 1))), bytes, false);
      }
    }
    const dirs = [];
    entradas.forEach(e => {
      if (e.esCarpeta) return;
      const trozos = e.nombre.split('/');
      for (let k = 1; k < trozos.length; k++) {
        const d = trozos.slice(0, k).join('/') + '/';
        if (!vistos.has(d)) { vistos.add(d); dirs.push({ nombre: d, datos: new Uint8Array(0), esCarpeta: true }); }
      }
    });
    const todas = dirs.concat(entradas);
    this._backupDescargaProgreso = { id: bid, parte: lista.length || 1, partes: lista.length || 1, porcentaje: 0, fase: 'union' };
    this._backupRepintarLista();
    return await this._backupCrearZip(todas, (hechas, total) => {
      if (!this._backupDescargaProgreso) return;
      this._backupDescargaProgreso.fase = 'union';
      this._backupDescargaProgreso.porcentaje = total ? Math.min(100, Math.floor((hechas / total) * 100)) : 100;
      if (typeof this._backupPintarProgreso === 'function') this._backupPintarProgreso();
    });
  },

  async _backupDescargarParte(parteId, alProgreso) {
    const trozos = [];
    let offset = 0;
    let nombre = '';
    let mime = 'application/zip';
    let eof = false;
    let vueltas = 0;
    let total = 0;
    while (!eof) {
      if (++vueltas > 10000) throw new Error('La descarga necesita demasiados fragmentos');
      const res = await API.descargarBackup(parteId, offset);
      const d = (res && res.data) || {};
      if (!d.base64 && Number(d.size) !== 0) {
        throw new Error((res && res.error) || 'El servidor no devolvió el archivo');
      }
      const bytes = this._backupBytesDesdeBase64(d.base64 || '');
      if (bytes.length) trozos.push(bytes);
      if (d.nombre) nombre = String(d.nombre);
      if (d.mime) mime = String(d.mime);
      if (d.size !== undefined && d.size !== null) total = Number(d.size) || 0;
      const tieneSiguiente = d.next_offset !== undefined && d.next_offset !== null;
      const next = tieneSiguiente ? Number(d.next_offset) : (offset + bytes.length);
      eof = d.eof === true || bytes.length === 0 || !tieneSiguiente ||
        (d.size !== undefined && next >= Number(d.size));
      offset = next;
      if (typeof alProgreso === 'function') {
        const pctFin = total ? Math.min(100, Math.floor((offset / total) * 100)) : (eof ? 100 : 0);
        try { alProgreso({ porcentaje: pctFin, offset: offset, size: total, eof: eof }); } catch (e) {}
      }
    }
    return { blob: new Blob(trozos, { type: mime || 'application/zip' }), nombre };
  },

  _backupRepintarLista() {
    const el = this._backupPaginaEl();
    if (el && typeof el.querySelector === 'function') {
      const cont = el.querySelector('#backups-lista');
      if (cont) cont.innerHTML = this._backupsListaHtml();
    }
    this._backupPintarProgreso();
    if (typeof this.injectIcons === 'function') this.injectIcons();
  },

  async _backupDescargarUnaParte(item, parte, indice, totalPartes) {
    const pid = String((parte && parte.id) || '');
    if (!pid) throw new Error('La parte de la copia no tiene identificador');
    this._backupDescargaProgreso = {
      id: String((item && item.id) || ''),
      parte: indice + 1,
      partes: totalPartes,
      porcentaje: 0
    };
    this._backupRepintarLista();
    const out = await this._backupDescargarParte(pid, (p) => {
      if (!this._backupDescargaProgreso) return;
      this._backupDescargaProgreso.porcentaje = p.porcentaje;
      this._backupRepintarLista();
    });
    const nombre = totalPartes === 1
      ? String(out.nombre || (item && item.nombre) || (parte && parte.nombre) || 'backup.zip')
      : String((parte && parte.nombre) || out.nombre || ('parte-' + (indice + 1) + '.zip'));
    this._backupDescargarBlob(out.blob, nombre);
    return nombre;
  },

  async descargarBackup(id) {
    const bid = String(id || '').trim();
    if (!bid) { this.showSnackbar('No se encontró la copia de seguridad', 'warning'); return; }
    if (this._backupDescargando || this._backupEliminando) return;
    this._backupDescargando = bid;
    this._backupDescargaProgreso = { id: bid, parte: 1, partes: 1, porcentaje: 0 };
    this._backupRepintarLista();
    try {
      const item = (this._backups || []).find(x => String(x && x.id) === bid) || null;
      const partes = (item && Array.isArray(item.partes) && item.partes.length)
        ? item.partes
        : [{ id: bid, nombre: (item && item.nombre) || 'backup.zip' }];
      const nombreFinal = String((item && item.nombre) || (partes[0] && partes[0].nombre) || 'backup.zip');
      let nombreDescargado = nombreFinal;
      if (partes.length > 1) {
        const blob = await this._backupUnirPartes(item, partes);
        this._backupDescargarBlob(blob, nombreFinal);
        nombreDescargado = nombreFinal;
      } else {
        const parte = partes[0] || {};
        const pid = String(parte.id || '');
        if (!pid) throw new Error('La parte de la copia no tiene identificador');
        this._backupDescargaProgreso = { id: bid, parte: 1, partes: 1, porcentaje: 0 };
        this._backupRepintarLista();
        const out = await this._backupDescargarParte(pid, (p) => {
          if (!this._backupDescargaProgreso) return;
          this._backupDescargaProgreso.porcentaje = p.porcentaje;
          this._backupRepintarLista();
        });
        if (this._backupTipoParte(parte) === 'directo') {
          const bytes = new Uint8Array(await out.blob.arrayBuffer());
          this._backupDescargaProgreso = { id: bid, parte: 1, partes: 1, porcentaje: 0, fase: 'union' };
          this._backupRepintarLista();
          const blob = await this._backupCrearZip([{
            nombre: String(parte.ruta || parte.nombre || nombreFinal),
            datos: bytes,
            esCarpeta: false
          }]);
          this._backupDescargarBlob(blob, nombreFinal);
          nombreDescargado = nombreFinal;
        } else {
          this._backupDescargarBlob(out.blob, nombreFinal);
          nombreDescargado = nombreFinal;
        }
      }
      this.showSnackbar('Descarga iniciada: ' + nombreDescargado, 'success');
    } catch (err) {
      if (typeof this._snackErr === 'function') this._snackErr(err, 'No se pudo descargar la copia de seguridad');
      else this.showSnackbar((err && err.message) || 'No se pudo descargar la copia de seguridad', 'error');
    } finally {
      this._backupDescargando = '';
      this._backupDescargaProgreso = null;
      this._backupRepintarLista();
    }
  },

  // Restauración desactivada temporalmente: la restauración real cambia los
  // IDs de Drive/hojas referenciados por Config.gs y deja enlaces rotos. Se
  // dejan comentados el botón, el resultado y la lógica para reactivarlo con
  // un procedimiento de remapeo de IDs.
//   _backupSimulacionHtml(id) {
//     const r = this._backupSimulacion && this._backupSimulacion[String(id)];
//     if (!r) return '';
//     const ok = !!r.ok;
//     const textos = [];
//     (Array.isArray(r.errores) ? r.errores : []).forEach(t => textos.push(String(t)));
//     (Array.isArray(r.avisos) ? r.avisos : []).forEach(t => textos.push(String(t)));
//     const resumen = ok
//       ? 'Simulación de restauración correcta: la copia está completa y sus partes están en Drive.'
//       : 'La simulación de restauración encontró problemas.';
//     const detalle = textos.length
//       ? `<ul class="backups-simulacion-lista">${textos.slice(0, 6).map(t => `<li>${this._esc(t)}</li>`).join('')}</ul>`
//       : '';
//     return `<div class="backups-simulacion ${ok ? 'is-ok' : 'is-error'}" role="status"><b>${this._esc(resumen)}</b>${detalle}</div>`;
//   },
//
//   async probarRestauracionBackup(id) {
//     const bid = String(id || '').trim();
//     if (!bid) { this.showSnackbar('No se encontró la copia de seguridad', 'warning'); return; }
//     if (this._backupProbando) return;
//     if (!this._backupSimulacion || typeof this._backupSimulacion !== 'object') this._backupSimulacion = {};
//     this._backupProbando = bid;
//     this._backupRepintarLista();
//     try {
//       const res = await API.probarRestauracionBackup(bid);
//       const data = (res && res.data) || {};
//       this._backupSimulacion[bid] = {
//         ok: !!data.ok,
//         errores: Array.isArray(data.errores) ? data.errores : [],
//         avisos: Array.isArray(data.avisos) ? data.avisos : [],
//         comprobaciones: Array.isArray(data.comprobaciones) ? data.comprobaciones : []
//       };
//       if (data.ok) this.showSnackbar('Simulación de restauración: copia válida', 'success');
//       else this.showSnackbar('Simulación de restauración: se encontraron problemas', 'warning');
//     } catch (err) {
//       if (typeof this._snackErr === 'function') this._snackErr(err, 'No se pudo probar la restauración');
//       else this.showSnackbar((err && err.message) || 'No se pudo probar la restauración', 'error');
//     } finally {
//       this._backupProbando = '';
//       this._backupRepintarLista();
//     }
//   },
//
  async eliminarBackup(id) {
    const bid = String(id || '').trim();
    if (!bid) { this.showSnackbar('No se encontró la copia de seguridad', 'warning'); return; }
    if (this._backupDescargando || this._backupEliminando) return;
    const item = (this._backups || []).find(x => String(x && x.id) === bid) || null;
    if (!item) { this.showSnackbar('No se encontró la copia de seguridad', 'warning'); return; }
    const nombre = String(item.nombre || 'backup.zip');
    const mensaje = '¿Eliminar la copia de seguridad «' + nombre + '»? Se borrarán todos sus archivos y partes. Esta acción no se puede deshacer.';
    let ok = false;
    if (typeof this._confirm === 'function') ok = await this._confirm(mensaje, 'Eliminar copia de seguridad', 'Eliminar');
    else if (typeof window !== 'undefined' && typeof window.confirm === 'function') ok = window.confirm(mensaje);
    if (!ok) return;
    this._backupEliminando = bid;
    this._backupRepintarLista();
    try {
      const res = await API.eliminarBackup(bid);
      if (res && res.status === 'error') throw new Error(res.error || 'No se pudo eliminar la copia de seguridad');
      this._backups = (this._backups || []).filter(x => String(x && x.id) !== bid);
      this.showSnackbar('Copia de seguridad eliminada', 'success');
    } catch (err) {
      if (typeof this._snackErr === 'function') this._snackErr(err, 'No se pudo eliminar la copia de seguridad');
      else this.showSnackbar((err && err.message) || 'No se pudo eliminar la copia de seguridad', 'error');
    } finally {
      this._backupEliminando = '';
      this._backupRepintarLista();
    }
  },

  async descargarBackupParte(id, indice) {
    const bid = String(id || '').trim();
    const idx = Number(indice);
    if (!bid || !Number.isInteger(idx) || idx < 0) { this.showSnackbar('No se encontró la parte de la copia', 'warning'); return; }
    if (this._backupDescargando) return;
    const item = (this._backups || []).find(x => String(x && x.id) === bid) || null;
    const partes = (item && Array.isArray(item.partes)) ? item.partes : [];
    const parte = partes[idx];
    if (!item || !parte) { this.showSnackbar('No se encontró la parte de la copia', 'warning'); return; }
    this._backupDescargando = bid;
    this._backupDescargaProgreso = { id: bid, parte: idx + 1, partes: partes.length, porcentaje: 0 };
    this._backupRepintarLista();
    try {
      const nombre = await this._backupDescargarUnaParte(item, parte, idx, partes.length);
      this.showSnackbar('Descarga iniciada: ' + nombre, 'success');
    } catch (err) {
      if (typeof this._snackErr === 'function') this._snackErr(err, 'No se pudo descargar la parte de la copia');
      else this.showSnackbar((err && err.message) || 'No se pudo descargar la parte de la copia', 'error');
    } finally {
      this._backupDescargando = '';
      this._backupDescargaProgreso = null;
      this._backupRepintarLista();
    }
  },

  _backupPaginaEl() {
    if (typeof document === 'undefined' || !document || typeof document.getElementById !== 'function') return null;
    return document.getElementById('page-backups');
  },

  async renderBackups(el) {
    if (!el) return;
    if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina('backups')) {
      this._sinPermisoPage(el);
      if (typeof this.injectIcons === 'function') this.injectIcons();
      return;
    }
    if (!Array.isArray(this._backups)) this._backups = [];
    const boton = `<button type="button" class="btn btn-primary btn-sm" data-action="generarBackup"${this._backupGenerando ? ' disabled aria-busy="true"' : ''}>${this._backupBotonHtml(!!this._backupGenerando, this._backupProgreso)}</button>`;
    const head = this._screenHead({
      eyebrow: 'Herramientas',
      title: 'Copias de seguridad',
      sub: 'Copia completa de la carpeta BBDD: hojas de cálculo, documentos, fotos y sus subcarpetas.',
      acciones: `${this._backupBotonRecargarHtml()}${boton}`
    });
    el.innerHTML = `<div class="page-list-container backups-page">${head}
      <div id="backups-progreso" class="backups-progreso" role="status" aria-live="polite" hidden></div>
      <div id="backups-lista" class="backups-lista" aria-live="polite"><div class="card" role="status" aria-label="Cargando copias de seguridad"><div class="card-body"><span class="sr-only">Cargando copias de seguridad…</span><div aria-hidden="true"><div class="skeleton-line skeleton-line--medium"></div><div class="skeleton-line skeleton-line--short"></div><div class="skeleton-line"></div><div class="skeleton-line skeleton-line--medium"></div></div></div></div></div>
    </div>`;
    if (typeof this.injectIcons === 'function') this.injectIcons();
    this._backupPintarProgreso();
    await this._cargarBackups(el);
  },

  async _cargarBackups(el) {
    const cont = el && typeof el.querySelector === 'function' ? el.querySelector('#backups-lista') : null;
    if (!cont) return;
    try {
      const res = await API.getBackups();
      this._backups = Array.isArray(res && res.data) ? res.data : (Array.isArray(res) ? res : []);
      this._backupsError = '';
      cont.innerHTML = this._backupsListaHtml();
      if (typeof this.injectIcons === 'function') this.injectIcons();
    } catch (err) {
      this._backupsError = (err && err.message) || 'No se pudieron cargar las copias de seguridad';
      cont.innerHTML = `<div class="empty-state empty-state-illustrated" role="alert">
        <div class="empty-state-icon">${this._backupIco('alertTriangle')}</div>
        <h3>No se pudieron cargar las copias de seguridad</h3>
        <p>${this._esc(this._backupsError)}</p>
        <button type="button" class="btn btn-primary btn-sm backups-reintentar" data-action="loadPage" data-arg0="backups">Reintentar</button>
      </div>`;
      if (typeof this.injectIcons === 'function') this.injectIcons();
    }
  },

  async recargarBackups() {
    if (this._backupRecargando || this._backupGenerando) return;
    const el = this._backupPaginaEl();
    if (!el) return;
    this._backupRecargando = true;
    const btn = typeof el.querySelector === 'function' ? el.querySelector('[data-action="recargarBackups"]') : null;
    const pintar = () => {
      if (!btn) return;
      btn.disabled = !!this._backupRecargando;
      if (this._backupRecargando) btn.setAttribute('aria-busy', 'true');
      else btn.removeAttribute('aria-busy');
      btn.innerHTML = this._backupBotonRecargarHtml().replace(/^<button[^>]*>/, '').replace(/<\/button>$/, '');
    };
    pintar();
    try {
      await this._cargarBackups(el);
    } finally {
      this._backupRecargando = false;
      pintar();
      if (typeof this.injectIcons === 'function') this.injectIcons();
    }
  },

  async generarBackup() {
    if (this._backupGenerando) return;
    this._backupGenerando = true;
    this._backupProgreso = { fase: 'inicio' };
    const el = this._backupPaginaEl();
    const boton = el && typeof el.querySelector === 'function' ? el.querySelector('[data-action="generarBackup"]') : null;
    const pintarBoton = (progreso) => {
      if (!boton) return;
      boton.disabled = !!this._backupGenerando;
      if (this._backupGenerando) {
        boton.setAttribute('aria-busy', 'true');
        boton.innerHTML = this._backupBotonHtml(true, progreso);
      } else {
        boton.removeAttribute('aria-busy');
        boton.innerHTML = this._backupBotonHtml(false);
      }
    };
    pintarBoton(this._backupProgreso);
    this._backupPintarProgreso();
    try {
      let res = await API.generarBackup();
      let data = (res && res.data) || {};
      let vueltas = 0;
      while (data.estado === 'generando' && data.job) {
        if (++vueltas > 10000) throw new Error('El backup tarda demasiado; vuelve a intentarlo');
        const prog = Object.assign({}, data.progreso || {}, { fase: data.fase || (data.progreso && data.progreso.fase) || '' });
        this._backupProgreso = prog;
        pintarBoton(prog);
        this._backupPintarProgreso();
        res = await API.pasoBackup(data.job);
        data = (res && res.data) || {};
      }
      if (data.estado === 'error') throw new Error((res && res.error) || 'No se pudo generar el backup');
      let item = data.item || (data.id ? data : null);
      if (!item) {
        const lista = await API.getBackups();
        const items = Array.isArray(lista && lista.data) ? lista.data : (Array.isArray(lista) ? lista : []);
        if (items.length) item = items[0];
        this._backups = items;
      } else {
        this._backups = [item].concat((this._backups || []).filter(x => String(x && x.id) !== String(item.id)));
      }
      if (!item) throw new Error('El backup terminó pero no aparece en la lista');
      this._backupProgreso = null;
      this._backupsError = '';
      this._backupRepintarLista();
      if (data.aviso) this.showSnackbar(String(data.aviso), 'warning');
      else this.showSnackbar('Backup generado', 'success');
    } catch (err) {
      if (typeof this._snackErr === 'function') this._snackErr(err, 'No se pudo generar el backup');
      else this.showSnackbar((err && err.message) || 'No se pudo generar el backup', 'error');
    } finally {
      this._backupGenerando = false;
      this._backupProgreso = null;
      pintarBoton(null);
      this._backupPintarProgreso();
      if (typeof this.injectIcons === 'function') this.injectIcons();
    }
  }
};
});
