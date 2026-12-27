import assert from 'node:assert/strict';
import { COLORS, ITEM_COLORS, VIEW } from '../src/core/config.js';
import { createJuice } from '../src/render/juice.js';

function createRng(seed = 123456789) {
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}
function record() {
  const trace = [], state = { globalAlpha: 0.5, fillStyle: '' };
  const ctx = new Proxy({}, {
    get(target, prop) {
      if (prop in state) return state[prop];
      return (...args) => { trace.push({ kind: 'call', method: prop, args }); };
    },
    set(target, prop, value) {
      state[prop] = value; trace.push({ kind: 'set', prop, value }); return true;
    },
  });
  return { ctx, trace, state };
}
function snap(fx, tops = []) { return { arena: { cx: 360, cy: 540 }, tops, fx }; }
function paintedPopups(juice) {
  const rec = record(); juice.drawPopups(rec.ctx);
  const painted = []; let fillStyle = '';
  for (const entry of rec.trace) {
    if (entry.kind === 'set') { if (entry.prop === 'fillStyle') fillStyle = entry.value; }
    else if (entry.method === 'fillText') painted.push({ text: entry.args[0], x: entry.args[1], y: entry.args[2], color: fillStyle });
  }
  return painted;
}
function maxShake(juice, events) {
  juice.reset(); juice.onSnapshot(snap(events));
  let max = 0;
  for (let i = 0; i < 600; i += 1) {
    const offset = juice.shake();
    max = Math.max(max, Math.abs(offset.x), Math.abs(offset.y));
  }
  return max;
}

// Rung khung hình: va chạm/đập tường (xảy ra hàng chục lần mỗi giây) KHÔNG rung; chỉ sự kiện hiếm mới rung nhẹ, trần 4px.
const shakeJuice = createJuice({ rng: createRng(11) });
for (const power of [0.3, 0.55, 0.9, 1]) {
  assert.equal(maxShake(shakeJuice, [{ type: 'hit', power, hard: true }]), 0, `va chạm power ${power} không rung`);
  assert.equal(maxShake(shakeJuice, [{ type: 'wall', power }]), 0, `đập tường power ${power} không rung`);
}
const storm = [];
for (let i = 0; i < 200; i += 1) storm.push({ type: i % 2 ? 'hit' : 'wall', power: 1, hard: true });
assert.equal(maxShake(shakeJuice, storm), 0, 'bão va chạm với đông quay không làm khung hình lắc');
const ko = maxShake(shakeJuice, [{ type: 'out', id: 1, by: 2, byName: 'B', x: 100, y: 100, reason: 'spin' }]);
const lose = maxShake(shakeJuice, [{ type: 'out', id: 1, x: 100, y: 100, reason: 'spin' }]);
const wave = maxShake(shakeJuice, [{ type: 'shockwave', id: 1, x: 100, y: 100 }]);
assert.ok(lose > 0 && ko > lose && wave > 0, 'sự kiện hiếm vẫn rung nhẹ');
const many = maxShake(shakeJuice, Array.from({ length: 16 }, (_, i) => ({ type: 'out', id: i, by: 1, byName: 'A', x: 100, y: 100, reason: 'spin' })));
assert.ok(many <= 4, `trần rung 4px dù nhiều sự kiện, nhận ${many}`);

const popupJuice = createJuice({ rng: createRng(22) });
popupJuice.onSnapshot(snap([
  { type: 'pickup', id: 1, x: 160, y: 300, item: 'boost' },
  { type: 'pickup', id: 2, x: 240, y: 320, item: 'shield' },
  { type: 'pickup', id: 3, x: 320, y: 340, item: 'heal' },
  { type: 'pickup', id: 4, x: 400, y: 360, item: 'giant' },
  { type: 'pickup', id: 5, x: 480, y: 380, item: 'magnet' },
  { type: 'heal', id: 6, x: 200, y: 420 },
  { type: 'giant', id: 7, x: 360, y: 440 },
  { type: 'magnet', id: 8, x: 520, y: 460 },
]));
const painted = paintedPopups(popupJuice);
const expected = [
  ['NHẶT TĂNG TỐC!', ITEM_COLORS.boost],
  ['NHẶT KHIÊN!', ITEM_COLORS.shield],
  ['NHẶT HỒI ĐÀ!', ITEM_COLORS.heal],
  ['NHẶT KHỔNG LỒ!', ITEM_COLORS.giant],
  ['NHẶT NAM CHÂM!', ITEM_COLORS.magnet],
  ['HỒI ĐÀ!', ITEM_COLORS.heal],
  ['KHỔNG LỒ!', ITEM_COLORS.giant],
  ['NAM CHÂM!', ITEM_COLORS.magnet],
];
assert.equal(painted.length, expected.length);
for (const [text, color] of expected) {
  const found = painted.find((entry) => entry.text === text);
  assert.ok(found, `thiếu popup ${text}`);
  assert.equal(found.color, color, `màu popup ${text}`);
  assert.ok(found.x >= 0 && found.x <= VIEW.width && found.y >= 0 && found.y <= VIEW.height);
}
const unknownJuice = createJuice({ rng: createRng(23) });
unknownJuice.onSnapshot(snap([
  { type: 'pickup', id: 1, x: 300, y: 300, item: 'khong-co' },
  { type: 'pickup', id: 2, x: 320, y: 320, item: 'toString' },
]));
const unknown = paintedPopups(unknownJuice);
assert.deepEqual(unknown.map((entry) => entry.text), ['NHẶT VẬT PHẨM!', 'NHẶT VẬT PHẨM!']);
assert.ok(unknown.every((entry) => entry.color === COLORS.text));

const capJuice = createJuice({ rng: createRng(24) });
const manyPickups = Array.from({ length: 20 }, (_, index) => ({
  type: 'pickup', id: index + 1, x: 180 + index * 10, y: 500, item: 'boost',
}));
capJuice.onSnapshot(snap(manyPickups));
const cappedPopups = paintedPopups(capJuice);
assert.equal(cappedPopups.length, 12);
assert.ok(cappedPopups.every((entry) => entry.text === 'NHẶT TĂNG TỐC!'));

const junkJuice = createJuice({ rng: createRng(25) });
assert.doesNotThrow(() => {
  junkJuice.onSnapshot(null); junkJuice.onSnapshot({});
  junkJuice.onSnapshot(snap([
    null, { type: 'hit' }, { type: 'hit', power: 'bad' },
    { type: 'hit', power: Number.POSITIVE_INFINITY, hard: true },
    { type: 'pickup' }, { type: 'pickup', item: null, x: 1, y: 2 },
    { type: 'pickup', item: 'toString', id: 3, x: 3, y: 4 },
    { type: 'heal' }, { type: 'giant', x: Number.NaN, y: 1 }, { type: 'magnet', id: 4 },
  ]));
  junkJuice.drawPopups(record().ctx);
  junkJuice.shake();
});
assert.deepEqual(junkJuice.shake(), { x: 0, y: 0 });