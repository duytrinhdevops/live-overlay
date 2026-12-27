// Âm thanh mẫu: ánh xạ sự kiện -> file, bộ nạp chịu lỗi, phát mẫu có trần giọng, lùi về âm tổng hợp, âm nền lặp.
import assert from 'node:assert/strict';
import { SAMPLE_FILES, sampleKeyFor, createSampleBank } from '../src/audio/samples.js';
import { createSfx } from '../src/audio/sfx.js';

function makeCtxClass() {
  const log = { sources: [], oscillators: 0, decoded: 0 };
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  class FakeCtx {
    constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; this.sampleRate = 44100; }
    createGain() { return { gain: param(), connect() {} }; }
    createOscillator() { log.oscillators += 1; return { type: '', frequency: param(), connect() {}, start() {}, stop() {}, onended: null }; }
    createBuffer() { return { getChannelData: () => new Float32Array(8) }; }
    createBufferSource() {
      const src = { buffer: null, loop: false, playbackRate: { value: 1 }, started: false, stopped: false, onended: null,
        connect() {}, start() { src.started = true; }, stop() { src.stopped = true; } };
      log.sources.push(src);
      return src;
    }
    decodeAudioData(buf) { log.decoded += 1; return Promise.resolve({ duration: 1, bytes: buf.byteLength }); }
    resume() { return Promise.resolve(); }
  }
  return { FakeCtx, log };
}
const okFetch = (failing = new Set()) => { const calls = []; const fn = async (url) => { calls.push(url); return { ok: !failing.has(url), arrayBuffer: async () => new ArrayBuffer(8) }; }; fn.calls = calls; return fn; };

// 1. Ánh xạ sự kiện -> mẫu
assert.equal(sampleKeyFor('hit', 0.3), 'hit_light');
assert.equal(sampleKeyFor('hit', 0.8), 'hit_heavy');
assert.equal(sampleKeyFor('out', 1), 'ko');
assert.equal(sampleKeyFor('ko', 1), 'hit_heavy');
assert.equal(sampleKeyFor('join', 1), null);
assert.equal(sampleKeyFor('khong-co', 1), null);
for (const name of ['dash', 'shockwave', 'shield', 'boost', 'heal', 'pickup', 'tick', 'go', 'win', 'revive', 'giant', 'magnet']) {
  assert.ok(SAMPLE_FILES[sampleKeyFor(name, 1)], `có mẫu cho ${name}`);
}

// 2. Bộ nạp: tải đủ, chịu lỗi từng file, chỉ tải một lần
{
  const { FakeCtx } = makeCtxClass();
  const fetchFn = okFetch(new Set(['/assets/sfx/win.mp3']));
  const bank = createSampleBank({ fetchFn });
  const ctx = new FakeCtx();
  const n = await bank.load(ctx);
  assert.equal(n, Object.keys(SAMPLE_FILES).length - 1, 'một file lỗi không chặn các file còn lại');
  assert.equal(bank.get('win'), null);
  assert.ok(bank.get('dash') && bank.get('dash').buffer, 'dash đã giải mã');
  assert.equal(bank.get('crowd').loop, true);
  const callsBefore = fetchFn.calls.length;
  await bank.load(ctx);
  assert.equal(fetchFn.calls.length, callsBefore, 'gọi load lần hai không tải lại');
  assert.equal(await createSampleBank({}).load(ctx), 0, 'thiếu fetchFn thì không làm gì');
}

// 3. Phát mẫu thay âm tổng hợp; trần giọng và khoảng cách tối thiểu vẫn áp dụng
{
  const { FakeCtx, log } = makeCtxClass();
  let clock = 0;
  const bank = createSampleBank({ fetchFn: okFetch() });
  const sfx = createSfx({ AudioContextClass: FakeCtx, now: () => clock, samples: bank, maxVoices: 2, minGapMs: 50, rng: () => 0.5 });
  assert.ok((await sfx.loadSamples()) > 10);
  assert.equal(sfx.play('dash'), true);
  assert.equal(log.oscillators, 0, 'dùng mẫu, không dùng bộ dao động');
  const src = log.sources[log.sources.length - 1];
  assert.ok(src.started && src.buffer, 'nguồn đã bắt đầu với buffer');
  assert.ok(src.playbackRate.value >= 0.96 && src.playbackRate.value <= 1.04, 'tốc độ lệch trong +-4%');
  assert.equal(sfx.voices(), 1);
  assert.equal(sfx.play('dash'), false, 'cùng tên trong khoảng cách tối thiểu bị chặn');
  clock += 100;
  assert.equal(sfx.play('shield'), true);
  assert.equal(sfx.voices(), 2);
  clock += 100;
  assert.equal(sfx.play('boost'), false, 'đủ trần 2 giọng');
  src.onended();
  assert.equal(sfx.voices(), 1, 'hết mẫu thì trả lại một giọng');
  clock += 100;
  assert.equal(sfx.play('boost'), true);
  // hit nhẹ/nặng chọn đúng file
  clock += 100; sfx.voices();
}

