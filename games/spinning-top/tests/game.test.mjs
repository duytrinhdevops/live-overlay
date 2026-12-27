import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ARENA,
  SPIN_MAX,
  SPIN_OVERCHARGE,
  SPIN_START,
  BOOST_SECONDS,
  SHIELD_SECONDS,
  SPECIAL_COOLDOWN,
  REVIVE_SPIN,
  REVIVE_SHIELD_SECONDS,
  REVIVE_CUTOFF_SECONDS,
  LIKE_SPIN,
  LIKE_MAX_PER_EVENT,
  LIKE_SPIN_CAP_ROUND,
  REGISTER_SECONDS,
  BATTLE_MAX_SECONDS,
  SHRINK_START,
  SHRINK_MIN_RATIO,
  RESULTS_SECONDS,
  MAX_TOPS,
  MIN_TOPS,
  LEADERBOARD_SIZE,
  FEED_SIZE,
  LIMITS,
} from '../src/core/config.js';
import { createGame } from '../src/core/game.js';

const DT = 1 / 60;
const EPS = 1e-9;
const TOP_KEYS = [
  'id',
  'userId',
  'name',
  'avatarUrl',
  'isBot',
  'x',
  'y',
  'angle',
  'spin',
  'spinRatio',
  'radius',
  'hue',
  'shield',
  'boost',
  'giant',
  'magnet',
  'alive',
  'revived',
  'place',
  'kos',
];
const SNAPSHOT_KEYS = [
  'phase',
  'round',
  'timeLeft',
  'countdown',
  'arena',
  'tops',
  'items',
  'counts',
  'fx',
  'feed',
  'leaderboard',
  'winner',
  'mvp',
];

function makeRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function topOf(snap, userId) {
  return snap.tops.find((top) => top.userId === userId) || null;
}

function joinUser(game, userId, name = userId) {
  game.act({
    type: 'join',
    userId,
    name,
    avatarUrl: `https://example.test/${userId}.png`,
  });
}

// Đưa game từ lobby vào battle với danh sách người thật, trả về snapshot lúc bắt đầu battle.
function joinAndStartBattle(game, users, limit = 2000) {
  for (const userId of users) joinUser(game, userId, `Tên ${userId}`);
  let snap = game.snapshot();
  let frames = 0;
  while (snap.phase !== 'battle' && frames < limit) {
    game.update(DT);
    snap = game.snapshot();
    frames++;
  }
  assert.equal(snap.phase, 'battle', 'phải vào được battle');
  return snap;
}

// Đi tới phase chỉ định, mỗi khung lấy snapshot để xả fx.
function advanceTo(game, phase, limit = 9000) {
  let snap = game.snapshot();
  let frames = 0;
  while (snap.phase !== phase && frames < limit) {
    game.update(DT);
    snap = game.snapshot();
    frames++;
  }
  return snap;
}

// Giữ quay đích sống sót để chắc chắn thắng ván: khiên, hồi sinh một lần,
// và chỉ like khi đà thấp để xô ngẫu nhiên nhỏ, tránh bị văng khỏi sàn.
function playTargetBattle(game, target, limit = 6000) {
  let snap = game.snapshot();
  let frames = 0;
  while (snap.phase === 'battle' && frames < limit) {
    let me = topOf(snap, target);
    if (me && !me.alive && !me.revived) {
      game.act({ type: 'revive', userId: target, name: target, avatarUrl: '', via: 'follow' });
      snap = game.snapshot();
      me = topOf(snap, target);
    }
    if (me && me.alive) {
      if (!me.shield) {
        game.act({ type: 'power', userId: target, name: target, avatarUrl: '', power: 'shield' });
      }
      if (me.spin <= 20) {
        game.act({ type: 'like', userId: target, name: target, avatarUrl: '', count: 100 });
      }
    }
    game.update(DT);
    snap = game.snapshot();
    frames++;
  }
  return snap;
}

const SURVIVOR_MISS = Symbol('survivor-miss');

// Thử lần lượt seed 1..300; kịch bản ném SURVIVOR_MISS khi điều kiện riêng của nó trượt.
function runWithSurvivor(scenario) {
  for (let seed = 1; seed <= 300; seed++) {
    try {
      return scenario(seed);
    } catch (error) {
      if (error !== SURVIVOR_MISS) throw error;
    }
  }
  assert.fail('không có seed 1..300 nào thỏa điều kiện của kịch bản');
}

// Điểm kiểm tra bắt buộc: quay đích còn sống và ván vẫn đang đấu.
function requireSurvivor(snap, userId) {
  if (snap.phase !== 'battle') throw SURVIVOR_MISS;
  const top = topOf(snap, userId);
  if (!top || !top.alive) throw SURVIVOR_MISS;
  return top;
}

// 1. Bắt đầu ở lobby, timeLeft null, không có quay; like/power ở lobby tự join và mở countdown.
{
  const game = createGame({ rng: makeRng(11) });
  const start = game.snapshot();
  assert.equal(start.phase, 'lobby');
  assert.equal(start.timeLeft, null);
  assert.equal(start.countdown, null);
  assert.equal(start.tops.length, 0);
  assert.equal(start.winner, null);
  assert.equal(start.arena.r, ARENA.r);
  assert.deepEqual(start.counts, { alive: 0, total: 0 });

  game.act({
    type: 'like',
    userId: 'u1',
    name: 'Minh',
    avatarUrl: 'https://example.test/u1.png',
    count: 1,
  });
  let snap = game.snapshot();
  assert.equal(snap.phase, 'countdown');
  assert.equal(snap.timeLeft, REGISTER_SECONDS);
  assert.equal(snap.countdown, REGISTER_SECONDS);
  assert.equal(snap.tops.length, 1);
  assert.equal(snap.tops[0].userId, 'u1');
  assert.ok(
    Math.abs(snap.tops[0].spin - (SPIN_START + LIKE_SPIN)) < EPS,
    `like tự join cộng ${snap.tops[0].spin - SPIN_START}`,
  );
  assert.ok(snap.fx.some((event) => event.type === 'join'));
  assert.equal(snap.feed[snap.feed.length - 1].kind, 'join');

  const game2 = createGame({ rng: makeRng(12) });
  game2.act({ type: 'power', userId: 'u2', name: 'Lan', avatarUrl: '', power: 'boost' });
  snap = game2.snapshot();
  assert.equal(snap.phase, 'countdown');
  assert.equal(snap.tops.length, 1);
  assert.equal(snap.tops[0].userId, 'u2');
  assert.equal(snap.tops[0].boost, false, 'power ở lobby bị bỏ qua sau khi tự join');
  assert.ok(snap.fx.some((event) => event.type === 'join'));
  assert.ok(!snap.fx.some((event) => event.type === 'boost'));
}

// 2. Luồng join: countdown bắt đầu từ REGISTER_SECONDS, join trùng bỏ qua, đủ MAX_TOPS thì dừng.
{
  const game = createGame({ rng: makeRng(21) });
  game.act({
    type: 'join',
    userId: 'u1',
    name: 'Minh',
    avatarUrl: 'https://example.test/u1.png',
  });
  let snap = game.snapshot();
  assert.equal(snap.phase, 'countdown');
  assert.equal(snap.timeLeft, REGISTER_SECONDS);
  assert.equal(snap.countdown, REGISTER_SECONDS);
  assert.equal(snap.tops.length, 1);
  assert.equal(snap.fx.filter((event) => event.type === 'join').length, 1);
  assert.equal(snap.feed.length, 1);
  assert.equal(snap.feed[0].kind, 'join');
  assert.ok(snap.feed[0].text.includes('Minh'));

  const feedLength = snap.feed.length;
  game.act({ type: 'join', userId: 'u1', name: 'Minh', avatarUrl: '' });
  snap = game.snapshot();
  assert.equal(snap.tops.length, 1, 'join trùng không thêm quay');
  assert.equal(snap.fx.length, 0);
  assert.equal(snap.feed.length, feedLength);

  for (let i = 2; i <= MAX_TOPS; i++) {
    joinUser(game, `u${i}`, `Người ${i}`);
  }
  snap = game.snapshot();
  assert.equal(snap.tops.length, MAX_TOPS);
  assert.equal(snap.counts.total, MAX_TOPS);
  assert.equal(snap.counts.alive, MAX_TOPS);

  game.act({ type: 'join', userId: 'u-qua-suc', name: 'Người Lạ', avatarUrl: '' });
  snap = game.snapshot();
  assert.equal(snap.tops.length, MAX_TOPS, 'không vượt MAX_TOPS');
  assert.equal(snap.fx.length, 0);
  assert.ok(!snap.tops.some((top) => top.userId === 'u-qua-suc'));
  assert.ok(snap.feed.length <= FEED_SIZE);
}

