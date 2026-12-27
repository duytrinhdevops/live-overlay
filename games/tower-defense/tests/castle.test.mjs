import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildCastle } from '../src/render/models/castle.js';

const EPS = 1e-5;
const COLORS = Object.freeze({
  stone: '#8c93a3',
  gold: '#ffc83d',
  goldLight: '#ffe79a',
  blue: '#3a8dff',
  crystal: '#4fd4ff',
  crystalCore: '#e6fbff',
});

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

function inspectGeometry(name, geometry) {
  assert.ok(geometry instanceof THREE.BufferGeometry, `${name} phải trả BufferGeometry`);
  assert.deepEqual(
    Object.keys(geometry.attributes).sort(),
    ['aPart', 'color', 'normal', 'position'],
    `${name}: chỉ được có position, normal, color, aPart`,
  );

  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const color = geometry.getAttribute('color');
  const aPart = geometry.getAttribute('aPart');
  assert.equal(normal.count, position.count, `${name}: normal.count phải khớp position.count`);
  assert.equal(color.count, position.count, `${name}: color.count phải khớp position.count`);
  assertFiniteAttribute(position, `${name}.position`);
  assertFiniteAttribute(normal, `${name}.normal`);
  assertFiniteAttribute(color, `${name}.color`);
  assert.equal(aPart.count, position.count, `${name}: aPart.count phải khớp position.count`);
  for (let i = 0; i < aPart.array.length; i += 1) {
    assert.equal(aPart.array[i], 0, `${name}: aPart[${i}] phải bằng 0`);
  }

  const triangles = position.count / 3;
  assert.ok(Number.isInteger(triangles), `${name}: số đỉnh phải chia hết cho 3`);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  assert.ok(box, `${name}: phải tính được bounding box`);
  for (const value of [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]) {
    assert.ok(Number.isFinite(value), `${name}: bounding box có toạ độ không hữu hạn`);
  }
  return { triangles, box };
}

function assertDeterministic(label, first, second) {
  for (const attributeName of ['position', 'normal', 'color']) {
    assert.deepEqual(
      first.getAttribute(attributeName).array,
      second.getAttribute(attributeName).array,
      `${label}.${attributeName} phải xác định giữa các lần gọi`,
    );
  }
}

try {
  const result = buildCastle();
  assert.deepEqual(Object.keys(result).sort(), ['body', 'crystal']);

  const body = inspectGeometry('body', result.body);
  const crystal = inspectGeometry('crystal', result.crystal);

  assert.ok(body.triangles >= 300 && body.triangles <= 1800,
    `body: số tam giác ${body.triangles} ngoài khoảng 300–1800`);
  assert.ok(crystal.triangles >= 20 && crystal.triangles <= 400,
    `crystal: số tam giác ${crystal.triangles} ngoài khoảng 20–400`);

  assert.ok(hasColor(result.body, COLORS.stone), 'body: thiếu màu tường đá xám');
  assert.ok(hasColor(result.body, COLORS.gold), 'body: thiếu màu vàng cổng/đai');
  assert.ok(hasColor(result.body, COLORS.goldLight), 'body: thiếu ô sáng vàng nhạt');
  assert.ok(hasColor(result.body, COLORS.blue), 'body: thiếu mái/cờ/biểu ngữ lam');
  assert.ok(hasColor(result.crystal, COLORS.crystal), 'crystal: thiếu pha lê xanh');
  assert.ok(hasColor(result.crystal, COLORS.crystalCore), 'crystal: thiếu lõi sáng');

  const bodyWidth = body.box.max.x - body.box.min.x;
  const bodyDepth = body.box.max.z - body.box.min.z;
  assert.ok(bodyWidth <= 3.4 + EPS, `body: rộng ${bodyWidth} vượt 3.4`);
  assert.ok(bodyDepth <= 3.0 + EPS, `body: sâu ${bodyDepth} vượt 3.0`);
  assert.ok(body.box.max.z > Math.abs(body.box.min.z), 'body: phải nhìn về phía +Z');

  const minY = Math.min(body.box.min.y, crystal.box.min.y);
  const maxY = Math.max(body.box.max.y, crystal.box.max.y);
  assert.ok(Math.abs(minY) <= 0.05, `tổng mô hình: minY phải xấp xỉ 0, đang là ${minY}`);
  assert.ok(maxY - minY >= 3.8 - EPS && maxY - minY <= 5.0 + EPS,
    `tổng mô hình: cao ${maxY - minY} ngoài khoảng 3.8–5.0`);
  assert.ok(crystal.box.max.y > body.box.max.y * 0.9,
    `crystal.maxY ${crystal.box.max.y} phải cao hơn 90% body.maxY ${body.box.max.y}`);

  const again = buildCastle();
  assertDeterministic('body', result.body, again.body);
  assertDeterministic('crystal', result.crystal, again.crystal);

  console.log('castle.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
