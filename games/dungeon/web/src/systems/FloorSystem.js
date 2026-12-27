import * as THREE from 'three';
import { DungeonMap } from '../entities/DungeonMap.js';
import { generate as generateDungeon } from '../world/DungeonGenerator.js';
import { hasLineOfSight } from '../world/FlowField.js';

// Tầng vô tận: dựng / dọn map, cổng thoát, chuyển tầng
export function createFloorSystem(game) {
  const sys = {
    name: 'floor',

    // Shadow camera của ánh trăng bao trùm map: custom=false -> thông số gốc của tầng 1
    fitShadowToMap(custom) {
      const m = game.moonLight;
      if (!m || !game.map) return;
      const ts = game.map.tileSize;
      const cx = custom ? ((game.map.cols - 1) / 2) * ts : 0;
      const cz = custom ? ((game.map.rows - 1) / 2) * ts : 0;
      const d = custom ? Math.max(game.map.cols, game.map.rows) * ts * 0.75 : 25;
      m.position.set(cx + 20, 32, cz + 20);
      if (m.target) {
        m.target.position.set(cx, 0, cz);
        if (!m.target.parent) game.scene.add(m.target);
      }
      m.shadow.camera.left = -d;
      m.shadow.camera.right = d;
      m.shadow.camera.top = d;
      m.shadow.camera.bottom = -d;
      m.shadow.camera.far = custom ? 140 : 70;
      m.shadow.camera.updateProjectionMatrix();
    },

    // Dựng map cho tầng `floor` (tầng 1 = map gốc, tầng ≥ 2 = sinh ngẫu nhiên). Gỡ & dispose map cũ nếu có
    buildMap(floor) {
      sys.disposeMapRoot();
      game.mapRoot = new THREE.Group();
      game.scene.add(game.mapRoot);
      const pf = game.perfFlags || null;
      const gs = game.graphics || null;
      let opts = gs
        ? {
          // Tắt hẳn bóng đuốc (castShadow=false) CHỈ khi lúc khởi động đã chọn tắt; chọn tắt giữa trận -> 'near' với N=0
          // (đổi số đèn đổ bóng ở tầng mới sẽ làm biên dịch lại toàn bộ shader)
          torchShadows: game.bootTorchOff ? '0' : (gs.torchMode === '0' ? 'near' : gs.torchMode),
          shadowNear: gs.shadowNear,
          shadowFar: gs.farShadowRefresh,
          mergeStatic: pf ? pf.merge !== '0' : true
        }
        : {
          torchShadows: pf ? pf.torchShadows : 'near',
          shadowNear: pf ? pf.shadowNear : 4,
          shadowFar: pf ? pf.shadowFar : 4,
          mergeStatic: pf ? pf.merge !== '0' : true
        };
      if (floor > 1) {
        const g = generateDungeon({ floor, seed: Date.now() });
        opts = { ...opts, grid: g.grid, playerSpawn: g.playerSpawn };
      }
      game.map = new DungeonMap(game.mapRoot, game.audio, game.particles, opts);
      sys.installCollision(game.map);
      sys.fitShadowToMap(floor > 1);
    },

    // Gắn va chạm + tìm đường cho map mới: dựng lại collider Rapier (nếu có) và ghi đè resolveMovement / isWallAt
    // trên chính instance map (Player / Enemy / Projectile giữ nguyên chữ ký); không có Rapier hoặc lỗi -> lưới cũ.
    // game.collision = { resolveMovement, isWallAt, raycastWall, engine: 'rapier' | 'grid' }
    installCollision(map) {
      const gridResolve = map.resolveMovement.bind(map);
      const gridWall = map.isWallAt.bind(map);
      let collision = {
        engine: 'grid',
        resolveMovement: gridResolve,
        isWallAt: gridWall,
        raycastWall: (x0, z0, x1, z1) => !hasLineOfSight(map.grid, map.tileSize, x0, z0, x1, z1)
      };
      if (game.physics) {
        try {
          game.physics.buildFromGrid(map.grid, map.tileSize);
          const ph = game.physics;
          collision = {
            engine: 'rapier',
            resolveMovement: (cx, cz, tx, tz, r) => ph.resolveMovement(cx, cz, tx, tz, r),
            isWallAt: (x, z, r) => ph.isWallAt(x, z, r),
            raycastWall: (x0, z0, x1, z1) => ph.raycastWall(x0, z0, x1, z1)
          };
          map.resolveMovement = collision.resolveMovement;
          map.isWallAt = collision.isWallAt;
        } catch (err) {
          console.warn('[Vật lý] lỗi dựng collider Rapier, dùng va chạm lưới cũ:', err);
          // WASM đã panic thì không dùng lại được: tắt hẳn Rapier để các tầng sau không lỗi lặp lại
          try { game.physics.dispose(); } catch (e) { /* WASM hỏng, bỏ qua */ }
          game.physics = null;
        }
      }
      game.collision = collision;
      if (game.nav) game.nav.setGrid(map.grid, map.tileSize);
    },

    // Chỉ traverse mapRoot (không đụng Player / quái / hạt)
    disposeMapRoot() {
      const root = game.mapRoot;
      if (!root) return;
      game.scene.remove(root);
      const disposeObj = (o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach((mat) => mat.dispose());
          else o.material.dispose();
        }
        if (o.isLight && o.dispose) o.dispose();
      };
      root.traverse(disposeObj);
      // Chìa khoá đã nhặt bị gỡ khỏi cây mapRoot trước đó
      if (game.map && game.map.keys) {
        for (const k of game.map.keys) if (k.collected) k.group.traverse(disposeObj);
      }
      game.mapRoot = null;
    },

    // Cổng đỏ khi còn Trùm Tầng, xanh khi mở
    setPortalLocked(locked) {
      const portal = game.map && game.map.exitPortal;
      if (portal && portal.portalPlane) portal.portalPlane.material.color.setHex(locked ? 0xff3344 : 0x00aaff);
    },

    // ---- Chuyển tầng: mờ dần "TẦNG N" 1.5s, khoá input, tạm dừng hàng đợi ----
    beginFloorTransition() {
      if (game.transition || game.isGameEnded) return;
      game.transition = { t: 0, swapped: false, next: game.floor + 1 };
      game.player.inputLocked = true;
      if (game.recordPerfEvent) game.recordPerfEvent('floor', String(game.transition.next));
      if (game.audio.playFloorClear) game.audio.playFloorClear();
      game.hud.setFloorOverlay(`TẦNG ${game.transition.next}`);
    },

    updateTransition(delta) {
      const tr = game.transition;
      tr.t += delta;
      if (!tr.swapped && tr.t >= 0.6) {
        tr.swapped = true;
        sys.swapFloor(tr.next);
      }
      if (tr.swapped && tr.t >= 1.0 && !tr.fading) {
        tr.fading = true;
        game.hud.setFloorOverlay(null);
      }
      if (tr.t >= 1.5) {
        game.transition = null;
        game.player.inputLocked = false;
      }
    },

    // Thay map: quái khán giả còn sống quay về ĐẦU hàng đợi (không mất quà), dọn đạn / thiên thạch
    swapFloor(next) {
      const back = [];
      // Thứ tự thêm vào (miniplex xoá kiểu shuffle-pop làm đảo thứ tự mảng entities)
      for (const e of game.ecs.enemiesInOrder()) {
        if (!e.isDead && e.owner && !e.summonedBy) {
          back.push({ kind: 'spawn', type: e.type, elite: e.elite, owner: e.owner, cost: e.cost });
        }
      }
      game.spawnQueue.requeueFront(back);
      game.systems.cleanup.clearAllEnemies();
      game.systems.projectile.clearProjectiles();
      if (game.systems.playerProjectile) game.systems.playerProjectile.clearPlayerProjectiles();
      game.systems.meteor.clearMeteors();
      game.floorBoss = null;
      game.systems.combat.syncBossMusic();

      game.floor = next;
      sys.buildMap(next);

      const pl = game.player;
      pl.hasKey = false;
      pl.hp = Math.min(pl.maxHp, pl.hp + 20); // thưởng +20 máu khi qua tầng
      pl.mesh.position.set(game.map.playerSpawn.x, 0, game.map.playerSpawn.z);
      game.systems.spawn.spawnEnemies();
      if (game.floor % 5 === 0) game.systems.spawn.spawnFloorBoss();
      game.hasShownPortalNotice = false;
      game.hud.showMessage(`🏰 Tầng ${game.floor}! +20 năng lượng`, 2500);
      // Mỗi 5 tầng: vinh danh Top 1 hỗ trợ 3 giây (sau thông báo tầng)
      if (game.floor % 5 === 0) {
        const top = game.leaderboard.top('support', 1)[0];
        const fl = game.floor;
        if (top) {
          setTimeout(() => {
            if (!game.isGameEnded && game.floor === fl) {
              game.hud.showMessage(`🏅 Vinh danh Top 1 hỗ trợ: @${top.user} (${top.score} xu)`, 3000);
            }
          }, 2600);
        }
      }
    },

    // Kiểm tra điều kiện Cổng thoát hiểm
    checkExitPortal() {
      if (!game.map.exitPortal || game.isGameEnded || game.transition) return;

      const dx = game.player.mesh.position.x - game.map.exitPortal.x;
      const dz = game.player.mesh.position.z - game.map.exitPortal.z;
      const dist = Math.sqrt(dx * dx + dz * dz);

      if (dist < game.map.exitPortal.radius) {
        if (game.player.hasKey && game.floorBoss && !game.floorBoss.isDead) {
          // Trùm tầng còn sống -> cổng chưa mở
          if (!game.hasShownPortalNotice) {
            game.hasShownPortalNotice = true;
            game.hud.showMessage('🔒 Trùm Tầng đang phong ấn cổng! Hãy hạ nó!', 3000);
            setTimeout(() => {
              game.hasShownPortalNotice = false;
            }, 3500);
          }
        } else if (game.player.hasKey) {
          // Đã có chìa khóa -> sang tầng kế tiếp (tầng vô tận, không còn Victory)
          sys.beginFloorTransition();
        } else {
          // Chưa có chìa khóa -> Nhắc nhở
          if (!game.hasShownPortalNotice) {
            game.hasShownPortalNotice = true;
            game.hud.showMessage('🔒 Cổng phong ấn đang khóa! Cần tìm Chìa Khóa Vàng trong hầm ngục!', 3000);
            setTimeout(() => {
              game.hasShownPortalNotice = false;
            }, 3500);
          }
        }
      }
    },

    update(delta) {
      // Chuyển tầng (mờ dần, đổi map giữa chừng)
      if (game.transition) sys.updateTransition(delta);
    }
  };
  return sys;
}
