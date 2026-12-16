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

// El backend limita `pageSize` a 50: hay que recorrer todas las páginas o los
// animales de la segunda en adelante quedan fuera y se marcan como ausentes.
// `fields=card` ya incluye `animal.origen` (lo mismo que consume la web pública)
// y evita una llamada de detalle por animal.
const lista = await get({ endpoint: 'publicaciones', type: 'animal', fields: 'card', pageSize: '50', page: '1', nocache: '1' });
const filas = Array.isArray(lista.data) ? lista.data : [];
const totalPages = (lista.pagination && lista.pagination.totalPages) || 1;
for (let page = 2; page <= totalPages; page++) {
  const siguiente = await get({ endpoint: 'publicaciones', type: 'animal', fields: 'card', pageSize: '50', page: String(page), nocache: '1' });
  if (Array.isArray(siguiente.data)) filas.push(...siguiente.data);
}
say('Listado público de animales: ' + filas.length + ' en ' + totalPages + ' página(s) (status ' + (lista.status || '?') + ')');

const vistos = new Set();
for (const x of filas) {
  const slug = x.slug;
  vistos.add(slug);
  const origen = x.animal ? x.animal.origen : undefined;
  const esperado = ESPERADOS[slug];
  if (origen !== 'ayuntamiento' && origen !== 'nebak') {
    say('  ✗ ' + slug + ' -> ' + (origen === undefined ? '(sin origen)' : origen) + ' (origen ausente o no válido)');
    fallos++;
  } else if (esperado && origen !== esperado) {
    say('  ✗ ' + slug + ' -> ' + origen + ' (esperado ' + esperado + ')');
    fallos++;
  } else if (esperado) {
    say('  ✓ ' + slug + ' -> ' + origen);
  } else {
    say('  · ' + slug + ' -> ' + origen + ' (no está en la lista conocida)');
  }
}
for (const slug of Object.keys(ESPERADOS)) {
  if (!vistos.has(slug)) { say('  ✗ ' + slug + ': no está en el listado público'); fallos++; }
}
say('');
say(fallos ? fallos + ' fallo(s).' : 'Todo correcto: ' + filas.length + ' animales mandan un origen válido.');
process.exit(fallos ? 1 : 0);
