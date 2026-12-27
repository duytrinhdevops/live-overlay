import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PART } from '../src/render/rig.js';
import { buildOrc, buildBoss } from '../src/render/models/bigEnemies.js';

const EPS = 1e-5;
const ORC_COLORS = ['#7ccf3f', '#aab4c8', '#a8672b', '#d5dbe8', '#ffd23f', '#f5f0dd', '#8a5a2b', '#ffffff', '#15151d'];
const BOSS_COLORS = ['#9a55e8', '#ffffff', '#ffd23f', '#e0303a', '#35e0ff', '#b8c0d0', '#a8672b', '#8a5a2b', '#f5f0dd', '#ff3344', '#15151d'];
const ORC_PARTS = [PART.BODY, PART.LEG_L, PART.LEG_R, PART.ARM_L, PART.ARM_R, PART.HEAD];
const BOSS_PARTS = [...ORC_PARTS, PART.EXTRA];

function assertFiniteAttribute(attribute, label) {
  const values = attribute.array;
  for (let i = 0; i < values.length; i += 1) {
    assert.ok(Number.isFinite(values[i]), `${label} có giá trị không hữu hạn tại ${i}`);
  }
}

function hasColor(geometry, hex) {
  const target = new THREE.Color(hex);
  const colors = geometry.getAttribute('color').array;
  for (let i = 0; i < colors.length; i += 3) {
    if (
      Math.abs(colors[i] - target.r) <= EPS
      && Math.abs(colors[i + 1] - target.g) <= EPS
      && Math.abs(colors[i + 2] - target.b) <= EPS
    ) return true;
  }
  return false;
}

function hasPartColor(geometry, partId, hex) {
  const target = new THREE.Color(hex);
  const colors = geometry.getAttribute('color');
  const parts = geometry.getAttribute('aPart');
  for (let i = 0; i < parts.count; i += 1) {
    if (Math.abs(parts.getX(i) - partId) > EPS) continue;
    if (
      Math.abs(colors.getX(i) - target.r) <= EPS
      && Math.abs(colors.getY(i) - target.g) <= EPS
      && Math.abs(colors.getZ(i) - target.b) <= EPS
    ) return true;
  }
  return false;
}

function collectPartColorBounds(geometry, partId, hex) {
  const target = new THREE.Color(hex);
  const position = geometry.getAttribute('position');
  const colors = geometry.getAttribute('color');
  const parts = geometry.getAttribute('aPart');
  const entry = {
    minX: Infinity, maxX: -Infinity,
    minY: Infinity, maxY: -Infinity,
    minZ: Infinity, maxZ: -Infinity,
    count: 0,
  };
  for (let i = 0; i < parts.count; i += 1) {
    if (Math.abs(parts.getX(i) - partId) > EPS) continue;
    if (
      Math.abs(colors.getX(i) - target.r) > EPS
      || Math.abs(colors.getY(i) - target.g) > EPS
      || Math.abs(colors.getZ(i) - target.b) > EPS
    ) continue;
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    if (x < entry.minX) entry.minX = x;
    if (x > entry.maxX) entry.maxX = x;
    if (y < entry.minY) entry.minY = y;
    if (y > entry.maxY) entry.maxY = y;
    if (z < entry.minZ) entry.minZ = z;
    if (z > entry.maxZ) entry.maxZ = z;
    entry.count += 1;
  }
  return entry;
}

function close(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) <= EPS, `${label}: nhận ${actual}, cần ${expected}`);
}

function collectPartBounds(geometry) {
  const position = geometry.getAttribute('position');
  const parts = geometry.getAttribute('aPart');
  const bounds = new Map();
  for (let i = 0; i < parts.count; i += 1) {
    const id = parts.getX(i);
    assert.ok(Number.isInteger(id), `aPart phải là số nguyên, nhận ${id}`);
    assert.ok(id >= PART.BODY && id <= PART.EXTRA, `aPart ${id} ngoài phạm vi`);
    let entry = bounds.get(id);
    if (!entry) {
      entry = {
        minX: Infinity, maxX: -Infinity,
        minY: Infinity, maxY: -Infinity,
        minZ: Infinity, maxZ: -Infinity,
        count: 0,
      };
      bounds.set(id, entry);
    }
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    if (x < entry.minX) entry.minX = x;
    if (x > entry.maxX) entry.maxX = x;
    if (y < entry.minY) entry.minY = y;
    if (y > entry.maxY) entry.maxY = y;
    if (z < entry.minZ) entry.minZ = z;
    if (z > entry.maxZ) entry.maxZ = z;
    entry.count += 1;
  }
  return bounds;
}

