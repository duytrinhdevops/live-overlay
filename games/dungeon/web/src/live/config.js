/**
 * config - Cấu hình tương tác TikTok (luật quà, bậc quái, giới hạn, troll, âm lượng, kết nối, OBS).
 * Thuần: không import THREE, không dùng DOM. `storage` (localStorage hoặc đối tượng giả) được truyền vào.
 */

export const CONFIG_VERSION = 1;
export const CONFIG_KEY = 'dc3d.liveConfig.v1';

export const MAX_GIFT_RULES = 60;
export const MAX_GIFT_NAME = 32;

// Danh sách hiệu ứng hợp lệ của 1 luật quà
export const EFFECTS = [
  'heal', 'shield', 'weapon_hammer', 'weapon_daggers', 'weapon_bow', 'weapon_darts',
  'troll_darkness', 'troll_invert', 'troll_freeze', 'troll_slow', 'troll_meteor', 'troll_bighead',
  'spawn_slime', 'spawn_skeleton', 'spawn_archer', 'spawn_knight', 'spawn_mage', 'spawn_golem', 'spawn_dragon',
  'buff_damage', 'debuff_damage', 'buff_speed', 'debuff_speed', 'buff_atkspeed', 'debuff_atkspeed', 'maxhp_up'
];

// Luật cho sự kiện không phải quà: follow / share / thả tim (like: kích hoạt mỗi `every` tim cộng dồn)
export const EVENT_TYPES = ['follow', 'share', 'like'];
export const MAX_EVENT_RULES = 30;
export const MAX_LIKE_EVERY = 100000;

// Nhãn tiếng Việt cho trang cài đặt
export const EFFECT_LABEL = {
  heal: 'Nạp năng lượng',
  shield: 'Khiên chặn đòn',
  weapon_hammer: 'Búa Sét tạm thời',
  weapon_daggers: 'Song Đao tạm thời',
  weapon_bow: 'Cung tên tạm thời',
  weapon_darts: 'Phi tiêu tạm thời',
  troll_darkness: 'Troll: Bóng Tối',
  troll_invert: 'Troll: Đảo Phím',
  troll_freeze: 'Troll: Đóng Băng',
  troll_slow: 'Troll: Chậm Chạp',
  troll_meteor: 'Troll: Mưa Thiên Thạch',
  troll_bighead: 'Troll: Đầu To',
  spawn_slime: 'Thả Slime',
  spawn_skeleton: 'Thả Bộ Xương',
  spawn_archer: 'Thả Cung Thủ Xương',
  spawn_knight: 'Thả Bóng Đen',
  spawn_mage: 'Thả Pháp Sư Bóng Tối',
  spawn_golem: 'Thả Golem Đá',
  spawn_dragon: 'Thả Rồng Hầm Ngục',
  buff_damage: 'Tăng lực tác động',
  debuff_damage: 'Giảm lực tác động',
  buff_speed: 'Tăng tốc độ chạy',
  debuff_speed: 'Giảm tốc độ chạy',
  buff_atkspeed: 'Tăng tốc độ vung',
  debuff_atkspeed: 'Giảm tốc độ vung',
  maxhp_up: 'Tăng tổng năng lượng'
};

export const EVENT_LABEL = { follow: 'Follow', share: 'Chia sẻ', like: 'Thả tim' };

export const TROLL_KEYS = ['darkness', 'invert', 'freeze', 'slow', 'meteor', 'bighead'];
export const DEFAULT_TIERS = [10, 50, 100, 300, 1000, 5000];

