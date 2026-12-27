import assert from 'node:assert/strict';
import { RACE } from '../src/config.js';
import { stepMotion } from '../src/sim/motion.js';
import { generateTrack } from '../src/sim/track.js';

const DT = 1 / 60;

function trackWithoutObjects(source = generateTrack(1)) {
  return { ...source, bumpers: [], pads: [] };
}

function makeRace({ count = 30, track = generateTrack(1) } = {}) {
  const capacity = RACE.maxMarbles;
  const order = new Int32Array(capacity);
  for (let index = 0; index < capacity; index += 1) order[index] = index;
  return {
    state: 'racing',
    count,
    track,
    time: 0,
    s: new Float32Array(capacity),
    lat: new Float32Array(capacity),
    speed: new Float32Array(capacity),
    boostUntil: new Float32Array(capacity).fill(-1),
    boostMult: new Float32Array(capacity).fill(1),
    slowUntil: new Float32Array(capacity).fill(-1),
    slowMult: new Float32Array(capacity).fill(1),
    big: new Float32Array(capacity).fill(1),
    finishTime: new Float32Array(capacity).fill(-1),
    personality: new Float32Array(capacity).fill(1),
    order,
    trapHit: new Int32Array(capacity * 8),
    traps: [],
  };
}

function layoutSeparated(race) {
  race.s[0] = 10;
  race.lat[0] = 0;
  race.speed[0] = RACE.baseSpeed;
  for (let index = 1; index < race.count; index += 1) {
    race.s[index] = 200 + (index - 1) * 10;
    race.lat[index] = ((index % 3) - 1) * 1.5;
    race.speed[index] = RACE.baseSpeed;
    race.personality[index] = 1;
  }
}

function layoutSpread(race) {
  for (let index = 0; index < race.count; index += 1) {
    race.s[index] = 10 + index * 18;
    race.lat[index] = 0;
    race.speed[index] = 0;
    race.personality[index] = 1;
  }
}

function runFor(race, seconds) {
  const steps = Math.round(seconds / DT);
  for (let step = 0; step < steps; step += 1) {
    race.time += DT;
    stepMotion(race, DT);
  }
}

function assertActiveSeparation(race, factor, label) {
  for (let first = 0; first < race.count; first += 1) {
    if (race.finishTime[first] >= 0) continue;
    for (let second = first + 1; second < race.count; second += 1) {
      if (race.finishTime[second] >= 0) continue;
      const dx = race.s[second] - race.s[first];
      const dy = race.lat[second] - race.lat[first];
      const distance = Math.hypot(dx, dy);
      const minDistance = RACE.marbleRadius * (race.big[first] + race.big[second]);
      assert.ok(
        distance >= minDistance * factor,
        `${label}: bi ${first}-${second} chồng lấn ${distance} < ${minDistance * factor}`,
      );
    }
  }
}

