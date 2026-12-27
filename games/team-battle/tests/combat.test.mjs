import assert from 'node:assert/strict';
import { ARENA, BASE_HP, GIFT_CONTROL, KIND, TEAMS } from '../src/core/config.js';
import { UNIT_DEFS } from '../src/sim/units.js';
import { stepCombat } from '../src/sim/combat.js';

function createMockWorld(cap = 4) {
  return {
    cap,
    time: 0,
    x: new Float32Array(cap),
    z: new Float32Array(cap),
    hp: new Float32Array(cap),
    maxHp: new Float32Array(cap),
    hurt: new Float32Array(cap).fill(-1000),
    cd: new Float32Array(cap),
    team: new Uint8Array(cap),
    kind: new Uint8Array(cap),
    alive: new Uint8Array(cap),
    target: new Int16Array(cap).fill(-1),
    owner: new Array(cap).fill(null),
    bases: [
      { hp: BASE_HP, maxHp: BASE_HP },
      { hp: BASE_HP, maxHp: BASE_HP },
    ],
    rageUntil: [0, 0],
    fx: [],
    timers: [],
    stats: { kills: [0, 0], spawned: [0, 0] },
  };
}

function addUnit(world, index, options) {
  const kind = options.kind ?? KIND.SOLDIER;
  world.x[index] = options.x;
  world.z[index] = options.z;
  world.hp[index] = options.hp ?? UNIT_DEFS[kind].hp;
  world.maxHp[index] = UNIT_DEFS[kind].hp;
  world.cd[index] = options.cd ?? 0;
  world.team[index] = options.team;
  world.kind[index] = kind;
  world.alive[index] = 1;
  world.target[index] = options.target ?? -1;
  world.owner[index] = options.owner ?? null;
}

