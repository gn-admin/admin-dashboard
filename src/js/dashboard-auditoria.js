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

  _auditoriaCampoLabel(campo) {
    const mapa = {
      nombre: 'Nombre', apellidos: 'Apellidos', email: 'Email', telefono: 'Teléfono', estado: 'Estado',
      fecha: 'Fecha', importe: 'Importe', microchip: 'Microchip', raza: 'Raza', especie: 'Especie',
      sexo: 'Sexo', notas: 'Notas', activo: 'Activo', rol: 'Rol', slug: 'Slug'
    };
    const k = String(campo || '');
    return mapa[k] || k.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
  },

  _auditoriaValorHtml(valor) {
    if (valor === null || valor === undefined || valor === '') return '<span class="aud-vacio">—</span>';
    const bruto = typeof valor === 'boolean' ? (valor ? 'Sí' : 'No') : this._auditoriaDetalleTexto(valor);
    const max = 90;
    const visible = bruto.length > max ? bruto.slice(0, max).trimEnd() + '…' : bruto;
    return `<span class="aud-valor" title="${this._esc(bruto)}">${this._esc(visible)}</span>`;
  },

  // Convierte el detalle JSON de la auditoría en filas legibles (campo: antes → después)
  // sin perder el valor completo en el title. Si no es JSON, se escapa el texto.
  _auditoriaDetalleHtml(detalle) {
    const bruto = this._auditoriaDetalleTexto(detalle);
    if (!bruto) return '<span class="aud-vacio">—</span>';
    let obj = null;
    if (detalle && typeof detalle === 'object') obj = detalle;
    else if (typeof detalle === 'string') {
      try {
        const p = JSON.parse(detalle);
        if (p && typeof p === 'object' && !Array.isArray(p)) obj = p;
      } catch (e) {}
    }
    if (!obj) {
      const max = 140;
      const visible = bruto.length > max ? bruto.slice(0, max).trimEnd() + '…' : bruto;
      return `<span class="aud-detalle-texto" title="${this._esc(bruto)}">${this._esc(visible)}</span>`;
    }
    const campos = obj.campos && typeof obj.campos === 'object' && !Array.isArray(obj.campos) ? obj.campos : null;
    if (campos) {
      const claves = Object.keys(campos).filter(k => campos[k] !== undefined);
      if (!claves.length) return '<span class="aud-vacio">Sin cambios registrados</span>';
      const filas = claves.map(k => {
        const v = campos[k];
        const etiqueta = this._esc(this._auditoriaCampoLabel(k));
        if (v && typeof v === 'object' && ('antes' in v || 'despues' in v)) {
          return `<span class="aud-cambio"><span class="aud-campo">${etiqueta}:</span>${this._auditoriaValorHtml(v.antes)}<span class="aud-flecha" aria-hidden="true">→</span>${this._auditoriaValorHtml(v.despues)}</span>`;
        }
        return `<span class="aud-cambio"><span class="aud-campo">${etiqueta}:</span>${this._auditoriaValorHtml(v)}</span>`;
      });
      const visibles = filas.slice(0, 3);
      const resto = filas.slice(3);
      const mas = resto.length
        ? `<details class="aud-mas"><summary>+${resto.length} ${this._plural(resto.length, 'campo', 'campos')}</summary><div class="aud-mas-lista">${resto.join('')}</div></details>`
        : '';
      return `<div class="aud-detalle">${visibles.join('')}${mas}</div>`;
    }
    const pares = Object.keys(obj).filter(k => {
      const v = obj[k];
      return v !== undefined && v !== null && typeof v !== 'object';
    });
    if (pares.length) {
      const visibles = pares.slice(0, 4);
      const resto = pares.slice(4);
      const filas = visibles.map(k => `<span class="aud-cambio"><span class="aud-campo">${this._esc(this._auditoriaCampoLabel(k))}:</span>${this._auditoriaValorHtml(obj[k])}</span>`);
      const mas = resto.length
        ? `<details class="aud-mas"><summary>+${resto.length} ${this._plural(resto.length, 'campo', 'campos')}</summary><div class="aud-mas-lista">${resto.map(k => `<span class="aud-cambio"><span class="aud-campo">${this._esc(this._auditoriaCampoLabel(k))}:</span>${this._auditoriaValorHtml(obj[k])}</span>`).join('')}</div></details>`
        : '';
      return `<div class="aud-detalle">${filas.join('')}${mas}</div>`;
    }
    const max = 140;
    const visible = bruto.length > max ? bruto.slice(0, max).trimEnd() + '…' : bruto;
    return `<span class="aud-detalle-texto" title="${this._esc(bruto)}">${this._esc(visible)}</span>`;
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
    let lista = this._auditoriaFiltradas();
    if (!lista.length) {
      return filtroHtml + this._emptyState('Sin resultados', 'Ninguna entrada coincide con el filtro.');
    }
    if (typeof this._tablaOrdenValida === 'function') {
      const campos = ['fecha', 'usuario', 'accion', 'entidad', 'detalle'];
      const orden = this._tablaOrdenValida('auditoria', campos, 'fecha', 'desc');
      const valor = (it) => {
        if (!it) return '';
        if (orden.campo === 'detalle') return this._auditoriaDetalleTexto(it.detalle);
        if (orden.campo === 'usuario') return it.usuario || it.uid || '';
        return it[orden.campo] || '';
      };
      const tipo = (orden.campo === 'fecha') ? 'fecha' : 'texto';
      if (orden.campo === 'fecha' && orden.dir === 'desc') {
        // La hoja ya llega de más reciente a más antigua: no reordenar.
      } else {
        lista = this._ordenarFilas(lista, valor, orden.dir, tipo);
      }
    }
    const filas = lista.map((it) => {
      const fecha = this._auditoriaFecha(it && it.fecha);
      const usuario = String((it && (it.usuario || it.uid)) || '—');
      const accion = String((it && it.accion) || '');
      const entidad = String((it && it.entidad) || '');
      const registro = String((it && it.registro_id) || '');
      return `<tr>
        <td data-label="Fecha">${this._esc(fecha)}</td>
        <td data-label="Usuario">${this._esc(usuario)}</td>
        <td data-label="Acción"><span class="badge">${this._esc(accion || '—')}</span></td>
        <td data-label="Entidad">${this._esc(entidad || '—')}${registro ? `<span class="backups-meta"> · ${this._esc(registro)}</span>` : ''}</td>
        <td data-label="Detalle">${this._auditoriaDetalleHtml(it && it.detalle)}</td>
      </tr>`;
    }).join('');
    return filtroHtml + `<div class="card">${this._tablaOrdenMovil('auditoria', [{ campo: 'fecha', etiqueta: 'Fecha' }, { campo: 'usuario', etiqueta: 'Usuario' }, { campo: 'accion', etiqueta: 'Acción' }, { campo: 'entidad', etiqueta: 'Entidad' }])}<div class="card-body-flush">
      <div class="data-table-wrapper"><table class="data-table backups-tabla">
        <thead><tr>${this._tablaTh('auditoria', 'fecha', 'Fecha', 'fecha')}${this._tablaTh('auditoria', 'usuario', 'Usuario', 'texto')}${this._tablaTh('auditoria', 'accion', 'Acción', 'texto')}${this._tablaTh('auditoria', 'entidad', 'Entidad', 'texto')}<th scope="col">Detalle</th></tr></thead>
        <tbody>${filas}</tbody>
      </table></div>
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
