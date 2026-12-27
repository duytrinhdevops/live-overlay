// Bộ điều phối: đổi sự kiện người xem thành hành động trong mô phỏng Thủ thành.
import { normalizeEvent, parseCommand } from '../../../_shared/events.js';
import { TD, TOWER_TYPES } from '../config.js';

const COMMAND_TYPES = {
  cung: 'cung',
  tru: 'cung',
  t1: 'cung',
  phao: 'phao',
  bom: 'phao',
  t2: 'phao',
  bang: 'bang',
  ice: 'bang',
  t3: 'bang',
};

export function createDirector({ world, storage } = {}) {
  const lastLikeAt = new Map();
  let best = 0;

  async function loadStoredBest() {
    try {
      const data = await storage.loadData();
      const stored = data && typeof data === 'object' ? Math.floor(Number(data.best)) : 0;
      if (Number.isFinite(stored) && stored > best) best = stored;
    } catch {
      // Lỗi đọc kỷ lục cũ không được làm hỏng game.
    }
  }

  if (storage && typeof storage.loadData === 'function') loadStoredBest();

  function saveBest() {
    if (!storage || typeof storage.saveData !== 'function') return;
    try {
      const result = storage.saveData({ best });
      if (result && typeof result.then === 'function') result.then(undefined, () => {});
    } catch {
      // Lỗi ghi kỷ lục không được làm hỏng game.
    }
  }

  function hasTower(ownerId) {
    for (let i = 0; i < world.towers.length; i += 1) {
      if (world.towers[i].ownerId === ownerId) return true;
    }
    return false;
  }

  function placeTower(ownerId, nickname, typeId, free = false) {
    const result = world.addTower(ownerId, nickname, typeId, { free });
    if (result.ok) {
      return { text: `${nickname} đặt ${TOWER_TYPES[typeId].name}`, kind: 'tower' };
    }
    if (result.reason === 'full') {
      return { text: `${nickname}: hết chỗ đặt trụ`, kind: 'info' };
    }
    if (result.reason === 'limit') {
      return { text: `${nickname}: bạn đã có ${TD.ownerTowerLimit} trụ`, kind: 'info' };
    }
    return null;
  }

  function handle(rawEvent) {
    const event = normalizeEvent(rawEvent);
    if (!event) return null;

    const { type, userId, nickname } = event;

    if (type === 'chat') {
      const command = parseCommand(event.text);
      if (!command) return null;
      const typeId = Object.prototype.hasOwnProperty.call(COMMAND_TYPES, command.cmd)
        ? COMMAND_TYPES[command.cmd]
        : null;
      if (!typeId) return null;
      return placeTower(userId, nickname, typeId);
    }

    if (type === 'like') {
      if (!hasTower(userId)) return null;
      const last = lastLikeAt.get(userId);
      if (last !== undefined && world.time - last < TD.likeCooldown) return null;
      world.haste(userId, TD.likeHasteSeconds, TD.likeHasteMult);
      lastLikeAt.set(userId, world.time);
      return null;
    }

    if (type === 'follow' || type === 'share' || type === 'join') {
      if (hasTower(userId)) return null;
      return placeTower(userId, nickname, 'cung', true);
    }

    if (type !== 'gift') return null;

    const giftName = event.giftName == null ? '' : String(event.giftName);
    const coins = event.coins;
    let tier = 'Nâng cấp';
    let kind = 'gift';

    if (coins >= 500) {
      tier = 'Nhân vật khổng lồ';
      kind = 'boss';
      world.spawnBoss(nickname, 400 + 6 * coins, { giant: true });
      world.nuke(60);
    } else if (coins >= 100) {
      tier = 'Nhân vật lớn';
      kind = 'boss';
      world.spawnBoss(nickname, 400 + 6 * coins);
    } else {
      if (coins >= 50) tier = 'Đóng băng';
      else if (coins >= 10) tier = 'Nạp năng lượng';

      if (!hasTower(userId)) world.addTower(userId, nickname, 'cung', { free: true });
      world.upgradeOwner(userId);
      if (coins >= 50) world.freezeAll(TD.freezeSeconds);
      else if (coins >= 10) world.healBase(0.15);
    }

    return { text: `${nickname} tặng ${giftName}: ${tier}!`, kind };
  }

  function tick() {
    // Nhịp game chạy bằng world.time; tick giữ chữ ký vòng lặp cho game gọi.
  }

  function consume(events) {
    if (!events || typeof events.length !== 'number') return;
    let changed = false;
    for (let i = 0; i < events.length; i += 1) {
      const event = events[i];
      if (!event || event.type !== 'over') continue;
      const wave = Math.floor(Number(event.wave));
      if (!Number.isFinite(wave) || wave <= best) continue;
      best = wave;
      changed = true;
    }
    if (changed) saveBest();
  }

  function getBest() {
    return best;
  }

  return { handle, tick, consume, best: getBest };
}
