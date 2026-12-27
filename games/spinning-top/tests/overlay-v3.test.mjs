import assert from 'node:assert/strict';
import { createOverlay } from '../src/overlay/main.js';

const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

function createFakes() {
  const calls = { mapper: [], game: [] };
  const rawCalls = [];
  const game = {
    setSettings(value) {
      calls.game.push(value);
    },
    act() {},
    update() {},
    snapshot() {
      return { phase: 'lobby', fx: [] };
    },
  };
  const mapper = {
    setSettings(value) {
      calls.mapper.push(value);
    },
    map(raw) {
      rawCalls.push(raw);
      return [];
    },
  };
  return { calls, rawCalls, game, mapper };
}

function makeOverlay(overrides = {}) {
  const fakes = overrides.fakes ?? createFakes();
  const overlay = createOverlay({
    canvas: null,
    params: overrides.params ?? {},
    rng: () => 0.5,
    now: () => 1000,
    openStream: overrides.openStream ?? (() => {}),
    sfx: { play() {}, unlock() {} },
    renderer: { render() {} },
    fx: { emit() {}, update() {}, count: () => 0 },
    game: overrides.game ?? fakes.game,
    mapper: overrides.mapper ?? fakes.mapper,
    demo: overrides.demo,
    settingsStore: overrides.settingsStore,
  });
  return { overlay, ...fakes };
}

// 1. settingsStore.load trả object -> sau microtask cả mapper và game nhận settings.
{
  const settings = { punch: 1.1, items: { enabled: true } };
  const { calls } = makeOverlay({
    settingsStore: { load: () => Promise.resolve(settings) },
  });
  await flush();
  assert.deepEqual(calls.mapper, [settings]);
  assert.deepEqual(calls.game, [settings]);
}

// 2. load reject hoặc trả null: không ném lỗi và không gọi setSettings.
{
  const rejecting = makeOverlay({
    settingsStore: { load: () => Promise.reject(new Error('loi')) },
  });
  await flush();
  assert.deepEqual(rejecting.calls.mapper, []);
  assert.deepEqual(rejecting.calls.game, []);

  const empty = makeOverlay({
    settingsStore: { load: () => Promise.resolve(null) },
  });
  await flush();
  assert.deepEqual(empty.calls.mapper, []);
  assert.deepEqual(empty.calls.game, []);

  const throwing = makeOverlay({
    settingsStore: {
      load() {
        throw new Error('dong bo');
      },
    },
  });
  await flush();
  assert.deepEqual(throwing.calls.mapper, []);
  assert.deepEqual(throwing.calls.game, []);
}

// 3. Chế độ demo vẫn nạp cài đặt.
{
  const settings = { punch: 1.5 };
  const { calls } = makeOverlay({
    params: { demo: '1' },
    demo: { update: () => [] },
    settingsStore: { load: () => Promise.resolve(settings) },
  });
  await flush();
  assert.deepEqual(calls.mapper, [settings]);
  assert.deepEqual(calls.game, [settings]);
}

// 4. handleRaw config -> game.setSettings và vẫn chuyển raw sang mapper.map.
{
  const settings = { punch: 0.9 };
  const event = { type: 'config', settings };
  const { overlay, calls, rawCalls } = makeOverlay();
  overlay.handleRaw(event);
  assert.deepEqual(calls.game, [settings]);
  assert.equal(rawCalls.length, 1);
  assert.equal(rawCalls[0], event);
}

// 5. Sự kiện thường không gọi game.setSettings.
{
  const { overlay, calls, rawCalls } = makeOverlay();
  overlay.handleRaw({ type: 'chat', userId: 'u1', nickname: 'A', comment: 'hi' });
  overlay.handleRaw({ type: 'x' });
  assert.deepEqual(calls.game, []);
  assert.deepEqual(calls.mapper, []);
  assert.equal(rawCalls.length, 2);
}

// 6. Không truyền settingsStore vẫn chạy bình thường.
{
  const { overlay, calls, rawCalls } = makeOverlay();
  await flush();
  overlay.handleRaw({ type: 'x' });
  assert.deepEqual(calls.mapper, []);
  assert.deepEqual(calls.game, []);
  assert.equal(rawCalls.length, 1);
}
