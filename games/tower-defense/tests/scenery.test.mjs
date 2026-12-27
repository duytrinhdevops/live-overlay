import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildTree, buildRock, buildFlowers, buildBush } from '../src/render/models/scenery.js';

const EPS = 1e-5;
const MAX_WIDTH = 1.6;
const MIN_Y_TOLERANCE = 0.05;
const MIN_TRIANGLES = 100;
const MAX_TRIANGLES = 1800;
const CENTER_TOLERANCE = 0.02;

const COLORS = Object.freeze({
  trunk: '#8a5a2b',
  leafDark: '#3f9a30',
  leaf: '#4fae3a',
  leafLight: '#6fd14a',
  rock: '#8c93a3',
  rockLight: '#b6bcc9',
  petalWhite: '#ffffff',
  petalYellow: '#ffe680',
  petalPink: '#ff8fb8',
  flowerCenter: '#ffc83d',
});

const TREE_COLORS = [COLORS.trunk, COLORS.leafDark, COLORS.leaf, COLORS.leafLight];
const ROCK_COLORS = [COLORS.rock, COLORS.rockLight, COLORS.leaf, COLORS.leafLight];
const FLOWER_COLORS = [
  COLORS.leafDark,
  COLORS.leaf,
  COLORS.leafLight,
  COLORS.petalWhite,
  COLORS.petalYellow,
  COLORS.petalPink,
  COLORS.flowerCenter,
];
const BUSH_COLORS = [COLORS.leafDark, COLORS.leaf, COLORS.leafLight];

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

function assertSameAttribute(actual, expected, label) {
  assert.equal(actual.count, expected.count, `${label}: số đỉnh phải bằng nhau`);
  assert.equal(actual.itemSize, expected.itemSize, `${label}: itemSize phải bằng nhau`);
  assert.equal(actual.array.length, expected.array.length, `${label}: độ dài mảng phải bằng nhau`);
  for (let i = 0; i < actual.array.length; i += 1) {
    assert.equal(actual.array[i], expected.array[i], `${label}: giá trị tại ${i} phải bằng nhau`);
  }
}

function assertDeterministic(name, geometry, buildAgain) {
  const again = buildAgain();
  for (const attributeName of ['position', 'normal', 'color']) {
    assertSameAttribute(
      again.getAttribute(attributeName),
      geometry.getAttribute(attributeName),
      `${name}.${attributeName}`,
    );
  }
}

function inspectModel(name, geometry, { minHeight, maxHeight, requiredColors }) {
  assert.ok(geometry instanceof THREE.BufferGeometry, `${name}: phải trả BufferGeometry`);
  assert.deepEqual(
    Object.keys(geometry.attributes).sort(),
    ['aPart', 'color', 'normal', 'position'],
    `${name}: chỉ được có position, normal, color, aPart`,
  );

  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const color = geometry.getAttribute('color');
  const aPart = geometry.getAttribute('aPart');
  assert.equal(position.itemSize, 3, `${name}: position.itemSize phải là 3`);
  assert.equal(normal.itemSize, 3, `${name}: normal.itemSize phải là 3`);
  assert.equal(color.itemSize, 3, `${name}: color.itemSize phải là 3`);
  assert.equal(normal.count, position.count, `${name}: normal.count phải khớp position.count`);
  assert.equal(color.count, position.count, `${name}: color.count phải khớp position.count`);
  assert.equal(aPart.count, position.count, `${name}: aPart.count phải khớp position.count`);
  assert.equal(normal.array.length, position.array.length, `${name}: độ dài normal phải khớp position`);
  assert.equal(color.array.length, position.array.length, `${name}: độ dài color phải khớp position`);
  assert.equal(position.count % 3, 0, `${name}: số đỉnh phải chia hết cho 3`);
  assertFiniteAttribute(position, `${name}.position`);
  assertFiniteAttribute(normal, `${name}.normal`);
  assertFiniteAttribute(color, `${name}.color`);
  for (let i = 0; i < aPart.array.length; i += 1) {
    assert.equal(aPart.array[i], 0, `${name}: aPart[${i}] phải bằng 0`);
  }

  const triangles = position.count / 3;
  assert.ok(
    triangles > MIN_TRIANGLES && triangles < MAX_TRIANGLES,
    `${name}: số tam giác ${triangles} ngoài khoảng (${MIN_TRIANGLES}, ${MAX_TRIANGLES})`,
  );

  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  assert.ok(box, `${name}: phải tính được bounding box`);
  for (const value of [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]) {
    assert.ok(Number.isFinite(value), `${name}: bounding box có toạ độ không hữu hạn`);
  }

  assert.ok(Math.abs(box.min.y) <= MIN_Y_TOLERANCE, `${name}: minY phải xấp xỉ 0, nhận ${box.min.y}`);
  assert.ok(
    Math.abs((box.min.x + box.max.x) * 0.5) <= CENTER_TOLERANCE,
    `${name}: gốc X phải ở giữa đáy`,
  );
  assert.ok(
    Math.abs((box.min.z + box.max.z) * 0.5) <= CENTER_TOLERANCE,
    `${name}: gốc Z phải ở giữa đáy`,
  );

  const widthX = box.max.x - box.min.x;
  const widthZ = box.max.z - box.min.z;
  const height = box.max.y - box.min.y;
  assert.ok(widthX <= MAX_WIDTH + EPS, `${name}: rộng X ${widthX} vượt ${MAX_WIDTH}`);
  assert.ok(widthZ <= MAX_WIDTH + EPS, `${name}: rộng Z ${widthZ} vượt ${MAX_WIDTH}`);
  assert.ok(height > 0, `${name}: chiều cao phải lớn hơn 0`);
  assert.ok(
    height >= minHeight - EPS && height <= maxHeight + EPS,
    `${name}: cao ${height} ngoài khoảng ${minHeight}–${maxHeight}`,
  );

  for (const hex of requiredColors) {
    assert.ok(hasColor(geometry, hex), `${name}: thiếu màu ${hex}`);
  }

  return { positionCount: position.count, triangles, box };
}

