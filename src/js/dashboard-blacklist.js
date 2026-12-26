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
// ==================== BLACKLIST ====================
async renderBlacklist(el) {
  if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina('blacklist')) {
    this._sinPermisoPage(el); this.injectIcons(); return;
  }
  await this._loadList('blacklist', () => API.getBlacklist());
  const totalPersonas = (this.blacklist || []).length;
  const textoPersonas = this._plural(totalPersonas, 'persona', 'personas');
  const textoRegistros = this._plural(totalPersonas, 'registro', 'registros');
  this._blBusqueda = '';
  el.innerHTML = `
    <div class="page-list-container">
      ${this._screenHead({
        eyebrow: 'Seguridad',
        title: 'Lista negra',
        sub: 'Personas que no deben recibir animales ni acogida. El panel avisa si una persona de esta lista envía una solicitud.',
        pills: [
          `<span class="screen-pill" id="blacklist-pill-total"><b>${totalPersonas}</b> ${this._esc(textoRegistros)}</span>`
        ]
      })}
      <div class="list-header screen-list-head">
        <span class="response-count" id="blacklist-count" aria-live="polite" aria-atomic="true">${totalPersonas} ${textoPersonas}</span>
        <div class="search-box bl-search">
          <span class="search-icon" aria-hidden="true"></span>
          <input type="search" id="blacklist-search" aria-label="Buscar en lista negra por nombre, email, teléfono, motivo, notas u origen" placeholder="Buscar nombre, email o teléfono…" autocomplete="off" data-input="onBlacklistSearchInput">
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-action="showAddBlacklist">${Icons.plus} Añadir</button>
      </div>
      <div id="blacklist-list-container">${this._renderBlacklistCards()}</div>
    </div>`;
  this._animaListado(document.getElementById('blacklist-list-container'));
},

_blFiltrados(search = '') {
  const q = this._normCampo(search || '');
  const filas = (this.blacklist || []).map((bl, i) => ({ bl, i }));
  if (!q) return filas;
  return filas.filter(({ bl }) => this._normCampo([
    bl.nombre || '', bl.apellidos || '', bl.email || '', bl.telefono || '', bl.motivo || '', bl.notas || '',
    bl.origen || '', this._blOrigenTexto(bl)
  ].join(' ')).includes(q));
},

// Origen del registro: 'solicitud' si se creó desde una solicitud; si no, 'manual'.
_blOrigen(bl) {
  const o = String((bl && bl.origen) || 'manual').trim().toLowerCase();
  return o === 'solicitud' ? 'solicitud' : 'manual';
},

_blOrigenTexto(bl) {
  return this._blOrigen(bl) === 'solicitud' ? 'Solicitud' : 'Manual';
},

_blIniciales(bl) {
  const a = String((bl && bl.nombre) || '').trim();
  const b = String((bl && bl.apellidos) || '').trim();
  const ini = ((a ? a[0] : '') + (b ? b[0] : '')).toUpperCase();
  return ini || '?';
},

_pintarListaBlacklist() {
  const q = this._blBusqueda || '';
  const total = (this.blacklist || []).length;
  const visibles = this._blFiltrados(q).length;
  const cont = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('blacklist-list-container') : null;
  if (cont) cont.innerHTML = this._renderBlacklistCards(q);
  const count = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('blacklist-count') : null;
  if (count) {
    const personas = this._plural(total, 'persona', 'personas');
    count.textContent = this._normCampo(q) ? `${visibles} de ${total} ${personas}` : `${total} ${personas}`;
  }
  const pill = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('blacklist-pill-total') : null;
  if (pill) pill.innerHTML = `<b>${total}</b> ${this._esc(this._plural(total, 'registro', 'registros'))}`;
},

filterBlacklist(input) {
  this._blBusqueda = input ? String(input.value || '') : '';
  this._pintarListaBlacklist();
},

clearBlacklistSearch() {
  this._blBusqueda = '';
  const inp = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('blacklist-search') : null;
  if (inp) {
    inp.value = '';
    if (typeof inp.focus === 'function') inp.focus();
  }
  this._pintarListaBlacklist();
},

