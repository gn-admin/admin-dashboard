/**
 * Lógica compartida de roles de lectura, versiones por dominio y respuesta de
 * `sync`. Code.gs usa estas funciones; el test de CI carga este archivo real
 * (no hay fixture duplicado).
 *
 * No contiene IDs de hojas, claves ni configuración: solo lógica.
 */

function _role(user) { return String((user && user.role) || 'sin_acceso').toLowerCase().trim(); }
function _isAdmin(user) { return _role(user) === 'admin'; }

function _canReadEndpoint(endpoint, user) {
  var role = _role(user);
  if (_isAdmin(user) || role === 'coordinador') return true;
  // D1: sin_acceso solo puede leer su perfil (para que el frontend muestre el estado).
  // `inicio` entra porque para ese rol devuelve exactamente ese mismo perfil minimizado.
  if (role === 'sin_acceso') return endpoint === 'user-profile' || endpoint === 'inicio';
  // Gestor web: contenido público y metadatos SEO de las publicaciones.
  if (String(endpoint).indexOf('web-') === 0) return false;
  // Voluntariado: datos personales; solo admin/coordinación (ya devueltos arriba).
  if (String(endpoint).indexOf('voluntario') === 0) return false;
  // consulta: lectura general (acotada por DataFilter donde aplique)
  if (role === 'consulta') return true;
  if (role === 'voluntario') {
    // Sin datos sensibles/finanzas globales/blacklist/contratos según política; lectura operativa básica
    var deny = { 'blacklist':1, 'donaciones':1, 'gastos':1, 'inventario':1, 'contratos':1 };
    return !deny[endpoint];
  }
  if (role === 'tesoreria') {
    var allow = { 'donaciones':1, 'gastos':1, 'apadrinamientos':1, 'inventario':1, 'actividad':1, 'user-profile':1, 'inicio':1, 'surveys':1, 'responses':1, 'animales':1, 'adopciones':1, 'socios':1, 'documento-archivo':1, 'listas':1, 'sync':1 };
    return !!allow[endpoint];
  }
  return false;
}

// Cuerpo de `case 'sync'`: poll barato. La global es la puerta; el mapa por
// dominio solo viaja al sembrar el cliente o cuando la global cambia.
function syncPayload(e) {
  var since = e && e.parameter ? (e.parameter.since || '') : '';
  var version = _dataVersion();
  if (!since) {
    return { status: 'success', data: [], version: version, versions: _dataVersions(), unchanged: true };
  }
  if (String(since) === String(version)) {
    return { status: 'success', data: [], version: version, unchanged: true };
  }
  return { status: 'success', data: [], version: version, versions: _dataVersions(), unchanged: false };
}

// Versión ligera del listado de animales para delta sync.
function _nuevaVersion_() {
  return String(Date.now()) + '-' + Math.random().toString(36).slice(2, 6);
}
function _animalesVersion() {
  try {
    var props = PropertiesService.getScriptProperties();
    var v = props.getProperty('animales_version');
    if (!v) { v = _nuevaVersion_(); props.setProperty('animales_version', v); }
    return v;
  } catch (e) { return _nuevaVersion_(); }
}
function _bumpAnimalesVersion() {
  try { PropertiesService.getScriptProperties().setProperty('animales_version', _nuevaVersion_()); }
  catch (e) { /* sin propiedades: se ignora */ }
}

// Dominios de datos que comparten los listados del panel. Cada uno tiene su
// propia versión; `sync` solo devuelve el mapa cuando la global cambia.
var DATA_DOMINIOS = [
  'animales', 'familias', 'adopciones', 'seguimientos', 'historial',
  'contratos', 'acogidas', 'candidaturas', 'socios', 'voluntarios',
  'donaciones', 'gastos', 'apadrinamientos', 'inventario', 'blacklist',
  'recordatorios', 'actividad', 'encuestas', 'notas', 'documentos',
  'grupos', 'contenido'
];
var DATA_VERSION_PREFIX = 'dv_';

// Endpoints que no cambian datos de listas (push, previews, envíos y subidas
// a Drive que no escriben ninguna fila).
var DATA_ENDPOINTS_EXCLUIDOS = {
  'push-subscribe': 1,
  'push-unsubscribe': 1,
  'contrato-pdf-preview': 1,
  'send-contrato-email': 1,
  'upload-foto-animal': 1,
  'upload-documento': 1,
  'upload-contrato-pdf': 1,
  // Genera un PDF en Drive pero no escribe en ninguna hoja: no mueve versiones.
  'cartel-adopcion': 1,
  // Solo mide el marco de la plantilla: no escribe.
  'cartel-marco': 1,
  'web-deploy': 1,
  'web-deploy-acogida': 1,
  'web-deploy-estado': 1,
  'web-deploy-cuerpo': 1
};

