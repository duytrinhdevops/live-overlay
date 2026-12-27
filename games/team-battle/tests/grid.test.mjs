import assert from 'node:assert/strict';
import { createGrid } from '../src/sim/grid.js';

function randomSequence(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

try {
  const halfW = 9;
  const halfD = 16;
  const grid = createGrid(2, halfW, halfD);
  const next = randomSequence(0x1234abcd);

  const points = [];
  for (let id = 0; id < 200; id++) {
    const x = (next() * 2 - 1) * halfW;
    const z = (next() * 2 - 1) * halfD;
    points.push({ id, x, z });
    grid.insert(id, x, z);
  }

  // Lấy một điểm đã chèn làm tâm để chắc chắn có ít nhất một kết quả.
  const center = points[0];
  const radius = 2;
  const found = new Set();
  grid.query(center.x, center.z, radius, (id) => found.add(id));

  for (const point of points) {
    const dx = point.x - center.x;
    const dz = point.z - center.z;
    if (dx * dx + dz * dz <= radius * radius) {
      assert.ok(found.has(point.id), `query thiếu id ${point.id}`);
    }
  }

  grid.clear();
  let calls = 0;
  grid.query(center.x, center.z, radius, () => { calls++; });
  assert.equal(calls, 0, 'clear() rồi query phải không gọi fn');

  // Điểm và vùng truy vấn ngoài sân vẫn kẹp vào ô biên, không được crash.
  assert.doesNotThrow(() => {
    grid.insert('left', -100, 0);
    grid.insert('right', 100, 0);
    grid.insert('top', 0, 100);
    grid.insert('bottom', 0, -100);
    grid.insert('corner', Infinity, -Infinity);
    grid.query(-100, 0, 2, () => {});
    grid.query(100, -100, 2, () => {});
  }, 'điểm ngoài sân không được làm crash');

  console.log('PASS grid.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
