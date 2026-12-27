import assert from 'node:assert/strict';
import { TD_MUSIC } from '../src/audio/music.js';

assert.ok(Number.isFinite(TD_MUSIC.bpm) && TD_MUSIC.bpm > 0);
assert.ok(Number.isInteger(TD_MUSIC.stepsPerBar) && TD_MUSIC.stepsPerBar > 0);
assert.ok(Number.isInteger(TD_MUSIC.bars) && TD_MUSIC.bars > 0);

const totalSteps = TD_MUSIC.bars * TD_MUSIC.stepsPerBar;
const maxEnd = totalSteps + TD_MUSIC.stepsPerBar;

function checkNotes(notes, label) {
  assert.ok(Array.isArray(notes) && notes.length > 0, `${label} phải có nốt`);
  for (const note of notes) {
    assert.ok(Number.isInteger(note.step), `${label} step phải là số nguyên`);
    assert.ok(note.step >= 0 && note.step < totalSteps, `${label} step ngoài khoảng`);
    assert.ok(note.midi >= 24 && note.midi <= 96, `${label} midi ngoài khoảng`);
    assert.ok(note.len >= 1, `${label} len phải >= 1`);
    assert.ok(note.vel >= 0 && note.vel <= 1, `${label} vel ngoài khoảng`);
    assert.ok(note.step + note.len <= maxEnd, `${label} vượt quá cuối track`);
  }
}

const layersByName = new Map(TD_MUSIC.layers.map((layer) => [layer.id, layer]));
for (const name of ['bass', 'pad', 'arp', 'lead']) {
  const layer = layersByName.get(name);
  assert.ok(layer, `Thiếu lớp ${name}`);
  checkNotes(layer.notes, name);
}

assert.ok(layersByName.get('lead').minIntensity > layersByName.get('bass').minIntensity);

for (const name of ['kick', 'snare', 'hat']) {
  const steps = TD_MUSIC.drums[name];
  assert.ok(Array.isArray(steps) && steps.length > 0, `Thiếu bước cho ${name}`);
  for (const step of steps) {
    assert.ok(Number.isInteger(step) && step >= 0 && step < TD_MUSIC.stepsPerBar);
  }
  const minIntensity = TD_MUSIC.drums.minIntensity[name];
  assert.ok(Number.isFinite(minIntensity), `Thiếu minIntensity cho ${name}`);
  if (name === 'kick') {
    assert.deepEqual(steps, [0, 8]);
  } else if (name === 'snare') {
    assert.deepEqual(steps, [4, 12]);
  } else {
    assert.deepEqual(steps, [0, 2, 4, 6, 8, 10, 12, 14]);
  }
}

console.log('music-track PASS');
