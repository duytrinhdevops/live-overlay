import assert from 'node:assert/strict';
import {
  createBuffer,
  makeNoise,
  mtof,
  addTone,
  addNoise,
  addPartials,
  lowpass,
  highpass,
  softClip,
  reverb,
  fadeEdges,
  normalize,
  mixInto,
  makeLoopable,
} from '../src/assets/sfx/dsp.js';

const SR = 44100;

function countZeroCrossings(buf, from = 0, to = buf.length) {
  let crossings = 0;
  let previous = 0;
  for (let i = from; i < to; i++) {
    const value = buf[i];
    if (value === 0) continue;
    if (previous !== 0 && Math.sign(value) !== Math.sign(previous)) crossings++;
    previous = value;
  }
  return crossings;
}

function rms(buf, from = 0, to = buf.length) {
  let sum = 0;
  for (let i = from; i < to; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / Math.max(1, to - from));
}

try {
// makeNoise xác định và nằm trong [-1, 1)
{
  const a = makeNoise(12345);
  const b = makeNoise(12345);
  const c = makeNoise(54321);
  let differed = false;
  for (let i = 0; i < 2000; i++) {
    const va = a();
    const vb = b();
    const vc = c();
    assert.equal(va, vb);
    assert.ok(va >= -1 && va < 1);
    assert.ok(vc >= -1 && vc < 1);
    if (va !== vc) differed = true;
  }
  assert.ok(differed);
}

// createBuffer và mtof
{
  const buf = createBuffer(0.25, 8000);
  assert.equal(buf.length, 2000);
  assert.ok(buf.every((value) => value === 0));
  assert.ok(Math.abs(mtof(69) - 440) < 1e-9);
  assert.ok(Math.abs(mtof(81) - 880) < 1e-6);
}

// addTone sin 440Hz 0.2s: đỉnh ≈ amp và số lần đổi dấu ≈ 2*440*0.2
{
  const amp = 0.7;
  const buf = createBuffer(0.2, SR);
  addTone(buf, SR, {
    start: 0,
    dur: 0.2,
    freq: 440,
    wave: 'sine',
    amp,
    attack: 0.002,
    release: 0.002,
  });
  let peak = 0;
  for (const value of buf) peak = Math.max(peak, Math.abs(value));
  assert.ok(Math.abs(peak - amp) <= amp * 0.15, `peak ${peak} khác ${amp}`);

  const crossings = countZeroCrossings(buf);
  const expected = 2 * 440 * 0.2;
  assert.ok(
    Math.abs(crossings - expected) <= expected * 0.1,
    `${crossings} so với ${expected}`,
  );
}

// addTone quét tần số: nửa sau nhiều zero-crossing hơn nửa đầu
{
  const buf = createBuffer(0.4, SR);
  addTone(buf, SR, {
    start: 0,
    dur: 0.4,
    freq: 220,
    freqEnd: 880,
    wave: 'sine',
    amp: 0.5,
    attack: 0.001,
    release: 0.001,
  });
  const half = buf.length / 2;
  const first = countZeroCrossings(buf, 0, half);
  const second = countZeroCrossings(buf, half, buf.length);
  assert.ok(second > first, `nửa sau ${second} phải lớn hơn nửa đầu ${first}`);
}

// addTone với detune, vibrato và các dạng sóng
{
  const waves = ['saw', 'square', 'tri'];
  for (const wave of waves) {
    const buf = createBuffer(0.05, SR);
    addTone(buf, SR, {
      start: 0,
      dur: 0.05,
      freq: 220,
      wave,
      amp: 0.4,
      detune: [0, 7],
      vibrato: { rate: 5, depth: 20 },
      attack: 0.002,
      release: 0.005,
    });
    assert.ok(buf.some((value) => Math.abs(value) > 0.01));
    assert.ok(buf.every((value) => Math.abs(value) <= 1));
  }
}

// addNoise: lowpass 300Hz có zero-crossing thấp hơn highpass 4000Hz ít nhất 3 lần
{
  const low = createBuffer(0.5, SR);
  const high = createBuffer(0.5, SR);
  addNoise(low, SR, {
    start: 0,
    dur: 0.5,
    amp: 0.5,
    attack: 0.01,
    release: 0.01,
    filter: { type: 'lowpass', freq: 300 },
    seed: 77,
  });
  addNoise(high, SR, {
    start: 0,
    dur: 0.5,
    amp: 0.5,
    attack: 0.01,
    release: 0.01,
    filter: { type: 'highpass', freq: 4000 },
    seed: 77,
  });
  const lowCrossings = countZeroCrossings(low);
  const highCrossings = countZeroCrossings(high);
  assert.ok(lowCrossings > 0 && highCrossings > 0);
  assert.ok(
    highCrossings >= lowCrossings * 3,
    `high ${highCrossings} so với low ${lowCrossings}`,
  );

  const band = createBuffer(0.2, SR);
  addNoise(band, SR, {
    dur: 0.2,
    filter: { type: 'bandpass', freq: 800, freqEnd: 1400 },
    seed: 9,
  });
  assert.ok(band.some((value) => Math.abs(value) > 0.001));
}

// addPartials tắt dần theo thời gian
{
  const buf = createBuffer(0.5, SR);
  addPartials(buf, SR, {
    start: 0,
    dur: 0.5,
    freq: 330,
    partials: [
      [1, 1, 0.08],
      [2.01, 0.5, 0.05],
      [3.1, 0.25, 0.03],
    ],
    amp: 0.4,
  });
  const firstSample = Math.abs(buf[0]);
  const lastSample = Math.abs(buf[buf.length - 1]);
  assert.ok(lastSample < firstSample * 0.1, `${lastSample} phải nhỏ hơn ${firstSample}`);
  assert.ok(rms(buf, 0, Math.floor(buf.length * 0.1)) > rms(buf, Math.floor(buf.length * 0.9)));
}

// lowpass/highpass một cực tại chỗ
{
  const lowSource = createBuffer(0.2, SR);
  const highSource = createBuffer(0.2, SR);
  for (let i = 0; i < lowSource.length; i++) {
    const t = i / SR;
    lowSource[i] = Math.sin(2 * Math.PI * 5000 * t);
    highSource[i] = Math.sin(2 * Math.PI * 80 * t);
  }
  const lowBefore = rms(lowSource, 2000);
  const highBefore = rms(highSource, 2000);
  lowpass(lowSource, SR, 400);
  highpass(highSource, SR, 1000);
  assert.ok(rms(lowSource, 2000) < lowBefore * 0.35);
  assert.ok(rms(highSource, 2000) < highBefore * 0.35);
}

// reverb dài đúng tail*sr và còn năng lượng trong đuôi
{
  const src = createBuffer(0.05, SR);
  src[0] = 1;
  const tail = 0.4;
  const out = reverb(src, SR, { mix: 0.4, decay: 0.35, tail });
  assert.equal(out.length, src.length + Math.floor(tail * SR));
  let tailEnergy = 0;
  for (let i = src.length; i < out.length; i++) tailEnergy += out[i] * out[i];
  assert.ok(tailEnergy > 1e-6);
  assert.ok(out.every((value) => value >= -1 && value <= 1));
}

// fadeEdges đưa mẫu đầu/cuối về 0
{
  const buf = createBuffer(0.05, SR);
  buf.fill(0.5);
  fadeEdges(buf, SR, 6);
  assert.equal(buf[0], 0);
  assert.equal(buf[buf.length - 1], 0);
  assert.ok(Math.abs(buf[Math.floor(buf.length / 2)] - 0.5) < 1e-6);
}

// normalize đưa đỉnh về đúng peak
{
  const buf = new Float32Array([-0.8, 0.2, 0.4, -0.1]);
  normalize(buf, 0.9);
  let peak = 0;
  for (const value of buf) peak = Math.max(peak, Math.abs(value));
  assert.ok(Math.abs(peak - 0.9) <= 0.9 * 0.01);
  assert.ok(buf[0] < 0 && buf[1] > 0);
}

// mixInto cộng đúng vị trí và gain
{
  const dst = new Float32Array([1, 2, 3, 4]);
  const src = new Float32Array([10, 20]);
  mixInto(dst, src, 1, 0.5);
  assert.ok(Math.abs(dst[0] - 1) < 1e-6);
  assert.ok(Math.abs(dst[1] - 7) < 1e-6);
  assert.ok(Math.abs(dst[2] - 13) < 1e-6);
  assert.ok(Math.abs(dst[3] - 4) < 1e-6);
  mixInto(dst, src, -1, 1);
  assert.ok(Math.abs(dst[0] - 21) < 1e-6);
}

// makeLoopable nối vòng trơn với sóng sin
{
  const buf = createBuffer(0.2, SR);
  for (let i = 0; i < buf.length; i++) {
    buf[i] = Math.sin(2 * Math.PI * 220 * i / SR) * 0.8;
  }
  const loop = makeLoopable(buf, SR, 40);
  assert.equal(loop.length, buf.length - Math.floor(40 * SR / 1000));
  assert.notEqual(loop, buf);
  assert.ok(Math.abs(loop[0] - loop[loop.length - 1]) < 0.05);
}

// softClip không vượt quá 1
{
  const buf = new Float32Array([-10, -1, -0.2, 0, 0.2, 1, 10]);
  softClip(buf, 1.5);
  for (const value of buf) assert.ok(value >= -1 && value <= 1);
}

  console.log('dsp.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