// Mapa endpoint POST -> dominios afectados. Los prefijos `web-` y
// `voluntario*` se resuelven en `_dominiosDeEndpoint`; lo que no esté aquí ni
// tenga prefijo conocido se trata como "todos" para no dejar datos stale.
var DATA_DOMINIOS_POR_ENDPOINT = {
  'animales': ['animales'],
  'update-animal': ['animales', 'apadrinamientos'],
  'delete-animal': ['animales', 'apadrinamientos'],
  'familias': ['familias'],
  'update-familia': ['familias'],
  'delete-familia': ['familias'],
  'adopciones': ['adopciones'],
  'update-adopcion': ['adopciones'],
  'delete-adopcion': ['adopciones', 'animales', 'candidaturas', 'encuestas'],
  'seguimientos': ['seguimientos'],
  'update-seguimiento': ['seguimientos'],
  'delete-seguimiento': ['seguimientos'],
  'historial-fases-adopcion': ['historial'],
  'update-historial-fase-adopcion': ['historial'],
  'delete-historial-fase-adopcion': ['historial'],
  'contratos': ['contratos'],
  'update-contrato': ['contratos'],
  'delete-contrato': ['contratos'],
  'acogidas': ['acogidas'],
  'update-acogida': ['acogidas'],
  'delete-acogida': ['acogidas'],
  'candidaturas': ['candidaturas'],
  'update-candidatura': ['candidaturas'],
  'delete-candidatura': ['candidaturas'],
  'socios': ['socios'],
  'update-socio': ['socios'],
  'delete-socio': ['socios'],
  'voluntarios': ['voluntarios'],
  'update-voluntario': ['voluntarios'],
  'delete-voluntario': ['voluntarios'],
  'voluntarios-aprobar-form1': ['voluntarios', 'encuestas'],
  'voluntarios-sincronizar-form1': ['voluntarios', 'encuestas'],
  'voluntario-evento-cerrar': ['voluntarios', 'contenido'],
  'voluntario-evento-reabrir': ['voluntarios', 'contenido'],
  'voluntario-evento-estado': ['voluntarios', 'contenido'],
  'donaciones': ['donaciones'],
  'update-donacion': ['donaciones'],
  'delete-donacion': ['donaciones'],
  'gastos': ['gastos'],
  'update-gasto': ['gastos'],
  'delete-gasto': ['gastos'],
  'apadrinamientos': ['apadrinamientos'],
  'update-apadrinamiento': ['apadrinamientos'],
  'delete-apadrinamiento': ['apadrinamientos'],
  'inventario': ['inventario'],
  'update-inventario': ['inventario'],
  'delete-inventario': ['inventario'],
  'blacklist': ['blacklist'],
  'update-blacklist': ['blacklist'],
  'delete-blacklist': ['blacklist'],
  'recordatorios': ['recordatorios'],
  'update-recordatorio': ['recordatorios'],
  'delete-recordatorio': ['recordatorios'],
  'actividad': ['actividad'],
  'estados': ['encuestas'],
  'notas': ['notas'],
  'documentos': ['documentos'],
  'update-documento': ['documentos'],
  'delete-documento': ['documentos'],
  'grupos': ['grupos'],
  'update-grupo': ['grupos'],
  'delete-grupo': ['grupos'],
  'reset-datos': DATA_DOMINIOS
};

