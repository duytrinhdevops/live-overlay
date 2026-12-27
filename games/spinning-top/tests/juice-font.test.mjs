// Font chữ popup/bóng ma phải cùng bộ font với HUD (có glyph tiếng Việt) và ký tự đầu của tên emoji phải trọn vẹn.
import assert from 'node:assert/strict';
import { createJuice } from '../src/render/juice.js';

function recordingCtx() {
  const fonts = [];
  const texts = [];
  const target = {};
  const ctx = new Proxy(target, {
    get(t, prop) {
      if (prop === '__fonts') return fonts;
      if (prop === '__texts') return texts;
      if (prop === 'measureText') return (text) => ({ width: String(text).length * 8 });
      if (prop in t) return t[prop];
      return (...args) => { if (prop === 'fillText') texts.push(args[0]); };
    },
    set(t, prop, value) { if (prop === 'font') fonts.push(String(value)); t[prop] = value; return true; },
  });
  return ctx;
}

const juice = createJuice({ rng: () => 0.5 });
const tops = [{ id: 1, name: '😀 Vui', avatarUrl: '', hue: 120 }, { id: 2, name: 'Ngọc Ẩn', avatarUrl: '', hue: 200 }];
juice.onSnapshot({
  arena: { cx: 360, cy: 540, r: 268 }, tops,
  fx: [
    { type: 'out', id: 1, x: 300, y: 400, reason: 'ring', by: 2, byName: 'Ngọc Ẩn', hue: 120 },
    { type: 'shockwave', id: 2, x: 360, y: 500 },
  ],
});
juice.update(0.05);
const ctx = recordingCtx();
juice.drawGhosts(ctx, () => null);
juice.drawPopups(ctx);

assert.ok(ctx.__fonts.length > 0, 'phải có đặt font');
for (const font of ctx.__fonts) {
  assert.ok(font.startsWith('bold '), `font phải đậm thật (bold), nhận: ${font}`);
  assert.ok(font.includes('Segoe UI') && font.includes('Arial'), `phải dùng bộ font của HUD, nhận: ${font}`);
  assert.ok(!font.includes('800'), `không dùng độ đậm 800: ${font}`);
}
assert.ok(ctx.__texts.includes('😀'), 'chữ cái đầu của tên emoji phải là cả emoji, không bị cắt đôi');
assert.ok(ctx.__texts.some((t) => /HẠ GỤC|hạ gục/i.test(t)), 'popup hạ gục có dấu tiếng Việt');
console.log('juice-font ok');
