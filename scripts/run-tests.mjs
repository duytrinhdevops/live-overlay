// Chay moi tests/*.test.mjs cua app va games/*/tests/*.test.mjs (khong can server, khong can mang).
import { existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const dirs = ['tests'];
if (existsSync('games')) for (const g of readdirSync('games')) if (existsSync(`games/${g}/tests`)) dirs.push(`games/${g}/tests`);
if (existsSync('games/_shared/audio/tests')) dirs.push('games/_shared/audio/tests');
const files = dirs.flatMap(d => readdirSync(d).filter(f => f.endsWith('.test.mjs')).map(f => `${d}/${f}`));
let bad = 0;
for (const f of files) { const r = spawnSync(process.execPath, [f], { encoding: 'utf8' }); const ok = r.status === 0; if (!ok) bad++; console.log((ok ? '[PASS] ' : '[FAIL] ') + f); if (!ok) console.log((r.stdout + r.stderr).split('\n').slice(-8).join('\n')); }
console.log(`${files.length - bad}/${files.length} pass`);
process.exit(bad ? 1 : 0);
