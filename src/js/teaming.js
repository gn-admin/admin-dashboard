(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    const mod = factory();
    const destino = (typeof Dashboard !== 'undefined') ? Dashboard : root.Dashboard;
    if (destino) Object.assign(destino, mod);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Teaming: cada persona aporta 1 €/mes. La asociación recibe una liquidación
  // mensual (bruto − comisión) y aquí se guarda como UNA donación con
  // `origen = 'teaming'`, `periodo`, `teamers` y `comision`. Sin hojas nuevas:
  // las columnas las crea el backend al primer guardado.
  const IMPORTE_TEAMER = 1;
  const TOLERANCIA = 0.01;
  const RE_PERIODO = /^\d{4}-\d{2}$/;

  const texto = v => String(v == null ? '' : v).trim();

  function mesOffset(mes, delta) {
    const m = RE_PERIODO.exec(texto(mes));
    if (!m) return '';
    const [anio, mm] = mes.split('-').map(Number);
    const d = new Date(anio, mm - 1 + delta, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function mesActual(fecha) {
    const d = fecha instanceof Date ? fecha : new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  return {
    _tmImporte(v) {
      const n = parseFloat(texto(v).replace(',', '.'));
      return Number.isFinite(n) ? n : 0;
    },

    _tmRedondear(n) {
      return Math.round((Number(n) || 0) * 100) / 100;
    },

    /** Una donación es liquidación de Teaming si trae `origen` y un mes válido. */
    _tmNormalizar(d) {
      if (!d) return null;
      if (texto(d.origen).toLowerCase() !== 'teaming') return null;
      const periodo = texto(d.periodo);
      if (!RE_PERIODO.test(periodo)) return null;
      return {
        id: texto(d.id),
        periodo,
        fecha: texto(d.fecha),
        importe: this._tmImporte(d.importe),
        teamers: parseInt(texto(d.teamers), 10) || 0,
        comision: this._tmImporte(d.comision)
      };
    },

    _tmLiquidaciones() {
      return (this.donaciones || []).map(d => this._tmNormalizar(d)).filter(Boolean);
    },

    /** Bruto esperado: teamers × 1 €. */
    _tmBruto(teamers) {
      return this._tmRedondear((parseInt(teamers, 10) || 0) * IMPORTE_TEAMER);
    },

    /** Neto esperado: bruto − comisión. */
    _tmEsperado(teamers, comision) {
      return this._tmRedondear(this._tmBruto(teamers) - this._tmImporte(comision));
    },

    /**
     * Control desde la primera liquidación registrada (o desde el mes de alta
     * fijado) hasta el último mes cerrado, con un tope de `meses`. Sin
     * liquidaciones no hay nada que revisar: no se inventan meses anteriores.
     * Función pura sobre las donaciones: no lee ni escribe nada.
     *
     * Estados: `ok`, `descuadre`, `falta`, `duplicada`, `sin-datos`.
     */
    _tmRevisar(donaciones, opciones) {
      const o = opciones || {};
      const hoy = texto(o.hoy) || mesActual(o.fecha);
      const meses = Number.isFinite(o.meses) ? o.meses : 12;
      const liquidaciones = (donaciones || []).map(d => this._tmNormalizar(d)).filter(Boolean);
      const porPeriodo = new Map();
      liquidaciones.forEach(l => {
        if (!porPeriodo.has(l.periodo)) porPeriodo.set(l.periodo, []);
        porPeriodo.get(l.periodo).push(l);
      });
      const sinPeriodo = (donaciones || []).filter(d => d && texto(d.origen).toLowerCase() === 'teaming' && !RE_PERIODO.test(texto(d.periodo)));

      const fila = (periodo, esActual) => {
        const lista = porPeriodo.get(periodo) || [];
        if (!lista.length) {
          return { periodo, estado: 'falta', teamers: 0, bruto: 0, comision: 0, esperado: 0, registrado: 0, diferencia: 0, ids: [] };
        }
        const l = lista[0];
        const bruto = this._tmBruto(l.teamers);
        const esperado = this._tmEsperado(l.teamers, l.comision);
        const diferencia = this._tmRedondear(l.importe - esperado);
        let estado = 'ok';
        if (lista.length > 1) estado = 'duplicada';
        else if (!(l.teamers > 0)) estado = 'sin-datos';
        else if (Math.abs(diferencia) > TOLERANCIA) estado = 'descuadre';
        return {
          periodo,
          estado,
          teamers: l.teamers,
          bruto,
          comision: l.comision,
          esperado,
          registrado: l.importe,
          diferencia,
          ids: lista.map(x => x.id),
          fecha: l.fecha,
          esActual: !!esActual
        };
      };

      // Inicio del control: el alta fijada, o la primera liquidación. Si aún no
      // hay ninguna, se empieza en el mes en curso y no se avisa de nada.
      const desdeFijado = RE_PERIODO.test(texto(o.desde)) ? texto(o.desde) : '';
      const primera = liquidaciones.map(l => l.periodo).sort()[0] || hoy;
      const desde = desdeFijado || primera;
      const tope = mesOffset(hoy, -meses);
      const inicio = desde > tope ? desde : tope;
      const ultimoCerrado = mesOffset(hoy, -1);

      const filas = [];
      for (let p = inicio; p && p <= ultimoCerrado && filas.length < 240; p = mesOffset(p, 1)) {
        filas.push(fila(p, false));
      }
      if (porPeriodo.has(hoy)) filas.push(fila(hoy, true));

      const etiqueta = p => p;
      const avisos = [];
      filas.forEach(f => {
        if (f.estado === 'falta') {
          avisos.push({ tipo: 'falta', periodo: f.periodo, detalle: 'Falta la liquidación de ' + etiqueta(f.periodo) + '.' });
        } else if (f.estado === 'duplicada') {
          avisos.push({ tipo: 'duplicada', periodo: f.periodo, detalle: 'Hay ' + f.ids.length + ' liquidaciones de ' + etiqueta(f.periodo) + ' (' + f.ids.join(', ') + ').' });
        } else if (f.estado === 'descuadre') {
          avisos.push({
            tipo: 'descuadre',
            periodo: f.periodo,
            detalle: 'En ' + etiqueta(f.periodo) + ' se registraron ' + f.registrado.toFixed(2) + ' € y ' + f.teamers
              + ' teamers × 1 € − ' + f.comision.toFixed(2) + ' € dan ' + f.esperado.toFixed(2) + ' € (diferencia ' + f.diferencia.toFixed(2) + ' €).'
          });
        } else if (f.estado === 'sin-datos') {
          avisos.push({ tipo: 'sin-datos', periodo: f.periodo, detalle: 'La liquidación de ' + etiqueta(f.periodo) + ' no indica teamers; no se puede cuadrar.' });
        }
      });
      sinPeriodo.forEach(d => avisos.push({
        tipo: 'sin-periodo',
        periodo: '',
        detalle: 'Hay una donación marcada como Teaming sin periodo válido (' + texto(d.id) + ').'
      }));

      const ultima = liquidaciones.slice().sort((a, b) => String(b.periodo).localeCompare(String(a.periodo)))[0] || null;
      return {
        hoy,
        meses,
        desde,
        altaFijada: !!desdeFijado,
        filas,
        avisos,
        resumen: {
          teamers: ultima ? ultima.teamers : 0,
          ultima: ultima ? ultima.periodo : '',
          esperadoMes: this._tmBruto(ultima ? ultima.teamers : 0),
          avisos: avisos.length
        }
      };
    },

    // ==================== PANEL Y FORMULARIO ====================

    /** Mes de alta fijado a mano (local a este navegador); vacío si no hay. */
    _tmDesdeFijado() {
      try {
        const v = texto(typeof localStorage !== 'undefined' ? localStorage.getItem('gn_teaming_desde') : '');
        return RE_PERIODO.test(v) ? v : '';
      } catch (e) {
        return '';
      }
    },

    /** Fija o quita el mes de alta y repinta la página de Donaciones. */
    _tmFijarDesde(valor) {
      const v = texto(valor);
      try {
        if (RE_PERIODO.test(v)) localStorage.setItem('gn_teaming_desde', v);
        else localStorage.removeItem('gn_teaming_desde');
      } catch (e) { /* sin almacenamiento: el cambio solo vale para esta vista */ }
      const el = typeof document !== 'undefined' ? document.getElementById('page-donaciones') : null;
      if (el && typeof this.renderDonaciones === 'function') this.renderDonaciones(el);
    },

    _tmMesLabel(mes) {
      return typeof this._apdMesLabel === 'function' ? this._apdMesLabel(mes) : mes;
    },

    _tmPanelHtml(opciones) {
      const puede = typeof this.puedeEditar === 'function' ? this.puedeEditar('donaciones') : true;
      const r = this._tmRevisar(this.donaciones || [], { desde: this._tmDesdeFijado(), ...(opciones || {}) });
      const visibles = r.filas.slice(-6);
      const badges = { ok: ['aprobada', 'Cuadra'], descuadre: ['descartada', 'Descuadre'], falta: ['pendiente', 'Falta'], duplicada: ['en_proceso', 'Duplicada'], 'sin-datos': ['en_proceso', 'Sin datos'] };
      const eur = v => (typeof this._euros === 'function' ? this._euros(v) : (Number(v) || 0).toFixed(2));
      const filas = visibles.map(f => {
        const [cls, txt] = badges[f.estado] || ['pendiente', f.estado];
        return `<tr>
          <td data-label="Mes">${this._esc(this._tmMesLabel(f.periodo))}</td>
          <td data-label="Teamers">${f.teamers || '—'}</td>
          <td data-label="Bruto">${f.teamers ? this._esc(eur(f.bruto)) + ' €' : '—'}</td>
          <td data-label="Comisión">${f.teamers ? this._esc(eur(f.comision)) + ' €' : '—'}</td>
          <td data-label="Esperado">${f.teamers ? this._esc(eur(f.esperado)) + ' €' : '—'}</td>
          <td data-label="Registrado">${f.registrado ? this._esc(eur(f.registrado)) + ' €' : '—'}</td>
          <td data-label="Estado"><span class="estado-badge ${cls}">${txt}</span></td>
          <td data-label="Acciones" class="table-actions">${puede && f.estado === 'falta'
            ? `<button type="button" class="btn btn-primary btn-sm" data-action="showTeamingForm" data-arg0="${this._esc(f.periodo)}">${Icons.plus} Registrar</button>`
            : ''}</td>
        </tr>`;
      }).join('');
      const avisosHtml = r.avisos.length
        ? `<div style="padding:0 18px 12px"><div class="alert-item warning">${Icons.alertTriangle} <span>${this._esc(r.avisos[0].detalle)}${r.avisos.length > 1 ? ' Hay ' + (r.avisos.length - 1) + ' aviso(s) más en la tabla.' : ''}</span></div></div>`
        : '';
      return `<div class="card" style="margin-bottom:16px">
        <div style="padding:14px 18px;border-bottom:1px solid var(--gray-200);display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap">
          <div>
            <h3 style="margin:0;font-size:15px">Teaming</h3>
            <p style="margin:2px 0 0;color:var(--gray-500);font-size:12px">Una liquidación al mes: teamers × 1 € − comisión. Avisa del mes que falta y de los descuadres.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <span class="estado-badge ${r.avisos.length ? 'pendiente' : 'aprobada'}">${r.avisos.length ? r.avisos.length + ' aviso(s)' : 'Al día'}</span>
            <span style="font-size:12px;color:var(--gray-500)">${r.resumen.teamers} teamers · ${this._esc(eur(r.resumen.esperadoMes))} €/mes esperados</span>
            <label for="tm-desde" style="font-size:12px;color:var(--gray-500)" title="Primer mes controlado. Vacío: desde la primera liquidación.">Alta</label>
            <input type="month" id="tm-desde" value="${this._esc(r.desde)}" data-change="_tmFijarDesde" data-cpass="value" style="padding:4px 6px;border:1px solid var(--gray-300);border-radius:8px;font-size:12px" aria-label="Mes de alta de Teaming">
            ${puede ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="showTeamingForm">${Icons.plus} Liquidación</button>` : ''}
          </div>
        </div>
        ${avisosHtml}
        <div class="card-body-flush"><table class="data-table"><thead><tr>
          <th scope="col">Mes</th><th scope="col">Teamers</th><th scope="col">Bruto</th><th scope="col">Comisión</th>
          <th scope="col">Esperado</th><th scope="col">Registrado</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Acciones</span></th>
        </tr></thead><tbody>${filas || `<tr><td colspan="8" class="table-empty">Todavía no hay liquidaciones de Teaming.</td></tr>`}</tbody></table></div>
      </div>`;
    },

    showTeamingForm(periodo) {
      const mes = RE_PERIODO.test(texto(periodo)) ? texto(periodo) : mesActual();
      this.showFormModal('Liquidación de Teaming · ' + this._tmMesLabel(mes), `
        <form data-submit="saveTeaming">
          <p class="apadrinamiento-nota">Se guarda como una sola donación. Neto = teamers × 1 € − comisión; si el abono real difiere, corrige el neto y quedará marcado como descuadre.</p>
          <div class="form-row">
            <div class="form-group"><label for="tm-periodo">Mes liquidado *</label><input type="month" id="tm-periodo" value="${this._esc(mes)}" required></div>
            <div class="form-group"><label for="tm-fecha">Fecha del abono *</label><input type="date" id="tm-fecha" value="${new Date().toISOString().slice(0, 10)}" required></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label for="tm-teamers">Teamers *</label><input type="number" id="tm-teamers" min="1" step="1" inputmode="numeric" required></div>
            <div class="form-group"><label for="tm-comision">Comisión (€)</label><input type="text" id="tm-comision" value="0" inputmode="decimal"></div>
          </div>
          <div class="form-group"><label for="tm-neto">Neto abonado (€) *</label><input type="text" id="tm-neto" inputmode="decimal" placeholder="Vacío: teamers × 1 € − comisión"></div>
          <div class="form-group"><label for="tm-notas">Notas</label><input type="text" id="tm-notas" placeholder="Opcional: referencia del abono"></div>
          <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="closeFormModal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar liquidación</button></div>
        </form>`);
    },

    async saveTeaming(e) {
      e.preventDefault();
      const finGuardar = this._guardando(e.target);
      if (!finGuardar) return;
      const periodo = texto(document.getElementById('tm-periodo').value);
      if (!RE_PERIODO.test(periodo)) { this.showSnackbar('Indica el mes liquidado', 'warning'); finGuardar(); return; }
      const teamers = parseInt(document.getElementById('tm-teamers').value, 10) || 0;
      if (!(teamers > 0)) { this.showSnackbar('Indica cuántos teamers hay', 'warning'); finGuardar(); return; }
      const comision = this._tmImporte(document.getElementById('tm-comision').value);
      const bruto = this._tmBruto(teamers);
      const netoTexto = texto(document.getElementById('tm-neto').value);
      const neto = netoTexto ? this._tmImporte(netoTexto) : this._tmRedondear(bruto - comision);
      if (!(neto >= 0)) { this.showSnackbar('El neto no puede ser negativo', 'warning'); finGuardar(); return; }
      if (this._tmLiquidaciones().some(l => l.periodo === periodo)) {
        this.showSnackbar('Ya hay una liquidación de ' + this._tmMesLabel(periodo) + '. Bórrala en la lista si quieres sustituirla.', 'warning');
        finGuardar();
        return;
      }
      const notas = texto(document.getElementById('tm-notas').value);
      const row = {
        id: 'don_tm_' + Date.now().toString(36),
        donante: 'Teaming',
        importe: neto.toFixed(2),
        fecha: texto(document.getElementById('tm-fecha').value) || new Date().toISOString().slice(0, 10),
        notas: 'Teaming ' + periodo + ' · ' + teamers + ' teamers · bruto ' + bruto.toFixed(2) + ' € · comisión ' + comision.toFixed(2) + ' €' + (notas ? ' · ' + notas : ''),
        origen: 'teaming',
        periodo,
        teamers: String(teamers),
        comision: comision.toFixed(2)
      };
      this.donaciones = this.donaciones || [];
      this.donaciones.push(row);
      this.saveLocal();
      this._apiCreateRow(() => API.createDonacion(row), { m: 'createDonacion', a: [row] });
      this._regLog('donacion', 'Liquidación de Teaming ' + periodo + ' (' + row.importe + ' €, ' + teamers + ' teamers)', 'donacion', row.id);
      finGuardar();
      this.closeFormModal();
      this.renderDonaciones(document.getElementById('page-donaciones'));
      const diferencia = this._tmRedondear(neto - this._tmEsperado(teamers, comision));
      if (Math.abs(diferencia) > TOLERANCIA) this.showSnackbar('Liquidación guardada, pero no cuadra con teamers × 1 € − comisión: diferencia ' + diferencia.toFixed(2) + ' €', 'warning');
      else this.showSnackbar('Liquidación guardada', 'success');
    }
  };
});
