import assert from 'node:assert/strict';
import { COLORS, LIMITS, SHOCKWAVE_RADIUS } from '../src/core/config.js';
import { createFx } from '../src/render/fx.js';

// rng tất định để kết quả test lặp lại được.
function createRng(seed = 123456789) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Context giả ghi lại mọi lời gọi và phép gán thuộc tính Canvas 2D.
function createRecordingContext() {
  const calls = [];
  const propertySets = [];
  const state = {
    globalAlpha: 0.5,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  };
  const ctx = new Proxy({}, {
    get(target, property) {
      if (property in state) return state[property];
      return (...args) => {
        calls.push({ method: property, args });
      };
    },
    set(target, property, value) {
      state[property] = value;
      propertySets.push({ property, value });
      return true;
    },
  });
  return { ctx, calls, propertySets, state };
}

function arcRadii(calls) {
  return calls.filter((call) => call.method === 'arc').map((call) => call.args[2]);
}

function drawCalls(calls) {
  return calls.filter((call) => call.method !== 'save' && call.method !== 'restore');
}

const HIT = { type: 'hit', x: 300, y: 400, power: 1 };
const OUT = { type: 'out', x: 320, y: 420, hue: 210, reason: 'ring' };
const DASH = { type: 'dash', x: 360, y: 600 };
const SHOCK = { type: 'shockwave', x: 360, y: 600, radius: SHOCKWAVE_RADIUS, hits: 2 };
const SHIELD = { type: 'shield', x: 360, y: 600 };
const BOOST = { type: 'boost', x: 360, y: 600 };
const REVIVE = { type: 'revive', x: 300, y: 500, via: 'follow' };
const WIN = { type: 'win', x: 360, y: 600 };

// 1. Mặc định dùng LIMITS.maxParticles và không bao giờ vượt trần.
{
  const fx = createFx({ rng: createRng(1) });
  assert.equal(fx.count(), 0);
  for (let i = 0; i < 20; i += 1) fx.emit(WIN);
  assert.equal(fx.count(), LIMITS.maxParticles);
}

// 2. Mỗi loại emit đúng số hạt mong đợi.
{
  const expectations = [
    ['hit', HIT, 20],
    ['out', OUT, 40],
    ['dash', DASH, 14],
    ['shockwave', SHOCK, 19],
    ['shield', SHIELD, 1],
    ['boost', BOOST, 6],
    ['revive', REVIVE, 16],
    ['win', WIN, 80],
  ];
  for (const [label, event, expected] of expectations) {
    const fx = createFx({ max: 100, rng: createRng(11) });
    fx.emit(event);
    assert.equal(fx.count(), expected, `emit ${label}`);
  }
}

// 3. join/tick/go và loại lạ bị bỏ qua.
{
  const fx = createFx({ max: 50, rng: createRng(2) });
  for (const event of [
    { type: 'join', userId: 'u1' },
    { type: 'tick', n: 3 },
    { type: 'go' },
    { type: 'unknown' },
    {},
  ]) {
    fx.emit(event);
  }
  assert.equal(fx.count(), 0);
}
// 4. hit: số hạt tăng theo power, luôn trong khoảng 8..20.
{
  function hitCount(power) {
    const fx = createFx({ max: 20, rng: createRng(3) });
    fx.emit({ type: 'hit', x: 100, y: 200, power });
    return fx.count();
  }
  const strong = hitCount(1);
  const weak = hitCount(0.1);
  assert.ok(strong > weak, 'power 1 nhiều hạt hơn power 0.1');
  assert.ok(strong >= 8 && strong <= 20);
  assert.ok(weak >= 8 && weak <= 20);
  assert.equal(hitCount(0), 8);
  assert.equal(hitCount(5), 20);
}