// Clave estable por fila de la lista negra: usa el id si existe y, si no,
// 'idx:<i>' con el indice en la lista COMPLETA. Antes se pasaba el indice
// del array ya filtrado por la busqueda, asi que un borrado con filtro
// eliminaba otra persona. 'idx:' solo existe en memoria (el backend pide id).
_blClave(bl, idx) { return (bl && bl.id) ? String(bl.id) : 'idx:' + idx; },
_blPorClave(clave) {
  const lista = this.blacklist || [];
  if (clave != null && String(clave).indexOf('idx:') === 0) {
    const i = Number(String(clave).slice(4));
    return (Number.isInteger(i) && i >= 0 && i < lista.length) ? { item: lista[i], index: i } : null;
  }
  const i = lista.findIndex(b => String(b.id) === String(clave));
  return i >= 0 ? { item: lista[i], index: i } : null;
},

_renderBlacklistCards(search='') {
  const q = this._normCampo(search || '');
  const idxs = this._blFiltrados(search);
  if(!idxs.length) {
    if (q) return '<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">'+Icons.search+'</div><h3>Sin resultados</h3><p>No hay coincidencias para esta búsqueda. Prueba con otro nombre, email, teléfono, motivo u origen.</p><button type="button" class="btn btn-outline-green btn-sm" style="margin-top:12px" data-action="clearBlacklistSearch">Limpiar búsqueda</button></div>';
    return '<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">'+Icons.checkCircle+'</div><h3>Lista negra vacía</h3><p>No hay personas en la lista negra.</p><button type="button" class="btn btn-primary btn-sm" style="margin-top:12px" data-action="showAddBlacklist">'+Icons.plus+' Añadir persona</button></div>';
  }
  return idxs.map(({bl,i})=>{
    const k=this._esc(this._blClave(bl,i));
    const nombre = (((bl.nombre||'')+' '+(bl.apellidos||'')).trim()) || 'Persona sin nombre';
    const email = String(bl.email||'').trim();
    const telefono = String(bl.telefono||'').trim();
    const telHref = telefono.replace(/[^\d+]/g,'');
    const motivo = String(bl.motivo||'').trim() || 'Sin motivo indicado';
    const notas = String(bl.notas||'').trim();
    const fecha = bl.fecha ? this._fmtFecha(bl.fecha) : '';
    const contacto = (email || telefono)
      ? `<div class="bl-card-contacto">${email?`<a class="bl-card-contacto-item" href="mailto:${this._esc(email)}" title="Enviar email">${Icons.mail}<span>${this._esc(email)}</span></a>`:''}${telefono?`<a class="bl-card-contacto-item" href="tel:${this._esc(telHref)}" title="Llamar">${Icons.phone}<span>${this._esc(telefono)}</span></a>`:''}</div>`
      : '';
    return `<article class="bl-card">
      <div class="bl-card-header">
        <div class="bl-card-ident">
          <span class="bl-card-avatar" aria-hidden="true">${this._esc(this._blIniciales(bl))}</span>
          <div class="bl-card-ident-text">
            <h3 class="bl-card-name">${this._esc(nombre)}</h3>
            <span class="bl-card-origen" title="Origen del registro">${this._esc(this._blOrigenTexto(bl))}</span>
          </div>
        </div>
        <div class="bl-card-actions">
          <button type="button" class="btn btn-outline-green btn-sm" data-action="showEditBlacklistItem" data-arg0="${k}" aria-label="Editar ${this._esc(nombre)}" title="Editar">${Icons.pencil}<span>Editar</span></button>
          <button type="button" class="btn btn-outline-danger btn-sm" data-action="removeBlacklistItem" data-arg0="${k}" aria-label="Eliminar ${this._esc(nombre)}" title="Eliminar">${Icons.trash}<span>Eliminar</span></button>
        </div>
      </div>
      ${contacto}
      <div class="bl-card-motivo"><span class="bl-card-motivo-label">Motivo</span><span>${this._esc(motivo)}</span></div>
      ${notas?`<div class="bl-card-notas"><span class="bl-card-notas-label">Notas</span><p>${this._esc(notas)}</p></div>`:''}
      <div class="bl-card-meta">${fecha?'Añadido el '+this._esc(fecha):'Sin fecha de registro'}</div>
    </article>`;
  }).join('');
},

