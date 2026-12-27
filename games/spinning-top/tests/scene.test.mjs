import assert from 'node:assert/strict';
import { ARENA, ASSET, COLORS, VIEW } from '../src/core/config.js';
import { createScene, drawShrink } from '../src/render/scene.js';

const callsOf = (ctx, method) => ctx.calls.filter(([name]) => name === method).map(([, args]) => args);

function makeCtx() {
  const calls = [];
  const props = { globalAlpha: 1 };
  return new Proxy({}, {
    get(target, prop) {
      if (prop === 'calls') return calls;
      if (prop in props) return props[prop];
      return (...args) => { calls.push([String(prop), args]); };
    },
    set(target, prop, value) {
      props[prop] = value;
      calls.push([`set:${String(prop)}`, [value]]);
      return true;
    },
  });
}

function makeCanvasFactory() {
  const offCtx = makeCtx();
  const canvas = { width: 0, height: 0, getContext() { return offCtx; } };
  const created = [];
  function createCanvas(width, height) {
    canvas.width = width;
    canvas.height = height;
    created.push([width, height]);
    return canvas;
  }
  return { createCanvas, canvas, offCtx, created };
}

function makeAssets({ ready = true, images = {} } = {}) {
  return { get(name) { return images[name] || null; }, ready() { return ready; } };
}

const images = {
  backdrop: { name: 'backdrop' }, arena: { name: 'arena' },
  titleBanner: { name: 'titleBanner' }, boardPanel: { name: 'boardPanel' },
};
const ordered = [images.backdrop, images.arena, images.titleBanner, images.boardPanel];

// 1. Ảnh sẵn sàng: dựng lớp tĩnh vào canvas phụ đúng một lần, sau đó tái dùng cache.
const factory = makeCanvasFactory();
const scene = createScene({ assets: makeAssets({ images }), createCanvas: factory.createCanvas });
const main = makeCtx();
scene.draw(main, 0);

const offDraws = callsOf(factory.offCtx, 'drawImage');
assert.equal(offDraws.length, 4);
assert.deepEqual(offDraws.map(([img]) => img), ordered);
const half = ARENA.r / ASSET.arenaRimRatio;
assert.deepEqual(offDraws[1].slice(1), [ARENA.cx - half, ARENA.cy - half, half * 2, half * 2]);
const underlayAt = factory.offCtx.calls.findIndex(([m, a]) => m === 'set:fillStyle' && a[0] === 'rgba(4,8,16,0.55)');
const boardAt = factory.offCtx.calls.findIndex(([m, a]) => m === 'drawImage' && a[0] === images.boardPanel);
assert.ok(underlayAt >= 0 && underlayAt < boardAt);
assert.equal(callsOf(main, 'drawImage').length, 1);
assert.equal(callsOf(main, 'drawImage')[0][0], factory.canvas);

const offCallsBefore = factory.offCtx.calls.length;
scene.draw(main, 16);
assert.equal(factory.offCtx.calls.length, offCallsBefore);
assert.equal(callsOf(main, 'drawImage').length, 2);
scene.invalidate();
scene.draw(main, 32);
assert.equal(callsOf(factory.offCtx, 'drawImage').length, 8);
assert.equal(callsOf(main, 'drawImage').length, 3);

// 2. Không có createCanvas: vẽ thẳng các ảnh lên ctx chính.
const direct = makeCtx();
createScene({ assets: makeAssets({ images }) }).draw(direct, 0);
assert.deepEqual(callsOf(direct, 'drawImage').map(([img]) => img), ordered);

// 3. Không có ảnh: lùi về nền phẳng, đĩa sàn và không ném lỗi.
const flat = makeCtx();
createScene({ assets: makeAssets({ ready: false }) }).draw(flat, 0);
assert.equal(callsOf(flat, 'drawImage').length, 0);
assert.ok(callsOf(flat, 'fillRect').some((a) => a[0] === 0 && a[1] === 0 && a[2] === VIEW.width && a[3] === VIEW.height));
assert.ok(flat.calls.some(([m, a]) => m === 'set:fillStyle' && a[0] === COLORS.bg));
assert.ok(callsOf(flat, 'arc').some((a) => a[0] === ARENA.cx && a[1] === ARENA.cy && a[2] === ARENA.r));
assert.ok(callsOf(flat, 'fill').length > 0 && callsOf(flat, 'stroke').length > 0);
assert.equal(flat.globalAlpha, 1);
// 4. Đổi trạng thái ready làm cache cũ bị dựng lại.
let ready = true;
const changing = { get: (name) => images[name] || null, ready: () => ready };
const changingFactory = makeCanvasFactory();
const changingScene = createScene({ assets: changing, createCanvas: changingFactory.createCanvas });
const changingCtx = makeCtx();
changingScene.draw(changingCtx, 0);
assert.equal(callsOf(changingFactory.offCtx, 'drawImage').length, 4);
ready = false;
changingScene.draw(changingCtx, 16);
assert.equal(callsOf(changingFactory.offCtx, 'drawImage').length, 4);
assert.equal(callsOf(changingCtx, 'drawImage').length, 5);
ready = true;
changingScene.draw(changingCtx, 32);
assert.equal(callsOf(changingFactory.offCtx, 'drawImage').length, 8);
assert.equal(callsOf(changingCtx, 'drawImage').length, 6);

// 5. drawShrink: bán kính đầy đủ không vẽ gì; thu nhỏ tô vành evenodd + viền.
const full = makeCtx();
drawShrink(full, ARENA, 0);
assert.equal(callsOf(full, 'fill').length + callsOf(full, 'stroke').length + callsOf(full, 'arc').length, 0);
assert.equal(full.globalAlpha, 1);

const shrinking = makeCtx();
drawShrink(shrinking, { cx: 123, cy: 456, r: 200 }, 500);
const fills = callsOf(shrinking, 'fill');
assert.ok(fills.length >= 2 && fills.every((a) => a[0] === 'evenodd'));
assert.equal(callsOf(shrinking, 'stroke').length, 1);
assert.ok(shrinking.calls.some(([m, a]) => m === 'set:strokeStyle' && a[0] === COLORS.secondary));
assert.ok(shrinking.calls.some(([m, a]) => m === 'set:lineWidth' && a[0] === 4));
const arcs = callsOf(shrinking, 'arc').map((a) => [a[0], a[1], a[2]]);
assert.deepEqual(arcs, [[123, 456, ARENA.r], [123, 456, 200], [123, 456, 200]]);
assert.equal(shrinking.globalAlpha, 1);