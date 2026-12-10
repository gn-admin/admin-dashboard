/**
 * Recorte de imágenes para el cartel y para la portada web.
 * ---------------------------------------------------------------------------
 * Una sola ventana de recorte y un solo cargador con CORS. Así el cartel y la
 * portada cuadrada no pueden calcular medidas distintas con el mismo zoom.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CropUtils = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MIN_LADO = 32;
  const MAX_LADO = 1200;
  const ZOOM_MIN = 100;
  const ZOOM_MAX = 300;

  /** Proporción válida del marco. Si no es válida, se usa la proporción original de la imagen. */
  function normalizarRatio(frameRatio) {
    const n = Number(frameRatio);
    if (isFinite(n) && n > 0) return Math.max(0.2, Math.min(5, n));
    return null;
  }

  /**
   * Ventana de recorte alrededor del punto elegido.
   * `frameRatio` es ancho / alto (1 = cuadrado).
   */
  function rectRecorte(W, H, frameRatio, xPct, yPct, zoom) {
    const ancho = Number(W);
    const alto = Number(H);
    if (!(ancho > 0) || !(alto > 0)) return null;
    const relacion = normalizarRatio(frameRatio) || (ancho / alto);
    let cw = ancho;
    let ch = alto;
    if (ancho / alto > relacion) cw = alto * relacion;
    else ch = ancho / relacion;
    // Más zoom = ventana más pequeña, con la misma proporción.
    const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Number(zoom) || ZOOM_MIN));
    const factor = z / 100;
    cw = Math.min(ancho, Math.max(MIN_LADO, cw / factor));
    ch = Math.min(alto, Math.max(MIN_LADO, ch / factor));
    const x = (Math.max(0, Math.min(100, Number(xPct) || 0)) / 100) * ancho;
    const y = (Math.max(0, Math.min(100, Number(yPct) || 0)) / 100) * alto;
    return {
      left: Math.max(0, Math.min(ancho - cw, x - cw / 2)),
      top: Math.max(0, Math.min(alto - ch, y - ch / 2)),
      width: cw,
      height: ch
    };
  }

  function rectRecorteCuadrado(W, H, xPct, yPct, zoom) {
    return rectRecorte(W, H, 1, xPct, yPct, zoom);
  }

  /** Carga una imagen con CORS para poder dibujarla en un canvas. */
  function cargarImagen(src, timeoutMs) {
    if (!src) return Promise.resolve(null);
    return new Promise(resolve => {
      let listo = false;
      const fin = valor => {
        if (listo) return;
        listo = true;
        clearTimeout(temporizador);
        resolve(valor);
      };
      const img = new Image();
      const temporizador = setTimeout(() => fin(null), Number(timeoutMs) || 15000);
      img.onload = () => fin(img);
      img.onerror = () => fin(null);
      img.crossOrigin = 'anonymous';
      img.src = src;
    });
  }

  /**
   * Dibuja el recorte en un canvas y devuelve un JPEG.
   * `base64: true` quita el prefijo `data:image/jpeg;base64,`.
   */
  function recortarCanvas(img, rect, opts) {
    if (!img || !rect) return '';
    const o = opts || {};
    const maxLado = Number(o.maxLado) > 0 ? Number(o.maxLado) : MAX_LADO;
    const calidad = Number(o.calidad) > 0 ? Number(o.calidad) : 0.9;
    const escala = Math.min(1, maxLado / Math.max(rect.width, rect.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.max(1, Math.round(rect.width * escala));
    lienzo.height = Math.max(1, Math.round(rect.height * escala));
    try {
      const ctx = lienzo.getContext('2d');
      if (!ctx) return '';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      ctx.drawImage(img, rect.left, rect.top, rect.width, rect.height, 0, 0, lienzo.width, lienzo.height);
      const data = lienzo.toDataURL('image/jpeg', calidad);
      if (!data) return '';
      if (!o.base64) return data;
      return data.indexOf(',') !== -1 ? data.slice(data.indexOf(',') + 1) : '';
    } catch (e) {
      return '';
    } finally {
      lienzo.width = 0;
      lienzo.height = 0;
    }
  }

  return {
    rectRecorte: rectRecorte,
    rectRecorteCuadrado: rectRecorteCuadrado,
    cargarImagen: cargarImagen,
    recortarCanvas: recortarCanvas
  };
});
