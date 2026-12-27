import assert from 'node:assert/strict';
import * as THREE from 'three';
import { shade } from '../src/assets/parts.js';
import { PART, RIGS } from '../src/assets/rigs.js';
import { buildSoldierGeometry } from '../src/assets/units/soldier.js';

function checkSoldier(teamColor) {
  const geometry = buildSoldierGeometry(teamColor);

  for (const key of ['position', 'normal', 'color']) {
    assert.ok(geometry.getAttribute(key), `thiếu thuộc tính ${key}`);
  }
  assert.equal(geometry.getAttribute('uv'), undefined, 'không được còn thuộc tính uv');

  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  assert.equal(position.count % 3, 0, 'số đỉnh phải chia hết cho 3');

  const triangles = position.count / 3;
  assert.ok(triangles >= 150, `số tam giác phải >= 150, nhận ${triangles}`);
  assert.ok(triangles <= 900, `số tam giác phải <= 900, nhận ${triangles}`);

  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  assert.ok(min.y >= -0.05 && min.y <= 0.05, `minY phải trong [-0.05, 0.05], nhận ${min.y}`);
  assert.ok(max.y >= 0.95 && max.y <= 1.30, `maxY phải trong [0.95, 1.30], nhận ${max.y}`);

  let hasGold = false;
  for (let index = 0; index < color.array.length; index += 3) {
    const r = color.array[index];
    const g = color.array[index + 1];
    const b = color.array[index + 2];
    assert.ok(
      Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b),
      'giá trị color phải là số hữu hạn',
    );
    assert.ok(r >= 0 && r <= 1 && g >= 0 && g <= 1 && b >= 0 && b <= 1, 'color phải trong [0,1]');
    if (r > 0.8 && g > 0.6 && b < 0.35) hasGold = true;
  }
  assert.ok(hasGold, 'phải có ít nhất một đỉnh gần màu vàng huy hiệu');

  // Vertex color của Three.js lưu theo RGB tuyến tính, nên đổi màu phe sang cùng không gian để so.
  const teamRgb = [teamColor, shade(teamColor, 0.6), shade(teamColor, 1.3)].map(
    (hex) => new THREE.Color(hex),
  );
  let upperVertices = 0;
  let teamVertices = 0;
  for (let index = 0; index < position.count; index += 1) {
    if (position.getY(index) <= 0.55) continue;
    upperVertices += 1;
    const r = color.getX(index);
    const g = color.getY(index);
    const b = color.getZ(index);
    const nearTeam = teamRgb.some(
      (target) =>
        Math.abs(r - target.r) <= 0.03 &&
        Math.abs(g - target.g) <= 0.03 &&
        Math.abs(b - target.b) <= 0.03,
    );
    if (nearTeam) teamVertices += 1;
  }
  assert.ok(upperVertices > 0, 'phải có đỉnh ở nửa trên để kiểm màu phe');
  const teamRatio = teamVertices / upperVertices;
  assert.ok(
    teamRatio >= 0.25,
    `tỉ lệ đỉnh màu phe ở nửa trên phải >= 25%, nhận ${(teamRatio * 100).toFixed(1)}%`,
  );

  const partAttribute = geometry.attributes.aPart;
  assert.ok(partAttribute, 'thiếu thuộc tính aPart');

  const validPartIds = new Set([PART.BODY, PART.LEG_L, PART.LEG_R, PART.ARM_L, PART.ARM_R]);
  const partCounts = [0, 0, 0, 0, 0];
  const partSumX = [0, 0, 0, 0, 0];
  const partBounds = Array.from({ length: 5 }, () => ({
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity,
  }));
  let highestY = -Infinity;
  let highestYPart = -1;
  let armRMaxY = -Infinity;

  for (let index = 0; index < position.count; index += 1) {
    const partId = partAttribute.getX(index);
    assert.ok(validPartIds.has(partId), `giá trị aPart không hợp lệ: ${partId}`);
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    partCounts[partId] += 1;
    partSumX[partId] += x;
    const bounds = partBounds[partId];
    bounds.minX = Math.min(bounds.minX, x);
    bounds.maxX = Math.max(bounds.maxX, x);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxY = Math.max(bounds.maxY, y);
    bounds.minZ = Math.min(bounds.minZ, z);
    bounds.maxZ = Math.max(bounds.maxZ, z);
    if (y > highestY) {
      highestY = y;
      highestYPart = partId;
    }
    if (partId === PART.ARM_R && y > armRMaxY) armRMaxY = y;
  }

  for (const partId of [PART.LEG_L, PART.LEG_R, PART.ARM_L, PART.ARM_R]) {
    assert.ok(partCounts[partId] > 20, `bộ phận ${partId} phải có hơn 20 đỉnh, nhận ${partCounts[partId]}`);
  }
  assert.ok(partSumX[PART.LEG_L] / partCounts[PART.LEG_L] < 0, 'chân trái phải nằm ở x < 0');
  assert.ok(partSumX[PART.LEG_R] / partCounts[PART.LEG_R] > 0, 'chân phải phải nằm ở x > 0');
  assert.ok(partSumX[PART.ARM_L] / partCounts[PART.ARM_L] < -0.1, 'tay trái và khiên phải nằm ở x < -0.1');
  assert.ok(partSumX[PART.ARM_R] / partCounts[PART.ARM_R] > 0.1, 'tay phải và kiếm phải nằm ở x > 0.1');
  assert.equal(highestYPart, PART.BODY, 'đỉnh cao nhất phải thuộc BODY (lông cắm)');
  assert.ok(armRMaxY > 0.5, `đỉnh cao nhất của ARM_R phải > 0.5 (kiếm), nhận ${armRMaxY}`);

  const pivotMargin = 0.10;
  for (const partId of [PART.LEG_L, PART.LEG_R, PART.ARM_L, PART.ARM_R]) {
    const pivot = RIGS.soldier.pivots[partId];
    const bounds = partBounds[partId];
    assert.ok(
      pivot[0] >= bounds.minX - pivotMargin && pivot[0] <= bounds.maxX + pivotMargin,
      `khớp x của bộ phận ${partId} phải nằm trong hộp bao mở rộng 0.10m`,
    );
    assert.ok(
      pivot[1] >= bounds.minY - pivotMargin && pivot[1] <= bounds.maxY + pivotMargin,
      `khớp y của bộ phận ${partId} phải nằm trong hộp bao mở rộng 0.10m`,
    );
    assert.ok(
      pivot[2] >= bounds.minZ - pivotMargin && pivot[2] <= bounds.maxZ + pivotMargin,
      `khớp z của bộ phận ${partId} phải nằm trong hộp bao mở rộng 0.10m`,
    );
  }

  return geometry;
}

try {
  const red = checkSoldier(0xfe2c55);
  const cyan = checkSoldier(0x25f4ee);
  assert.notDeepEqual(Array.from(red.getAttribute('color').array), [
    ...cyan.getAttribute('color').array,
  ]);

  console.log('soldier-model.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
