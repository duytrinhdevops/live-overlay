import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildArcherTower } from '../src/render/models/archer.js';
const MAX_WIDTH = 1.6; const MAX_TRIANGLES = 2000;
function inspectTier(tier) {
  const geometry = buildArcherTower(tier);
  assert.ok(geometry instanceof THREE.BufferGeometry, `bậc ${tier}: phải trả BufferGeometry`);
  assert.deepEqual(Object.keys(geometry.attributes).sort(), ['aPart', 'color', 'normal', 'position']);
  const position = geometry.getAttribute('position');
  const part = geometry.getAttribute('aPart');
  for (const attribute of [position, geometry.getAttribute('normal'), geometry.getAttribute('color'), part]) {
    assert.equal(attribute.count, position.count, `bậc ${tier}: số đỉnh thuộc tính phải khớp`);
    for (let i = 0; i < attribute.array.length; i += 1) {
      assert.ok(Number.isFinite(attribute.array[i]), `bậc ${tier}: giá trị phải hữu hạn`);
    }
  }
  let drawVertices = 0; let drawMinY = Infinity;
  for (let i = 0; i < position.count; i += 1) {
    const id = part.getX(i);
    assert.ok(id === 0 || id === 3, `bậc ${tier}: aPart chỉ được là 0 hoặc 3`);
    if (id === 3) {
      drawVertices += 1;
      drawMinY = Math.min(drawMinY, position.getY(i));
    }
  }
  assert.ok(drawVertices > 0, `bậc ${tier}: phải có đỉnh part 3`);
  assert.ok(drawMinY > 1.0, `bậc ${tier}: part 3 phải nằm cao hơn y=1,0`);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  assert.ok(box && Math.abs(box.min.y) <= 0.02, `bậc ${tier}: minY phải xấp xỉ 0`);
  assert.ok(box.max.x - box.min.x <= MAX_WIDTH, `bậc ${tier}: rộng X vượt 1,6`);
  assert.ok(box.max.z - box.min.z <= MAX_WIDTH, `bậc ${tier}: rộng Z vượt 1,6`);
  const height = box.max.y - box.min.y;
  assert.ok(height >= 2.0 && height <= 2.5, `bậc ${tier}: cao ${height} ngoài 2,0–2,5`);
  assert.ok(position.count / 3 < MAX_TRIANGLES, `bậc ${tier}: vượt ngân sách tam giác`);
  return position.count;
}
try {
  const counts = [0, 1, 2].map(inspectTier);
  assert.ok(counts[0] < counts[1] && counts[1] < counts[2], 'số đỉnh phải tăng nghiêm ngặt theo bậc');
  assert.equal(buildArcherTower(-1).getAttribute('position').count, counts[0], 'tier -1 phải kẹp về 0');
  assert.equal(buildArcherTower(9).getAttribute('position').count, counts[2], 'tier 9 phải kẹp về 2');
  assert.doesNotThrow(() => buildArcherTower(NaN), 'tier NaN không được ném');
  console.log('archer.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
