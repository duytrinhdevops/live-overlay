import assert from 'node:assert/strict';
import { ASSET, ITEM, ITEM_COLORS, TOP_RADIUS } from '../src/core/config.js';
import { drawAuras, drawItems } from '../src/render/items-draw.js';

function makeCtx() {
  const calls = [];
  const props = { globalAlpha: 1 };
  const target = {
    calls,
    beginPath() { calls.push(['beginPath', []]); },
    closePath() { calls.push(['closePath', []]); },
    arc(...args) { calls.push(['arc', args]); },
    moveTo(...args) { calls.push(['moveTo', args]); },
    lineTo(...args) { calls.push(['lineTo', args]); },
    fill() { calls.push(['fill', []]); },
    stroke() { calls.push(['stroke', []]); },
  };
  return new Proxy(target, {
    get(obj, prop) { return prop in obj ? obj[prop] : props[prop]; },
    set(obj, prop, value) { props[prop] = value; calls.push([`set:${String(prop)}`, [value]]); return true; },
  });
}
const opsOf = (ctx) => ctx.calls.filter(([method]) => !method.startsWith('set:'));
const arcsOf = (ctx) => ctx.calls.filter(([method]) => method === 'arc').map(([, args]) => args);
const alphasOf = (ctx) => ctx.calls.filter(([method]) => method === 'set:globalAlpha').map(([, args]) => args[0]);
const stylesOf = (ctx) => ctx.calls.filter(([method]) => method === 'set:strokeStyle' || method === 'set:fillStyle').map(([, args]) => args[0]);
const itemOf = (over = {}) => ({ id: 1, type: 'heal', x: 120, y: 340, life: 0.8, left: 10, ...over });
const topOf = (over = {}) => ({ x: 200, y: 300, radius: TOP_RADIUS, ...over });

// 1. Một vật phẩm vẽ arc tại đúng x,y và dùng màu ITEM_COLORS.
{
  const ctx = makeCtx();
  drawItems(ctx, [itemOf({ type: 'heal', x: 111, y: 222 })], 0);
  assert.ok(arcsOf(ctx).some(([x, y]) => x === 111 && y === 222));
  assert.ok(stylesOf(ctx).includes(ITEM_COLORS.heal));
  assert.equal(ctx.globalAlpha, 1);
}

// 2. Năm loại có chuỗi thao tác glyph khác nhau và đúng màu riêng.
{
  const types = Object.keys(ITEM_COLORS);
  assert.equal(types.length, 5);
  const signatures = types.map((type) => {
    const ctx = makeCtx();
    drawItems(ctx, [itemOf({ type })], 0);
    assert.ok(stylesOf(ctx).includes(ITEM_COLORS[type]), `màu ${type}`);
    return opsOf(ctx).filter(([method]) => method !== 'arc').map(([method, args]) => `${method}:${args.join(',')}`).join('|');
  });
  assert.equal(new Set(signatures).size, 5);
}

// 3. left <= blinkLast nhấp nháy theo thời gian; left lớn hơn thì không.
{
  const blinking = itemOf({ left: ITEM.blinkLast });
  const bright = makeCtx();
  const dim = makeCtx();
  drawItems(bright, [blinking], 0);
  drawItems(dim, [blinking], 100);
  assert.notDeepEqual(alphasOf(bright), alphasOf(dim));
  assert.ok(alphasOf(dim).some((alpha) => alpha < 1 && alpha > 0));
  assert.ok(alphasOf(bright).every((alpha) => alpha > 0));
  assert.equal(bright.globalAlpha, 1);
  assert.equal(dim.globalAlpha, 1);
  const calmA = makeCtx();
  const calmB = makeCtx();
  drawItems(calmA, [itemOf({ left: 10 })], 0);
  drawItems(calmB, [itemOf({ left: 10 })], 100);
  assert.deepEqual(alphasOf(calmB), alphasOf(calmA));
}

// 4. Mảng rỗng, null hoặc toàn phần tử rác thì không vẽ gì.
{
  for (const input of [[], null, undefined]) {
    const ctx = makeCtx();
    drawItems(ctx, input, 0);
    assert.equal(opsOf(ctx).length, 0);
    assert.equal(ctx.globalAlpha, 1);
  }
  const junk = makeCtx();
  drawItems(junk, [null, undefined, {}, { x: NaN, y: 5, type: 'heal' }, { x: '1', y: 2, type: 'heal' }], 0);
  assert.equal(opsOf(junk).length, 0);
}
// 5. Hào quang: giant hai arc vàng/hồng, magnet ba cung tím, không cờ thì trống, cả hai thì đủ.
{
  const base = TOP_RADIUS * ASSET.bladeScale * 1.14;
  const giant = makeCtx();
  drawAuras(giant, topOf({ giant: 1 }), 0);
  assert.equal(arcsOf(giant).length, 2);
  assert.ok(arcsOf(giant).every(([x, y, r]) => x === 200 && y === 300 && Math.abs(r - base) / base < 0.1));
  assert.deepEqual(new Set(stylesOf(giant)), new Set(['#ffd23f', '#ff4fa3']));
  assert.equal(giant.globalAlpha, 1);
  const ring = TOP_RADIUS * ASSET.bladeScale * 1.38;
  const magnet = makeCtx();
  drawAuras(magnet, topOf({ magnet: 2 }), 0);
  assert.equal(arcsOf(magnet).length, 3);
  assert.ok(arcsOf(magnet).every(([x, y, r]) => x === 200 && y === 300 && Math.abs(r - ring) < 1e-9));
  assert.ok(stylesOf(magnet).every((style) => style === ITEM_COLORS.magnet));
  assert.equal(magnet.globalAlpha, 1);
  const none = makeCtx();
  drawAuras(none, topOf({ giant: 0, magnet: 0 }), 500);
  assert.equal(opsOf(none).length, 0);
  assert.equal(none.globalAlpha, 1);
  const both = makeCtx();
  drawAuras(both, topOf({ giant: 1, magnet: 1 }), 123);
  assert.equal(arcsOf(both).length, 5);
  assert.equal(both.globalAlpha, 1);
}

// 6. Dữ liệu rác không ném lỗi.
{
  assert.doesNotThrow(() => {
    const ctx = makeCtx();
    drawItems(ctx, [null, 5, 'x', {}, { x: 1, y: 2, type: '__proto__', left: 'soon' },
      { x: 3, y: 4, type: 'heal', left: null }, { x: Infinity, y: 0, type: 'giant', left: 0 }], NaN);
    drawItems(ctx, 42, 10);
    drawItems(null, [itemOf()], 0);
    drawAuras(ctx, null, 0);
    drawAuras(ctx, {}, 0);
    drawAuras(ctx, { x: NaN, y: 0, radius: 30, giant: 1, magnet: 1 }, 0);
    drawAuras(ctx, { x: 1, y: 2, radius: 'bad', giant: 1, magnet: 1 }, 0);
    drawAuras(ctx, topOf({ giant: true, magnet: true }), -Infinity);
    assert.equal(ctx.globalAlpha, 1);
  });
}