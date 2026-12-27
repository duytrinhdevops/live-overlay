import assert from 'node:assert/strict';
import { PART, PIVOT_SLOTS, RIGS, getRig, pivotArray } from '../src/assets/rigs.js';

try {
  assert.equal(Object.keys(PART).length, 7);
  assert.deepEqual(Object.values(PART).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(new Set(Object.values(PART)).size, 7);
  assert.equal(PIVOT_SLOTS, 8);

  assert.equal(getRig('soldier').freq, 10);
  assert.throws(() => getRig('x'), /Không tìm thấy bộ xương/);
  assert.ok(RIGS.hero && RIGS.giant);

  const pivots = pivotArray('soldier');
  assert.ok(pivots instanceof Float32Array);
  assert.equal(pivots.length, 24);
  // Float32Array làm tròn số thập phân nên so sánh với giá trị đã làm tròn.
  assert.equal(pivots[1 * 3 + 0], Math.fround(-0.11));
  assert.equal(pivots[4 * 3 + 1], Math.fround(0.56));
  assert.equal(pivots[0], 0);
  assert.equal(pivots[1], 0);
  assert.equal(pivots[2], 0);

  console.log('rigs.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
