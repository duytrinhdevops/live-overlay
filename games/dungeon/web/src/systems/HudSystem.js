import { TYPE_LABEL } from '../live/giftRules.js';

const BIG_ICON = { golem: '🗿', dragon: '🐉' };

// Đẩy trạng thái game lên HUD mỗi frame
export function createHudSystem(game) {
  return {
    name: 'hud',
    lbTimer: 0,

    update(delta) {
      const hud = game.hud;
      const bigEnemy = game.bigEnemy;
      hud.update(game.player);
      hud.updateLive({
        queue: game.spawnQueue.length,
        activeCost: game.activeCost,
        budget: game.spawnQueue.budget,
        shield: game.player.shieldCharges,
        tempWeapon: game.player.tempWeapon,
        paused: game.livePaused
      });
      hud.updateTrolls({
        darkness: game.trollWorld.darkness,
        invert: game.player.trollState.invert,
        freeze: game.player.trollState.freeze,
        slow: game.player.trollState.slow,
        bighead: game.player.trollState.bighead
      });
      if (hud.updateStatMods) hud.updateStatMods(game.player.statMods);
      hud.updateRage(game.player.rage, game.player.rageMax, game.player.spinTimer > 0);
      hud.setRunInfo(game.floor, game.surviveTime, game.kills);
      // Bảng xếp hạng nhỏ cập nhật tối đa 2 lần / giây
      this.lbTimer += delta;
      if (this.lbTimer >= 0.5) {
        this.lbTimer = 0;
        hud.updateLeaderboard(game.leaderboard.top('support', 3), game.leaderboard.top('troll', 3));
      }
      hud.setBossBar(bigEnemy ? {
        name: `${BIG_ICON[bigEnemy.type] || ''} ${TYPE_LABEL[bigEnemy.type] || bigEnemy.type}`,
        owner: bigEnemy.owner ? '@' + bigEnemy.owner : 'Nhân vật lớn của tầng',
        ratio: Math.max(0, bigEnemy.hp) / bigEnemy.maxHp
      } : null);
    }
  };
}
