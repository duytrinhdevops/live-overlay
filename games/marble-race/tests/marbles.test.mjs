import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MARBLE_COLORS, RACE } from '../src/config.js';
import { createRace } from '../src/sim/race.js';
import { sampleTrack } from '../src/sim/track.js';
import { createMarbles } from '../src/render/marbles.js';

const near = (actual, expected, tolerance = 1e-4) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `mong đợi ${expected}, nhận ${actual}`);
};

const skinFor = (colorIndex) => ((colorIndex % 8) + 8) % 8;
const paletteFor = (colorIndex) => ((colorIndex % MARBLE_COLORS.length) + MARBLE_COLORS.length) % MARBLE_COLORS.length;

function createScene() {
  const children = [];
  return {
    children,
    add(object) {
      children.push(object);
    },
    remove(object) {
      const index = children.indexOf(object);
      if (index >= 0) children.splice(index, 1);
    },
  };
}

function makeFakeContext() {
  const gradient = () => ({ addColorStop() {} });
  return new Proxy({}, {
    get(target, property) {
      if (property in target) return target[property];
      if (property === 'createLinearGradient' || property === 'createRadialGradient') {
        return gradient;
      }
      return () => {};
    },
    set(target, property, value) {
      target[property] = value;
      return true;
    },
  });
}

function mixedColor(colorIndex) {
  return new THREE.Color(MARBLE_COLORS[paletteFor(colorIndex)]).lerp(new THREE.Color(0xffffff), 0.55);
}

