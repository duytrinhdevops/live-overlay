// Bộ điều phối: chuyển sự kiện TikTok đã chuẩn hoá thành hành động trong mô phỏng.
import {
  FOLLOW_SPAWN,
  GIFT_CONTROL,
  GIFT_TIERS,
  HONOR,
  LIKE_MAX_SPAWN,
  TEAMS,
} from '../core/config.js';
import { parseTeamChoice } from '../core/events.js';
import { findRule, getCatalogEntry } from '../core/giftRules.js';
import { addCoins, addScore, assignTeam, getTeam, pushHonor, topDonors } from './match.js';
import { applySkill } from './skills.js';
import { spawnUnit } from './world.js';

const SOLDIER_KIND = 0; // KIND.SOLDIER trong config
// Tên hiển thị trong feed theo KIND (0 lính, 1 khổng lồ, 2 tướng).
const KIND_NAMES = ['Nhân vật nhỏ', 'Khổng lồ', 'Nhân vật vàng'];

function findGiftTier(coins) {
  for (const tier of GIFT_TIERS) {
    if (coins >= tier.min) return tier;
  }
  return null;
}

function skillFeedText(nickname, skill) {
  if (skill === 'meteor') return `${nickname} gọi mưa thiên thạch!`;
  if (skill === 'heal') return `${nickname} nạp năng lượng căn cứ!`;
  return `${nickname} kích hoạt cuồng nộ!`;
}

function skillPopupText(skill) {
  if (skill === 'meteor') return 'MƯA THIÊN THẠCH!';
  if (skill === 'heal') return 'NẠP NĂNG LƯỢNG!';
  return 'CUỒNG NỘ!';
}

