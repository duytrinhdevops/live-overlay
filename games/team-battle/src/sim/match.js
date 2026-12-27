import { HONOR, LEADERBOARD_SIZE, ROUND_END_SECONDS } from '../core/config.js';
import { resetWorld } from './world.js';

const MAX_SAVED_ALL_TIME = 200;
const END_EPSILON = 1e-9; // Tránh cộng dồn dt lẻ làm vòng kéo dài thêm một khung.

function isTeam(team) {
  return team === 0 || team === 1;
}

function pickBalancedTeam(match) {
  const counts = teamCounts(match);
  return counts[1] < counts[0] ? 1 : 0; // Hoà thì ưu tiên phe 0 theo hợp đồng.
}

export function createMatch() {
  return {
    players: new Map(),
    round: 1,
    wins: [0, 0],
    state: 'playing',
    winner: null,
    endTimer: 0,
    allTime: new Map(),
    honor: { queue: [], kings: [null, null] },
    roundSummary: null,
  };
}

export function assignTeam(match, userId, nickname, preferred = null) {
  const wanted = isTeam(preferred) ? preferred : null;
  const existing = match.players.get(userId);
  const history = match.allTime.get(userId);

  let team;
  if (existing) {
    team = existing.team;
    if (!isTeam(team)) {
      // Bản ghi thiếu phe hợp lệ thì xếp lại như người mới.
      team = wanted !== null ? wanted : pickBalancedTeam(match);
    } else if (wanted !== null && wanted !== team && match.state === 'playing') {
      team = wanted;
    }
    existing.team = team;
    existing.nickname = nickname;
  } else {
    team = wanted !== null ? wanted : pickBalancedTeam(match);
    match.players.set(userId, { userId, nickname, team, score: 0, coins: 0 });
  }

  if (history) {
    history.nickname = nickname;
  } else {
    match.allTime.set(userId, { userId, nickname, score: 0, coins: 0 });
  }

  return team;
}

export function getTeam(match, userId) {
  const player = match.players.get(userId);
  return player && isTeam(player.team) ? player.team : null;
}

export function addScore(match, userId, points) {
  if (typeof points !== 'number' || !Number.isFinite(points)) return;

  let player = match.players.get(userId);
  let history = match.allTime.get(userId);

  if (!player) {
    player = {
      userId,
      nickname: history ? history.nickname : String(userId),
      team: null,
      score: 0,
      coins: 0,
    };
    match.players.set(userId, player);
  }
  player.score += points;

  if (!history) {
    history = { userId, nickname: player.nickname, score: 0, coins: 0 };
    match.allTime.set(userId, history);
  }
  history.score += points;
}

export function addCoins(match, userId, coins) {
  if (typeof coins !== 'number' || !Number.isFinite(coins) || coins <= 0) return;

  let player = match.players.get(userId);
  let history = match.allTime.get(userId);

  if (!player) {
    player = {
      userId,
      nickname: history ? history.nickname : String(userId),
      team: null,
      score: 0,
      coins: 0,
    };
    match.players.set(userId, player);
  }
  player.coins += coins;

  if (!history) {
    history = { userId, nickname: player.nickname, score: 0, coins: 0 };
    match.allTime.set(userId, history);
  }
  history.coins += coins;
}

export function topPlayers(match, n = LEADERBOARD_SIZE, allTime = false) {
  const limit = n > 0 ? Math.floor(n) : 0;
  const list = [];

  if (allTime) {
    for (const entry of match.allTime.values()) {
      const player = match.players.get(entry.userId);
      list.push({
        userId: entry.userId,
        nickname: entry.nickname,
        team: player && isTeam(player.team) ? player.team : null,
        score: entry.score,
      });
    }
  } else {
    for (const player of match.players.values()) {
      list.push({
        userId: player.userId,
        nickname: player.nickname,
        team: player.team,
        score: player.score,
      });
    }
  }

  // Sắp xếp ổn định: cùng điểm thì giữ thứ tự xuất hiện.
  list.sort((a, b) => b.score - a.score);
  return list.slice(0, limit);
}

export function topDonors(match, team, n = 3) {
  const limit = n > 0 ? Math.floor(n) : 0;
  if (!isTeam(team) || limit === 0) return [];

  const list = [];
  for (const player of match.players.values()) {
    if (player.team !== team || !(player.coins > 0)) continue;
    list.push({
      userId: player.userId,
      nickname: player.nickname,
      team: player.team,
      coins: player.coins,
    });
  }

  // Sắp xếp ổn định: cùng xu thì giữ thứ tự thêm vào Map.
  list.sort((a, b) => b.coins - a.coins);
  return list.slice(0, limit);
}

