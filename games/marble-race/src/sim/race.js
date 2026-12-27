import { createRng } from '../../../_shared/rng.js';
import { MARBLE_COLORS, RACE } from '../config.js';
import { generateTrack } from './track.js';
import { stepPhases } from './phases.js';

const MAX_EVENTS = 128;

// Bộ đệm xếp hạng dùng lại để tránh cấp phát mảng mỗi lần dựng bảng xếp hạng.
const standingsBuffer = new Int32Array(RACE.maxMarbles);

// Tạo trạng thái cuộc đua Đua bi; mọi luật mô phỏng dùng chung các mảng SoA này.
export function createRace({ seed = 1, rng = createRng(seed) } = {}) {
  const capacity = RACE.maxMarbles;
  const race = {
    state: 'lobby',
    timer: RACE.lobbySeconds,
    round: 1,
    seed,
    track: generateTrack(seed),
    count: 0,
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
    bigUntil: new Float32Array(capacity).fill(-1),
    rank: new Int32Array(capacity),
    personality: new Float32Array(capacity),
    colorIndex: new Int32Array(capacity),
    order: new Int32Array(capacity),
    trapHit: new Int32Array(capacity * 8),
    userIds: [],
    nicknames: [],
    indexByUser: new Map(),
    traps: [],
    nextTrapId: 0,
    finishedCount: 0,
    events: [],

    emit(event) {
      if (race.events.length < MAX_EVENTS) race.events.push(event);
    },

    addMarble(userId, nickname, { late = false } = {}) {
      const key = String(userId);
      if (race.indexByUser.has(key)) return race.indexByUser.get(key);
      if (race.count >= capacity) return -1;
      if ((race.state === 'racing' || race.state === 'finished') && !late) return -1;
      if (race.state === 'finished') return -1;

      const index = race.count;
      let startS = 0;
      if (late && race.state === 'racing') {
        let minS = Infinity;
        for (let i = 0; i < race.count; i++) {
          if (race.finishTime[i] < 0 && race.s[i] < minS) minS = race.s[i];
        }
        startS = Number.isFinite(minS) ? Math.max(0, minS - 3) : 0;
      }

      // Vẫn gọi rng đúng một lần cho lat để giữ nguyên chuỗi ngẫu nhiên phía sau (personality...).
      const randomLat = (race.rng.next() - 0.5) * (race.track.width - 3);
      if (late && race.state === 'racing') {
        // Bi vào muộn lúc đang đua giữ hành vi cũ; va chạm 2D trong stepMotion sẽ tách bi.
        race.s[index] = startS;
        race.lat[index] = randomLat;
      } else {
        // Xếp bi vào lưới xuất phát để không chồng nhau ở sảnh chờ và đếm ngược.
        const spacing = 2 * RACE.marbleRadius * 1.12;
        const usable = race.track.width - 3;
        const perRow = Math.max(1, Math.floor(usable / spacing) + 1);
        const rows = Math.ceil(capacity / perRow);
        const totalSlots = perRow * rows;
        const gcd = (left, right) => {
          let a = Math.abs(left);
          let b = Math.abs(right);
          while (b !== 0) {
            const remainder = a % b;
            a = b;
            b = remainder;
          }
          return a;
        };
        let stride = 1;
        for (const candidate of [37, 31, 29, 23, 19, 17, 13, 11, 7, 5, 3, 1]) {
          if (gcd(candidate, totalSlots) === 1) {
            stride = candidate;
            break;
          }
        }
        const slot = (index * stride) % totalSlots;
        const row = Math.floor(slot / perRow);
        const col = slot % perRow;
        const offset = (row % 2 === 0 ? -1 : 1) * spacing * 0.2;
        const rawLat = (col - (perRow - 1) / 2) * spacing + offset;
        const limit = race.track.width / 2 - RACE.marbleRadius;
        race.s[index] = startS + row * spacing;
        race.lat[index] = Math.max(-limit, Math.min(limit, rawLat));
      }
      race.speed[index] = 0;
      race.finishTime[index] = -1;
      race.boostUntil[index] = -1;
      race.boostMult[index] = 1;
      race.slowUntil[index] = -1;
      race.slowMult[index] = 1;
      race.big[index] = 1;
      race.bigUntil[index] = -1;
      race.rank[index] = 0;
      race.personality[index] = 1 + (race.rng.next() * 2 - 1) * RACE.speedJitter;
      race.colorIndex[index] = index % MARBLE_COLORS.length;
      race.order[index] = index;
      const trapOffset = index * 8;
      for (let slot = 0; slot < 8; slot++) race.trapHit[trapOffset + slot] = 0;
      race.userIds[index] = key;
      race.nicknames[index] = nickname == null ? '' : String(nickname);
      race.indexByUser.set(key, index);
      race.count += 1;
      race.emit({ type: 'join', index });
      return index;
    },

    indexOf(userId) {
      const index = race.indexByUser.get(String(userId));
      return index === undefined ? -1 : index;
    },

    boost(index, seconds, mult) {
      if (index < 0 || index >= race.count) return;
      race.boostUntil[index] = race.time + seconds;
      race.boostMult[index] = mult;
      race.emit({ type: 'boost', index });
    },

    slow(index, seconds, mult) {
      if (index < 0 || index >= race.count) return;
      race.slowUntil[index] = race.time + seconds;
      race.slowMult[index] = mult;
      race.emit({ type: 'slow', index });
    },

    makeBig(index, seconds) {
      if (index < 0 || index >= race.count) return;
      race.big[index] = 2;
      race.bigUntil[index] = race.time + seconds;
      race.emit({ type: 'big', index });
    },

    dropTrap(s, lat, { radius = 2.2, ttl = 12 } = {}) {
      const trap = {
        id: race.nextTrapId++,
        s,
        lat,
        radius,
        expires: race.time + ttl,
      };
      race.traps.push(trap);
      race.emit({ type: 'trap', id: trap.id, s, lat });
      return trap;
    },

    stormAll(seconds) {
      for (let index = 0; index < race.count; index++) {
        if (race.rng.next() < 0.5) race.boost(index, seconds, 1.5);
        else race.slow(index, seconds, 0.6);
      }
      race.emit({ type: 'storm' });
    },

    startNow() {
      if (race.count < 1) return;
      if (race.state === 'lobby' || race.state === 'countdown') {
        race.state = 'countdown';
        race.timer = RACE.countdownSeconds;
      }
    },

    step(dt) {
      const step = Number.isFinite(dt) ? (dt < 0 ? 0 : dt > 0.1 ? 0.1 : dt) : 0;
      const now = race.time + step;
      for (let index = 0; index < race.count; index++) {
        if (race.big[index] > 1 && now >= race.bigUntil[index]) race.big[index] = 1;
      }

      if (race.traps.length) {
        let write = 0;
        for (let read = 0; read < race.traps.length; read++) {
          const trap = race.traps[read];
          if (!(trap.expires <= now)) {
            if (write !== read) race.traps[write] = trap;
            write += 1;
          }
        }
        race.traps.length = write;
      }

      stepPhases(race, step);
    },

    standings(limit = 10) {
      const count = race.count;
      for (let i = 0; i < count; i++) {
        const current = i;
        let position = i;
        while (position > 0) {
          const previous = standingsBuffer[position - 1];
          const previousFinished = race.finishTime[previous] >= 0;
          const currentFinished = race.finishTime[current] >= 0;
          let previousBefore = false;
          if (previousFinished !== currentFinished) {
            previousBefore = previousFinished;
          } else if (previousFinished) {
            const previousTime = race.finishTime[previous];
            const currentTime = race.finishTime[current];
            previousBefore = previousTime < currentTime || (previousTime === currentTime && previous < current);
          } else {
            const previousS = race.s[previous];
            const currentS = race.s[current];
            previousBefore = previousS > currentS || (previousS === currentS && previous < current);
          }
          if (previousBefore) break;
          standingsBuffer[position] = previous;
          position -= 1;
        }
        standingsBuffer[position] = current;
      }

      const requested = Number.isFinite(limit) ? Math.floor(limit) : count;
      const take = Math.max(0, Math.min(count, requested));
      const result = [];
      for (let i = 0; i < take; i++) {
        const index = standingsBuffer[i];
        const finishTime = race.finishTime[index];
        result.push({
          index,
          userId: race.userIds[index],
          nickname: race.nicknames[index],
          colorIndex: race.colorIndex[index],
          s: race.s[index],
          rank: i + 1,
          finished: finishTime >= 0,
          finishTime,
        });
      }
      return result;
    },

    leader() {
      if (race.count === 0) return -1;
      let allFinished = true;
      for (let index = 0; index < race.count; index++) {
        if (race.finishTime[index] < 0) {
          allFinished = false;
          break;
        }
      }
      if (allFinished) {
        let winner = -1;
        for (let index = 0; index < race.count; index++) {
          if (race.rank[index] === 1) return index;
          if (winner === -1 || race.finishTime[index] < race.finishTime[winner]) winner = index;
        }
        return winner;
      }
      let leaderIndex = -1;
      let bestS = -Infinity;
      for (let index = 0; index < race.count; index++) {
        if (race.finishTime[index] >= 0) continue;
        if (race.s[index] > bestS) {
          bestS = race.s[index];
          leaderIndex = index;
        }
      }
      return leaderIndex;
    },

    drain() {
      const drained = race.events;
      race.events = [];
      return drained;
    },

    nextRound() {
      race.round += 1;
      race.seed += 1;
      race.track = generateTrack(race.seed);
      race.rng = createRng(race.seed);
      const width = race.track.width;
      for (let index = 0; index < race.count; index++) {
        race.s[index] = 0;
        race.lat[index] = (race.rng.next() - 0.5) * (width - 3);
        race.speed[index] = 0;
        race.finishTime[index] = -1;
        race.rank[index] = 0;
        race.boostUntil[index] = -1;
        race.boostMult[index] = 1;
        race.slowUntil[index] = -1;
        race.slowMult[index] = 1;
        race.big[index] = 1;
        race.bigUntil[index] = -1;
        race.order[index] = index;
      }
      race.trapHit.fill(0);
      race.traps.length = 0;
      race.finishedCount = 0;
      race.state = 'lobby';
      race.timer = RACE.lobbySeconds;
      race.emit({ type: 'phase', state: 'lobby' });
    },
  };

  for (let index = 0; index < capacity; index++) race.order[index] = index;
  return race;
}
