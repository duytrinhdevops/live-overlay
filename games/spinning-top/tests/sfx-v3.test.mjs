import assert from 'node:assert/strict';
import { SFX_NAMES, createSfx } from '../src/audio/sfx.js';

class FakeParam {
  constructor() {
    this.value = 0;
    this.calls = [];
  }
  setValueAtTime(value, time) { this.calls.push(['set', value, time]); return this; }
  linearRampToValueAtTime(value, time) { this.calls.push(['linear', value, time]); return this; }
  exponentialRampToValueAtTime(value, time) { this.calls.push(['exponential', value, time]); return this; }
}
class FakeSource {
  constructor() {
    this.onended = null;
    this.connectedTo = null;
    this.startedAt = null;
    this.stoppedAt = null;
  }
  connect(dest) { this.connectedTo = dest; return dest; }
  start(time = 0) { this.startedAt = time; }
  stop(time = 0) { this.stoppedAt = time; }
}
class FakeOscillator extends FakeSource {
  constructor() {
    super();
    this.type = 'sine';
    this.frequency = new FakeParam();
  }
}
class FakeGain {
  constructor() {
    this.gain = new FakeParam();
    this.connectedTo = null;
  }
  connect(dest) { this.connectedTo = dest; return dest; }
}
function makeFakeContextClass() {
  const instances = [];
  class FakeAudioContext {
    constructor() {
      instances.push(this);
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.state = 'running';
      this.destination = { kind: 'destination' };
      this.gains = [];
      this.oscillators = [];
    }
    createGain() {
      const gain = new FakeGain();
      this.gains.push(gain);
      return gain;
    }
    createOscillator() {
      const osc = new FakeOscillator();
      this.oscillators.push(osc);
      return osc;
    }
  }
  return { FakeAudioContext, instances };
}
const VOICES = {
  pickup: { count: 3, type: 'triangle', minTotal: 0.2, maxTotal: 0.35 },
  heal: { count: 2, type: 'sine', minTotal: 0.3, maxTotal: 0.5 },
};

assert.deepEqual(SFX_NAMES.slice(-6), ['ko', 'pickup', 'heal', 'giant', 'magnet', 'wall'], 'SFX_NAMES phải kết thúc bằng ko, pickup, heal, giant, magnet, wall');

for (const [name, spec] of Object.entries(VOICES)) {
  const { FakeAudioContext, instances } = makeFakeContextClass();
  let clock = 0;
  const sfx = createSfx({ AudioContextClass: FakeAudioContext, now: () => clock, maxVoices: 4, minGapMs: 100 });

  assert.equal(sfx.play(name), true, `${name} phải phát được trên sfx mới`);
  assert.equal(sfx.voices(), 1, `${name} phải bắt đầu một voice`);
  const ctx = instances[0];
  assert.equal(ctx.oscillators.length, spec.count, `${name} phải có ${spec.count} nốt`);
  assert.deepEqual(
    ctx.oscillators.map((osc) => osc.type),
    new Array(spec.count).fill(spec.type),
    `${name} đúng loại sóng`,
  );
  const freqs = ctx.oscillators.map((osc) => osc.frequency.calls[0][1]);
  for (let i = 1; i < freqs.length; i += 1) {
    assert.ok(freqs[i] > freqs[i - 1], `${name} phải đi lên`);
  }

  let minStart = Infinity;
  let maxStop = 0;
  for (const osc of ctx.oscillators) {
    assert.ok(osc.startedAt >= 0, `${name} start không âm`);
    assert.ok(osc.stoppedAt > osc.startedAt, `${name} stop sau start`);
    assert.ok(osc.stoppedAt - osc.startedAt <= 0.6 + 1e-9, `${name} mỗi node <= 0.6s`);
    assert.ok(osc.stoppedAt <= 0.6 + 1e-9, `${name} node dừng <= 0.6s sau khi bắt đầu`);
    minStart = Math.min(minStart, osc.startedAt);
    maxStop = Math.max(maxStop, osc.stoppedAt);
  }
  const total = maxStop - minStart;
  assert.ok(total >= spec.minTotal && total <= spec.maxTotal, `${name} dài ~${spec.minTotal}-${spec.maxTotal}s`);

  clock = 50;
  const beforeGap = ctx.oscillators.length;
  assert.equal(sfx.play(name), false, `${name} phải chịu minGapMs`);
  assert.equal(sfx.voices(), 1, `${name} bị chặn thì không thêm voice`);
  assert.equal(ctx.oscillators.length, beforeGap, `${name} bị chặn thì không tạo node`);

  clock = 100;
  assert.equal(sfx.play(name), true, `${name} qua minGapMs thì phát lại được`);
  assert.equal(sfx.voices(), 2, `${name} voice thứ hai tính thêm`);

  const capRun = makeFakeContextClass();
  let capClock = 0;
  const capped = createSfx({
    AudioContextClass: capRun.FakeAudioContext,
    now: () => capClock,
    maxVoices: 1,
    minGapMs: 0,
  });
  assert.equal(capped.play(name), true, `${name} phát được khi còn slot`);
  capClock = 1000;
  const capCtx = capRun.instances[0];
  const beforeCap = capCtx.oscillators.length;
  assert.equal(capped.play(name), false, `${name} phải chịu trần maxVoices`);
  assert.equal(capped.play('ko'), false, 'tên khác cũng bị trần maxVoices');
  assert.equal(capCtx.oscillators.length, beforeCap, `${name} đủ trần thì không tạo node`);
  assert.equal(capped.voices(), 1);
}

console.log('sfx-v3 ok');