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
  // ==================== REGISTRO DE ACTIVIDAD ====================
  _tipoLogLabel(tipo) {
    if (typeof Utils !== 'undefined' && Utils.tipoLogLabel) return Utils.tipoLogLabel(tipo);
    const m = {
      adopcion: 'Adopcion', acogida: 'Acogida', candidatura: 'Candidatura',
      apadrinamiento: 'Apadrinamiento', 'apadrinamiento-fin': 'Fin apadrinamiento',
      'padrino-convertido': 'Padrino a socio', gasto: 'Gasto', donacion: 'Donacion',
      contrato: 'Contrato', seguimiento: 'Seguimiento', blacklist: 'Lista negra',
      voluntariado: 'Voluntariado'
    };
    return m[tipo] || tipo || 'General';
  },

  _tipoLogCls(tipo) {
    if (typeof Utils !== 'undefined' && Utils.tipoLogCls) return Utils.tipoLogCls(tipo);
    if (tipo === 'blacklist') return 'descartada';
    if (tipo === 'gasto' || tipo === 'donacion') return 'en_proceso';
    if (tipo === 'adopcion' || tipo === 'candidatura' || tipo === 'contrato') return 'aprobada';
    return '';
  },

  async renderActividad(el) {
    this._cabeceraConBloques(el, {
      eyebrow: 'Auditoría',
      title: 'Actividad',
      sub: 'Quién hizo cada cambio y cuándo. El historial se conserva aunque cambie el registro.'
    }, { toolbar: true, filas: 8 });
    await this._loadListBestEffort('actividad', () => API.getActividad());
    const tv = (f) => { const d = Date.parse(String(f || '').replace(' ', 'T')); return isNaN(d) ? 0 : d; };
    const rows = [...(this.actividad || [])].sort((a, b) => tv(b.fecha) - tv(a.fecha));
    const tipos = Array.from(new Set(rows.map(r => r.tipo).filter(Boolean))).sort();
    const cuerpo = this._renderActividadTabla(rows);
    el.innerHTML = `
      <div class="page-list-container">
        ${this._screenHead({
          eyebrow: 'Auditoría',
          title: 'Actividad',
          sub: 'Quién hizo cada cambio y cuándo. El historial se conserva aunque cambie el registro.',
          pills: [
            this._screenPill(rows.length, 'movimientos'),
            this._screenPill(tipos.length, 'tipos de acción')
          ]
        })}
        <div class="filters-bar screen-toolbar"><div class="search-box"><span class="search-icon" aria-hidden="true"></span><input type="text" aria-label="Buscar en el registro de actividad" placeholder="Buscar en el registro..." data-input="onActividadSearchInput"></div>
          <div class="filter-row">
            <select data-change="onActividadFilterChange" data-cpass="el" aria-label="Filtrar por tipo">
              <option value="">Todos los tipos</option>
              ${tipos.map(t => `<option value="${this._esc(t)}">${this._esc(this._tipoLogLabel(t))}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-outline-green btn-sm" data-action="loadPage" data-arg0="actividad">${Icons.activity} Actualizar</button>
            <button type="button" class="btn btn-outline-green btn-sm" data-action="exportActividadCsv">${Icons.download} CSV</button>
          </div>
        </div>
        <div class="list-header screen-list-head"><span class="response-count" aria-live="polite" aria-atomic="true">${rows.length} registros</span></div>
        <div class="card"><div class="card-body card-body-flush actividad-tabla" id="actividad-tabla">${cuerpo}</div></div>
      </div>
      <div class="page-detail-container"></div>`;
  },

  _renderActividadTabla(rows, tabla) {
    // `tabla` separa el orden del listado de Actividad del de Reportes: cada
    // tabla tiene su estado y su propio control (si no, comparten id).
    const clave = tabla || 'actividad';
    if (!rows.length) {
      return `<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">${Icons.activity}</div><h3>Sin actividad registrada</h3><p>Cada alta, cambio de fase, contrato o gasto deja aqui su rastro. Si acabas de desplegar el backend, vuelve a entrar para cargar el historial.</p></div>`;
    }
    // Orden de la tabla (por defecto, lo más reciente primero). La fecha se
    // compara como marca de tiempo y el tipo por su etiqueta visible.
    const orden = this._tablaOrden(clave, 'fecha', 'desc');
    const claves = {
      fecha: r => this._tsFecha(r.fecha) || null,
      usuario: r => r.usuario || '',
      tipo: r => this._tipoLogLabel(r.tipo),
      detalle: r => r.detalle || r.descripcion || ''
    };
    const lista = this._ordenarFilas(rows, claves[orden.campo] || claves.fecha, orden.dir, orden.campo === 'fecha' ? 'num' : 'texto');
    const columnas = [
      { campo: 'fecha', etiqueta: 'Fecha' },
      { campo: 'usuario', etiqueta: 'Usuario' },
      { campo: 'tipo', etiqueta: 'Tipo' },
      { campo: 'detalle', etiqueta: 'Detalle' }
    ];
    const cabecera = this._tablaTh(clave, 'fecha', 'Fecha', 'fecha')
      + this._tablaTh(clave, 'usuario', 'Usuario', 'texto')
      + this._tablaTh(clave, 'tipo', 'Tipo', 'texto')
      + this._tablaTh(clave, 'detalle', 'Detalle', 'texto');
    return `${this._tablaOrdenMovil(clave, columnas)}<table class="data-table"><thead><tr>${cabecera}</tr></thead><tbody>${lista.map(r => `
      <tr>
        <td data-label="Fecha" style="white-space:nowrap">${this._esc(this._fmtLogFecha(r.fecha))}</td>
        <td data-label="Usuario">${this._esc(r.usuario || '—')}</td>
        <td data-label="Tipo"><span class="estado-badge ${this._tipoLogCls(r.tipo)}">${this._esc(this._tipoLogLabel(r.tipo))}</span></td>
        <td data-label="Detalle">${this._esc(r.detalle || r.descripcion || '')}</td>
      </tr>`).join('')}</tbody></table>`;
  },

  _fmtLogFecha(f) {
    return this._fmtFecha(f);
  },

  filterActividad(container) {
    const q = container?.querySelector('.search-box input')?.value?.toLowerCase() || '';
    const t = container?.querySelector('.filter-row select')?.value || '';
    const c = container?.querySelector('.actividad-tabla') || document.getElementById('actividad-tabla');
    if (!c) return;
    const tv = (f) => { const d = Date.parse(String(f || '').replace(' ', 'T')); return isNaN(d) ? 0 : d; };
    let rows = [...(this.actividad || [])].sort((a, b) => tv(b.fecha) - tv(a.fecha));
    if (t) rows = rows.filter(r => r.tipo === t);
    if (q) rows = rows.filter(r => ((r.usuario || '') + ' ' + (r.detalle || '') + ' ' + (r.descripcion || '') + ' ' + (r.tipo || '')).toLowerCase().includes(q));
    const clave = c.id === 'actividad-tabla-reportes' ? 'actividad-reportes' : 'actividad';
    c.innerHTML = rows.length ? this._renderActividadTabla(rows, clave) : `<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">${Icons.search}</div><h3>Sin resultados</h3><p>Prueba con otra palabra o quita el filtro de tipo.</p></div>`;
    const n = container?.querySelector('.response-count');
    if (n) n.textContent = rows.length + ' registros';
  },

  exportActividadCsv() {
    const tv = (f) => { const d = Date.parse(String(f || '').replace(' ', 'T')); return isNaN(d) ? 0 : d; };
    const rows = [...(this.actividad || [])].sort((a, b) => tv(b.fecha) - tv(a.fecha));
    if (!rows.length) { this.showSnackbar('No hay actividad que exportar', 'warning'); return; }
    const head = ['fecha', 'usuario', 'tipo', 'detalle', 'entidad', 'entidad_id'];
    const esc = v => '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"';
    const csv = [head.join(';')].concat(rows.map(r => head.map(k => esc(r[k])).join(';'))).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'actividad-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    this.showSnackbar('Registro exportado', 'success');
  }
  };
});