_blMotivoOpciones() {
  return [
    { v: 'Incompatible con animales', l: 'Incompatible con animales' },
    { v: 'Vivienda inadecuada', l: 'Vivienda inadecuada' },
    { v: 'Historial de maltrato', l: 'Historial de maltrato' },
    { v: 'Informacion falsa', l: 'Información falsa' },
    { v: 'Sin compromiso', l: 'Sin compromiso' },
    { v: 'Otros', l: 'Otros' }
  ];
},

_blMotivoOpcionesHtml(seleccionado) {
  const actual = String(seleccionado || '');
  const ops = this._blMotivoOpciones();
  const extra = actual && !ops.some(o => o.v === actual)
    ? `<option value="${this._esc(actual)}" selected>${this._esc(actual)}</option>`
    : '';
  return '<option value="">Selecciona un motivo…</option>'
    + ops.map(o => `<option value="${this._esc(o.v)}"${o.v === actual ? ' selected' : ''}>${this._esc(o.l)}</option>`).join('')
    + extra;
},

_blacklistAbrirFormulario(data, id) {
  if (typeof this._esAdminRol === 'function' && !this._esAdminRol()) {
    this.showSnackbar('Solo un administrador puede editar la lista negra.', 'warning');
    return;
  }
  const isEdit = id !== undefined && id !== null && id !== '';
  if (typeof this.showFormModal !== 'function') return;
  this.showFormModal(isEdit ? 'Editar persona · Lista negra' : 'Añadir a lista negra', this._blacklistFormHTML(isEdit ? data : null, isEdit ? id : undefined));
},

showAddBlacklist() {
  this._blacklistAbrirFormulario();
},

showEditBlacklistItem(id) {
  const hit = this._blPorClave(id);
  if (!hit) { this.showSnackbar('No se encontró el registro. Recarga la lista e inténtalo de nuevo.', 'warning'); return; }
  this._blacklistAbrirFormulario(hit.item, id);
},

_blacklistFormHTML(data, id) {
  const isEdit = id !== undefined && id !== null && id !== '';
  const v = (x) => this._esc(x == null ? '' : String(x));
  return `<form data-submit="saveBlacklistItem" data-sarg0="${isEdit ? v(String(id)) : ''}"${isEdit ? '' : ' data-omitir-conflicto="1"'}>
    <div class="alert-item ${isEdit ? 'info' : 'danger'}" style="margin-bottom:14px">${Icons.ban} <span>${isEdit
      ? 'Actualiza los datos o el motivo. Los cambios se aplican al instante.'
      : 'Al guardar, esta persona quedará en la lista negra y se avisará al revisar sus solicitudes.'}</span></div>
    <fieldset class="form-section">
      <legend>Datos de la persona</legend>
      <div class="form-row">
        <div class="form-group"><label for="bl-nombre">Nombre *</label><input type="text" id="bl-nombre" value="${v(data?.nombre)}" required maxlength="120" autocomplete="off" placeholder="Ej: Ana"></div>
        <div class="form-group"><label for="bl-apellidos">Apellidos *</label><input type="text" id="bl-apellidos" value="${v(data?.apellidos)}" required maxlength="120" autocomplete="off" placeholder="Ej: Pérez"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label for="bl-email">Email</label><input type="email" id="bl-email" value="${v(data?.email)}" maxlength="180" autocomplete="off" placeholder="Opcional"></div>
        <div class="form-group"><label for="bl-telefono">Teléfono</label><input type="tel" id="bl-telefono" value="${v(data?.telefono)}" maxlength="40" inputmode="tel" autocomplete="off" placeholder="Opcional"></div>
      </div>
    </fieldset>
    <fieldset class="form-section">
      <legend>Motivo y detalle</legend>
      <div class="form-group"><label for="bl-motivo">Motivo *</label><select id="bl-motivo" required>${this._blMotivoOpcionesHtml(data?.motivo)}</select></div>
      <div class="form-group"><label for="bl-notas">Notas</label><textarea id="bl-notas" rows="3" maxlength="1000" placeholder="Detalles opcionales: qué ocurrió, fechas, personas implicadas…">${v(data?.notas)}</textarea></div>
    </fieldset>
    <div class="form-actions">
      <button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button>
      <button type="submit" class="btn btn-primary">${isEdit ? 'Guardar cambios' : 'Añadir a lista negra'}</button>
    </div>
  </form>`;
},

