#!/usr/bin/env node
/**
 * Auditoría de fotos duplicadas en publicaciones web. SOLO LECTURA.
 *
 * Recorre las publicaciones de animal, grupo y evento y busca fotos repetidas
 * en la galería:
 *   - mismo `origen` (URL de la foto en la ficha del animal);
 *   - mismo archivo (misma URL o mismo id de Drive en `src`).
 *
 * No escribe nada: ni POST, ni cambios de hoja, ni archivos en Drive. El token
 * viaja solo en `?token=` y no se imprime. El informe queda en
 * `test-results/auditoria-duplicados-web.json`, ignorado por git.
 *
 * Uso:
 *   node scripts/auditar-duplicados-web.mjs
 *   node scripts/auditar-duplicados-web.mjs --json
 *
 * Credenciales (nunca por argumento; se leen del entorno o del .env):
 *   GN_API    URL /exec del despliegue. Si falta, se usa API_URL del .env.
 *   GN_TOKEN  Token de Firebase de administración. Si falta, se pide con
 *             GN_ADMIN_EMAIL + GN_ADMIN_PASS; si tampoco están, con
 *             GN_TUT_EMAIL_ADMIN + GN_TUT_PASS (cuentas de prueba del .env).
 *
 * Códigos de salida: 0 sin duplicados · 1 con duplicados · 2 error de uso, red o API.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(import.meta.dirname, '..');
const SALIDA = path.join(RAIZ, 'test-results', 'auditoria-duplicados-web.json');

function leerEnv() {
  const ruta = path.join(RAIZ, '.env');
  const out = {};
  if (!fs.existsSync(ruta)) return out;
  for (let linea of fs.readFileSync(ruta, 'utf8').split(/\r?\n/)) {
    linea = linea.trim();
    if (!linea || linea.startsWith('#')) continue;
    const i = linea.indexOf('=');
    if (i === -1) continue;
    const clave = linea.slice(0, i).trim();
    let valor = linea.slice(i + 1).trim();
    if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) {
      valor = valor.slice(1, -1);
    }
    out[clave] = valor;
  }
  return out;
}

const env = leerEnv();
const API = String(process.env.GN_API || env.GN_API || env.API_URL || '').trim().replace(/\/+$/, '');
let TOKEN = String(process.env.GN_TOKEN || env.GN_TOKEN || '').trim();

function apiKeyFirebase() {
  if (env.FIREBASE_API_KEY) return env.FIREBASE_API_KEY;
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(RAIZ, 'src', 'js', 'config.js'), 'utf8')
      .replace(/^\s*const CONFIG\s*=\s*/, '').replace(/;\s*$/, ''));
    return (cfg.firebase && cfg.firebase.apiKey) || '';
  } catch (e) {
    return '';
  }
}

function credencialesAdmin() {
  const pares = [['GN_ADMIN_EMAIL', 'GN_ADMIN_PASS'], ['GN_TUT_EMAIL_ADMIN', 'GN_TUT_PASS']];
  for (const [claveEmail, clavePass] of pares) {
    const email = String(process.env[claveEmail] || env[claveEmail] || '').trim();
    const pass = String(process.env[clavePass] || env[clavePass] || '').trim();
    if (email && pass) return { email, pass };
  }
  return { email: '', pass: '' };
}

async function loginAdmin() {
  const { email, pass } = credencialesAdmin();
  const key = apiKeyFirebase();
  if (!email || !pass || !key) {
    throw new Error('Falta GN_TOKEN (o GN_ADMIN_EMAIL + GN_ADMIN_PASS con la apiKey de Firebase).');
  }
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + encodeURIComponent(key), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: pass, returnSecureToken: true })
  });
  let j = null;
  try { j = await r.json(); } catch (e) { /* respuesta no JSON */ }
  if (!r.ok || !j || !j.idToken) {
    throw new Error('Login fallido (' + r.status + '): ' + ((j && j.error && j.error.message) || 'sin detalle'));
  }
  TOKEN = j.idToken;
  return TOKEN;
}

