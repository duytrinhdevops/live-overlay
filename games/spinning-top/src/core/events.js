import { LIMITS } from './config.js';
import { DEFAULT_SETTINGS, matchActionRules, matchGift, normalizeSettings } from './settings.js';

const WINDOW_MS = 1000;
const PURGE_INTERVAL_MS = 2000;
const USER_IDLE_MS = 2000;
const MAX_NAME_CODE_POINTS = 24;
const MAX_LIKE_COUNT = 100;
const MAX_POWER_SKILLS = 3;
const MAX_USER_STATES = 20000;
const LIKE_COUNTER_TTL_MS = 300000; // 5 phút, đủ dài để bộ đếm tim không mất khi người xem im lặng ngắn.
const JOIN_COMMAND_RE = /^[!/]?(join|thamgia|choi)$/;

// Vòng đệm cố định để cửa sổ trượt không cấp phát mãi theo số sự kiện.
function createWindow(capacity) {
  return { times: new Float64Array(capacity), next: 0, size: 0 };
}

function hasRoom(window, time) {
  if (window.size < window.times.length) return true;
  return time - window.times[window.next] >= WINDOW_MS;
}

function record(window, time) {
  const capacity = window.times.length;
  if (capacity === 0) return;
  window.times[window.next] = time;
  window.next = (window.next + 1) % capacity;
  if (window.size < capacity) window.size += 1;
}

// Bỏ dấu, khoảng trắng và dấu câu để người xem gõ lệnh kiểu nào cũng dễ khớp.
function normalizeCommand(value) {
  if (typeof value !== 'string') return '';
  let text = value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/gu, '');
  let prefix = '';
  if (text[0] === '!' || text[0] === '/') {
    prefix = text[0];
    text = text.slice(1);
  }
  return prefix + text.replace(/[^\p{L}\p{N}]/gu, '');
}

function buildGiftAction(raw, userId, name, avatarUrl, settings) {
  const coins = raw.coins;
  if (typeof coins !== 'number' || !Number.isFinite(coins) || coins <= 0) return null;
  const powers = matchGift(settings, raw.giftName, coins);
  if (powers.length === 0) return null;
  return { type: 'power', userId, name, avatarUrl, power: powers[0], powers };
}

function buildAction(raw, type, userId, name, avatarUrl, settings) {
  switch (type) {
    case 'chat':
      if (!JOIN_COMMAND_RE.test(normalizeCommand(raw.text))) return null;
      return { type: 'join', userId, name, avatarUrl };
    case 'like': {
      const likeCount = raw.likeCount;
      if (typeof likeCount !== 'number' || !Number.isFinite(likeCount) || likeCount <= 0) return null;
      return { type: 'like', userId, name, avatarUrl, count: Math.min(likeCount, MAX_LIKE_COUNT) };
    }
    case 'gift':
      return buildGiftAction(raw, userId, name, avatarUrl, settings);
    default:
      return null;
  }
}

// Follow/share chỉ còn đi theo luật tương tác, like/comment vẫn có action nền như cũ.
function triggerFor(type, baseAction) {
  if (type === 'follow') return 'follow';
  if (type === 'share') return 'share';
  if (type === 'like') return 'like';
  if (type === 'chat' && !baseAction) return 'comment';
  return null;
}

function isCoolingDown(state, index, time) {
  const expiry = state.cooldowns.get(index);
  return expiry !== undefined && time < expiry;
}

function appendPowers(powers, skills) {
  for (const skill of skills) {
    if (powers.length >= MAX_POWER_SKILLS) return;
    if (!powers.includes(skill)) powers.push(skill);
  }
}

// Giữ state khi cooldown còn hiệu lực hoặc bộ đếm tim chưa quá 5 phút; dọn mục hết hạn khi đi qua.
function keepUser(state, time) {
  let liveCooldown = false;
  for (const [index, expiry] of state.cooldowns) {
    if (expiry > time) liveCooldown = true;
    else state.cooldowns.delete(index);
  }
  let liveCounter = false;
  for (const [index, count] of state.likeCounters) {
    if (count > 0) liveCounter = true;
    else state.likeCounters.delete(index);
  }
  if (liveCooldown) return true;
  if (liveCounter && time - state.lastSeen < LIKE_COUNTER_TTL_MS) return true;
  return time - state.lastSeen < USER_IDLE_MS;
}

