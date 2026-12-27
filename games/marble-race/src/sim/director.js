// Bộ điều phối: đổi sự kiện người xem thành hành động trong mô phỏng Đua bi.
import { normalizeEvent } from '../../../_shared/events.js';
import { RACE } from '../config.js';

export function createDirector({ race, storage } = {}) {
  const pending = new Map();
  const lastLikeAt = new Map();
  const winsByUser = new Map();
  const preloadWins = new Map();
  let winsLoaded = !storage || typeof storage.loadData !== 'function';
  let winsDirty = true;
  let sortedWins = [];

  async function loadStoredWins() {
    try {
      const data = await storage.loadData();
      const stored = data && typeof data === 'object' ? data.wins : null;
      if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
        for (const userId of Object.keys(stored)) {
          const item = stored[userId];
          if (!item || typeof item !== 'object') continue;
          const value = Math.floor(Number(item.wins));
          if (!Number.isFinite(value) || value <= 0) continue;
          const key = String(userId);
          const extra = preloadWins.get(key) || 0;
          preloadWins.delete(key);
          const current = winsByUser.get(key);
          const total = value + extra;
          if (current && current.wins >= total) continue;
          const nickname = current && current.nickname
            ? current.nickname
            : item.nickname == null ? key : String(item.nickname);
          winsByUser.set(key, { userId: key, nickname, wins: total });
        }
      }
    } catch {
      // Lỗi đọc dữ liệu cũ không được làm hỏng game.
    } finally {
      winsLoaded = true;
      preloadWins.clear();
      winsDirty = true;
    }
  }

  if (!winsLoaded) loadStoredWins();

  function saveWins() {
    if (!storage || typeof storage.saveData !== 'function') return;
    const wins = {};
    for (const [userId, entry] of winsByUser) {
      wins[userId] = { nickname: entry.nickname, wins: entry.wins };
    }
    try {
      const result = storage.saveData({ wins });
      if (result && typeof result.then === 'function') {
        result.then(undefined, () => {});
      }
    } catch {
      // Lỗi ghi không được làm hỏng vòng đua.
    }
  }

  function handle(event) {
    const ev = normalizeEvent(event);
    if (!ev) return null;
    const { type, userId, nickname } = ev;

    if (type === 'chat' || type === 'join' || type === 'follow' || type === 'share') {
      const existing = race.indexOf(userId);
      if (existing !== -1) {
        pending.delete(userId);
        return null;
      }
      const index = race.addMarble(userId, nickname);
      if (index !== -1) {
        pending.delete(userId);
        return { text: `${nickname} vào đường lăn`, kind: 'join' };
      }
      if (race.state === 'racing') pending.set(userId, nickname);
      return null;
    }

    if (type === 'like') {
      const index = race.indexOf(userId);
      if (index === -1) return null;
      const last = lastLikeAt.get(userId);
      if (last !== undefined && race.time - last < RACE.likeCooldown) return null;
      race.boost(index, RACE.likeBoostSeconds, RACE.likeBoostMult);
      lastLikeAt.set(userId, race.time);
      return null;
    }

    if (type !== 'gift') return null;

    let index = race.indexOf(userId);
    if (index === -1) {
      index = race.addMarble(userId, nickname, { late: true });
      if (index !== -1) pending.delete(userId);
    } else if (pending.has(userId)) {
      pending.delete(userId);
    }

    const coins = ev.coins;
    const giftName = ev.giftName == null ? '' : String(ev.giftName);
    let tier;
    if (coins < 10) {
      tier = 'Tên lửa';
      if (index !== -1) race.boost(index, 3, 1.5);
    } else if (coins < 50) {
      tier = 'Bẫy dầu';
      const leaderIndex = race.leader();
      const leaderS = leaderIndex >= 0 ? race.s[leaderIndex] : 0;
      // Giữ bẫy trong lòng đường để bi có thể chạm phải.
      const half = Math.max(0, race.track.width / 2 - 2.2);
      const lat = (race.rng.next() * 2 - 1) * half;
      race.dropTrap(leaderS + 18, lat);
      if (index !== -1) race.boost(index, 4, 1.5);
    } else if (coins < 200) {
      tier = 'Lốc xoáy';
      const standings = race.standings(race.count);
      let slowed = 0;
      for (let i = 0; i < standings.length && slowed < 3; i++) {
        const target = standings[i].index;
        if (target === index) continue;
        race.slow(target, 3, 0.45);
        slowed += 1;
      }
      if (index !== -1) race.boost(index, 5, 1.7);
    } else if (coins < 700) {
      tier = 'Siêu bi';
      if (index !== -1) {
        race.makeBig(index, 8);
        race.boost(index, 8, 1.4);
      }
    } else {
      tier = 'Bão tố';
      race.stormAll(4);
      if (index !== -1) race.boost(index, 6, 1.8);
    }
    return { text: `${nickname} tặng ${giftName}: ${tier}!`, kind: 'gift' };
  }

  function tick() {
    if (race.state !== 'lobby' || pending.size === 0) return;
    for (const [userId, nickname] of pending) {
      if (race.count >= RACE.maxMarbles) break;
      const index = race.addMarble(userId, nickname);
      if (index !== -1) pending.delete(userId);
    }
  }

  function consume(events) {
    if (!events || typeof events.length !== 'number') return;
    let changed = false;
    for (let i = 0; i < events.length; i++) {
      const event = events[i];
      if (!event || event.type !== 'win') continue;
      const index = event.index;
      if (!Number.isInteger(index) || index < 0 || index >= race.count) continue;
      const userId = String(race.userIds[index]);
      const nickname = race.nicknames[index] == null ? userId : String(race.nicknames[index]);
      const current = winsByUser.get(userId);
      const wins = (current ? current.wins : 0) + 1;
      winsByUser.set(userId, { userId, nickname, wins });
      if (!winsLoaded) {
        preloadWins.set(userId, (preloadWins.get(userId) || 0) + 1);
      }
      changed = true;
    }
    if (changed) {
      winsDirty = true;
      saveWins();
    }
  }

  function getWins() {
    if (winsDirty) {
      const list = Array.from(winsByUser.values());
      list.sort((a, b) => b.wins - a.wins);
      sortedWins = [];
      const limit = Math.min(5, list.length);
      for (let i = 0; i < limit; i++) {
        const entry = list[i];
        sortedWins.push({ userId: entry.userId, nickname: entry.nickname, wins: entry.wins });
      }
      winsDirty = false;
    }
    return sortedWins;
  }

  return { handle, tick, consume, getWins };
}
