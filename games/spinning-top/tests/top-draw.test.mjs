import assert from 'node:assert/strict';
import { ARENA } from '../src/core/config.js';
import { drawArenaDisc, drawTopBody, truncateName } from '../src/render/top-draw.js';

function makeCtx({ failDrawImage = false } = {}) {
  const calls = [];
  const props = { globalAlpha: 1 };
  const target = {
    calls,
    save() { calls.push(['save', []]); },
    restore() { calls.push(['restore', []]); },
    beginPath() { calls.push(['beginPath', []]); },
    arc(...args) { calls.push(['arc', args]); },
    closePath() { calls.push(['closePath', []]); },
    clip() { calls.push(['clip', []]); },
    fill() { calls.push(['fill', []]); },
    stroke() { calls.push(['stroke', []]); },
    moveTo(...args) { calls.push(['moveTo', args]); },
    lineTo(...args) { calls.push(['lineTo', args]); },
    fillRect(...args) { calls.push(['fillRect', args]); },
    fillText(...args) { calls.push(['fillText', args]); },
    drawImage(...args) {
      calls.push(['drawImage', args]);
      if (failDrawImage) throw new Error('drawImage lỗi');
    },
    measureText(text) {
      calls.push(['measureText', [text]]);
      return { width: String(text).length * 8 };
    },
  };
  return new Proxy(target, {
    get(obj, prop) {
      return prop in obj ? obj[prop] : props[prop];
    },
    set(obj, prop, value) {
      props[prop] = value;
      calls.push([`set:${String(prop)}`, [value]]);
      return true;
    },
  });
}

const callsOf = (ctx, method) => ctx.calls.filter(([m]) => m === method).map(([, args]) => args);

function makeTop(overrides = {}) {
  return {
    id: 1, userId: 'u1', name: 'an', avatarUrl: '', isBot: false,
    x: 200, y: 300, angle: 0.4, spin: 50, spinRatio: 0.5,
    radius: 28, hue: 120, shield: false, boost: false,
    alive: true, revived: false, place: null, ...overrides,
  };
}

// 1. truncateName an toàn theo code point.
assert.equal(truncateName('Minh', 10), 'Minh');
assert.equal(truncateName('abcdefghijk', 6), 'abcde…');
assert.equal(truncateName('😀😎🎉🎯', 3), '😀😎…');
assert.equal(truncateName(null, 10), '');

// 2. Không có ảnh: vẽ chữ cái đầu, không gọi drawImage.
const noImg = makeCtx();
drawTopBody(noImg, makeTop(), null, 1000);
assert.equal(callsOf(noImg, 'drawImage').length, 0);
const noImgTexts = callsOf(noImg, 'fillText').map(([text]) => text);
assert.ok(noImgTexts.includes('A'));
assert.equal(noImg.globalAlpha, 1);

// 3. Ảnh hoàn tất: drawImage một lần trong save/clip/restore, không vẽ chữ cái.
const imgCtx = makeCtx();
drawTopBody(imgCtx, makeTop(), { complete: true, naturalWidth: 64 }, 0);
assert.equal(callsOf(imgCtx, 'drawImage').length, 1);
assert.equal(callsOf(imgCtx, 'clip').length, 1);
const imgMethods = imgCtx.calls.map(([method]) => method);
const saveAt = imgMethods.indexOf('save');
const clipAt = imgMethods.indexOf('clip');
const drawAt = imgMethods.indexOf('drawImage');
const restoreAt = imgMethods.indexOf('restore');
assert.ok(saveAt >= 0 && saveAt < clipAt && clipAt < drawAt && drawAt < restoreAt);
assert.deepEqual(callsOf(imgCtx, 'fillText').map(([text]) => text), ['an']);

// 4. Khiên bật thêm đúng một lời gọi arc.
const shieldOff = makeCtx();
const shieldOn = makeCtx();
drawTopBody(shieldOff, makeTop({ shield: false }), null, 0);
drawTopBody(shieldOn, makeTop({ shield: true }), null, 0);
assert.equal(callsOf(shieldOn, 'arc').length, callsOf(shieldOff, 'arc').length + 1);

// 5. drawImage ném lỗi: vẫn restore và rơi về chữ cái.
const throwCtx = makeCtx({ failDrawImage: true });
drawTopBody(throwCtx, makeTop(), { complete: true, naturalWidth: 64 }, 0);
assert.equal(callsOf(throwCtx, 'drawImage').length, 1);
assert.ok(callsOf(throwCtx, 'fillText').map(([text]) => text).includes('A'));
assert.equal(callsOf(throwCtx, 'save').length, callsOf(throwCtx, 'restore').length);
assert.equal(throwCtx.globalAlpha, 1);

// 6. Sàn đủ bán kính không có vành đỏ; sàn nhỏ hơn có thêm một stroke.
const fullCtx = makeCtx();
drawArenaDisc(fullCtx, { cx: ARENA.cx, cy: ARENA.cy, r: ARENA.r }, 0);
const fullStrokes = callsOf(fullCtx, 'stroke').length;
const smallCtx = makeCtx();
drawArenaDisc(smallCtx, { cx: ARENA.cx, cy: ARENA.cy, r: ARENA.r - 40 }, 500);
assert.equal(callsOf(smallCtx, 'stroke').length, fullStrokes + 1);
assert.ok(smallCtx.calls.some(([m, args]) => m === 'set:strokeStyle' && args[0] === '#fe2c55'));
assert.equal(fullCtx.globalAlpha, 1);
assert.equal(smallCtx.globalAlpha, 1);