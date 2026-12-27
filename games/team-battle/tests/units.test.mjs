import assert from 'node:assert/strict';
import { KIND } from '../src/core/config.js';
import { UNIT_DEFS, unitDef } from '../src/sim/units.js';

const NUMERIC_FIELDS = ['hp', 'damage', 'range', 'speed', 'cooldown', 'radius', 'scale'];

try {
  assert.equal(UNIT_DEFS.length, 3);

  // Mỗi loại lính có đủ 8 trường, riêng name là chuỗi còn lại đều dương.
  for (const def of UNIT_DEFS) {
    assert.equal(Object.keys(def).length, 8);
    assert.equal(typeof def.name, 'string');
    assert.ok(def.name.length > 0);
    for (const field of NUMERIC_FIELDS) {
      assert.equal(typeof def[field], 'number');
      assert.ok(def[field] > 0);
    }
  }

  assert.ok(UNIT_DEFS[KIND.GIANT].hp > UNIT_DEFS[KIND.HERO].hp);
  assert.ok(UNIT_DEFS[KIND.HERO].hp > UNIT_DEFS[KIND.SOLDIER].hp);

  assert.equal(unitDef(KIND.HERO), UNIT_DEFS[2]);
  assert.throws(() => unitDef(9), /Loại lính không hợp lệ/);

  console.log('units.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
