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
  // ==================== PAPELERA DE RECICLAJE (solo admin) ====================
  // Lista las filas marcadas como eliminadas (columna `eliminado` = 1) de las
  // hojas admitidas y permite restaurarlas. El borrado lógico lo hace el
  // backend (deleteSheetRow): la fila sigue en la hoja, pero no sale en
  // ningún listado hasta que se restaura.

  _papeleraIco(nombre) {
    return (typeof Icons !== 'undefined' && Icons && Icons[nombre]) || '';
  },

  _papeleraFecha(raw) {
    if (!raw) return '—';
    const texto = String(raw);
    // El backend devuelve «YYYY-MM-DD HH:mm:ss»; con la T el navegador lo lee
    // como fecha local también en Safari.
    const d = new Date(texto.indexOf(' ') !== -1 && texto.indexOf('T') === -1 ? texto.replace(' ', 'T') : texto);
    if (isNaN(d.getTime())) return texto;
    try {
      return d.toLocaleString('es-ES', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
    } catch (e) { return texto; }
  },

  _papeleraPaginaEl() {
    if (typeof document === 'undefined' || !document || typeof document.getElementById !== 'function') return null;
    return document.getElementById('page-papelera');
  },

  _papeleraListaHtml() {
    const items = Array.isArray(this._papeleraItems) ? this._papeleraItems : [];
    if (!items.length) {
      return this._emptyState('La papelera está vacía', 'Los registros eliminados aparecerán aquí y podrás restaurarlos.');
    }
    const ocupado = !!this._papeleraRestaurando;
    const filas = items.map((it) => {
      const hoja = String((it && it.hoja) || '');
      const id = String((it && it.id) || '');
      const tipo = String((it && it.tipo) || hoja);
      const etiqueta = String((it && it.etiqueta) || id);
      const fecha = this._papeleraFecha(it && it.eliminado_en);
      const por = String((it && it.eliminado_por) || '');
      const bloqueado = ocupado || !hoja || !id;
      return `<tr>
        <td data-label="Tipo">${this._esc(tipo)}</td>
        <td data-label="Registro"><b>${this._esc(etiqueta)}</b></td>
        <td data-label="Eliminado">${this._esc(fecha)}${por ? `<span class="backups-meta"> · ${this._esc(por)}</span>` : ''}</td>
        <td data-label="Acciones" class="table-actions backups-acciones"><button type="button" class="btn btn-outline-green btn-sm" data-action="restaurarPapelera" data-arg0="${this._esc(hoja)}" data-arg1="${this._esc(id)}"${bloqueado ? ' disabled aria-busy="true"' : ''}>${this._papeleraIco('refresh')} Restaurar</button></td>
      </tr>`;
    }).join('');
    // La tabla va dentro de `.card`: el CSS responsive la apila en móvil.
    return `<div class="card"><div class="card-body-flush">
      <table class="data-table backups-tabla">
        <thead><tr><th scope="col">Tipo</th><th scope="col">Registro</th><th scope="col">Eliminado</th><th scope="col">Acciones</th></tr></thead>
        <tbody>${filas}</tbody>
      </table>
    </div></div>`;
  },

  async renderPapelera(el) {
    if (!el) return;
    if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina('papelera')) {
      this._sinPermisoPage(el);
      if (typeof this.injectIcons === 'function') this.injectIcons();
      return;
    }
    const head = this._screenHead({
      eyebrow: 'Herramientas',
      title: 'Papelera de reciclaje',
      sub: 'Registros eliminados que aún se pueden restaurar. Solo administración.',
      acciones: `<button type="button" class="btn btn-outline-green btn-sm" data-action="recargarPapelera">${this._papeleraIco('refresh')} Recargar</button>`
    });
    el.innerHTML = `<div class="page-list-container backups-page">${head}
      <div id="papelera-lista" class="backups-lista" aria-live="polite"><div class="card"><div class="card-body">Cargando papelera…</div></div></div>
    </div>`;
    if (typeof this.injectIcons === 'function') this.injectIcons();
    await this._cargarPapelera(el);
  },

  async _cargarPapelera(el) {
    const cont = el && typeof el.querySelector === 'function' ? el.querySelector('#papelera-lista') : null;
    if (!cont) return;
    this._papeleraCargando = true;
    try {
      const res = await API.getPapelera();
      this._papeleraItems = Array.isArray(res && res.data) ? res.data : [];
      cont.innerHTML = this._papeleraListaHtml();
    } catch (err) {
      const msg = (err && err.message) || 'No se pudo cargar la papelera';
      cont.innerHTML = this._emptyState('No se pudo cargar la papelera', msg, 'Reintentar', 'recargarPapelera');
    } finally {
      this._papeleraCargando = false;
      if (typeof this.injectIcons === 'function') this.injectIcons();
    }
  },

  async recargarPapelera() {
    if (this._papeleraCargando || this._papeleraRestaurando) return;
    const el = this._papeleraPaginaEl();
    const cont = el && typeof el.querySelector === 'function' ? el.querySelector('#papelera-lista') : null;
    if (!cont) return;
    cont.innerHTML = '<div class="card"><div class="card-body">Cargando papelera…</div></div>';
    await this._cargarPapelera(el);
  },

  _papeleraRepintarLista() {
    const el = this._papeleraPaginaEl();
    const cont = el && typeof el.querySelector === 'function' ? el.querySelector('#papelera-lista') : null;
    if (!cont) return;
    cont.innerHTML = this._papeleraListaHtml();
    if (typeof this.injectIcons === 'function') this.injectIcons();
  },

  async restaurarPapelera(hoja, id) {
    const h = String(hoja || '').trim();
    const rid = String(id || '').trim();
    if (!h || !rid) { this.showSnackbar('No se encontró el registro a restaurar', 'warning'); return; }
    if (this._papeleraRestaurando) return;
    const item = (this._papeleraItems || []).find(x => x && String(x.hoja) === h && String(x.id) === rid) || null;
    const mensaje = item
      ? '¿Restaurar ' + String(item.tipo || h).toLowerCase() + ' «' + String(item.etiqueta || rid) + '»? Volverá a aparecer en los listados.'
      : '¿Restaurar este registro? Volverá a aparecer en los listados.';
    let ok = false;
    if (typeof this._confirm === 'function') ok = await this._confirm(mensaje, 'Restaurar registro', 'Restaurar');
    else if (typeof window !== 'undefined' && typeof window.confirm === 'function') ok = window.confirm(mensaje);
    if (!ok) return;
    this._papeleraRestaurando = true;
    this._papeleraRepintarLista();
    try {
      const res = await API.restaurarPapelera(h, rid);
      if (!res || res.success !== true) throw new Error('El registro ya no está en la papelera');
      this._papeleraItems = (this._papeleraItems || []).filter(x => !(x && String(x.hoja) === h && String(x.id) === rid));
      this.showSnackbar('Registro restaurado', 'success');
    } catch (err) {
      if (typeof this._snackErr === 'function') this._snackErr(err, 'No se pudo restaurar el registro');
      else this.showSnackbar((err && err.message) || 'No se pudo restaurar el registro', 'error');
    } finally {
      this._papeleraRestaurando = false;
      this._papeleraRepintarLista();
    }
  }
  };
});