// Cắt bớt state khi vượt trần; Map đã đưa người vừa gặp về cuối nên đầu Map là ít gặp nhất.
function trimUsers(users) {
  while (users.size > MAX_USER_STATES) {
    const oldest = users.keys().next().value;
    users.delete(oldest);
  }
}

function collectPowers(state, matches, trigger, time, likeCount) {
  const powers = [];
  for (const { index, rule } of matches) {
    if (trigger === 'like') {
      const accumulated = (state.likeCounters.get(index) || 0) + likeCount;
      if (accumulated < rule.everyLikes || isCoolingDown(state, index, time)) {
        state.likeCounters.set(index, accumulated);
        continue;
      }
      state.likeCounters.set(index, accumulated - rule.everyLikes);
      state.cooldowns.set(index, time + rule.cooldownSec * 1000);
      appendPowers(powers, rule.skills);
    } else {
      if (isCoolingDown(state, index, time)) continue;
      state.cooldowns.set(index, time + rule.cooldownSec * 1000);
      appendPowers(powers, rule.skills);
    }
  }
  return powers;
}

export function createEventMapper({ now, settings } = {}) {
  const clock = typeof now === 'function' ? now : () => 0;
  const globalWindow = createWindow(LIMITS.eventsPerSecGlobal);
  const users = new Map();
  let currentSettings = normalizeSettings(settings === undefined ? DEFAULT_SETTINGS : settings);
  let droppedCount = 0;
  let lastPurge = null;

  function setSettings(nextSettings) {
    currentSettings = normalizeSettings(nextSettings);
  }

  // Dọn người dùng im lặng để bảng theo dõi không phình khi có nhiều userId.
  function purgeIfDue(time) {
    if (lastPurge !== null && time - lastPurge < PURGE_INTERVAL_MS) return;
    lastPurge = time;
    for (const [id, state] of users) {
      if (!keepUser(state, time)) users.delete(id);
    }
  }

  function map(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
    const type = raw.type;
    if (type === 'config') {
      setSettings(raw.settings);
      return [];
    }
    if (type !== 'chat' && type !== 'like' && type !== 'gift' && type !== 'follow' && type !== 'share') return [];
    if (typeof raw.userId !== 'string') return [];

    const userId = raw.userId.trim();
    if (!userId) return [];
    const nickname = typeof raw.nickname === 'string' ? raw.nickname.trim() : '';
    const name = Array.from(nickname || userId).slice(0, MAX_NAME_CODE_POINTS).join('');
    const avatarUrl = typeof raw.avatarUrl === 'string' ? raw.avatarUrl : '';

    const baseAction = buildAction(raw, type, userId, name, avatarUrl, currentSettings);
    if ((type === 'gift' || type === 'like') && !baseAction) return [];
    const trigger = triggerFor(type, baseAction);
    const matches = trigger ? matchActionRules(currentSettings, trigger, { text: raw.text }) : [];
    if (!baseAction && matches.length === 0) return [];

    const time = clock();
    purgeIfDue(time);
    const current = users.get(userId);

    // Chỉ ghi nhận khi mọi giới hạn đều cho qua để sự kiện bị chặn không chiếm suất.
    const canAct = hasRoom(globalWindow, time)
      && (!current || hasRoom(current.actions, time))
      && (type !== 'like' || !current || hasRoom(current.likes, time));
    if (!canAct) {
      droppedCount += 1;
      return [];
    }
    let state = current;
    if (!state) {
      state = {
        lastSeen: time,
        actions: createWindow(LIMITS.actionsPerSecPerUser),
        likes: createWindow(LIMITS.likeEventsPerSecPerUser),
        cooldowns: new Map(),
        likeCounters: new Map(),
      };
      users.set(userId, state);
      if (users.size > MAX_USER_STATES) trimUsers(users);
    } else {
      state.lastSeen = time;
      // Đưa người vừa gặp về cuối để khi vượt trần cắt đúng người ít gặp nhất.
      users.delete(userId);
      users.set(userId, state);
    }
    record(globalWindow, time);
    record(state.actions, time);
    if (type === 'like') record(state.likes, time);

    const powers = trigger && matches.length > 0
      ? collectPowers(state, matches, trigger, time, baseAction ? baseAction.count : 0)
      : [];
    const actions = [];
    if (baseAction) actions.push(baseAction);
    if (powers.length > 0) {
      actions.push({
        type: 'power', userId, name, avatarUrl, power: powers[0], powers, via: trigger,
      });
    }
    return actions;
  }

  function dropped() {
    return droppedCount;
  }

  return { map, dropped, setSettings };
}