// Boton de la ficha de una solicitud. La lista negra solo la escribe un admin
// (backend: adminOnly), asi que no se pinta para el resto de roles.
_btnListaNegraSolicitud(surveyId, responseId, yaEnLista) {
  const listaCargada = this._loaded.blacklist || !!(this._cached && this._cached.blacklist);
  if (!this._esAdminRol() || yaEnLista || !listaCargada) return '';
  return `<button type="button" class="btn btn-danger btn-sm" data-action="showBlacklistFromSolicitud" data-arg0="${this._esc(surveyId)}" data-arg1="${this._esc(String(responseId))}" aria-label="Añadir a la lista negra" title="Añadir a la lista negra">${Icons.ban} Lista negra</button>`;
},

_blacklistSolicitudFormHTML(surveyId, responseId) {
  const r = (this.responses[surveyId] || []).find(x => String(x.id) === String(responseId));
  if (!r) return '';
  return `<div class="alert-item danger" style="margin-bottom:14px">${Icons.ban} <span>Quedará registrada en la <b>lista negra</b> con el motivo indicado.</span></div>
    <form data-submit="saveBlacklistFromSolicitud" data-sarg0="${this._esc(surveyId)}" data-sarg1="${this._esc(String(responseId))}" data-omitir-conflicto="1">
      <div class="form-row"><div class="form-group"><label for="bls-nombre">Nombre *</label><input type="text" id="bls-nombre" value="${this._esc(r.nombre || '')}" required></div><div class="form-group"><label for="bls-apellidos">Apellidos *</label><input type="text" id="bls-apellidos" value="${this._esc(r.apellidos || '')}" required></div></div>
      <div class="form-row"><div class="form-group"><label for="bls-email">Email</label><input type="email" id="bls-email" value="${this._esc(r.email || '')}"></div><div class="form-group"><label for="bls-telefono">Teléfono</label><input type="tel" id="bls-telefono" value="${this._esc(r.telefono || '')}"></div></div>
      <div class="form-group"><label for="bls-motivo">Motivo *</label><select id="bls-motivo" required>${this._blMotivoOpcionesHtml('')}</select></div>
      <div class="form-group"><label for="bls-notas">Notas</label><textarea id="bls-notas" rows="2" placeholder="Detalles opcionales"></textarea></div>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-danger">Añadir a lista negra</button></div>
    </form>`;
},

showBlacklistFromSolicitud(surveyId, responseId) {
  if (!this._esAdminRol()) { this.showSnackbar('Solo un administrador puede editar la lista negra.', 'warning'); return; }
  const r = (this.responses[surveyId] || []).find(x => String(x.id) === String(responseId));
  if (!r) { this.showSnackbar('Solicitud no encontrada. Recarga la lista.', 'warning'); return; }
  const nombre = ((r.nombre || '') + ' ' + (r.apellidos || '')).trim();
  this.showFormModal('Añadir a lista negra · ' + (nombre || 'solicitud'), this._blacklistSolicitudFormHTML(surveyId, responseId));
},

