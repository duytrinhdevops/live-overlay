import { Projectile } from '../entities/Projectile.js';

const MAX_PROJECTILES = 60;

// ---- Đạn (tên, cầu phép): mỗi viên là entity { projectile } ----
export function createProjectileSystem(game) {
  const sys = {
    name: 'projectile',

    fireProjectile(cfg) {
      if (game.ecs.projectiles.size >= MAX_PROJECTILES) return;
      game.ecs.world.add({ projectile: new Projectile(game.scene, cfg) });
    },

    clearProjectiles() {
      for (const ent of game.ecs.projectiles.entities) ent.projectile.dispose();
      game.ecs.removeAll(game.ecs.projectiles);
    },

    update(delta) {
      const list = game.ecs.projectiles.entities;
      for (let i = list.length - 1; i >= 0; i--) {
        if (!list[i].projectile.update(delta, game.player, game.map)) game.ecs.world.remove(list[i]);
      }
    }
  };
  return sys;
}
