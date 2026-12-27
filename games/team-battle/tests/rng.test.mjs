import assert from 'node:assert/strict';
import { createRng } from '../src/core/rng.js';

try {
  const first = createRng(12345);
  const second = createRng(12345);
  for (let i = 0; i < 20; i++) {
    assert.equal(first.next(), second.next(), `cùng seed phải cho cùng số thứ ${i + 1}`);
  }

  const baseline = createRng(12345);
  const other = createRng(12346);
  const sequenceA = Array.from({ length: 20 }, () => baseline.next());
  const sequenceB = Array.from({ length: 20 }, () => other.next());
  assert.notDeepEqual(sequenceA, sequenceB, 'khác seed phải cho dãy khác');

  const unitRng = createRng(42);
  for (let i = 0; i < 1000; i++) {
    const value = unitRng.next();
    assert.ok(value >= 0 && value < 1, `next() phải trong [0,1), nhận ${value}`);
  }

  const floatRng = createRng(7);
  for (let i = 0; i < 1000; i++) {
    const value = floatRng.range(2, 5);
    assert.ok(value >= 2 && value < 5, `range(2,5) phải trong [2,5), nhận ${value}`);
  }

  const intRng = createRng(99);
  const seen = new Set();
  for (let i = 0; i < 500; i++) {
    const value = intRng.int(1, 3);
    assert.ok(Number.isInteger(value), `int(1,3) phải là số nguyên, nhận ${value}`);
    assert.ok(value >= 1 && value <= 3, `int(1,3) phải trong [1,3], nhận ${value}`);
    seen.add(value);
  }
  assert.deepEqual([...seen].sort(), [1, 2, 3], 'int(1,3) phải xuất hiện đủ 1, 2, 3');

  console.log('PASS tests/rng.test.mjs');
} catch (error) {
  console.error('FAIL tests/rng.test.mjs');
  console.error(error);
  process.exit(1);
}
