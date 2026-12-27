import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  GAME_ID_RE,
  USERNAME_RE,
  LAUNCHER_VIEW,
  GAME_MIN,
  isValidGameId,
  sanitizeHubSettings,
  clampGameView,
  createGameStorages,
  createHubSettingsStore,
  isAppUrl
} from '../electron/hub-ipc.js';

async function main() {
  assert.equal(GAME_ID_RE.test('team-battle'), true);
  assert.equal(USERNAME_RE.test('user.name_1'), true);
  assert.equal(isValidGameId('team-battle'), true);
  assert.equal(isValidGameId('../x'), false);
  assert.equal(isValidGameId('ABC'), false);

  assert.deepEqual(sanitizeHubSettings({ tiktokUsername: '  @User.Name_1  ', lastGameId: 'team-battle' }), {
    tiktokUsername: 'User.Name_1',
    lastGameId: 'team-battle'
  });
  assert.deepEqual(sanitizeHubSettings({ tiktokUsername: 'x', lastGameId: '../x' }), {
    tiktokUsername: '',
    lastGameId: ''
  });
  assert.deepEqual(sanitizeHubSettings(null), { tiktokUsername: '', lastGameId: '' });

  assert.deepEqual(LAUNCHER_VIEW, { width: 1100, height: 720, minWidth: 900, minHeight: 600 });
  assert.deepEqual(GAME_MIN, { width: 270, height: 480 });
  assert.deepEqual(clampGameView({ width: 540, height: 960 }), { width: 540, height: 960 });
  assert.deepEqual(clampGameView({ width: 100, height: 100 }), { width: 270, height: 480 });
  assert.deepEqual(clampGameView({ width: 5000, height: 5000 }), { width: 1920, height: 1920 });
  assert.deepEqual(clampGameView({ width: 800, height: 600 }), { width: 800, height: 600 });
  assert.deepEqual(clampGameView(null), { width: 540, height: 960 });
  assert.deepEqual(clampGameView({ width: NaN, height: 500 }), { width: 540, height: 960 });

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dt-hub-ipc-'));
  try {
    const storages = createGameStorages(tempDir);
    assert.equal(await storages.load('../x'), null);
    await assert.rejects(
      () => storages.save('../x', { ok: true }),
      (err) => err instanceof TypeError && err.message === 'gameId không hợp lệ'
    );
    await storages.save('team-battle', { score: 7 });
    assert.deepEqual(await storages.load('team-battle'), { score: 7 });
    assert.deepEqual(JSON.parse(await fs.readFile(path.join(tempDir, 'games', 'team-battle.json'), 'utf8')), {
      score: 7
    });
    await storages.save('other-game', { score: 9 });
    assert.deepEqual(await storages.load('other-game'), { score: 9 });

    const settings = createHubSettingsStore(tempDir);
    assert.deepEqual(await settings.load(), { tiktokUsername: '', lastGameId: '' });
    await settings.save({ tiktokUsername: ' @Live_User ', lastGameId: 'team-battle' });
    assert.deepEqual(await settings.load(), { tiktokUsername: 'Live_User', lastGameId: 'team-battle' });

    const appRoot = path.join(tempDir, 'app');
    const inside = pathToFileURL(path.join(appRoot, 'pages', 'index.html')).href;
    const outside = pathToFileURL(path.join(tempDir, 'outside.html')).href;
    assert.equal(isAppUrl(inside, appRoot, 'http://localhost:5173'), true);
    assert.equal(isAppUrl(outside, appRoot, 'http://localhost:5173'), false);
    assert.equal(isAppUrl(`${pathToFileURL(appRoot).href}/../outside.html`, appRoot, ''), false);
    assert.equal(isAppUrl(pathToFileURL(path.join(appRoot, '..hidden')).href, appRoot, ''), true);
    assert.equal(isAppUrl('https://example.com/', appRoot, 'http://localhost:5173'), false);
    assert.equal(isAppUrl('http://localhost:5173/index.html', appRoot, 'http://localhost:5173'), true);
    assert.equal(isAppUrl('http://localhost:9999/index.html', appRoot, 'http://localhost:5173'), false);
    assert.equal(isAppUrl('http://localhost:5173/index.html', appRoot, ''), false);
    assert.equal(isAppUrl('not a url', appRoot, 'http://localhost:5173'), false);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
  console.log('hub-ipc tests passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
