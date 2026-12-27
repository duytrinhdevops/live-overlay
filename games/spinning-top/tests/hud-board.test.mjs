import assert from 'node:assert/strict';
import { FEED_SIZE, LAYOUT, LEADERBOARD_SIZE } from '../src/core/config.js';
import { drawBoard } from '../src/render/hud-board.js';

function makeCtx() {
  const calls = [];
  const sets = [];
  const state = { fillStyle: '', strokeStyle: '', font: '', textAlign: '', textBaseline: '', globalAlpha: 1, lineWidth: 1, lineCap: 'butt', lineJoin: 'miter' };
  const ctx = new Proxy({ measureText: (text) => ({ width: String(text).length * 10 }) }, {
    get(target, prop) {
      if (prop in state) return state[prop];
      if (prop in target) return target[prop];
      return (...args) => {
        const call = { method: prop, args };
        if (prop === 'fillText') {
          call.globalAlpha = state.globalAlpha;
          call.textAlign = state.textAlign;
          call.font = state.font;
        }
        calls.push(call);
      };
    },
    set(target, prop, value) {
      state[prop] = value;
      sets.push(prop);
      return true;
    },
  });
  return { ctx, calls, sets };
}

const fillCalls = (calls) => calls.filter((call) => call.method === 'fillText');
const texts = (calls) => fillCalls(calls).map((call) => call.args[0]);

const entries = [
  { name: 'Minh', wins: 5, streak: 3, kos: 2 },
  { name: 'Lan', wins: 4, streak: 1, kos: 0 },
  { name: 'Nguyễn Văn A', wins: 3, streak: 2, kos: 1 },
];

// 1. Ba hạng mục vẽ đúng ba hàng, đủ thông tin và không có dòng trống.
{
  const rec = makeCtx();
  drawBoard(rec.ctx, { leaderboard: entries }, null, 0);
  const list = texts(rec.calls);
  assert.ok(list.includes('BẢNG VINH DANH'));
  for (const entry of entries) assert.ok(list.includes(entry.name));
  assert.equal(list.filter((text) => /^\d$/.test(text)).length, 3);
  assert.equal(list.filter((text) => /^\d+ lần$/.test(text)).length, 3);
  assert.ok(list.includes('chuỗi 3') && list.includes('chuỗi 2'));
  assert.equal(list.includes('chuỗi 1'), false);
  assert.ok(list.includes('2 KO') && list.includes('1 KO'));
  assert.equal(list.includes('0 KO'), false);
  assert.equal(list.includes('Chưa có ai được vinh danh · chat !join để tham gia'), false);
}

// 2. Bảng rỗng hiện dòng gợi ý và bảy hạng mục chỉ lấy LEADERBOARD_SIZE.
{
  const empty = makeCtx();
  drawBoard(empty.ctx, { leaderboard: [] }, null, 0);
  assert.ok(texts(empty.calls).includes('Chưa có ai được vinh danh · chat !join để tham gia'));
  const many = Array.from({ length: 7 }, (_, index) => ({ name: `P${index + 1}`, wins: 7 - index }));
  const rec = makeCtx();
  drawBoard(rec.ctx, { leaderboard: many }, null, 0);
  assert.deepEqual(texts(rec.calls).filter((text) => /^P\d+$/.test(text)), ['P1', 'P2', 'P3', 'P4', 'P5']);
  assert.equal(LEADERBOARD_SIZE, 5);
}

// 3. Ảnh đại diện được cắt trong clip; thiếu ảnh thì vẽ chữ cái đầu.
{
  const rec = makeCtx();
  drawBoard(rec.ctx, { leaderboard: [{ name: 'Minh', wins: 1, avatarImage: { complete: true, naturalWidth: 16 } }] }, null, 0);
  const drawIndex = rec.calls.findIndex((call) => call.method === 'drawImage');
  assert.equal(rec.calls.filter((call) => call.method === 'drawImage').length, 1);
  assert.ok(drawIndex > 0 && rec.calls.slice(0, drawIndex).some((call) => call.method === 'clip'));
  assert.equal(texts(rec.calls).includes('M'), false);
  const fallback = makeCtx();
  drawBoard(fallback.ctx, { leaderboard: [{ name: 'Minh', wins: 1 }] }, null, 0);
  assert.equal(fallback.calls.filter((call) => call.method === 'drawImage').length, 0);
  assert.ok(texts(fallback.calls).includes('M'));
}

