import assert from 'node:assert/strict';
import { TD } from '../src/config.js';
import { createMap } from '../src/sim/map.js';

const EPS = 1e-9;
const close = (actual, expected, message) => {
  assert.ok(Math.abs(actual - expected) < EPS, `${message}: ${actual} != ${expected}`);
};

function pathCellsFromWaypoints(map) {
  const cells = new Set();
  for (let i = 0; i < map.waypoints.length - 1; i += 1) {
    const [col0, row0] = map.waypoints[i];
    const [col1, row1] = map.waypoints[i + 1];
    const stepCol = Math.sign(col1 - col0);
    const stepRow = Math.sign(row1 - row0);
    let col = col0;
    let row = row0;
    cells.add(`${col},${row}`);
    while (col !== col1 || row !== row1) {
      col += stepCol;
      row += stepRow;
      cells.add(`${col},${row}`);
    }
  }
  return cells;
}

try {
  const map = createMap();
  assert.equal(map.cols, TD.cols);
  assert.equal(map.rows, TD.rows);
  assert.equal(map.cell, TD.cell);

  assert.ok(map.waypoints.length >= 9 && map.waypoints.length <= 11, 'số waypoint phải trong 9..11');
  assert.equal(map.waypoints[0][1], 0, 'waypoint đầu phải ở hàng 0');
  assert.equal(map.waypoints[map.waypoints.length - 1][1], map.rows - 1, 'waypoint cuối phải ở hàng cuối');
  for (const [col, row] of map.waypoints) {
    assert.ok(Number.isInteger(col) && Number.isInteger(row), 'waypoint phải là số nguyên');
    assert.ok(col >= 0 && col < map.cols && row >= 0 && row < map.rows, 'waypoint phải nằm trong lưới');
  }

  const start = {};
  const end = {};
  const p = {};
  const q = {};
  let manualLength = 0;
  for (let i = 0; i < map.waypoints.length - 1; i += 1) {
    const [col0, row0] = map.waypoints[i];
    const [col1, row1] = map.waypoints[i + 1];
    assert.ok(col0 === col1 || row0 === row1, 'mỗi đoạn phải ngang hoặc dọc');
    map.cellToWorld(col0, row0, start);
    map.cellToWorld(col1, row1, end);
    manualLength += Math.hypot(end.x - start.x, end.z - start.z);
  }
  assert.ok(map.pathLength > 0, 'pathLength phải lớn hơn 0');
  close(map.pathLength, manualLength, 'pathLength phải bằng tổng độ dài các đoạn');

  const manualCells = pathCellsFromWaypoints(map);
  for (let row = 0; row < map.rows; row += 1) {
    for (let col = 0; col < map.cols; col += 1) {
      assert.equal(
        map.isPath(col, row),
        manualCells.has(`${col},${row}`),
        `isPath(${col},${row}) sai`,
      );
    }
  }
  assert.equal(map.isPath(-1, 0), false, 'ô ngoài lưới không phải đường');
  assert.equal(map.isPath(0, map.rows), false, 'ô ngoài lưới không phải đường');

  const [firstCol, firstRow] = map.waypoints[0];
  const [lastCol, lastRow] = map.waypoints[map.waypoints.length - 1];
  map.cellToWorld(firstCol, firstRow, p);
  const firstPoint = map.pointAt(0, q);
  assert.equal(firstPoint, q, 'pointAt phải trả lại out');
  close(firstPoint.x, p.x, 'pointAt(0).x sai');
  close(firstPoint.z, p.z, 'pointAt(0).z sai');
  map.cellToWorld(lastCol, lastRow, p);
  const lastPoint = map.pointAt(map.pathLength, q);
  close(lastPoint.x, p.x, 'pointAt(pathLength).x sai');
  close(lastPoint.z, p.z, 'pointAt(pathLength).z sai');
  close(map.pointAt(-5, q).x, firstPoint.x, 'pointAt phải kẹp dưới');
  close(map.pointAt(-5, q).z, firstPoint.z, 'pointAt phải kẹp dưới');
  close(map.pointAt(map.pathLength + 5, q).x, lastPoint.x, 'pointAt phải kẹp trên');
  close(map.pointAt(map.pathLength + 5, q).z, lastPoint.z, 'pointAt phải kẹp trên');

  let travelled = 0;
  for (let i = 0; i < map.waypoints.length - 1; i += 1) {
    const [col0, row0] = map.waypoints[i];
    const [col1, row1] = map.waypoints[i + 1];
    map.cellToWorld(col0, row0, start);
    map.cellToWorld(col1, row1, end);
    const length = Math.hypot(end.x - start.x, end.z - start.z);
    const mid = map.pointAt(travelled + length / 2, q);
    close(mid.x, (start.x + end.x) / 2, 'điểm giữa đoạn có x sai');
    close(mid.z, (start.z + end.z) / 2, 'điểm giữa đoạn có z sai');
    close(mid.dx, (end.x - start.x) / length, 'hướng dx phải chuẩn hoá');
    close(mid.dz, (end.z - start.z) / length, 'hướng dz phải chuẩn hoá');
    close(Math.hypot(mid.dx, mid.dz), 1, 'hướng phải là vector đơn vị');
    travelled += length;
  }

  assert.equal(map.slots.length, 24, 'phải có đúng 24 slot');
  const ids = new Set();
  const slotCells = new Set();
  const slotRows = new Set();
  const firstHalfEnd = Math.floor((map.rows - 1) / 2);
  let firstHalfCount = 0;
  let secondHalfCount = 0;
  for (let i = 0; i < map.slots.length; i += 1) {
    const slot = map.slots[i];
    assert.equal(slot.id, i, 'id slot phải theo thứ tự 0..23');
    assert.ok(!ids.has(slot.id), 'id slot phải duy nhất');
    ids.add(slot.id);
    assert.equal(slot.ownerIndex, -1, 'ownerIndex ban đầu phải là -1');
    assert.ok(slot.col >= 0 && slot.col < map.cols && slot.row >= 0 && slot.row < map.rows, 'slot phải trong lưới');
    assert.ok(!manualCells.has(`${slot.col},${slot.row}`), 'slot không được nằm trên đường');
    const cellKey = `${slot.col},${slot.row}`;
    assert.ok(!slotCells.has(cellKey), 'slot không được trùng ô');
    slotCells.add(cellKey);
    let adjacent = false;
    for (let dr = -1; dr <= 1 && !adjacent; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dc === 0 && dr === 0) continue;
        if (manualCells.has(`${slot.col + dc},${slot.row + dr}`)) {
          adjacent = true;
          break;
        }
      }
    }
    assert.ok(adjacent, 'mọi slot phải kề đường');
    slotRows.add(slot.row);
    if (slot.row <= firstHalfEnd) firstHalfCount += 1;
    if (slot.row >= firstHalfEnd + 1) secondHalfCount += 1;
    map.cellToWorld(slot.col, slot.row, p);
    close(slot.x, p.x, `slot[${i}].x sai`);
    close(slot.z, p.z, `slot[${i}].z sai`);
  }
  assert.ok(slotRows.size >= 6, `slot phải trải ít nhất 6 hàng, hiện có ${slotRows.size}`);
  assert.ok(firstHalfCount >= 5, `phải có ít nhất 5 slot ở nửa đầu, hiện có ${firstHalfCount}`);
  assert.ok(secondHalfCount >= 5, `phải có ít nhất 5 slot ở nửa sau, hiện có ${secondHalfCount}`);

  const map2 = createMap();
  assert.deepEqual(map2.slots, map.slots, 'hai lần createMap phải cho slots y hệt');

  for (let row = 0; row < map.rows; row += 1) {
    for (let col = 0; col < map.cols; col += 1) {
      map.cellToWorld(col, row, p);
      map.cellToWorld(map.cols - 1 - col, map.rows - 1 - row, q);
      close(p.x, -q.x, `cellToWorld(${col},${row}).x phải đối xứng`);
      close(p.z, -q.z, `cellToWorld(${col},${row}).z phải đối xứng`);
    }
  }
  map.cellToWorld((map.cols - 1) / 2, (map.rows - 1) / 2, p);
  close(p.x, 0, 'tâm lưới phải ở gốc x');
  close(p.z, 0, 'tâm lưới phải ở gốc z');

  console.log('map.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
