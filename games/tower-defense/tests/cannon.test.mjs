import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildCannonTower } from '../src/render/models/cannon.js';
import { RIGS, TPART } from '../src/render/rig.js';

const EPS = 1e-5;
const COLORS = Object.freeze({
  stone: '#8c93a3',
  wood: '#a8672b',
  iron: '#2c303a',
  barrel: '#3a3d48',
  rim: '#1f2128',
  red: '#e63b3b',
  gold: '#ffc83d',
});
const BASE_COLORS = [COLORS.stone, COLORS.wood, COLORS.iron, COLORS.barrel, COLORS.rim];
const REQUIRED_COLORS = [
  BASE_COLORS,
  [...BASE_COLORS, COLORS.red],
  [...BASE_COLORS, COLORS.red, COLORS.gold],
];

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

function inspectModel(name, geometry, requiredColors) {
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
  assert.ok(triangles > 100 && triangles < 1800, `${name}: số tam giác ${triangles} ngoài khoảng (100, 1800)`);

  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  assert.ok(box, `${name}: phải tính được bounding box`);
  for (const value of [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]) {
    assert.ok(Number.isFinite(value), `${name}: bounding box có toạ độ không hữu hạn`);
  }
  assert.ok(Math.abs(box.min.y) <= 0.02, `${name}: minY phải xấp xỉ 0, đang là ${box.min.y}`);

  const widthX = box.max.x - box.min.x;
  const widthZ = box.max.z - box.min.z;
  const height = box.max.y - box.min.y;
  assert.ok(widthX <= 1.6 + EPS, `${name}: rộng X ${widthX} vượt 1.6`);
  assert.ok(widthZ <= 1.6 + EPS, `${name}: rộng Z ${widthZ} vượt 1.6`);
  assert.ok(height >= 1.5 - EPS && height <= 2.0 + EPS, `${name}: cao ${height} ngoài khoảng 1.5–2.0`);
  assert.ok(box.max.z > Math.abs(box.min.z), `${name}: phải nhìn về phía +Z`);

  const parts = [...geometryPartSet(geometry)].sort((a, b) => a - b);
  assert.deepEqual(parts, [TPART.BASE, TPART.RECOIL], `${name}: phải có đúng part 0 và part 1`);
  const recoilBounds = partBounds(geometry, TPART.RECOIL);
  assert.ok(recoilBounds.found, `${name}: part 1 (nòng) phải có đỉnh`);
  const pivot = RIGS.cannon.pivots[TPART.RECOIL];
  assert.ok(
    recoilBounds.min.x <= pivot[0] + EPS && recoilBounds.max.x >= pivot[0] - EPS
      && recoilBounds.min.y <= pivot[1] + EPS && recoilBounds.max.y >= pivot[1] - EPS
      && recoilBounds.min.z <= pivot[2] + EPS && recoilBounds.max.z >= pivot[2] - EPS,
    `${name}: part 1 phải chứa pivot giật lùi (${pivot.join(', ')})`,
  );

  for (const hex of requiredColors) {
    assert.ok(hasColor(geometry, hex), `${name}: thiếu màu ${hex}`);
  }

  return { triangles, vertices: position.count };
}

try {
  const models = [0, 1, 2].map((tier) => {
    const geometry = buildCannonTower(tier);
    return { geometry, ...inspectModel(`Cannon bậc ${tier}`, geometry, REQUIRED_COLORS[tier]) };
  });

  assert.ok(!hasColor(models[0].geometry, COLORS.red), 'Bậc 0 không có đai/khiên đỏ');
  assert.ok(!hasColor(models[0].geometry, COLORS.gold), 'Bậc 0 không có chi tiết vàng');
  assert.ok(hasColor(models[1].geometry, COLORS.red), 'Bậc 1 phải có chi tiết đỏ');
  assert.ok(!hasColor(models[1].geometry, COLORS.gold), 'Bậc 1 không có chi tiết vàng');
  assert.ok(hasColor(models[2].geometry, COLORS.gold), 'Bậc 2 phải có chi tiết vàng');

  assert.ok(
    models[0].vertices < models[1].vertices && models[1].vertices < models[2].vertices,
    `Số đỉnh ba bậc phải tăng nghiêm ngặt: ${models.map((model) => model.vertices).join(' < ')}`,
  );

  for (const tier of [0, 1, 2]) {
    const first = models[tier].geometry.getAttribute('position').count;
    const second = buildCannonTower(tier).getAttribute('position').count;
    assert.equal(second, first, `Cannon bậc ${tier} phải xác định giữa các lần gọi`);
  }

  assert.equal(
    buildCannonTower(-5).getAttribute('position').count,
    models[0].vertices,
    'Tier Âm phải kẹp về bậc 0',
  );
  assert.equal(
    buildCannonTower(3).getAttribute('position').count,
    models[2].vertices,
    'Tier lớn hơn 2 phải kẹp về bậc 2',
  );
  assert.doesNotThrow(() => buildCannonTower(99), 'Tier ngoài khoảng không được ném');
  assert.doesNotThrow(() => buildCannonTower(-99), 'Tier ngoài khoảng không được ném');
  assert.doesNotThrow(() => buildCannonTower(NaN), 'Tier không hợp lệ không được ném');

  console.log('cannon.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