// 3. Hết countdown: thêm bot tới MIN_TOPS, vào battle, go fx, tick 3/2/1 mỗi số đúng một lần.
{
  const game = createGame({ rng: makeRng(31) });
  game.act({ type: 'join', userId: 'u1', name: 'Minh', avatarUrl: '' });
  game.snapshot(); // xả fx join

  let snap = game.snapshot();
  const ticks = [];
  const fxTypes = [];
  let frames = 0;
  let goFrame = -1;

  while (snap.phase === 'countdown' && frames < 2000) {
    game.update(DT);
    snap = game.snapshot();
    frames++;
    for (const event of snap.fx) {
      fxTypes.push(event.type);
      if (event.type === 'tick') {
        ticks.push(event.n);
        assert.ok(snap.timeLeft <= event.n + EPS, `tick ${event.n} phát sớm khi còn ${snap.timeLeft}`);
        assert.equal(snap.countdown, Math.ceil(snap.timeLeft));
      }
      if (event.type === 'go') goFrame = frames;
    }
    if (snap.phase === 'countdown' && snap.timeLeft > 3 + EPS) {
      assert.ok(!snap.fx.some((event) => event.type === 'tick' || event.type === 'go'));
    }
  }

  assert.equal(snap.phase, 'battle');
  assert.equal(snap.timeLeft, BATTLE_MAX_SECONDS);
  assert.deepEqual(ticks, [3, 2, 1], 'mỗi tick 3/2/1 đúng một lần theo thứ tự');
  assert.equal(fxTypes.filter((type) => type === 'tick').length, 3);
  assert.equal(fxTypes.filter((type) => type === 'go').length, 1);
  assert.ok(goFrame > 0);
  assert.ok(fxTypes.indexOf('go') > fxTypes.lastIndexOf('tick'), 'go sau tick 1');

  assert.equal(snap.tops.length, MIN_TOPS);
  const bots = snap.tops.filter((top) => top.isBot);
  assert.equal(bots.length, MIN_TOPS - 1);
  for (const bot of bots) {
    assert.ok(bot.userId.startsWith('bot-'));
    assert.ok(bot.name.length > 0);
  }
  assert.equal(snap.counts.alive, MIN_TOPS);
  assert.equal(snap.arena.r, ARENA.r);
  assert.equal(snap.countdown, null);
  assert.equal(snap.winner, null);
}

// 4. Like: trần theo sự kiện, trần ván, trần overcharge; like từ người lạ trong battle chỉ xếp hàng.
{
  let snap;
  runWithSurvivor((seed) => {
    // Kiểm tra trần like trong countdown: mọi quay đứng yên, không thể bị loại.
    const game = createGame({ rng: makeRng(seed) });
    joinUser(game, 'u1', 'Tên u1');
    snap = game.snapshot();
    assert.equal(snap.phase, 'countdown');
    const startSpin = topOf(snap, 'u1').spin;
    assert.equal(startSpin, SPIN_START);

    game.act({ type: 'like', userId: 'u1', name: 'Tên u1', avatarUrl: '', count: 100 });
    snap = game.snapshot();
    const firstGain = topOf(snap, 'u1').spin - startSpin;
    assert.ok(
      Math.abs(firstGain - LIKE_MAX_PER_EVENT) < EPS,
      `một sự kiện chỉ cộng tối đa ${LIKE_MAX_PER_EVENT}, nhận ${firstGain}`,
    );

    game.act({ type: 'like', userId: 'u1', name: 'Tên u1', avatarUrl: '', count: 100 });
    snap = game.snapshot();
    assert.ok(Math.abs(topOf(snap, 'u1').spin - SPIN_OVERCHARGE) < EPS);

    game.act({ type: 'like', userId: 'u1', name: 'Tên u1', avatarUrl: '', count: 100 });
    snap = game.snapshot();
    assert.ok(
      Math.abs(topOf(snap, 'u1').spin - SPIN_OVERCHARGE) < EPS,
      'like không vượt SPIN_OVERCHARGE',
    );

    let totalGain = SPIN_OVERCHARGE - startSpin;
    let maxGain = firstGain;
    let reachedRoundCap = false;
    let extraGainAfterCap = null;
    let capCheckPending = false;

    // Trần ván lớn hơn phần dư overcharge nên phải tiêu đà trong battle mới thấy.
    // Sóng xung kích tiêu 10 đà ngay đầu trận để rút ngắn thời gian phải sống sót.
    for (let frames = 0; snap.phase !== 'battle' && frames < 2000; frames++) {
      game.update(DT);
      snap = game.snapshot();
    }
    assert.equal(snap.phase, 'battle', 'phải vào được battle');

    let usedShockwave = false;
    for (let frames = 0; frames < 3000 && !reachedRoundCap; frames++) {
      let me = topOf(snap, 'u1');
      if (!me || !me.alive) {
        // Bị loại trước khi đủ trần ván: hồi sinh một lần; không hồi sinh được thì dừng êm.
        if (me && !me.revived && snap.phase === 'battle') {
          game.act({ type: 'revive', userId: 'u1', name: 'Tên u1', avatarUrl: '', via: 'follow' });
          snap = game.snapshot();
          me = topOf(snap, 'u1');
        }
        if (!me || !me.alive) break;
      }

      if (!usedShockwave) {
        usedShockwave = true;
        game.act({ type: 'power', userId: 'u1', name: 'Tên u1', avatarUrl: '', power: 'shockwave' });
        snap = game.snapshot();
        me = topOf(snap, 'u1');
      }

      if (!me.shield) {
        game.act({ type: 'power', userId: 'u1', name: 'Tên u1', avatarUrl: '', power: 'shield' });
        snap = game.snapshot();
        me = topOf(snap, 'u1');
      }

      assert.ok(me.spin <= SPIN_OVERCHARGE + EPS, `spin vượt trần: ${me.spin}`);

      if (capCheckPending && me.spin < SPIN_OVERCHARGE - 1) {
        const beforeExtra = me.spin;
        game.act({ type: 'like', userId: 'u1', name: 'Tên u1', avatarUrl: '', count: 100 });
        snap = game.snapshot();
        extraGainAfterCap = topOf(snap, 'u1').spin - beforeExtra;
        reachedRoundCap = true;
        break;
      }

      if (totalGain < LIKE_SPIN_CAP_ROUND - EPS && me.spin <= SPIN_OVERCHARGE - 5) {
        const before = me.spin;
        game.act({ type: 'like', userId: 'u1', name: 'Tên u1', avatarUrl: '', count: 100 });
        snap = game.snapshot();
        const after = topOf(snap, 'u1').spin;
        const gain = after - before;
        assert.ok(gain >= -EPS, `gain âm: ${gain}`);
        assert.ok(gain <= LIKE_MAX_PER_EVENT + EPS, `gain vượt trần sự kiện: ${gain}`);
        assert.ok(after <= SPIN_OVERCHARGE + EPS, `spin vượt overcharge: ${after}`);
        maxGain = Math.max(maxGain, gain);
        totalGain += gain;

        // Đủ trần ván: chờ đà hao bớt để còn dư địa overcharge rồi mới thử like thêm (nếu không sẽ không phân biệt được hai loại trần).
        if (totalGain >= LIKE_SPIN_CAP_ROUND - EPS) capCheckPending = true;
      }

      game.update(DT);
      snap = game.snapshot();
    }

    requireSurvivor(snap, 'u1');
    assert.ok(reachedRoundCap, 'phải đạt trần LIKE_SPIN_CAP_ROUND');
    assert.ok(maxGain <= LIKE_MAX_PER_EVENT + EPS);
    assert.ok(
      Math.abs(totalGain - LIKE_SPIN_CAP_ROUND) < 1e-6,
      `tổng đà like trong ván phải là ${LIKE_SPIN_CAP_ROUND}, nhận ${totalGain}`,
    );
    assert.ok(
      Math.abs(extraGainAfterCap) < EPS,
      `like sau trần ván vẫn cộng ${extraGainAfterCap}`,
    );
    return snap;
  });

  const game2 = createGame({ rng: makeRng(42) });
  const battle2 = joinAndStartBattle(game2, ['u1']);
  const spinBefore = topOf(battle2, 'u1').spin;
  const topsBefore = battle2.tops.length;
  game2.act({ type: 'like', userId: 'nguoi-la', name: 'Người Lạ', avatarUrl: '', count: 100 });
  snap = game2.snapshot();
  assert.equal(snap.tops.length, topsBefore, 'like từ người lạ không tạo quay giữa ván');
  assert.equal(topOf(snap, 'nguoi-la'), null);
  assert.ok(Math.abs(topOf(snap, 'u1').spin - spinBefore) < EPS, 'không cộng đà người khác');
  assert.equal(snap.fx.length, 0, 'xếp hàng không phát fx');
}

