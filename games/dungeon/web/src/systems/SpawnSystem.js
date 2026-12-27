import { Enemy } from '../entities/Enemy.js';
import { BIG_TYPES } from '../live/giftRules.js';

const MAX_SUMMON_PER_MAGE = 4;

// Sinh quái: quái map, quái khán giả từ hàng đợi (ngân sách), pháp sư triệu hồi, trùm tầng
export function createSpawnSystem(game) {
  const sys = {
    name: 'spawn',

    noteEnemySpawn(type) {
      if (game.recordPerfEvent) {
        game.recordPerfEvent('spawn', type);
        if (game.seenEnemyTypes && !game.seenEnemyTypes.has(type)) {
          game.seenEnemyTypes.add(type);
          game.recordPerfEvent('first_enemy', type);
        }
      }
    },

    spawnEnemies() {
      // Xóa quái cũ nếu có
      for (const ent of game.ecs.enemies.entities) {
        const e = ent.enemy;
        if (e.disposeTags) e.disposeTags();
        if (e.mesh) game.scene.remove(e.mesh);
        if (e.dispose) e.dispose();
      }
      game.ecs.removeAll(game.ecs.enemies);

      // Quái map mạnh dần theo tầng (tầng 1: hệ số 1 = như cũ)
      const hpMult = game.floorHpMult();
      const damageMult = game.floorDamageMult();
      for (const sp of game.map.enemySpawns) {
        const enemy = new Enemy(game.scene, sp.type, sp.x, sp.z, game.audio, game.particles, { hpMult, damageMult, models: game.models });
        game.ecs.addEnemy(enemy);
        if (game.applyEnemyShadow) game.applyEnemyShadow(enemy);
        sys.noteEnemySpawn(sp.type);
      }
    },

    // Pháp sư triệu hồi slime: chỉ khi còn ngân sách (activeCost + 1 ≤ budget), tối đa 4 slime / pháp sư
    trySummon(mage, n) {
      if (mage.isDead || game.isGameEnded || game.transition) return;
      const alive = game.enemies.filter((e) => !e.isDead && e.summonedBy === mage).length;
      const can = Math.min(n, MAX_SUMMON_PER_MAGE - alive);
      for (let i = 0; i < can; i++) {
        if (game.activeCost + 1 > game.spawnQueue.budget) break;
        let pos = null;
        for (let t = 0; t < 8 && !pos; t++) {
          const ang = Math.random() * Math.PI * 2;
          const r = 1.2 + Math.random() * 0.8;
          const x = mage.mesh.position.x + Math.cos(ang) * r;
          const z = mage.mesh.position.z + Math.sin(ang) * r;
          if (!game.map.isWallAt(x, z, 0.5)) pos = { x, z };
        }
        if (!pos) break;
        const slime = new Enemy(game.scene, 'slime', pos.x, pos.z, game.audio, game.particles, {
          owner: mage.owner, aggroAll: true, cost: 1, hpMult: game.audienceHpMult()
        });
        slime.summonedBy = mage;
        game.ecs.addEnemy(slime);
        if (game.applyEnemyShadow) game.applyEnemyShadow(slime);
        sys.noteEnemySpawn('slime');
        game.activeCost += 1;
        if (game.particles && game.particles.spawnHitSparks) game.particles.spawnHitSparks(slime.mesh.position, 0xaa44ff, 14);
      }
    },

    // Tìm ô sàn ngẫu nhiên cách streamer 5–14m (tâm ô = c * tileSize, r * tileSize)
    findSpawnPoint() {
      const ts = game.map.tileSize;
      const pPos = game.player.mesh.position;
      const pick = () => {
        const r = Math.floor(Math.random() * game.map.rows);
        const c = Math.floor(Math.random() * game.map.cols);
        if (game.map.grid[r][c] === 1) return null;
        const x = c * ts;
        const z = r * ts;
        return { x, z, d: Math.hypot(x - pPos.x, z - pPos.z) };
      };
      for (let i = 0; i < 30; i++) {
        const pt = pick();
        if (pt && pt.d >= 5 && pt.d <= 14) return pt;
      }
      for (let i = 0; i < 60; i++) {
        const pt = pick();
        if (pt && pt.d >= 3) return pt;
      }
      return null;
    },

    spawnLiveEnemy(a) {
      const pt = sys.findSpawnPoint();
      if (!pt) {
        // Không tìm được chỗ: trả lại đầu hàng đợi để thử lại sau
        game.spawnQueue.items.unshift(a);
        return;
      }
      const enemy = new Enemy(game.scene, a.type, pt.x, pt.z, game.audio, game.particles, {
        owner: a.owner, elite: a.elite, aggroAll: true, cost: a.cost, hpMult: game.audienceHpMult(), models: game.models
      });
      game.ecs.addEnemy(enemy);
      if (game.applyEnemyShadow) game.applyEnemyShadow(enemy);
      sys.noteEnemySpawn(a.type);
      if (game.particles && game.particles.spawnHitSparks) {
        game.particles.spawnHitSparks(enemy.mesh.position, 0xaa44ff, 20);
      }
      if (a.type === 'dragon') sys.onDragonAwake(enemy);
    },

    // Rồng thức tỉnh: rung camera, thông báo lớn, gầm, nhạc boss
    onDragonAwake(enemy) {
      if (game.recordPerfEvent) game.recordPerfEvent('dragon_awake', enemy.owner || 'boss');
      game.systems.worldFx.addShake(0.6, 0.45);
      const who = enemy.owner ? ` của @${enemy.owner}` : ' (Trùm Tầng)';
      game.hud.showBigNotice(`🐉 RỒNG HẦM NGỤC${who} đã thức tỉnh!`, 3500);
      if (game.audio.playRoar) game.audio.playRoar();
      game.systems.combat.syncBossMusic();
    },

    // Trùm tầng (tầng 5, 15… = golem; tầng 10, 20… = rồng) xuất hiện gần cổng, không có owner
    spawnFloorBoss() {
      const type = game.floor % 10 === 0 ? 'dragon' : 'golem';
      const portal = game.map.exitPortal;
      if (!portal) return;
      const radius = type === 'dragon' ? 1.4 : 0.9;
      let pos = { x: portal.x, z: portal.z };
      for (let i = 0; i < 40; i++) {
        const ang = Math.random() * Math.PI * 2;
        const r = 2.5 + Math.random() * 3;
        const x = portal.x + Math.cos(ang) * r;
        const z = portal.z + Math.sin(ang) * r;
        if (!game.map.isWallAt(x, z, radius + 0.2)) {
          pos = { x, z };
          break;
        }
      }
      const boss = new Enemy(game.scene, type, pos.x, pos.z, game.audio, game.particles, {
        aggroAll: true,
        cost: type === 'dragon' ? 25 : 12,
        hpMult: game.floorHpMult(),
        damageMult: game.floorDamageMult(),
        models: game.models
      });
      boss.isFloorBoss = true;
      game.floorBoss = boss;
      game.ecs.addEnemy(boss);
      if (game.applyEnemyShadow) game.applyEnemyShadow(boss);
      sys.noteEnemySpawn(type);
      game.systems.floor.setPortalLocked(true);
      if (type === 'dragon') {
        sys.onDragonAwake(boss);
      } else {
        game.systems.worldFx.addShake(0.4, 0.3);
        game.hud.showBigNotice('🗿 TRÙM TẦNG: GOLEM ĐÁ — hạ nó để mở cổng!', 3000);
      }
    },

    // Ngân sách quái live: tính activeCost / quái lớn rồi thả quái từ hàng đợi
    update(delta) {
      let activeCost = 0;
      let activeBigs = 0; // golem + rồng đang sống (tối đa 1)
      let bigEnemy = null;
      for (const ent of game.ecs.enemies.entities) {
        const e = ent.enemy;
        if (e.isDead) continue;
        activeCost += e.cost || 0;
        if (BIG_TYPES.includes(e.type)) {
          activeBigs++;
          if (!bigEnemy) bigEnemy = e;
        }
      }
      game.activeCost = activeCost;
      game.bigEnemy = bigEnemy; // HudSystem dùng cho thanh máu trùm
      const livePausedNow = game.livePaused || game.isGameEnded || !!game.transition;
      for (const a of game.spawnQueue.tick(delta, activeCost, livePausedNow, activeBigs)) {
        sys.spawnLiveEnemy(a);
      }
    }
  };
  return sys;
}
