import * as THREE from 'three';
import { MARBLE_COLORS } from '../config.js';

const TOP_COUNT = 10;
const RESELECT_SECONDS = 0.25;
const NORMAL_RATE = 40;
const BOOST_RATE = 110;
const MIN_LIFE = 0.35;
const LIFE_SPAN = 0.25;
const BEHIND_OFFSET = 0.5;
const POSITION_JITTER = 0.18;

const PALETTE_SIZE = MARBLE_COLORS.length;
const BRIGHT_COLORS = new Float32Array(PALETTE_SIZE * 3);
const WHITE = new THREE.Color(0xffffff);
for (let index = 0; index < PALETTE_SIZE; index += 1) {
  const color = new THREE.Color(MARBLE_COLORS[index]).lerp(WHITE, 0.55);
  const offset = index * 3;
  BRIGHT_COLORS[offset] = color.r;
  BRIGHT_COLORS[offset + 1] = color.g;
  BRIGHT_COLORS[offset + 2] = color.b;
}

export function createTrails(sparks) {
  const top = new Int32Array(10);
  const previousTop = new Int32Array(10).fill(-1);
  const accumulators = new Float32Array(10);
  const tmp = new THREE.Vector3();
  let topCount = 0;
  let selectTimer = 0;
  let rngState = 0x9e3779b9;
  let disposed = false;

  function random() {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  }

  // Duyệt một lượt, chèn vào mảng cố định để tránh sort và cấp phát mỗi lần chọn lại.
  function selectTop(race) {
    previousTop.set(top);
    top.fill(-1);
    topCount = 0;
    const s = race.s;
    const finishTime = race.finishTime;
    const count = Math.min(race.count || 0, s ? s.length : 0);
    for (let index = 0; index < count; index += 1) {
      if (finishTime && finishTime[index] >= 0) continue;
      const score = s[index];
      if (!Number.isFinite(score)) continue;
      let position = topCount;
      if (topCount === TOP_COUNT) {
        const worstIndex = top[TOP_COUNT - 1];
        const worstScore = s[worstIndex];
        if (score < worstScore || (score === worstScore && index > worstIndex)) continue;
        position = TOP_COUNT - 1;
      } else {
        topCount += 1;
      }
      while (position > 0) {
        const previousIndex = top[position - 1];
        const previousScore = s[previousIndex];
        if (previousScore > score || (previousScore === score && previousIndex < index)) break;
        top[position] = previousIndex;
        position -= 1;
      }
      top[position] = index;
    }
    for (let slot = 0; slot < TOP_COUNT; slot += 1) {
      if (top[slot] !== previousTop[slot]) accumulators[slot] = 0;
    }
  }

  function update(dt, race, marbles) {
    if (
      disposed ||
      !race ||
      race.state !== 'racing' ||
      !marbles ||
      typeof marbles.getWorldPosition !== 'function' ||
      !sparks ||
      typeof sparks.emit !== 'function' ||
      !Number.isFinite(dt) ||
      dt <= 0
    ) {
      return;
    }
    selectTimer -= dt;
    if (selectTimer <= 0) {
      selectTop(race);
      selectTimer += RESELECT_SECONDS;
    }
    for (let slot = 0; slot < topCount; slot += 1) {
      const index = top[slot];
      if (index < 0) continue;
      const boosted = race.boostUntil && race.boostUntil[index] > race.time;
      accumulators[slot] += dt * (boosted ? BOOST_RATE : NORMAL_RATE);
      if (accumulators[slot] < 1) continue;
      const position = marbles.getWorldPosition(index, tmp) || tmp;
      while (accumulators[slot] >= 1) {
        accumulators[slot] -= 1;
        const px = position.x + (random() - 0.5) * POSITION_JITTER * 2;
        const py = position.y + (random() - 0.5) * POSITION_JITTER * 2;
        const pz = position.z + BEHIND_OFFSET + (random() - 0.5) * POSITION_JITTER * 2;
        const vx = (random() - 0.5) * 0.7;
        const vy = 0.25 + random() * 0.65;
        const vz = 0.55 + random() * 0.75;
        const life = MIN_LIFE + random() * LIFE_SPAN;
        let rawColor = race.colorIndex ? race.colorIndex[index] : index;
        if (!Number.isFinite(rawColor)) rawColor = index;
        const colorIndex = ((rawColor % PALETTE_SIZE) + PALETTE_SIZE) % PALETTE_SIZE;
        const colorOffset = colorIndex * 3;
        sparks.emit(
          px,
          py,
          pz,
          vx,
          vy,
          vz,
          life,
          BRIGHT_COLORS[colorOffset],
          BRIGHT_COLORS[colorOffset + 1],
          BRIGHT_COLORS[colorOffset + 2],
        );
      }
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    top.fill(-1);
    previousTop.fill(-1);
    accumulators.fill(0);
  }

  return { update, dispose };
}
