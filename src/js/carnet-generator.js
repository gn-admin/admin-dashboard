const CarnetGenerator = {
  _qrReady: null,
  _logoPromise: null,
  _cache: {},

  generateCarnetId(area) {
    const prefix = (area || 'SOC').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'SOC';
    const year = new Date().getFullYear();
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let random = '';
    for (let i = 0; i < 8; i++) random += chars[Math.floor(Math.random() * chars.length)];
    return `GN-${prefix}-${year}-${random}`;
  },

  // Perfil del carnet. Los carnets antiguos de socio guardaban `tipo`; los
  // nuevos pasan el perfil de forma explicita para no depender de ese campo.
  perfilDe(persona, options) {
    const opt = String((options && options.perfil) || '').trim().toLowerCase();
    if (opt === 'voluntario' || opt === 'voluntariado') return 'voluntario';
    if (opt === 'socio') return 'socio';
    const tipo = String((persona && (persona.perfil || persona.tipo)) || '').toLowerCase();
    if (tipo.indexOf('volunt') !== -1) return 'voluntario';
    if (tipo.indexOf('ambos') !== -1) return 'ambos';
    return 'socio';
  },

  _perfilInfo(perfil) {
    const mapa = {
      socio: { etiqueta: 'SOCIO', color: '#1FC95B', suave: '#e8faf0', nombre: 'socio' },
      voluntario: { etiqueta: 'VOLUNTARIADO', color: '#1FC95B', suave: '#e8faf0', nombre: 'voluntario' },
      ambos: { etiqueta: 'SOCIO + VOLUNTARIADO', color: '#7c3aed', suave: '#f1ebff', nombre: 'socio y voluntario' }
    };
    return mapa[perfil] || mapa.socio;
  },

  estaActivo(persona, options) {
    if (options && options.activo !== undefined) return !!options.activo;
    if (persona && persona.activo !== undefined && persona.activo !== '') return !!persona.activo;
    return String((persona && persona.estado) || '').toUpperCase() === 'ACTIVO';
  },

  textoQR(persona) {
    return String((persona && (persona.carnet_id || persona.id)) || '').trim();
  },

  nombreArchivo(persona, perfil) {
    const base = String((persona && persona.nombre) || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase();
    return `carnet-${perfil || 'socio'}-${base || 'persona'}.png`;
  },

  async _ensureQRCode() {
    if (typeof QRCode !== 'undefined') return true;
    if (this._qrReady) return this._qrReady;
    this._qrReady = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js';
      s.async = true;
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
    return this._qrReady;
  },

  async _cargarLogo() {
    if (this._logoPromise) return this._logoPromise;
    if (typeof Image === 'undefined') return null;
    this._logoPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = 'assets/icons/logo-nebak.jpg';
    });
    return this._logoPromise;
  },

  async generateCarnet(persona, options = {}) {
    await this._ensureQRCode();
    const logo = await this._cargarLogo();
    const perfil = this.perfilDe(persona, options);
    const info = this._perfilInfo(perfil);
    const activo = this.estaActivo(persona, options);
    const width = options.width || 640;
    const height = options.height || 400;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Fondo blanco con borde redondeado
    ctx.fillStyle = '#ffffff';
    this._roundRect(ctx, 0, 0, width, height, 16);
    ctx.fill();

    // Banda superior segun perfil: Socio (verde), Voluntariado (verde de la agrupación), Ambos (morado)
    ctx.fillStyle = info.color;
    ctx.fillRect(0, 0, width, 70);

    // Logo de la agrupación a la izquierda del título
    let textoX = 20;
    if (logo) {
      const logoSize = 40;
      const logoX = 16;
      const logoY = 15;
      ctx.save();
      this._roundRect(ctx, logoX, logoY, logoSize, logoSize, 8);
      ctx.clip();
      ctx.drawImage(logo, logoX, logoY, logoSize, logoSize);
      ctx.restore();
      textoX = logoX + logoSize + 10;
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px Inter, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('GRUPO NEBAK', textoX, 30);
    ctx.font = '12px Inter, Arial, sans-serif';
    ctx.fillText('Protectora de Animales', textoX, 50);

    // Badge activo/inactivo
    const badge = activo ? 'ACTIVO' : 'INACTIVO';
    const badgeColor = activo ? '#0A431E' : '#DC2626';
    ctx.fillStyle = badgeColor;
    ctx.font = 'bold 11px Inter, Arial, sans-serif';
    const badgeW = ctx.measureText(badge).width + 16;
    this._roundRect(ctx, width - badgeW - 16, 20, badgeW, 28, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(badge, width - badgeW / 2 - 16, 39);

    // Sello de perfil a la izquierda del de activo
    ctx.font = 'bold 11px Inter, Arial, sans-serif';
    const pw = ctx.measureText(info.etiqueta).width + 16;
    const px = width - badgeW - 16 - 8 - pw;
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    this._roundRect(ctx, px, 20, pw, 28, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(info.etiqueta, px + pw / 2, 39);

    // Foto o avatar (circular)
    const fotoSize = 100;
    const fotoX = 30;
    const fotoY = 95;
    ctx.save();
    ctx.beginPath();
    ctx.arc(fotoX + fotoSize / 2, fotoY + fotoSize / 2, fotoSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (persona && persona.foto) {
      const img = new Image();
      await new Promise((resolve) => { img.onload = resolve; img.onerror = resolve; img.src = persona.foto; });
      ctx.drawImage(img, fotoX, fotoY, fotoSize, fotoSize);
    } else {
      ctx.fillStyle = info.suave;
      ctx.fillRect(fotoX, fotoY, fotoSize, fotoSize);
      ctx.fillStyle = info.color;
      ctx.font = '36px Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(persona && persona.nombre ? persona.nombre.charAt(0) : '?', fotoX + fotoSize / 2, fotoY + fotoSize / 2 + 13);
    }
    ctx.restore();

    // Borde circular de la foto
    ctx.strokeStyle = info.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(fotoX + fotoSize / 2, fotoY + fotoSize / 2, fotoSize / 2, 0, Math.PI * 2);
    ctx.stroke();

    // Datos de la persona
    const infoX = 155;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#191919';
    ctx.font = 'bold 20px Inter, Arial, sans-serif';
    ctx.fillText((persona && persona.nombre) || 'Sin nombre', infoX, 115);

    const esVoluntario = perfil === 'voluntario' || perfil === 'ambos';
    const linea = (etiqueta, valor, y) => {
      const texto = valor ? `${etiqueta}: ${valor}` : `${etiqueta}: -`;
      ctx.fillText(this._recortarTexto(ctx, texto, width - infoX - 175), infoX, y);
    };
    ctx.font = '13px Inter, Arial, sans-serif';
    ctx.fillStyle = '#666666';
    if (esVoluntario) {
      linea('Seccion', (persona && persona.seccion_asignada) || '', 140);
      linea('Area', (persona && persona.area_actividad) || '', 160);
      linea('Email', (persona && persona.email) || '', 180);
      linea('Telefono', (persona && persona.telefono) || '', 200);
    } else {
      linea('Alta', (persona && persona.fecha_alta) || '', 140);
      linea('Area', (persona && persona.area) || '', 160);
      linea('Email', (persona && persona.email) || '', 180);
      linea('Telefono', (persona && persona.telefono) || '', 200);
    }

    // QR Code
    const qrSize = 120;
    const qrX = width - qrSize - 30;
    const qrY = 100;
    const qrTexto = this.textoQR(persona);
    if (typeof QRCode !== 'undefined' && qrTexto) {
      const qrDiv = document.createElement('div');
      qrDiv.style.display = 'none';
      document.body.appendChild(qrDiv);
      new QRCode(qrDiv, {
        text: qrTexto,
        width: qrSize,
        height: qrSize,
        colorDark: '#191919',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.M
      });
      const qrCanvas = qrDiv.querySelector('canvas');
      if (qrCanvas) {
        ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
      } else {
        const qrImg = qrDiv.querySelector('img');
        if (qrImg) {
          ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
        }
      }
      document.body.removeChild(qrDiv);
    }

    // ID debajo del QR
    ctx.fillStyle = '#191919';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(this._recortarTexto(ctx, qrTexto, qrSize + 40), qrX + qrSize / 2, qrY + qrSize + 16);

    // Barra inferior
    ctx.fillStyle = '#191919';
    ctx.fillRect(0, height - 45, width, 45);
    ctx.fillStyle = perfil === 'voluntario' ? '#bfdbfe' : '#aff3c7';
    ctx.font = '11px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    const hoy = (typeof Dashboard !== 'undefined' && Dashboard._fechaCorta)
      ? Dashboard._fechaCorta(new Date(), false)
      : new Date().toISOString().slice(0, 10).replace(/-/g, '/');
    ctx.fillText(`Carnet de ${info.nombre}  |  ID: ${qrTexto || '-'}  |  ${hoy}`, width / 2, height - 20);

    return canvas;
  },

  _recortarTexto(ctx, texto, maxAncho) {
    let t = String(texto || '');
    if (ctx.measureText(t).width <= maxAncho) return t;
    while (t.length > 1 && ctx.measureText(t + '...').width > maxAncho) t = t.slice(0, -1);
    return t + '...';
  },

  async carnetDataUrl(persona, options = {}) {
    const canvas = await this.generateCarnet(persona, options);
    return canvas.toDataURL('image/png');
  },

  async downloadCarnet(persona, options = {}) {
    const perfil = this.perfilDe(persona, options);
    const canvas = await this.generateCarnet(persona, options);
    const link = document.createElement('a');
    link.download = this.nombreArchivo(persona, perfil);
    link.href = canvas.toDataURL('image/png');
    link.click();
  },

  async showCarnetModal(persona, options = {}) {
    const perfil = this.perfilDe(persona, options);
    const info = this._perfilInfo(perfil);
    const canvas = await this.generateCarnet(persona, { width: 640, height: 400, ...options });
    const dataUrl = canvas.toDataURL('image/png');
    this._cache[perfil + ':' + String(persona && persona.id)] = { persona, options: { ...options, perfil } };
    const esc = (v) => String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const nombreSeguro = esc((persona && persona.nombre) || '');
    const etiqueta = perfil === 'voluntario' ? 'voluntario/a' : (perfil === 'ambos' ? 'socio/a y voluntario/a' : 'socio/a');
    const idSeguro = esc(String((persona && persona.id) || '').replace(/"/g, '&quot;'));
    const modal = document.createElement('div');
    modal.id = 'carnet-modal';
    modal.className = 'modal-overlay carnet-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Carnet de ' + etiqueta);
    modal.innerHTML = `
      <div class="modal-box carnet-modal-box">
        <div class="modal-header">
          <h3>Carnet de ${etiqueta} de ${nombreSeguro}</h3>
          <button type="button" class="btn-icon modal-close" title="Cerrar" aria-label="Cerrar carnet" data-action="closeCarnetModal" data-pass="el">${typeof Icons !== 'undefined' && Icons.x ? Icons.x : '&times;'}</button>
        </div>
        <div class="modal-body carnet-modal-body">
          <img class="carnet-preview" src="${dataUrl}" alt="Carnet de ${nombreSeguro}" />
          <p class="carnet-aviso">El QR solo contiene el identificador del carnet. No incluye datos personales.</p>
        </div>
        <div class="modal-footer carnet-actions">
          <button type="button" class="btn btn-primary" data-action="downloadCarnetById" data-arg0="${idSeguro}" data-arg1="${esc(perfil)}">${typeof Icons !== 'undefined' && Icons.download ? Icons.download : ''} Descargar PNG</button>
          <button type="button" class="btn btn-outline-green" data-action="closeCarnetModal" data-pass="el">Cerrar</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => { if (e.target === modal) this.closeCarnetModal(); });
    if (typeof Dashboard !== 'undefined') {
      if (Dashboard._modalCaptureFocus) Dashboard._modalCaptureFocus('carnet-modal');
      if (Dashboard._modalScrollLock) Dashboard._modalScrollLock(true);
      if (Dashboard._modalPush) Dashboard._modalPush('carnet-modal');
      if (Dashboard._focusModal) Dashboard._focusModal(modal);
    }
    return modal;
  },

  closeCarnetModal() {
    const modal = document.getElementById('carnet-modal');
    if (modal) modal.remove();
    if (typeof Dashboard !== 'undefined') {
      if (Dashboard._modalScrollLock) Dashboard._modalScrollLock(false);
      if (Dashboard._modalRemove) Dashboard._modalRemove('carnet-modal');
      if (Dashboard._modalRestoreFocus) Dashboard._modalRestoreFocus('carnet-modal');
    }
  },

  downloadCarnetById(id, perfil) {
    const clave = String(perfil || 'socio') + ':' + String(id);
    const entrada = this._cache[clave] || this._cache['socio:' + String(id)] || this._cache['voluntario:' + String(id)];
    if (!entrada) return;
    return this.downloadCarnet(entrada.persona, entrada.options);
  },

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
};

if (typeof module !== 'undefined' && module.exports) module.exports = CarnetGenerator;
