import assert from 'node:assert/strict';
import { sfxWin, sfxKing, sfxTick, musicLoop } from '../src/assets/sfx/fanfare.js';

const SR = 22050;

function stats(buf) {
  let peak = 0;
  let sumSquares = 0;
  let sum = 0;
  for (let i = 0; i < buf.length; i += 1) {
    const value = buf[i];
    assert.ok(Number.isFinite(value), `mẫu ${i} không hữu hạn`);
    const abs = Math.abs(value);
    assert.ok(abs <= 1, `mẫu ${i} vượt [-1, 1]: ${value}`);
    if (abs > peak) peak = abs;
    sum += value;
    sumSquares += value * value;
  }
  return {
    peak,
    mean: sum / buf.length,
    rms: Math.sqrt(sumSquares / buf.length),
  };
}

function edgePeak(buf) {
  const edge = Math.max(1, Math.floor(SR * 0.008));
  let first = 0;
  let last = 0;
  for (let i = 0; i < edge; i += 1) {
    first = Math.max(first, Math.abs(buf[i]));
    last = Math.max(last, Math.abs(buf[buf.length - 1 - i]));
  }
  return { first, last };
}

function assertDeterministic(fn, first) {
  const second = fn(SR);
  assert.equal(second.length, first.length);
  for (let i = 0; i < first.length; i += 1) {
    assert.equal(second[i], first[i], `mẫu ${i} không xác định`);
  }
}

function assertCommon(name, buf) {
  assert.ok(buf instanceof Float32Array, `${name}: phải trả Float32Array`);
  const { peak, mean, rms } = stats(buf);
  assert.ok(peak >= 0.45 && peak <= 0.99, `${name}: đỉnh ${peak} ngoài [0.45, 0.99]`);
  assert.ok(Math.abs(mean) < 0.02, `${name}: DC ${mean} quá lớn`);
  assert.ok(rms > 0.02, `${name}: RMS ${rms} quá nhỏ`);
  const edges = edgePeak(buf);
  assert.ok(edges.first < 0.02, `${name}: 8ms đầu ${edges.first} quá lớn`);
  assert.ok(edges.last < 0.02, `${name}: 8ms cuối ${edges.last} quá lớn`);
  return { peak, rms };
}

try {
  const startedAt = Date.now();
  const cases = [
    { name: 'sfxWin', fn: sfxWin, minDur: 1.7, maxDur: 2.4, targetPeak: 0.9 },
    { name: 'sfxKing', fn: sfxKing, minDur: 1.1, maxDur: 1.8, targetPeak: 0.9 },
    { name: 'sfxTick', fn: sfxTick, minDur: 0.08, maxDur: 0.2, targetPeak: 0.6 },
  ];

  for (const item of cases) {
    const first = item.fn(SR);
    const { peak } = assertCommon(item.name, first);
    const seconds = first.length / SR;
    assert.ok(
      seconds >= item.minDur && seconds <= item.maxDur,
      `${item.name}: thời lượng ${seconds}s ngoài [${item.minDur}, ${item.maxDur}]`,
    );
    assert.ok(
      Math.abs(peak - item.targetPeak) <= 0.02,
      `${item.name}: đỉnh ${peak} khác ${item.targetPeak}`,
    );
    assertDeterministic(item.fn, first);
  }

  const musicA = musicLoop(SR);
  const musicStats = assertCommon('musicLoop', musicA);
  assert.ok(
    musicStats.peak >= 0.4 && musicStats.peak <= 0.7,
    `musicLoop: đỉnh ${musicStats.peak} ngoài [0.4, 0.7]`,
  );
  assert.ok(
    musicStats.rms >= 0.03 && musicStats.rms <= 0.25,
    `musicLoop: RMS ${musicStats.rms} ngoài [0.03, 0.25]`,
  );
  const expectedLength = Math.floor(16.0 * SR);
  assert.ok(
    Math.abs(musicA.length - expectedLength) <= 1,
    `musicLoop: độ dài ${musicA.length} khác ${expectedLength}`,
  );
  assert.ok(
    Math.abs(musicA[0] - musicA[musicA.length - 1]) < 0.05,
    'musicLoop: hai biên vòng lặp lệch nhau',
  );
  assertDeterministic(musicLoop, musicA);

  const elapsed = Date.now() - startedAt;
  assert.ok(elapsed < 20000, `test chạy quá lâu: ${elapsed}ms`);
  console.log('sfx-fanfare.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
