import {
  ARENA,
  SPIN_START,
  SPIN_MAX,
  SPIN_OVERCHARGE,
  SHIELD_SECONDS,
  BOOST_SECONDS,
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
  SHRINK_DECAY_BONUS,
  DAMAGE_REF_TOPS,
  WARMUP_SECONDS,
  WARMUP_IMPACT_START,
  WARMUP_SPEED_START,
  CROWD_REF_TOPS,
  SHRINK_MIN_RATIO,
  RESULTS_SECONDS,
  MAX_TOPS,
  MIN_TOPS,
  LEADERBOARD_SIZE,
  FEED_SIZE,
  BOT_NAMES,
  LIMITS,
  HEAL_SPIN,
  GIANT_SECONDS,
  MAGNET_SECONDS,
  SKILLS,
} from './config.js';
import {
  createTop,
  placeLaunch,
  placeRing,
  stepWorld,
  applyDash,
  applyShockwave,
} from './physics.js';
import { createItems } from './items.js';
import { DEFAULT_SETTINGS, SKILL_LABELS, normalizeSettings } from './settings.js';

const FULL_TURN = Math.PI * 2;
const HUE_STEP = 47;
const REVIVE_RING_RATIO = 0.5;
const COUNTDOWN_THRESHOLDS = [3, 2, 1];
const BATTLE_SPAN = BATTLE_MAX_SECONDS - SHRINK_START;
const BOARD_VERSION = 1;
const BOARD_MAX_ENTRIES = 200;
const MAX_NAME_CODE_POINTS = 24;
const SKILL_SET = new Set(SKILLS);
const BUFF_SKILLS = new Set(['boost', 'shield', 'heal', 'giant', 'magnet']);

function normalizeText(value, fallback) {
  return typeof value === 'string' && value ? value : fallback;
}

function cutName(value) {
  return Array.from(value).slice(0, MAX_NAME_CODE_POINTS).join('');
}

function validCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function normalizeBoardEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  if (typeof entry.userId !== 'string' || !entry.userId) return null;
  if (typeof entry.name !== 'string' || typeof entry.avatarUrl !== 'string') return null;
  if (!validCount(entry.wins) || !validCount(entry.streak) || !validCount(entry.kos)) return null;
  return {
    userId: entry.userId,
    name: cutName(entry.name),
    avatarUrl: entry.avatarUrl,
    wins: entry.wins,
    streak: entry.streak,
    kos: entry.kos,
  };
}

function compareBoardEntries(a, b) {
  return b.wins - a.wins || b.streak - a.streak;
}