// 5. Power: boost/shield đặt bộ đếm; dash/shockwave đặt cooldown; special thứ hai thành khiên.
{
  // boost: bật rồi hết sau BOOST_SECONDS.
  {
    runWithSurvivor((seed) => {
      const game = createGame({ rng: makeRng(seed) });
      joinAndStartBattle(game, ['u1']);
      for (let i = 0; i < 300; i++) {
        game.update(DT);
        game.snapshot();
      }
      const before = game.snapshot();
      requireSurvivor(before, 'u1');
      game.act({ type: 'power', userId: 'u1', name: 'Tên u1', avatarUrl: '', power: 'boost' });
      let snap = game.snapshot();
      assert.equal(topOf(snap, 'u1').boost, true);
      assert.equal(topOf(snap, 'u1').alive, true);
      const boostFx = snap.fx.find((event) => event.type === 'boost');
      assert.ok(boostFx && Number.isFinite(boostFx.x) && Number.isFinite(boostFx.y));
      assert.equal(snap.feed[snap.feed.length - 1].kind, 'power');
      assert.ok(snap.feed[snap.feed.length - 1].text.includes('tăng tốc'));

      const waitFrames = Math.ceil(BOOST_SECONDS * 60) + 2;
      for (let i = 0; i < waitFrames; i++) {
        game.update(DT);
        snap = game.snapshot();
      }
      requireSurvivor(snap, 'u1');
      assert.equal(topOf(snap, 'u1').alive, true);
      assert.equal(topOf(snap, 'u1').boost, false, 'boost phải hết sau BOOST_SECONDS');
      return snap;
    });
  }

  // shield: bật rồi hết sau SHIELD_SECONDS.
  {
    runWithSurvivor((seed) => {
      const game = createGame({ rng: makeRng(seed) });
      joinAndStartBattle(game, ['u1']);
      for (let i = 0; i < 300; i++) {
        game.update(DT);
        game.snapshot();
      }
      requireSurvivor(game.snapshot(), 'u1');
      game.act({ type: 'power', userId: 'u1', name: 'Tên u1', avatarUrl: '', power: 'shield' });
      let snap = game.snapshot();
      assert.equal(topOf(snap, 'u1').shield, true);
      const shieldFx = snap.fx.find((event) => event.type === 'shield');
      assert.ok(shieldFx && Number.isFinite(shieldFx.x) && Number.isFinite(shieldFx.y));
      assert.ok(snap.feed[snap.feed.length - 1].text.includes('khiên'));

      const waitFrames = Math.ceil(SHIELD_SECONDS * 60) + 2;
      for (let i = 0; i < waitFrames; i++) {
        game.update(DT);
        snap = game.snapshot();
      }
      requireSurvivor(snap, 'u1');
      assert.equal(topOf(snap, 'u1').alive, true);
      assert.equal(topOf(snap, 'u1').shield, false, 'khiên phải hết sau SHIELD_SECONDS');
      return snap;
    });
  }

  // dash: đặt cooldown; dash thứ hai ngay sau đó thành khiên.
  {
    runWithSurvivor((seed) => {
      const game = createGame({ rng: makeRng(seed) });
      joinAndStartBattle(game, ['u1']);
      for (let i = 0; i < 300; i++) {
        game.update(DT);
        game.snapshot();
      }
      requireSurvivor(game.snapshot(), 'u1');
      game.act({ type: 'power', userId: 'u1', name: 'Tên u1', avatarUrl: '', power: 'dash' });
      let snap = game.snapshot();
      const dashFx = snap.fx.find((event) => event.type === 'dash');
      assert.ok(dashFx && Number.isFinite(dashFx.x) && Number.isFinite(dashFx.y));
      assert.ok(snap.feed[snap.feed.length - 1].text.includes('lao thẳng'));
      assert.equal(topOf(snap, 'u1').shield, false);

      game.act({ type: 'power', userId: 'u1', name: 'Tên u1', avatarUrl: '', power: 'dash' });
      snap = game.snapshot();
      assert.equal(topOf(snap, 'u1').shield, true, 'special trong cooldown phải thành khiên');
      assert.ok(snap.fx.some((event) => event.type === 'shield'));
      assert.ok(!snap.fx.some((event) => event.type === 'dash'));
      assert.ok(snap.feed[snap.feed.length - 1].text.includes('khiên'));
      return snap;
    });
  }

  // Cooldown hết sau SPECIAL_COOLDOWN: shockwave tiếp theo là shockwave thật.
  {
    runWithSurvivor((seed) => {
      const game = createGame({ rng: makeRng(seed) });
      joinAndStartBattle(game, ['u1']);
      for (let i = 0; i < 300; i++) {
        game.update(DT);
        game.snapshot();
      }
      requireSurvivor(game.snapshot(), 'u1');
      game.act({ type: 'power', userId: 'u1', name: 'Tên u1', avatarUrl: '', power: 'dash' });
      let snap = game.snapshot();
      const waitFrames = Math.ceil(SPECIAL_COOLDOWN * 60) + 6;
      for (let i = 0; i < waitFrames; i++) {
        game.update(DT);
        snap = game.snapshot();
      }
      requireSurvivor(snap, 'u1');
      assert.equal(topOf(snap, 'u1').alive, true);
      game.act({ type: 'power', userId: 'u1', name: 'Tên u1', avatarUrl: '', power: 'shockwave' });
      snap = game.snapshot();
      assert.ok(snap.fx.some((event) => event.type === 'shockwave'));
      assert.equal(topOf(snap, 'u1').shield, false);
      return snap;
    });
  }

  // shockwave: đặt cooldown; shockwave thứ hai ngay sau đó thành khiên.
  {
    runWithSurvivor((seed) => {
      const game = createGame({ rng: makeRng(seed) });
      joinAndStartBattle(game, ['u1']);
      for (let i = 0; i < 300; i++) {
        game.update(DT);
        game.snapshot();
      }
      requireSurvivor(game.snapshot(), 'u1');
      game.act({ type: 'power', userId: 'u1', name: 'Tên u1', avatarUrl: '', power: 'shockwave' });
      let snap = game.snapshot();
      const waveFx = snap.fx.find((event) => event.type === 'shockwave');
      assert.ok(
        waveFx && Number.isFinite(waveFx.x) && Number.isFinite(waveFx.y) && waveFx.radius > 0,
      );
      assert.ok(snap.feed[snap.feed.length - 1].text.includes('sóng xung kích'));

      game.act({ type: 'power', userId: 'u1', name: 'Tên u1', avatarUrl: '', power: 'shockwave' });
      snap = game.snapshot();
      assert.equal(topOf(snap, 'u1').shield, true);
      assert.ok(snap.fx.some((event) => event.type === 'shield'));
      assert.ok(!snap.fx.some((event) => event.type === 'shockwave'));
      return snap;
    });
  }

  // Nhánh "dash không có đích → khiên, không đặt cooldown" được xử lý trong game.js
  // nhưng không thể chạm qua API công khai vì battle kết thúc ngay khi còn <= 1 quay sống.
}