export function allTimeDonors(match, n = 5) {
  const limit = n > 0 ? Math.floor(n) : 0;
  if (limit === 0) return [];

  const list = [];
  for (const entry of match.allTime.values()) {
    if (!(entry.coins > 0)) continue;
    list.push({
      userId: entry.userId,
      nickname: entry.nickname,
      coins: entry.coins,
    });
  }

  // Sắp xếp ổn định theo thứ tự Map khi cùng số xu.
  list.sort((a, b) => b.coins - a.coins);
  return list.slice(0, limit);
}

export function teamCoins(match) {
  const totals = [0, 0];
  for (const player of match.players.values()) {
    if (isTeam(player.team)) totals[player.team] += player.coins;
  }
  return totals;
}

export function pushHonor(match, event) {
  if (match.honor.queue.length >= HONOR.QUEUE_MAX) {
    match.honor.queue.shift();
  }
  match.honor.queue.push(event);
}

export function shiftHonor(match) {
  if (match.honor.queue.length === 0) return null;
  return match.honor.queue.shift();
}

export function teamCounts(match) {
  let red = 0;
  let blue = 0;
  for (const player of match.players.values()) {
    if (player.team === 0) red += 1;
    else if (player.team === 1) blue += 1;
  }
  return [red, blue];
}

export function tickMatch(match, world, dt) {
  if (match.state === 'playing') {
    for (let team = 0; team < 2; team += 1) {
      if (world.bases[team].hp <= 0) {
        const winner = 1 - team;
        match.winner = winner;
        match.wins[winner] += 1;
        match.roundSummary = {
          winner,
          mvp: topDonors(match, winner, 1)[0] || null,
          topDonor: (() => {
            let best = null;
            for (const player of match.players.values()) {
              if (!isTeam(player.team) || !(player.coins > 0)) continue;
              if (!best || player.coins > best.coins) best = player;
            }
            return best
              ? { nickname: best.nickname, team: best.team, coins: best.coins }
              : null;
          })(),
        };
        match.state = 'ended';
        match.endTimer = ROUND_END_SECONDS;
        return 'ended';
      }
    }
    return 'continue';
  }

  if (match.state !== 'ended') return 'continue';

  const stepSeconds = typeof dt === 'number' && Number.isFinite(dt) && dt > 0 ? dt : 0;
  match.endTimer -= stepSeconds;
  if (match.endTimer > END_EPSILON) return 'continue';

  resetWorld(world);
  // resetWorld đã làm việc này; giữ tường minh theo hợp đồng của match.
  world.rageUntil[0] = 0;
  world.rageUntil[1] = 0;

  for (const player of match.players.values()) {
    player.score = 0;
    player.coins = 0;
  }

  match.honor.queue.length = 0;
  match.honor.kings = [null, null];
  match.roundSummary = null;
  match.round += 1;
  match.winner = null;
  match.endTimer = 0;
  match.state = 'playing';
  return 'reset';
}

export function serialize(match) {
  const allTime = Array.from(match.allTime.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SAVED_ALL_TIME)
    .map((entry) => ({
      userId: entry.userId,
      nickname: entry.nickname,
      score: entry.score,
      coins: typeof entry.coins === 'number' && Number.isFinite(entry.coins) && entry.coins >= 0
        ? entry.coins
        : 0,
    }));

  return {
    wins: [match.wins[0], match.wins[1]],
    allTime,
  };
}

export function restore(match, data) {
  if (!data || typeof data !== 'object') return;

  if (Array.isArray(data.wins)) {
    for (let i = 0; i < 2; i += 1) {
      const value = data.wins[i];
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        match.wins[i] = Math.floor(value);
      }
    }
  }

  if (!Array.isArray(data.allTime)) return;

  const restored = new Map();
  for (const item of data.allTime) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;

    const rawId = item.userId;
    if (typeof rawId === 'string') {
      if (!rawId) continue;
    } else if (typeof rawId === 'number') {
      if (!Number.isFinite(rawId)) continue;
    } else {
      continue;
    }

    const score = item.score;
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0) continue;

    const nickname = typeof item.nickname === 'string' ? item.nickname : '';
    const coins = typeof item.coins === 'number' && Number.isFinite(item.coins) && item.coins >= 0
      ? item.coins
      : 0;
    const existing = restored.get(rawId);
    // Dữ liệu trùng userId (dữ liệu hỏng) thì giữ bản điểm cao hơn.
    if (!existing || score > existing.score) {
      restored.set(rawId, { userId: rawId, nickname, score, coins });
    }
  }

  // Cập nhật tại chỗ để không làm hỏng tham chiếu Map của module khác.
  match.allTime.clear();
  for (const [userId, entry] of restored) {
    match.allTime.set(userId, entry);
  }
}
