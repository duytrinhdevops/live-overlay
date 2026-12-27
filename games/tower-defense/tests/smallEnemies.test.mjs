import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildSlime, buildGoblin } from '../src/render/models/smallEnemies.js';
import { PART, RIGS } from '../src/render/rig.js';

const EPS = 1e-5;
const SLIME_COLORS = ['#8ee03c', '#d2ff8a', '#ffffff', '#24331c', '#ff7aa8'];
const GOBLIN_COLORS = ['#8ee03c', '#ff3b3b', '#e3e9f5', '#8a5a2b', '#ffc83d', '#6b4628', '#fff2a8', '#f5f0dd', '#5a9a3a'];
const SLIME_BUDGET = 1000;
const GOBLIN_BUDGET = 1800;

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

function countFrontBack(geometry) {
  const positions = geometry.getAttribute('position');
  let front = 0;
  let back = 0;
  for (let i = 0; i < positions.count; i += 1) {
    const z = positions.getZ(i);
    if (z > 0.1) front += 1;
    if (z < -0.1) back += 1;
  }
  return { front, back };
}

function geometryPartSet(geometry) {
  const parts = geometry.getAttribute('aPart');
  const values = new Set();
  for (let i = 0; i < parts.count; i += 1) values.add(parts.getX(i));
  return values;
}

function partBounds(geometry, partId) {
  const positions = geometry.getAttribute('position');
  const parts = geometry.getAttribute('aPart');
  const bounds = {
    found: false,
    min: { x: Infinity, y: Infinity, z: Infinity },
    max: { x: -Infinity, y: -Infinity, z: -Infinity },
  };
  for (let i = 0; i < positions.count; i += 1) {
    if (parts.getX(i) !== partId) continue;
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    bounds.found = true;
    bounds.min.x = Math.min(bounds.min.x, x);
    bounds.min.y = Math.min(bounds.min.y, y);
    bounds.min.z = Math.min(bounds.min.z, z);
    bounds.max.x = Math.max(bounds.max.x, x);
    bounds.max.y = Math.max(bounds.max.y, y);
    bounds.max.z = Math.max(bounds.max.z, z);
  }
  return bounds;
}

function assertContainsPivot(bounds, pivot, label) {
  assert.ok(bounds.found, `${label}: phải có đỉnh thuộc part`);
  assert.ok(
    bounds.min.x <= pivot[0] + EPS && bounds.max.x >= pivot[0] - EPS
      && bounds.min.y <= pivot[1] + EPS && bounds.max.y >= pivot[1] - EPS
      && bounds.min.z <= pivot[2] + EPS && bounds.max.z >= pivot[2] - EPS,
    `${label}: bounding box part phải chứa pivot (${pivot.join(', ')})`,
  );
}

function inspectModel(name, geometry, requiredColors, triangleBudget) {
  assert.ok(geometry instanceof THREE.BufferGeometry, `${name} phải trả BufferGeometry`);
  assert.deepEqual(Object.keys(geometry.attributes).sort(), ['aPart', 'color', 'normal', 'position']);

  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const color = geometry.getAttribute('color');
  const aPart = geometry.getAttribute('aPart');
  assert.equal(normal.count, position.count, `${name}: normal.count phải khớp position.count`);
  assert.equal(color.count, position.count, `${name}: color.count phải khớp position.count`);
  assert.equal(aPart.count, position.count, `${name}: aPart.count phải khớp position.count`);
  assert.equal(aPart.itemSize, 1, `${name}: aPart phải là thuộc tính vô hướng`);
  assertFiniteAttribute(position, `${name}.position`);
  assertFiniteAttribute(normal, `${name}.normal`);
  assertFiniteAttribute(color, `${name}.color`);
  assertFiniteAttribute(aPart, `${name}.aPart`);

  const triangles = position.count / 3;
  assert.ok(Number.isInteger(triangles), `${name}: số đỉnh phải chia hết cho 3`);
  assert.ok(triangles > 100 && triangles < triangleBudget, `${name}: số tam giác ${triangles} ngoài khoảng (100, ${triangleBudget})`);

  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  assert.ok(box, `${name}: phải tính được bounding box`);
  for (const value of [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]) {
    assert.ok(Number.isFinite(value), `${name}: bounding box có tọa độ không hữu hạn`);
  }
  assert.ok(Math.abs(box.min.y) <= 0.02, `${name}: minY phải xấp xỉ 0, đang là ${box.min.y}`);

  const widthX = box.max.x - box.min.x;
  const widthZ = box.max.z - box.min.z;
  const height = box.max.y - box.min.y;
  assert.ok(widthX <= 1 + EPS, `${name}: rộng X ${widthX} vượt 1.0`);
  assert.ok(widthZ <= 1 + EPS, `${name}: rộng Z ${widthZ} vượt 1.0`);
  assert.ok(height >= 0.9 - EPS && height <= 1.15 + EPS, `${name}: cao ${height} ngoài khoảng 0.9–1.15`);

  for (const hex of requiredColors) {
    assert.ok(hasColor(geometry, hex), `${name}: thiếu màu ${hex}`);
  }

  const { front, back } = countFrontBack(geometry);
  assert.ok(front > back, `${name}: mặt trước +Z phải nhiều đỉnh hơn (${front} so với ${back})`);

  return triangles;
}

