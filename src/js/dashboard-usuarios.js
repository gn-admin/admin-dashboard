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
  // ==================== USUARIOS Y ROLES (solo admin) ====================
  // Lista los usuarios efectivos (lista base de Acceso.gs + cambios guardados
  // en ScriptProperties desde este panel) y permite editarlos. El rol real se
  // comprueba siempre en el backend; aquí solo se gestiona.

  _usuariosIco(nombre) {
    return (typeof Icons !== 'undefined' && Icons && Icons[nombre]) || '';
  },

  _usuariosRolesCatalogo() {
    const lista = Array.isArray(this._usuariosRolesDisponibles) ? this._usuariosRolesDisponibles : [];
    const valores = lista.length ? lista : ['admin', 'coordinador', 'voluntario', 'tesoreria', 'consulta'];
    const etiquetas = {
      admin: 'Administración',
      coordinador: 'Coordinación',
      voluntario: 'Voluntariado',
      tesoreria: 'Tesorería',
      consulta: 'Consulta',
      sin_acceso: 'Sin acceso'
    };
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
      acciones: `<button type="button" class="btn btn-outline-green btn-sm" data-action="showUsuarioRolForm">${this._usuariosIco('plus')} Nuevo usuario</button><button type="button" class="btn btn-outline-green btn-sm" data-action="recargarUsuarios">${this._usuariosIco('refresh')} Recargar</button>`
    });
    el.innerHTML = `<div class="page-list-container backups-page">${head}
      <div id="usuarios-lista" class="backups-lista" aria-live="polite"><div class="card"><div class="card-body">Cargando usuarios…</div></div></div>
    </div>`;
    if (typeof this.injectIcons === 'function') this.injectIcons();
    await this._cargarUsuarios(el);
  },

  async _cargarUsuarios(el) {
    const cont = el && typeof el.querySelector === 'function' ? el.querySelector('#usuarios-lista') : null;
    if (!cont) return;
    this._usuariosCargando = true;
    try {
      const res = await API.getUsuariosRoles();
      const data = (res && res.data) || {};
      this._usuariosRoles = Array.isArray(data.usuarios) ? data.usuarios : [];
      if (Array.isArray(data.roles)) this._usuariosRolesDisponibles = data.roles;
      cont.innerHTML = this._usuariosListaHtml();
    } catch (err) {
      const msg = (err && err.message) || 'No se pudieron cargar los usuarios';
      cont.innerHTML = this._emptyState('No se pudieron cargar los usuarios', msg, 'Reintentar', 'recargarUsuarios');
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
      <div class="form-group"><label style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="ur-activo" ${(!actual || actual.activo !== false) ? 'checked' : ''}> Acceso activo</label><p class="form-hint">Desmárcalo para revocar el acceso sin borrar el usuario.</p></div>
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
      this._usuariosRepintarLista();
      this.showSnackbar('Usuario guardado', 'success');
    } catch (err) {
      if (typeof this._snackErr === 'function') this._snackErr(err, 'No se pudo guardar el usuario');
      else this.showSnackbar((err && err.message) || 'No se pudo guardar el usuario', 'error');
    } finally {
      this._usuariosGuardando = false;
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
    else if (typeof window !== 'undefined' && typeof window.confirm === 'function') ok = window.confirm(mensaje);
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
  }
  };
});