async saveBlacklistFromSolicitud(e, surveyId, responseId) {
  e.preventDefault();
  if (!this._esAdminRol()) { this.showSnackbar('Solo un administrador puede editar la lista negra.', 'warning'); return; }
  const finGuardar = this._guardando(e.target);
  if (!finGuardar) return;
  const val = (id) => { const el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; };
  const nombre = val('bls-nombre');
  const apellidos = val('bls-apellidos');
  const email = val('bls-email');
  const telefono = this._telefonoNormalizado(val('bls-telefono'));
  const motivo = val('bls-motivo');
  const notas = val('bls-notas');
  if (!nombre || !apellidos || !motivo) {
    this.showSnackbar('Completa nombre, apellidos y motivo', 'warning');
    finGuardar();
    return;
  }
  if (this.checkBlacklist(nombre, email)) {
    this.showSnackbar('Esta persona ya está en la lista negra', 'warning');
    finGuardar();
    return;
  }
  const item = {
    id: 'bl_' + Date.now().toString(36),
    nombre, apellidos, email, telefono, motivo, notas,
    origen: 'solicitud',
    fecha: new Date().toISOString()
  };
  try { await API.createBlacklist(item); }
  catch (err) { this._snackErr(err, this._errMsg(err)); finGuardar(); return; }
  finGuardar();
  this.blacklist = Array.isArray(this.blacklist) ? this.blacklist : [];
  this.blacklist.push(item);
  this.saveLocal();
  this.closeFormModal();
  this._regLog('blacklist', 'Añadido desde solicitud: ' + nombre + ' ' + apellidos, 'blacklist', item.id);
  this.showSnackbar('Añadido a lista negra', 'success');
  const info = document.getElementById('info-modal');
  const infoAbierto = !!(info && info.style && info.style.display === 'flex');
  if (infoAbierto && typeof this.viewCuestionarioModal === 'function') {
    this.viewCuestionarioModal(surveyId, responseId);
  } else {
    const page = this._encuestaPage(surveyId);
    if (this._detailVigente(page, 'solicitud:' + surveyId + '::' + responseId)) this.viewDetail(surveyId, responseId);
  }
},

// ==================== LISTA NEGRA MÚLTIPLE ====================
// Desde el listado de solicitudes se pueden seleccionar varias y mandarlas a
// la lista negra con un mismo motivo. No hay endpoint de lote: una ejecución
// por persona, y las que no se pueden registrar se cuentan como omitidas.
bulkListaNegra(btn, surveyId) {
  if (!this._esAdminRol()) { this.showSnackbar('Solo un administrador puede editar la lista negra.', 'warning'); return; }
  const ids = typeof this._idsSeleccionados === 'function' ? this._idsSeleccionados(surveyId) : [];
  if (!ids.length) { this.showSnackbar('Selecciona al menos una solicitud', 'warning'); return; }
  const titulo = 'Añadir a lista negra · ' + ids.length + (ids.length === 1 ? ' solicitud' : ' solicitudes');
  this.showFormModal(titulo, this._bulkBlacklistFormHTML(surveyId, ids));
},

_bulkBlacklistFormHTML(surveyId, ids) {
  const personas = (ids || []).map(id => (this.responses[surveyId] || []).find(x => String(x.id) === String(id))).filter(Boolean);
  const validas = personas.filter(r => String(r.nombre || '').trim() && String(r.apellidos || '').trim());
  const omitidas = personas.length - validas.length;
  const ya = validas.filter(r => this._blacklistMatch(r)).length;
  const nuevas = validas.length - ya;
  const avisos = [];
  if (ya) avisos.push(ya + (ya === 1 ? ' ya esta en la lista' : ' ya estan en la lista'));
  if (omitidas) avisos.push(omitidas + ' sin nombre o apellidos');
  return `<div class="alert-item danger" style="margin-bottom:14px">${Icons.ban} <span>Se anadiran <b>${nuevas}</b> ${nuevas === 1 ? 'persona' : 'personas'} a la <b>lista negra</b> y dejaran de aparecer en los listados.</span></div>
    ${avisos.length ? `<div class="alert-item info" style="margin-bottom:14px">${Icons.alertTriangle || Icons.info || ''} <span>${this._esc(avisos.join(' · '))}.</span></div>` : ''}
    <form data-submit="saveBulkBlacklist" data-sarg0="${this._esc(surveyId)}" data-omitir-conflicto="1">
      <div class="form-group"><label for="blb-motivo">Motivo *</label><select id="blb-motivo" required>${this._blMotivoOpcionesHtml('')}</select></div>
      <div class="form-group"><label for="blb-notas">Notas</label><textarea id="blb-notas" rows="2" placeholder="Detalles comunes a todo el lote (opcional)"></textarea></div>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-danger"${nuevas ? '' : ' disabled'}>Anadir ${nuevas || ''} a lista negra</button></div>
    </form>`;
},

