import assert from 'node:assert/strict';
import { LIMITS } from '../src/core/config.js';
import { createEventMapper } from '../src/core/events.js';

function createClock(start = 0) {
  let time = start;
  return { now: () => time, advance(ms) { time += ms; } };
}

function followRaw(userId) {
  return { type: 'follow', userId, nickname: userId, avatarUrl: '' };
}

function power(userId, name, via, powers, avatarUrl = '') {
  return { type: 'power', userId, name, avatarUrl, power: powers[0], powers, via };
}

function likeAction(userId, name, count, avatarUrl = '') {
  return { type: 'like', userId, name, avatarUrl, count };
}

// 1. Luật mặc định: follow/share kích hoạt power revive đúng nguồn.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  assert.deepEqual(
    mapper.map({ type: 'follow', userId: 'f1', nickname: 'F', avatarUrl: 'f.png' }),
    [power('f1', 'F', 'follow', ['revive'], 'f.png')],
  );
  assert.deepEqual(
    mapper.map({ type: 'share', userId: 's1', nickname: 'S', avatarUrl: 's.png' }),
    [power('s1', 'S', 'share', ['revive'], 's.png')],
  );
  assert.equal(mapper.dropped(), 0);
}

// 2. actionRules rỗng: follow/share không tạo action.
{
  const mapper = createEventMapper({ now: () => 0, settings: { actionRules: [] } });
  assert.deepEqual(mapper.map(followRaw('no-rule-f')), []);
  assert.deepEqual(mapper.map({ type: 'share', userId: 'no-rule-s' }), []);
  assert.equal(mapper.dropped(), 0);
}

// 3. Luật follow tự chọn nhiều kỹ năng.
{
  const mapper = createEventMapper();
  mapper.setSettings({ actionRules: [{ trigger: 'follow', skills: ['shield', 'heal'], cooldownSec: 0 }] });
  assert.deepEqual(mapper.map(followRaw('mf')), [power('mf', 'mf', 'follow', ['shield', 'heal'])]);
}

// 4. Like: 29 tim chưa kích hoạt, 30 thì có thêm power; giữ phần dư và chặn trong cooldown.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  const raw = (likeCount) => ({ type: 'like', userId: 'liker', nickname: 'Liker', avatarUrl: '', likeCount });
  assert.deepEqual(mapper.map(raw(29)), [likeAction('liker', 'Liker', 29)]);
  assert.deepEqual(
    mapper.map(raw(1)),
    [likeAction('liker', 'Liker', 1), power('liker', 'Liker', 'like', ['boost'])],
  );

  const clock2 = createClock();
  const mapper2 = createEventMapper(clock2);
  const raw2 = (likeCount) => ({ ...raw(likeCount), userId: 'liker2', nickname: 'Liker2' });
  assert.deepEqual(
    mapper2.map(raw2(45)),
    [likeAction('liker2', 'Liker2', 45), power('liker2', 'Liker2', 'like', ['boost'])],
  );
  clock2.advance(1000);
  assert.deepEqual(mapper2.map(raw2(15)), [likeAction('liker2', 'Liker2', 15)]);
  for (let second = 2; second <= 9; second++) {
    clock2.advance(1000);
    // Trong cooldown: chỉ có action like, bộ đếm vẫn cộng dồn để chờ hết cooldown.
    assert.deepEqual(mapper2.map(raw2(1)), [likeAction('liker2', 'Liker2', 1)]);
  }
  clock2.advance(1000);
  assert.deepEqual(
    mapper2.map(raw2(1)),
    [likeAction('liker2', 'Liker2', 1), power('liker2', 'Liker2', 'like', ['boost'])],
  );
  assert.equal(mapper.dropped(), 0);
  assert.equal(mapper2.dropped(), 0);
}

// 5. Bình luận theo từ khoá; từ khoá rỗng khớp mọi bình luận trừ lệnh join.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  mapper.setSettings({ actionRules: [{ trigger: 'comment', skills: ['shield'], cooldownSec: 0, keyword: '!khien' }] });
  assert.deepEqual(
    mapper.map({ type: 'chat', userId: 'c1', nickname: 'C1', text: '!Khiên' }),
    [power('c1', 'C1', 'comment', ['shield'])],
  );
  assert.deepEqual(mapper.map({ type: 'chat', userId: 'c2', nickname: 'C2', text: 'hello' }), []);

  mapper.setSettings({ actionRules: [{ trigger: 'comment', skills: ['heal'], cooldownSec: 0, keyword: '' }] });
  assert.deepEqual(
    mapper.map({ type: 'chat', userId: 'c3', nickname: 'C3', text: 'hello' }),
    [power('c3', 'C3', 'comment', ['heal'])],
  );
  assert.deepEqual(
    mapper.map({ type: 'chat', userId: 'c4', nickname: 'C4', text: '!join' }),
    [{ type: 'join', userId: 'c4', name: 'C4', avatarUrl: '' }],
  );
}
// 6. Nhiều luật cùng khớp: gộp thành một power, không trùng kỹ năng, tối đa 3.
{
  const mapper = createEventMapper();
  mapper.setSettings({
    actionRules: [
      { trigger: 'follow', skills: ['shield', 'heal'], cooldownSec: 0 },
      { trigger: 'follow', skills: ['shield', 'boost', 'giant'], cooldownSec: 0 },
    ],
  });
  assert.deepEqual(
    mapper.map(followRaw('merge')),
    [power('merge', 'merge', 'follow', ['shield', 'heal', 'boost'])],
  );
}

