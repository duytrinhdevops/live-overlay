import assert from 'node:assert/strict';
import { REVIVE_SPIN, REVIVE_SHIELD_SECONDS, REVIVE_CUTOFF_SECONDS } from '../src/core/config.js';
import { createGame } from '../src/core/game.js';

const DT = 1 / 60;
const EPS = 1e-9;
const MISS = Symbol('revive-skill-miss');
const NO_ITEMS = { enabled: false, spawnEverySec: 8, maxOnField: 0 };

function makeRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function makeGame(seed) {
  const game = createGame({ rng: makeRng(seed) });
  game.setSettings({ items: NO_ITEMS, punch: 1 });
  return game;
}

const topOf = (snap, userId) => snap.tops.find((top) => top.userId === userId) || null;
const actPower = (game, userId, power, powers) =>
  game.act({ type: 'power', userId, name: userId, avatarUrl: '', power, powers });

function startBattle(game, users = ['u1']) {
  for (const userId of users) game.act({ type: 'join', userId, name: `Tên ${userId}`, avatarUrl: '' });
  let snap = game.snapshot();
  for (let f = 0; snap.phase !== 'battle' && f < 2000; f++) {
    game.update(DT);
    snap = game.snapshot();
  }
  assert.equal(snap.phase, 'battle', 'phải vào được battle');
  return snap;
}

function keepAliveStep(game, snap, skipUserId) {
  for (const top of snap.tops) {
    if (!top.alive || top.userId === skipUserId) continue;
    if (!top.shield) actPower(game, top.userId, 'shield');
    if (top.spin <= 20) game.act({ type: 'like', userId: top.userId, name: top.name, avatarUrl: '', count: 100 });
  }
  game.update(DT);
  return game.snapshot();
}

function prepareDeadGame(seed) {
  const game = makeGame(seed);
  let snap = startBattle(game, ['u1']);
  for (let i = 0; i < 4200; i++) {
    const me = topOf(snap, 'u1');
    if (!me || snap.phase !== 'battle') throw MISS;
    if (!me.alive) {
      if (!(snap.timeLeft > REVIVE_CUTOFF_SECONDS)) throw MISS;
      return { game, snap };
    }
    // Để u1 chết tự nhiên vì các cú đánh của bot: con quay "máu trâu" không còn chết nhanh nếu chỉ chờ hao đà.
    game.update(DT);
    snap = game.snapshot();
  }
  throw MISS;
}

function prepareCutoffGame(seed) {
  const game = makeGame(seed);
  let snap = startBattle(game, ['u1']);
  for (let i = 0; snap.phase === 'battle' && i < 9000 && snap.timeLeft > REVIVE_CUTOFF_SECONDS; i++) {
    const me0 = topOf(snap, 'u1');
    if (me0 && !me0.alive) {
      // u1 đã chết tự nhiên: giữ các quay còn lại bất tử để trận kéo dài tới mốc cắt hồi sinh.
      snap = keepAliveStep(game, snap, 'u1');
    } else {
      game.update(DT);
      snap = game.snapshot();
    }
  }
  const me = topOf(snap, 'u1');
  if (snap.phase !== 'battle' || !(snap.timeLeft <= REVIVE_CUTOFF_SECONDS) || !me || me.alive || me.revived) {
    throw MISS;
  }
  return { game, snap };
}

function runWith(prepare, scenario) {
  for (let seed = 1; seed <= 300; seed++) {
    try {
      const prepared = prepare(seed);
      return scenario(prepared.game, prepared.snap);
    } catch (error) {
      if (error !== MISS) throw error;
    }
  }
  assert.fail('không có seed 1..300 nào thỏa điều kiện');
}
// 1. powers ['revive'] hồi sinh đúng một lần, không tạo shockwave; lần hai không làm gì.
runWith(prepareDeadGame, (game) => {
  actPower(game, 'u1', 'revive', ['revive']);
  let snap = game.snapshot();
  let me = topOf(snap, 'u1');
  assert.equal(me.alive, true);
  assert.equal(me.revived, true);
  assert.equal(me.shield, true);
  assert.equal(me.place, null);
  assert.ok(Math.abs(me.spin - REVIVE_SPIN) < EPS, `spin hồi sinh ${me.spin}`);
  assert.deepEqual(snap.fx.map((event) => event.type), ['revive']);
  assert.ok(!snap.fx.some((event) => event.type === 'shockwave'));

  const feedCount = snap.feed.length;
  actPower(game, 'u1', 'revive', ['revive']);
  snap = game.snapshot();
  me = topOf(snap, 'u1');
  assert.equal(me.alive, true);
  assert.ok(Math.abs(me.spin - REVIVE_SPIN) < EPS);
  assert.equal(snap.fx.length, 0, 'hồi sinh lần hai không tạo fx');
  assert.equal(snap.feed.length, feedCount, 'hồi sinh lần hai không thêm feed');
});

