/**
 * DungeonGenerator - Sinh bản đồ hầm ngục ngẫu nhiên (tầng vô tận).
 * Logic thuần (không THREE / DOM) để test bằng Node.
 *
 * Mã ô giống DungeonMap: 0 sàn, 1 tường, 4 bẫy, 5 rương, 6 chìa khóa, 7 cổng, 8 skeleton, 9 slime.
 * Toạ độ ô: x = c * tileSize, z = r * tileSize; grid[r][c].
 */

// Bản đồ mặc định (tầng 1) — bản sao của grid trong DungeonMap, dùng làm phương án dự phòng
export const DEFAULT_GRID = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 1, 5, 0, 0, 1, 0, 0, 0, 0, 0, 6, 1],
  [1, 0, 0, 0, 0, 1, 0, 9, 0, 1, 0, 8, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 8, 0, 0, 0, 1],
  [1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1],
  [1, 0, 0, 0, 0, 4, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 4, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 1],
  [1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 1],
  [1, 0, 9, 0, 0, 0, 8, 0, 0, 0, 8, 0, 0, 0, 0, 0, 1],
  [1, 5, 0, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0, 0, 5, 0, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
];
export const DEFAULT_PLAYER_SPAWN = { r: 2, c: 2 };

// RNG có seed (mulberry32): cùng seed -> cùng dãy số
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX_ATTEMPTS = 10;

function cloneDefault() {
  return {
    grid: DEFAULT_GRID.map((row) => row.slice()),
    playerSpawn: { r: DEFAULT_PLAYER_SPAWN.r, c: DEFAULT_PLAYER_SPAWN.c },
    rows: DEFAULT_GRID.length,
    cols: DEFAULT_GRID[0].length
  };
}

