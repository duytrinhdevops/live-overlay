export const PART = {
  BODY: 0,
  LEG_L: 1,
  LEG_R: 2,
  ARM_L: 3,
  ARM_R: 4,
  HEAD: 5,
  CAPE: 6,
};

export const PIVOT_SLOTS = 8;

export const RIGS = {
  soldier: {
    pivots: { 1: [-0.11, 0.30, 0], 2: [0.11, 0.30, 0], 3: [-0.25, 0.56, 0], 4: [0.25, 0.56, 0] },
    amp: { leg: 0.85, arm: 0.6, atk: 2.7, cape: 0 },
    freq: 10,
  },
  hero: {
    pivots: { 1: [-0.12, 0.33, 0], 2: [0.12, 0.33, 0], 3: [-0.28, 0.60, 0], 4: [0.28, 0.60, 0], 5: [0, 0.64, 0], 6: [0, 0.66, 0.15] },
    amp: { leg: 0.7, arm: 0.5, atk: 2.6, cape: 1.0 },
    freq: 8.5,
  },
  giant: {
    pivots: { 1: [-0.16, 0.30, 0], 2: [0.16, 0.30, 0], 3: [-0.46, 0.68, 0], 4: [0.46, 0.68, 0], 5: [0, 0.72, -0.02] },
    amp: { leg: 0.5, arm: 0.4, atk: 2.9, cape: 0 },
    freq: 4.5,
  },
};

export function getRig(name) {
  if (!Object.prototype.hasOwnProperty.call(RIGS, name)) {
    throw new Error(`Không tìm thấy bộ xương: ${name}`);
  }
  return RIGS[name];
}

export function pivotArray(name) {
  const rig = getRig(name);
  const result = new Float32Array(PIVOT_SLOTS * 3);
  for (const key of Object.keys(rig.pivots)) {
    const part = Number(key);
    if (part < 0 || part >= PIVOT_SLOTS) continue;
    const pivot = rig.pivots[key];
    result[part * 3] = pivot[0];
    result[part * 3 + 1] = pivot[1];
    result[part * 3 + 2] = pivot[2];
  }
  return result;
}