try {
  for (const state of ['lobby', 'countdown', 'finished']) {
    const race = makeRace({ track: trackWithoutObjects() });
    layoutSeparated(race);
    race.state = state;
    const before = Array.from(race.s.subarray(0, race.count));
    stepMotion(race, DT);
    for (let index = 0; index < race.count; index += 1) {
      assert.equal(race.s[index], before[index], `pha ${state} không được đổi s`);
    }
  }

  {
    const race = makeRace({ track: trackWithoutObjects() });
    layoutSpread(race);
    const previous = new Float32Array(race.count);
    for (let step = 0; step < 120; step += 1) {
      previous.set(race.s.subarray(0, race.count));
      race.time += DT;
      stepMotion(race, DT);
      for (let index = 0; index < race.count; index += 1) {
        assert.ok(race.s[index] > previous[index], `s phải tăng ở bước ${step}, bi ${index}`);
      }
    }
    const sorted = Array.from({ length: race.count }, (_, index) => index).sort(
      (left, right) => race.s[left] - race.s[right],
    );
    for (let position = 0; position < sorted.length; position += 1) {
      const index = sorted[position];
      const rankFraction = position / (race.count - 1);
      const catchUp = 1 + RACE.catchUpMax * (1 - rankFraction);
      const target =
        RACE.baseSpeed *
        race.personality[index] *
        (1 + 0.05 * Math.sin(race.time * 1.7 + index)) *
        catchUp;
      assert.ok(race.speed[index] > 0, 'tốc độ phải dương');
      assert.ok(
        Math.abs(race.speed[index] - target) < 1,
        `tốc độ phải tiến về mục tiêu: ${race.speed[index]} so với ${target}`,
      );
    }
  }

  {
    const normal = makeRace({ track: trackWithoutObjects() });
    const boosted = makeRace({ track: trackWithoutObjects() });
    layoutSeparated(normal);
    layoutSeparated(boosted);
    boosted.boostUntil[0] = 5;
    boosted.boostMult[0] = 1.5;
    runFor(normal, 5);
    runFor(boosted, 5);
    assert.ok(boosted.s[0] > normal.s[0] + 5, 'boost phải đi xa hơn sau 5 giây');
  }

  {
    const normal = makeRace({ track: trackWithoutObjects() });
    const slowed = makeRace({ track: trackWithoutObjects() });
    layoutSeparated(normal);
    layoutSeparated(slowed);
    slowed.slowUntil[0] = 5;
    slowed.slowMult[0] = 0.35;
    runFor(normal, 5);
    runFor(slowed, 5);
    assert.ok(slowed.s[0] < normal.s[0] - 5, 'slow phải đi gần hơn sau 5 giây');
  }

  {
    const padTrack = generateTrack(1);
    const pad = padTrack.pads[0];
    const withPad = makeRace({ track: padTrack });
    const noPad = makeRace({ track: trackWithoutObjects(padTrack) });
    layoutSeparated(withPad);
    layoutSeparated(noPad);
    withPad.s[0] = pad.s;
    withPad.lat[0] = pad.lat;
    withPad.speed[0] = RACE.baseSpeed;
    noPad.s[0] = pad.s;
    noPad.lat[0] = pad.lat;
    noPad.speed[0] = RACE.baseSpeed;
    runFor(withPad, 0.1);
    runFor(noPad, 0.1);
    assert.ok(withPad.speed[0] > noPad.speed[0] + 0.5, 'bi trên pad phải nhanh hơn');
    assert.ok(withPad.s[0] > noPad.s[0], 'bi trên pad phải đi xa hơn');
  }

  {
    const race = makeRace({ track: trackWithoutObjects() });
    layoutSeparated(race);
    race.s[0] = 10;
    race.lat[0] = 0;
    race.speed[0] = 0;
    race.s[1] = 10;
    race.lat[1] = 0.2;
    race.speed[1] = 0;
    const before = Math.abs(race.lat[1] - race.lat[0]);
    stepMotion(race, DT);
    const after = Math.abs(race.lat[1] - race.lat[0]);
    assert.ok(after > before + 0.5, `hai bi chồng nhau phải bị đẩy xa: ${before} -> ${after}`);
  }

  {
    const race = makeRace({ count: 3, track: trackWithoutObjects() });
    for (let index = 0; index < 3; index += 1) {
      race.s[index] = 60;
      race.lat[index] = index * 0.1;
      race.speed[index] = 0;
      race.personality[index] = 1;
    }
    for (let step = 0; step < 5; step += 1) {
      race.time += DT;
      stepMotion(race, DT);
    }
    assertActiveSeparation(race, 0.98, '3 bi cùng s phải tách sau 5 bước');
  }

  {
    const race = makeRace({ count: 6, track: trackWithoutObjects() });
    const limit = race.track.width / 2 - RACE.marbleRadius;
    for (let index = 0; index < 6; index += 1) {
      race.s[index] = 80 + index * 0.12;
      race.lat[index] = limit - (5 - index) * 0.05;
      race.speed[index] = 0;
      race.personality[index] = 1;
    }
    for (let step = 0; step < 10; step += 1) {
      race.time += DT;
      stepMotion(race, DT);
    }
    assertActiveSeparation(race, 0.95, '6 bi dồn sát thành phải');
    for (let index = 0; index < 6; index += 1) {
      assert.ok(
        Math.abs(race.lat[index]) <= limit + 1e-4,
        `bi ${index} vượt giới hạn thành: ${race.lat[index]}`,
      );
    }
  }

  {
    const race = makeRace({ count: RACE.maxMarbles, track: trackWithoutObjects() });
    for (let index = 0; index < race.count; index += 1) {
      race.s[index] = 100 + (index % 15) * 0.3;
      race.lat[index] = (Math.floor(index / 15) - 3.5) * 0.8;
      race.speed[index] = RACE.baseSpeed;
      race.personality[index] = 1;
    }
    const started = process.hrtime.bigint();
    for (let step = 0; step < 60; step += 1) {
      race.time += DT;
      stepMotion(race, DT);
    }
    const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
    assertActiveSeparation(race, 0.8, 'lưới 120 bi dày');
    assert.ok(
      elapsedMs / 60 < 20,
      `120 bi lưới dày chạy quá chậm: ${(elapsedMs / 60).toFixed(2)} ms/bước`,
    );
  }

  {
    const race = makeRace({ count: 3, track: trackWithoutObjects() });
    race.big[0] = 2;
    race.big[1] = 2;
    race.big[2] = 1;
    race.s[0] = 120;
    race.lat[0] = 0;
    race.s[1] = 120.15;
    race.lat[1] = 0.2;
    race.s[2] = 120.25;
    race.lat[2] = -0.3;
    for (let index = 0; index < 3; index += 1) {
      race.speed[index] = 0;
      race.personality[index] = 1;
    }
    for (let step = 0; step < 10; step += 1) {
      race.time += DT;
      stepMotion(race, DT);
    }
    assertActiveSeparation(race, 0.98, 'siêu bi và bi thường phải tách');
  }

  {
    const race = makeRace({ count: 2, track: trackWithoutObjects() });
    const limit = race.track.width / 2 - RACE.marbleRadius;
    race.s[0] = 100;
    race.lat[0] = limit;
    race.speed[0] = RACE.baseSpeed;
    race.finishTime[0] = 1.5;
    race.s[1] = 100.1;
    race.lat[1] = limit - 0.1;
    race.speed[1] = RACE.baseSpeed;
    const savedS = race.s[0];
    const savedLat = race.lat[0];
    const savedSpeed = race.speed[0];
    for (let step = 0; step < 5; step += 1) {
      race.time += DT;
      stepMotion(race, DT);
    }
    assert.equal(race.s[0], savedS, 'bi về đích không bị đẩy theo s');
    assert.equal(race.lat[0], savedLat, 'bi về đích không bị đẩy theo lat');
    assert.equal(race.speed[0], savedSpeed, 'bi về đích không bị giảm tốc');
  }

  {
    const track = generateTrack(1);
    const radius = RACE.marbleRadius;
    const limit = track.width / 2 - radius;
    const bumper =
      track.bumpers.find((item) =>
        item.lat >= 0
          ? item.lat - (item.r + radius) >= -limit
          : item.lat + (item.r + radius) <= limit,
      ) || track.bumpers[0];
    const race = makeRace({ track: { ...track, bumpers: [bumper], pads: [] } });
    layoutSeparated(race);
    const inward = bumper.lat >= 0 ? -1 : 1;
    race.s[0] = bumper.s;
    race.lat[0] = bumper.lat + inward * 0.1;
    race.speed[0] = 20;
    stepMotion(race, DT);
    assert.ok(Math.abs(race.lat[0] - bumper.lat) > 0.1, 'bumper phải đẩy bi ra theo lat');
    assert.ok(race.speed[0] < 20, 'bumper phải giảm tốc');
  }

  {
    const race = makeRace({ count: RACE.maxMarbles });
    for (let index = 0; index < race.count; index += 1) {
      race.big[index] = index % 6 === 0 ? 2 : 1;
      const limit = race.track.width / 2 - RACE.marbleRadius * race.big[index];
      const bumper = race.track.bumpers[index % race.track.bumpers.length];
      race.s[index] = bumper.s + ((index % 3) - 1) * 0.2;
      race.lat[index] = (index % 2 === 0 ? 1 : -1) * limit;
      race.speed[index] = RACE.baseSpeed;
      race.personality[index] = 0.94 + (index % 13) * 0.01;
    }
    for (let step = 0; step < 300; step += 1) {
      race.time += DT;
      stepMotion(race, DT);
      for (let index = 0; index < race.count; index += 1) {
        const limit = race.track.width / 2 - RACE.marbleRadius * race.big[index];
        assert.ok(Number.isFinite(race.lat[index]), 'lat không được NaN');
        assert.ok(
          Math.abs(race.lat[index]) <= limit + 1e-4,
          `lat ${race.lat[index]} vượt giới hạn ${limit}`,
        );
      }
    }
  }

  {
    const race = makeRace({ track: trackWithoutObjects() });
    layoutSeparated(race);
    race.time = 1;
    race.s[0] = 20;
    race.lat[0] = 0;
    race.speed[0] = 20;
    race.traps = [{ id: 0, s: 20, lat: 0, radius: 2.2, expires: 10 }];
    stepMotion(race, DT);
    assert.ok(race.speed[0] < 20, 'bẫy phải làm bi chậm lại');
    assert.ok(Math.abs(race.slowMult[0] - 0.35) < 1e-6, 'hệ số làm chậm phải là 0.35');
    assert.equal(race.trapHit[0], 1);
    const slowUntil = race.slowUntil[0];
    assert.ok(slowUntil > race.time, 'bẫy phải đặt thời gian làm chậm');
    race.time += DT;
    stepMotion(race, DT);
    assert.equal(race.slowUntil[0], slowUntil, 'mỗi bi chỉ dính mỗi bẫy đúng một lần');
  }

  {
    const race = makeRace({ track: trackWithoutObjects() });
    layoutSeparated(race);
    race.s[0] = 10;
    race.lat[0] = 1.123;
    race.speed[0] = 7.77;
    race.finishTime[0] = 0;
    race.s[1] = 10.2;
    race.lat[1] = 1.2;
    race.speed[1] = RACE.baseSpeed;
    const savedS = race.s[0];
    const savedLat = race.lat[0];
    const savedSpeed = race.speed[0];
    stepMotion(race, DT);
    assert.equal(race.s[0], savedS, 'bi về đích không được đổi s');
    assert.equal(race.lat[0], savedLat, 'bi về đích không được đổi lat');
    assert.equal(race.speed[0], savedSpeed, 'bi về đích không được đổi tốc độ');
  }

  {
    const race = makeRace({ track: trackWithoutObjects() });
    layoutSeparated(race);
    race.s[0] = 0;
    race.lat[0] = 0;
    race.speed[0] = RACE.baseSpeed;
    for (let index = 1; index < race.count; index += 1) {
      race.s[index] = 300 + (index - 1) * 10;
      race.lat[index] = ((index % 5) - 2) * 1.2;
      race.speed[index] = RACE.baseSpeed;
    }
    let minLat = race.lat[0];
    let maxLat = race.lat[0];
    const limit = race.track.width / 2 - RACE.marbleRadius * race.big[0];
    for (let step = 0; step < 600; step += 1) {
      race.time += DT;
      stepMotion(race, DT);
      assert.ok(
        Math.abs(race.lat[0]) <= limit + 1e-4,
        `lat khi trôi ngang vượt giới hạn: ${race.lat[0]} so với ${limit}`,
      );
      minLat = Math.min(minLat, race.lat[0]);
      maxLat = Math.max(maxLat, race.lat[0]);
    }
    assert.ok(maxLat - minLat > 0.2, `bi phải đổi lat tự nhiên: ${maxLat - minLat}`);
  }

  {
    const race = makeRace({ track: trackWithoutObjects() });
    layoutSeparated(race);
    race.time = 1;
    race.s[0] = 20;
    race.lat[0] = 0;
    race.speed[0] = 20;
    race.traps = [
      { id: 1, s: 20, lat: 0, radius: 2.2, expires: 100 },
      { id: 9, s: 100, lat: 0, radius: 2.2, expires: 100 },
    ];
    stepMotion(race, DT);
    const firstSlowUntil = race.slowUntil[0];
    assert.ok(firstSlowUntil > race.time, 'bẫy id=1 phải làm chậm bi');
    assert.equal(race.trapHit[1], 2, 'ô bẫy phải lưu id + 1');
    stepMotion(race, DT);
    assert.equal(race.slowUntil[0], firstSlowUntil, 'bẫy id=1 chỉ kích hoạt một lần');

    race.time = 10;
    race.s[0] = 100;
    race.lat[0] = 0;
    race.speed[0] = 20;
    stepMotion(race, DT);
    const secondSlowUntil = race.slowUntil[0];
    assert.ok(secondSlowUntil > firstSlowUntil, 'bẫy id=9 cùng id % 8 vẫn phải làm chậm bi');
    assert.ok(secondSlowUntil > race.time, 'bẫy id=9 phải đặt slowUntil mới');
    assert.equal(race.trapHit[1], 10, 'ô bẫy phải cập nhật id + 1 của bẫy mới');
    stepMotion(race, DT);
    assert.equal(race.slowUntil[0], secondSlowUntil, 'bẫy id=9 chỉ kích hoạt một lần');
  }

  {
    const race = makeRace({ count: RACE.maxMarbles });
    for (let index = 0; index < race.count; index += 1) {
      race.big[index] = index % 10 === 0 ? 2 : 1;
      race.s[index] = (index * 17) % 50;
      const limit = race.track.width / 2 - RACE.marbleRadius * race.big[index];
      race.lat[index] = Math.max(-limit, Math.min(limit, ((index % 7) - 3) * 1.5));
      race.speed[index] = RACE.baseSpeed;
      race.personality[index] = 0.94 + (index % 13) * 0.01;
    }
    race.traps = Array.from({ length: 8 }, (_, id) => ({
      id,
      s: 50 + id * 50,
      lat: ((id % 3) - 1) * 3,
      radius: 2.2,
      expires: id % 2 === 0 ? 10 : 100,
    }));

    const started = process.hrtime.bigint();
    for (let step = 0; step < 1200; step += 1) {
      race.time += DT;
      stepMotion(race, DT);
    }
    const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
    assert.ok(elapsedMs < 1000, `120 bi x 20 giây chạy quá chậm: ${elapsedMs.toFixed(1)} ms`);
    for (let index = 0; index < race.count; index += 1) {
      assert.ok(Number.isFinite(race.s[index]), 's không được NaN');
      assert.ok(Number.isFinite(race.lat[index]), 'lat không được NaN');
      assert.ok(Number.isFinite(race.speed[index]), 'speed không được NaN');
    }
  }

  console.log('PASS games/marble-race/tests/motion.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/motion.test.mjs');
  console.error(error);
  process.exit(1);
}
