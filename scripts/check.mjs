// Kiem tra cu phap moi file .js/.mjs/.cjs trong src, electron, scripts, tests, games (node --check).
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
const out = [];
const walk = d => { try { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : /\.(m|c)?js$/.test(n) && out.push(p); } } catch {} };
['src', 'electron', 'scripts', 'tests', 'games'].forEach(walk);
let bad = 0;
for (const f of out) { const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' }); if (r.status) { bad++; console.error('FAIL', f, r.stderr); } }
console.log(`checked ${out.length} files, ${bad} loi`);
process.exit(bad ? 1 : 0);