function neighbors(r, c) {
  return [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
}

// BFS từ (sr, sc) trên mọi ô không phải tường. Trả về ma trận khoảng cách (-1 = không tới được)
export function bfsDistances(grid, sr, sc) {
  const rows = grid.length;
  const cols = grid[0].length;
  const dist = grid.map((row) => row.map(() => -1));
  if (grid[sr][sc] === 1) return dist;
  const queue = [[sr, sc]];
  dist[sr][sc] = 0;
  for (let i = 0; i < queue.length; i++) {
    const [r, c] = queue[i];
    for (const [nr, nc] of neighbors(r, c)) {
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (grid[nr][nc] === 1 || dist[nr][nc] !== -1) continue;
      dist[nr][nc] = dist[r][c] + 1;
      queue.push([nr, nc]);
    }
  }
  return dist;
}

// Một lần thử sinh với một seed cụ thể. Trả về null nếu không thoả điều kiện
function tryGenerate(floor, seed, rows, cols) {
  const rand = mulberry32(seed);
  const ri = (min, max) => min + Math.floor(rand() * (max - min + 1)); // số nguyên [min, max]

  const grid = [];
  for (let r = 0; r < rows; r++) grid.push(new Array(cols).fill(1));

  // 1. Đặt 6–9 phòng chữ nhật (cạnh 4–7 ô), cách nhau ít nhất 1 ô tường
  const target = ri(6, 9);
  const rooms = [];
  for (let attempt = 0; attempt < 400 && rooms.length < target; attempt++) {
    // Thiên về phòng nhỏ để nhét vừa bản đồ
    const w = 4 + Math.floor(rand() * rand() * 4);
    const h = 4 + Math.floor(rand() * rand() * 4);
    if (w > cols - 2 || h > rows - 2) continue;
    const c0 = ri(1, cols - 1 - w);
    const r0 = ri(1, rows - 1 - h);
    const room = { r0, c0, w, h };
    let overlap = false;
    for (const o of rooms) {
      if (c0 < o.c0 + o.w + 1 && c0 + w + 1 > o.c0 && r0 < o.r0 + o.h + 1 && r0 + h + 1 > o.r0) {
        overlap = true;
        break;
      }
    }
    if (overlap) continue;
    rooms.push(room);
  }
  if (rooms.length < 6) return null;

  const inRoom = grid.map((row) => row.map(() => false));
  for (const rm of rooms) {
    rm.cr = rm.r0 + Math.floor(rm.h / 2);
    rm.cc = rm.c0 + Math.floor(rm.w / 2);
    for (let r = rm.r0; r < rm.r0 + rm.h; r++) {
      for (let c = rm.c0; c < rm.c0 + rm.w; c++) {
        grid[r][c] = 0;
        inRoom[r][c] = true;
      }
    }
  }

  // 2. Nối các phòng bằng hành lang rộng 2 ô (hình chữ L). Prim: nối mỗi phòng vào phòng gần nhất đã nối
  const corridor = grid.map((row) => row.map(() => false));
  const carve = (r, c) => {
    if (r < 1 || r > rows - 2 || c < 1 || c > cols - 2) return;
    if (grid[r][c] === 1) {
      grid[r][c] = 0;
      corridor[r][c] = true;
    }
  };
  const carveH = (r, c1, c2) => {
    const a = Math.min(c1, c2);
    const b = Math.max(c1, c2);
    const r2 = r + 1 <= rows - 2 ? r + 1 : r - 1;
    for (let c = a; c <= b; c++) { carve(r, c); carve(r2, c); }
  };
  const carveV = (c, r1, r2) => {
    const a = Math.min(r1, r2);
    const b = Math.max(r1, r2);
    const c2 = c + 1 <= cols - 2 ? c + 1 : c - 1;
    for (let r = a; r <= b; r++) { carve(r, c); carve(r, c2); }
  };
  const connect = (a, b) => {
    if (rand() < 0.5) {
      carveH(a.cr, a.cc, b.cc);
      carveV(b.cc, a.cr, b.cr);
    } else {
      carveV(a.cc, a.cr, b.cr);
      carveH(b.cr, a.cc, b.cc);
    }
  };
  const connected = [rooms[0]];
  const rest = rooms.slice(1);
  while (rest.length) {
    let best = null;
    for (const rm of rest) {
      for (const cn of connected) {
        const d = Math.abs(rm.cr - cn.cr) + Math.abs(rm.cc - cn.cc);
        if (!best || d < best.d) best = { rm, cn, d };
      }
    }
    connect(best.cn, best.rm);
    connected.push(best.rm);
    rest.splice(rest.indexOf(best.rm), 1);
  }
  // Thêm 1–2 hành lang vòng để tạo ngã rẽ
  for (let i = 0, extra = ri(1, 2); i < extra; i++) {
    const a = rooms[ri(0, rooms.length - 1)];
    const b = rooms[ri(0, rooms.length - 1)];
    if (a !== b) connect(a, b);
  }

  // 3. Spawn người chơi ở phòng đầu; phòng xa nhất (BFS) giữ chìa khoá, xa nhì giữ cổng
  const spawn = rooms[0];
  const playerSpawn = { r: spawn.cr, c: spawn.cc };
  const dist = bfsDistances(grid, playerSpawn.r, playerSpawn.c);
  const order = rooms
    .map((rm, i) => ({ rm, i, d: dist[rm.cr][rm.cc] }))
    .filter((x) => x.i !== 0 && x.d >= 0)
    .sort((x, y) => y.d - x.d);
  if (order.length < 2) return null;
  const keyRoom = order[0].rm;
  const gateRoom = order[1].rm;
  grid[keyRoom.cr][keyRoom.cc] = 6;
  grid[gateRoom.cr][gateRoom.cc] = 7;

  // Ô trống ngẫu nhiên trong một phòng (chưa có vật thể, không phải ô spawn)
  const freeCellIn = (rm) => {
    for (let t = 0; t < 40; t++) {
      const r = ri(rm.r0, rm.r0 + rm.h - 1);
      const c = ri(rm.c0, rm.c0 + rm.w - 1);
      if (grid[r][c] === 0 && !(r === playerSpawn.r && c === playerSpawn.c)) return { r, c };
    }
    return null;
  };

  // 4. Rương 3–5
  const chests = ri(3, 5);
  for (let i = 0; i < chests; i++) {
    const cell = freeCellIn(rooms[ri(0, rooms.length - 1)]);
    if (!cell) return null;
    grid[cell.r][cell.c] = 5;
  }

  // 5. Bẫy: 2 + floor/2 (tối đa 8) ở hành lang
  const trapCount = Math.min(8, 2 + Math.floor(floor / 2));
  const corridorCells = [];
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      if (corridor[r][c] && !inRoom[r][c] && grid[r][c] === 0) corridorCells.push({ r, c });
    }
  }
  if (corridorCells.length < trapCount) return null;
  for (let i = 0; i < trapCount; i++) {
    const idx = ri(0, corridorCells.length - 1);
    const cell = corridorCells.splice(idx, 1)[0];
    grid[cell.r][cell.c] = 4;
  }

  // 6. Quái map: 3 + floor (tối đa 14), skeleton / slime ở các phòng không phải phòng đầu
  const monsterCount = Math.min(14, 3 + floor);
  for (let i = 0; i < monsterCount; i++) {
    const cell = freeCellIn(rooms[ri(1, rooms.length - 1)]);
    if (!cell) return null;
    grid[cell.r][cell.c] = rand() < 0.5 ? 8 : 9;
  }

  // 7. Kiểm tra: mọi ô sàn liên thông từ spawn
  const dist2 = bfsDistances(grid, playerSpawn.r, playerSpawn.c);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] !== 1 && dist2[r][c] === -1) return null;
    }
  }
  return { grid, playerSpawn, rows, cols };
}

/**
 * generate({ floor, seed, rows = 15, cols = 21 }) -> { grid, playerSpawn: {r, c}, rows, cols }
 * Thất bại thì thử lại với seed+1 (tối đa 10 lần), rồi dùng bản đồ mặc định.
 */
export function generate({ floor = 2, seed = 1, rows = 15, cols = 21 } = {}) {
  const f = Math.max(1, Math.floor(Number(floor)) || 1);
  const base = Math.floor(Number(seed)) || 0;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const res = tryGenerate(f, base + i, rows, cols);
    if (res) return res;
  }
  return cloneDefault();
}
