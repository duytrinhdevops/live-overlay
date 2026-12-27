import assert from 'node:assert/strict';
import { ARENA, COLORS, VIEW } from '../src/core/config.js';
import { createRenderer } from '../src/render/renderer.js';
const makeImage = (o = {}) => ({ complete: true, naturalWidth: 64, onerror: null, ...o });
const makeTop = (o = {}) => ({ id: 1, name: 'An', avatarUrl: '', x: 200, y: 300, angle: 0.4, spinRatio: 0.5, radius: 28, hue: 120, alive: true, ...o });
// Context giả: mọi phương thức ghi lại thứ tự gọi; thuộc tính lưu như context thật.
function makeCanvas(calls) {
  const props = { globalAlpha: 1 };
  const ctx = new Proxy({}, {
    get: (t, p) => (p in props ? props[p] : (...a) => calls.push([String(p), a])),
    set: (t, p, v) => (props[p] = v, calls.push([`set:${p}`, [v]]), true),
  });
  return { width: 0, height: 0, getContext: () => ctx };
}
const makeAssets = (imgs = {}, ready = false) => ({ get: (n) => imgs[n] || null, ready: () => ready, load() {} });
const makeJuice = (calls, shake = { x: 0, y: 0 }) => ({
  onSnapshot: (s) => calls.push(['juice.onSnapshot', [s]]), update: (dt) => calls.push(['juice.update', [dt]]), shake: () => shake,
  drawGhosts: () => calls.push(['juice.drawGhosts', []]), drawPopups: () => calls.push(['juice.drawPopups', []]), drawFlash: () => calls.push(['juice.drawFlash', []]),
});
const makeFx = (calls) => ({ draw: () => calls.push(['fx.draw', []]) });
function makeLoader(make = () => makeImage()) {
  const counts = new Map(); const images = new Map();
  const loadImage = (url) => (counts.set(url, (counts.get(url) || 0) + 1), images.get(url) || images.set(url, make(url)).get(url));
  return { counts, images, loadImage };
}
const find = (calls, n, pred = () => true) => calls.findIndex(([name, a]) => name === n && pred(a));
const fullRect = (a) => a[0] === 0 && a[1] === 0 && a[2] === VIEW.width && a[3] === VIEW.height;
function depthsOf(calls) {
  let d = 0;
  return calls.map(([n]) => { if (n === 'restore') d -= 1; const v = d; if (n === 'save') d += 1; return v; });
}

