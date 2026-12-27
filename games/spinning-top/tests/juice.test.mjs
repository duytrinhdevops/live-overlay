import assert from 'node:assert/strict';
import { TOP_RADIUS, VIEW } from '../src/core/config.js';
import { createJuice } from '../src/render/juice.js';
function createRng(seed = 123456789) {
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}
function record() {
  const calls = [], sets = [], state = { globalAlpha: 0.5 };
  const ctx = new Proxy({}, {
    get(target, prop) { if (prop in state) return state[prop]; return (...args) => { calls.push({ method: prop, args }); }; },
    set(target, prop, value) { state[prop] = value; sets.push({ prop, value }); return true; },
  });
  return { ctx, calls, sets, state };
}
const ARENA = { cx: 360, cy: 540 };
function snap(fx, tops = []) { return { arena: ARENA, tops, fx }; }
function top(id, name, hue = 200, avatarUrl = 'u' + id) { return { id, name, hue, avatarUrl }; }
function popupTexts(j) {
  const rec = record(); j.drawPopups(rec.ctx);
  return rec.calls.filter((call) => call.method === 'fillText').map((call) => call.args);
}
function takes(j, imageFor = () => null) {
  const rec = record(); let count = 0;
  j.drawGhosts(rec.ctx, (url) => { count += 1; return imageFor(url); });
  return { rec, count };
}
const j1 = createJuice({ rng: createRng(1) });
const fx1 = [
  { type: 'out', id: 1, by: 2, byName: 'Nam', x: 320, y: 400, hue: 120, reason: 'ring' },
  { type: 'out', id: 2, by: 1, x: 400, y: 500, hue: 240, reason: 'ring' },
];
j1.onSnapshot(snap(fx1, [top(1, 'Lan'), top(2, 'Minh')]));
assert.deepEqual(popupTexts(j1).map((a) => a[0]), ['Nam hạ gục!', 'Lan hạ gục!']);
const ghost1 = takes(j1);
assert.equal(ghost1.count, 2);
assert.ok(ghost1.rec.calls.filter((c) => c.method === 'fillText').map((c) => c.args[0]).includes('L'));
const j2 = createJuice({ rng: createRng(2) });
const fx2 = [
  { type: 'out', id: 10, reason: 'ring', x: 100, y: 200, hue: 10 },
  { type: 'out', id: 11, reason: 'spin', x: 200, y: 300, hue: 20 },
  { type: 'dash', id: 1, x: 300, y: 400 }, { type: 'shockwave', id: 2, x: 300, y: 400 },
  { type: 'shield', id: 3, x: 300, y: 400 }, { type: 'boost', id: 4, x: 300, y: 400 },
  { type: 'revive', id: 5, x: 300, y: 400 },
];
j2.onSnapshot(snap(fx2, [top(1, 'A', 123)]));
const got2 = popupTexts(j2).map((a) => a[0]);
const want2 = ['RƠI KHỎI SÀN!', 'HẾT ĐÀ', 'LAO THẲNG!', 'SÓNG XUNG KÍCH!', 'KHIÊN!', 'TĂNG TỐC!', 'HỒI SINH!'];
for (const text of want2) assert.ok(got2.includes(text), text);
const j3 = createJuice({ rng: createRng(3) });
const fx3 = Array.from({ length: 30 }, (_, i) => ({
  type: 'out', id: i + 1, by: 1, byName: 'N' + (i + 1), x: 200 + i, y: 500, reason: 'ring',
}));
j3.onSnapshot(snap(fx3));
const got3 = popupTexts(j3).map((a) => a[0]);
assert.equal(got3.length, 12);
assert.ok(got3.includes('N30 hạ gục!'));
assert.equal(got3.includes('N1 hạ gục!'), false);
assert.equal(takes(j3).count, 16);
const j4 = createJuice({ rng: createRng(4) });
const s4 = snap([{ type: 'shield', id: 7, x: 100, y: 100 }]);
j4.onSnapshot(s4); j4.onSnapshot(s4);
assert.equal(popupTexts(j4).length, 1);
j4.update(0.2); j4.onSnapshot(s4);
assert.equal(popupTexts(j4).length, 1);
j4.update(0.2); j4.onSnapshot(s4);
assert.equal(popupTexts(j4).length, 2);
const j5 = createJuice({ rng: createRng(5) });
j5.onSnapshot(snap([
  { type: 'out', id: 1, reason: 'ring', x: 100, y: 200, hue: 50 },
  { type: 'shockwave', id: 2, x: 360, y: 600 },
]));
const sh5 = j5.shake();
assert.ok(Math.abs(sh5.x) <= 4 && Math.abs(sh5.y) <= 4);
j5.update(1); assert.deepEqual(j5.shake(), { x: 0, y: 0 });
j5.update(1); assert.equal(popupTexts(j5).length, 0); assert.equal(takes(j5).count, 0);
const j6 = createJuice({ rng: createRng(6) });
j6.onSnapshot(snap([{ type: 'win', id: 1 }]));
const r61 = record(); j6.drawFlash(r61.ctx);
assert.equal(r61.state.globalAlpha, 1);
assert.ok(r61.sets.some((s) => s.prop === 'globalAlpha' && s.value === 0.5));
j6.update(0.1); const r62 = record(); j6.drawFlash(r62.ctx);
const alpha6 = r62.sets.find((s) => s.prop === 'globalAlpha').value;
assert.ok(alpha6 > 0 && alpha6 < 0.5);
j6.update(1); const r63 = record(); j6.drawFlash(r63.ctx);
assert.equal(r63.state.globalAlpha, 1);
assert.equal(r63.calls.filter((c) => c.method === 'fillRect').length, 0);
const j7 = createJuice({ rng: createRng(7) });
j7.onSnapshot(snap([
  { type: 'out', id: 1, reason: 'ring', x: 400, y: 500 },
  { type: 'shield', id: 2, x: -50, y: -50 },
  { type: 'boost', id: 3, x: VIEW.width + 80, y: VIEW.height + 80 },
], [top(1, 'Minh', 200, 'ava://1')]));
const asked7 = []; const r70 = record();
j7.drawGhosts(r70.ctx, (url) => { asked7.push(url); return null; });
assert.deepEqual(asked7, ['ava://1']);
assert.equal(r70.calls.filter((c) => c.method === 'fillText')[0].args[0], 'M');
const r71 = record(); j7.drawGhosts(r71.ctx, (url) => ({ url }));
assert.ok(r71.calls.some((c) => c.method === 'drawImage'));
assert.ok(r71.calls.some((c) => c.method === 'arc' && c.args[2] === TOP_RADIUS));
for (const a of popupTexts(j7)) {
  assert.ok(a[1] >= 0 && a[1] <= VIEW.width);
  assert.ok(a[2] >= 0 && a[2] <= VIEW.height);
}
const j8 = createJuice({ rng: createRng(8) });
j8.onSnapshot(snap([
  { type: 'out', id: 1, by: 2, byName: 'B', x: 100, y: 100, reason: 'ring' },
  { type: 'shockwave', id: 2, x: 200, y: 200 }, { type: 'win', id: 3 },
]));
j8.reset();
assert.deepEqual(j8.shake(), { x: 0, y: 0 });
const r8 = record(); j8.drawGhosts(r8.ctx, () => null); j8.drawPopups(r8.ctx); j8.drawFlash(r8.ctx);
assert.equal(r8.calls.filter((c) => c.method === 'fillText').length, 0);
assert.equal(r8.calls.filter((c) => c.method === 'fillRect').length, 0);
assert.equal(r8.state.globalAlpha, 1);
assert.doesNotThrow(() => {
  j8.onSnapshot(null); j8.onSnapshot(); j8.onSnapshot({}); j8.onSnapshot({ fx: null, tops: null });
  j8.onSnapshot({ fx: [null, 42, { type: 'out' }, { type: 'shockwave' }, { type: 'shield' }, { type: 'win' }, { type: 'go' }, {}] });
});