try {
  const treeHeights = { min: 1.6, max: 2.6 };
  const trees = [0, 1, 2].map((variant) => buildTree(variant));
  const treeStats = trees.map((geometry, variant) => inspectModel(
    `Cây biến thể ${variant}`,
    geometry,
    { minHeight: treeHeights.min, maxHeight: treeHeights.max, requiredColors: TREE_COLORS },
  ));

  trees.forEach((geometry, variant) => {
    assertDeterministic(`Cây biến thể ${variant}`, geometry, () => buildTree(variant));
  });

  const treeCounts = treeStats.map((stats) => stats.positionCount);
  assert.ok(
    new Set(treeCounts).size > 1,
    `Ba biến thể cây phải khác nhau, số đỉnh nhận được: ${treeCounts.join(', ')}`,
  );
  for (const [input, reference] of [[3, 0], [4, 1], [5, 2]]) {
    assert.equal(
      buildTree(input).getAttribute('position').count,
      treeCounts[reference],
      `buildTree(${input}) phải lấy modulo 3 về biến thể ${reference}`,
    );
  }
  for (const input of [-1, -4, 99, NaN, Infinity, undefined, null, 'cây']) {
    let geometry = null;
    assert.doesNotThrow(() => { geometry = buildTree(input); }, `buildTree(${String(input)}) không được ném`);
    inspectModel(
      `Cây biến thể lạ ${String(input)}`,
      geometry,
      { minHeight: treeHeights.min, maxHeight: treeHeights.max, requiredColors: TREE_COLORS },
    );
  }

  const rocks = [0, 1].map((variant) => buildRock(variant));
  rocks.forEach((geometry, variant) => {
    inspectModel(
      `Đá biến thể ${variant}`,
      geometry,
      { minHeight: 0.4, maxHeight: 0.9, requiredColors: ROCK_COLORS },
    );
    assertDeterministic(`Đá biến thể ${variant}`, geometry, () => buildRock(variant));
  });
  for (const input of [-1, 7, NaN, undefined, null, 'đá']) {
    let geometry = null;
    assert.doesNotThrow(() => { geometry = buildRock(input); }, `buildRock(${String(input)}) không được ném`);
    inspectModel(
      `Đá biến thể lạ ${String(input)}`,
      geometry,
      { minHeight: 0.4, maxHeight: 0.9, requiredColors: ROCK_COLORS },
    );
  }

  const flowers = buildFlowers();
  inspectModel(
    'Bụi hoa',
    flowers,
    { minHeight: 0, maxHeight: 0.35, requiredColors: FLOWER_COLORS },
  );
  assertDeterministic('Bụi hoa', flowers, buildFlowers);

  const bush = buildBush();
  inspectModel('Bụi cỏ', bush, { minHeight: 0, maxHeight: 0.6, requiredColors: BUSH_COLORS });
  assertDeterministic('Bụi cỏ', bush, buildBush);

  console.log('scenery: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
