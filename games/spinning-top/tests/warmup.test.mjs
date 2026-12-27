// Khởi động: đầu trận lực hất êm hơn, tốc độ vừa phải để nhìn được; rung khung hình không bao giờ vượt 4px.
import assert from 'node:assert/strict';
import { createGame } from '../src/core/game.js';
import { createJuice } from '../src/render/juice.js';
import { MAX_SPEED, WARMUP_SECONDS, WARMUP_IMPACT_START } from '../src/core/config.js';

function lcg(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const DT = 1 / 60;

// 1. Tốc độ trung bình: 3 giây đầu êm hơn hẳn giai đoạn sau; không lúc nào vượt xa trần tốc độ
let opening = 0; let openingN = 0;
let early = 0; let earlyN = 0; let late = 0; let lateN = 0; let peak = 0;
for (let seed = 1; seed <= 6; seed++) {
  const game = createGame({ rng: lcg(1200 + seed) });
  for (let i = 0; i < 16; i++) game.act({ type: 'join', userId: 'u' + i, name: 'N' + i, avatarUrl: '' });
  let t = 0; let started = false; let startT = 0; let prev = null;
  for (let frame = 0; frame < 60 * 40; frame++) {
    game.update(DT); t += DT;
    const snap = game.snapshot();
    if (snap.phase === 'battle' && !started) { started = true; startT = t; }
    if (!started) continue;
    const bt = t - startT;
    if (prev) {
      for (const top of snap.tops) {
        const p = prev.get(top.id);
        if (!top.alive || !p) continue;
        const v = Math.hypot(top.x - p.x, top.y - p.y) * 60;
        if (bt < 9) { opening += v; openingN += 1; }
        if (bt < 3) { early += v; earlyN += 1; } else if (bt >= 12 && bt < 20) { late += v; lateN += 1; }
        peak = Math.max(peak, v);
      }
    }
    prev = new Map(snap.tops.map((top) => [top.id, { x: top.x, y: top.y }]));
    if (bt > 20) break;
  }
}
const earlyAvg = early / earlyN; const lateAvg = late / lateN;
assert.ok(earlyAvg < lateAvg * 0.75, `3 giây đầu phải êm hơn nhiều: ${earlyAvg.toFixed(0)} so với ${lateAvg.toFixed(0)} px/s`);
assert.ok(lateAvg < 320, `tốc độ trung bình vừa phải để theo dõi được (${lateAvg.toFixed(0)} px/s, trần ${MAX_SPEED})`);

// 1b. 9 giây đầu phải chậm cho người xem kịp nhìn, nhưng quay không được đứng ì
const openingAvg = opening / openingN;
assert.ok(openingAvg < 220 && openingAvg > 100, `9 giây đầu vừa phải: ${openingAvg.toFixed(0)} px/s`);

// 2. Cấu hình khởi động hợp lý
assert.ok(WARMUP_SECONDS >= 5 && WARMUP_IMPACT_START > 0.2 && WARMUP_IMPACT_START < 1);

// 3. Rung khung hình: bão va chạm/đập tường không làm lắc; tổng hợp mọi sự kiện hiếm vẫn <= 4px
{
  const juice = createJuice({ rng: () => 0.99 });
  const fx = [];
  for (let i = 0; i < 400; i++) fx.push({ type: i % 2 ? 'hit' : 'wall', power: 1, hard: true });
  for (let i = 0; i < 20; i++) fx.push({ type: 'out', id: i, by: 1, byName: 'A', x: 100, y: 100, reason: 'spin' });
  fx.push({ type: 'shockwave', id: 1, x: 100, y: 100 }, { type: 'win', id: 1 });
  juice.onSnapshot({ tops: [], fx });
  let max = 0;
  for (let i = 0; i < 300; i++) { const s = juice.shake(); max = Math.max(max, Math.abs(s.x), Math.abs(s.y)); }
  assert.ok(max <= 4, `rung tối đa 4px, nhận ${max}`);
  juice.update(1);
  assert.deepEqual(juice.shake(), { x: 0, y: 0 }, 'rung tắt hẳn sau 1 giây');
}
console.log('warmup ok');
