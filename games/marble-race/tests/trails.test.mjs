import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MARBLE_COLORS } from '../src/config.js';
import { createTrails } from '../src/render/trails.js';

function run(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    console.error(error);
    process.exit(1);
  }
}

function createRace(count, state = 'racing') {
  return {
    count,
    s: new Float32Array(count),
    colorIndex: new Int32Array(count),
    boostUntil: new Float32Array(count).fill(-1),
    finishTime: new Float32Array(count).fill(-1),
    time: 0,
    state,
  };
}

function createMarbles() {
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    getWorldPosition(index, out) {
      calls += 1;
      out.x = (index + 1) * 100;
      out.y = 2;
      out.z = -10;
      return out;
    },
  };
}

function createSparks() {
  const emissions = [];
  return {
    emissions,
    emit(x, y, z, vx, vy, vz, life, r, g, b) {
      emissions.push({ x, y, z, vx, vy, vz, life, r, g, b });
    },
  };
}

function indexOfEmission(emission) {
  return Math.round(emission.x / 100) - 1;
}

function step(trails, race, marbles, seconds, dt = 0.02) {
  const steps = Math.round(seconds / dt);
  for (let stepIndex = 0; stepIndex < steps; stepIndex += 1) {
    race.time += dt;
    trails.update(dt, race, marbles);
  }
}

run('chi phat cho 10 bi chua ve dich co s lon nhat, toa do va thong so hop le', () => {
  const race = createRace(15);
  for (let index = 0; index < race.count; index += 1) {
    race.s[index] = index * 10;
    race.colorIndex[index] = index % MARBLE_COLORS.length;
  }
  race.finishTime[14] = 1;
  race.finishTime[13] = 2;
  const marbles = createMarbles();
  const sparks = createSparks();
  const trails = createTrails(sparks);

  step(trails, race, marbles, 0.5);

  assert.ok(sparks.emissions.length > 0, 'phải phát hạt sau vài update');
  const emitted = new Set(sparks.emissions.map(indexOfEmission));
  for (let index = 3; index <= 12; index += 1) {
    assert.ok(emitted.has(index), `bi top ${index} phải có vệt`);
  }
  for (const index of [0, 1, 2, 13, 14]) {
    assert.equal(emitted.has(index), false, `bi ${index} không được phát`);
  }
  for (const emission of sparks.emissions) {
    const index = indexOfEmission(emission);
    const sourceX = (index + 1) * 100;
    assert.ok(Math.abs(emission.x - sourceX) <= 0.2, 'nhiễu x phải nhỏ');
    assert.ok(emission.z > -10, 'hạt phải nằm lùi sau bi theo +Z');
    assert.ok(emission.vy > 0, 'hạt phải hướng lên');
    assert.ok(emission.vz > 0, 'hạt phải hướng ra sau');
    assert.ok(emission.life >= 0.35 && emission.life <= 0.6, 'life phải trong 0.35-0.6s');
    const raw = new THREE.Color(MARBLE_COLORS[index % MARBLE_COLORS.length]);
    assert.ok(emission.r >= raw.r && emission.g >= raw.g && emission.b >= raw.b, 'màu phải sáng lên');
    assert.ok(emission.r + emission.g + emission.b > raw.r + raw.g + raw.b, 'màu phải sáng hơn màu gốc');
  }
  assert.equal(typeof trails.update, 'function');
  assert.equal(typeof trails.dispose, 'function');
  trails.dispose();
});

run('bi boost phat nhieu hon bi thuong', () => {
  const race = createRace(2);
  race.s[0] = 20;
  race.s[1] = 10;
  race.boostUntil[0] = 5;
  const marbles = createMarbles();
  const sparks = createSparks();
  const trails = createTrails(sparks);

  step(trails, race, marbles, 1, 0.02);

  let boosted = 0;
  let normal = 0;
  for (const emission of sparks.emissions) {
    if (indexOfEmission(emission) === 0) boosted += 1;
    if (indexOfEmission(emission) === 1) normal += 1;
  }
  assert.ok(boosted > normal * 2, `boost ${boosted} phải nhiều hơn hẳn thường ${normal}`);
  assert.ok(normal > 0, 'bi thường vẫn phải phát');
  trails.dispose();
});

run('state khac racing khong phat va dispose khong nem', () => {
  for (const state of ['lobby', 'countdown', 'finished']) {
    const race = createRace(10, state);
    race.s.fill(100);
    const marbles = createMarbles();
    const sparks = createSparks();
    const trails = createTrails(sparks);
    step(trails, race, marbles, 1, 0.05);
    assert.equal(sparks.emissions.length, 0, `state ${state} không được phát`);
    trails.dispose();
  }
  const trails = createTrails(null);
  assert.doesNotThrow(() => trails.dispose());
  assert.doesNotThrow(() => trails.dispose());
});

run('chon lai top moi 0.25 giay khi s thay doi', () => {
  const race = createRace(11);
  for (let index = 0; index < race.count; index += 1) {
    race.s[index] = 100 - index;
  }
  const marbles = createMarbles();
  const sparks = createSparks();
  const trails = createTrails(sparks);

  step(trails, race, marbles, 1, 0.02);
  assert.equal(sparks.emissions.some((entry) => indexOfEmission(entry) === 10), false);
  sparks.emissions.length = 0;
  race.s[10] = 1000;
  step(trails, race, marbles, 0.5, 0.02);
  assert.ok(sparks.emissions.some((entry) => indexOfEmission(entry) === 10), 'bi mới vào top 10 phải phát');
  trails.dispose();
});
