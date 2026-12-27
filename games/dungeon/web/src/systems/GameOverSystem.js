import { getStorage } from '../core/storage.js';

const BEST_FLOOR_KEY = 'dc3d.bestFloor';

// Phát hiện người chơi chết, dựng dữ liệu màn Game Over, kỷ lục tầng
export function createGameOverSystem(game) {
  const sys = {
    name: 'gameOver',

    // Dữ liệu màn Game Over: kẻ hạ gục, tầng, thời gian, số quái, kỷ lục, Top 5 hỗ trợ / troll
    buildGameOverInfo() {
      const src = game.player.lastDamageSource;
      let killer = 'Không rõ';
      if (!src) {
        killer = 'Bẫy chông'; // bẫy là nguồn duy nhất không truyền source
      } else {
        const label = src.label || 'Nhân vật';
        killer = src.owner ? `@${src.owner} (${label})` : `${label} (hầm ngục)`;
        if (src.owner) game.leaderboard.recordKill(src.owner, label);
      }

      // Kỷ lục tầng cao nhất
      let best = 0;
      const st = getStorage();
      try {
        best = Math.floor(Number(st && st.getItem(BEST_FLOOR_KEY))) || 0;
      } catch (err) { /* không đọc được -> coi như chưa có kỷ lục */ }
      const isRecord = game.floor > best;
      if (isRecord) {
        best = game.floor;
        try {
          if (st) st.setItem(BEST_FLOOR_KEY, String(best));
        } catch (err) { /* bỏ qua */ }
      }

      return {
        coins: game.player.coins,
        killer,
        floor: game.floor,
        seconds: game.surviveTime,
        kills: game.kills,
        bestFloor: best,
        isRecord,
        topSupport: game.leaderboard.top('support', 5),
        topTroll: game.leaderboard.top('troll', 5)
      };
    },

    // Gọi khi ván chưa kết thúc (sau checkExitPortal)
    update() {
      if (game.player.isDead) {
        game.isGameEnded = true;
        if (game.audio.stopBossMusic) game.audio.stopBossMusic();
        game.bossMusicOn = false;
        const info = sys.buildGameOverInfo();
        setTimeout(() => {
          game.hud.showGameOver(info);
        }, 800);
      }
    }
  };
  return sys;
}
