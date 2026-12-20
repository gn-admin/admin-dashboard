import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';

const dirs = ['src/js', 'scripts'];
let failed = 0;
for (const d of dirs) {
  for (const f of readdirSync(d)) {
    if (!f.endsWith('.js') && !f.endsWith('.mjs')) continue;
    const p = join(d, f);
    if (!statSync(p).isFile()) continue;
    try {
      execSync('node --check ' + JSON.stringify(p), { stdio: 'pipe' });
      console.log('OK  ' + p);
    } catch (e) {
      failed++;
      console.error('FAIL ' + p);
      console.error(String(e.stderr || e.stdout || e.message));
    }
  }
}
if (failed) {
  console.error(failed + ' archivo(s) con error de sintaxis');
  process.exit(1);
}
console.log('Lint (sintaxis) OK');
