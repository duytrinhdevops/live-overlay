import assert from 'node:assert/strict';
import { FEED_SIZE, LAYOUT, LEADERBOARD_SIZE, VIEW } from '../src/core/config.js';
import { drawHud, formatTime, shortName } from '../src/render/hud.js';

// Context giả ghi lại mọi lời gọi và phép gán thuộc tính Canvas 2D.
function createRecordingContext() {
  const calls = [];
  const propertySets = [];
  const state = {
    fillStyle: '',
    strokeStyle: '',
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    lineWidth: 1,
  };
  const target = {
    measureText(text) {
      return { width: String(text).length * 10 };
    },
  };

  const ctx = new Proxy(target, {
    get(object, property) {
      if (property in state) return state[property];
      if (property in object) return object[property];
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
      propertySets.push({ property, value });
      return true;
    },
  });

  return { ctx, calls, propertySets };
}

function fillTextCalls(calls) {
  return calls.filter((call) => call.method === 'fillText');
}

function textsOf(calls) {
  return fillTextCalls(calls).map((call) => call.args[0]);
}

const arena = { cx: 360, cy: 600, r: 320 };
const sampleTop = {
  id: 1,
  userId: 'u1',
  name: 'Minh',
  avatarUrl: '',
  isBot: false,
  x: 410,
  y: 600,
  angle: 0,
  spin: 80,
  spinRatio: 0.8,
  radius: 28,
  hue: 200,
  shield: false,
  boost: false,
  alive: true,
  revived: false,
  place: null,
};
const leaderboard = [
  { userId: 'u1', name: 'Minh', wins: 5, streak: 2 },
  { userId: 'u2', name: 'Lan', wins: 4, streak: 0 },
  { userId: 'u3', name: 'Nguyễn Văn A', wins: 3, streak: 1 },
  { userId: 'u4', name: 'Tú', wins: 2, streak: 0 },
  { userId: 'u5', name: 'Hùng', wins: 1, streak: 1 },
  { userId: 'u6', name: 'Mai', wins: 0, streak: 0 },
  { userId: 'u7', name: 'Bảo', wins: 0, streak: 0 },
];
const feed = [
  { text: 'An lên sân khấu', kind: 'join' },
  { text: 'Bình lên sân khấu', kind: 'join' },
  { text: 'Chi hết đà', kind: 'out' },
  { text: 'Dũng lao thẳng!', kind: 'power' },
  { text: 'Giang có khiên', kind: 'power' },
  { text: 'Hạnh tăng tốc', kind: 'power' },
  { text: 'Lan rơi khỏi sàn', kind: 'out' },
  { text: 'Minh thắng ván 2!', kind: 'win' },
];

const lobbySnap = {
  phase: 'lobby',
  round: 1,
  timeLeft: null,
  countdown: null,
  arena,
  tops: [],
  counts: { alive: 0, total: 0 },
  fx: [],
  feed: [feed[0]],
  leaderboard: leaderboard.slice(0, 1),
  winner: null,
};
const countdownSnap = {
  phase: 'countdown',
  round: 1,
  timeLeft: 4.2,
  countdown: 5,
  arena,
  tops: [sampleTop],
  counts: { alive: 1, total: 1 },
  fx: [],
  feed: feed.slice(0, 2),
  leaderboard: [],
  winner: null,
};
const battleSnap = {
  phase: 'battle',
  round: 2,
  timeLeft: 65.2,
  countdown: null,
  arena,
  tops: [sampleTop, { ...sampleTop, id: 2, userId: 'u2', alive: false }],
  counts: { alive: 4, total: 7 },
  fx: [{ type: 'hit', x: 360, y: 600 }],
  feed,
  leaderboard,
  winner: null,
};
const humanWinner = {
  userId: 'u1',
  name: 'Nguyễn Văn A',
  avatarUrl: 'https://example.com/avatar.png',
  avatarImage: { complete: true },
  isBot: false,
  wins: 5,
  streak: 2,
};
const resultsSnap = {
  phase: 'results',
  round: 2,
  timeLeft: 7.3,
  countdown: null,
  arena,
  tops: [],
  counts: { alive: 1, total: 7 },
  fx: [],
  feed,
  leaderboard,
  winner: humanWinner,
};

// 1. formatTime làm tròn đúng, không hiện 0:00 khi còn dưới 1 giây.
assert.equal(formatTime(-1), '0:00');
assert.equal(formatTime(NaN), '0:00');
assert.equal(formatTime(undefined), '0:00');
assert.equal(formatTime(0), '0:00');
assert.equal(formatTime(0.2), '0:01');
assert.equal(formatTime(65.2), '1:05');
assert.equal(formatTime(60), '1:00');
assert.equal(formatTime(90), '1:30');
assert.equal(formatTime(605), '10:05');

