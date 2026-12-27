import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildBaseGeometry } from '../src/assets/units/castle.js';

const TEAM_RED = 0xfe2c55;
const TEAM_BLUE = 0x25f4ee;

function assertValidCastle(teamColor, name) {
  const geometry = buildBaseGeometry(teamColor);
  assert.ok(geometry instanceof THREE.BufferGeometry, `${name}: phải trả về BufferGeometry`);

  for (const key of ['position', 'normal', 'color']) {
    assert.ok(geometry.getAttribute(key), `${name}: thiếu thuộc tính ${key}`);
  }
  assert.equal(geometry.getAttribute('uv'), undefined, `${name}: không được còn thuộc tính uv`);

  const position = geometry.getAttribute('position');
  assert.equal(position.count % 3, 0, `${name}: số đỉnh phải chia hết cho 3`);
  const triangles = position.count / 3;
  assert.ok(triangles <= 4500, `${name}: ${triangles} tam giác vượt giới hạn 4500`);
  assert.ok(triangles >= 750, `${name}: ${triangles} tam giác dưới giới hạn 750`);

  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  assert.ok(bounds, `${name}: không tính được boundingBox`);
  assert.ok(
    bounds.min.y >= -0.05 && bounds.min.y <= 0.05,
    `${name}: minY=${bounds.min.y} phải nằm trong [-0.05, 0.05]`,
  );
  assert.ok(
    bounds.max.y >= 2.4 && bounds.max.y <= 3.6,
    `${name}: maxY=${bounds.max.y} phải nằm trong [2.4, 3.6]`,
  );

  const color = geometry.getAttribute('color');
  let hasGold = false;
  for (let i = 0; i < color.array.length; i += 1) {
    const channel = color.array[i];
    assert.ok(
      Number.isFinite(channel) && channel >= 0 && channel <= 1,
      `${name}: màu ${channel} nằm ngoài [0, 1]`,
    );
    if (i % 3 === 0) {
      const red = color.array[i];
      const green = color.array[i + 1];
      const blue = color.array[i + 2];
      if (red > 0.8 && green > 0.6 && blue < 0.35) hasGold = true;
    }
  }
  assert.ok(hasGold, `${name}: thiếu chi tiết vàng huy hiệu`);

  return geometry;
}

function assertColorArraysDiffer(left, right) {
  const leftColors = left.getAttribute('color').array;
  const rightColors = right.getAttribute('color').array;
  assert.equal(leftColors.length, rightColors.length, 'mảng màu hai phe phải cùng độ dài');
  let different = false;
  for (let i = 0; i < leftColors.length; i += 1) {
    if (leftColors[i] !== rightColors[i]) {
      different = true;
      break;
    }
  }
  assert.ok(different, 'đổi màu phe nhưng mảng color không khác nhau');
}

try {
  const red = assertValidCastle(TEAM_RED, 'lâu đài phe đỏ');
  const blue = assertValidCastle(TEAM_BLUE, 'lâu đài phe xanh');
  assertColorArraysDiffer(red, blue);

  console.log('castle-model.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