// 7. Cooldown riêng từng người và riêng từng luật.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  mapper.setSettings({ actionRules: [{ trigger: 'follow', skills: ['shield'], cooldownSec: 3 }] });
  assert.equal(mapper.map(followRaw('u1')).length, 1);
  assert.equal(mapper.map(followRaw('u2')).length, 1);
  assert.deepEqual(mapper.map(followRaw('u1')), []);
  clock.advance(1000);
  assert.deepEqual(mapper.map(followRaw('u1')), []);
  clock.advance(1000);
  assert.deepEqual(mapper.map(followRaw('u1')), []);
  clock.advance(1000);
  assert.equal(mapper.map(followRaw('u1')).length, 1);

  const mapper2 = createEventMapper();
  mapper2.setSettings({
    actionRules: [
      { trigger: 'follow', skills: ['shield'], cooldownSec: 10 },
      { trigger: 'follow', skills: ['heal'], cooldownSec: 0 },
    ],
  });
  assert.deepEqual(mapper2.map(followRaw('rule-a'))[0].powers, ['shield', 'heal']);
  assert.deepEqual(mapper2.map(followRaw('rule-a'))[0].powers, ['heal']);
}

// 8. Bộ nhớ theo người dùng tự dọn khi im lặng; người quay lại kích hoạt được ngay.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  mapper.setSettings({ actionRules: [{ trigger: 'follow', skills: ['shield'], cooldownSec: 1 }] });
  const started = process.hrtime.bigint();
  for (let index = 0; index < 3000; index++) {
    assert.equal(mapper.map(followRaw(`idle-${index}`)).length, 1);
    clock.advance(10);
  }
  const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
  assert.ok(elapsedMs < 5000, `Xử lý 3000 userId quá chậm: ${elapsedMs.toFixed(1)}ms`);
  assert.equal(mapper.dropped(), 0);
  assert.equal(mapper.map(followRaw('idle-0')).length, 1);
}

// 9. RawEvent config cập nhật luật tương tác.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  assert.equal(mapper.map(followRaw('cfg'))[0].power, 'revive');
  assert.deepEqual(
    mapper.map({ type: 'config', settings: { actionRules: [{ trigger: 'follow', skills: ['shield'], cooldownSec: 0 }] } }),
    [],
  );
  assert.deepEqual(mapper.map(followRaw('cfg')), [power('cfg', 'cfg', 'follow', ['shield'])]);
  assert.equal(mapper.dropped(), 0);
}

// 10. Chống spam vẫn tính theo sự kiện thô, dropped() chỉ tăng một lần.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  mapper.setSettings({ actionRules: [{ trigger: 'like', skills: ['boost'], cooldownSec: 0, everyLikes: 1 }] });
  const raw = { type: 'like', userId: 'spam', nickname: 'Spam', avatarUrl: '', likeCount: 5 };
  let passed = 0;
  for (let index = 0; index < LIMITS.likeEventsPerSecPerUser + 3; index++) {
    const actions = mapper.map(raw);
    if (actions.length > 0) {
      passed += 1;
      assert.equal(actions.length, 2);
      assert.equal(actions[0].type, 'like');
      assert.equal(actions[1].type, 'power');
    }
  }
  assert.equal(passed, LIMITS.likeEventsPerSecPerUser);
  assert.equal(mapper.dropped(), 3);
}
// 11. Cooldown theo luật sống qua thời gian im lặng hơn 2 giây cho tới khi hết hạn.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  mapper.setSettings({ actionRules: [{ trigger: 'comment', skills: ['shield'], cooldownSec: 10, keyword: '' }] });
  const raw = { type: 'chat', userId: 'cd-user', nickname: 'CD', avatarUrl: '', text: 'hello' };
  assert.deepEqual(mapper.map(raw), [power('cd-user', 'CD', 'comment', ['shield'])]);
  clock.advance(3000);
  assert.deepEqual(mapper.map(raw), []);
  clock.advance(7500);
  assert.deepEqual(mapper.map(raw), [power('cd-user', 'CD', 'comment', ['shield'])]);
  assert.equal(mapper.dropped(), 0);
}

// 12. Bộ đếm tim sống qua 2 giây im lặng và bị xoá sau 5 phút.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  mapper.setSettings({ actionRules: [{ trigger: 'like', skills: ['boost'], cooldownSec: 0, everyLikes: 30 }] });
  const raw = (userId, likeCount) => ({ type: 'like', userId, nickname: userId, avatarUrl: '', likeCount });
  assert.deepEqual(mapper.map(raw('keep', 20)), [likeAction('keep', 'keep', 20)]);
  assert.deepEqual(mapper.map(raw('expire', 20)), [likeAction('expire', 'expire', 20)]);
  clock.advance(3000);
  assert.deepEqual(
    mapper.map(raw('keep', 10)),
    [likeAction('keep', 'keep', 10), power('keep', 'keep', 'like', ['boost'])],
  );
  clock.advance(301000);
  assert.deepEqual(mapper.map(raw('expire', 29)), [likeAction('expire', 'expire', 29)]);
  assert.equal(mapper.dropped(), 0);
}

// 13. Trần 20000 state: cắt người ít gặp nhất, cooldown của người mới vẫn còn hiệu lực.
{
  const clock = createClock();
  const mapper = createEventMapper(clock);
  mapper.setSettings({ actionRules: [{ trigger: 'follow', skills: ['shield'], cooldownSec: 300 }] });
  const started = process.hrtime.bigint();
  for (let index = 0; index < 25000; index++) {
    assert.equal(mapper.map(followRaw(`cap-${index}`)).length, 1);
    clock.advance(10);
  }
  const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
  assert.ok(elapsedMs < 5000, `Xử lý 25000 userId quá chậm: ${elapsedMs.toFixed(1)}ms`);
  assert.deepEqual(mapper.map(followRaw('cap-24999')), []);
  assert.equal(mapper.dropped(), 0);
}