export function createDirector({ world, match, settings } = {}) {
  if (!settings) settings = { rules: [], fallbackTiers: true };
  const healReadyAt = [-Infinity, -Infinity];

  function spawnMany(team, kind, count, ownerId) {
    let spawned = 0;
    for (let i = 0; i < count; i += 1) {
      // Đếm số lính thực sự vào sân để cộng điểm đúng khi đội đã đầy.
      if (spawnUnit(world, team, kind, ownerId) !== -1) spawned += 1;
    }
    return spawned;
  }

  function teamForEvent(userId, nickname) {
    let team = getTeam(match, userId);
    if (team === null) team = assignTeam(match, userId, nickname);
    return team;
  }

  function pushPopup(team, text, nick) {
    const teamDef = TEAMS[team];
    world.fx.push({
      type: 'popup',
      x: world.rng.range(-3, 3),
      z: teamDef.baseZ + teamDef.dir * 3.2,
      team,
      text,
      nick,
    });
  }

  function recordGift(userId, nickname, team, event, coins) {
    // Điểm quà luôn bằng số xu, kể cả khi đội đã đầy không sinh thêm lính.
    addScore(match, userId, coins);
    addCoins(match, userId, coins);
    if (coins >= HONOR.THANKS_MIN_COINS) {
      pushHonor(match, {
        type: 'thanks',
        nickname,
        team,
        giftName: String(event.giftName || 'quà'),
        coins,
      });
    }
    const top = topDonors(match, team, 1)[0];
    if (
      top &&
      top.userId === userId &&
      top.coins >= HONOR.KING_MIN_COINS &&
      match.honor.kings[team] !== userId
    ) {
      match.honor.kings[team] = userId;
      pushHonor(match, { type: 'king', nickname, team, coins: top.coins });
    }
  }

  function handleControlGift(event, rule, userId, nickname, coins) {
    const target = rule.team;
    const ruleKind = rule.kind;
    let gifterTeam = getTeam(match, userId);
    if (gifterTeam === null) {
      gifterTeam = assignTeam(match, userId, nickname, ruleKind === 'slow' ? 1 - target : target);
    }

    const entry = getCatalogEntry(String(event.giftId));
    const mult = entry && entry.coins > 0
      ? Math.min(3, Math.max(1, Math.round(coins / entry.coins)))
      : 1;

    let text;
    let kind;
    if (ruleKind === 'monster') {
      const n = Math.min(mult, GIFT_CONTROL.MONSTER_MAX_PER_EVENT);
      const spawned = spawnMany(target, GIFT_CONTROL.MONSTER_KIND, n, userId);
      pushPopup(
        target,
        spawned > 0 ? `NHÂN VẬT PHE ${TEAMS[target].name.toUpperCase()}!` : 'ĐÃ ĐẦY!',
        nickname,
      );
      text = `${nickname} thả nhân vật cho phe ${TEAMS[target].name}`;
      kind = 'gift';
    } else if (ruleKind === 'heal') {
      if (world.time >= healReadyAt[target]) {
        const n = Math.min(mult, GIFT_CONTROL.HEAL_MAX_PER_EVENT);
        for (let i = 0; i < n; i += 1) {
          applySkill(world, target, 'heal');
        }
        healReadyAt[target] = world.time + GIFT_CONTROL.HEAL_COOLDOWN;
        pushPopup(target, 'NẠP NĂNG LƯỢNG!', nickname);
        text = `${nickname} nạp năng lượng phe ${TEAMS[target].name}`;
      } else {
        text = `${nickname} nạp năng lượng phe ${TEAMS[target].name} (đang hồi chiêu)`;
      }
      kind = 'skill';
    } else {
      applySkill(world, target, 'slow');
      pushPopup(target, 'LÀM CHẬM!', nickname);
      text = `${nickname} làm chậm phe ${TEAMS[target].name}`;
      kind = 'skill';
    }

    recordGift(userId, nickname, gifterTeam, event, coins);
    return { text, team: target, kind };
  }

  function handle(event) {
    if (!event || match.state !== 'playing') return null;

    const type = event.type;
    const userId = event.userId == null ? '' : String(event.userId);
    const nickname = event.nickname || 'Ẩn danh';

    switch (type) {
      case 'chat':
      case 'join': {
        const preferred = parseTeamChoice(event.text);
        // preferred có thể là 0 nên phải so sánh với null.
        if (preferred === null) return null;
        const team = assignTeam(match, userId, nickname, preferred);
        return { text: `${nickname} vào phe ${TEAMS[team].name}`, team, kind: 'join' };
      }

      case 'like': {
        const team = teamForEvent(userId, nickname);
        const rawCount = event.likeCount == null ? 1 : Number(event.likeCount);
        const likeCount = Number.isFinite(rawCount) ? Math.max(1, rawCount) : 1;
        const wanted = Math.min(likeCount, LIKE_MAX_SPAWN);
        const spawned = spawnMany(team, SOLDIER_KIND, wanted, userId);
        // Điểm like tính theo số lính sinh thành công, không theo likeCount.
        addScore(match, userId, spawned);
        if (spawned > 0) pushPopup(team, `+${spawned}`, nickname);
        return { text: `${nickname} thả tim +${spawned} nhân vật nhỏ`, team, kind: 'like' };
      }

      case 'gift': {
        const rawCoins = event.coins == null ? 1 : Number(event.coins);
        const coins = Number.isFinite(rawCoins) ? rawCoins : 1;
        const rule = event.giftId ? findRule(settings, String(event.giftId)) : null;
        if (rule) return handleControlGift(event, rule, userId, nickname, coins);
        if (settings.fallbackTiers === false) {
          const team = teamForEvent(userId, nickname);
          recordGift(userId, nickname, team, event, coins);
          return {
            text: `${nickname} tặng ${event.giftName || 'quà'}`,
            team,
            kind: 'gift',
          };
        }
        const tier = findGiftTier(coins);
        if (!tier) return null;

        const team = teamForEvent(userId, nickname);
        const action = tier.action;
        let text;
        let kind;
        let popupText;

        if (action.type === 'spawn') {
          const spawned = spawnMany(team, action.kind, action.count, userId);
          const unitName = KIND_NAMES[action.kind] || 'Nhân vật nhỏ';
          const amount = spawned === 1 ? unitName : `${spawned} ${unitName}`;
          text = `${nickname} tặng ${event.giftName || 'quà'} → ${amount}`;
          kind = 'gift';
          if (action.kind === SOLDIER_KIND) popupText = `+${spawned}`;
          else popupText = action.kind === 2 ? 'NHÂN VẬT VÀNG!' : 'KHỔNG LỒ!';
        } else {
          applySkill(world, team, action.skill);
          text = skillFeedText(nickname, action.skill);
          kind = 'skill';
          popupText = skillPopupText(action.skill);
        }

        recordGift(userId, nickname, team, event, coins);
        pushPopup(team, popupText, nickname);
        return { text, team, kind };
      }

      case 'follow':
      case 'share': {
        const team = teamForEvent(userId, nickname);
        const spawned = spawnMany(team, SOLDIER_KIND, FOLLOW_SPAWN, userId);
        const verb = type === 'follow' ? 'theo dõi' : 'chia sẻ';
        pushPopup(team, `+${spawned}`, nickname);
        return { text: `${nickname} ${verb} +${spawned} nhân vật nhỏ`, team, kind: type };
      }

      default:
        return null;
    }
  }

  return { handle };
}
