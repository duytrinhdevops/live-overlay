import assert from 'node:assert/strict';
import { SFX_NAMES, createSfx } from '../src/audio/sfx.js';
import { LIMITS } from '../src/core/config.js';

const EXPECTED_NAMES = ['hit', 'out', 'dash', 'shockwave', 'shield', 'boost', 'revive', 'join', 'tick', 'go', 'win', 'ko', 'pickup', 'heal', 'giant', 'magnet', 'wall'];

class FakeParam {
  constructor(value = 0) {
    this.value = value;
    this.calls = [];
  }

  setValueAtTime(value, time) {
    this.calls.push(['set', value, time]);
    this.value = value;
    return this;
  }

  linearRampToValueAtTime(value, time) {
    this.calls.push(['linear', value, time]);
    this.value = value;
    return this;
  }

  exponentialRampToValueAtTime(value, time) {
    this.calls.push(['exponential', value, time]);
    this.value = value;
    return this;
  }
}

class FakeSource {
  constructor() {
    this.onended = null;
    this.connectedTo = null;
    this.startedAt = null;
    this.stoppedAt = null;
  }

  connect(dest) {
    this.connectedTo = dest;
    return dest;
  }

  disconnect() {}

  start(time = 0) {
    this.startedAt = time;
  }

  stop(time = 0) {
    this.stoppedAt = time;
  }
}

class FakeOscillator extends FakeSource {
  constructor() {
    super();
    this.type = 'sine';
    this.frequency = new FakeParam(440);
  }
}

class FakeBufferSource extends FakeSource {
  constructor() {
    super();
    this.buffer = null;
  }
}

class FakeGain {
  constructor() {
    this.gain = new FakeParam(1);
    this.connectedTo = null;
  }

  connect(dest) {
    this.connectedTo = dest;
    return dest;
  }

  disconnect() {}
}