// 6. Revive: một lần, trước cutoff, khôi phục spin/khiên/revived; lần hai hoặc sau cutoff bị bỏ qua.
{
  runWithSurvivor((seed) => {
    const game = createGame({ rng: makeRng(seed) });
    game.act({ type: 'join', userId: 'u1', name: 'Minh', avatarUrl: '' });
    let snap = game.snapshot();
    while (snap.phase !== 'battle') {
      game.update(DT);
      snap = game.snapshot();
    }

    let frames = 0;
    let died = false;
    while (snap.phase === 'battle' && frames < 5000) {
      game.update(DT);
      snap = game.snapshot();
      frames++;
      const me = topOf(snap, 'u1');
      if (me && !me.alive) {
        died = true;
        break;
      }
    }
    const deadTop = topOf(snap, 'u1');
    if (
      !died ||
      snap.phase !== 'battle' ||
      !(snap.timeLeft > REVIVE_CUTOFF_SECONDS) ||
      !deadTop ||
      deadTop.place === null
    ) {
      throw SURVIVOR_MISS;
    }
    assert.ok(died, 'u1 phải bị loại trước khi thử hồi sinh');
    assert.equal(snap.phase, 'battle');
    assert.ok(snap.timeLeft > REVIVE_CUTOFF_SECONDS, `timeLeft ${snap.timeLeft}`);
    assert.notEqual(deadTop.place, null);

    game.act({ type: 'revive', userId: 'u1', name: 'Minh', avatarUrl: '', via: 'follow' });
    snap = game.snapshot();
    let me = topOf(snap, 'u1');
    assert.equal(me.alive, true);
    assert.ok(Math.abs(me.spin - REVIVE_SPIN) < EPS, `spin hồi sinh ${me.spin}`);
    assert.equal(me.shield, true);
    assert.equal(me.revived, true);
    assert.equal(me.place, null);
    const reviveFx = snap.fx.find((event) => event.type === 'revive');
    assert.ok(reviveFx && Number.isFinite(reviveFx.x) && Number.isFinite(reviveFx.y));
    const reviveDist = Math.hypot(reviveFx.x - ARENA.cx, reviveFx.y - ARENA.cy);
    assert.ok(
      Math.abs(reviveDist - snap.arena.r * 0.5) < 1e-6,
      `bán kính hồi sinh ${reviveDist} khác ${snap.arena.r * 0.5}`,
    );
    assert.ok(snap.feed[snap.feed.length - 1].text.includes('hồi sinh'));

    // Hồi sinh lần hai không có tác dụng.
    const spinAfterFirst = me.spin;
    const feedAfterFirst = snap.feed.length;
    game.act({ type: 'revive', userId: 'u1', name: 'Minh', avatarUrl: '', via: 'share' });
    const second = game.snapshot();
    me = topOf(second, 'u1');
    assert.equal(me.alive, true);
    assert.ok(Math.abs(me.spin - spinAfterFirst) < EPS);
    assert.equal(second.fx.length, 0);
    assert.equal(second.feed.length, feedAfterFirst);

    // Khiên hồi sinh hết sau REVIVE_SHIELD_SECONDS.
    const shieldFrames = Math.ceil(REVIVE_SHIELD_SECONDS * 60) + 2;
    for (let i = 0; i < shieldFrames; i++) {
      game.update(DT);
      snap = game.snapshot();
    }
    requireSurvivor(snap, 'u1');
    me = topOf(snap, 'u1');
    assert.equal(me.alive, true);
    assert.equal(me.shield, false, 'khiên hồi sinh phải hết sau REVIVE_SHIELD_SECONDS');
    assert.equal(me.revived, true);
    return snap;
  });

  // Sau cutoff: quay đã chết (chưa hồi sinh) không thể hồi sinh.
  runWithSurvivor((seed) => {
    const cutoffGame = createGame({ rng: makeRng(seed) });
    for (const userId of ['a', 'b']) {
      cutoffGame.act({ type: 'join', userId, name: userId, avatarUrl: '' });
    }
    let snap = cutoffGame.snapshot();
    while (snap.phase !== 'battle') {
      cutoffGame.update(DT);
      snap = cutoffGame.snapshot();
    }
    // Vật lý mới dễ văng khỏi sàn: giữ mọi quay khác an toàn (khiên + like đà thấp),
    // còn 'a' không khiên/không like và tiêu bớt đà để chắc chắn chết trước cutoff.
    cutoffGame.act({ type: 'power', userId: 'a', name: 'a', avatarUrl: '', power: 'shockwave' });
    let testedCutoff = false;
    for (let i = 0; i < 6000 && snap.phase === 'battle'; i++) {
      for (const current of snap.tops) {
        if (!current.alive || current.userId === 'a') continue;
        if (!current.shield) {
          cutoffGame.act({ type: 'power', userId: current.userId, name: current.name, avatarUrl: '', power: 'shield' });
        }
        if (current.spin <= 20) {
          cutoffGame.act({ type: 'like', userId: current.userId, name: current.name, avatarUrl: '', count: 100 });
        }
      }
      cutoffGame.update(DT);
      snap = cutoffGame.snapshot();
      if (snap.phase === 'battle' && snap.timeLeft <= REVIVE_CUTOFF_SECONDS) {
        const dead = snap.tops.find((top) => !top.alive && !top.revived);
        if (dead) {
          const feedCopy = snap.feed.map((line) => ({ ...line }));
          cutoffGame.act({
            type: 'revive',
            userId: dead.userId,
            name: dead.name,
            avatarUrl: '',
            via: 'follow',
          });
          const after = cutoffGame.snapshot();
          const deadAfter = after.tops.find((top) => top.id === dead.id);
          assert.equal(deadAfter.alive, false);
          assert.equal(deadAfter.revived, false);
          assert.equal(deadAfter.place, dead.place);
          assert.ok(!after.fx.some((event) => event.type === 'revive'));
          assert.deepEqual(after.feed, feedCopy);
          testedCutoff = true;
          break;
        }
      }
    }
    if (!testedCutoff) throw SURVIVOR_MISS;
    assert.ok(testedCutoff, 'phải gặp quay chết sau cutoff để kiểm tra');
    return snap;
  });
}

// 7. Một ván đủ với 1 người thật + bot chạy tới results, đúng một người hạng 1, winner chỉ có ở results.
{
  const game = createGame({ rng: makeRng(71) });
  game.act({
    type: 'join',
    userId: 'u1',
    name: 'Minh',
    avatarUrl: 'https://example.test/u1.png',
  });
  let snap = game.snapshot();
  let battleElapsed = 0;
  let frames = 0;
  const roundLimit = (REGISTER_SECONDS + BATTLE_MAX_SECONDS + RESULTS_SECONDS + 5) * 60;

  while (snap.phase !== 'results' && frames < roundLimit) {
    assert.equal(snap.winner, null, `winner phải null ở phase ${snap.phase}`);
    if (snap.phase === 'battle') battleElapsed += DT;
    game.update(DT);
    snap = game.snapshot();
    frames++;
    if (snap.phase === 'results') assert.notEqual(snap.winner, null);
  }

  assert.equal(snap.phase, 'results');
  assert.ok(battleElapsed <= BATTLE_MAX_SECONDS + 0.1, `ván kéo dài ${battleElapsed}s`);
  assert.ok(snap.timeLeft > 0 && snap.timeLeft <= RESULTS_SECONDS);
  const winnersByPlace = snap.tops.filter((top) => top.place === 1);
  assert.equal(winnersByPlace.length, 1, 'chỉ đúng một quay có place === 1');
  assert.equal(snap.winner.userId, winnersByPlace[0].userId);
  assert.equal(snap.winner.name, winnersByPlace[0].name);
  assert.equal(snap.winner.avatarUrl, winnersByPlace[0].avatarUrl);
  assert.equal(snap.winner.isBot, winnersByPlace[0].isBot);
  assert.ok(Number.isInteger(snap.winner.wins));
  assert.ok(Number.isInteger(snap.winner.streak));

  let resultsElapsed = 0;
  while (snap.phase === 'results' && frames < roundLimit + 1000) {
    game.update(DT);
    snap = game.snapshot();
    resultsElapsed += DT;
    frames++;
  }
  assert.equal(snap.phase, 'lobby');
  assert.equal(snap.round, 2);
  assert.equal(snap.tops.length, 0);
  assert.equal(snap.timeLeft, null);
  assert.equal(snap.countdown, null);
  assert.equal(snap.winner, null);
  assert.ok(
    resultsElapsed >= RESULTS_SECONDS - EPS && resultsElapsed <= RESULTS_SECONDS + 0.1,
    `results kéo dài ${resultsElapsed}s`,
  );
}

