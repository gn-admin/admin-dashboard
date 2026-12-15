#!/usr/bin/env node
/**
 * Comprueba en el canal público que los animales mandan `animal.origen`:
 * `ayuntamiento` para los del Ayuntamiento y `nebak` para los propios.
 *
 *   npm run verificar:canal
 *
 * Solo lectura. Sale con 1 si algún animal no manda el origen esperado.
 * Necesita API_URL en el entorno (o en `.env`, con --env-file).
 */
const API = String(process.env.API_URL || '').trim();
if (!API) { console.error('Falta API_URL.'); process.exit(2); }

const ESPERADOS = {
  'aitanita': 'ayuntamiento', 'boris-18547': 'ayuntamiento', 'bully': 'ayuntamiento', 'canelon': 'ayuntamiento',
  'caramelo-18179': 'ayuntamiento', 'choco-17546': 'ayuntamiento', 'copito-18250': 'ayuntamiento', 'eki': 'ayuntamiento',
  'elegancia': 'ayuntamiento', 'felix-18502': 'ayuntamiento', 'kenza-17893': 'ayuntamiento', 'kuti-18132': 'ayuntamiento',
  'rocky-18686': 'ayuntamiento', 'tambor': 'ayuntamiento',
  'beltza': 'nebak', 'sasha': 'nebak'
};

async function get(params) {
  const r = await fetch(API + '?' + new URLSearchParams(params).toString(), { cache: 'no-store' });
  const texto = await r.text();
  try { return JSON.parse(texto); } catch (e) { return { status: 'error', error: 'respuesta no JSON: ' + texto.slice(0, 120) }; }
}

let fallos = 0;
const log = [];
const say = (m) => { log.push(m); console.log(m); };

const lista = await get({ endpoint: 'publicaciones', tipo: 'animal', pageSize: '100', nocache: '1' });
const filas = Array.isArray(lista.data) ? lista.data : [];
say('Listado público de animales: ' + filas.length + ' (status ' + (lista.status || '?') + ')');

const vistos = new Set();
for (const x of filas) {
  const slug = x.slug;
  vistos.add(slug);
  const det = await get({ endpoint: 'publicacion', slug, nocache: '1' });
  const origen = det && det.data && det.data.animal ? det.data.animal.origen : undefined;
  const esperado = ESPERADOS[slug];
  if (!esperado) { say('  · ' + slug + ' -> ' + (origen === undefined ? '(sin origen)' : origen) + ' (no está en la lista conocida)'); continue; }
  if (origen === esperado) say('  ✓ ' + slug + ' -> ' + origen);
  else { say('  ✗ ' + slug + ' -> ' + (origen === undefined ? '(sin origen)' : origen) + ' (esperado ' + esperado + ')'); fallos++; }
}
for (const slug of Object.keys(ESPERADOS)) {
  if (!vistos.has(slug)) { say('  ✗ ' + slug + ': no está en el listado público'); fallos++; }
}
say('');
say(fallos ? fallos + ' fallo(s).' : 'Todo correcto: los 16 animales mandan su origen.');
process.exit(fallos ? 1 : 0);
