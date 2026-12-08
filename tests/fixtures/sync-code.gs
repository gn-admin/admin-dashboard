/**
 * Fixture saneado de `apps-script/Code.gs` para ejecutar `sync-version.test.js`
 * en CI, donde el Code.gs real no se versiona.
 *
 * Solo contiene la lógica de roles/lectura, la respuesta de `sync`, el
 * versionado por dominio y la lista de endpoints POST del despachador. No hay
 * IDs de hojas, claves ni configuración.
 *
 * `sync-version.test.js` comprueba en local (cuando existe Code.gs) que estos
 * datos y mapas siguen coincidiendo con el original; si cambia el backend, hay
 * que actualizar este fixture.
 */

function _role(user) { return String((user && user.role) || 'sin_acceso').toLowerCase().trim(); }
function _isAdmin(user) { return _role(user) === 'admin'; }

function _canReadEndpoint(endpoint, user) {
  var role = _role(user);
  if (_isAdmin(user) || role === 'coordinador') return true;
  if (role === 'sin_acceso') return endpoint === 'user-profile' || endpoint === 'inicio';
  if (String(endpoint).indexOf('web-') === 0) return false;
  if (String(endpoint).indexOf('voluntario') === 0) return false;
  if (role === 'consulta') return true;
  if (role === 'voluntario') {
    var deny = { 'blacklist':1, 'donaciones':1, 'gastos':1, 'inventario':1, 'contratos':1 };
    return !deny[endpoint];
  }
  if (role === 'tesoreria') {
    var allow = { 'donaciones':1, 'gastos':1, 'apadrinamientos':1, 'inventario':1, 'actividad':1, 'user-profile':1, 'inicio':1, 'surveys':1, 'responses':1, 'animales':1, 'adopciones':1, 'socios':1, 'documento-archivo':1, 'listas':1, 'sync':1 };
    return !!allow[endpoint];
  }
  return false;
}

function _deny(msg) {
  return jsonResponse({ status: 'error', error: msg || 'No autorizado para esta acción' }, 403);
}

function handleGet(endpoint, user, e) {
  if (!_canReadEndpoint(endpoint, user)) return _deny('No autorizado para consultar este recurso');
  switch (endpoint) {
    case 'sync': {
      var _sinceGlobal = e && e.parameter ? (e.parameter.since || '') : '';
      var _verGlobal = _dataVersion();
      if (!_sinceGlobal) {
        return jsonResponse({ data: [], version: _verGlobal, versions: _dataVersions(), unchanged: true });
      }
      if (String(_sinceGlobal) === String(_verGlobal)) {
        return jsonResponse({ data: [], version: _verGlobal, unchanged: true });
      }
      return jsonResponse({ data: [], version: _verGlobal, versions: _dataVersions(), unchanged: false });
    }
  }
  return _deny('Endpoint no encontrado');
}

function jsonResponse(data, statusCode) {
  var out = data || {};
  if (!out.status) out.status = out.error ? 'error' : 'success';
  if (statusCode) out.code = statusCode;
  var output = ContentService.createTextOutput(JSON.stringify(out));
  output.setMimeType(ContentService.MimeType.JSON);
  return output;
}

// Lista de endpoints POST del despachador real. El test la usa en CI; en local
// se compara con los `case` extraídos de Code.gs.
var DATA_POST_CASES = [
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
  'upload-contrato-pdf', 'cartel-adopcion', 'delete-animal', 'delete-familia',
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

function _nuevaVersion_() {
  return String(Date.now()) + '-' + Math.random().toString(36).slice(2, 6);
}

function _dataVersion() {
  try {
    var props = PropertiesService.getScriptProperties();
    var v = props.getProperty('data_version');
    if (!v) { v = _nuevaVersion_(); props.setProperty('data_version', v); }
    return v;
  } catch (e) { return _nuevaVersion_(); }
}

var DATA_DOMINIOS = [
  'animales', 'familias', 'adopciones', 'seguimientos', 'historial',
  'contratos', 'acogidas', 'candidaturas', 'socios', 'voluntarios',
  'donaciones', 'gastos', 'apadrinamientos', 'inventario', 'blacklist',
  'recordatorios', 'actividad', 'encuestas', 'notas', 'documentos',
  'grupos', 'contenido'
];
var DATA_VERSION_PREFIX = 'dv_';

var DATA_ENDPOINTS_EXCLUIDOS = {
  'push-subscribe': 1,
  'push-unsubscribe': 1,
  'contrato-pdf-preview': 1,
  'send-contrato-email': 1,
  'upload-foto-animal': 1,
  'upload-documento': 1,
  'upload-contrato-pdf': 1,
  'cartel-adopcion': 1,
  'web-deploy': 1,
  'web-deploy-acogida': 1,
  'web-deploy-estado': 1,
  'web-deploy-cuerpo': 1
};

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
  return null;
}

function _bumpVersionesSiCorresponde(endpoint) {
  var dominios = _dominiosDeEndpoint(endpoint);
  if (dominios && !dominios.length) return;
  _bumpDataVersions(dominios);
}
