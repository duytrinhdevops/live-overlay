import assert from 'node:assert/strict';
import { ASSET } from '../src/core/config.js';
import { drawTopSprite } from '../src/render/top-sprite.js';

function makeCtx({ failDrawImage = false } = {}) {
  const calls = [];
  const props = { globalAlpha: 1 };
  const target = {
    calls,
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
      if (prop in obj) return obj[prop];
      if (prop in props) return props[prop];
      return (...args) => calls.push([String(prop), args]);
    },
    set(obj, prop, value) {
      props[prop] = value;
      calls.push([`set:${String(prop)}`, [value]]);
      return true;
    },
  });
}

const callsOf = (ctx, method) => ctx.calls.filter(([name]) => name === method).map(([, args]) => args);

const BLADE = { complete: true, naturalWidth: 384 };
const AVATAR = { complete: true, naturalWidth: 64 };
const assetsWithBlade = { get: (name) => (name === 'blade' ? BLADE : null) };
const assetsWithoutBlade = { get: () => null };

function makeTop(overrides = {}) {
  return {
    id: 1, name: 'an', x: 200, y: 300, angle: 0.7, radius: 34,
    hue: 140, spinRatio: 0.5, shield: false, boost: false, ...overrides,
  };
}

// 1. Lưỡi ảnh: đúng một drawImage, có xoay theo top.angle và đúng nửa cạnh đích.
const top = makeTop();
const bladeCtx = makeCtx();
drawTopSprite(bladeCtx, top, assetsWithBlade, null, 1000, null);
const bladeDraws = callsOf(bladeCtx, 'drawImage').filter(([image]) => image === BLADE);
assert.equal(bladeDraws.length, 1);
const [, , , width, height] = bladeDraws[0];
const expectedHalf = (top.radius * ASSET.bladeScale) / ASSET.bladeTipRatio;
assert.equal(width, expectedHalf * 2);
assert.equal(height, expectedHalf * 2);
assert.ok(callsOf(bladeCtx, 'rotate').some(([angle]) => angle === top.angle));
assert.ok(callsOf(bladeCtx, 'fillText').some(([text]) => text === 'A'));
assert.equal(bladeCtx.globalAlpha, 1);

// 2. Ảnh đại diện là drawImage thứ hai, nằm trong clip đúng bán kính hub.
const avatarCtx = makeCtx();
drawTopSprite(avatarCtx, top, assetsWithBlade, AVATAR, 1000, null);
const imageDraws = callsOf(avatarCtx, 'drawImage');
assert.equal(imageDraws.length, 2);
assert.equal(imageDraws[1][0], AVATAR);
const hubClipR = top.radius * ASSET.bladeScale * ASSET.bladeHubRatio * 1.02;
assert.ok(callsOf(avatarCtx, 'arc').some(([, , radius]) => Math.abs(radius - hubClipR) < 1e-9));
const clipAt = avatarCtx.calls.findIndex(([method]) => method === 'clip');
const avatarAt = avatarCtx.calls.findIndex(([method, args]) => method === 'drawImage' && args[0] === AVATAR);
assert.ok(clipAt >= 0 && clipAt < avatarAt);
assert.ok(!callsOf(avatarCtx, 'fillText').some(([text]) => text === 'A'));
assert.equal(avatarCtx.globalAlpha, 1);
// 3. Khiên thêm đúng một cung được tô; tăng tốc thêm vòng lửa và bốn đốm lửa.
const noShieldCtx = makeCtx();
const shieldCtx = makeCtx();
drawTopSprite(noShieldCtx, makeTop({ shield: false }), assetsWithBlade, null, 1000, null);
drawTopSprite(shieldCtx, makeTop({ shield: true }), assetsWithBlade, null, 1000, null);
assert.equal(callsOf(shieldCtx, 'arc').length, callsOf(noShieldCtx, 'arc').length + 1);
assert.equal(callsOf(shieldCtx, 'fill').length, callsOf(noShieldCtx, 'fill').length + 1);
const noBoostCtx = makeCtx();
const boostCtx = makeCtx();
drawTopSprite(noBoostCtx, makeTop({ boost: false }), assetsWithBlade, null, 1000, null);
drawTopSprite(boostCtx, makeTop({ boost: true }), assetsWithBlade, null, 1000, null);
assert.equal(callsOf(boostCtx, 'arc').length, callsOf(noBoostCtx, 'arc').length + 5);
assert.equal(callsOf(boostCtx, 'fill').length, callsOf(noBoostCtx, 'fill').length + 4);
assert.equal(boostCtx.globalAlpha, 1);
// 4. Vệt tốc độ chỉ xuất hiện khi vượt ngưỡng 140 px/s.
const stillCtx = makeCtx();
const fastCtx = makeCtx();
const slowCtx = makeCtx();
drawTopSprite(stillCtx, top, assetsWithBlade, null, 1000, null);
drawTopSprite(fastCtx, top, assetsWithBlade, null, 1000, { vx: 300, vy: 0 });
drawTopSprite(slowCtx, top, assetsWithBlade, null, 1000, { vx: 50, vy: 0 });
assert.equal(callsOf(fastCtx, 'moveTo').length, callsOf(stillCtx, 'moveTo').length + 3);
assert.equal(callsOf(fastCtx, 'lineTo').length, callsOf(stillCtx, 'lineTo').length + 3);
assert.equal(callsOf(slowCtx, 'moveTo').length, callsOf(stillCtx, 'moveTo').length);
assert.equal(callsOf(slowCtx, 'lineTo').length, callsOf(stillCtx, 'lineTo').length);
assert.equal(fastCtx.globalAlpha, 1);
// 5. Thiếu ảnh lưỡi: không drawImage, vẽ đủ sáu nan hoa và không ném lỗi.
const fallbackCtx = makeCtx();
drawTopSprite(fallbackCtx, top, assetsWithoutBlade, null, 1000, null);
assert.equal(callsOf(fallbackCtx, 'drawImage').length, 0);
const spokeStarts = callsOf(fallbackCtx, 'moveTo').filter(([mx, my]) => Math.abs(Math.hypot(mx - top.x, my - top.y) - top.radius * 0.62) < 1e-9);
assert.equal(spokeStarts.length, 6);
assert.equal(fallbackCtx.globalAlpha, 1);
// 6. drawImage ném lỗi: vẫn cân bằng save/restore, rơi về chữ cái và giữ alpha 1.
const throwCtx = makeCtx({ failDrawImage: true });
drawTopSprite(throwCtx, top, assetsWithBlade, AVATAR, 1000, null);
assert.equal(callsOf(throwCtx, 'drawImage').length, 2);
assert.ok(callsOf(throwCtx, 'fillText').some(([text]) => text === 'A'));
assert.equal(callsOf(throwCtx, 'save').length, callsOf(throwCtx, 'restore').length);
assert.equal(throwCtx.globalAlpha, 1);
// 7. Thiếu motion và spinRatio vẫn vẽ xong, trả globalAlpha về 1.
const bareCtx = makeCtx();
const bareTop = makeTop();
delete bareTop.spinRatio;
assert.doesNotThrow(() => drawTopSprite(bareCtx, bareTop, assetsWithBlade, null, 0));
assert.equal(bareCtx.globalAlpha, 1);