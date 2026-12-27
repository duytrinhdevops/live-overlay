import assert from 'node:assert/strict';
import { createGameContext } from '../src/hub/context.js';

async function run() {
  const calls = [];
  const emitted = [];
  const api = {
    tiktok: {
      connect: (value) => calls.push(['connect', value]),
      disconnect: () => calls.push(['disconnect']),
      onEvent: (callback) => calls.push(['onEvent', callback]),
      onStatus: (callback) => calls.push(['onStatus', callback])
    },
    storage: {
      load: async (gameId) => {
        calls.push(['load', gameId]);
        return { enabled: true };
      },
      save: async (gameId, data) => {
        calls.push(['save', gameId, data]);
        return 'saved';
      }
    }
  };

  const context = createGameContext({ gameId: 'demo-game', api });
  assert.equal(context.gameId, 'demo-game');
  assert.deepEqual(context.brand, { name: 'Live Overlay', logoUrl: '' });

  const eventHandler = (event) => emitted.push(event);
  const statusHandler = (status) => emitted.push(status);
  context.bridge.connectTikTok('viewer');
  context.bridge.disconnectTikTok();
  context.bridge.onTikTokEvent(eventHandler);
  context.bridge.onTikTokStatus(statusHandler);
  assert.deepEqual(calls, [
    ['connect', 'viewer'],
    ['disconnect'],
    ['onEvent', eventHandler],
    ['onStatus', statusHandler]
  ]);

  const loadPromise = context.storage.loadData();
  assert.ok(loadPromise instanceof Promise);
  assert.deepEqual(await loadPromise, { enabled: true });

  const savePromise = context.storage.saveData({ enabled: false });
  assert.ok(savePromise instanceof Promise);
  assert.equal(await savePromise, 'saved');
  assert.deepEqual(calls.slice(-2), [
    ['load', 'demo-game'],
    ['save', 'demo-game', { enabled: false }]
  ]);

  let loginName = 'alice';
  let receivedUsername = null;
  let exitCount = 0;
  const settingsContext = createGameContext({
    gameId: 'settings',
    api: null,
    getUsername: () => loginName,
    setUsername: (value) => {
      receivedUsername = value;
      loginName = value;
    },
    exit: () => {
      exitCount += 1;
    }
  });
  assert.equal(settingsContext.settings.getUsername(), 'alice');
  settingsContext.settings.setUsername('bob');
  assert.equal(receivedUsername, 'bob');
  assert.equal(settingsContext.settings.getUsername(), 'bob');
  settingsContext.exit();
  assert.equal(exitCount, 1);

  const emptyContext = createGameContext({ gameId: 'empty', api: null });
  assert.equal(emptyContext.bridge, null);
  assert.equal(emptyContext.settings.getUsername(), '');
  assert.doesNotThrow(() => emptyContext.exit());
  assert.equal(typeof emptyContext.settings.setUsername, 'function');

  const stored = new Map();
  const webStorage = {
    getItem: (key) => (stored.has(key) ? stored.get(key) : null),
    setItem: (key, value) => stored.set(key, value)
  };
  const fallbackContext = createGameContext({ gameId: 'offline', api: null, storage: webStorage });
  const initialLoad = fallbackContext.storage.loadData();
  assert.ok(initialLoad instanceof Promise);
  assert.equal(await initialLoad, null);

  const data = { round: 4, team: 'red' };
  const fallbackSave = fallbackContext.storage.saveData(data);
  assert.ok(fallbackSave instanceof Promise);
  await fallbackSave;
  assert.equal(stored.has('dt.offline.data'), true);
  assert.deepEqual(await fallbackContext.storage.loadData(), data);

  stored.set('dt.offline.data', '{broken json');
  assert.equal(await fallbackContext.storage.loadData(), null);

  const throwingStorage = {
    getItem: () => {
      throw new Error('read failed');
    },
    setItem: () => {
      throw new Error('write failed');
    }
  };
  const throwingContext = createGameContext({ gameId: 'offline', api: null, storage: throwingStorage });
  assert.equal(await throwingContext.storage.loadData(), null);
  await throwingContext.storage.saveData({ any: 'value' });

  for (const invalidGameId of ['', 'UPPER', 'has space', 'a'.repeat(33), 'a_b', null]) {
    assert.throws(
      () => createGameContext({ gameId: invalidGameId, api: null }),
      /gameId không hợp lệ/
    );
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
