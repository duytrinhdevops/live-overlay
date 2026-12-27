// Dọn quái chết mỗi ~1 giây: dispose mesh / NameTag rồi bỏ khỏi world
export function createCleanupSystem(game) {
  const sys = {
    name: 'cleanup',
    timer: 0,

    // Xoá toàn bộ quái (dispose + world.remove) — dùng khi sang tầng / ván mới
    clearAllEnemies() {
      for (const ent of game.ecs.enemies.entities) if (ent.enemy.dispose) ent.enemy.dispose();
      game.ecs.removeAll(game.ecs.enemies);
    },

    // Dọn ngay các quái đã chết (an toàn khi đang duyệt: gom mảng rồi mới xoá)
    sweepDead() {
      // Quái chết còn đang chạy hoạt ảnh chết (removeAfter > 0) thì chưa dọn; tự dispose khi hết giờ
      const dead = game.ecs.enemies.entities.filter((ent) => ent.enemy.isDead && !(ent.enemy.removeAfter > 0));
      for (const ent of dead) if (ent.enemy.dispose) ent.enemy.dispose();
      for (const ent of dead) game.ecs.world.remove(ent);
    },

    update(delta) {
      sys.timer += delta;
      if (sys.timer >= 1) {
        sys.timer = 0;
        // Quái chết: giải phóng mesh / NameTag rồi bỏ khỏi world
        sys.sweepDead();
        game.systems.combat.syncBossMusic();
      }
    }
  };
  return sys;
}
