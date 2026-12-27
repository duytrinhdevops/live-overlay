import assert from 'node:assert/strict';
import { getNoiseBuffer } from '../bus.js';
import { playVoice } from '../voice.js';
import { noiseBurst, sound, tone } from '../kit.js';

class FakeParam {
  constructor(value = 0) {
    this.value = value;
    this.events = [];
  }

  setValueAtTime(value, time) {
    this.events.push({ mode: 'set', value, time });
    this.value = value;
  }

  linearRampToValueAtTime(value, time) {
    this.events.push({ mode: 'linear', value, time });
    this.value = value;
  }

  exponentialRampToValueAtTime(value, time) {
    this.events.push({ mode: 'exp', value, time });
    this.value = value;
  }

  cancelScheduledValues(time) {
    this.events.push({ mode: 'cancel', time });
  }
}

class FakeNode {
  constructor(kind) {
    this.kind = kind;
    this.type = '';
    this.gain = new FakeParam(1);
    this.frequency = new FakeParam(440);
    this.Q = new FakeParam(1);
    this.detune = new FakeParam(0);
    this.pan = new FakeParam(0);
    this.buffer = null;
    this.loop = false;
    this.connections = [];
    this.disconnectCalls = 0;
    this.startedAt = null;
    this.stoppedAt = null;
    this.onended = null;
  }

  connect(target) {
    this.connections.push(target);
    return target;
  }

  disconnect() {
    this.disconnectCalls += 1;
    this.connections.length = 0;
  }

  start(time) {
    this.startedAt = time;
  }

  stop(time) {
    this.stoppedAt = time;
  }
}

class FakeAudioBuffer {
  constructor(channels, length, sampleRate) {
    this.numberOfChannels = channels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.channels = Array.from({ length: channels }, () => new Float32Array(length));
  }

  getChannelData(channel) {
    return this.channels[channel];
  }
}

class FakeAudioContext {
  constructor() {
    this.currentTime = 1.5;
    this.state = 'suspended';
    this.sampleRate = 48000;
    this.destination = new FakeNode('destination');
    this.gains = [];
    this.oscillators = [];
    this.biquads = [];
    this.bufferSources = [];
    this.compressors = [];
    this.convolvers = [];
    this.panners = [];
    this.buffers = [];
    this.resumeCalls = 0;
    this.closeCalls = 0;
  }

  createGain() {
    const node = new FakeNode('gain');
    this.gains.push(node);
    return node;
  }

  createOscillator() {
    const node = new FakeNode('oscillator');
    this.oscillators.push(node);
    return node;
  }

  createBiquadFilter() {
    const node = new FakeNode('biquad');
    this.biquads.push(node);
    return node;
  }

  createBufferSource() {
    const node = new FakeNode('bufferSource');
    this.bufferSources.push(node);
    return node;
  }

  createDynamicsCompressor() {
    const node = new FakeNode('compressor');
    this.compressors.push(node);
    return node;
  }

  createConvolver() {
    const node = new FakeNode('convolver');
    this.convolvers.push(node);
    return node;
  }

  createStereoPanner() {
    const node = new FakeNode('panner');
    this.panners.push(node);
    return node;
  }

  createBuffer(channels, length, sampleRate) {
    const buffer = new FakeAudioBuffer(channels, length, sampleRate);
    this.buffers.push(buffer);
    return buffer;
  }

  resume() {
    this.resumeCalls += 1;
    return Promise.resolve();
  }

  close() {
    this.closeCalls += 1;
    return Promise.resolve();
  }
}

function createFakeBus() {
  return {
    sfxIn: new FakeNode('sfxIn'),
    reverbSend: new FakeNode('reverbSend'),
  };
}

