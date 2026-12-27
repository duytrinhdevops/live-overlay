import * as THREE from 'three';
import { PlayerProjectile } from '../entities/PlayerProjectile.js';
import { createArrow, createShuriken } from '../assets/weaponMeshes.js';

export const MAX_PLAYER_PROJECTILES = 80;
const AIM_CONE = (20 * Math.PI) / 180; // hỗ trợ ngắm: quái trong nón ±20° quanh hướng camera
const FIRE_HEIGHT = 0.8;               // độ cao điểm bắn (ngang ngực hiệp sĩ chibi)
const FIRE_FORWARD = 0.6;              // lệch ra trước người chơi
const KAYKIT_ARROW_SCALE = 1.5;        // mũi tên KayKit raw 0.75 -> dễ thấy hơn khi camera xa
const CODE_ARROW_SCALE = 1.3;
const DART_SCALE = 1.2;

// ---- Đạn người chơi (mũi tên / phi tiêu): mỗi viên là entity { playerProjectile } ----
export function createPlayerProjectileSystem(game) {
  const sys = {
    name: 'playerProjectile',
    // Pool mesh theo loại (mesh dùng chung geometry + material -> không dispose; chỉ tạo mới khi pool rỗng)
    pool: { arrow: [], dart: [] },

    // Mũi tên: KayKit (weapons/arrow, mũi ở -Y) nếu có trong ModelLibrary, không thì mũi tên dựng bằng code (mũi ở +Y).
    // Bọc trong Group để nhóm ngoài chỉ quay quanh Y (hướng bay), nhóm trong đưa mũi tên về trục +Z.
    buildMesh(kind) {
      const holder = new THREE.Group();
      holder.name = kind === 'arrow' ? 'PlayerArrow' : 'PlayerDart';
      if (kind === 'arrow') {
        let inner = null;
        let tipDown = false;
        if (game.models && game.models.has && game.models.has('weapons/arrow')) {
          try {
            inner = game.models.instantiate('weapons/arrow').root;
            inner.scale.setScalar(KAYKIT_ARROW_SCALE);
            tipDown = true;
          } catch (err) { inner = null; }
        }
        if (!inner) {
          inner = createArrow();
          inner.scale.setScalar(CODE_ARROW_SCALE);
        }
        const tilt = new THREE.Group();
        tilt.rotation.x = tipDown ? -Math.PI / 2 : Math.PI / 2; // mũi -> +Z
        tilt.add(inner);
        holder.add(tilt);
      } else {
        const star = createShuriken();
        star.rotation.x = -Math.PI / 2; // đĩa nằm ngang, tự xoay quanh Y
        star.scale.setScalar(DART_SCALE);
        holder.add(star);
      }
      return holder;
    },

    acquireMesh(kind) {
      const list = sys.pool[kind] || (sys.pool[kind] = []);
      return list.pop() || sys.buildMesh(kind);
    },

    // Mesh mồi của mỗi loại để Game.prewarmShaders() biên dịch sẵn shader; xong gọi returnWarmMeshes
    warmMeshes() {
      return ['arrow', 'dart'].map((k) => sys.acquireMesh(k));
    },
    returnWarmMeshes(meshes) {
      for (const m of meshes) {
        if (m.parent) m.parent.remove(m);
        sys.pool[m.name === 'PlayerArrow' ? 'arrow' : 'dart'].push(m);
      }
    },

    // Quái sống gần trục ngắm nhất trong nón ±20°, trong tầm, có tầm nhìn thẳng (không bị tường chắn); null nếu không có
    findAimTarget(px, pz, fx, fz, maxDist) {
      let best = null;
      let bestAngle = AIM_CONE;
      for (const ent of game.ecs.enemies.entities) {
        const e = ent.enemy;
        if (e.isDead) continue;
        const dx = e.mesh.position.x - px;
        const dz = e.mesh.position.z - pz;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < 1e-3 || dist > maxDist) continue;
        const ang = Math.acos(Math.max(-1, Math.min(1, (fx * dx + fz * dz) / dist)));
        if (ang >= bestAngle) continue;
        if (game.collision && game.collision.raycastWall && game.collision.raycastWall(px, pz, e.mesh.position.x, e.mesh.position.z)) continue;
        bestAngle = ang;
        best = { dx: dx / dist, dz: dz / dist };
      }
      return best;
    },

    // Player gọi khi buông tay: w = weaponTypes[...] (ranged), cameraAngle = game.orbit.angle.
    // Trả về hướng thực sự bắn { x, z } (Player xoay mặt theo) hoặc null nếu không bắn được.
    fireFromPlayer(w, cameraAngle) {
      const cfg = w && w.projectile;
      if (!cfg) return null;
      const pPos = game.player.mesh.position;
      let fx = -Math.sin(cameraAngle);
      let fz = -Math.cos(cameraAngle);
      const target = sys.findAimTarget(pPos.x, pPos.z, fx, fz, cfg.maxDist);
      if (target) {
        fx = target.dx;
        fz = target.dz;
      }
      const base = Math.atan2(fx, fz);
      const n = Math.max(1, cfg.count);
      for (let i = 0; i < n; i++) {
        // Quạt đều từ -spread tới +spread (n = 1 -> bắn thẳng)
        const off = n === 1 ? 0 : (-1 + (2 * i) / (n - 1)) * ((cfg.spreadDeg * Math.PI) / 180);
        const a = base + off;
        const dir = { x: Math.sin(a), z: Math.cos(a) };
        sys.spawn({
          pos: { x: pPos.x + dir.x * FIRE_FORWARD, y: FIRE_HEIGHT, z: pPos.z + dir.z * FIRE_FORWARD },
          dir,
          speed: cfg.speed,
          damage: game.player.scaledDamage ? game.player.scaledDamage(w.damage) : w.damage,
          pierce: cfg.pierce,
          radius: cfg.radius,
          maxDist: cfg.maxDist,
          kind: cfg.kind,
          color: cfg.color
        });
      }
      return { x: fx, z: fz };
    },

    // Phóng 1 viên; vượt giới hạn 80 viên -> không bắn thêm
    spawn(cfg) {
      if (game.ecs.playerProjectiles.size >= MAX_PLAYER_PROJECTILES) return null;
      const mesh = sys.acquireMesh(cfg.kind);
      const proj = new PlayerProjectile(game.scene, { ...cfg, mesh, onRelease: (m) => { sys.pool[cfg.kind].push(m); } });
      game.ecs.world.add({ playerProjectile: proj });
      return proj;
    },

    clearPlayerProjectiles() {
      for (const ent of game.ecs.playerProjectiles.entities) ent.playerProjectile.release();
      game.ecs.removeAll(game.ecs.playerProjectiles);
    },

    update(delta) {
      const list = game.ecs.playerProjectiles.entities;
      if (list.length === 0) return;
      const wallFn = game.collision && game.collision.isWallAt ? game.collision.isWallAt : (game.map && game.map.isWallAt ? game.map.isWallAt.bind(game.map) : null);
      const ctx = {
        enemies: game.ecs.enemies.entities.map((e) => e.enemy),
        isWall: wallFn,
        particles: game.particles,
        onKill: (enemy) => game.systems.combat.onEnemyKilled(enemy)
      };
      for (let i = list.length - 1; i >= 0; i--) {
        if (!list[i].playerProjectile.update(delta, ctx)) game.ecs.world.remove(list[i]);
      }
    }
  };
  return sys;
}
