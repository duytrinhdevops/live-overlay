import {
  createBuffer,
  addTone,
  addNoise,
  addPartials,
  lowpass,
  reverb,
  fadeEdges,
  normalize,
  mixInto,
  makeLoopable,
  mtof,
} from './dsp.js';

function addChord(buf, sr, notes, start, dur, vibrato = null, amp = 0.5) {
  for (const midi of notes) {
    addTone(buf, sr, {
      start,
      dur,
      freq: mtof(midi),
      wave: 'saw',
      amp,
      attack: 0.02,
      release: 0.15,
      detune: [-6, 6],
      vibrato,
    });
  }
}

function softenEdges(buf, sr, peak, quiet = 0.009) {
  const edge = Math.max(1, Math.floor(sr * 0.008));
  const length = buf.length;
  if (length < edge * 2 + 2) return;
  const ramp = Math.max(1, Math.min(Math.floor(sr * 0.012), Math.floor((length - edge * 2) / 2)));
  const lowGain = quiet / peak;

  for (let i = 0; i < edge; i += 1) buf[i] *= lowGain * (i / (edge - 1));
  for (let i = edge; i < edge + ramp; i += 1) {
    buf[i] *= lowGain + (1 - lowGain) * ((i - edge) / ramp);
  }

  const last = length - edge;
  for (let i = 0; i < ramp; i += 1) {
    buf[last - ramp + i] *= 1 - (1 - lowGain) * ((i + 1) / ramp);
  }
  for (let i = last; i < length; i += 1) {
    buf[i] *= lowGain * ((length - 1 - i) / (edge - 1));
  }
  normalize(buf, peak);
}

export function sfxWin(sr) {
  const buf = createBuffer(1.8, sr);
  const chords = [
    { start: 0.0, dur: 0.25, notes: [72, 76, 79] },
    { start: 0.3, dur: 0.25, notes: [77, 81, 84] },
    { start: 0.6, dur: 0.25, notes: [79, 83, 86] },
    { start: 0.9, dur: 0.7, notes: [84, 88, 91], vibrato: { rate: 5.5, depth: 12 } },
  ];

  for (const chord of chords) {
    addChord(buf, sr, chord.notes, chord.start, chord.dur, chord.vibrato);
  }

  for (const start of [0.0, 0.3, 0.6, 0.9]) {
    addTone(buf, sr, {
      start,
      dur: 0.15,
      freq: 120,
      freqEnd: 50,
      wave: 'sine',
      amp: 0.6,
      attack: 0.004,
      release: 0.05,
    });
  }

  lowpass(buf, sr, 2400);
  const out = reverb(buf, sr, { mix: 0.3, decay: 0.35, tail: 0.5 });
  fadeEdges(out, sr, 8);
  normalize(out, 0.9);
  softenEdges(out, sr, 0.9);
  return out;
}

export function sfxKing(sr) {
  const buf = createBuffer(1.2, sr);
  const intro = [67, 72, 76];

  for (let i = 0; i < intro.length; i += 1) {
    addChord(buf, sr, [intro[i]], i * 0.12, 0.12);
  }

  addChord(buf, sr, [72, 76, 79], 0.4, 0.6, { rate: 5.5, depth: 12 });
  lowpass(buf, sr, 2400);
  addPartials(buf, sr, {
    start: 0.4,
    dur: 0.7,
    freq: mtof(96),
    partials: [
      [1, 0.5, 0.4],
      [2.76, 0.25, 0.25],
    ],
    amp: 0.4,
  });

  const out = reverb(buf, sr, { mix: 0.3, decay: 0.35, tail: 0.4 });
  fadeEdges(out, sr, 8);
  normalize(out, 0.9);
  softenEdges(out, sr, 0.9);
  return out;
}

export function sfxTick(sr) {
  const buf = createBuffer(0.09, sr);
  addPartials(buf, sr, {
    start: 0,
    dur: 0.09,
    freq: 1500,
    partials: [
      [1, 0.8, 0.03],
      [2.1, 0.3, 0.02],
    ],
    amp: 0.7,
  });
  fadeEdges(buf, sr, 8);
  normalize(buf, 0.6);
  softenEdges(buf, sr, 0.6);
  return buf;
}

export function musicLoop(sr) {
  const loopSeconds = 16.0;
  const baseSamples = Math.floor(loopSeconds * sr);
  const loopFadeSamples = Math.floor(40 * sr / 1000);
  const buf = createBuffer((baseSamples + loopFadeSamples + 0.25) / sr, sr);
  const padBuf = createBuffer(loopSeconds, sr);

  const progression = [
    { bass: 45, pad: [57, 60, 64], melody: [69, 72, 76, 72] },
    { bass: 41, pad: [53, 57, 60], melody: [65, 69, 72, 69] },
    { bass: 48, pad: [60, 64, 67], melody: [72, 76, 79, 76] },
    { bass: 43, pad: [55, 59, 62], melody: [67, 71, 74, 71] },
  ];

  for (let bar = 0; bar < 8; bar += 1) {
    const start = bar * 2.0;
    const chord = progression[bar % progression.length];

    for (let beat = 0; beat < 4; beat += 1) {
      const bassStart = start + beat * 0.5;
      const bassFreq = mtof(chord.bass);
      addTone(buf, sr, {
        start: bassStart,
        dur: 0.5,
        freq: bassFreq,
        wave: 'sine',
        amp: 0.35,
        attack: 0.008,
        release: 0.18,
      });
      addTone(buf, sr, {
        start: bassStart,
        dur: 0.5,
        freq: bassFreq,
        wave: 'tri',
        amp: 0.18,
        attack: 0.008,
        release: 0.18,
      });
    }

    for (const midi of chord.pad) {
      addTone(padBuf, sr, {
        start,
        dur: 2.0,
        freq: mtof(midi),
        wave: 'saw',
        amp: 0.12,
        attack: 0.3,
        release: 0.5,
      });
    }

    for (let half = 0; half < 8; half += 1) {
      addNoise(buf, sr, {
        start: start + half * 0.25,
        dur: 0.03,
        amp: 0.12,
        attack: 0.001,
        release: 0.015,
        filter: { type: 'highpass', freq: 7000 },
        seed: 100 + bar * 8 + half,
      });
    }

    for (const beat of [0, 2]) {
      addTone(buf, sr, {
        start: start + beat * 0.5,
        dur: 0.12,
        freq: 110,
        freqEnd: 45,
        wave: 'sine',
        amp: 0.5,
        attack: 0.003,
        release: 0.05,
      });
    }

    for (let i = 0; i < chord.melody.length; i += 1) {
      addTone(buf, sr, {
        start: start + i * 0.5,
        dur: 0.4,
        freq: mtof(chord.melody[i]),
        wave: 'tri',
        amp: 0.18,
        attack: 0.01,
        release: 0.08,
      });
    }
  }

  lowpass(padBuf, sr, 900);
  mixInto(buf, padBuf, 0, 1);
  normalize(buf, 0.6);
  const out = makeLoopable(buf, sr, 40);
  softenEdges(out, sr, 0.6);
  return out;
}
