import assert from 'node:assert/strict';
import { RACE_MUSIC } from '../src/audio/music.js';

const LAYER_NAMES = ['bass', 'pad', 'pluck', 'lead'];
const DRUM_NAMES = ['kick', 'snare', 'hat'];

try {
  assert.ok(Number.isFinite(RACE_MUSIC.bpm) && RACE_MUSIC.bpm > 0, 'bpm phải là số dương');
  assert.ok(Number.isFinite(RACE_MUSIC.bars) && RACE_MUSIC.bars > 0, 'bars phải là số dương');
  assert.ok(
    Number.isFinite(RACE_MUSIC.stepsPerBar) && RACE_MUSIC.stepsPerBar > 0,
    'stepsPerBar phải là số dương',
  );

  const totalSteps = RACE_MUSIC.bars * RACE_MUSIC.stepsPerBar;
  const layers = new Map(RACE_MUSIC.layers.map((layer) => [layer.id, layer]));
  for (const name of LAYER_NAMES) {
    assert.ok(layers.has(name), `thiếu lớp ${name}`);
  }
  for (const name of DRUM_NAMES) {
    assert.ok(Array.isArray(RACE_MUSIC.drums[name]), `thiếu trống ${name}`);
    assert.ok(RACE_MUSIC.drums[name].length > 0, `trống ${name} phải có step`);
    for (const step of RACE_MUSIC.drums[name]) {
      assert.ok(Number.isInteger(step), `step trống ${name} phải nguyên`);
      assert.ok(step >= 0 && step < RACE_MUSIC.stepsPerBar, `step trống ${name} ngoài ô nhịp`);
    }
  }
  for (const name of DRUM_NAMES) {
    assert.ok(
      Number.isFinite(RACE_MUSIC.drums.minIntensity[name]),
      `thiếu minIntensity.${name}`,
    );
  }

  const allNotes = RACE_MUSIC.layers.flatMap((layer) => layer.notes);
  assert.ok(allNotes.length > 0, 'phải có nốt');
  for (const note of allNotes) {
    assert.ok(Number.isInteger(note.step), 'step phải nguyên');
    assert.ok(note.step >= 0 && note.step < totalSteps, 'step ngoài phạm vi track');
    assert.ok(Number.isFinite(note.midi) && note.midi >= 24 && note.midi <= 96, 'midi ngoài 24..96');
    assert.ok(Number.isFinite(note.len) && note.len >= 1, 'len phải >= 1');
    assert.ok(Number.isFinite(note.vel) && note.vel >= 0 && note.vel <= 1, 'vel ngoài 0..1');
    assert.ok(
      note.step + note.len <= totalSteps + RACE_MUSIC.stepsPerBar,
      'nốt vượt quá giới hạn ô nhịp',
    );
  }

  assert.ok(
    layers.get('lead').minIntensity > layers.get('bass').minIntensity,
    'lead phải có minIntensity cao hơn bass',
  );

  console.log('PASS games/marble-race/tests/music-track.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/music-track.test.mjs');
  console.error(error);
  process.exit(1);
}