try {
  const slime = buildSlime();
  const goblin = buildGoblin();
  const slimeTriangles = inspectModel('Slime', slime, SLIME_COLORS, SLIME_BUDGET);
  const goblinTriangles = inspectModel('Goblin', goblin, GOBLIN_COLORS, GOBLIN_BUDGET);

  const slimeParts = [...geometryPartSet(slime)];
  assert.deepEqual(slimeParts, [PART.BODY], 'Slime phải dùng toàn bộ aPart=0 để nén-giãn toàn thân');

  const goblinParts = [...geometryPartSet(goblin)].sort((a, b) => a - b);
  assert.deepEqual(
    goblinParts,
    [PART.BODY, PART.LEG_L, PART.LEG_R, PART.ARM_L, PART.ARM_R, PART.HEAD],
    'Goblin phải có đủ các part 0, 1, 2, 3, 4, 5',
  );

  const pivots = RIGS.goblin.pivots;
  const leftLeg = partBounds(goblin, PART.LEG_L);
  const rightLeg = partBounds(goblin, PART.LEG_R);
  assert.ok(leftLeg.found && leftLeg.max.x < 0, 'Chân trái phải nằm ở x<0 theo bounding box part');
  assert.ok(rightLeg.found && rightLeg.min.x > 0, 'Chân phải phải nằm ở x>0 theo bounding box part');
  assertContainsPivot(leftLeg, pivots[PART.LEG_L], 'Chân trái');
  assertContainsPivot(rightLeg, pivots[PART.LEG_R], 'Chân phải');

  const leftArm = partBounds(goblin, PART.ARM_L);
  const rightArm = partBounds(goblin, PART.ARM_R);
  assert.ok(leftArm.found && leftArm.max.x < 0, 'Tay trái phải nằm ở x<0');
  assert.ok(rightArm.found && rightArm.min.x > 0, 'Tay phải và dao phải nằm ở x>0');
  assertContainsPivot(leftArm, pivots[PART.ARM_L], 'Tay trái');
  assertContainsPivot(rightArm, pivots[PART.ARM_R], 'Tay phải');
  assertContainsPivot(partBounds(goblin, PART.HEAD), pivots[PART.HEAD], 'Đầu');

  const goblinBox = goblin.boundingBox;
  const goblinHeight = goblinBox.max.y - goblinBox.min.y;
  const headBounds = partBounds(goblin, PART.HEAD);
  const bodyBounds = partBounds(goblin, PART.BODY);
  const headRatio = (headBounds.max.y - headBounds.min.y) / goblinHeight;
  assert.ok(headRatio >= 0.48 && headRatio <= 0.58, `Đầu Goblin phải to, chiếm ≈50% chiều cao, đang là ${headRatio}`);
  assert.ok(
    headBounds.max.x - headBounds.min.x > bodyBounds.max.x - bodyBounds.min.x,
    'Đầu Goblin phải to/rộng hơn thân',
  );

  assert.ok(slimeTriangles < goblinTriangles, 'Slime phải ít tam giác hơn Goblin');
  assert.equal(buildSlime().getAttribute('position').count, slime.getAttribute('position').count, 'Slime phải xác định');
  assert.equal(buildGoblin().getAttribute('position').count, goblin.getAttribute('position').count, 'Goblin phải xác định');

  console.log('smallEnemies.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
