import assert from 'node:assert/strict';
import { ARENA, ASSET } from '../src/core/config.js';
import { createRenderer } from '../src/render/renderer.js';

const makeImage = (o = {}) => ({ complete: true, naturalWidth: 64, onerror: null, ...o });
const makeTop = (o = {}) => ({ id: 1, name: 'An', avatarUrl: '', x: 200, y: 300, angle: 0.4, spinRatio: 0.5, radius: 28, hue: 120, alive: true, ...o });

// Context giả: mọi phương thức ghi lại thứ tự gọi, thuộc tính lưu như context thật.
function makeCanvas(calls) {
  const props = { globalAlpha: 1 };
  const ctx = new Proxy({}, {
    get: (t, p) => (p in props ? props[p] : (...a) => calls.push([String(p), a])),
    set: (t, p, v) => (props[p] = v, calls.push([`set:${p}`, [v]]), true),
  });
  return { width: 0, height: 0, getContext: () => ctx };
}
const makeAssets = (imgs = {}) => ({ get: (n) => imgs[n] || null, ready: () => false, load() {} });
const makeJuice = (calls) => ({
  onSnapshot: (s) => calls.push(['juice.onSnapshot', [s]]), update: (dt) => calls.push(['juice.update', [dt]]), shake: () => ({ x: 0, y: 0 }),
  drawGhosts: () => calls.push(['juice.drawGhosts', []]), drawPopups: () => calls.push(['juice.drawPopups', []]), drawFlash: () => calls.push(['juice.drawFlash', []]),
});
const makeFx = (calls) => ({ draw: () => calls.push(['fx.draw', []]) });
const makeLoader = () => {
  const images = new Map();
  return { images, loadImage: (url) => images.get(url) || images.set(url, makeImage()).get(url) };
};
const find = (calls, n, pred = () => true) => calls.findIndex(([name, a]) => name === n && pred(a));
const arcsAt = (calls, x, y) => calls
  .map(([n, a], i) => (n === 'arc' && a[0] === x && a[1] === y ? { i, radius: a[2] } : null))
  .filter(Boolean);

function renderSnap(snap) {
  const calls = [];
  const loader = makeLoader();
  const r = createRenderer(makeCanvas(calls), {
    assets: makeAssets({ blade: makeImage() }), juice: makeJuice(calls), fx: makeFx(calls), loadImage: loader.loadImage,
  });
  r.render(snap, 0);
  return calls;
}

// 1. Vật phẩm được vẽ sau bóng ma và trước con quay đầu tiên.
{
  const items = [
    { x: 111, y: 222, type: 'heal', left: 10 },
    { x: 444, y: 666, type: 'magnet', left: 10 },
  ];
  const calls = renderSnap({ arena: ARENA, items, tops: [makeTop({ id: 1, x: 300, y: 520, avatarUrl: 'a.png' })] });
  const iGhost = find(calls, 'juice.drawGhosts');
  const iItem1 = find(calls, 'arc', (a) => a[0] === 111 && a[1] === 222);
  const iItem2 = find(calls, 'arc', (a) => a[0] === 444 && a[1] === 666);
  const iTop = find(calls, 'arc', (a) => a[0] === 300 && a[1] === 520);
  assert.ok(iGhost >= 0 && iGhost < iItem1 && iItem1 < iItem2 && iItem2 < iTop, 'vật phẩm nằm giữa bóng ma và con quay');
}

// 2. Thiếu items hoặc items không phải mảng thì không vẽ thêm gì và không ném lỗi.
{
  const snap = { arena: ARENA, tops: [makeTop({ id: 7, x: 300, y: 520 })] };
  const baseline = renderSnap(snap).filter(([n]) => n !== 'juice.onSnapshot');
  for (const items of [{}, null, 0, 'bad']) {
    const calls = renderSnap({ ...snap, items }).filter(([n]) => n !== 'juice.onSnapshot');
    assert.deepEqual(calls, baseline, `items=${String(items)} không vẽ thêm`);
  }
}

// 3. Khổng lồ có thêm hai cung hào quang sau sprite; quay không cờ thì không có.
{
  const x = 240; const y = 620;
  const plain = renderSnap({ arena: ARENA, tops: [makeTop({ id: 2, x, y, avatarUrl: 'a.png' })] });
  const giant = renderSnap({ arena: ARENA, tops: [makeTop({ id: 2, x, y, avatarUrl: 'a.png', giant: true })] });
  const plainArcs = arcsAt(plain, x, y);
  const giantArcs = arcsAt(giant, x, y);
  const spriteLimit = 28 * ASSET.bladeScale * 1.04;
  const auraArcs = giantArcs.slice(plainArcs.length);
  assert.equal(giantArcs.length, plainArcs.length + 2, 'khổng lồ thêm đúng hai cung');
  assert.deepEqual(giantArcs.slice(0, plainArcs.length).map((a) => a.radius), plainArcs.map((a) => a.radius), 'sprite giữ nguyên');
  assert.ok(auraArcs.length === 2 && auraArcs.every((a) => a.radius > spriteLimit), 'hào quang sau sprite');
  assert.equal(arcsAt(plain, x, y).filter((a) => a.radius > spriteLimit).length, 0, 'không cờ thì không có hào quang');
}

// 4. Quay đã chết không nhận hào quang.
{
  const x = 430; const y = 700;
  const calls = renderSnap({ arena: ARENA, tops: [makeTop({ id: 4, x, y, avatarUrl: 'd.png', alive: false, giant: true })] });
  assert.equal(arcsAt(calls, x, y).length, 0, 'quay chết không vẽ hào quang');
}

// 5. Nam châm có ba cung tím sau sprite; render({}) không ném lỗi.
{
  const x = 250; const y = 650;
  const calls = renderSnap({ arena: ARENA, tops: [makeTop({ id: 5, x, y, avatarUrl: 'm.png', magnet: true })] });
  const arcs = arcsAt(calls, x, y);
  const spriteLimit = 28 * ASSET.bladeScale * 1.04;
  assert.ok(arcs.filter((a) => a.radius > spriteLimit).length === 3, 'nam châm thêm ba cung sau sprite');
  const emptyCalls = [];
  const r = createRenderer(makeCanvas(emptyCalls), { assets: makeAssets(), juice: makeJuice(emptyCalls), fx: makeFx(emptyCalls) });
  assert.doesNotThrow(() => r.render({}, 0));
  assert.ok(emptyCalls.some(([n]) => n === 'arc'), 'scene dự phòng vẫn vẽ');
}