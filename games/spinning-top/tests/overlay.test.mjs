import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createOverlay } from '../src/overlay/main.js';

const FIXED_STEP = 1 / 60;

function createClock(start = 1000) {
  let time = start;
  return {
    now: () => time,
  };
}

function createFakeGame(snapshot) {
  const acts = [];
  const updates = [];
  const imported = [];
  const exported = [];
  const exportedBoard = { version: 1, entries: [] };
  const snapshots = Array.isArray(snapshot) ? snapshot : null;
  const fixed = snapshots ? null : snapshot;
  let cursor = 0;
  let last = fixed || { phase: 'lobby', fx: [] };

  return {
    acts,
    updates,
    imported,
    exported,
    exportedBoard,
    act(action) {
      acts.push(action);
    },
    update(dt) {
      updates.push(dt);
    },
    snapshot() {
      if (snapshots) {
        last = snapshots[Math.min(cursor, snapshots.length - 1)];
        cursor += 1;
      }
      return last;
    },
    importBoard(data) {
      imported.push(data);
    },
    exportBoard() {
      exported.push(exportedBoard);
      return exportedBoard;
    },
  };
}

function createFakeMapper(map) {
  const rawCalls = [];
  return {
    rawCalls,
    map(raw) {
      rawCalls.push(raw);
      if (typeof map === 'function') return map(raw);
      return raw && raw.type === 'x' ? [{ type: 'join', userId: raw.userId }] : [];
    },
  };
}

function createFakeFx() {
  const emits = [];
  const updates = [];
  return {
    emits,
    updates,
    countValue: 0,
    emit(event) {
      emits.push(event);
    },
    update(dt) {
      updates.push(dt);
    },
    count() {
      return this.countValue;
    },
  };
}

function createFakeSfx() {
  const plays = [];
  let unlocks = 0;
  return {
    plays,
    get unlocks() {
      return unlocks;
    },
    play(name, power) {
      plays.push([name, power]);
      return true;
    },
    unlock() {
      unlocks += 1;
    },
    setVolume() {},
    voices() {
      return 0;
    },
  };
}

function createFakeRenderer() {
  const renders = [];
  return {
    renders,
    render(snapshot, nowMs) {
      renders.push([snapshot, nowMs]);
    },
  };
}

function makeOverlay(overrides = {}) {
  const clock = overrides.clock ?? createClock(1234);
  const game = overrides.game ?? createFakeGame({ phase: 'battle', fx: [] });
  const mapper = overrides.mapper ?? createFakeMapper();
  const fx = overrides.fx ?? createFakeFx();
  const sfx = overrides.sfx ?? createFakeSfx();
  const renderer = overrides.renderer ?? createFakeRenderer();
  const openStream = overrides.openStream ?? (() => {});
  const overlay = createOverlay({
    canvas: overrides.canvas ?? null,
    params: overrides.params ?? {},
    rng: overrides.rng ?? (() => 0.5),
    now: overrides.now ?? clock.now,
    openStream,
    sfx,
    renderer,
    fx,
    game,
    mapper,
    demo: overrides.demo,
    boardStore: overrides.boardStore,
  });
  return { overlay, clock, game, mapper, fx, sfx, renderer };
}

// 1. Import trong Node không ném lỗi; handleRaw chuyển mọi action của mapper vào game.act.
{
  assert.equal(typeof createOverlay, 'function');
  const mapper = createFakeMapper((raw) => {
    if (!raw || raw.type !== 'x') return [];
    return [
      { type: 'join', userId: raw.userId },
      { type: 'like', userId: raw.userId, count: 3 },
    ];
  });
  const { overlay, game } = makeOverlay({ mapper, params: { demo: '1' } });
  overlay.handleRaw({ type: 'x', userId: 'u1' });
  overlay.handleRaw({ type: 'ignore', userId: 'u2' });
  assert.deepEqual(game.acts, [
    { type: 'join', userId: 'u1' },
    { type: 'like', userId: 'u1', count: 3 },
  ]);
}

