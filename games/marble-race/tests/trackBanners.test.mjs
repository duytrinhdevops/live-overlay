import assert from 'node:assert/strict';
import * as THREE from 'three';
import { generateTrack, sampleTrack } from '../src/sim/track.js';
import { createTrackBanners } from '../src/render/trackBanners.js';

function near(actual, expected, epsilon, label) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${label}: ${actual} != ${expected}`);
}

function assertFiniteMatrices(mesh) {
  const matrix = new THREE.Matrix4();
  for (let index = 0; index < mesh.count; index += 1) {
    mesh.getMatrixAt(index, matrix);
    for (const value of matrix.elements) {
      assert.ok(Number.isFinite(value), `${mesh.name} ma trận ${index} phải hữu hạn`);
    }
  }
}

try {
  const track = generateTrack(2026);
  const banners = createTrackBanners(track);

  assert.ok(banners.group instanceof THREE.Group, 'phải trả về THREE.Group');
  assert.equal(typeof banners.update, 'function', 'phải có update');
  assert.equal(typeof banners.dispose, 'function', 'phải có dispose');
  assert.equal(banners.group.name, 'track-banners');
  assert.equal(banners.group.children.length, 3, 'chỉ dùng ba InstancedMesh dùng chung');

  const expectedPoles = [];
  for (let s = 30; s <= track.length - 20; s += 45) expectedPoles.push(s);
  const expectedBanners = [];
  for (let s = 30; s <= track.length - 20; s += 90) expectedBanners.push(s);
  const expectedLampCount = expectedPoles.length * 2;
  const expectedFlagCount = expectedBanners.length * 2;

  const poles = banners.group.getObjectByName('track-banner-poles');
  const lamps = banners.group.getObjectByName('track-banner-lamps');
  const flags = banners.group.getObjectByName('track-banner-flags');
  for (const mesh of [poles, lamps, flags]) {
    assert.ok(mesh instanceof THREE.InstancedMesh, 'mọi nhóm phải là InstancedMesh');
  }
  assert.equal(poles.count, expectedLampCount, 'số cột đèn phải theo công thức');
  assert.equal(lamps.count, expectedLampCount, 'số quả đèn phải theo công thức');
  assert.equal(flags.count, expectedFlagCount, 'số cờ phải theo công thức');

  assert.ok(poles.geometry instanceof THREE.CylinderGeometry, 'cột đèn dùng CylinderGeometry');
  assert.equal(poles.geometry.parameters.height, 5, 'cột đèn cao 5');
  assert.ok(lamps.geometry instanceof THREE.SphereGeometry, 'quả đèn dùng SphereGeometry');
  assert.ok(lamps.material instanceof THREE.MeshBasicMaterial, 'quả đèn dùng MeshBasicMaterial');
  assert.equal(lamps.material.color.getHexString(), 'fff3c4', 'quả đèn màu vàng nhạt');
  assert.ok(flags.geometry instanceof THREE.PlaneGeometry, 'cờ dùng PlaneGeometry');
  assert.equal(flags.geometry.parameters.width, 1.6, 'cờ rộng 1.6');
  assert.equal(flags.geometry.parameters.height, 3, 'cờ cao 3');
  assert.equal(flags.geometry.getAttribute('position').count, 4, 'cờ có 4 đỉnh');
  assert.ok(flags.material instanceof THREE.MeshBasicMaterial, 'cờ dùng MeshBasicMaterial');
  assert.equal(flags.material.side, THREE.DoubleSide, 'cờ nhìn được hai mặt');
  assert.ok(flags.instanceColor, 'cờ phải có màu từng instance');

  for (const mesh of [poles, lamps, flags]) assertFiniteMatrices(mesh);

  const sample = sampleTrack(track, expectedPoles[0]);
  const poleMatrix = new THREE.Matrix4();
  const polePosition = new THREE.Vector3();
  poles.getMatrixAt(0, poleMatrix);
  polePosition.setFromMatrixPosition(poleMatrix);
  near(polePosition.x, sample.x - sample.nx * (track.width / 2 + 2.2), 1e-4, 'cột trái x');
  near(polePosition.z, sample.z - sample.nz * (track.width / 2 + 2.2), 1e-4, 'cột trái z');
  near(polePosition.y, sample.y + 2.5, 1e-4, 'cột trái y');

  const color = new THREE.Color();
  for (let bannerIndex = 0; bannerIndex < expectedBanners.length; bannerIndex += 1) {
    for (let sideIndex = 0; sideIndex < 2; sideIndex += 1) {
      const flagIndex = bannerIndex * 2 + sideIndex;
      flags.getColorAt(flagIndex, color);
      const expectedHex = bannerIndex % 2 === 0 ? 'ff3b4f' : '3a8dff';
      assert.equal(color.getHexString(), expectedHex, 'màu cờ phải luân phiên đỏ/xanh');
    }
  }

  banners.update(0);
  const flagsAtZero = Float32Array.from(flags.instanceMatrix.array);
  const versionBefore = flags.instanceMatrix.version;
  assert.doesNotThrow(() => banners.update(3), 'update(3) không được ném');
  let changed = false;
  for (let index = 0; index < flags.instanceMatrix.array.length; index += 1) {
    if (Math.abs(flags.instanceMatrix.array[index] - flagsAtZero[index]) > 1e-6) {
      changed = true;
      break;
    }
  }
  assert.ok(changed, 'update phải thay đổi ít nhất một ma trận cờ');
  assert.ok(flags.instanceMatrix.version > versionBefore, 'ma trận cờ phải đánh dấu needsUpdate');
  assertFiniteMatrices(flags);

  const geometries = [poles.geometry, lamps.geometry, flags.geometry];
  const materials = [poles.material, lamps.material, flags.material];
  const disposed = { geometry: 0, material: 0, mesh: 0 };
  for (const geometry of geometries) {
    const original = geometry.dispose.bind(geometry);
    geometry.dispose = () => {
      disposed.geometry += 1;
      original();
    };
  }
  for (const material of materials) {
    const original = material.dispose.bind(material);
    material.dispose = () => {
      disposed.material += 1;
      original();
    };
  }
  for (const mesh of [poles, lamps, flags]) {
    const original = mesh.dispose.bind(mesh);
    mesh.dispose = () => {
      disposed.mesh += 1;
      original();
    };
  }

  assert.doesNotThrow(() => banners.dispose(), 'dispose không được ném');
  assert.equal(disposed.geometry, 3, 'dispose phải giải phóng mọi geometry');
  assert.equal(disposed.material, 3, 'dispose phải giải phóng mọi material');
  assert.equal(disposed.mesh, 3, 'dispose phải giải phóng mọi InstancedMesh');
  assert.doesNotThrow(() => banners.dispose(), 'dispose lần hai không được ném');
  assert.equal(disposed.geometry, 3, 'dispose lần hai không được gọi lại');

  console.log('PASS games/marble-race/tests/trackBanners.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/trackBanners.test.mjs');
  console.error(error);
  process.exit(1);
}
