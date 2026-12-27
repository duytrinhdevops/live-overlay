import assert from 'node:assert/strict';
import { ARENA, BASE_HP, KIND, LIMITS } from '../src/core/config.js';
import { UNIT_DEFS } from '../src/sim/units.js';
import {
  countTeam,
  createWorld,
  damageBase,
  drainFx,
  killUnit,
  resetWorld,
  spawnUnit,
  step,
} from '../src/sim/world.js';

try {
  // 1) createWorld khởi tạo đủ trường và cùng seed tái lập cùng chuỗi spawn.
  {
    const world = createWorld(1);
    assert.equal(world.cap, 2 * (LIMITS.maxPerTeam + LIMITS.maxBigPerTeam));
    assert.equal(world.time, 0);
    assert.ok(world.x instanceof Float32Array);
    assert.ok(world.z instanceof Float32Array);
    assert.ok(world.hp instanceof Float32Array);
    assert.ok(world.maxHp instanceof Float32Array);
    assert.ok(world.hurt instanceof Float32Array);
    assert.ok(world.spawnAt instanceof Float32Array);
    assert.equal(world.hurt.length, world.cap);
    assert.equal(world.spawnAt.length, world.cap);
    for (let i = 0; i < world.cap; i++) {
      assert.equal(world.hurt[i], -1000);
      assert.equal(world.spawnAt[i], 0);
    }
    assert.ok(world.cd instanceof Float32Array);
    assert.ok(world.team instanceof Uint8Array);
    assert.ok(world.kind instanceof Uint8Array);
    assert.ok(world.alive instanceof Uint8Array);
    assert.ok(world.target instanceof Int16Array);
    assert.equal(world.target.length, world.cap);
    for (let i = 0; i < world.cap; i++) {
      assert.equal(world.target[i], -1);
      assert.equal(world.owner[i], null);
      assert.equal(world.alive[i], 0);
    }
    assert.equal(world.bases.length, 2);
    for (const base of world.bases) {
      assert.equal(base.hp, BASE_HP);
      assert.equal(base.maxHp, BASE_HP);
    }
    assert.equal(world.slowUntil.length, 2);
    assert.deepEqual(world.slowUntil, [0, 0]);

    const first = createWorld(1);
    const second = createWorld(1);
    const plan = [
      [0, KIND.SOLDIER, 'a'],
      [0, KIND.GIANT, 'b'],
      [1, KIND.HERO, null],
      [1, KIND.SOLDIER, 'c'],
      [0, KIND.HERO, 'd'],
    ];
    for (const [team, kind, ownerId] of plan) {
      assert.equal(spawnUnit(first, team, kind, ownerId), spawnUnit(second, team, kind, ownerId));
    }
    const fields = [
      'time', 'cap', 'x', 'z', 'hp', 'maxHp', 'cd', 'team', 'kind', 'alive',
      'target', 'owner', 'bases', 'rageUntil', 'fx', 'timers', 'stats',
    ];
    for (const field of fields) {
      assert.deepEqual(first[field], second[field], `trường ${field} phải tái lập được`);
    }
    assert.equal(first.rng.next(), second.rng.next());
  }

  // 1b) Điểm sinh nằm trong sân, phía trước căn cứ của từng phe.
  {
    const world = createWorld(11);
    const red = spawnUnit(world, 0, KIND.SOLDIER);
    const blue = spawnUnit(world, 1, KIND.SOLDIER);
    assert.notEqual(red, -1);
    assert.notEqual(blue, -1);
    assert.ok(Math.abs(world.z[red] - 13.5) < 1e-3, `z phe 0 phải ~13.5, nhận ${world.z[red]}`);
    assert.ok(Math.abs(world.z[blue] + 13.5) < 1e-3, `z phe 1 phải ~-13.5, nhận ${world.z[blue]}`);
    const maxX = 0.8 * ARENA.halfW;
    for (const index of [red, blue]) {
      assert.ok(Math.abs(world.z[index]) <= ARENA.halfD, `z[${index}] ra ngoài sân`);
      assert.ok(world.x[index] >= -maxX && world.x[index] <= maxX, `x[${index}] ngoài biên spawn`);
    }
  }

  // 2) Giới hạn lính phe 0 là 300; phe 1 vẫn spawn được.
  {
    const world = createWorld(2);
    for (let i = 0; i < LIMITS.maxPerTeam; i++) {
      assert.notEqual(spawnUnit(world, 0, KIND.SOLDIER), -1);
    }
    assert.equal(spawnUnit(world, 0, KIND.SOLDIER), -1);
    assert.equal(countTeam(world, 0, KIND.SOLDIER), LIMITS.maxPerTeam);
    assert.notEqual(spawnUnit(world, 1, KIND.SOLDIER), -1);
    assert.equal(countTeam(world, 1, KIND.SOLDIER), 1);
    assert.equal(world.stats.spawned[0], LIMITS.maxPerTeam);
    assert.equal(world.stats.spawned[1], 1);
  }

  // 3) Khổng lồ + tướng dùng chung giới hạn 12 mỗi phe.
  {
    const world = createWorld(3);
    for (let i = 0; i < LIMITS.maxBigPerTeam; i++) {
      assert.notEqual(spawnUnit(world, 0, KIND.GIANT), -1);
    }
    assert.equal(spawnUnit(world, 0, KIND.GIANT), -1);
    assert.equal(spawnUnit(world, 0, KIND.HERO), -1);
    assert.equal(countTeam(world, 0, KIND.GIANT), LIMITS.maxBigPerTeam);
    assert.notEqual(spawnUnit(world, 1, KIND.HERO), -1);
  }

  // 4) killUnit giải phóng ô và spawnUnit tái dùng đúng ô đó.
  {
    const world = createWorld(4);
    const first = spawnUnit(world, 0, KIND.SOLDIER, 'u1');
    const second = spawnUnit(world, 0, KIND.SOLDIER, 'u2');
    assert.notEqual(first, second);

    killUnit(world, first);
    assert.equal(world.alive[first], 0);
    assert.equal(world.hp[first], 0);
    assert.equal(world.owner[first], null);
    assert.equal(world.target[first], -1);
    assert.equal(countTeam(world, 0), 1);

    const reused = spawnUnit(world, 0, KIND.GIANT, 'u3');
    assert.equal(reused, first);
    assert.equal(world.alive[reused], 1);
    assert.equal(world.kind[reused], KIND.GIANT);
    assert.equal(world.hp[reused], UNIT_DEFS[KIND.GIANT].hp);
    assert.equal(world.maxHp[reused], UNIT_DEFS[KIND.GIANT].hp);
    assert.equal(world.owner[reused], 'u3');
    assert.equal(world.target[reused], -1);
    assert.ok(world.cd[reused] >= 0 && world.cd[reused] < UNIT_DEFS[KIND.GIANT].cooldown);
  }

  // 5) countTeam đếm đúng theo phe, có lọc kind hoặc không.
  {
    const world = createWorld(5);
    spawnUnit(world, 0, KIND.SOLDIER);
    spawnUnit(world, 0, KIND.SOLDIER);
    spawnUnit(world, 0, KIND.GIANT);
    spawnUnit(world, 0, KIND.HERO);
    spawnUnit(world, 1, KIND.HERO);

    assert.equal(countTeam(world, 0), 4);
    assert.equal(countTeam(world, 0, KIND.SOLDIER), 2);
    assert.equal(countTeam(world, 0, KIND.GIANT), 1);
    assert.equal(countTeam(world, 0, KIND.HERO), 1);
    assert.equal(countTeam(world, 1), 1);
    assert.equal(countTeam(world, 1, KIND.HERO), 1);
    assert.equal(countTeam(world, 1, KIND.SOLDIER), 0);
  }

  // 6) Timer chạy khi tới hạn; timer thêm timer mới không làm lệch vòng lặp.
  {
    const world = createWorld(6);
    const ran = [];
    world.timers.push({
      at: 0,
      run(w) {
        ran.push('first');
        w.timers.push({ at: 0, run() { ran.push('nested'); } });
      },
    });
    world.timers.push({ at: 1, run() { ran.push('late'); } });

    step(world, 0.05);
    assert.deepEqual(ran, ['first']);
    assert.ok(world.timers.some((timer) => timer.at === 1));

    step(world, 0);
    assert.deepEqual(ran, ['first', 'nested']);
    assert.equal(world.timers.length, 1);
    assert.equal(world.timers[0].at, 1);
  }

  // 7) Mô phỏng thật 60 giây: giao chiến xảy ra, không NaN, mọi vị trí trong sân.
  {
    const world = createWorld(7);
    for (const team of [0, 1]) {
      for (let i = 0; i < 30; i++) {
        assert.notEqual(spawnUnit(world, team, KIND.SOLDIER), -1);
      }
    }

    const dt = 1 / 30;
    assert.doesNotThrow(() => {
      for (let i = 0; i < 60 * 30; i++) {
        step(world, dt);
        drainFx(world);
      }
    });

    const lostUnits = countTeam(world, 0) < 30 || countTeam(world, 1) < 30;
    const damagedBase = world.bases[0].hp < BASE_HP || world.bases[1].hp < BASE_HP;
    assert.ok(lostUnits || damagedBase, 'sau 60 giây phải có quân giảm hoặc căn cứ bị đánh');

    for (let i = 0; i < world.cap; i++) {
      assert.ok(!Number.isNaN(world.hp[i]), `hp[${i}] không được NaN`);
      if (!world.alive[i]) continue;
      assert.ok(Number.isFinite(world.x[i]), `x[${i}] phải hữu hạn`);
      assert.ok(Number.isFinite(world.z[i]), `z[${i}] phải hữu hạn`);
      assert.ok(world.x[i] >= -ARENA.halfW && world.x[i] <= ARENA.halfW, `x[${i}] ra ngoài sân`);
      assert.ok(world.z[i] >= -ARENA.halfD && world.z[i] <= ARENA.halfD, `z[${i}] ra ngoài sân`);
    }
  }

  // 8) drainFx trả mảng cũ, thay mảng mới, giữ tối đa maxFx và bỏ cũ nhất.
  {
    const world = createWorld(8);
    const original = world.fx;
    for (let i = 0; i < LIMITS.maxFx + 7; i++) {
      world.fx.push({ type: 'hit', x: i, z: 0, team: 0 });
    }
    const drained = drainFx(world);
    assert.equal(drained, original);
    assert.notEqual(world.fx, original);
    assert.equal(world.fx.length, 0);
    assert.equal(drained.length, LIMITS.maxFx);
    assert.equal(drained[0].x, 7);
    assert.equal(drained[drained.length - 1].x, LIMITS.maxFx + 6);
  }

  // 9) damageBase kẹp về 0 và resetWorld hồi căn cứ, xoá quân.
  {
    const world = createWorld(9);
    damageBase(world, 0, BASE_HP + 100);
    assert.equal(world.bases[0].hp, 0);
    damageBase(world, 0, 10);
    assert.equal(world.bases[0].hp, 0);
    assert.ok(world.fx.some((fx) => fx.type === 'basehit' && fx.team === 0));

    spawnUnit(world, 0, KIND.SOLDIER);
    spawnUnit(world, 1, KIND.HERO);
    world.rageUntil[0] = 5;
    world.slowUntil = [5, 6];
    world.timers.push({ at: 5, run() {} });
    resetWorld(world);

    assert.equal(world.time, 0);
    for (const base of world.bases) {
      assert.equal(base.hp, BASE_HP);
      assert.equal(base.maxHp, BASE_HP);
    }
    assert.equal(countTeam(world, 0), 0);
    assert.equal(countTeam(world, 1), 0);
    assert.equal(world.fx.length, 0);
    assert.equal(world.timers.length, 0);
    assert.deepEqual(world.rageUntil, [0, 0]);
    assert.deepEqual(world.slowUntil, [0, 0]);
  }

  // 10) Dấu thời gian xuất hiện/bị đánh chỉ để hiển thị và được đặt lại khi reset.
  {
    const world = createWorld(10);
    world.time = 5;
    const slot = spawnUnit(world, 0, KIND.SOLDIER);
    assert.notEqual(slot, -1);
    assert.equal(world.spawnAt[slot], 5);
    assert.equal(world.hurt[slot], -1000);

    world.time = 7;
    world.hurt[slot] = 6;
    resetWorld(world);
    for (let i = 0; i < world.cap; i++) {
      assert.equal(world.spawnAt[i], 0);
      assert.equal(world.hurt[i], -1000);
    }
  }

  console.log('PASS world.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
