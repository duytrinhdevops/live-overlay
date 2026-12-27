import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KIND } from '../src/core/config.js';
import { createWorld, spawnUnit, killUnit } from '../src/sim/world.js';
import { createBlobShadows } from '../src/render/shadows.js';

try {
  const scene = new THREE.Scene();
  const shadows = createBlobShadows(scene);
  const mesh = scene.children.find((obj) => obj.name === 'blob-shadows');
  assert.ok(mesh instanceof THREE.InstancedMesh, 'phải có InstancedMesh tên blob-shadows');

  const world = createWorld(123);
  const soldiers = [
    spawnUnit(world, 0, KIND.SOLDIER),
    spawnUnit(world, 0, KIND.SOLDIER),
    spawnUnit(world, 1, KIND.SOLDIER),
  ];
  const giant = spawnUnit(world, 0, KIND.GIANT);
  const hero = spawnUnit(world, 1, KIND.HERO);
  assert.ok([...soldiers, giant, hero].every((index) => index >= 0), 'spawn thất bại');

  world.x[soldiers[0]] = -2.5;
  world.z[soldiers[0]] = 7.25;
  shadows.update(world);
  assert.equal(mesh.count, 5, 'phải có 5 bóng cho các đơn vị còn sống');

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  mesh.getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  assert.ok(Math.abs(position.x - world.x[soldiers[0]]) < 1e-5, 'x bóng đầu sai');
  assert.ok(Math.abs(position.z - world.z[soldiers[0]]) < 1e-5, 'z bóng đầu sai');
  assert.ok(Math.abs(position.y - 0.035) < 1e-6, 'y bóng phải xấp xỉ 0.035');

  killUnit(world, soldiers[0]);
  killUnit(world, soldiers[1]);
  shadows.update(world);
  assert.equal(mesh.count, 3, 'phải còn 3 bóng sau khi giết 2 lính');

  const getScaleAt = (index) => {
    mesh.getMatrixAt(index, matrix);
    matrix.decompose(position, quaternion, scale);
    return scale.x;
  };
  assert.ok(getScaleAt(1) > getScaleAt(0), 'bóng khổng lồ phải lớn hơn bóng lính');

  for (let i = 0; i < 100; i += 1) shadows.update(world);
  for (let i = 0; i < mesh.count; i += 1) {
    mesh.getMatrixAt(i, matrix);
    assert.ok(matrix.elements.every(Number.isFinite), `ma trận ${i} có NaN`);
  }

  console.log('PASS shadows.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