function inspectModel(name, geometry, maxWidth, maxTriangles, requiredColors, requiredParts) {
  assert.ok(geometry instanceof THREE.BufferGeometry, `${name} phải trả BufferGeometry`);
  assert.deepEqual(Object.keys(geometry.attributes).sort(), ['aPart', 'color', 'normal', 'position']);

  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const color = geometry.getAttribute('color');
  const part = geometry.getAttribute('aPart');
  assert.equal(part.itemSize, 1, `${name}: aPart phải là thuộc tính vô hướng`);
  assert.equal(normal.count, position.count, `${name}: normal.count phải khớp position.count`);
  assert.equal(color.count, position.count, `${name}: color.count phải khớp position.count`);
  assert.equal(part.count, position.count, `${name}: aPart.count phải khớp position.count`);
  assertFiniteAttribute(position, `${name}.position`);
  assertFiniteAttribute(normal, `${name}.normal`);
  assertFiniteAttribute(color, `${name}.color`);
  assertFiniteAttribute(part, `${name}.aPart`);

  const triangles = position.count / 3;
  assert.ok(Number.isInteger(triangles), `${name}: số đỉnh phải chia hết cho 3`);
  assert.ok(triangles > 100 && triangles < maxTriangles, `${name}: số tam giác ${triangles} ngoài ngân sách < ${maxTriangles}`);

  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  assert.ok(box, `${name}: phải tính được bounding box`);
  for (const value of [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]) {
    assert.ok(Number.isFinite(value), `${name}: bounding box có tọa độ không hữu hạn`);
  }
  assert.ok(Math.abs(box.min.y) <= 0.01, `${name}: minY ${box.min.y} phải xấp xỉ 0`);

  const widthX = box.max.x - box.min.x;
  const widthZ = box.max.z - box.min.z;
  const height = box.max.y - box.min.y;
  assert.ok(widthX <= maxWidth + EPS, `${name}: rộng X ${widthX} vượt ${maxWidth}`);
  assert.ok(widthZ <= maxWidth + EPS, `${name}: rộng Z ${widthZ} vượt ${maxWidth}`);
  assert.ok(height >= 0.9 - EPS && height <= 1.15 + EPS, `${name}: cao ${height} ngoài khoảng 0.9–1.15`);

  for (const hex of requiredColors) {
    assert.ok(hasColor(geometry, hex), `${name}: thiếu màu ${hex}`);
  }

  const bounds = collectPartBounds(geometry);
  for (const partId of requiredParts) {
    const entry = bounds.get(partId);
    assert.ok(entry && entry.count > 0, `${name}: thiếu part ${partId}`);
  }

  const armRight = bounds.get(PART.ARM_R);
  let maxPartX = -Infinity;
  for (const entry of bounds.values()) maxPartX = Math.max(maxPartX, entry.maxX);
  assert.ok(Math.abs(armRight.maxX - box.max.x) <= EPS, `${name}: vũ khí trong ARM_R phải đạt x lớn nhất mô hình`);
  assert.ok(Math.abs(armRight.maxX - maxPartX) <= EPS, `${name}: part 4 phải có x lớn nhất`);

  return triangles;
}

