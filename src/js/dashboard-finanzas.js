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
// ==================== DONACIONES ====================
_totalDonaciones(list) {
  return (list || []).reduce((s, d) => s + (parseFloat(String(d.importe).replace(',', '.')) || 0), 0);
},

_euros(v) {
  if (typeof Utils !== 'undefined' && Utils.euros) return Utils.euros(v);
  return (parseFloat(String(v ?? '').replace(',', '.')) || 0)
    .toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
},

async renderDonaciones(el) {
  if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina('donaciones')) {
    this._sinPermisoPage(el); this.injectIcons(); return;
  }
  this._cabeceraConBloques(el, {
    eyebrow: 'Finanzas',
    title: 'Donaciones',
    sub: 'Aportaciones puntuales y donaciones recurrentes de particulares y empresas.'
  }, { kpis: 2, toolbar: true, filas: 6 });
  await this._loadList('donaciones', () => API.getDonaciones());
  const total = this._totalDonaciones(this.donaciones);
  const mes = this._sumaMes(this.donaciones, d => d.fecha, d => d.importe);
  // La fila de configuración del alta de Teaming no es una donación.
  this._tablaOrden('donaciones', 'fecha', 'desc');
  const ordenDon = this._tablaOrden('donaciones');
  const baseDon = (this.donaciones || []).filter(d => !(this._tmEsAlta && this._tmEsAlta(d)));
  const tipoDon = ordenDon.campo === 'fecha' ? 'fecha' : (ordenDon.campo === 'importe' ? 'num' : 'texto');
  const items = this._ordenarFilas(baseDon, ordenDon.campo, ordenDon.dir, tipoDon);
  el.innerHTML = `
    <div class="page-list-container">
      ${this._screenHead({
        eyebrow: 'Finanzas',
        title: 'Donaciones',
        sub: 'Aportaciones puntuales y donaciones recurrentes de particulares y empresas.',
      })}
      <div class="stats-grid" style="margin-bottom:16px">
        <div class="stat-card screen-stat"><div class="stat-card-icon green">${Icons.heart}</div><div class="stat-card-info"><div class="stat-card-label">Total donado</div><div class="stat-card-value">${this._euros(total)} €</div><div class="stat-card-change">${items.length} ${items.length === 1 ? 'donación registrada' : 'donaciones registradas'}</div></div></div>
        <div class="stat-card screen-stat screen-stat--blue"><div class="stat-card-icon blue">${Icons.trendingUp}</div><div class="stat-card-info"><div class="stat-card-label">Este mes</div><div class="stat-card-value">${this._euros(mes.cur)} €</div><div class="stat-card-change">${this._euros(mes.prev)} € el mes pasado</div></div></div>
      </div>
      ${typeof this._tmPanelHtml === 'function' ? this._tmPanelHtml() : ''}
      <div class="list-header screen-list-head"><span class="response-count" aria-live="polite" aria-atomic="true">${items.length} ${items.length === 1 ? 'donación' : 'donaciones'}</span><button type="button" class="btn btn-primary btn-sm" data-action="showDonacionForm">${Icons.plus} Nueva</button></div>
      <div class="card">${this._tablaOrdenMovil('donaciones', [{ campo: 'fecha', etiqueta: 'Fecha' }, { campo: 'donante', etiqueta: 'Donante' }, { campo: 'importe', etiqueta: 'Importe' }])}<div class="card-body-flush"><table class="data-table"><thead><tr>${this._tablaTh('donaciones', 'fecha', 'Fecha', 'fecha')}${this._tablaTh('donaciones', 'donante', 'Donante', 'texto')}${this._tablaTh('donaciones', 'importe', 'Importe', 'num')}<th scope="col"><span class="sr-only">Acciones</span></th></tr></thead><tbody>${items.length ? items.map(d => `<tr data-don-row="1"><td data-label="Fecha">${d.fecha ? this._fmtFecha(d.fecha).split(' ')[0] : '—'}</td>      <td data-label="Donante"><span class="donante-valor">${this._esc(d.donante || '')}${this._apdEsPago && this._apdEsPago(d) ? ' <span class="apadrinamiento-tag" title="Cuota de apadrinamiento">Apadrinamiento</span>' : ''}${this._tmNormalizar && this._tmNormalizar(d) ? ' <span class="apadrinamiento-tag" title="Liquidación mensual de Teaming">Teaming</span>' : ''}</span></td><td data-label="Importe">${this._euros(d.importe)} €</td><td data-label="Acciones" class="table-actions"><button type="button" class="btn btn-row-action btn-sm" data-action="deleteDonacion" data-arg0="${this._esc(d.id)}" aria-label="Eliminar donación de ${this._esc(d.donante || 'donante')}" title="Eliminar donación">${Icons.trash}</button></td></tr>`).join('') : `<tr><td colspan="4" class="table-empty"><div>Aún no hay donaciones.</div><button type="button" class="btn btn-primary btn-sm mt-2" data-action="showDonacionForm">${Icons.plus} Nueva donación</button></td></tr>`}</tbody></table></div></div>
      <div class="lista-paginacion" data-pag-lista="donaciones"></div>
    </div>
    <div class="page-detail-container"></div>`;
  this._paginarLista('donaciones', el.querySelector('.page-list-container'), { reiniciarMatch: true });
},

