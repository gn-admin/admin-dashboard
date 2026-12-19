#!/usr/bin/env node
/**
 * Decide qué tests tocar según los archivos cambiados.
 *
 *   node scripts/tests-de-cambios.mjs [--estricto] [--staged]
 *
 * Reglas: tests/REGLAS_TESTS.md y tests/REGISTRO_TESTS.json.
 * Si el cambio no necesita tests, lo dice y no ejecuta nada.
 * Con --estricto falla si falta la nota en docs/cambios/ o si un archivo no
 * tiene entrada en el registro.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/REGISTRO_TESTS.json'), 'utf8'));
const estricto = process.argv.includes('--estricto');
const staged = process.argv.includes('--staged');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();

const cambios = git('diff', ...(staged ? ['--cached'] : []), '--name-only').split(/\r?\n/).filter(Boolean);
const nuevos = staged ? [] : git('ls-files', '--others', '--exclude-standard').split(/\r?\n/).filter(Boolean);
const todo = [...new Set([...cambios, ...nuevos])];

const esNota = (f) => f.startsWith('docs/cambios/') && f.endsWith('.md') && !f.endsWith('_PLANTILLA.md');
const tocaCodigo = todo.some((f) => f.startsWith('src/') || f.startsWith('scripts/'));
const soloDocs = todo.every((f) => f.endsWith('.md')) && !tocaCodigo;
const mdCambio = todo.some(esNota);

if (!todo.length) {
  console.log('REGISTRO: sin cambios sin commit. No se ejecuta nada.');
  process.exit(0);
}
if (soloDocs && !mdCambio) {
  console.log('REGISTRO: solo documentación. No necesita tests.');
  process.exit(0);
}
if (!mdCambio) {
  const msg = 'Falta la nota en docs/cambios/ (copia _PLANTILLA.md).';
  if (estricto) { console.error(msg); process.exit(1); }
  console.log('AVISO: ' + msg);
  process.exit(0);
}

const tests = new Set();
const visual = new Set();
const manual = [];
for (const f of todo) {
  if (f.startsWith('docs/') || f === 'tests/REGISTRO_TESTS.json' || f.startsWith('.github/')) continue;
  if (f.startsWith('tests/')) {
    const base = path.basename(f);
    if (/\.test\.js$/.test(base) && fs.existsSync(path.join(ROOT, 'tests', base))) tests.add(base);
    continue;
  }
  const entrada = reg.porArchivo[f]
    || reg.porPrefijo[f]
    || reg.porPatron?.find((p) => new RegExp(p.patron).test(f))?.entrada;
  if (!entrada) {
    const msg = `Sin entrada en tests/REGISTRO_TESTS.json: ${f}`;
    if (estricto) { console.error(msg); process.exit(1); }
    console.log('AVISO: ' + msg);
    continue;
  }
  (entrada.tests || []).forEach((t) => tests.add(t));
  (entrada.visual || []).forEach((v) => visual.add(v));
  const ms = Array.isArray(entrada.manual) ? entrada.manual : (entrada.manual ? [entrada.manual] : []);
  ms.forEach((m) => manual.push(m + ' [' + f + ']'));
}

console.log('REGISTRO: ' + todo.length + ' archivo(s) cambiado(s). Tests automáticos: ' + tests.size + '.');
tests.forEach((t) => console.log('  - tests/' + t));
if (visual.size) console.log('Pendiente visual: ' + [...visual].join(', '));
if (manual.length) console.log('Pendiente manual: ' + manual.join(' | '));
if (!tests.size) {
  console.log('REGISTRO: ningún test automático aplica. Anotarlo en docs/cambios/ y no repetir npm test.');
  process.exit(0);
}
const archivos = [...tests].map((t) => path.join(ROOT, 'tests', t)).filter((p) => fs.existsSync(p));
const r = spawnSync(process.execPath, ['--test', ...archivos], { cwd: ROOT, stdio: 'inherit' });
process.exit(r.status ?? 1);
