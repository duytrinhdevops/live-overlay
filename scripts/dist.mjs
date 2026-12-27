// Đóng gói bản cài. Khi package.json có "repoUrl" thì bật cập nhật qua GitHub Releases.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseRepo } from '../electron/repo.js';

const { repoUrl } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const repo = parseRepo(repoUrl);
const args = ['electron-builder', '--win', 'nsis', '--publish', 'never'];
if (repo) args.push('-c.publish.provider=github', `-c.publish.owner=${repo.owner}`, `-c.publish.repo=${repo.repo}`);
const run = spawnSync('npx', args, { stdio: 'inherit', shell: true });
process.exit(run.status ?? 1);
