import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ARENA, BASE_HP } from '../src/core/config.js';
import { buildArena } from '../src/render/arena.js';
import { createWorld } from '../src/sim/world.js';

try {
  const scene = new THREE.Scene();
  const arena = buildArena(scene);
  assert.equal(typeof arena.update, 'function', 'buildArena phải trả về { update }');
  assert.ok(
    scene.children.length > 4,
    `sân đấu phải có nhiều hơn 4 đối tượng, hiện có ${scene.children.length}`,
  );

  const ground = scene.getObjectByName('ground');
  assert.ok(ground && ground.isMesh, 'thiếu mặt đất');
  assert.ok(ground.geometry instanceof THREE.PlaneGeometry, 'mặt đất phải là PlaneGeometry');
  assert.ok(
    Math.abs(ground.geometry.parameters.width - 2 * (ARENA.halfW + 6)) < 1e-6,
    'chiều rộng mặt đất sai',
  );
  assert.ok(
    Math.abs(ground.geometry.parameters.height - 2 * (ARENA.halfD + 5)) < 1e-6,
    'chiều sâu mặt đất sai',
  );
  assert.ok(Math.abs(ground.rotation.x + Math.PI / 2) < 1e-6, 'mặt đất phải xoay nằm ngang');
  assert.ok(ground.material.map, 'mặt đất phải dùng texture');
  assert.equal(ground.material.map.repeat.x, 6, 'texture mặt đất phải lặp 6 lần theo x');
  assert.equal(ground.material.map.repeat.y, 10, 'texture mặt đất phải lặp 10 lần theo z');

  const stonePath = scene.getObjectByName('stone-path');
  assert.ok(stonePath && stonePath.isMesh, 'thiếu đường đá lát');
  assert.ok(stonePath.geometry instanceof THREE.PlaneGeometry, 'đường đá phải là PlaneGeometry');
  assert.ok(
    Math.abs(stonePath.geometry.parameters.width - 5.2) < 1e-6,
    'chiều rộng đường đá phải là 5.2',
  );
  assert.ok(
    Math.abs(stonePath.geometry.parameters.height - 2 * (ARENA.halfD + 1)) < 1e-6,
    'chiều dài đường đá sai',
  );
  assert.ok(Math.abs(stonePath.rotation.x + Math.PI / 2) < 1e-6, 'đường đá phải xoay nằm ngang');
  assert.ok(Math.abs(stonePath.position.y - 0.012) < 1e-6, 'đường đá phải nằm ở y = 0.012');
  assert.ok(stonePath.material.map, 'đường đá phải dùng texture');
  assert.equal(stonePath.material.map.repeat.y, 5, 'texture đường đá phải lặp 5 lần theo z');
  assert.ok(stonePath.material.transparent, 'đường đá phải trong suốt ở mép');
  assert.equal(stonePath.material.depthWrite, false, 'đường đá không được ghi depth');

  const centerLine = scene.getObjectByName('center-line');
  assert.ok(centerLine && centerLine.isMesh, 'thiếu vạch giữa sân');
  assert.ok(centerLine.material.transparent && centerLine.material.opacity < 1, 'vạch giữa phải mờ');

  const walls = scene.getObjectByName('walls');
  assert.ok(walls instanceof THREE.InstancedMesh, 'tường đá phải dùng InstancedMesh');
  assert.ok(walls.material.vertexColors, 'tường đá phải dùng vertexColors');
  assert.ok(walls.count >= 4, 'phải có tường đá quanh sân');
  const wallMatrix = new THREE.Matrix4();
  const wallPos = new THREE.Vector3();
  const wallAxis = new THREE.Vector3();
  for (let i = 0; i < walls.count; i += 1) {
    walls.getMatrixAt(i, wallMatrix);
    wallPos.setFromMatrixPosition(wallMatrix);
    const onLongSide = Math.abs(Math.abs(wallPos.x) - (ARENA.halfW + 0.8)) < 1e-6;
    const onShortSide = Math.abs(Math.abs(wallPos.z) - (ARENA.halfD + 1.6)) < 1e-6;
    assert.ok(onLongSide || onShortSide, `tường[${i}] phải nằm trên mép ngoài sân`);
    wallAxis.setFromMatrixColumn(wallMatrix, 0).normalize();
    // Đoạn tường dài theo trục x cục bộ nên cạnh dài (dọc z) phải xoay PI/2.
    if (onLongSide) {
      assert.ok(Math.abs(Math.abs(wallAxis.z) - 1) < 1e-6, `tường[${i}] cạnh dài phải chạy dọc z`);
    } else {
      assert.ok(Math.abs(Math.abs(wallAxis.x) - 1) < 1e-6, `tường[${i}] cạnh ngắn phải chạy dọc x`);
    }
  }

  const torches = scene.getObjectByName('torches');
  const flames = scene.getObjectByName('flames');
  assert.ok(torches instanceof THREE.InstancedMesh, 'đuốc phải dùng InstancedMesh');
  assert.ok(flames instanceof THREE.InstancedMesh, 'ngọn lửa phải dùng InstancedMesh');
  assert.equal(torches.count, 8, 'phải có 8 đuốc');
  assert.equal(flames.count, 8, 'phải có 8 ngọn lửa');
  assert.ok(
    flames.material instanceof THREE.MeshBasicMaterial && flames.material.vertexColors,
    'ngọn lửa phải dùng MeshBasicMaterial vertexColors',
  );
  const torchMatrix = new THREE.Matrix4();
  const flameMatrix = new THREE.Matrix4();
  const torchPos = new THREE.Vector3();
  const flamePos = new THREE.Vector3();
  let cornerTorches = 0;
  let middleTorches = 0;
  for (let i = 0; i < torches.count; i += 1) {
    torches.getMatrixAt(i, torchMatrix);
    torchPos.setFromMatrixPosition(torchMatrix);
    flames.getMatrixAt(i, flameMatrix);
    flamePos.setFromMatrixPosition(flameMatrix);
    assert.ok(
      Math.abs(Math.abs(torchPos.x) - (ARENA.halfW + 0.8)) < 1e-6,
      `đuốc[${i}] phải nằm trên tường bên`,
    );
    if (Math.abs(Math.abs(torchPos.z) - (ARENA.halfD + 1.6)) < 1e-6) cornerTorches += 1;
    if (Math.abs(Math.abs(torchPos.z) - ARENA.halfD / 2) < 1e-6) middleTorches += 1;
    assert.ok(flamePos.y > torchPos.y, `ngọn lửa[${i}] phải nằm trên đuốc`);
    assert.ok(
      Math.abs(flamePos.x - torchPos.x) < 1e-6 && Math.abs(flamePos.z - torchPos.z) < 1e-6,
      `ngọn lửa[${i}] phải khớp vị trí đuốc`,
    );
  }
  assert.equal(cornerTorches, 4, 'phải có 4 đuốc ở 4 góc tường');
  assert.equal(middleTorches, 4, 'phải có 2 đuốc giữa mỗi cạnh dài');

  const banners0 = scene.getObjectByName('banners-0');
  const banners1 = scene.getObjectByName('banners-1');
  assert.ok(banners0 instanceof THREE.InstancedMesh, 'cờ phe 0 phải dùng InstancedMesh');
  assert.ok(banners1 instanceof THREE.InstancedMesh, 'cờ phe 1 phải dùng InstancedMesh');
  assert.equal(banners0.count, 6, 'phải có 6 cờ phe 0');
  assert.equal(banners1.count, 6, 'phải có 6 cờ phe 1');
  const bannerMatrix = new THREE.Matrix4();
  const bannerPos = new THREE.Vector3();
  for (let i = 0; i < banners0.count; i += 1) {
    banners0.getMatrixAt(i, bannerMatrix);
    bannerPos.setFromMatrixPosition(bannerMatrix);
    assert.ok(bannerPos.z > 0, `cờ đỏ[${i}] phải ở nửa sân phe 0 (z > 0)`);
  }
  for (let i = 0; i < banners1.count; i += 1) {
    banners1.getMatrixAt(i, bannerMatrix);
    bannerPos.setFromMatrixPosition(bannerMatrix);
    assert.ok(bannerPos.z < 0, `cờ xanh[${i}] phải ở nửa sân phe 1 (z < 0)`);
  }

  const base0 = scene.getObjectByName('base-0');
  const base1 = scene.getObjectByName('base-1');
  assert.ok(base0 && base0.isMesh, 'thiếu căn cứ phe 0');
  assert.ok(base1 && base1.isMesh, 'thiếu căn cứ phe 1');
  assert.equal(base0.position.z, 15, 'căn cứ phe 0 phải ở z = 15');
  assert.equal(base1.position.z, -15, 'căn cứ phe 1 phải ở z = -15');
  assert.ok(Math.abs(base0.rotation.y) < 1e-6, 'căn cứ phe 0 hướng sẵn vào sân');
  assert.ok(Math.abs(base1.rotation.y - Math.PI) < 1e-6, 'căn cứ phe 1 phải xoay PI quanh y');

  const hp0 = scene.getObjectByName('hpbar-0');
  const hp1 = scene.getObjectByName('hpbar-1');
  assert.ok(hp0 && hp0.isMesh, 'thiếu thanh máu hpbar-0');
  assert.ok(hp1 && hp1.isMesh, 'thiếu thanh máu hpbar-1');
  assert.ok(hp0.geometry instanceof THREE.PlaneGeometry, 'thanh máu phải là mặt phẳng');
  assert.ok(
    Math.abs(hp0.parent.position.y - 3.9) < 0.11,
    `thanh máu phải nâng trên lâu đài (~3.9), hiện ${hp0.parent.position.y}`,
  );

  const world = createWorld(7);
  assert.equal(world.bases[0].maxHp, BASE_HP, 'world thật phải có máu căn cứ đầy');
  arena.update(0.016, world);
  assert.ok(Math.abs(hp0.scale.x - 1) < 1e-6, 'máu đầy thì thanh phe 0 phải đầy');
  assert.ok(Math.abs(hp1.scale.x - 1) < 1e-6, 'máu đầy thì thanh phe 1 phải đầy');

  world.bases[0].hp = world.bases[0].maxHp / 2;
  arena.update(0.016, world);
  assert.ok(
    Math.abs(hp0.scale.x - 0.5) < 1e-6,
    `máu còn một nửa thì scale.x phải ≈ 0.5, hiện ${hp0.scale.x}`,
  );
  const barWidth = hp0.geometry.parameters.width;
  const leftEdge = hp0.position.x - (barWidth * 0.5) * hp0.scale.x;
  assert.ok(Math.abs(leftEdge + barWidth / 2) < 1e-6, 'thanh máu phải căn trái');

  // Vừa mất máu thì căn cứ nhún khoảng 3%.
  assert.ok(base0.scale.y < 1, 'căn cứ phải nhún khi mất máu');
  assert.ok(Math.abs(base0.scale.y - 0.97) < 1e-6, `độ nhún phải 3%, hiện ${base0.scale.y}`);
  for (let i = 0; i < 20; i += 1) arena.update(0.016, world);
  assert.ok(Math.abs(base0.scale.y - 1) < 1e-6, 'hiệu ứng nhún phải kết thúc sau 0.15s');

  world.bases[1].hp = 0;
  arena.update(0.016, world);
  assert.equal(hp1.scale.x, 0, 'máu về 0 thì scale.x phải bằng 0');
  assert.ok(Number.isFinite(hp1.scale.x) && hp1.scale.x >= 0, 'scale.x không được âm hay NaN');

  world.bases[1].hp = -50;
  arena.update(0.016, world);
  assert.equal(hp1.scale.x, 0, 'máu âm vẫn phải kẹp về 0');

  const trees = scene.getObjectByName('trees');
  const rocks = scene.getObjectByName('rocks');
  assert.ok(trees instanceof THREE.InstancedMesh, 'cây phải dùng InstancedMesh');
  assert.ok(rocks instanceof THREE.InstancedMesh, 'đá phải dùng InstancedMesh');
  assert.equal(trees.count, 16, 'phải có 16 cây');
  assert.equal(rocks.count, 10, 'phải có 10 đá');

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  for (const mesh of [trees, rocks]) {
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, matrix);
      position.setFromMatrixPosition(matrix);
      assert.ok(
        Math.abs(position.x) > ARENA.halfW + 0.8,
        `${mesh.name}[${i}] phải nằm ngoài mép sân, x = ${position.x}`,
      );
      assert.ok(
        Math.abs(position.x) > ARENA.halfW + 2.2,
        `${mesh.name}[${i}] phải nằm ngoài tường, x = ${position.x}`,
      );
    }
  }

  const crates = scene.getObjectByName('crates');
  const mountains = scene.getObjectByName('mountains');
  assert.ok(crates instanceof THREE.InstancedMesh, 'thùng gỗ phải dùng InstancedMesh');
  assert.ok(mountains instanceof THREE.InstancedMesh, 'núi phải dùng InstancedMesh');
  assert.equal(crates.count, 6, 'phải có 6 thùng gỗ');
  assert.equal(mountains.count, 5, 'phải có 5 núi');
  for (let i = 0; i < crates.count; i += 1) {
    crates.getMatrixAt(i, matrix);
    position.setFromMatrixPosition(matrix);
    assert.ok(
      Math.abs(position.x) > ARENA.halfW + 1.0,
      `thùng[${i}] phải nằm ngoài tường, x = ${position.x}`,
    );
  }
  const expectedMountains = [
    [-12, -30, 2.5],
    [12, -30, 2.5],
    [0, -34, 3.5],
    [-26, -5, 2.5],
    [26, -5, 2.5],
  ];
  const mountainPos = new THREE.Vector3();
  const mountainQuat = new THREE.Quaternion();
  const mountainScale = new THREE.Vector3();
  for (let i = 0; i < mountains.count; i += 1) {
    mountains.getMatrixAt(i, matrix);
    matrix.decompose(mountainPos, mountainQuat, mountainScale);
    assert.ok(Math.abs(mountainPos.x - expectedMountains[i][0]) < 1e-6, `núi[${i}] sai x`);
    assert.ok(Math.abs(mountainPos.z - expectedMountains[i][1]) < 1e-6, `núi[${i}] sai z`);
    assert.ok(Math.abs(mountainScale.x - expectedMountains[i][2]) < 1e-6, `núi[${i}] sai scale`);
  }

  // Cập nhật 100 lần với world thật: không lỗi và ngọn lửa nhấp nháy theo thời gian.
  const flamesWorld = createWorld(7);
  const flameScale = new THREE.Vector3();
  const flameQuat = new THREE.Quaternion();
  flames.getMatrixAt(0, flameMatrix);
  flameMatrix.decompose(flamePos, flameQuat, flameScale);
  const flameBefore = flameScale.y;
  let flameMin = flameBefore;
  let flameMax = flameBefore;
  for (let i = 0; i < 100; i += 1) {
    arena.update(0.016, flamesWorld);
    flames.getMatrixAt(0, flameMatrix);
    flameMatrix.decompose(flamePos, flameQuat, flameScale);
    flameMin = Math.min(flameMin, flameScale.y);
    flameMax = Math.max(flameMax, flameScale.y);
  }
  const flameAfter = flameScale.y;
  assert.ok(
    Math.abs(flameAfter - flameBefore) > 1e-4,
    `scale.y ngọn lửa phải đổi theo thời gian, trước ${flameBefore}, sau ${flameAfter}`,
  );
  assert.ok(flameMax - flameMin > 0.05, 'ngọn lửa phải nhấp nháy đủ rõ');
  assert.ok(
    flameMin >= 0.75 - 1e-6 && flameMax <= 1.25 + 1e-6,
    `scale.y ngọn lửa phải trong 0.75..1.25, hiện ${flameMin}..${flameMax}`,
  );

  console.log('PASS arena.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