_bulkBlacklistItems(surveyId, ids, motivo, notas) {
  const items = [];
  let omitidas = 0;
  (ids || []).forEach(id => {
    const r = (this.responses[surveyId] || []).find(x => String(x.id) === String(id));
    if (!r) { omitidas++; return; }
    const nombre = String(r.nombre || '').trim();
    const apellidos = String(r.apellidos || '').trim();
    if (!nombre || !apellidos) { omitidas++; return; }
    if (this._blacklistMatch(r)) { omitidas++; return; }
    items.push({
      id: 'bl_' + Date.now().toString(36) + '_' + items.length,
      nombre, apellidos,
      email: String(r.email || '').trim(),
      telefono: String(r.telefono || '').trim(),
      motivo,
      notas: String(notas || '').trim(),
      origen: 'solicitud',
      fecha: new Date().toISOString()
    });
  });
  return { items, omitidas };
},

async saveBulkBlacklist(e, surveyId) {
  e.preventDefault();
  if (!this._esAdminRol()) { this.showSnackbar('Solo un administrador puede editar la lista negra.', 'warning'); return; }
  const finGuardar = this._guardando(e.target);
  if (!finGuardar) return;
  const val = (id) => { const el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; };
  const motivo = val('blb-motivo');
  const notas = val('blb-notas');
  if (!motivo) { this.showSnackbar('Elige un motivo', 'warning'); finGuardar(); return; }
  const ids = typeof this._idsSeleccionados === 'function' ? this._idsSeleccionados(surveyId) : [];
  const { items, omitidas } = this._bulkBlacklistItems(surveyId, ids, motivo, notas);
  if (!items.length) { this.showSnackbar('No hay solicitudes validas en la seleccion', 'warning'); finGuardar(); return; }
  // En serie: cada persona es una escritura en la hoja y no hay lote en el
  // backend. Si una falla, las anteriores ya quedaron guardadas.
  let ok = 0;
  let fallos = 0;
  for (const item of items) {
    try {
      await API.createBlacklist(item);
      this.blacklist = Array.isArray(this.blacklist) ? this.blacklist : [];
      this.blacklist.push(item);
      ok++;
    } catch (err) {
      fallos++;
      console.error('Error createBlacklist (lote):', err);
    }
  }
  finGuardar();
  if (ok) this.saveLocal();
  this.closeFormModal();
  if (typeof this._selDe === 'function') this._selDe(surveyId).clear();
  if (this._modoSeleccion) this._modoSeleccion[surveyId] = false;
  if (typeof this._repintarListaEncuesta === 'function') this._repintarListaEncuesta(surveyId);
  if (ok) this._regLog('blacklist', 'Anadidos a lista negra desde solicitudes: ' + ok + (notas ? ' · ' + notas : ''), 'blacklist', '');
  const extra = (fallos ? ' · ' + fallos + ' con error' : '') + (omitidas ? ' · ' + omitidas + ' omitidas' : '');
  this.showSnackbar(ok + ' anadidas a la lista negra' + extra, (fallos || omitidas || !ok) ? 'warning' : 'success');
},

