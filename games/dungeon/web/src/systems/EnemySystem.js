import { hasLineOfSight } from '../world/FlowField.js';

// Quái lớn không bị đẩy khi tách đàn (chỉ đẩy quái nhỏ ra khỏi chúng)
const BIG_TYPES = new Set(['golem', 'dragon']);
const SEP_SPEED = 2;      // m/s tối đa khi tách đàn
const SEP_CELL = 2;       // cạnh ô lưới băm không gian (m)
const SEP_MIN_ENEMIES = 2;

// Cập nhật AI mọi quái (đứng yên trong lúc chuyển tầng do Game quyết định có gọi hay không).
// Gắn tìm đường: cập nhật flow field theo vị trí người chơi, cấp nav/los cho Enemy qua game.enemyEnv; rồi tách đàn.
export function createEnemySystem(game) {
  const sys = {
    name: 'enemy',

    update(delta) {
      // Flow field tự cache: chỉ tính lại khi người chơi sang ô khác
      if (game.nav && game.player && game.map) {
        game.nav.update(game.player.mesh.position.x, game.player.mesh.position.z);
      }
      // Duyệt thẳng mảng entities: quái mới được thêm trong lúc duyệt (pháp sư triệu hồi) cũng được cập nhật như trước
      for (const ent of game.ecs.enemies.entities) {
        const en = ent.enemy;
        // Quái chết còn giữ mesh để chạy Death_A (removeAfter > 0): chỉ chạy mixer + đếm ngược
        if (en.isDead && en.removeAfter > 0 && en.updateDeath) en.updateDeath(delta);
        else en.update(delta, game.player, game.map, game.enemyEnv);
      }
      sys.separate(delta);
    },

    // Tầm nhìn thẳng cho AI: 3 tia (giữa + lệch ±0.3m ngang) để quái không cạ góc tường rồi tưởng thoáng
    los(x0, z0, x1, z1) {
      const map = game.map;
      if (!map || !map.grid) return true;
      const ts = map.tileSize;
      if (!hasLineOfSight(map.grid, ts, x0, z0, x1, z1)) return false;
      const dx = x1 - x0;
      const dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      if (len < 1e-4) return true;
      const ox = (-dz / len) * 0.3;
      const oz = (dx / len) * 0.3;
      return hasLineOfSight(map.grid, ts, x0 + ox, z0 + oz, x1 + ox, z1 + oz) &&
        hasLineOfSight(map.grid, ts, x0 - ox, z0 - oz, x1 - ox, z1 - oz);
    },

    // Tách đàn: quái chồng lên nhau bị đẩy ra (<= 2 m/s), đi qua resolveMovement để không bị đẩy vào tường.
    // Lưới băm không gian tránh O(n²) khi đông quái.
    separate(delta) {
      const list = [];
      for (const ent of game.ecs.enemies.entities) {
        const e = ent.enemy;
        if (!e.isDead) list.push(e);
      }
      if (list.length < SEP_MIN_ENEMIES || !game.map) return;
      const grid = new Map();
      for (let i = 0; i < list.length; i++) {
        const p = list[i].mesh.position;
        const key = Math.floor(p.x / SEP_CELL) * 100003 + Math.floor(p.z / SEP_CELL);
        const bucket = grid.get(key);
        if (bucket) bucket.push(i); else grid.set(key, [i]);
      }
      const push = new Array(list.length);
      const maxMove = SEP_SPEED * delta;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        const pa = a.mesh.position;
        const cx = Math.floor(pa.x / SEP_CELL);
        const cz = Math.floor(pa.z / SEP_CELL);
        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          for (let gz = cz - 1; gz <= cz + 1; gz++) {
            const bucket = grid.get(gx * 100003 + gz);
            if (!bucket) continue;
            for (const j of bucket) {
              if (j <= i) continue;
              const b = list[j];
              const pb = b.mesh.position;
              const minD = a.radius + b.radius;
              let dx = pa.x - pb.x;
              let dz = pa.z - pb.z;
              let d = Math.hypot(dx, dz);
              if (d >= minD) continue;
              // Trùng khít toạ độ (vd. nhiều slime rơi cùng tâm ô): chọn hướng giả ngẫu nhiên và coi khoảng cách = 0
              // để vẫn có overlap = minD (trước đây gán d = 1 làm overlap = 0 khi tổng bán kính đúng 1.0 -> dính cục)
              let ux;
              let uz;
              if (d < 1e-4) {
                const ang = i * 2.4 + j;
                ux = Math.cos(ang);
                uz = Math.sin(ang);
                d = 0;
              } else {
                ux = dx / d;
                uz = dz / d;
              }
              const overlap = minD - d;
              const aBig = BIG_TYPES.has(a.type);
              const bBig = BIG_TYPES.has(b.type);
              if (aBig && bBig) continue;
              // Quái lớn đứng yên, quái nhỏ nhận toàn bộ; hai quái cùng cỡ chia đôi
              const share = aBig || bBig ? 1 : 0.5;
              if (!aBig) addPush(push, i, ux * overlap * share, uz * overlap * share);
              if (!bBig) addPush(push, j, -ux * overlap * share, -uz * overlap * share);
            }
          }
        }
      }
      for (let i = 0; i < list.length; i++) {
        const v = push[i];
        if (!v) continue;
        const len = Math.hypot(v.x, v.z);
        if (len < 1e-6) continue;
        const k = Math.min(len, maxMove) / len;
        const e = list[i];
        const p = e.mesh.position;
        const nx = p.x + v.x * k;
        const nz = p.z + v.z * k;
        if (game.map.resolveMovement) {
          const res = game.map.resolveMovement(p.x, p.z, nx, nz, e.radius);
          p.x = res.x;
          p.z = res.z;
        } else {
          p.x = nx;
          p.z = nz;
        }
      }
    }
  };
  return sys;
}

function addPush(push, i, x, z) {
  const v = push[i];
  if (v) { v.x += x; v.z += z; } else push[i] = { x, z };
}
