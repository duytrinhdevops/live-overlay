import {
  arp,
  chord,
  noiseBurst,
  sound,
  tone,
} from '../../../_shared/audio/kit.js';

export const TD_SOUNDS = {
  shot_cung: sound([
    tone('triangle', 900, 300, 0, 0.09, 0.34),
    noiseBurst('highpass', 3200, 1200, 0.005, 0.1, 0.22, 1.2),
  ], { reverb: 0.08, gain: 0.72 }),

  shot_phao: sound([
    tone('sine', 140, 40, 0, 0.28, 0.56),
    noiseBurst('lowpass', 600, 90, 0, 0.24, 0.3, 0.9),
  ], { reverb: 0.12, gain: 0.78 }),

  shot_bang: sound([
    arp('sine', [96, 103, 110], 0, 0.028, 0.085, 0.22),
    noiseBurst('highpass', 6200, 3600, 0.005, 0.12, 0.15, 1.2),
  ], { reverb: 0.28, gain: 0.68 }),

  hit: sound([
    tone('sine', 360, 170, 0, 0.075, 0.34),
    noiseBurst('bandpass', 1400, 620, 0, 0.065, 0.24, 1.4),
  ], { reverb: 0.06, gain: 0.7 }),

  explode: sound([
    noiseBurst('lowpass', 800, 80, 0, 0.7, 0.55, 0.8),
    tone('sine', 90, 30, 0, 0.66, 0.52),
    noiseBurst('highpass', 2600, 700, 0, 0.16, 0.18, 1.1),
  ], { reverb: 0.36, gain: 0.82 }),

  freeze: sound([
    tone('sine', 2600, 520, 0, 0.46, 0.3),
    arp('sine', [96, 100, 107], 0.06, 0.07, 0.12, 0.15),
    noiseBurst('highpass', 4200, 2200, 0.02, 0.4, 0.12, 1.3),
  ], { reverb: 0.5, gain: 0.64 }),

  nuke: sound([
    noiseBurst('lowpass', 1100, 45, 0, 1.5, 0.6, 0.7),
    tone('sine', 70, 24, 0, 1.5, 0.58),
    tone('sawtooth', 48, 28, 0.02, 1.42, 0.24),
    noiseBurst('highpass', 2800, 800, 0, 0.22, 0.22, 1.1),
  ], { reverb: 0.55, gain: 0.88 }),

  place: sound([
    tone('triangle', 190, 85, 0, 0.12, 0.36),
    noiseBurst('bandpass', 950, 300, 0, 0.08, 0.25, 1.8),
    chord('sine', [84, 91], 0.06, 0.4, 0.22),
  ], { reverb: 0.2, gain: 0.72 }),

  upgrade: sound([
    arp('triangle', [72, 76, 79, 84], 0, 0.075, 0.18, 0.32),
    chord('sine', [84, 88, 91], 0.24, 0.28, 0.2),
  ], { reverb: 0.32, gain: 0.74 }),

  kill: sound([
    tone('sine', 430, 130, 0, 0.1, 0.38),
    noiseBurst('bandpass', 1700, 520, 0, 0.07, 0.22, 1.5),
    tone('triangle', 880, 340, 0.005, 0.055, 0.13),
  ], { reverb: 0.08, gain: 0.7 }),

  kill_boss: sound([
    tone('sawtooth', 120, 35, 0, 0.72, 0.36, { vibrato: { rate: 8, depth: 7 } }),
    noiseBurst('lowpass', 760, 65, 0.12, 0.68, 0.46, 0.8),
    tone('sine', 82, 28, 0.12, 0.64, 0.36),
    chord('sine', [72, 76, 79, 84], 0.88, 0.88, 0.36),
  ], { reverb: 0.44, gain: 0.82 }),

  wave: sound([
    arp('sawtooth', [60, 67], 0, 0.24, 0.36, 0.14),
    arp('square', [60, 67], 0, 0.24, 0.34, 0.1),
    arp('sine', [60, 67], 0, 0.24, 0.38, 0.16),
  ], { reverb: 0.26, gain: 0.7 }),

  boss_spawn: sound([
    tone('sawtooth', 70, 45, 0, 1.1, 0.42, { vibrato: { rate: 11, depth: 20 } }),
    noiseBurst('lowpass', 520, 110, 0, 1.05, 0.3, 0.9),
    tone('sine', 52, 34, 0, 1.18, 0.32),
  ], { reverb: 0.36, gain: 0.82 }),

  leak: sound([
    tone('sine', 130, 45, 0, 0.26, 0.5),
    noiseBurst('lowpass', 500, 90, 0, 0.2, 0.3, 0.9),
    tone('square', 520, 260, 0.02, 0.18, 0.16),
    noiseBurst('highpass', 2400, 1300, 0.02, 0.18, 0.18, 1.2),
  ], { reverb: 0.16, gain: 0.8 }),

  win: sound([
    arp('triangle', [72, 76, 79, 84], 0, 0.16, 0.28, 0.3),
    chord('sine', [72, 76, 79, 84], 0.58, 1.15, 0.38),
    arp('sine', [84, 88, 91, 96], 0.62, 0.12, 0.4, 0.18),
    noiseBurst('highpass', 5600, 2600, 0.68, 0.85, 0.1, 1.3),
  ], { reverb: 0.46, gain: 0.82 }),

  lose: sound([
    arp('triangle', [72, 67, 63, 60, 55], 0, 0.24, 0.42, 0.28),
    chord('sine', [48, 55, 60], 1.12, 1.05, 0.3),
    tone('sawtooth', 110, 50, 1.12, 0.95, 0.14, { vibrato: { rate: 5, depth: 4 } }),
  ], { reverb: 0.42, gain: 0.8 }),

  click: sound([
    tone('triangle', 1200, 720, 0, 0.045, 0.24),
    noiseBurst('highpass', 3600, 1800, 0, 0.028, 0.1, 1.2),
  ], { reverb: 0.03, gain: 0.62 }),
};
