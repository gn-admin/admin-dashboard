/**
 * PDF del contrato generado en el navegador, con el mismo HTML y el mismo
 * paginador que usa «Descargar PDF para firmar». El resultado es el adjunto
 * del email: así el PDF que recibe el adoptante y el que se descarga del panel
 * son el mismo documento, con la misma maqueta y el mismo reparto de folios.
 *
 * Google Apps Script solo puede maquetar con DocumentApp, que no reproduce la
 * hoja A4 del panel. Por eso cada hoja ya paginada se dibuja como imagen y se
 * monta en un PDF con pdf-lib (ya incluido para los carteles).
 */
const ContratoPdf = {

  // Ancho y alto de una hoja A4 en puntos (72 por pulgada).
  A4: [595.28, 841.89],

  /**
   * Genera el PDF del contrato. Devuelve `{ base64, nombre, paginas }` o
   * `null` si el navegador no puede pintarlo: en ese caso el envío sigue con
   * el modelo y el renderizador del servidor.
   */
  async generar(c, opts) {
    const o = opts || {};
    if (typeof document === 'undefined') return null;
    const P = (typeof PdfExport !== 'undefined') ? PdfExport : null;
    if (!P || typeof P._buildContracto !== 'function') return null;

    const nombre = String(o.nombre || 'Contrato-Adopcion.pdf');
    let frame = null;
    try {
      const logo = await P._logoUrl();
      const html = P._buildContracto(c, logo);
      frame = this._crearFrame(html);
      const doc = frame.contentDocument;
      if (!doc) return null;
      const paginas = await this._esperarPaginas(doc);
      if (!paginas.length) return null;
      // Imágenes que no se pudieron leer: el panel avisa antes de enviar.
      const faltan = await this._inlineImages(doc);
      const estilos = this._estilos(doc) + this._ajustesCaptura();
      const pngs = [];
      for (const hoja of paginas) {
        const png = await this._png(hoja, estilos);
        if (!png) return null;
        pngs.push(png);
      }
      const pdf = await this._pdf(pngs);
      if (!pdf) return null;
      return { base64: pdf, nombre, paginas: pngs.length, faltan };
    } catch (err) {
      console.warn('ContratoPdf: no se pudo generar el PDF', err);
      return null;
    } finally {
      if (frame && frame.parentNode) frame.parentNode.removeChild(frame);
    }
  },

  // El contrato se maqueta fuera de la vista: un iframe propio no hereda los
  // estilos del panel y su paginador puede repartir el texto en hojas A4.
  _crearFrame(html) {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.setAttribute('tabindex', '-1');
    frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;height:1400px;border:0;visibility:hidden';
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    doc.open();
    doc.write(html);
    doc.close();
    return frame;
  },

  // Espera al paginador (script externo: la CSP bloquea los scripts en línea).
  async _esperarPaginas(doc, timeoutMs = 6000) {
    const inicio = Date.now();
    for (;;) {
      const hojas = Array.from(doc.querySelectorAll('.sheet-page'));
      if (hojas.length) return hojas;
      if (Date.now() - inicio >= timeoutMs) return [];
      await new Promise(r => setTimeout(r, 60));
    }
  },

  /**
   * Pasa las imágenes a `data:` para que la hoja se pueda dibujar sin «teñir»
   * el lienzo (una imagen externa haría fallar la captura). Las que no se
   * pueden leer se quitan del PDF en `_png`.
   */
  async _inlineImages(doc) {
    const imgs = Array.from(doc.images || []);
    const hechas = new Map();
    const faltan = [];
    await Promise.all(imgs.map(async (img) => {
      const src = img.getAttribute('src') || '';
      if (!src || /^data:/i.test(src)) return;
      if (hechas.has(src)) { img.src = hechas.get(src); return; }
      try {
        const data = await this._leerImagen(src);
        hechas.set(src, data);
        img.src = data;
      } catch (err) {
        // Sin CORS o sin red: la imagen se omite y se informa al panel.
        faltan.push(src);
      }
    }));
    return faltan;
  },

  async _leerImagen(src) {
    // drive.google.com/thumbnail no manda CORS: se pide primero por lh3, que
    // sí lo manda (la misma ruta que usa el cartel).
    const alt = this._corsSrc(src);
    if (alt && alt !== src) {
      try { return await this._imagenADataUrl(alt); } catch (err) { /* se prueba el original */ }
    }
    return await this._imagenADataUrl(src);
  },

  /**
   * Imagen a `data:` sin `fetch`: la CSP del panel no deja conectarse a Drive
   * (`connect-src`), pero sí cargar imágenes (`img-src`). Con `crossOrigin` y
   * un servidor que manda CORS el lienzo queda limpio y se puede exportar.
   */
  _imagenADataUrl(src, timeoutMs = 10000) {
    return new Promise((ok, ko) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const fin = setTimeout(() => ko(new Error('La imagen no cargó a tiempo')), timeoutMs);
      img.onload = () => {
        clearTimeout(fin);
        try {
          const lienzo = document.createElement('canvas');
          lienzo.width = img.naturalWidth || img.width;
          lienzo.height = img.naturalHeight || img.height;
          const ctx = lienzo.getContext('2d');
          if (!ctx) throw new Error('Sin lienzo 2D');
          ctx.drawImage(img, 0, 0);
          ok(lienzo.toDataURL('image/png'));
        } catch (err) {
          ko(err);
        }
      };
      img.onerror = () => { clearTimeout(fin); ko(new Error('No se pudo cargar la imagen')); };
      img.src = src;
    });
  },

  _corsSrc(src) {
    const m = String(src || '').match(/drive\.google\.com\/thumbnail\?(?:[^#]*&)?id=([A-Za-z0-9_-]+)/);
    if (!m) return '';
    const tam = (String(src).match(/[?&]sz=([^&]+)/) || [])[1] || 'w800';
    return 'https://lh3.googleusercontent.com/d/' + m[1] + '=' + tam;
  },

  _estilos(doc) {
    return Array.from(doc.querySelectorAll('style'))
      .map(s => s.textContent || '')
      .join('\n');
  },

  // La captura no lleva el fondo gris ni la sombra de la vista previa.
  _ajustesCaptura() {
    return '\nhtml,body,body.paginado{margin:0!important;padding:0!important;background:#fff!important;overflow:visible!important}'
      + '.sheet-wrap{width:auto!important;height:auto!important;margin:0!important}'
      + '.sheet-page{margin:0!important;transform:none!important;box-shadow:none!important}';
  },

  // Dibuja una hoja A4 ya paginada como imagen PNG al doble de resolución.
  async _png(hoja, estilos) {
    const ancho = hoja.offsetWidth || 794;
    const alto = hoja.offsetHeight || 1123;
    const clon = hoja.cloneNode(true);
    clon.style.transform = '';
    clon.style.transformOrigin = '';
    clon.style.marginLeft = '';
    clon.querySelectorAll('script').forEach(n => n.remove());
    // Sin `data:` la imagen teñiría el lienzo y no habría PDF.
    clon.querySelectorAll('img').forEach(n => {
      if (!/^data:/i.test(n.getAttribute('src') || '')) n.remove();
    });
    const cuerpo = new XMLSerializer().serializeToString(clon);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + ancho + '" height="' + alto + '" viewBox="0 0 ' + ancho + ' ' + alto + '">'
      + '<foreignObject width="100%" height="100%">'
      + '<html xmlns="http://www.w3.org/1999/xhtml"><head><style>' + estilos + '</style></head>'
      + '<body class="paginado">' + cuerpo + '</body></html>'
      + '</foreignObject></svg>';
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    try {
      await img.decode();
    } catch (err) {
      return null;
    }
    const escala = 2;
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(ancho * escala);
    lienzo.height = Math.round(alto * escala);
    const ctx = lienzo.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    try {
      return lienzo.toDataURL('image/png');
    } catch (err) {
      return null;
    }
  },

  async _pdfLib() {
    if (window.PDFLib) return window.PDFLib;
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'js/vendor/pdf-lib.min.js';
      s.onload = resolve;
      s.onerror = () => reject(new Error('No se pudo cargar pdf-lib'));
      document.head.appendChild(s);
    });
    return window.PDFLib;
  },

  // Una página A4 por hoja: el PDF se lee igual que la vista previa.
  async _pdf(pngs) {
    let lib;
    try { lib = await this._pdfLib(); } catch (err) { return null; }
    const doc = await lib.PDFDocument.create();
    for (const png of pngs) {
      const imagen = await doc.embedPng(png);
      const pagina = doc.addPage(this.A4);
      pagina.drawImage(imagen, { x: 0, y: 0, width: this.A4[0], height: this.A4[1] });
    }
    const bytes = await doc.save();
    return this._base64(bytes);
  },

  _base64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  },
};

if (typeof module !== 'undefined' && module.exports) module.exports = ContratoPdf;
