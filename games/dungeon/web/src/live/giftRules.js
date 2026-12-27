/**
 * giftRules - Bảng luật quà TikTok -> hành động trong game (cấu hình tập trung).
 * Không import THREE / DOM để test được bằng Node.
 */
import { DEFAULT_CONFIG, sanitizeConfig } from './config.js';

// Bậc quái theo xu MỖI quà
export const ENEMY_TIERS = [
  { minCoins: 1, maxCoins: 9, type: 'slime', elite: false, cost: 1, label: 'Slime' },
  { minCoins: 10, maxCoins: 49, type: 'skeleton', elite: false, cost: 2, label: 'Bộ Xương' },
  { minCoins: 50, maxCoins: 99, type: 'archer', elite: false, cost: 3, label: 'Cung Thủ Xương' },
  { minCoins: 100, maxCoins: 299, type: 'knight', elite: false, cost: 5, label: 'Bóng Đen' },
  { minCoins: 300, maxCoins: 999, type: 'mage', elite: false, cost: 6, label: 'Pháp Sư Bóng Tối' },
  { minCoins: 1000, maxCoins: 4999, type: 'golem', elite: false, cost: 12, label: 'Golem Đá' },
  { minCoins: 5000, maxCoins: Infinity, type: 'dragon', elite: false, cost: 25, label: 'Rồng Hầm Ngục' }
];

// Quái lớn: tổng cộng tối đa 1 con sống cùng lúc (SpawnQueue chặn đầu hàng)
export const BIG_TYPES = ['golem', 'dragon'];

// Chi phí quái tinh anh sinh ra do gộp combo (slime/skeleton thường)
export const ELITE_COST = { slime: 2, skeleton: 4 };
export const COMBO_MERGE = 10;       // 10 con thường gộp thành 1 elite
export const MAX_SPAWN_ACTIONS = 20; // tối đa action spawn / 1 sự kiện

export const TYPE_LABEL = {
  slime: 'Slime',
  skeleton: 'Bộ Xương',
  archer: 'Cung Thủ Xương',
  knight: 'Bóng Đen',
  mage: 'Pháp Sư Bóng Tối',
  golem: 'Golem Đá',
  dragon: 'Rồng Hầm Ngục'
};
export const WEAPON_LABEL = { sword: 'Kiếm Thần', hammer: 'Búa Sét', daggers: 'Song Đao', bow: 'Cung Lục Mộc', darts: 'Phi Tiêu Ảnh Tím' };
// Emoji hiển thị trong feed cho từng vũ khí
export const WEAPON_EMOJI = { sword: '⚔️', hammer: '🔨', daggers: '🗡️', bow: '🏹', darts: '✴️' };

// Quà hỗ trợ: tên quà (lowercase, trim) -> mô tả hành động mỗi quà
export const SUPPORT_GIFTS = {
  'heart me': { kind: 'heal', perGift: 15 },
  'finger heart': { kind: 'heal', perGift: 15 },
  'doughnut': { kind: 'heal', perGift: 50 },
  'hand heart': { kind: 'shield', perGift: 3 },
  'corgi': { kind: 'weapon', weapon: 'hammer', perGiftSeconds: 60 },
  'money gun': { kind: 'weapon', weapon: 'daggers', perGiftSeconds: 60 },
  // Quà troll (hiệu ứng gây rối streamer)
  'perfume': { kind: 'troll', effect: 'darkness' },
  'hat and mustache': { kind: 'troll', effect: 'bighead' },
  'sunglasses': { kind: 'troll', effect: 'invert' },
  'confetti': { kind: 'troll', effect: 'slow' },
  'mishka bear': { kind: 'troll', effect: 'freeze' },
  'swan': { kind: 'troll', effect: 'meteor' }
};

// Hiệu ứng troll: giây mặc định mỗi quà, trần cộng dồn (giây), biểu tượng, nhãn
export const TROLL_DEFAULTS = {
  darkness: { seconds: 10, cap: 30, icon: '🌑', label: 'Bóng Tối' },
  invert: { seconds: 8, cap: 20, icon: '🔄', label: 'Đảo Phím' },
  freeze: { seconds: 2, cap: 2, icon: '🧊', label: 'Đóng Băng' },
  slow: { seconds: 10, cap: 30, icon: '🐌', label: 'Chậm Chạp' },
  meteor: { seconds: 3, cap: 3, icon: '☄️', label: 'Mưa Thiên Thạch' },
  bighead: { seconds: 20, cap: 60, icon: '🎈', label: 'Đầu To' }
};
export const METEORS_PER_GIFT = 6;
export const MAX_PENDING_METEORS = 18;

// Bậc quái theo ngưỡng xu của cấu hình (6 mốc bắt đầu của slime→dragon); mặc định = ENEMY_TIERS
function buildTiers(thresholds) {
  if (!Array.isArray(thresholds) || thresholds.length !== ENEMY_TIERS.length - 1) return ENEMY_TIERS;
  const starts = [1, ...thresholds];
  return ENEMY_TIERS.map((t, i) => ({
    ...t,
    minCoins: starts[i],
    maxCoins: i + 1 < starts.length ? starts[i + 1] - 1 : Infinity
  }));
}