// 8. Sàn thu nhỏ: ARENA.r trước SHRINK_START, giảm không tăng sau đó, không dưới SHRINK_MIN_RATIO;
// mọi ván kết thúc <= BATTLE_MAX_SECONDS + 0.1s; hết giờ thì người sống có spin cao nhất thắng.
{
  for (const seed of [1, 2, 3, 4, 5]) {
    const game = createGame({ rng: makeRng(seed) });
    game.act({ type: 'join', userId: 'u1', name: 'Minh', avatarUrl: '' });
    let snap = game.snapshot();
    while (snap.phase !== 'battle') {
      game.update(DT);
      snap = game.snapshot();
    }
    let battleElapsed = 0;
    let prevR = snap.arena.r;
    assert.equal(prevR, ARENA.r);

    while (snap.phase === 'battle' && battleElapsed < BATTLE_MAX_SECONDS + 0.1) {
      game.update(DT);
      snap = game.snapshot();
      battleElapsed += DT;
      if (snap.phase !== 'battle') {
        assert.equal(snap.phase, 'results');
        assert.equal(snap.arena.r, ARENA.r, 'ra results thì sàn về ARENA.r');
        break;
      }
      const elapsedFromSnap = BATTLE_MAX_SECONDS - snap.timeLeft;
      const r = snap.arena.r;
      assert.ok(r >= ARENA.r * SHRINK_MIN_RATIO - EPS, `seed ${seed}: r=${r} dưới mức tối thiểu`);
      if (elapsedFromSnap <= SHRINK_START) {
        assert.equal(r, ARENA.r, `seed ${seed}: r phải là ARENA.r trước SHRINK_START`);
      } else {
        const progress = Math.min(
          1,
          (elapsedFromSnap - SHRINK_START) / (BATTLE_MAX_SECONDS - SHRINK_START),
        );
        const expected = ARENA.r * (1 - (1 - SHRINK_MIN_RATIO) * progress);
        assert.ok(Math.abs(r - expected) < 1e-6, `seed ${seed}: r=${r} khác công thức ${expected}`);
        assert.ok(r <= prevR + EPS, `seed ${seed}: r tăng ${prevR} -> ${r}`);
      }
      prevR = r;
    }
    assert.equal(snap.phase, 'results', `seed ${seed} phải kết thúc trong ${BATTLE_MAX_SECONDS}s`);
    assert.ok(battleElapsed <= BATTLE_MAX_SECONDS + 0.1, `seed ${seed} battle ${battleElapsed}s`);
  }

  // Hai người thật cùng khiên + like (giữ luôn bot) để còn ít nhất 2 quay sống tới hết BATTLE_MAX_SECONDS.
  runWithSurvivor((seed) => {
    const game = createGame({ rng: makeRng(seed) });
    for (const userId of ['a', 'b']) {
      game.act({ type: 'join', userId, name: userId, avatarUrl: '' });
    }
    let snap = game.snapshot();
    while (snap.phase !== 'battle') {
      game.update(DT);
      snap = game.snapshot();
    }
    let battleElapsed = 0;
    let prevR = snap.arena.r;
    let minR = prevR;
    let endedByTime = false;

    while (snap.phase === 'battle' && battleElapsed < BATTLE_MAX_SECONDS + 0.1) {
      // Giữ mọi quay trong sàn tới hết giờ: khiên + like khi đà thấp để giảm xô ngẫu nhiên.
      for (const top of snap.tops) {
        if (!top.alive) continue;
        if (!top.shield) {
          game.act({ type: 'power', userId: top.userId, name: top.name, avatarUrl: '', power: 'shield' });
        }
        if (top.spin <= 20) {
          game.act({ type: 'like', userId: top.userId, name: top.name, avatarUrl: '', count: 100 });
        }
      }
      const lastTimeLeft = snap.timeLeft;
      game.update(DT);
      snap = game.snapshot();
      battleElapsed += DT;
      if (snap.phase !== 'battle') {
        endedByTime = lastTimeLeft <= DT + EPS;
        break;
      }
      const elapsedFromSnap = BATTLE_MAX_SECONDS - snap.timeLeft;
      const r = snap.arena.r;
      assert.ok(r >= ARENA.r * SHRINK_MIN_RATIO - EPS);
      if (elapsedFromSnap <= SHRINK_START) {
        assert.equal(r, ARENA.r);
      } else {
        const progress = Math.min(
          1,
          (elapsedFromSnap - SHRINK_START) / (BATTLE_MAX_SECONDS - SHRINK_START),
        );
        const expected = ARENA.r * (1 - (1 - SHRINK_MIN_RATIO) * progress);
        assert.ok(Math.abs(r - expected) < 1e-6);
        assert.ok(r <= prevR + EPS);
      }
      prevR = r;
      minR = Math.min(minR, r);
    }

    const aliveTops = snap.tops.filter((top) => top.alive);
    if (snap.phase !== 'results' || !endedByTime || aliveTops.length < 2) {
      throw SURVIVOR_MISS;
    }
    assert.equal(snap.phase, 'results');
    assert.ok(endedByTime, 'ván phải kết thúc do hết giờ');
    assert.ok(battleElapsed <= BATTLE_MAX_SECONDS + 0.1);
    assert.ok(minR < ARENA.r, 'bàn phải đã thu nhỏ');
    assert.ok(minR <= ARENA.r * SHRINK_MIN_RATIO + 1, `r nhỏ nhất ${minR}`);

    assert.ok(aliveTops.length >= 2, `cần >= 2 quay sống lúc hết giờ, có ${aliveTops.length}`);
    let best = aliveTops[0];
    for (const top of aliveTops) {
      if (top.spin > best.spin) best = top;
    }
    assert.equal(snap.winner.userId, best.userId, 'người thắng phải là quay sống có spin cao nhất');
    assert.equal(snap.winner.isBot, best.isBot);
    const winnerTop = snap.tops.find((top) => top.userId === snap.winner.userId);
    assert.equal(winnerTop.place, 1);
    assert.equal(winnerTop.alive, true);
    return snap;
  });
}

