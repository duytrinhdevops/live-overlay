import assert from 'node:assert/strict';
import { sanitizeHubSettings, createSettingsClient } from '../src/hub/settingsClient.js';

function createStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    }
  };
}

async function run(name, fn) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    console.error(error);
    process.exit(1);
  }
}

await run('sanitizeHubSettings', () => {
  assert.deepEqual(
    sanitizeHubSettings({ tiktokUsername: 'Abc_12.3', lastGameId: 'team-battle' }),
    { tiktokUsername: 'Abc_12.3', lastGameId: 'team-battle' }
  );
  assert.deepEqual(
    sanitizeHubSettings({ tiktokUsername: ' @abc ', lastGameId: 'team-battle' }),
    { tiktokUsername: 'abc', lastGameId: 'team-battle' }
  );
  assert.deepEqual(
    sanitizeHubSettings({ tiktokUsername: 'a', lastGameId: 'team battle' }),
    { tiktokUsername: '', lastGameId: '' }
  );
  assert.deepEqual(
    sanitizeHubSettings({ tiktokUsername: 'abc$', lastGameId: 'Team_Battle' }),
    { tiktokUsername: '', lastGameId: '' }
  );
  assert.deepEqual(
    sanitizeHubSettings({ tiktokUsername: 'a'.repeat(25), lastGameId: 'a'.repeat(33) }),
    { tiktokUsername: '', lastGameId: '' }
  );
  assert.deepEqual(sanitizeHubSettings(null), { tiktokUsername: '', lastGameId: '' });
  assert.deepEqual(sanitizeHubSettings('abc'), { tiktokUsername: '', lastGameId: '' });
  assert.deepEqual(sanitizeHubSettings([]), { tiktokUsername: '', lastGameId: '' });
});

await run('load qua api giả', async () => {
  const storage = createStorage();
  const api = {
    settings: {
      async load() {
        return { tiktokUsername: '@Valid_Name', lastGameId: 'tower-challenge' };
      }
    }
  };
  const client = createSettingsClient({ api, storage });
  assert.deepEqual(client.get(), { tiktokUsername: '', lastGameId: '' });
  assert.equal(client.getUsername(), '');

  const loaded = await client.load();
  assert.deepEqual(loaded, { tiktokUsername: 'Valid_Name', lastGameId: 'tower-challenge' });
  assert.deepEqual(client.get(), loaded);
  assert.notEqual(client.get(), loaded);
  assert.equal(storage.data.size, 0);
});

await run('load qua storage giả', async () => {
  const storage = createStorage({
    'dt.settings': JSON.stringify({ tiktokUsername: '@storage_user', lastGameId: 'bad-id!' })
  });
  const client = createSettingsClient({ api: null, storage });
  const loaded = await client.load();
  assert.deepEqual(loaded, { tiktokUsername: 'storage_user', lastGameId: '' });
  assert.equal(client.getUsername(), 'storage_user');
});

await run('load lỗi trả mặc định', async () => {
  const api = { settings: { async load() { throw new Error('load failed'); } } };
  const client = createSettingsClient({ api, storage: createStorage() });
  assert.deepEqual(await client.load(), { tiktokUsername: '', lastGameId: '' });
});

await run('save gộp và lưu qua api', async () => {
  let saved = null;
  const api = {
    settings: {
      async load() {
        return { tiktokUsername: 'old_user', lastGameId: 'old-game' };
      },
      async save(value) {
        saved = value;
      }
    }
  };
  const storage = createStorage();
  const client = createSettingsClient({ api, storage });
  await client.load();

  const result = await client.save({ lastGameId: 'new-game' });
  assert.deepEqual(result, { tiktokUsername: 'old_user', lastGameId: 'new-game' });
  assert.deepEqual(saved, result);
  assert.equal(storage.data.size, 0);
});

await run('save gộp và lưu qua storage', async () => {
  const storage = createStorage({
    'dt.settings': JSON.stringify({ tiktokUsername: 'old_user', lastGameId: 'old-game' })
  });
  const client = createSettingsClient({ api: null, storage });
  await client.load();

  const result = await client.save({ lastGameId: 'new-game' });
  assert.deepEqual(result, { tiktokUsername: 'old_user', lastGameId: 'new-game' });
  assert.deepEqual(JSON.parse(storage.getItem('dt.settings')), result);

  const renamed = await client.save({ tiktokUsername: '@fresh_user' });
  assert.deepEqual(renamed, { tiktokUsername: 'fresh_user', lastGameId: 'new-game' });
  assert.deepEqual(JSON.parse(storage.getItem('dt.settings')), renamed);
});

await run('setUsername cập nhật getUsername', async () => {
  let saved = null;
  const api = {
    settings: {
      async load() {
        return { tiktokUsername: '', lastGameId: '' };
      },
      async save(value) {
        saved = value;
      }
    }
  };
  const client = createSettingsClient({ api, storage: createStorage() });
  await client.load();

  assert.doesNotThrow(() => client.setUsername(' @new_user '));
  assert.equal(client.getUsername(), 'new_user');
  await Promise.resolve();
  assert.deepEqual(saved, { tiktokUsername: 'new_user', lastGameId: '' });
});

await run('setLastGame không ném lỗi khi lưu reject', async () => {
  const api = {
    settings: {
      async load() {
        return { tiktokUsername: 'keep_user', lastGameId: 'old-game' };
      },
      async save() {
        throw new Error('save failed');
      }
    }
  };
  const client = createSettingsClient({ api, storage: createStorage() });
  await client.load();

  await assert.doesNotReject(() => client.save({ lastGameId: 'new-game' }));
  assert.deepEqual(client.get(), { tiktokUsername: 'keep_user', lastGameId: 'new-game' });

  assert.doesNotThrow(() => client.setLastGame('latest-game'));
  assert.equal(client.get().lastGameId, 'latest-game');
  await new Promise((resolve) => setTimeout(resolve, 0));
});
