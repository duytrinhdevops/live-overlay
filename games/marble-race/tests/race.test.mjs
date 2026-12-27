import assert from 'node:assert/strict';
import { RACE } from '../src/config.js';
import { createRace } from '../src/sim/race.js';

const DT = 1 / 60;

function addPlayers(race, count) {
  for (let index = 0; index < count; index += 1) {
    const added = race.addMarble(`u${index}`, `Người chơi ${index + 1}`);
    assert.equal(added, index);
  }
}

function stepUntil(race, predicate, maxSeconds = RACE.maxRaceSeconds + 20) {
  const maxSteps = Math.ceil(maxSeconds / DT);
  let steps = 0;
  while (!predicate(race) && steps < maxSteps) {
    race.step(DT);
    steps += 1;
  }
  return steps;
}

function toRacing(race) {
  race.startNow();
  stepUntil(race, (target) => target.state === 'racing', RACE.countdownSeconds + 2);
  assert.equal(race.state, 'racing', 'phải chuyển sang racing trước khi mô phỏng');
}

function simulateToFinish(race) {
  stepUntil(race, (target) => target.state === 'finished', RACE.maxRaceSeconds + 5);
  assert.equal(race.state, 'finished', 'cuộc đua phải kết thúc');
}

try {
  {
    const race = createRace({ seed: 1 });
    assert.equal(race.state, 'lobby');
    assert.equal(race.timer, RACE.lobbySeconds);
    assert.equal(race.round, 1);
    assert.equal(race.seed, 1);
    assert.equal(race.count, 0);
    assert.equal(race.finishTime[0], -1);
    assert.equal(race.big[0], 1);
    assert.equal(race.rank[0], 0);
    assert.equal(race.addMarble('u0', 'An'), 0);
    assert.equal(race.addMarble('u0', 'An'), 0, 'trùng userId phải trả index cũ');
    assert.equal(race.count, 1);
    assert.equal(race.indexOf('u0'), 0);
    assert.equal(race.indexOf('không-có'), -1);
    assert.equal(race.colorIndex[0], 0);
    assert.ok(
      race.personality[0] >= 1 - RACE.speedJitter && race.personality[0] <= 1 + RACE.speedJitter,
      'personality phải nằm trong biên độ speedJitter',
    );
    assert.deepEqual(race.drain(), [{ type: 'join', index: 0 }]);

    const full = createRace();
    for (let index = 0; index < RACE.maxMarbles; index += 1) {
      assert.equal(full.addMarble(`full-${index}`, `Người ${index}`), index);
    }
    assert.equal(full.count, RACE.maxMarbles);
    assert.equal(full.addMarble('overflow', 'Người thứ 121'), -1, 'người thứ 121 phải bị từ chối');
    assert.equal(full.addMarble('full-0', 'Trùng'), 0, 'userId đã có vẫn trả index cũ khi đầy');
  }

  {
    const race = createRace({ seed: 3 });
    assert.equal(race.addMarble('a', 'A'), 0);
    toRacing(race);
    assert.equal(race.addMarble('b', 'B'), -1, 'đang racing mà late=false phải từ chối');
    race.s[0] = 10;
    assert.equal(race.addMarble('b', 'B', { late: true }), 1);
    assert.equal(race.s[1], 7, 'bi vào muộn phải bắt đầu sau bi chưa về chậm nhất 3 đơn vị');
    assert.equal(race.finishTime[1], -1);
    assert.equal(race.order[1], 1);
    assert.equal(race.colorIndex[1], 1);
    race.s[0] = 1;
    race.s[1] = 20;
    assert.equal(race.addMarble('c', 'C', { late: true }), 2);
    assert.equal(race.s[2], 0, 's của bi vào muộn không được âm');
    race.state = 'finished';
    assert.equal(race.addMarble('d', 'D', { late: true }), -1, 'đã finished thì không nhận bi muộn');
  }

  {
    const race = createRace({ seed: 5 });
    assert.equal(race.timer, RACE.lobbySeconds);
    race.startNow();
    assert.equal(race.state, 'lobby', 'không có bi thì startNow không đổi pha');

    assert.equal(race.addMarble('a', 'A'), 0);
    race.drain();
    race.timer = DT * 0.5;
    race.step(DT);
    assert.equal(race.state, 'countdown');
    assert.equal(race.timer, RACE.countdownSeconds);
    assert.deepEqual(race.drain(), [{ type: 'phase', state: 'countdown' }]);

    race.timer = DT * 0.5;
    race.step(DT);
    assert.equal(race.state, 'racing');
    assert.equal(race.timer, 0);
    assert.deepEqual(race.drain(), [{ type: 'phase', state: 'racing' }]);

    const manual = createRace({ seed: 6 });
    assert.equal(manual.addMarble('a', 'A'), 0);
    manual.startNow();
    assert.equal(manual.state, 'countdown');
    assert.equal(manual.timer, RACE.countdownSeconds);
    manual.step(DT);
    assert.ok(manual.timer < RACE.countdownSeconds);
    manual.startNow();
    assert.equal(manual.state, 'countdown');
    assert.equal(manual.timer, RACE.countdownSeconds, 'startNow phải đặt lại đồng hồ đếm ngược');
    manual.state = 'racing';
    manual.timer = 3;
    manual.startNow();
    assert.equal(manual.state, 'racing');
    assert.equal(manual.timer, 3);
  }

  {
    const race = createRace({ seed: 9 });
    addPlayers(race, 6);
    toRacing(race);
    simulateToFinish(race);
    assert.equal(race.finishedCount, race.count);
    assert.equal(race.state, 'finished');
    for (let index = 0; index < race.count; index += 1) {
      assert.ok(race.finishTime[index] >= 0, `bi ${index} phải về đích`);
    }
    const events = race.drain();
    const finishEvents = events.filter((event) => event.type === 'finish');
    const winEvents = events.filter((event) => event.type === 'win');
    assert.equal(finishEvents.length, race.count);
    assert.equal(winEvents.length, 1, 'phải có đúng một sự kiện win');
    const winner = finishEvents.find((event) => event.rank === 1);
    assert.equal(winEvents[0].index, winner.index);
    const ranks = Array.from(race.rank.subarray(0, race.count)).sort((left, right) => left - right);
    assert.deepEqual(ranks, [1, 2, 3, 4, 5, 6], 'rank phải là hoán vị 1..n');
    const byRank = Array.from(race.rank.subarray(0, race.count))
      .map((rank, index) => ({ rank, time: race.finishTime[index] }))
      .sort((left, right) => left.rank - right.rank);
    for (let index = 1; index < byRank.length; index += 1) {
      assert.ok(byRank[index].time >= byRank[index - 1].time, 'finishTime phải tăng theo hạng');
    }
    assert.equal(race.leader(), winner.index, 'tất cả về đích thì leader là bi hạng 1');
  }

  {
    const createBoosted = (withBoost) => {
      const race = createRace({ seed: 21 });
      addPlayers(race, 3);
      toRacing(race);
      if (withBoost) {
        race.boost(0, 8, 1.8);
        assert.ok(race.boostUntil[0] > race.time);
        assert.ok(Math.abs(race.boostMult[0] - 1.8) < 1e-5, 'hệ số boost phải là 1.8');
        const boostEvents = race.drain().filter((event) => event.type === 'boost');
        assert.deepEqual(boostEvents, [{ type: 'boost', index: 0 }]);
      }
      simulateToFinish(race);
      return race;
    };
    const control = createBoosted(false);
    const boosted = createBoosted(true);
    assert.ok(boosted.finishTime[0] >= 0 && control.finishTime[0] >= 0);
    assert.ok(
      boosted.finishTime[0] < control.finishTime[0],
      `boost phải về đích sớm hơn: ${boosted.finishTime[0]} vs ${control.finishTime[0]}`,
    );
  }

  {
    const runTrap = (withTrap) => {
      const race = createRace({ seed: 33 });
      addPlayers(race, 1);
      toRacing(race);
      race.s[0] = 10;
      race.lat[0] = 0;
      race.speed[0] = RACE.baseSpeed;
      if (withTrap) {
        const trap = race.dropTrap(15, 0, { radius: 2.5, ttl: 12 });
        assert.equal(trap.id, 0);
        assert.equal(trap.radius, 2.5);
        assert.equal(trap.expires, race.time + 12);
        assert.deepEqual(
          race.drain().filter((event) => event.type === 'trap'),
          [{ type: 'trap', id: 0, s: 15, lat: 0 }],
        );
      }
      for (let step = 0; step < 90; step += 1) race.step(DT);
      return race;
    };
    const control = runTrap(false);
    const trapped = runTrap(true);
    assert.ok(trapped.s[0] < control.s[0], 'bi chạm bẫy phải chậm hơn bi không có bẫy');
    assert.equal(trapped.trapHit[0], 1, 'trapHit phải ghi nhớ bẫy vừa chạm');
  }

  {
    const race = createRace({ seed: 40 });
    addPlayers(race, 1);
    race.makeBig(0, 0.5);
    assert.equal(race.big[0], 2);
    assert.equal(race.bigUntil[0], 0.5);
    for (let step = 0; step < 25; step += 1) race.step(DT);
    assert.equal(race.big[0], 2, 'siêu bi chưa hết hạn phải giữ big = 2');
    for (let step = 0; step < 10; step += 1) race.step(DT);
    assert.equal(race.big[0], 1, 'hết hạn thì big phải trở về 1');
  }

  {
    const race = createRace({ seed: 44 });
    addPlayers(race, 20);
    race.drain();
    race.stormAll(4);
    let boosts = 0;
    let slows = 0;
    for (let index = 0; index < race.count; index += 1) {
      const boosted = race.boostUntil[index] > race.time && race.boostMult[index] === 1.5;
      const slowed = race.slowUntil[index] > race.time && Math.abs(race.slowMult[index] - 0.6) < 1e-5;
      assert.ok(boosted !== slowed, `bi ${index} phải nhận đúng một hiệu ứng bão`);
      if (boosted) boosts += 1;
      else slows += 1;
    }
    assert.ok(boosts > 0 && slows > 0, 'bão phải tạo cả boost lẫn slow theo rng');
  }

  {
    const empty = createRace();
    assert.equal(empty.leader(), -1);
    assert.deepEqual(empty.standings(), []);

    const race = createRace({ seed: 50 });
    addPlayers(race, 4);
    race.finishTime[0] = 13;
    race.s[0] = 500;
    race.finishTime[1] = 11;
    race.s[1] = 100;
    race.finishTime[2] = -1;
    race.s[2] = 200;
    race.finishTime[3] = -1;
    race.s[3] = 400;

    const all = race.standings();
    assert.deepEqual(all.map((entry) => entry.index), [1, 0, 3, 2]);
    assert.deepEqual(all.map((entry) => entry.rank), [1, 2, 3, 4]);
    assert.deepEqual(all.map((entry) => entry.finished), [true, true, false, false]);
    assert.equal(all[0].userId, 'u1');
    assert.equal(all[0].nickname, 'Người chơi 2');
    assert.equal(all[0].finishTime, 11);
    assert.equal(all[1].finishTime, 13);
    assert.equal(all[2].s, 400);
    assert.equal(all[3].s, 200);
    assert.equal(race.standings(2).length, 2);
    assert.equal(race.standings(0).length, 0);
    assert.equal(race.standings(99).length, 4);
    assert.equal(race.leader(), 3, 'chưa về hết thì leader là bi chưa về có s lớn nhất');

    race.finishTime[1] = 10;
    race.finishTime[2] = 12;
    race.finishTime[3] = 14;
    race.rank[2] = 1;
    assert.equal(race.leader(), 2, 'tất cả về đích thì leader là bi hạng 1');
    assert.deepEqual(race.standings().map((entry) => entry.index), [1, 2, 0, 3]);
  }

  {
    const race = createRace();
    for (let index = 0; index < 150; index += 1) race.emit({ type: 'test', index });
    const drained = race.drain();
    assert.equal(drained.length, 128, 'hàng đợi sự kiện tối đa 128');
    assert.deepEqual(drained[0], { type: 'test', index: 0 });
    assert.deepEqual(drained[127], { type: 'test', index: 127 });
    assert.deepEqual(race.drain(), [], 'drain phải xoá hàng đợi');
    assert.deepEqual(race.drain(), []);
  }

  {
    const race = createRace({ seed: 70 });
    addPlayers(race, 4);
    toRacing(race);
    simulateToFinish(race);
    assert.equal(race.state, 'finished');
    assert.ok(race.timer > RACE.resultSeconds - 0.1);

    const oldTrack = race.track;
    const oldRng = race.rng;
    const oldSeed = race.seed;
    const oldUsers = race.userIds.slice(0, race.count);
    const oldNicknames = race.nicknames.slice(0, race.count);
    const oldColors = Array.from(race.colorIndex.subarray(0, race.count));
    race.makeBig(0, 10);
    race.boost(0, 10, 2);
    race.slow(1, 10, 0.5);
    race.dropTrap(100, 0);
    race.trapHit[0] = 7;

    stepUntil(race, (target) => target.state !== 'finished', RACE.resultSeconds + 2);
    assert.equal(race.state, 'lobby');
    assert.equal(race.round, 2);
    assert.equal(race.seed, oldSeed + 1);
    assert.equal(race.timer, RACE.lobbySeconds);
    assert.notEqual(race.track, oldTrack, 'nextRound phải tạo đường đua mới');
    assert.notEqual(race.rng, oldRng, 'nextRound phải tạo rng mới');
    assert.equal(race.count, 4);
    for (let index = 0; index < race.count; index += 1) {
      assert.equal(race.userIds[index], oldUsers[index]);
      assert.equal(race.nicknames[index], oldNicknames[index]);
      assert.equal(race.colorIndex[index], oldColors[index]);
      assert.equal(race.s[index], 0);
      assert.equal(race.finishTime[index], -1);
      assert.equal(race.rank[index], 0);
      assert.equal(race.big[index], 1);
      assert.equal(race.bigUntil[index], -1);
      assert.equal(race.boostUntil[index], -1);
      assert.equal(race.boostMult[index], 1);
      assert.equal(race.slowUntil[index], -1);
      assert.equal(race.slowMult[index], 1);
      assert.equal(race.order[index], index);
      assert.ok(Math.abs(race.lat[index]) <= (race.track.width - 3) / 2);
    }
    assert.equal(race.traps.length, 0);
    assert.equal(race.trapHit[0], 0);
    assert.equal(race.finishedCount, 0);
    const events = race.drain();
    assert.ok(
      events.some((event) => event.type === 'phase' && event.state === 'lobby'),
      'nextRound phải phát sự kiện phase lobby',
    );
  }

  {
    const runDeterministic = (seed) => {
      const race = createRace({ seed });
      addPlayers(race, 6);
      toRacing(race);
      simulateToFinish(race);
      return race.standings(race.count).map((entry) => ({
        index: entry.index,
        userId: entry.userId,
        rank: entry.rank,
        finishTime: entry.finishTime,
      }));
    };
    const first = runDeterministic(2026);
    const second = runDeterministic(2026);
    assert.deepEqual(first, second, 'cùng seed phải cho cùng thứ hạng');
  }

  {
    const race = createRace({ seed: 99 });
    addPlayers(race, RACE.maxMarbles);
    toRacing(race);
    const started = process.hrtime.bigint();
    for (let step = 0; step < 1800; step += 1) race.step(DT);
    const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
    assert.ok(
      elapsedMs < 1500,
      `120 bi mô phỏng 30 giây quá chậm: ${elapsedMs.toFixed(1)} ms`,
    );
    for (let index = 0; index < race.count; index += 7) {
      assert.ok(Number.isFinite(race.s[index]));
      assert.ok(Number.isFinite(race.lat[index]));
    }
  }

  {
    const race = createRace({ seed: 101 });
    addPlayers(race, 2);
    race.drain();
    race.slow(0, 5, 0.5);
    race.makeBig(1, 5);
    race.stormAll(2);
    const events = race.drain();
    assert.deepEqual(events[0], { type: 'slow', index: 0 }, 'slow phải phát sự kiện');
    assert.deepEqual(events[1], { type: 'big', index: 1 }, 'makeBig phải phát sự kiện');
    assert.ok(events.some((event) => event.type === 'slow'), 'phải có sự kiện slow');
    assert.ok(events.some((event) => event.type === 'big'), 'phải có sự kiện big');
    assert.ok(events.some((event) => event.type === 'storm'), 'phải có sự kiện storm');
    assert.deepEqual(events[events.length - 1], { type: 'storm' }, 'storm phải phát cuối');

    const invalidRace = createRace({ seed: 102 });
    addPlayers(invalidRace, 1);
    invalidRace.drain();
    invalidRace.slow(-1, 5, 0.5);
    invalidRace.slow(1, 5, 0.5);
    invalidRace.makeBig(-1, 5);
    invalidRace.makeBig(1, 5);
    assert.deepEqual(invalidRace.drain(), [], 'chỉ số ngoài phạm vi không phát sự kiện');
  }

  {
    const race = createRace({ seed: 77 });
    addPlayers(race, RACE.maxMarbles);
    const minDistance = 2 * RACE.marbleRadius * 0.99;
    const latLimit = race.track.width / 2 - RACE.marbleRadius;
    for (let index = 0; index < race.count; index += 1) {
      assert.ok(
        Math.abs(race.lat[index]) <= latLimit,
        `lat của bi ${index} phải nằm trong giới hạn thành đường`,
      );
    }
    for (let left = 0; left < race.count; left += 1) {
      for (let right = left + 1; right < race.count; right += 1) {
        const distance = Math.hypot(
          race.s[left] - race.s[right],
          race.lat[left] - race.lat[right],
        );
        assert.ok(
          distance >= minDistance,
          `bi ${left} và ${right} chồng nhau: khoảng cách ${distance}`,
        );
      }
    }
    const slots = new Set();
    for (let index = 0; index < race.count; index += 1) {
      slots.add(`${race.s[index]}|${race.lat[index]}`);
    }
    assert.equal(slots.size, race.count, 'mỗi bi phải được gán một ô (s, lat) riêng');
  }

  {
    const seed = 2026;
    const first = createRace({ seed });
    const second = createRace({ seed });
    addPlayers(first, RACE.maxMarbles);
    addPlayers(second, RACE.maxMarbles);
    assert.deepEqual(
      Array.from(first.s.subarray(0, first.count)),
      Array.from(second.s.subarray(0, second.count)),
      'cùng seed phải cho cùng vị trí s',
    );
    assert.deepEqual(
      Array.from(first.lat.subarray(0, first.count)),
      Array.from(second.lat.subarray(0, second.count)),
      'cùng seed phải cho cùng vị trí lat',
    );
  }

  {
    const race = createRace({ seed: 101 });
    addPlayers(race, 2);
    assert.equal(race.personality[0], 1.0317761898040771, 'personality bi 0 phải giữ nguyên chuỗi rng');
    assert.equal(race.personality[1], 1.0171619653701782, 'personality bi 1 phải giữ nguyên chuỗi rng');
  }

  console.log('PASS games/marble-race/tests/race.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/race.test.mjs');
  console.error(error);
  process.exit(1);
}
