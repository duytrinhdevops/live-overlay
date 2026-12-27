import assert from 'node:assert/strict';
import { COLORS, LAYOUT } from '../src/core/config.js';
import { drawTitleBar } from '../src/render/hud-title.js';

// Context giả ghi lại lời gọi và thuộc tính để kiểm tra chữ, đường vẽ và globalAlpha.
function createRecordingContext({ withRoundRect = true } = {}) {
  const calls = [];
  const sets = [];
  const state = { fillStyle: '', strokeStyle: '', font: '', textAlign: '', textBaseline: '', globalAlpha: 1, lineWidth: 1, lineJoin: '', lineCap: '' };
  const ctx = new Proxy({}, {
    get(object, property) {
      if (property in state) return state[property];
      if (property === 'measureText') return (text) => ({ width: Array.from(String(text)).length * 10 });
      if (property === 'createLinearGradient') return (...args) => {
        calls.push({ method: 'createLinearGradient', args });
        return { addColorStop(offset, color) { calls.push({ method: 'addColorStop', args: [offset, color] }); } };
      };
      if (property === 'roundRect' && !withRoundRect) return undefined;
      return (...args) => {
        const call = { method: property, args };
        if (property === 'fillText') {
          call.font = state.font;
          call.fillStyle = state.fillStyle;
          call.textAlign = state.textAlign;
          call.globalAlpha = state.globalAlpha;
        }
        calls.push(call);
      };
    },
    set(object, property, value) {
      state[property] = value;
      sets.push({ property, value });
      return true;
    },
  });
  return { ctx, calls, sets, getAlpha: () => state.globalAlpha };
}

const fillTextCalls = (calls) => calls.filter((call) => call.method === 'fillText');
const textsOf = (calls) => fillTextCalls(calls).map((call) => call.args[0]);

// Kiểm tra mọi toạ độ bo góc/cung/đường của viên thuốc nằm trong LAYOUT.pill.
function assertPillBounds(calls) {
  const minX = LAYOUT.pill.x;
  const maxX = LAYOUT.pill.x + LAYOUT.pill.w;
  const minY = LAYOUT.pill.y;
  const maxY = LAYOUT.pill.y + LAYOUT.pill.h;
  const check = (x, y) => {
    assert.ok(x >= minX && x <= maxX, `x=${x} ngoài pill`);
    assert.ok(y >= minY && y <= maxY, `y=${y} ngoài pill`);
  };
  for (const call of calls) {
    if (call.method === 'roundRect' || call.method === 'rect') {
      check(call.args[0], call.args[1]);
      check(call.args[0] + call.args[2], call.args[1] + call.args[3]);
    } else if (call.method === 'arc') {
      const [cx, cy, r] = call.args;
      check(cx - r, cy - r);
      check(cx + r, cy + r);
    } else if (call.method === 'moveTo' || call.method === 'lineTo' || call.method === 'arcTo') {
      for (let i = 0; i + 1 < call.args.length; i += 2) check(call.args[i], call.args[i + 1]);
    }
  }
}

const cases = [
  { label: 'lobby', snap: { phase: 'lobby' }, expected: ['Chat !join để tham gia'] },
  { label: 'countdown', snap: { phase: 'countdown', countdown: 7 }, expected: ['Đăng ký còn 7 giây'] },
  { label: 'battle', snap: { phase: 'battle', timeLeft: 76.2, counts: { alive: 9, total: 16 } }, expected: ['1:17', 'Còn 9/16 quay'] },
  { label: 'results', snap: { phase: 'results', round: 3 }, expected: ['Ván 3 kết thúc'] },
];

// 1. Mỗi phase vẽ đúng chuỗi, tiêu đề căn giữa bản tin, gradient đúng và alpha kết thúc bằng 1.
for (const item of cases) {
  const env = createRecordingContext();
  assert.doesNotThrow(() => drawTitleBar(env.ctx, item.snap, null, 0));
  const texts = textsOf(env.calls);
  for (const expected of item.expected) assert.ok(texts.includes(expected), `${item.label} thiếu "${expected}"`);
  const title = fillTextCalls(env.calls).find((call) => call.args[0] === 'ĐẤU TRƯỜNG CON QUAY');
  assert.ok(title, `${item.label} thiếu tiêu đề`);
  assert.equal(title.args[1], LAYOUT.banner.x + LAYOUT.banner.w / 2);
  assert.equal(env.calls.filter((call) => call.method === 'createLinearGradient').length, 1);
  const stops = env.calls.filter((call) => call.method === 'addColorStop').map((call) => call.args[1]);
  assert.deepEqual(stops, [COLORS.primary, COLORS.text, COLORS.secondary]);
  assert.equal(env.getAlpha(), 1);
  assert.equal(env.sets.some((entry) => entry.property === 'shadowBlur'), false);
  assertPillBounds(env.calls);
}
// 2. Số quay còn sống trong phase battle phải được vẽ vàng đè lên dòng trắng.
{
  const env = createRecordingContext();
  drawTitleBar(env.ctx, cases[2].snap, {}, 0);
  const aliveCall = fillTextCalls(env.calls).find((call) => call.args[0] === '9');
  assert.ok(aliveCall);
  assert.equal(aliveCall.fillStyle, '#ffd23f');
}

// 3. Cả đường roundRect và fallback arcTo đều nằm trong LAYOUT.pill.
for (const withRoundRect of [true, false]) {
  const env = createRecordingContext({ withRoundRect });
  drawTitleBar(env.ctx, { phase: 'lobby' }, null, 0);
  assertPillBounds(env.calls);
  if (!withRoundRect) assert.ok(env.calls.some((call) => call.method === 'arcTo'));
}

// 4. Snapshot rỗng, snap null và assets null không được ném lỗi; alpha luôn trả về 1.
for (const snap of [{}, null]) {
  const env = createRecordingContext();
  assert.doesNotThrow(() => drawTitleBar(env.ctx, snap, null, NaN));
  assert.equal(env.getAlpha(), 1);
  assert.ok(textsOf(env.calls).includes('ĐẤU TRƯỜNG CON QUAY'));
}

// 5. Context null cũng không làm hỏng vòng vẽ.
assert.doesNotThrow(() => drawTitleBar(null, {}, null, 0));