// 9. Chuỗi thắng, reset streak, sắp xếp và giới hạn leaderboard; bot không bao giờ lên bảng.
{
  const users = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8'];
  runWithSurvivor((seed) => {
    const game = createGame({ rng: makeRng(seed) });
    let snap = game.snapshot();

    const playRoundWithTarget = (target, expectedRound) => {
      snap = joinAndStartBattle(game, users);
      assert.equal(snap.round, expectedRound);
      snap = playTargetBattle(game, target);
      const targetTop = topOf(snap, target);
      if (
        snap.phase !== 'results' ||
        !snap.winner ||
        snap.winner.userId !== target ||
        !targetTop ||
        !targetTop.alive
      ) {
        throw SURVIVOR_MISS;
      }
      assert.equal(snap.phase, 'results');
      assert.equal(snap.winner.userId, target);
      assert.equal(snap.winner.isBot, false);
      const leaderboard = snap.leaderboard;
      assert.equal(leaderboard.length, LEADERBOARD_SIZE);
      for (let i = 1; i < leaderboard.length; i++) {
        const before = leaderboard[i - 1];
        const after = leaderboard[i];
        assert.ok(
          before.wins > after.wins || (before.wins === after.wins && before.streak >= after.streak),
          'leaderboard phải sắp wins giảm dần rồi streak giảm dần',
        );
      }
      for (const entry of leaderboard) {
        assert.ok(!entry.userId.startsWith('bot-'));
        assert.ok(users.includes(entry.userId));
      }
      return snap;
    };

    // Ván 1 và 2: u1 thắng liên tiếp → wins/streak tăng 1 rồi 2.
    snap = playRoundWithTarget('u1', 1);
    assert.equal(snap.winner.wins, 1);
    assert.equal(snap.winner.streak, 1);
    assert.equal(snap.leaderboard[0].userId, 'u1');
    assert.equal(snap.leaderboard[0].wins, 1);
    assert.equal(snap.leaderboard[0].streak, 1);

    snap = advanceTo(game, 'lobby');
    assert.equal(snap.phase, 'lobby');
    assert.equal(snap.round, 2);
    snap = playRoundWithTarget('u1', 2);
    assert.equal(snap.winner.wins, 2);
    assert.equal(snap.winner.streak, 2);
    assert.equal(snap.leaderboard[0].userId, 'u1');
    assert.equal(snap.leaderboard[0].wins, 2);
    assert.equal(snap.leaderboard[0].streak, 2);

    // Ván 3: u2 thắng → u1 thua nên streak về 0, giữ wins 2.
    snap = advanceTo(game, 'lobby');
    assert.equal(snap.round, 3);
    snap = playRoundWithTarget('u2', 3);
    assert.equal(snap.winner.wins, 1);
    assert.equal(snap.winner.streak, 1);
    const u1Entry = snap.leaderboard.find((entry) => entry.userId === 'u1');
    assert.ok(u1Entry, 'u1 vẫn phải có trên bảng');
    assert.equal(u1Entry.wins, 2);
    assert.equal(u1Entry.streak, 0, 'thua thì streak reset về 0');
    assert.equal(snap.leaderboard[0].userId, 'u1', 'wins cao hơn phải đứng trước');

    // Ván 4: u2 thắng tiếp → u2 2/2 và u1 2/0: cùng wins, u2 streak cao hơn nên đứng trước.
    snap = advanceTo(game, 'lobby');
    assert.equal(snap.round, 4);
    snap = playRoundWithTarget('u2', 4);
    assert.equal(snap.winner.wins, 2);
    assert.equal(snap.winner.streak, 2);
    assert.equal(snap.leaderboard[0].userId, 'u2');
    assert.equal(snap.leaderboard[0].wins, 2);
    assert.equal(snap.leaderboard[0].streak, 2);
    assert.equal(snap.leaderboard[1].userId, 'u1');
    assert.equal(snap.leaderboard[1].wins, 2);
    assert.equal(snap.leaderboard[1].streak, 0);
    assert.equal(snap.leaderboard.length, LEADERBOARD_SIZE);
    return snap;
  });

  // Winner là bot: isBot true, wins/streak 0; người thật vẫn reset streak; bot không vào leaderboard.
  {
    runWithSurvivor((seed) => {
      const botGame = createGame({ rng: makeRng(seed) });
      botGame.act({ type: 'join', userId: 'u1', name: 'Minh', avatarUrl: '' });
      let botSnap = botGame.snapshot();
      while (botSnap.phase !== 'battle') {
        botGame.update(DT);
        botSnap = botGame.snapshot();
      }
      botSnap = playTargetBattle(botGame, 'u1');
      const firstWinner = topOf(botSnap, 'u1');
      if (
        botSnap.phase !== 'results' ||
        !botSnap.winner ||
        botSnap.winner.userId !== 'u1' ||
        !firstWinner ||
        !firstWinner.alive
      ) {
        throw SURVIVOR_MISS;
      }
      assert.equal(botSnap.phase, 'results');
      assert.equal(botSnap.winner.userId, 'u1');
      assert.equal(botSnap.winner.wins, 1);
      assert.equal(botSnap.winner.streak, 1);

      botSnap = advanceTo(botGame, 'lobby');
      assert.equal(botSnap.phase, 'lobby');
      botGame.act({ type: 'join', userId: 'u1', name: 'Minh', avatarUrl: '' });
      botSnap = botGame.snapshot();
      while (botSnap.phase !== 'battle') {
        botGame.update(DT);
        botSnap = botGame.snapshot();
      }
      while (botSnap.phase === 'battle') {
        botGame.update(DT);
        botSnap = botGame.snapshot();
      }
      if (botSnap.phase !== 'results' || !botSnap.winner || !botSnap.winner.isBot) {
        throw SURVIVOR_MISS;
      }
      assert.equal(botSnap.phase, 'results');
      assert.equal(botSnap.winner.isBot, true);
      assert.equal(botSnap.winner.wins, 0);
      assert.equal(botSnap.winner.streak, 0);
      assert.equal(botSnap.leaderboard.length, 1);
      assert.equal(botSnap.leaderboard[0].userId, 'u1');
      assert.equal(botSnap.leaderboard[0].wins, 1);
      assert.equal(botSnap.leaderboard[0].streak, 0, 'bot thắng thì người thật vẫn reset streak');
      assert.ok(!botSnap.leaderboard.some((entry) => entry.userId.startsWith('bot-')));
      return botSnap;
    });
  }
}

// 10. Sau results: round tăng; có hàng chờ → countdown với người xếp hàng thành quay; không có → lobby.
{
  const game = createGame({ rng: makeRng(101) });
  game.act({ type: 'join', userId: 'u1', name: 'Minh', avatarUrl: '' });
  let snap = game.snapshot();
  while (snap.phase !== 'battle') {
    game.update(DT);
    snap = game.snapshot();
  }

  // u2 join và u3 like trong battle → vào hàng chờ, chưa thành quay.
  game.act({ type: 'join', userId: 'u2', name: 'Lan', avatarUrl: '' });
  game.act({ type: 'like', userId: 'u3', name: 'Nam', avatarUrl: '', count: 5 });
  snap = game.snapshot();
  assert.equal(snap.tops.length, MIN_TOPS);
  assert.ok(!snap.tops.some((top) => top.userId === 'u2' || top.userId === 'u3'));
  assert.equal(snap.fx.length, 0, 'xếp hàng không phát fx');
  assert.equal(snap.winner, null);

  while (snap.phase === 'battle') {
    game.update(DT);
    snap = game.snapshot();
  }
  assert.equal(snap.phase, 'results');
  while (snap.phase === 'results') {
    game.update(DT);
    snap = game.snapshot();
  }

  assert.equal(snap.phase, 'countdown');
  assert.equal(snap.round, 2);
  assert.equal(snap.timeLeft, REGISTER_SECONDS);
  assert.equal(snap.countdown, REGISTER_SECONDS);
  assert.equal(snap.winner, null);
  assert.equal(snap.arena.r, ARENA.r);
  assert.deepEqual(
    snap.tops.map((top) => top.userId).sort(),
    ['u2', 'u3'],
    'người xếp hàng thành quay ván mới',
  );
  for (const top of snap.tops) {
    assert.equal(top.alive, true);
    assert.equal(top.isBot, false);
    assert.equal(top.place, null);
    assert.equal(top.revived, false);
    assert.equal(top.shield, false);
    assert.equal(top.boost, false);
    assert.ok(Math.abs(top.spin - SPIN_START) < EPS);
  }
  assert.equal(snap.fx.filter((event) => event.type === 'join').length, 2);

  // Hết countdown: chỉ thêm bot cho đủ MIN_TOPS, không nhân đôi người thật.
  while (snap.phase === 'countdown') {
    game.update(DT);
    snap = game.snapshot();
  }
  assert.equal(snap.phase, 'battle');
  assert.equal(snap.tops.length, MIN_TOPS);
  assert.equal(snap.tops.filter((top) => !top.isBot).length, 2);

  // Ván 2 không có ai xếp hàng → hết results quay về lobby, round tăng tiếp.
  while (snap.phase === 'battle') {
    game.update(DT);
    snap = game.snapshot();
  }
  assert.equal(snap.phase, 'results');
  while (snap.phase === 'results') {
    game.update(DT);
    snap = game.snapshot();
  }
  assert.equal(snap.phase, 'lobby');
  assert.equal(snap.round, 3);
  assert.equal(snap.tops.length, 0);
  assert.equal(snap.timeLeft, null);
  assert.equal(snap.countdown, null);
  assert.equal(snap.winner, null);
}

