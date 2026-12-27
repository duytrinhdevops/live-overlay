import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeEvent } from '../src/core/events.js';
import { createRng } from '../src/core/rng.js';
import {
  buildControlEvent,
  buildSimEvent,
  createSimSource,
  createSimUsers,
} from '../src/events/sim-source.js';

try {
  // 1) createSimUsers: đủ 60 người, mã duy nhất, chia đều 2 phe, nickname hợp lệ.
  const users = createSimUsers(createRng(12345));
  assert.equal(users.length, 60);
  assert.equal(new Set(users.map((user) => user.userId)).size, 60);
  assert.equal(users.filter((user) => user.team === 0).length, 30);
  assert.equal(users.filter((user) => user.team === 1).length, 30);

  for (const user of users) {
    assert.equal(typeof user.userId, 'string');
    assert.ok(user.userId.length > 0);
    assert.ok(typeof user.nickname === 'string' && user.nickname.trim().length > 0);
    assert.ok(user.team === 0 || user.team === 1);
  }

  assert.deepEqual(
    users.filter((user) => user.team === 0).map((user) => user.userId),
    Array.from({ length: 30 }, (_, index) => `sim-r-${index + 1}`),
  );
  assert.deepEqual(
    users.filter((user) => user.team === 1).map((user) => user.userId),
    Array.from({ length: 30 }, (_, index) => `sim-b-${index + 1}`),
  );

  // 2) Cùng seed phải sinh ra danh sách giống hệt nhau.
  assert.deepEqual(
    createSimUsers(createRng(98765)),
    createSimUsers(createRng(98765)),
  );

  // 3) buildSimEvent: mọi action đều chuẩn hoá được và đúng type/coins.
  const user = users[0];
  const actions = [
    'like',
    'gift1',
    'gift5',
    'gift20',
    'gift50',
    'gift100',
    'gift300',
    'gift700',
    'follow',
  ];

  for (const action of actions) {
    const event = buildSimEvent(user, action);
    assert.ok(event, `buildSimEvent(${action}) phải trả về Event`);

    const normalized = normalizeEvent(event);
    assert.notEqual(normalized, null, `Event của ${action} phải qua normalizeEvent`);
    assert.equal(event.userId, user.userId);
    assert.equal(event.nickname, user.nickname);

    if (action === 'like') {
      assert.equal(event.type, 'like');
      assert.equal(normalized.type, 'like');
      assert.equal(event.likeCount, 5);
      assert.equal(normalized.likeCount, 5);
    } else if (action === 'follow') {
      assert.equal(event.type, 'follow');
      assert.equal(normalized.type, 'follow');
    } else {
      const coins = Number(action.slice(4));
      assert.equal(event.type, 'gift');
      assert.equal(normalized.type, 'gift');
      assert.equal(event.coins, coins);
      assert.equal(normalized.coins, coins);
      assert.ok(event.giftName.length > 0);
      assert.equal(normalized.giftName, event.giftName);
    }
  }

  assert.equal(buildSimEvent(user, 'gift1').giftName, 'Hoa hồng');
  assert.equal(buildSimEvent(user, 'gift5').giftName, 'Kẹo');
  assert.equal(buildSimEvent(user, 'gift20').giftName, 'Gấu bông');
  assert.equal(buildSimEvent(user, 'gift50').giftName, 'Siêu xe');
  assert.equal(buildSimEvent(user, 'gift700').giftName, 'Vũ trụ');

  // 4) buildControlEvent: lấy tên/xu từ danh mục, quà lạ mặc định 'Quà' và 1 xu.
  const controlRose = buildControlEvent(user, '5655');
  assert.ok(controlRose, 'buildControlEvent phải trả về Event');
  assert.equal(controlRose.type, 'gift');
  assert.equal(controlRose.giftId, '5655');
  assert.equal(controlRose.giftName, 'Rose');
  assert.equal(controlRose.coins, 1);
  assert.equal(controlRose.userId, user.userId);
  assert.equal(controlRose.nickname, user.nickname);
  const normalizedRose = normalizeEvent(controlRose);
  assert.ok(normalizedRose, 'Event điều khiển phải qua normalizeEvent');
  assert.equal(normalizedRose.giftId, '5655');
  assert.equal(normalizedRose.giftName, 'Rose');
  assert.equal(normalizedRose.coins, 1);

  const controlUnknown = buildControlEvent(user, 'gc15-khong-co');
  assert.ok(controlUnknown, 'Quà lạ vẫn phải trả về Event');
  assert.equal(controlUnknown.giftName, 'Quà');
  assert.equal(controlUnknown.coins, 1);
  const normalizedUnknown = normalizeEvent(controlUnknown);
  assert.ok(normalizedUnknown, 'Event quà lạ phải qua normalizeEvent');
  assert.equal(normalizedUnknown.giftId, 'gc15-khong-co');
  assert.equal(normalizedUnknown.giftName, 'Quà');
  assert.equal(normalizedUnknown.coins, 1);

  // 5) Panel mô phỏng có khối điều khiển và nhận settings động.
  const simSourceText = readFileSync(new URL('../src/events/sim-source.js', import.meta.url), 'utf8');
  assert.ok(simSourceText.includes('Quà điều khiển'));
  assert.ok(simSourceText.includes('getSettings'));

  // 4) createSimSource phải là hàm và trả đúng bộ API hợp đồng.
  assert.equal(typeof createSimSource, 'function');
  const source = createSimSource(null);
  assert.equal(typeof source.onEvent, 'function');
  assert.equal(typeof source.start, 'function');
  assert.equal(typeof source.stop, 'function');

  console.log('PASS tests/sim-source.test.mjs');
} catch (error) {
  console.error('FAIL tests/sim-source.test.mjs');
  console.error(error);
  process.exit(1);
}
