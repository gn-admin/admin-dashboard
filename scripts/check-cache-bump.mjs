#!/usr/bin/env node
/**
 * Comprueba que al cambiar un JS principal del frontend sube `CACHE_NAME`
 * en `src/sw.js`. Sin subida, el service worker puede servir una versión
 * antigua del archivo a los usuarios.
 *
 * Uso:
 *   node scripts/check-cache-bump.mjs            # compara con origin/main
 *   CACHE_BASE_REF=HEAD~1 node scripts/check-cache-bump.mjs
 *
 * Código de salida: 0 correcto o no aplica · 1 falta subir la versión.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ARCHIVOS_CACHE = [
  'src/js/dashboard.js',
  'src/js/app.js',
  'src/js/api.js',
  'src/js/auth.js',
  'src/js/pwa.js',
  'src/js/push.js',
  'src/js/web.js',
  'src/js/publico.js'
];

/** ¿Alguno de los archivos cambiados obliga a subir la caché? */
export function requiereSubirCache(archivos) {
  return (Array.isArray(archivos) ? archivos : [])
    .map(f => String(f || '').replace(/\\/g, '/'))
    .some(f => ARCHIVOS_CACHE.includes(f));
}

/** Número de versión de `CACHE_NAME` en el texto de `src/sw.js`. */
export function versionCache(texto) {
  const m = String(texto || '').match(/CACHE_NAME\s*=\s*['"]gn-encuestas-v(\d+)['"]/);
  return m ? Number(m[1]) : null;
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function main() {
  const raiz = path.resolve(import.meta.dirname, '..');
  const base = process.env.CACHE_BASE_REF || 'origin/main';
  let cambiados;
  let swBase;
  try {
    cambiados = git(['-C', raiz, 'diff', '--name-only', base + '...HEAD']).split(/\r?\n/).filter(Boolean);
    swBase = git(['-C', raiz, 'show', base + ':src/sw.js']);
  } catch (e) {
    console.log('Comprobación de caché omitida: no se pudo leer la base ' + base + '.');
    return;
  }
  if (!requiereSubirCache(cambiados)) {
    console.log('Sin cambios en JS principal: no hace falta subir CACHE_NAME.');
    return;
  }
  const antes = versionCache(swBase);
  const ahora = versionCache(git(['-C', raiz, 'show', 'HEAD:src/sw.js']));
  if (antes !== null && ahora !== null && ahora > antes) {
    console.log('Correcto: CACHE_NAME sube de v' + antes + ' a v' + ahora + '.');
    return;
  }
  console.error('Falta subir CACHE_NAME en src/sw.js: se ha tocado JS principal (v' + antes + ' → v' + ahora + ').');
  process.exit(1);
}

const ejecutadoDirectamente = (() => {
  try {
    return !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch (e) {
    return false;
  }
})();

if (ejecutadoDirectamente) main();
