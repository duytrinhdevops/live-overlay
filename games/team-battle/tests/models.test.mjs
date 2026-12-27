import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildSoldierGeometry,
  buildGiantGeometry,
  buildHeroGeometry,
  buildBaseGeometry,
  buildTreeGeometry,
  buildRockGeometry,
  buildTorchGeometry,
  buildFlameGeometry,
  buildBannerGeometry,
  buildCrateGeometry,
  buildWallSegmentGeometry,
  buildMountainGeometry,
} from '../src/assets/models.js';

const TEAM_RED = 0xfe2c55;
const TEAM_BLUE = 0x25f4ee;
const ALT_RED = 0xff3355;

function assertValidGeometry(name, geometry, { maxTriangles, height, heightMin, heightMax, teamColor }) {
  assert.ok(geometry instanceof THREE.BufferGeometry, `${name}: phải trả về BufferGeometry`);
  for (const key of ['position', 'normal', 'color']) {
    assert.ok(geometry.getAttribute(key), `${name}: thiếu thuộc tính ${key}`);
  }
  assert.equal(geometry.getAttribute('uv'), undefined, `${name}: không được còn thuộc tính uv`);
  assert.equal(geometry.index, null, `${name}: hình học phải đã toNonIndexed()`);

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
  assert.equal(normal.itemSize, 3, `${name}: normal phải là vec3`);
  assert.equal(color.count, position.count, `${name}: số màu phải khớp số đỉnh`);
  assert.equal(color.itemSize, 3, `${name}: màu phải là vec3`);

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
    bounds.min.y >= -0.05 && bounds.min.y <= 0.05,
    `${name}: minY=${bounds.min.y} phải nằm trong [-0.05, 0.05]`,
  );
  const minHeight = heightMin ?? height * 0.7;
  const maxHeight = heightMax ?? height * 1.3;
  assert.ok(
    bounds.max.y >= minHeight && bounds.max.y <= maxHeight,
    `${name}: maxY=${bounds.max.y} phải nằm trong [${minHeight}, ${maxHeight}]`,
  );

  if (teamColor !== undefined) {
    const expected = new THREE.Color(teamColor);
    let found = false;
    for (let i = 0; i < color.count; i += 1) {
      const r = color.array[i * 3];
      const g = color.array[i * 3 + 1];
      const b = color.array[i * 3 + 2];
      if (
        Math.abs(r - expected.r) < 1e-5 &&
        Math.abs(g - expected.g) < 1e-5 &&
        Math.abs(b - expected.b) < 1e-5
      ) {
        found = true;
        break;
      }
    }
    assert.ok(found, `${name}: không có đỉnh nào mang teamColor`);
  }
}

function assertColorArraysDiffer(name, left, right) {
  const colorsLeft = left.getAttribute('color').array;
  const colorsRight = right.getAttribute('color').array;
  assert.equal(colorsLeft.length, colorsRight.length, `${name}: bố cục đỉnh phải giống nhau`);
  let different = false;
  for (let i = 0; i < colorsLeft.length; i += 1) {
    if (colorsLeft[i] !== colorsRight[i]) {
      different = true;
      break;
    }
  }
  assert.ok(different, `${name}: đổi teamColor nhưng mảng màu không đổi`);
}

function assertTeamColorModels(name, build, options) {
  const red = build(TEAM_RED);
  const blue = build(TEAM_BLUE);
  const altRed = build(ALT_RED);

  assertValidGeometry(name, red, { ...options, teamColor: TEAM_RED });
  assertValidGeometry(name, blue, { ...options, teamColor: TEAM_BLUE });
  assertValidGeometry(name, altRed, { ...options, teamColor: ALT_RED });
  assertColorArraysDiffer(`${name} (đỏ/xanh)`, red, blue);
  assertColorArraysDiffer(`${name} (đỏ/đỏ khác)`, red, altRed);
  return { red, blue };
}

try {
  assertTeamColorModels('buildSoldierGeometry', buildSoldierGeometry, {
    maxTriangles: 900,
    heightMin: 0.95,
    heightMax: 1.25,
  });
  assertTeamColorModels('buildGiantGeometry', buildGiantGeometry, {
    maxTriangles: 2200,
    heightMin: 0.95,
    heightMax: 1.25,
  });
  assertTeamColorModels('buildHeroGeometry', buildHeroGeometry, {
    maxTriangles: 1700,
    heightMin: 1.05,
    heightMax: 1.45,
  });

  const base = assertTeamColorModels('buildBaseGeometry', buildBaseGeometry, {
    maxTriangles: 4500,
    heightMin: 2.4,
    heightMax: 3.6,
  });
  base.red.computeBoundingBox();
  const baseBounds = base.red.boundingBox;
  const widthX = baseBounds.max.x - baseBounds.min.x;
  const widthZ = baseBounds.max.z - baseBounds.min.z;
  assert.ok(widthX >= 2.1 && widthX <= 3.9, `buildBaseGeometry: rộng X=${widthX} không ~3`);
  assert.ok(widthZ >= 2.1 && widthZ <= 3.9, `buildBaseGeometry: rộng Z=${widthZ} không ~3`);

  assertValidGeometry('buildTreeGeometry', buildTreeGeometry(), {
    maxTriangles: 300,
    height: 2,
  });
  assertValidGeometry('buildRockGeometry', buildRockGeometry(), {
    maxTriangles: 200,
    height: 0.6,
  });

  const propCases = [
    ['buildTorchGeometry', buildTorchGeometry, [], { maxTriangles: 250, heightMin: 0.8, heightMax: 1.0 }],
    ['buildFlameGeometry', buildFlameGeometry, [], { maxTriangles: 100, heightMin: 0.3, heightMax: 0.4 }],
    ['buildBannerGeometry', buildBannerGeometry, [TEAM_BLUE], { maxTriangles: 300, heightMin: 1.5, heightMax: 1.8, teamColor: TEAM_BLUE }],
    ['buildCrateGeometry', buildCrateGeometry, [], { maxTriangles: 150, heightMin: 0.45, heightMax: 0.6 }],
    ['buildWallSegmentGeometry', buildWallSegmentGeometry, [], { maxTriangles: 400, heightMin: 0.7, heightMax: 0.9 }],
    ['buildMountainGeometry', buildMountainGeometry, [], { maxTriangles: 300, heightMin: 5.4, heightMax: 5.8 }],
  ];
  for (const [name, build, args, options] of propCases) {
    assert.equal(typeof build, 'function', `${name}: props.js thiếu hàm`);
    assertValidGeometry(name, build(...args), options);
  }

  console.log('models.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
