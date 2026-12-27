import {
  addNoise,
  addPartials,
  addTone,
  createBuffer,
  fadeEdges,
  lowpass,
  normalize,
  reverb,
  softClip,
} from "./dsp.js";

// fadeEdges mặc định 6ms; giữ 8ms im lặng ở hai đầu để không click.
function quietEdges(buf, sr) {
  const guard = Math.max(1, Math.ceil(0.008 * sr));
  const fade = Math.max(1, Math.ceil(0.006 * sr));
  for (let i = 0; i < guard; i += 1) {
    buf[i] = 0;
    buf[buf.length - 1 - i] = 0;
  }
  for (let i = 0; i < fade; i += 1) {
    const gain = fade === 1 ? 1 : i / (fade - 1);
    buf[guard + i] *= gain;
    buf[buf.length - 1 - guard - i] *= gain;
  }
}

export function sfxSpawn(sr) {
  const buf = createBuffer(0.22, sr);
  addTone(buf, sr, {
    start: 0,
    dur: 0.12,
    freq: 380,
    freqEnd: 920,
    wave: "sine",
    amp: 0.5,
    release: 0.08,
  });
  addTone(buf, sr, {
    start: 0.02,
    dur: 0.12,
    freq: 760,
    freqEnd: 1380,
    wave: "tri",
    amp: 0.25,
  });
  addPartials(buf, sr, {
    start: 0.06,
    dur: 0.12,
    freq: 1760,
    partials: [
      [1, 0.5, 0.08],
      [2.76, 0.25, 0.05],
    ],
    amp: 0.4,
  });
  fadeEdges(buf, sr);
  quietEdges(buf, sr);
  normalize(buf, 0.7);
  return buf;
}

export function sfxHit(sr) {
  const buf = createBuffer(0.14, sr);
  addNoise(buf, sr, {
    start: 0,
    dur: 0.03,
    amp: 0.9,
    filter: { type: "bandpass", freq: 2400 },
    seed: 17,
  });
  addPartials(buf, sr, {
    start: 0,
    dur: 0.14,
    freq: 900,
    partials: [
      [1, 0.6, 0.05],
      [2.4, 0.4, 0.035],
      [4.1, 0.25, 0.02],
    ],
    amp: 0.6,
  });
  addTone(buf, sr, {
    start: 0,
    dur: 0.06,
    freq: 180,
    freqEnd: 90,
    wave: "square",
    amp: 0.35,
  });
  addNoise(buf, sr, {
    start: 0,
    dur: 0.04,
    amp: 0.6,
    attack: 0.0005,
    release: 0.01,
    filter: { type: "highpass", freq: 3000 },
    seed: 97,
  });
  fadeEdges(buf, sr);
  quietEdges(buf, sr);
  normalize(buf, 0.8);
  return buf;
}

export function sfxClash(sr) {
  let buf = createBuffer(0.35, sr);
  addPartials(buf, sr, {
    start: 0,
    dur: 0.35,
    freq: 1250,
    partials: [
      [1, 0.7, 0.22],
      [2.32, 0.5, 0.17],
      [3.7, 0.35, 0.12],
      [5.43, 0.25, 0.09],
      [7.1, 0.15, 0.06],
    ],
    amp: 0.7,
  });
  addNoise(buf, sr, {
    start: 0,
    dur: 0.04,
    amp: 0.6,
    filter: { type: "highpass", freq: 3000 },
    seed: 29,
  });
  buf = reverb(buf, sr, { mix: 0.2, tail: 0.12 });
  fadeEdges(buf, sr);
  quietEdges(buf, sr);
  normalize(buf, 0.85);
  return buf;
}

export function sfxDeath(sr) {
  let buf = createBuffer(0.4, sr);
  addTone(buf, sr, {
    start: 0,
    dur: 0.3,
    freq: 520,
    freqEnd: 140,
    wave: "saw",
    amp: 0.5,
    release: 0.12,
  });
  lowpass(buf, sr, 1600);
  addNoise(buf, sr, {
    start: 0,
    dur: 0.25,
    amp: 0.45,
    release: 0.2,
    filter: { type: "lowpass", freq: 900 },
    seed: 43,
  });
  buf = reverb(buf, sr, { mix: 0.15, tail: 0.1 });
  fadeEdges(buf, sr);
  quietEdges(buf, sr);
  normalize(buf, 0.75);
  return buf;
}

export function sfxGiant(sr) {
  let buf = createBuffer(0.7, sr);
  addTone(buf, sr, {
    start: 0,
    dur: 0.5,
    freq: 95,
    freqEnd: 38,
    wave: "sine",
    amp: 0.9,
    release: 0.3,
  });
  addNoise(buf, sr, {
    start: 0,
    dur: 0.35,
    amp: 0.7,
    release: 0.3,
    filter: { type: "lowpass", freq: 300 },
    seed: 61,
  });
  addNoise(buf, sr, {
    start: 0,
    dur: 0.04,
    amp: 0.4,
    filter: { type: "bandpass", freq: 1200 },
    seed: 83,
  });
  softClip(buf, 1.8);
  buf = reverb(buf, sr, { mix: 0.2, tail: 0.15 });
  fadeEdges(buf, sr);
  quietEdges(buf, sr);
  normalize(buf, 0.95);
  return buf;
}
