const TAU = Math.PI * 2;

function clampSample(value) {
  return value > 1 ? 1 : value < -1 ? -1 : value;
}

export function createBuffer(seconds, sr) {
  return new Float32Array(Math.max(0, Math.floor(seconds * sr)));
}

export function makeNoise(seed = 1) {
  let state = Number(seed) >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 2147483648 - 1;
  };
}

export function mtof(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function waveSample(wave, phase) {
  if (wave === 'sine') return Math.sin(phase);

  let u = (phase / TAU) % 1;
  if (u < 0) u += 1;

  if (wave === 'square') return u < 0.5 ? 1 : -1;
  if (wave === 'tri') return 4 * Math.abs(u - 0.5) - 1;
  return 2 * u - 1; // saw
}

export function addTone(buf, sr, {
  start = 0,
  dur,
  freq,
  freqEnd,
  wave = 'sine',
  amp = 0.5,
  attack = 0.005,
  release = 0.05,
  detune = [0],
  vibrato = null,
} = {}) {
  if (!buf || !buf.length || !(dur > 0) || !(sr > 0)) return;
  if (freqEnd === undefined) freqEnd = freq;

  const startIndex = Math.max(0, Math.round(start * sr));
  const endIndex = Math.min(buf.length, startIndex + Math.max(0, Math.floor(dur * sr)));
  if (endIndex <= startIndex) return;

  const cents = Array.isArray(detune) && detune.length > 0 ? detune : [0];
  const phases = new Float64Array(cents.length);
  const ratios = new Float64Array(cents.length);
  for (let i = 0; i < cents.length; i++) {
    ratios[i] = Math.pow(2, cents[i] / 1200);
  }

  const level = amp / cents.length;
  const attackTime = Math.max(0, attack);
  const releaseTime = Math.max(0, release);

  for (let index = startIndex; index < endIndex; index++) {
    const t = (index - startIndex) / sr;
    const progress = Math.min(1, Math.max(0, t / dur));
    const frequency = freq + (freqEnd - freq) * progress;
    const vibratoCents = vibrato && vibrato.depth
      ? Math.sin(TAU * (vibrato.rate || 0) * t) * vibrato.depth
      : 0;
    const vibratoFactor = vibratoCents === 0 ? 1 : Math.pow(2, vibratoCents / 1200);

    let sample = 0;
    for (let i = 0; i < cents.length; i++) {
      sample += waveSample(wave, phases[i]);
      phases[i] = (phases[i] + TAU * frequency * ratios[i] * vibratoFactor / sr) % TAU;
    }

    let envelope = 1;
    if (attackTime > 0 && t < attackTime) envelope = t / attackTime;
    if (releaseTime > 0 && dur - t < releaseTime) {
      envelope *= Math.max(0, (dur - t) / releaseTime);
    }

    buf[index] += sample * level * envelope;
  }
}

export function addNoise(buf, sr, {
  start = 0,
  dur,
  amp = 0.5,
  attack = 0.002,
  release = 0.05,
  filter = null,
  seed = 1,
} = {}) {
  if (!buf || !buf.length || !(dur > 0) || !(sr > 0)) return;

  const startIndex = Math.max(0, Math.round(start * sr));
  const endIndex = Math.min(buf.length, startIndex + Math.max(0, Math.floor(dur * sr)));
  if (endIndex <= startIndex) return;

  const noise = makeNoise(seed);
  const attackTime = Math.max(0, attack);
  const releaseTime = Math.max(0, release);
  const filterType = filter ? filter.type : null;
  const filterStart = filter ? Math.max(0, Number(filter.freq) || 0) : 0;
  const filterEnd = filter && filter.freqEnd !== undefined
    ? Math.max(0, Number(filter.freqEnd) || 0)
    : filterStart;

  let lowState = 0;
  let lowState2 = 0;

  for (let index = startIndex; index < endIndex; index++) {
    const t = (index - startIndex) / sr;
    const progress = Math.min(1, Math.max(0, t / dur));
    let value = noise();

    if (filterType) {
      const cutoff = filterStart + (filterEnd - filterStart) * progress;
      if (filterType === 'bandpass') {
        const lowCutoff = cutoff * 1.4;
        const highCutoff = cutoff / 1.4;
        const lowA = 1 - Math.exp(-TAU * lowCutoff / sr);
        const highA = 1 - Math.exp(-TAU * highCutoff / sr);
        lowState += lowA * (value - lowState);
        const afterLow = lowState;
        lowState2 += highA * (afterLow - lowState2);
        value = afterLow - lowState2;
      } else {
        const a = 1 - Math.exp(-TAU * cutoff / sr);
        lowState += a * (value - lowState);
        value = filterType === 'highpass' ? value - lowState : lowState;
      }
    }

    let envelope = 1;
    if (attackTime > 0 && t < attackTime) envelope = t / attackTime;
    if (releaseTime > 0 && dur - t < releaseTime) {
      envelope *= Math.max(0, (dur - t) / releaseTime);
    }

    buf[index] += value * amp * envelope;
  }
}

export function addPartials(buf, sr, {
  start = 0,
  dur,
  freq,
  partials = [],
  amp = 0.5,
} = {}) {
  if (!buf || !buf.length || !(dur > 0) || !(sr > 0) || !partials.length) return;

  const startIndex = Math.max(0, Math.round(start * sr));
  const endIndex = Math.min(buf.length, startIndex + Math.max(0, Math.floor(dur * sr)));
  if (endIndex <= startIndex) return;

  const count = partials.length;
  const phases = new Float64Array(count);
  const steps = new Float64Array(count);
  const weights = new Float64Array(count);
  const decays = new Float64Array(count);

  for (let i = 0; i < count; i++) {
    const [ratio, weight, decay] = partials[i];
    phases[i] = Math.PI / 2; // chuông gõ vào có biên độ lớn ngay từ mẫu đầu
    steps[i] = TAU * freq * ratio / sr;
    weights[i] = weight;
    decays[i] = decay > 0 ? decay : 0.2;
  }

  for (let index = startIndex; index < endIndex; index++) {
    const t = (index - startIndex) / sr;
    let sample = 0;
    for (let i = 0; i < count; i++) {
      const envelope = Math.exp(-t / decays[i]);
      sample += Math.sin(phases[i]) * weights[i] * envelope;
      phases[i] = (phases[i] + steps[i]) % TAU;
    }
    buf[index] += sample * amp;
  }
}

export function lowpass(buf, sr, cutoff) {
  if (!buf || !buf.length || !(sr > 0)) return;
  const a = 1 - Math.exp(-TAU * Math.max(0, cutoff) / sr);
  let state = 0;
  for (let i = 0; i < buf.length; i++) {
    state += a * (buf[i] - state);
    buf[i] = state;
  }
}

export function highpass(buf, sr, cutoff) {
  if (!buf || !buf.length || !(sr > 0)) return;
  const a = 1 - Math.exp(-TAU * Math.max(0, cutoff) / sr);
  let state = 0;
  for (let i = 0; i < buf.length; i++) {
    const input = buf[i];
    state += a * (input - state);
    buf[i] = input - state;
  }
}

export function softClip(buf, drive = 1.5) {
  if (!buf) return;
  for (let i = 0; i < buf.length; i++) {
    buf[i] = Math.tanh(buf[i] * drive);
  }
}

export function reverb(buf, sr, {
  mix = 0.25,
  decay = 0.35,
  tail = 0.4,
} = {}) {
  const sourceLength = buf ? buf.length : 0;
  const tailSamples = Math.max(0, Math.floor((Number(tail) || 0) * sr));
  const out = new Float32Array(sourceLength + tailSamples);
  if (!(sr > 0) || out.length === 0) return out;

  const wetMix = Math.min(1, Math.max(0, Number(mix) || 0));
  const feedback = Math.min(0.94, Math.max(0, decay * 0.9 + 0.05));
  const combDelayMs = [29.7, 37.1, 41.1, 43.7];
  const combLengths = combDelayMs.map((ms) => Math.max(1, Math.floor(ms * sr / 1000)));
  const combBuffers = combLengths.map((length) => new Float32Array(length));
  const combPositions = new Uint32Array(combLengths.length);
  const allpassDelayMs = [5, 1.7];
  const allpassLengths = allpassDelayMs.map((ms) => Math.max(1, Math.floor(ms * sr / 1000)));
  const allpassBuffers = allpassLengths.map((length) => new Float32Array(length));
  const allpassPositions = new Uint32Array(allpassLengths.length);
  const allpassGain = 0.5;

  for (let index = 0; index < out.length; index++) {
    const input = index < sourceLength ? buf[index] : 0;
    let wet = 0;

    for (let c = 0; c < combBuffers.length; c++) {
      const comb = combBuffers[c];
      const position = combPositions[c];
      const delayed = comb[position];
      comb[position] = input + delayed * feedback;
      combPositions[c] = position + 1 === comb.length ? 0 : position + 1;
      wet += delayed;
    }
    wet *= 0.25;

    let allpassSignal = wet;
    for (let a = 0; a < allpassBuffers.length; a++) {
      const allpass = allpassBuffers[a];
      const position = allpassPositions[a];
      const delayed = allpass[position];
      const output = -allpassGain * allpassSignal + delayed;
      allpass[position] = allpassSignal + allpassGain * output;
      allpassPositions[a] = position + 1 === allpass.length ? 0 : position + 1;
      allpassSignal = output;
    }

    out[index] = clampSample(input * (1 - wetMix) + allpassSignal * wetMix);
  }

  return out;
}

export function fadeEdges(buf, sr, ms = 6) {
  if (!buf || !buf.length || !(sr > 0) || !(ms > 0)) return;
  if (buf.length === 1) {
    buf[0] = 0;
    return;
  }
  const fadeSamples = Math.min(
    Math.floor(ms * sr / 1000),
    Math.floor(buf.length / 2),
  );
  if (fadeSamples <= 0) return;

  for (let i = 0; i < fadeSamples; i++) {
    const gain = fadeSamples === 1 ? 0 : i / (fadeSamples - 1);
    buf[i] *= gain;
    buf[buf.length - 1 - i] *= gain;
  }
  buf[0] = 0;
  buf[buf.length - 1] = 0;
}

export function normalize(buf, peak = 0.92) {
  if (!buf || !buf.length) return;
  let maxAbs = 0;
  for (let i = 0; i < buf.length; i++) {
    const value = Math.abs(buf[i]);
    if (value > maxAbs) maxAbs = value;
  }
  if (maxAbs <= 0) return;
  const scale = peak / maxAbs;
  for (let i = 0; i < buf.length; i++) {
    buf[i] *= scale;
  }
}

export function mixInto(dst, src, offsetSamples = 0, gain = 1) {
  if (!dst || !src) return;
  const offset = Math.trunc(offsetSamples);
  for (let i = 0; i < src.length; i++) {
    const target = offset + i;
    if (target >= 0 && target < dst.length) {
      dst[target] += src[i] * gain;
    }
  }
}

export function makeLoopable(buf, sr, ms = 40) {
  if (!buf || !buf.length) return buf ? buf.slice() : new Float32Array(0);
  const length = buf.length;
  const fadeSamples = Math.min(
    Math.max(0, Math.floor(ms * sr / 1000)),
    Math.floor(length / 2),
  );
  if (fadeSamples <= 0) return buf.slice();

  const outLength = length - fadeSamples;
  const out = new Float32Array(outLength);
  for (let i = 0; i < fadeSamples; i++) {
    const weight = fadeSamples === 1 ? 1 : i / (fadeSamples - 1);
    out[i] = buf[i] * weight + buf[length - fadeSamples + i] * (1 - weight);
  }
  for (let i = fadeSamples; i < outLength; i++) {
    out[i] = buf[i];
  }
  return out;
}