// ¿Ya existe otra persona con el mismo nombre completo o email? `excluirIdx`
// evita que al editar una persona se marque a sí misma como duplicada.
_blDuplicado(item, excluirIdx) {
  const full = this._normCampo(((item.nombre || '') + ' ' + (item.apellidos || '')).trim());
  const email = this._normCampo(item.email);
  return (this.blacklist || []).some((bl, i) => {
    if (i === excluirIdx || !bl) return false;
    const bf = this._normCampo(((bl.nombre || '') + ' ' + (bl.apellidos || '')).trim());
    const be = this._normCampo(bl.email);
    return (!!email && email === be) || (!!full && full === bf);
  });
},

async saveBlacklistItem(e, id) {
  e.preventDefault();
  const finGuardar = this._guardando(e.target);
  if (!finGuardar) return;
  // 'idx:...' = fila antigua sin id: solo existe en local, se crea como
  // registro nuevo (el backend necesita id). Con id real se actualiza.
  const claveReal = (id && String(id).indexOf('idx:') !== 0) ? String(id) : '';
  const ref = (id !== undefined && id !== null && id !== '') ? this._blPorClave(id) : null;
  const prev = ref ? ref.item : null;
  const val = (fid) => {
    const el = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById(fid) : null;
    return el ? String(el.value == null ? '' : el.value).trim() : '';
  };
  const nombre = val('bl-nombre');
  const apellidos = val('bl-apellidos');
  const motivo = val('bl-motivo');
  if (!nombre || !apellidos || !motivo) {
    this.showSnackbar('Completa nombre, apellidos y motivo', 'warning');
    finGuardar();
    return;
  }
  const item = {
    id: prev && prev.id ? prev.id : ('bl_' + Date.now().toString(36)),
    nombre,
    apellidos,
    email: val('bl-email'),
    telefono: this._telefonoNormalizado(val('bl-telefono')),
    motivo,
    notas: val('bl-notas'),
    origen: prev ? prev.origen : 'manual',
    fecha: prev ? prev.fecha : new Date().toISOString()
  };
  if (this._blDuplicado(item, ref ? ref.index : -1)) {
    this.showSnackbar('Ya existe una persona en la lista negra con ese nombre o email', 'warning');
    finGuardar();
    return;
  }
  try { await (claveReal ? API.updateBlacklist(item.id, item) : API.createBlacklist(item)); }
  catch (err) { this._snackErr(err, this._errMsg(err)); finGuardar(); return; }
  finGuardar();
  if (ref) this.blacklist[ref.index] = item;
  else this.blacklist.push(item);
  this.saveLocal();
  if (typeof this.closeFormModal === 'function') this.closeFormModal();
  this._pintarListaBlacklist();
  this._regLog('blacklist', (claveReal ? 'Actualizado: ' : 'Añadido a lista negra: ') + item.nombre + ' ' + item.apellidos, 'blacklist', item.id);
  this.showSnackbar(claveReal ? 'Guardado en lista negra' : 'Añadido a lista negra', 'success');
},

async removeBlacklistItem(id) {
  const busyKey = 'del-bl:' + id;
  if (!this._busyStart(busyKey)) return;
  try {
  const hit = this._blPorClave(id);
  if (!hit) return;
  const nombre = (((hit.item.nombre || '') + ' ' + (hit.item.apellidos || '')).trim()) || 'esta persona';
  if (!(await this._confirm('¿Quitar a «' + nombre + '» de la lista negra? Dejará de avisarse en las solicitudes.', 'Quitar de lista negra', 'Quitar'))) return;
  // Sin id no hay fila que borrar en el backend: solo se quita de local.
  if (hit.item.id) {
    try { await API.deleteBlacklist(hit.item.id); }
    catch (err) { this._snackErr(err, this._errMsg(err)); return; }
  }
  this.blacklist.splice(hit.index, 1);
  this.saveLocal();
  this._pintarListaBlacklist();
  this._regLog('blacklist', 'Eliminado de lista negra: ' + nombre, 'blacklist', hit.item.id || '');
  this.showSnackbar('Eliminado de la lista negra', 'success');

  } finally {
    this._busyEnd(busyKey);
  }
},

  };
});
