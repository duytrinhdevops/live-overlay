import assert from 'node:assert/strict';
import { LIMITS } from '../src/core/config.js';
import { DEFAULT_SETTINGS } from '../src/core/settings.js';
import { createEventMapper } from '../src/core/events.js';

function createClock(start = 0) {
  let time = start;
  return {
    now: () => time,
    advance(ms) {
      time += ms;
    },
  };
}

// 1. Các biến thể lệnh join và dữ liệu đi kèm action.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  const avatarUrl = 'https://example.com/avatar.png';

  for (const [index, text] of ['  !JOIN ', 'Tham Gia', '/choi', '!tham gia'].entries()) {
    const userId = `join-${index}`;
    const actions = mapper.map({ type: 'chat', userId, nickname: '  Người Chơi  ', avatarUrl, text });
    assert.deepEqual(actions, [{ type: 'join', userId, name: 'Người Chơi', avatarUrl }]);
  }

  for (const text of ['I will join', 'joinnn', 'hello', '']) {
    assert.deepEqual(mapper.map({ type: 'chat', userId: 'reject', nickname: 'A', avatarUrl, text }), []);
  }
  assert.equal(mapper.dropped(), 0);
}

// 2. Like không hợp lệ bị bỏ và số like được chặn trần.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  const base = { type: 'like', userId: 'liker', nickname: 'Liker', avatarUrl: 'like.png' };

  for (const likeCount of [0, -1, -50, NaN, undefined, null]) {
    assert.deepEqual(mapper.map({ ...base, likeCount }), []);
  }

  assert.deepEqual(mapper.map({ ...base, likeCount: 500 }), [
    { type: 'like', userId: 'liker', name: 'Liker', avatarUrl: 'like.png', count: 100 },
    { type: 'power', userId: 'liker', name: 'Liker', avatarUrl: 'like.png', power: 'boost', powers: ['boost'], via: 'like' },
  ]);
  assert.equal(mapper.dropped(), 0);
}

// 3. Bậc quà theo coins.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  const cases = [
    [1, ['boost']],
    [4, ['boost']],
    [5, ['heal']],
    [9, ['heal']],
    [10, ['shield']],
    [12, ['shield']],
    [98, ['shield']],
    [99, ['dash']],
    [298, ['dash']],
    [299, ['shockwave']],
    [999, ['shockwave']],
    [1000, ['giant', 'shield']],
    [5000, ['giant', 'shield']],
  ];

  for (const [coins, powers] of cases) {
    const userId = `gift-${coins}`;
    assert.deepEqual(
      mapper.map({ type: 'gift', userId, nickname: 'Gift', avatarUrl: '', coins }),
      [{ type: 'power', userId, name: 'Gift', avatarUrl: '', power: powers[0], powers }],
    );
  }
  assert.deepEqual(mapper.map({ type: 'gift', userId: 'gift-0', nickname: 'Gift', avatarUrl: '', coins: 0 }), []);
  assert.equal(mapper.dropped(), 0);
}

// 4. Follow và share kích hoạt luật hồi sinh mặc định.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);

  assert.deepEqual(mapper.map({ type: 'follow', userId: 'f1', nickname: 'Follow', avatarUrl: 'f.png' }), [
    { type: 'power', userId: 'f1', name: 'Follow', avatarUrl: 'f.png', power: 'revive', powers: ['revive'], via: 'follow' },
  ]);
  assert.deepEqual(mapper.map({ type: 'share', userId: 's1', nickname: 'Share', avatarUrl: 's.png' }), [
    { type: 'power', userId: 's1', name: 'Share', avatarUrl: 's.png', power: 'revive', powers: ['revive'], via: 'share' },
  ]);
  assert.equal(mapper.dropped(), 0);
}

// 5. Dữ liệu hỏng, thiếu userId, status và loại lạ không ném lỗi.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  const badInputs = [
    null,
    undefined,
    0,
    123,
    'chat',
    [],
    {},
    { type: 'chat', text: '!join' },
    { type: 'chat', userId: '', text: '!join' },
    { type: 'chat', userId: '   ', text: '!join' },
    { type: 'chat', userId: 42, text: '!join' },
    { type: 'like', userId: null, likeCount: 10 },
    { type: 'gift', userId: undefined, coins: 10 },
    { type: 'follow' },
    { type: 'share', userId: '' },
  ];

  for (const raw of badInputs) assert.deepEqual(mapper.map(raw), []);
  assert.deepEqual(mapper.map({ type: 'status', state: 'connected', message: 'Đã kết nối' }), []);
  assert.deepEqual(mapper.map({ type: 'status', state: 'error', message: 'Lỗi kết nối' }), []);
  assert.deepEqual(mapper.map({ type: 'unknown', userId: 'u1' }), []);
  assert.equal(mapper.dropped(), 0);
}