// 1. Kích thước VIEW, juice, thứ tự vẽ, rung và save/restore chỉ bao phần thế giới.
{
  const calls = []; const backdrop = makeImage(); const blade = makeImage(); const loader = makeLoader(); const canvas = makeCanvas(calls);
  const snap = { arena: ARENA, tops: [makeTop({ id: 1, avatarUrl: 'live.png' }), makeTop({ id: 2, avatarUrl: 'dead.png', alive: false })] };
  const r = createRenderer(canvas, {
    assets: makeAssets({ backdrop, blade }), juice: makeJuice(calls, { x: 3, y: -5 }), fx: makeFx(calls), loadImage: loader.loadImage,
  });
  r.render(snap, 0); r.render(snap, 500);
  assert.deepEqual([canvas.width, canvas.height], [VIEW.width, VIEW.height]);
  assert.deepEqual(calls.filter(([n]) => n === 'juice.update').map(([, a]) => a[0]), [0, 0.1], 'dt kẹp 0..0.1');
  const snaps = calls.filter(([n]) => n === 'juice.onSnapshot'); assert.ok(snaps.length === 2 && snaps[0][1][0] === snap, 'onSnapshot nhận snapshot');
  assert.equal(loader.counts.get('live.png'), 1); assert.equal(loader.counts.has('dead.png'), false, 'quay chết bị bỏ qua');
  const iB = find(calls, 'drawImage', (a) => a[0] === backdrop); const iBlade = find(calls, 'drawImage', (a) => a[0] === blade);
  const iFx = find(calls, 'fx.draw'); const iPop = find(calls, 'juice.drawPopups');
  const iHud = find(calls, 'fillText', (a) => a[0] === 'ĐẤU TRƯỜNG CON QUAY'); const iFlash = find(calls, 'juice.drawFlash');
  assert.ok(iB >= 0 && iB < iBlade && iBlade < iFx && iFx < iPop && iPop < iHud && iHud < iFlash, 'đúng thứ tự vẽ');
  const d = depthsOf(calls); const iSave = find(calls, 'save'); const iMove = find(calls, 'translate', (a) => a[0] === 3 && a[1] === -5);
  assert.ok(iSave >= 0 && iSave < iMove && iMove < iB, 'translate nhận offset rung');
  assert.ok(d[iB] >= 1 && d[iFx] >= 1 && d[iPop] >= 1 && d[iHud] === 0 && d[iFlash] === 0, 'HUD không nằm trong save/translate');
  assert.ok(calls.some(([n]) => n === 'ellipse'), 'có blade thì dùng drawTopSprite');
}
// 2. Thiếu blade lùi về drawTopBody; thiếu backdrop thì scene tô nền dự phòng trước quay.
{
  const calls = []; const r = createRenderer(makeCanvas(calls), { assets: makeAssets(), juice: makeJuice(calls), loadImage: makeLoader().loadImage });
  r.render({ arena: ARENA, tops: [makeTop({ name: 'Binh' })] }, 0);
  const iBg = find(calls, 'fillRect', fullRect); const iName = find(calls, 'fillText', (a) => a[0] === 'Binh');
  assert.equal(find(calls, 'ellipse'), -1, 'không dùng drawTopSprite');
  assert.ok(iBg >= 0 && iName > iBg, 'nền scene trước quay'); assert.ok(calls.some(([n, a]) => n === 'set:fillStyle' && a[0] === COLORS.bg));
  assert.equal(calls.filter(([n]) => n === 'translate').length, 1, 'drawTopBody không translate riêng');
}

