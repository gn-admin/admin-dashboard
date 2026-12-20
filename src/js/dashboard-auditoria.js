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
  // ==================== VISOR DE AUDITORÍA (solo admin) ====================
  // Lee la hoja Auditoria (backend: endpoint GET `auditoria`, solo admin) y
  // muestra las últimas entradas. Es solo lectura: no se puede editar ni
  // borrar desde aquí.

  _auditoriaIco(nombre) {
    return (typeof Icons !== 'undefined' && Icons && Icons[nombre]) || '';
  },

  _auditoriaFecha(raw) {
    if (!raw) return '—';
    const texto = String(raw);
    const d = new Date(texto.indexOf(' ') !== -1 && texto.indexOf('T') === -1 ? texto.replace(' ', 'T') : texto);
    if (isNaN(d.getTime())) return texto;
    try {
      return d.toLocaleString('es-ES', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
    } catch (e) { return texto; }
  },

  _auditoriaPaginaEl() {
    if (typeof document === 'undefined' || !document || typeof document.getElementById !== 'function') return null;
    return document.getElementById('page-auditoria');
  },

  _auditoriaFiltradas() {
    const items = Array.isArray(this._auditoriaItems) ? this._auditoriaItems : [];
    const q = String(this._auditoriaFiltro || '').trim().toLowerCase();
    const accion = String(this._auditoriaAccion || '').trim().toLowerCase();
    if (!q && !accion) return items;
    return items.filter((it) => {
      if (!it) return false;
      if (accion && String(it.accion || '').toLowerCase() !== accion) return false;
      if (!q) return true;
      return [it.usuario, it.uid, it.accion, it.entidad, it.registro_id, it.detalle]
        .some(v => String(v || '').toLowerCase().indexOf(q) !== -1);
    });
  },

  _auditoriaAcciones() {
    const items = Array.isArray(this._auditoriaItems) ? this._auditoriaItems : [];
    const set = new Set();
    items.forEach((it) => { if (it && it.accion) set.add(String(it.accion)); });
    return Array.from(set).sort();
  },

  _auditoriaDetalleTexto(detalle) {
    if (detalle === undefined || detalle === null) return '';
    if (typeof detalle === 'string') return detalle;
    try { return JSON.stringify(detalle); } catch (e) { return String(detalle); }
  },

  _auditoriaListaHtml() {
    const items = Array.isArray(this._auditoriaItems) ? this._auditoriaItems : [];
    const acciones = this._auditoriaAcciones();
    const filtro = String(this._auditoriaFiltro || '');
    const sel = String(this._auditoriaAccion || '');
    const filtroHtml = `<div class="card"><div class="card-body auditoria-filtros">
      <input type="search" id="auditoria-buscar" data-input="onAuditoriaBuscarInput" value="${this._esc(filtro)}" placeholder="Buscar usuario, entidad, detalle…" aria-label="Buscar en auditoría">
      <select id="auditoria-accion" data-change="onAuditoriaAccionChange" data-cpass="el" aria-label="Filtrar por acción">
        <option value="">Todas las acciones</option>
        ${acciones.map(a => `<option value="${this._esc(a)}"${a === sel ? ' selected' : ''}>${this._esc(a)}</option>`).join('')}
      </select>
    </div></div>`;
    if (!items.length) {
      return filtroHtml + this._emptyState('Sin registros de auditoría', 'Las acciones sensibles del panel aparecerán aquí.');
    }
    const lista = this._auditoriaFiltradas();
    if (!lista.length) {
      return filtroHtml + this._emptyState('Sin resultados', 'Ninguna entrada coincide con el filtro.');
    }
    const filas = lista.map((it) => {
      const fecha = this._auditoriaFecha(it && it.fecha);
      const usuario = String((it && (it.usuario || it.uid)) || '—');
      const accion = String((it && it.accion) || '');
      const entidad = String((it && it.entidad) || '');
      const registro = String((it && it.registro_id) || '');
      const detalle = this._auditoriaDetalleTexto(it && it.detalle);
      return `<tr>
        <td data-label="Fecha">${this._esc(fecha)}</td>
        <td data-label="Usuario">${this._esc(usuario)}</td>
        <td data-label="Acción"><span class="badge">${this._esc(accion || '—')}</span></td>
        <td data-label="Entidad">${this._esc(entidad || '—')}${registro ? `<span class="backups-meta"> · ${this._esc(registro)}</span>` : ''}</td>
        <td data-label="Detalle">${this._esc(detalle || '—')}</td>
      </tr>`;
    }).join('');
    return filtroHtml + `<div class="card"><div class="card-body-flush">
      <table class="data-table backups-tabla">
        <thead><tr><th scope="col">Fecha</th><th scope="col">Usuario</th><th scope="col">Acción</th><th scope="col">Entidad</th><th scope="col">Detalle</th></tr></thead>
        <tbody>${filas}</tbody>
      </table>
      ${this._auditoriaHayMas ? `<div class="auditoria-mas"><button type="button" class="btn btn-outline-green btn-sm" data-action="_auditoriaCargarMas">Cargar más</button></div>` : ''}
    </div></div>`;
  },

  async renderAuditoria(el) {
    if (!el) return;
    if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina('auditoria')) {
      this._sinPermisoPage(el);
      if (typeof this.injectIcons === 'function') this.injectIcons();
      return;
    }
    const head = this._screenHead({
      eyebrow: 'Herramientas',
      title: 'Visor de auditoría',
      sub: 'Últimas acciones registradas en el panel. Solo lectura y solo administración.',
      acciones: `<button type="button" class="btn btn-outline-green btn-sm" data-action="recargarAuditoria">${this._auditoriaIco('refresh')} Recargar</button>`
    });
    el.innerHTML = `<div class="page-list-container backups-page">${head}
      <div id="auditoria-lista" class="backups-lista" aria-live="polite"><div class="card"><div class="card-body">Cargando auditoría…</div></div></div>
    </div>`;
    if (typeof this.injectIcons === 'function') this.injectIcons();
    await this._cargarAuditoria(el);
  },

  async _cargarAuditoria(el, pagina) {
    const cont = el && typeof el.querySelector === 'function' ? el.querySelector('#auditoria-lista') : null;
    if (!cont) return;
    const page = pagina || 1;
    const pageSize = 50;
    this._auditoriaCargando = true;
    try {
      const res = await API.getAuditoria(pageSize, page);
      const data = res && res.data;
      const nuevos = Array.isArray(data) ? data : (Array.isArray(data && data.data) ? data.data : []);
      if (page === 1) this._auditoriaItems = nuevos;
      else this._auditoriaItems = (Array.isArray(this._auditoriaItems) ? this._auditoriaItems : []).concat(nuevos);
      this._auditoriaPage = page;
      this._auditoriaHayMas = nuevos.length >= pageSize;
      cont.innerHTML = this._auditoriaListaHtml();
    } catch (err) {
      const msg = (err && err.message) || 'No se pudo cargar la auditoría';
      cont.innerHTML = this._emptyState('No se pudo cargar la auditoría', msg, 'Reintentar', 'recargarAuditoria');
    } finally {
      this._auditoriaCargando = false;
      if (typeof this.injectIcons === 'function') this.injectIcons();
    }
  },

  async _auditoriaCargarMas() {
    if (this._auditoriaCargando || !this._auditoriaHayMas) return;
    const el = this._auditoriaPaginaEl();
    await this._cargarAuditoria(el, (this._auditoriaPage || 1) + 1);
  },

  async recargarAuditoria() {
    if (this._auditoriaCargando) return;
    const el = this._auditoriaPaginaEl();
    const cont = el && typeof el.querySelector === 'function' ? el.querySelector('#auditoria-lista') : null;
    if (!cont) return;
    cont.innerHTML = '<div class="card"><div class="card-body">Cargando auditoría…</div></div>';
    await this._cargarAuditoria(el);
  },

  _auditoriaRepintarLista() {
    const el = this._auditoriaPaginaEl();
    const cont = el && typeof el.querySelector === 'function' ? el.querySelector('#auditoria-lista') : null;
    if (!cont) return;
    // Conservar foco y posición del cursor del filtro al repintar (C07).
    const inputAntes = cont.querySelector('#auditoria-buscar');
    const teniaFoco = (typeof document !== 'undefined' && document.activeElement === inputAntes);
    const cursor = (inputAntes && typeof inputAntes.selectionStart === 'number') ? inputAntes.selectionStart : null;
    cont.innerHTML = this._auditoriaListaHtml();
    const inputDespues = cont.querySelector('#auditoria-buscar');
    if (inputDespues && teniaFoco) {
      try { inputDespues.focus(); } catch (e) {}
      if (cursor !== null && typeof inputDespues.setSelectionRange === 'function') {
        try { inputDespues.setSelectionRange(cursor, cursor); } catch (e) {}
      }
    }
    if (typeof this.injectIcons === 'function') this.injectIcons();
  },

  onAuditoriaBuscarInput(el) {
    this._auditoriaFiltro = el && el.value ? el.value : '';
    this._auditoriaRepintarLista();
  },

  onAuditoriaAccionChange(el) {
    this._auditoriaAccion = el && el.value ? el.value : '';
    this._auditoriaRepintarLista();
  }
  };
});
