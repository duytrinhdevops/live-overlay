import { World } from 'miniplex';

// ECS (miniplex 2.0.0): entity là object thường.
//   Quái: { enemy, cost, owner }   Đạn: { projectile }   Đạn người chơi: { playerProjectile }   Thiên thạch: { meteor }   Người chơi: { player }
// Mỗi Game tạo một ECS riêng (test dựng nhiều world độc lập).
// Lưu ý miniplex: remove() theo kiểu "shuffle-pop" (đổi chỗ phần tử cuối) nên thứ tự mảng entities
// KHÔNG còn là thứ tự thêm vào; chỉ xoá khi duyệt NGƯỢC (for i = length-1..0) hoặc gom vào mảng rồi xoá sau.
export function createEcs() {
  const world = new World();
  const ecs = {
    world,
    enemies: world.with('enemy'),
    projectiles: world.with('projectile'),
    playerProjectiles: world.with('playerProjectile'), // đạn của NGƯỜI CHƠI (mũi tên / phi tiêu)
    meteors: world.with('meteor'),
    players: world.with('player'),
    enemySeq: 0,

    // Bọc một Enemy thành entity (Enemy class giữ nguyên); seq để khôi phục thứ tự thêm vào khi cần
    addEnemy(enemy) {
      return world.add({ enemy, cost: enemy.cost, owner: enemy.owner, seq: ++ecs.enemySeq });
    },
    // Mảng Enemy theo THỨ TỰ THÊM VÀO (dùng khi thứ tự có ý nghĩa, ví dụ trả quái về hàng đợi)
    enemiesInOrder() {
      return ecs.enemies.entities.slice().sort((a, b) => a.seq - b.seq).map((e) => e.enemy);
    },
    // Xoá an toàn mọi entity của một query (gom vào mảng trước)
    removeAll(query) {
      for (const ent of query.entities.slice()) world.remove(ent);
    }
  };
  return ecs;
}