// 4. Chưa có mẫu thì lùi về âm tổng hợp (kể cả giant/magnet)
{
  const { FakeCtx, log } = makeCtxClass();
  let clock = 0;
  const sfx = createSfx({ AudioContextClass: FakeCtx, now: () => clock, samples: createSampleBank({ fetchFn: okFetch(new Set(Object.values(SAMPLE_FILES).map((e) => '/assets/sfx/' + e.file))) }) });
  await sfx.loadSamples();
  for (const name of ['dash', 'giant', 'magnet', 'hit']) { clock += 100; assert.equal(sfx.play(name, 0.9), true, `${name} vẫn kêu bằng âm tổng hợp`); }
  assert.ok(log.oscillators > 0);
  assert.equal(log.sources.filter((s) => s.started).length, 0, 'không có mẫu nào được phát');
  assert.equal(await createSfx({ AudioContextClass: FakeCtx }).loadSamples(), 0, 'không có samples thì loadSamples trả 0');
}

// 5. Âm nền: một vòng lặp duy nhất, bật/tắt gọn, không tính vào số giọng
{
  const { FakeCtx, log } = makeCtxClass();
  const sfx = createSfx({ AudioContextClass: FakeCtx, samples: createSampleBank({ fetchFn: okFetch() }) });
  await sfx.loadSamples();
  sfx.setAmbience(true);
  sfx.setAmbience(true);
  const loops = log.sources.filter((s) => s.loop);
  assert.equal(loops.length, 1, 'chỉ một vòng lặp nền');
  assert.ok(loops[0].started);
  assert.equal(sfx.voices(), 0, 'âm nền không chiếm giọng');
  sfx.setAmbience(false);
  assert.ok(loops[0].stopped, 'tắt thì dừng nguồn nền');
  sfx.setAmbience(true);
  assert.equal(log.sources.filter((s) => s.loop).length, 2, 'bật lại tạo vòng lặp mới');
  // bật trước khi mẫu tải xong: tải xong thì tự bật
  const fresh = makeCtxClass();
  const late = createSfx({ AudioContextClass: fresh.FakeCtx, samples: createSampleBank({ fetchFn: okFetch() }) });
  late.setAmbience(true);
  assert.equal(fresh.log.sources.length, 0, 'chưa có mẫu thì chưa phát');
  await late.loadSamples();
  assert.equal(fresh.log.sources.filter((s) => s.loop && s.started).length, 1, 'tải xong thì nền tự vang');
}
// 6. Ngân sách riêng cho va chạm: 3 tiếng 'hit' đồng thời là tối đa, các âm quan trọng vẫn còn giọng
{
  const { FakeCtx, log } = makeCtxClass();
  let clock = 0;
  const sfx = createSfx({ AudioContextClass: FakeCtx, now: () => clock, samples: createSampleBank({ fetchFn: okFetch() }), maxVoices: 6, minGapMs: 10, maxHitVoices: 3, rng: () => 0.5 });
  await sfx.loadSamples();
  const results = [];
  for (let i = 0; i < 5; i += 1) { clock += 50; results.push(sfx.play('hit', 0.9)); }
  assert.deepEqual(results, [true, true, true, false, false], 'chỉ 3 tiếng va chạm cùng lúc');
  assert.equal(sfx.voices(), 3);
  clock += 50; assert.equal(sfx.play('shockwave'), true, 'âm quan trọng vẫn phát được');
  clock += 50; assert.equal(sfx.play('ko'), true);
  // một tiếng va chạm kết thúc thì nhường chỗ cho tiếng mới
  const hitSources = log.sources.slice(0, 3);
  hitSources[0].onended();
  clock += 50; assert.equal(sfx.play('hit', 0.9), true, 'hết một tiếng thì phát được tiếng mới');
}
console.log('sfx-samples ok');
