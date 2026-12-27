import assert from 'node:assert/strict';
import { createSfx } from '../sfx.js';

const VALID_NAMES = [
  'blip', 'join', 'coin', 'boost', 'trap', 'boom', 'hit',
  'win', 'lose', 'horn', 'countdown', 'levelup', 'freeze', 'laser',
];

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
}

class FakeNode {
  constructor(kind) {
    this.kind = kind;
    this.type = '';
    this.frequency = new FakeParam(440);
    this.gain = new FakeParam(1);
    this.pan = new FakeParam(0);
    this.connections = [];
    this.startedAt = null;
    this.stoppedAt = null;
    this.onended = null;
  }

  connect(target) {
    this.connections.push(target);
    return target;
  }

  start(time) {
    this.startedAt = time;
  }

  stop(time) {
    this.stoppedAt = time;
  }

  end() {
    if (typeof this.onended === 'function') this.onended();
  }
}

class FakeAudioContext {
  constructor() {
    this.destination = new FakeNode('destination');
    this.currentTime = 0;
    this.state = 'suspended';
    this.oscillators = [];
    this.gains = [];
    this.panners = [];
    this.resumeCalls = 0;
    this.closeCalls = 0;
  }

  createOscillator() {
    const node = new FakeNode('oscillator');
    this.oscillators.push(node);
    return node;
  }

  createGain() {
    const node = new FakeNode('gain');
    this.gains.push(node);
    return node;
  }

  createStereoPanner() {
    const node = new FakeNode('panner');
    this.panners.push(node);
    return node;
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

function makeRecordingContext() {
  const instances = [];
  class RecordingAudioContext extends FakeAudioContext {
    constructor() {
      super();
      instances.push(this);
    }
  }
  return { RecordingAudioContext, instances };
}

function restoreGlobal(name, value) {
  if (value === undefined) delete globalThis[name];
  else globalThis[name] = value;
}

const originalAudioContext = globalThis.AudioContext;
const originalWebkitAudioContext = globalThis.webkitAudioContext;

try {
  delete globalThis.AudioContext;
  delete globalThis.webkitAudioContext;

  const silent = createSfx();
  assert.equal(silent.isMuted(), false);
  assert.doesNotThrow(() => silent.unlock());
  for (const name of VALID_NAMES) {
    assert.doesNotThrow(() => silent.play(name));
  }
  assert.doesNotThrow(() => silent.play('khong-co'));
  assert.doesNotThrow(() => silent.setMuted(true));
  assert.equal(silent.isMuted(), true);
  assert.doesNotThrow(() => silent.setMuted(false));
  assert.doesNotThrow(() => silent.destroy());
  assert.doesNotThrow(() => silent.play('blip'));

  const first = makeRecordingContext();
  globalThis.AudioContext = first.RecordingAudioContext;
  const sfx = createSfx();
  sfx.unlock();
  sfx.unlock();
  assert.equal(first.instances.length, 1, 'unlock chỉ được tạo AudioContext một lần');
  const context = first.instances[0];
  assert.ok(context.resumeCalls >= 1, 'unlock phải gọi resume');

  for (const name of VALID_NAMES) {
    const before = context.oscillators.length;
    sfx.play(name);
    assert.ok(context.oscillators.length > before, `play('${name}') phải tạo ít nhất một oscillator`);
  }

  const beforeUnknown = context.oscillators.length;
  sfx.play('ten-la');
  assert.equal(context.oscillators.length, beforeUnknown, 'tên lạ không được tạo node');

  sfx.setMuted(true);
  assert.equal(sfx.isMuted(), true);
  sfx.play('blip');
  assert.equal(context.oscillators.length, beforeUnknown, 'đang tắt tiếng thì play phải là no-op');
  sfx.setMuted(false);
  assert.equal(sfx.isMuted(), false);

  const pannersBefore = context.panners.length;
  sfx.play('blip', { pan: 0.5, rate: 2, gain: 0.5 });
  assert.equal(context.panners.length, pannersBefore + 1, 'play phải dùng StereoPannerNode khi có');
  assert.equal(context.panners[context.panners.length - 1].pan.value, 0.5);
  assert.equal(context.oscillators[context.oscillators.length - 1].frequency.events[0].value, 2400, 'rate phải nhân tần số');

  const beforeDestroy = context.oscillators.length;
  sfx.destroy();
  assert.equal(context.closeCalls, 1, 'destroy phải đóng AudioContext');
  sfx.destroy();
  assert.equal(context.closeCalls, 1, 'gọi destroy lần nữa không được đóng lặp');
  sfx.play('blip');
  assert.equal(context.oscillators.length, beforeDestroy, 'play sau destroy phải là no-op');
  sfx.unlock();
  assert.equal(first.instances.length, 1, 'unlock sau destroy không được tạo lại context');

  const second = makeRecordingContext();
  globalThis.AudioContext = second.RecordingAudioContext;
  const limited = createSfx();
  limited.unlock();
  const limitContext = second.instances[0];
  for (let index = 0; index < 16; index += 1) limited.play('blip');
  assert.equal(limitContext.oscillators.length, 16, 'phải phát đủ 16 âm đồng thời');
  limited.play('blip');
  assert.equal(limitContext.oscillators.length, 16, 'âm thứ 17 phải bị bỏ');
  limited.play('win');
  assert.equal(limitContext.oscillators.length, 16, 'âm nhiều nốt khi đã đủ 16 cũng phải bị bỏ');

  for (const oscillator of limitContext.oscillators) oscillator.end();
  limited.play('blip');
  assert.equal(limitContext.oscillators.length, 17, 'onended phải giải phóng suất âm');
  limited.destroy();

  console.log('PASS games/_shared/tests/sfx.test.mjs');
} catch (error) {
  console.error('FAIL games/_shared/tests/sfx.test.mjs');
  console.error(error);
  process.exit(1);
} finally {
  restoreGlobal('AudioContext', originalAudioContext);
  restoreGlobal('webkitAudioContext', originalWebkitAudioContext);
}
