import assert from 'node:assert/strict';
import { ARENA, ITEM, MAGNET_PICKUP_MULT, MAGNET_PULL_RADIUS, MAGNET_PULL_SPEED, TOP_RADIUS } from '../src/core/config.js';
import { createItems } from '../src/core/items.js';

function makeRng(seed) {
  let state = seed >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0), state / 4294967296);
}

const arena = { ...ARENA };
const cfg = (over = {}) => ({ items: { enabled: true, spawnEverySec: 3, maxOnField: 3, ...over } });
const top = (x, y, over = {}) => ({ x, y, radius: TOP_RADIUS, alive: true, magnet: 0, ...over });
const ctxOf = (over = {}) => ({ arena, tops: [], settings: cfg(), onPickup() {}, ...over });
const spawnOnce = (items, ctx = ctxOf()) => { items.update(4, ctx); const snap = items.snapshot(); assert.equal(snap.length, 1); return snap[0]; };

// 1. Spawn bật/tắt, nhịp đầu ~3 giây và trần số lượng.
{
  const off = createItems({ rng: makeRng(11) });
  off.update(20, ctxOf({ settings: cfg({ enabled: false }) }));
  off.update(20, ctxOf({ settings: cfg({ maxOnField: 0 }) }));
  assert.equal(off.count(), 0);
  const timed = createItems({ rng: makeRng(12) });
  let firstAt = 0;
  for (let t = 0; t < 4 && !firstAt; t += 0.05) { timed.update(0.05, ctxOf()); if (timed.count()) firstAt = t + 0.05; }
  assert.ok(firstAt >= 2.4 - 1e-9 && firstAt <= 3.6 + 1e-9, `spawn lần đầu lúc ${firstAt}`);
  const capped = createItems({ rng: makeRng(13) });
  const capCtx = ctxOf({ settings: cfg({ spawnEverySec: 0.05, maxOnField: 50 }) });
  let maxSeen = 0;
  for (let i = 0; i < 200; i++) { capped.update(0.05, capCtx); maxSeen = Math.max(maxSeen, capped.count()); }
  assert.ok(maxSeen <= Math.min(50, ITEM.maxHard) && maxSeen === ITEM.maxHard);
}
// 2. Vị trí trong đĩa spawn và tránh top sống 1.5*TOP_RADIUS.
{
  const spawnCfg = cfg({ spawnEverySec: 0.01, maxOnField: 8 });
  const free = createItems({ rng: makeRng(21) });
  const maxRadius = arena.r * ITEM.spawnRadiusRatio;
  for (let i = 0; i < 200; i++) {
    const item = spawnOnce(free, ctxOf({ settings: spawnCfg }));
    assert.ok(Math.hypot(item.x - arena.cx, item.y - arena.cy) <= maxRadius + 1e-6);
    free.reset();
  }
  const guard = createItems({ rng: makeRng(22) });
  const tops = [top(arena.cx - 60, arena.cy), top(arena.cx + 60, arena.cy), top(arena.cx, arena.cy, { alive: false })];
  const guardCtx = ctxOf({ tops, settings: spawnCfg });
  let made = 0;
  for (let i = 0; i < 2000 && made < 200; i++) {
    guard.update(0.02, guardCtx);
    const [item] = guard.snapshot(); if (!item) continue;
    for (const t of tops) if (t.alive) assert.ok(Math.hypot(item.x - t.x, item.y - t.y) >= 1.5 * TOP_RADIUS - 1e-9);
    made++; guard.reset();
  }
  assert.equal(made, 200);
}
// 3. Tần suất loại theo trọng số ITEM.types.
{
  const items = createItems({ rng: makeRng(31) });
  const ctx = ctxOf({ settings: cfg({ spawnEverySec: 0.01, maxOnField: 1 }) });
  const counts = { heal: 0, shield: 0, boost: 0, magnet: 0, giant: 0 };
  for (let i = 0; i < 3000; i++) {
    items.reset(); items.update(0.02, ctx);
    const [item] = items.snapshot(); assert.ok(item); counts[item.type]++;
  }
  const total = ITEM.types.reduce((sum, entry) => sum + entry.weight, 0);
  assert.ok(counts.heal > counts.shield && counts.heal > counts.boost && counts.heal > counts.magnet && counts.heal > counts.giant);
  assert.ok(counts.giant < counts.magnet && counts.giant < counts.shield && counts.giant < counts.boost);
  assert.ok(Math.abs(counts.heal / 3000 - 3 / total) < 0.04 && Math.abs(counts.giant / 3000 - 1 / total) < 0.04);
}
// 4. Snapshot mới, hết hạn, ngoài arena thu nhỏ.
{
  const items = createItems({ rng: makeRng(41) });
  const first = spawnOnce(items);
  const off = ctxOf({ settings: cfg({ enabled: false }) });
  const snapA = items.snapshot(), snapB = items.snapshot();
  assert.notEqual(snapA, snapB); assert.notEqual(snapA[0], snapB[0]);
  assert.deepEqual(Object.keys(snapA[0]).sort(), ['id', 'left', 'life', 'type', 'x', 'y']);
  assert.equal(snapA[0].left, ITEM.ttl); assert.equal(snapA[0].life, 1);
  snapA[0].x = -9999;
  items.update(ITEM.ttl - 0.25, off);
  const [almost] = items.snapshot();
  assert.equal(almost.x, first.x); assert.ok(almost.left < ITEM.ttl && almost.left > 0 && almost.life > 0 && almost.life <= 1);
  items.update(0.25, off); assert.equal(items.count(), 0);
  items.reset(); const again = spawnOnce(items);
  const centerDist = Math.hypot(again.x - arena.cx, again.y - arena.cy);
  assert.ok(centerDist > 0);
  items.update(0.01, ctxOf({ arena: { ...arena, r: Math.max(0, centerDist - 1) }, settings: cfg({ enabled: false }) }));
  assert.equal(items.count(), 0);
}
// 5. Nhặt đúng tầm, một lần, top chết bỏ qua, mỗi top tối đa một vật phẩm.
{
  const items = createItems({ rng: makeRng(51) });
  const item = spawnOnce(items), calls = [], reach = TOP_RADIUS + ITEM.radius;
  const topA = top(item.x + reach - 0.01, item.y), topB = top(item.x + reach - 0.01, item.y);
  items.update(0.01, ctxOf({ tops: [topA, topB], settings: cfg({ enabled: false }), onPickup: (picked, t) => calls.push({ picked, t }) }));
  assert.equal(calls.length, 1); assert.equal(calls[0].t, topA); assert.equal(calls[0].picked.id, item.id); assert.equal(items.count(), 0);
  const deadItem = spawnOnce(items), deadCalls = [];
  items.update(0.01, ctxOf({ tops: [top(deadItem.x, deadItem.y, { alive: false })], settings: cfg({ enabled: false }), onPickup: (...a) => deadCalls.push(a) }));
  assert.equal(deadCalls.length, 0); assert.equal(items.count(), 1);
  items.reset();
  const manyCtx = ctxOf({ settings: cfg({ spawnEverySec: 0.01, maxOnField: 8 }) });
  items.update(0.02, manyCtx); items.update(0.02, manyCtx); assert.equal(items.count(), 2);
  const nearest = items.snapshot().reduce((a, b) => Math.hypot(b.x - arena.cx, b.y - arena.cy) < Math.hypot(a.x - arena.cx, a.y - arena.cy) ? b : a);
  const manyCalls = [];
  items.update(0.01, ctxOf({ tops: [top(arena.cx, arena.cy, { radius: arena.r })], settings: cfg({ enabled: false }), onPickup: (...a) => manyCalls.push(a) }));
  assert.equal(manyCalls.length, 1); assert.equal(manyCalls[0][0].id, nearest.id); assert.equal(items.count(), 1);
}
// 6. Nam châm nhặt xa gấp MAGNET_PICKUP_MULT và hút với MAGNET_PULL_SPEED.
{
  const items = createItems({ rng: makeRng(61) });
  const base = spawnOnce(items), reach = TOP_RADIUS + ITEM.radius, normalCalls = [];
  items.update(0.01, ctxOf({ tops: [top(base.x + reach + 1, base.y)], settings: cfg({ enabled: false }), onPickup: (...a) => normalCalls.push(a) }));
  assert.equal(normalCalls.length, 0); assert.equal(items.count(), 1);
  items.reset();
  const magItem = spawnOnce(items), magTop = top(magItem.x + reach + 1, magItem.y, { magnet: 1 }), magCalls = [];
  items.update(0.01, ctxOf({ tops: [magTop], settings: cfg({ enabled: false }), onPickup: (...a) => magCalls.push(a) }));
  assert.equal(magCalls.length, 1); assert.equal(magCalls[0][1], magTop); assert.equal(items.count(), 0);
  const pullItem = spawnOnce(items), pullTop = top(pullItem.x + 160, pullItem.y, { magnet: 1 });
  const magnetReach = reach * MAGNET_PICKUP_MULT, dt = 0.04;
  assert.ok(160 > magnetReach && 160 <= MAGNET_PULL_RADIUS);
  items.update(dt, ctxOf({ tops: [pullTop], settings: cfg({ enabled: false }) }));
  const [moved] = items.snapshot(), afterDist = Math.hypot(pullTop.x - moved.x, pullTop.y - moved.y);
  assert.equal(items.count(), 1); assert.ok(afterDist > magnetReach);
  assert.ok(Math.abs((160 - afterDist) - MAGNET_PULL_SPEED * dt) < 0.5);
}
// 7. Reset sạch và ctx rác không ném lỗi.
{
  const items = createItems({ rng: makeRng(71) });
  spawnOnce(items);
  const junk = [undefined, null, {}, { arena: null, tops: null, settings: null, onPickup: null }, { arena: { cx: 0, cy: 0, r: -1 }, tops: [null, {}], settings: { items: { enabled: true, spawnEverySec: 'x', maxOnField: 'x' } }, onPickup: 42 }];
  assert.doesNotThrow(() => { items.update(); for (const ctx of junk) items.update(0.1, ctx); });
  assert.equal(items.count(), 1); items.reset(); assert.equal(items.count(), 0); assert.deepEqual(items.snapshot(), []);
}