showDonacionForm(opciones) {
  // Una sola entrada: se elige donación general o liquidación de Teaming y se
  // muestra el juego de campos que toca, para no llenar Donaciones de bloques.
  const o = typeof opciones === 'string' ? { tipo: opciones } : (opciones || {});
  const teaming = o.tipo === 'teaming';
  const hoy = new Date();
  const mesActual = hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0');
  const periodo = /^\d{4}-\d{2}$/.test(String(o.periodo || '')) ? String(o.periodo) : mesActual;
  this.showFormModal(teaming ? 'Liquidación de Teaming' : 'Nueva donación', `
    <form data-submit="saveDonacion" data-omitir-conflicto="1">
    <div class="form-group"><label for="dn-tipo">Tipo *</label><select id="dn-tipo" data-change="_toggleDonacionTipo"><option value="general"${teaming ? '' : ' selected'}>Donación general</option><option value="teaming"${teaming ? ' selected' : ''}>Liquidación de Teaming</option></select></div>
    <div id="dn-general-fields" style="${teaming ? 'display:none' : ''}">
      <div class="form-row"><div class="form-group"><label for="dn-donante">Donante *</label><input type="text" id="dn-donante" placeholder="Nombre o Anónimo"></div>
      <div class="form-group"><label for="dn-importe">Importe (€) *</label><input type="text" id="dn-importe" placeholder="Ej: 50" inputmode="decimal"></div></div>
      <div class="form-row"><div class="form-group"><label for="dn-fecha">Fecha *</label><input type="date" id="dn-fecha" value="${hoy.toISOString().slice(0, 10)}"></div>
      <div class="form-group"><label for="dn-notas">Notas</label><input type="text" id="dn-notas" placeholder="Opcional"></div></div>
    </div>
    <div id="dn-teaming-fields" style="${teaming ? '' : 'display:none'}">
      <p class="apadrinamiento-nota">Se guarda como una sola donación. Neto = teamers × 1 € − comisión; si el abono real difiere, corrige el neto y quedará marcado como descuadre.</p>
      <div class="form-row">
        <div class="form-group"><label for="tm-periodo">Mes liquidado *</label><input type="month" id="tm-periodo" value="${periodo}"></div>
        <div class="form-group"><label for="tm-fecha">Fecha del abono *</label><input type="date" id="tm-fecha" value="${hoy.toISOString().slice(0, 10)}"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label for="tm-teamers">Teamers *</label><input type="number" id="tm-teamers" min="1" step="1" inputmode="numeric"></div>
        <div class="form-group"><label for="tm-comision">Comisión (€)</label><input type="text" id="tm-comision" value="0" inputmode="decimal"></div>
      </div>
      <div class="form-group"><label for="tm-neto">Neto abonado (€) *</label><input type="text" id="tm-neto" inputmode="decimal" placeholder="Vacío: teamers × 1 € − comisión"></div>
      <div class="form-group"><label for="tm-notas">Notas</label><input type="text" id="tm-notas" placeholder="Opcional: referencia del abono"></div>
    </div>
    <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">${teaming ? 'Guardar liquidación' : 'Guardar'}</button></div>
    </form>`);
},

