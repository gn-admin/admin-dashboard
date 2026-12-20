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
  // ==================== SALUD DE AVISOS PUSH (solo admin) ====================
  _pushRolLabel(rol) {
    const r = String(rol || '').toLowerCase().trim();
    const m = {
      superadmin: 'Superadmin',
      admin: 'Administración',
      coordinador: 'Coordinación',
      voluntario: 'Voluntariado',
      consulta: 'Consulta',
      tesoreria: 'Tesorería',
      sin_rol: 'Sin rol'
    };
    return m[r] || r || 'Sin rol';
  },

  _pushDuracion(ms) {
    const n = Number(ms) || 0;
    if (n <= 0) return '—';
    if (n < 1000) return n + ' ms';
    return (n / 1000).toFixed(2).replace('.', ',') + ' s';
  },

  _pushRolesTexto(roles) {
    const s = String(roles || '').trim();
    if (!s) return '—';
    if (s.toLowerCase() === 'todos') return 'Todos';
    return s.split(',').map(r => this._pushRolLabel(r)).filter(Boolean).join(', ');
  },

  async renderPush(el) {
    if (typeof this.puedeAccederPagina === 'function' && !this.puedeAccederPagina('push')) {
      this._sinPermisoPage(el); this.injectIcons(); return;
    }
    const head = {
      eyebrow: 'Administración',
      title: 'Avisos push',
      sub: 'Salud de las notificaciones: tokens activos por rol y últimos envíos. Es solo lectura y no muestra tokens.'
    };
    this._cabeceraConBloques(el, head, { kpis: 4, paneles: 2, filas: 6 });
    let res;
    try { res = await API.getPushEstado(); } catch (err) {
      el.innerHTML = this._emptyState('Avisos push no disponibles', 'El backend de push no está desplegado en este entorno.', 'Reintentar', 'loadPage', 'push');
      this.injectIcons();
      return;
    }
    const d = (res && res.data) || res || {};
    const r = d.resumen || {};
    const roles = Array.isArray(d.tokens_por_rol) ? d.tokens_por_rol : [];
    const dispositivos = Array.isArray(d.dispositivos_activos) ? d.dispositivos_activos : [];
    const envios = Array.isArray(d.envios) ? d.envios : [];

    const activos = Number(r.tokens_activos) || 0;
    const inactivos = Number(r.tokens_inactivos) || 0;
    const totalTokens = Number(r.total_tokens) || 0;
    const rolesActivos = Number(r.roles_activos) || 0;
    const totalEnvios = Number(r.envios_registrados) || 0;
    const conError = Number(r.envios_con_error) || 0;
    const duracionMedia = Number(r.duracion_media_ms) || 0;
    const ultimaActualizacion = String(r.ultima_actualizacion || '—');
    const ultimoEnvio = String(r.ultimo_envio || '—');
    const sinSuscripciones = d.disponible === false;
    const sinLog = d.log_disponible === false;

    const rolesFilas = roles.map(x => {
      const rol = String(x.rol || 'sin_rol');
      const act = Number(x.activos) || 0;
      const inact = Number(x.inactivos) || 0;
      const total = Number(x.total) || (act + inact);
      const ult = x.ultima_actualizacion ? String(x.ultima_actualizacion) : '—';
      return `<tr>
        <td data-label="Rol"><b>${this._esc(this._pushRolLabel(rol))}</b></td>
        <td data-label="Activos">${act ? `<span class="estado-badge aprobada">${this._esc(String(act))}</span>` : '0'}</td>
        <td data-label="Inactivos">${this._esc(String(inact))}</td>
        <td data-label="Total">${this._esc(String(total))}</td>
        <td data-label="Última actualización">${this._esc(ult)}</td>
      </tr>`;
    }).join('');

    const dispFilas = dispositivos.map(x => `<tr>
      <td data-label="Rol"><b>${this._esc(this._pushRolLabel(x.rol))}</b></td>
      <td data-label="Email">${this._esc(String(x.email || '—'))}</td>
      <td data-label="Actualizado">${this._esc(String(x.actualizado || '—'))}</td>
    </tr>`).join('');

    const enviosFilas = envios.map(x => {
      const errores = Number(x.errores) || 0;
      const eliminados = Number(x.eliminados) || 0;
      const limpiados = Number(x.limpiados) || 0;
      const pendientes = Number(x.pendientes) || 0;
      const total = Number(x.total) || 0;
      const enviados = Number(x.enviados) || 0;
      const error = String(x.error || '').trim();
      const badges = [
        errores ? `<span class="estado-badge descartada">${this._esc(errores === 1 ? '1 error' : errores + ' errores')}</span>` : '',
        eliminados ? `<span class="estado-badge pendiente">${this._esc(eliminados === 1 ? '1 eliminado' : eliminados + ' eliminados')}</span>` : '',
        limpiados ? `<span class="estado-badge en_proceso">${this._esc(limpiados === 1 ? '1 limpiado' : limpiados + ' limpiados')}</span>` : '',
        pendientes ? `<span class="estado-badge pendiente">${this._esc(pendientes === 1 ? '1 pendiente' : pendientes + ' pendientes')}</span>` : ''
      ].filter(Boolean).join(' ');
      return `<tr>
        <td data-label="Fecha">${this._esc(String(x.fecha || '—'))}</td>
        <td data-label="Aviso">
          <b>${this._esc(String(x.titulo || '(sin título)'))}</b>
          ${x.tag ? `<div><small style="color:var(--gray-500,#6b7280)">${this._esc(String(x.tag))}</small></div>` : ''}
        </td>
        <td data-label="Roles">${this._esc(this._pushRolesTexto(x.roles))}</td>
        <td data-label="Resultado">
          <b>${this._esc(String(enviados) + ' de ' + String(total))}</b>
          ${badges ? `<div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap">${badges}</div>` : ''}
        </td>
        <td data-label="Duración">${this._esc(this._pushDuracion(x.duracion_ms))}</td>
        <td data-label="Error">${error ? `<span style="color:#b42318">${this._esc(error)}</span>` : '—'}</td>
      </tr>`;
    }).join('');

    const avisos = [];
    if (sinSuscripciones) {
      avisos.push(`<div class="card" role="status" style="margin-bottom:16px;border-left:4px solid #d97706"><div class="card-body" style="padding:14px 16px;display:flex;gap:10px;align-items:flex-start">${Icons.alertTriangle}<div><b>Sin hoja de suscripciones</b><p style="margin:4px 0 0">No se encontró la hoja de avisos push. La consulta es de solo lectura y no la crea.</p></div></div></div>`);
    }
    if (sinLog) {
      avisos.push(`<div class="card" role="status" style="margin-bottom:16px"><div class="card-body" style="padding:14px 16px;display:flex;gap:10px;align-items:flex-start">${Icons.info}<div><b>Sin hoja Log</b><p style="margin:4px 0 0">Todavía no hay envíos registrados en la hoja <code>Log</code>.</p></div></div></div>`);
    }
    if (conError > 0) {
      avisos.push(`<div class="card" role="status" style="margin-bottom:16px;border-left:4px solid #b42318"><div class="card-body" style="padding:14px 16px;display:flex;gap:10px;align-items:flex-start">${Icons.alertTriangle}<div><b>${this._esc(conError === 1 ? '1 envío con error' : conError + ' envíos con error')}</b><p style="margin:4px 0 0">Revisa el detalle de los últimos envíos; los tokens con error 404/410 se eliminan automáticamente.</p></div></div></div>`);
    }

    el.innerHTML = `
      <div class="page-list-container">
        ${this._screenHead({
          eyebrow: head.eyebrow,
          title: head.title,
          sub: head.sub,
          pills: [
            this._screenPill(activos, 'tokens activos', 'live'),
            this._screenPill(rolesActivos, 'roles con avisos'),
            this._screenPill(conError, conError === 1 ? 'envío con error' : 'envíos con error', conError ? 'warn' : '')
          ]
        })}
        <div class="list-header screen-list-head" style="margin-bottom:12px">
          <span class="response-count">Actualizado: ${this._esc(String(d.generado_en || '—'))} · Último envío: ${this._esc(ultimoEnvio)}</span>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="loadPage" data-arg0="push">${Icons.refresh} Actualizar</button>
        </div>
        ${avisos.join('')}
        <div class="stats-grid screen-stats screen-stats--4" style="margin-bottom:20px">
          <div class="stat-card screen-stat">
            <div class="stat-card-icon green">${Icons.bell || Icons.activity}</div>
            <div class="stat-card-info">
              <div class="stat-card-label">Tokens activos</div>
              <div class="stat-card-value">${this._esc(String(activos))}</div>
              <div class="stat-card-change">${this._esc(String(totalTokens))} ${totalTokens === 1 ? 'token' : 'tokens'} · ${this._esc(String(inactivos))} inactivos</div>
            </div>
          </div>
          <div class="stat-card screen-stat">
            <div class="stat-card-icon blue">${Icons.activity}</div>
            <div class="stat-card-info">
              <div class="stat-card-label">Envíos registrados</div>
              <div class="stat-card-value">${this._esc(String(totalEnvios))}</div>
              <div class="stat-card-change">Último: ${this._esc(ultimoEnvio)}</div>
            </div>
          </div>
          <div class="stat-card screen-stat">
            <div class="stat-card-icon ${conError ? 'orange' : 'green'}">${Icons.alertTriangle}</div>
            <div class="stat-card-info">
              <div class="stat-card-label">Envíos con error</div>
              <div class="stat-card-value">${this._esc(String(conError))}</div>
              <div class="stat-card-change">${conError ? 'Revisa el detalle del Log' : 'Sin errores registrados'}</div>
            </div>
          </div>
          <div class="stat-card screen-stat">
            <div class="stat-card-icon blue">${Icons.clock}</div>
            <div class="stat-card-info">
              <div class="stat-card-label">Duración media</div>
              <div class="stat-card-value">${this._esc(this._pushDuracion(duracionMedia))}</div>
              <div class="stat-card-change">Por envío registrado</div>
            </div>
          </div>
        </div>

        <div class="card" style="margin-bottom:16px">
          <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
            <h3 style="margin:0">Tokens activos por rol</h3>
            <small style="color:var(--gray-500,#6b7280)">Sin tokens ni datos técnicos</small>
          </div>
          <div class="card-body-flush">
            <table class="data-table">
              <thead><tr><th scope="col">Rol</th><th scope="col">Activos</th><th scope="col">Inactivos</th><th scope="col">Total</th><th scope="col">Última actualización</th></tr></thead>
              <tbody>${rolesFilas || `<tr><td colspan="5" class="table-empty"><div class="empty-state empty-state-illustrated"><div class="empty-state-icon">${Icons.bell || Icons.activity}</div><h3>Sin tokens registrados</h3><p>Cuando alguien active las notificaciones desde el panel aparecerá aquí agrupado por rol.</p></div></td></tr>`}</tbody>
            </table>
          </div>
        </div>

        <div class="card" style="margin-bottom:16px">
          <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
            <h3 style="margin:0">Dispositivos con aviso activo</h3>
            <small style="color:var(--gray-500,#6b7280)">${this._esc(String(dispositivos.length))} activos · última actualización: ${this._esc(ultimaActualizacion)}</small>
          </div>
          <div class="card-body-flush">
            <table class="data-table">
              <thead><tr><th scope="col">Rol</th><th scope="col">Email</th><th scope="col">Actualizado</th></tr></thead>
              <tbody>${dispFilas || `<tr><td colspan="3" class="table-empty"><div class="empty-state empty-state-illustrated"><div class="empty-state-icon">${Icons.bell || Icons.activity}</div><h3>Sin dispositivos activos</h3><p>No hay ningún dispositivo suscrito a avisos push.</p></div></td></tr>`}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
            <h3 style="margin:0">Últimos envíos del Log</h3>
            <small style="color:var(--gray-500,#6b7280)">${this._esc(String(envios.length))} de ${this._esc(String(totalEnvios))} · máximo ${this._esc(String(d.limite || 20))}</small>
          </div>
          <div class="card-body-flush">
            <table class="data-table">
              <thead><tr><th scope="col">Fecha</th><th scope="col">Aviso</th><th scope="col">Roles</th><th scope="col">Resultado</th><th scope="col">Duración</th><th scope="col">Error</th></tr></thead>
              <tbody>${enviosFilas || `<tr><td colspan="6" class="table-empty"><div class="empty-state empty-state-illustrated"><div class="empty-state-icon">${Icons.clock}</div><h3>Sin envíos registrados</h3><p>La hoja <code>Log</code> se rellena automáticamente con cada aviso push enviado.</p></div></td></tr>`}</tbody>
            </table>
          </div>
        </div>
      </div>`;
  }
  };
});
