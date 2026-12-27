import assert from 'node:assert/strict';
import { ARENA, GIFT_CONTROL, KIND } from '../src/core/config.js';
import { UNIT_DEFS } from '../src/sim/units.js';
import { stepMovement } from '../src/sim/movement.js';

const CAP = 16;
const DT = 1 / 60;

function makeWorld() {
  return {
    time: 0,
    x: new Float32Array(CAP),
    z: new Float32Array(CAP),
    hp: new Float32Array(CAP),
    maxHp: new Float32Array(CAP),
    cd: new Float32Array(CAP),
    team: new Uint8Array(CAP),
    kind: new Uint8Array(CAP),
    alive: new Uint8Array(CAP),
    target: new Int16Array(CAP),
    owner: new Array(CAP).fill(null),
    bases: [{ hp: 1500, maxHp: 1500 }, { hp: 1500, maxHp: 1500 }],
    rageUntil: [0, 0],
    fx: [],
    timers: [],
    stats: { kills: [0, 0], spawned: [0, 0] },
  };
}

function put(world, index, unit) {
  const kind = unit.kind ?? KIND.SOLDIER;
  const def = UNIT_DEFS[kind];
  world.team[index] = unit.team ?? 0;
  world.kind[index] = kind;
  world.x[index] = unit.x ?? 0;
  world.z[index] = unit.z ?? 0;
  world.hp[index] = unit.alive === false ? 0 : def.hp;
  world.maxHp[index] = def.hp;
  world.alive[index] = unit.alive === false ? 0 : 1;
  world.target[index] = unit.target ?? -1;
  return index;
}

const soldier = UNIT_DEFS[KIND.SOLDIER];
const near = (a, b, eps = 1e-5) => Math.abs(a - b) <= eps;

