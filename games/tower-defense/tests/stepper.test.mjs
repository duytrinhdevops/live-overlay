import assert from 'node:assert/strict';
import { TD, ENEMY_TYPES } from '../src/config.js';
import { createMap } from '../src/sim/map.js';
import { waveSpec } from '../src/sim/waves.js';
import { spawnEnemy, stepWorld } from '../src/sim/stepper.js';

function makeFakeWorld() {
  const cap = TD.maxEnemies;
  const map = createMap();
  const events = [];
  const world = {
    map,
    time: 0,
    wave: 0,
    baseHp: TD.baseHp,
    baseMax: TD.baseHp,
    state: 'playing',
    timer: TD.waveBreak,
    waveActive: false,
    hasteMult: 1.6,
    freezeUntil: 0,
    e: {
      alive: new Uint8Array(cap),
      type: new Uint8Array(cap),
      dist: new Float32Array(cap),
      hp: new Float32Array(cap),
      maxHp: new Float32Array(cap),
      slowUntil: new Float32Array(cap),
      speedMul: new Float32Array(cap),
      owner: new Int32Array(cap),
      big: new Float32Array(cap),
      baseSpeed: new Float32Array(cap),
    },
    towers: [],
    shots: Array.from({ length: TD.maxProjectiles }, () => ({
      x0: 0, z0: 0, x1: 0, z1: 0, t: 0, type: '',
    })),
    shotHead: 0,
    scores: new Map(),
    bossNames: [],
    spawn: { entries: [], next: 0, t: 0 },
    events,
    restarted: false,
    restart() {
      this.restarted = true;
    },
    onBossDown() {},
    emit(event) {
      events.push(event);
      if (event.type === 'bossDown') this.onBossDown();
    },
  };
  return world;
}

function advance(world, seconds, dt = 0.05) {
  let left = seconds;
  while (left > 1e-9) {
    const step = Math.min(dt, left);
    stepWorld(world, step);
    left -= step;
  }
}

function startWave(world) {
  let guard = 0;
  while (!world.events.some((event) => event.type === 'wave') && guard < 10000) {
    stepWorld(world, 0.05);
    guard += 1;
  }
  assert.ok(guard < 10000, 'phải bắt đầu đợt');
}

function aliveCount(world) {
  let count = 0;
  for (let i = 0; i < world.e.alive.length; i += 1) count += world.e.alive[i] ? 1 : 0;
  return count;
}

function closeTo(actual, expected, eps = 1e-4) {
  assert.ok(Math.abs(actual - expected) <= eps, `${actual} phải gần ${expected}`);
}

