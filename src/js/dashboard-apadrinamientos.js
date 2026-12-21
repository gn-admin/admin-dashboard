(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    const mod = factory();
    const destino = (typeof Dashboard !== 'undefined') ? Dashboard : root.Dashboard;
    if (destino) Object.assign(destino, mod);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  return {
    _currentPagoApadrinamientoFilter: 'pendientes',
    _currentApadrinamientoHistoricoFilter: 'todos',

    // Los cobros viven en Donaciones con una referencia estable en `notas`.
    // Así el dinero suma en finanzas y sigue vinculado al apadrinamiento.
    _apdMarker(apId, mes) {
      const id = String(apId || '').replace(/[^A-Za-z0-9_-]/g, '');
      return '[apadrinamiento:' + id + ':' + mes + ']';
    },

    // La referencia vive en las columnas `apadrinamiento_id` y
    // `apadrinamiento_mes`; el marcador de `notas` queda como respaldo para las
    // filas anteriores a la migración y para cuando la nota se edita o recorta.
    // Si las columnas existen mandan ellas, aunque la nota diga otra cosa.
    _apdPagoInfo(donacion) {
      if (!donacion) return null;
      const apId = String(donacion.apadrinamiento_id == null ? '' : donacion.apadrinamiento_id).trim();
      const mes = String(donacion.apadrinamiento_mes == null ? '' : donacion.apadrinamiento_mes).trim();
      if (apId && /^\d{4}-\d{2}$/.test(mes)) return { apId, mes };
      const m = /\[apadrinamiento:([A-Za-z0-9_-]+):(\d{4}-\d{2})\]/.exec(String(donacion.notas || ''));
      return m ? { apId: m[1], mes: m[2] } : null;
    },

    _apdEsPago(donacion) {
      return !!this._apdPagoInfo(donacion);
    },

    _apdPagos() {
      return (this.donaciones || []).filter(d => this._apdEsPago(d));
    },

    _apdPagosDe(apId) {
      const id = String(apId || '');
      return this._apdPagos().filter(d => {
        const info = this._apdPagoInfo(d);
        return info && info.apId === id;
      });
    },

    // Nombre actual del animal si sigue existiendo; si fue eliminado, se
    // conserva el snapshot histórico de la fila del apadrinamiento.
    _apdNombreAnimal(p) {
      const actual = p && p.animal_id ? this._byId(this.animales || [], p.animal_id) : null;
      return (actual && actual.nombre) || (p && p.animal) || 'Animal';
    },

    _apdPagoDeCuota(apId, mes) {
      const id = String(apId || '');
      return this._apdPagosDe(apId).find(d => {
        const info = this._apdPagoInfo(d);
        return info && info.mes === mes;
      }) || null;
    },

    _apdImporte(v) {
      return parseFloat(String(v == null ? '' : v).replace(',', '.')) || 0;
    },

    // Corrige los datos editables sin tocar id, animal, estado, fecha_fin ni
    // los cobros ya vinculados a este apadrinamiento.
    _apdAplicarEdicion(p, datos) {
      if (!p || !p.id) return null;
      const d = datos || {};
      const out = { ...p };
      out.padrino_tipo = d.padrino_tipo === 'externo' ? 'externo' : 'socio';
      out.padrino_id = out.padrino_tipo === 'externo' ? '' : String(d.padrino_id || '');
      out.padrino_nombre = String(d.padrino_nombre || '').trim() || out.padrino_nombre || 'Padrino';
      out.padrino_email = String(d.padrino_email || '').trim();
      out.padrino_telefono = String(d.padrino_telefono || '').trim();
      out.aporte_mensual = String(d.aporte_mensual == null ? '' : d.aporte_mensual).trim();
      out.fecha_inicio = String(d.fecha_inicio || '').trim() || out.fecha_inicio || '';
      out.notas = String(d.notas == null ? (out.notas || '') : d.notas).trim();
      return out;
    },

    _apdMesKey(fecha) {
      const p = typeof this._partesFecha === 'function' ? this._partesFecha(fecha) : null;
      if (!p) return '';
      return p.y + '-' + String(p.m + 1).padStart(2, '0');
    },

    _apdMesActual() {
      const d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    },

    _apdMesLabel(mes, largo) {
      const m = /^(\d{4})-(\d{2})$/.exec(String(mes || ''));
      if (!m) return String(mes || '—');
      const idx = parseInt(m[2], 10) - 1;
      const nombre = (largo ? MESES_LARGOS[idx] : MESES[idx]) || m[2];
      return nombre + ' ' + m[1].slice(2);
    },

    _apdMesOffset(mes, delta) {
      const m = /^(\d{4})-(\d{2})$/.exec(String(mes || ''));
      if (!m) return this._apdMesActual();
      const d = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1 + delta, 1);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    },

    _apdMesesRango(desde, hasta) {
      const out = [];
      let cur = desde;
      let guard = 0;
      while (cur && cur <= hasta && guard < 240) {
        out.push(cur);
        cur = this._apdMesOffset(cur, 1);
        guard++;
      }
      return out;
    },

    // Cuotas esperadas de un apadrinamiento. Por defecto mira los últimos 24
    // meses para que una deuda antigua no genere una tabla interminable.
    _apdCuotas(p, opts) {
      const o = opts || {};
      if (!p || !p.id) return [];
      const hoy = o.hoy || this._apdMesActual();
      const mesesAtras = Number.isFinite(o.mesesAtras) ? o.mesesAtras : 23;
      const desde = this._apdMesOffset(hoy, -Math.max(0, mesesAtras));
      const inicio = this._apdMesKey(p.fecha_inicio) || hoy;
      const fin = p.estado === 'activo' ? hoy : (this._apdMesKey(p.fecha_fin) || hoy);
      const start = inicio > desde ? inicio : desde;
      const end = fin < hoy ? fin : hoy;
      if (start > end) return [];
      const pagos = this._apdPagosDe(p.id);
      const importe = this._apdImporte(p.aporte_mensual);
      return this._apdMesesRango(start, end).map(mes => {
        const pago = pagos.find(d => {
          const info = this._apdPagoInfo(d);
          return info && info.mes === mes;
        }) || null;
        return {
          apId: String(p.id),
          animal_id: p.animal_id,
          animal: this._apdNombreAnimal(p),
          padrino: p.padrino_nombre || 'Padrino',
          padrino_id: p.padrino_id || '',
          mes,
          importe,
          pagado: !!pago,
          pago,
          vencida: !pago && mes < hoy,
          apadrinamiento: p
        };
      });
    },

    _apdCuotasTodas(opts) {
      return (this.apadrinamientos || []).flatMap(p => this._apdCuotas(p, opts));
    },

    // Agrupa todos los apadrinamientos por animal para el histórico. El
    // histórico nace de las filas de apadrinamiento, no del check actual del
    // animal: quitar el check no borra ni finaliza lo ya contratado.
    _apdHistorico() {
      const map = new Map();
      const animalesListos = !!(this._loaded && this._loaded.animales) || (this.animales || []).length > 0;
      (this.apadrinamientos || []).forEach(p => {
        const key = String(p.animal_id || p.animal || p.id);
        const actual = p.animal_id ? this._byId(this.animales || [], p.animal_id) : null;
        let row = map.get(key);
        if (!row) {
          row = {
            key,
            animal_id: p.animal_id || '',
            animal: (actual && actual.nombre) || p.animal || 'Animal',
            animal_existe: p.animal_id ? (actual ? true : (animalesListos ? false : null)) : null,
            animal_estado: (actual && actual.estado) || '',
            animal_apadrinable: actual ? this._esApadrinable(actual) : null,
            padrinos: new Set(),
            ids: new Set(),
            activo: false,
            ap_activo: false,
            aporte: 0,
            desde: '',
            hasta: '',
            ultimoActivo: ''
          };
          map.set(key, row);
        }
        if (actual) {
          row.animal = actual.nombre || row.animal;
          row.animal_existe = true;
          row.animal_estado = actual.estado || '';
          row.animal_apadrinable = this._esApadrinable(actual);
        }
        row.padrinos.add(p.padrino_nombre || 'Padrino');
        row.ids.add(String(p.id));
        const ini = this._apdMesKey(p.fecha_inicio);
        const fin = this._apdMesKey(p.fecha_fin);
        if (p.estado === 'activo') {
          row.activo = true;
          row.ap_activo = true;
          row.aporte += this._apdImporte(p.aporte_mensual);
          if (ini && ini > row.ultimoActivo) row.ultimoActivo = ini;
        }
        if (ini && (!row.desde || ini < row.desde)) row.desde = ini;
        if (fin && (!row.hasta || fin > row.hasta)) row.hasta = fin;
      });
      return [...map.values()].map(row => {
        const pagos = this._apdPagos().filter(d => {
          const info = this._apdPagoInfo(d);
          return info && row.ids.has(info.apId);
        });
        const terminal = !this._esAnimalActivo({ estado: row.animal_estado });
        return {
          ...row,
          // `ap_activo` es la fila tal cual; `activo` cuenta solo si el animal
          // sigue en gestión activa.
          activo: row.ap_activo && !terminal,
          padrinos: [...row.padrinos],
          cobrado: pagos.reduce((n, d) => n + this._apdImporte(d.importe), 0),
          pagos: pagos.length,
          ultimo: row.ultimoActivo || row.hasta || row.desde || ''
        };
      }).sort((a, b) => {
        if (a.activo !== b.activo) return a.activo ? -1 : 1;
        return String(b.ultimo).localeCompare(String(a.ultimo)) || String(a.animal).localeCompare(String(b.animal));
      });
    },

    // Cobros por fecha de donación (dinero realmente ingresado) en 12 meses.
    _apdCobrosPorMes() {
      const hoy = this._apdMesActual();
      const buckets = this._apdMesesRango(this._apdMesOffset(hoy, -11), hoy).map(mes => ({
        key: mes,
        label: this._apdMesLabel(mes),
        count: 0
      }));
      const idx = {};
      buckets.forEach((b, i) => { idx[b.key] = i; });
      this._apdPagos().forEach(d => {
        const key = this._apdMesKey(d.fecha);
        if (key in idx) buckets[idx[key]].count += this._apdImporte(d.importe);
      });
      return buckets;
    },

    _apdChart(buckets) {
      const max = Math.max(1, ...buckets.map(b => b.count));
      return `<div class="bar-chart apadrinamiento-chart" role="img" aria-label="Cobros de apadrinamiento en los últimos 12 meses">${buckets.map(b => {
        const h = b.count / max * 120;
        return `<div class="bar-chart-col"><div class="bar-chart-value">${b.count ? Math.round(b.count) : '0'}</div><div class="bar-chart-bar" style="height:${h}px"><span class="bar-tooltip">${this._esc(b.label)}: ${this._eur(b.count)}</span></div><span class="bar-chart-label">${this._esc(b.label)}</span></div>`;
      }).join('')}</div>`;
    },

    _apdListaPagos() {
      return this._apdCuotasTodas().sort((a, b) => {
        if (a.mes !== b.mes) return b.mes.localeCompare(a.mes);
        return String(a.animal).localeCompare(String(b.animal));
      });
    },

    _apdPintarPagina(id) {
      const page = id || 'apadrinamientos-pagos';
      const el = document.getElementById('page-' + page);
      if (!el) return;
      if (page === 'apadrinamientos') this.renderApadrinamientosHub(el);
      else if (page === 'apadrinamientos-historico') this.renderApadrinamientosHistorico(el);
      else this.renderApadrinamientosPagos(el);
    },

    async renderApadrinamientosHub(el) {
      this._cabeceraConBloques(el, {
        eyebrow: 'Apadrinamientos',
        title: 'Padrinos y cuotas',
        sub: 'Aportaciones recurrentes, cobros del mes y animales que han tenido padrinos.'
      }, { kpis: 4, paneles: 3 });
      await Promise.all([
        this._loadList('apadrinamientos', () => API.getApadrinamientos()),
        this._loadList('donaciones', () => API.getDonaciones()),
        this._loadList('animales', () => API.getAnimales())
      ]);
      const activos = (this.apadrinamientos || []).filter(p => this._apadrinamientoActivo(p));
      const finalizados = (this.apadrinamientos || []).filter(p => !this._apadrinamientoActivo(p));
      const historico = this._apdHistorico();
      const mes = this._apdMesActual();
      const cuotas = this._apdCuotasTodas();
      const cuotasMes = cuotas.filter(c => c.mes === mes);
      const pendientesMes = cuotasMes.filter(c => !c.pagado);
      const vencidas = cuotas.filter(c => c.vencida);
      const pagos = this._apdPagos();
      const cobMes = this._sumaMes(pagos, d => d.fecha, d => d.importe);
      const aporteMensual = activos.reduce((n, p) => n + this._apdImporte(p.aporte_mensual), 0);
      const pendienteMes = pendientesMes.reduce((n, c) => n + c.importe, 0);
      const serie = this._apdCobrosPorMes();
      const totalSerie = serie.reduce((n, b) => n + b.count, 0);
      const recientes = (this.apadrinamientos || []).slice().sort((a, b) => String(b.fecha_inicio || '').localeCompare(String(a.fecha_inicio || ''))).slice(0, 5);
      const recientesHtml = recientes.map(p => {
        const actual = p.animal_id ? this._byId(this.animales || [], p.animal_id) : null;
        const abrir = actual ? ` role="button" tabindex="0" data-action="openAnimalFicha" data-arg0="${this._esc(p.animal_id)}"` : '';
        return `<div class="dash-action"${abrir}>
        <span class="dash-action-icon">${Icons.paw}</span>
        <span class="dash-action-main"><span class="dash-action-title">${this._esc(this._apdNombreAnimal(p))}</span><span class="dash-action-sub">${this._esc(p.padrino_nombre || 'Padrino')} · ${p.aporte_mensual ? this._esc(this._eur(this._apdImporte(p.aporte_mensual))) + '/mes' : 'sin aporte'} · desde ${this._esc(this._fmtFecha(p.fecha_inicio))}</span></span>
        <span class="dash-action-meta"><span class="estado-badge ${p.estado === 'activo' ? 'aprobada' : 'finalizada'}">${p.estado === 'activo' ? 'Activo' : 'Finalizado'}</span></span>
        ${actual ? `<span class="dash-action-chevron">${Icons.chevronRight}</span>` : ''}
      </div>`;
      }).join('');
      const pendientesHtml = pendientesMes.slice(0, 5).map(c => `<div class="dash-action" role="button" tabindex="0" data-action="showPagoApadrinamientoForm" data-arg0="${this._esc(c.apId)}" data-arg1="${c.mes}">
        <span class="dash-action-icon orange">${Icons.clock}</span>
        <span class="dash-action-main"><span class="dash-action-title">${this._esc(c.animal)}</span><span class="dash-action-sub">${this._esc(c.padrino)} · ${this._esc(this._apdMesLabel(c.mes))} · ${this._esc(this._eur(c.importe))}</span></span>
        <span class="dash-action-meta"><span class="estado-badge pendiente">Pendiente</span></span>
        <span class="dash-action-chevron">${Icons.chevronRight}</span>
      </div>`).join('');
      el.innerHTML = `<div class="page-list-container hub-dashboard">
        ${this._screenHead({
          eyebrow: 'Apadrinamientos',
          title: 'Padrinos y cuotas',
          sub: 'Aportaciones recurrentes, cobros del mes y animales que han tenido padrinos.',
          pills: [
            this._screenPill(activos.length, activos.length === 1 ? 'apadrinamiento activo' : 'apadrinamientos activos'),
            this._screenPill(pendientesMes.length, pendientesMes.length === 1 ? 'cuota pendiente' : 'cuotas pendientes', pendientesMes.length ? 'warn' : 'live'),
            this._screenPill(historico.length, historico.length === 1 ? 'animal con historia' : 'animales con historia')
          ]
        })}
        <div class="dash-kpis">
          <a class="dash-kpi" href="#apadrinamientos-historico">
            <span class="dash-kpi-top"><span class="dash-kpi-icon green">${Icons.paw}</span><span class="dash-delta flat">${finalizados.length} ${finalizados.length === 1 ? 'cerrado' : 'cerrados'}</span></span>
            <span class="dash-kpi-value">${activos.length}</span>
            <span class="dash-kpi-label">Apadrinamientos activos</span>
            <span class="dash-kpi-foot">${this._esc(this._eur(aporteMensual))} al mes comprometidos</span>
          </a>
          <a class="dash-kpi" href="#apadrinamientos-pagos">
            <span class="dash-kpi-top"><span class="dash-kpi-icon blue">${Icons.trendingUp}</span><span class="dash-delta ${cobMes.cur >= cobMes.prev ? 'up' : 'down'}">vs anterior</span></span>
            <span class="dash-kpi-value">${this._esc(this._eur(cobMes.cur))}</span>
            <span class="dash-kpi-label">Cobrado este mes</span>
            <span class="dash-kpi-foot">${pagos.length} ${pagos.length === 1 ? 'pago' : 'pagos'} · ${this._esc(this._eur(cobMes.prev))} el mes anterior</span>
          </a>
          <a class="dash-kpi" href="#apadrinamientos-pagos">
            <span class="dash-kpi-top"><span class="dash-kpi-icon orange">${Icons.clock}</span><span class="dash-delta ${vencidas.length ? 'down' : 'flat'}">${vencidas.length} vencidas</span></span>
            <span class="dash-kpi-value">${this._esc(this._eur(pendienteMes))}</span>
            <span class="dash-kpi-label">Pendiente este mes</span>
            <span class="dash-kpi-foot">${pendientesMes.length} de ${cuotasMes.length} ${cuotasMes.length === 1 ? 'cuota' : 'cuotas'}</span>
          </a>
          <a class="dash-kpi" href="#apadrinamientos-historico">
            <span class="dash-kpi-top"><span class="dash-kpi-icon green">${Icons.heart}</span><span class="dash-delta flat">histórico</span></span>
            <span class="dash-kpi-value">${historico.length}</span>
            <span class="dash-kpi-label">Animales apadrinados</span>
            <span class="dash-kpi-foot">${this._esc(this._eur(totalSerie))} cobrados en 12 meses</span>
          </a>
        </div>
        <div class="dash-grid">
          <section class="dash-panel dash-panel--wide">
            <header class="dash-panel-head"><div><h3 class="dash-panel-title">Cobros de apadrinamiento</h3><p class="dash-panel-sub">Dinero ingresado por mes · últimos 12 meses</p></div><span class="dash-panel-total">${this._esc(this._eur(totalSerie))}<small>12 meses</small></span></header>
            <div class="apadrinamiento-chart-wrap" tabindex="0" role="region" aria-label="Gráfico de cobros de apadrinamiento">${this._apdChart(serie)}</div>
          </section>
          <section class="dash-panel">
            <header class="dash-panel-head"><div><h3 class="dash-panel-title">Cuotas de este mes</h3><p class="dash-panel-sub">${this._esc(this._apdMesLabel(mes))} · pendientes de cobro</p></div><a class="dash-panel-link" href="#apadrinamientos-pagos">Ver pagos ${Icons.chevronRight}</a></header>
            <div class="dash-actions">${pendientesHtml || `<div class="dash-action-empty">Todo cobrado este mes. Sin cuotas pendientes.</div>`}</div>
          </section>
          <section class="dash-panel dash-panel--full">
            <header class="dash-panel-head"><div><h3 class="dash-panel-title">Accesos</h3><p class="dash-panel-sub">Cobros e histórico de animales</p></div></header>
            <div class="hub-grid hub-grid--two hub-panel-grid">
              <a class="hub-card" href="#apadrinamientos-pagos"><div class="hub-card-icon">${Icons.trendingUp}</div><div class="hub-card-body"><div class="hub-card-title">Pagos</div><div class="hub-card-meta">${pendientesMes.length} ${pendientesMes.length === 1 ? 'pendiente' : 'pendientes'} · ${this._esc(this._eur(pendienteMes))}</div></div><span class="hub-card-chevron">${Icons.chevronRight}</span></a>
              <a class="hub-card" href="#apadrinamientos-historico"><div class="hub-card-icon">${Icons.clock}</div><div class="hub-card-body"><div class="hub-card-title">Histórico</div><div class="hub-card-meta">${historico.length} ${historico.length === 1 ? 'animal' : 'animales'} · ${finalizados.length} ${finalizados.length === 1 ? 'cerrado' : 'cerrados'}</div></div><span class="hub-card-chevron">${Icons.chevronRight}</span></a>
            </div>
          </section>
          <section class="dash-panel dash-panel--full">
            <header class="dash-panel-head"><div><h3 class="dash-panel-title">Apadrinamientos recientes</h3><p class="dash-panel-sub">Últimos animales apadrinados</p></div><a class="dash-panel-link" href="#apadrinamientos-historico">Ver histórico ${Icons.chevronRight}</a></header>
            <div class="dash-actions">${recientesHtml || `<div class="dash-action-empty">Aún no hay apadrinamientos registrados. Se crean desde la ficha de un animal apadrinable.</div>`}</div>
          </section>
        </div>
      </div>`;
    },

    async renderApadrinamientosPagos(el) {
      this._cabeceraConBloques(el, {
        eyebrow: 'Apadrinamientos',
        title: 'Pagos y cuotas',
        sub: 'Marca los cobros mensuales. Cada pago se guarda como donación vinculada al apadrinamiento.'
      }, { toolbar: true, filas: 6 });
      await Promise.all([
        this._loadList('apadrinamientos', () => API.getApadrinamientos()),
        this._loadList('donaciones', () => API.getDonaciones()),
        this._loadList('animales', () => API.getAnimales())
      ]);
      const filter = this._currentPagoApadrinamientoFilter || 'pendientes';
      const all = this._apdListaPagos();
      const pendientes = all.filter(c => !c.pagado);
      const vencidas = all.filter(c => c.vencida);
      const pagados = all.filter(c => c.pagado);
      const rows = filter === 'pagados' ? pagados : filter === 'vencidas' ? vencidas : filter === 'todos' ? all : pendientes;
      const mes = this._apdMesActual();
      const cuotasMes = all.filter(c => c.mes === mes);
      const pendientesMes = cuotasMes.filter(c => !c.pagado);
      const activos = (this.apadrinamientos || []).filter(p => this._apadrinamientoActivo(p));
      const aporte = activos.reduce((n, p) => n + this._apdImporte(p.aporte_mensual), 0);
      const filas = rows.map(c => {
        const pagado = c.pagado;
        const estado = pagado ? 'Pagada' : (c.vencida ? 'Vencida' : 'Pendiente');
        const cls = pagado ? 'aprobada' : (c.vencida ? 'descartada' : 'pendiente');
        const importe = pagado && c.pago ? this._apdImporte(c.pago.importe) : c.importe;
        return `<tr class="apadrinamiento-cuota${c.vencida ? ' is-vencida' : ''}">
          <td data-label="Animal"><div class="apadrinamiento-animal"><span class="apadrinamiento-animal-icon">${Icons.paw}</span><span><b>${this._esc(c.animal)}</b><small class="apadrinamiento-meta">${this._esc(c.padrino)}</small></span></div></td>
          <td data-label="Cuota">${this._esc(this._apdMesLabel(c.mes))}</td>
          <td data-label="Importe">${this._esc(this._eur(importe))}</td>
          <td data-label="Estado"><span class="estado-badge ${cls}">${estado}</span>${pagado && c.pago && c.pago.fecha ? `<small class="apadrinamiento-meta">${this._esc(this._fmtFecha(c.pago.fecha))}</small>` : ''}</td>
          <td data-label="Acciones" class="table-actions"><button type="button" class="btn btn-outline-green btn-sm" data-action="showEditApadrinamiento" data-arg0="${this._esc(c.apId)}" title="Editar padrino, aporte y fecha de inicio">${Icons.pencil} Editar</button>${pagado
            ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="deletePagoApadrinamiento" data-arg0="${this._esc(c.pago && c.pago.id)}">Deshacer</button>`
            : `<button type="button" class="btn btn-primary btn-sm" data-action="showPagoApadrinamientoForm" data-arg0="${this._esc(c.apId)}" data-arg1="${c.mes}">${Icons.checkCircle} Cobrar</button>`}</td>
        </tr>`;
      }).join('');
      el.innerHTML = `<div class="page-list-container">
        ${this._screenHead({
          eyebrow: 'Apadrinamientos',
          title: 'Pagos y cuotas',
          sub: 'Marca los cobros mensuales. Cada pago se guarda como donación vinculada al apadrinamiento.',
          pills: [
            this._screenPill(activos.length, activos.length === 1 ? 'activo' : 'activos'),
            this._screenPill(pendientesMes.length, pendientesMes.length === 1 ? 'pendiente este mes' : 'pendientes este mes', pendientesMes.length ? 'warn' : 'live'),
            this._screenPill(this._eur(aporte), 'comprometidos al mes')
          ]
        })}
        <div class="list-header screen-list-head">
          <span class="response-count" aria-live="polite" aria-atomic="true">${rows.length} ${rows.length === 1 ? 'cuota' : 'cuotas'}</span>
          <select class="apadrinamiento-filter" aria-label="Filtrar cuotas de apadrinamiento" data-change="onPagoApadrinamientoFilterChange" data-cpass="value">
            <option value="pendientes" ${filter === 'pendientes' ? 'selected' : ''}>Pendientes (${pendientes.length})</option>
            <option value="vencidas" ${filter === 'vencidas' ? 'selected' : ''}>Vencidas (${vencidas.length})</option>
            <option value="pagados" ${filter === 'pagados' ? 'selected' : ''}>Pagadas (${pagados.length})</option>
            <option value="todos" ${filter === 'todos' ? 'selected' : ''}>Todas (${all.length})</option>
          </select>
        </div>
        <p class="apadrinamiento-nota">Los pagos se reflejan también en Donaciones para que sumen en el balance. Se pueden deshacer desde esta pantalla. Un apadrinamiento activo sigue generando cuotas aunque el animal deje de ser apadrinable; finalízalo desde su ficha para detenerlas.</p>
        <div class="card"><div class="card-body-flush"><div class="data-table-wrapper"><table class="data-table apadrinamiento-tabla"><thead><tr><th scope="col">Animal / padrino</th><th scope="col">Cuota</th><th scope="col">Importe</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead><tbody>${filas || `<tr><td colspan="5" class="table-empty">${filter === 'pendientes' ? 'No hay cuotas pendientes.' : 'No hay cuotas para este filtro.'}</td></tr>`}</tbody></table></div></div></div>
      </div>`;
    },

    async renderApadrinamientosHistorico(el) {
      this._cabeceraConBloques(el, {
        eyebrow: 'Apadrinamientos',
        title: 'Histórico de animales',
        sub: 'Todos los animales que han tenido padrinos, con su periodo y lo cobrado.'
      }, { toolbar: true, filas: 6 });
      await Promise.all([
        this._loadList('apadrinamientos', () => API.getApadrinamientos()),
        this._loadList('donaciones', () => API.getDonaciones()),
        this._loadList('animales', () => API.getAnimales())
      ]);
      const filter = this._currentApadrinamientoHistoricoFilter || 'todos';
      const all = this._apdHistorico();
      const activos = all.filter(h => h.activo);
      const cerrados = all.filter(h => !h.activo);
      const rows = filter === 'activos' ? activos : filter === 'cerrados' ? cerrados : all;
      const filas = rows.map(h => {
        const baja = h.animal_estado === 'adoptado' ? 'animal adoptado'
          : h.animal_estado === 'fallecido' ? 'animal fallecido'
          : h.animal_estado === 'baja' ? 'animal de baja' : '';
        const notaAnimal = h.animal_existe === false ? 'Animal eliminado'
          : h.ap_activo && baja ? 'Cierre pendiente · ' + baja
          : h.animal_existe ? (h.animal_apadrinable ? 'Apadrinable' : 'No apadrinable ahora')
          : '';
        const estadoApadrinamiento = h.activo ? 'Activo' : (h.ap_activo ? 'Cierre pendiente' : 'Finalizado');
        const claseEstado = h.activo ? 'aprobada' : (h.ap_activo ? 'descartada' : 'finalizada');
        return `<tr>
        <td data-label="Animal"><div class="apadrinamiento-animal"><span class="apadrinamiento-animal-icon">${Icons.paw}</span><span><b>${this._esc(h.animal)}</b><small class="apadrinamiento-meta">${h.padrinos.length} ${h.padrinos.length === 1 ? 'padrino' : 'padrinos'}${notaAnimal ? ' · ' + this._esc(notaAnimal) : ''}</small></span></div></td>
        <td data-label="Padrinos">${this._esc(h.padrinos.join(', '))}</td>
        <td data-label="Periodo">${h.desde ? this._esc(this._apdMesLabel(h.desde)) : '—'} — ${h.ap_activo ? 'actualidad' : (h.hasta ? this._esc(this._apdMesLabel(h.hasta)) : '—')}</td>
        <td data-label="Aporte">${h.activo ? this._esc(this._eur(h.aporte)) + '/mes' : '—'}</td>
        <td data-label="Cobrado">${this._esc(this._eur(h.cobrado))}</td>
        <td data-label="Estado"><span class="estado-badge ${claseEstado}">${estadoApadrinamiento}</span>${h.animal_existe ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="openAnimalFicha" data-arg0="${this._esc(h.animal_id)}">Ver ficha</button>` : ''}</td>
      </tr>`;
      }).join('');
      el.innerHTML = `<div class="page-list-container">
        ${this._screenHead({
          eyebrow: 'Apadrinamientos',
          title: 'Histórico de animales',
          sub: 'Todos los animales que han tenido padrinos, con su periodo y lo cobrado.',
          pills: [
            this._screenPill(all.length, all.length === 1 ? 'animal' : 'animales'),
            this._screenPill(activos.length, 'con padrino ahora', activos.length ? 'live' : ''),
            this._screenPill(cerrados.length, cerrados.length === 1 ? 'cerrado' : 'cerrados')
          ]
        })}
        <div class="list-header screen-list-head">
          <span class="response-count" aria-live="polite" aria-atomic="true">${rows.length} ${rows.length === 1 ? 'animal' : 'animales'}</span>
          <select class="apadrinamiento-filter" aria-label="Filtrar histórico de apadrinamientos" data-change="onApadrinamientoHistoricoFilterChange" data-cpass="value">
            <option value="todos" ${filter === 'todos' ? 'selected' : ''}>Todos (${all.length})</option>
            <option value="activos" ${filter === 'activos' ? 'selected' : ''}>Con padrino (${activos.length})</option>
            <option value="cerrados" ${filter === 'cerrados' ? 'selected' : ''}>Cerrados (${cerrados.length})</option>
          </select>
        </div>
        <p class="apadrinamiento-nota">El histórico se basa en los apadrinamientos registrados: quitar el check de apadrinable no borra ni finaliza los existentes, y sus cobros se conservan. Al marcar un animal como adoptado, fallecido o eliminarlo, sus apadrinamientos activos se cierran automáticamente.</p>
        <div class="card"><div class="card-body-flush"><div class="data-table-wrapper"><table class="data-table apadrinamiento-tabla"><thead><tr><th scope="col">Animal</th><th scope="col">Padrinos</th><th scope="col">Periodo</th><th scope="col">Aporte</th><th scope="col">Cobrado</th><th scope="col">Estado</th></tr></thead><tbody>${filas || `<tr><td colspan="6" class="table-empty">Todavía no hay animales apadrinados.</td></tr>`}</tbody></table></div></div></div>
      </div>`;
    },

    onPagoApadrinamientoFilterChange(value) {
      this._currentPagoApadrinamientoFilter = value || 'pendientes';
      this.renderApadrinamientosPagos(document.getElementById('page-apadrinamientos-pagos'));
    },

    onApadrinamientoHistoricoFilterChange(value) {
      this._currentApadrinamientoHistoricoFilter = value || 'todos';
      this.renderApadrinamientosHistorico(document.getElementById('page-apadrinamientos-historico'));
    },

    showPagoApadrinamientoForm(apId, mes) {
      const p = this._byId(this.apadrinamientos || [], apId);
      if (!p) { this.showSnackbar('Apadrinamiento no encontrado. Recarga la lista.', 'warning'); return; }
      if (this._apdPagoDeCuota(apId, mes)) { this.showSnackbar('Esta cuota ya está cobrada.', 'warning'); return; }
      const importe = this._apdImporte(p.aporte_mensual);
      const hoy = new Date().toISOString().slice(0, 10);
      this.showFormModal('Cobrar cuota · ' + this._apdNombreAnimal(p), `
        <form data-submit="savePagoApadrinamiento" data-sarg0="${this._esc(p.id)}" data-sarg1="${mes}" data-omitir-conflicto="1">
          <p class="apadrinamiento-nota">${this._esc(p.padrino_nombre || 'Padrino')} · ${this._esc(this._apdMesLabel(mes, true))}</p>
          <div class="form-row">
            <div class="form-group"><label for="apd-importe">Importe (€) *</label><input type="text" id="apd-importe" value="${this._esc(importe ? importe.toFixed(2) : '')}" inputmode="decimal" required></div>
            <div class="form-group"><label for="apd-fecha">Fecha del cobro *</label><input type="date" id="apd-fecha" value="${hoy}" required></div>
          </div>
          <div class="form-group"><label for="apd-notas">Notas</label><input type="text" id="apd-notas" placeholder="Opcional: efectivo, transferencia..."></div>
          <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Registrar cobro</button></div>
        </form>`);
    },

    async savePagoApadrinamiento(e, apId, mes) {
      e.preventDefault();
      const finGuardar = this._guardando(e.target);
      if (!finGuardar) return;
      const p = this._byId(this.apadrinamientos || [], apId);
      if (!p) { this.showSnackbar('Apadrinamiento no encontrado.', 'warning'); finGuardar(); return; }
      if (this._apdPagoDeCuota(apId, mes)) { this.showSnackbar('Esta cuota ya está cobrada.', 'warning'); finGuardar(); return; }
      const importe = this._apdImporte(document.getElementById('apd-importe').value);
      const fecha = document.getElementById('apd-fecha').value;
      const extra = document.getElementById('apd-notas').value.trim();
      if (!(importe > 0) || !fecha) { this.showSnackbar('Indica importe y fecha válidos.', 'warning'); finGuardar(); return; }
      const nota = this._apdMarker(p.id, mes) + ' Cuota ' + this._apdMesLabel(mes, true) + ' · ' + this._apdNombreAnimal(p) + (extra ? ' · ' + extra : '');
      const row = {
        id: 'don_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        donante: p.padrino_nombre || 'Padrino',
        importe: importe.toFixed(2),
        fecha,
        notas: nota,
        // Columnas propias: la nota puede editarse sin romper el vínculo.
        apadrinamiento_id: p.id,
        apadrinamiento_mes: mes
      };
      this.donaciones = this.donaciones || [];
      this.donaciones.push(row);
      this.saveLocal();
      this._apiCreateRow(() => API.createDonacion(row), { m: 'createDonacion', a: [row] });
      this._regLog('donacion', 'Cuota de apadrinamiento de ' + row.donante + ' (' + this._eur(importe) + ')', 'apadrinamiento', p.id);
      finGuardar();
      this.closeFormModal();
      this._apdPintarPagina((typeof App !== 'undefined' && App.currentPage) || 'apadrinamientos-pagos');
      this.showSnackbar('Cobro registrado', 'success');
    },

    async deletePagoApadrinamiento(id) {
      const pago = this._byId(this.donaciones || [], id);
      if (!pago) return;
      if (!(await this._confirm('¿Deshacer este cobro? También se eliminará de Donaciones.', 'Deshacer cobro', 'Deshacer'))) return;
      try {
        const res = await API.deleteDonacion(id);
        this._assertDeleted(res, 'El cobro');
      } catch (err) { this._snackErr(err, 'No se pudo deshacer: ' + this._errMsg(err)); return; }
      this.donaciones = (this.donaciones || []).filter(d => String(d.id) !== String(id));
      this.saveLocal();
      this._apdPintarPagina((typeof App !== 'undefined' && App.currentPage) || 'apadrinamientos-pagos');
      this.showSnackbar('Cobro deshecho', 'success');
    }
  };
});
