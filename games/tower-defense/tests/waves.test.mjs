import assert from 'node:assert/strict';
import { waveSpec } from '../src/sim/waves.js';

const EPS = 1e-9;
const close = (actual, expected, message) => {
  assert.ok(Math.abs(actual - expected) < EPS, `${message}: ${actual} != ${expected}`);
};

try {
  for (const n of [1, 2, 3, 5, 10]) {
    const spec = waveSpec(n);
    const normalCount = 6 + 2 * n;
    const hasBoss = n % 5 === 0;
    const gap = Math.max(0.35, 1.0 - 0.04 * n);

    assert.equal(spec.hasBoss, hasBoss, `hasBoss đợt ${n} sai`);
    assert.equal(spec.entries.length, normalCount + (hasBoss ? 1 : 0), `số entries đợt ${n} sai`);
    close(spec.entries[0].delay, 0, `delay đầu đợt ${n} phải bằng 0`);
    for (let i = 0; i < spec.entries.length; i += 1) {
      const entry = spec.entries[i];
      close(entry.delay, i * gap, `delay mục ${i} đợt ${n} sai`);
      if (i > 0) assert.ok(entry.delay >= spec.entries[i - 1].delay, `delay đợt ${n} phải không giảm`);
    }
  }

  for (const n of [1, 2]) {
    const spec = waveSpec(n);
    assert.ok(spec.entries.every((entry) => entry.type === 'grunt'), `đợt ${n} phải toàn grunt`);
  }

  const wave3 = waveSpec(3);
  assert.ok(wave3.entries.some((entry) => entry.type === 'runner'), 'đợt 3 phải có runner');

  const wave5 = waveSpec(5);
  assert.ok(wave5.entries.some((entry) => entry.type === 'tank'), 'đợt 5 phải có tank');
  assert.equal(wave5.hasBoss, true, 'đợt 5 phải có boss');
  assert.equal(wave5.entries.filter((entry) => entry.type === 'boss').length, 1, 'đợt 5 phải có đúng một boss');
  assert.equal(wave5.entries[wave5.entries.length - 1].type, 'boss', 'boss phải ở cuối đợt');

  assert.equal(waveSpec(4).hasBoss, false, 'đợt 4 không có boss');

  for (const n of [0, -1, -5]) {
    assert.deepEqual(waveSpec(n), waveSpec(1), `n=${n} phải coi như đợt 1`);
  }

  assert.deepEqual(waveSpec(10), waveSpec(10), 'waveSpec phải xác định');

  console.log('waves.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