// 5. Mọi loại tôn trọng trần max, kể cả khi chỉ còn 1 chỗ.
{
  const events = [HIT, OUT, DASH, SHOCK, SHIELD, BOOST, REVIVE, WIN];
  for (const event of events) {
    const fx = createFx({ max: 7, rng: createRng(4) });
    fx.emit(event);
    assert.ok(fx.count() > 0);
    assert.ok(fx.count() <= 7);
  }
  const single = createFx({ max: 1, rng: createRng(4) });
  single.emit(SHOCK);
  assert.equal(single.count(), 1);
  const { ctx, calls } = createRecordingContext();
  single.update(0.1);
  single.draw(ctx);
  assert.ok(calls.some((call) => call.method === 'stroke'), 'vòng sóng vẫn được vẽ khi chỉ còn 1 chỗ');
}

// 6. 10000 lần emit không bao giờ vượt max.
{
  const max = 120;
  const fx = createFx({ max, rng: createRng(7) });
  const events = [HIT, OUT, DASH, SHOCK, SHIELD, BOOST, REVIVE, WIN];
  for (let i = 0; i < 10000; i += 1) {
    fx.emit(events[i % events.length]);
    assert.ok(fx.count() <= max);
  }
  assert.equal(fx.count(), max);
}

// 7. update đủ lâu thì mọi hạt hết hạn; reset xoá sạch và dùng lại được.
{
  const fx = createFx({ max: 300, rng: createRng(8) });
  const events = [HIT, OUT, DASH, SHOCK, SHIELD, BOOST, REVIVE, WIN];
  for (const event of events) fx.emit(event);
  assert.ok(fx.count() > 0);
  for (let i = 0; i < 100; i += 1) fx.update(0.1);
  assert.equal(fx.count(), 0);

  for (const event of events) fx.emit(event);
  assert.ok(fx.count() > 0);
  fx.reset();
  assert.equal(fx.count(), 0);
  fx.emit(HIT);
  assert.equal(fx.count(), 20);
}
// 8. Pháo hoa tắt sau 1 giây, confetti còn bay rồi tắt.
{
  const fx = createFx({ max: 100, rng: createRng(9) });
  fx.emit(WIN);
  for (let i = 0; i < 10; i += 1) fx.update(0.1);
  assert.equal(fx.count(), 32, 'confetti còn bay sau 1 giây');
  for (let i = 0; i < 20; i += 1) fx.update(0.1);
  assert.equal(fx.count(), 0, 'confetti tắt sau khoảng 3 giây');
}

// 9. update chịu được dt 0/âm/NaN và chặn dt rất lớn về 0.1.
{
  const fx = createFx({ max: 50, rng: createRng(10) });
  fx.emit(SHOCK);
  const before = fx.count();
  for (const dt of [0, -1, NaN, undefined, 'abc']) {
    assert.doesNotThrow(() => fx.update(dt));
    assert.equal(fx.count(), before);
  }

  const big = createFx({ max: 50, rng: createRng(10) });
  big.emit(SHOCK);
  big.update(1e6);
  const bigCtx = createRecordingContext();
  big.draw(bigCtx.ctx);
  const bigRadius = Math.max(...arcRadii(bigCtx.calls));

  const small = createFx({ max: 50, rng: createRng(10) });
  small.emit(SHOCK);
  small.update(0.1);
  const smallCtx = createRecordingContext();
  small.draw(smallCtx.ctx);
  const smallRadius = Math.max(...arcRadii(smallCtx.calls));

  assert.ok(smallRadius > 0 && smallRadius <= SHOCKWAVE_RADIUS);
  assert.equal(bigRadius, smallRadius, 'dt lớn bị chặn về đúng 0.1');
}

// 10. draw trên pool rỗng không vẽ gì.
{
  const fx = createFx({ max: 20, rng: createRng(12) });
  const rec = createRecordingContext();
  fx.draw(rec.ctx);
  assert.equal(drawCalls(rec.calls).length, 0);
  assert.equal(rec.propertySets.length, 0);

  fx.emit(HIT);
  fx.reset();
  const after = createRecordingContext();
  fx.draw(after.ctx);
  assert.equal(drawCalls(after.calls).length, 0);
}

