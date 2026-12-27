import assert from 'node:assert/strict';
import { ENEMY_TYPES, TD } from '../src/config.js';
import { createWorld } from '../src/sim/world.js';
import { spawnEnemy } from '../src/sim/stepper.js';

const EPS = 1e-5;

function close(actual, expected, message, eps = EPS) {
  assert.ok(Number.isFinite(actual), `${message}: giá trị không hữu hạn (${actual})`);
  assert.ok(Math.abs(actual - expected) <= eps, `${message}: ${actual} != ${expected}`);
}

try {
  {
    const world = createWorld({ seed: 1 });
    assert.equal(world.time, 0);
    assert.equal(world.wave, 0);
    assert.equal(world.baseHp, TD.baseHp);
    assert.equal(world.baseMax, TD.baseHp);
    assert.equal(world.state, 'playing');
    assert.equal(world.timer, TD.waveBreak);
    assert.equal(world.waveActive, false);
    assert.equal(world.hasteMult, 1.6);
    assert.equal(world.freezeUntil, 0);
    assert.deepEqual(world.towers, []);
    assert.deepEqual(world.bossNames, []);
    assert.deepEqual(world.spawn, { entries: [], next: 0, t: 0 });
    assert.ok(world.scores instanceof Map);
    assert.equal(world.scores.size, 0);
    assert.equal(world.shots.length, 96);
    assert.equal(world.shotHead, 0);
    assert.deepEqual(world.shots[0], { x0: 0, z0: 0, x1: 0, z1: 0, t: 0, type: '' });
    assert.notEqual(world.shots[0], world.shots[1]);
    assert.equal(world.e.alive.length, TD.maxEnemies);
    assert.equal(world.e.alive instanceof Uint8Array, true);
    assert.equal(world.e.type instanceof Uint8Array, true);
    assert.equal(world.e.dist instanceof Float32Array, true);
    assert.equal(world.e.hp instanceof Float32Array, true);
    assert.equal(world.e.maxHp instanceof Float32Array, true);
    assert.equal(world.e.slowUntil instanceof Float32Array, true);
    assert.equal(world.e.speedMul instanceof Float32Array, true);
    assert.equal(world.e.owner instanceof Int32Array, true);
    assert.equal(world.e.big instanceof Float32Array, true);
    assert.equal(world.e.baseSpeed instanceof Float32Array, true);
    assert.ok(world.e.alive.every((value) => value === 0));
    assert.ok(world.e.owner.every((value) => value === -1));
  }

  // Đặt trụ phát 'place' đúng ô và loại; sự kiện nâng cấp cũ vẫn phát.
  {
    const world = createWorld({ seed: 1 });
    const first = world.addTower('u1', 'An', 'cung');
    assert.equal(first.ok, true);
    const second = world.addTower('u1', 'An', 'phao', { free: true });
    assert.equal(second.ok, true);
    world.upgradeTower(first.tower);
    assert.deepEqual(world.drain(), [
      { type: 'place', slot: 0, towerType: 'cung' },
      { type: 'place', slot: 1, towerType: 'phao' },
      { type: 'upgrade', slot: 0 },
    ]);
  }

  {
    const world = createWorld({ seed: 1 });
    const first = world.addTower('u1', 'An', 'cung');
    assert.equal(first.ok, true);
    assert.deepEqual(first.tower, {
      slot: 0,
      type: 'cung',
      level: 1,
      ownerId: 'u1',
      ownerName: 'An',
      cdLeft: 0,
      hasteUntil: 0,
      kills: 0,
      damage: 0,
    });
    assert.equal(world.towers.length, 1);
    assert.equal(world.map.slots[0].ownerIndex, 0);

    assert.deepEqual(world.addTower('u1', 'An', 'phao'), { ok: false, reason: 'cooldown' });
    const free = world.addTower('u1', 'An', 'phao', { free: true });
    assert.equal(free.ok, true);
    assert.equal(free.tower.slot, 1);
    assert.equal(world.map.slots[1].ownerIndex, 1);
    assert.deepEqual(world.addTower('u1', 'An', 'bang', { free: true }), { ok: false, reason: 'limit' });
    assert.deepEqual(world.addTower('u2', 'Binh', 'laser', { free: true }), { ok: false, reason: 'type' });

    const secondFree = world.addTower('u2', 'Binh', 'bang', { free: true });
    assert.equal(secondFree.ok, true);
    assert.equal(secondFree.tower.slot, 2);
    assert.deepEqual(world.addTower('u2', 'Binh', 'cung'), { ok: false, reason: 'cooldown' });
    world.time = TD.placeCooldown;
    const afterCooldown = world.addTower('u2', 'Binh', 'cung');
    assert.equal(afterCooldown.ok, true);
    assert.equal(afterCooldown.tower.slot, 3);

    const slotIds = new Set(world.towers.map((tower) => tower.slot));
    assert.equal(slotIds.size, world.towers.length);
  }

  {
    const world = createWorld({ seed: 1 });
    const slots = new Set();
    for (let i = 0; i < TD.maxTowers; i += 1) {
      const ownerId = `o${Math.floor(i / TD.ownerTowerLimit)}`;
      const result = world.addTower(ownerId, ownerId, 'cung', { free: true });
      assert.equal(result.ok, true, `phải đặt được trụ thứ ${i + 1}`);
      assert.equal(result.tower.slot, i);
      assert.equal(slots.has(result.tower.slot), false);
      slots.add(result.tower.slot);
      assert.equal(world.map.slots[result.tower.slot].ownerIndex, i);
    }
    assert.equal(slots.size, 24);
    assert.equal(world.towers.length, TD.maxTowers);
    assert.deepEqual(world.addTower('o99', 'Moi', 'cung', { free: true }), {
      ok: false,
      reason: 'full',
    });
  }

  {
    const world = createWorld({ seed: 1 });
    const tower = world.addTower('u1', 'An', 'cung').tower;
    let upgrades = 0;
    while (world.upgradeTower(tower)) upgrades += 1;
    assert.equal(upgrades, TD.maxLevel - 1);
    assert.equal(tower.level, TD.maxLevel);
    assert.equal(world.upgradeTower(tower), false);
    const events = world.drain();
    assert.equal(
      events.filter((event) => event.type === 'upgrade' && event.slot === tower.slot).length,
      TD.maxLevel - 1,
    );
  }

  {
    const world = createWorld({ seed: 1 });
    const high = world.addTower('u1', 'An', 'cung').tower;
    const low = world.addTower('u1', 'An', 'phao', { free: true }).tower;
    high.level = 3;
    low.level = 1;
    world.drain();
    const picked = world.upgradeOwner('u1');
    assert.equal(picked, low);
    assert.equal(low.level, 2);
    assert.equal(high.level, 3);
    assert.equal(world.upgradeOwner('missing'), null);
    assert.ok(world.drain().some((event) => event.type === 'upgrade' && event.slot === low.slot));
  }

  {
    const world = createWorld({ seed: 1 });
    const first = world.addTower('u1', 'An', 'cung').tower;
    const second = world.addTower('u1', 'An', 'phao', { free: true }).tower;
    const other = world.addTower('u2', 'Binh', 'bang').tower;
    world.time = 4;
    world.haste('u1', 2.5, 2.2);
    close(first.hasteUntil, 6.5, 'hasteUntil trụ 1 sai');
    close(second.hasteUntil, 6.5, 'hasteUntil trụ 2 sai');
    assert.equal(other.hasteUntil, 0);
    assert.equal(world.hasteMult, 2.2);
  }

  {
    const world = createWorld({ seed: 1 });
    world.baseHp = 5;
    world.healBase(0.25);
    close(world.baseHp, 10, 'healBase cộng đúng');
    world.baseHp = 18;
    world.healBase(1);
    close(world.baseHp, world.baseMax, 'healBase phải kẹp baseMax');
    world.baseHp = 19.5;
    world.healBase(0.5);
    close(world.baseHp, world.baseMax, 'healBase không vượt baseMax');
  }

  {
    const world = createWorld({ seed: 1 });
    world.time = 2;
    const grunt = spawnEnemy(world, 'grunt', { hp: 80 });
    const runner = spawnEnemy(world, 'runner', { hp: 50 });
    world.freezeAll(3);
    close(world.freezeUntil, 5, 'freezeUntil sai');
    assert.equal(world.e.speedMul[grunt], 0);
    assert.equal(world.e.speedMul[runner], 0);
    assert.ok(world.drain().some((event) => event.type === 'freeze'));
    world.step(0.05);
    assert.equal(world.e.dist[grunt], 0);
    assert.equal(world.e.dist[runner], 0);
  }

  {
    const world = createWorld({ seed: 1 });
    const grunt = spawnEnemy(world, 'grunt', { hp: 30 });
    const tank = spawnEnemy(world, 'tank', { hp: 100 });
    world.nuke(40);
    assert.equal(world.e.alive[grunt], 0);
    assert.equal(world.e.hp[grunt], 0);
    assert.equal(world.e.alive[tank], 1);
    close(world.e.hp[tank], 60, 'nuke trừ máu sai');
    assert.equal(world.scores.size, 0);
    const events = world.drain();
    assert.equal(events.filter((event) => event.type === 'nuke').length, 1);
    assert.equal(events.some((event) => event.type === 'kill'), false);
  }

  {
    const world = createWorld({ seed: 1 });
    assert.equal(spawnEnemy(world, 'grunt', { hp: 10 }), 0);
    const boss = world.spawnBoss('Người Gọi', 500);
    assert.equal(boss, 1);
    assert.deepEqual(world.bossNames, ['Người Gọi']);
    assert.equal(world.e.alive[boss], 1);
    assert.equal(world.e.type[boss], 3);
    assert.equal(world.e.owner[boss], 0);
    close(world.e.hp[boss], 500, 'máu boss sai');
    close(world.e.big[boss], 1, 'kích thước boss thường sai');
    close(world.e.baseSpeed[boss], ENEMY_TYPES.boss.speed, 'tốc độ boss thường sai');

    const giantOwner = world.spawnBoss('Người Gọi Khổng Lồ', 700, { giant: true });
    assert.equal(giantOwner, 2);
    assert.deepEqual(world.bossNames, ['Người Gọi', 'Người Gọi Khổng Lồ']);
    assert.equal(world.e.alive[giantOwner], 1);
    assert.equal(world.e.type[giantOwner], 3);
    assert.equal(world.e.owner[giantOwner], 1);
    close(world.e.big[giantOwner], 1.6, 'kích thước boss khổng lồ sai');
    close(world.e.baseSpeed[giantOwner], ENEMY_TYPES.boss.speed * 0.7, 'tốc độ boss khổng lồ sai');
  }

  // Gọi boss phát 'bossSpawn' với đúng cờ giant.
  {
    const world = createWorld({ seed: 1 });
    world.spawnBoss('Người Gọi', 500);
    world.spawnBoss('Người Gọi Khổng Lồ', 700, { giant: true });
    assert.deepEqual(world.drain(), [
      { type: 'bossSpawn', giant: false, ownerName: 'Người Gọi' },
      { type: 'bossSpawn', giant: true, ownerName: 'Người Gọi Khổng Lồ' },
    ]);
  }

  {
    const world = createWorld({ seed: 1 });
    const first = world.addTower('u1', 'An', 'cung').tower;
    const second = world.addTower('u2', 'Binh', 'phao').tower;
    world.baseHp = 10;
    const owner = world.spawnBoss('Người Gọi', 1);
    assert.equal(owner, 0);
    world.drain();
    world.step(0.1);
    assert.equal(world.e.alive[0], 0);
    assert.equal(first.level, 2);
    assert.equal(second.level, 2);
    close(world.baseHp, 12, 'hạ boss phải hồi 10% máu căn cứ');
    const events = world.drain();
    assert.ok(events.some((event) => (
      event.type === 'kill' && event.enemyType === 'boss' && event.owner === 0
    )));
    const down = events.filter((event) => event.type === 'bossDown');
    assert.equal(down.length, 1);
    assert.equal(down[0].ownerName, 'Người Gọi');
  }

  {
    const world = createWorld({ seed: 1 });
    assert.equal(world.addTower('u1', 'An', 'cung').ok, true);
    assert.equal(world.addTower('u2', 'Binh', 'phao').ok, true);
    assert.equal(world.addTower('u3', 'Chi', 'bang').ok, true);
    const events = [];
    let remaining = 90;
    while (remaining > 1e-9) {
      const dt = Math.min(0.05, remaining);
      world.step(dt);
      remaining -= dt;
      for (const event of world.drain()) events.push(event);
    }
    close(world.time, 90, 'thời gian sau 90 giây sai', 1e-3);
    assert.ok(Number.isFinite(world.baseHp));
    assert.ok(Number.isFinite(world.timer));
    for (let i = 0; i < TD.maxEnemies; i += 1) {
      assert.ok(Number.isFinite(world.e.dist[i]), `dist[${i}] không hữu hạn`);
      assert.ok(Number.isFinite(world.e.hp[i]), `hp[${i}] không hữu hạn`);
      assert.ok(Number.isFinite(world.e.maxHp[i]), `maxHp[${i}] không hữu hạn`);
      assert.ok(Number.isFinite(world.e.slowUntil[i]), `slowUntil[${i}] không hữu hạn`);
      assert.ok(Number.isFinite(world.e.speedMul[i]), `speedMul[${i}] không hữu hạn`);
      assert.ok(Number.isFinite(world.e.big[i]), `big[${i}] không hữu hạn`);
      assert.ok(Number.isFinite(world.e.baseSpeed[i]), `baseSpeed[${i}] không hữu hạn`);
    }
    for (const tower of world.towers) {
      assert.ok(Number.isFinite(tower.cdLeft));
      assert.ok(Number.isFinite(tower.level));
      assert.ok(Number.isFinite(tower.kills));
      assert.ok(Number.isFinite(tower.damage));
      assert.ok(Number.isFinite(tower.hasteUntil));
    }
    for (const shot of world.shots) {
      assert.ok(Number.isFinite(shot.x0));
      assert.ok(Number.isFinite(shot.z0));
      assert.ok(Number.isFinite(shot.x1));
      assert.ok(Number.isFinite(shot.z1));
      assert.ok(Number.isFinite(shot.t));
    }
    assert.ok(world.scores.size > 0, 'scores phải có dữ liệu sau 90 giây');
    assert.ok(events.some((event) => event.type === 'wave'));
    assert.ok(events.some((event) => event.type === 'kill'));
    assert.deepEqual(world.drain(), []);
  }

  {
    const world = createWorld({ seed: 1 });
    world.addTower('u1', 'An', 'cung');
    world.spawnBoss('Người Gọi Boss', 100);
    world.scores.set('u1', { name: 'An', kills: 3, points: 5 });
    world.baseHp = 1;
    const grunt = spawnEnemy(world, 'grunt');
    world.e.dist[grunt] = world.map.pathLength - 0.01;
    world.step(0.1);
    assert.equal(world.state, 'over');
    assert.equal(world.baseHp, 0);
    close(world.timer, TD.resultSeconds, 'timer khi thua sai');
    const timeAtOver = world.time;
    const overEvents = world.drain();
    assert.ok(overEvents.some((event) => event.type === 'leak'));
    assert.ok(overEvents.some((event) => event.type === 'over'));
    world.step(0.05);
    assert.equal(world.state, 'over');
    close(world.time, timeAtOver, 'thời gian không đổi khi chờ kết quả');

    let guard = 0;
    while (world.state === 'over' && guard < 1000) {
      world.step(0.05);
      guard += 1;
    }
    assert.ok(guard < 1000, 'phải tự restart sau resultSeconds');
    assert.equal(world.state, 'playing');
    assert.equal(world.wave, 0);
    assert.equal(world.towers.length, 0);
    assert.ok(world.map.slots.every((slot) => slot.ownerIndex === -1));
    assert.equal(world.bossNames.length, 0);
    assert.equal(world.scores.size, 0);
    assert.equal(world.baseHp, world.baseMax);
    assert.equal(world.timer, TD.waveBreak);
    assert.equal(world.waveActive, false);
    assert.equal(world.spawn.entries.length, 0);
    assert.equal(world.spawn.next, 0);
    assert.equal(world.spawn.t, 0);
    assert.equal(world.shotHead, 0);
    assert.ok(world.shots.every((shot) => shot.t === 0 && shot.type === ''));
    assert.ok(world.e.alive.every((value) => value === 0));
    close(world.time, timeAtOver, 'restart phải giữ nguyên time');
    assert.deepEqual(world.drain(), []);

    const afterRestart = world.addTower('u1', 'An', 'cung');
    assert.equal(afterRestart.ok, true);
    assert.equal(afterRestart.tower.slot, 0);
  }

  {
    const world = createWorld({ seed: 1 });
    world.scores.set('a', { name: 'An', kills: 2, points: 4 });
    world.scores.set('b', { name: 'Binh', kills: 5, points: 10 });
    world.scores.set('c', { name: 'Chi', kills: 2, points: 6 });
    world.scores.set('d', { name: 'Dung', kills: 1, points: 1 });
    assert.deepEqual(world.leaderboard(), [
      { ownerId: 'b', name: 'Binh', kills: 5 },
      { ownerId: 'a', name: 'An', kills: 2 },
      { ownerId: 'c', name: 'Chi', kills: 2 },
      { ownerId: 'd', name: 'Dung', kills: 1 },
    ]);
    assert.deepEqual(world.leaderboard(2), [
      { ownerId: 'b', name: 'Binh', kills: 5 },
      { ownerId: 'a', name: 'An', kills: 2 },
    ]);
    assert.deepEqual(world.leaderboard(0), []);
  }

  {
    const world = createWorld({ seed: 1 });
    world.emit({ type: 'freeze' });
    world.emit({ type: 'nuke' });
    assert.deepEqual(world.drain().map((event) => event.type), ['freeze', 'nuke']);
    assert.deepEqual(world.drain(), []);
    for (let i = 0; i < 300; i += 1) world.emit({ type: 'x', i });
    const capped = world.drain();
    assert.equal(capped.length, 256);
    assert.equal(capped[0].i, 44);
    assert.equal(capped[255].i, 299);
    assert.deepEqual(world.drain(), []);
  }

  console.log('world.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
