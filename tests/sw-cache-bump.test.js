'use strict';
/**
 * Comprobación de subida de CACHE_NAME (`scripts/check-cache-bump.mjs`).
 * Si se cambia un JS principal del frontend, el service worker debe cambiar
 * de versión para no servir código antiguo.
 */
const { test } = require('node:test');
const assert = require('node:assert');

let mod;
async function modulo() {
  return (mod ||= await import('../scripts/check-cache-bump.mjs'));
}

test('requiereSubirCache detecta los JS principales', async () => {
  const { requiereSubirCache } = await modulo();
  assert.equal(requiereSubirCache(['src/js/web.js']), true);
  assert.equal(requiereSubirCache(['src/js/dashboard.js', 'README.md']), true);
  assert.equal(requiereSubirCache(['src\\js\\web.js']), true);
  assert.equal(requiereSubirCache(['README.md', 'src/css/main.css']), false);
  assert.equal(requiereSubirCache([]), false);
  assert.equal(requiereSubirCache(null), false);
});

test('versionCache lee el número de versión', async () => {
  const { versionCache } = await modulo();
  assert.equal(versionCache("const CACHE_NAME = 'gn-encuestas-v1097';"), 1097);
  assert.equal(versionCache('sin versión'), null);
  assert.equal(versionCache(''), null);
});
