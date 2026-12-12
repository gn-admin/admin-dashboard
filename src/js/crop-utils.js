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
  const MAX_FUENTE = 4096;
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

  /**
   * Carga una imagen con CORS para poder dibujarla en un canvas.
   * Cuando el navegador lo permite, usa `createImageBitmap` con
   * `imageOrientation: 'from-image'` para respetar el EXIF del móvil y reduce
   * la fuente a 4096 px antes de recortar. Si falla, vuelve a `Image`.
   */
  async function cargarImagen(src, timeoutMs) {
    if (!src) return null;
    const espera = Number(timeoutMs) || 15000;
    if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const temporizador = setTimeout(() => { if (ctrl) ctrl.abort(); }, espera);
      try {
        const respuesta = await fetch(src, ctrl ? { mode: 'cors', signal: ctrl.signal } : { mode: 'cors' });
        if (!respuesta || !respuesta.ok) throw new Error('fetch');
        const blob = await respuesta.blob();
        let bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
        const lado = Math.max(bitmap.width, bitmap.height);
        if (lado > MAX_FUENTE) {
          const escala = MAX_FUENTE / lado;
          const lienzo = document.createElement('canvas');
          lienzo.width = Math.max(1, Math.round(bitmap.width * escala));
          lienzo.height = Math.max(1, Math.round(bitmap.height * escala));
          const ctx = lienzo.getContext('2d');
          if (!ctx) throw new Error('canvas');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(bitmap, 0, 0, lienzo.width, lienzo.height);
          if (bitmap.close) bitmap.close();
          bitmap = await createImageBitmap(lienzo);
        }
        return {
          fuente: bitmap,
          naturalWidth: bitmap.width,
          naturalHeight: bitmap.height,
          width: bitmap.width,
          height: bitmap.height,
          cerrar: () => { try { if (bitmap && bitmap.close) bitmap.close(); } catch (e) {} }
        };
      } catch (e) {
        // Sin fetch/CORS o sin soporte de orientación: se usa Image.
      } finally {
        clearTimeout(temporizador);
      }
    }
    return new Promise(resolve => {
      let listo = false;
      const fin = valor => {
        if (listo) return;
        listo = true;
        clearTimeout(temporizador);
        resolve(valor);
      };
      const img = new Image();
      const temporizador = setTimeout(() => fin(null), espera);
      img.onload = () => fin(img);
      img.onerror = () => fin(null);
      img.crossOrigin = 'anonymous';
      img.src = src;
    });
  }

  /** ¿La imagen tiene algún píxel transparente? Se mira una muestra de 64 px. */
  function tieneAlfa(img) {
    const fuente = img && (img.fuente || img);
    if (!fuente || typeof document === 'undefined') return false;
    try {
      const W = Math.max(1, Math.min(64, Number(img.naturalWidth || img.width) || 0));
      const H = Math.max(1, Math.min(64, Number(img.naturalHeight || img.height) || 0));
      const lienzo = document.createElement('canvas');
      lienzo.width = W;
      lienzo.height = H;
      const ctx = lienzo.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(fuente, 0, 0, W, H);
      const datos = ctx.getImageData(0, 0, W, H).data;
      for (let i = 3; i < datos.length; i += 4) {
        if (datos[i] < 255) return true;
      }
    } catch (e) {
      return false;
    }
    return false;
  }

  /**
   * Dibuja el recorte en un canvas. Por defecto devuelve JPEG; con
   * `formato: 'auto'` usa PNG si la imagen tiene transparencia.
   * `base64: true` quita el prefijo `data:...;base64,`.
   */
  function recortarCanvas(img, rect, opts) {
    if (!img || !rect) return '';
    const o = opts || {};
    const maxLado = Number(o.maxLado) > 0 ? Number(o.maxLado) : MAX_LADO;
    const calidad = Number(o.calidad) > 0 ? Number(o.calidad) : 0.9;
    const png = o.formato === 'png' || (o.formato === 'auto' && tieneAlfa(img));
    const escala = Math.min(1, maxLado / Math.max(rect.width, rect.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.max(1, Math.round(rect.width * escala));
    lienzo.height = Math.max(1, Math.round(rect.height * escala));
    try {
      const ctx = lienzo.getContext('2d');
      if (!ctx) return '';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (!png) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      }
      ctx.drawImage(img.fuente || img, rect.left, rect.top, rect.width, rect.height, 0, 0, lienzo.width, lienzo.height);
      const data = lienzo.toDataURL(png ? 'image/png' : 'image/jpeg', calidad);
      if (!data) return '';
      if (!o.base64) return data;
      return data.indexOf(',') !== -1 ? data.slice(data.indexOf(',') + 1) : '';
    } catch (e) {
      return '';
    } finally {
      if (img && typeof img.cerrar === 'function') img.cerrar();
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
