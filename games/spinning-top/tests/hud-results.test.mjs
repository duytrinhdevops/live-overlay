import assert from 'node:assert/strict';
import { BATTLE_MAX_SECONDS, COLORS, LAYOUT, REGISTER_SECONDS, VIEW } from '../src/core/config.js';
import { drawResults } from '../src/render/hud-results.js';

// Context giả ghi lại lời gọi, thuộc tính và giá trị alpha/fillStyle tại thời điểm vẽ.
function createRecordingContext(measure) {
  const calls = [];
  const sets = [];
  const state = { fillStyle: '', strokeStyle: '', font: '', textAlign: '', textBaseline: '', globalAlpha: 1, lineWidth: 1, lineCap: '', lineJoin: '' };
  const ctx = new Proxy({}, {
    get(object, property) {
      if (property in state) return state[property];
      if (property === 'measureText') return (text) => ({
        width: measure ? measure(text, state.font) : Array.from(String(text)).length * 10,
      });
      return (...args) => {
        calls.push({
          method: property,
          args,
          fillStyle: state.fillStyle,
          strokeStyle: state.strokeStyle,
          font: state.font,
          globalAlpha: state.globalAlpha,
        });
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

const callsOf = (calls, method) => calls.filter((call) => call.method === method);
const textsOf = (calls) => callsOf(calls, 'fillText').map((call) => call.args[0]);
const fontPxOf = (call) => Number((/(\d+(?:\.\d+)?)px/.exec(String(call.font)) || [])[1]);
const cardMaxWidth = (ratio) => LAYOUT.winnerCard.w * ratio;
function createFontAwareContext() {
  return createRecordingContext((text, font) => {
    const px = Number((/(\d+(?:\.\d+)?)px/.exec(String(font)) || [])[1]) || 0;
    return String(text).length * (px * 0.55);
  });
}
const cardImage = { complete: true, naturalWidth: 440 };
const withCard = { get(name) { return name === 'winnerCard' ? cardImage : null; } };
const withoutCard = { get() { return null; } };
// 1. Đếm ngược: đúng số, có cung tiến trình cyan và nhịp phóng khác nhau khi giây mới đổi.
{
  const env = createRecordingContext();
  drawResults(env.ctx, { phase: 'countdown', countdown: 8, timeLeft: 7.95 }, null, 1000);
  assert.ok(textsOf(env.calls).includes('8'));
  const ratio = 7.95 / REGISTER_SECONDS;
  assert.ok(callsOf(env.calls, 'arc').some((call) => Math.abs(call.args[4] - call.args[3] - Math.PI * 2 * ratio) < 1e-9));
  assert.ok(env.calls.some((call) => call.method === 'stroke' && call.strokeStyle === COLORS.primary));
  const pulsedFont = callsOf(env.calls, 'fillText')[0].font;
  const calm = createRecordingContext();
  drawResults(calm.ctx, { phase: 'countdown', countdown: 8, timeLeft: 7.5 }, null, 1000);
  assert.notEqual(pulsedFont, callsOf(calm.calls, 'fillText')[0].font);
  assert.equal(env.getAlpha(), 1);
  assert.equal(env.sets.some((entry) => entry.property === 'shadowBlur'), false);
}

// 2. BẮT ĐẦU! chỉ hiện trong 1,2 giây đầu của trận.
{
  const early = createRecordingContext();
  drawResults(early.ctx, { phase: 'battle', timeLeft: BATTLE_MAX_SECONDS - 0.3 }, null, 0);
  assert.ok(textsOf(early.calls).includes('BẮT ĐẦU!'));
  assert.ok(callsOf(early.calls, 'strokeText').some((call) => call.args[0] === 'BẮT ĐẦU!'));
  assert.equal(early.getAlpha(), 1);
  const late = createRecordingContext();
  drawResults(late.ctx, { phase: 'battle', timeLeft: BATTLE_MAX_SECONDS - 2 }, null, 0);
  assert.equal(late.calls.length, 0);
}
// 3. Thẻ người thắng: overlay, thẻ, ảnh cắt tròn, tên, chuỗi/tổng và MVP.
{
  const env = createRecordingContext();
  const avatar = { complete: true, naturalWidth: 64 };
  const snap = { phase: 'results', winner: { name: 'Minh', avatarImage: avatar, streak: 3, wins: 5 }, mvp: { name: 'Lan', kos: 4 } };
  drawResults(env.ctx, snap, withCard, 0);
  const overlay = callsOf(env.calls, 'fillRect').find((call) => call.args[0] === 0 && call.args[1] === 0 && call.args[2] === VIEW.width && call.args[3] === VIEW.height);
  assert.ok(overlay);
  assert.equal(overlay.fillStyle, 'rgba(0,0,0,0.55)');
  const cardCalls = callsOf(env.calls, 'drawImage').filter((call) => call.args[0] === cardImage);
  assert.equal(cardCalls.length, 1);
  assert.deepEqual(cardCalls[0].args.slice(1), [LAYOUT.winnerCard.x, LAYOUT.winnerCard.y, LAYOUT.winnerCard.w, LAYOUT.winnerCard.h]);
  const texts = textsOf(env.calls);
  for (const text of ['Minh', 'Chuỗi vinh danh 3', 'Tổng vinh danh 5', 'Hạ gục nhiều nhất: Lan (4 KO)']) assert.ok(texts.includes(text), text);
  const clipIndex = env.calls.findIndex((call) => call.method === 'clip');
  const avatarIndex = env.calls.findIndex((call) => call.method === 'drawImage' && call.args[0] === avatar);
  assert.ok(clipIndex >= 0 && avatarIndex > clipIndex);
  assert.equal(env.getAlpha(), 1);
}
// 4. Không có mvp thì bỏ dòng MVP; thiếu ảnh đại diện thì vẽ chữ cái.
{
  const env = createRecordingContext();
  drawResults(env.ctx, { phase: 'results', winner: { name: 'Minh', streak: 3, wins: 5 } }, withCard, 0);
  const texts = textsOf(env.calls);
  assert.ok(texts.includes('M'));
  assert.equal(texts.some((text) => String(text).startsWith('Hạ gục nhiều nhất:')), false);
  assert.equal(callsOf(env.calls, 'clip').length, 0);
}
// 5. Bot thắng thay chuỗi/tổng bằng câu thông báo.
{
  const env = createRecordingContext();
  drawResults(env.ctx, { phase: 'results', winner: { name: 'Bot Sấm', isBot: true, streak: 9, wins: 9 } }, withCard, 0);
  const texts = textsOf(env.calls);
  assert.ok(texts.includes('Bot Sấm') && texts.includes('Bot trụ lại lượt này'));
  assert.equal(texts.some((text) => String(text).startsWith('Chuỗi vinh danh')), false);
  assert.equal(texts.some((text) => String(text).startsWith('Tổng vinh danh')), false);
}
// 6. Thiếu ảnh thẻ thì dùng bảng bo góc nền tối + viền vàng, vẫn vẽ tên.
{
  const env = createRecordingContext();
  drawResults(env.ctx, { phase: 'results', winner: { name: 'Lan', streak: 3, wins: 5 } }, withoutCard, 0);
  assert.equal(callsOf(env.calls, 'drawImage').length, 0);
  const card = LAYOUT.winnerCard;
  assert.ok(callsOf(env.calls, 'fillRect').some((call) => call.args[0] === card.x && call.args[1] === card.y && call.args[2] === card.w && call.args[3] === card.h));
  assert.ok(callsOf(env.calls, 'stroke').some((call) => call.strokeStyle === '#ffd23f'));
  assert.ok(textsOf(env.calls).includes('Lan'));
}
// 7. Lobby, battle muộn, snapshot rỗng và context null đều không vẽ hoặc không ném lỗi.
for (const snap of [{ phase: 'lobby' }, { phase: 'battle', timeLeft: BATTLE_MAX_SECONDS - 2 }, {}, null]) {
  const env = createRecordingContext();
  assert.doesNotThrow(() => drawResults(env.ctx, snap, null, 0));
  assert.equal(env.calls.length, 0);
  assert.equal(env.getAlpha(), 1);
}
assert.doesNotThrow(() => drawResults(null, {}, null, 0));

// 8. Tên/MVP dài tự thu nhỏ cỡ chữ rồi cắt bằng dấu ba chấm để nằm gọn trong thẻ.
{
  const longName = 'Nguyễn Thị Thanh Tâm Anh Kiệt';
  const env = createFontAwareContext();
  const snap = {
    phase: 'results',
    winner: { name: longName, streak: 123456789012345, wins: 123456789012345 },
    mvp: { name: longName, kos: 123456 },
  };
  drawResults(env.ctx, snap, withCard, 0);
  const fills = callsOf(env.calls, 'fillText');

  const mvpCall = fills.find((call) => String(call.args[0]).startsWith('Hạ gục nhiều nhất:'));
  assert.ok(mvpCall, 'thiếu dòng MVP');
  const mvpPx = fontPxOf(mvpCall);
  assert.ok(mvpPx <= 16, `cỡ chữ MVP còn ${mvpPx}px`);
  assert.ok(String(mvpCall.args[0]).includes('…'));
  assert.ok(String(mvpCall.args[0]).length * (mvpPx * 0.55) <= cardMaxWidth(0.80));

  const nameCall = fills.find((call) => String(call.args[0]).startsWith('Nguyễn'));
  assert.ok(nameCall, 'thiếu tên người thắng');
  const namePx = fontPxOf(nameCall);
  assert.ok(namePx >= 18 && namePx < 38, `cỡ chữ tên còn ${namePx}px`);
  assert.ok(String(nameCall.args[0]).includes('…'));
  assert.ok(String(nameCall.args[0]).length * (namePx * 0.55) <= cardMaxWidth(0.62));

  const streakCall = fills.find((call) => String(call.args[0]).startsWith('Chuỗi vinh danh'));
  assert.ok(streakCall, 'thiếu dòng chuỗi');
  const streakPx = fontPxOf(streakCall);
  assert.ok(streakPx < 30, `cỡ chữ chuỗi còn ${streakPx}px`);
  assert.ok(String(streakCall.args[0]).length * (streakPx * 0.55) <= cardMaxWidth(0.80));

  const totalCall = fills.find((call) => String(call.args[0]).startsWith('Tổng vinh danh'));
  assert.ok(totalCall, 'thiếu dòng tổng');
  const totalPx = fontPxOf(totalCall);
  assert.ok(totalPx < 26, `cỡ chữ tổng còn ${totalPx}px`);
  assert.ok(String(totalCall.args[0]).length * (totalPx * 0.55) <= cardMaxWidth(0.80));
}

// 9. Tên ngắn giữ nguyên nội dung một dòng như cũ.
{
  const env = createFontAwareContext();
  drawResults(env.ctx, { phase: 'results', winner: { name: 'Minh', streak: 3, wins: 5 }, mvp: { name: 'Lan', kos: 4 } }, withCard, 0);
  const texts = textsOf(env.calls);
  for (const text of ['Minh', 'Chuỗi vinh danh 3', 'Tổng vinh danh 5', 'Hạ gục nhiều nhất: Lan (4 KO)']) assert.ok(texts.includes(text), text);
}
