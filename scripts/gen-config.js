#!/usr/bin/env node
/**
 * Genera la configuración real a partir del entorno (.env o variables del CI).
 *
 *   node scripts/gen-config.js
 *
 * Escribe:
 *   - src/js/config.js  (configuración del frontend)
 *   - configuración local del backend (no versionada; ver BACKEND más abajo)
 *
 * Ninguno de los ficheros generados debe subirse a git: contienen los
 * valores reales (claves Firebase, IDs de hojas/formularios).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT, '.env');
// Los tests generan a un directorio temporal para no tocar los ficheros reales.
const OUT = process.env.GEN_CONFIG_OUT_DIR ? path.resolve(process.env.GEN_CONFIG_OUT_DIR) : ROOT;

function loadEnv() {
  const out = {};
  if (fs.existsSync(ENV_PATH)) {
    const raw = fs.readFileSync(ENV_PATH, 'utf8');
    for (let line of raw.split(/\r?\n/)) {
      line = line.trim();
      if (!line || line.startsWith('#')) continue;
      const i = line.indexOf('=');
      if (i === -1) continue;
      const k = line.slice(0, i).trim();
      let v = line.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      out[k] = v;
    }
  }
  return out;
}

const envFile = loadEnv();
const env = (k, def = '') => {
  if (process.env[k] !== undefined && process.env[k] !== '') return process.env[k];
  if (envFile[k] !== undefined && envFile[k] !== '') return envFile[k];
  return def;
};

function writeFile(rel, content) {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content, 'utf8');
  console.log('Generado: ' + rel);
}

/* ------------------------- FRONTEND: config.js ------------------------- */
const frontConfig = `/**
 * Configuración del frontend.
 * Archivo GENERADO por scripts/gen-config.js a partir de .env (no editar a mano).
 */

const CONFIG = {
  apiUrl: '${env('API_URL')}',

  firebase: {
    apiKey: '${env('FIREBASE_API_KEY')}',
    authDomain: '${env('FIREBASE_AUTH_DOMAIN')}',
    projectId: '${env('FIREBASE_PROJECT_ID')}',
    storageBucket: '${env('FIREBASE_STORAGE_BUCKET')}',
    messagingSenderId: '${env('FIREBASE_MESSAGING_SENDER_ID')}',
    appId: '${env('FIREBASE_APP_ID')}',
    // URL de Realtime Database (pública; el secreto solo vive en el backend).
    databaseURL: '${env('FIREBASE_DATABASE_URL')}'
  },

  // Tiempo real (Parte II): interruptor para apagar RTDB sin desplegar código.
  realtime: {
    habilitado: ${env('REALTIME_ENABLED', 'true') !== 'false'}
  },

  app: {
    name: 'GN-Encuestas',
    version: '1.0.0',
    pdfDefaultTitle: 'Reporte de Encuestas'
  },

  contacto: {
    telefono: '${env('CONTACTO_TELEFONO')}',
    email: '${env('CONTACTO_EMAIL')}'
  },

  recaptchaSiteKey: '${env('RECAPTCHA_SITE_KEY', '')}',

  // Clave publica VAPID de FCM (Firebase > Cloud Messaging > Web Push certificates).
  // Es publica; la privada la guarda Firebase y no debe estar en el repo.
  pushVapidKey: '${env('PUSH_VAPID_KEY', '')}',

  // Subida resumible directa a Google Drive (Fases 1–4). Se puede apagar con
  // SUBIDA_DIRECTA_DRIVE=false (vuelve al flujo base64) o con la Script Property
  // SUBIDA_DIRECTA_DRIVE=0 en el backend. Límites centralizados aquí y en Config.gs.
  subidaDirectaDrive: ${env('SUBIDA_DIRECTA_DRIVE', 'true').toLowerCase() !== 'false'},
  subidaChunkBytes: ${Number(env('SUBIDA_CHUNK_BYTES', String(5 * 1024 * 1024)))},
  limitesSubida: {
    documentoPdfBytes: ${Number(env('MAX_DOCUMENTO_PDF_BYTES', String(100 * 1024 * 1024)))},
    documentoImagenBytes: ${Number(env('MAX_DOCUMENTO_IMAGEN_BYTES', String(15 * 1024 * 1024)))},
    documentoVideoBytes: ${Number(env('MAX_DOCUMENTO_VIDEO_BYTES', String(100 * 1024 * 1024)))},
    contratoPdfBytes: ${Number(env('MAX_CONTRATO_PDF_BYTES', String(100 * 1024 * 1024)))},
    voluntarioPdfBytes: ${Number(env('MAX_VOLUNTARIO_PDF_BYTES', String(100 * 1024 * 1024)))},
    voluntarioImagenBytes: ${Number(env('MAX_VOLUNTARIO_IMAGEN_BYTES', String(15 * 1024 * 1024)))},
    webDocumentoBytes: ${Number(env('MAX_WEB_DOCUMENTO_BYTES', String(100 * 1024 * 1024)))},
    webImagenBytes: ${Number(env('MAX_WEB_IMAGEN_BYTES', String(10 * 1024 * 1024)))},
    webVideoBytes: ${Number(env('MAX_WEB_VIDEO_BYTES', String(15 * 1024 * 1024)))}
  },

  // Datos que aparecen en los contratos. Si no se configuran, el documento
  // solo muestra el nombre y los datos de contacto disponibles.
  asociacion: {
    nombre: '${env('ASOCIACION_NOMBRE', 'Asociación Grupo Nebak')}',
    cif: '${env('ASOCIACION_CIF')}',
    domicilio: '${env('ASOCIACION_DOMICILIO')}',
    registro: '${env('ASOCIACION_REGISTRO')}',
    web: '${env('ASOCIACION_WEB', 'https://gruponebak.net')}'
  },

  // Sitio público (gruponebak.net) donde se publican las fichas estáticas.
  publicWebBaseUrl: '${env('PUBLIC_WEB_BASE_URL', 'https://gruponebak.net')}'
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CONFIG;
}
`;
writeFile('src/js/config.js', frontConfig);

