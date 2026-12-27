import assert from 'node:assert/strict';
import { RACE } from '../src/config.js';
import { createRace } from '../src/sim/race.js';
import { createDirector } from '../src/sim/director.js';

const DT = 1 / 60;

function assertNear(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < 1e-4, message || `${actual} khác ${expected}`);
}

function makeRacingRace(seed = 7) {
  const race = createRace({ seed });
  for (let index = 0; index < 4; index += 1) {
    race.addMarble(`old-${index}`, `Người ${index + 1}`);
  }
  race.state = 'racing';
  race.time = 20;
  race.s[0] = 10;
  race.s[1] = 20;
  race.s[2] = 30;
  race.s[3] = 40;
  return race;
}

async function run() {
  {
    const race = createRace();
    const director = createDirector({ race });
    const first = director.handle({ type: 'chat', userId: 'u1', nickname: 'An', text: 'cho mình vào' });
    assert.deepEqual(first, { text: 'An vào đường lăn', kind: 'join' });
    assert.equal(race.count, 1);
    assert.equal(race.indexOf('u1'), 0);

    const second = director.handle({ type: 'chat', userId: 'u1', nickname: 'An', text: 'lần hai' });
    assert.equal(second, null);
    assert.equal(race.count, 1, 'chat lần hai không thêm bi mới');

    assert.deepEqual(
      director.handle({ type: 'follow', userId: 'u2', nickname: 'Bình' }),
      { text: 'Bình vào đường lăn', kind: 'join' },
    );
    assert.deepEqual(
      director.handle({ type: 'join', userId: 'u3', nickname: 'Chi' }),
      { text: 'Chi vào đường lăn', kind: 'join' },
    );
    assert.deepEqual(
      director.handle({ type: 'share', userId: 'u4', nickname: 'Dũng' }),
      { text: 'Dũng vào đường lăn', kind: 'join' },
    );
    assert.equal(race.count, 4);
  }

  {
    const race = makeRacingRace(11);
    const director = createDirector({ race });
    const index = race.indexOf('old-0');
    race.time = 100;

    director.handle({ type: 'like', userId: 'old-0', nickname: 'Người 1', likeCount: 3 });
    assertNear(race.boostUntil[index], 100 + RACE.likeBoostSeconds);
    assertNear(race.boostMult[index], RACE.likeBoostMult);

    race.time = 100.8;
    director.handle({ type: 'like', userId: 'old-0', nickname: 'Người 1', likeCount: 1 });
    assertNear(race.boostUntil[index], 100 + RACE.likeBoostSeconds, 'like liền chỉ boost một lần');

    race.time = 101.6;
    director.handle({ type: 'like', userId: 'old-0', nickname: 'Người 1', likeCount: 1 });
    assert.ok(
      Math.abs(race.boostUntil[index] - (101.6 + RACE.likeBoostSeconds)) < 1e-4,
      'sau cooldown phải boost lại',
    );

    race.time = 200;
    director.handle({ type: 'like', userId: 'khong-co-bi', nickname: 'Khách' });
    assert.equal(race.count, 4, 'like của người chưa có bi không được thêm bi');
  }

  {
    const race = makeRacingRace(21);
    const director = createDirector({ race });
    const feed = director.handle({
      type: 'gift', userId: 'giver', nickname: 'An', giftName: 'Hoa hồng', coins: 5,
    });
    assert.deepEqual(feed, { text: 'An tặng Hoa hồng: Tên lửa!', kind: 'gift' });
    const index = race.indexOf('giver');
    assert.ok(index >= 0, 'người tặng chưa có bi phải được thêm');
    assert.equal(race.count, 5);
    assert.equal(race.s[index], 7, 'bi vào muộn khi racing phải bám gần cuối đoàn');
    assertNear(race.boostUntil[index], 23);
    assertNear(race.boostMult[index], 1.5);
    assert.equal(race.traps.length, 0);

    director.handle({ type: 'gift', userId: 'giver', nickname: 'An', giftName: 'Hoa hồng', coins: 5 });
    assert.equal(race.count, 5, 'người đã có bi không được thêm lần nữa');
  }

  {
    const race = makeRacingRace(22);
    const director = createDirector({ race });
    const feed = director.handle({
      type: 'gift', userId: 'giver', nickname: 'Bình', giftName: 'Kẹo', coins: 30,
    });
    assert.deepEqual(feed, { text: 'Bình tặng Kẹo: Bẫy dầu!', kind: 'gift' });
    const index = race.indexOf('giver');
    assert.ok(index >= 0);
    assert.equal(race.traps.length, 1);
    assert.equal(race.traps[0].s, 40 + 18);
    assert.ok(Math.abs(race.traps[0].lat) <= race.track.width / 2 - 2.2 + 1e-6);
    assertNear(race.boostUntil[index], 24);
    assertNear(race.boostMult[index], 1.5);
  }

  {
    const race = makeRacingRace(23);
    const director = createDirector({ race });
    const feed = director.handle({
      type: 'gift', userId: 'giver', nickname: 'Chi', giftName: 'Trống', coins: 120,
    });
    assert.deepEqual(feed, { text: 'Chi tặng Trống: Lốc xoáy!', kind: 'gift' });
    const index = race.indexOf('giver');
    assert.ok(index >= 0);
    for (const target of [1, 2, 3]) {
      assertNear(race.slowUntil[target], 23);
      assertNear(race.slowMult[target], 0.45);
    }
    assert.equal(race.slowUntil[0], -1, 'chỉ 3 bi dẫn đầu bị làm chậm');
    assert.equal(race.slowUntil[index], -1, 'không làm chậm bi của người tặng');
    assertNear(race.boostUntil[index], 25);
    assertNear(race.boostMult[index], 1.7);
  }

  {
    const race = makeRacingRace(24);
    const director = createDirector({ race });
    const feed = director.handle({
      type: 'gift', userId: 'giver', nickname: 'Dũng', giftName: 'Xe', coins: 300,
    });
    assert.deepEqual(feed, { text: 'Dũng tặng Xe: Siêu bi!', kind: 'gift' });
    const index = race.indexOf('giver');
    assert.ok(index >= 0);
    assert.equal(race.big[index], 2);
    assertNear(race.bigUntil[index], 28);
    assertNear(race.boostUntil[index], 28);
    assertNear(race.boostMult[index], 1.4);
  }

  {
    const race = makeRacingRace(25);
    let stormCalls = 0;
    let stormSeconds = 0;
    const storm = race.stormAll.bind(race);
    race.stormAll = (seconds) => {
      stormCalls += 1;
      stormSeconds = seconds;
      storm(seconds);
    };
    const director = createDirector({ race });
    const feed = director.handle({
      type: 'gift', userId: 'giver', nickname: 'Em', giftName: 'Pháo', coins: 800,
    });
    assert.deepEqual(feed, { text: 'Em tặng Pháo: Bão tố!', kind: 'gift' });
    const index = race.indexOf('giver');
    assert.ok(index >= 0);
    assert.equal(stormCalls, 1);
    assert.equal(stormSeconds, 4);
    assertNear(race.boostUntil[index], 26);
    assertNear(race.boostMult[index], 1.8);
    for (let i = 0; i < 4; i += 1) {
      assert.ok(
        race.boostUntil[i] >= 24 || race.slowUntil[i] >= 24,
        `bi ${i} phải chịu hiệu ứng bão tố`,
      );
    }
  }

  {
    const race = createRace();
    race.addMarble('host', 'Chủ phòng');
    race.state = 'racing';
    race.time = 12;
    const director = createDirector({ race });
    assert.equal(
      director.handle({ type: 'chat', userId: 'late', nickname: 'Khách', text: 'cho vào' }),
      null,
    );
    assert.equal(race.indexOf('late'), -1);

    race.nextRound();
    assert.equal(race.state, 'lobby');
    director.tick(DT);
    const index = race.indexOf('late');
    assert.ok(index >= 0, 'pending phải vào bi ở lobby sau nextRound');
    assert.equal(race.count, 2);
    assert.equal(race.nicknames[index], 'Khách');
    director.tick(DT);
    assert.equal(race.count, 2);
  }

  {
    const race = createRace();
    race.addMarble('host', 'Chủ phòng');
    race.state = 'racing';
    const director = createDirector({ race });
    director.handle({ type: 'chat', userId: 'late', nickname: 'Khách' });
    director.handle({ type: 'gift', userId: 'late', nickname: 'Khách', giftName: 'Kẹo', coins: 5 });
    assert.ok(race.indexOf('late') >= 0);
    race.nextRound();
    director.tick(DT);
    assert.equal(race.count, 2, 'người đã vào bằng quà muộn không bị thêm lại từ pending');
  }

  {
    let resolveLoad;
    const saves = [];
    const storage = {
      loadData() {
        return new Promise((resolve) => { resolveLoad = resolve; });
      },
      async saveData(data) {
        saves.push(JSON.parse(JSON.stringify(data)));
      },
    };
    const race = createRace();
    for (let index = 0; index < 6; index += 1) {
      race.addMarble(`u${index}`, `Người ${index}`);
    }
    const director = createDirector({ race, storage });
    resolveLoad({
      wins: {
        old: { nickname: 'Cũ', wins: 4 },
        u0: { nickname: 'Tên cũ', wins: 1 },
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.deepEqual(director.getWins(), [
      { userId: 'old', nickname: 'Cũ', wins: 4 },
      { userId: 'u0', nickname: 'Tên cũ', wins: 1 },
    ]);

    director.consume([
      { type: 'win', index: 0 },
      { type: 'win', index: 1 },
      { type: 'win', index: 2 },
      { type: 'win', index: 4 },
      { type: 'win', index: 5 },
    ]);
    assert.deepEqual(saves.at(-1), {
      wins: {
        old: { nickname: 'Cũ', wins: 4 },
        u0: { nickname: 'Người 0', wins: 2 },
        u1: { nickname: 'Người 1', wins: 1 },
        u2: { nickname: 'Người 2', wins: 1 },
        u4: { nickname: 'Người 4', wins: 1 },
        u5: { nickname: 'Người 5', wins: 1 },
      },
    });
    const top = director.getWins();
    assert.equal(top.length, 5);
    assert.deepEqual(top.map((entry) => entry.userId), ['old', 'u0', 'u1', 'u2', 'u4']);
    assert.deepEqual(top.map((entry) => entry.wins), [4, 2, 1, 1, 1]);
  }

  {
    const race = createRace();
    race.addMarble('u1', 'An');
    let loadCalls = 0;
    const storage = {
      async loadData() {
        loadCalls += 1;
        throw new Error('đọc lỗi');
      },
      async saveData() {
        throw new Error('ghi lỗi');
      },
    };
    const director = createDirector({ race, storage });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(loadCalls, 1);
    assert.doesNotThrow(() => director.consume([{ type: 'win', index: 0 }]));
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.deepEqual(director.getWins(), [{ userId: 'u1', nickname: 'An', wins: 1 }]);
  }

  console.log('PASS games/marble-race/tests/director.test.mjs');
}

run().catch((error) => {
  console.error('FAIL games/marble-race/tests/director.test.mjs');
  console.error(error);
  process.exit(1);
});
