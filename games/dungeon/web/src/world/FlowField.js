// Flow field tìm đường trên lưới ô (thuần JS — không THREE/DOM, test được bằng Node).
// Ô đi được: grid[r][c] !== 1 (bẫy, rương, chìa khoá, cổng đều đi được). Tâm ô (r,c) = (c*ts, r*ts).
// Dijkstra 8 hướng từ ô của mục tiêu; đi chéo chỉ khi 2 ô kề cạnh đều đi được (cấm cắt góc).

const SQRT2 = Math.SQRT2;
const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [-1, -1, SQRT2]
];

function isWall(grid, r, c) {
  // Toạ độ không hợp lệ (NaN / Infinity) coi như tường để không đọc grid[NaN]
  if (!Number.isInteger(r) || !Number.isInteger(c)) return true;
  return r < 0 || r >= grid.length || c < 0 || c >= grid[0].length || grid[r][c] === 1;
}

// true nếu không có tường cắt đoạn thẳng (x0,z0)->(x1,z1). DDA trên lưới (Amanatides–Woo).
// Ô ngoài map coi là tường. Ô chứa điểm đầu/cuối cũng bị kiểm tra.
export function hasLineOfSight(grid, ts, x0, z0, x1, z1) {
  // Toạ độ ô: u = x/ts + 0.5 (ô c phủ [c, c+1))
  const u0 = x0 / ts + 0.5;
  const v0 = z0 / ts + 0.5;
  const u1 = x1 / ts + 0.5;
  const v1 = z1 / ts + 0.5;
  let c = Math.floor(u0);
  let r = Math.floor(v0);
  const cEnd = Math.floor(u1);
  const rEnd = Math.floor(v1);
  if (isWall(grid, r, c)) return false;
  const du = u1 - u0;
  const dv = v1 - v0;
  const stepC = du > 0 ? 1 : -1;
  const stepR = dv > 0 ? 1 : -1;
  const tDeltaC = du !== 0 ? Math.abs(1 / du) : Infinity;
  const tDeltaR = dv !== 0 ? Math.abs(1 / dv) : Infinity;
  let tMaxC = du !== 0 ? (du > 0 ? (c + 1 - u0) : (u0 - c)) * tDeltaC : Infinity;
  let tMaxR = dv !== 0 ? (dv > 0 ? (r + 1 - v0) : (v0 - r)) * tDeltaR : Infinity;
  let guard = Math.abs(cEnd - c) + Math.abs(rEnd - r) + 2;
  while ((c !== cEnd || r !== rEnd) && guard-- > 0) {
    if (tMaxC < tMaxR) {
      c += stepC;
      tMaxC += tDeltaC;
    } else if (tMaxR < tMaxC) {
      r += stepR;
      tMaxR += tDeltaR;
    } else {
      // Đi đúng qua đỉnh ô: cả hai ô kề cạnh cũng phải thoáng (không lọt khe giữa 2 tường chéo)
      if (isWall(grid, r, c + stepC) || isWall(grid, r + stepR, c)) return false;
      c += stepC;
      r += stepR;
      tMaxC += tDeltaC;
      tMaxR += tDeltaR;
    }
    if (isWall(grid, r, c)) return false;
  }
  return true;
}

export class FlowField {
  constructor(grid = null, tileSize = 2.5) {
    this.grid = null;
    this.ts = tileSize;
    this.rows = 0;
    this.cols = 0;
    this.dist = null;       // Float64Array rows*cols, Infinity = không tới được
    this.targetCell = -1;
    this.recomputes = 0;    // số lần tính lại (test cache)
    if (grid) this.setGrid(grid, tileSize);
  }

  setGrid(grid, tileSize) {
    this.grid = grid;
    this.ts = tileSize;
    this.rows = grid.length;
    this.cols = grid[0].length;
    this.dist = new Float64Array(this.rows * this.cols).fill(Infinity);
    this.targetCell = -1; // buộc tính lại ở update kế tiếp
  }

  cellOf(x, z) {
    return { c: Math.round(x / this.ts), r: Math.round(z / this.ts) };
  }

  walkable(r, c) {
    return !isWall(this.grid, r, c);
  }

  // Tính lại bản đồ khoảng cách khi ô mục tiêu đổi (hoặc grid đổi). Trả true nếu có tính lại.
  update(targetX, targetZ) {
    if (!this.grid) return false;
    const { c, r } = this.cellOf(targetX, targetZ);
    if (!this.walkable(r, c)) return false; // mục tiêu trong tường/ngoài map: giữ field cũ
    const idx = r * this.cols + c;
    if (idx === this.targetCell) return false;
    this.targetCell = idx;
    this.recomputes++;
    this.compute(r, c);
    return true;
  }

  compute(tr, tc) {
    const { rows, cols, dist } = this;
    dist.fill(Infinity);
    dist[tr * cols + tc] = 0;
    // Dijkstra với heap nhị phân [khoảng cách, chỉ số ô]
    const heap = [[0, tr * cols + tc]];
    const push = (item) => {
      heap.push(item);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length > 0) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1;
          const rr = l + 1;
          let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (rr < heap.length && heap[rr][0] < heap[m][0]) m = rr;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top;
    };
    while (heap.length > 0) {
      const [d, idx] = pop();
      if (d > dist[idx]) continue;
      const r = (idx / cols) | 0;
      const c = idx - r * cols;
      for (const [dc, dr, cost] of DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (!this.walkable(nr, nc)) continue;
        // Cấm cắt góc: đi chéo chỉ khi 2 ô kề cạnh đều đi được
        if (dc !== 0 && dr !== 0 && (!this.walkable(r, c + dc) || !this.walkable(r + dr, c))) continue;
        const nd = d + cost;
        const nidx = nr * cols + nc;
        if (nd < dist[nidx]) {
          dist[nidx] = nd;
          push([nd, nidx]);
        }
      }
    }
  }

  // Khoảng cách (đơn vị ô) từ ô chứa (x,z) tới mục tiêu; Infinity nếu không tới được / ngoài map
  distAt(x, z) {
    if (!this.grid) return Infinity;
    const { c, r } = this.cellOf(x, z);
    if (!this.walkable(r, c)) return Infinity;
    return this.dist[r * this.cols + c];
  }

  // Hướng chuẩn hoá từ (x,z) tới TÂM ô lân cận gần mục tiêu nhất. null nếu ô tường/ngoài map,
  // không tới được, hoặc đang ở ô mục tiêu (người gọi tự đi thẳng tới mục tiêu).
  dirAt(x, z) {
    if (!this.grid || this.targetCell < 0) return null;
    const { c, r } = this.cellOf(x, z);
    if (!this.walkable(r, c)) return null;
    const cur = this.dist[r * this.cols + c];
    if (!Number.isFinite(cur) || cur === 0) return null;
    let best = null;
    let bestD = cur;
    for (const [dc, dr] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (!this.walkable(nr, nc)) continue;
      if (dc !== 0 && dr !== 0 && (!this.walkable(r, c + dc) || !this.walkable(r + dr, c))) continue;
      const nd = this.dist[nr * this.cols + nc];
      if (nd < bestD) {
        bestD = nd;
        best = { nr, nc };
      }
    }
    if (!best) return null;
    const hx = best.nc * this.ts - x;
    const hz = best.nr * this.ts - z;
    const len = Math.hypot(hx, hz);
    if (len < 1e-6) return null;
    return { x: hx / len, z: hz / len };
  }
}
