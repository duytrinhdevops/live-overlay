import assert from 'node:assert/strict';
import { validateSound } from '../../_shared/audio/kit.js';
import { RACE_SOUNDS } from '../src/audio/sounds.js';

const NAMES = [
  'join',
  'like',
  'boost',
  'trap',
  'slow',
  'big',
  'storm',
  'countdown',
  'go',
  'horn',
  'finish',
  'win',
  'cheer',
  'tick',
  'click',
];

function maxEnd(def) {
  return def.layers.reduce((max, layer) => Math.max(max, layer.t0 + layer.dur), 0);
}

function highestFrequency(def) {
  let max = 0;
  for (const layer of def.layers) {
    if (layer.kind === 'osc') {
      max = Math.max(max, layer.f0, layer.f1);
    } else if (layer.kind === 'noise') {
      max = Math.max(max, layer.filter.f0, layer.filter.f1);
    }
  }
  return max;
}

try {
  assert.deepEqual(
    Object.keys(RACE_SOUNDS).sort(),
    [...NAMES].sort(),
    'phải có đủ và chỉ các âm thanh của cuộc đua',
  );

  for (const name of NAMES) {
    const def = RACE_SOUNDS[name];
    assert.ok(def && typeof def === 'object', `thiếu âm ${name}`);
    assert.deepEqual(validateSound(def), [], `${name} phải hợp lệ`);
    const limit = name === 'win' ? 3 : 2;
    assert.ok(maxEnd(def) <= limit + 1e-9, `${name} dài quá ${limit} giây`);
  }

  assert.notEqual(RACE_SOUNDS.go, RACE_SOUNDS.countdown, 'go phải khác countdown');
  assert.ok(
    highestFrequency(RACE_SOUNDS.go) > highestFrequency(RACE_SOUNDS.countdown),
    'tần số cao nhất của go phải lớn hơn countdown',
  );

  console.log('PASS games/marble-race/tests/sounds.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/sounds.test.mjs');
  console.error(error);
  process.exit(1);
}
