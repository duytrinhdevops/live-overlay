// Đầu trận không rơi vật phẩm tăng tốc: muốn tăng tốc sớm phải tặng quà.
import assert from 'node:assert/strict';
import { createItems } from '../src/core/items.js';
import { ARENA, ITEM } from '../src/core/config.js';

function lcg(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const after = ITEM.types.find((entry) => entry.type === 'boost').after;
assert.equal(after, 30, 'boost mở khoá sau 30 giây');

function typesAt(elapsed) {
  const items = createItems({ rng: lcg(5) });
  const seen = new Set(); let spawned = 0;
  const settings = { items: { enabled: true, spawnEverySec: 3, maxOnField: 6 } };
  for (let i = 0; i < 400; i++) {
    items.update(4, { arena: ARENA, tops: [], settings, elapsed, onPickup() {} });
    for (const item of items.snapshot()) { seen.add(item.type); spawned += 1; }
    items.reset();
    items.update(0.001, { arena: ARENA, tops: [], settings, elapsed, onPickup() {} });
  }
  return { seen, spawned };
}
const early = typesAt(5);
assert.ok(early.spawned > 100, 'đầu trận vẫn có vật phẩm khác');
assert.ok(!early.seen.has('boost'), 'đầu trận không có vật phẩm tăng tốc');
assert.ok(early.seen.has('heal') && early.seen.has('shield'));
assert.ok(typesAt(after).seen.has('boost'), 'từ giây 30 tăng tốc rơi lại');
console.log('items-early ok');
