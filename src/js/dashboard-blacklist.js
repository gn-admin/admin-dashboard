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
  const manuales = (this.blacklist || []).filter(b => b && b.origen === 'manual').length;
  const textoPersonas = this._plural(totalPersonas, 'persona', 'personas');
  el.innerHTML = `
    <div class="page-list-container">
      ${this._screenHead({
        eyebrow: 'Seguridad',
        title: 'Lista negra',
        sub: 'Personas que no deben recibir animales. Se comprueba al revisar solicitudes.',
        pills: [
          this._screenPill(totalPersonas, this._plural(totalPersonas, 'registro', 'registros')),
          this._screenPill(manuales, this._plural(manuales, 'manual', 'manuales'))
        ]
      })}
      <div class="list-header screen-list-head"><span class="response-count" aria-live="polite" aria-atomic="true">${totalPersonas} ${textoPersonas}</span><div class="search-box bl-search"><span class="search-icon" aria-hidden="true"></span><input type="text" aria-label="Buscar en lista negra" placeholder="Buscar..." data-input="onBlacklistSearchInput"></div><button type="button" class="btn btn-primary btn-sm" data-action="showAddBlacklist">${Icons.plus} Añadir</button></div>
      <div id="blacklist-list-container">${this._renderBlacklistCards()}</div><div id="blacklist-form-container"></div>
    </div>`;
  this._animaListado(document.getElementById('blacklist-list-container'));
},

filterBlacklist(input) { const c=document.getElementById('blacklist-list-container'); if(c) c.innerHTML=this._renderBlacklistCards(input.value); },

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
  let idxs=(this.blacklist || []).map((bl,i)=>({bl,i}));
  if(q) idxs=idxs.filter(({bl})=>this._normCampo([bl.nombre||'', bl.apellidos||'', bl.email||'', bl.motivo||''].join(' ')).includes(q));
  if(!idxs.length) {
    if (q) return '<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">'+Icons.search+'</div><h3>Sin resultados</h3><p>No hay coincidencias para esta búsqueda.</p></div>';
    return '<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">'+Icons.checkCircle+'</div><h3>Lista negra vacía</h3><p>No hay personas en la lista negra.</p><button type="button" class="btn btn-primary btn-sm" style="margin-top:12px" data-action="showAddBlacklist">'+Icons.plus+' Añadir persona</button></div>';
  }
  return idxs.map(({bl,i})=>{ const k=this._esc(this._blClave(bl,i)); const nombre = ((bl.nombre||'')+' '+(bl.apellidos||'')).trim(); return `<div class="bl-card"><div class="bl-card-header"><span class="bl-card-name">${this._esc(bl.nombre)} ${this._esc(bl.apellidos)}</span><div style="display:flex;gap:4px"><button type="button" class="btn btn-outline-green btn-sm" data-action="showEditBlacklistItem" data-arg0="${k}" aria-label="Editar ${this._esc(nombre || 'registro')}" title="Editar">${Icons.pencil}</button><details class="action-menu"><summary class="btn btn-danger btn-sm" aria-label="Más acciones" title="Más acciones">⋮</summary><div class="action-menu-list"><button type="button" class="btn btn-danger btn-sm" data-action="removeBlacklistItem" data-arg0="${k}" aria-label="Eliminar ${this._esc(nombre || 'registro')}" title="Eliminar">${Icons.trash} Eliminar</button></div></details></div></div>${bl.email?'<div class="bl-card-email">'+this._esc(bl.email)+'</div>':''}<div class="bl-card-motivo">${this._esc(bl.motivo)}</div><div class="bl-card-meta">${this._esc(bl.origen||'manual')} ${bl.fecha?'&middot; '+this._esc(this._fmtFecha(bl.fecha)):''}</div></div>`; }).join('');
},

showAddBlacklist() {
  const c=document.getElementById('blacklist-form-container');
  if(!c) return;
  c.innerHTML = this._blacklistFormHTML();
},

showEditBlacklistItem(id) {
  const c=document.getElementById('blacklist-form-container');
  if(!c) return;
  const hit = this._blPorClave(id);
  if (!hit) return;
  c.innerHTML = this._blacklistFormHTML(hit.item, id);
},

_blacklistMotivos() {
  return ['Incompatible con animales','Vivienda inadecuada','Historial de maltrato','Informacion falsa','Sin compromiso','Otros'];
},