// 11. draw có hạt gọi đủ fillRect/fill/stroke, hạt mờ dần và trả globalAlpha về 1.
{
  let rngCalls = 0;
  const baseRng = createRng(13);
  const fx = createFx({
    max: 300,
    rng: () => {
      rngCalls += 1;
      return baseRng();
    },
  });
  for (const event of [HIT, OUT, DASH, SHOCK, SHIELD, BOOST, REVIVE, WIN]) fx.emit(event);
  fx.update(0.1);
  const rngBeforeDraw = rngCalls;
  const countBeforeDraw = fx.count();
  const rec = createRecordingContext();
  fx.draw(rec.ctx);

  assert.equal(rec.state.globalAlpha, 1, 'draw phải trả globalAlpha về 1');
  assert.equal(rngCalls, rngBeforeDraw, 'draw không dùng rng');
  assert.equal(fx.count(), countBeforeDraw, 'draw không đổi số hạt');
  assert.ok(rec.calls.some((call) => call.method === 'fillRect'), 'có confetti');
  assert.ok(rec.calls.some((call) => call.method === 'fill'), 'có chấm tròn');
  assert.ok(rec.calls.some((call) => call.method === 'stroke'), 'có vòng');
  assert.ok(rec.calls.some((call) => call.method === 'beginPath'));
  assert.ok(rec.propertySets.some((set) => set.property === 'fillStyle'));
  assert.ok(rec.propertySets.some((set) => set.property === 'strokeStyle'));
  assert.ok(
    rec.propertySets.some((set) => set.property === 'globalAlpha' && set.value < 1 && set.value > 0),
    'có hạt mờ dần',
  );
  assert.equal(rec.propertySets.some((set) => set.property === 'shadowBlur'), false, 'không dùng shadowBlur');
  assert.equal(
    rec.calls.some((call) => call.method === 'createLinearGradient' || call.method === 'createRadialGradient'),
    false,
    'không tạo gradient',
  );
}
// 12. Màu đặc trưng: out dùng hsl(hue,90%,60%), win chỉ dùng 4 màu confetti.
{
  const outFx = createFx({ max: 100, rng: createRng(14) });
  outFx.emit({ type: 'out', x: 200, y: 300, hue: 210 });
  const outRec = createRecordingContext();
  outFx.draw(outRec.ctx);
  assert.ok(outRec.propertySets.some((set) => set.value === 'hsl(210,90%,60%)'), 'out dùng màu hue');
  assert.ok(outRec.calls.some((call) => call.method === 'stroke'), 'out có vòng nở');
  assert.ok(outRec.calls.some((call) => call.method === 'fill'), 'out có hạt màu');

  const winFx = createFx({ max: 100, rng: createRng(15) });
  winFx.emit(WIN);
  const winRec = createRecordingContext();
  winFx.draw(winRec.ctx);
  const palette = [COLORS.primary, COLORS.secondary, '#ffd84d', COLORS.text];
  const styles = winRec.propertySets.filter((set) => set.property === 'fillStyle').map((set) => set.value);
  assert.ok(styles.length > 0);
  assert.ok(styles.every((style) => palette.includes(style)), 'confetti chỉ dùng 4 màu');
  for (const color of palette) assert.ok(styles.includes(color), `confetti có màu ${color}`);
  assert.ok(winRec.calls.some((call) => call.method === 'fillRect'));
  assert.equal(winRec.calls.some((call) => call.method === 'stroke'), false, 'win không có vòng');
}

// 13. Dash vẽ 8 chấm kéo dài và 6 vạch đuôi sáng, không dùng rng và tắt nhanh.
{
  let rngCalls = 0;
  const baseRng = createRng(16);
  const fx = createFx({
    max: 20,
    rng: () => {
      rngCalls += 1;
      return baseRng();
    },
  });
  fx.emit(DASH);
  assert.equal(fx.count(), 14);
  assert.equal(rngCalls, 0, 'dash không dùng rng');
  const rec = createRecordingContext();
  fx.draw(rec.ctx);
  assert.equal(rec.calls.filter((call) => call.method === 'fill').length, 8, 'dash vẽ 8 chấm');
  assert.equal(rec.calls.filter((call) => call.method === 'stroke').length, 6, 'dash vẽ 6 vạch đuôi sáng');
  assert.equal(rec.state.globalAlpha, 1);
  for (let i = 0; i < 6; i += 1) fx.update(0.1);
  assert.equal(fx.count(), 0, 'dash tắt nhanh');
}

