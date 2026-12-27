// Định nghĩa bộ xương cho quái và trụ Thủ thành V3.
export const PART = {
  BODY: 0,
  LEG_L: 1,
  LEG_R: 2,
  ARM_L: 3,
  ARM_R: 4,
  HEAD: 5,
  EXTRA: 6,
};

export const TPART = {
  BASE: 0,
  RECOIL: 1,
  PULSE: 2,
  DRAW: 3,
};

export const PIVOT_SLOTS = 8;

export const RIGS = {
  goblin: {
    pivots: {
      [PART.LEG_L]: [-0.14, 0.30, 0],
      [PART.LEG_R]: [0.14, 0.30, 0],
      [PART.ARM_L]: [-0.30, 0.64, 0],
      [PART.ARM_R]: [0.30, 0.64, 0],
      [PART.HEAD]: [0, 0.70, 0],
    },
    amp: { leg: 1.0, arm: 0.9, atk: 2.2, bob: 0.06, sway: 0.0, lean: 0.35 },
    strideRad: 7.0,
  },
  orc: {
    pivots: {
      [PART.LEG_L]: [-0.14, 0.30, 0],
      [PART.LEG_R]: [0.14, 0.30, 0],
      [PART.ARM_L]: [-0.34, 0.64, 0],
      [PART.ARM_R]: [0.34, 0.64, 0],
      [PART.HEAD]: [0, 0.70, 0],
    },
    amp: { leg: 0.75, arm: 0.6, atk: 2.0, bob: 0.08, sway: 0.10, lean: 0.15 },
    strideRad: 5.0,
  },
  boss: {
    pivots: {
      [PART.LEG_L]: [-0.14, 0.30, 0],
      [PART.LEG_R]: [0.14, 0.30, 0],
      [PART.ARM_L]: [-0.38, 0.64, 0],
      [PART.ARM_R]: [0.38, 0.64, 0],
      [PART.HEAD]: [0, 0.70, 0],
    },
    amp: { leg: 0.55, arm: 0.5, atk: 2.4, bob: 0.10, sway: 0.06, lean: 0.10 },
    strideRad: 3.4,
  },
  slime: {
    squash: 0.28,
    hopHz: 2.4,
  },
  archer: {
    pivots: { [TPART.DRAW]: [0.10, 1.30, 0.10] },
    drawAmp: 0.9,
  },
  cannon: {
    pivots: { [TPART.RECOIL]: [0, 0.85, 0] },
    recoil: 0.18,
  },
  ice: {
    pivots: { [TPART.PULSE]: [0, 0.55, 0] },
    pulse: 0.06,
    shotPulse: 0.18,
  },
};

export function getRig(name) {
  if (!Object.prototype.hasOwnProperty.call(RIGS, name)) {
    throw new Error(`Không tìm thấy bộ xương: ${name}`);
  }
  return RIGS[name];
}

export function pivotArray(name) {
  const out = new Float32Array(PIVOT_SLOTS * 3);
  const rig = getRig(name);
  const pivots = rig.pivots;
  if (!pivots) return out;
  for (const key of Object.keys(pivots)) {
    const slot = Number(key);
    if (!Number.isInteger(slot) || slot < 0 || slot >= PIVOT_SLOTS) continue;
    const p = pivots[key];
    out[slot * 3] = p[0];
    out[slot * 3 + 1] = p[1];
    out[slot * 3 + 2] = p[2];
  }
  return out;
}

function smoothstep(edge0, edge1, value) {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function attackAngle(attack, ampAtk) {
  // Ba pha vung búa: giơ lên, đập xuống, rồi trở về tư thế cũ.
  const up = smoothstep(0, 0.35, attack);
  const down = smoothstep(0.40, 0.55, attack);
  const back = smoothstep(0.70, 1.0, attack);
  const angle = (up + (-0.1 - up) * down) * (1 - back) * ampAtk;
  return angle === 0 ? 0 : angle;
}

function zero(value) {
  return value === 0 ? 0 : value;
}

export function humanoidAngle(part, phase, walk, attack, rigName) {
  const rig = getRig(rigName);
  const amp = rig.amp;
  if (!amp) return 0;
  const swing = Math.sin(phase) * walk;
  if (part === PART.BODY) return 0;
  if (part === PART.LEG_L) return zero(swing * amp.leg);
  if (part === PART.LEG_R) return zero(-swing * amp.leg);
  if (part === PART.ARM_L) return zero(-swing * amp.arm);
  if (part === PART.ARM_R) {
    return attack >= 0 ? attackAngle(attack, amp.atk) : zero(swing * amp.arm);
  }
  if (part === PART.HEAD) return zero(Math.sin(phase * 2) * 0.06 * walk);
  return 0;
}

export function towerRecoil(t, rigName) {
  const rig = getRig(rigName);
  if (rigName !== 'cannon') return 0;
  if (!(t > 0)) return 0;
  const peakAt = 0.06;
  if (t < peakAt) return rig.recoil * (t / peakAt);
  return rig.recoil * Math.exp(-(t - peakAt) * 9);
}

export function towerPulse(timeSec, sinceShot, rigName) {
  const rig = getRig(rigName);
  if (rigName !== 'ice') return 1;
  return 1 + rig.pulse * Math.sin(timeSec * 2.4) + rig.shotPulse * Math.exp(-sinceShot * 8);
}

export function towerDraw(sinceShot, rigName) {
  const rig = getRig(rigName);
  if (rigName !== 'archer') return 0;
  if (!(sinceShot >= 0)) return 0;
  return rig.drawAmp * Math.exp(-sinceShot * 10);
}
