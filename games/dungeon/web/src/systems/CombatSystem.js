import * as THREE from 'three';
import { BIG_TYPES, TYPE_LABEL } from '../live/giftRules.js';

// Xu thưởng khi hạ quái khán giả / trùm tầng
const KILL_REWARD = { slime: 10, skeleton: 20, archer: 30, knight: 60, mage: 100, golem: 300, dragon: 1000 };

// Chiến đấu của người chơi: chém thường, Lốc Kiếm Thần, thưởng khi quái chết, nhạc boss
export function createCombatSystem(game) {
  const sys = {
    name: 'combat',

    // Xử lý sát thương khi người chơi chém trúng quái (Mỗi quái chỉ nhận sát thương 1 lần duy nhất trong nhát chém)
    handlePlayerCombat() {
      if (!game.player.isAttacking || game.player.attackProgress > 0.6) return;

      // Dùng vũ khí của ĐÒN ĐANG DIỄN RA (attackWeapon), không phải vũ khí vừa đổi sang:
      // bắn cung rồi đổi nhanh sang kiếm giữa đòn không được thêm một nhát chém miễn phí
      const pl = game.player;
      const atkId = pl.attackWeapon && pl.weaponTypes && pl.weaponTypes[pl.attackWeapon] ? pl.attackWeapon : pl.currentWeapon;
      const w = (pl.weaponTypes && pl.weaponTypes[atkId]) || pl.getCurrentWeaponInfo();
      if (w.ranged) return; // vũ khí bắn xa: sát thương do PlayerProjectileSystem lo, không chém cận chiến
      const pPos = game.player.mesh.position;
      const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), game.player.mesh.rotation.y);

      for (const enemy of game.enemies) {
        if (enemy.isDead) continue;
        // Ngăn âm thanh va chạm và sát thương bị lặp liên tục nhiều frame trong một nhát chém
        if (game.player.hitEnemies && game.player.hitEnemies.has(enemy)) continue;

        const ePos = enemy.mesh.position;
        const dx = ePos.x - pPos.x;
        const dz = ePos.z - pPos.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (dist < w.range) {
          // Kiểm tra góc chém hình nón phía trước người chơi
          const toEnemy = new THREE.Vector3(dx, 0, dz).normalize();
          const dot = forward.dot(toEnemy);

          if (dot > 0.3) {
            if (game.player.hitEnemies) game.player.hitEnemies.add(enemy);
            // Búa Sét bỏ qua khiên của Hiệp sĩ Đen
            enemy.takeDamage(game.player.scaledDamage(w.damage), pPos, { ignoreShield: atkId === 'hammer' });
            if (enemy.isDead) sys.onEnemyKilled(enemy);
          }
        }
      }
    },

    // Lốc Kiếm Thần: mỗi tick (0.3s) gây 80 sát thương cho quái trong bán kính 3.8m (quái lớn 50%) và đẩy lùi
    doSpinTick() {
      const pPos = game.player.mesh.position;
      if (game.particles && game.particles.spawnHammerShockwave) game.particles.spawnHammerShockwave(pPos);
      game.systems.worldFx.addShake(0.12, 0.08);
      for (const e of game.enemies) {
        if (e.isDead) continue;
        const dx = e.mesh.position.x - pPos.x;
        const dz = e.mesh.position.z - pPos.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist - (e.radius || 0) >= 3.8) continue;
        const big = BIG_TYPES.includes(e.type);
        e.takeDamage(game.player.scaledDamage(big ? 40 : 80), pPos, { knockbackMult: 0 });
        if (e.isDead) {
          sys.onEnemyKilled(e);
          continue;
        }
        // Đẩy lùi theo 2 bước nhỏ để không xuyên tường (rồng đứng vững)
        if (e.type !== 'dragon' && dist > 1e-3) {
          const step = big ? 0.15 : 0.6;
          for (let i = 0; i < 2; i++) {
            const res = game.map.resolveMovement(
              e.mesh.position.x, e.mesh.position.z,
              e.mesh.position.x + (dx / dist) * step, e.mesh.position.z + (dz / dist) * step,
              e.radius || 0.45
            );
            e.mesh.position.x = res.x;
            e.mesh.position.z = res.z;
          }
        }
      }
    },

    // Thưởng xu & thống kê khi quái chết (gọi từ chém thường lẫn Lốc Kiếm; chỉ tính 1 lần)
    onEnemyKilled(enemy) {
      if (enemy.rewarded) return;
      enemy.rewarded = true;
      game.kills++;
      const typeName = TYPE_LABEL[enemy.type] || enemy.type;
      if (enemy.summonedBy) {
        // Slime do pháp sư triệu hồi: không thưởng xu (chống farm)
      } else if (enemy.owner || enemy.isFloorBoss) {
        let reward = KILL_REWARD[enemy.type] || 10;
        if (enemy.elite) reward += 30;
        game.player.coins += reward;
        const who = enemy.owner ? ` của @${enemy.owner}` : ' (Trùm Tầng)';
        game.hud.pushFeed(`⚔️ Đã hạ ${typeName}${who} (+${reward} xu)`);
        if (BIG_TYPES.includes(enemy.type)) {
          game.hud.showMessage(`Đã hạ ${typeName}${who}! +${reward} Xu Vàng`, 2500);
        }
      } else {
        game.player.coins += 25;
        game.hud.showMessage(`+25 Xu Vàng tiêu diệt ${typeName}!`);
      }
      if (enemy.type === 'dragon') {
        // Mưa xu lớn quanh streamer
        if (game.particles && game.particles.spawnChestCoins) {
          for (let i = 0; i < 4; i++) game.particles.spawnChestCoins(game.player.mesh.position, 30);
        }
        sys.syncBossMusic();
      }
      if (enemy.isFloorBoss) {
        game.systems.floor.setPortalLocked(false);
        game.hud.showBigNotice('✅ Trùm Tầng đã gục — cổng thoát đã mở!', 2500);
      }
    },

    // Nhạc boss chỉ chạy khi còn rồng sống
    syncBossMusic() {
      const anyDragon = game.enemies.some((e) => e.type === 'dragon' && !e.isDead);
      if (anyDragon && !game.bossMusicOn) {
        game.bossMusicOn = true;
        if (game.audio.startBossMusic) game.audio.startBossMusic();
      } else if (!anyDragon && game.bossMusicOn) {
        game.bossMusicOn = false;
        if (game.audio.stopBossMusic) game.audio.stopBossMusic();
      }
    },

    update() {
      sys.handlePlayerCombat();
      if (game.player.consumeSpinTick()) sys.doSpinTick();
    }
  };
  return sys;
}
