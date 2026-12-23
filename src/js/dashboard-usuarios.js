(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    const mod = factory();
    const destino = (typeof Dashboard !== 'undefined') ? Dashboard : root.Dashboard;
    if (destino) Object.assign(destino, mod);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const ROLES_BASE = ['superadmin', 'admin', 'coordinador', 'voluntario', 'tesoreria', 'consulta'];
  const MODULOS_SOLO_ADMIN = ['usuarios', 'backups', 'papelera', 'auditoria'];
  return {
  // ==================== USUARIOS Y ROLES (solo admin) ====================
  // Lista los usuarios efectivos (lista base de Acceso.gs + cambios guardados
  // en ScriptProperties desde este panel) y permite editarlos. El rol real se
  // comprueba siempre en el backend; aquí solo se gestiona.

  _usuariosIco(nombre) {
    return (typeof Icons !== 'undefined' && Icons && Icons[nombre]) || '';
  },

  _usuariosRolesCatalogo() {
    const lista = Array.isArray(this._usuariosRolesDisponibles) ? this._usuariosRolesDisponibles : [];
    const valores = lista.length ? lista.slice() : ROLES_BASE.slice();
    const etiquetas = {
      superadmin: 'Superadmin',
      admin: 'Administración',
      coordinador: 'Coordinación',
      voluntario: 'Voluntariado',
      tesoreria: 'Tesorería',
      consulta: 'Consulta',
      sin_acceso: 'Sin acceso'
    };
    const defs = Array.isArray(this._rolesPermisosRoles) ? this._rolesPermisosRoles : [];
    defs.forEach(d => {
      if (!d || !d.id) return;
      etiquetas[d.id] = d.nombre || d.id;
      if (valores.indexOf(d.id) === -1 && ROLES_BASE.indexOf(d.id) === -1) valores.push(d.id);
    });
    return valores.map(valor => ({ valor: valor, etiqueta: etiquetas[valor] || valor }));
  },

  _usuariosRolTexto(rol) {
    const r = String(rol || '').toLowerCase();
    const mapa = this._usuariosRolesCatalogo();
    for (let i = 0; i < mapa.length; i++) if (mapa[i].valor === r) return mapa[i].etiqueta;
    return r || 'Sin acceso';
  },

  _usuariosPaginaEl() {
    if (typeof document === 'undefined' || !document || typeof document.getElementById !== 'function') return null;
    return document.getElementById('page-usuarios');
  },

  _usuariosListaHtml() {
    const items = Array.isArray(this._usuariosRoles) ? this._usuariosRoles : [];
    if (!items.length) {
      return this._emptyState('Sin usuarios configurados', 'Añade el primer usuario con el botón «Nuevo usuario».');
    }
    const ocupado = !!this._usuariosGuardando;
    const filas = items.map((it) => {
      const email = String((it && it.email) || '');
      const nombre = String((it && it.nombre) || '');
      const rol = this._esc(this._usuariosRolTexto(it && it.rol));
      const activo = !!(it && it.activo !== false);
      const origen = String((it && it.origen) || 'base');
      const origenTexto = origen === 'ui' ? 'Guardado en el panel' : (origen === 'config' ? 'Configuración (Config.gs)' : 'Lista base (Acceso.gs)');
      const estado = activo ? '<span class="badge badge-success">Activo</span>' : '<span class="badge badge-danger">Revocado</span>';
      const quitar = origen === 'ui'
        ? `<button type="button" class="btn btn-outline-danger btn-sm" data-action="eliminarUsuarioRol" data-arg0="${this._esc(email)}"${ocupado ? ' disabled' : ''}>Quitar cambio</button>`
        : '';
      return `<tr>
        <td data-label="Usuario"><b>${this._esc(email)}</b>${nombre ? `<span class="backups-meta"> · ${this._esc(nombre)}</span>` : ''}<span class="backups-meta"> · ${this._esc(origenTexto)}</span></td>
        <td data-label="Rol">${rol}</td>
        <td data-label="Estado">${estado}</td>
        <td data-label="Acciones" class="table-actions backups-acciones"><button type="button" class="btn btn-outline-green btn-sm" data-action="showUsuarioRolForm" data-arg0="${this._esc(email)}"${ocupado ? ' disabled' : ''}>${this._usuariosIco('pencil')} Editar</button>${quitar}</td>
      </tr>`;
    }).join('');
    return `<div class="card"><div class="card-body-flush">
      <table class="data-table backups-tabla">
        <thead><tr><th scope="col">Usuario</th><th scope="col">Rol</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
        <tbody>${filas}</tbody>
      </table>
    </div></div>`;
  },

  _usuariosTabActual() {
    return this._usuariosTab === 'roles' ? 'roles' : 'usuarios';
  },

  _usuariosTabPintar(el, tab) {
    const activo = tab === 'roles' ? 'roles' : 'usuarios';
    this._usuariosTab = activo;
    const raiz = el && typeof el.querySelector === 'function' ? el : null;
    if (!raiz || typeof raiz.querySelectorAll !== 'function') return;
    raiz.querySelectorAll('[data-action="usuariosTab"]').forEach(btn => {
      const on = btn.dataset.arg0 === activo;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.setAttribute('tabindex', on ? '0' : '-1');
    });
    ['usuarios', 'roles'].forEach(t => {
      const panel = raiz.querySelector('#usuarios-panel-' + t);
      if (panel) panel.hidden = t !== activo;
    });
    const grupo = raiz.querySelector('#usuarios-acciones-grupo');
    if (grupo) grupo.hidden = activo !== 'usuarios';
    const grupoRoles = raiz.querySelector('#roles-acciones-grupo');
    if (grupoRoles) grupoRoles.hidden = activo !== 'roles';
  },

  usuariosTab(tab) {
    this._usuariosTabPintar(this._usuariosPaginaEl(), tab);
  },

  async renderUsuarios(el) {
    if (!el) return;
    if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina('usuarios')) {
      this._sinPermisoPage(el);
      if (typeof this.injectIcons === 'function') this.injectIcons();
      return;
    }
    const head = this._screenHead({
      eyebrow: 'Herramientas',
      title: 'Usuarios y roles',
      sub: 'Altas, roles y accesos del equipo. Los cambios se guardan en el servidor. Solo administración.',
      acciones: `<span id="usuarios-acciones-grupo" class="usuarios-acciones-grupo"><button type="button" class="btn btn-outline-green btn-sm" data-action="showUsuarioRolForm">${this._usuariosIco('plus')} Nuevo usuario</button><button type="button" class="btn btn-outline-green btn-sm" data-action="recargarUsuarios">${this._usuariosIco('refresh')} Recargar</button></span><span id="roles-acciones-grupo" class="usuarios-acciones-grupo" hidden><button type="button" class="btn btn-outline-green btn-sm" data-action="showRolPermisosForm">${this._usuariosIco('plus')} Nuevo rol</button><button type="button" class="btn btn-outline-green btn-sm" data-action="recargarUsuarios">${this._usuariosIco('refresh')} Recargar</button></span>`
    });
    const usuarios = Array.isArray(this._usuariosRoles) ? this._usuariosRoles.length : 0;
    const roles = Array.isArray(this._rolesPermisosRoles) ? this._rolesPermisosRoles.length : 0;
    el.innerHTML = `<div class="page-list-container backups-page usuarios-page">${head}
      <div class="us-tabs" role="tablist" aria-label="Usuarios y roles">
        <button type="button" class="us-tab active" role="tab" id="usuarios-tab-usuarios" aria-controls="usuarios-panel-usuarios" aria-selected="true" tabindex="0" data-action="usuariosTab" data-arg0="usuarios">${this._usuariosIco('users')}Usuarios<span class="us-tab-count" id="usuarios-tab-count" aria-hidden="true">${usuarios}</span></button>
        <button type="button" class="us-tab" role="tab" id="usuarios-tab-roles" aria-controls="usuarios-panel-roles" aria-selected="false" tabindex="-1" data-action="usuariosTab" data-arg0="roles">${this._usuariosIco('key')}Roles<span class="us-tab-count" id="roles-tab-count" aria-hidden="true">${roles}</span></button>
      </div>
      <div id="usuarios-panel-usuarios" class="us-panel" role="tabpanel" aria-labelledby="usuarios-tab-usuarios">
        <p class="us-panel-hint">Altas, rol y acceso de cada persona del equipo. Los usuarios base de Acceso.gs se pueden modificar desde aquí sin tocar el código.</p>
        <div id="usuarios-lista" class="backups-lista" aria-live="polite"><div class="card"><div class="card-body">Cargando usuarios…</div></div></div>
      </div>
      <div id="usuarios-panel-roles" class="us-panel" role="tabpanel" aria-labelledby="usuarios-tab-roles" hidden>
        <p class="us-panel-hint">Define qué pantallas ve cada rol y qué acciones puede hacer (ver, crear, editar, eliminar). Los roles nuevos aparecen en el selector de rol de los usuarios.</p>
        <div id="roles-permisos-lista"  aria-live="polite"><div class="us-roles-cargando"><span class="us-roles-spinner" aria-hidden="true"></span><span class="form-hint">Cargando roles…</span></div></div>
      </div>
    </div>`;
    this._usuariosTabPintar(el, this._usuariosTabActual());
    if (typeof this.injectIcons === 'function') this.injectIcons();
    await this._cargarUsuarios(el);
  },

  async _cargarUsuarios(el) {
    const cont = el && typeof el.querySelector === 'function' ? el.querySelector('#usuarios-lista') : null;
    if (!cont) return;
    const rolesCont = el && typeof el.querySelector === 'function' ? el.querySelector('#roles-permisos-lista') : null;
    this._usuariosCargando = true;
    try {
      const pedirRoles = typeof API.getRolesPermisos === 'function' ? Promise.resolve().then(() => API.getRolesPermisos()).catch(() => null) : Promise.resolve(null);
      const [res, resRoles] = await Promise.all([API.getUsuariosRoles(), pedirRoles]);
      const data = (res && res.data) || {};
      this._usuariosRoles = Array.isArray(data.usuarios) ? data.usuarios : [];
      if (Array.isArray(data.roles)) this._usuariosRolesDisponibles = data.roles;
      if (resRoles) this._rolesPermisosAplicarRespuesta(resRoles);
      cont.innerHTML = this._usuariosListaHtml();
      if (rolesCont) rolesCont.innerHTML = this._rolesPermisosVistaHtml();
      this._usuariosTabContadores(el);
    } catch (err) {
      const msg = (err && err.message) || 'No se pudieron cargar los usuarios';
      cont.innerHTML = this._emptyState('No se pudieron cargar los usuarios', msg, 'Reintentar', 'recargarUsuarios');
      if (rolesCont) rolesCont.innerHTML = this._rolesPermisosVistaHtml();
      this._usuariosTabContadores(el);
    } finally {
      this._usuariosCargando = false;
      if (typeof this.injectIcons === 'function') this.injectIcons();
    }
  },

  async recargarUsuarios() {
    if (this._usuariosCargando || this._usuariosGuardando) return;
    const el = this._usuariosPaginaEl();
    const cont = el && typeof el.querySelector === 'function' ? el.querySelector('#usuarios-lista') : null;
    if (!cont) return;
    cont.innerHTML = '<div class="card"><div class="card-body">Cargando usuarios…</div></div>';
    await this._cargarUsuarios(el);
  },

  _usuariosRepintarLista() {
    const el = this._usuariosPaginaEl();
    const cont = el && typeof el.querySelector === 'function' ? el.querySelector('#usuarios-lista') : null;
    if (!cont) return;
    cont.innerHTML = this._usuariosListaHtml();
    this._usuariosTabContadores(el);
    if (typeof this.injectIcons === 'function') this.injectIcons();
  },

  _usuariosAplicarRespuesta(res) {
    const data = (res && res.data) || {};
    if (Array.isArray(data.usuarios)) this._usuariosRoles = data.usuarios;
    if (Array.isArray(data.roles)) this._usuariosRolesDisponibles = data.roles;
  },

  showUsuarioRolForm(email) {
    const correo = String(email || '').trim().toLowerCase();
    const usuarios = Array.isArray(this._usuariosRoles) ? this._usuariosRoles : [];
    const actual = correo ? (usuarios.find(u => String(u && u.email).toLowerCase() === correo) || null) : null;
    if (correo && !actual) { this.showSnackbar('Usuario no encontrado', 'warning'); return; }
    const esNuevo = !actual;
    const rolActual = actual ? String(actual.rol || 'consulta') : 'consulta';
    const opts = this._usuariosRolesCatalogo()
      .map(r => `<option value="${this._esc(r.valor)}" ${r.valor === rolActual ? 'selected' : ''}>${this._esc(r.etiqueta)}</option>`)
      .join('');
    const html = `<form data-submit="saveUsuarioRol" data-omitir-conflicto="1" novalidate>
      <div class="form-group"><label for="ur-email">Email <span aria-hidden="true">*</span></label><input type="email" id="ur-email" value="${this._esc(actual ? actual.email : '')}" ${esNuevo ? 'required aria-required="true"' : 'readonly aria-readonly="true"'} autocomplete="off" placeholder="nombre@correo.com"><p class="form-hint">Debe coincidir con el email de la cuenta en Firebase Auth.</p></div>
      <div class="form-group"><label for="ur-nombre">Nombre</label><input type="text" id="ur-nombre" value="${this._esc(actual ? actual.nombre || '' : '')}" maxlength="80" placeholder="Opcional"></div>
      <div class="form-group"><label for="ur-rol">Rol <span aria-hidden="true">*</span></label><select id="ur-rol" required aria-required="true">${opts}</select><p class="form-hint">Los permisos se aplican en el servidor en cada petición.</p></div>
      <div class="form-group"><label class="check-inline"><input type="checkbox" id="ur-activo" ${(!actual || actual.activo !== false) ? 'checked' : ''}> Acceso activo</label><p class="form-hint">Desmárcalo para revocar el acceso sin borrar el usuario.</p></div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar</button>
      </div>
    </form>`;
    this.showFormModal(esNuevo ? 'Nuevo usuario' : 'Editar usuario', html);
    if (esNuevo) {
      const el = this._el('ur-email');
      if (el && typeof el.focus === 'function') { try { el.focus(); } catch (e) {} }
    }
  },

  async saveUsuarioRol(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (this._usuariosGuardando) return;
    const emailEl = this._el('ur-email');
    const email = String((emailEl && emailEl.value) || '').trim().toLowerCase();
    const rolEl = this._el('ur-rol');
    const nombreEl = this._el('ur-nombre');
    const activoEl = this._el('ur-activo');
    const rol = String((rolEl && rolEl.value) || '').trim();
    const nombre = String((nombreEl && nombreEl.value) || '').trim();
    const activo = !!(activoEl && activoEl.checked);
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      this.showSnackbar('Escribe un email válido', 'warning');
      return;
    }
    if (!rol) { this.showSnackbar('Elige un rol', 'warning'); return; }
    this._usuariosGuardando = true;
    try {
      const res = await API.guardarUsuarioRol({ email, rol, nombre, activo });
      this._usuariosAplicarRespuesta(res);
      if (typeof this.closeFormModal === 'function') this.closeFormModal();
      this.showSnackbar('Usuario guardado', 'success');
    } catch (err) {
      if (typeof this._snackErr === 'function') this._snackErr(err, 'No se pudo guardar el usuario');
      else this.showSnackbar((err && err.message) || 'No se pudo guardar el usuario', 'error');
    } finally {
      this._usuariosGuardando = false;
      this._usuariosRepintarLista();
    }
  },

  async eliminarUsuarioRol(email) {
    const correo = String(email || '').trim().toLowerCase();
    if (!correo) { this.showSnackbar('No se encontró el usuario', 'warning'); return; }
    if (this._usuariosGuardando) return;
    const actual = (Array.isArray(this._usuariosRoles) ? this._usuariosRoles : [])
      .find(u => String(u && u.email).toLowerCase() === correo) || null;
    let mensaje = '¿Quitar los cambios guardados de «' + correo + '»? Volverá a aplicarse la lista base de Acceso.gs.';
    if (actual && actual.base) mensaje = '¿Quitar los cambios guardados de «' + correo + '»? Volverá a su rol base: ' + this._usuariosRolTexto(actual.base.rol) + (actual.base.activo === false ? ' (revocado)' : '') + '.';
    let ok = false;
    if (typeof this._confirm === 'function') ok = await this._confirm(mensaje, 'Quitar cambio de usuario', 'Quitar');
    if (!ok) return;
    this._usuariosGuardando = true;
    this._usuariosRepintarLista();
    try {
      const res = await API.eliminarUsuarioRol(correo);
      this._usuariosAplicarRespuesta(res);
      this.showSnackbar('Cambios del usuario quitados', 'success');
    } catch (err) {
      if (typeof this._snackErr === 'function') this._snackErr(err, 'No se pudieron quitar los cambios del usuario');
      else this.showSnackbar((err && err.message) || 'No se pudieron quitar los cambios del usuario', 'error');
    } finally {
      this._usuariosGuardando = false;
      this._usuariosRepintarLista();
    }
  },

  // ==================== ROLES Y PERMISOS (solo admin) ====================
  _rolesPermisosAplicarRespuesta(res) {
    const data = (res && res.data) || {};
    if (Array.isArray(data.modulos)) this._rolesPermisosModulos = data.modulos;
    if (Array.isArray(data.acciones)) this._rolesPermisosAcciones = data.acciones;
    if (Array.isArray(data.roles)) this._rolesPermisosRoles = data.roles;
    if (data.rev !== undefined) this._rolesPermisosRev = data.rev;
  },

  // Vista profesional de Roles: métricas, tarjetas por rol y matriz de permisos.
  _rolesPermisosVistaHtml() {
    const roles = Array.isArray(this._rolesPermisosRoles) ? this._rolesPermisosRoles : [];
    if (!roles.length) {
      return this._emptyState('Sin roles cargados', 'No se pudieron cargar los roles o aún no hay definiciones. Pulsa «Recargar».');
    }
    const ocupado = !!this._rolesPermisosGuardando;
    const modulos = Array.isArray(this._rolesPermisosModulos) ? this._rolesPermisosModulos : [];
    const acciones = this._rolesPermisosAccionesLista();
    const etiquetasAccion = { ver: 'Ver', crear: 'Crear', editar: 'Editar', eliminar: 'Eliminar' };
    const usuarios = Array.isArray(this._usuariosRoles) ? this._usuariosRoles : [];
    const totalMods = modulos.length || 0;
    const cuantos = (lista) => usuarios.filter(u => u && lista.indexOf(String(u.rol || '')) !== -1).length;
    const esGuardado = r => !!(r && !r.protegido && r.guardado);
    const personalizados = roles.filter(r => esGuardado(r) && ROLES_BASE.indexOf(String(r.id)) === -1).length;
    const ajustados = roles.filter(r => esGuardado(r) && ROLES_BASE.indexOf(String(r.id)) !== -1).length;
    const escrituraAcciones = acciones.filter(a => a !== 'ver');
    const totalActivos = cuantos(roles.map(r => String(r.id)));
    const kpis = `<div class="us-rkpis" role="group" aria-label="Resumen de roles">
      <div class="us-rkpi"><span class="us-rkpi-icon gr">${this._usuariosIco('key')}</span><div class="us-rkpi-body"><span class="us-rkpi-value">${roles.length}</span><span class="us-rkpi-label">${roles.length === 1 ? 'Rol definido' : 'Roles definidos'}</span></div></div>
      <div class="us-rkpi"><span class="us-rkpi-icon bl">${this._usuariosIco('users')}</span><div class="us-rkpi-body"><span class="us-rkpi-value">${totalActivos}</span><span class="us-rkpi-label">${totalActivos === 1 ? 'Usuario con rol' : 'Usuarios con rol'}</span></div></div>
      <div class="us-rkpi"><span class="us-rkpi-icon am">${this._usuariosIco('pencil')}</span><div class="us-rkpi-body"><span class="us-rkpi-value">${ajustados}</span><span class="us-rkpi-label">${ajustados === 1 ? 'Rol ajustado' : 'Roles ajustados'}</span></div></div>
      <div class="us-rkpi"><span class="us-rkpi-icon vi">${this._usuariosIco('plus')}</span><div class="us-rkpi-body"><span class="us-rkpi-value">${personalizados}</span><span class="us-rkpi-label">${personalizados === 1 ? 'Rol a medida' : 'Roles a medida'}</span></div></div>
    </div>`;
    const tarjetas = roles.map(r => {
      const id = String((r && r.id) || '');
      const nombre = String((r && r.nombre) || id);
      const mods = (r && r.modulos) || {};
      const pantallas = Object.keys(mods).filter(m => mods[m] && mods[m].ver).length;
      const escritura = Object.keys(mods).filter(m => mods[m] && (mods[m].crear || mods[m].editar || mods[m].eliminar)).length;
      const base = this._usuariosRolTexto(r.base || id);
      const enUso = cuantos([id]);
      const protegido = !!(r && r.protegido);
      const guardado = esGuardado(r);
      const personalizado = guardado && ROLES_BASE.indexOf(id) === -1;
      const tono = protegido ? 'vi' : (personalizado ? 'gr' : (guardado ? 'am' : 'bl'));
      const estado = protegido ? 'Protegido' : (personalizado ? 'Personalizado' : (guardado ? 'Ajustado' : 'Por defecto'));
      const ico = this._usuariosIco(protegido ? 'shield' : (personalizado ? 'key' : 'users'));
      const pct = totalMods ? Math.min(100, Math.round((pantallas / totalMods) * 100)) : 0;
      const editar = protegido ? '' : `<button type="button" class="btn btn-outline-green btn-sm" data-action="showRolPermisosForm" data-arg0="${this._esc(id)}"${ocupado ? ' disabled' : ''}>${this._usuariosIco('pencil')} Editar</button>`;
      const eliminar = (personalizado)
        ? `<button type="button" class="btn btn-outline-danger btn-sm" data-action="eliminarRolPermisos" data-arg0="${this._esc(id)}"${ocupado ? ' disabled' : ''}>${this._usuariosIco('trash')} Eliminar</button>` : '';
      return `<article class="us-role" data-rol="${this._esc(id)}">
        <header class="us-role-head">
          <span class="us-role-icon ${tono}" aria-hidden="true">${ico}</span>
          <div class="us-role-title"><h3 class="us-role-name">${this._esc(nombre)}</h3><span class="us-role-id">${this._esc(id)}</span></div>
          <span class="us-role-badge ${tono}">${this._esc(estado)}</span>
        </header>
        <dl class="us-role-meta">
          <div><dt>Base del inicio</dt><dd>${this._esc(base)}</dd></div>
          <div><dt>Usuarios</dt><dd>${enUso}</dd></div>
        </dl>
        <div class="us-role-perm">
          <div class="us-role-perm-row"><span class="us-role-perm-label">Pantallas</span><span class="us-role-perm-value">${pantallas}<small> / ${totalMods}</small></span></div>
          <span class="us-role-bar" aria-hidden="true"><span style="width:${pct}%"></span></span>
          <div class="us-role-perm-row"><span class="us-role-perm-label">Con escritura</span><span class="us-role-perm-value">${escritura}</span></div>
        </div>
        <footer class="us-role-actions">${editar || `<span class="us-role-lock">Siempre con todos los permisos</span>`}${eliminar}</footer>
      </article>`;
    }).join('');
    const cabecera = `<tr><th scope="col">Rol</th>${modulos.map(m => `<th scope="col" class="us-mat-col">${this._esc(m.nombre || m.id)}</th>`).join('')}</tr>`;
    const filasMatriz = roles.map(r => {
      const id = String((r && r.id) || '');
      const mods = (r && r.modulos) || {};
      const células = modulos.map(m => {
        const mm = mods[m.id] || {};
        if (!mm.ver) return '<td class="us-mat-cell"><span class="us-mat-no">—</span></td>';
        const esc = escrituraAcciones.filter(a => mm[a]);
        const marca = esc.length === escrituraAcciones.length ? 'E' : (esc.length ? 'P' : 'V');
        const etiqueta = esc.length ? esc.map(a => etiquetasAccion[a] || a).join(', ') : 'Solo ver';
        return `<td class="us-mat-cell"><span class="us-mat-yes ${marca === 'V' ? 'v' : 'w'}" title="${this._esc(etiqueta)}" aria-label="${this._esc(etiqueta)}">${marca}</span></td>`;
      }).join('');
      return `<tr><th scope="row" >${this._esc(r.nombre || id)}</th>${células}</tr>`;
    }).join('');
    const matriz = modulos.length ? `<details class="us-matriz">
      <summary>Matriz de permisos por pantalla<span class="us-matriz-num">${roles.length} roles · ${modulos.length} pantallas</span></summary>
      <div class="us-matriz-body"><div class="us-matriz-scroll" tabindex="0" role="region" aria-label="Matriz de permisos por pantalla"><table class="us-matriz-tabla"><thead>${cabecera}</thead><tbody>${filasMatriz}</tbody></table></div>
        <p class="us-matriz-leyenda"><span class="us-mat-yes w">E</span> Escribir, editar y eliminar <span class="us-mat-yes w">P</span> Escritura parcial <span class="us-mat-yes v">V</span> Solo ver <span class="us-mat-no">—</span> Sin acceso</p></div>
    </details>` : '';
    return kpis + `<div class="us-roles-grid">${tarjetas}</div>` + matriz;
  },

  _rolesPermisosAccionesLista() {
    return Array.isArray(this._rolesPermisosAcciones) && this._rolesPermisosAcciones.length
      ? this._rolesPermisosAcciones
      : ['ver', 'crear', 'editar', 'eliminar'];
  },

  _rolesPermisosRepintarLista() {
    const el = this._usuariosPaginaEl();
    const cont = el && typeof el.querySelector === 'function' ? el.querySelector('#roles-permisos-lista') : null;
    if (!cont) return;
    cont.innerHTML = this._rolesPermisosVistaHtml();
    if (typeof this.injectIcons === 'function') this.injectIcons();
  },

  _usuariosTabContadores(el) {
    const raiz = el && typeof el.querySelector === 'function' ? el : null;
    if (!raiz) return;
    const cu = raiz.querySelector('#usuarios-tab-count');
    if (cu) cu.textContent = String(Array.isArray(this._usuariosRoles) ? this._usuariosRoles.length : 0);
    const cr = raiz.querySelector('#roles-tab-count');
    if (cr) cr.textContent = String(Array.isArray(this._rolesPermisosRoles) ? this._rolesPermisosRoles.length : 0);
  },

  _rolesPermisosVacio() {
    const mods = Array.isArray(this._rolesPermisosModulos) ? this._rolesPermisosModulos : [];
    const out = {};
    mods.forEach(m => { out[m.id] = { ver: false, crear: false, editar: false, eliminar: false }; });
    return out;
  },

  showRolPermisosForm(id) {
    const roles = Array.isArray(this._rolesPermisosRoles) ? this._rolesPermisosRoles : [];
    const rolId = String(id || '').trim().toLowerCase();
    const actual = rolId ? (roles.find(r => r && r.id === rolId) || null) : null;
    if (rolId && !actual) { this.showSnackbar('Rol no encontrado', 'warning'); return; }
    if (actual && actual.protegido) { this.showSnackbar((actual.nombre || 'Este rol') + ' siempre tiene todos los permisos', 'info'); return; }
    const modulos = Array.isArray(this._rolesPermisosModulos) ? this._rolesPermisosModulos : [];
    const acciones = this._rolesPermisosAccionesLista();
    const base = actual ? String(actual.base || actual.id || 'consulta') : 'consulta';
    const mods = actual && actual.modulos ? actual.modulos : (this._rolesPermisosVacio());
    const bases = ROLES_BASE.filter(b => b !== 'superadmin');
    const optsBase = bases.map(b => `<option value="${b}" ${b === base ? 'selected' : ''}>${this._esc(this._usuariosRolTexto(b))}</option>`).join('');
    const etiquetasAccion = { ver: 'Ver', crear: 'Crear', editar: 'Editar', eliminar: 'Eliminar' };
    const filas = modulos.map(m => {
      const mm = (mods && mods[m.id]) || {};
      const esSoloAdmin = MODULOS_SOLO_ADMIN.indexOf(m.id) !== -1;
      const celdas = acciones.map(a => {
        const checked = mm[a] ? 'checked' : '';
        const deshabilitado = esSoloAdmin ? ' disabled' : '';
        return `<td><label class="check-inline"><input type="checkbox" id="rp-${this._esc(m.id)}-${this._esc(a)}" ${checked}${deshabilitado}> ${this._esc(etiquetasAccion[a] || a)}</label></td>`;
      }).join('');
      return `<tr><td><b>${this._esc(m.nombre || m.id)}</b>${esSoloAdmin ? ' <span class="form-hint">Solo administración</span>' : ''}</td>${celdas}</tr>`;
    }).join('');
    const esBase = actual && ROLES_BASE.indexOf(actual.id) !== -1;
    const html = `<form data-submit="saveRolPermisos" data-omitir-conflicto="1" novalidate>
      <input type="hidden" id="rp-id" value="${this._esc(actual ? actual.id : '')}">
      <input type="hidden" id="rp-rev" value="${this._esc(this._rolesPermisosRev === undefined ? '' : this._rolesPermisosRev)}">
      <div class="form-group"><label for="rp-nombre">Nombre del rol <span aria-hidden="true">*</span></label><input type="text" id="rp-nombre" value="${this._esc(actual ? actual.nombre || actual.id : '')}" maxlength="60" required aria-required="true" placeholder="Ej.: Educador/a"></div>
      <div class="form-group"><label for="rp-base">Inicio que usa de modelo</label>${esBase ? `<input type="hidden" id="rp-base" value="${this._esc(base)}"><p class="form-hint">${this._esc(this._usuariosRolTexto(base))}. Solo cambia el diseño del inicio; los permisos mandan sobre las pantallas y botones.</p>` : `<select id="rp-base">${optsBase}</select><p class="form-hint">Solo cambia el diseño del inicio; las pantallas y acciones permitidas son las de la tabla.</p>`}</div>
      <div class="form-group"><label>Pantallas y acciones</label>
        <div class="card"><div class="card-body-flush"><table class="data-table backups-tabla">
          <thead><tr><th scope="col">Pantalla / módulo</th>${acciones.map(a => `<th scope="col">${this._esc(etiquetasAccion[a] || a)}</th>`).join('')}</tr></thead>
          <tbody>${filas}</tbody>
        </table></div></div>
        <p class="form-hint">Sin «Ver» no se puede abrir la pantalla ni hacer acciones en ella. «Eliminar» controla los borrados; «Crear» y «Editar» permiten guardar formularios. Los cambios sobre el rol propio se notan al recargar la página.</p>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar permisos</button>
      </div>
    </form>`;
    this.showFormModal(actual ? 'Editar rol: ' + (actual.nombre || actual.id) : 'Nuevo rol', html);
  },

  async saveRolPermisos(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (this._rolesPermisosGuardando) return;
    const idEl = this._el('rp-id');
    const nombreEl = this._el('rp-nombre');
    const baseEl = this._el('rp-base');
    const revEl = this._el('rp-rev');
    const nombre = String((nombreEl && nombreEl.value) || '').trim();
    if (!nombre) { this.showSnackbar('Escribe un nombre para el rol', 'warning'); return; }
    let id = String((idEl && idEl.value) || '').trim().toLowerCase();
    if (!id) {
      id = nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28).replace(/-+$/g, '');
    }
    if (!/^[a-z][a-z0-9-]{1,30}$/.test(id)) { this.showSnackbar('El nombre del rol debe empezar por letra y tener al menos 2 caracteres', 'warning'); return; }
    const base = String((baseEl && baseEl.value) || 'consulta').trim() || 'consulta';
    const modulos = Array.isArray(this._rolesPermisosModulos) ? this._rolesPermisosModulos : [];
    const acciones = this._rolesPermisosAccionesLista();
    const matriz = {};
    let algunaVer = false;
    modulos.forEach(m => {
      const fila = {};
      acciones.forEach(a => {
        const cb = this._el('rp-' + m.id + '-' + a);
        fila[a] = !!(cb && cb.checked);
      });
      if (!fila.ver) { fila.crear = false; fila.editar = false; fila.eliminar = false; }
      else algunaVer = true;
      matriz[m.id] = fila;
    });
    if (!algunaVer) { this.showSnackbar('Marca al menos una pantalla con «Ver»', 'warning'); return; }
    if (typeof API === 'undefined' || typeof API.guardarRolPermisos !== 'function') { this.showSnackbar('API de roles no disponible', 'error'); return; }
    this._rolesPermisosGuardando = true;
    try {
      const payload = { id, nombre, base, modulos: matriz, rev: (revEl && revEl.value !== '') ? revEl.value : this._rolesPermisosRev };
      const res = await API.guardarRolPermisos(payload);
      this._rolesPermisosAplicarRespuesta(res);
      if (typeof this.closeFormModal === 'function') this.closeFormModal();
      this.showSnackbar('Rol guardado', 'success');
    } catch (err) {
      if (typeof this._snackErr === 'function') this._snackErr(err, 'No se pudieron guardar los permisos');
      else this.showSnackbar((err && err.message) || 'No se pudieron guardar los permisos', 'error');
    } finally {
      this._rolesPermisosGuardando = false;
      this._rolesPermisosRepintarLista();
      this._usuariosRepintarLista();
    }
  },

  async eliminarRolPermisos(id) {
    const rid = String(id || '').trim().toLowerCase();
    if (!rid) return;
    const actual = (Array.isArray(this._rolesPermisosRoles) ? this._rolesPermisosRoles : []).find(r => r && r.id === rid) || null;
    if (!actual) { this.showSnackbar('Rol no encontrado', 'warning'); return; }
    if (actual.protegido || ROLES_BASE.indexOf(rid) !== -1) {
      this.showSnackbar('Los roles base no se pueden eliminar', 'warning');
      return;
    }
    let ok = false;
    const mensaje = '¿Eliminar el rol «' + (actual.nombre || rid) + '»? Solo es posible si ningún usuario lo tiene asignado.';
    if (typeof this._confirm === 'function') ok = await this._confirm(mensaje, 'Eliminar rol', 'Eliminar');
    if (!ok) return;
    if (typeof API === 'undefined' || typeof API.eliminarRolPermisos !== 'function') { this.showSnackbar('API de roles no disponible', 'error'); return; }
    this._rolesPermisosGuardando = true;
    this._rolesPermisosRepintarLista();
    try {
      const res = await API.eliminarRolPermisos(rid, this._rolesPermisosRev);
      this._rolesPermisosAplicarRespuesta(res);
      if (Array.isArray(this._usuariosRolesDisponibles)) this._usuariosRolesDisponibles = this._usuariosRolesDisponibles.filter(r => r !== rid);
      this._usuariosRepintarLista();
      this.showSnackbar('Rol eliminado', 'success');
    } catch (err) {
      if (typeof this._snackErr === 'function') this._snackErr(err, 'No se pudo eliminar el rol');
      else this.showSnackbar((err && err.message) || 'No se pudo eliminar el rol', 'error');
    } finally {
      this._rolesPermisosGuardando = false;
      this._rolesPermisosRepintarLista();
    }
  }
  };
});