function makeFakeContextClass(options = {}) {
  const instances = [];

  class FakeAudioContext {
    constructor() {
      instances.push(this);
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.state = options.suspended ? 'suspended' : 'running';
      this.destination = { kind: 'destination' };
      this.gains = [];
      this.oscillators = [];
      this.bufferSources = [];
      this.createdBuffers = [];
      this.resumeCalls = 0;
      if (options.missingResume) {
        this.resume = undefined;
      } else if (options.resume) {
        this.resume = () => {
          this.resumeCalls += 1;
          return options.resume.call(this);
        };
      }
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

    createBuffer(channels, length, sampleRate) {
      assert.equal(channels, 1);
      assert.ok(length >= 1, 'độ dài buffer noise phải >= 1');
      assert.ok(sampleRate > 0, 'sampleRate phải dương');
      const channelsData = [new Float32Array(length)];
      const buffer = {
        length,
        sampleRate,
        getChannelData: (channel) => channelsData[channel],
      };
      this.createdBuffers.push(buffer);
      return buffer;
    }

    createBufferSource() {
      const source = new FakeBufferSource();
      this.bufferSources.push(source);
      return source;
    }

    resume() {
      this.resumeCalls += 1;
      this.state = 'running';
      return Promise.resolve();
    }
  }

  return { FakeAudioContext, instances };
}

function sourceRange(ctx) {
  return { oscStart: ctx.oscillators.length, bufStart: ctx.bufferSources.length };
}

function endVoiceBetween(ctx, startMark, endMark) {
  const sources = [
    ...ctx.oscillators.slice(startMark.oscStart, endMark.oscStart),
    ...ctx.bufferSources.slice(startMark.bufStart, endMark.bufStart),
  ];
  assert.ok(sources.length > 0, 'voice phải có ít nhất một node nguồn');
  for (const source of sources) {
    if (typeof source.onended === 'function') source.onended();
  }
}

async function main() {
  assert.deepEqual(SFX_NAMES, EXPECTED_NAMES, 'SFX_NAMES phải khớp hợp đồng');

  // 1. Không có AudioContextClass (Node) -> mọi thao tác no-op, play luôn false.
  {
    const sfx = createSfx({ AudioContextClass: null, now: () => 0 });
    assert.equal(sfx.play('tick'), false);
    assert.equal(sfx.play('hit', 0.5), false);
    assert.equal(sfx.play('khong-co'), false);
    assert.equal(sfx.voices(), 0);
    assert.doesNotThrow(() => sfx.unlock());
    assert.doesNotThrow(() => sfx.setVolume(0.8));
    assert.equal(sfx.voices(), 0);

    const omitted = createSfx();
    assert.equal(omitted.play('tick'), false);
    assert.doesNotThrow(() => omitted.unlock());
    assert.equal(omitted.voices(), 0);
  }

  // 2. Tên sai false; mọi tên hợp lệ phát được; mọi âm <= 0.6s; context chỉ tạo một lần.
  {
    const { FakeAudioContext, instances } = makeFakeContextClass();
    let clock = 0;
    const sfx = createSfx({
      AudioContextClass: FakeAudioContext,
      now: () => clock,
      maxVoices: SFX_NAMES.length,
    });

    assert.equal(sfx.play('khong-co'), false);
    assert.equal(instances.length, 0, 'tên sai không được tạo context');

    clock += 1000;
    assert.equal(sfx.play(SFX_NAMES[0]), true);
    assert.equal(instances.length, 1);
    const ctx = instances[0];
    assert.ok(ctx.gains.length >= 2, 'có master gain và gain cho voice đầu tiên');
    assert.equal(ctx.gains[0].gain.value, 0.5, 'volume mặc định 0.5');
    assert.equal(ctx.gains[0].connectedTo, ctx.destination, 'master nối tới destination');

    for (const name of SFX_NAMES.slice(1)) {
      clock += 1000;
      assert.equal(sfx.play(name), true, `phải phát được ${name}`);
    }
    assert.equal(instances.length, 1, 'context chỉ được tạo một lần');
    assert.equal(sfx.voices(), SFX_NAMES.length);

    const allSources = [...ctx.oscillators, ...ctx.bufferSources];
    assert.ok(allSources.length >= SFX_NAMES.length, 'mỗi âm phải tạo node nguồn');
    for (const source of allSources) {
      assert.equal(typeof source.onended, 'function', 'nguồn phải gắn onended');
      assert.ok(Number.isFinite(source.startedAt), 'nguồn phải được start');
      assert.ok(Number.isFinite(source.stoppedAt), 'nguồn phải được stop');
      assert.ok(source.stoppedAt > source.startedAt, 'stop phải sau start');
      assert.ok(source.stoppedAt - source.startedAt <= 0.6 + 1e-9, 'mỗi âm <= 0.6s');
      assert.ok(source.stoppedAt <= 0.6 + 1e-9, 'không âm nào kéo dài quá 0.6s');
      if (source.frequency) {
        assert.ok(source.frequency.calls.length > 0, 'oscillator phải đặt tần số');
      }
    }

    const voiceGains = ctx.gains.slice(1);
    assert.equal(voiceGains.length, allSources.length, 'mỗi nguồn có gain riêng');
    for (const gain of voiceGains) {
      assert.deepEqual(
        gain.gain.calls.map((call) => call[0]),
        ['set', 'linear', 'exponential'],
        'envelope có attack rồi release',
      );
      assert.equal(gain.connectedTo, ctx.gains[0], 'gain tiếng nối vào master');
    }
    for (const source of allSources) {
      assert.ok(voiceGains.includes(source.connectedTo), 'nguồn nối vào gain tiếng');
      source.onended();
    }
    assert.equal(sfx.voices(), 0, 'kết thúc hết nguồn thì hết voice');
  }

  // 3. Cùng tên trong minGapMs false; qua thời gian thì phát lại được.
  {
    const { FakeAudioContext, instances } = makeFakeContextClass();
    let clock = 1000;
    const sfx = createSfx({
      AudioContextClass: FakeAudioContext,
      now: () => clock,
      minGapMs: 60,
      maxVoices: 8,
    });

    assert.equal(sfx.play('tick'), true);
    assert.equal(sfx.voices(), 1);
    clock = 1059;
    assert.equal(sfx.play('tick'), false);
    assert.equal(sfx.voices(), 1, 'bị chặn thì không tạo voice');
    assert.equal(instances[0].oscillators.length, 1, 'bị chặn thì không tạo node');
    clock = 1060;
    assert.equal(sfx.play('tick'), true);
    assert.equal(sfx.voices(), 2);
  }

  // 4. Trần maxVoices; kết thúc một voice giải phóng chỗ.
  {
    const { FakeAudioContext, instances } = makeFakeContextClass();
    let clock = 0;
    const sfx = createSfx({
      AudioContextClass: FakeAudioContext,
      now: () => clock,
      maxVoices: 2,
      minGapMs: 0,
    });

    const firstStart = { oscStart: 0, bufStart: 0 };
    assert.equal(sfx.play('tick'), true);
    const ctx = instances[0];
    const firstEnd = sourceRange(ctx);

    clock = 1000;
    assert.equal(sfx.play('go'), true);
    const secondEnd = sourceRange(ctx);
    assert.equal(sfx.voices(), 2);

    clock = 2000;
    const before = [ctx.oscillators.length, ctx.bufferSources.length, ctx.gains.length];
    assert.equal(sfx.play('win'), false, 'đủ trần thì không phát');
    assert.deepEqual(
      [ctx.oscillators.length, ctx.bufferSources.length, ctx.gains.length],
      before,
      'đủ trần thì không tạo node',
    );
    assert.equal(sfx.voices(), 2);

    endVoiceBetween(ctx, firstStart, firstEnd);
    assert.equal(sfx.voices(), 1, 'kết thúc một voice phải giảm bộ đếm');

    clock = 3000;
    assert.equal(sfx.play('win'), true, 'giải phóng chỗ thì phát được');
    assert.equal(sfx.voices(), 2);

    endVoiceBetween(ctx, firstEnd, secondEnd);
    assert.equal(sfx.voices(), 1);
  }

  // 5. volume 0 -> play false, không tạo node; setVolume kẹp [0,1].
  {
    const { FakeAudioContext, instances } = makeFakeContextClass();
    let clock = 0;
    const sfx = createSfx({
      AudioContextClass: FakeAudioContext,
      now: () => clock,
      volume: 0,
      minGapMs: 0,
    });

    assert.equal(sfx.play('tick'), false);
    assert.equal(instances.length, 0, 'volume 0 không tạo context/node');
    assert.equal(sfx.voices(), 0);

    sfx.unlock();
    assert.equal(instances.length, 1);
    const ctx = instances[0];
    assert.equal(ctx.gains.length, 1, 'chỉ có master gain');
    assert.equal(ctx.gains[0].gain.value, 0);

    sfx.setVolume(5);
    assert.equal(ctx.gains[0].gain.value, 1, 'setVolume(5) kẹp thành 1');
    sfx.setVolume(-2);
    assert.equal(ctx.gains[0].gain.value, 0, 'setVolume âm kẹp thành 0');

    const nodesBefore = ctx.oscillators.length + ctx.bufferSources.length + ctx.gains.length;
    assert.equal(sfx.play('go'), false);
    assert.equal(
      ctx.oscillators.length + ctx.bufferSources.length + ctx.gains.length,
      nodesBefore,
      'volume 0 không tạo node khi phát',
    );

    clock += 1000;
    sfx.setVolume(0.25);
    assert.equal(ctx.gains[0].gain.value, 0.25);
    assert.equal(sfx.play('go'), true);
    assert.equal(sfx.voices(), 1);
  }

  // 6. unlock() resume context suspended, không ném lỗi khi resume reject/thiếu.
  {
    const { FakeAudioContext, instances } = makeFakeContextClass({ suspended: true });
    const sfx = createSfx({ AudioContextClass: FakeAudioContext });
    assert.equal(instances.length, 0, 'chưa gọi thì chưa tạo context');
    sfx.unlock();
    assert.equal(instances.length, 1);
    const ctx = instances[0];
    assert.equal(ctx.resumeCalls, 1, 'phải gọi resume khi suspended');
    assert.equal(ctx.state, 'running');
    sfx.unlock();
    assert.equal(ctx.resumeCalls, 1, 'đang chạy thì không resume lại');
    assert.equal(instances.length, 1);
  }

  {
    const { FakeAudioContext, instances } = makeFakeContextClass({
      suspended: true,
      resume: () => Promise.reject(new Error('autoplay bị chặn')),
    });
    const sfx = createSfx({ AudioContextClass: FakeAudioContext });
    assert.doesNotThrow(() => sfx.unlock());
    assert.equal(instances[0].resumeCalls, 1);
    await Promise.resolve();
    await Promise.resolve();
  }

  {
    const { FakeAudioContext, instances } = makeFakeContextClass({ suspended: true, missingResume: true });
    const sfx = createSfx({ AudioContextClass: FakeAudioContext });
    assert.doesNotThrow(() => sfx.unlock());
    assert.equal(instances.length, 1);
    assert.equal(instances[0].state, 'suspended');
  }

  // 7. power đổi cao độ hit; mặc định maxVoices lấy từ LIMITS.
  {
    const { FakeAudioContext, instances } = makeFakeContextClass();
    let clock = 0;
    const sfx = createSfx({
      AudioContextClass: FakeAudioContext,
      now: () => clock,
      minGapMs: 0,
      maxVoices: 20,
    });
    assert.equal(sfx.play('hit', 0), true);
    clock += 10;
    assert.equal(sfx.play('hit', 1), true);
    const ctx = instances[0];
    const lowFreq = ctx.oscillators[0].frequency.calls[0][1];
    const highFreq = ctx.oscillators[1].frequency.calls[0][1];
    assert.ok(lowFreq >= 180 && lowFreq <= 320, 'hit power 0 trong dải 180-320Hz');
    assert.ok(highFreq > lowFreq, 'power cao thì hit cao hơn');
  }

  {
    const { FakeAudioContext } = makeFakeContextClass();
    let clock = 0;
    const sfx = createSfx({ AudioContextClass: FakeAudioContext, now: () => clock });
    for (let i = 0; i < LIMITS.maxVoices; i += 1) {
      assert.equal(sfx.play(SFX_NAMES[i]), true, `voice mặc định ${i + 1}`);
    }
    assert.equal(sfx.voices(), LIMITS.maxVoices);
    clock += 10000;
    assert.equal(sfx.play(SFX_NAMES[LIMITS.maxVoices]), false, 'vượt maxVoices mặc định phải false');
  }

  // 8. Âm KO: cú đập nặng, chịu trần giọng/khoảng cách, node dừng <= 0.6s.
  assert.equal(SFX_NAMES[SFX_NAMES.indexOf('ko') + 1], 'pickup', 'SFX_NAMES: pickup đứng ngay sau ko');
  {
    const { FakeAudioContext, instances } = makeFakeContextClass();
    let clock = 0;
    const sfx = createSfx({
      AudioContextClass: FakeAudioContext,
      now: () => clock,
      maxVoices: 2,
      minGapMs: 120,
    });

    assert.equal(sfx.play('ko'), true, 'ko phải phát được');
    assert.equal(sfx.voices(), 1, 'ko tính vào số voice');
    const ctx = instances[0];
    assert.equal(ctx.oscillators.length, 1, 'ko có một sine');
    assert.equal(ctx.bufferSources.length, 1, 'ko có nhiễu ngắn');
    assert.equal(ctx.oscillators[0].type, 'sine');
    const koFreq = ctx.oscillators[0].frequency.calls;
    assert.equal(koFreq[0][1], 140, 'ko bắt đầu ở 140Hz');
    assert.equal(koFreq[1][1], 45, 'ko hạ xuống 45Hz');

    clock = 60;
    const beforeGap = [ctx.oscillators.length, ctx.bufferSources.length, ctx.gains.length];
    assert.equal(sfx.play('ko'), false, 'ko chịu khoảng cách tối thiểu');
    assert.deepEqual(
      [ctx.oscillators.length, ctx.bufferSources.length, ctx.gains.length],
      beforeGap,
      'trong khoảng cách không tạo node',
    );
    assert.equal(sfx.voices(), 1);

    clock = 120;
    assert.equal(sfx.play('ko'), true, 'qua khoảng cách thì phát lại được');
    assert.equal(sfx.voices(), 2, 'ko thứ hai tính thêm một voice');
    for (const source of [...ctx.oscillators, ...ctx.bufferSources]) {
      assert.ok(source.stoppedAt > source.startedAt, 'node ko phải stop sau start');
      assert.ok(source.stoppedAt - source.startedAt <= 0.6 + 1e-9, 'node ko dừng <= 0.6s sau start');
    }

    clock = 1000;
    const beforeCap = [ctx.oscillators.length, ctx.bufferSources.length, ctx.gains.length];
    assert.equal(sfx.play('win'), false, 'ko chiếm slot trần giọng như mọi âm');
    assert.deepEqual(
      [ctx.oscillators.length, ctx.bufferSources.length, ctx.gains.length],
      beforeCap,
      'đủ trần giọng thì không tạo node',
    );
    assert.equal(sfx.voices(), 2);
  }

}

await main();