// 2. shortName cắt theo code point, không làm vỡ emoji.
assert.equal(shortName('Nguyễn Văn A', 8), 'Nguyễn …');
assert.equal(shortName('Minh', 8), 'Minh');
assert.equal(shortName('😀😀😀😀😀', 4), '😀😀😀…');
assert.equal(shortName('', 8), '');
assert.equal(shortName(null, 8), '');

// 3. drawHud không ném lỗi với bốn phase, snapshot rỗng và snapshot thiếu field.
for (const [label, snap, nowMs] of [
  ['lobby', lobbySnap, 0],
  ['countdown', countdownSnap, 1000],
  ['battle', battleSnap, 2000],
  ['results', resultsSnap, 3000],
  ['rỗng', {}, 0],
  ['battle thiếu field', { phase: 'battle' }, 0],
  ['countdown thiếu field', { phase: 'countdown' }, 0],
  ['results thiếu field', { phase: 'results', winner: {} }, NaN],
]) {
  const { ctx, propertySets } = createRecordingContext();
  assert.doesNotThrow(() => drawHud(ctx, snap, nowMs), `drawHud ném lỗi ở ${label}`);
  assert.equal(propertySets.some((entry) => entry.property === 'shadowBlur'), false);
}

// 4. Lobby có tiêu đề và gợi ý tham gia, không vẽ đè lên sàn.
{
  const { ctx, calls } = createRecordingContext();
  drawHud(ctx, lobbySnap, 0);
  const texts = textsOf(calls);
  assert.ok(texts.includes('ĐẤU TRƯỜNG CON QUAY'));
  assert.ok(texts.includes('Chat !join để tham gia'));
}

// 5. Countdown vẽ số lớn ở giữa sàn cùng dòng trạng thái.
{
  const { ctx, calls } = createRecordingContext();
  drawHud(ctx, countdownSnap, 1234);
  const textCalls = fillTextCalls(calls);
  const texts = textCalls.map((call) => call.args[0]);
  assert.ok(texts.includes('Đăng ký còn 5 giây'));
  const numberCall = textCalls.find((call) => call.args[0] === '5');
  assert.ok(numberCall, 'không tìm thấy số đếm ngược được vẽ');
  assert.ok(numberCall.font.includes('240px'));
}

// 6. Results vẽ nhãn, tên người thắng, chuỗi và tổng thắng.
{
  const { ctx, calls } = createRecordingContext();
  drawHud(ctx, resultsSnap, 500);
  const texts = textsOf(calls);
  assert.ok(texts.includes('NGƯỜI THẮNG'));
  assert.ok(texts.includes('Nguyễn Văn A'));
  assert.ok(texts.includes('Chuỗi vinh danh 2'));
  assert.ok(texts.includes('Tổng vinh danh 5'));
  assert.equal(calls.filter((call) => call.method === 'drawImage').length, 1);
}

// 7. Bot thắng hiển thị thông báo riêng và không có chuỗi thắng.
{
  const botSnap = {
    ...resultsSnap,
    winner: { userId: 'bot-1', name: 'Bot Sấm', isBot: true, wins: 0, streak: 0 },
  };
  const { ctx, calls } = createRecordingContext();
  drawHud(ctx, botSnap, 500);
  const texts = textsOf(calls);
  assert.ok(texts.includes('NGƯỜI THẮNG'));
  assert.ok(texts.includes('Bot trụ lại lượt này'));
  assert.ok(texts.includes('B'));
  assert.equal(texts.some((text) => text.startsWith('Chuỗi vinh danh')), false);
}

// 8. Ảnh đại diện chưa sẵn sàng thì vẽ chữ cái đầu.
{
  const fallbackSnap = {
    ...resultsSnap,
    winner: { ...humanWinner, avatarImage: { complete: false } },
  };
  const { ctx, calls } = createRecordingContext();
  drawHud(ctx, fallbackSnap, 500);
  const texts = textsOf(calls);
  assert.ok(texts.includes('N'));
  assert.equal(calls.filter((call) => call.method === 'drawImage').length, 0);
}

