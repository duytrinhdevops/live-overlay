import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KIND, LIMITS } from '../src/core/config.js';
import { UNIT_DEFS } from '../src/sim/units.js';
import { RIGS } from '../src/assets/rigs.js';
import { createWorld, killUnit, spawnUnit, step } from '../src/sim/world.js';
import { createCrowd } from '../src/render/crowd.js';

function countAliveSoldiers(world) {
  let total = 0;
  for (let i = 0; i < world.cap; i += 1) {
    if (world.alive[i] && world.kind[i] === KIND.SOLDIER) total += 1;
  }
  return total;
}

try {
  const scene = new THREE.Scene();
  const crowd = createCrowd(scene);
  assert.equal(typeof crowd.update, 'function');

  const meshes = scene.children.filter((child) => child.isInstancedMesh);
  assert.equal(meshes.length, 2, `cần đúng 2 InstancedMesh, nhận ${meshes.length}`);
  for (const mesh of meshes) {
    assert.equal(mesh.frustumCulled, false);
    assert.equal(mesh.instanceMatrix.usage, THREE.DynamicDrawUsage);
    assert.equal(mesh.instanceMatrix.count, LIMITS.maxPerTeam);
    assert.equal(mesh.material.vertexColors, true);
    assert.ok(
      mesh.material instanceof THREE.MeshLambertMaterial,
      'material phải là MeshLambertMaterial',
    );
    assert.ok(
      Object.prototype.hasOwnProperty.call(mesh.material.defines, 'RIG_INSTANCED'),
      'material phải có define RIG_INSTANCED',
    );
    assert.equal(mesh.material.defines.RIG_INSTANCED, '');
    assert.equal(mesh.geometry.attributes.aAnim.itemSize, 4);
    assert.equal(mesh.geometry.attributes.aAnim.usage, THREE.DynamicDrawUsage);
  }

  const world = createWorld(7);
  const red = [];
  const blue = [];
  for (let i = 0; i < 5; i += 1) {
    const index = spawnUnit(world, 0, KIND.SOLDIER);
    assert.notEqual(index, -1);
    red.push(index);
  }
  for (let i = 0; i < 3; i += 1) {
    const index = spawnUnit(world, 1, KIND.SOLDIER);
    assert.notEqual(index, -1);
    blue.push(index);
  }
  assert.notEqual(spawnUnit(world, 0, KIND.GIANT), -1);

  // Đặt thời gian khác 0 và hồi chiêu 0 để kiểm tra biên độ nhún và hướng mặt xác định.
  world.time = 0.2;
  world.cd.fill(0);
  // Các lính trong phần kiểm cũ coi như đã qua thời gian nảy xuất hiện.
  world.spawnAt.fill(-1);
  crowd.update(world, 1 / 60);

  // mesh 0 là phe Đỏ, mesh 1 là phe Xanh (theo thứ tự TEAMS).
  assert.equal(meshes[0].count, 5, 'crowd phe 0 phải có 5 lính, không tính khổng lồ');
  assert.equal(meshes[1].count, 3, 'crowd phe 1 phải có 3 lính');

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const front = new THREE.Vector3();
  const color = new THREE.Color();

  meshes[0].getMatrixAt(0, matrix);
  position.setFromMatrixPosition(matrix);
  assert.ok(Math.abs(position.x - world.x[red[0]]) < 1e-5, 'x lính đầu phe 0 sai');
  assert.ok(Math.abs(position.z - world.z[red[0]]) < 1e-5, 'z lính đầu phe 0 sai');
  const expectedWalk = Math.min(1, (1 / 60) * 10);
  const expectedBob =
    Math.abs(Math.sin(world.time * 8 + red[0])) * 0.11 * expectedWalk;
  assert.ok(Math.abs(position.y - expectedBob) < 1e-5, 'độ nhún của lính phe 0 sai');

  meshes[1].getMatrixAt(0, matrix);
  position.setFromMatrixPosition(matrix);
  assert.ok(Math.abs(position.x - world.x[blue[0]]) < 1e-5, 'x lính đầu phe 1 sai');
  assert.ok(Math.abs(position.z - world.z[blue[0]]) < 1e-5, 'z lính đầu phe 1 sai');

  // Mặt trước mô hình (-z) hướng theo hướng hành quân khi chưa có mục tiêu.
  meshes[0].getMatrixAt(0, matrix);
  matrix.decompose(position, rotation, scale);
  const expectedScale = UNIT_DEFS[KIND.SOLDIER].scale * 1.35;
  assert.ok(
    Math.abs(scale.x - expectedScale) < 1e-5 &&
      Math.abs(scale.y - expectedScale) < 1e-5 &&
      Math.abs(scale.z - expectedScale) < 1e-5,
    `scale lính phải ≈ ${expectedScale}, nhận ${scale.x}, ${scale.y}, ${scale.z}`,
  );
  front.set(0, 0, -1).applyQuaternion(rotation);
  assert.ok(front.z < -0.99, `lính phe 0 phải hướng -z, nhận ${front.z}`);
  meshes[1].getMatrixAt(0, matrix);
  matrix.decompose(position, rotation, scale);
  front.set(0, 0, -1).applyQuaternion(rotation);
  assert.ok(front.z > 0.99, `lính phe 1 phải hướng +z, nhận ${front.z}`);

  // Giết 2 lính phe 0 rồi cập nhật: chỉ còn 3 lính trong mesh.
  killUnit(world, red[0]);
  killUnit(world, red[2]);
  crowd.update(world, 1 / 60);
  assert.equal(meshes[0].count, 3, 'phe 0 phải còn 3 lính sau khi giết 2');
  assert.equal(meshes[1].count, 3, 'phe 1 giữ nguyên 3 lính');

  meshes[0].getMatrixAt(0, matrix);
  position.setFromMatrixPosition(matrix);
  assert.ok(Math.abs(position.x - world.x[red[1]]) < 1e-5, 'x lính đầu còn sống sai');
  assert.ok(Math.abs(position.z - world.z[red[1]]) < 1e-5, 'z lính đầu còn sống sai');

  // Có mục tiêu: quay mặt về phía mục tiêu (+x).
  world.x[red[1]] = 0;
  world.z[red[1]] = 0;
  world.x[blue[0]] = 2;
  world.z[blue[0]] = 0;
  world.target[red[1]] = blue[0];
  crowd.update(world, 1 / 60);
  meshes[0].getMatrixAt(0, matrix);
  matrix.decompose(position, rotation, scale);
  front.set(0, 0, -1).applyQuaternion(rotation);
  assert.ok(front.x > 0.99, `lính phải quay về mục tiêu +x, nhận ${front.x}`);

  // Trong tầm đánh thì không nhún khi hồi chiêu thấp.
  world.time = 0.25;
  world.x[blue[0]] = 0.5;
  world.z[blue[0]] = 0;
  world.cd[red[1]] = 0;
  for (let i = 0; i < 61; i += 1) crowd.update(world, 1 / 60);
  meshes[0].getMatrixAt(0, matrix);
  position.setFromMatrixPosition(matrix);
  assert.ok(Math.abs(position.y) < 1e-5, 'lính đứng lâu trong tầm đánh không được nhún');

  // Hồi chiêu cao nhưng không có mục tiêu: không còn lắc quanh trục z, aAnim báo không đánh.
  world.target[red[1]] = -1;
  world.cd[red[1]] = 0.8;
  crowd.update(world, 1 / 60);
  meshes[0].getMatrixAt(0, matrix);
  const roll = Math.atan2(matrix.elements[1], matrix.elements[0]);
  assert.ok(Math.abs(roll) < 1e-4, `không được lắc quanh trục z nữa, nhận ${roll}`);
  const idleAnim = meshes[0].geometry.attributes.aAnim.array;
  assert.equal(idleAnim[2], -1, 'không có mục tiêu thì không được đánh');

  // Chạy 200 lần cập nhật cùng mô phỏng thật, không ném lỗi.
  world.target.fill(-1);
  world.cd.fill(0);
  for (let i = 0; i < 200; i += 1) {
    step(world, 1 / 60);
    crowd.update(world, 1 / 60);
    assert.ok(meshes[0].count <= LIMITS.maxPerTeam && meshes[1].count <= LIMITS.maxPerTeam);
    assert.equal(meshes[0].count + meshes[1].count, countAliveSoldiers(world));
  }

  // (a) Vừa bị đánh thì nhấp nháy sáng, sau 0.16 giây trở lại bình thường.
  const flashScene = new THREE.Scene();
  const flashCrowd = createCrowd(flashScene);
  const flashMesh = flashScene.children.filter((child) => child.isInstancedMesh);
  const flashWorld = createWorld(11);
  const hurtSlot = spawnUnit(flashWorld, 0, KIND.SOLDIER);
  assert.notEqual(hurtSlot, -1);
  flashWorld.time = 10;
  flashWorld.spawnAt[hurtSlot] = 0;
  flashWorld.hurt[hurtSlot] = 10;
  flashCrowd.update(flashWorld, 1 / 60);
  assert.ok(flashMesh[0].instanceColor, 'phải cấp phát instanceColor cho mesh');
  flashMesh[0].getColorAt(0, color);
  assert.ok(color.r > 1.3, `lính vừa bị đánh phải sáng lên, nhận r=${color.r}`);
  flashWorld.time = 10.3;
  flashCrowd.update(flashWorld, 1 / 60);
  flashMesh[0].getColorAt(0, color);
  assert.ok(color.r <= 1.05, `hết nhấp nháy phải về màu gốc, nhận r=${color.r}`);

  // (b) Lính mới xuất hiện thì nảy nhỏ rồi trở lại kích thước đầy đủ.
  const popScene = new THREE.Scene();
  const popCrowd = createCrowd(popScene);
  const popMesh = popScene.children.filter((child) => child.isInstancedMesh);
  const popWorld = createWorld(12);
  const popSlot = spawnUnit(popWorld, 0, KIND.SOLDIER);
  assert.notEqual(popSlot, -1);
  popWorld.spawnAt[popSlot] = popWorld.time;
  popCrowd.update(popWorld, 1 / 60);
  popMesh[0].getMatrixAt(0, matrix);
  matrix.decompose(position, rotation, scale);
  const fullScale = UNIT_DEFS[KIND.SOLDIER].scale * 1.35;
  assert.ok(scale.x < 0.6 * fullScale, `lính vừa sinh phải nhỏ hơn 0.6 lần scale đầy đủ, nhận ${scale.x}`);
  popWorld.time += 0.4;
  popCrowd.update(popWorld, 1 / 60);
  popMesh[0].getMatrixAt(0, matrix);
  matrix.decompose(position, rotation, scale);
  assert.ok(
    Math.abs(scale.x - fullScale) <= fullScale * 0.03 &&
      Math.abs(scale.y - fullScale) <= fullScale * 0.03 &&
      Math.abs(scale.z - fullScale) <= fullScale * 0.03,
    `sau khi nảy xong scale phải ≈ ${fullScale}, nhận ${scale.x}, ${scale.y}, ${scale.z}`,
  );

  // (c) World giả không có hurt/spawnAt vẫn cập nhật được.
  const bareWorld = {
    time: 0,
    cap: 1,
    alive: new Uint8Array([1]),
    kind: new Uint8Array([KIND.SOLDIER]),
    team: new Uint8Array([0]),
    target: new Int16Array([-1]),
    x: new Float32Array([0]),
    z: new Float32Array([0]),
    cd: new Float32Array([0]),
  };
  assert.doesNotThrow(() => crowd.update(bareWorld, 1 / 60));

  // (d) Thuộc tính aAnim phản ánh đi bộ, đứng đánh và pha tăng theo world.time.
  const animScene = new THREE.Scene();
  const animCrowd = createCrowd(animScene);
  const animMeshes = animScene.children.filter((child) => child.isInstancedMesh);
  const animWorld = createWorld(13);
  const animRed = spawnUnit(animWorld, 0, KIND.SOLDIER);
  assert.notEqual(animRed, -1);
  animWorld.spawnAt.fill(-1);
  animWorld.time = 0.3;
  for (let i = 0; i < 20; i += 1) animCrowd.update(animWorld, 0.016);
  const walkAnim = animMeshes[0].geometry.attributes.aAnim.array;
  assert.ok(walkAnim[1] > 0.8, `lính đi bộ phải có walk > 0.8, nhận ${walkAnim[1]}`);
  assert.equal(walkAnim[2], -1, 'lính chưa có mục tiêu thì không được đánh');

  const animBlue = spawnUnit(animWorld, 1, KIND.SOLDIER);
  assert.notEqual(animBlue, -1);
  animWorld.x[animRed] = 0;
  animWorld.z[animRed] = 0;
  animWorld.x[animBlue] = 0;
  animWorld.z[animBlue] = 0;
  animWorld.target[animRed] = animBlue;
  animWorld.cd[animRed] = UNIT_DEFS[KIND.SOLDIER].cooldown * 0.9;
  for (let i = 0; i < 30; i += 1) animCrowd.update(animWorld, 0.016);
  const attackAnim = animMeshes[0].geometry.attributes.aAnim.array;
  assert.ok(
    attackAnim[2] > 0 && attackAnim[2] < 1,
    `lính đứng đánh phải có attack trong (0, 1), nhận ${attackAnim[2]}`,
  );
  assert.ok(
    attackAnim[1] < 0.5,
    `lính đứng đánh phải có walk < 0.5, nhận ${attackAnim[1]}`,
  );

  animWorld.time = 2;
  animCrowd.update(animWorld, 0.016);
  const phaseA = animMeshes[0].geometry.attributes.aAnim.array[0];
  animWorld.time = 3;
  animCrowd.update(animWorld, 0.016);
  const phaseB = animMeshes[0].geometry.attributes.aAnim.array[0];
  assert.ok(phaseB > phaseA, `pha phải tăng theo world.time: ${phaseA} -> ${phaseB}`);
  assert.ok(
    Math.abs(phaseB - phaseA - RIGS.soldier.freq) < 1e-4,
    `pha phải tăng đúng freq theo world.time, nhận ${phaseB - phaseA}`,
  );

  // (e) Lính bị chậm ngả màu băng, hết chậm trở lại bình thường.
  const slowScene = new THREE.Scene();
  const slowCrowd = createCrowd(slowScene);
  const slowMeshes = slowScene.children.filter((child) => child.isInstancedMesh);
  const slowWorld = createWorld(14);
  const slowRed = spawnUnit(slowWorld, 0, KIND.SOLDIER);
  const slowBlue = spawnUnit(slowWorld, 1, KIND.SOLDIER);
  assert.notEqual(slowRed, -1);
  assert.notEqual(slowBlue, -1);
  slowWorld.spawnAt.fill(-1);
  slowWorld.hurt.fill(-1000);
  slowWorld.slowUntil = [100, 0];
  slowWorld.time = 10;
  slowCrowd.update(slowWorld, 1 / 60);
  slowMeshes[0].getColorAt(0, color);
  assert.ok(color.b > color.r, `lính bị chậm phải ngả xanh băng, nhận r=${color.r} b=${color.b}`);
  assert.ok(Math.abs(color.r - 0.72) <= 0.02, `r lính bị chậm phải ≈ 0.72, nhận ${color.r}`);
  assert.ok(Math.abs(color.b - 1.35) <= 0.02, `b lính bị chậm phải ≈ 1.35, nhận ${color.b}`);
  slowMeshes[1].getColorAt(0, color);
  assert.ok(
    Math.abs(color.r - 1) <= 0.02 &&
      Math.abs(color.g - 1) <= 0.02 &&
      Math.abs(color.b - 1) <= 0.02,
    `lính phe không bị chậm phải giữ màu gốc, nhận ${color.r}, ${color.g}, ${color.b}`,
  );
  slowWorld.time = 200;
  slowCrowd.update(slowWorld, 1 / 60);
  slowMeshes[0].getColorAt(0, color);
  assert.ok(
    Math.abs(color.r - 1) <= 0.02 &&
      Math.abs(color.g - 1) <= 0.02 &&
      Math.abs(color.b - 1) <= 0.02,
    `hết chậm phải trở lại màu gốc, nhận ${color.r}, ${color.g}, ${color.b}`,
  );

  // World giả không có slowUntil vẫn cập nhật được.
  const slowBareWorld = {
    time: 10,
    cap: 1,
    alive: new Uint8Array([1]),
    kind: new Uint8Array([KIND.SOLDIER]),
    team: new Uint8Array([0]),
    target: new Int16Array([-1]),
    x: new Float32Array([0]),
    z: new Float32Array([0]),
    cd: new Float32Array([0]),
  };
  assert.doesNotThrow(() => slowCrowd.update(slowBareWorld, 1 / 60));

  console.log('PASS crowd.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
