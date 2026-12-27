import { HONOR } from '../core/config.js';
import { shiftHonor } from '../sim/match.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function donorTier(coins) {
  if (typeof coins !== 'number' || !Number.isFinite(coins) || coins <= 0) return '';
  const tier = HONOR.TIERS.find((item) => coins >= item.min);
  return tier ? tier.name : '';
}

function compactNumber(value, suffix) {
  const rounded = (value / suffix).toFixed(1).replace(/\.0$/, '');
  return rounded + (suffix === 1_000_000 ? 'M' : 'K');
}

export function formatCoins(coins) {
  if (typeof coins !== 'number' || !Number.isFinite(coins) || coins <= 0) return '0';
  if (coins >= 1_000_000) return compactNumber(coins, 1_000_000);
  if (coins >= 1_000) return compactNumber(coins, 1_000);
  return String(Math.floor(coins));
}

export function raceSplit(redCoins, blueCoins) {
  const red = typeof redCoins === 'number' && Number.isFinite(redCoins) && redCoins > 0 ? redCoins : 0;
  const blue = typeof blueCoins === 'number' && Number.isFinite(blueCoins) && blueCoins > 0 ? blueCoins : 0;
  const total = red + blue;
  if (total === 0) return { redPct: 50, bluePct: 50, leader: null };
  const redPct = Math.round(clamp((red / total) * 100, 8, 92) * 10) / 10;
  const bluePct = Math.round((100 - redPct) * 10) / 10;
  const leader = red > blue ? 0 : blue > red ? 1 : null;
  return { redPct, bluePct, leader };
}

export function formatDonorRows(donors, max = HONOR.DONOR_ROWS) {
  if (!Array.isArray(donors)) return [];
  const limit = Math.max(0, Math.floor(Number(max) || 0));
  return donors.slice(0, limit).map((donor, index) => {
    const rank = index + 1;
    const nickname = String(donor && donor.nickname != null ? donor.nickname : '');
    return {
      rank,
      nickname: nickname.length > 12 ? nickname.slice(0, 12) + '…' : nickname,
      coinsText: formatCoins(donor && donor.coins),
      tier: donorTier(donor && donor.coins),
      isKing: rank === 1,
    };
  });
}

export function createHonorPresenter(options = {}) {
  const now = typeof options.now === 'function'
    ? options.now
    : () => (typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now() / 1000
      : Date.now() / 1000);

  let current = null;

  function takeNext(match) {
    const queue = match && match.honor && match.honor.queue;
    if (Array.isArray(queue)) {
      const kingIndex = queue.findIndex((item) => item && item.type === 'king');
      if (kingIndex >= 0) return queue.splice(kingIndex, 1)[0];
    }
    return shiftHonor(match);
  }

  function pull(match) {
    const time = now();
    if (current && time < current.until) {
      current.isNew = false;
      return current;
    }

    current = null;
    const next = takeNext(match);
    if (!next) return null;

    const duration = next.type === 'king' ? HONOR.KING_SECONDS : HONOR.THANKS_SECONDS;
    current = {
      type: next.type,
      nickname: next.nickname,
      team: next.team,
      coins: next.coins,
      until: time + duration,
      isNew: true,
    };
    if (next.giftName !== undefined) current.giftName = next.giftName;
    return current;
  }

  function reset() {
    current = null;
  }

  return { pull, reset };
}