// 9. Footer vẽ đúng min(leaderboard.length, LEADERBOARD_SIZE) dòng xếp hạng.
{
  const { ctx, calls } = createRecordingContext();
  drawHud(ctx, battleSnap, 100);
  const texts = textsOf(calls);
  const rankRows = texts.filter((text) => /^#\d+ /.test(text));
  assert.equal(rankRows.length, Math.min(leaderboard.length, LEADERBOARD_SIZE));
  assert.equal(rankRows[0], '#1 Minh  ·  5 lần  ·  chuỗi 2');

  assert.ok(texts.includes('BẢNG VINH DANH'));
  assert.ok(texts.includes('Chat !join · Like nạp đà · Quà = chiêu · Follow/Share = hồi sinh'));

  const shortSnap = { ...battleSnap, leaderboard: leaderboard.slice(0, 3) };
  const shortCtx = createRecordingContext();
  drawHud(shortCtx.ctx, shortSnap, 100);
  const shortRows = textsOf(shortCtx.calls).filter((text) => /^#\d+ /.test(text));
  assert.equal(shortRows.length, 3);
}

// 10. Feed chỉ lấy FEED_SIZE dòng cuối, dòng mới nhất sáng nhất.
{
  const { ctx, calls } = createRecordingContext();
  drawHud(ctx, battleSnap, 100);
  const feedCalls = fillTextCalls(calls).filter((call) =>
    [
      'Chi hết đà',
      'Dũng lao thẳng!',
      'Giang có khiên',
      'Hạnh tăng tốc',
      'Lan rơi khỏi sàn',
      'Minh thắng ván 2!',
    ].includes(call.args[0]),
  );
  assert.equal(feedCalls.length, FEED_SIZE);
  assert.equal(feedCalls[0].globalAlpha, 0.45);
  assert.equal(feedCalls[feedCalls.length - 1].globalAlpha, 1);
}

// 11. Assets sẵn sàng thì dùng HUD v2 theo thứ tự title → board → results.
{
  const assets = { ready: () => true, get: () => null };
  const { ctx, calls } = createRecordingContext();
  drawHud(ctx, resultsSnap, 500, assets);
  const textCalls = fillTextCalls(calls);
  const texts = textCalls.map((call) => call.args[0]);

  assert.ok(texts.includes('ĐẤU TRƯỜNG CON QUAY'));
  const headerCall = textCalls.find((call) => call.args[0] === 'BẢNG VINH DANH');
  assert.ok(headerCall);
  assert.equal(headerCall.args[2], LAYOUT.board.y + LAYOUT.board.h * 0.16);

  const resultsCall = textCalls.find((call) => call.args[0] === 'Tổng vinh danh 5');
  assert.ok(resultsCall);

  const hintCall = textCalls.find((call) =>
    call.args[0] === 'Chat !join · Like nạp đà · Quà = chiêu · Follow/Share = hồi sinh',
  );
  assert.ok(hintCall);
  assert.equal(hintCall.args[2], LAYOUT.hintY);
  assert.notEqual(hintCall.args[2], VIEW.height - 22);

  const titleIndex = textCalls.findIndex((call) => call.args[0] === 'ĐẤU TRƯỜNG CON QUAY');
  const boardIndex = textCalls.indexOf(headerCall);
  const winnerIndex = textCalls.indexOf(resultsCall);
  assert.ok(titleIndex >= 0 && titleIndex < boardIndex && boardIndex < winnerIndex);
}

// 12. Không có assets hoặc assets chưa sẵn sàng thì giữ nguyên cách vẽ cũ.
{
  const baseline = createRecordingContext();
  drawHud(baseline.ctx, battleSnap, 100);

  const legacyHint = fillTextCalls(baseline.calls).find((call) =>
    call.args[0] === 'Chat !join · Like nạp đà · Quà = chiêu · Follow/Share = hồi sinh',
  );
  assert.ok(legacyHint);
  assert.equal(legacyHint.args[2], VIEW.height - 22);

  for (const assets of [undefined, null, { ready: () => false, get: () => null }, { get: () => null }]) {
    const run = createRecordingContext();
    drawHud(run.ctx, battleSnap, 100, assets);
    assert.deepEqual(run.calls, baseline.calls);
    assert.deepEqual(run.propertySets, baseline.propertySets);
  }
}

// 13. Snapshot rỗng không ném lỗi ở cả chế độ cũ lẫn HUD v2.
{
  const readyAssets = { ready: () => true, get: () => null };
  for (const [label, assets] of [['cũ', undefined], ['v2', readyAssets]]) {
    const { ctx } = createRecordingContext();
    assert.doesNotThrow(
      () => drawHud(ctx, {}, 0, assets),
      `drawHud ném lỗi với snapshot rỗng ở chế độ ${label}`,
    );
  }
}