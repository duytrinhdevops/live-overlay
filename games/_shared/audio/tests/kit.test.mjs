import assert from 'node:assert/strict';
import {
  arp,
  chord,
  midiToFreq,
  noiseBurst,
  sound,
  tone,
  validateSound,
} from '../kit.js';

try {
  assert.equal(midiToFreq(69), 440);
  assert.ok(Math.abs(midiToFreq(60) - 261.63) < 0.01);

  const defaultTone = tone('sine', 440, undefined, 0, 0.2, 0.5);
  assert.deepEqual(defaultTone, {
    kind: 'osc',
    type: 'sine',
    f0: 440,
    f1: 440,
    t0: 0,
    dur: 0.2,
    gain: 0.5,
  });

  const extraTone = tone('triangle', 220, 440, 0.1, 0.3, 0.4, {
    detune: 12,
    vibrato: { rate: 5, depth: 8 },
  });
  assert.equal(extraTone.detune, 12);
  assert.deepEqual(extraTone.vibrato, { rate: 5, depth: 8 });

  const noise = noiseBurst('bandpass', 1200, 400, 0.1, 0.2, 0.3);
  assert.deepEqual(noise, {
    kind: 'noise',
    filter: { type: 'bandpass', f0: 1200, f1: 400, q: 1 },
    t0: 0.1,
    dur: 0.2,
    gain: 0.3,
  });

  const chordLayers = chord('sawtooth', [60, 64, 67], 0, 0.5, 0.6);
  assert.equal(chordLayers.length, 3);
  const chordGain = chordLayers.reduce((sum, layer) => sum + layer.gain, 0);
  assert.ok(chordGain <= 0.6 * 1.8);

  const arpLayers = arp('square', [60, 64, 67], 0.1, 0.15, 0.2, 0.5);
  assert.equal(arpLayers.length, 3);
  assert.deepEqual(arpLayers.map((layer) => layer.t0), [0.1, 0.25, 0.4]);
  assert.ok(arpLayers[0].t0 < arpLayers[1].t0 && arpLayers[1].t0 < arpLayers[2].t0);

  const defaultSound = sound([tone('sine', 440, 440, 0, 0.2, 0.5)]);
  assert.equal(defaultSound.reverb, 0);
  assert.equal(defaultSound.gain, 1);
  assert.equal(defaultSound.pan, 0);

  const flatSound = sound(
    [
      tone('sine', 440, 440, 0, 0.2, 0.4),
      [tone('square', 330, 330, 0.1, 0.2, 0.3), noiseBurst('lowpass', 800, 200, 0.2, 0.1, 0.3)],
    ],
    { reverb: 0.25, gain: 0.8, pan: -0.3 },
  );
  assert.equal(flatSound.layers.length, 3);
  assert.ok(flatSound.layers.every((layer) => layer && typeof layer === 'object'));
  assert.equal(flatSound.reverb, 0.25);
  assert.equal(flatSound.gain, 0.8);
  assert.equal(flatSound.pan, -0.3);

  assert.deepEqual(validateSound(sound([
    tone('sine', 440, 440, 0, 0.2, 0.5),
    noiseBurst('highpass', 2000, 800, 0.1, 0.2, 0.3, 2),
  ], { reverb: 0.5, gain: 0.9, pan: 0.4 })), []);

  assert.ok(validateSound(sound([])).length > 0);
  assert.ok(validateSound(sound([tone('sine', 440, 440, 0, 0, 0.5)])).length > 0);
  assert.ok(validateSound(sound([tone('sine', 440, 440, 0, 0.2, 1.1)])).length > 0);
  assert.ok(validateSound(sound([tone('sine', 440, 440, 0, 0.2, 0.5)], { gain: 1.1 })).length > 0);
  assert.ok(validateSound(sound([tone('sine', NaN, 440, 0, 0.2, 0.5)])).length > 0);
  assert.ok(validateSound(sound([noiseBurst('notch', 1200, 400, 0.1, 0.2, 0.3)])).length > 0);
  assert.ok(validateSound(sound([noiseBurst('bandpass', 1200, 400, 0.1, 0.2, 0.3, -1)])).length > 0);
  assert.ok(validateSound(sound([tone('sine', 440, 440, 5, 2, 0.5)])).length > 0);
  assert.ok(validateSound(sound([tone('sine', 440, 440, 0, 0.2, 0.5)], { reverb: 1.1 })).length > 0);

  console.log('kit.test.mjs PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