_toggleDonacionTipo() {
  const t = document.getElementById('dn-tipo');
  const teaming = !!t && t.value === 'teaming';
  const general = document.getElementById('dn-general-fields');
  const tm = document.getElementById('dn-teaming-fields');
  if (general) general.style.display = teaming ? 'none' : '';
  if (tm) tm.style.display = teaming ? '' : 'none';
  const titulo = document.getElementById('form-title');
  if (titulo) titulo.textContent = teaming ? 'Liquidación de Teaming' : 'Nueva donación';
  const enviar = document.querySelector('form[data-submit="saveDonacion"] button[type="submit"]');
  if (enviar) enviar.textContent = teaming ? 'Guardar liquidación' : 'Guardar';
},

async saveDonacion(e) {
  e.preventDefault();
  // La liquidación de Teaming se elige en el mismo formulario y tiene su
  // propio guardado (valida mes, teamers y neto antes de escribir).
  const tipo = document.getElementById('dn-tipo');
  if (tipo && tipo.value === 'teaming') return this.saveTeaming(e);
  const finGuardar = this._guardando(e.target);
  if (!finGuardar) return;
  const donante = document.getElementById('dn-donante').value.trim();
  const importe = document.getElementById('dn-importe').value.trim().replace(',', '.');
  const importeNum = Number(importe);
  const fecha = (document.getElementById('dn-fecha').value || '').trim() || this._hoyInput();
  if (!donante || !isFinite(importeNum) || importeNum <= 0 || !this._fechaValida(fecha)) {
    this.showSnackbar('Completa donante, importe mayor que 0 y fecha válida', 'warning'); finGuardar(); return;
  }
  const row = {
    id: 'don_' + Date.now().toString(36),
    donante,
    importe,
    fecha,
    notas: document.getElementById('dn-notas').value.trim()
  };
  this.donaciones.push(row);
  this.saveLocal();
  this._apiCreateRow(() => API.createDonacion(row), { m: 'createDonacion', a: [row] });
  this._regLog('donacion', 'Donación de ' + donante + ' (' + importe + ' €)', 'donacion', row.id);
  finGuardar();
  this.closeFormModal();
  this.renderDonaciones(document.getElementById('page-donaciones'));
  this.showSnackbar('Donación guardada', 'success');
},

async deleteDonacion(id) {
  const busyKey = 'del-don:' + id;
  if (!this._busyStart(busyKey)) return;
  try {
  if (!(await this._confirm('¿Eliminar esta donación?', 'Eliminar'))) return;
  try {
    const res = await API.deleteDonacion(id);
    this._assertDeleted(res, 'La donación');
  } catch (err) { this._snackErr(err, 'No se pudo eliminar: ' + this._errMsg(err)); return; }
  this.donaciones = (this.donaciones || []).filter(x => x.id !== id);
  this.saveLocal();
  this.renderDonaciones(document.getElementById('page-donaciones'));
  this.showSnackbar('Donación eliminada', 'success');

  } finally {
    this._busyEnd(busyKey);
  }
},

// ==================== ALMACEN (dummy local: sin backend) ====================
_bajoStock(it) {
  const min = parseFloat(it.minimo) || 0;
  return min > 0 && (parseFloat(it.cantidad) || 0) <= min;
},

