import assert from 'node:assert/strict';
import { ARENA, GIFT_CONTROL, KIND, RAGE_SECONDS, SKILL, TEAMS } from '../src/core/config.js';
import { UNIT_DEFS } from '../src/sim/units.js';
import { countTeam, createWorld, spawnUnit, step } from '../src/sim/world.js';
import { applySkill } from '../src/sim/skills.js';

function stepSeconds(world, seconds) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) step(world, dt);
}

try {
  // 1) Cuồng nộ: đặt hạn cuồng nộ đúng thời điểm và đẩy fx rage cho đúng phe.
  {
    const world = createWorld(1);
    world.time = 4.25;

    applySkill(world, 0, SKILL.RAGE);

    assert.equal(world.rageUntil[0], 4.25 + RAGE_SECONDS);
    assert.equal(world.rageUntil[1], 0);
    assert.ok(world.fx.some((fx) => fx.type === 'rage' && fx.team === 0));

    // Phe còn lại giữ nguyên mốc cuồng nộ khi phe 1 dùng kỹ năng.
    applySkill(world, 1, SKILL.RAGE);
    assert.equal(world.rageUntil[1], 4.25 + RAGE_SECONDS);
    assert.equal(world.rageUntil[0], 4.25 + RAGE_SECONDS);
  }

  // 1b) Làm chậm: đặt hạn cho đúng phe bị chậm, fx nằm gần căn cứ phe đó, và làm mới không cộng dồn.
  {
    const world = createWorld(1);
    world.time = 2.5;
    world.slowUntil[0] = 7;

    applySkill(world, 1, SKILL.SLOW);

    assert.equal(world.slowUntil[1], world.time + GIFT_CONTROL.SLOW_SECONDS);
    assert.equal(world.slowUntil[0], 7);
    const slows = world.fx.filter((fx) => fx.type === 'slow');
    assert.equal(slows.length, 1);
    assert.equal(slows[0].team, 1);
    assert.equal(slows[0].x, 0);
    assert.equal(slows[0].z, TEAMS[1].baseZ + TEAMS[1].dir * 6);
    assert.equal(slows[0].radius, 5);

    world.time += 3;
    applySkill(world, 1, SKILL.SLOW);
    assert.equal(world.slowUntil[1], world.time + GIFT_CONTROL.SLOW_SECONDS);
  }

  // 2) Hồi máu: căn cứ +20% maxHp, lính nhà bị thương +50% maxHp, đều kẹp maxHp.
  {
    const world = createWorld(2);
    world.bases[0].hp = world.bases[0].maxHp - 500;
    const enemyBaseHp = world.bases[1].hp;

    const hurt = spawnUnit(world, 0, KIND.SOLDIER, 'a');
    const nearFull = spawnUnit(world, 0, KIND.SOLDIER, 'b');
    const giantHurt = spawnUnit(world, 0, KIND.GIANT, 'c');
    const enemyHurt = spawnUnit(world, 1, KIND.SOLDIER, 'e');
    assert.notEqual(hurt, -1);
    assert.notEqual(nearFull, -1);
    assert.notEqual(giantHurt, -1);
    assert.notEqual(enemyHurt, -1);

    world.hp[hurt] = 5;
    world.hp[nearFull] = 35;
    world.hp[giantHurt] = 100;
    world.hp[enemyHurt] = 5;

    applySkill(world, 0, SKILL.HEAL);

    assert.equal(world.bases[0].hp, world.bases[0].maxHp - 200);
    assert.equal(world.bases[1].hp, enemyBaseHp);
    assert.equal(world.hp[hurt], 5 + UNIT_DEFS[KIND.SOLDIER].hp * 0.5);
    assert.equal(world.hp[nearFull], UNIT_DEFS[KIND.SOLDIER].hp);
    assert.equal(world.hp[giantHurt], 100 + UNIT_DEFS[KIND.GIANT].hp * 0.5);
    assert.equal(world.hp[enemyHurt], 5);
    assert.ok(world.fx.some((fx) => fx.type === 'heal' && fx.team === 0));

    // Hồi thêm lần nữa khi căn cứ sắp đầy: máu không vượt maxHp.
    world.bases[0].hp = world.bases[0].maxHp - 10;
    applySkill(world, 0, SKILL.HEAL);
    assert.equal(world.bases[0].hp, world.bases[0].maxHp);
    assert.equal(world.hp[hurt], UNIT_DEFS[KIND.SOLDIER].hp);
  }

  // 3) Thiên thạch: 10 timer cách nhau 0.15s, rơi ở nửa sân phe 1, chỉ gây
  //    sát thương lính phe 1 và không đụng lính phe 0.
  {
    const world = createWorld(3);

    // 60 lính phe 1 rải khắp nửa sân phe 1 (z từ -14 tới -1, x từ -8 tới 8).
    const cols = 10;
    const rows = 6;
    const enemyIds = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const id = spawnUnit(world, 1, KIND.SOLDIER, `enemy-${r}-${c}`);
        assert.notEqual(id, -1);
        world.x[id] = -8 + (c * 16) / (cols - 1);
        world.z[id] = -14 + (r * 13) / (rows - 1);
        enemyIds.push(id);
      }
    }
    assert.equal(enemyIds.length, 60);

    // Lính phe 0 đứng sát căn cứ nhà, ngoài vùng rơi của thiên thạch.
    const friendlyIds = [];
    for (let c = 0; c < 12; c++) {
      const id = spawnUnit(world, 0, KIND.SOLDIER, `friendly-${c}`);
      assert.notEqual(id, -1);
      world.x[id] = -8 + (c * 16) / 11;
      world.z[id] = ARENA.halfD;
      friendlyIds.push(id);
    }

    applySkill(world, 0, SKILL.METEOR);
    assert.equal(world.timers.length, 10);
    for (let k = 1; k < world.timers.length; k++) {
      const gap = world.timers[k].at - world.timers[k - 1].at;
      assert.ok(Math.abs(gap - 0.15) < 1e-9, `khoảng cách timer ${k} phải là 0.15s, nhận ${gap}`);
    }

    stepSeconds(world, 3);

    const enemyLeft = countTeam(world, 1, KIND.SOLDIER);
    assert.ok(
      enemyLeft < 60 || enemyIds.some((id) => world.alive[id] && world.hp[id] < UNIT_DEFS[KIND.SOLDIER].hp),
    );
    assert.ok(world.stats.kills[0] > 0, 'phe 0 phải được cộng kill khi thiên thạch hạ lính phe 1');
    assert.equal(world.stats.kills[0], 60 - enemyLeft);
    assert.ok(
      enemyIds.some((id) => world.hurt[id] > -1000),
      'thiên thạch phải ghi dấu thời điểm bị đánh cho lính trúng đòn',
    );

    // Lính phe 1 bị hạ phải được dọn ô đúng như combat.
    for (const id of enemyIds) {
      if (!world.alive[id]) {
        assert.equal(world.owner[id], null);
        assert.equal(world.target[id], -1);
      }
    }

    // Lính phe 0 không bị ảnh hưởng.
    assert.equal(countTeam(world, 0, KIND.SOLDIER), friendlyIds.length);
    assert.equal(world.stats.kills[1], 0);
    for (const id of friendlyIds) {
      assert.equal(world.alive[id], 1);
      assert.equal(world.hp[id], UNIT_DEFS[KIND.SOLDIER].hp);
    }

    const meteors = world.fx.filter((fx) => fx.type === 'meteor');
    assert.ok(meteors.length >= 5, `phải có ít nhất 5 fx meteor, nhận ${meteors.length}`);
    for (const fx of meteors) {
      assert.equal(fx.team, 0);
      assert.equal(fx.radius, 2.2);
      assert.ok(fx.z <= 0 && fx.z >= TEAMS[1].baseZ, `z=${fx.z} phải nằm trong nửa sân phe 1`);
      assert.ok(Math.abs(fx.x) <= ARENA.halfW - 1 + 1e-9, `x=${fx.x} vượt biên`);
    }
  }

  // 4) Kỹ năng lạ ném lỗi, không để lại hiệu ứng/timer.
  {
    const world = createWorld(4);
    assert.throws(() => applySkill(world, 0, 'khong-ton-tai'), Error);
    assert.equal(world.timers.length, 0);
    assert.equal(world.fx.length, 0);
  }

  console.log('skills.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
