'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SCRIPT = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', 'firma-redirect.js'), 'utf8');

function ejecutar(hostname, search) {
  const destino = [];
  const contexto = {
    URLSearchParams,
    window: {
      location: {
        hostname,
        search,
        replace(url) { destino.push(url); }
      }
    }
  };
  vm.createContext(contexto);
  vm.runInContext(SCRIPT, contexto, { filename: 'firma-redirect.js' });
  return destino;
}

test('firma.html redirige al flujo nuevo solo en produccion', () => {
  assert.deepEqual(ejecutar('gn-admin.github.io', '?token=abc123'), [
    'https://www.gruponebak.net/firma-contrato/?token=abc123'
  ]);
  assert.deepEqual(ejecutar('www.gruponebak.net', '?token=abc123'), [
    'https://www.gruponebak.net/firma-contrato/?token=abc123'
  ]);
  assert.deepEqual(ejecutar('127.0.0.1', '?token=abc123'), []);
  assert.deepEqual(ejecutar('localhost', '?token=abc123'), []);
});

test('firma.html sin token no redirige aunque sea produccion', () => {
  assert.deepEqual(ejecutar('gn-admin.github.io', ''), []);
  assert.deepEqual(ejecutar('gn-admin.github.io', '?otro=1'), []);
});

test('el token se codifica en la URL de destino', () => {
  assert.deepEqual(ejecutar('gn-admin.github.io', '?token=a%2Fb%20c'), [
    'https://www.gruponebak.net/firma-contrato/?token=a%2Fb%20c'
  ]);
});
