import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildIceTower } from '../src/render/models/iceTower.js';
import { TPART } from '../src/render/rig.js';

const EPS = 1e-5;
const MIN_TRIANGLES = 100;
const MAX_TRIANGLES = 1500;
const MAX_WIDTH = 1.6;
const MIN_HEIGHT = 1.7;
const MAX_HEIGHT = 2.6;
const MIN_Y_TOLERANCE = 0.05;
const BASE_COLORS = Object.freeze(['#8c93a3', '#6fd14a', '#5cbf3e', '#ffffff']);
const CRYSTAL_COLORS = Object.freeze([
  '#4fd4ff', '#7fe4ff', '#e6fbff',
  '#d8fbff', '#35d0ff', '#9ff0ff',
]);
const GOLD_COLOR = '#ffc83d';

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

function inspectPart(geometry, partId) {
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  const parts = geometry.getAttribute('aPart');
  const box = {
    minX: Infinity,
    minY: Infinity,
    minZ: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
    maxZ: -Infinity,
  };
  let count = 0;
  let blueDominant = 0;
  for (let i = 0; i < position.count; i += 1) {
    if (Math.abs(parts.getX(i) - partId) > EPS) continue;
    count += 1;
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    if (x < box.minX) box.minX = x;
    if (x > box.maxX) box.maxX = x;
    if (y < box.minY) box.minY = y;
    if (y > box.maxY) box.maxY = y;
    if (z < box.minZ) box.minZ = z;
    if (z > box.maxZ) box.maxZ = z;

    if (partId === TPART.PULSE) {
      const red = color.getX(i);
      const blue = color.getZ(i);
      assert.ok(
        blue + EPS >= red,
        `Pha lê tại đỉnh ${i}: kênh xanh dương ${blue} không được nhỏ hơn kênh đỏ ${red}`,
      );
      assert.ok(blue >= 0.5, `Pha lê tại đỉnh ${i}: màu phải sáng (blue=${blue})`);
      if (blue > red + EPS) blueDominant += 1;
    }
  }
  assert.ok(count > 0, `Phải có đỉnh thuộc part ${partId}`);
  if (partId === TPART.PULSE) {
    assert.ok(blueDominant > count / 2, 'Đa số đỉnh pha lê phải ngả xanh dương');
  }
  return { count, box };
}

