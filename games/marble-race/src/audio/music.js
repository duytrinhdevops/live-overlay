const STEPS_PER_BAR = 16;
const BARS = 8;
const TOTAL_STEPS = BARS * STEPS_PER_BAR;

// Mỗi hợp âm giữ 2 ô nhịp: C - G - Am - F.
const CHORDS = [
  { root: 36, pad: [60, 64, 67], arp: [60, 64, 67, 72] },
  { root: 43, pad: [59, 62, 67], arp: [59, 62, 67, 71] },
  { root: 45, pad: [57, 60, 64], arp: [57, 60, 64, 69] },
  { root: 41, pad: [57, 60, 65], arp: [57, 60, 65, 69] },
];

const bassNotes = [];
const padNotes = [];
const pluckNotes = [];
const leadNotes = [];

// Mẫu giai điệu lead 2 ô nhịp, lặp lại trong toàn bộ 8 ô nhịp.
const LEAD_PATTERN = [
  72, 76, 79, 81, 79, 76, 74, 72,
  76, 79, 84, 81, 79, 76, 79, 74,
];

for (let bar = 0; bar < BARS; bar += 1) {
  const chord = CHORDS[Math.floor(bar / 2) % CHORDS.length];
  const barStart = bar * STEPS_PER_BAR;

  // Bass bám nốt gốc hợp âm, mỗi nốt kéo dài 2 step trên các step chẵn.
  for (let step = 0; step < STEPS_PER_BAR; step += 2) {
    bassNotes.push({ step: barStart + step, midi: chord.root, len: 2, vel: 0.85 });
  }

  // Pad giữ đủ hợp âm suốt ô nhịp.
  for (const midi of chord.pad) {
    padNotes.push({ step: barStart, midi, len: STEPS_PER_BAR, vel: 0.6 });
  }

  // Pluck chạy arpeggio 16 nốt mỗi ô nhịp.
  for (let step = 0; step < STEPS_PER_BAR; step += 1) {
    const midi = chord.arp[step % chord.arp.length];
    pluckNotes.push({
      step: barStart + step,
      midi,
      len: 1,
      vel: step % 4 === 0 ? 0.9 : 0.65,
    });
  }
}

// Lead lặp giai điệu 2 ô nhịp (32 step) trong toàn bộ 8 ô nhịp.
for (let start = 0; start < TOTAL_STEPS; start += 32) {
  for (let index = 0; index < LEAD_PATTERN.length; index += 1) {
    const step = index * 2;
    leadNotes.push({
      step: start + step,
      midi: LEAD_PATTERN[index],
      len: 2,
      vel: step % 4 === 0 ? 0.85 : 0.72,
    });
  }
}

const hatSteps = [];
for (let step = 1; step < STEPS_PER_BAR; step += 2) {
  hatSteps.push(step);
}

export const RACE_MUSIC = {
  bpm: 128,
  stepsPerBar: STEPS_PER_BAR,
  bars: BARS,
  swing: 0,
  layers: [
    { id: 'bass', wave: 'square', gain: 0.1, minIntensity: 0, notes: bassNotes },
    {
      id: 'pad',
      wave: 'triangle',
      gain: 0.05,
      minIntensity: 0,
      filter: { type: 'lowpass', f0: 1800 },
      notes: padNotes,
    },
    { id: 'pluck', wave: 'triangle', gain: 0.08, minIntensity: 0.3, notes: pluckNotes },
    {
      id: 'lead',
      wave: 'sawtooth',
      gain: 0.06,
      minIntensity: 0.6,
      filter: { type: 'lowpass', f0: 3500 },
      notes: leadNotes,
    },
  ],
  drums: {
    kick: [0, 4, 8, 12],
    snare: [4, 12],
    hat: hatSteps,
    minIntensity: { kick: 0.2, snare: 0.4, hat: 0.5 },
  },
};
