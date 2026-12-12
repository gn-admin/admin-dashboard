/** Firma online del contrato de adopción (web pública). */
(function () {
  'use strict';

  const API_URL = (typeof CONFIG !== 'undefined' && CONFIG.apiUrl) ? CONFIG.apiUrl : '';
  const token = new URLSearchParams(window.location.search).get('token') || '';

  const $ = (id) => document.getElementById(id);
  const el = {
    verificar: $('paso-verificar'),
    firmar: $('paso-firmar'),
    hecho: $('paso-hecho'),
    form: $('form-verificar'),
    dni: $('dni'),
    email: $('email'),
    otp: $('otp'),
    errVerificar: $('error-verificar'),
    errFirmar: $('error-firmar'),
    btnVerificar: $('btn-verificar'),
    btnFirmar: $('btn-firmar'),
    btnLimpiar: $('btn-limpiar'),
    btnRecargar: $('btn-recargar'),
    preview: $('firma-preview'),
    canvas: $('firma-canvas'),
    pad: $('firma-pad')
  };

  let contrato = null;
  let modeloActual = null;
  let firmando = false;

  function show(seccion) {
    [el.verificar, el.firmar, el.hecho].forEach((s) => { if (s) s.hidden = true; });
    if (seccion) seccion.hidden = false;
  }

  function error(nodo, mensaje) {
    if (!nodo) return;
    nodo.textContent = mensaje || '';
    nodo.hidden = !mensaje;
  }

  async function post(endpoint, payload) {
    if (!API_URL) throw new Error('Falta la configuración del servicio.');
    const sep = API_URL.indexOf('?') === -1 ? '?' : '&';
    const url = API_URL + sep + 'endpoint=' + encodeURIComponent(endpoint);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload || {})
    });
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!data || data.status === 'error' || data.error) {
      throw new Error((data && (data.error || data.detail)) || 'No se pudo completar la operación.');
    }
    return data;
  }

  async function renderPreview() {
    if (!contrato || !el.preview) return;
    modeloActual = await PdfExport.modeloContrato(contrato);
    // El paginador solo tiene sentido cuando el documento se imprime; dentro
    // del iframe con sandbox no puede ejecutarse y no hace falta.
    el.preview.srcdoc = PdfExport._htmlContrato(modeloActual)
      .replace(/<script[^>]*contrato-paginar[^>]*><\/script>/g, '');
  }

  el.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error(el.errVerificar, '');
    if (!token) {
      error(el.errVerificar, 'Este enlace no contiene un token válido. Pide un enlace nuevo.');
      return;
    }
    el.btnVerificar.disabled = true;
    el.btnVerificar.textContent = 'Verificando…';
    try {
      const r = await post('contrato-firma-verificar', {
        token: token,
        dni: el.dni.value,
        email: el.email.value,
        otp: el.otp.value
      });
      contrato = r.data || {};
      show(el.firmar);
      await renderPreview();
    } catch (err) {
      error(el.errVerificar, err.message || 'No se pudo verificar.');
    } finally {
      el.btnVerificar.disabled = false;
      el.btnVerificar.textContent = 'Verificar';
    }
  });

  // Firma en canvas (ratón, dedo o puntero).
  const ctx = el.canvas.getContext('2d');
  let dibujando = false;

  function pos(e) {
    const r = el.canvas.getBoundingClientRect();
    const x = (el.canvas.width / (r.width || 1));
    const y = (el.canvas.height / (r.height || 1));
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: (clientX - r.left) * x, y: (clientY - r.top) * y };
  }

  function empezar(e) {
    e.preventDefault();
    dibujando = true;
    if (el.pad) el.pad.classList.remove('is-empty');
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  }

  function mover(e) {
    if (!dibujando) return;
    e.preventDefault();
    const p = pos(e);
    ctx.lineTo(p.x, p.y);
    ctx.strokeStyle = '#191919';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  function parar() {
    dibujando = false;
    ctx.beginPath();
  }

  el.canvas.addEventListener('mousedown', empezar);
  el.canvas.addEventListener('mousemove', mover);
  el.canvas.addEventListener('mouseup', parar);
  el.canvas.addEventListener('mouseleave', parar);
  el.canvas.addEventListener('touchstart', empezar, { passive: false });
  el.canvas.addEventListener('touchmove', mover, { passive: false });
  el.canvas.addEventListener('touchend', parar);

  function firmaValor() {
    try {
      const px = ctx.getImageData(0, 0, el.canvas.width, el.canvas.height).data;
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 0) return el.canvas.toDataURL('image/png');
    } catch (e) { /* canvas no disponible */ }
    return '';
  }

  el.btnLimpiar.addEventListener('click', () => {
    ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);
    if (el.pad) el.pad.classList.add('is-empty');
    error(el.errFirmar, '');
  });

  el.btnRecargar.addEventListener('click', () => {
    renderPreview().catch((err) => error(el.errFirmar, err.message || 'No se pudo actualizar la vista.'));
  });

  el.btnFirmar.addEventListener('click', async () => {
    if (firmando || !contrato) return;
    error(el.errFirmar, '');
    const firma = firmaValor();
    if (!firma) {
      error(el.errFirmar, 'Falta la firma: dibújala en el recuadro.');
      return;
    }
    firmando = true;
    el.btnFirmar.disabled = true;
    el.btnFirmar.textContent = 'Guardando…';
    try {
      contrato.f1_firma = firma;
      const modelo = await PdfExport.modeloContrato(contrato);
      const html = PdfExport._htmlContrato(modelo);
      await post('contrato-firma-guardar', {
        token: token,
        firma: firma,
        contrato_modelo: modelo,
        contrato_html: html
      });
      show(el.hecho);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      error(el.errFirmar, err.message || 'No se pudo guardar el contrato firmado.');
    } finally {
      firmando = false;
      el.btnFirmar.disabled = false;
      el.btnFirmar.textContent = 'Firmar y enviar contrato';
    }
  });

  if (!token) {
    show(el.verificar);
    error(el.errVerificar, 'Este enlace no contiene un token válido. Pide un enlace nuevo.');
    el.btnVerificar.disabled = true;
  }
})();