// 4. Feed chỉ lấy 4 dòng mới nhất, dòng mới nhất sáng nhất.
{
  const feed = Array.from({ length: FEED_SIZE }, (_, index) => ({ kind: 'join', text: `Dòng ${index + 1}` }));
  const rec = makeCtx();
  drawBoard(rec.ctx, { leaderboard: [], feed }, null, 0);
  const lines = fillCalls(rec.calls).filter((call) => /^Dòng \d+$/.test(call.args[0]));
  assert.deepEqual(lines.map((call) => call.args[0]), ['Dòng 3', 'Dòng 4', 'Dòng 5', 'Dòng 6']);
  const alphas = lines.map((call) => call.globalAlpha);
  assert.equal(alphas[3], 1);
  assert.ok(alphas[0] < alphas[1] && alphas[1] < alphas[2] && alphas[2] < alphas[3]);
  assert.equal(rec.ctx.globalAlpha, 1);
}

// 5. Mỗi loại feed có icon path; loại lạ không ném lỗi.
{
  const pathOps = new Set(['beginPath', 'moveTo', 'lineTo', 'arc', 'closePath', 'fill', 'stroke']);
  const pathCount = (kind) => {
    const rec = makeCtx();
    assert.doesNotThrow(() => drawBoard(rec.ctx, { leaderboard: [], feed: [{ kind, text: 'Thử' }] }, null, 0));
    return rec.calls.filter((call) => pathOps.has(call.method)).length;
  };
  const baseline = pathCount('unknown');
  for (const kind of ['join', 'out', 'power', 'ko', 'win']) assert.ok(pathCount(kind) > baseline, `thiếu icon ${kind}`);
}

// 6. Snapshot rỗng không lỗi, hint đúng y, không shadowBlur và globalAlpha về 1.
{
  const rec = makeCtx();
  assert.doesNotThrow(() => drawBoard(rec.ctx, {}, null, 0));
  const hint = fillCalls(rec.calls).find((call) => call.args[0] === 'Chat !join · Like nạp đà · Quà = chiêu · Follow/Share = hồi sinh');
  assert.ok(hint);
  assert.equal(hint.args[2], LAYOUT.hintY);
  assert.equal(rec.sets.includes('shadowBlur'), false);
  assert.equal(rec.ctx.globalAlpha, 1);
}

// 7. Tên dài cắt theo code point, không làm vỡ emoji.
{
  const rec = makeCtx();
  drawBoard(rec.ctx, { leaderboard: [{ name: '😀'.repeat(20), wins: 1 }] }, null, 0);
  const nameCall = fillCalls(rec.calls).find((call) => call.textAlign === 'left' && String(call.args[0]).startsWith('😀'));
  const footer = nameCall ? nameCall.args[0] : '';
  assert.ok(footer, 'thiếu tên emoji');
  assert.ok(footer.endsWith('…'));
  assert.equal(Array.from(footer).length, 13);
  assert.ok(Array.from(footer).slice(0, -1).every((char) => char === '😀'));
}

// 8. Cột số nằm trong bảng và tên dài được rút ngắn bằng dấu ba chấm.
{
  const longName = 'Nguyễn Thị Thanh Tâm Anh Kiệt';
  const rec = makeCtx();
  drawBoard(rec.ctx, { leaderboard: [{ name: longName, wins: 123456, streak: 789, kos: 456 }] }, null, 0);
  const fills = fillCalls(rec.calls);
  const rightAligned = fills.filter((call) => call.textAlign === 'right');
  assert.ok(rightAligned.length >= 2, 'thiếu cột số căn phải');
  for (const call of rightAligned) {
    assert.ok(call.args[1] <= LAYOUT.board.x + LAYOUT.board.w - 44, `${call.args[0]} vượt mép phải`);
  }
  const nameCall = fills.find((call) => call.textAlign === 'left' && String(call.args[0]).startsWith('Nguyễn'));
  assert.ok(nameCall, 'thiếu tên đã cắt');
  assert.ok(nameCall.args[0].length < longName.length);
  assert.ok(nameCall.args[0].includes('…'));
}