// 11. Snapshot là object mới mỗi lần, fx bị xả sau khi gọi, và chứa đủ trường theo hợp đồng.
{
  runWithSurvivor((seed) => {
    const game = createGame({ rng: makeRng(seed) });
    assert.deepEqual(Object.keys(game.snapshot()).sort(), SNAPSHOT_KEYS.slice().sort());

    game.act({
      type: 'join',
      userId: 'u1',
      name: 'Minh',
      avatarUrl: 'https://example.test/u1.png',
    });
    const snapA = game.snapshot();
    const snapB = game.snapshot();
    assert.notEqual(snapA, snapB);
    assert.notEqual(snapA.arena, snapB.arena);
    assert.notEqual(snapA.tops, snapB.tops);
    assert.notEqual(snapA.counts, snapB.counts);
    assert.notEqual(snapA.feed, snapB.feed);
    assert.notEqual(snapA.leaderboard, snapB.leaderboard);
    assert.equal(snapA.fx.length, 1);
    assert.equal(snapB.fx.length, 0, 'fx phải bị xả sau snapshot');
    assert.deepEqual(Object.keys(snapA.arena), ['cx', 'cy', 'r']);
    assert.deepEqual(Object.keys(snapA.counts), ['alive', 'total']);
    assert.deepEqual(Object.keys(snapA.tops[0]).sort(), TOP_KEYS.slice().sort());
    for (const line of snapA.feed) {
      assert.deepEqual(Object.keys(line).sort(), ['kind', 'text']);
    }

    // Sửa snapshot trả về không được ảnh hưởng state bên trong.
    snapA.arena.r = 1;
    snapA.tops[0].spin = -999;
    snapA.feed[0].text = 'đã sửa';
    const snapC = game.snapshot();
    assert.equal(snapC.arena.r, ARENA.r);
    assert.ok(Math.abs(snapC.tops[0].spin - SPIN_START) < EPS);
    assert.ok(snapC.feed[0].text.includes('Minh'));

    let snap = snapC;
    let frames = 0;
    while (snap.phase !== 'battle' && frames < 2000) {
      game.update(DT);
      snap = game.snapshot();
      frames++;
    }
    assert.equal(snap.phase, 'battle');
    assert.deepEqual(Object.keys(snap.tops[0]).sort(), TOP_KEYS.slice().sort());
    assert.ok(snap.tops[0].spinRatio >= 0 && snap.tops[0].spinRatio <= 1);
    assert.ok(
      Math.abs(snap.tops[0].spinRatio - Math.min(1, snap.tops[0].spin / SPIN_MAX)) < EPS,
    );

    // Chạy dài không gọi snapshot: bộ đệm fx nội bộ vẫn bị chặn bởi LIMITS.maxFxPerSnapshot.
    for (let i = 0; i < 600; i++) game.update(DT);
    const capped = game.snapshot();
    if (capped.phase !== 'battle') throw SURVIVOR_MISS;
    assert.ok(capped.fx.length <= LIMITS.maxFxPerSnapshot);
    assert.equal(game.snapshot().fx.length, 0);
    assert.equal(capped.phase, 'battle');

    while (snap.phase !== 'results' && frames < 8000) {
      game.update(DT);
      snap = game.snapshot();
      frames++;
    }
    assert.equal(snap.phase, 'results');
    assert.deepEqual(
      Object.keys(snap.winner).sort(),
      ['avatarUrl', 'isBot', 'name', 'streak', 'userId', 'wins'].sort(),
    );
    assert.ok(snap.leaderboard.length <= LEADERBOARD_SIZE);
    if (snap.leaderboard.length > 0) {
      assert.deepEqual(
        Object.keys(snap.leaderboard[0]).sort(),
        ['avatarUrl', 'kos', 'name', 'streak', 'userId', 'wins'].sort(),
      );
    }
    for (const line of snap.feed) {
      assert.deepEqual(Object.keys(line).sort(), ['kind', 'text']);
      assert.ok(['join', 'out', 'power', 'win', 'ko'].includes(line.kind));
    }
    return snap;
  });
}

// 12. Đà like nạp trong lobby/countdown không bị placeLaunch xoá khi vào battle.
{
  const game = createGame({ rng: makeRng(121) });
  joinUser(game, 'liked', 'Người Like');
  joinUser(game, 'plain', 'Không Like');
  let snap = game.snapshot();
  assert.equal(snap.phase, 'countdown');

  // 20 lần like count 20: đủ vượt SPIN_START nhưng bị chặn ở SPIN_OVERCHARGE.
  for (let i = 0; i < 20; i++) {
    game.act({ type: 'like', userId: 'liked', name: 'Người Like', avatarUrl: '', count: 20 });
  }
  snap = game.snapshot();
  assert.ok(topOf(snap, 'liked').spin > SPIN_START, 'like trong countdown phải cộng đà');
  assert.ok(topOf(snap, 'liked').spin <= SPIN_OVERCHARGE + EPS);
  assert.ok(Math.abs(topOf(snap, 'plain').spin - SPIN_START) < EPS);

  let frames = 0;
  while (snap.phase !== 'battle' && frames < 2000) {
    game.update(DT);
    snap = game.snapshot();
    frames++;
  }
  assert.equal(snap.phase, 'battle');
  const likedTop = topOf(snap, 'liked');
  const plainTop = topOf(snap, 'plain');
  assert.ok(likedTop.spin > SPIN_START, `đà like bị mất khi vào battle: ${likedTop.spin}`);
  assert.ok(likedTop.spin <= SPIN_OVERCHARGE + EPS, `spin vượt overcharge: ${likedTop.spin}`);
  assert.ok(
    Math.abs(plainTop.spin - SPIN_START) < EPS,
    `quay không like phải bắt đầu đúng SPIN_START, nhận ${plainTop.spin}`,
  );
}

// 13. Feed khi con quay bị loại (hết đà): có người đánh trước đó thì "A hạ gục B!", không thì "B hết đà".
{
  const game = createGame({ rng: makeRng(1) });
  joinUser(game, 'a', 'An');
  joinUser(game, 'b', 'Bình');
  let snap = game.snapshot();
  while (snap.phase !== 'battle') {
    game.update(DT);
    snap = game.snapshot();
  }

  let foundRingOut = false;
  for (let frames = 0; frames < 5400 && snap.phase === 'battle' && !foundRingOut; frames++) {
    if (frames % 30 === 0) {
      for (const userId of ['a', 'b']) {
        const me = topOf(snap, userId);
        if (me && me.alive) {
          game.act({
            type: 'power',
            userId,
            name: me.name,
            avatarUrl: '',
            power: 'shockwave',
          });
        }
      }
    }
    game.update(DT);
    snap = game.snapshot();
    for (const event of snap.fx) {
      if (event.type !== 'out' || event.reason !== 'spin') continue;
      const top = snap.tops.find((item) => item.id === event.id);
      assert.ok(top, 'out event phải khớp một quay');
      const byTop = event.by === null ? null : snap.tops.find((item) => item.id === event.by);
      if (byTop) {
        assert.equal(event.byName, byTop.name);
        assert.ok(
          snap.feed.some(
            (line) => line.kind === 'ko' && line.text === `${byTop.name} hạ gục ${top.name}!`,
          ),
          `feed phải có dòng "${byTop.name} hạ gục ${top.name}!"`,
        );
      } else {
        assert.ok(
          snap.feed.some((line) => line.kind === 'out' && line.text === `${top.name} hết đà`),
          `feed phải có dòng "${top.name} hết đà"`,
        );
      }
      foundRingOut = true;
      break;
    }
  }
  assert.ok(foundRingOut, 'phải thấy ít nhất một quay bị loại vì hết đà');
}

