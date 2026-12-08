/**
 * Configuración del cartel de adopción del Ayuntamiento de Irun.
 *
 * Aquí viven los textos fijos, los teléfonos, los nombres de los elementos de
 * la plantilla y la geometría de la rejilla. Los **identificadores** (plantilla
 * y carpeta de PDFs) no se escriben aquí: llegan de `Config.gs`, que se genera
 * desde `.env` (`APPS_SCRIPT_CARTEL_PLANTILLA_ID` y `APPS_SCRIPT_CARTEL_CARPETA_ID`).
 *
 * Este archivo NO se genera: se puede editar sin que `npm run build` lo pise.
 */
var CARTEL_CONFIG = {
  // Encuadre de la foto dentro de su marco.
  //  · 'recorte': llena el marco y recorta lo que sobra, centrado y sin deformar.
  //  · 'completo': la foto cabe entera y deja bandas del color del fondo.
  // La API de Slides no permite desplazar el recorte (cropProperties es de solo
  // lectura), así que el recorte siempre va centrado: el sujeto debe estar en
  // el centro de la foto. Con 'completo' no se corta nada pero la foto sale
  // más pequeña.
  encuadre: {
    modo: 'recorte'
  },

  // Textos que se inyectan en los marcadores. Si la plantilla no tiene el
  // marcador, el texto de la propia diapositiva se queda como está.
  textos: {
    subtitulo: 'Su historia no termina aquí.\nPuede empezar contigo: pregunta por',
    // La franja de contacto de la plantilla ya lleva los teléfonos dibujados;
    // este texto solo se usa si la plantilla incluye el marcador {{CONTACTO}}.
    contacto: 'Contacto: 600 04 25 94 - 625 14 05 88'
  },

  // Marcadores de texto de la plantilla.
  marcadores: {
    nombre: '{{NOMBRE}}',
    subtitulo: '{{SUBTITULO}}',
    contacto: '{{CONTACTO}}',
    foto: 'FOTO'
  },

  // Casillas de datos, en orden de lectura. `titulo` es el texto alternativo
  // del grupo que forma cada casilla (icono + rótulo + valor + borde).
  celdas: [
    { clave: 'referencia', marcador: '{{REFERENCIA}}', titulo: 'CELDA_REFERENCIA', rotulo: 'Referencia' },
    { clave: 'sexo',       marcador: '{{SEXO}}',       titulo: 'CELDA_SEXO',       rotulo: 'Sexo' },
    { clave: 'tipo',       marcador: '{{TIPO}}',       titulo: 'CELDA_TIPO',       rotulo: 'Tipo' },
    { clave: 'raza',       marcador: '{{RAZA}}',       titulo: 'CELDA_RAZA',       rotulo: 'Raza' }
  ],

  // Rejilla de la tabla de datos (en puntos PostScript, A4 = 595,32 x 841,92).
  rejilla: {
    x: 104.2,
    y: 221.6,
    ancho: 193.3,
    alto: 40.75,
    columnas: 2,
    huecoX: 0,
    huecoY: 0,
    // Desvío admitido (pt) entre la rejilla real y la configurada. Por encima,
    // `diagnosticoCartel()` avisa antes de que se recoloquen las casillas.
    tolerancia: 3
  },

  // Ajuste del nombre: baja de cuerpo hasta que quepa en el ancho disponible.
  tipografia: {
    nombreTamanos: [36, 30, 24, 20],
    nombreAncho: 300,        // pt útiles junto al título
    factorAncho: 0.52        // ancho medio de un carácter de Calibri Bold (em)
  },

  // Iconos del tipo: imágenes con estos nombres en el texto alternativo.
  iconos: {
    prefijo: 'ICONO_',
    perro: 'PERRO',
    gato: 'GATO',
    otro: 'OTRO'
  },

  // Nombre del archivo y comportamiento en Drive.
  archivo: {
    sinReferencia: 'SIN-REF',
    maxLargo: 120
  },
  compartir: true,           // PDF visible para cualquiera con el enlace
  esperaLockMs: 30000
};

/** ID guardado en las propiedades del script, o '' si no hay o no se puede leer. */
function cartelPropiedad_(clave) {
  if (typeof PropertiesService === 'undefined') return '';
  try {
    return String(PropertiesService.getScriptProperties().getProperty(clave) || '').trim();
  } catch (e) {
    return '';
  }
}

/**
 * Configuración resuelta. Los IDs se leen en cada llamada (no al cargar el
 * archivo) porque `Config.gs` puede evaluarse después que este.
 */
function cartelConfig() {
  var cfg = (typeof CONFIG !== 'undefined' && CONFIG) ? CONFIG : {};
  var base = (typeof CARTEL_CONFIG !== 'undefined' && CARTEL_CONFIG) ? CARTEL_CONFIG : {};
  var out = {};
  for (var k in base) {
    if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
  }
  // Los IDs salen de Config.gs o, si esa clave no está, de las propiedades
  // del script (`crearPlantillaCartel`, `fijarPlantillaCartel`,
  // `fijarCarpetaCartel`).
  out.plantillaId = String(cfg.CARTEL_PLANTILLA_ID || '').trim() || cartelPropiedad_('CARTEL_PLANTILLA_ID');
  out.carpetaId = String(cfg.CARTEL_CARPETA_ID || '').trim() || cartelPropiedad_('CARTEL_CARPETA_ID');
  out.origenId = String(cfg.CARTEL_ORIGEN_ID || '').trim();
  out.compartir = base.compartir !== false;
  return out;
}

/** Definición de una casilla por su clave (`referencia`, `sexo`, ...). */
function cartelDefCelda(clave) {
  var cfg = cartelConfig();
  var celdas = cfg.celdas || [];
  for (var i = 0; i < celdas.length; i++) {
    if (celdas[i].clave === clave) return celdas[i];
  }
  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CARTEL_CONFIG: CARTEL_CONFIG, cartelConfig: cartelConfig, cartelDefCelda: cartelDefCelda };
}