function esErrorToken(error) {
  const mensaje = String((error && error.message) || error || '');
  return /HTTP 401\b|Token invalido|Token inválido|INVALID_ID_TOKEN|TOKEN_EXPIRED/i.test(mensaje);
}

async function pedirWeb(ep, params = {}, reintento = 0) {
  const url = new URL(API);
  url.searchParams.set('endpoint', ep);
  url.searchParams.set('token', TOKEN);
  Object.keys(params || {}).forEach(k => {
    if (params[k] !== undefined && params[k] !== null && params[k] !== '') url.searchParams.set(k, params[k]);
  });
  try {
    const r = await fetch(url, { cache: 'no-store' });
    const cuerpo = await r.text();
    let json;
    try { json = JSON.parse(cuerpo); } catch (e) {
      throw new Error(ep + ': respuesta no JSON (HTTP ' + r.status + '): ' + cuerpo.slice(0, 160));
    }
    if (!r.ok) throw new Error(ep + ': HTTP ' + r.status + ' · ' + (json.error || 'sin detalle'));
    if (json && json.status === 'error') throw new Error(ep + ': ' + (json.error || 'error del servidor'));
    return json;
  } catch (e) {
    if (reintento < 1 && esErrorToken(e)) {
      console.error('  token caducado o inválido en «' + ep + '»: se renueva y se repite la lectura');
      await loginAdmin();
      return pedirWeb(ep, params, reintento + 1);
    }
    throw e;
  }
}

// ---------------------------- lógica pura ----------------------------

const texto = v => String(v == null ? '' : v).trim();

/** Id de Drive de una URL de archivo (o cadena vacía si no lo parece). */
export function idArchivoDeSrc(src) {
  const raw = texto(src);
  if (!raw) return '';
  const m = raw.match(/[?&]id=([A-Za-z0-9_-]{16,})/)
    || raw.match(/\/file\/d\/([A-Za-z0-9_-]{16,})/)
    || raw.match(/\/d\/([A-Za-z0-9_-]{16,})/);
  return m ? m[1] : '';
}

/**
 * Analiza las galerías y devuelve `{ resumen, hallazgos }`.
 *
 * Función pura: sin red y sin escribir nada. Cada hallazgo identifica la
 * publicación y las fotos repetidas para poder revisarlas en el gestor.
 */
export function analizarDuplicadosWeb(publicaciones) {
  const pubs = (Array.isArray(publicaciones) ? publicaciones : []).filter(Boolean);
  const hallazgos = [];
  let conGaleria = 0;
  let totalFotos = 0;
  let totalConOrigen = 0;
  let totalSinOrigen = 0;
  let totalCopiasSobrantes = 0;

  for (const p of pubs) {
    const gallery = (Array.isArray(p.gallery) ? p.gallery : [])
      .filter(g => g && (g.src || g.url));
    if (!gallery.length) continue;
    conGaleria += 1;

    const items = gallery.map((g, idx) => ({
      src: texto(g.src || g.url),
      alt: texto(g.alt),
      caption: texto(g.caption || g.pie),
      order: g.order !== undefined && g.order !== null ? g.order : idx,
      origen: texto(g.origen)
    }));
    const sinOrigen = items.filter(it => !it.origen).length;
    totalFotos += items.length;
    totalSinOrigen += sinOrigen;
    totalConOrigen += items.length - sinOrigen;

    const duplicados = [];
    const reportados = new Set();

    // 1. Fotos con el mismo origen (URL en la ficha del animal).
    const porOrigen = new Map();
    items.forEach((it, i) => {
      if (!it.origen) return;
      if (!porOrigen.has(it.origen)) porOrigen.set(it.origen, []);
      porOrigen.get(it.origen).push({ i, it });
    });
    for (const [origen, lista] of porOrigen) {
      if (lista.length < 2) continue;
      lista.forEach(x => reportados.add(x.i));
      duplicados.push({ motivo: 'origen', clave: origen, items: lista.map(x => Object.assign({}, x.it)) });
    }

    // 2. Fotos que apuntan al mismo archivo (misma URL o mismo id de Drive),
    //    sin repetir las que ya salieron por origen.
    const porArchivo = new Map();
    items.forEach((it, i) => {
      if (reportados.has(i)) return;
      const clave = idArchivoDeSrc(it.src) || it.src;
      if (!clave) return;
      if (!porArchivo.has(clave)) porArchivo.set(clave, []);
      porArchivo.get(clave).push({ i, it });
    });
    for (const [clave, lista] of porArchivo) {
      if (lista.length < 2) continue;
      duplicados.push({ motivo: 'archivo', clave, items: lista.map(x => Object.assign({}, x.it)) });
    }

    if (!duplicados.length) continue;
    const sobrantes = duplicados.reduce((s, d) => s + d.items.length - 1, 0);
    totalCopiasSobrantes += sobrantes;
    hallazgos.push({
      publicacion_id: texto(p.publicacion_id || p.id),
      tipo: texto(p.tipo),
      origen_id: texto(p.origen_id),
      nombre: texto(p.nombre || p.titulo),
      slug: texto(p.slug),
      estado_publicacion: texto(p.estado_publicacion),
      fotos: items.length,
      sin_origen: sinOrigen,
      copias_sobrantes: sobrantes,
      duplicados
    });
  }

  return {
    resumen: {
      publicaciones: pubs.length,
      conGaleria,
      fotos: totalFotos,
      conOrigen: totalConOrigen,
      sinOrigen: totalSinOrigen,
      publicacionesConDuplicados: hallazgos.length,
      copiasSobrantes: totalCopiasSobrantes
    },
    hallazgos
  };
}

