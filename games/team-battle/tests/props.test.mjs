import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildTorchGeometry,
  buildFlameGeometry,
  buildBannerGeometry,
  buildCrateGeometry,
  buildWallSegmentGeometry,
  buildMountainGeometry,
} from '../src/assets/props.js';

const TEAM_RED = 0xfe2c55;
const TEAM_BLUE = 0x25f4ee;

function assertValidGeometry(name, geometry, maxTriangles) {
  assert.ok(geometry instanceof THREE.BufferGeometry, `${name}: phải trả về BufferGeometry`);
  for (const key of ['position', 'normal', 'color']) {
    assert.ok(geometry.getAttribute(key), `${name}: thiếu thuộc tính ${key}`);
  }
  assert.equal(geometry.getAttribute('uv'), undefined, `${name}: không được còn thuộc tính uv`);

  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const color = geometry.getAttribute('color');
  assert.ok(position.count > 0, `${name}: không có đỉnh`);
  assert.equal(position.count % 3, 0, `${name}: số đỉnh phải chia hết cho 3`);

  const triangles = position.count / 3;
  assert.ok(
    triangles <= maxTriangles,
    `${name}: ${triangles} tam giác vượt giới hạn ${maxTriangles}`,
  );
  assert.equal(normal.count, position.count, `${name}: số normal phải khớp số đỉnh`);
  assert.equal(color.count, position.count, `${name}: số màu phải khớp số đỉnh`);

  for (let i = 0; i < position.array.length; i += 1) {
    assert.ok(Number.isFinite(position.array[i]), `${name}: toạ độ không hợp lệ`);
  }
  for (let i = 0; i < normal.array.length; i += 1) {
    assert.ok(Number.isFinite(normal.array[i]), `${name}: normal không hợp lệ`);
  }
  for (let i = 0; i < color.array.length; i += 1) {
    const channel = color.array[i];
    assert.ok(
      Number.isFinite(channel) && channel >= 0 && channel <= 1,
      `${name}: màu ${channel} nằm ngoài [0, 1]`,
    );
  }

  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  assert.ok(bounds, `${name}: không tính được boundingBox`);
  assert.ok(
    Math.abs(bounds.min.y) < 0.05,
    `${name}: minY=${bounds.min.y} phải xấp xỉ 0`,
  );
  return bounds;
}

function assertHeight(name, bounds, expected) {
  const low = expected * 0.65;
  const high = expected * 1.35;
  assert.ok(
    bounds.max.y >= low && bounds.max.y <= high,
    `${name}: cao ${bounds.max.y} phải nằm trong [${low}, ${high}]`,
  );
  return bounds;
}

try {
  const torch = buildTorchGeometry();
  assertHeight('đuốc', assertValidGeometry('đuốc', torch, 250), 0.9);

  const flame = buildFlameGeometry();
  const flameBounds = assertValidGeometry('ngọn lửa', flame, 60);
  assert.ok(flameBounds.max.y > 0.1 && flameBounds.max.y < 0.6, 'ngọn lửa phải có chiều cao hợp lý');

  const bannerRed = buildBannerGeometry(TEAM_RED);
  assertHeight('cờ đỏ', assertValidGeometry('cờ đỏ', bannerRed, 300), 1.6);
  const bannerBlue = buildBannerGeometry(TEAM_BLUE);
  assertHeight('cờ xanh', assertValidGeometry('cờ xanh', bannerBlue, 300), 1.6);

  const redColors = bannerRed.getAttribute('color').array;
  const blueColors = bannerBlue.getAttribute('color').array;
  assert.equal(redColors.length, blueColors.length, 'hai phe phải có cùng số đỉnh màu');
  let differs = false;
  for (let i = 0; i < redColors.length; i += 1) {
    if (Math.abs(redColors[i] - blueColors[i]) > 1e-4) {
      differs = true;
      break;
    }
  }
  assert.ok(differs, 'cờ hai phe phải có mảng color khác nhau');

  const crate = buildCrateGeometry();
  assertHeight('thùng', assertValidGeometry('thùng', crate, 150), 0.5);

  const wall = buildWallSegmentGeometry();
  const wallBounds = assertHeight('tường', assertValidGeometry('tường', wall, 400), 0.8);
  const wallSize = wallBounds.max.x - wallBounds.min.x;
  assert.ok(wallSize >= 1.8 && wallSize <= 2.2, `tường phải dài ~2 theo trục x, nhận ${wallSize}`);

  const mountain = buildMountainGeometry();
  assertHeight('núi', assertValidGeometry('núi', mountain, 300), 6);

  const mountainPositions = mountain.getAttribute('position').array;
  const mountainColors = mountain.getAttribute('color').array;
  const mountainColor = new THREE.Color();
  let lowBlueSum = 0;
  let lowCount = 0;
  for (let i = 0; i < mountain.getAttribute('position').count; i += 1) {
    if (mountainPositions[i * 3 + 1] < 2) {
      mountainColor.setRGB(
        mountainColors[i * 3],
        mountainColors[i * 3 + 1],
        mountainColors[i * 3 + 2],
      );
      mountainColor.convertLinearToSRGB();
      lowBlueSum += mountainColor.b;
      lowCount += 1;
    }
  }
  assert.ok(lowCount > 0, 'núi: phải có đỉnh thân ở y < 2');
  assert.ok(
    lowBlueSum / lowCount >= 0.6,
    `núi: kênh b trung bình ở thân phải >= 0.6, nhận ${lowBlueSum / lowCount}`,
  );

  console.log('props.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