_blacklistFormHTML(data, id) {
  const isEdit = id !== undefined;
  return `<div class="form-card" style="margin-top:16px"><h3>${isEdit?'Editar':'Añadir a lista negra'}</h3><form data-submit="saveBlacklistItem" data-sarg0="${isEdit ? this._esc(String(id)) : ''}"${isEdit ? '' : ' data-omitir-conflicto="1"'}><div class="form-row"><div class="form-group"><label for="bl-nombre">Nombre *</label><input type="text" id="bl-nombre" value="${this._esc(data?.nombre||'')}" required></div><div class="form-group"><label for="bl-apellidos">Apellidos *</label><input type="text" id="bl-apellidos" value="${this._esc(data?.apellidos||'')}" required></div></div><div class="form-row"><div class="form-group"><label for="bl-email">Email</label><input type="email" id="bl-email" value="${this._esc(data?.email||'')}"></div><div class="form-group"><label for="bl-telefono">Telefono</label><input type="text" id="bl-telefono" value="${this._esc(data?.telefono||'')}"></div></div><div class="form-group"><label for="bl-motivo">Motivo *</label><select id="bl-motivo" required><option value="">Seleccionar...</option>${this._blacklistMotivos().map(m=>`<option ${data?.motivo===m?'selected':''}>${m}</option>`).join('')}</select></div><div class="form-group"><label for="bl-notas">Notas</label><textarea id="bl-notas" rows="2">${this._esc(data?.notas||'')}</textarea></div><div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="clearBlacklistForm">Cancelar</button><button type="submit" class="btn btn-danger">${isEdit?'Actualizar':'Anadir'}</button></div></form></div>`;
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
      <div class="form-row"><div class="form-group"><label for="bls-email">Email</label><input type="email" id="bls-email" value="${this._esc(r.email || '')}"></div><div class="form-group"><label for="bls-telefono">Telefono</label><input type="text" id="bls-telefono" value="${this._esc(r.telefono || '')}"></div></div>
      <div class="form-group"><label for="bls-motivo">Motivo *</label><select id="bls-motivo" required><option value="">Seleccionar...</option>${this._blacklistMotivos().map(m=>`<option>${m}</option>`).join('')}</select></div>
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
    origen: 'manual',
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
      <div class="form-group"><label for="blb-motivo">Motivo *</label><select id="blb-motivo" required><option value="">Seleccionar...</option>${this._blacklistMotivos().map(m=>`<option>${m}</option>`).join('')}</select></div>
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
      origen: 'manual',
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

async saveBlacklistItem(e, id) {
  e.preventDefault();
  const finGuardar = this._guardando(e.target);
  if (!finGuardar) return;
  // 'idx:...' = fila antigua sin id: solo existe en local, se crea como
  // registro nuevo (el backend necesita id). Con id real se actualiza.
  const claveReal = (id && String(id).indexOf('idx:') !== 0) ? String(id) : '';
  const hit = claveReal ? this._blPorClave(claveReal) : null;
  const prev = hit ? hit.item : null;
  const item = {
    id: prev && prev.id ? prev.id : ('bl_' + Date.now().toString(36)),
    nombre: document.getElementById('bl-nombre').value.trim(),
    apellidos: document.getElementById('bl-apellidos').value.trim(),
    email: document.getElementById('bl-email').value.trim(),
    telefono: this._telefonoNormalizado(document.getElementById('bl-telefono').value.trim()),
    motivo: document.getElementById('bl-motivo').value,
    notas: document.getElementById('bl-notas').value.trim(),
    origen: prev ? prev.origen : 'manual',
    fecha: prev ? prev.fecha : new Date().toISOString()
  };
  try { await (claveReal ? API.updateBlacklist(item.id, item) : API.createBlacklist(item)); }
  catch (err) { this._snackErr(err, this._errMsg(err)); finGuardar(); return; }
  finGuardar();
  if (prev) { this.blacklist[hit.index] = item; }
  else { this.blacklist.push(item); }
  this.saveLocal();
  document.getElementById('blacklist-form-container').innerHTML='';
  const lc=document.getElementById('blacklist-list-container'); if(lc) lc.innerHTML=this._renderBlacklistCards();
  this._regLog(id ? 'blacklist' : 'blacklist', (id ? 'Actualizado: ' : 'Anadido a lista negra: ') + item.nombre + ' ' + item.apellidos);
  this.showSnackbar(id ? 'Guardado en lista negra' : 'Anadido a lista negra', 'success');
},

async removeBlacklistItem(id) {
  const busyKey = 'del-bl:' + id;
  if (!this._busyStart(busyKey)) return;
  try {
  if (!(await this._confirm('Eliminar esta persona de la lista negra?'))) return;
  const hit = this._blPorClave(id);
  if (!hit) return;
  // Sin id no hay fila que borrar en el backend: solo se quita de local.
  if (hit.item.id) {
    try { await API.deleteBlacklist(hit.item.id); }
    catch (err) { this._snackErr(err, this._errMsg(err)); return; }
  }
  this.blacklist.splice(hit.index, 1);
  this.saveLocal();
  const lc=document.getElementById('blacklist-list-container'); if(lc) lc.innerHTML=this._renderBlacklistCards();
  this.showSnackbar('Eliminado de la lista negra', 'success');

  } finally {
    this._busyEnd(busyKey);
  }
},

  };
});
