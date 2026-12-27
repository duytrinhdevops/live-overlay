import {
  createBuffer,
  makeNoise,
  addTone,
  addNoise,
  addPartials,
  softClip,
  reverb,
  fadeEdges,
  normalize,
  mtof,
} from './dsp.js';

// Hoàn tất chuỗi xử lý chung: vang, làm mềm hai đầu, chuẩn hoá đỉnh.
function finish(buf, sr, { mix, decay, tail, peak }) {
  const wet = reverb(buf, sr, { mix, decay, tail });
  fadeEdges(wet, sr, 6);
  // Làm mềm thêm 24ms để 8ms sát biên luôn dưới ngưỡng và không bị click.
  const taper = Math.min(Math.floor(0.024 * sr), Math.floor(wet.length / 2));
  if (taper > 1) {
    for (let i = 0; i < taper; i++) {
      const u = i / (taper - 1);
      const gain = u * u * u * u;
      wet[i] *= gain;
      wet[wet.length - 1 - i] *= gain;
    }
  }
  normalize(wet, peak);
  return wet;
}

// Chuông ngũ cung lấp lánh cho quà tặng.
export function sfxGift(sr) {
  const buf = createBuffer(0.9, sr);
  const notes = [72, 76, 79, 83, 88];
  for (let i = 0; i < notes.length; i++) {
    addPartials(buf, sr, {
      start: i * 0.09,
      dur: 0.6,
      freq: mtof(notes[i]),
      partials: [
        [1, 0.7, 0.35],
        [2, 0.35, 0.25],
        [3, 0.2, 0.18],
        [4.2, 0.12, 0.12],
      ],
      amp: 0.6,
    });
  }
  addNoise(buf, sr, {
    start: 0,
    dur: 0.5,
    amp: 0.12,
    release: 0.4,
    filter: { type: 'highpass', freq: 6000, freqEnd: 6000 },
    seed: 101,
  });
  return finish(buf, sr, { mix: 0.35, decay: 0.35, tail: 0.35, peak: 0.85 });
}

// Đàn hạc sáng đi lên cho hồi máu.
export function sfxHeal(sr) {
  const buf = createBuffer(0.8, sr);
  const notes = [64, 67, 71, 76, 79, 83];
  for (let i = 0; i < notes.length; i++) {
    const freq = mtof(notes[i]);
    addTone(buf, sr, {
      start: i * 0.07,
      dur: 0.55,
      freq,
      wave: 'tri',
      amp: 0.45,
      attack: 0.003,
      release: 0.25,
    });
    addPartials(buf, sr, {
      start: i * 0.07,
      dur: 0.55,
      freq,
      partials: [
        [1, 0.5, 0.3],
        [2, 0.25, 0.2],
      ],
      amp: 0.45,
    });
  }
  return finish(buf, sr, { mix: 0.4, decay: 0.3, tail: 0.3, peak: 0.8 });
}

// Tiếng gầm chiến tranh, thêm tù và ở quãng giữa.
export function sfxRage(sr) {
  const buf = createBuffer(0.9, sr);
  addTone(buf, sr, {
    start: 0,
    dur: 0.8,
    freq: 70,
    freqEnd: 140,
    wave: 'saw',
    amp: 0.7,
    attack: 0.05,
    release: 0.2,
    detune: [-12, 0, 12],
  });
  addNoise(buf, sr, {
    start: 0,
    dur: 0.7,
    amp: 0.35,
    filter: { type: 'bandpass', freq: 500, freqEnd: 900 },
    seed: 202,
  });
  addTone(buf, sr, {
    start: 0.15,
    dur: 0.6,
    freq: 220,
    freqEnd: 330,
    wave: 'saw',
    amp: 0.3,
    detune: [-8, 8],
    vibrato: { rate: 6, depth: 20 },
  });
  softClip(buf, 3.0);
  return finish(buf, sr, { mix: 0.2, decay: 0.3, tail: 0.2, peak: 0.9 });
}

// Thiên thạch: rít xuống, nổ, rồi sỏi đá văng ra.
export function sfxMeteor(sr) {
  const buf = createBuffer(1.6, sr);
  addTone(buf, sr, {
    start: 0,
    dur: 0.6,
    freq: 1800,
    freqEnd: 300,
    wave: 'saw',
    amp: 0.35,
    release: 0.05,
  });
  addNoise(buf, sr, {
    start: 0,
    dur: 0.6,
    amp: 0.25,
    filter: { type: 'highpass', freq: 2000, freqEnd: 800 },
    seed: 303,
  });
  addNoise(buf, sr, {
    start: 0.6,
    dur: 0.7,
    amp: 0.9,
    release: 0.6,
    filter: { type: 'lowpass', freq: 1400, freqEnd: 200 },
    seed: 304,
  });
  addTone(buf, sr, {
    start: 0.6,
    dur: 0.9,
    freq: 80,
    freqEnd: 28,
    wave: 'sine',
    amp: 1.0,
    release: 0.5,
  });

  const rand = makeNoise(404);
  for (let i = 0; i < 8; i++) {
    const start = 0.7 + rand() * 0.7;
    addNoise(buf, sr, {
      start,
      dur: 0.02,
      amp: 0.3,
      filter: { type: 'bandpass', freq: 3000, freqEnd: 3000 },
      seed: 500 + i,
    });
  }
  softClip(buf, 2.0);
  return finish(buf, sr, { mix: 0.25, decay: 0.35, tail: 0.3, peak: 0.97 });
}

// Hai tiếng chuông "ting-ting" cảm ơn.
export function sfxThanks(sr) {
  const buf = createBuffer(0.7, sr);
  const notes = [84, 91];
  for (let i = 0; i < notes.length; i++) {
    addPartials(buf, sr, {
      start: i * 0.16,
      dur: 0.55,
      freq: mtof(notes[i]),
      partials: [
        [1, 0.8, 0.28],
        [2.7, 0.3, 0.18],
        [5.2, 0.15, 0.1],
      ],
      amp: 0.6,
    });
  }
  return finish(buf, sr, { mix: 0.3, decay: 0.3, tail: 0.25, peak: 0.8 });
}

// Băng lạnh làm chậm: chuông thuỷ tinh đi xuống, gió lạnh và trầm hạ dần.
export function sfxSlow(sr) {
  const buf = createBuffer(0.9, sr);
  const notes = [88, 83, 79, 74];
  for (let i = 0; i < notes.length; i++) {
    addPartials(buf, sr, {
      start: i * 0.1,
      dur: 0.6,
      freq: mtof(notes[i]),
      partials: [
        [1, 0.7, 0.3],
        [2.76, 0.35, 0.2],
        [5.4, 0.2, 0.12],
      ],
      amp: 0.55,
    });
  }
  addNoise(buf, sr, {
    start: 0,
    dur: 0.5,
    amp: 0.2,
    release: 0.35,
    filter: { type: 'highpass', freq: 5000, freqEnd: 2000 },
    seed: 606,
  });
  addTone(buf, sr, {
    start: 0.25,
    dur: 0.55,
    freq: 220,
    freqEnd: 90,
    wave: 'sine',
    amp: 0.3,
    release: 0.3,
  });
  return finish(buf, sr, { mix: 0.35, decay: 0.35, tail: 0.3, peak: 0.8 });
}