// ---------------------------- lectura ----------------------------

async function galeriaDeAnimal(fila) {
  const j = await pedirWeb('web-animales', { id: fila.animal_id });
  const d = (j && j.data) || {};
  return (d.media && Array.isArray(d.media.gallery)) ? d.media.gallery : [];
}

/** Ejecuta `fn` sobre `items` con un máximo de peticiones a la vez. */
async function enParalelo(items, limite, fn) {
  const salida = new Array(items.length);
  let siguiente = 0;
  const obreros = [];
  const n = Math.max(1, Math.min(limite, items.length));
  for (let k = 0; k < n; k++) {
    obreros.push((async () => {
      for (;;) {
        const i = siguiente++;
        if (i >= items.length) return;
        salida[i] = await fn(items[i], i);
      }
    })());
  }
  await Promise.all(obreros);
  return salida;
}

async function leerPublicaciones() {
  const publicaciones = [];

  // Animales con publicación web (paginado).
  const filasAnimales = [];
  let page = 1;
  for (;;) {
    const j = await pedirWeb('web-animales', { con_publicacion: 1, pageSize: 500, page, orden: 'nombre' });
    const filas = (Array.isArray(j.data) ? j.data : []).filter(f => f && f.publicacion_id);
    filasAnimales.push(...filas);
    const pag = j.pagination || {};
    if (!Array.isArray(j.data) || !j.data.length || page >= (Number(pag.totalPages) || 1)) break;
    page += 1;
  }
  const animales = await enParalelo(filasAnimales, 5, async (f) => {
    const gallery = await galeriaDeAnimal(f);
    return {
      publicacion_id: f.publicacion_id, tipo: 'animal', origen_id: f.animal_id,
      nombre: f.nombre, slug: f.slug, estado_publicacion: f.estado_publicacion, gallery
    };
  });
  publicaciones.push(...animales);

  // Grupos con publicación web.
  const jg = await pedirWeb('web-grupos', {});
  const grupos = (Array.isArray(jg.data) ? jg.data : []).filter(g => g && g.publicacion_id);
  const filasGrupos = await enParalelo(grupos, 5, async (g) => {
    const jd = await pedirWeb('web-grupos', { id: g.grupo_id });
    const d = (jd && jd.data) || {};
    const gallery = (d.media && Array.isArray(d.media.gallery)) ? d.media.gallery : [];
    return {
      publicacion_id: g.publicacion_id, tipo: 'animal_grupo', origen_id: g.grupo_id,
      nombre: g.nombre, slug: g.slug, estado_publicacion: g.estado_publicacion, gallery
    };
  });
  publicaciones.push(...filasGrupos);

  // Eventos y demás publicaciones editoriales (el listado ya trae la galería).
  const je = await pedirWeb('web-eventos', {});
  const eventos = Array.isArray(je.data) ? je.data : [];
  for (const e of eventos) {
    const media = e.media || {};
    const gallery = Array.isArray(media.gallery) ? media.gallery : [];
    publicaciones.push({
      publicacion_id: e.id, tipo: e.tipo || 'evento', origen_id: e.origen_id || '',
      nombre: e.titulo, slug: e.slug, estado_publicacion: e.estado_publicacion, gallery
    });
  }

  return publicaciones;
}

