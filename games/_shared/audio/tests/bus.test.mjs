import assert from 'node:assert/strict';
import { createBus, getNoiseBuffer } from '../bus.js';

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
    this.duration = length / sampleRate;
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
    this.detune = new FakeParam(0);
    this.pan = new FakeParam(0);
    this.threshold = new FakeParam(-24);
    this.knee = new FakeParam(30);
    this.ratio = new FakeParam(12);
    this.attack = new FakeParam(0.003);
    this.release = new FakeParam(0.25);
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

  start(time) {
    this.startedAt = time;
  }

  stop(time) {
    this.stoppedAt = time;
  }
}

class FakeAudioContext {
  constructor() {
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
    this.state = 'running';
    return Promise.resolve();
  }

  close() {
    this.closeCalls += 1;
    this.state = 'closed';
    return Promise.resolve();
  }
}

function assertBusKeys(bus) {
  for (const key of ['sfxIn', 'musicIn', 'reverbSend', 'master', 'setMasterGain', 'dispose']) {
    assert.ok(key in bus, `createBus phải trả khoá ${key}`);
  }
  assert.equal(typeof bus.setMasterGain, 'function');
  assert.equal(typeof bus.dispose, 'function');
}

try {
  const ctx = new FakeAudioContext();
  const bus = createBus(ctx);
  assertBusKeys(bus);

  const compressor = ctx.compressors[0];
  const convolver = ctx.convolvers[0];
  assert.ok(compressor, 'phải tạo DynamicsCompressor');
  assert.ok(convolver, 'phải tạo Convolver');
  assert.ok(bus.sfxIn.connections.includes(compressor), 'sfxIn phải nối tới compressor');
  assert.ok(bus.musicIn.connections.includes(compressor), 'musicIn phải nối tới compressor');
  assert.ok(compressor.connections.includes(bus.master), 'compressor phải nối tới master');
  assert.ok(bus.master.connections.includes(ctx.destination), 'master phải nối tới destination');

  assert.equal(compressor.threshold.value, -14);
  assert.equal(compressor.ratio.value, 6);
  assert.equal(compressor.attack.value, 0.003);
  assert.equal(compressor.release.value, 0.2);

  assert.equal(convolver.buffer.numberOfChannels, 2);
  assert.equal(convolver.buffer.length, Math.floor(ctx.sampleRate * 1.4));
  assert.equal(convolver.buffer.sampleRate, ctx.sampleRate);
  assert.ok(bus.reverbSend.connections.includes(convolver), 'reverbSend phải nối tới convolver');

  const reverbReturn = convolver.connections[0];
  assert.ok(reverbReturn && reverbReturn.kind === 'gain');
  assert.equal(reverbReturn.gain.value, 0.35);
  assert.ok(reverbReturn.connections.includes(compressor), 'reverbReturn phải nối tới compressor');

  const impulseA = Array.from(convolver.buffer.getChannelData(0));
  const impulseB = Array.from(convolver.buffer.getChannelData(1));
  assert.ok(impulseA.some((value) => value !== 0));
  assert.ok(impulseA.every((value) => value >= -1 && value <= 1));
  assert.notDeepEqual(impulseA.slice(0, 16), impulseB.slice(0, 16), 'impulse hai kênh phải khác chuỗi ngẫu nhiên');
  const repeatCtx = new FakeAudioContext();
  createBus(repeatCtx);
  assert.deepEqual(
    Array.from(repeatCtx.convolvers[0].buffer.getChannelData(0)).slice(0, 64),
    impulseA.slice(0, 64),
    'impulse phải xác định giữa các lần tạo',
  );

  bus.setMasterGain(2);
  assert.equal(bus.master.gain.value, 1.5);
  bus.setMasterGain(-1);
  assert.equal(bus.master.gain.value, 0);
  bus.setMasterGain(0.75);
  assert.equal(bus.master.gain.value, 0.75);

  const noPannerCtx = new FakeAudioContext();
  noPannerCtx.createStereoPanner = undefined;
  let noPannerBus = null;
  assert.doesNotThrow(() => { noPannerBus = createBus(noPannerCtx); }, 'thiếu createStereoPanner không được ném lỗi');
  assertBusKeys(noPannerBus);

  const noReverbCtx = new FakeAudioContext();
  noReverbCtx.createConvolver = undefined;
  const noReverbBus = createBus(noReverbCtx);
  assertBusKeys(noReverbBus);
  assert.equal(noReverbCtx.convolvers.length, 0);
  assert.equal(noReverbBus.reverbSend.gain.value, 0);
  assert.ok(noReverbBus.reverbSend.connections.includes(noReverbCtx.compressors[0]), 'thiếu convolver phải nối reverbSend tới compressor');

  const noCompressorCtx = new FakeAudioContext();
  noCompressorCtx.createDynamicsCompressor = undefined;
  const noCompressorBus = createBus(noCompressorCtx);
  assertBusKeys(noCompressorBus);
  assert.equal(noCompressorCtx.compressors.length, 0);
  assert.ok(noCompressorBus.sfxIn.connections.includes(noCompressorBus.master), 'thiếu compressor phải nối thẳng master');
  assert.ok(noCompressorBus.musicIn.connections.includes(noCompressorBus.master));
  const noCompressorConvolver = noCompressorCtx.convolvers[0];
  const noCompressorReverbReturn = noCompressorConvolver.connections[0];
  assert.ok(noCompressorBus.reverbSend.connections.includes(noCompressorConvolver));
  assert.ok(noCompressorReverbReturn.connections.includes(noCompressorBus.master), 'nhánh vang phải nối thẳng master khi thiếu compressor');

  const noOptionalCtx = new FakeAudioContext();
  noOptionalCtx.createConvolver = undefined;
  noOptionalCtx.createDynamicsCompressor = undefined;
  noOptionalCtx.createBuffer = undefined;
  const noOptionalBus = createBus(noOptionalCtx);
  assertBusKeys(noOptionalBus);
  assert.equal(noOptionalBus.reverbSend.gain.value, 0);
  assert.ok(noOptionalBus.reverbSend.connections.includes(noOptionalBus.master));

  const noiseCtx = new FakeAudioContext();
  const noise = getNoiseBuffer(noiseCtx);
  const noiseAgain = getNoiseBuffer(noiseCtx);
  assert.equal(noise, noiseAgain, 'getNoiseBuffer phải cache theo ctx');
  assert.equal(noiseCtx.buffers.length, 1);
  assert.equal(noise.numberOfChannels, 1);
  assert.equal(noise.length, noiseCtx.sampleRate * 1);
  const noiseData = noise.getChannelData(0);
  assert.ok(noiseData.some((value) => value !== 0));
  assert.ok(noiseData.every((value) => value >= -1 && value <= 1));
  const otherNoise = getNoiseBuffer(new FakeAudioContext());
  assert.notEqual(noise, otherNoise);
  assert.deepEqual(Array.from(otherNoise.getChannelData(0)).slice(0, 64), Array.from(noiseData).slice(0, 64), 'nhiễu phải xác định');

  const disposeCtx = new FakeAudioContext();
  const disposeBus = createBus(disposeCtx);
  const compressorNode = disposeCtx.compressors[0];
  compressorNode.disconnect = () => { throw new Error('lỗi giả lập'); };
  assert.doesNotThrow(() => disposeBus.dispose());
  assert.doesNotThrow(() => disposeBus.dispose());
  for (const node of disposeCtx.gains) {
    assert.ok(node.disconnectCalls >= 1, 'dispose phải ngắt mọi GainNode');
  }
  assert.ok(disposeCtx.convolvers[0].disconnectCalls >= 1, 'dispose phải ngắt convolver');

  assert.doesNotThrow(() => {
    const silent = createBus(null);
    assertBusKeys(silent);
    silent.setMasterGain(2);
    assert.equal(silent.master.gain.value, 1.5);
    silent.dispose();
    assert.equal(getNoiseBuffer(null), null);
  }, 'không có AudioContext không được ném lỗi');

  console.log('PASS games/_shared/audio/tests/bus.test.mjs');
} catch (error) {
  console.error('FAIL games/_shared/audio/tests/bus.test.mjs');
  console.error(error);
  process.exit(1);
}
