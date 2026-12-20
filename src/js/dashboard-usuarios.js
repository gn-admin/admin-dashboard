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
      <div class="card"><div class="card-header" style="display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:12px"><div><h2>Roles y permisos</h2><p class="form-hint">Define qué pantallas ve cada rol y qué acciones puede hacer (ver, crear, editar, eliminar). Los roles nuevos aparecen en el selector de rol de los usuarios.</p></div><button type="button" class="btn btn-outline-green btn-sm" data-action="showRolPermisosForm">${this._usuariosIco('plus')} Nuevo rol</button></div>
        <div id="roles-permisos-lista" class="card-body" aria-live="polite"><div class="form-hint">Cargando roles…</div></div>
      </div>
    </div>`;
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
      if (rolesCont) rolesCont.innerHTML = this._rolesPermisosListaHtml();
    } catch (err) {
      const msg = (err && err.message) || 'No se pudieron cargar los usuarios';
      cont.innerHTML = this._emptyState('No se pudieron cargar los usuarios', msg, 'Reintentar', 'recargarUsuarios');
      if (rolesCont) rolesCont.innerHTML = this._rolesPermisosListaHtml();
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
  },

  // ==================== ROLES Y PERMISOS (solo admin) ====================
  _rolesPermisosAplicarRespuesta(res) {
    const data = (res && res.data) || {};
    if (Array.isArray(data.modulos)) this._rolesPermisosModulos = data.modulos;
    if (Array.isArray(data.acciones)) this._rolesPermisosAcciones = data.acciones;
    if (Array.isArray(data.roles)) this._rolesPermisosRoles = data.roles;
    if (data.rev !== undefined) this._rolesPermisosRev = data.rev;
  },

  _rolesPermisosListaHtml() {
    const roles = Array.isArray(this._rolesPermisosRoles) ? this._rolesPermisosRoles : [];
    if (!roles.length) return '<p class="form-hint">No se pudieron cargar los roles o aún no hay definiciones.</p>';
    const ocupado = !!this._rolesPermisosGuardando;
    const filas = roles.map(r => {
      const id = String(r.id || '');
      const mods = r.modulos || {};
      const pantallas = Object.keys(mods).filter(m => mods[m] && mods[m].ver).length;
      const acciones = Object.keys(mods).filter(m => mods[m] && (mods[m].crear || mods[m].editar || mods[m].eliminar)).length;
      const etiqueta = r.protegido ? ' <span class="estado-badge en_proceso">Protegido</span>' : (r.guardado ? ' <span class="estado-badge activo">Personalizado</span>' : ' <span class="estado-badge">Por defecto</span>');
      const editar = r.protegido ? '' : `<button type="button" class="btn btn-outline-green btn-sm" data-action="showRolPermisosForm" data-arg0="${this._esc(id)}"${ocupado ? ' disabled' : ''}>${this._usuariosIco('pencil')} Editar</button>`;
      const eliminar = (!r.protegido && r.guardado && ROLES_BASE.indexOf(id) === -1)
        ? `<button type="button" class="btn btn-outline-danger btn-sm" data-action="eliminarRolPermisos" data-arg0="${this._esc(id)}"${ocupado ? ' disabled' : ''}>Eliminar</button>` : '';
      return `<tr>
        <td data-label="Rol"><b>${this._esc(r.nombre || id)}</b>${etiqueta}<span class="backups-meta"> · ${this._esc(id)}</span></td>
        <td data-label="Base">${this._esc(this._usuariosRolTexto(r.base || id))}</td>
        <td data-label="Permisos">${pantallas} pantalla${pantallas === 1 ? '' : 's'} · ${acciones} con escritura</td>
        <td data-label="Acciones" class="table-actions backups-acciones">${editar}${eliminar}</td>
      </tr>`;
    }).join('');
    return `<table class="data-table backups-tabla">
      <thead><tr><th scope="col">Rol</th><th scope="col">Base del inicio</th><th scope="col">Permisos</th><th scope="col">Acciones</th></tr></thead>
      <tbody>${filas}</tbody>
    </table>`;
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
    cont.innerHTML = this._rolesPermisosListaHtml();
    if (typeof this.injectIcons === 'function') this.injectIcons();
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
    else if (typeof window !== 'undefined' && typeof window.confirm === 'function') ok = window.confirm(mensaje);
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