function inspectModel(name, geometry, tier) {
  assert.ok(geometry instanceof THREE.BufferGeometry, `${name} phải trả BufferGeometry`);
  assert.deepEqual(
    Object.keys(geometry.attributes).sort(),
    ['aPart', 'color', 'normal', 'position'],
    `${name}: phải có đủ thuộc tính aPart, color, normal, position`,
  );

  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const color = geometry.getAttribute('color');
  const parts = geometry.getAttribute('aPart');
  assert.equal(normal.count, position.count, `${name}: normal.count phải khớp position.count`);
  assert.equal(color.count, position.count, `${name}: color.count phải khớp position.count`);
  assert.equal(parts.count, position.count, `${name}: aPart.count phải khớp position.count`);
  assert.equal(parts.itemSize, 1, `${name}: aPart.itemSize phải là 1`);
  assert.equal(position.count % 3, 0, `${name}: số đỉnh phải chia hết cho 3`);
  assertFiniteAttribute(position, `${name}.position`);
  assertFiniteAttribute(normal, `${name}.normal`);
  assertFiniteAttribute(color, `${name}.color`);
  assertFiniteAttribute(parts, `${name}.aPart`);

  for (let i = 0; i < parts.count; i += 1) {
    const part = parts.getX(i);
    assert.ok(
      part === TPART.BASE || part === TPART.PULSE,
      `${name}: part ${part} phải là bệ/khiên (0) hoặc cụm pha lê (2)`,
    );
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

  const widthX = box.max.x - box.min.x;
  const widthZ = box.max.z - box.min.z;
  const height = box.max.y - box.min.y;
  assert.ok(widthX <= MAX_WIDTH + EPS, `${name}: rộng X ${widthX} vượt ${MAX_WIDTH}`);
  assert.ok(widthZ <= MAX_WIDTH + EPS, `${name}: rộng Z ${widthZ} vượt ${MAX_WIDTH}`);
  assert.ok(
    height >= MIN_HEIGHT - EPS && height <= MAX_HEIGHT + EPS,
    `${name}: cao ${height} ngoài khoảng ${MIN_HEIGHT}–${MAX_HEIGHT}`,
  );

  for (const hex of [...BASE_COLORS, ...CRYSTAL_COLORS]) {
    assert.ok(hasColor(geometry, hex), `${name}: thiếu màu ${hex}`);
  }
  if (tier === 2) {
    assert.ok(hasColor(geometry, GOLD_COLOR), `${name}: thiếu viền vàng ${GOLD_COLOR}`);
  }

  const base = inspectPart(geometry, TPART.BASE);
  const crystal = inspectPart(geometry, TPART.PULSE);
  let pulseTriangles = 0;
  for (let i = 0; i < position.count; i += 3) {
    if (Math.abs(parts.getX(i) - TPART.PULSE) > EPS) continue;
    pulseTriangles += 1;
    for (let k = 1; k < 3; k += 1) {
      assert.ok(
        Math.abs(normal.getX(i + k) - normal.getX(i)) <= EPS
          && Math.abs(normal.getY(i + k) - normal.getY(i)) <= EPS
          && Math.abs(normal.getZ(i + k) - normal.getZ(i)) <= EPS,
        `${name}: pha lê phải có flat shading (mỗi mặt một pháp tuyến)`,
      );
    }
  }
  assert.ok(pulseTriangles > 0, `${name}: phải có tam giác pha lê để kiểm flat shading`);
  assert.ok(
    crystal.box.maxY > base.box.maxY,
    `${name}: đỉnh part 2 (${crystal.box.maxY}) phải cao hơn part 0 (${base.box.maxY})`,
  );
  const crystalHeight = crystal.box.maxY - crystal.box.minY;
  const baseHeight = base.box.maxY - base.box.minY;
  assert.ok(
    crystalHeight > baseHeight,
    `${name}: bounding box part 2 (${crystalHeight}) phải cao hơn part 0 (${baseHeight})`,
  );

  return { positionCount: position.count, triangles, base, crystal };
}

try {
  assert.equal(TPART.BASE, 0, 'TPART.BASE phải là 0');
  assert.equal(TPART.PULSE, 2, 'TPART.PULSE phải là 2');
  const models = [0, 1, 2].map((tier) => buildIceTower(tier));
  const inspected = models.map((geometry, tier) => inspectModel(`Trụ băng bậc ${tier}`, geometry, tier));

  assert.ok(inspected[0].positionCount < inspected[1].positionCount, 'Bậc 1 phải nhiều đỉnh hơn bậc 0');
  assert.ok(inspected[1].positionCount < inspected[2].positionCount, 'Bậc 2 phải nhiều đỉnh hơn bậc 1');

  for (let tier = 0; tier < 3; tier += 1) {
    const again = buildIceTower(tier);
    assert.equal(
      again.getAttribute('position').count,
      models[tier].getAttribute('position').count,
      `tier ${tier}: hai lần gọi phải có cùng số đỉnh`,
    );
    assertSameAttribute(again.getAttribute('position'), models[tier].getAttribute('position'), `tier ${tier}.position`);
    assertSameAttribute(again.getAttribute('normal'), models[tier].getAttribute('normal'), `tier ${tier}.normal`);
    assertSameAttribute(again.getAttribute('color'), models[tier].getAttribute('color'), `tier ${tier}.color`);
    assertSameAttribute(again.getAttribute('aPart'), models[tier].getAttribute('aPart'), `tier ${tier}.aPart`);
  }

  for (const [input, expectedTier] of [[-5, 0], [-1, 0], [3, 2], [99, 2], [NaN, 0], [undefined, 0]]) {
    assert.doesNotThrow(() => buildIceTower(input), `tier ${String(input)} không được ném lỗi`);
    const clamped = buildIceTower(input);
    assertSameAttribute(
      clamped.getAttribute('position'),
      models[expectedTier].getAttribute('position'),
      `kẹp ${String(input)}.position`,
    );
    assertSameAttribute(
      clamped.getAttribute('normal'),
      models[expectedTier].getAttribute('normal'),
      `kẹp ${String(input)}.normal`,
    );
    assertSameAttribute(
      clamped.getAttribute('color'),
      models[expectedTier].getAttribute('color'),
      `kẹp ${String(input)}.color`,
    );
    assertSameAttribute(
      clamped.getAttribute('aPart'),
      models[expectedTier].getAttribute('aPart'),
      `kẹp ${String(input)}.aPart`,
    );
  }

  console.log('iceTower.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