// 14. Khiên là một vòng cyan ngắn.
{
  const fx = createFx({ max: 10, rng: createRng(17) });
  fx.emit(SHIELD);
  fx.update(0.1);
  const rec = createRecordingContext();
  fx.draw(rec.ctx);
  const strokeStyles = rec.propertySets.filter((set) => set.property === 'strokeStyle').map((set) => set.value);
  assert.ok(strokeStyles.includes(COLORS.primary));
  assert.equal(rec.calls.filter((call) => call.method === 'stroke').length, 1);
  for (let i = 0; i < 4; i += 1) fx.update(0.1);
  assert.equal(fx.count(), 0, 'vòng khiên tắt ngắn');
}

// 15. Sóng xung kích: vòng nở dần tới radius rồi tắt sau khoảng 0.6 giây.
{
  const fx = createFx({ max: 50, rng: createRng(18) });
  fx.emit({ type: 'shockwave', x: 360, y: 600, radius: 50 });
  fx.update(0.1);
  const rec = createRecordingContext();
  fx.draw(rec.ctx);
  const ringRadius = Math.max(...arcRadii(rec.calls));
  assert.ok(ringRadius > 10 && ringRadius <= 50, 'vòng nở từ 0 tới radius');

  fx.update(0.1);
  const laterRec = createRecordingContext();
  fx.draw(laterRec.ctx);
  const laterRadius = Math.max(...arcRadii(laterRec.calls));
  assert.ok(laterRadius > ringRadius, 'vòng tiếp tục nở');
  for (let i = 0; i < 5; i += 1) fx.update(0.1);
  assert.equal(fx.count(), 0, 'sóng tắt sau khoảng 0.6 giây');

  const fallback = createFx({ max: 50, rng: createRng(19) });
  fallback.emit({ type: 'shockwave', x: 360, y: 600 });
  fallback.update(0.1);
  const fallbackRec = createRecordingContext();
  fallback.draw(fallbackRec.ctx);
  const fallbackRadius = Math.max(...arcRadii(fallbackRec.calls));
  assert.ok(fallbackRadius > SHOCKWAVE_RADIUS * 0.2 && fallbackRadius <= SHOCKWAVE_RADIUS);
}
// 16. Sự kiện hỏng không ném lỗi.
{
  const fx = createFx({ max: 50, rng: createRng(20) });
  const malformed = [
    null,
    undefined,
    42,
    'hit',
    [],
    {},
    { type: 'hit' },
    { type: 'hit', x: NaN, y: 10 },
    { type: 'hit', x: '1', y: 10 },
    { type: 'out', x: null, y: 10 },
    { type: 'dash', x: undefined, y: undefined },
    { type: 'shockwave' },
    { type: 'shield' },
    { type: 'boost', x: Infinity, y: 0 },
    { type: 'revive', y: 10 },
    { type: 'win', x: 10 },
  ];
  for (const event of malformed) {
    assert.doesNotThrow(() => fx.emit(event));
  }
  assert.equal(fx.count(), 0, 'sự kiện thiếu toạ độ bị bỏ qua');

  assert.doesNotThrow(() => fx.emit({ type: 'hit', x: 10, y: 20 }));
  assert.ok(fx.count() >= 8 && fx.count() <= 20);
  assert.doesNotThrow(() => fx.emit({ type: 'hit', x: 10, y: 20, power: 'bad' }));
  assert.doesNotThrow(() => fx.emit({ type: 'hit', x: 10, y: 20, power: Number.POSITIVE_INFINITY }));
  assert.doesNotThrow(() => fx.emit({ type: 'out', x: 10, y: 20 }));
  assert.doesNotThrow(() => fx.emit({ type: 'out', x: 10, y: 20, hue: 'x' }));
  assert.doesNotThrow(() => fx.emit({ type: 'shockwave', x: 10, y: 20 }));
  assert.doesNotThrow(() => fx.emit({ type: 'shockwave', x: 10, y: 20, radius: -3 }));
  assert.ok(fx.count() <= 50);

  const rec = createRecordingContext();
  assert.doesNotThrow(() => fx.draw(rec.ctx));
  assert.equal(rec.state.globalAlpha, 1);
}
// 17. Các loại nâng cấp phát nhiều hạt hơn bản cũ và vẫn trong trần max.
{
  const upgraded = [
    ['hit', HIT, 10],
    ['out', OUT, 25],
    ['shockwave', SHOCK, 13],
    ['dash', DASH, 8],
    ['win', WIN, 40],
  ];
  for (const [label, event, oldCount] of upgraded) {
    const fx = createFx({ max: 80, rng: createRng(21) });
    fx.emit(event);
    assert.ok(fx.count() > oldCount, `${label} phát nhiều hạt hơn trước`);
    assert.ok(fx.count() <= 80, `${label} không vượt max`);
    if (label === 'out') assert.ok(fx.count() >= 24);
    if (label === 'win') assert.ok(fx.count() >= 60);
  }
}