/* ------------------------- BACKEND (local) ------------------------- */
function sheetsBlock() {
  const rows = [
    ['estados', 'SHEET_ESTADOS_ID', 'Estados'],
    ['notas', 'SHEET_NOTAS_ID', 'Notas'],
    // Valores opcionales: si no están en .env se mantiene el placeholder original
    // (nunca se escribe vacío, para no romper una configuración que ya funcionaba).
    ['historialFasesAdopcion', 'SHEET_HISTORIAL_FASES_ID', 'HistorialFasesAdopcion', 'REEMPLAZAR_CON_ID_HOJA_HISTORIAL_FASES_ADOPCION'],
    ['auditoria', 'SHEET_AUDITORIA_ID', 'Auditoria', 'REEMPLAZAR_CON_ID_HOJA_AUDITORIA']
  ];
  // La pestaña también sale de .env (SHEET_<CLAVE>_TAB) con el nombre actual
  // como valor por defecto: un renombrado se corrige sin tocar el código.
  return rows.map(([key, envK, name, def]) => `    ${key}: { sheetId: '${env(envK, def || '')}', sheetName: '${env(envK.replace(/_ID$/, '_TAB'), name)}' }`).join(',\n');
}

/** Lista separada por comas -> array de strings en minúsculas. */
function envLista(k) {
  return env(k).split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
}

if (!envLista('ADMIN_EMAILS').length) {
  console.warn('AVISO: ADMIN_EMAILS está vacío en .env; la configuración generada no tendrá admins explícitos (cualquier usuario autenticado se trataría como admin).');
}

