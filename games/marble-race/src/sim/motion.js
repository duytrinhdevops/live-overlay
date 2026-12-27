import { RACE } from '../config.js';

// Dấu bước dùng lại để mỗi bi chỉ giảm tốc tối đa một lần mỗi bước, không cấp phát trong step.
const collisionSlowStamps = new Uint32Array(RACE.maxMarbles);
let collisionSlowStamp = 0;

// Xếp lại thứ tự bi theo s tăng dần bằng sắp xếp chèn, không cấp phát thêm.
function sortOrder(order, s, count) {
  for (let index = 1; index < count; index += 1) {
    const current = order[index];
    const currentS = s[current];
    let cursor = index - 1;
    while (cursor >= 0 && s[order[cursor]] > currentS) {
      order[cursor + 1] = order[cursor];
      cursor -= 1;
    }
    order[cursor + 1] = current;
  }
}

export function stepMotion(race, dt) {
  if (race.state !== 'racing') return;
  const count = race.count;
  if (!count) return;

  const step = Number.isFinite(dt) ? (dt < 0 ? 0 : dt > 0.1 ? 0.1 : dt) : 0;
  const s = race.s;
  const lat = race.lat;
  const speed = race.speed;
  const finishTime = race.finishTime;
  const boostUntil = race.boostUntil;
  const boostMult = race.boostMult;
  const slowUntil = race.slowUntil;
  const slowMult = race.slowMult;
  const big = race.big;
  const order = race.order;
  const personality = race.personality;
  const trapHit = race.trapHit;
  const traps = race.traps;
  const track = race.track;
  const trackLimit = track.width / 2;
  const baseRadius = RACE.marbleRadius;
  const time = race.time;

  sortOrder(order, s, count);

  let activeCount = 0;
  for (let position = 0; position < count; position += 1) {
    if (finishTime[order[position]] < 0) activeCount += 1;
  }

  let activePosition = 0;
  for (let position = 0; position < count; position += 1) {
    const index = order[position];
    if (finishTime[index] >= 0) continue;

    const radius = baseRadius * big[index];
    let currentS = s[index];
    let currentLat = lat[index];

    // Bẫy được kiểm tra trước khi tính tốc độ để bi chậm lại ngay trong bước này.
    if (big[index] === 1 && traps && traps.length) {
      for (let trapIndex = 0; trapIndex < traps.length; trapIndex += 1) {
        const trap = traps[trapIndex];
        if (typeof trap.expires === 'number' && trap.expires <= time) continue;
        const trapRadius = typeof trap.radius === 'number' ? trap.radius : 2.2;
        if (Math.abs(currentS - trap.s) >= trapRadius) continue;
        if (Math.abs(currentLat - trap.lat) >= trapRadius) continue;

        const trapId = typeof trap.id === 'number' ? trap.id : trapIndex;
        const slot = ((trapId % 8) + 8) % 8;
        const hitSlot = index * 8 + slot;
        if (trapHit[hitSlot] === trapId + 1) continue;
        trapHit[hitSlot] = trapId + 1;
        slowUntil[index] = time + 1.5;
        slowMult[index] = 0.35;
      }
    }

    const boostMul = time < boostUntil[index] ? boostMult[index] : 1;
    const slowMul = time < slowUntil[index] ? slowMult[index] : 1;
    let padMul = 1;
    const pads = track.pads;
    if (pads) {
      for (let padIndex = 0; padIndex < pads.length; padIndex += 1) {
        const pad = pads[padIndex];
        if (
          Math.abs(currentS - pad.s) < 2.5 &&
          Math.abs(currentLat - pad.lat) < pad.halfW
        ) {
          padMul = 1.5;
          break;
        }
      }
    }

    let catchUp = 1;
    if (activeCount > 1) {
      const rankFraction = activePosition / (activeCount - 1);
      catchUp = 1 + RACE.catchUpMax * (1 - rankFraction);
    }
    activePosition += 1;

    const jitter = 1 + 0.05 * Math.sin(time * 1.7 + index);
    const target =
      RACE.baseSpeed *
      personality[index] *
      jitter *
      boostMul *
      slowMul *
      padMul *
      catchUp;
    const blend = Math.min(1, 4 * step);
    const nextSpeed = speed[index] + (target - speed[index]) * blend;
    speed[index] = nextSpeed;
    currentS += nextSpeed * step;
    s[index] = currentS;
    // Lệch ngang tự nhiên để các bi không chạy song song cứng.
    currentLat += 0.9 * Math.sin(time * 0.7 + index * 1.9) * step;
    const latLimit = trackLimit - radius;
    if (currentLat > latLimit) currentLat = latLimit;
    else if (currentLat < -latLimit) currentLat = -latLimit;
    lat[index] = currentLat;
  }

  sortOrder(order, s, count);

  // Va chạm giữa các cặp bi liền kề trong cửa sổ gần nhau.
  // Bộ giải 2D theo (s, lat) xét cả cặp cách một bi và bù theo s khi thành đường giữ lat.
  const collisionRange = 2 * baseRadius * 2;
  collisionSlowStamp = (collisionSlowStamp + 1) >>> 0;
  if (collisionSlowStamp === 0) {
    collisionSlowStamps.fill(0);
    collisionSlowStamp = 1;
  }

  for (let pass = 0; pass < 2; pass += 1) {
    for (let position = 0; position < count; position += 1) {
      const a = order[position];
      if (finishTime[a] >= 0) continue;
      const aRadius = baseRadius * big[a];
      const aLimit = trackLimit - aRadius;
      for (let other = position + 1; other < count; other += 1) {
        const dx = s[order[other]] - s[a];
        if (dx >= collisionRange) break;
        const b = order[other];
        if (finishTime[b] >= 0) continue;
        const dy = lat[b] - lat[a];
        const bRadius = baseRadius * big[b];
        const minDistance = aRadius + bRadius;
        const minDistanceSquared = minDistance * minDistance;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared >= minDistanceSquared) continue;

        const distance = Math.sqrt(distanceSquared);
        let nx = 0;
        let ny = 0;
        if (distance < 1e-6) {
          ny = a < b ? 1 : -1;
        } else {
          nx = dx / distance;
          ny = dy / distance;
        }
        const half = (minDistance - distance) * 0.5;
        s[b] += nx * half;
        lat[b] += ny * half;
        s[a] -= nx * half;
        lat[a] -= ny * half;

        const bLimit = trackLimit - bRadius;
        let nextBLat = lat[b];
        if (nextBLat > bLimit) nextBLat = bLimit;
        else if (nextBLat < -bLimit) nextBLat = -bLimit;
        lat[b] = nextBLat;
        let nextALat = lat[a];
        if (nextALat > aLimit) nextALat = aLimit;
        else if (nextALat < -aLimit) nextALat = -aLimit;
        lat[a] = nextALat;

        const correctedDy = lat[b] - lat[a];
        const correctedDx = s[b] - s[a];
        if (correctedDx * correctedDx + correctedDy * correctedDy < minDistanceSquared) {
          const gapSquared = minDistanceSquared - correctedDy * correctedDy;
          const requiredGap = gapSquared > 0 ? Math.sqrt(gapSquared) : 0;
          const requiredS = s[a] + requiredGap;
          if (s[b] < requiredS) s[b] = requiredS;
        }

        if (collisionSlowStamps[a] !== collisionSlowStamp) {
          speed[a] *= 0.97;
          collisionSlowStamps[a] = collisionSlowStamp;
        }
      }
    }
    sortOrder(order, s, count);
  }

  // Bumper đẩy bi ra theo chiều ngang và giảm tốc.
  const bumpers = track.bumpers;
  if (bumpers) {
    for (let position = 0; position < count; position += 1) {
      const index = order[position];
      if (finishTime[index] >= 0) continue;
      const radius = baseRadius * big[index];
      let currentLat = lat[index];
      for (let bumperIndex = 0; bumperIndex < bumpers.length; bumperIndex += 1) {
        const bumper = bumpers[bumperIndex];
        const collisionRadius = bumper.r + radius;
        if (Math.abs(s[index] - bumper.s) >= collisionRadius) continue;
        const offsetLat = currentLat - bumper.lat;
        if (Math.abs(offsetLat) >= collisionRadius) continue;
        const direction = offsetLat >= 0 ? 1 : -1;
        currentLat = bumper.lat + direction * collisionRadius;
        const limit = trackLimit - radius;
        if (currentLat > limit) currentLat = limit;
        else if (currentLat < -limit) currentLat = -limit;
        lat[index] = currentLat;
        speed[index] *= 0.88;
      }
    }
  }

  // Chặn bi trong thành đường sau mọi tương tác.
  for (let position = 0; position < count; position += 1) {
    const index = order[position];
    if (finishTime[index] >= 0) continue;
    const limit = trackLimit - baseRadius * big[index];
    const currentLat = lat[index];
    if (currentLat > limit) lat[index] = limit;
    else if (currentLat < -limit) lat[index] = -limit;
  }
}
