// Nhạc nền phiêu lưu anh hùng, giọng La thứ (Am), dựng cố định bằng vòng lặp.
const bassRoots = [33, 41, 36, 43];
const padChords = [
  [57, 60, 64],
  [53, 57, 60],
  [48, 52, 55],
  [43, 47, 50],
];
const arpChords = [
  [69, 72, 76, 72, 69, 72, 76, 72],
  [65, 69, 72, 69, 65, 69, 72, 69],
  [60, 64, 67, 64, 60, 64, 67, 64],
  [55, 59, 62, 59, 55, 59, 62, 59],
];
const leadMotif = [
  { step: 0, midi: 69, len: 4, vel: 0.9 },
  { step: 4, midi: 72, len: 2, vel: 0.8 },
  { step: 6, midi: 76, len: 6, vel: 0.95 },
  { step: 12, midi: 74, len: 4, vel: 0.85 },
  { step: 16, midi: 72, len: 6, vel: 0.9 },
  { step: 22, midi: 69, len: 2, vel: 0.75 },
  { step: 24, midi: 65, len: 8, vel: 0.85 },
  { step: 32, midi: 67, len: 4, vel: 0.9 },
  { step: 36, midi: 72, len: 4, vel: 0.9 },
  { step: 40, midi: 76, len: 4, vel: 0.95 },
  { step: 44, midi: 79, len: 4, vel: 0.9 },
  { step: 48, midi: 74, len: 6, vel: 0.85 },
  { step: 54, midi: 71, len: 6, vel: 0.8 },
  { step: 60, midi: 74, len: 4, vel: 0.85 },
];

const bassNotes = [];
const padNotes = [];
const arpNotes = [];
const leadNotes = [];

for (let bar = 0; bar < 8; bar += 1) {
  const chordIndex = Math.floor(bar / 2);
  const barStart = bar * 16;

  for (const step of [0, 6, 8, 14]) {
    bassNotes.push({
      step: barStart + step,
      midi: bassRoots[chordIndex],
      len: step === 6 || step === 14 ? 2 : 4,
      vel: step === 0 || step === 8 ? 0.9 : 0.72,
    });
  }

  for (const midi of padChords[chordIndex]) {
    padNotes.push({ step: barStart, midi, len: 16, vel: 0.7 });
  }

  const arp = arpChords[chordIndex];
  for (let index = 0; index < arp.length; index += 1) {
    arpNotes.push({
      step: barStart + index * 2,
      midi: arp[index],
      len: 2,
      vel: index % 4 === 0 ? 0.8 : 0.6,
    });
  }

  if (bar === 0 || bar === 4) {
    for (const note of leadMotif) {
      leadNotes.push({
        step: note.step + bar * 16,
        midi: note.midi,
        len: note.len,
        vel: note.vel,
      });
    }
  }
}

const kickSteps = [];
const snareSteps = [];
const hatSteps = [];
for (let step = 0; step < 16; step += 1) {
  if (step === 0 || step === 8) kickSteps.push(step);
  if (step === 4 || step === 12) snareSteps.push(step);
  if (step % 2 === 0) hatSteps.push(step);
}

export const TD_MUSIC = {
  bpm: 108,
  stepsPerBar: 16,
  bars: 8,
  swing: 0.08,
  layers: [
    {
      id: 'bass',
      wave: 'triangle',
      gain: 0.14,
      minIntensity: 0,
      notes: bassNotes,
    },
    {
      id: 'pad',
      wave: 'sawtooth',
      gain: 0.04,
      minIntensity: 0,
      filter: { type: 'lowpass', f0: 1400 },
      notes: padNotes,
    },
    {
      id: 'arp',
      wave: 'square',
      gain: 0.05,
      minIntensity: 0.3,
      filter: { type: 'lowpass', f0: 2600 },
      notes: arpNotes,
    },
    {
      id: 'lead',
      wave: 'triangle',
      gain: 0.09,
      minIntensity: 0.6,
      notes: leadNotes,
    },
  ],
  drums: {
    kick: kickSteps,
    snare: snareSteps,
    hat: hatSteps,
    minIntensity: { kick: 0.2, snare: 0.5, hat: 0.4 },
  },
};