function tierFor(coins, tiers = ENEMY_TIERS) {
  for (const t of tiers) {
    if (coins >= t.minCoins && coins <= t.maxCoins) return t;
  }
  return tiers[0];
}

function spawnActionsForGift(ev, tier) {
  const actions = [];
  const mk = (type, elite, cost) => ({ kind: 'spawn', type, elite, owner: ev.user, cost });

  // Chỉ slime / skeleton mới gộp combo thành elite; các loại khác mỗi quà 1 con
  if (ELITE_COST[tier.type] === undefined || tier.elite) {
    for (let i = 0; i < ev.count; i++) actions.push(mk(tier.type, tier.elite, tier.cost));
  } else {
    const elites = Math.floor(ev.count / COMBO_MERGE);
    const rest = ev.count % COMBO_MERGE;
    for (let i = 0; i < elites; i++) actions.push(mk(tier.type, true, ELITE_COST[tier.type]));
    for (let i = 0; i < rest; i++) actions.push(mk(tier.type, false, tier.cost));
  }
  return actions.slice(0, MAX_SPAWN_ACTIONS);
}

function describeSpawns(actions) {
  const groups = new Map();
  for (const a of actions) {
    const key = a.type + '|' + (a.elite ? 1 : 0);
    groups.set(key, (groups.get(key) || 0) + 1);
  }
  const parts = [];
  for (const [key, n] of groups) {
    const [type, elite] = key.split('|');
    const name = TYPE_LABEL[type] || type;
    parts.push(`${n} ${name}${elite === '1' ? ' tinh anh' : ''}`);
  }
  return parts.join(' + ');
}

// Luật quà theo tên (không phân biệt hoa thường, trim); trùng tên -> luật đầu tiên
function findRule(cfg, giftName) {
  const key = String(giftName || '').trim().toLowerCase();
  if (!key) return null;
  for (const r of cfg.giftRules) {
    if (r.giftName.trim().toLowerCase() === key) return r;
  }
  return null;
}

// Hiệu ứng chỉ số tạm thời (sát thương / tốc độ chạy / tốc độ đánh): % mặc định, giây mặc định, trần %
export const STAT_MODS = {
  buff_damage: { stat: 'damage', dir: 'up', pct: 30, seconds: 20, maxPct: 200, icon: '💪', label: 'Tăng lực tác động' },
  debuff_damage: { stat: 'damage', dir: 'down', pct: 30, seconds: 15, maxPct: 80, icon: '🥀', label: 'Giảm lực tác động' },
  buff_speed: { stat: 'speed', dir: 'up', pct: 30, seconds: 20, maxPct: 150, icon: '💨', label: 'Tăng tốc độ chạy' },
  debuff_speed: { stat: 'speed', dir: 'down', pct: 30, seconds: 15, maxPct: 80, icon: '🦥', label: 'Giảm tốc độ chạy' },
  buff_atkspeed: { stat: 'atkspeed', dir: 'up', pct: 30, seconds: 20, maxPct: 200, icon: '⚡', label: 'Tăng tốc độ vung' },
  debuff_atkspeed: { stat: 'atkspeed', dir: 'down', pct: 30, seconds: 15, maxPct: 80, icon: '🪫', label: 'Giảm tốc độ vung' }
};
export const STAT_MOD_MAX_SECONDS = 120; // trần cộng dồn thời gian mỗi hiệu ứng chỉ số
export const MAXHP_PER_GIFT = 10;
export const MAXHP_CAP = 1000;           // trần tổng thanh máu