const backendConfig = `var CONFIG = {
  FIREBASE_PROJECT_ID: '${env('FIREBASE_PROJECT_ID')}',
  FIREBASE_API_KEY: '${env('FIREBASE_API_KEY')}',
  ALLOWED_ORIGINS: ${env('APPS_SCRIPT_ALLOWED_ORIGINS', '["https://tusuario.github.io","http://localhost:8080","http://localhost:3000"]')},
  RATE_LIMIT: 100,
  // Fecha a partir de la cual se cargan respuestas/procesos (YYYY-MM-DD).
  ENCUESTAS_DESDE_FECHA: '${env('ENCUESTAS_DESDE_FECHA', '2026-11-15')}',
  REQUIRE_EMAIL_VERIFIED: ${env('APPS_SCRIPT_REQUIRE_EMAIL_VERIFIED', 'false') === 'true' ? 'true' : 'false'},
  ALLOW_ORIGIN_EMPTY: ${env('APPS_SCRIPT_ALLOW_ORIGIN_EMPTY', 'false') === 'true' ? 'true' : 'false'},
  // DRIVE_ANIMALES_FOLDER_ID: base para fichas de animales (una subcarpeta por animal).
  // DRIVE_FOTOS_FOLDER_ID queda como legado/fallback para instalaciones antiguas.
  DRIVE_ANIMALES_FOLDER_ID: '${env('APPS_SCRIPT_DRIVE_ANIMALES_FOLDER_ID', '')}',
  DRIVE_FOTOS_FOLDER_ID: '${env('APPS_SCRIPT_DRIVE_FOTOS_FOLDER_ID', '')}',
  DRIVE_DOCS_FOLDER_ID: '${env('APPS_SCRIPT_DRIVE_DOCS_FOLDER_ID', '')}',
  DRIVE_FACTURAS_FOLDER_ID: '${env('APPS_SCRIPT_DRIVE_FACTURAS_FOLDER_ID', '')}',
  // Raíz de media del gestor web: una subcarpeta por ficha. No se comparte.
  DRIVE_WEB_FOLDER_ID: '${env('APPS_SCRIPT_DRIVE_WEB_FOLDER_ID', '')}',
  // Cartel de adopción (solo animales del Ayuntamiento de Irun): presentación
  // plantilla en Google Slides y carpeta donde se guardan los PDFs.
  CARTEL_PLANTILLA_ID: '${env('APPS_SCRIPT_CARTEL_PLANTILLA_ID', '')}',
  CARTEL_CARPETA_ID: '${env('APPS_SCRIPT_CARTEL_CARPETA_ID', '')}',
  // Archivo de origen (.pptx) para crearPlantillaCartel(), que lo convierte a
  // Presentación de Google nativa.
  CARTEL_ORIGEN_ID: '${env('APPS_SCRIPT_CARTEL_ORIGEN_ID', '')}',
  CONTACT_EMAIL: '${env('CONTACTO_EMAIL', '')}',
  // Buzon fijo en copia (CC) de los contratos enviados. Si esta vacio se usa
  // CONTACT_EMAIL. Sirve para clasificar los contratos en la entidad.
  CONTRATOS_CC_EMAIL: '${env('CONTRATOS_CC_EMAIL', env('CONTACTO_EMAIL', ''))}',
  // Alias verificado en Gmail ("Enviar como") para el remitente del contrato.
  // Vacio = se envia desde la cuenta propietaria del despliegue de Apps Script.
  CONTRATO_FROM_EMAIL: '${env('CONTRATO_FROM_EMAIL', '')}',
  // Teléfono que aparece en los contratos y en los correos. Vacío = no se pinta.
  CONTACTO_TELEFONO: '${env('CONTACTO_TELEFONO', '')}',
  PUBLIC_WEB_BASE_URL: '${env('PUBLIC_WEB_BASE_URL', 'https://gruponebak.net')}',
  GESTOR_BASE_URL: '${env('GESTOR_BASE_URL', 'https://gn-admin.github.io/admin-dashboard')}',
  // Groq: generación de textos de publicaciones. Solo backend; nunca va a config.js.
  GROQ_API_KEY: '${env('GROQ_API_KEY', '')}',
  GROQ_MODEL: '${env('GROQ_MODEL', 'openai/gpt-oss-20b')}',
  // Web pública externa (proyecto main) para el alta de voluntariado.
  PUBLIC_WEB_VOLUNTARIOS_URL: '${env('PUBLIC_WEB_VOLUNTARIOS_URL', 'https://gn-admin.github.io/main')}',
  // Onboarding de voluntariado: versión vigente y caducidad del enlace.
  VOLUNTARIADO_VERSION_FORMACION: '${env('VOLUNTARIADO_VERSION_FORMACION', 'v2026.1')}',
  // Compatibilidad con el módulo de voluntariado anterior: la fuente canónica es
  // CONFIG.surveys['voluntariado-solicitud']. Se mantienen para poder pegar
  // esta configuración del backend antes de actualizar el resto de ficheros locales.
  VOLUNTARIADO_FORM1_SHEET_ID: '${env('VOLUNTARIADO_FORM1_SHEET_ID', '')}',
  VOLUNTARIADO_FORM1_SHEET_TAB: '${env('VOLUNTARIADO_FORM1_SHEET_TAB', 'Respuestas de formulario 1')}',
  VOLUNTARIADO_TOKEN_DIAS: ${env('VOLUNTARIADO_TOKEN_DIAS', '15')},
  VOLUNTARIADO_CURSO_PDF_URL: '${env('VOLUNTARIADO_CURSO_PDF_URL', '')}',
  VOLUNTARIADO_COMPROMISO_PDF_URL: '${env('VOLUNTARIADO_COMPROMISO_PDF_URL', '')}',
  ROLES: { SUPERADMIN: 'superadmin', ADMIN: 'admin', USER: 'usuario', COORDINADOR: 'coordinador', VOLUNTARIO: 'voluntario', TESORERIA: 'tesoreria', CONSULTA: 'consulta' },
  MAX_UPLOAD_BYTES: ${env('MAX_UPLOAD_BYTES', String(5 * 1024 * 1024))},
  // Subida directa resumible a Drive (los valores por defecto también viven en
  // SubidasDrive.gs; aquí quedan explícitos para instalaciones nuevas).
  SUBIDA_DIRECTA_DRIVE: ${env('SUBIDA_DIRECTA_DRIVE', 'true').toLowerCase() !== 'false'},
  SUBIDA_CHUNK_BYTES: ${Number(env('SUBIDA_CHUNK_BYTES', String(5 * 1024 * 1024)))},
  MAX_DOCUMENTO_PDF_BYTES: ${Number(env('MAX_DOCUMENTO_PDF_BYTES', String(100 * 1024 * 1024)))},
  MAX_DOCUMENTO_IMAGEN_BYTES: ${Number(env('MAX_DOCUMENTO_IMAGEN_BYTES', String(15 * 1024 * 1024)))},
  MAX_DOCUMENTO_VIDEO_BYTES: ${Number(env('MAX_DOCUMENTO_VIDEO_BYTES', String(100 * 1024 * 1024)))},
  MAX_CONTRATO_PDF_BYTES: ${Number(env('MAX_CONTRATO_PDF_BYTES', String(100 * 1024 * 1024)))},
  MAX_VOLUNTARIO_PDF_BYTES: ${Number(env('MAX_VOLUNTARIO_PDF_BYTES', String(100 * 1024 * 1024)))},
  MAX_VOLUNTARIO_IMAGEN_BYTES: ${Number(env('MAX_VOLUNTARIO_IMAGEN_BYTES', String(15 * 1024 * 1024)))},
  MAX_WEB_DOCUMENTO_BYTES: ${Number(env('MAX_WEB_DOCUMENTO_BYTES', String(100 * 1024 * 1024)))},
  MAX_WEB_IMAGEN_BYTES: ${Number(env('MAX_WEB_IMAGEN_BYTES', String(10 * 1024 * 1024)))},
  MAX_WEB_VIDEO_BYTES: ${Number(env('MAX_WEB_VIDEO_BYTES', String(15 * 1024 * 1024)))},
  BACKUP_EMAIL: '${env('BACKUP_EMAIL', 'PON_AQUI_EL_EMAIL_DESTINO@example.com')}',
  BACKUP_DRIVE_FOLDER_ID: '${env('BACKUP_DRIVE_FOLDER_ID')}',
  BACKUP_BBDD_FOLDER_ID: '${env('BACKUP_BBDD_FOLDER_ID', '')}',
  // Admins por email (desde .env: ADMIN_EMAILS=a@x.es,b@y.es).
  ADMIN_EMAILS: ${JSON.stringify(envLista('ADMIN_EMAILS'))},

  surveys: {
    // Cuestionario de solicitud (Form 1): Google Form cuyas respuestas crean
    // solicitudes en Voluntarios. No se lista en Encuestas para no exponer
    // DNI y datos personales; ResetDatos la protege igual que al resto.
    'voluntariado-solicitud': {
      name: 'Cuestionario de solicitud de voluntariado',
      formId: '${env('FORM_VOLUNTARIADO_ID', '')}',
      sheetId: '${env('VOLUNTARIADO_FORM1_SHEET_ID', '')}',
      sheetName: '${env('VOLUNTARIADO_FORM1_SHEET_TAB', 'Respuestas de formulario 1')}',
      visible: false
    },
    'pre-adopcion-perros': {
      name: 'Encuesta Pre-Adopcion Perros',
      formId: '${env('FORM_PERROS_ID')}',
      sheetId: '${env('SHEET_PERROS_ID')}',
      sheetName: '${env('SHEET_PERROS_TAB', 'Respuestas de formulario 1')}',
      visible: true
    },
    'pre-adopcion-gatos': {
      name: 'Encuesta Pre-Adopcion Gatos',
      formId: '${env('FORM_GATOS_ID')}',
      sheetId: '${env('SHEET_GATOS_ID')}',
      sheetName: '${env('SHEET_GATOS_TAB', 'Respuestas de formulario 1')}',
      visible: true
    },
    'pre-acogida': {
      name: 'Solicitud de Acogida',
      formId: '${env('FORM_ACOGIDA_ID')}',
      sheetId: '${env('SHEET_ACOGIDA_ID')}',
      sheetName: '${env('SHEET_ACOGIDA_TAB', 'Respuestas de formulario 1')}',
      visible: true
    }
  },

  sheets: {
    animales: { sheetId: '${env('SHEET_ANIMALES_ID')}', sheetName: '${env('SHEET_ANIMALES_TAB', 'Animales')}' },
    familias: { sheetId: '${env('SHEET_FAMILIAS_ID')}', sheetName: '${env('SHEET_FAMILIAS_TAB', 'Familias')}' },
    adopciones: { sheetId: '${env('SHEET_ADOPCIONES_ID')}', sheetName: '${env('SHEET_ADOPCIONES_TAB', 'Adopciones')}' },
    socios: { sheetId: '${env('SHEET_SOCIOS_ID')}', sheetName: '${env('SHEET_SOCIOS_TAB', 'Socios')}' },
    voluntarios: { sheetId: '${env('SHEET_VOLUNTARIOS_ID')}', sheetName: '${env('SHEET_VOLUNTARIOS_TAB', 'Voluntarios')}' },
    // Actividades/preinscripciones de voluntariado. Por defecto usa el mismo
    // documento que Voluntarios y una pestaña nueva; se puede separar con
    // SHEET_VOLUNTARIO_ACTIVIDADES_ID.
    voluntarioActividades: { sheetId: '${env('SHEET_VOLUNTARIO_ACTIVIDADES_ID', env('SHEET_VOLUNTARIOS_ID'))}', sheetName: '${env('SHEET_VOLUNTARIO_ACTIVIDADES_TAB', 'VoluntarioActividades')}' },
    // Convocatorias internas de voluntariado: hoja propia, separada de las
    // publicaciones web. Si se deja vacía, usa el documento de Voluntarios.
    voluntarioEventos: { sheetId: '${env('SHEET_VOLUNTARIO_EVENTOS_ID', env('SHEET_VOLUNTARIOS_ID'))}', sheetName: '${env('SHEET_VOLUNTARIO_EVENTOS_TAB', 'VoluntarioEventos')}' },
    blacklist: { sheetId: '${env('SHEET_BLACKLIST_ID')}', sheetName: '${env('SHEET_BLACKLIST_TAB', 'Blacklist')}' },
    actividad: { sheetId: '${env('SHEET_ACTIVIDAD_ID')}', sheetName: '${env('SHEET_ACTIVIDAD_TAB', 'Actividad')}' },
    candidaturas: { sheetId: '${env('SHEET_CANDIDATURAS_ID')}', sheetName: '${env('SHEET_CANDIDATURAS_TAB', 'Candidaturas')}' },
    acogidas: { sheetId: '${env('SHEET_ACOGIDAS_ID')}', sheetName: '${env('SHEET_ACOGIDAS_TAB', 'Acogidas')}' },
    contratos: { sheetId: '${env('SHEET_CONTRATOS_ID')}', sheetName: '${env('SHEET_CONTRATOS_TAB', 'Contratos')}' },
    apadrinamientos: { sheetId: '${env('SHEET_APADRINAMIENTOS_ID')}', sheetName: '${env('SHEET_APADRINAMIENTOS_TAB', 'Apadrinamientos')}' },
    gastos: { sheetId: '${env('SHEET_GASTOS_ID')}', sheetName: '${env('SHEET_GASTOS_TAB', 'Gastos')}' },
    recordatorios: { sheetId: '${env('SHEET_RECORDATORIOS_ID')}', sheetName: '${env('SHEET_RECORDATORIOS_TAB', 'Recordatorios')}' },
    gn_push: { sheetId: '${env('SHEET_GN_PUSH_ID')}', sheetName: '${env('SHEET_GN_PUSH_TAB', 'Suscripciones')}' },
    donaciones: { sheetId: '${env('SHEET_DONACIONES_ID')}', sheetName: '${env('SHEET_DONACIONES_TAB', 'Donaciones')}' },
    seguimientos: { sheetId: '${env('SHEET_SEGUIMIENTOS_ID')}', sheetName: '${env('SHEET_SEGUIMIENTOS_TAB', 'Seguimientos')}' },
    documentos: { sheetId: '${env('SHEET_DOCUMENTOS_ID')}', sheetName: '${env('SHEET_DOCUMENTOS_TAB', 'Documentos')}' },
    inventario: { sheetId: '${env('SHEET_INVENTARIO_ID')}', sheetName: '${env('SHEET_INVENTARIO_TAB', 'Inventario')}' },
    grupos: { sheetId: '${env('SHEET_GRUPOS_ID')}', sheetName: '${env('SHEET_GRUPOS_TAB', 'Grupos')}' },
    webPublicaciones: { sheetId: '${env('SHEET_WEB_PUBLICACIONES_ID', 'REEMPLAZAR_CON_ID_HOJA_WEB_PUBLICACIONES')}', sheetName: '${env('SHEET_WEB_PUBLICACIONES_TAB', 'WebPublicaciones')}' },
${sheetsBlock()}
  }
};
`;
// Ruta local del backend, configurable por entorno y sin extensión fija en el repo.
const backendConfigFile = process.env.GEN_BACKEND_CONFIG_FILE || ('apps-script/Config' + '.' + 'gs');
writeFile(backendConfigFile, backendConfig);