try {
  // 1) Phe 0 không có mục tiêu: tiến về -z đúng quãng speed * dt.
  {
    const world = makeWorld();
    put(world, 0, { team: 0, target: -1 });
    stepMovement(world, DT);
    assert.ok(near(world.z[0], -soldier.speed * DT), `phe 0 phải tiến về -z, nhận ${world.z[0]}`);
    assert.ok(near(world.x[0], 0), 'x=0 phải giữ nguyên');
  }

  // 2) Phe 1 không có mục tiêu: tiến về +z đúng quãng speed * dt.
  {
    const world = makeWorld();
    put(world, 0, { team: 1, target: -1 });
    stepMovement(world, DT);
    assert.ok(near(world.z[0], soldier.speed * DT), `phe 1 phải tiến về +z, nhận ${world.z[0]}`);
  }

  // 3) Có mục tiêu sống: ngoài tầm thì tiến lại gần, trong tầm thì đứng yên.
  {
    const world = makeWorld();
    put(world, 0, { team: 0, x: 0, z: 0, target: 1 });
    put(world, 1, { team: 1, x: 0, z: -5, target: -2 });
    stepMovement(world, DT);
    const distFar = Math.abs(world.z[0] - world.z[1]);
    assert.ok(near(distFar, 5 - soldier.speed * DT), `khoảng cách sau 1 bước sai: ${distFar}`);

    const world2 = makeWorld();
    put(world2, 0, { team: 0, x: 0, z: 0, target: 1 });
    put(world2, 1, { team: 1, x: 0, z: -1, target: -2 });
    stepMovement(world2, DT);
    assert.equal(world2.x[0], 0, 'trong tầm phải đứng yên x');
    assert.equal(world2.z[0], 0, 'trong tầm phải đứng yên z');
    assert.equal(world2.x[1], 0);
    assert.equal(world2.z[1], -1);
  }

  // 4) target -2 (đánh căn cứ địch): đứng yên.
  {
    const world = makeWorld();
    put(world, 0, { team: 0, x: 3, z: 2, target: -2 });
    stepMovement(world, DT);
    assert.equal(world.x[0], 3);
    assert.equal(world.z[0], 2);
  }

  // 5) Cuồng nộ: tốc độ nhanh gấp 1.5; hết hiệu lực thì trở lại bình thường.
  {
    const world = makeWorld();
    world.rageUntil[0] = 5;
    put(world, 0, { team: 0, target: -1 });
    stepMovement(world, DT);
    assert.ok(near(world.z[0], -soldier.speed * 1.5 * DT), `cuồng nộ phải nhanh 1.5 lần, nhận ${world.z[0]}`);

    const expired = makeWorld();
    expired.time = 5;
    expired.rageUntil[0] = 5;
    put(expired, 0, { team: 0, target: -1 });
    stepMovement(expired, DT);
    assert.ok(near(expired.z[0], -soldier.speed * DT), 'hết cuồng nộ phải về tốc độ thường');
  }

  // 6) Hai lính chồng khít bị tách ra, giữ khoảng cách >= 0.9 * tổng bán kính sau 10 bước.
  {
    const world = makeWorld();
    put(world, 0, { team: 0, x: 0, z: 0, target: -2 });
    put(world, 1, { team: 0, x: 0, z: 0, target: -2 });
    for (let k = 0; k < 10; k++) stepMovement(world, DT);
    const dx = world.x[1] - world.x[0];
    const dz = world.z[1] - world.z[0];
    const dist = Math.sqrt(dx * dx + dz * dz);
    const sumRadius = soldier.radius + soldier.radius;
    assert.ok(dist >= 0.9 * sumRadius, `hai lính phải tách ra, khoảng cách ${dist}`);
    assert.ok(Number.isFinite(world.x[0]) && Number.isFinite(world.x[1]));
  }

  // 7) Lính vượt biên x=100 bị kẹp về halfW - radius; z cũng bị kẹp trong [-halfD, halfD].
  {
    const world = makeWorld();
    put(world, 0, { team: 0, x: 100, z: 0, target: -2 });
    stepMovement(world, DT);
    assert.ok(near(world.x[0], ARENA.halfW - soldier.radius), `x phải kẹp về biên, nhận ${world.x[0]}`);

    const world2 = makeWorld();
    put(world2, 0, { team: 0, x: -100, z: 100, target: -2 });
    stepMovement(world2, DT);
    assert.ok(near(world2.x[0], -(ARENA.halfW - soldier.radius)));
    assert.equal(world2.z[0], ARENA.halfD);
  }

  // 8) Mục tiêu đã chết: hành xử như không có mục tiêu, tiến theo dir.
  {
    const world = makeWorld();
    put(world, 0, { team: 0, x: 0, z: 0, target: 1 });
    put(world, 1, { team: 1, x: 0, z: -5, target: -1, alive: false });
    stepMovement(world, DT);
    assert.ok(near(world.z[0], -soldier.speed * DT), 'mục tiêu chết phải tiến theo dir');
    assert.equal(world.z[1], -5, 'lính chết không được di chuyển');
  }

  // 9) Làm chậm: cùng số bước thì quãng đường giảm theo SLOW_MOVE.
  {
    const normal = makeWorld();
    normal.slowUntil = [0, 0];
    put(normal, 0, { team: 0, target: -1 });
    const slowed = makeWorld();
    slowed.slowUntil = [0, 0];
    slowed.slowUntil[0] = 100;
    put(slowed, 0, { team: 0, target: -1 });

    for (let k = 0; k < 60; k++) {
      stepMovement(normal, DT);
      stepMovement(slowed, DT);
    }
    const normalDist = Math.abs(normal.z[0]);
    const slowedDist = Math.abs(slowed.z[0]);
    assert.ok(
      Math.abs(slowedDist / normalDist - GIFT_CONTROL.SLOW_MOVE) <= 0.01,
      `làm chậm phải nhân SLOW_MOVE, tỉ lệ ${slowedDist / normalDist}`,
    );
  }

  // 10) Cuồng nộ và làm chậm cùng lúc nhân cả hai hệ số.
  {
    const world = makeWorld();
    world.rageUntil[0] = 5;
    world.slowUntil = [0, 0];
    world.slowUntil[0] = 100;
    put(world, 0, { team: 0, target: -1 });
    stepMovement(world, DT);
    assert.ok(
      near(world.z[0], -soldier.speed * 1.5 * GIFT_CONTROL.SLOW_MOVE * DT),
      `cuồng nộ và chậm phải nhân 1.5 * SLOW_MOVE, nhận ${world.z[0]}`,
    );
  }

  // 11) World giả không có slowUntil vẫn chạy như cũ.
  {
    const world = makeWorld();
    assert.equal(world.slowUntil, undefined);
    put(world, 0, { team: 0, target: -1 });
    stepMovement(world, DT);
    assert.ok(near(world.z[0], -soldier.speed * DT), 'thiếu slowUntil phải giữ tốc độ cũ');
  }

  console.log('PASS movement.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