try {
  const orc = buildOrc();
  const boss = buildBoss();
  const orcTriangles = inspectModel('Orc', orc, 1.2, 1800, ORC_COLORS, ORC_PARTS);
  const bossTriangles = inspectModel('Boss', boss, 1.4, 2600, BOSS_COLORS, BOSS_PARTS);

  assert.ok(hasPartColor(orc, PART.HEAD, '#7ccf3f'), 'Orc: đầu phải có da sáng');
  assert.ok(hasPartColor(orc, PART.HEAD, '#ffffff'), 'Orc: mặt phải có lòng trắng mắt');
  assert.ok(hasPartColor(orc, PART.HEAD, '#f5f0dd'), 'Orc: mặt phải có nanh ngà');
  assert.ok(hasPartColor(orc, PART.ARM_R, '#a8672b'), 'Orc: rìu trong ARM_R phải có cán gỗ');
  assert.ok(hasPartColor(orc, PART.ARM_R, '#d5dbe8'), 'Orc: rìu trong ARM_R phải có lưỡi sáng');
  assert.ok(hasPartColor(boss, PART.HEAD, '#9a55e8'), 'Boss: đầu phải có da tím sáng');
  assert.ok(hasPartColor(boss, PART.HEAD, '#ffffff'), 'Boss: đầu phải có râu tóc trắng');
  assert.ok(hasPartColor(boss, PART.HEAD, '#35e0ff'), 'Boss: con ngươi phải màu xanh sáng');
  assert.ok(hasPartColor(boss, PART.ARM_R, '#a8672b'), 'Boss: búa trong ARM_R phải có cán gỗ');
  assert.ok(hasPartColor(boss, PART.ARM_R, '#b8c0d0'), 'Boss: búa trong ARM_R phải có đầu xám sáng');
  assert.ok(hasPartColor(boss, PART.EXTRA, '#e0303a'), 'Boss: áo choàng part 6 phải có màu đỏ');

  const helmetBounds = collectPartColorBounds(orc, PART.HEAD, '#aab4c8');
  assert.ok(helmetBounds.count > 0, 'Orc: phải có mũ sắt');
  assert.ok(helmetBounds.minY >= 0.86 - EPS, 'Orc: đáy mũ không được thấp hơn y=0.86');

  const chestBounds = collectPartColorBounds(orc, PART.BODY, '#aab4c8');
  close(chestBounds.maxX - chestBounds.minX, 0.26, 'Orc: chiều rộng giáp ngực');
  close(chestBounds.maxY - chestBounds.minY, 0.16, 'Orc: chiều cao giáp ngực');
  close(chestBounds.maxZ - chestBounds.minZ, 0.06, 'Orc: độ dày giáp ngực');
  close((chestBounds.minZ + chestBounds.maxZ) * 0.5, 0.22, 'Orc: vị trí z giáp ngực');

  const bladeBounds = collectPartColorBounds(orc, PART.ARM_R, '#d5dbe8');
  close(bladeBounds.maxX - bladeBounds.minX, 0.26, 'Orc: chiều rộng lưỡi rìu');
  close(bladeBounds.maxY - bladeBounds.minY, 0.24, 'Orc: chiều cao lưỡi rìu');
  close(bladeBounds.maxZ - bladeBounds.minZ, 0.05, 'Orc: độ dày lưỡi rìu');
  assert.ok(bladeBounds.minX >= 0.45 - EPS, 'Orc: lưỡi rìu phải nằm ở phía x >= 0.45');

  const hammerBounds = collectPartColorBounds(boss, PART.ARM_R, '#b8c0d0');
  close(hammerBounds.maxX - hammerBounds.minX, 0.30, 'Boss: chiều rộng đầu búa');
  close(hammerBounds.maxY - hammerBounds.minY, 0.22, 'Boss: chiều cao đầu búa');
  close(hammerBounds.maxZ - hammerBounds.minZ, 0.22, 'Boss: độ dày đầu búa');
  assert.ok(hammerBounds.minX >= 0.45 - EPS, 'Boss: đầu búa phải nằm ở phía x >= 0.45');

  const bossBounds = collectPartBounds(boss);
  const cloakBounds = bossBounds.get(PART.EXTRA);
  close(cloakBounds.maxX - cloakBounds.minX, 0.70, 'Boss: chiều rộng áo choàng');
  close(cloakBounds.minY, 0.15, 'Boss: đáy áo choàng');
  close(cloakBounds.maxY, 0.68, 'Boss: đỉnh áo choàng');
  close((cloakBounds.minZ + cloakBounds.maxZ) * 0.5, -0.26, 'Boss: vị trí z áo choàng');

  assert.ok(bossTriangles > orcTriangles, 'Boss phải nhiều tam giác hơn Orc');
  assert.equal(buildOrc().getAttribute('position').count, orc.getAttribute('position').count, 'Orc phải xác định');
  assert.equal(buildBoss().getAttribute('position').count, boss.getAttribute('position').count, 'Boss phải xác định');

  console.log('bigEnemies.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
