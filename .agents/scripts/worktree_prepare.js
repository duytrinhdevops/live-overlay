// Chuan bi git worktree: tao junction node_modules tro ve repo chinh. Chay: node scripts/worktree_prepare.js <worktree>
'use strict';
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const wt = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || process.cwd());
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
const root = path.resolve(git(wt, 'rev-parse', '--show-toplevel'));
const main = path.resolve(path.dirname(path.resolve(root, git(root, 'rev-parse', '--git-common-dir'))));
if (root.toLowerCase() === main.toLowerCase()) { console.error('Day la repo chinh, dung.'); process.exit(1); }
const nm = path.join(root, 'node_modules');
if (!fs.existsSync(nm)) { fs.symlinkSync(path.join(main, 'node_modules'), nm, 'junction'); console.log('da tao junction node_modules'); }
