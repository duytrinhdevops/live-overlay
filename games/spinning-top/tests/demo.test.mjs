import assert from 'node:assert/strict';
import { createDemo } from '../src/overlay/demo.js';

const GIFT_COINS = [1, 5, 20, 99, 299, 520];

function lcg(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

// Kiểm tra RawEvent theo mục 4 của CONTRACTS.
function assertRawShape(raw) {
  assert.ok(raw && typeof raw === 'object' && !Array.isArray(raw));
  assert.equal(typeof raw.userId, 'string');
  assert.ok(raw.userId.length > 0);
  assert.equal(typeof raw.nickname, 'string');
  assert.ok(raw.nickname.length > 0);
  assert.equal(typeof raw.avatarUrl, 'string');

  if (raw.type === 'chat') {
    assert.equal(typeof raw.text, 'string');
  } else if (raw.type === 'like') {
    assert.equal(typeof raw.likeCount, 'number');
    assert.ok(Number.isFinite(raw.likeCount));
  } else if (raw.type === 'gift') {
    assert.equal(typeof raw.giftName, 'string');
    assert.equal(typeof raw.coins, 'number');
    assert.ok(Number.isFinite(raw.coins));
  } else if (raw.type === 'follow' || raw.type === 'share') {
    // Hai loại này chỉ có các trường người dùng chung.
  } else {
    assert.fail(`Loại RawEvent không hợp lệ: ${raw.type}`);
  }
}

function assertEventList(events) {
  for (const raw of events) assertRawShape(raw);
}

// 1. Lobby/countdown chỉ chat !join, mỗi user một lần; qua results thì ván sau join lại được.
{
  const users = 24;
  const demo = createDemo({ rng: lcg(13579), users });
  const roundOne = [];
  let lobbyCount = 0;
  let countdownCount = 0;

  for (let index = 0; index < 20; index += 1) {
    const events = demo.update(0.1, 'lobby');
    assertEventList(events);
    lobbyCount += events.length;
    roundOne.push(...events);
  }
  for (let index = 0; index < 100; index += 1) {
    const events = demo.update(0.1, 'countdown');
    assertEventList(events);
    countdownCount += events.length;
    roundOne.push(...events);
  }

  assert.ok(lobbyCount > 0);
  assert.ok(countdownCount > 0);
  assert.equal(roundOne.length, users);
  for (const raw of roundOne) {
    assert.equal(raw.type, 'chat');
    assert.equal(raw.text, '!join');
    assert.equal(raw.avatarUrl, '');
  }
  const firstIds = new Set(roundOne.map((raw) => raw.userId));
  assert.equal(firstIds.size, roundOne.length);
  assert.equal(firstIds.size, users);
  for (let rank = 1; rank <= users; rank += 1) assert.ok(firstIds.has(`demo-${rank}`));

  for (let index = 0; index < 20; index += 1) {
    assert.deepEqual(demo.update(0.1, 'results'), []);
  }

  const roundTwo = [];
  for (let index = 0; index < 300; index += 1) {
    const events = demo.update(0.1, 'lobby');
    assertEventList(events);
    roundTwo.push(...events);
  }
  assert.equal(roundTwo.length, users);
  for (const raw of roundTwo) {
    assert.equal(raw.type, 'chat');
    assert.equal(raw.text, '!join');
  }
  const secondIds = new Set(roundTwo.map((raw) => raw.userId));
  assert.equal(secondIds.size, users);
  assert.deepEqual(secondIds, firstIds);
}

// 2. Battle 60 giây: đủ like, quà hợp lệ, follow/share và bão like trong một lần gọi.
{
  const demo = createDemo({ rng: lcg(24680), users: 24 });
  const battleEvents = [];
  let stormCalls = 0;

  for (let index = 0; index < 600; index += 1) {
    const events = demo.update(0.1, 'battle');
    assertEventList(events);

    const likesByUser = new Map();
    for (const raw of events) {
      if (raw.type === 'like') likesByUser.set(raw.userId, (likesByUser.get(raw.userId) ?? 0) + 1);
    }
    for (const count of likesByUser.values()) {
      if (count >= 30) {
        stormCalls += 1;
        break;
      }
    }
    battleEvents.push(...events);
  }

  for (const raw of battleEvents) {
    assert.ok(['like', 'gift', 'follow', 'share'].includes(raw.type));
  }

  const likes = battleEvents.filter((raw) => raw.type === 'like');
  const gifts = battleEvents.filter((raw) => raw.type === 'gift');
  const socials = battleEvents.filter((raw) => raw.type === 'follow' || raw.type === 'share');

  assert.ok(likes.length >= 100, `Quá ít like: ${likes.length}`);
  for (const like of likes) {
    assert.ok(Number.isInteger(like.likeCount) && like.likeCount >= 1 && like.likeCount <= 15);
  }

  assert.ok(gifts.length >= 5, `Quá ít quà: ${gifts.length}`);
  for (const gift of gifts) {
    assert.ok(GIFT_COINS.includes(gift.coins));
    assert.ok(gift.giftName.length > 0);
  }

  assert.ok(socials.length >= 1);
  assert.ok(stormCalls >= 1 && battleEvents.length > 0);
}

// 3. Results không sinh sự kiện, kể cả khi vừa chạy battle xong.
{
  const demo = createDemo({ rng: lcg(112233), users: 24 });
  for (let index = 0; index < 200; index += 1) demo.update(0.1, 'battle');
  for (let index = 0; index < 40; index += 1) {
    assert.deepEqual(demo.update(0.1, 'results'), []);
  }
}

// 4. Cùng seed cho kết quả giống hệt; seed khác cho kết quả khác.
{
  function runScenario(seed) {
    const demo = createDemo({ rng: lcg(seed), users: 24 });
    const trace = [];
    for (let index = 0; index < 40; index += 1) trace.push(demo.update(0.1, 'lobby'));
    for (let index = 0; index < 80; index += 1) trace.push(demo.update(0.1, 'countdown'));
    for (let index = 0; index < 600; index += 1) trace.push(demo.update(0.1, 'battle'));
    for (let index = 0; index < 20; index += 1) trace.push(demo.update(0.1, 'results'));
    for (let index = 0; index < 100; index += 1) trace.push(demo.update(0.1, 'lobby'));
    return trace;
  }

  const first = runScenario(424242);
  const second = runScenario(424242);
  for (const events of first) assertEventList(events);
  assert.deepEqual(first, second);

  const other = runScenario(424243);
  assert.notDeepEqual(first, other);
}