// 2. revive trên quay còn sống không làm gì và không đặt cooldown.
{
  const game = makeGame(1);
  let snap = startBattle(game, ['u1']);
  assert.equal(topOf(snap, 'u1').alive, true);
  actPower(game, 'u1', 'revive', ['revive']);
  snap = game.snapshot();
  assert.equal(snap.fx.length, 0, 'revive trên quay sống không tạo shockwave');
  assert.equal(topOf(snap, 'u1').shield, false);
  assert.equal(topOf(snap, 'u1').revived, false);
  actPower(game, 'u1', 'shockwave', ['shockwave']);
  snap = game.snapshot();
  assert.deepEqual(snap.fx.map((event) => event.type), ['shockwave'], 'revive không được đặt cooldown');
  assert.equal(topOf(snap, 'u1').shield, false);
}
// 3. Thứ tự powers: revive rồi shield thì shield áp dụng; shield trước revive bị bỏ qua.
runWith(prepareDeadGame, (game) => {
  actPower(game, 'u1', null, ['revive', 'shield']);
  let snap = game.snapshot();
  assert.deepEqual(snap.fx.map((event) => event.type), ['revive', 'shield']);
  let me = topOf(snap, 'u1');
  assert.equal(me.alive, true);
  assert.equal(me.revived, true);
  assert.equal(me.shield, true);
  // Kỹ năng shield (SHIELD_SECONDS) phải kéo dài hơn khiên hồi sinh.
  for (let i = 0; i < Math.ceil(REVIVE_SHIELD_SECONDS * 60) + 2; i++) {
    snap = keepAliveStep(game, snap, 'u1');
    const alive = topOf(snap, 'u1');
    if (snap.phase !== 'battle' || !alive || !alive.alive) throw MISS;
  }
  assert.equal(topOf(snap, 'u1').shield, true, 'shield trong cùng action phải kéo dài SHIELD_SECONDS');
});

runWith(prepareDeadGame, (game) => {
  actPower(game, 'u1', null, ['shield', 'revive']);
  let snap = game.snapshot();
  assert.deepEqual(snap.fx.map((event) => event.type), ['revive'], 'shield bị bỏ qua khi quay đã chết');
  let me = topOf(snap, 'u1');
  assert.equal(me.alive, true);
  assert.equal(me.revived, true);
  assert.equal(me.shield, true);
  for (let i = 0; i < Math.ceil(REVIVE_SHIELD_SECONDS * 60) + 2; i++) {
    snap = keepAliveStep(game, snap, 'u1');
    const alive = topOf(snap, 'u1');
    if (snap.phase !== 'battle' || !alive || !alive.alive) throw MISS;
  }
  me = topOf(snap, 'u1');
  assert.equal(me.alive, true);
  assert.equal(me.shield, false, 'khiên hồi sinh phải hết sau REVIVE_SHIELD_SECONDS');
});
// 4. Sau cutoff revive không có tác dụng.
runWith(prepareCutoffGame, (game, snap) => {
  const dead = topOf(snap, 'u1');
  const feedBefore = snap.feed.map((line) => line.text);
  actPower(game, 'u1', 'revive', ['revive']);
  const after = game.snapshot();
  const me = topOf(after, 'u1');
  assert.equal(me.alive, false);
  assert.equal(me.revived, false);
  assert.equal(me.place, dead.place);
  assert.equal(after.fx.length, 0);
  assert.deepEqual(after.feed.map((line) => line.text), feedBefore);
});

// 5. Ngoài battle: người chưa có quay vẫn tự join, nhưng không hồi sinh.
{
  const lobby = makeGame(1);
  actPower(lobby, 'u1', 'revive', ['revive']);
  let snap = lobby.snapshot();
  assert.equal(snap.phase, 'countdown');
  assert.equal(topOf(snap, 'u1').revived, false);
  assert.deepEqual(snap.fx.map((event) => event.type), ['join']);

  const countdown = makeGame(1);
  countdown.act({ type: 'join', userId: 'u1', name: 'u1', avatarUrl: '' });
  countdown.snapshot();
  actPower(countdown, 'u2', 'revive', ['revive']);
  snap = countdown.snapshot();
  assert.equal(snap.phase, 'countdown');
  assert.ok(topOf(snap, 'u2'));
  assert.equal(topOf(snap, 'u2').revived, false);
  assert.deepEqual(snap.fx.map((event) => event.type), ['join']);
}

// 6. Action revive cũ vẫn hồi sinh như trước và không tạo shockwave.
runWith(prepareDeadGame, (game) => {
  game.act({ type: 'revive', userId: 'u1', name: 'u1', avatarUrl: '', via: 'follow' });
  const snap = game.snapshot();
  const me = topOf(snap, 'u1');
  assert.equal(me.alive, true);
  assert.equal(me.revived, true);
  assert.equal(me.shield, true);
  assert.ok(Math.abs(me.spin - REVIVE_SPIN) < EPS);
  assert.deepEqual(snap.fx.map((event) => event.type), ['revive']);
});
console.log('game-revive-skill.test.mjs: tất cả kiểm tra đã qua');