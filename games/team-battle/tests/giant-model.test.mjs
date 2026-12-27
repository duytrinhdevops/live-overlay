import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildGiantGeometry } from '../src/assets/units/giant.js';
import { PART, RIGS } from '../src/assets/rigs.js';

const TEAM_RED = 0xfe2c55;
const TEAM_BLUE = 0x25f4ee;

function assertValidGiant(teamColor, name) {
  const geometry = buildGiantGeometry(teamColor);
  assert.ok(geometry instanceof THREE.BufferGeometry, `${name}: phải trả về BufferGeometry`);

  for (const key of ['position', 'normal', 'color']) {
    assert.ok(geometry.getAttribute(key), `${name}: thiếu thuộc tính ${key}`);
  }
  assert.equal(geometry.getAttribute('uv'), undefined, `${name}: không được còn thuộc tính uv`);

  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  assert.equal(position.count % 3, 0, `${name}: số đỉnh phải chia hết cho 3`);

  const triangles = position.count / 3;
  assert.ok(triangles <= 2200, `${name}: ${triangles} tam giác vượt giới hạn 2200`);
  assert.ok(triangles >= 367, `${name}: ${triangles} tam giác dưới giới hạn 367`);

  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  assert.ok(bounds, `${name}: không tính được boundingBox`);
  assert.ok(
    bounds.min.y >= -0.05 && bounds.min.y <= 0.05,
    `${name}: minY=${bounds.min.y} phải nằm trong [-0.05, 0.05]`,
  );
  assert.ok(
    bounds.max.y >= 0.95 && bounds.max.y <= 1.25,
    `${name}: maxY=${bounds.max.y} phải nằm trong [0.95, 1.25]`,
  );

  for (let i = 0; i < color.array.length; i += 1) {
    const channel = color.array[i];
    assert.ok(
      Number.isFinite(channel) && channel >= 0 && channel <= 1,
      `${name}: màu ${channel} nằm ngoài [0, 1]`,
    );
  }

  let hasGold = false;
  for (let i = 0; i < color.count; i += 1) {
    const r = color.array[i * 3];
    const g = color.array[i * 3 + 1];
    const b = color.array[i * 3 + 2];
    if (r > 0.8 && g > 0.6 && b < 0.35) {
      hasGold = true;
      break;
    }
  }
  assert.ok(hasGold, `${name}: thiếu chi tiết vàng huy hiệu`);

  const aPart = geometry.getAttribute('aPart');
  assert.ok(aPart, `${name}: thiếu thuộc tính aPart`);
  const partCount = new Array(6).fill(0);
  const partSumX = new Array(6).fill(0);
  const partSumY = new Array(6).fill(0);
  const partMaxY = new Array(6).fill(-Infinity);
  const partMin = Array.from({ length: 6 }, () => ({ x: Infinity, y: Infinity, z: Infinity }));
  const partMax = Array.from({ length: 6 }, () => ({ x: -Infinity, y: -Infinity, z: -Infinity }));
  for (let i = 0; i < position.count; i += 1) {
    const part = aPart.getX(i);
    assert.ok(Number.isInteger(part) && part >= 0 && part <= 5, `${name}: mã bộ phận ${part} ngoài [0, 5]`);
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    partCount[part] += 1;
    partSumX[part] += x;
    partSumY[part] += y;
    partMaxY[part] = Math.max(partMaxY[part], y);
    partMin[part].x = Math.min(partMin[part].x, x);
    partMin[part].y = Math.min(partMin[part].y, y);
    partMin[part].z = Math.min(partMin[part].z, z);
    partMax[part].x = Math.max(partMax[part].x, x);
    partMax[part].y = Math.max(partMax[part].y, y);
    partMax[part].z = Math.max(partMax[part].z, z);
  }
  for (let part = PART.LEG_L; part <= PART.HEAD; part += 1) {
    assert.ok(partCount[part] > 15, `${name}: bộ phận ${part} chỉ có ${partCount[part]} đỉnh, phải > 15`);
  }
  assert.ok(partSumX[PART.LEG_L] / partCount[PART.LEG_L] < 0, `${name}: LEG_L phải ở bên trái`);
  assert.ok(partSumX[PART.LEG_R] / partCount[PART.LEG_R] > 0, `${name}: LEG_R phải ở bên phải`);
  assert.ok(partSumX[PART.ARM_R] / partCount[PART.ARM_R] > 0.3, `${name}: ARM_R phải ở bên phải`);
  assert.ok(partMaxY[PART.ARM_R] > 0.85, `${name}: búa của ARM_R phải cao > 0.85`);
  assert.ok(partSumX[PART.ARM_L] / partCount[PART.ARM_L] < -0.3, `${name}: ARM_L phải ở bên trái`);
  assert.ok(partSumY[PART.HEAD] / partCount[PART.HEAD] > 0.7, `${name}: HEAD phải nằm ở phần trên`);
  const pivotMargin = 0.15;
  for (let part = PART.LEG_L; part <= PART.HEAD; part += 1) {
    const pivot = RIGS.giant.pivots[part];
    assert.ok(pivot, `${name}: thiếu khớp ${part} của RIGS.giant`);
    assert.ok(
      pivot[0] >= partMin[part].x - pivotMargin && pivot[0] <= partMax[part].x + pivotMargin,
      `${name}: khớp ${part} lệch x`,
    );
    assert.ok(
      pivot[1] >= partMin[part].y - pivotMargin && pivot[1] <= partMax[part].y + pivotMargin,
      `${name}: khớp ${part} lệch y`,
    );
    assert.ok(
      pivot[2] >= partMin[part].z - pivotMargin && pivot[2] <= partMax[part].z + pivotMargin,
      `${name}: khớp ${part} lệch z`,
    );
  }

  return geometry;
}

try {
  const red = assertValidGiant(TEAM_RED, 'phe đỏ');
  const blue = assertValidGiant(TEAM_BLUE, 'phe xanh');

  const redColors = red.getAttribute('color').array;
  const blueColors = blue.getAttribute('color').array;
  assert.equal(redColors.length, blueColors.length, 'mảng màu hai phe phải cùng độ dài');
  let different = false;
  for (let i = 0; i < redColors.length; i += 1) {
    if (redColors[i] !== blueColors[i]) {
      different = true;
      break;
    }
  }
  assert.ok(different, 'đổi màu phe nhưng mảng color không khác nhau');

  console.log('giant-model.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
