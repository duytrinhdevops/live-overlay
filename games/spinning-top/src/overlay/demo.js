// Người xem giả để chạy thử overlay không cần TikTok LIVE; mọi ngẫu nhiên đi qua rng để tái lập.
const MAX_DT = 0.5;
const DEFAULT_USERS = 24;
const JITTER_MIN = 0.85;
const JITTER_MAX = 1.15;

const LOBBY_CHAT_INTERVAL = 0.7;
const COUNTDOWN_CHAT_INTERVAL = 0.25;
const LIKE_INTERVAL = 1 / 3;
const GIFT_INTERVAL = 6;
const SOCIAL_INTERVAL = 10;
const STORM_INTERVAL = 30;

const LIKE_COUNT_MIN = 1;
const LIKE_COUNT_MAX = 15;
const STORM_LIKE_EVENTS = 30;
const SOCIAL_TYPES = ['follow', 'share'];
const GIFT_COINS = [1, 5, 20, 99, 299, 520];
const GIFT_NAMES = ['Hoa hồng', 'Cốc trà', 'Bánh ngọt', 'Vương miện', 'Tên lửa', 'Sư tử'];

const BASE_NAMES = [
  'Minh', 'Lan', 'Tuấn', 'Huyền', 'Nam', 'Mai',
  'Đức', 'Thảo', 'Hưng', 'Ngọc', 'Phong', 'Yến',
  'Quân', 'Trang', 'Bảo', 'Linh', 'Khoa', 'Nhung',
  'Sơn', 'Hà', 'Dũng', 'Vy', 'Tài', 'Chi',
];

function buildAudience(count) {
  const audience = [];
  for (let index = 0; index < count; index += 1) {
    const cycle = Math.floor(index / BASE_NAMES.length);
    const baseName = BASE_NAMES[index % BASE_NAMES.length];
    audience.push({
      userId: `demo-${index + 1}`,
      nickname: cycle === 0 ? baseName : `${baseName} ${cycle + 1}`,
      avatarUrl: '',
    });
  }
  return audience;
}

// Chặn dt để một lần gọi quá lớn không bơm dồn sự kiện vào cùng một khung hình.
function clampStep(dt) {
  const value = Number(dt);
  if (Number.isNaN(value) || value <= 0) return 0;
  return value > MAX_DT ? MAX_DT : value;
}