// 6. Giới hạn like và action theo từng người, cửa sổ trượt 1 giây.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  const likeRaw = { type: 'like', userId: 'like-spam', nickname: 'Spam', avatarUrl: '', likeCount: 1 };
  let passed = 0;
  for (let index = 0; index < 20; index++) {
    if (mapper.map(likeRaw).length === 1) passed += 1;
  }
  assert.equal(passed, LIMITS.likeEventsPerSecPerUser);
  assert.equal(mapper.dropped(), 20 - LIMITS.likeEventsPerSecPerUser);

  clock.advance(1100);
  assert.equal(mapper.map(likeRaw).length, 1);
  assert.equal(mapper.dropped(), 20 - LIMITS.likeEventsPerSecPerUser);

  const actionRaw = { type: 'follow', userId: 'action-spam', nickname: 'Action', avatarUrl: '' };
  passed = 0;
  for (let index = 0; index < LIMITS.actionsPerSecPerUser + 4; index++) {
    if (mapper.map(actionRaw).length === 1) passed += 1;
  }
  assert.equal(passed, LIMITS.actionsPerSecPerUser);
  assert.equal(mapper.dropped(), 20 - LIMITS.likeEventsPerSecPerUser + 4);

  clock.advance(1100);
  assert.equal(mapper.map(actionRaw).length, 1);
  assert.equal(mapper.dropped(), 20 - LIMITS.likeEventsPerSecPerUser + 4);
}

// 7. Giới hạn toàn cục mỗi giây.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  let passed = 0;
  for (let index = 0; index < 1000; index++) {
    const raw = { type: 'follow', userId: `global-${index}`, nickname: `U${index}`, avatarUrl: '' };
    if (mapper.map(raw).length === 1) passed += 1;
  }
  assert.equal(passed, LIMITS.eventsPerSecGlobal);
  assert.equal(mapper.dropped(), 1000 - LIMITS.eventsPerSecGlobal);

  clock.advance(1100);
  assert.equal(
    mapper.map({ type: 'follow', userId: 'global-after', nickname: 'After', avatarUrl: '' }).length,
    1,
  );
  assert.equal(mapper.dropped(), 1000 - LIMITS.eventsPerSecGlobal);
}

// 8. Nhiều userId theo thời gian vẫn chạy gọn nhờ dọn người dùng im lặng.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  const started = process.hrtime.bigint();
  for (let index = 0; index < 5000; index++) {
    const raw = { type: 'follow', userId: `mem-${index}`, nickname: `Mem ${index}`, avatarUrl: '' };
    assert.equal(mapper.map(raw).length, 1);
    clock.advance(10);
  }
  const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
  assert.ok(elapsedMs < 5000, `Xử lý 5000 userId quá chậm: ${elapsedMs.toFixed(1)}ms`);
  assert.equal(mapper.dropped(), 0);
}

// 9. Cắt tên tối đa 24 code point, không làm vỡ emoji.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  const longName = `${'A'.repeat(20)}${'😀'.repeat(6)}`;
  const expected = `${'A'.repeat(20)}${'😀'.repeat(4)}`;
  const [action] = mapper.map({
    type: 'follow',
    userId: 'name-1',
    nickname: `  ${longName}  `,
    avatarUrl: 'name.png',
  });
  assert.equal(Array.from(action.name).length, 24);
  assert.equal(action.name, expected);
  assert.equal(action.avatarUrl, 'name.png');

  const [fallback] = mapper.map({ type: 'follow', userId: '😀'.repeat(30), nickname: '', avatarUrl: '' });
  assert.equal(Array.from(fallback.name).length, 24);
  assert.equal(fallback.name, '😀'.repeat(24));
}

