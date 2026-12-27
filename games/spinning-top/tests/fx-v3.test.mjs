import assert from 'node:assert/strict';
import { COLORS, ITEM_COLORS } from '../src/core/config.js';
import { createFx } from '../src/render/fx.js';

// rng tất định để kết quả test lặp lại được.
function createRng(seed = 123456789) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Proxy ghi lại lời gọi và thuộc tính Canvas 2D để kiểm tra màu, composite, alpha.
function createRecordingContext() {
  const calls = []; const propertySets = [];
  const state = { globalAlpha: 0.5, globalCompositeOperation: 'source-over', fillStyle: '', strokeStyle: '', lineWidth: 1 };
  const ctx = new Proxy({}, {
    get(target, property) {
      return property in state ? state[property] : (...args) => { calls.push({ method: property, args }); };
    },
    set(target, property, value) {
      state[property] = value;
      propertySets.push({ property, value });
      return true;
    },
  });
  return { ctx, calls, propertySets, state };
}

function recordedStyles(rec) {
  return rec.propertySets.filter((set) => set.property === 'fillStyle' || set.property === 'strokeStyle').map((set) => set.value);
}

const HIT = { type: 'hit', x: 300, y: 400, power: 0.8 };
const MIXED = [
  HIT, { ...HIT, hard: true },
  { type: 'pickup', x: 320, y: 420, item: 'heal' }, { type: 'pickup', x: 330, y: 430, item: 'magnet' },
  { type: 'heal', x: 340, y: 440 }, { type: 'giant', x: 360, y: 450 },
  { type: 'magnet', x: 380, y: 460 }, { type: 'win', x: 360, y: 600 },
];

// 1. Cú đánh hard thêm rõ rệt nhiều hạt và một vòng xung kích trắng.
{
  const plain = createFx({ max: 120, rng: createRng(1) });
  const hard = createFx({ max: 120, rng: createRng(1) });
  plain.emit(HIT);
  hard.emit({ ...HIT, hard: true });
  assert.ok(hard.count() - plain.count() >= 8, 'hard phải thêm >= 8 hạt');
  const rec = createRecordingContext();
  hard.draw(rec.ctx);
  const strokes = rec.propertySets.filter((set) => set.property === 'strokeStyle').map((set) => set.value);
  assert.ok(strokes.includes(COLORS.text), 'hard có vòng xung kích trắng');
}

// 2. Mỗi loại sự kiện mới đều tạo hạt.
{
  const events = [
    ['pickup', { type: 'pickup', x: 320, y: 420, item: 'heal' }],
    ['heal', { type: 'heal', x: 340, y: 440 }],
    ['giant', { type: 'giant', x: 360, y: 460 }],
    ['magnet', { type: 'magnet', x: 380, y: 480 }],
  ];
  for (const [type, event] of events) {
    const fx = createFx({ max: 80, rng: createRng(3) });
    assert.equal(fx.count(), 0);
    fx.emit(event);
    assert.ok(fx.count() > 0, `${type} phải tạo hạt`);
  }
}

// 3. Pickup dùng màu ITEM_COLORS; vật phẩm lạ không ném lỗi và rơi về cyan.
{
  const fx = createFx({ max: 80, rng: createRng(4) });
  fx.emit({ type: 'pickup', x: 320, y: 420, item: 'heal' });
  const rec = createRecordingContext();
  fx.draw(rec.ctx);
  assert.ok(recordedStyles(rec).includes(ITEM_COLORS.heal), 'pickup heal dùng đúng màu heal');
  const unknown = createFx({ max: 80, rng: createRng(5) });
  assert.doesNotThrow(() => unknown.emit({ type: 'pickup', x: 320, y: 420, item: 'khong-ton-tai' }));
  assert.ok(unknown.count() > 0);
  const unknownRec = createRecordingContext();
  unknown.draw(unknownRec.ctx);
  assert.ok(recordedStyles(unknownRec).includes(COLORS.primary), 'item lạ rơi về cyan');
}

// 4. Với max nhỏ (12), 500 lần emit hỗn hợp không bao giờ vượt trần.
{
  const fx = createFx({ max: 12, rng: createRng(6) });
  for (let i = 0; i < 500; i += 1) {
    fx.emit(MIXED[i % MIXED.length]);
    assert.ok(fx.count() <= 12, 'không vượt max 12');
  }
  assert.equal(fx.count(), 12);
}

// 5. Mọi loại hạt đều hết hạn sau đủ nhiều lần update.
{
  const fx = createFx({ max: 120, rng: createRng(7) });
  for (const event of MIXED) fx.emit(event);
  assert.ok(fx.count() > 0);
  for (let i = 0; i < 100; i += 1) fx.update(0.1);
  assert.equal(fx.count(), 0, 'mọi hạt phải hết hạn');
}

// 6. Vòng nam châm tím thu nhỏ dần theo thời gian.
{
  const fx = createFx({ max: 20, rng: createRng(8) });
  fx.emit({ type: 'magnet', x: 360, y: 600 });
  fx.update(0.1);
  const first = createRecordingContext(); fx.draw(first.ctx);
  const firstRadius = Math.max(...first.calls.filter((call) => call.method === 'arc').map((call) => call.args[2]));
  fx.update(0.1);
  const second = createRecordingContext(); fx.draw(second.ctx);
  const secondRadius = Math.max(...second.calls.filter((call) => call.method === 'arc').map((call) => call.args[2]));
  assert.ok(secondRadius < firstRadius, 'vòng nam châm thu vào');
}

// 7. draw dùng lighter cho hạt phát sáng và kết thúc ở source-over, globalAlpha 1.
{
  const fx = createFx({ max: 200, rng: createRng(9) });
  for (const event of MIXED) fx.emit(event);
  fx.update(0.05);
  const rec = createRecordingContext();
  fx.draw(rec.ctx);
  assert.ok(rec.propertySets.some((set) => set.property === 'globalCompositeOperation' && set.value === 'lighter'));
  assert.equal(rec.state.globalCompositeOperation, 'source-over');
  assert.equal(rec.state.globalAlpha, 1);
}