export function createDemo({ rng, users = DEFAULT_USERS } = {}) {
  const randomSource = typeof rng === 'function' ? rng : () => 0.5;
  const requested = Number.isFinite(users) ? Math.floor(users) : DEFAULT_USERS;
  const audience = buildAudience(Math.max(0, requested));
  const userCount = audience.length;

  const joined = new Set();
  let lastPhase = null;

  let chatElapsed = 0;
  let chatNext = 0;

  let likeElapsed = 0;
  let likeNext = 0;
  let giftElapsed = 0;
  let giftNext = 0;
  let socialElapsed = 0;
  let socialNext = 0;
  let stormElapsed = 0;
  let stormNext = 0;

  function random() {
    const value = randomSource();
    if (!Number.isFinite(value)) return 0.5;
    if (value <= 0) return 0;
    if (value >= 1) return 1 - Number.EPSILON;
    return value;
  }

  function jitter(base) {
    return base * (JITTER_MIN + (JITTER_MAX - JITTER_MIN) * random());
  }

  function resetChat(phase) {
    chatElapsed = 0;
    chatNext = jitter(phase === 'lobby' ? LOBBY_CHAT_INTERVAL : COUNTDOWN_CHAT_INTERVAL);
  }

  function resetBattle() {
    likeElapsed = 0;
    likeNext = jitter(LIKE_INTERVAL);
    giftElapsed = 0;
    giftNext = jitter(GIFT_INTERVAL);
    socialElapsed = 0;
    socialNext = jitter(SOCIAL_INTERVAL);
    stormElapsed = 0;
    stormNext = jitter(STORM_INTERVAL);
  }

  function pickUser() {
    if (userCount === 0) return null;
    return audience[Math.floor(random() * userCount)];
  }

  function pickUnjoinedUser() {
    if (joined.size >= userCount) return null;
    let skip = Math.floor(random() * (userCount - joined.size));
    for (let index = 0; index < userCount; index += 1) {
      const user = audience[index];
      if (joined.has(user.userId)) continue;
      if (skip === 0) return user;
      skip -= 1;
    }
    return null;
  }

  function chatEvent(user) {
    return {
      type: 'chat',
      userId: user.userId,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
      text: '!join',
    };
  }

  function likeEvent(user, likeCount) {
    return {
      type: 'like',
      userId: user.userId,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
      likeCount,
    };
  }

  function addChat(phase, step, out) {
    const base = phase === 'lobby' ? LOBBY_CHAT_INTERVAL : COUNTDOWN_CHAT_INTERVAL;
    chatElapsed += step;
    while (chatElapsed >= chatNext) {
      chatElapsed -= chatNext;
      chatNext = jitter(base);
      const user = pickUnjoinedUser();
      if (!user) continue;
      joined.add(user.userId);
      out.push(chatEvent(user));
    }
  }

  function addBattle(step, out) {
    likeElapsed += step;
    while (likeElapsed >= likeNext) {
      likeElapsed -= likeNext;
      likeNext = jitter(LIKE_INTERVAL);
      const user = pickUser();
      if (!user) continue;
      const likeCount = LIKE_COUNT_MIN + Math.floor(random() * (LIKE_COUNT_MAX - LIKE_COUNT_MIN + 1));
      out.push(likeEvent(user, likeCount));
    }

    giftElapsed += step;
    while (giftElapsed >= giftNext) {
      giftElapsed -= giftNext;
      giftNext = jitter(GIFT_INTERVAL);
      const user = pickUser();
      if (!user) continue;
      const giftIndex = Math.floor(random() * GIFT_COINS.length);
      out.push({
        type: 'gift',
        userId: user.userId,
        nickname: user.nickname,
        avatarUrl: user.avatarUrl,
        giftName: GIFT_NAMES[giftIndex],
        coins: GIFT_COINS[giftIndex],
      });
    }

    socialElapsed += step;
    while (socialElapsed >= socialNext) {
      socialElapsed -= socialNext;
      socialNext = jitter(SOCIAL_INTERVAL);
      const user = pickUser();
      if (!user) continue;
      const type = SOCIAL_TYPES[Math.floor(random() * SOCIAL_TYPES.length)];
      out.push({
        type,
        userId: user.userId,
        nickname: user.nickname,
        avatarUrl: user.avatarUrl,
      });
    }

    stormElapsed += step;
    while (stormElapsed >= stormNext) {
      stormElapsed -= stormNext;
      stormNext = jitter(STORM_INTERVAL);
      const user = pickUser();
      if (!user) continue;
      // Bão like dồn 30 sự kiện cùng một user trong một lần gọi để thử chống spam.
      for (let index = 0; index < STORM_LIKE_EVENTS; index += 1) {
        out.push(likeEvent(user, 1));
      }
    }
  }

  function update(dt, phase) {
    const step = clampStep(dt);
    const currentPhase = typeof phase === 'string' ? phase : '';
    const entered = currentPhase !== lastPhase;
    const out = [];

    if (entered) {
      // Vào results là hết ván; xoá lịch sử join để người xem cũ đăng ký lại được ván sau.
      if (currentPhase === 'results') joined.clear();
      if (currentPhase === 'lobby' || currentPhase === 'countdown') resetChat(currentPhase);
      else if (currentPhase === 'battle') resetBattle();
    }
    lastPhase = currentPhase;

    if (currentPhase === 'results') return out;
    if (step <= 0 || userCount === 0) return out;

    if (currentPhase === 'lobby' || currentPhase === 'countdown') {
      addChat(currentPhase, step, out);
    } else if (currentPhase === 'battle') {
      addBattle(step, out);
    }
    return out;
  }

  return { update };
}