try {
  assert.equal(typeof globalThis.document, 'undefined', 'test cần môi trường không có document');

  const scene = createScene();
  const marbles = createMarbles(scene);
  const { mesh, meshes } = marbles;

  assert.equal(meshes.length, 8, 'phải có đúng 8 InstancedMesh theo skin');
  assert.equal(mesh, meshes[0], 'mesh phải là meshes[0]');
  assert.equal(scene.children.length, 10, 'scene phải có 8 mesh bi, bóng và vương miện');
  for (let skin = 0; skin < 8; skin += 1) {
    const skinMesh = meshes[skin];
    assert.ok(skinMesh instanceof THREE.InstancedMesh, `mesh ${skin} phải là InstancedMesh`);
    assert.ok(skinMesh.geometry instanceof THREE.SphereGeometry, `mesh ${skin} phải dùng SphereGeometry`);
    assert.equal(skinMesh.geometry.parameters.widthSegments, 20, 'chiều ngang chia 20');
    assert.equal(skinMesh.geometry.parameters.heightSegments, 14, 'chiều dọc chia 14');
    near(skinMesh.geometry.parameters.radius, 1, 1e-6);
    assert.equal(skinMesh.instanceMatrix.count, RACE.maxMarbles, 'dung lượng phải là RACE.maxMarbles');
    assert.ok(skinMesh.material instanceof THREE.MeshPhongMaterial, 'phải dùng MeshPhongMaterial');
    assert.equal(skinMesh.material.map, null, 'không có document thì bỏ map');
    assert.equal(skinMesh.material.color.getHex(), 0xffffff, 'màu vật liệu phải là trắng');
    assert.equal(skinMesh.material.shininess, 80, 'độ bóng phải là 80');
    assert.equal(skinMesh.material.specular.getHex(), 0xffffff, 'specular phải là trắng');
    assert.equal(skinMesh.count, 0, 'ban đầu chưa có bi');
  }

  const shadowMesh = scene.children.find(
    (object) => object instanceof THREE.InstancedMesh && object.geometry instanceof THREE.CircleGeometry,
  );
  assert.ok(shadowMesh, 'phải có InstancedMesh bóng giả');
  assert.ok(shadowMesh.material instanceof THREE.MeshBasicMaterial, 'bóng phải dùng MeshBasicMaterial');
  assert.equal(shadowMesh.material.color.getHex(), 0x000000, 'bóng phải màu đen');
  assert.equal(shadowMesh.material.transparent, true, 'bóng phải trong suốt');
  assert.equal(shadowMesh.material.opacity, 0.3, 'độ mờ bóng phải là 0.3');
  assert.equal(shadowMesh.material.depthWrite, false, 'bóng không ghi depth');
  assert.equal(shadowMesh.geometry.parameters.radius, 1, 'CircleGeometry bán kính 1');
  assert.equal(shadowMesh.geometry.parameters.segments, 14, 'CircleGeometry chia 14');
  assert.equal(shadowMesh.instanceMatrix.count, RACE.maxMarbles, 'sức chứa bóng là RACE.maxMarbles');
  assert.equal(shadowMesh.count, 0, 'ban đầu chưa có bóng');
  shadowMesh.geometry.computeBoundingBox();
  near(shadowMesh.geometry.boundingBox.min.y, 0, 1e-6);
  near(shadowMesh.geometry.boundingBox.max.y, 0, 1e-6);

  const crown = scene.children.find((object) => object instanceof THREE.Group);
  assert.ok(crown, 'phải có Group vương miện');
  assert.equal(crown.visible, false, 'vương miện phải ẩn ban đầu');
  assert.equal(crown.children.length, 6, 'vương miện phải có 1 vòng vàng và 5 mũi nhọn');
  const crownBand = crown.children[0];
  assert.ok(crownBand.geometry instanceof THREE.CylinderGeometry, 'vòng phải là CylinderGeometry');
  assert.equal(crownBand.geometry.parameters.openEnded, true, 'vòng trụ phải rỗng hai đầu');
  for (const child of crown.children) {
    assert.ok(child.material instanceof THREE.MeshPhongMaterial, 'vương miện phải dùng MeshPhongMaterial');
    assert.equal(child.material.color.getHex(), 0xffc83d, 'vương miện phải màu vàng #ffc83d');
  }
  for (let spike = 1; spike < crown.children.length; spike += 1) {
    assert.ok(crown.children[spike].geometry instanceof THREE.ConeGeometry, 'mũi nhọn phải là ConeGeometry');
  }

  const race = createRace({ seed: 42 });
  for (let index = 0; index < 10; index += 1) {
    race.addMarble(`user-${index}`, `Người ${index}`);
  }
  assert.equal(race.count, 10);

  marbles.update(race);
  const expectedCounts = new Int32Array(8);
  for (let index = 0; index < race.count; index += 1) {
    expectedCounts[skinFor(race.colorIndex[index])] += 1;
  }
  let totalCount = 0;
  for (let skin = 0; skin < 8; skin += 1) {
    assert.equal(meshes[skin].count, expectedCounts[skin], `mesh ${skin} phải đếm riêng số bi cùng skin`);
    totalCount += meshes[skin].count;
  }
  assert.equal(totalCount, race.count, 'tổng mesh.count phải bằng race.count');
  assert.equal(shadowMesh.count, race.count, 'bóng phải có count = race.count');

  const matrix = new THREE.Matrix4();
  const matrixPosition = new THREE.Vector3();
  const decomposedPosition = new THREE.Vector3();
  const decomposedQuaternion = new THREE.Quaternion();
  const decomposedScale = new THREE.Vector3();
  const out = new THREE.Vector3();
  const localSlots = new Int32Array(8);

  for (let index = 0; index < race.count; index += 1) {
    const colorIndex = race.colorIndex[index];
    const skin = skinFor(colorIndex);
    const slot = localSlots[skin];
    localSlots[skin] += 1;
    meshes[skin].getMatrixAt(slot, matrix);
    matrixPosition.setFromMatrixPosition(matrix);
    marbles.getWorldPosition(index, out);
    near(out.x, matrixPosition.x, 1e-5);
    near(out.y, matrixPosition.y, 1e-5);
    near(out.z, matrixPosition.z, 1e-5);

    const expected = mixedColor(colorIndex);
    const offset = slot * 3;
    near(meshes[skin].instanceColor.array[offset], expected.r, 1e-4);
    near(meshes[skin].instanceColor.array[offset + 1], expected.g, 1e-4);
    near(meshes[skin].instanceColor.array[offset + 2], expected.b, 1e-4);
  }

  mesh.getMatrixAt(0, matrix);
  matrixPosition.setFromMatrixPosition(matrix);
  const head = sampleTrack(race.track, race.s[0]);
  const headRadius = RACE.marbleRadius * race.big[0];
  near(matrixPosition.x, head.x + head.nx * race.lat[0], 1e-4);
  near(matrixPosition.y, head.y + headRadius, 1e-4);
  near(matrixPosition.z, head.z + head.nz * race.lat[0], 1e-4);

  shadowMesh.getMatrixAt(0, matrix);
  matrix.decompose(decomposedPosition, decomposedQuaternion, decomposedScale);
  near(decomposedPosition.x, head.x + head.nx * race.lat[0], 1e-4);
  near(decomposedPosition.y, head.y + 0.04, 1e-4);
  near(decomposedPosition.z, head.z + head.nz * race.lat[0], 1e-4);
  near(decomposedScale.x, headRadius * 1.05, 1e-4);

  race.addMarble('user-10', 'Người 10');
  marbles.update(race);
  assert.equal(race.colorIndex[10], 0, 'bi thứ 11 quay lại màu 0');
  assert.equal(meshes[0].count, 3, 'mesh skin 0 phải tăng lên 3');
  let nextTotal = 0;
  for (const skinMesh of meshes) nextTotal += skinMesh.count;
  assert.equal(nextTotal, race.count, 'tổng mesh.count phải theo race.count');
  assert.equal(shadowMesh.count, race.count, 'bóng phải theo race.count');
  meshes[0].getMatrixAt(2, matrix);
  matrixPosition.setFromMatrixPosition(matrix);
  marbles.getWorldPosition(10, out);
  near(out.x, matrixPosition.x, 1e-5);
  near(out.y, matrixPosition.y, 1e-5);
  near(out.z, matrixPosition.z, 1e-5);
  const eleventh = mixedColor(race.colorIndex[10]);
  const eleventhOffset = 2 * 3;
  near(meshes[0].instanceColor.array[eleventhOffset], eleventh.r, 1e-4);
  near(meshes[0].instanceColor.array[eleventhOffset + 1], eleventh.g, 1e-4);
  near(meshes[0].instanceColor.array[eleventhOffset + 2], eleventh.b, 1e-4);

  race.big[1] = 2;
  marbles.update(race);
  meshes[1].getMatrixAt(0, matrix);
  matrix.decompose(decomposedPosition, decomposedQuaternion, decomposedScale);
  near(decomposedScale.x, RACE.marbleRadius * 2, 1e-4);
  near(decomposedScale.y, RACE.marbleRadius * 2, 1e-4);
  near(decomposedScale.z, RACE.marbleRadius * 2, 1e-4);
  shadowMesh.getMatrixAt(1, matrix);
  matrix.decompose(decomposedPosition, decomposedQuaternion, decomposedScale);
  near(decomposedScale.x, RACE.marbleRadius * 2 * 1.05, 1e-4);
  meshes[0].getMatrixAt(1, matrix);
  matrix.decompose(decomposedPosition, decomposedQuaternion, decomposedScale);
  near(decomposedScale.x, RACE.marbleRadius, 1e-4);
  near(decomposedScale.y, RACE.marbleRadius, 1e-4);
  near(decomposedScale.z, RACE.marbleRadius, 1e-4);
  race.big[1] = 1;
  marbles.update(race);

  const before = new THREE.Vector3();
  marbles.getWorldPosition(0, before);
  race.startNow();
  for (let step = 0; step < 100; step += 1) race.step(0.1);
  assert.equal(race.state, 'racing', 'sau đếm ngược phải vào pha đua');
  assert.ok(race.s[0] > 0, 'bi 0 phải tiến lên');
  marbles.update(race);
  const after = new THREE.Vector3();
  marbles.getWorldPosition(0, after);
  mesh.getMatrixAt(0, matrix);
  matrixPosition.setFromMatrixPosition(matrix);
  near(after.x, matrixPosition.x, 1e-5);
  near(after.y, matrixPosition.y, 1e-5);
  near(after.z, matrixPosition.z, 1e-5);
  assert.ok(after.z < before.z, 'vị trí phải tiến về phía -z');

  mesh.getMatrixAt(0, matrix);
  matrix.decompose(decomposedPosition, decomposedQuaternion, decomposedScale);
  const radius0 = RACE.marbleRadius * race.big[0];
  near(Math.abs(decomposedQuaternion.w), Math.abs(Math.cos(race.s[0] / (2 * radius0))), 1e-3);
  const rollSample = sampleTrack(race.track, race.s[0]);
  const travelLength = Math.hypot(rollSample.tx, rollSample.tz);
  const axisDotTravel =
    (decomposedQuaternion.x * rollSample.tx + decomposedQuaternion.z * rollSample.tz) / travelLength;
  near(axisDotTravel, 0, 1e-4);
  near(decomposedQuaternion.y, 0, 1e-4);

  marbles.setLeader(0);
  assert.equal(crown.visible, true, 'setLeader phải hiện vương miện');
  marbles.getWorldPosition(0, out);
  near(crown.position.x, out.x, 1e-5);
  near(crown.position.z, out.z, 1e-5);
  assert.ok(crown.position.y > out.y + radius0, 'vương miện phải treo trên bi dẫn đầu');
  const crownBefore = crown.position.y;
  marbles.update(race);
  assert.notEqual(crown.position.y, crownBefore, 'vương miện phải nhấp nhô theo thời gian');
  marbles.setLeader(race.count);
  assert.equal(crown.visible, false, 'leader >= count phải ẩn vương miện');
  marbles.setLeader(-1);
  assert.equal(crown.visible, false, 'leader < 0 phải ẩn vương miện');

  const matrixArrays = meshes.map((skinMesh) => skinMesh.instanceMatrix.array);
  const colorArrays = meshes.map((skinMesh) => skinMesh.instanceColor.array);
  let cloneCalls = 0;
  const originalClone = THREE.Vector3.prototype.clone;
  THREE.Vector3.prototype.clone = function patchedClone() {
    cloneCalls += 1;
    return originalClone.apply(this, arguments);
  };
  try {
    for (let iteration = 0; iteration < 1000; iteration += 1) {
      marbles.update(race);
    }
  } finally {
    THREE.Vector3.prototype.clone = originalClone;
  }
  assert.equal(cloneCalls, 0, 'update không được cấp phát Vector3 mới');
  for (let skin = 0; skin < 8; skin += 1) {
    assert.equal(meshes[skin].instanceMatrix.array, matrixArrays[skin], 'mảng ma trận phải được dùng lại');
    assert.equal(meshes[skin].instanceColor.array, colorArrays[skin], 'mảng màu phải được dùng lại');
  }

  const geometries = new Set();
  const materials = new Set();
  for (const skinMesh of meshes) {
    geometries.add(skinMesh.geometry);
    materials.add(skinMesh.material);
  }
  geometries.add(shadowMesh.geometry);
  materials.add(shadowMesh.material);
  crown.traverse((child) => {
    if (child.geometry) geometries.add(child.geometry);
    if (child.material) materials.add(child.material);
  });
  const geometryDisposeCounts = new Map();
  const materialDisposeCounts = new Map();
  for (const geometry of geometries) {
    geometryDisposeCounts.set(geometry, 0);
    const originalDispose = geometry.dispose.bind(geometry);
    geometry.dispose = () => {
      geometryDisposeCounts.set(geometry, geometryDisposeCounts.get(geometry) + 1);
      originalDispose();
    };
  }
  for (const material of materials) {
    materialDisposeCounts.set(material, 0);
    const originalDispose = material.dispose.bind(material);
    material.dispose = () => {
      materialDisposeCounts.set(material, materialDisposeCounts.get(material) + 1);
      originalDispose();
    };
  }

  assert.doesNotThrow(() => marbles.dispose(), 'dispose không được ném lỗi');
  for (const [geometry, count] of geometryDisposeCounts) {
    assert.equal(count, 1, 'dispose phải giải phóng mọi geometry đúng một lần');
    assert.ok(geometry, 'geometry hợp lệ');
  }
  for (const [material, count] of materialDisposeCounts) {
    assert.equal(count, 1, 'dispose phải giải phóng mọi material đúng một lần');
    assert.ok(material, 'material hợp lệ');
  }
  assert.equal(scene.children.length, 0, 'dispose phải gỡ mọi object khỏi scene');
  assert.doesNotThrow(() => marbles.dispose(), 'dispose gọi lại không được ném lỗi');

  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas', 'chỉ được tạo canvas');
      return {
        width: 0,
        height: 0,
        getContext(kind) {
          assert.equal(kind, '2d', 'phải lấy ngữ cảnh 2D');
          return makeFakeContext();
        },
      };
    },
  };
  try {
    const texturedScene = createScene();
    const textured = createMarbles(texturedScene);
    const maps = textured.meshes.map((skinMesh) => skinMesh.material.map);
    assert.ok(maps.every((map) => map instanceof THREE.CanvasTexture), 'có document phải dùng CanvasTexture cho từng skin');
    assert.equal(new Set(maps).size, 8, 'mỗi skin phải có texture riêng');
    const textureDisposeCounts = new Map();
    for (const map of maps) {
      textureDisposeCounts.set(map, 0);
      const originalDispose = map.dispose.bind(map);
      map.dispose = () => {
        textureDisposeCounts.set(map, textureDisposeCounts.get(map) + 1);
        originalDispose();
      };
    }
    textured.dispose();
    for (const count of textureDisposeCounts.values()) {
      assert.equal(count, 1, 'dispose phải giải phóng texture từng skin đúng một lần');
    }
    assert.equal(texturedScene.children.length, 0, 'dispose phải gỡ mọi object khỏi scene có texture');
  } finally {
    delete globalThis.document;
  }

  console.log('PASS games/marble-race/tests/marbles.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/marbles.test.mjs');
  console.error(error);
  process.exit(1);
}