function imprimir(resumen, hallazgos, ruta) {
  const r = resumen;
  console.log('\nAuditoría de fotos duplicadas · solo lectura');
  console.log('  ' + r.publicaciones + ' publicaciones · ' + r.conGaleria + ' con galería · '
    + r.fotos + ' fotos (' + r.conOrigen + ' con origen, ' + r.sinOrigen + ' sin origen)');
  console.log('  ' + r.publicacionesConDuplicados + ' publicación(es) con duplicados · '
    + r.copiasSobrantes + ' copia(s) sobrante(s)\n');
  hallazgos.forEach(h => {
    console.log('· ' + (h.nombre || h.slug || h.publicacion_id) + ' [' + h.tipo + '] · ' + h.estado_publicacion
      + ' · ' + h.publicacion_id + (h.sin_origen ? ' · ' + h.sin_origen + ' foto(s) sin origen' : ''));
    h.duplicados.forEach(d => {
      console.log('  ' + d.motivo + ': ' + d.clave + ' ×' + d.items.length);
      d.items.forEach(it => console.log('    - ' + it.src + (it.alt ? '  (' + it.alt + ')' : '')));
    });
  });
  console.log('\n  ' + (r.publicacionesConDuplicados ? r.publicacionesConDuplicados + ' publicación(es) con duplicados' : 'Sin duplicados')
    + ' · ' + path.relative(RAIZ, ruta).split(path.sep).join('/'));
}

async function main() {
  const args = process.argv.slice(2);
  const desconocidos = args.filter(a => a !== '--json');
  if (desconocidos.length) {
    console.error('Argumento no reconocido: ' + desconocidos.join(', '));
    console.error('Uso: node scripts/auditar-duplicados-web.mjs [--json]');
    process.exit(2);
  }
  if (!API) {
    console.error('Falta GN_API (o API_URL en .env).');
    process.exit(2);
  }
  try {
    if (!TOKEN) await loginAdmin();
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }

  let publicaciones;
  try {
    publicaciones = await leerPublicaciones();
  } catch (e) {
    console.error('\nERROR: ' + (e && e.message ? e.message : e));
    process.exit(2);
  }

  const { resumen, hallazgos } = analizarDuplicadosWeb(publicaciones);
  const informe = { generado: new Date().toISOString(), ...resumen, hallazgos };

  try {
    fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
    fs.writeFileSync(SALIDA, JSON.stringify(informe, null, 2) + '\n', 'utf8');
  } catch (e) {
    console.error('No se pudo escribir ' + SALIDA + ': ' + (e && e.message ? e.message : e));
    process.exit(2);
  }

  if (args.includes('--json')) console.log(JSON.stringify(informe, null, 2));
  else imprimir(resumen, hallazgos, SALIDA);

  process.exit(resumen.publicacionesConDuplicados ? 1 : 0);
}

const ejecutadoDirectamente = (() => {
  try {
    return !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch (e) {
    return false;
  }
})();

if (ejecutadoDirectamente) {
  main().catch(e => {
    console.error('\nERROR: ' + (e && e.message ? e.message : e));
    process.exit(2);
  });
}