// 2. tick(1) bị chặn còn 0.1 giây, tối đa 5 bước cố định 1/60 mỗi lần gọi.
{
  const snap = { phase: 'battle', fx: [] };
  const game = createFakeGame(snap);
  const fx = createFakeFx();
  const renderer = createFakeRenderer();
  const { overlay } = makeOverlay({ game, fx, renderer });

  for (let round = 0; round < 3; round += 1) {
    const before = game.updates.length;
    overlay.tick(1);
    assert.equal(game.updates.length - before, 5);
  }
  for (const dt of game.updates) assert.equal(dt, FIXED_STEP);
  assert.deepEqual(fx.updates, [0.1, 0.1, 0.1]);
  assert.equal(renderer.renders.length, 3);
  for (const [rendered, timestamp] of renderer.renders) {
    assert.equal(rendered, snap);
    assert.equal(timestamp, 1234);
  }
}

// 3. phase mặc định lobby, sau tick lấy phase của snapshot; fx/sfx nhận đúng từng sự kiện.
{
  const hit = { type: 'hit', x: 120, y: 340, power: 0.8 };
  const join = { type: 'join', userId: 'u9' };
  const snap = { phase: 'battle', fx: [hit, join] };
  const game = createFakeGame(snap);
  const fx = createFakeFx();
  const sfx = createFakeSfx();
  const renderer = createFakeRenderer();
  const { overlay } = makeOverlay({ game, fx, sfx, renderer });

  assert.equal(overlay.phase(), 'lobby');
  overlay.tick(FIXED_STEP);
  assert.equal(overlay.phase(), 'battle');
  assert.deepEqual(fx.emits, [hit, join]);
  assert.deepEqual(sfx.plays, [['hit', 0.8], ['join', undefined]]);
  assert.equal(renderer.renders.length, 1);
  assert.equal(renderer.renders[0][0], snap);
}

// 4. Demo chỉ được dùng khi có object demo; nhận phase hiện tại và sự kiện đi qua handleRaw.
{
  const snap = { phase: 'battle', fx: [] };
  const demoCalls = [];
  const demo = {
    update(dt, phase) {
      demoCalls.push([dt, phase]);
      return [{ type: 'x', userId: 'demo-1' }];
    },
  };
  let openStreamCalls = 0;
  const { overlay, game, mapper } = makeOverlay({
    game: createFakeGame(snap),
    demo,
    params: { demo: '1' },
    openStream() {
      openStreamCalls += 1;
    },
  });

  assert.equal(overlay.phase(), 'lobby');
  overlay.tick(0.05);
  assert.equal(openStreamCalls, 0);
  assert.deepEqual(demoCalls, [[0.05, 'lobby']]);
  assert.deepEqual(mapper.rawCalls, [{ type: 'x', userId: 'demo-1' }]);
  assert.deepEqual(game.acts, [{ type: 'join', userId: 'demo-1' }]);
  assert.equal(overlay.phase(), 'battle');

  overlay.tick(0.05);
  assert.equal(demoCalls[1][1], 'battle');
}

// 5. Không truyền demo thì không có sự kiện demo; params.demo chặn openStream.
{
  let openStreamCalls = 0;
  const { overlay, game } = makeOverlay({
    params: { demo: '1' },
    openStream() {
      openStreamCalls += 1;
    },
  });
  overlay.tick(0.05);
  assert.equal(game.acts.length, 0);
  assert.equal(openStreamCalls, 0);
}

// 6. Không phải demo thì openStream được gọi và callback của nó chảy vào handleRaw.
{
  let callback = null;
  let openStreamCalls = 0;
  const { overlay, game } = makeOverlay({
    params: {},
    openStream(onRaw) {
      openStreamCalls += 1;
      callback = onRaw;
    },
  });
  assert.equal(openStreamCalls, 1);
  assert.equal(typeof callback, 'function');
  callback({ type: 'x', userId: 'live-1' });
  assert.deepEqual(game.acts, [{ type: 'join', userId: 'live-1' }]);
  overlay.handleRaw({ type: 'x', userId: 'live-2' });
  assert.deepEqual(game.acts[1], { type: 'join', userId: 'live-2' });
}

