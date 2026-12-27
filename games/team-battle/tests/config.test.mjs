import assert from 'node:assert/strict';
import {
  ARENA,
  TEAMS,
  KIND,
  SKILL,
  LIMITS,
  BASE_HP,
  GIFT_TIERS,
  TEAM_ALIASES,
  HONOR,
  GIFT_CONTROL,
} from '../src/core/config.js';

try {
  // Hai phe: id 0/1, hướng hành quân -1/+1.
  assert.equal(TEAMS.length, 2);
  assert.equal(TEAMS[0].id, 0);
  assert.equal(TEAMS[0].dir, -1);
  assert.equal(TEAMS[1].id, 1);
  assert.equal(TEAMS[1].dir, 1);

  // Bậc quà giảm dần theo min và có bậc thấp nhất min=1.
  for (let i = 0; i < GIFT_TIERS.length; i += 1) {
    assert.equal(typeof GIFT_TIERS[i].min, 'number');
    if (i > 0) {
      assert.ok(GIFT_TIERS[i - 1].min > GIFT_TIERS[i].min);
    }
  }
  assert.ok(GIFT_TIERS.some((tier) => tier.min === 1));

  // Vinh danh: bậc giảm dần theo min, có bậc min=1 và các ngưỡng hợp lệ.
  for (let i = 0; i < HONOR.TIERS.length; i += 1) {
    assert.equal(typeof HONOR.TIERS[i].min, 'number');
    if (i > 0) {
      assert.ok(HONOR.TIERS[i - 1].min > HONOR.TIERS[i].min);
    }
  }
  assert.ok(HONOR.TIERS.some((tier) => tier.min === 1));
  assert.ok(HONOR.THANKS_MIN_COINS < HONOR.KING_MIN_COINS);
  assert.ok(HONOR.QUEUE_MAX >= 2);
  assert.equal(HONOR.DONOR_ROWS, 3);
  assert.ok(HONOR.THANKS_SECONDS > 0);
  assert.ok(HONOR.KING_SECONDS > 0);

  // Từ khoá chọn phe: 2 mảng, mỗi mảng không trùng phần tử.
  assert.equal(TEAM_ALIASES.length, 2);
  for (const aliases of TEAM_ALIASES) {
    assert.ok(Array.isArray(aliases));
    assert.equal(new Set(aliases).size, aliases.length);
  }

  // KIND/SKILL/LIMITS/BASE_HP tồn tại và đúng kiểu.
  for (const value of Object.values(KIND)) {
    assert.equal(typeof value, 'number');
  }
  for (const value of Object.values(SKILL)) {
    assert.equal(typeof value, 'string');
    assert.ok(value.length > 0);
  }
  for (const value of Object.values(LIMITS)) {
    assert.equal(typeof value, 'number');
    assert.ok(value > 0);
  }
  assert.equal(typeof BASE_HP, 'number');
  assert.ok(BASE_HP > 0);

  // Quà điều khiển: kỹ năng làm chậm và các hằng số liên quan.
  assert.equal(SKILL.SLOW, 'slow');
  assert.ok(GIFT_CONTROL.SLOW_SECONDS > 0);
  assert.ok(0 < GIFT_CONTROL.SLOW_MOVE && GIFT_CONTROL.SLOW_MOVE < 1);
  assert.ok(0 < GIFT_CONTROL.SLOW_ATTACK && GIFT_CONTROL.SLOW_ATTACK < 1);
  assert.ok(GIFT_CONTROL.HEAL_COOLDOWN > 0);
  assert.equal(GIFT_CONTROL.MONSTER_KIND, KIND.GIANT);
  assert.ok(GIFT_CONTROL.MONSTER_MAX_PER_EVENT >= 1);
  assert.ok(GIFT_CONTROL.HEAL_MAX_PER_EVENT >= 1);

  // Toạ độ căn cứ phe 0 khớp ARENA.baseZ.
  assert.equal(ARENA.baseZ, TEAMS[0].baseZ);

  console.log('config.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
