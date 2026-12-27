import assert from 'node:assert/strict';
import { HEAL_SPIN, SPIN_OVERCHARGE, GIANT_SECONDS, MAGNET_SECONDS, REVIVE_CUTOFF_SECONDS } from '../src/core/config.js';
import { SKILL_LABELS } from '../src/core/settings.js';
import { createGame } from '../src/core/game.js';

const DT = 1 / 60, EPS = 1e-9, MISS = Symbol('skill-miss');
const NO_ITEMS = { enabled: false, spawnEverySec: 8, maxOnField: 0 };
const ITEMS_ON = { enabled: true, spawnEverySec: 3, maxOnField: 1 };
const BUFF_FEED = { heal: 'hồi đà', shield: 'có khiên', boost: 'tăng tốc', giant: 'hóa khổng lồ', magnet: 'có nam châm' };

function makeRng(seed) {
  let state = seed >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function makeGame(seed, settings = { items: NO_ITEMS, punch: 1 }) {
  const game = createGame({ rng: makeRng(seed) }); game.setSettings(settings); return game;
}
const topOf = (snap, userId) => snap.tops.find((top) => top.userId === userId) || null;
const actPower = (game, userId, name, power, powers) => game.act({ type: 'power', userId, name, avatarUrl: '', power, powers });

function startBattle(game, users = ['u1']) {
  for (const userId of users) game.act({ type: 'join', userId, name: `Tên ${userId}`, avatarUrl: '' });
  let snap = game.snapshot();
  for (let f = 0; snap.phase !== 'battle' && f < 2000; f++) { game.update(DT); snap = game.snapshot(); }
  assert.equal(snap.phase, 'battle', 'phải vào được battle'); return snap;
}
function requireTarget(snap, userId) {
  const top = snap.phase === 'battle' ? topOf(snap, userId) : null;
  if (!top || !top.alive) throw MISS; return top;
}
// Giữ mọi quay sống để ván không kết thúc giữa kịch bản.
function nextFrame(game, snap) {
  for (const top of snap.tops) {
    if (!top.alive) continue;
    if (!top.shield) actPower(game, top.userId, top.name, 'shield');
    if (top.spin <= 20) game.act({ type: 'like', userId: top.userId, name: top.name, avatarUrl: '', count: 100 });
  }
  game.update(DT); return game.snapshot();
}
function runWithSurvivor(scenario) {
  for (let seed = 1; seed <= 300; seed++) {
    try { return scenario(seed); } catch (error) { if (error !== MISS) throw error; }
  }
  assert.fail('không có seed 1..300 nào thỏa điều kiện');
}

// Các dòng feed mới thêm (feed giữ cửa sổ trượt FEED_SIZE dòng cuối).
function newFeedLines(before, after) {
  const max = Math.min(before.length, after.length);
  for (let k = max; k >= 1; k--) {
    let same = true;
    for (let i = 0; i < k; i++) {
      const old = before[before.length - k + i], next = after[i];
      if (old.kind !== next.kind || old.text !== next.text) { same = false; break; }
    }
    if (same) return after.slice(k);
  }
  return after.slice();
}

// 1. heal cộng HEAL_SPIN (chặn SPIN_OVERCHARGE); powers tuần tự, bỏ kỹ năng lạ; giant/magnet bật cờ đúng giây rồi tắt.
runWithSurvivor((seed) => {
  const game = makeGame(seed);
  let snap = startBattle(game, ['u1']);
  actPower(game, 'u1', 'Minh', 'shockwave'); snap = game.snapshot(); // tiêu đà để heal không chạm trần ngay
  while (requireTarget(snap, 'u1').spin > SPIN_OVERCHARGE - HEAL_SPIN - 2) snap = nextFrame(game, snap);
  const before = topOf(snap, 'u1').spin;
  actPower(game, 'u1', 'Minh', null, ['shield', 'heal', 'bogus']); snap = game.snapshot();
  const me = requireTarget(snap, 'u1'); assert.equal(me.shield, true, 'shield trong powers phải bật');
  assert.ok(Math.abs(me.spin - (before + HEAL_SPIN)) < EPS, `heal cộng ${me.spin - before}`);
  assert.deepEqual(snap.fx.map((e) => e.type), ['shield', 'heal'], 'bỏ hiệu ứng lạ');
  assert.deepEqual(snap.feed[snap.feed.length - 1], { text: 'Tên u1 hồi đà', kind: 'power' });
  actPower(game, 'u1', 'Minh', 'heal'); snap = game.snapshot();
  assert.ok(Math.abs(requireTarget(snap, 'u1').spin - SPIN_OVERCHARGE) < EPS, 'heal chặn ở SPIN_OVERCHARGE');
  const spinBefore = topOf(snap, 'u1').spin, feedBefore = snap.feed.map((line) => line.text);
  game.act({ type: 'power', userId: 'u9', name: 'Lạ', avatarUrl: '', power: 'heal', powers: ['bogus'] }); snap = game.snapshot();
  assert.equal(topOf(snap, 'u9'), null, 'chỉ hiệu ứng lạ thì không làm gì'); assert.equal(snap.fx.length, 0);
  assert.deepEqual(snap.feed.map((line) => line.text), feedBefore);
  actPower(game, 'u1', 'Minh', 'heal', []); snap = game.snapshot();
  assert.ok(Math.abs(requireTarget(snap, 'u1').spin - spinBefore) < EPS, 'powers rỗng không lùi về action.power');
  assert.equal(snap.fx.length, 0);
  for (const top of snap.tops) { assert.equal(typeof top.giant, 'boolean'); assert.equal(typeof top.magnet, 'boolean'); }
  for (const [skill, seconds, feedText] of [['giant', GIANT_SECONDS, 'Tên u1 hóa khổng lồ'], ['magnet', MAGNET_SECONDS, 'Tên u1 có nam châm']]) {
    actPower(game, 'u1', 'Minh', skill); snap = game.snapshot();
    const active = requireTarget(snap, 'u1');
    assert.equal(active.giant, skill === 'giant'); assert.equal(active.magnet, skill === 'magnet');
    assert.deepEqual(snap.fx.map((e) => e.type), [skill]);
    assert.deepEqual(snap.feed[snap.feed.length - 1], { text: feedText, kind: 'power' });
    for (let i = 0; i < Math.ceil(seconds * 60) - 1; i++) snap = nextFrame(game, snap);
    assert.equal(requireTarget(snap, 'u1')[skill], true, `${skill} còn trước ${seconds}s`);
    for (let i = 0; i < 3; i++) snap = nextFrame(game, snap);
    assert.equal(requireTarget(snap, 'u1')[skill], false, `${skill} phải tắt sau ${seconds}s`);
  }
  return snap;
});

// 2. dash rồi shockwave trong cooldown: cú thứ hai thành khiên; punch 9 chuẩn hoá 2, chạy 600 khung không NaN.
runWithSurvivor((seed) => {
  const game = makeGame(seed, { items: NO_ITEMS, punch: 9 });
  let snap = startBattle(game, ['u1']);
  actPower(game, 'u1', 'Minh', 'dash'); snap = game.snapshot(); assert.deepEqual(snap.fx.map((e) => e.type), ['dash']);
  actPower(game, 'u1', 'Minh', 'shockwave'); snap = game.snapshot();
  assert.equal(requireTarget(snap, 'u1').shield, true, 'special trong cooldown phải thành khiên');
  assert.deepEqual(snap.fx.map((e) => e.type), ['shield']);
  assert.deepEqual(snap.feed[snap.feed.length - 1], { text: 'Tên u1 có khiên', kind: 'power' });
  const beforeHeal = snap.feed;
  game.act({ type: 'power', userId: 'u1', name: 'Minh', avatarUrl: '', power: 'heal', powers: ['heal'] });
  snap = game.snapshot();
  assert.deepEqual(newFeedLines(beforeHeal, snap.feed), [{ text: 'Tên u1 hồi đà', kind: 'power' }], 'quà heal vẫn đẩy dòng hồi đà');
  for (let i = 0; i < 600; i++) {
    snap = nextFrame(game, snap);
    if (snap.phase !== 'battle') throw MISS;
    for (const top of snap.tops) assert.ok(Number.isFinite(top.x) && Number.isFinite(top.y), 'toạ độ phải hữu hạn');
  }
  return snap;
});

// 3. Vật phẩm: bật spawnEverySec 3 sinh vật phẩm (<= maxOnField); [] ở lobby/countdown/results; xoá giữa ván; tắt thì không có.
runWithSurvivor((seed) => {
  const game = makeGame(seed, { items: ITEMS_ON, punch: 1 });
  assert.deepEqual(game.snapshot().items, [], 'lobby'); game.act({ type: 'join', userId: 'u1', name: 'Minh', avatarUrl: '' });
  let snap = game.snapshot(); assert.equal(snap.phase, 'countdown'); assert.deepEqual(snap.items, [], 'countdown');
  assert.equal(topOf(snap, 'u1').giant, false); assert.equal(topOf(snap, 'u1').magnet, false);
  snap = startBattle(game, []); assert.equal(snap.phase, 'battle'); assert.deepEqual(snap.items, [], 'đầu battle chưa có vật phẩm');
  game.act({ type: 'join', userId: 'u2', name: 'Hai', avatarUrl: '' }); // xếp hàng cho ván sau
  let sawItems = false;
  for (let i = 0; i < 300 && snap.phase === 'battle'; i++) {
    snap = nextFrame(game, snap);
    assert.ok(snap.items.length <= 1, `vượt maxOnField: ${snap.items.length}`);
    for (const item of snap.items) {
      sawItems = true; assert.ok(Number.isInteger(item.id) && Number.isFinite(item.x) && Number.isFinite(item.y));
      assert.ok(typeof item.type === 'string' && item.life >= 0 && item.life <= 1 && item.left >= 0);
    }
  }
  if (!sawItems || snap.phase !== 'battle') throw MISS;
  while (snap.phase === 'battle') { game.update(DT); snap = game.snapshot(); }
  assert.equal(snap.phase, 'results'); assert.deepEqual(snap.items, [], 'results');
  while (snap.phase === 'results') { game.update(DT); snap = game.snapshot(); }
  assert.equal(snap.phase, 'countdown'); assert.deepEqual(snap.items, []);
  while (snap.phase === 'countdown') { game.update(DT); snap = game.snapshot(); }
  assert.equal(snap.phase, 'battle'); assert.deepEqual(snap.items, [], 'vật phẩm ván trước đã bị xoá');
  game.setSettings({ items: { enabled: false, spawnEverySec: 3, maxOnField: 3 }, punch: 1 });
  for (let i = 0; i < 240; i++) {
    snap = nextFrame(game, snap); if (snap.phase !== 'battle') throw MISS;
    assert.deepEqual(snap.items, [], 'tắt vật phẩm thì không xuất hiện');
  }
  return snap;
});

// 4. Nhặt vật phẩm: fx pickup có item, buff tương ứng được áp dụng, feed "<tên> nhặt <nhãn>!".
runWithSurvivor((seed) => {
  const game = makeGame(seed, { items: { enabled: true, spawnEverySec: 3, maxOnField: 3 }, punch: 1 });
  let snap = startBattle(game, ['u1']);
  for (let i = 0; i < 1800 && snap.phase === 'battle'; i++) {
    const previous = snap; game.update(DT); snap = game.snapshot();
    if (snap.phase !== 'battle') break;
    const pickup = snap.fx.find((e) => e.type === 'pickup'); if (!pickup) continue;
    const top = snap.tops.find((t) => t.id === pickup.id), before = previous.tops.find((t) => t.id === pickup.id);
    if (!top || !before) throw MISS;
    assert.equal(pickup.userId, top.userId); assert.ok(Number.isFinite(pickup.x) && Number.isFinite(pickup.y));
    assert.ok(['heal', 'shield', 'boost', 'giant', 'magnet'].includes(pickup.item));
    if (!snap.fx.some((e) => e.type === pickup.item)) throw MISS; // vẫn phát fx buff khi nhặt
    if (pickup.item === 'heal') {
      const want = Math.min(SPIN_OVERCHARGE, before.spin + HEAL_SPIN);
      assert.ok(top.spin >= want - 0.1, `heal nhặt phải cộng đà: ${top.spin} < ${want}`);
    } else {
      assert.equal(before[pickup.item], false); assert.equal(top[pickup.item], true, `buff ${pickup.item} phải bật`);
    }
    const expected = `${top.name} nhặt ${SKILL_LABELS[pickup.item].toLowerCase()}!`;
    const added = newFeedLines(previous.feed, snap.feed);
    if (added.length !== 1) throw MISS; // bỏ qua frame có thêm dòng out/KO
    assert.deepEqual(added[0], { text: expected, kind: 'power' }, 'nhặt chỉ sinh một dòng');
    assert.ok(added[0].text.includes('nhặt'));
    assert.ok(!added.some((line) => line.text === `${top.name} ${BUFF_FEED[pickup.item]}`), 'không thêm dòng buff trơn');
    return snap;
  }
  throw MISS;
});

// 5. Hồi sinh xoá giant/magnet còn sót dù lúc chết cả hai đang bật.
runWithSurvivor((seed) => {
  const game = makeGame(seed);
  let snap = startBattle(game, ['u1']);
  for (let i = 0; i < 4200; i++) {
    const me = topOf(snap, 'u1');
    if (!me || snap.phase !== 'battle') throw MISS;
    // Giữ giant/magnet luôn bật cho tới lúc u1 chết tự nhiên (hết đà vì các cú đánh của bot).
    actPower(game, 'u1', 'Minh', null, ['giant', 'magnet']);
    game.update(DT);
    snap = game.snapshot();
    const dead = topOf(snap, 'u1');
    if (!dead || dead.alive) continue;
    if (snap.phase !== 'battle' || !(snap.timeLeft > REVIVE_CUTOFF_SECONDS)) throw MISS;
    assert.equal(dead.giant, true, 'giant phải còn khi chết');
    assert.equal(dead.magnet, true, 'magnet phải còn khi chết');
    game.act({ type: 'revive', userId: 'u1', name: 'Minh', avatarUrl: '', via: 'follow' });
    snap = game.snapshot();
    const revived = topOf(snap, 'u1');
    assert.equal(revived.alive, true);
    assert.equal(revived.revived, true);
    assert.equal(revived.shield, true);
    assert.equal(revived.giant, false, 'hồi sinh xoá giant');
    assert.equal(revived.magnet, false, 'hồi sinh xoá magnet');
    return snap;
  }
  throw MISS;
});
console.log('game-skills.test.mjs: tất cả kiểm tra đã qua');