// 10. setSettings theo tên quà, quà khác vẫn theo luật mặc định.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  mapper.setSettings({
    giftRules: [
      ...DEFAULT_SETTINGS.giftRules,
      { match: 'name', name: 'Rose', skills: ['shield', 'heal'] },
    ],
  });
  const base = { type: 'gift', nickname: 'Gift', avatarUrl: '', coins: 1 };
  assert.deepEqual(
    mapper.map({ ...base, userId: 'rose', giftName: 'rose' }),
    [{ type: 'power', userId: 'rose', name: 'Gift', avatarUrl: '', power: 'shield', powers: ['shield', 'heal'] }],
  );
  assert.deepEqual(
    mapper.map({ ...base, userId: 'other', giftName: 'Khác', coins: 5 }),
    [{ type: 'power', userId: 'other', name: 'Gift', avatarUrl: '', power: 'heal', powers: ['heal'] }],
  );
  assert.equal(mapper.dropped(), 0);
}

// 11. Cài đặt truyền vào constructor và chuẩn hoá cấu hình sai khi setSettings.
{
  const clock = createClock();
  const mapper = createEventMapper({
    ...clock,
    settings: { giftRules: [{ match: 'name', name: 'Rose', skills: ['shield', 'heal'] }] },
  });
  const rose = { type: 'gift', userId: 'ctor', nickname: 'Ctor', avatarUrl: '', giftName: 'Rose', coins: 1 };
  const expected = {
    type: 'power', userId: 'ctor', name: 'Ctor', avatarUrl: '', power: 'shield', powers: ['shield', 'heal'],
  };
  assert.deepEqual(mapper.map(rose), [expected]);
  assert.deepEqual(mapper.map({ ...rose, userId: 'other', giftName: 'Khác' }), []);

  assert.doesNotThrow(() => mapper.setSettings(null));
  assert.doesNotThrow(() => mapper.setSettings({
    giftRules: [{ match: 'coins', min: 1, max: 4, skills: ['khong-hop-le'] }],
    items: { enabled: 'yes', spawnEverySec: 999 },
    punch: 999,
  }));
  const [fallback] = mapper.map({ ...rose, userId: 'default' });
  assert.equal(fallback.power, 'boost');
  assert.deepEqual(fallback.powers, ['boost']);
  assert.equal(mapper.dropped(), 0);
}

// 12. RawEvent config trả [] và áp dụng cài đặt mới.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  const base = { type: 'gift', userId: 'cfg', nickname: 'Cfg', avatarUrl: '' };
  assert.equal(mapper.map({ ...base, giftName: 'Rose', coins: 1 })[0].power, 'boost');
  assert.deepEqual(
    mapper.map({
      type: 'config',
      settings: { giftRules: [{ match: 'name', name: 'Rose', skills: ['shield', 'heal'] }] },
    }),
    [],
  );
  assert.deepEqual(
    mapper.map({ ...base, giftName: 'ROSE', coins: 1 }),
    [{ type: 'power', userId: 'cfg', name: 'Cfg', avatarUrl: '', power: 'shield', powers: ['shield', 'heal'] }],
  );
  assert.deepEqual(mapper.map({ ...base, userId: 'other', giftName: 'Khác', coins: 1 }), []);
  assert.equal(mapper.dropped(), 0);
}

// 13. config không tiêu suất chống spam toàn cục/người và không tăng dropped().
{
  const clock = createClock();
  const follow = (userId) => ({ type: 'follow', userId, nickname: 'F', avatarUrl: '' });
  const globalMapper = createEventMapper(clock);
  for (let index = 0; index < LIMITS.eventsPerSecGlobal - 1; index++) {
    assert.equal(globalMapper.map(follow(`g-${index}`)).length, 1);
  }
  assert.deepEqual(globalMapper.map({ type: 'config', settings: DEFAULT_SETTINGS }), []);
  assert.equal(globalMapper.map(follow('g-last')).length, 1);
  assert.deepEqual(globalMapper.map({ type: 'config', settings: DEFAULT_SETTINGS }), []);
  assert.equal(globalMapper.dropped(), 0);

  const userMapper = createEventMapper(clock);
  for (let index = 0; index < LIMITS.actionsPerSecPerUser - 1; index++) {
    assert.equal(userMapper.map(follow('u-one')).length, 1);
  }
  assert.deepEqual(userMapper.map({ type: 'config', userId: 'u-one', settings: DEFAULT_SETTINGS }), []);
  assert.equal(userMapper.map(follow('u-one')).length, 1);
  assert.deepEqual(userMapper.map({ type: 'config', userId: 'u-one', settings: DEFAULT_SETTINGS }), []);
  assert.equal(userMapper.dropped(), 0);
}
