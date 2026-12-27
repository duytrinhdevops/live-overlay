import { KIND } from '../core/config.js';

// Gán theo KIND để chỉ số mảng luôn khớp hằng số cấu hình.
export const UNIT_DEFS = [];
UNIT_DEFS[KIND.SOLDIER] = {
  name: 'Lính',
  hp: 40,
  damage: 6,
  range: 0.9,
  speed: 2.2,
  cooldown: 0.8,
  radius: 0.25,
  scale: 1,
};
UNIT_DEFS[KIND.GIANT] = {
  name: 'Khổng lồ',
  hp: 600,
  damage: 40,
  range: 1.8,
  speed: 1.2,
  cooldown: 1.4,
  radius: 0.9,
  scale: 3,
};
UNIT_DEFS[KIND.HERO] = {
  name: 'Tướng',
  hp: 220,
  damage: 22,
  range: 1.2,
  speed: 2.6,
  cooldown: 0.7,
  radius: 0.45,
  scale: 1.6,
};

export function unitDef(kind) {
  const def = UNIT_DEFS[kind];
  if (!Number.isInteger(kind) || !def) {
    throw new Error(`Loại lính không hợp lệ: ${kind}`);
  }
  return def;
}
