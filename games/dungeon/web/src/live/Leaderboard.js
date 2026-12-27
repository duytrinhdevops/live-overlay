/**
 * Leaderboard - Bảng xếp hạng khán giả (thuần: không THREE, không DOM).
 *  - support: điểm quà hỗ trợ (hồi máu / khiên / vũ khí)
 *  - troll:   điểm quà gây khó (thả quái / troll)
 *  - damage:  sát thương quái của khán giả gây cho streamer
 *  - kills:   số lần quái của khán giả hạ gục streamer
 * Mỗi bảng giữ tối đa MAX_USERS người; vượt thì bỏ người ít điểm nhất.
 */

export const MAX_USERS = 2000;
const SIDES = ['support', 'troll', 'damage', 'kills'];

export class Leaderboard {
  constructor({ maxUsers = MAX_USERS } = {}) {
    this.maxUsers = maxUsers;
    this.reset();
  }

  reset() {
    this.boards = { support: new Map(), troll: new Map(), damage: new Map(), kills: new Map() };
    this.killTypes = new Map(); // owner -> nhãn loại quái hạ streamer gần nhất
  }

  _add(side, user, value) {
    const name = typeof user === 'string' ? user.trim() : '';
    const v = Number(value);
    if (!name || !Number.isFinite(v) || v <= 0) return;
    const board = this.boards[side];
    board.set(name, (board.get(name) || 0) + v);
    if (board.size > this.maxUsers) {
      // Bỏ người ít điểm nhất (có thể chính là người vừa thêm)
      let minKey = null;
      let minVal = Infinity;
      for (const [k, val] of board) {
        if (val < minVal) { minVal = val; minKey = k; }
      }
      if (minKey !== null) board.delete(minKey);
    }
  }

  // side: 'support' (heal/shield/weapon) hoặc 'troll' (spawn/troll); coins = xu × số lượng của sự kiện
  record(user, side, coins) {
    if (side !== 'support' && side !== 'troll') return;
    this._add(side, user, coins);
  }

  recordDamage(owner, amount) {
    this._add('damage', owner, amount);
  }

  recordKill(owner, typeLabel) {
    this._add('kills', owner, 1);
    if (typeof owner === 'string' && owner.trim()) this.killTypes.set(owner.trim(), String(typeLabel || ''));
  }

  // n người điểm cao nhất: [{ user, score }] (bằng điểm -> người vào bảng trước đứng trên)
  top(side, n = 3) {
    const board = this.boards[side];
    if (!board) return [];
    const list = [];
    for (const [user, score] of board) list.push({ user, score });
    list.sort((a, b) => b.score - a.score);
    return list.slice(0, Math.max(0, n));
  }

  snapshot(n = 5) {
    const out = {};
    for (const s of SIDES) out[s] = this.top(s, n);
    return out;
  }
}