// 1 luật (quà hoặc sự kiện) × count lần -> { icon, desc, actions }
function applyRule(cfg, rule, count, u, ev) {
  const eff = rule.effect;
  if (eff === 'heal') {
    const amount = (rule.amount || 15) * count;
    return { icon: '💚', desc: `nạp ${amount} năng lượng`, actions: [{ kind: 'heal', amount, owner: u }] };
  }
  if (eff === 'shield') {
    const charges = (rule.amount || 3) * count;
    return { icon: '🛡️', desc: `khiên ${charges} đòn`, actions: [{ kind: 'shield', charges, owner: u }] };
  }
  if (eff === 'maxhp_up') {
    const amount = (rule.amount || MAXHP_PER_GIFT) * count;
    return { icon: '❤️‍🔥', desc: `+${amount} năng lượng tối đa`, actions: [{ kind: 'maxhp', amount, owner: u }] };
  }
  if (Object.hasOwn(STAT_MODS, eff)) {
    const def = STAT_MODS[eff];
    const pct = Math.min(def.maxPct, rule.amount || def.pct);
    const seconds = Math.min(STAT_MOD_MAX_SECONDS, (rule.seconds || def.seconds) * count);
    const sign = def.dir === 'up' ? '+' : '-';
    return {
      icon: def.icon,
      desc: `${def.label} ${sign}${pct}% ${seconds} giây`,
      actions: [{ kind: 'buff', stat: def.stat, dir: def.dir, pct, seconds, owner: u }]
    };
  }
  if (eff.startsWith('weapon_') && Object.hasOwn(WEAPON_LABEL, eff.slice(7))) {
    // Vũ khí tạm thời: weapon_<id> với id ∈ sword/hammer/daggers/bow/darts
    const weapon = eff.slice(7);
    const seconds = (rule.seconds || 60) * count;
    return { icon: WEAPON_EMOJI[weapon], desc: `${WEAPON_LABEL[weapon]} ${seconds} giây`, actions: [{ kind: 'weapon', weapon, seconds, owner: u }] };
  }
  if (eff.startsWith('troll_') && Object.hasOwn(TROLL_DEFAULTS, eff.slice(6))) {
    const effect = eff.slice(6);
    const def = TROLL_DEFAULTS[effect];
    if (cfg.trolls[effect] === false) {
      // Troll bị tắt trong cấu hình: chỉ ghi feed, không tác động
      return { icon: def.icon, desc: `${def.label} (đã tắt)`, actions: [] };
    }
    if (effect === 'meteor') {
      const amount = Math.min(MAX_PENDING_METEORS, (rule.amount || METEORS_PER_GIFT) * count);
      return { icon: def.icon, desc: `${def.label} ×${amount}`, actions: [{ kind: 'troll', effect: 'meteor', seconds: def.seconds, amount, owner: u }] };
    }
    const seconds = Math.min(def.cap, (rule.seconds || def.seconds) * count);
    return { icon: def.icon, desc: `${def.label} ${seconds} giây`, actions: [{ kind: 'troll', effect, seconds, owner: u }] };
  }
  if (eff.startsWith('spawn_')) {
    const type = eff.slice(6);
    const tier = ENEMY_TIERS.find((t) => t.type === type) || ENEMY_TIERS[0];
    const spawns = spawnActionsForGift({ user: u, count }, tier);
    return { icon: '🎁', desc: describeSpawns(spawns), actions: spawns };
  }
  return null;
}

export const MAX_LIKE_TRIGGERS = 5; // 1 đợt tim kích hoạt tối đa 5 lần / luật

// Luật follow / share / thả tim. state.likeAcc (Map) giữ số tim cộng dồn theo từng luật thả tim
function resolveEventRules(cfg, event, state) {
  const u = event.user;
  const actions = [];
  const descs = [];
  if (!state.likeAcc) state.likeAcc = new Map();
  cfg.eventRules.forEach((rule, idx) => {
    if (rule.event !== event.type) return;
    let times = 1;
    if (event.type === 'like') {
      const every = rule.every || 100;
      const key = `${idx}|${rule.effect}|${every}`;
      const acc = (state.likeAcc.get(key) || 0) + Math.max(1, event.count || 1);
      times = Math.min(MAX_LIKE_TRIGGERS, Math.floor(acc / every));
      // Đợt tim quá lớn: phần vượt trần bị bỏ, không dồn sang lần sau
      state.likeAcc.set(key, times >= MAX_LIKE_TRIGGERS ? 0 : acc - times * every);
      if (times <= 0) return;
    }
    const res = applyRule(cfg, rule, times, u, event);
    if (!res) return;
    actions.push(...res.actions);
    descs.push(res.desc);
  });
  return { actions, desc: descs.join(', ') };
}

// config mặc định (hoặc đã sanitize) dùng thẳng; config khác (test / import tay) -> sanitize lại cho an toàn.
// state (tuỳ chọn, LiveSystem giữ lâu dài): bộ đếm tim cộng dồn cho luật thả tim
export function resolveEvent(event, config = DEFAULT_CONFIG, state = {}) {
  const actions = [];
  let feedText = '';
  if (!event) return { feedText, actions };
  const cfg = config === DEFAULT_CONFIG ? config : sanitizeConfig(config);
  const u = event.user;

  switch (event.type) {
    case 'gift': {
      const gname = event.giftName || 'Quà';
      const head = `@${u} tặng ${gname} ×${event.count}`;
      const rule = findRule(cfg, event.giftName);
      const res = rule ? applyRule(cfg, rule, event.count, u, event) : null;
      if (res) {
        actions.push(...res.actions);
        feedText = `${res.icon} ${head} → ${res.desc}`;
      } else {
        const spawns = spawnActionsForGift(event, tierFor(event.coins, buildTiers(cfg.tiers)));
        actions.push(...spawns);
        feedText = `🎁 ${head} → ${describeSpawns(spawns)}`;
      }
      break;
    }
    case 'follow':
    case 'share':
    case 'like': {
      const res = resolveEventRules(cfg, event, state || {});
      actions.push(...res.actions);
      const head = event.type === 'follow' ? `➕ @${u} đã follow`
        : event.type === 'share' ? `🔗 @${u} đã chia sẻ`
          : `❤️ @${u} thả tim ×${event.count}`;
      feedText = res.desc ? `${head} → ${res.desc}` : head;
      break;
    }
    case 'comment':
      feedText = `💬 @${u}: ${event.text}`;
      break;
    default:
      break;
  }
  return { feedText, actions };
}