export const DEFAULT_CONFIG = {
  version: CONFIG_VERSION,
  giftRules: [
    { giftName: 'Heart Me', effect: 'heal', amount: 15 },
    { giftName: 'Finger Heart', effect: 'heal', amount: 15 },
    { giftName: 'Doughnut', effect: 'heal', amount: 50 },
    { giftName: 'Hand Heart', effect: 'shield', amount: 3 },
    { giftName: 'Corgi', effect: 'weapon_hammer', seconds: 60 },
    { giftName: 'Money Gun', effect: 'weapon_daggers', seconds: 60 },
    { giftName: 'Paper Crane', effect: 'weapon_bow', seconds: 60 },
    { giftName: 'Shooting Stars', effect: 'weapon_darts', seconds: 60 },
    { giftName: 'Perfume', effect: 'troll_darkness', seconds: 10 },
    { giftName: 'Hat and Mustache', effect: 'troll_bighead', seconds: 20 },
    { giftName: 'Sunglasses', effect: 'troll_invert', seconds: 8 },
    { giftName: 'Confetti', effect: 'troll_slow', seconds: 10 },
    { giftName: 'Mishka Bear', effect: 'troll_freeze', seconds: 2 },
    { giftName: 'Swan', effect: 'troll_meteor', amount: 6 }
  ],
  // Giữ đúng hành vi cũ: follow hồi 5 máu, share khiên 1 đòn; thả tim mặc định chỉ nạp Nộ
  eventRules: [
    { event: 'follow', effect: 'heal', amount: 5 },
    { event: 'share', effect: 'shield', amount: 1 }
  ],
  tiers: DEFAULT_TIERS.slice(),
  budget: 60,
  maxQueue: 200,
  rageMax: 300,
  healCapPer10s: 100,
  trolls: { darkness: true, invert: true, freeze: true, slow: true, meteor: true, bighead: true },
  difficulty: 1,
  volume: 0.8,
  live: { wsUrl: 'ws://127.0.0.1:8787', autoConnect: false, channel: '' },
  obs: { portrait: false, hideGuide: false, bigHud: false }
};

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function toNum(v) {
  if (typeof v === 'string' && v.trim() === '') return NaN;
  if (typeof v !== 'number' && typeof v !== 'string') return NaN;
  return Number(v);
}

