import assert from 'node:assert/strict';
import { RACE } from '../src/config.js';
import { stepPhases } from '../src/sim/phases.js';
import { generateTrack } from '../src/sim/track.js';
import { createRng } from '../../_shared/rng.js';

const DT = 1 / 60;

function makeFakeRace({ state = 'lobby', count = 0, timer = RACE.lobbySeconds } = {}) {
  const capacity = RACE.maxMarbles;
  const rng = createRng(1);
  const order = new Int32Array(capacity);
  const personality = new Float32Array(capacity);
  const colorIndex = new Int32Array(capacity);
  const userIds = [];
  const nicknames = [];
  const indexByUser = new Map();

  for (let index = 0; index < capacity; index += 1) {
    order[index] = index;
    personality[index] = 1 + rng.range(-RACE.speedJitter, RACE.speedJitter);
    colorIndex[index] = index % 10;
  }
  for (let index = 0; index < count; index += 1) {
    const userId = `user-${index}`;
    userIds.push(userId);
    nicknames.push(`Người chơi ${index + 1}`);
    indexByUser.set(userId, index);
  }

  const events = [];
  const race = {
    state,
    timer,
    round: 1,
    seed: 1,
    track: generateTrack(1),
    count,
    time: 0,
    rng,
    s: new Float32Array(capacity),
    lat: new Float32Array(capacity),
    speed: new Float32Array(capacity),
    finishTime: new Float32Array(capacity).fill(-1),
    boostUntil: new Float32Array(capacity).fill(-1),
    boostMult: new Float32Array(capacity).fill(1),
    slowUntil: new Float32Array(capacity).fill(-1),
    slowMult: new Float32Array(capacity).fill(1),
    big: new Float32Array(capacity).fill(1),
    rank: new Int32Array(capacity),
    personality,
    colorIndex,
    order,
    trapHit: new Int32Array(capacity * 8),
    userIds,
    nicknames,
    indexByUser,
    traps: [],
    nextTrapId: 0,
    finishedCount: 0,
    events,
    nextRoundCalled: false,
    emit(event) {
      events.push(event);
    },
    nextRound() {
      race.nextRoundCalled = true;
    },
  };

  return race;
}

function prepareRacingRace(race, positions) {
  const latitude = [-4.5, -1.5, 1.5, 4.5];
  race.timer = 0;
  for (let index = 0; index < race.count; index += 1) {
    race.s[index] = positions[index];
    race.lat[index] = latitude[index % latitude.length];
    race.speed[index] = RACE.baseSpeed;
    race.personality[index] = 1;
    race.finishTime[index] = -1;
  }
}

try {
  {
    const race = makeFakeRace({ state: 'lobby', count: 0, timer: DT * 0.5 });
    stepPhases(race, DT);
    assert.equal(race.state, 'lobby', 'sảnh chờ không bi phải ở lại lobby');
    assert.equal(race.timer, RACE.lobbySeconds, 'sảnh chờ không bi phải đặt lại timer');
    assert.equal(race.events.length, 0, 'ở lại lobby không phát sự kiện phase');
  }

  {
    const race = makeFakeRace({ state: 'lobby', count: 2, timer: DT * 0.5 });
    stepPhases(race, DT);
    assert.equal(race.state, 'countdown', 'có bi thì hết giờ sảnh chờ phải sang countdown');
    assert.equal(race.timer, RACE.countdownSeconds);
    assert.deepEqual(race.events, [{ type: 'phase', state: 'countdown' }]);

    race.events.length = 0;
    race.timer = DT * 0.5;
    stepPhases(race, DT);
    assert.equal(race.state, 'racing', 'hết giờ countdown phải sang racing');
    assert.equal(race.timer, 0);
    assert.deepEqual(race.events, [{ type: 'phase', state: 'racing' }]);
  }

  {
    const race = makeFakeRace({ state: 'racing', count: 4 });
    const positions = [0, 1, 2, 3].map((index) => race.track.length - (4 - index) * 5);
    prepareRacingRace(race, positions);

    let steps = 0;
    while (race.state === 'racing' && steps < 600) {
      stepPhases(race, DT);
      steps += 1;
    }

    assert.equal(race.state, 'finished', 'mọi bi về đích phải kết thúc racing');
    const finishEvents = race.events.filter((event) => event.type === 'finish');
    assert.equal(finishEvents.length, race.count, 'phải phát đủ sự kiện finish');
    const byRank = finishEvents.slice().sort((left, right) => left.rank - right.rank);
    assert.deepEqual(
      byRank.map((event) => event.rank),
      [1, 2, 3, 4],
      'rank phải là hoán vị 1..n',
    );
    for (let index = 1; index < byRank.length; index += 1) {
      assert.ok(
        byRank[index].finishTime > byRank[index - 1].finishTime,
        'finishTime phải tăng theo rank',
      );
    }
    const ranks = Array.from(race.rank.subarray(0, race.count)).sort((left, right) => left - right);
    assert.deepEqual(ranks, [1, 2, 3, 4], 'race.rank phải là hoán vị 1..n');
    const winEvents = race.events.filter((event) => event.type === 'win');
    assert.equal(winEvents.length, 1, 'phải phát đúng một win');
    assert.equal(winEvents[0].index, byRank[0].index, 'win phải thuộc bi hạng nhất');
  }

  {
    const race = makeFakeRace({ state: 'racing', count: 3 });
    prepareRacingRace(race, [10, 40, 20]);
    race.timer = RACE.maxRaceSeconds - DT * 0.5;

    stepPhases(race, DT);

    assert.equal(race.state, 'finished', 'hết maxRaceSeconds phải kết thúc racing');
    assert.equal(race.timer, RACE.resultSeconds);
    assert.deepEqual(race.rank.subarray(0, race.count), new Int32Array([3, 1, 2]), 'xếp hạng theo s giảm dần');
    for (let index = 0; index < race.count; index += 1) {
      assert.equal(race.finishTime[index], -1, 'bi chưa về phải giữ finishTime = -1');
    }
    assert.deepEqual(
      race.events.filter((event) => event.type === 'phase').map((event) => event.state),
      ['finished'],
    );
  }

  {
    const race = makeFakeRace({ state: 'finished', count: 2, timer: DT * 0.5 });
    stepPhases(race, DT);
    assert.equal(race.nextRoundCalled, true, 'hết resultSeconds phải gọi nextRound');
  }

  for (const state of ['lobby', 'countdown', 'racing', 'finished']) {
    const race = makeFakeRace({ state, count: 0, timer: 0 });
    assert.doesNotThrow(() => stepPhases(race, DT), `không được ném lỗi khi count=0 ở ${state}`);
  }

  console.log('PASS games/marble-race/tests/phases.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/phases.test.mjs');
  console.error(error);
  process.exit(1);
}