try {
  const ctx = new FakeAudioContext();
  const bus = createFakeBus();
  const def = sound(
    [
      tone('square', 220, 440, 0, 0.2, 0.5, { detune: 7, vibrato: { rate: 5, depth: 8 } }),
      tone('triangle', 440, 880, 0.1, 0.3, 0.4),
      noiseBurst('bandpass', 1200, 400, 0.05, 0.25, 0.3, 2.2),
    ],
    { reverb: 0.35, gain: 0.5, pan: -0.5 },
  );
  let endCalls = 0;
  const result = playVoice(ctx, bus, def, {
    pan: 0.8,
    rate: 1.5,
    gain: 0.8,
    onEnd: () => { endCalls += 1; },
  });

  assert.equal(ctx.oscillators.length, 3, '2 osc chính + 1 LFO vibrato');
  assert.equal(ctx.bufferSources.length, 1, '1 lớp noise tạo đúng 1 BufferSource');
  assert.equal(ctx.biquads.length, 1, '1 lớp noise tạo đúng 1 BiquadFilter');
  assert.equal(ctx.panners.length, 1);
  assert.equal(ctx.panners[0].pan.value, 0.8, 'options.pan ghi đè def.pan');

  const firstOsc = ctx.oscillators[0];
  const lfo = ctx.oscillators[1];
  const secondOsc = ctx.oscillators[2];
  const noiseSource = ctx.bufferSources[0];
  const noiseFilter = ctx.biquads[0];

  assert.equal(firstOsc.type, 'square');
  assert.equal(secondOsc.type, 'triangle');
  assert.equal(firstOsc.startedAt, 1.5);
  assert.equal(firstOsc.stoppedAt, 1.5 + 0.2 + 0.05);
  assert.equal(secondOsc.startedAt, 1.6);
  assert.equal(secondOsc.stoppedAt, 1.5 + 0.1 + 0.3 + 0.05);
  assert.equal(noiseSource.startedAt, 1.55);
  assert.equal(noiseSource.stoppedAt, 1.5 + 0.05 + 0.25 + 0.05);
  assert.equal(noiseSource.loop, true);

  assert.deepEqual(
    firstOsc.frequency.events.map((event) => [event.mode, event.value, event.time]),
    [
      ['set', 330, 1.5],
      ['exp', 660, 1.7],
    ],
    'rate nhân tần số osc f0/f1',
  );
  assert.equal(firstOsc.detune.value, 7);

  assert.equal(lfo.startedAt, firstOsc.startedAt);
  assert.equal(lfo.stoppedAt, firstOsc.stoppedAt);
  assert.equal(lfo.frequency.value, 5);
  assert.ok(lfo.connections.some((node) => node.kind === 'gain'));
  const vibratoGain = lfo.connections.find((node) => node.kind === 'gain');
  assert.equal(vibratoGain.gain.value, 8);
  assert.ok(vibratoGain.connections.includes(firstOsc.frequency));

  assert.equal(noiseFilter.type, 'bandpass');
  assert.deepEqual(
    noiseFilter.frequency.events.map((event) => [event.mode, event.value, event.time]),
    [
      ['set', 1200, 1.55],
      ['exp', 400, 1.8],
    ],
  );
  assert.equal(noiseFilter.Q.value, 2.2);

  const firstEnv = ctx.gains.find((node) => node.gain.events.some((event) => event.mode === 'linear'));
  assert.deepEqual(
    firstEnv.gain.events.map((event) => [event.mode, event.value, event.time]),
    [
      ['set', 0.0001, 1.5],
      ['linear', 0.2, 1.5 + 0.015],
      ['exp', 0.0001, 1.7],
    ],
    'peak = min(1, layer.gain * def.gain * options.gain)',
  );

  const mix = ctx.gains[0];
  const send = ctx.gains.find((node) => node !== mix && node.gain.value === 0.35);
  assert.ok(send, 'phải có GainNode send với gain = def.reverb');
  assert.ok(mix.connections.includes(ctx.panners[0]), 'mix nối tới panner');
  assert.ok(ctx.panners[0].connections.includes(bus.sfxIn), 'panner nối tới bus.sfxIn');
  assert.ok(ctx.panners[0].connections.includes(send), 'nhánh send lấy từ output sau pan');
  assert.ok(send.connections.includes(bus.reverbSend), 'send nối tới bus.reverbSend');

  assert.equal(endCalls, 0, 'chưa gọi onEnd khi nguồn chưa kết thúc');
  firstOsc.onended();
  assert.equal(endCalls, 0);
  secondOsc.onended();
  assert.equal(endCalls, 0);
  noiseSource.onended();
  assert.equal(endCalls, 1, 'onEnd gọi đúng một lần khi mọi nguồn kết thúc');
  noiseSource.onended();
  firstOsc.onended();
  assert.equal(endCalls, 1, 'onEnd không được gọi lặp');

  for (const node of result.nodes) {
    assert.ok(node.disconnectCalls >= 1, `node ${node.kind} phải được ngắt khi xong`);
  }
  assert.equal(result.endsAt, 1.5 + (0.1 + 0.3));

  const lowFreqCtx = new FakeAudioContext();
  const lowFreqResult = playVoice(
    lowFreqCtx,
    createFakeBus(),
    sound([tone('sine', 5, 8, 0, 0.1, 0.5)], { reverb: 0 }),
    { rate: 2, pan: 5, onEnd: () => {} },
  );
  assert.deepEqual(
    lowFreqCtx.oscillators[0].frequency.events.map((event) => [event.mode, event.value]),
    [
      ['set', 20,],
      ['exp', 20],
    ],
    'tần số osc luôn >= 20Hz',
  );
  assert.equal(lowFreqCtx.panners[0].pan.value, 1, 'pan được kẹp trong [-1, 1]');
  lowFreqCtx.oscillators[0].onended();
  assert.equal(lowFreqResult.endsAt, 1.5 + 0.1);

  const noPannerCtx = new FakeAudioContext();
  noPannerCtx.createStereoPanner = undefined;
  const noPannerBus = createFakeBus();
  let noPannerEnd = 0;
  assert.doesNotThrow(() => {
    playVoice(
      noPannerCtx,
      noPannerBus,
      sound([tone('sine', 440, 440, 0, 0.1, 0.5)], { reverb: 0.2 }),
      { onEnd: () => { noPannerEnd += 1; } },
    );
  }, 'thiếu createStereoPanner không được ném lỗi');
  assert.equal(noPannerCtx.panners.length, 0);
  assert.ok(noPannerCtx.gains.find((node) => node.gain.value === 1 && node.connections.includes(noPannerBus.sfxIn)) === noPannerCtx.gains[0]);
  noPannerCtx.oscillators[0].onended();
  assert.equal(noPannerEnd, 1);

  const brokenCtx = new FakeAudioContext();
  let brokenEnd = 0;
  const brokenDef = sound(
    [
      { kind: 'osc', type: 'sine', f0: 220, f1: 220, t0: 0, dur: 0.1, gain: 0.5 },
      { kind: 'noise', filter: null, t0: 0, dur: 0.1, gain: 0.5 },
      { kind: 'unknown', t0: 0, dur: 0.1, gain: 0.5 },
    ],
    { reverb: 0 },
  );
  const brokenResult = playVoice(brokenCtx, createFakeBus(), brokenDef, {
    onEnd: () => { brokenEnd += 1; },
  });
  assert.equal(brokenCtx.oscillators.length, 1, 'lớp hỏng bị bỏ qua, lớp tốt vẫn phát');
  assert.equal(brokenCtx.bufferSources.length, 0);
  assert.equal(brokenEnd, 0);
  brokenCtx.oscillators[0].onended();
  assert.equal(brokenEnd, 1);
  assert.equal(brokenResult.endsAt, 1.5 + 0.1);

  const allBrokenCtx = new FakeAudioContext();
  let allBrokenEnd = 0;
  assert.doesNotThrow(() => {
    const allBrokenResult = playVoice(
      allBrokenCtx,
      createFakeBus(),
      { layers: [{ kind: 'osc', f0: 0, f1: 0, t0: 0, dur: 0.1, gain: 0.5 }], reverb: 0, gain: 1, pan: 0 },
      { onEnd: () => { allBrokenEnd += 1; } },
    );
    assert.equal(allBrokenResult.endsAt, 1.5);
  });
  assert.equal(allBrokenEnd, 1, 'toàn bộ nốt hỏng vẫn gọi onEnd một lần');

  let noCtxEnd = 0;
  const noCtxResult = playVoice(null, createFakeBus(), def, { onEnd: () => { noCtxEnd += 1; } });
  assert.deepEqual(noCtxResult, { nodes: [], endsAt: 0 });
  assert.equal(noCtxEnd, 1);

  const noise = getNoiseBuffer(ctx);
  assert.ok(noise, 'getNoiseBuffer vẫn dùng được trong test');

  console.log('PASS games/_shared/audio/tests/voice.test.mjs');
} catch (error) {
  console.error('FAIL games/_shared/audio/tests/voice.test.mjs');
  console.error(error);
  process.exit(1);
}
