import assert from 'node:assert/strict';
import { RACE } from '../src/config.js';
import { generateTrack, sampleTrack } from '../src/sim/track.js';

const near = (actual, expected, tolerance = 1e-4) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `mong đợi ${expected}, nhận ${actual}`);
};

try {
  const first = generateTrack(2026);
  const same = generateTrack(2026);
  const other = generateTrack(2027);

  assert.equal(first.length, RACE.trackLength);
  assert.equal(first.width, RACE.trackWidth);
  assert.equal(first.sampleCount, Math.round(RACE.trackLength / 2) + 1);
  assert.equal(first.points.length, first.sampleCount * 3);
  assert.deepEqual(first.points, same.points, 'cùng seed phải cho cùng points');
  assert.notDeepEqual(first.points, other.points, 'seed khác phải cho points khác');

  const lastOffset = (first.sampleCount - 1) * 3;
  assert.ok(first.points[lastOffset + 1] < first.points[1], 'đường phải dốc xuống');
  for (let index = 1; index < first.sampleCount; index += 1) {
    assert.ok(first.points[index * 3 + 2] < first.points[(index - 1) * 3 + 2], 'z phải giảm dần');
  }

  assert.ok(first.bumpers.length >= 14 && first.bumpers.length <= 22, 'số bumper phải trong 14..22');
  const sortedBumpers = [...first.bumpers].sort((left, right) => left.s - right.s);
  for (let index = 0; index < sortedBumpers.length; index += 1) {
    const bumper = sortedBumpers[index];
    assert.ok(bumper.s >= 60 && bumper.s <= first.length - 40, `s bumper ngoài dải: ${bumper.s}`);
    assert.ok(Math.abs(bumper.lat) <= first.width / 2 - 1.2, `lat bumper ngoài dải: ${bumper.lat}`);
    assert.ok(bumper.r >= 0.7 && bumper.r <= 1.1, `r bumper ngoài dải: ${bumper.r}`);
    if (index > 0) {
      assert.ok(bumper.s - sortedBumpers[index - 1].s >= 10 - 1e-9, 'bumper phải cách nhau ít nhất 10');
    }
  }

  assert.ok(first.pads.length >= 5 && first.pads.length <= 8, 'số pad phải trong 5..8');
  for (const pad of first.pads) {
    assert.ok(pad.s >= 40 && pad.s <= first.length - 60, `s pad ngoài dải: ${pad.s}`);
    assert.ok(pad.halfW >= 2 && pad.halfW <= 3, `halfW pad ngoài dải: ${pad.halfW}`);
  }

  const head = sampleTrack(first, 0);
  near(head.x, first.points[0]);
  near(head.y, first.points[1]);
  near(head.z, first.points[2]);

  const tail = sampleTrack(first, first.length);
  near(tail.x, first.points[lastOffset]);
  near(tail.y, first.points[lastOffset + 1]);
  near(tail.z, first.points[lastOffset + 2]);

  const clampedLow = sampleTrack(first, -25);
  near(clampedLow.x, head.x);
  near(clampedLow.y, head.y);
  near(clampedLow.z, head.z);
  const clampedHigh = sampleTrack(first, first.length + 25);
  near(clampedHigh.x, tail.x);
  near(clampedHigh.y, tail.y);
  near(clampedHigh.z, tail.z);

  const reused = {};
  for (let s = -10; s <= first.length + 10; s += 17) {
    const sample = sampleTrack(first, s, reused);
    assert.equal(sample, reused);
    const tangentLength = Math.hypot(sample.tx, sample.ty, sample.tz);
    near(tangentLength, 1, 1e-3);
    const normalLength = Math.hypot(sample.nx, sample.nz);
    near(normalLength, 1, 1e-3);
    const dotXZ = sample.tx * sample.nx + sample.tz * sample.nz;
    near(dotXZ, 0, 1e-3);
  }

  console.log('PASS games/marble-race/tests/track.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/track.test.mjs');
  console.error(error);
  process.exit(1);
}
