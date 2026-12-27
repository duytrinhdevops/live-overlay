import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSkyline } from '../src/render/skyline.js';

const near = (actual, expected, tolerance = 1e-4, label = '') => {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: mong đợi ${expected}, nhận ${actual}`,
  );
};

function trackDisposals(objects) {
  const counts = new Map();
  for (const object of objects) {
    for (const key of ['geometry', 'material']) {
      const resource = object[key];
      if (!resource || typeof resource.dispose !== 'function' || counts.has(resource)) continue;
      counts.set(resource, 0);
      const original = resource.dispose.bind(resource);
      resource.dispose = () => {
        counts.set(resource, counts.get(resource) + 1);
        original();
      };
    }
  }
  return counts;
}

function assertFiniteMatrix(mesh, label) {
  const array = mesh.instanceMatrix.array;
  assert.equal(array.length, mesh.count * 16, `${label} phải có đủ ma trận instance`);
  for (let index = 0; index < array.length; index += 1) {
    assert.ok(Number.isFinite(array[index]), `${label} có giá trị không hữu hạn tại ${index}`);
  }
}

try {
  const scene = new THREE.Scene();
  const marker = new THREE.Object3D();
  scene.add(marker);

  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 5000);
  camera.position.set(40, 8, -60);

  const skyline = createSkyline(scene);
  assert.equal(typeof skyline.update, 'function', 'phải có update(camera, timeSeconds)');
  assert.equal(typeof skyline.dispose, 'function', 'phải có dispose()');
  assert.equal(scene.children.length, 2, 'skyline phải gắn vào scene và giữ vật thể khác');

  const skylineRoot = scene.getObjectByName('skylineRoot');
  assert.ok(skylineRoot instanceof THREE.Group, 'phải có nhóm gốc theo camera');
  const objects = [];
  skylineRoot.traverse((object) => objects.push(object));
  const instanced = objects.filter((object) => object.isInstancedMesh);
  assert.equal(instanced.length, 2, 'phải có hai InstancedMesh: nhà và cửa sổ');

  const city = instanced.find((mesh) => mesh.name === 'skylineCityBuildings');
  assert.ok(city, 'phải có InstancedMesh thành phố với count 140');
  assert.equal(city.count, 140, 'thành phố phải có đúng 140 hộp');
  assert.equal(city.geometry.type, 'BoxGeometry');
  assert.equal(city.geometry.parameters.width, 1);
  assert.equal(city.geometry.parameters.height, 1);
  assert.equal(city.geometry.parameters.depth, 1);
  assert.ok(city.instanceColor, 'thành phố phải có instanceColor');
  assert.equal(city.instanceColor.count, 140);

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  let minHeight = Infinity;
  let maxHeight = -Infinity;
  let minRadius = Infinity;
  let maxRadius = -Infinity;
  for (let index = 0; index < city.count; index += 1) {
    city.getMatrixAt(index, matrix);
    matrix.decompose(position, quaternion, scale);
    near(position.y, scale.y * 0.5, 1e-4, 'tòa nhà phải đứng trên mặt đất');
    minHeight = Math.min(minHeight, scale.y);
    maxHeight = Math.max(maxHeight, scale.y);
    const radius = Math.hypot(position.x, position.z);
    assert.ok(radius >= 520 - 1e-3 && radius <= 640 + 1e-3, 'tòa nhà phải nằm trên vòng 520–640');
    minRadius = Math.min(minRadius, radius);
    maxRadius = Math.max(maxRadius, radius);

    city.getColorAt(index, color);
    const hex = color.getHex();
    const red = (hex >> 16) & 0xff;
    const green = (hex >> 8) & 0xff;
    const blue = hex & 0xff;
    assert.ok(red >= 0x7f && red <= 0xa9, 'màu đỏ phải trong dải #7fb2e5…#a9cdf0');
    assert.ok(green >= 0xb2 && green <= 0xcd, 'màu lục phải trong dải #7fb2e5…#a9cdf0');
    assert.ok(blue >= 0xe5 && blue <= 0xf0, 'màu lam phải trong dải #7fb2e5…#a9cdf0');
  }
  assert.ok(minHeight >= 20 && maxHeight <= 120, 'chiều cao tòa nhà phải trong 20–120');
  assert.ok(maxHeight - minHeight > 60, 'chiều cao thành phố phải đa dạng');
  assert.ok(minRadius >= 520 && maxRadius <= 640, 'bán kính thành phố phải trong 520–640');
  assert.ok(maxRadius - minRadius > 50, 'bán kính thành phố phải đa dạng');
  assertFiniteMatrix(city, 'thành phố');

  const windows = instanced.find((mesh) => mesh.name === 'skylineCityWindows');
  assert.ok(windows, 'phải có InstancedMesh cửa sổ');
  assert.ok(windows.geometry instanceof THREE.PlaneGeometry, 'cửa sổ phải là tấm phẳng nhỏ');
  assert.ok(windows.material instanceof THREE.MeshBasicMaterial, 'cửa sổ phải dùng MeshBasicMaterial');
  assert.equal(windows.material.color.getHexString(), 'ffe7a3', 'cửa sổ phải vàng nhạt');
  assert.ok(windows.count >= city.count, 'mỗi tòa nhà phải có ít nhất một cửa sổ');
  assertFiniteMatrix(windows, 'cửa sổ');

  const islands = objects.filter(
    (object) => object.isGroup && /^skylineIsland\d+$/.test(object.name),
  );
  assert.equal(islands.length, 3, 'phải có đúng 3 đảo nổi');
  for (const island of islands) {
    assert.ok(Math.hypot(island.position.x, island.position.z) > 350, 'đảo phải được đặt ở xa');
    assert.ok(island.position.y > 80, 'đảo phải nổi cao trên thành phố');
    const rock = island.children.find(
      (child) =>
        child.isMesh &&
        child.geometry instanceof THREE.ConeGeometry &&
        Math.abs(child.rotation.x - Math.PI) < 1e-6,
    );
    assert.ok(rock, 'mỗi đảo phải có nón đá quay ngược');
    assert.equal(rock.material.color.getHexString(), '746a66', 'nón đá phải màu nâu xám');
    const grass = island.children.find(
      (child) => child.isMesh && child.geometry.type === 'CylinderGeometry',
    );
    assert.ok(grass, 'mỗi đảo phải có đĩa cỏ xanh');
    assert.ok(grass.scale.y < grass.scale.x * 0.25, 'đĩa cỏ phải dẹt');
    const trees = island.children.filter(
      (child) =>
        child.isMesh &&
        child.geometry instanceof THREE.ConeGeometry &&
        Math.abs(child.rotation.x) < 1e-6,
    );
    assert.ok(trees.length >= 3, 'mỗi đảo phải có vài cây nhỏ dạng nón');
    assert.equal(trees[0].material.color.getHexString(), '3f7f45', 'cây phải màu xanh');
  }

  const balloon = objects.find(
    (object) => object.isGroup && object.name === 'skylineBalloon',
  );
  assert.ok(balloon, 'phải có khinh khí cầu');
  assert.ok(balloon.position.length() > 100, 'khinh khí cầu phải bay ở xa');
  const envelope = balloon.children.find(
    (child) => child.isMesh && child.geometry instanceof THREE.SphereGeometry,
  );
  const basket = balloon.children.find(
    (child) => child.isMesh && child.geometry instanceof THREE.BoxGeometry,
  );
  assert.ok(envelope, 'khinh khí cầu phải có cầu màu');
  assert.ok(basket, 'khinh khí cầu phải có rổ nhỏ');
  assert.ok(basket.scale.x < envelope.scale.x, 'rổ phải nhỏ hơn cầu');

  const meshes = objects.filter((object) => object.isMesh);
  assert.ok(meshes.length > 0, 'skyline phải có các mesh hiển thị');
  for (const mesh of meshes) {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const item of materials) {
      assert.equal(item.fog, false, `material phải tắt fog: ${mesh.name}`);
      assert.ok(
        item instanceof THREE.MeshBasicMaterial || item instanceof THREE.MeshLambertMaterial,
        `material phải là MeshBasic/Lambert: ${mesh.name}`,
      );
    }
  }

  skyline.update(camera, 0);
  near(skylineRoot.position.x, camera.position.x * 0.95, 1e-6, 'theo camera x');
  near(skylineRoot.position.z, camera.position.z * 0.95, 1e-6, 'theo camera z');
  assert.equal(skylineRoot.position.y, 0, 'skyline không được trôi theo trục y của camera');
  const heightsAtZero = islands.map((island) => island.position.y);
  const balloonAtZero = balloon.position.clone();

  assert.doesNotThrow(() => skyline.update(camera, 1), 'update(camera, t) không được ném');
  assert.ok(
    islands.some((island, index) => Math.abs(island.position.y - heightsAtZero[index]) > 0.01),
    'đảo phải đổi độ cao giữa t=0 và t=1',
  );
  assert.ok(balloon.position.distanceTo(balloonAtZero) > 0.1, 'khinh khí cầu phải bay chậm');
  for (const mesh of instanced) assertFiniteMatrix(mesh, mesh.name);

  camera.position.set(100, 12, -200);
  skyline.update(camera, 2);
  near(skylineRoot.position.x, 95, 1e-6, 'theo camera x');
  near(skylineRoot.position.z, -190, 1e-6, 'theo camera z');

  const disposals = trackDisposals(meshes);
  skyline.dispose();
  assert.equal(scene.children.length, 1, 'dispose phải gỡ hết skyline khỏi scene');
  assert.equal(scene.children[0], marker, 'dispose không được gỡ vật thể khác');
  assert.equal(scene.getObjectByName('skylineRoot'), undefined, 'nhóm skyline phải bị gỡ');
  assert.ok(disposals.size > 0, 'phải có geometry/material để giải phóng');
  for (const [resource, count] of disposals) {
    assert.ok(resource, 'tài nguyên phải hợp lệ');
    assert.equal(count, 1, 'mỗi geometry/material phải được dispose đúng một lần');
  }

  assert.doesNotThrow(() => skyline.dispose(), 'dispose lần hai không được ném');
  assert.doesNotThrow(() => skyline.update(camera, 3), 'update sau dispose không được ném');
  for (const count of disposals.values()) {
    assert.equal(count, 1, 'dispose lần hai không được giải phóng lại tài nguyên');
  }
  assert.equal(scene.children.length, 1, 'update sau dispose không được thêm lại vào scene');

  console.log('PASS skyline.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