// Số nguyên kẹp [min, max]; không phải số -> fallback
function intIn(v, min, max, fallback) {
  const n = toNum(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function numIn(v, min, max, fallback) {
  const n = toNum(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function boolOr(v, fallback) {
  return typeof v === 'boolean' ? v : fallback;
}

// Xoá ký tự điều khiển, cắt độ dài
function cleanName(v) {
  if (typeof v !== 'string') return '';
  let s = v.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim();
  if (s.length > MAX_GIFT_NAME) s = s.slice(0, MAX_GIFT_NAME).trim();
  return s;
}

function sanitizeRule(raw) {
  if (!isObj(raw)) return null;
  const giftName = cleanName(raw.giftName);
  if (!giftName || !EFFECTS.includes(raw.effect)) return null;
  const rule = { giftName, effect: raw.effect };
  if (raw.amount !== undefined && raw.amount !== null && raw.amount !== '') {
    const a = intIn(raw.amount, 1, 1000, NaN);
    if (Number.isFinite(a)) rule.amount = a;
  }
  if (raw.seconds !== undefined && raw.seconds !== null && raw.seconds !== '') {
    const s = intIn(raw.seconds, 1, 600, NaN);
    if (Number.isFinite(s)) rule.seconds = s;
  }
  return rule;
}

function sanitizeEventRule(raw) {
  if (!isObj(raw) || !EVENT_TYPES.includes(raw.event)) return null;
  const base = sanitizeRule({ giftName: 'x', effect: raw.effect, amount: raw.amount, seconds: raw.seconds });
  if (!base) return null;
  const rule = { event: raw.event, effect: base.effect };
  if (base.amount !== undefined) rule.amount = base.amount;
  if (base.seconds !== undefined) rule.seconds = base.seconds;
  if (raw.event === 'like') rule.every = intIn(raw.every, 1, MAX_LIKE_EVERY, 100);
  return rule;
}

function sanitizeTiers(raw) {
  if (!Array.isArray(raw) || raw.length !== DEFAULT_TIERS.length) return DEFAULT_TIERS.slice();
  const out = [];
  for (const v of raw) {
    const n = toNum(v);
    if (!Number.isFinite(n)) return DEFAULT_TIERS.slice();
    out.push(Math.round(n));
  }
  // Phải tăng dần nghiêm ngặt, mốc đầu ≥ 2 (slime chiếm 1..mốc đầu-1), tối đa 100000
  for (let i = 0; i < out.length; i++) {
    if (out[i] < 2 || out[i] > 100000) return DEFAULT_TIERS.slice();
    if (i > 0 && out[i] <= out[i - 1]) return DEFAULT_TIERS.slice();
  }
  return out;
}

function sanitizeWsUrl(v, fallback) {
  if (typeof v !== 'string') return fallback;
  const s = v.trim();
  if (s.length > 200 || !/^wss?:\/\/[^\s]+$/i.test(s)) return fallback;
  return s;
}

// ID kênh TikTok: nhận "@abc", "abc", "https://www.tiktok.com/@abc" -> "abc"; không hợp lệ -> '' (cùng luật với cầu nối)
export function cleanChannel(v) {
  if (typeof v !== 'string') return '';
  let s = v.trim();
  const m = s.match(/tiktok\.com\/@([^/?#\s]+)/i);
  if (m) s = m[1];
  s = s.replace(/^@+/, '');
  return /^[A-Za-z0-9_.]{1,64}$/.test(s) ? s : '';
}

// Trả cấu hình hợp lệ từ dữ liệu bất kỳ: điền mặc định, kẹp số, bỏ khoá lạ
export function sanitizeConfig(raw) {
  const d = DEFAULT_CONFIG;
  const src = isObj(raw) ? raw : {};

  let giftRules;
  if (Array.isArray(src.giftRules)) {
    giftRules = [];
    for (const r of src.giftRules) {
      const rule = sanitizeRule(r);
      if (rule) giftRules.push(rule);
      if (giftRules.length >= MAX_GIFT_RULES) break;
    }
  } else {
    giftRules = clone(d.giftRules);
  }

  let eventRules;
  if (Array.isArray(src.eventRules)) {
    eventRules = [];
    for (const r of src.eventRules) {
      const rule = sanitizeEventRule(r);
      if (rule) eventRules.push(rule);
      if (eventRules.length >= MAX_EVENT_RULES) break;
    }
  } else {
    eventRules = clone(d.eventRules);
  }

  const trollsRaw = isObj(src.trolls) ? src.trolls : {};
  const trolls = {};
  for (const k of TROLL_KEYS) trolls[k] = boolOr(trollsRaw[k], d.trolls[k]);

  const liveRaw = isObj(src.live) ? src.live : {};
  const obsRaw = isObj(src.obs) ? src.obs : {};

  return {
    version: CONFIG_VERSION,
    giftRules,
    eventRules,
    tiers: sanitizeTiers(src.tiers),
    budget: intIn(src.budget, 20, 150, d.budget),
    maxQueue: intIn(src.maxQueue, 50, 500, d.maxQueue),
    rageMax: intIn(src.rageMax, 100, 2000, d.rageMax),
    healCapPer10s: intIn(src.healCapPer10s, 50, 500, d.healCapPer10s),
    trolls,
    difficulty: Math.round(numIn(src.difficulty, 0.5, 2, d.difficulty) * 100) / 100,
    volume: Math.round(numIn(src.volume, 0, 1, d.volume) * 100) / 100,
    live: {
      wsUrl: sanitizeWsUrl(liveRaw.wsUrl, d.live.wsUrl),
      autoConnect: boolOr(liveRaw.autoConnect, d.live.autoConnect),
      channel: cleanChannel(liveRaw.channel)
    },
    obs: {
      portrait: boolOr(obsRaw.portrait, d.obs.portrait),
      hideGuide: boolOr(obsRaw.hideGuide, d.obs.hideGuide),
      bigHud: boolOr(obsRaw.bigHud, d.obs.bigHud)
    }
  };
}

// Đọc cấu hình từ storage; mọi lỗi (storage hỏng, JSON lỗi, không có) -> mặc định
export function loadConfig(storage) {
  try {
    const text = storage && storage.getItem(CONFIG_KEY);
    if (!text) return sanitizeConfig(null);
    return sanitizeConfig(JSON.parse(text));
  } catch (err) {
    return sanitizeConfig(null);
  }
}

// Lưu cấu hình (đã sanitize). Trả true nếu ghi được
export function saveConfig(storage, cfg) {
  try {
    storage.setItem(CONFIG_KEY, JSON.stringify(sanitizeConfig(cfg)));
    return true;
  } catch (err) {
    return false;
  }
}
