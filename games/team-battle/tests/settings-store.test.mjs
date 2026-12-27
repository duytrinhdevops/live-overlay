import assert from 'node:assert/strict';
import { createSettingsStore } from '../src/core/settingsStore.js';
import { createDefaultSettings, sanitizeSettings } from '../src/core/giftRules.js';

function createMemoryStorage(initial = null) {
  let saved = initial;
  return {
    get saved() {
      return saved;
    },
    set saved(value) {
      saved = value;
    },
    async loadData() {
      return saved;
    },
    async saveData(obj) {
      saved = obj;
    },
  };
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('load khi chưa có dữ liệu trả về mặc định 6 quy tắc', async () => {
  const storage = createMemoryStorage();
  const store = createSettingsStore(storage);
  const settings = await store.load();
  assert.equal(settings.rules.length, 6);
  assert.deepEqual(settings, createDefaultSettings());
});

test('load với giftSettings tuỳ biến trả đúng dữ liệu đã sanitize', async () => {
  const custom = sanitizeSettings({
    rules: [{ giftId: '5655', action: 'slow_blue' }],
    fallbackTiers: false,
  });
  const storage = createMemoryStorage({ wins: [2], allTime: [9], giftSettings: custom });
  const store = createSettingsStore(storage);
  const settings = await store.load();
  assert.deepEqual(settings, custom);
});

test('load với giftSettings hỏng sanitize ra mặc định', async () => {
  const storage = createMemoryStorage({ giftSettings: 'hỏng' });
  const store = createSettingsStore(storage);
  const settings = await store.load();
  assert.deepEqual(settings, createDefaultSettings());
});

test('getSettings giữ cùng tham chiếu trước và sau load/setSettings', async () => {
  const storage = createMemoryStorage({ wins: [4], allTime: [] });
  const store = createSettingsStore(storage);
  const before = store.getSettings();
  await store.load();
  assert.equal(store.getSettings(), before);
  await store.setSettings(sanitizeSettings({ rules: [], fallbackTiers: false }));
  assert.equal(store.getSettings(), before);
  assert.equal(before.rules.length, 0);
  assert.equal(before.fallbackTiers, false);
});

test('setSettings lưu giftSettings và giữ wins/allTime có sẵn', async () => {
  const doc = { wins: [1, 2], allTime: [7], giftSettings: { rules: [], fallbackTiers: false } };
  const storage = createMemoryStorage(doc);
  const store = createSettingsStore(storage);
  await store.load();
  const next = sanitizeSettings({ rules: [{ giftId: '9999', action: 'monster_blue' }], fallbackTiers: true });
  const result = await store.setSettings(next);
  assert.deepEqual(result, store.getSettings());
  assert.deepEqual(storage.saved.wins, [1, 2]);
  assert.deepEqual(storage.saved.allTime, [7]);
  assert.deepEqual(storage.saved.giftSettings, next);
  assert.notEqual(storage.saved.giftSettings, next);
  assert.notEqual(storage.saved.giftSettings.rules[0], next.rules[0]);
});

test('matchStorage.saveData giữ giftSettings và ghi cả wins/allTime', async () => {
  const initial = { giftSettings: sanitizeSettings({ rules: [{ giftId: '5269', action: 'monster_red' }], fallbackTiers: false }) };
  const storage = createMemoryStorage(initial);
  const store = createSettingsStore(storage);
  await store.load();
  await store.matchStorage.saveData({ wins: [1, 2], allTime: [] });
  assert.deepEqual(storage.saved.wins, [1, 2]);
  assert.deepEqual(storage.saved.allTime, []);
  assert.deepEqual(storage.saved.giftSettings, initial.giftSettings);
});

test('matchStorage.saveData không cho giftSettings ghi đè', async () => {
  const initial = { giftSettings: sanitizeSettings({ rules: [], fallbackTiers: false }) };
  const storage = createMemoryStorage(initial);
  const store = createSettingsStore(storage);
  await store.load();
  await store.matchStorage.saveData({ giftSettings: 'xấu' });
  assert.deepEqual(storage.saved.giftSettings, initial.giftSettings);
});

test('matchStorage.loadData trả wins/allTime nhưng không có giftSettings', async () => {
  const storage = createMemoryStorage({ wins: [5], allTime: [6], giftSettings: createDefaultSettings() });
  const store = createSettingsStore(storage);
  await store.load();
  const data = await store.matchStorage.loadData();
  assert.deepEqual(data, { wins: [5], allTime: [6] });
  assert.equal('giftSettings' in data, false);
});

test('storage.saveData ném lỗi thì setSettings không ném', async () => {
  let shouldFail = false;
  const storage = {
    async loadData() {
      return {};
    },
    async saveData() {
      if (shouldFail) throw new Error('lỗi lưu');
    },
  };
  const store = createSettingsStore(storage);
  await store.load();
  shouldFail = true;
  await assert.doesNotReject(() => store.setSettings(createDefaultSettings()));
  await assert.doesNotReject(() => store.matchStorage.saveData({ wins: [1] }));
});

let failed = 0;
for (const { name, fn } of tests) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(error);
  }
}
if (failed > 0) process.exit(1);
