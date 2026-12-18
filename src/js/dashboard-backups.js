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

  _backupsListaHtml() {
    const items = Array.isArray(this._backups) ? this._backups : [];
    if (!items.length) {
      return `<div class="empty-state empty-state-illustrated">
        <div class="empty-state-icon">${this._backupIco('database') || this._backupIco('fileText')}</div>
        <h3>Sin copias de seguridad</h3>
        <p>Todavía no hay ningún ZIP en la carpeta de copias. Pulsa «Generar backup» para crear el primero.</p>
      </div>`;
    }
    const filas = items.map(it => {
      const id = String((it && it.id) || '');
      const nombre = String((it && it.nombre) || 'backup.zip');
      const partes = Array.isArray(it && it.partes) ? it.partes : [];
      const tamano = this._backupTamanoTexto(it && it.tamano) + (partes.length > 1 ? ` · ${partes.length} partes` : '');
      const descargando = !!this._backupDescargando && String(this._backupDescargando) === id;
      return `<tr>
        <td data-label="Archivo"><b>${this._esc(nombre)}</b></td>
        <td data-label="Generado" style="white-space:nowrap">${this._esc(this._backupFechaTexto(it))}</td>
        <td data-label="Tamaño" style="white-space:nowrap">${this._esc(tamano)}</td>
        <td data-label="Acciones" class="table-actions"><button type="button" class="btn btn-primary btn-sm" data-action="descargarBackup" data-arg0="${this._esc(id)}"${descargando ? ' disabled aria-busy="true"' : ''}>${this._backupIco('download')} ${descargando ? 'Descargando…' : 'Descargar'}</button></td>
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
    if (progreso && progreso.fase === 'empaquetado') pct = Number(progreso.porcentaje) || 0;
    return `${ic} ${pct > 0 ? 'Generando… ' + pct + ' %' : 'Generando…'}`;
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

  async _backupDescargarParte(parteId) {
    const trozos = [];
    let offset = 0;
    let nombre = '';
    let mime = 'application/zip';
    let eof = false;
    let vueltas = 0;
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
      const tieneSiguiente = d.next_offset !== undefined && d.next_offset !== null;
      const next = tieneSiguiente ? Number(d.next_offset) : (offset + bytes.length);
      eof = d.eof === true || bytes.length === 0 || !tieneSiguiente ||
        (d.size !== undefined && next >= Number(d.size));
      offset = next;
    }
    return { blob: new Blob(trozos, { type: mime || 'application/zip' }), nombre };
  },

  _backupRepintarLista() {
    const el = this._backupPaginaEl();
    if (el && typeof el.querySelector === 'function') {
      const cont = el.querySelector('#backups-lista');
      if (cont) cont.innerHTML = this._backupsListaHtml();
    }
    if (typeof this.injectIcons === 'function') this.injectIcons();
  },

  async descargarBackup(id) {
    const bid = String(id || '').trim();
    if (!bid) { this.showSnackbar('No se encontró la copia de seguridad', 'warning'); return; }
    if (this._backupDescargando) return;
    this._backupDescargando = bid;
    this._backupRepintarLista();
    try {
      const item = (this._backups || []).find(x => String(x && x.id) === bid) || null;
      const partes = (item && Array.isArray(item.partes) && item.partes.length)
        ? item.partes
        : [{ id: bid, nombre: (item && item.nombre) || 'backup.zip' }];
      let ultimoNombre = '';
      for (let i = 0; i < partes.length; i++) {
        const parte = partes[i] || {};
        const pid = String(parte.id || '');
        if (!pid) throw new Error('La parte de la copia no tiene identificador');
        const out = await this._backupDescargarParte(pid);
        const nombre = partes.length === 1
          ? String(out.nombre || (item && item.nombre) || parte.nombre || 'backup.zip')
          : String(parte.nombre || out.nombre || ('parte-' + (i + 1) + '.zip'));
        this._backupDescargarBlob(out.blob, nombre);
        ultimoNombre = nombre;
        if (i < partes.length - 1) await new Promise(r => setTimeout(r, 120));
      }
      this.showSnackbar(partes.length > 1
        ? ('Descarga iniciada: ' + partes.length + ' partes')
        : ('Descarga iniciada: ' + ultimoNombre), 'success');
    } catch (err) {
      if (typeof this._snackErr === 'function') this._snackErr(err, 'No se pudo descargar la copia de seguridad');
      else this.showSnackbar((err && err.message) || 'No se pudo descargar la copia de seguridad', 'error');
    } finally {
      this._backupDescargando = '';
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
      sub: 'ZIP con toda la carpeta BBDD: documentos, fotos, hojas de cálculo y sus subcarpetas.',
      acciones: boton
    });
    el.innerHTML = `<div class="page-list-container backups-page">${head}
      <div id="backups-lista" class="backups-lista" aria-live="polite"><div class="card"><div class="card-body">Cargando copias de seguridad…</div></div></div>
    </div>`;
    if (typeof this.injectIcons === 'function') this.injectIcons();
    await this._cargarBackups(el);
  },

  async _cargarBackups(el) {
    const cont = el && typeof el.querySelector === 'function' ? el.querySelector('#backups-lista') : null;
    if (!cont) return;
    try {
      const res = await API.getBackups();
      this._backups = Array.isArray(res && res.data) ? res.data : (Array.isArray(res) ? res : []);
      cont.innerHTML = this._backupsListaHtml();
      if (typeof this.injectIcons === 'function') this.injectIcons();
    } catch (err) {
      this._backupsError = (err && err.message) || 'No se pudieron cargar las copias de seguridad';
      cont.innerHTML = `<div class="empty-state empty-state-illustrated" role="alert">
        <div class="empty-state-icon">${this._backupIco('alertTriangle')}</div>
        <h3>No se pudieron cargar las copias de seguridad</h3>
        <p>${this._esc(this._backupsError)}</p>
        <button type="button" class="btn btn-primary btn-sm" style="margin-top:12px" data-action="loadPage" data-arg0="backups">Reintentar</button>
      </div>`;
      if (typeof this.injectIcons === 'function') this.injectIcons();
    }
  },

  async generarBackup() {
    if (this._backupGenerando) return;
    this._backupGenerando = true;
    this._backupProgreso = null;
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
    pintarBoton(null);
    try {
      let res = await API.generarBackup();
      let data = (res && res.data) || {};
      let vueltas = 0;
      while (data.estado === 'generando' && data.job) {
        if (++vueltas > 10000) throw new Error('El backup tarda demasiado; vuelve a intentarlo');
        this._backupProgreso = data.progreso || null;
        pintarBoton(data.progreso);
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
      if (el && typeof el.querySelector === 'function') {
        const cont = el.querySelector('#backups-lista');
        if (cont) cont.innerHTML = this._backupsListaHtml();
      }
      if (typeof this.injectIcons === 'function') this.injectIcons();
      this._backupsError = '';
      if (data.aviso) this.showSnackbar(String(data.aviso), 'warning');
      else this.showSnackbar('Backup generado', 'success');
    } catch (err) {
      if (typeof this._snackErr === 'function') this._snackErr(err, 'No se pudo generar el backup');
      else this.showSnackbar((err && err.message) || 'No se pudo generar el backup', 'error');
    } finally {
      this._backupGenerando = false;
      this._backupProgreso = null;
      pintarBoton(null);
      if (typeof this.injectIcons === 'function') this.injectIcons();
    }
  }
};
});
