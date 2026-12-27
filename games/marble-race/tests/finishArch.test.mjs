import assert from 'node:assert/strict';
import * as THREE from 'three';
import { generateTrack, sampleTrack } from '../src/sim/track.js';
import { createFinishArch } from '../src/render/finishArch.js';

const near = (actual, expected, tolerance = 1e-4, label = '') => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} mong đợi ${expected}, nhận ${actual}`);
};

function assertFiniteAttribute(geometry, label) {
  const position = geometry.getAttribute('position');
  assert.ok(position, `${label} phải có attribute position`);
  for (let index = 0; index < position.array.length; index += 1) {
    assert.ok(Number.isFinite(position.array[index]), `${label}[${index}] phải hữu hạn`);
  }
}

try {
  assert.equal(typeof globalThis.document, 'undefined', 'test cần môi trường không có document');
  const track = generateTrack(2026);
  const arch = createFinishArch(track);
  const { group } = arch;

  assert.ok(group instanceof THREE.Group, 'phải trả về THREE.Group');
  assert.equal(group.name, 'finish-arch');
  assert.equal(typeof arch.update, 'function', 'phải có update');
  assert.equal(typeof arch.dispose, 'function', 'phải có dispose');
  assert.ok(group.children.length >= 5, 'group phải có ít nhất 5 vật thể');

  const expected = sampleTrack(track, track.length - 8);
  const positionError = Math.hypot(
    group.position.x - expected.x,
    group.position.y - expected.y,
    group.position.z - expected.z,
  );
  assert.ok(positionError < 1, 'vị trí cổng phải gần sampleTrack(length - 8)');
  near(group.rotation.y, Math.atan2(expected.tx, expected.tz), 1e-6, 'hướng cổng');

  const leftPost = group.getObjectByName('finish-arch-post-left');
  const rightPost = group.getObjectByName('finish-arch-post-right');
  const beam = group.getObjectByName('finish-arch-beam');
  const banner = group.getObjectByName('finish-arch-banner');
  const trophy = group.getObjectByName('finish-arch-trophy');
  const leftFlag = group.getObjectByName('finish-arch-flag-left');
  const rightFlag = group.getObjectByName('finish-arch-flag-right');
  for (const mesh of [leftPost, rightPost, beam, banner, trophy, leftFlag, rightFlag]) {
    assert.ok(mesh instanceof THREE.Mesh, 'các bộ phận cổng phải là Mesh');
    assert.ok(
      mesh.material instanceof THREE.MeshLambertMaterial ||
        mesh.material instanceof THREE.MeshBasicMaterial,
      'chỉ dùng MeshLambertMaterial hoặc MeshBasicMaterial',
    );
  }

  assert.ok(leftPost.geometry instanceof THREE.BoxGeometry, 'trụ trái dùng BoxGeometry');
  assert.ok(rightPost.geometry instanceof THREE.BoxGeometry, 'trụ phải dùng BoxGeometry');
  assert.equal(leftPost.geometry.getAttribute('position').count, 24, 'trụ có 24 đỉnh');
  assert.equal(leftPost.material.map ?? null, null, 'không có document thì trụ dùng màu trơn');
  near(leftPost.position.x, -(track.width / 2 + 1.5), 1e-4, 'trụ trái rộng hơn mép đường 1.5m');
  near(rightPost.position.x, track.width / 2 + 1.5, 1e-4, 'trụ phải rộng hơn mép đường 1.5m');

  assert.ok(beam.geometry instanceof THREE.BoxGeometry, 'dầm ngang dùng BoxGeometry');
  const span = track.width + 3;
  assert.ok(beam.geometry.parameters.width >= span, 'dầm ngang phải phủ hết hai trụ');
  assert.ok(beam.position.y > leftPost.position.y, 'dầm ngang nằm trên đỉnh');

  assert.ok(banner.geometry instanceof THREE.PlaneGeometry, 'biểu ngữ dùng PlaneGeometry');
  assert.equal(banner.material.map ?? null, null, 'không có document thì biểu ngữ dùng màu trơn');
  assert.equal(banner.material.color.getHexString(), 'ff3b4f', 'biểu ngữ phải đỏ #ff3b4f');
  assert.equal(banner.geometry.getAttribute('position').count, 4, 'biểu ngữ có 4 đỉnh');

  assert.ok(trophy.geometry instanceof THREE.LatheGeometry, 'cúp dùng LatheGeometry');
  assert.equal(trophy.material.color.getHexString(), 'ffc83d', 'cúp phải vàng #ffc83d');
  assert.ok(trophy.position.y > beam.position.y, 'cúp nằm trên đỉnh dầm');
  assert.ok(trophy.geometry.getAttribute('position').count > 100, 'cúp là khối Lathe thật');

  for (const flag of [leftFlag, rightFlag]) {
    assert.ok(flag.geometry instanceof THREE.PlaneGeometry, 'cờ dùng PlaneGeometry');
    assert.equal(flag.geometry.getAttribute('position').count, 77, 'cờ phải chia nhiều đoạn (10x6)');
    assert.ok(flag.geometry.parameters.widthSegments >= 2, 'cờ có nhiều đoạn theo chiều ngang');
    assert.ok(flag.geometry.parameters.heightSegments >= 2, 'cờ có nhiều đoạn theo chiều dọc');
  }
  assert.ok(leftFlag.position.x < 0, 'cờ trái ở nửa trái');
  assert.ok(rightFlag.position.x > 0, 'cờ phải ở nửa phải');

  group.traverse((object) => {
    assert.ok(Number.isFinite(object.position.x));
    assert.ok(Number.isFinite(object.position.y));
    assert.ok(Number.isFinite(object.position.z));
    if (object.geometry) assertFiniteAttribute(object.geometry, object.name || 'geometry');
  });

  const flagY0 = Float32Array.from(leftFlag.geometry.getAttribute('position').array);
  const rotationBefore = trophy.rotation.y;
  assert.doesNotThrow(() => arch.update(0), 'update(0) không được ném');
  assert.doesNotThrow(() => arch.update(2), 'update(2) không được ném');
  assert.notEqual(trophy.rotation.y, rotationBefore, 'cúp phải xoay theo thời gian');
  assert.ok(Number.isFinite(trophy.rotation.y));
  assert.equal(leftFlag.geometry.getAttribute('position').version > 0, true, 'cờ phải đánh dấu needsUpdate');

  let flagYChanged = false;
  const flagPositions = leftFlag.geometry.getAttribute('position');
  for (let vertex = 0; vertex < flagPositions.count; vertex += 1) {
    const y = flagPositions.getY(vertex);
    assert.ok(Number.isFinite(y), 'toạ độ y của cờ phải hữu hạn');
    if (Math.abs(y - flagY0[vertex * 3 + 1]) > 1e-6) flagYChanged = true;
  }
  assert.ok(flagYChanged, 'update phải làm y của đỉnh cờ đổi theo sóng sin');

  group.traverse((object) => {
    if (object.geometry) assertFiniteAttribute(object.geometry, object.name || 'geometry');
  });

  const geometries = new Set();
  const materials = new Set();
  group.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) materials.add(object.material);
  });
  const disposeCounts = { geometry: 0, material: 0 };
  for (const geometry of geometries) {
    const original = geometry.dispose.bind(geometry);
    geometry.dispose = () => {
      disposeCounts.geometry += 1;
      original();
    };
  }
  for (const material of materials) {
    const original = material.dispose.bind(material);
    material.dispose = () => {
      disposeCounts.material += 1;
      original();
    };
  }

  assert.doesNotThrow(() => arch.dispose(), 'dispose không được ném');
  assert.equal(disposeCounts.geometry, geometries.size, 'dispose phải gọi mọi geometry');
  assert.equal(disposeCounts.material, materials.size, 'dispose phải gọi mọi material');
  assert.doesNotThrow(() => arch.dispose(), 'dispose lần hai không được ném');
  assert.equal(disposeCounts.geometry, geometries.size, 'dispose lần hai không gọi lại geometry');

  console.log('PASS games/marble-race/tests/finishArch.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/finishArch.test.mjs');
  console.error(error);
  process.exit(1);
}