async renderAlmacen(el) {
  if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina('almacen')) {
    this._sinPermisoPage(el); this.injectIcons(); return;
  }
  this._cabeceraConBloques(el, {
    eyebrow: 'Recursos',
    title: 'Almacén',
    sub: 'Pienso, medicación, limpieza y material de la asociación.'
  }, { toolbar: true, filas: 6 });
  await this._loadList('inventario', () => API.getInventario());
  this._tablaOrden('almacen', 'nombre', 'asc');
  const ordenAlm = this._tablaOrden('almacen');
  const items = this._ordenarFilas(this.inventario || [], ordenAlm.campo, ordenAlm.dir, ordenAlm.campo === 'cantidad' ? 'num' : 'texto');
  const bajo = items.filter(it => this._bajoStock(it)).length;
  const unidades = items.reduce((n, it) => n + (parseFloat(it.cantidad) || 0), 0);
  const filas = items.map(it => {
    const low = this._bajoStock(it);
    const minimo = parseFloat(it.minimo) || 0;
    const unidad = this._esc(it.unidad || 'uds.');
    return `<tr class="almacen-fila${low ? ' is-low' : ''}">
      <td data-label="Artículo">
        <div class="almacen-articulo">
          <span class="almacen-icono" aria-hidden="true">${Icons.box}</span>
          <span class="almacen-identidad"><b>${this._esc(it.nombre || '')}</b></span>
        </div>
      </td>
      <td data-label="Stock">
        <div class="almacen-stock">
          <span class="almacen-cantidad">${this._esc(String(it.cantidad ?? '0'))}</span>
          <span class="almacen-unidad">${unidad}</span>
          ${low ? '<span class="estado-badge descartada">Bajo mínimo</span>' : ''}
          ${minimo > 0 ? `<small class="almacen-minimo">Mín. ${this._esc(String(it.minimo))}</small>` : ''}
        </div>
      </td>
      <td data-label="Acciones" class="table-actions">
        <div class="almacen-acciones">
          <button type="button" class="btn btn-outline-green btn-sm" data-action="ajustarInventario" data-arg0="${this._esc(it.id)}" data-arg1="-1" aria-label="Reducir stock de ${this._esc(it.nombre || 'artículo')}">−1</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="ajustarInventario" data-arg0="${this._esc(it.id)}" data-arg1="1" aria-label="Aumentar stock de ${this._esc(it.nombre || 'artículo')}">+1</button>
          <details class="action-menu"><summary class="btn btn-outline-green btn-sm" aria-label="Más acciones" title="Más acciones">⋮</summary><div class="action-menu-list">
            <button type="button" class="btn btn-outline-green btn-sm" data-action="showInventarioForm" data-arg0="${this._esc(it.id)}">${Icons.pencil} Editar</button>
            <button type="button" class="btn btn-danger btn-sm" data-action="deleteInventario" data-arg0="${this._esc(it.id)}" aria-label="Eliminar ${this._esc(it.nombre || 'artículo')}" title="Eliminar">${Icons.trash} Eliminar</button>
          </div></details>
        </div>
      </td>
    </tr>`;
  }).join('');
  el.innerHTML = `
    <div class="page-list-container">
      ${this._screenHead({
        eyebrow: 'Recursos',
        title: 'Almacén',
        sub: 'Pienso, medicación, limpieza y material de la asociación.',
      })}
      <div class="almacen-guia">
        <span class="almacen-guia-icon" aria-hidden="true">${Icons.box}</span>
        <div class="almacen-guia-copy">
          <b>Control de existencias</b>
          <p>La documentación vive en la ficha de cada animal; el dinero, en Gastos y Donaciones.</p>
          <small>Usa −1 y +1 para compras y consumos; el mínimo activa el aviso de reposición.</small>
        </div>
      </div>
      ${bajo ? `<div class="almacen-aviso" role="status">${Icons.alertTriangle}<div><b>${bajo === 1 ? '1 artículo necesita reposición' : bajo + ' artículos necesitan reposición'}</b><span>Revisa las existencias marcadas como «Bajo mínimo».</span></div></div>` : ''}
      <div class="list-header screen-list-head almacen-list-head"><span class="response-count" aria-live="polite" aria-atomic="true">${items.length === 1 ? '1 artículo' : items.length + ' artículos'}</span><button type="button" class="btn btn-primary btn-sm" data-action="showInventarioForm">${Icons.plus} Nuevo artículo</button></div>
      <div class="card almacen-card">${this._tablaOrdenMovil('almacen', [{ campo: 'nombre', etiqueta: 'Artículo' }, { campo: 'cantidad', etiqueta: 'Stock' }])}<div class="card-body-flush"><table class="data-table almacen-tabla"><thead><tr>${this._tablaTh('almacen', 'nombre', 'Artículo', 'texto')}${this._tablaTh('almacen', 'cantidad', 'Stock', 'num')}<th scope="col"><span class="sr-only">Acciones</span></th></tr></thead><tbody>${items.length ? filas : `<tr><td colspan="3" class="table-empty"><div class="almacen-vacio">${Icons.box}<b>Almacén vacío</b><p>Añade el primer artículo para empezar a controlar su stock.</p><button type="button" class="btn btn-primary btn-sm" data-action="showInventarioForm">${Icons.plus} Nuevo artículo</button></div></td></tr>`}</tbody></table></div></div>
    </div>
    <div class="page-detail-container"></div>`;
},