function runTests() {
  // Sau waveBreak, đợt 1 bắt đầu và phát sự kiện wave.
  {
    const world = makeFakeWorld();
    stepWorld(world, 0.05);
    advance(world, TD.waveBreak - 0.1, 0.05);
    assert.equal(world.wave, 0);
    assert.equal(world.waveActive, false);
    assert.equal(world.events.length, 0);
    startWave(world);
    assert.ok(world.time >= TD.waveBreak);
    assert.ok(world.time <= TD.waveBreak + 0.1);
    assert.equal(world.wave, 1);
    assert.equal(world.waveActive, true);
    assert.ok(world.events.some((event) => event.type === 'wave' && event.wave === 1));
  }

  // Quái sinh đúng số lượng, thời điểm và thông số theo waveSpec(1).
  {
    const world = makeFakeWorld();
    world.timer = 1e9;
    world.wave = 1;
    world.waveActive = true;
    world.spawn.entries = waveSpec(1).entries;
    const entries = world.spawn.entries;
    let guard = 0;
    while (world.spawn.next < entries.length && guard < 10000) {
      stepWorld(world, 0.01);
      const expected = entries.filter((entry) => entry.delay <= world.spawn.t).length;
      assert.equal(world.spawn.next, expected);
      guard += 1;
    }
    assert.ok(guard < 10000, 'phải sinh đủ quái');
    assert.equal(aliveCount(world), entries.length);
    for (let i = 0; i < entries.length; i += 1) {
      const spec = ENEMY_TYPES[entries[i].type];
      assert.equal(world.e.type[i], 0);
      assert.equal(world.e.hp[i], spec.hp);
      assert.equal(world.e.maxHp[i], spec.hp);
      assert.equal(world.e.owner[i], -1);
      assert.equal(world.e.big[i], 1);
      assert.equal(world.e.baseSpeed[i], spec.speed);
      assert.equal(world.e.speedMul[i], 1);
    }
  }

  // Grunt không có trụ đi hết đường: mất 1 máu và phát leak.
  {
    const world = makeFakeWorld();
    world.timer = 1e9;
    const before = world.baseHp;
    const idx = spawnEnemy(world, 'grunt');
    assert.equal(idx, 0);
    assert.equal(world.e.type[idx], 0);
    assert.equal(world.e.owner[idx], -1);
    assert.equal(world.e.big[idx], 1);
    assert.equal(world.e.baseSpeed[idx], ENEMY_TYPES.grunt.speed);
    let guard = 0;
    while (world.baseHp === before && guard < 20000) {
      stepWorld(world, 0.1);
      guard += 1;
    }
    assert.ok(guard < 20000, 'grunt phải đi hết đường');
    assert.equal(world.baseHp, before - 1);
    assert.equal(world.e.alive[idx], 0);
    const leak = world.events.find((event) => event.type === 'leak');
    assert.ok(leak);
    assert.equal(leak.enemyType, 0);
    const end = world.map.pointAt(world.map.pathLength);
    closeTo(leak.x, end.x);
    closeTo(leak.z, end.z);
  }

  // Base hết máu: state over, phát over, hết resultSeconds thì gọi restart.
  {
    const world = makeFakeWorld();
    world.timer = 1e9;
    world.baseHp = 1;
    spawnEnemy(world, 'grunt');
    let guard = 0;
    while (world.state === 'playing' && guard < 20000) {
      stepWorld(world, 0.1);
      guard += 1;
    }
    assert.equal(world.state, 'over');
    assert.equal(world.baseHp, 0);
    assert.equal(world.timer, TD.resultSeconds);
    assert.ok(world.events.some((event) => event.type === 'over' && event.wave === 0));
    stepWorld(world, 0.05);
    assert.equal(world.restarted, false);
    let guardRestart = 0;
    while (!world.restarted && guardRestart < 10000) {
      stepWorld(world, 0.05);
      guardRestart += 1;
    }
    assert.equal(world.restarted, true);
  }

  // freezeUntil: quái sinh trong lúc đóng băng đứng yên rồi di chuyển lại.
  {
    const world = makeFakeWorld();
    world.timer = 1e9;
    world.freezeUntil = 0.45;
    const idx = spawnEnemy(world, 'grunt');
    assert.equal(world.e.speedMul[idx], 0);
    for (let i = 0; i < 4; i += 1) stepWorld(world, 0.1);
    assert.equal(world.e.dist[idx], 0);
    assert.equal(world.e.speedMul[idx], 0);
    stepWorld(world, 0.1);
    assert.equal(world.freezeUntil, 0);
    assert.equal(world.e.speedMul[idx], 1);
    closeTo(world.e.dist[idx], ENEMY_TYPES.grunt.speed * 0.1);
  }

  // slowUntil làm chậm còn một nửa.
  {
    const normal = makeFakeWorld();
    normal.timer = 1e9;
    const normalIdx = spawnEnemy(normal, 'grunt');
    stepWorld(normal, 0.1);

    const slow = makeFakeWorld();
    slow.timer = 1e9;
    const slowIdx = spawnEnemy(slow, 'grunt');
    slow.e.slowUntil[slowIdx] = 10;
    stepWorld(slow, 0.1);

    closeTo(slow.e.dist[slowIdx], normal.e.dist[normalIdx] * 0.5);
  }

  // Hết quái và sinh đủ: kết thúc đợt, sau waveBreak bắt đầu đợt kế tiếp.
  {
    const world = makeFakeWorld();
    startWave(world);
    world.e.alive.fill(0);
    world.spawn.next = world.spawn.entries.length;
    stepWorld(world, 0.05);
    assert.equal(world.waveActive, false);
    assert.equal(world.timer, TD.waveBreak);
    let guard = 0;
    while (!world.events.some((event) => event.type === 'wave' && event.wave === 2)
      && guard < 10000) {
      stepWorld(world, 0.05);
      guard += 1;
    }
    assert.ok(guard < 10000, 'đợt 2 phải bắt đầu');
    assert.equal(world.wave, 2);
    assert.equal(world.waveActive, true);
  }

  // Boss đi hết đường trừ 5 máu.
  {
    const world = makeFakeWorld();
    world.timer = 1e9;
    const before = world.baseHp;
    const idx = spawnEnemy(world, 'boss');
    assert.equal(world.e.type[idx], 3);
    world.e.dist[idx] = world.map.pathLength - 0.001;
    stepWorld(world, 0.1);
    assert.equal(world.baseHp, before - 5);
    const leak = world.events.find((event) => event.type === 'leak');
    assert.ok(leak);
    assert.equal(leak.enemyType, 3);
  }

  // spawnEnemy trả -1 khi đầy.
  {
    const world = makeFakeWorld();
    world.e.alive.fill(1);
    assert.equal(spawnEnemy(world, 'grunt'), -1);
  }

  // Chạy 60 giây không NaN và không ném lỗi.
  {
    const world = makeFakeWorld();
    world.baseHp = 1e9;
    advance(world, 60, 0.1);
    closeTo(world.time, 60, 1e-6);
    assert.ok(Number.isFinite(world.time));
    assert.ok(Number.isFinite(world.baseHp));
    assert.ok(Number.isFinite(world.timer));
    for (let i = 0; i < world.e.alive.length; i += 1) {
      assert.ok(Number.isFinite(world.e.dist[i]));
      assert.ok(Number.isFinite(world.e.hp[i]));
      assert.ok(Number.isFinite(world.e.speedMul[i]));
      assert.ok(Number.isFinite(world.e.baseSpeed[i]));
    }
  }
}

try {
  runTests();
  console.log('stepper.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
