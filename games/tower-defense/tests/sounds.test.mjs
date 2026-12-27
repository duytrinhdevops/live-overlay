import assert from 'node:assert/strict';
import { validateSound } from '../../_shared/audio/kit.js';
import { TD_SOUNDS } from '../src/audio/sounds.js';

const REQUIRED_NAMES = [
  'shot_cung',
  'shot_phao',
  'shot_bang',
  'hit',
  'explode',
  'freeze',
  'nuke',
  'place',
  'upgrade',
  'kill',
  'kill_boss',
  'wave',
  'boss_spawn',
  'leak',
  'win',
  'lose',
  'click',
];
const JINGLES = new Set(['win', 'lose']);

function soundDuration(def) {
  let maxEnd = 0;
  for (const layer of def.layers) {
    if (layer && Number.isFinite(layer.t0) && Number.isFinite(layer.dur)) {
      const end = layer.t0 + layer.dur;
      if (end > maxEnd) maxEnd = end;
    }
  }
  return maxEnd;
}

function highestFrequency(def) {
  let maxFreq = 0;
  for (const layer of def.layers) {
    if (!layer) continue;
    if (layer.kind === 'osc') {
      maxFreq = Math.max(maxFreq, layer.f0, layer.f1);
    } else if (layer.kind === 'noise' && layer.filter) {
      maxFreq = Math.max(maxFreq, layer.filter.f0, layer.filter.f1);
    }
  }
  return maxFreq;
}

try {
  assert.ok(TD_SOUNDS && typeof TD_SOUNDS === 'object', 'TD_SOUNDS phải là object');

  for (const name of REQUIRED_NAMES) {
    assert.ok(
      Object.prototype.hasOwnProperty.call(TD_SOUNDS, name),
      `thiếu âm thanh ${name}`,
    );
    const def = TD_SOUNDS[name];
    const errors = validateSound(def);
    assert.deepEqual(errors, [], `${name} không hợp lệ: ${errors.join('; ')}`);
    const limit = JINGLES.has(name) ? 3 : 2;
    const duration = soundDuration(def);
    assert.ok(
      duration > 0 && duration <= limit,
      `${name} dài ${duration}s, vượt giới hạn ${limit}s`,
    );
  }

  const cungMax = highestFrequency(TD_SOUNDS.shot_cung);
  const phaoMax = highestFrequency(TD_SOUNDS.shot_phao);
  assert.notEqual(cungMax, phaoMax, 'shot_cung và shot_phao phải khác tần số cao nhất');

  console.log('sounds.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
