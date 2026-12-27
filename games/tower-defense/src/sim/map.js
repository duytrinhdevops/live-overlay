import { TD } from '../config.js';

// Tạo bản đồ Thủ thành với đường đi chữ S cố định và 24 ô đặt trụ rải đều dọc đường.
export function createMap() {
  const { cols, rows, cell } = TD;
  const halfCols = (cols - 1) / 2;
  const halfRows = (rows - 1) / 2;
  const waypoints = [
    [5, 0],
    [5, 3],
    [1, 3],
    [1, 7],
    [9, 7],
    [9, 11],
    [2, 11],
    [2, 14],
    [5, 14],
    [5, 16],
  ];

  const pathMask = new Uint8Array(cols * rows);
  const pathIndexAt = new Int32Array(cols * rows).fill(-1);
  const pathCells = [];
  const isPath = (col, row) => {
    if (!Number.isInteger(col) || !Number.isInteger(row)) return false;
    if (col < 0 || col >= cols || row < 0 || row >= rows) return false;
    return pathMask[row * cols + col] === 1;
  };

  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const [col0, row0] = waypoints[i];
    const [col1, row1] = waypoints[i + 1];
    const stepCol = Math.sign(col1 - col0);
    const stepRow = Math.sign(row1 - row0);
    let col = col0;
    let row = row0;
    if (i === 0) {
      const index = row * cols + col;
      pathMask[index] = 1;
      pathIndexAt[index] = 0;
      pathCells.push([col, row]);
    }
    while (col !== col1 || row !== row1) {
      col += stepCol;
      row += stepRow;
      const index = row * cols + col;
      if (pathMask[index] === 0) {
        pathMask[index] = 1;
        pathIndexAt[index] = pathCells.length;
        pathCells.push([col, row]);
      }
    }
  }

  function cellToWorld(col, row, out = {}) {
    out.x = (col - halfCols) * cell;
    out.z = (row - halfRows) * cell;
    return out;
  }

  const segments = [];
  let pathLength = 0;
  const start = { x: 0, z: 0 };
  const end = { x: 0, z: 0 };
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const [col0, row0] = waypoints[i];
    const [col1, row1] = waypoints[i + 1];
    cellToWorld(col0, row0, start);
    cellToWorld(col1, row1, end);
    const vx = end.x - start.x;
    const vz = end.z - start.z;
    const length = Math.hypot(vx, vz);
    segments.push({
      x0: start.x,
      z0: start.z,
      length,
      dx: vx / length,
      dz: vz / length,
    });
    pathLength += length;
  }

  function pointAt(dist, out = {}) {
    let remain = Math.min(Math.max(dist, 0), pathLength);
    for (let i = 0; i < segments.length; i += 1) {
      const segment = segments[i];
      const isLast = i === segments.length - 1;
      if (remain <= segment.length || isLast) {
        const local = Math.min(Math.max(remain, 0), segment.length);
        out.x = segment.x0 + segment.dx * local;
        out.z = segment.z0 + segment.dz * local;
        out.dx = segment.dx;
        out.dz = segment.dz;
        return out;
      }
      remain -= segment.length;
    }
    return out;
  }

  const candidates = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (isPath(col, row)) continue;
      let bestPathIndex = -1;
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (dc === 0 && dr === 0) continue;
          const adjacentCol = col + dc;
          const adjacentRow = row + dr;
          if (adjacentCol < 0 || adjacentCol >= cols || adjacentRow < 0 || adjacentRow >= rows) continue;
          const pathIndex = pathIndexAt[adjacentRow * cols + adjacentCol];
          if (pathIndex >= 0 && (bestPathIndex < 0 || pathIndex < bestPathIndex)) {
            bestPathIndex = pathIndex;
          }
        }
      }
      if (bestPathIndex < 0) continue;
      candidates.push({ col, row, pathIndex: bestPathIndex });
    }
  }
  candidates.sort(
    (a, b) => a.pathIndex - b.pathIndex || a.col - b.col || a.row - b.row,
  );

  const candidateCount = candidates.length;
  const slotCount = Math.min(TD.maxTowers, candidateCount);
  const selected = [];
  for (let i = 0; i < slotCount; i += 1) {
    const index = candidateCount >= TD.maxTowers
      ? Math.floor((i * candidateCount) / TD.maxTowers)
      : i;
    selected.push(candidates[index]);
  }

  const slots = selected.map((candidate, id) => {
    const world = cellToWorld(candidate.col, candidate.row, {});
    return {
      id,
      col: candidate.col,
      row: candidate.row,
      x: world.x,
      z: world.z,
      ownerIndex: -1,
    };
  });

  return {
    cols,
    rows,
    cell,
    waypoints,
    pathLength,
    cellToWorld,
    pointAt,
    slots,
    isPath,
  };
}
