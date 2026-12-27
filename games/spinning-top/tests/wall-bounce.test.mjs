// Cơ chế tường rắn: con quay bay ra thì đập tường và dội lại, chỉ bị loại khi hết đà; đầu trận không chết hàng loạt.
import assert from 'node:assert/strict';
import { createGame } from '../src/core/game.js';
import { createFx } from '../src/render/fx.js';
import { createJuice } from '../src/render/juice.js';
import { createSfx, SFX_NAMES } from '../src/audio/sfx.js';
import { sampleKeyFor } from '../src/audio/samples.js';

function lcg(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const DT = 1 / 60;

// 1. Nhiều ván đầy đủ với 16 người
let totalWalls = 0;
let aliveAt15 = 0;
let rounds = 0;
let maxOver = 0;
for (let seed = 1; seed <= 6; seed++) {
  const game = createGame({ rng: lcg(900 + seed) });
  for (let i = 0; i < 16; i++) game.act({ type: 'join', userId: 'u' + i, name: 'N' + i, avatarUrl: '' });
  let t = 0; let started = false; let startT = 0; let sampled = false; let finished = false;
  for (let frame = 0; frame < 60 * 200 && !finished; frame++) {
    game.update(DT); t += DT;
    const snap = game.snapshot();
    if (snap.phase === 'battle' && !started) { started = true; startT = t; }
    if (started) {
      for (const e of snap.fx) {
        if (e.type === 'wall') totalWalls += 1;
        if (e.type === 'out') assert.equal(e.reason, 'spin', 'chỉ bị loại vì hết đà, không còn "rơi khỏi sàn"');
      }
      for (const top of snap.tops) {
        if (!top.alive) continue;
        const dist = Math.hypot(top.x - snap.arena.cx, top.y - snap.arena.cy);
        maxOver = Math.max(maxOver, dist - (snap.arena.r - top.radius));
      }
      if (!sampled && t - startT >= 15) { sampled = true; aliveAt15 += snap.counts.alive / snap.counts.total; }
    }
    if (snap.phase === 'results') { finished = true; rounds += 1; assert.ok(t - startT <= 90.5, 'ván luôn kết thúc trong thời gian tối đa'); }
  }
  assert.ok(finished, `ván seed ${seed} phải kết thúc`);
}
assert.ok(maxOver < 1e-6, `tường giữ mọi con quay trong sàn (vượt tối đa ${maxOver})`);
assert.ok(totalWalls > 6 * 15, `phải có nhiều cú đập tường (${totalWalls})`);
assert.ok(aliveAt15 / rounds >= 0.95, `đầu trận (giây 15) phải còn gần đủ người, trung bình ${(aliveAt15 / rounds * 100).toFixed(0)}%`);

// 2. fx: đập tường phát tia lửa nhỏ, không vượt trần
{
  const fx = createFx({ max: 40, rng: lcg(1) });
  fx.emit({ type: 'wall', x: 100, y: 100, power: 0.9 });
  assert.ok(fx.count() >= 3 && fx.count() <= 40);
  for (let i = 0; i < 500; i++) fx.emit({ type: 'wall', x: i % 700, y: 300, power: 1 });
  assert.ok(fx.count() <= 40);
  fx.emit({ type: 'wall' });
}

// 3. juice: đập tường không rung khung hình (nếu không, đông quay là màn hình lắc suốt)
{
  const j = createJuice({ rng: () => 0.9 });
  j.onSnapshot({ tops: [], fx: [{ type: 'wall', id: 1, x: 50, y: 50, power: 1 }, { type: 'wall', id: 2, x: 90, y: 50, power: 0.9 }] });
  assert.deepEqual(j.shake(), { x: 0, y: 0 }, 'đập tường không rung');
}

// 4. âm thanh: có tên 'wall', dùng mẫu hit_light, chung ngân sách 3 giọng với va chạm
{
  assert.ok(SFX_NAMES.includes('wall'));
  assert.equal(sampleKeyFor('wall', 0.8), 'hit_light');
  const made = [];
  class Ctx {
    constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
    createGain() { return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() { const o = { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {}, onended: null }; made.push(o); return o; }
    createBuffer() { return { getChannelData: () => new Float32Array(4) }; }
    createBufferSource() { return { connect() {}, start() {}, stop() {}, onended: null }; }
    resume() { return Promise.resolve(); }
  }
  let clock = 0;
  const sfx = createSfx({ AudioContextClass: Ctx, now: () => clock, maxVoices: 6, minGapMs: 5, maxHitVoices: 3 });
  const results = [];
  for (const name of ['hit', 'wall', 'hit', 'wall', 'wall']) { clock += 20; results.push(sfx.play(name, 0.9)); }
  assert.deepEqual(results, [true, true, true, false, false], 'va chạm và đập tường chung ngân sách 3 giọng');
  clock += 20;
  assert.equal(sfx.play('shockwave'), true, 'âm quan trọng vẫn phát được');
}
console.log('wall-bounce ok');
