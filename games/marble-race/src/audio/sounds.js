import {
  tone,
  noiseBurst,
  chord,
  arp,
  sound,
} from '../../../_shared/audio/kit.js';

export const RACE_SOUNDS = {
  join: sound([
    arp('sine', [72, 79], 0, 0.09, 0.16, 0.32),
    tone('triangle', 360, 900, 0, 0.16, 0.14),
  ], { reverb: 0.12, gain: 0.78 }),

  like: sound([
    tone('sine', 1568, 1760, 0, 0.11, 0.28),
    tone('triangle', 2093, 2093, 0.02, 0.07, 0.12),
  ], { reverb: 0.12, gain: 0.8 }),

  boost: sound([
    noiseBurst('bandpass', 400, 3000, 0, 0.6, 0.42, 1.2),
    tone('sawtooth', 200, 900, 0, 0.55, 0.2),
  ], { reverb: 0.15, gain: 0.85 }),

  trap: sound([
    noiseBurst('lowpass', 1200, 200, 0, 0.4, 0.5, 1),
    tone('sine', 180, 60, 0, 0.35, 0.38),
  ], { reverb: 0.08, gain: 0.88 }),

  slow: sound([
    noiseBurst('bandpass', 600, 300, 0, 0.9, 0.36, 2),
    tone('sine', 600, 300, 0, 0.9, 0.14, { vibrato: { rate: 7.5, depth: 45 } }),
  ], { reverb: 0.18, gain: 0.78 }),

  big: sound([
    arp('triangle', [72, 76, 79, 84], 0, 0.07, 0.18, 0.26),
    arp('sine', [84, 88, 91], 0.3, 0.05, 0.26, 0.14),
    tone('sine', 1568, 1568, 0.48, 0.42, 0.2),
    tone('triangle', 784, 784, 0.48, 0.3, 0.08),
  ], { reverb: 0.3, gain: 0.88 }),

  storm: sound([
    noiseBurst('highpass', 2800, 700, 0, 0.12, 0.48, 1.4),
    tone('square', 140, 55, 0, 0.14, 0.22),
    noiseBurst('lowpass', 300, 60, 0, 1.2, 0.66, 0.8),
    tone('sine', 70, 35, 0, 1.1, 0.26),
  ], { reverb: 0.3, gain: 0.95 }),

  countdown: sound([
    tone('square', 660, 660, 0, 0.16, 0.38),
  ], { reverb: 0.06, gain: 0.82 }),

  go: sound([
    tone('square', 880, 880, 0, 0.45, 0.3),
    tone('square', 1320, 1320, 0, 0.45, 0.3),
    tone('triangle', 880, 880, 0, 0.6, 0.18),
    tone('triangle', 1320, 1320, 0, 0.6, 0.18),
  ], { reverb: 0.35, gain: 0.9 }),

  horn: sound([
    arp('sawtooth', [67, 72], 0, 0.14, 0.2, 0.36),
    arp('square', [67, 72], 0, 0.14, 0.12, 0.1),
  ], { reverb: 0.12, gain: 0.85 }),

  finish: sound([
    arp('sine', [84, 88], 0, 0.18, 0.42, 0.4),
    arp('triangle', [84, 88], 0, 0.18, 0.28, 0.12),
  ], { reverb: 0.4, gain: 0.9 }),

  win: sound([
    arp('sawtooth', [60, 64, 67, 72, 76], 0, 0.12, 0.2, 0.26),
    chord('sawtooth', [72, 76, 79], 0.68, 1.5, 0.42),
    chord('triangle', [72, 76, 79], 0.68, 1.5, 0.16),
    tone('sine', 130.81, 130.81, 0.68, 1.5, 0.18),
  ], { reverb: 0.5, gain: 0.95 }),

  cheer: sound([
    noiseBurst('bandpass', 1200, 2200, 0, 1.5, 0.2, 1.6),
  ], { reverb: 0.5, gain: 0.45 }),

  tick: sound([
    tone('square', 1100, 1100, 0, 0.035, 0.18),
    noiseBurst('bandpass', 2200, 1800, 0, 0.03, 0.16, 2.2),
  ], { reverb: 0.03, gain: 0.65 }),

  click: sound([
    tone('triangle', 520, 420, 0, 0.05, 0.2),
    noiseBurst('bandpass', 1800, 900, 0, 0.025, 0.14, 1.5),
  ], { reverb: 0.02, gain: 0.6 }),
};