// Todos los `case` de `_handlePostSwitch`. El test comprueba que cada uno esté
// mapeado o excluido, y en local que coincidan con el despachador de Code.gs.
var DATA_POST_ENDPOINTS = [
  'animales', 'familias', 'adopciones', 'socios', 'voluntarios',
  'update-voluntario', 'delete-voluntario', 'voluntarios-aprobar',
  'voluntarios-aprobar-form1', 'voluntarios-enlace', 'voluntarios-confirmar',
  'voluntarios-validar-curso', 'voluntarios-validar-compromiso',
  'voluntarios-solicitar-documento', 'voluntarios-subir-documento-gestor',
  'voluntarios-sincronizar-form1', 'voluntarios-rechazar', 'voluntarios-baja',
  'voluntarios-enviar-carnet', 'voluntarios-reactivar', 'voluntario-asignar',
  'voluntario-actividad', 'voluntario-registrar-asistencia',
  'voluntario-actividad-estado', 'voluntario-evento-cerrar',
  'voluntario-evento-reabrir', 'voluntario-evento-estado', 'blacklist',
  'candidaturas', 'acogidas', 'apadrinamientos', 'contratos', 'gastos',
  'recordatorios', 'donaciones', 'seguimientos', 'historial-fases-adopcion',
  'documentos', 'inventario', 'grupos', 'actividad', 'update-animal',
  'update-familia', 'update-adopcion', 'update-socio', 'update-candidatura',
  'update-acogida', 'update-apadrinamiento', 'update-contrato', 'update-gasto',
  'update-recordatorio', 'update-donacion', 'update-seguimiento',
  'update-historial-fase-adopcion', 'update-documento', 'update-inventario',
  'update-grupo', 'update-blacklist', 'upload-foto-animal', 'upload-documento',
  'upload-contrato-pdf', 'cartel-adopcion', 'cartel-marco', 'delete-animal', 'delete-familia',
  'delete-adopcion', 'delete-socio', 'delete-blacklist', 'delete-candidatura',
  'delete-grupo', 'delete-acogida', 'delete-apadrinamiento', 'delete-contrato',
  'send-contrato-email', 'contrato-pdf-preview', 'delete-gasto',
  'delete-recordatorio', 'delete-donacion', 'delete-seguimiento',
  'delete-historial-fase-adopcion', 'delete-documento', 'delete-inventario',
  'reset-datos', 'push-subscribe', 'push-unsubscribe', 'estados', 'notas',
  'web-animales', 'web-animales-estado', 'web-grupos', 'web-grupos-estado',
  'web-eventos', 'web-eventos-estado', 'web-media-subir', 'web-media-eliminar',
  'web-deploy', 'web-deploy-acogida', 'web-deploy-estado', 'web-deploy-cuerpo'
];

// Versión global: puerta barata del poll. Si no cambia, `sync` no lee el mapa.
function _dataVersion() {
  try {
    var props = PropertiesService.getScriptProperties();
    var v = props.getProperty('data_version');
    if (!v) { v = _nuevaVersion_(); props.setProperty('data_version', v); }
    return v;
  } catch (e) { return _nuevaVersion_(); }
}

// Mapa completo de versiones por dominio. `getProperties` se lee una sola vez
// y solo se devuelven las claves `dv_`; nunca se exponen otras propiedades.
function _dataVersions() {
  try {
    var props = PropertiesService.getScriptProperties();
    var all = (typeof props.getProperties === 'function') ? props.getProperties() : {};
    var out = {};
    for (var i = 0; i < DATA_DOMINIOS.length; i++) {
      var d = DATA_DOMINIOS[i];
      out[d] = all[DATA_VERSION_PREFIX + d] || '';
    }
    return out;
  } catch (e) { return null; }
}

// Escribe las claves de los dominios afectados y, al final, la global. Si falla
// una clave de dominio no se publica la global, así ningún cliente ve el mapa
// a medias. Escrituras concurrentes a dominios distintos no se pisan.
function _bumpDataVersions(dominios) {
  var lista = dominios || DATA_DOMINIOS;
  try {
    var props = PropertiesService.getScriptProperties();
    var v = _nuevaVersion_();
    for (var i = 0; i < lista.length; i++) {
      var d = lista[i];
      if (DATA_DOMINIOS.indexOf(d) === -1) continue;
      props.setProperty(DATA_VERSION_PREFIX + d, v);
    }
    props.setProperty('data_version', v);
  } catch (e) { /* sin propiedades: se ignora */ }
}

function _dominiosDeEndpoint(endpoint) {
  if (DATA_ENDPOINTS_EXCLUIDOS[endpoint]) return [];
  if (DATA_DOMINIOS_POR_ENDPOINT[endpoint]) return DATA_DOMINIOS_POR_ENDPOINT[endpoint];
  if (endpoint.indexOf('web-') === 0) return ['contenido'];
  if (endpoint.indexOf('voluntario') === 0) return ['voluntarios'];
  return null; // desconocido: mejor refrescar de más que dejar datos viejos
}

function _bumpVersionesSiCorresponde(endpoint) {
  var dominios = _dominiosDeEndpoint(endpoint);
  if (dominios && !dominios.length) return;
  _bumpDataVersions(dominios);
}
