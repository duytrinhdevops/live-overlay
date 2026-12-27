import assert from 'node:assert/strict';
import {
  EVENT_TYPES,
  parseTeamChoice,
  normalizeEvent,
} from '../src/core/events.js';

try {
  // Hợp đồng: danh sách loại sự kiện đúng thứ tự.
  assert.deepEqual(EVENT_TYPES, ['chat', 'like', 'gift', 'follow', 'share', 'join']);

  // parseTeamChoice: khớp cả chuỗi hoặc từ đầu tiên sau khi chuẩn hoá.
  const choiceCases = [
    ['1', 0],
    ['2', 1],
    ['Đỏ', 0],
    ['đỏ', 0],
    ['XANH', 1],
    ['phe1', 0],
    ['phe2', 1],
    ['team1', 0],
    ['team2', 1],
    ['phedo', 0],
    ['phexanh', 1],
    ['dodo', 0],
    ['red', 0],
    ['blue', 1],
    ['cyan', 1],
    ['phe 1', null],
    ['phe 2', null],
    ['1 nhé', 0],
    ['2 nhé', 1],
    ['đỏ đỏ đỏ', 0],
    ['Xanh!', 1],
    ['Đỏ!!!', 0],
    ['  Xanh   ơi  ', 1],
    ['1, nhé', 0],
    ['Team2!', 1],
    ['hello', null],
    ['123', null],
    ['', null],
    ['   ', null],
    ['!!!', null],
  ];
  for (const [input, expected] of choiceCases) {
    assert.equal(
      parseTeamChoice(input),
      expected,
      `parseTeamChoice(${JSON.stringify(input)}) phải là ${expected}`,
    );
  }

  // Không phải chuỗi -> null.
  for (const bad of [null, undefined, 0, 1, true, {}, [], () => {}]) {
    assert.equal(parseTeamChoice(bad), null, `parseTeamChoice(${String(bad)}) phải là null`);
  }

  // normalizeEvent: loại bỏ đầu vào không phải object và type lạ.
  assert.equal(normalizeEvent(null), null);
  assert.equal(normalizeEvent(undefined), null);
  assert.equal(normalizeEvent('chat'), null);
  assert.equal(normalizeEvent(123), null);
  assert.equal(normalizeEvent([]), null);
  assert.equal(normalizeEvent({ type: 'unknown', userId: 'u1', nickname: 'A' }), null);
  assert.equal(normalizeEvent({ userId: 'u1', nickname: 'A' }), null);
  assert.equal(normalizeEvent({ type: 'CHAT', userId: 'u1', nickname: 'A' }), null);

  // Mọi type hợp lệ đều được nhận.
  for (const type of EVENT_TYPES) {
    const event = normalizeEvent({ type, userId: 'u1', nickname: 'An' });
    assert.ok(event, `type ${type} phải được nhận`);
    assert.equal(event.type, type);
  }

  // userId luôn là chuỗi; nickname giữ nguyên, rỗng hoặc thiếu -> 'Ẩn danh'.
  const chat = normalizeEvent({
    type: 'chat',
    userId: 987654,
    nickname: 'Nguyễn Văn A',
    text: 'xin chào',
  });
  assert.equal(chat.userId, '987654');
  assert.equal(chat.nickname, 'Nguyễn Văn A');
  assert.equal(chat.text, 'xin chào');

  const emptyNick = normalizeEvent({ type: 'join', userId: 'u2', nickname: '   ' });
  assert.equal(emptyNick.nickname, 'Ẩn danh');

  const missingNick = normalizeEvent({ type: 'follow', userId: 'u3' });
  assert.equal(missingNick.nickname, 'Ẩn danh');

  // nickname quá dài cắt còn 24; text quá dài cắt còn 100.
  const longText = normalizeEvent({
    type: 'chat',
    userId: 'u4',
    nickname: 'A'.repeat(40),
    text: 'x'.repeat(150),
  });
  assert.equal(longText.nickname.length, 24);
  assert.equal(longText.nickname, 'A'.repeat(24));
  assert.equal(longText.text.length, 100);
  assert.equal(longText.text, 'x'.repeat(100));

  // likeCount kẹp 1..100; thiếu hoặc không phải số -> 1.
  assert.equal(normalizeEvent({ type: 'like', userId: 'u5', nickname: 'B', likeCount: 9999 }).likeCount, 100);
  assert.equal(normalizeEvent({ type: 'like', userId: 'u5', nickname: 'B', likeCount: 0 }).likeCount, 1);
  assert.equal(normalizeEvent({ type: 'like', userId: 'u5', nickname: 'B', likeCount: -20 }).likeCount, 1);
  assert.equal(normalizeEvent({ type: 'like', userId: 'u5', nickname: 'B', likeCount: 42 }).likeCount, 42);
  assert.equal(normalizeEvent({ type: 'like', userId: 'u5', nickname: 'B' }).likeCount, 1);
  assert.equal(normalizeEvent({ type: 'like', userId: 'u5', nickname: 'B', likeCount: 'abc' }).likeCount, 1);

  // gift: coins âm -> 1, thiếu -> 1, quá lớn -> 100000; giftName giữ lại.
  const negativeCoins = normalizeEvent({
    type: 'gift',
    userId: 'u6',
    nickname: 'C',
    giftName: 'Hoa hồng',
    coins: -50,
  });
  assert.equal(negativeCoins.coins, 1);
  assert.equal(negativeCoins.giftName, 'Hoa hồng');

  const missingCoins = normalizeEvent({
    type: 'gift',
    userId: 'u7',
    nickname: 'D',
    giftName: 'Tim',
  });
  assert.equal(missingCoins.coins, 1);

  assert.equal(normalizeEvent({ type: 'gift', userId: 'u8', nickname: 'E', coins: 999999 }).coins, 100000);
  assert.equal(normalizeEvent({ type: 'gift', userId: 'u8', nickname: 'E', coins: 150 }).coins, 150);

  // giftId: chỉ nhận số/chuỗi khớp ký tự an toàn, cắt khoảng trắng và tối đa 20 ký tự.
  assert.equal(normalizeEvent({ type: 'gift', userId: 'u11', nickname: 'H', giftId: 5655 }).giftId, '5655');
  assert.equal(normalizeEvent({ type: 'gift', userId: 'u11', nickname: 'H', giftId: '  5269 ' }).giftId, '5269');
  assert.equal(normalizeEvent({ type: 'gift', userId: 'u11', nickname: 'H', giftId: '<script>' }).giftId, undefined);
  assert.equal(normalizeEvent({ type: 'gift', userId: 'u11', nickname: 'H', giftId: 'a'.repeat(21) }).giftId, undefined);
  assert.equal(normalizeEvent({ type: 'gift', userId: 'u11', nickname: 'H', giftId: '' }).giftId, undefined);
  assert.equal(normalizeEvent({ type: 'gift', userId: 'u11', nickname: 'H', giftId: '   ' }).giftId, undefined);
  assert.equal(normalizeEvent({ type: 'like', userId: 'u11', nickname: 'H', giftId: 5655 }).giftId, undefined);

  // follow/share giữ type hợp lệ; text của join cũng bị cắt 100.
  assert.equal(normalizeEvent({ type: 'share', userId: 'u9', nickname: 'F' }).type, 'share');
  const longJoin = normalizeEvent({
    type: 'join',
    userId: 'u10',
    nickname: 'G',
    text: 'y'.repeat(130),
  });
  assert.equal(longJoin.text.length, 100);

  console.log('PASS tests/events.test.mjs');
} catch (error) {
  console.error('FAIL tests/events.test.mjs');
  console.error(error);
  process.exit(1);
}