export function createGame({ rng } = {}) {
  const random = typeof rng === 'function' ? rng : () => 0;

  const state = {
    phase: 'lobby',
    round: 1,
    timeLeft: null,
    tops: [],
    queue: [],
    feed: [],
    fx: [],
    leaderboard: new Map(),
    winner: null,
    nextTopId: 1,
    botNameCursor: 0,
    ticksDone: [false, false, false],
  };
  const arena = { cx: ARENA.cx, cy: ARENA.cy, r: ARENA.r };
  let settings = normalizeSettings(DEFAULT_SETTINGS);
  const items = createItems({ rng: random });

  function pushFeed(text, kind) {
    state.feed.push({ text, kind });
    if (state.feed.length > FEED_SIZE) state.feed.shift();
  }

  function pushFx(event) {
    state.fx.push(event);
    // Chỉ giữ các sự kiện mới nhất để bộ đệm không phình khi snapshot được gọi thưa.
    if (state.fx.length > LIMITS.maxFxPerSnapshot) state.fx.shift();
  }

  function findTopByUserId(userId) {
    for (const top of state.tops) {
      if (top.userId === userId) return top;
    }
    return null;
  }

  function findTopById(id) {
    for (const top of state.tops) {
      if (top.id === id) return top;
    }
    return null;
  }

  function countAlive() {
    let alive = 0;
    for (const top of state.tops) {
      if (top.alive) alive += 1;
    }
    return alive;
  }

  function findFirstAlive() {
    for (const top of state.tops) {
      if (top.alive) return top;
    }
    return null;
  }

  function pickHighestSpinAlive() {
    let best = null;
    for (const top of state.tops) {
      if (!top.alive) continue;
      if (!best || top.spin > best.spin) best = top;
    }
    return best;
  }

  function addTop({ userId, name, avatarUrl, isBot }) {
    const id = state.nextTopId;
    state.nextTopId += 1;
    const top = createTop({
      id,
      userId,
      name: isBot ? name : normalizeText(name, userId),
      avatarUrl: normalizeText(avatarUrl, ''),
      isBot,
      hue: (id * HUE_STEP) % 360,
    });
    top.kos = 0;
    state.tops.push(top);
    return top;
  }

  function addBot() {
    const id = state.nextTopId;
    const name = BOT_NAMES[state.botNameCursor % BOT_NAMES.length];
    state.botNameCursor += 1;
    return addTop({ userId: `bot-${id}`, name, avatarUrl: '', isBot: true });
  }

  function resetTicks() {
    for (let i = 0; i < state.ticksDone.length; i++) state.ticksDone[i] = false;
  }

  function startCountdown() {
    arena.r = ARENA.r;
    state.phase = 'countdown';
    state.timeLeft = REGISTER_SECONDS;
    resetTicks();
  }

  function queueUser(action, userId) {
    for (const entry of state.queue) {
      if (entry.userId === userId) return;
    }
    if (state.queue.length >= LIMITS.maxQueued) return;
    state.queue.push({
      userId,
      name: normalizeText(action.name, userId),
      avatarUrl: normalizeText(action.avatarUrl, ''),
    });
  }

  function joinUser(action) {
    const userId = action.userId;
    if (typeof userId !== 'string' || !userId) return null;

    if (state.phase === 'battle' || state.phase === 'results') {
      queueUser(action, userId);
      return null;
    }

    if (findTopByUserId(userId)) return null;
    // Sảnh đã đủ MAX_TOPS: người đến sau xếp hàng chờ ván kế tiếp thay vì bị bỏ qua.
    if (state.tops.length >= MAX_TOPS) {
      queueUser(action, userId);
      return null;
    }

    const top = addTop({
      userId,
      name: action.name,
      avatarUrl: action.avatarUrl,
      isBot: false,
    });
    placeRing(state.tops, arena);
    pushFx({ type: 'join', id: top.id, userId, name: top.name });
    pushFeed(`${top.name} lên sân khấu`, 'join');

    if (state.phase === 'lobby') startCountdown();
    return top;
  }

  function ensureParticipant(action) {
    const userId = action.userId;
    if (typeof userId !== 'string' || !userId) return null;
    const existing = findTopByUserId(userId);
    if (existing) return existing;
    // Người chưa có quay: tự join ở lobby/countdown, chỉ xếp hàng ở battle/results.
    return joinUser(action);
  }

  // Một lối vào chung cho các kỹ năng không hồi chiêu để giữ đúng hiệu ứng và hiệu lệnh.
  function grantBuff(top, skill, options = {}) {
    if (!top) return false;
    let feedText = null;
    switch (skill) {
      case 'boost':
        top.boost = BOOST_SECONDS;
        feedText = `${top.name} tăng tốc`;
        break;
      case 'shield':
        top.shield = Math.max(top.shield, SHIELD_SECONDS);
        feedText = `${top.name} có khiên`;
        break;
      case 'heal':
        top.spin = Math.min(SPIN_OVERCHARGE, top.spin + HEAL_SPIN);
        feedText = `${top.name} hồi đà`;
        break;
      case 'giant':
        top.giant = GIANT_SECONDS;
        feedText = `${top.name} hóa khổng lồ`;
        break;
      case 'magnet':
        top.magnet = MAGNET_SECONDS;
        feedText = `${top.name} có nam châm`;
        break;
      default:
        return false;
    }
    pushFx({ type: skill, id: top.id, userId: top.userId, x: top.x, y: top.y });
    if (!(options && options.silentFeed)) pushFeed(feedText, 'power');
    return true;
  }

  function onItemPickup(item, top) {
    if (!top || !item) return;
    grantBuff(top, item.type, { silentFeed: true });
    pushFx({
      type: 'pickup',
      id: top.id,
      userId: top.userId,
      x: item.x,
      y: item.y,
      item: item.type,
    });
    const label = typeof SKILL_LABELS[item.type] === 'string' ? SKILL_LABELS[item.type] : item.type;
    pushFeed(`${top.name} nhặt ${label.toLowerCase()}!`, 'power');
  }

  // Dùng lại cùng object ngữ cảnh mỗi khung để tránh cấp phát trong updateBattle.
  const itemCtx = { arena, tops: state.tops, settings, onPickup: onItemPickup };
  const stepOpts = { punch: settings.punch };

  function setSettings(nextSettings) {
    settings = normalizeSettings(nextSettings);
    itemCtx.settings = settings;
    stepOpts.punch = settings.punch;
  }

  function handleLike(action) {
    const top = ensureParticipant(action);
    if (!top || !top.alive) return;

    const rawCount = action.count;
    const count = typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount > 0 ? rawCount : 0;
    if (count <= 0) return;

    // Trần theo sự kiện, theo ván và theo SPIN_OVERCHARGE.
    const requested = Math.min(count * LIKE_SPIN, LIKE_MAX_PER_EVENT);
    const roundLeft = Math.max(0, LIKE_SPIN_CAP_ROUND - top.likeSpent);
    const overchargeLeft = Math.max(0, SPIN_OVERCHARGE - top.spin);
    const gain = Math.min(requested, roundLeft, overchargeLeft);
    if (gain <= 0) return;

    top.spin += gain;
    top.likeSpent += gain;
  }

  function applyPower(top, skill) {
    if (BUFF_SKILLS.has(skill)) {
      grantBuff(top, skill);
      return;
    }

    if (top.cooldown > 0) {
      grantBuff(top, 'shield');
      return;
    }

    const event = skill === 'dash' ? applyDash(top, state.tops) : applyShockwave(top, state.tops);
    if (!event) {
      // Dash không có đối thủ thì thành khiên, không đặt cooldown.
      grantBuff(top, 'shield');
      return;
    }

    top.cooldown = SPECIAL_COOLDOWN;
    pushFx(event);
    if (skill === 'dash') pushFeed(`${top.name} lao thẳng!`, 'power');
    else pushFeed(`${top.name} tung sóng xung kích!`, 'power');
  }

  function handlePower(action) {
    // powers (nếu là mảng) xử lý tuần tự; không có thì lùi về một kỹ năng đơn.
    const source = Array.isArray(action.powers) ? action.powers : [action.power];
    let hasSkill = false;
    for (const skill of source) {
      if (typeof skill === 'string' && SKILL_SET.has(skill)) {
        hasSkill = true;
        break;
      }
    }
    // Toàn kỹ năng lạ thì không làm gì, kể cả không tự join.
    if (!hasSkill) return;

    const top = ensureParticipant(action);
    if (!top || state.phase !== 'battle') return;

    for (const skill of source) {
      if (typeof skill !== 'string' || !SKILL_SET.has(skill)) continue;
      if (skill === 'revive') {
        tryRevive(top);
        continue;
      }
      // Power chỉ có tác dụng trong battle với quay còn sống.
      if (!top.alive) continue;
      applyPower(top, skill);
    }
  }

  function handleRevive(action) {
    const userId = action.userId;
    if (typeof userId !== 'string' || !userId) return;

    let top = findTopByUserId(userId);
    if (!top) {
      top = joinUser(action);
      if (!top) return;
    }

    tryRevive(top);
  }

  function tryRevive(top) {
    // Chỉ hồi sinh một lần, trong battle và còn trên ngưỡng cắt cuối ván.
    if (state.phase !== 'battle' || !top || top.alive || top.revived) return false;
    if (state.timeLeft <= REVIVE_CUTOFF_SECONDS) return false;

    top.alive = true;
    top.spin = REVIVE_SPIN;
    top.shield = REVIVE_SHIELD_SECONDS;
    top.giant = 0;
    top.magnet = 0;
    top.revived = true;
    top.place = null;
    const angle = random() * FULL_TURN;
    top.x = arena.cx + Math.cos(angle) * arena.r * REVIVE_RING_RATIO;
    top.y = arena.cy + Math.sin(angle) * arena.r * REVIVE_RING_RATIO;
    top.vx = 0;
    top.vy = 0;

    pushFx({ type: 'revive', id: top.id, userId: top.userId, x: top.x, y: top.y });
    pushFeed(`${top.name} hồi sinh!`, 'power');
    return true;
  }

  function act(action) {
    if (!action || typeof action !== 'object') return;
    switch (action.type) {
      case 'join':
        joinUser(action);
        break;
      case 'like':
        handleLike(action);
        break;
      case 'power':
        handlePower(action);
        break;
      case 'revive':
        handleRevive(action);
        break;
      default:
        break;
    }
  }

  // Chỉ phát tick 3/2/1 một lần khi timeLeft chạm từng ngưỡng.
  function emitDueTicks() {
    for (let i = 0; i < COUNTDOWN_THRESHOLDS.length; i++) {
      if (state.ticksDone[i]) continue;
      if (state.timeLeft <= COUNTDOWN_THRESHOLDS[i]) {
        state.ticksDone[i] = true;
        pushFx({ type: 'tick', n: COUNTDOWN_THRESHOLDS[i] });
      }
    }
  }

  function startBattle() {
    const neededBots = Math.max(0, MIN_TOPS - state.tops.length);
    for (let i = 0; i < neededBots; i++) addBot();
    arena.r = ARENA.r;
    items.reset();
    // placeLaunch đặt lại spin = SPIN_START; giữ lại đà like người xem đã nạp trước khi thả.
    const previousSpins = new Array(state.tops.length);
    for (let i = 0; i < state.tops.length; i++) previousSpins[i] = state.tops[i].spin;
    placeLaunch(state.tops, arena, random);
    for (let i = 0; i < state.tops.length; i++) {
      state.tops[i].spin = Math.max(SPIN_START, previousSpins[i]);
    }
    state.phase = 'battle';
    state.timeLeft = BATTLE_MAX_SECONDS;
    pushFx({ type: 'go' });
  }

  function computeArenaRadius(elapsed) {
    if (elapsed <= SHRINK_START) return ARENA.r;
    const progress = Math.min(1, (elapsed - SHRINK_START) / BATTLE_SPAN);
    return ARENA.r * (1 - (1 - SHRINK_MIN_RATIO) * progress);
  }

  function processWorldEvents(events) {
    let outCount = 0;
    for (const event of events) {
      if (event.type === 'out') outCount += 1;
    }

    // Đếm lùi dần theo thứ tự sự kiện để các quay cùng bị loại nhận hạng khác nhau.
    let runningAlive = countAlive() + outCount;
    let lastOut = null;
    for (const event of events) {
      if (event.type !== 'out') {
        pushFx(event);
        continue;
      }
      const top = findTopById(event.id);
      const byTop = event.by === null || event.by === undefined ? null : findTopById(event.by);
      if (byTop) {
        event.by = byTop.id;
        event.byName = byTop.name;
      }
      pushFx(event);
      runningAlive -= 1;
      if (!top) continue;
      top.place = runningAlive + 1;
      if (byTop) {
        byTop.kos += 1;
        pushFeed(`${byTop.name} hạ gục ${top.name}!`, 'ko');
      } else {
        const text = event.reason === 'spin' ? `${top.name} hết đà` : `${top.name} rơi khỏi sàn`;
        pushFeed(text, 'out');
      }
      lastOut = top;
    }
    return lastOut;
  }

  // Chỉ người thật lên bảng: người thắng tăng wins/streak, mọi người thật khác reset streak.
  function updateLeaderboard(winnerTop) {
    for (const top of state.tops) {
      if (top.isBot) continue;
      let entry = state.leaderboard.get(top.userId);
      if (!entry) {
        entry = {
          userId: top.userId,
          name: top.name,
          avatarUrl: top.avatarUrl,
          wins: 0,
          streak: 0,
          kos: 0,
        };
        state.leaderboard.set(top.userId, entry);
      }
      entry.name = top.name;
      entry.avatarUrl = top.avatarUrl;
      // Cộng KO của mọi người thật tham gia ván, kể cả người thua.
      entry.kos += top.kos;
      if (top === winnerTop) {
        entry.wins += 1;
        entry.streak += 1;
      } else {
        entry.streak = 0;
      }
    }

    if (winnerTop.isBot) {
      state.winner = {
        userId: winnerTop.userId,
        name: winnerTop.name,
        avatarUrl: winnerTop.avatarUrl,
        isBot: true,
        wins: 0,
        streak: 0,
      };
      return;
    }

    const entry = state.leaderboard.get(winnerTop.userId);
    state.winner = {
      userId: winnerTop.userId,
      name: winnerTop.name,
      avatarUrl: winnerTop.avatarUrl,
      isBot: false,
      wins: entry ? entry.wins : 0,
      streak: entry ? entry.streak : 0,
    };
  }

  function finishBattle(winnerTop) {
    if (!winnerTop) return;

    winnerTop.place = 1;
    pushFx({ type: 'win', id: winnerTop.id, userId: winnerTop.userId, x: winnerTop.x, y: winnerTop.y });
    pushFeed(`${winnerTop.name} được vinh danh lượt ${state.round}!`, 'win');
    updateLeaderboard(winnerTop);

    items.reset();
    state.phase = 'results';
    state.timeLeft = RESULTS_SECONDS;
    arena.r = ARENA.r;
  }

  function updateBattle(dt) {
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    const elapsed = BATTLE_MAX_SECONDS - state.timeLeft;
    arena.r = computeArenaRadius(elapsed);
    // Sàn thu nhỏ càng nhiều thì đà mất càng nhanh: tường không còn loại ai nên đây là thứ đảm bảo ván luôn kết thúc.
    const shrinkProgress = Math.min(1, Math.max(0, (elapsed - SHRINK_START) / BATTLE_SPAN));
    stepOpts.decayBonus = SHRINK_DECAY_BONUS * shrinkProgress;
    const warm = Math.min(1, elapsed / WARMUP_SECONDS);
    const crowd = Math.min(1, CROWD_REF_TOPS / Math.max(1, countAlive()));
    stepOpts.impactScale = (WARMUP_IMPACT_START + (1 - WARMUP_IMPACT_START) * warm) * crowd;
    stepOpts.speedScale = WARMUP_SPEED_START + (1 - WARMUP_SPEED_START) * warm;
    stepOpts.damageScale = Math.min(1, DAMAGE_REF_TOPS / Math.max(1, countAlive()));

    const events = stepWorld(state.tops, arena, dt, random, stepOpts);
    itemCtx.elapsed = elapsed;
    items.update(dt, itemCtx);
    const lastOut = processWorldEvents(events);
    const alive = countAlive();
    if (alive <= 1) {
      // Sống sót duy nhất thắng; nếu cùng lúc sạch sân thì người bị loại sau cùng thắng.
      const survivor = alive === 1 ? findFirstAlive() : lastOut || state.tops[state.tops.length - 1];
      finishBattle(survivor);
      return;
    }
    if (state.timeLeft <= 0) {
      // Hết giờ: người còn sống có đà cao nhất thắng.
      finishBattle(pickHighestSpinAlive());
    }
  }

  function updateCountdown(dt) {
    state.timeLeft -= dt;
    emitDueTicks();
    if (state.timeLeft > 0) return;
    state.timeLeft = 0;
    startBattle();
  }

  function promoteQueue() {
    let promoted = 0;
    while (promoted < MAX_TOPS && state.queue.length > 0) {
      const entry = state.queue.shift();
      if (findTopByUserId(entry.userId)) continue;
      const top = addTop({ userId: entry.userId, name: entry.name, avatarUrl: entry.avatarUrl, isBot: false });
      pushFx({ type: 'join', id: top.id, userId: top.userId, name: top.name });
      pushFeed(`${top.name} lên sân khấu`, 'join');
      promoted += 1;
    }
    if (promoted > 0) placeRing(state.tops, arena);
    return promoted;
  }

  function endResults() {
    state.tops.length = 0;
    state.winner = null;
    state.round += 1;
    arena.r = ARENA.r;

    if (promoteQueue() > 0) {
      startCountdown();
      return;
    }
    state.phase = 'lobby';
    state.timeLeft = null;
  }

  function updateResults(dt) {
    state.timeLeft -= dt;
    if (state.timeLeft > 0) return;
    endResults();
  }

  function update(dt) {
    if (typeof dt !== 'number' || !Number.isFinite(dt) || dt <= 0) return;
    if (state.phase === 'countdown') updateCountdown(dt);
    else if (state.phase === 'battle') updateBattle(dt);
    else if (state.phase === 'results') updateResults(dt);
  }

  function buildLeaderboardSnapshot() {
    const entries = Array.from(state.leaderboard.values());
    entries.sort((a, b) => b.wins - a.wins || b.streak - a.streak);
    const limit = Math.min(LEADERBOARD_SIZE, entries.length);
    const result = new Array(limit);
    for (let i = 0; i < limit; i++) {
      const entry = entries[i];
      result[i] = {
        userId: entry.userId,
        name: entry.name,
        wins: entry.wins,
        streak: entry.streak,
        avatarUrl: entry.avatarUrl,
        kos: entry.kos,
      };
    }
    return result;
  }

  function buildMvpSnapshot() {
    if (state.phase !== 'results') return null;
    let mvp = null;
    for (const top of state.tops) {
      if (!(top.kos >= 1)) continue;
      if (!mvp) {
        mvp = top;
        continue;
      }
      const betterKos = top.kos > mvp.kos;
      const topPlace = top.place === null ? Infinity : top.place;
      const mvpPlace = mvp.place === null ? Infinity : mvp.place;
      if (betterKos || (top.kos === mvp.kos && topPlace < mvpPlace)) mvp = top;
    }
    if (!mvp) return null;
    return {
      userId: mvp.userId,
      name: mvp.name,
      avatarUrl: mvp.avatarUrl,
      isBot: mvp.isBot,
      kos: mvp.kos,
    };
  }

  function exportBoard() {
    const entries = [];
    for (const entry of state.leaderboard.values()) {
      if (!entry || typeof entry.userId !== 'string' || !entry.userId) continue;
      entries.push({
        userId: entry.userId,
        name: cutName(typeof entry.name === 'string' ? entry.name : entry.userId),
        avatarUrl: typeof entry.avatarUrl === 'string' ? entry.avatarUrl : '',
        wins: entry.wins,
        streak: entry.streak,
        kos: entry.kos,
      });
    }
    entries.sort(compareBoardEntries);
    if (entries.length > BOARD_MAX_ENTRIES) entries.length = BOARD_MAX_ENTRIES;
    return { version: BOARD_VERSION, entries };
  }

  function importBoard(data) {
    try {
      if (!data || typeof data !== 'object' || data.version !== BOARD_VERSION) return;
      if (!Array.isArray(data.entries)) return;
      const byUser = new Map();
      for (const raw of data.entries) {
        const entry = normalizeBoardEntry(raw);
        if (!entry) continue;
        const existing = byUser.get(entry.userId);
        if (!existing || compareBoardEntries(entry, existing) < 0) {
          byUser.set(entry.userId, entry);
        }
      }
      const entries = Array.from(byUser.values());
      entries.sort(compareBoardEntries);
      if (entries.length > BOARD_MAX_ENTRIES) entries.length = BOARD_MAX_ENTRIES;
      state.leaderboard.clear();
      for (const entry of entries) state.leaderboard.set(entry.userId, entry);
    } catch {
      return;
    }
  }

  // Trả object mới hoàn toàn và xả sạch fx sau khi chụp.
  function snapshot() {
    let aliveCount = 0;
    const tops = new Array(state.tops.length);
    for (let i = 0; i < state.tops.length; i++) {
      const top = state.tops[i];
      if (top.alive) aliveCount += 1;
      tops[i] = {
        id: top.id,
        userId: top.userId,
        name: top.name,
        avatarUrl: top.avatarUrl,
        isBot: top.isBot,
        x: top.x,
        y: top.y,
        angle: top.angle,
        spin: top.spin,
        spinRatio: Math.min(1, Math.max(0, top.spin / SPIN_MAX)),
        radius: top.radius,
        hue: top.hue,
        shield: top.shield > 0,
        boost: top.boost > 0,
        giant: top.giant > 0,
        magnet: top.magnet > 0,
        alive: top.alive,
        revived: top.revived,
        place: top.place,
        kos: top.kos,
      };
    }

    const newestFx = Math.max(0, state.fx.length - LIMITS.maxFxPerSnapshot);
    const fx = state.fx.slice(newestFx).map((event) => ({ ...event }));
    state.fx.length = 0;

    return {
      phase: state.phase,
      round: state.round,
      timeLeft: state.timeLeft,
      countdown: state.phase === 'countdown' ? Math.ceil(state.timeLeft) : null,
      arena: { cx: arena.cx, cy: arena.cy, r: arena.r },
      tops,
      items: state.phase === 'battle' ? items.snapshot() : [],
      counts: { alive: aliveCount, total: state.tops.length },
      fx,
      feed: state.feed.map((line) => ({ text: line.text, kind: line.kind })),
      leaderboard: buildLeaderboardSnapshot(),
      winner: state.phase === 'results' && state.winner ? { ...state.winner } : null,
      mvp: buildMvpSnapshot(),
    };
  }

  return { update, act, snapshot, exportBoard, importBoard, setSettings };
}
