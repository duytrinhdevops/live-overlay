import assert from 'node:assert/strict';
import { buildHeroGeometry } from '../src/assets/units/hero.js';
import { PART, RIGS } from '../src/assets/rigs.js';

const TEAM_RED = 0xfe2c55;
const TEAM_BLUE = 0x25f4ee;

function assertHeroGeometry(name, geometry) {
  for (const key of ['position', 'normal', 'color']) {
    assert.ok(geometry.getAttribute(key), `${name}: thiếu thuộc tính ${key}`);
  }
  assert.equal(geometry.getAttribute('uv'), undefined, `${name}: không được có thuộc tính uv`);

  const position = geometry.getAttribute('position');
  assert.ok(position.count > 0, `${name}: mô hình không có đỉnh`);
  assert.equal(position.count % 3, 0, `${name}: số đỉnh phải chia hết cho 3`);

  const aPart = geometry.getAttribute('aPart');
  assert.ok(aPart, `${name}: thiếu thuộc tính aPart`);
  const partCount = new Array(7).fill(0);
  const partSum = Array.from({ length: 7 }, () => ({ x: 0, y: 0, z: 0 }));
  const partMin = Array.from({ length: 7 }, () => ({ x: Infinity, y: Infinity, z: Infinity }));
  const partMax = Array.from({ length: 7 }, () => ({ x: -Infinity, y: -Infinity, z: -Infinity }));
  for (let i = 0; i < position.count; i += 1) {
    const part = aPart.array[i];
    assert.ok(Number.isInteger(part) && part >= 0 && part <= 6, `${name}: mã bộ phận ${part} ngoài [0, 6]`);
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    partCount[part] += 1;
    partSum[part].x += x;
    partSum[part].y += y;
    partSum[part].z += z;
    partMin[part].x = Math.min(partMin[part].x, x);
    partMin[part].y = Math.min(partMin[part].y, y);
    partMin[part].z = Math.min(partMin[part].z, z);
    partMax[part].x = Math.max(partMax[part].x, x);
    partMax[part].y = Math.max(partMax[part].y, y);
    partMax[part].z = Math.max(partMax[part].z, z);
  }
  for (let part = PART.LEG_L; part <= PART.CAPE; part += 1) {
    assert.ok(partCount[part] > 15, `${name}: bộ phận ${part} chỉ có ${partCount[part]} đỉnh, phải > 15`);
  }
  assert.ok(partSum[PART.LEG_L].x / partCount[PART.LEG_L] < 0, `${name}: LEG_L phải ở bên trái`);
  assert.ok(partSum[PART.LEG_R].x / partCount[PART.LEG_R] > 0, `${name}: LEG_R phải ở bên phải`);
  assert.ok(partSum[PART.ARM_R].x / partCount[PART.ARM_R] > 0.15, `${name}: ARM_R phải ở bên phải`);
  assert.ok(partSum[PART.CAPE].z / partCount[PART.CAPE] > 0.1, `${name}: CAPE phải ở phía sau`);
  assert.ok(partSum[PART.HEAD].y / partCount[PART.HEAD] > 0.75, `${name}: HEAD phải nằm ở phần trên`);
  for (let part = PART.LEG_L; part <= PART.CAPE; part += 1) {
    const pivot = RIGS.hero.pivots[part];
    assert.ok(pivot, `${name}: thiếu khớp ${part} của RIGS.hero`);
    assert.ok(pivot[0] >= partMin[part].x - 0.12 && pivot[0] <= partMax[part].x + 0.12, `${name}: khớp ${part} lệch x`);
    assert.ok(pivot[1] >= partMin[part].y - 0.12 && pivot[1] <= partMax[part].y + 0.12, `${name}: khớp ${part} lệch y`);
    assert.ok(pivot[2] >= partMin[part].z - 0.12 && pivot[2] <= partMax[part].z + 0.12, `${name}: khớp ${part} lệch z`);
  }

  const triangles = position.count / 3;
  assert.ok(triangles >= 283, `${name}: ${triangles} tam giác phải >= 283`);
  assert.ok(triangles <= 1700, `${name}: ${triangles} tam giác phải <= 1700`);

  const color = geometry.getAttribute('color');
  let hasGold = false;
  for (let i = 0; i < color.array.length; i += 1) {
    const channel = color.array[i];
    assert.ok(
      Number.isFinite(channel) && channel >= 0 && channel <= 1,
      `${name}: kênh màu ${channel} nằm ngoài [0, 1]`,
    );
    if (i % 3 === 0) {
      const red = color.array[i];
      const green = color.array[i + 1];
      const blue = color.array[i + 2];
      if (red > 0.8 && green > 0.6 && blue < 0.35) {
        hasGold = true;
      }
    }
  }
  assert.ok(hasGold, `${name}: không có đỉnh màu vàng huy hiệu`);

  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  assert.ok(bounds, `${name}: không tính được boundingBox`);
  assert.ok(
    bounds.min.y >= -0.05 && bounds.min.y <= 0.05,
    `${name}: minY=${bounds.min.y} phải nằm trong [-0.05, 0.05]`,
  );
  assert.ok(
    bounds.max.y >= 1.05 && bounds.max.y <= 1.45,
    `${name}: maxY=${bounds.max.y} phải nằm trong [1.05, 1.45]`,
  );
}

function assertColorArraysDiffer(left, right) {
  const colorLeft = left.getAttribute('color').array;
  const colorRight = right.getAttribute('color').array;
  let different = false;
  for (let i = 0; i < colorLeft.length; i += 1) {
    if (colorLeft[i] !== colorRight[i]) {
      different = true;
      break;
    }
  }
  assert.ok(different, 'hai phe phải cho mảng màu khác nhau');
}

try {
  const red = buildHeroGeometry(TEAM_RED);
  const blue = buildHeroGeometry(TEAM_BLUE);

  assertHeroGeometry('tướng phe đỏ', red);
  assertHeroGeometry('tướng phe xanh', blue);
  assertColorArraysDiffer(red, blue);

  console.log('hero-model.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