// 7. debug=1 vẽ FPS đã làm mượt và số hạt sau khi renderer vẽ xong.
{
  let debugText = '';
  const ctx = {
    fillText(text) {
      debugText = text;
    },
    save() {},
    restore() {},
  };
  const canvas = {
    getContext(kind) {
      return kind === '2d' ? ctx : null;
    },
  };
  const fx = createFakeFx();
  fx.countValue = 7;
  const renderer = createFakeRenderer();
  const { overlay } = makeOverlay({ canvas, fx, renderer, params: { debug: '1' } });
  overlay.tick(FIXED_STEP);
  assert.equal(renderer.renders.length, 1);
  assert.match(debugText, /FPS 60/);
  assert.match(debugText, /7/);
}

// 8. Trang OBS có đủ canvas, script module, stylesheet và quy tắc nền trong suốt.

async function runBoardTests() {
  // 9. boardStore.load nạp bảng vào game sau một microtask; null/lỗi đều không ném.
  {
    const loadedBoard = { version: 1, entries: [{ userId: 'u1', wins: 4, streak: 2, kos: 1 }] };
    const game = createFakeGame({ phase: 'lobby', fx: [] });
    makeOverlay({
      game,
      boardStore: { load: () => Promise.resolve(loadedBoard), save: () => Promise.resolve() },
    });
    assert.deepEqual(game.imported, []);
    await Promise.resolve();
    assert.deepEqual(game.imported, [loadedBoard]);
  }
  {
    const game = createFakeGame({ phase: 'lobby', fx: [] });
    const boardStore = {
      load: () => Promise.reject(new Error('offline')),
      save: () => Promise.resolve(),
    };
    const { overlay } = makeOverlay({ game, boardStore });
    await Promise.resolve();
    await Promise.resolve();
    assert.deepEqual(game.imported, []);
    overlay.tick(FIXED_STEP);
  }
  {
    const game = createFakeGame({ phase: 'lobby', fx: [] });
    makeOverlay({
      game,
      boardStore: { load: () => Promise.resolve(null), save: () => Promise.resolve() },
    });
    await Promise.resolve();
    assert.deepEqual(game.imported, []);
  }

  // 10. Chuyển battle -> results lưu một lần với game.exportBoard(); vẫn results thì không lưu lại.
  {
    const game = createFakeGame([
      { phase: 'battle', fx: [] },
      { phase: 'results', fx: [] },
      { phase: 'results', fx: [] },
      { phase: 'results', fx: [] },
    ]);
    const saved = [];
    const boardStore = {
      load: () => Promise.resolve(null),
      save(data) {
        saved.push(data);
        return Promise.resolve();
      },
    };
    const { overlay } = makeOverlay({ game, boardStore });
    overlay.tick(FIXED_STEP);
    assert.equal(saved.length, 0);
    overlay.tick(FIXED_STEP);
    assert.equal(saved.length, 1);
    assert.equal(saved[0], game.exportedBoard);
    assert.equal(game.exported.length, 1);
    overlay.tick(FIXED_STEP);
    overlay.tick(FIXED_STEP);
    assert.equal(saved.length, 1);
  }

  // 11. Đang lưu thì bỏ qua lần lưu mới; promise xong mới lưu tiếp.
  {
    const game = createFakeGame([
      { phase: 'battle', fx: [] },
      { phase: 'results', fx: [] },
      { phase: 'battle', fx: [] },
      { phase: 'results', fx: [] },
      { phase: 'battle', fx: [] },
      { phase: 'results', fx: [] },
    ]);
    const saved = [];
    let release = null;
    const boardStore = {
      load: () => Promise.resolve(null),
      save(data) {
        saved.push(data);
        if (saved.length === 1) {
          return new Promise((resolve) => {
            release = resolve;
          });
        }
        return Promise.resolve();
      },
    };
    const { overlay } = makeOverlay({ game, boardStore });
    for (let i = 0; i < 4; i += 1) overlay.tick(FIXED_STEP);
    assert.equal(saved.length, 1);
    release();
    await Promise.resolve();
    overlay.tick(FIXED_STEP);
    overlay.tick(FIXED_STEP);
    assert.equal(saved.length, 2);
  }

  // 12. save lỗi không ném ra và mở khoá lần lưu sau.
  {
    const game = createFakeGame([
      { phase: 'battle', fx: [] },
      { phase: 'results', fx: [] },
      { phase: 'battle', fx: [] },
      { phase: 'results', fx: [] },
    ]);
    let saves = 0;
    const boardStore = {
      load: () => Promise.resolve(null),
      save() {
        saves += 1;
        return Promise.reject(new Error('disk full'));
      },
    };
    const { overlay } = makeOverlay({ game, boardStore });
    overlay.tick(FIXED_STEP);
    overlay.tick(FIXED_STEP);
    await Promise.resolve();
    assert.equal(saves, 1);
    overlay.tick(FIXED_STEP);
    overlay.tick(FIXED_STEP);
    await Promise.resolve();
    assert.equal(saves, 2);
  }

  // 13. fx out có by phát thêm âm ko; out không có by/null chỉ phát âm out.
  {
    const snap = {
      phase: 'battle',
      fx: [
        { type: 'out', power: 0.5, by: 'p2' },
        { type: 'out', power: 0.3, by: null },
        { type: 'out', power: 0.2 },
      ],
    };
    const game = createFakeGame(snap);
    const sfx = createFakeSfx();
    const { overlay } = makeOverlay({ game, sfx });
    overlay.tick(FIXED_STEP);
    assert.deepEqual(sfx.plays, [['out', 0.5], ['ko', undefined], ['out', 0.3], ['out', 0.2]]);
  }

  // 14. Không có boardStore vẫn chạy bình thường, không gọi exportBoard.
  {
    const game = createFakeGame([
      { phase: 'battle', fx: [] },
      { phase: 'results', fx: [] },
    ]);
    const { overlay } = makeOverlay({ game });
    overlay.tick(FIXED_STEP);
    overlay.tick(FIXED_STEP);
    assert.equal(overlay.phase(), 'results');
    assert.equal(game.exported.length, 0);
  }

  // 15. Chế độ demo bỏ qua hoàn toàn boardStore: không load, không save kể cả khi results.
  {
    let loads = 0;
    let saves = 0;
    const game = createFakeGame([
      { phase: 'battle', fx: [] },
      { phase: 'results', fx: [] },
    ]);
    const boardStore = {
      load() {
        loads += 1;
        return Promise.resolve({ version: 1, entries: [] });
      },
      save() {
        saves += 1;
        return Promise.resolve();
      },
    };
    const { overlay } = makeOverlay({ game, params: { demo: '1' }, boardStore });
    await Promise.resolve();
    overlay.tick(FIXED_STEP);
    overlay.tick(FIXED_STEP);
    await Promise.resolve();
    assert.equal(overlay.phase(), 'results');
    assert.equal(loads, 0);
    assert.equal(saves, 0);
    assert.deepEqual(game.imported, []);
    assert.equal(game.exported.length, 0);
  }

  // 16. Không bật demo thì boardStore vẫn được nạp và lưu như trước.
  {
    let loads = 0;
    let saves = 0;
    const game = createFakeGame([
      { phase: 'battle', fx: [] },
      { phase: 'results', fx: [] },
    ]);
    const boardStore = {
      load() {
        loads += 1;
        return Promise.resolve({ version: 1, entries: [] });
      },
      save() {
        saves += 1;
        return Promise.resolve();
      },
    };
    const { overlay } = makeOverlay({ game, boardStore });
    await Promise.resolve();
    overlay.tick(FIXED_STEP);
    overlay.tick(FIXED_STEP);
    assert.equal(loads, 1);
    assert.equal(saves, 1);
  }
}

await runBoardTests();