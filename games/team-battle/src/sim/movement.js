import { ARENA, GIFT_CONTROL, TEAMS } from '../core/config.js';
import { UNIT_DEFS } from './units.js';
import { createGrid } from './grid.js';

const SEP_CELL = 1.2;
const MAX_RADIUS = UNIT_DEFS.reduce((max, def) => Math.max(max, def.radius), 0);
const EPS_SQ = 1e-12;

export function stepMovement(world, dt) {
  const { x, z, alive, team, kind, target, rageUntil, time } = world;
  const count = alive.length;

  // Di chuyển từng lính còn sống theo mục tiêu hiện tại.
  for (let i = 0; i < count; i++) {
    if (!alive[i]) continue;

    const def = UNIT_DEFS[kind[i]];
    const dir = TEAMS[team[i]].dir;
    const t = target[i];
    const slowed = world.slowUntil && world.slowUntil[team[i]] > time;
    const speed = def.speed * (rageUntil[team[i]] > time ? 1.5 : 1) * (slowed ? GIFT_CONTROL.SLOW_MOVE : 1);

    if (t === -2) {
      // Đang đánh căn cứ địch: đứng yên.
      continue;
    }

    if (t >= 0 && t < count && alive[t]) {
      const dx = x[t] - x[i];
      const dz = z[t] - z[i];
      const dist = Math.sqrt(dx * dx + dz * dz);
      const reach = def.range + UNIT_DEFS[kind[t]].radius * 0.8;
      if (dist > reach) {
        // Chỉ đi khi còn ngoài tầm đánh; chuẩn hoá để tốc độ không phụ thuộc khoảng cách.
        const step = (speed * dt) / dist;
        x[i] += dx * step;
        z[i] += dz * step;
      }
      continue;
    }

    // Không có mục tiêu (-1) hoặc mục tiêu đã chết: tiến theo hướng phe, trôi nhẹ x về giữa.
    z[i] += dir * speed * dt;
    x[i] += (0 - x[i]) * 0.2 * dt;
  }

  // Dùng lại lưới trên world để tránh cấp phát mỗi khung hình.
  let grid = world._moveGrid;
  if (!grid) {
    grid = createGrid(SEP_CELL, ARENA.halfW, ARENA.halfD);
    world._moveGrid = grid;
  }
  grid.clear();
  for (let i = 0; i < count; i++) {
    if (alive[i]) grid.insert(i, x[i], z[i]);
  }

  // Callback dùng lại cho mọi lính; chỉ truyền i hiện tại qua biến tạm.
  let current = -1;
  let currentRadius = 0;
  function separatePair(j) {
    if (j <= current || !alive[j]) return;

    const sumRadius = currentRadius + UNIT_DEFS[kind[j]].radius;
    const dx = x[j] - x[current];
    const dz = z[j] - z[current];
    const distSq = dx * dx + dz * dz;
    if (distSq >= sumRadius * sumRadius) return;

    let nx = 1;
    let nz = 0;
    let dist = 0;
    if (distSq > EPS_SQ) {
      dist = Math.sqrt(distSq);
      nx = dx / dist;
      nz = dz / dist;
    }
    // Mỗi bên chịu một nửa phần chồng; nếu trùng khít thì đẩy theo trục x cố định.
    const push = (sumRadius - dist) * 0.5;
    x[current] -= nx * push;
    z[current] -= nz * push;
    x[j] += nx * push;
    z[j] += nz * push;
  }

  for (let i = 0; i < count; i++) {
    if (!alive[i]) continue;
    current = i;
    currentRadius = UNIT_DEFS[kind[i]].radius;
    // Truy vấn đủ rộng để không bỏ sót cặp lính có bán kính lớn.
    grid.query(x[i], z[i], currentRadius + MAX_RADIUS, separatePair);
  }

  // Giữ lính trong sân sau khi tách nhau.
  for (let i = 0; i < count; i++) {
    if (!alive[i]) continue;
    const def = UNIT_DEFS[kind[i]];
    const limitX = ARENA.halfW - def.radius;
    if (x[i] < -limitX) x[i] = -limitX;
    else if (x[i] > limitX) x[i] = limitX;
    if (z[i] < -ARENA.halfD) z[i] = -ARENA.halfD;
    else if (z[i] > ARENA.halfD) z[i] = ARENA.halfD;
  }
}
