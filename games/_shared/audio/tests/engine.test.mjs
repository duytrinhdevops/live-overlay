import assert from 'node:assert/strict';
import { createAudioEngine } from '../engine.js';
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
    this.threshold = new FakeParam(-24);
    this.ratio = new FakeParam(12);
    this.attack = new FakeParam(0.003);
    this.release = new FakeParam(0.2);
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

  start(time = 0) {
    this.startedAt = time;
  }

  stop(time = 0) {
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

let createdContexts = [];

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
    this.resumeCalls = 0;
    this.closeCalls = 0;
    createdContexts.push(this);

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

class NoPannerAudioContext extends FakeAudioContext {
  constructor() {
    super({ panner: false });
  }
}

class ThrowingCloseAudioContext extends FakeAudioContext {
  close() {
    this.closeCalls += 1;
    this.state = 'closed';
    throw new Error('close lỗi');
  }
}

const realSetInterval = globalThis.setInterval;
const realClearInterval = globalThis.clearInterval;
const hadAudioContext = Object.prototype.hasOwnProperty.call(globalThis, 'AudioContext');
const originalAudioContext = globalThis.AudioContext;
const hadWebkitAudioContext = Object.prototype.hasOwnProperty.call(globalThis, 'webkitAudioContext');
const originalWebkitAudioContext = globalThis.webkitAudioContext;
let intervals = [];
let cleared = [];

function installAudioContext(Ctor) {
  createdContexts = [];
  globalThis.AudioContext = Ctor;
  globalThis.webkitAudioContext = undefined;
}

function installNoAudioContext() {
  createdContexts = [];
  globalThis.AudioContext = undefined;
  globalThis.webkitAudioContext = undefined;
}

function makeSounds() {
  const oneTone = (freq) => sound([tone('triangle', freq, freq, 0, 0.1, 0.4)], { reverb: 0 });
  return {
    blip: oneTone(660),
    ping: oneTone(880),
    boom: oneTone(220),
    zap: oneTone(330),
    mixed: sound(
      [
        tone('sine', 440, 440, 0, 0.1, 0.4),
        noiseBurst('bandpass', 1200, 800, 0, 0.1, 0.2, 1.5),
      ],
      { reverb: 0 },
    ),
  };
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

function peakOf(oscillator) {
  const gain = oscillator.connections.find((node) => node && node.kind === 'gain');
  if (!gain) return null;
  const ramp = gain.gain.events.find((event) => event.mode === 'linear');
  return ramp ? ramp.value : null;
}

try {
  globalThis.setInterval = (fn, ms) => {
    const handle = { fn, ms };
    intervals.push(handle);
    return handle;
  };
  globalThis.clearInterval = (handle) => {
    cleared.push(handle);
  };

  // Trước unlock: play không tạo context/node; sau unlock: play tạo node.
  intervals = [];
  cleared = [];
  installAudioContext(FakeAudioContext);
  {
    const engine = createAudioEngine({ sounds: makeSounds() });
    assert.equal(engine.play('blip'), false, 'play trước unlock phải bỏ qua');
    assert.equal(createdContexts.length, 0, 'trước unlock chưa được tạo AudioContext');

    engine.unlock();
    assert.equal(createdContexts.length, 1, 'unlock phải tạo đúng một AudioContext');
    const ctx = createdContexts[0];
    assert.equal(ctx.resumeCalls, 1, 'unlock phải gọi resume');
    assert.equal(ctx.oscillators.length, 0, 'chưa play thì chưa có oscillator');
    const gainsBeforePlay = ctx.gains.length;

    assert.equal(engine.play('blip', { pan: 0.3, gain: 0.5 }), true);
    assert.equal(ctx.oscillators.length, 1, 'play phải tạo oscillator');
    assert.ok(ctx.gains.length > gainsBeforePlay, 'play phải tạo node gain');
    assert.equal(ctx.panners.length, 1, 'play phải tạo panner');
    assert.equal(ctx.panners[0].pan.value, 0.3, 'pan phải truyền vào panner');
    assert.equal(ctx.oscillators[0].startedAt, ctx.currentTime, 'oscillator phải start tại currentTime');
    assert.ok(ctx.oscillators[0].stoppedAt > ctx.oscillators[0].startedAt, 'oscillator phải có thời điểm stop');

    assert.equal(engine.play('khong-ton-tai'), false, 'tên lạ phải bỏ qua');
    assert.equal(engine.play('toString'), false, 'tên kế thừa prototype phải bỏ qua');
    assert.equal(ctx.oscillators.length, 1);

    assert.doesNotThrow(() => {
      engine.startMusic();
      engine.stopMusic();
      engine.setIntensity(0.5);
      engine.setMusicMuted(true);
      assert.equal(engine.isMusicMuted(), true);
      engine.setMusicMuted(false);
      assert.equal(engine.isMusicMuted(), false);
    }, 'điều khiển nhạc phải an toàn khi không có track');
    engine.destroy();
  }

  // Chống spam: cùng tên bị chặn trong 35ms, force bỏ qua giới hạn.
  intervals = [];
  cleared = [];
  installAudioContext(FakeAudioContext);
  {
    const engine = createAudioEngine({ sounds: makeSounds() });
    engine.unlock();
    const ctx = createdContexts[0];
    ctx.currentTime = 2;

    assert.equal(engine.play('blip'), true);
    assert.equal(ctx.oscillators.length, 1);
    ctx.currentTime = 2.034;
    assert.equal(engine.play('blip'), false, 'cùng tên trong 35ms phải bị chặn');
    assert.equal(ctx.oscillators.length, 1);
    ctx.currentTime = 2.035;
    assert.equal(engine.play('blip'), true, 'đủ 35ms phải cho phép lại');
    assert.equal(ctx.oscillators.length, 2);
    ctx.currentTime = 2.04;
    assert.equal(engine.play('blip', { force: true }), true, 'force phải bỏ qua chống spam');
    assert.equal(ctx.oscillators.length, 3);
    ctx.currentTime = 2.041;
    assert.equal(engine.play('blip'), false, 'force vẫn phải cập nhật mốc chống spam');
    assert.equal(engine.play('ping'), true, 'tên khác không bị chặn bởi mốc của tên cũ');
    assert.equal(ctx.oscillators.length, 4);
    engine.destroy();
  }

  // Giới hạn maxVoices và giải phóng slot qua onEnd.
  intervals = [];
  cleared = [];
  installAudioContext(FakeAudioContext);
  {
    const engine = createAudioEngine({ sounds: makeSounds(), maxVoices: 2 });
    engine.unlock();
    const ctx = createdContexts[0];
    ctx.currentTime = 0;

    assert.equal(engine.play('blip'), true);
    assert.equal(engine.play('ping'), true);
    assert.equal(ctx.oscillators.length, 2);
    assert.equal(engine.play('boom'), false, 'vượt maxVoices phải bỏ qua');
    assert.equal(ctx.oscillators.length, 2);

    ctx.oscillators[0].onended();
    assert.equal(engine.play('boom'), true, 'voice kết thúc phải giải phóng slot');
    assert.equal(ctx.oscillators.length, 3);
    ctx.oscillators[0].onended();
    assert.equal(engine.play('zap'), false, 'onEnd không được giảm bộ đếm hai lần');
    assert.equal(ctx.oscillators.length, 3);
    engine.destroy();
  }

  // Tắt tiếng: master gain về 0 và play không phát.
  intervals = [];
  cleared = [];
  installAudioContext(FakeAudioContext);
  {
    const engine = createAudioEngine({ sounds: makeSounds() });
    engine.unlock();
    const ctx = createdContexts[0];
    const master = ctx.gains[3];
    assert.equal(master.gain.value, 1);

    engine.setMuted(true);
    assert.equal(engine.isMuted(), true);
    assert.equal(master.gain.value, 0, 'setMuted(true) phải đặt master gain 0');
    const beforePlay = ctx.oscillators.length;
    assert.equal(engine.play('blip'), false, 'đang tắt tiếng thì play phải bỏ qua');
    assert.equal(ctx.oscillators.length, beforePlay, 'đang tắt tiếng không được tạo node phát');

    engine.setMuted(false);
    assert.equal(engine.isMuted(), false);
    assert.equal(master.gain.value, 1, 'bỏ tắt tiếng phải đặt master gain 1');
    assert.equal(engine.play('blip'), true);
    assert.equal(ctx.oscillators.length, beforePlay + 1);
    engine.destroy();
  }

  // Tắt tiếng trước unlock vẫn được áp dụng khi tạo bus.
  intervals = [];
  cleared = [];
  installAudioContext(FakeAudioContext);
  {
    const engine = createAudioEngine({ sounds: makeSounds() });
    engine.setMuted(true);
    engine.unlock();
    const ctx = createdContexts[0];
    assert.equal(ctx.gains[3].gain.value, 0, 'setMuted trước unlock phải áp dụng lên master gain');
    assert.equal(engine.play('blip'), false);
    engine.destroy();
  }

  // startMusic trước unlock phải chạy ngay sau unlock; điều khiển nhạc không ném lỗi.
  intervals = [];
  cleared = [];
  installAudioContext(FakeAudioContext);
  {
    const engine = createAudioEngine({ sounds: makeSounds(), music: makeTrack() });
    engine.startMusic();
    assert.equal(intervals.length, 0, 'trước unlock chưa được tạo interval nhạc');
    engine.unlock();
    const ctx = createdContexts[0];
    assert.equal(intervals.length, 1, 'startMusic trước unlock phải chạy sau unlock');
    assert.equal(intervals[0].ms, 25, 'nhạc dùng interval 25ms');

    engine.setMusicMuted(true);
    assert.equal(engine.isMusicMuted(), true);
    engine.setMusicMuted(false);
    assert.equal(engine.isMusicMuted(), false);
    engine.setIntensity(0.7);
    engine.stopMusic();
    assert.equal(cleared.length, 1, 'stopMusic phải clear interval');
    assert.equal(cleared[0], intervals[0]);
    engine.startMusic();
    assert.equal(intervals.length, 2, 'startMusic sau unlock phải tạo interval mới');
    engine.destroy();
    assert.equal(cleared.length, 2, 'destroy phải dừng nhạc');
    assert.equal(ctx.closeCalls, 1, 'destroy phải đóng context');
  }

  // setMusicMuted/setIntensity gọi trước unlock được áp dụng vào nhạc sau unlock.
  intervals = [];
  cleared = [];
  installAudioContext(FakeAudioContext);
  {
    const track = makeTrack({
      layers: [
        {
          id: 'a',
          wave: 'sine',
          gain: 0.5,
          minIntensity: 0,
          notes: [
            { step: 0, midi: 60, len: 1, vel: 1 },
            { step: 1, midi: 62, len: 1, vel: 1 },
          ],
        },
        {
          id: 'b',
          wave: 'triangle',
          gain: 0.4,
          minIntensity: 0.7,
          notes: [
            { step: 0, midi: 64, len: 1, vel: 1 },
            { step: 1, midi: 65, len: 1, vel: 1 },
          ],
        },
      ],
    });
    const engine = createAudioEngine({ sounds: makeSounds(), music: track });
    engine.setIntensity(0.3);
    engine.setMusicMuted(true);
    engine.startMusic();
    engine.unlock();
    const ctx = createdContexts[0];
    ctx.currentTime = 0;

    assert.equal(intervals.length, 1);
    intervals[0].fn();
    assert.equal(ctx.oscillators.length, 1, 'intensity 0.3 chỉ phát lớp ngưỡng 0');
    assert.equal(peakOf(ctx.oscillators[0]), 0, 'setMusicMuted(true) trước unlock phải đặt gain nhạc 0');

    engine.setIntensity(0.9);
    engine.setMusicMuted(false);
    ctx.currentTime = 0.1;
    intervals[0].fn();
    assert.equal(ctx.oscillators.length, 3, 'intensity 0.9 phải phát cả hai lớp');
    assert.equal(peakOf(ctx.oscillators[1]), 0.5, 'setMusicMuted(false) phải khôi phục gain nhạc 1');
    assert.equal(peakOf(ctx.oscillators[2]), 0.4, 'lớp thứ hai phải giữ đúng âm lượng');
    engine.destroy();
  }

  // destroy: đóng context, dừng nhạc, các lời gọi sau là no-op và không ném.
  intervals = [];
  cleared = [];
  installAudioContext(FakeAudioContext);
  {
    const engine = createAudioEngine({ sounds: makeSounds(), music: makeTrack() });
    engine.unlock();
    const ctx = createdContexts[0];
    engine.startMusic();
    engine.play('blip');
    assert.equal(intervals.length, 1);
    const oscillatorsBeforeDestroy = ctx.oscillators.length;

    engine.destroy();
    assert.equal(ctx.closeCalls, 1, 'destroy phải đóng context');
    assert.equal(ctx.state, 'closed');
    assert.equal(cleared.length, 1, 'destroy phải dừng nhạc');

    assert.doesNotThrow(() => {
      engine.unlock();
      engine.play('blip');
      engine.setMuted(true);
      engine.setMuted(false);
      engine.isMuted();
      engine.startMusic();
      engine.stopMusic();
      engine.setMusicMuted(true);
      engine.isMusicMuted();
      engine.setIntensity(1);
      engine.destroy();
    }, 'các lời gọi sau destroy không được ném lỗi');
    assert.equal(createdContexts.length, 1, 'unlock sau destroy không được tạo context mới');
    assert.equal(ctx.closeCalls, 1, 'destroy lần hai không được đóng lại');
    assert.equal(intervals.length, 1, 'startMusic sau destroy không được tạo interval');
    assert.equal(cleared.length, 1);
    assert.equal(ctx.oscillators.length, oscillatorsBeforeDestroy);
  }

  // close ném lỗi đồng bộ vẫn không làm hỏng destroy.
  intervals = [];
  cleared = [];
  installAudioContext(ThrowingCloseAudioContext);
  {
    const engine = createAudioEngine({ sounds: makeSounds() });
    engine.unlock();
    const ctx = createdContexts[0];
    assert.doesNotThrow(() => engine.destroy(), 'close ném lỗi không được ném ra ngoài destroy');
    assert.equal(ctx.closeCalls, 1);
  }

  // Không có AudioContext toàn cục: mọi hàm là no-op, không ném.
  intervals = [];
  cleared = [];
  installNoAudioContext();
  {
    const engine = createAudioEngine({ sounds: makeSounds(), music: makeTrack() });
    assert.doesNotThrow(() => {
      engine.unlock();
      engine.play('blip');
      engine.setMuted(true);
      engine.isMuted();
      engine.setMusicMuted(true);
      engine.isMusicMuted();
      engine.startMusic();
      engine.setIntensity(0.5);
      engine.stopMusic();
      engine.destroy();
      engine.unlock();
    }, 'thiếu AudioContext thì mọi hàm phải no-op');
    assert.equal(createdContexts.length, 0);
    assert.equal(intervals.length, 0, 'thiếu AudioContext không được tạo timer nhạc');
    assert.equal(cleared.length, 0);
  }

  // Thiếu createStereoPanner: play vẫn chạy, không ném.
  intervals = [];
  cleared = [];
  installAudioContext(NoPannerAudioContext);
  {
    const engine = createAudioEngine({ sounds: makeSounds() });
    engine.unlock();
    const ctx = createdContexts[0];
    assert.equal(typeof ctx.createStereoPanner, 'undefined');
    assert.doesNotThrow(() => engine.play('mixed'), 'thiếu createStereoPanner không được ném lỗi');
    assert.equal(ctx.oscillators.length, 1);
    assert.equal(ctx.bufferSources.length, 1, 'lớp noise phải vẫn phát');
    assert.equal(ctx.panners.length, 0);
    assert.ok(ctx.oscillators[0].stoppedAt > ctx.oscillators[0].startedAt);
    engine.destroy();
  }

  console.log('PASS games/_shared/audio/tests/engine.test.mjs');
} catch (error) {
  console.error('FAIL games/_shared/audio/tests/engine.test.mjs');
  console.error(error);
  process.exit(1);
} finally {
  globalThis.setInterval = realSetInterval;
  globalThis.clearInterval = realClearInterval;
  if (hadAudioContext) globalThis.AudioContext = originalAudioContext;
  else delete globalThis.AudioContext;
  if (hadWebkitAudioContext) globalThis.webkitAudioContext = originalWebkitAudioContext;
  else delete globalThis.webkitAudioContext;
}