function randomSequence(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

try {
  // Hai lính khác phe cách 3m phải nhắm nhau dù ngoài tầm đánh.
  {
    const world = createMockWorld(2);
    addUnit(world, 0, { team: 0, x: 0, z: 0 });
    addUnit(world, 1, { team: 1, x: 3, z: 0 });

    stepCombat(world, 0);

    assert.equal(world.target[0], 1);
    assert.equal(world.target[1], 0);
    assert.equal(world.hp[0], Math.fround(UNIT_DEFS[KIND.SOLDIER].hp));
    assert.equal(world.hp[1], Math.fround(UNIT_DEFS[KIND.SOLDIER].hp));
  }

  // Đánh trúng gây đúng sát thương, đặt lại hồi chiêu và đẩy fx hit.
  {
    const world = createMockWorld(2);
    addUnit(world, 0, { team: 0, x: 0, z: 0, cd: 0 });
    addUnit(world, 1, { team: 1, x: 1, z: 0, cd: 10 });
    world.time = 2.5;

    stepCombat(world, 0);

    assert.equal(world.target[0], 1);
    assert.equal(world.hurt[1], world.time);
    assert.equal(
      world.hp[1],
      Math.fround(UNIT_DEFS[KIND.SOLDIER].hp - UNIT_DEFS[KIND.SOLDIER].damage),
    );
    assert.equal(world.hp[0], Math.fround(UNIT_DEFS[KIND.SOLDIER].hp));
    assert.equal(world.cd[0], Math.fround(UNIT_DEFS[KIND.SOLDIER].cooldown));
    assert.equal(world.cd[1], Math.fround(10));
    assert.equal(world.fx.length, 1);
    assert.deepEqual(world.fx[0], { type: 'hit', x: 1, z: 0, team: 0 });
  }

  // Mục tiêu hết máu bị hạ ngay, cộng kill cho phe tấn công và đẩy fx death.
  {
    const world = createMockWorld(2);
    addUnit(world, 0, { team: 0, x: 0, z: 0, cd: 0 });
    addUnit(world, 1, {
      team: 1,
      x: 1,
      z: 0,
      hp: UNIT_DEFS[KIND.SOLDIER].damage,
      cd: 10,
      owner: 'nguoi-choi-1',
    });

    stepCombat(world, 0);

    assert.equal(world.alive[1], 0);
    assert.equal(world.owner[1], null);
    assert.equal(world.target[1], -1);
    assert.deepEqual(world.stats.kills, [1, 0]);
    assert.equal(world.cd[1], Math.fround(10));
    assert.ok(world.fx.some((fx) => fx.type === 'hit'));
    const deathFx = world.fx.find((fx) => fx.type === 'death');
    assert.deepEqual(deathFx, {
      type: 'death',
      x: 1,
      z: 0,
      team: 1,
      kind: KIND.SOLDIER,
    });

    // Bước sau lính sống không còn giữ mục tiêu đã chết.
    stepCombat(world, 0.1);
    assert.equal(world.target[0], -1);
  }

  // Cuồng nộ nhân 1.5 sát thương.
  {
    const world = createMockWorld(2);
    addUnit(world, 0, { team: 0, x: 0, z: 0 });
    addUnit(world, 1, { team: 1, x: 1, z: 0, cd: 10 });
    world.time = 1;
    world.rageUntil[0] = 2;

    stepCombat(world, 0);

    assert.equal(
      world.hp[1],
      Math.fround(UNIT_DEFS[KIND.SOLDIER].hp - UNIT_DEFS[KIND.SOLDIER].damage * 1.5),
    );
  }

  // Đứng sát căn cứ địch thì nhắm căn cứ và trừ máu căn cứ địch.
  {
    const world = createMockWorld(1);
    addUnit(world, 0, { team: 0, x: 2.5, z: TEAMS[1].baseZ + 2 });

    stepCombat(world, 0);

    assert.equal(world.target[0], -2);
    assert.equal(world.bases[1].hp, BASE_HP - UNIT_DEFS[KIND.SOLDIER].damage);
    assert.equal(world.bases[0].hp, BASE_HP);
    assert.equal(world.cd[0], Math.fround(UNIT_DEFS[KIND.SOLDIER].cooldown));
    assert.deepEqual(world.fx, [
      { type: 'basehit', x: 2.5, z: TEAMS[1].baseZ, team: 1 },
    ]);
  }

  // Hồi chiêu còn dương thì không được đánh.
  {
    const world = createMockWorld(2);
    addUnit(world, 0, { team: 0, x: 0, z: 0, cd: 0.5 });
    addUnit(world, 1, { team: 1, x: 1, z: 0, cd: 5 });

    stepCombat(world, 0.1);

    assert.equal(world.target[0], 1);
    assert.equal(world.hp[1], Math.fround(UNIT_DEFS[KIND.SOLDIER].hp));
    assert.ok(Math.abs(world.cd[0] - 0.4) < 1e-6);
    assert.equal(world.fx.length, 0);
  }

  // Làm chậm: hồi chiêu giảm theo SLOW_ATTACK; các world khác vẫn bình thường.
  {
    const normal = createMockWorld(1);
    normal.slowUntil = [0, 0];
    addUnit(normal, 0, { team: 0, x: 0, z: 0, cd: 1 });
    stepCombat(normal, 0.5);
    assert.ok(Math.abs(normal.cd[0] - 0.5) < 1e-6);

    const slowed = createMockWorld(1);
    slowed.slowUntil = [0, 0];
    slowed.slowUntil[0] = 100;
    addUnit(slowed, 0, { team: 0, x: 0, z: 0, cd: 1 });
    stepCombat(slowed, 0.5);
    assert.ok(
      Math.abs(slowed.cd[0] - (1 - 0.5 * GIFT_CONTROL.SLOW_ATTACK)) < 1e-6,
      `phe bị chậm phải còn 1 - 0.5 * SLOW_ATTACK, nhận ${slowed.cd[0]}`,
    );

    const legacy = createMockWorld(1);
    addUnit(legacy, 0, { team: 0, x: 0, z: 0, cd: 1 });
    stepCombat(legacy, 0.5);
    assert.ok(Math.abs(legacy.cd[0] - 0.5) < 1e-6, 'thiếu slowUntil phải giữ hành vi cũ');
  }

  // 200 lính trộn phe, trộn loại chạy 100 bước không ném lỗi.
  {
    const world = createMockWorld(200);
    const next = randomSequence(0x7f4a7c15);
    for (let i = 0; i < world.cap; i++) {
      addUnit(world, i, {
        team: i % 2,
        kind: i % 3,
        x: (next() * 2 - 1) * ARENA.halfW,
        z: (next() * 2 - 1) * ARENA.halfD,
      });
    }

    assert.doesNotThrow(() => {
      for (let tick = 0; tick < 100; tick++) {
        stepCombat(world, 1 / 60);
        world.time += 1 / 60;
        world.fx.length = 0;
      }
    }, '200 lính chạy 100 bước không được ném lỗi');
    assert.ok(world._combatGrid);
  }

  console.log('combat.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