// 3. Cache ảnh, nhớ lỗi, avatarImage cho winner/mvp/bảng và lọc người chưa thắng trước HUD.
{
  const calls = []; const loader = makeLoader();
  const r = createRenderer(makeCanvas(calls), { assets: makeAssets(), juice: makeJuice(calls), loadImage: loader.loadImage });
  const winner = { name: 'Alice', avatarUrl: 'a.png', wins: 2 }; const mvp = { name: 'Mvp', avatarUrl: 'm.png', kos: 3 };
  const board = [{ name: 'Alice', avatarUrl: 'a.png', wins: 2 }, { name: 'Zero', avatarUrl: 'z.png', wins: 0 }, { name: 'Empty', avatarUrl: '', wins: 1 }];
  const snap = { arena: ARENA, winner, mvp, leaderboard: board, tops: [
    makeTop({ id: 1, avatarUrl: 'a.png' }), makeTop({ id: 2, avatarUrl: 'b.png' }), makeTop({ id: 3, avatarUrl: 'a.png' }),
    makeTop({ id: 4, avatarUrl: 'dead.png', alive: false }), makeTop({ id: 5, avatarUrl: null }),
  ] };
  r.render(snap, 0); r.render(snap, 16);
  assert.equal(loader.counts.get('a.png'), 1); assert.equal(loader.counts.get('b.png'), 1); assert.equal(loader.counts.get('m.png'), 1);
  assert.equal(loader.counts.size, 3); assert.equal(loader.counts.has('dead.png'), false); assert.equal(loader.counts.has('z.png'), false, 'không tải ảnh người chưa thắng');
  assert.equal(winner.avatarImage, loader.images.get('a.png')); assert.equal(mvp.avatarImage, loader.images.get('m.png'));
  assert.deepEqual(snap.leaderboard, [board[0], board[2]]); assert.equal(snap.leaderboard[0].avatarImage, loader.images.get('a.png'));
  assert.ok('avatarImage' in snap.leaderboard[1] && snap.leaderboard[1].avatarImage === null);
  const texts = calls.filter(([n]) => n === 'fillText').map(([, a]) => String(a[0]));
  assert.ok(texts.some((t) => t.includes('Alice')) && !texts.some((t) => t.includes('Zero')), 'HUD không vẽ người chưa thắng');
  const bad = { name: 'Bad', avatarUrl: 'bad.png' }; const badSnap = { tops: [], winner: bad };
  r.render(badSnap, 32); const badImg = loader.images.get('bad.png');
  assert.equal(bad.avatarImage, badImg); assert.equal(typeof badImg.onerror, 'function');
  badImg.onerror(); r.render(badSnap, 48); assert.equal(bad.avatarImage, null); assert.equal(loader.counts.get('bad.png'), 1, 'ảnh lỗi không tải lại');
}
// 4. Cache tối đa 64 ảnh, đẩy ảnh cũ nhất; clearAvatarCache() buộc tải lại.
{
  const calls = []; const loader = makeLoader();
  const r = createRenderer(makeCanvas(calls), { assets: makeAssets(), juice: makeJuice(calls), loadImage: loader.loadImage });
  const at = (n) => ({ tops: [makeTop({ avatarUrl: `u-${n}` })] });
  for (let i = 0; i < 70; i += 1) r.render(at(i), i);
  assert.equal([...loader.counts.values()].reduce((s, n) => s + n, 0), 70);
  r.render(at(5), 70); assert.equal(loader.counts.get('u-5'), 2, 'ảnh cũ nhất bị đẩy ra');
  r.render(at(69), 71); assert.equal(loader.counts.get('u-69'), 1); r.render(at(6), 72); assert.equal(loader.counts.get('u-6'), 2);
  r.clearAvatarCache(); r.render(at(69), 73); assert.equal(loader.counts.get('u-69'), 2);
}

// 5. Renderer mặc định (không truyền assets/juice) chạy trong Node; render({}) không ném lỗi.
{
  const calls = []; const canvas = makeCanvas(calls); const loader = makeLoader(); const r = createRenderer(canvas, { loadImage: loader.loadImage });
  assert.doesNotThrow(() => r.render({}, 0));
  const snap = { phase: 'results', arena: ARENA, tops: [makeTop({ avatarUrl: 'p.png' })], winner: { name: 'Win', avatarUrl: 'p.png', wins: 1, streak: 1 }, mvp: { name: 'Mvp', kos: 2 } };
  assert.doesNotThrow(() => r.render(snap, 16));
  assert.deepEqual([canvas.width, canvas.height], [VIEW.width, VIEW.height]);
  assert.equal(snap.winner.avatarImage, loader.images.get('p.png'));
  assert.ok('avatarImage' in snap.mvp && snap.mvp.avatarImage === null);
  assert.ok(loader.counts.has('/assets/backdrop.webp'), 'assets mặc định đã load()');
}

// 6. transparent: bỏ backdrop, không tô nền kín khung, vẫn vẽ sàn.
{
  const calls = []; const backdrop = makeImage();
  const r = createRenderer(makeCanvas(calls), { assets: makeAssets({ backdrop }), juice: makeJuice(calls), transparent: true, loadImage: makeLoader().loadImage });
  r.render({ arena: ARENA, tops: [] }, 0);
  assert.equal(find(calls, 'drawImage', (a) => a[0] === backdrop), -1, 'không vẽ backdrop');
  assert.equal(find(calls, 'fillRect', fullRect), -1, 'không tô nền kín khung');
  assert.ok(calls.some(([n, a]) => n === 'clearRect' && a[2] === VIEW.width && a[3] === VIEW.height));
  assert.ok(calls.some(([n]) => n === 'arc'), 'vẫn vẽ sàn');
}