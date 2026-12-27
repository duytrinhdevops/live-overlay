import assert from 'node:assert/strict';
import * as THREE from 'three';
import { generateTrack } from '../src/sim/track.js';
import { createTrackEdge } from '../src/render/trackEdge.js';

function assertFiniteValues(values, label) {
  for (let index = 0; index < values.length; index += 1) {
    assert.ok(Number.isFinite(values[index]), `${label}[${index}] phải hữu hạn`);
  }
}

try {
  const track = generateTrack(2026);
  const edge = createTrackEdge(track);

  assert.ok(edge.group instanceof THREE.Group, 'phải trả về THREE.Group');
  assert.equal(typeof edge.update, 'function', 'phải có update');
  assert.equal(typeof edge.dispose, 'function', 'phải có dispose');

  const meshes = edge.group.children.filter((child) => child.isMesh);
  assert.ok(meshes.length >= 4, 'group phải có hai dải sáng và hai vầng sáng');

  const bright = meshes.filter((mesh) => !mesh.material.transparent);
  const glows = meshes.filter((mesh) => mesh.material.transparent);
  assert.equal(bright.length, 2, 'phải có hai dải sáng');
  assert.equal(glows.length, 2, 'phải có hai vầng sáng');

  for (const mesh of bright) {
    assert.ok(mesh.material instanceof THREE.MeshBasicMaterial, 'dải sáng dùng MeshBasicMaterial');
    assert.equal(mesh.material.vertexColors, true, 'dải sáng phải tô màu đỉnh');
    assert.equal(mesh.material.side, THREE.DoubleSide, 'dải sáng phải nhìn được hai mặt');
    assert.equal(
      mesh.geometry.getAttribute('position').count,
      2 * track.sampleCount,
      'số đỉnh mỗi dải sáng phải bằng 2*sampleCount',
    );
    assert.equal(mesh.geometry.getAttribute('color').count, 2 * track.sampleCount);
    assert.equal(mesh.geometry.index.count, 6 * (track.sampleCount - 1));
  }

  for (const mesh of glows) {
    assert.ok(mesh.material instanceof THREE.MeshBasicMaterial, 'vầng sáng dùng MeshBasicMaterial');
    assert.equal(mesh.material.opacity, 0.25);
    assert.equal(mesh.material.transparent, true);
    assert.equal(mesh.material.blending, THREE.AdditiveBlending);
    assert.equal(mesh.material.depthWrite, false);
    assert.equal(mesh.material.side, THREE.DoubleSide);
  }

  for (const mesh of meshes) {
    assertFiniteValues(mesh.geometry.getAttribute('position').array, `${mesh.name} position`);
  }

  edge.update(0);
  const colorAttribute = bright[0].geometry.getAttribute('color');
  const colorsAtZero = Array.from(colorAttribute.array);
  const versionBefore = colorAttribute.version;

  edge.update(1.7);
  let changed = false;
  for (let index = 0; index < colorAttribute.array.length; index += 1) {
    if (Math.abs(colorAttribute.array[index] - colorsAtZero[index]) > 1e-6) {
      changed = true;
      break;
    }
  }
  assert.ok(changed, 'update(0) và update(1.7) phải cho màu khác nhau');
  assert.ok(colorAttribute.version > versionBefore, 'màu đỉnh phải đánh dấu needsUpdate');

  for (const mesh of meshes) {
    assertFiniteValues(mesh.geometry.getAttribute('color').array, `${mesh.name} color`);
  }

  assert.doesNotThrow(() => edge.dispose(), 'dispose không được ném lỗi');
  assert.doesNotThrow(() => edge.dispose(), 'dispose lần hai cũng không được ném lỗi');

  console.log('PASS games/marble-race/tests/trackEdge.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/trackEdge.test.mjs');
  console.error(error);
  process.exit(1);
}
