import assert from 'node:assert/strict';
import { createMusic } from '../music.js';
import { midiToFreq } from '../kit.js';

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

class FakeNode {
  constructor(kind) {
    this.kind = kind;
    this.type = '';
    this.gain = new FakeParam(1);
    this.frequency = new FakeParam(440);
    this.Q = new FakeParam(1);
    this.pan = new FakeParam(0);
    this.threshold = new FakeParam(-24);
    this.ratio = new FakeParam(12);
    this.attack = new FakeParam(0.003);
    this.release = new FakeParam(0.2);
    this.buffer = null;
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

  start(time = 0) {
    this.startedAt = time;
  }

  stop(time = 0) {
    this.stoppedAt = time;
  }
}

class FakeAudioContext {
  constructor({ panner = true } = {}) {
    this.currentTime = 0;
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
    if (panner) {
      this.createStereoPanner = () => {
        const node = new FakeNode('panner');
        this.panners.push(node);
        return node;
      };
    }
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
    const node = new FakeNode('buffer-source');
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

  createBuffer(channels, length, sampleRate) {
    const buffer = new FakeAudioBuffer(channels, length, sampleRate);
    this.buffers.push(buffer);
    return buffer;
  }

  resume() {
    this.state = 'running';
    return Promise.resolve();
  }

  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
}

function makeBus() {
  return { musicIn: new FakeNode('music-in') };
}

function makeTrack(overrides = {}) {
  return {
    bpm: 120,
    bars: 1,
    stepsPerBar: 16,
    layers: [],
    drums: null,
    ...overrides,
  };
}

function near(a, b) {
  return Math.abs(a - b) < 1e-9;
}

const realSetInterval = globalThis.setInterval;
const realClearInterval = globalThis.clearInterval;
let intervals = [];
let cleared = [];

try {
  globalThis.setInterval = (fn, ms) => {
    const handle = { fn, ms };
    intervals.push(handle);
    return handle;
  };
  globalThis.clearInterval = (handle) => {
    cleared.push(handle);
  };

  // Step 0 phát đúng nốt, qua bộ lọc và đúng envelope.
  {
    intervals = [];
    cleared = [];
    const ctx = new FakeAudioContext();
    const bus = makeBus();
    const track = makeTrack({
      layers: [{
        id: 'lead',
        wave: 'triangle',
        gain: 0.5,
        minIntensity: 0,
        filter: { type: 'lowpass', f0: 900 },
        notes: [
          { step: 1, midi: 67, len: 1, vel: 1 },
          { step: 0, midi: 60, len: 2, vel: 0.8 },
        ],
      }],
    });
    const music = createMusic(ctx, bus, track);
    music.start();
    assert.equal(intervals.length, 1);
    assert.equal(intervals[0].ms, 25);
    assert.equal(ctx.oscillators.length, 0, 'start() không tự phát trước callback');
    intervals[0].fn();
    assert.equal(ctx.oscillators.length, 1);

    const osc = ctx.oscillators[0];
    assert.equal(osc.type, 'triangle');
    assert.ok(near(osc.frequency.value, midiToFreq(60)));
    assert.equal(osc.startedAt, 0.05);

    const filter = ctx.biquads[0];
    assert.ok(filter);
    assert.equal(filter.type, 'lowpass');
    assert.equal(filter.frequency.value, 900);
    assert.ok(osc.connections.includes(filter));

    const gain = ctx.gains[0];
    assert.ok(filter.connections.includes(gain));
    assert.ok(gain.connections.includes(bus.musicIn));

    const events = gain.gain.events;
    const releaseStart = 0.05 + 2 * 0.125;
    assert.equal(events[0].mode, 'set');
    assert.equal(events[0].value, 0);
    assert.equal(events[0].time, 0.05);
    assert.equal(events[1].mode, 'linear');
    assert.ok(near(events[1].value, 0.5 * 0.8));
    assert.equal(events[1].time, 0.058);
    assert.equal(events[2].value, events[1].value);
    assert.equal(events[2].time, releaseStart);
    assert.equal(events[3].mode, 'linear');
    assert.equal(events[3].value, 0);
    assert.equal(events[3].time, releaseStart + 0.06);
    assert.equal(osc.stoppedAt, releaseStart + 0.06);
  }

  // minIntensity: im khi 0.2, phát khi 0.8.
  {
    intervals = [];
    cleared = [];
    const ctx = new FakeAudioContext();
    const bus = makeBus();
    const track = makeTrack({
      layers: [{
        id: 'pad',
        wave: 'sine',
        gain: 1,
        minIntensity: 0.6,
        notes: [{ step: 0, midi: 60, len: 1, vel: 1 }],
      }],
    });
    const music = createMusic(ctx, bus, track).setIntensity(0.2);
    music.start();
    intervals[0].fn();
    assert.equal(ctx.oscillators.length, 0);
    music.stop();

    music.setIntensity(0.8);
    music.start();
    intervals[1].fn();
    assert.equal(ctx.oscillators.length, 1);
  }

  // bpm 120: 16 step cách nhau 0.125 giây, hết bars*16 step quay lại step 0.
  {
    intervals = [];
    cleared = [];
    const ctx = new FakeAudioContext();
    const bus = makeBus();
    const notes = Array.from({ length: 32 }, (_, index) => ({
      step: index,
      midi: 48 + (index % 24),
      len: 1,
      vel: 1,
    }));
    const track = makeTrack({
      bars: 2,
      layers: [{ id: 'seq', wave: 'square', gain: 0.4, minIntensity: 0, notes }],
    });
    const music = createMusic(ctx, bus, track);
    music.start();
    const tick = intervals[0].fn;
    tick();
    for (let time = 0.025; ctx.oscillators.length < 33 && time < 10; time += 0.025) {
      ctx.currentTime = time;
      tick();
    }
    assert.equal(ctx.oscillators.length, 33);
    for (let index = 1; index < ctx.oscillators.length; index += 1) {
      const delta = ctx.oscillators[index].startedAt - ctx.oscillators[index - 1].startedAt;
      assert.ok(near(delta, 0.125), `step ${index} phải cách step trước 0.125s`);
    }
    assert.ok(near(ctx.oscillators[0].startedAt, 0.05));
    assert.ok(near(ctx.oscillators[32].frequency.value, midiToFreq(48)), 'phải quay lại nốt step 0');
    assert.ok(near(ctx.oscillators[32].startedAt, 0.05 + 32 * 0.125));
  }

  // start() idempotent, stop() gọi clearInterval.
  {
    intervals = [];
    cleared = [];
    const ctx = new FakeAudioContext();
    const bus = makeBus();
    const music = createMusic(ctx, bus, makeTrack());
    const first = music.start();
    const second = music.start();
    assert.equal(first, second);
    assert.equal(intervals.length, 1);
    assert.equal(music.isPlaying(), true);
    music.stop();
    assert.equal(cleared.length, 1);
    assert.equal(cleared[0], intervals[0]);
    assert.equal(music.isPlaying(), false);
    music.stop();
    assert.equal(cleared.length, 1);
  }

  // Trống theo ô nhịp, dùng getNoiseBuffer(ctx), minIntensity từng loại.
  {
    intervals = [];
    cleared = [];
    const ctx = new FakeAudioContext();
    const bus = makeBus();
    const track = makeTrack({
      bars: 2,
      drums: {
        kick: [0, 8],
        snare: [4],
        hat: [12],
        minIntensity: { kick: 0, snare: 0.6, hat: 0.8 },
      },
    });
    const music = createMusic(ctx, bus, track).setIntensity(0.7);
    music.start();
    const tick = intervals[0].fn;
    tick();
    for (let time = 0.025; ctx.oscillators.length < 4 && time < 5; time += 0.025) {
      ctx.currentTime = time;
      tick();
    }
    assert.equal(ctx.oscillators.length, 4);
    const kicks = ctx.oscillators.filter((osc) => (
      osc.frequency.events.some((event) => event.value === 150)
    ));
    assert.equal(kicks.length, 3, 'kick lặp lại ở ô nhịp thứ hai');
    assert.ok(near(kicks[0].startedAt, 0.05));
    assert.ok(near(kicks[1].startedAt, 1.05));
    assert.ok(near(kicks[2].startedAt, 2.05));
    assert.ok(near(kicks[0].frequency.events[1].value, 45));
    assert.ok(near(kicks[0].frequency.events[1].time, 0.05 + 0.18));

    assert.equal(ctx.bufferSources.length, 1, 'chỉ snare phát noise, hat bị chặn bởi minIntensity');
    assert.equal(ctx.bufferSources[0].buffer.numberOfChannels, 1);
    const noiseFilter = ctx.biquads[0];
    assert.equal(noiseFilter.type, 'bandpass');
    assert.equal(noiseFilter.frequency.value, 1800);
    assert.equal(noiseFilter.Q.value, 1);
    assert.ok(ctx.bufferSources[0].connections.includes(noiseFilter));
    assert.ok(near(ctx.bufferSources[0].startedAt, 0.55));
    assert.ok(near(ctx.bufferSources[0].stoppedAt, 0.55 + 0.14));
  }

  // dispose không ném, kể cả khi ctx thiếu createStereoPanner.
  {
    intervals = [];
    cleared = [];
    const ctx = new FakeAudioContext({ panner: false });
    assert.equal(typeof ctx.createStereoPanner, 'undefined');
    const bus = makeBus();
    const track = makeTrack({
      layers: [{
        id: 'x',
        wave: 'sine',
        gain: 1,
        notes: [{ step: 0, midi: 60, len: 1, vel: 1 }],
      }],
    });
    const music = createMusic(ctx, bus, track);
    music.start();
    intervals[0].fn();
    assert.equal(ctx.oscillators.length, 1);
    assert.doesNotThrow(() => music.dispose());
    assert.doesNotThrow(() => music.dispose());
    assert.equal(music.isPlaying(), false);
    assert.equal(cleared.length, 1);
    assert.ok(ctx.oscillators[0].disconnectCalls >= 1);

    assert.doesNotThrow(() => {
      const silent = createMusic(null, null, track);
      silent.start();
      silent.setIntensity(0.5);
      silent.setGain(0.5);
      silent.stop();
      silent.dispose();
    });
  }

  console.log('PASS games/_shared/audio/tests/music.test.mjs');
} catch (error) {
  console.error('FAIL games/_shared/audio/tests/music.test.mjs');
  console.error(error);
  process.exit(1);
} finally {
  globalThis.setInterval = realSetInterval;
  globalThis.clearInterval = realClearInterval;
}