showInventarioForm(id) {
  const data = id ? this._byId(this.inventario, id) : null;
  const isEdit = !!data;
  this.showFormModal(isEdit ? 'Editar artículo' : 'Nuevo artículo', `
    <form data-submit="saveInventario" data-sarg0="${data ? this._esc(data.id) : ''}"${isEdit ? '' : ' data-omitir-conflicto="1"'}>
    <div class="form-row"><div class="form-group"><label for="iv-nombre">Artículo *</label><input type="text" id="iv-nombre" required value="${this._esc(data?.nombre || '')}" placeholder="Ej: Pienso cachorro"></div>
    <div class="form-group"><label for="iv-unidad">Unidad</label><input type="text" id="iv-unidad" value="${this._esc(data?.unidad || '')}" placeholder="Ej: sacos, latas"></div></div>
    <div class="form-row"><div class="form-group"><label for="iv-cantidad">Cantidad *</label><input type="number" id="iv-cantidad" required step="any" value="${data?.cantidad ?? ''}" placeholder="Ej: 12"></div>
    <div class="form-group"><label for="iv-minimo">Mínimo (aviso)</label><input type="number" id="iv-minimo" step="any" value="${data?.minimo ?? ''}" placeholder="Ej: 2"></div></div>
    <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar</button></div>
    </form>`);
},

async saveInventario(e, id) {
  e.preventDefault();
  const finGuardar = this._guardando(e.target);
  if (!finGuardar) return;
  const nombre = document.getElementById('iv-nombre').value.trim();
  const cantidad = parseFloat(document.getElementById('iv-cantidad').value);
  if (!nombre || isNaN(cantidad)) { this.showSnackbar('Completa nombre y cantidad válida', 'warning'); finGuardar(); return; }
  if (id) {
    const it = this._byId(this.inventario, id);
    const data = {
      nombre,
      unidad: document.getElementById('iv-unidad').value.trim(),
      cantidad,
      minimo: parseFloat(document.getElementById('iv-minimo').value) || 0
    };
    try {
      const res = await API.updateInventario(id, data);
      if (!res.data) throw new Error('sin datos');
      if (it) Object.assign(it, data);
    } catch (err) {
      this._snackErr(err, 'No se pudo guardar: ' + this._errMsg(err));
      finGuardar();
      return;
    }
  } else {
    const row = {
      id: 'inv_' + Date.now().toString(36),
      nombre,
      unidad: document.getElementById('iv-unidad').value.trim(),
      cantidad,
      minimo: parseFloat(document.getElementById('iv-minimo').value) || 0
    };
    try {
      const res = await API.createInventario(row);
      this.inventario.push(res.data || row);
    } catch (err) {
      this.inventario.push(row);
      this._enqueueOp({ m: 'createInventario', a: [row] });
    }
  }
  this.saveLocal();
  finGuardar();
  this.closeFormModal();
  this.renderAlmacen(document.getElementById('page-almacen'));
  this.showSnackbar(id ? 'Artículo actualizado' : 'Artículo creado', 'success');
},

_ajustarCantidadInventario(cantidad, delta) {
  const base = parseFloat(cantidad);
  const paso = parseFloat(delta);
  return Math.max(0, (Number.isFinite(base) ? base : 0) + (Number.isFinite(paso) ? paso : 0));
},

ajustarInventario(id, delta) {
  const it = this._byId(this.inventario, id);
  if (!it) return;
  it.cantidad = this._ajustarCantidadInventario(it.cantidad, delta);
  this.saveLocal();
  this._updateLocalYApi('inventario', it);
  this.renderAlmacen(document.getElementById('page-almacen'));
},

async deleteInventario(id) {
  const busyKey = 'del-inv:' + id;
  if (!this._busyStart(busyKey)) return;
  try {
  if (!(await this._confirm('¿Eliminar este artículo?', 'Eliminar'))) return;
  try {
    const res = await API.deleteInventario(id);
    this._assertDeleted(res, 'El artículo');
  } catch (err) { this._snackErr(err, 'No se pudo eliminar: ' + this._errMsg(err)); return; }
  this.inventario = (this.inventario || []).filter(x => x.id !== id);
  this.saveLocal();
  this.renderAlmacen(document.getElementById('page-almacen'));
  this.showSnackbar('Artículo eliminado', 'success');

  } finally {
    this._busyEnd(busyKey);
  }
},

  };
});
