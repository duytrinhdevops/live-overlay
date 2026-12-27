import assert from 'node:assert/strict';
import {
  PART,
  TPART,
  PIVOT_SLOTS,
  RIGS,
  getRig,
  pivotArray,
  humanoidAngle,
  towerRecoil,
  towerPulse,
  towerDraw,
} from '../src/render/rig.js';

const EPS = 1e-6;

function close(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) <= EPS, `${label}: nhận ${actual}, mong đợi ${expected}`);
}

function assertPivot(name, slot, expected) {
  const array = pivotArray(name);
  for (let i = 0; i < 3; i += 1) {
    close(array[slot * 3 + i], expected[i], `${name} pivot ${slot}[${i}]`);
  }
}

try {
  assert.deepEqual(PART, { BODY: 0, LEG_L: 1, LEG_R: 2, ARM_L: 3, ARM_R: 4, HEAD: 5, EXTRA: 6 });
  assert.deepEqual(TPART, { BASE: 0, RECOIL: 1, PULSE: 2, DRAW: 3 });
  assert.equal(PIVOT_SLOTS, 8);
  assert.deepEqual(Object.keys(RIGS).sort(), ['archer', 'boss', 'cannon', 'goblin', 'ice', 'orc', 'slime']);

  assert.throws(() => getRig('khong-co'), /Không tìm thấy bộ xương/);
  assert.throws(() => getRig('toString'), /Không tìm thấy bộ xương/);
  assert.equal(getRig('goblin'), RIGS.goblin);

  assert.deepEqual(RIGS.slime, { squash: 0.28, hopHz: 2.4 });
  assert.deepEqual(RIGS.goblin.amp, { leg: 1.0, arm: 0.9, atk: 2.2, bob: 0.06, sway: 0.0, lean: 0.35 });
  assert.deepEqual(RIGS.orc.amp, { leg: 0.75, arm: 0.6, atk: 2.0, bob: 0.08, sway: 0.10, lean: 0.15 });
  assert.deepEqual(RIGS.boss.amp, { leg: 0.55, arm: 0.5, atk: 2.4, bob: 0.10, sway: 0.06, lean: 0.10 });
  assert.equal(RIGS.goblin.strideRad, 7.0);
  assert.equal(RIGS.orc.strideRad, 5.0);
  assert.equal(RIGS.boss.strideRad, 3.4);

  for (const name of ['goblin', 'orc', 'boss', 'slime', 'archer', 'cannon', 'ice']) {
    const arr = pivotArray(name);
    assert.equal(arr.length, PIVOT_SLOTS * 3);
    assert.ok(arr instanceof Float32Array);
  }

  assertPivot('goblin', PART.BODY, [0, 0, 0]);
  assertPivot('goblin', PART.LEG_L, [-0.14, 0.30, 0]);
  assertPivot('goblin', PART.LEG_R, [0.14, 0.30, 0]);
  assertPivot('goblin', PART.ARM_L, [-0.30, 0.64, 0]);
  assertPivot('goblin', PART.ARM_R, [0.30, 0.64, 0]);
  assertPivot('goblin', PART.HEAD, [0, 0.70, 0]);
  assertPivot('goblin', PART.EXTRA, [0, 0, 0]);
  assertPivot('orc', PART.ARM_L, [-0.34, 0.64, 0]);
  assertPivot('orc', PART.ARM_R, [0.34, 0.64, 0]);
  assertPivot('boss', PART.ARM_L, [-0.38, 0.64, 0]);
  assertPivot('boss', PART.ARM_R, [0.38, 0.64, 0]);
  assertPivot('archer', TPART.DRAW, [0.10, 1.30, 0.10]);
  assertPivot('archer', TPART.RECOIL, [0, 0, 0]);
  assertPivot('cannon', TPART.RECOIL, [0, 0.85, 0]);
  assertPivot('ice', TPART.PULSE, [0, 0.55, 0]);
  for (let slot = 0; slot < PIVOT_SLOTS; slot += 1) {
    assertPivot('slime', slot, [0, 0, 0]);
  }

  const phase = 0.7;
  const walk = 0.8;
  const swing = Math.sin(phase) * walk;
  assert.equal(humanoidAngle(PART.BODY, phase, walk, -1, 'goblin'), 0);
  close(humanoidAngle(PART.LEG_L, phase, walk, -1, 'goblin'), swing * 1.0, 'chân trái');
  close(humanoidAngle(PART.LEG_R, phase, walk, -1, 'goblin'), -swing * 1.0, 'chân phải');
  close(humanoidAngle(PART.ARM_L, phase, walk, -1, 'goblin'), -swing * 0.9, 'tay trái');
  close(humanoidAngle(PART.ARM_R, phase, walk, -1, 'goblin'), swing * 0.9, 'tay phải đi bộ');
  close(humanoidAngle(PART.HEAD, phase, walk, -1, 'goblin'), Math.sin(phase * 2) * 0.06 * walk, 'đầu');
  assert.equal(humanoidAngle(PART.EXTRA, phase, walk, -1, 'goblin'), 0);
  assert.equal(humanoidAngle(PART.LEG_L, phase, 0, -1, 'orc'), 0);

  const leftLeg = humanoidAngle(PART.LEG_L, phase, 1, -1, 'goblin');
  const rightLeg = humanoidAngle(PART.LEG_R, phase, 1, -1, 'goblin');
  assert.notEqual(leftLeg, 0);
  assert.equal(leftLeg, -rightLeg);

  for (let part = 0; part <= PART.EXTRA; part += 1) {
    assert.equal(humanoidAngle(part, phase, 0, -1, 'boss'), 0);
  }

  const armSwing = humanoidAngle(PART.ARM_R, phase, 1, -1, 'goblin');
  const armAttack = humanoidAngle(PART.ARM_R, phase, 1, 0.45, 'goblin');
  assert.notEqual(armAttack, armSwing);
  close(humanoidAngle(PART.ARM_R, 0.7, 1, 0, 'goblin'), 0, 'vung búa bắt đầu');
  close(humanoidAngle(PART.ARM_R, 0.7, 1, 0.35, 'goblin'), RIGS.goblin.amp.atk, 'vung búa giơ lên');
  close(humanoidAngle(PART.ARM_R, 0.7, 1, 0.55, 'goblin'), -0.1 * RIGS.goblin.amp.atk, 'vung búa đập xuống');
  close(humanoidAngle(PART.ARM_R, 0.7, 1, 1, 'goblin'), 0, 'vung búa trở về');

  assert.equal(towerRecoil(0, 'cannon'), 0);
  close(towerRecoil(0.03, 'cannon'), RIGS.cannon.recoil * 0.5, 'giật lùi giữa pha tăng');
  const peak = towerRecoil(0.06, 'cannon');
  close(peak, RIGS.cannon.recoil, 'giật lùi đỉnh');
  close(towerRecoil(0.1, 'cannon'), RIGS.cannon.recoil * Math.exp(-0.04 * 9), 'giật lùi giảm');
  assert.ok(towerRecoil(0.2, 'cannon') < peak);
  assert.ok(towerRecoil(0.2, 'cannon') > 0);
  assert.equal(towerRecoil(0.1, 'goblin'), 0);

  const pulse = towerPulse(0.4, 0.2, 'ice');
  close(pulse, 1 + 0.06 * Math.sin(0.4 * 2.4) + 0.18 * Math.exp(-0.2 * 8), 'nhịp băng');
  assert.ok(Number.isFinite(pulse));
  assert.ok(towerPulse(0.4, 0, 'ice') > towerPulse(0.4, 1, 'ice'));
  assert.equal(towerPulse(0.4, 0, 'goblin'), 1);

  assert.equal(towerDraw(-1, 'archer'), 0);
  const draw0 = towerDraw(0, 'archer');
  close(draw0, RIGS.archer.drawAmp, 'kéo cung lúc thả');
  close(towerDraw(0.05, 'archer'), RIGS.archer.drawAmp * Math.exp(-0.5), 'kéo cung giảm');
  assert.ok(towerDraw(0.2, 'archer') < towerDraw(0.1, 'archer'));
  assert.ok(towerDraw(0.1, 'archer') < draw0);
  assert.equal(towerDraw(0, 'goblin'), 0);

  console.log('rig.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
