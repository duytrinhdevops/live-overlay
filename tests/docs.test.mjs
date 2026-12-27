import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

try {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const credits = readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8');

  for (const text of ['Live Overlay', 'Sân khấu hai phe 3D', 'Bi lăn', 'Phố thành 3D', 'SmartScreen', 'ADD-A-GAME', 'offline']) {
    assert.ok(readme.includes(text), `README thiếu: ${text}`);
  }

  for (const text of ['MIT', 'tiktok-live-connector', 'AGPL', 'games/team-battle/CREDITS.md', 'Không liên kết với TikTok']) {
    assert.ok(credits.includes(text), `CREDITS thiếu: ${text}`);
  }

  assert.ok(!readme.includes('sắp ra mắt'), 'README còn sắp ra mắt');
  assert.ok(!readme.includes('TODO'), 'README còn TODO');
  assert.ok(!credits.includes('TODO'), 'CREDITS còn TODO');
  console.log('docs.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