// 14. src/core/game.js không có BOM UTF-8 và bắt đầu bằng "import {".
{
  const source = readFileSync(new URL('../src/core/game.js', import.meta.url), 'utf8');
  assert.notEqual(source.charCodeAt(0), 0xfeff, 'game.js không được bắt đầu bằng BOM U+FEFF');
  assert.ok(source.startsWith('import {'), 'game.js phải bắt đầu bằng "import {"');
}
// 15. Một lần hạ gục có tính công: feed KO, kos của quay và hitter, cộng vào bảng, mvp chỉ ở results.
{
  const users = ['u1', 'u2', 'u3', 'u4', 'u5'];
  runWithSurvivor((seed) => {
    const game = createGame({ rng: makeRng(seed) });
    let snap = joinAndStartBattle(game, users);
    assert.equal(snap.phase, 'battle');
    assert.equal(snap.mvp, null);
    let previous = snap;
    let firstOut = null;
    let found = false;
    for (let frames = 0; frames < 5400 && snap.phase === 'battle' && !found; frames++) {
      game.update(DT);
      snap = game.snapshot();
      const outEvents = snap.fx.filter((event) => event.type === 'out');
      if (outEvents.length === 0) {
        previous = snap;
        continue;
      }
      firstOut = outEvents[0];
      if (firstOut.by === null) throw SURVIVOR_MISS;
      const hitterAfter = snap.tops.find((top) => top.id === firstOut.by);
      const hitterBefore = previous.tops.find((top) => top.id === firstOut.by);
      if (!hitterAfter || !hitterBefore || hitterAfter.isBot) throw SURVIVOR_MISS;
      assert.equal(hitterAfter.kos, hitterBefore.kos + 1);
      const victim = snap.tops.find((top) => top.id === firstOut.id);
      assert.ok(victim, 'out event phải khớp một quay');
      assert.equal(firstOut.byName, hitterAfter.name);
      assert.ok(
        snap.feed.some(
          (line) => line.kind === 'ko' && line.text === `${hitterAfter.name} hạ gục ${victim.name}!`,
        ),
        'feed phải có dòng KO đúng tên người hất và người bị loại',
      );
      assert.ok(
        !snap.feed.some((line) => line.kind === 'out' && line.text === `${victim.name} hết đà`),
        'KO phải thay thế dòng hết đà thường',
      );
      for (const top of snap.tops) {
        assert.ok(Number.isInteger(top.kos) && top.kos >= 0);
      }
      assert.equal(snap.mvp, null, 'mvp phải null ngoài results');
      found = true;
    }
    if (!found) throw SURVIVOR_MISS;
    const hitter = snap.tops.find((top) => top.id === firstOut.by);
    snap = advanceTo(game, 'results');
    assert.equal(snap.phase, 'results');
    for (const top of snap.tops) {
      if (top.isBot) continue;
      const entry = snap.leaderboard.find((item) => item.userId === top.userId);
      assert.ok(entry, 'mọi người thật tham gia ván phải có trên bảng');
      assert.equal(entry.kos, top.kos);
      assert.equal(entry.avatarUrl, top.avatarUrl);
    }
    const hitterEntry = snap.leaderboard.find((item) => item.userId === hitter.userId);
    assert.ok(hitterEntry && hitterEntry.kos >= 1, 'người thật gây KO phải được cộng kos trên bảng');
    const eligible = snap.tops.filter((top) => top.kos >= 1);
    assert.ok(eligible.length > 0);
    let expected = eligible[0];
    for (const top of eligible) {
      const topPlace = top.place === null ? Infinity : top.place;
      const expectedPlace = expected.place === null ? Infinity : expected.place;
      if (top.kos > expected.kos || (top.kos === expected.kos && topPlace < expectedPlace)) expected = top;
    }
    assert.deepEqual(snap.mvp, {
      userId: expected.userId,
      name: expected.name,
      avatarUrl: expected.avatarUrl,
      isBot: expected.isBot,
      kos: expected.kos,
    });
    return snap;
  });
}

// 16. Bảng thành tích: export/import làm sạch, cắt tên, giới hạn 200 mục và giữ nguyên phase.
{
  const phaseGame = createGame({ rng: makeRng(161) });
  joinUser(phaseGame, 'phaseUser', 'Người Giữ Phase');
  const beforeImport = phaseGame.snapshot();
  assert.equal(beforeImport.phase, 'countdown');
  const board = {
    version: 1,
    entries: [
      { userId: 'u1', name: 'An', avatarUrl: 'https://example.test/u1.png', wins: 2, streak: 1, kos: 3 },
      { userId: 'u2', name: 'Bình', avatarUrl: 'https://example.test/u2.png', wins: 3, streak: 0, kos: 1 },
      { userId: 'u3', name: 'Chi', avatarUrl: '', wins: 2, streak: 4, kos: 0 },
    ],
  };
  phaseGame.importBoard(board);
  const afterImport = phaseGame.snapshot();
  assert.equal(afterImport.phase, beforeImport.phase);
  assert.equal(afterImport.round, beforeImport.round);
  assert.equal(afterImport.timeLeft, beforeImport.timeLeft);
  assert.deepEqual(afterImport.leaderboard.map((entry) => entry.userId), ['u2', 'u3', 'u1']);
  assert.deepEqual(afterImport.leaderboard.map((entry) => entry.kos), [1, 0, 3]);
  assert.equal(afterImport.leaderboard[0].avatarUrl, board.entries[1].avatarUrl);

  const exported = phaseGame.exportBoard();
  const clone = createGame({ rng: makeRng(162) });
  clone.importBoard(exported);
  assert.deepEqual(clone.exportBoard(), exported);

  const junk = [null, undefined, 'junk', 42, [], { version: 1, entries: 'x' }, { version: 2, entries: [] }];
  for (const value of junk) clone.importBoard(value);
  assert.deepEqual(clone.exportBoard(), exported);

  const mixed = createGame({ rng: makeRng(163) });
  const longName = 'Nguyễn Văn Người Chơi Có Tên Rất Dài';
  mixed.importBoard({
    version: 1,
    entries: [
      { userId: 'ok', name: longName, avatarUrl: 'https://example.test/ok.png', wins: 4, streak: 2, kos: 5 },
      { userId: 'neg', name: 'Âm', avatarUrl: '', wins: -1, streak: 0, kos: 0 },
      { userId: 'nan', name: 'NaN', avatarUrl: '', wins: 1, streak: NaN, kos: 0 },
      { userId: 'huge', name: 'Lớn', avatarUrl: '', wins: 1e100, streak: 0, kos: 0 },
      { userId: 'float', name: 'Lẻ', avatarUrl: '', wins: 1.5, streak: 0, kos: 0 },
      { userId: 99, name: 'Sai ID', avatarUrl: '', wins: 1, streak: 0, kos: 0 },
    ],
  });
  const mixedEntries = mixed.exportBoard().entries;
  assert.equal(mixedEntries.length, 1);
  assert.equal(mixedEntries[0].userId, 'ok');
  assert.equal(mixedEntries[0].name, Array.from(longName).slice(0, 24).join(''));
  assert.equal(mixedEntries[0].kos, 5);

  const many = [];
  for (let i = 0; i < 500; i++) {
    many.push({ userId: `u${i}`, name: `Người ${i}`, avatarUrl: '', wins: i, streak: i % 3, kos: i % 4 });
  }
  const capped = createGame({ rng: makeRng(164) });
  capped.importBoard({ version: 1, entries: many });
  const cappedEntries = capped.exportBoard().entries;
  assert.equal(cappedEntries.length, 200);
  assert.equal(cappedEntries[0].wins, 499);
  assert.equal(cappedEntries[199].wins, 300);
  for (let i = 1; i < cappedEntries.length; i++) {
    const previous = cappedEntries[i - 1];
    const current = cappedEntries[i];
    assert.ok(
      previous.wins > current.wins || (previous.wins === current.wins && previous.streak >= current.streak),
    );
  }
}
console.log('game.test.mjs: tất cả kiểm tra đã qua');
