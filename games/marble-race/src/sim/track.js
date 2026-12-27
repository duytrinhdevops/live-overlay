import { createRng } from '../../../_shared/rng.js';
import { RACE } from '../config.js';

// Sinh đường tâm uốn lượn, dốc xuống và các vật thể trên đường theo seed.
export function generateTrack(seed, { length = RACE.trackLength, width = RACE.trackWidth } = {}) {
  const rng = createRng(seed);
  const phase1 = rng.range(0, Math.PI * 2);
  const phase2 = rng.range(0, Math.PI * 2);
  const phase3 = rng.range(0, Math.PI * 2);
  const sampleCount = Math.round(length / 2) + 1;
  const points = new Float32Array(sampleCount * 3);
  const sampleStep = length / (sampleCount - 1);

  for (let index = 0; index < sampleCount; index += 1) {
    const s = index * sampleStep;
    const x = 18 * Math.sin(s * 0.011 + phase1) + 7 * Math.sin(s * 0.027 + phase2);
    const y = -s * 0.18 + 1.5 * Math.sin(s * 0.03 + phase3);
    const offset = index * 3;
    points[offset] = x;
    points[offset + 1] = y;
    points[offset + 2] = -s;
  }

  const bumpers = [];
  const bumperMinS = 60;
  const bumperMaxS = Math.max(bumperMinS, length - 40);
  const bumperCount = rng.int(14, 22);
  const bumperSlot = (bumperMaxS - bumperMinS) / bumperCount;
  const bumperJitter = Math.max(0, bumperSlot - 10);
  const bumperLatLimit = Math.max(0, width / 2 - 1.2);

  for (let index = 0; index < bumperCount; index += 1) {
    const s = bumperMinS + index * bumperSlot + rng.range(0, bumperJitter);
    const lat = rng.range(-bumperLatLimit, bumperLatLimit);
    const r = rng.range(0.7, 1.1);
    bumpers.push({ s, lat, r });
  }

  const pads = [];
  const padCount = rng.int(5, 8);
  const padMinS = 40;
  const padMaxS = Math.max(padMinS, length - 60);

  for (let index = 0; index < padCount; index += 1) {
    const halfW = rng.range(2, 3);
    const latLimit = Math.max(0, width / 2 - halfW);
    const s = rng.range(padMinS, padMaxS);
    const lat = rng.range(-latLimit, latLimit);
    pads.push({ s, lat, halfW });
  }

  return { length, width, sampleCount, points, bumpers, pads };
}

// Nội suy tuyến tính vị trí và tính tiếp tuyến/pháp tuyến tái sử dụng `out`.
export function sampleTrack(track, s, out = {}) {
  const length = track.length;
  const clamped = s < 0 ? 0 : s > length ? length : s;
  const points = track.points;
  const count = track.sampleCount;
  const scaled = count > 1 ? (clamped / length) * (count - 1) : 0;
  let index = Math.floor(scaled);
  if (index < 0) index = 0;
  if (index > count - 2) index = Math.max(0, count - 2);
  const frac = count > 1 ? scaled - index : 0;
  const base = index * 3;
  const nextBase = base + 3;

  const ax = points[base];
  const ay = points[base + 1];
  const az = points[base + 2];
  const dx = points[nextBase] - ax;
  const dy = points[nextBase + 1] - ay;
  const dz = points[nextBase + 2] - az;

  out.x = ax + dx * frac;
  out.y = ay + dy * frac;
  out.z = az + dz * frac;

  const tangentLength = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const tangentScale = tangentLength > 1e-8 ? 1 / tangentLength : 0;
  out.tx = dx * tangentScale;
  out.ty = dy * tangentScale;
  out.tz = dz * tangentScale;

  const horizontalLength = Math.sqrt(out.tx * out.tx + out.tz * out.tz);
  const normalScale = horizontalLength > 1e-8 ? 1 / horizontalLength : 0;
  out.nx = -out.tz * normalScale;
  out.nz = out.tx * normalScale;

  return out;
}