// 18. Trần max nhỏ không bị vượt kể cả sau 1000 lần emit liên tiếp.
{
  const events = [HIT, OUT, DASH, SHOCK, SHIELD, BOOST, REVIVE, WIN];
  const fx = createFx({ max: 20, rng: createRng(22) });
  for (let i = 0; i < 1000; i += 1) {
    fx.emit(events[i % events.length]);
    assert.ok(fx.count() <= 20);
  }
  assert.equal(fx.count(), 20);
}

// 19. Hạt phát sáng bật lighter khi vẽ, trả source-over và globalAlpha 1 sau khi vẽ.
{
  const events = [HIT, OUT, DASH, SHOCK, SHIELD, BOOST, REVIVE, WIN];
  for (const event of events) {
    const fx = createFx({ max: 100, rng: createRng(23) });
    fx.emit(event);
    fx.update(0.1);
    const rec = createRecordingContext();
    fx.draw(rec.ctx);
    const composites = rec.propertySets.filter((set) => set.property === 'globalCompositeOperation');
    assert.ok(composites.some((set) => set.value === 'lighter'), `${event.type} bật lighter`);
    assert.equal(composites[composites.length - 1].value, 'source-over', `${event.type} trả source-over`);
    assert.equal(rec.state.globalAlpha, 1, `${event.type} trả globalAlpha 1`);
  }
}

// 20. Hit vẽ tia lửa dạng vạch có cặp moveTo/lineTo.
{
  const fx = createFx({ max: 100, rng: createRng(24) });
  fx.emit(HIT);
  const rec = createRecordingContext();
  fx.draw(rec.ctx);
  const moveAt = rec.calls.findIndex((call) => call.method === 'moveTo');
  const lineAt = rec.calls.findIndex((call) => call.method === 'lineTo');
  assert.ok(moveAt >= 0 && lineAt > moveAt, 'hit có cặp moveTo/lineTo');
}

// 21. 10000 emit ngẫu nhiên giữ count() <= max; update hết hạn; reset rỗng.
{
  const max = 37;
  const fx = createFx({ max, rng: createRng(25) });
  const pick = createRng(26);
  const events = [HIT, OUT, DASH, SHOCK, SHIELD, BOOST, REVIVE, WIN, { type: 'join' }];
  for (let i = 0; i < 10000; i += 1) {
    fx.emit(events[Math.floor(pick() * events.length)]);
    assert.ok(fx.count() <= max);
  }
  assert.equal(fx.count(), max);
  for (let i = 0; i < 40; i += 1) fx.update(0.1);
  assert.equal(fx.count(), 0, 'mọi hạt phải hết hạn');
  fx.emit(WIN);
  assert.ok(fx.count() > 0);
  fx.reset();
  assert.equal(fx.count(), 0, 'reset phải làm rỗng pool');
}
