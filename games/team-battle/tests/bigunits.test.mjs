import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KIND, LIMITS, TEAMS } from '../src/core/config.js';
import { UNIT_DEFS } from '../src/sim/units.js';
import { createWorld, spawnUnit, killUnit } from '../src/sim/world.js';
import { createBigUnits } from '../src/render/bigunits.js';

function visibleUnitMeshes(scene) {
  const list = [];
  scene.traverse((obj) => {
    // Mesh đơn vị là con trực tiếp của scene; thanh máu là mesh con bên trong nên bỏ qua.
    if (obj.isMesh && obj.visible && obj.parent === scene) list.push(obj);
  });
  return list;
}

function findAt(meshes, x, z) {
  return meshes.find(
    (mesh) => Math.abs(mesh.position.x - x) < 1e-4 && Math.abs(mesh.position.z - z) < 1e-4,
  );
}

function barOf(mesh) {
  const bars = mesh.children.filter((child) => child.isMesh);
  assert.equal(bars.length, 1, `mesh ${mesh.name} phải có đúng 1 thanh máu con`);
  return bars[0];
}

try {
  const scene = new THREE.Scene();
  const big = createBigUnits(scene);
  assert.equal(typeof big.update, 'function', 'createBigUnits phải trả về { update }');

  const poolMeshes = scene.children.filter((obj) => obj.isMesh);
  const expectedPool = TEAMS.length * 2 * LIMITS.maxBigPerTeam;
  assert.equal(
    poolMeshes.length,
    expectedPool,
    `hồ bơi phải có ${expectedPool} mesh dựng sẵn, hiện có ${poolMeshes.length}`,
  );
  assert.equal(visibleUnitMeshes(scene).length, 0, 'ban đầu chưa đơn vị nào hiện');
  let hiddenAny = 0;
  scene.traverse((obj) => {
    if (obj.isMesh && obj.visible) hiddenAny += 1;
  });
  assert.equal(hiddenAny, 0, 'ban đầu mọi mesh và thanh máu phải ẩn');

  const geometries = new Set();
  const materials = new Set();
  for (const mesh of poolMeshes) {
    geometries.add(mesh.geometry);
    materials.add(mesh.material);
    const [kindName, teamText, slotText] = mesh.name.split('-');
    const teamId = Number(teamText);
    const slot = Number(slotText);
    assert.ok(kindName === 'giant' || kindName === 'hero', `tên mesh sai: ${mesh.name}`);
    assert.ok(teamId === 0 || teamId === 1, `phe mesh sai: ${mesh.name}`);
    assert.ok(slot >= 0 && slot < LIMITS.maxBigPerTeam, `ô hồ bơi sai: ${mesh.name}`);
    assert.equal(mesh.visible, false, `${mesh.name} phải ẩn ban đầu`);
    assert.ok(mesh.material instanceof THREE.MeshLambertMaterial, 'đơn vị lớn phải dùng Lambert');
    assert.equal(mesh.material.vertexColors, true, 'material phải bật vertexColors');
    assert.ok(
      mesh.material.userData.uAnim instanceof THREE.Vector4,
      `${mesh.name} phải có material.userData.uAnim`,
    );

    const kind = kindName === 'giant' ? KIND.GIANT : KIND.HERO;
    assert.ok(
      Math.abs(mesh.scale.x - UNIT_DEFS[kind].scale * 1.15) < 1e-6,
      `${mesh.name} phải có scale ${UNIT_DEFS[kind].scale * 1.15}`,
    );
    const expectedYaw = teamId === 0 ? 0 : Math.PI;
    assert.ok(Math.abs(mesh.rotation.y - expectedYaw) < 1e-6, `${mesh.name} xoay sai hướng`);

    const bar = barOf(mesh);
    assert.ok(bar.geometry instanceof THREE.BoxGeometry, 'thanh máu phải là BoxGeometry mỏng');
    assert.equal(bar.visible, false, 'thanh máu chưa dùng phải ẩn');
    assert.equal(bar.material.color.getHex(), TEAMS[teamId].color, 'thanh máu phải mang màu phe');
    assert.ok(bar.position.y > 1, 'thanh máu phải nằm phía trên đầu mô hình');
  }
  assert.equal(geometries.size, 4, 'geometry phải dùng chung theo từng (phe, loại)');
  assert.equal(materials.size, expectedPool, 'mỗi mesh trong hồ bơi phải có material riêng');

  const giantPoolMesh = scene.getObjectByName('giant-0-0');
  const heroPoolMesh = scene.getObjectByName('hero-0-0');
  assert.ok(giantPoolMesh && heroPoolMesh, 'thiếu mesh mẫu khổng lồ hoặc tướng');
  assert.notEqual(
    giantPoolMesh.material.customProgramCacheKey(),
    heroPoolMesh.material.customProgramCacheKey(),
    'khổng lồ và tướng phải dùng customProgramCacheKey khác nhau',
  );

  const world = createWorld(123);
  const giantA = spawnUnit(world, 0, KIND.GIANT);
  const giantB = spawnUnit(world, 0, KIND.GIANT);
  const hero0 = spawnUnit(world, 0, KIND.HERO);
  const hero1 = spawnUnit(world, 1, KIND.HERO);
  assert.ok(giantA >= 0 && giantB >= 0 && hero0 >= 0 && hero1 >= 0, 'spawn thất bại');

  world.x[giantA] = -3;
  world.z[giantA] = 10;
  world.x[giantB] = 2;
  world.z[giantB] = 9;
  world.x[hero0] = 0;
  world.z[hero0] = 8;
  world.x[hero1] = 1.5;
  world.z[hero1] = -6;
  world.cd.fill(0);
  world.time = 0.8;

  big.update(world, 0.016);

  const afterFirst = visibleUnitMeshes(scene);
  assert.equal(afterFirst.length, 4, `phải có đúng 4 mesh hiện, hiện có ${afterFirst.length}`);

  const giantAMesh = findAt(afterFirst, world.x[giantA], world.z[giantA]);
  const giantBMesh = findAt(afterFirst, world.x[giantB], world.z[giantB]);
  const hero0Mesh = findAt(afterFirst, world.x[hero0], world.z[hero0]);
  const hero1Mesh = findAt(afterFirst, world.x[hero1], world.z[hero1]);
  assert.ok(giantAMesh, 'thiếu mesh khổng lồ A đúng vị trí');
  assert.ok(giantBMesh, 'thiếu mesh khổng lồ B đúng vị trí');
  assert.ok(hero0Mesh, 'thiếu mesh tướng phe 0 đúng vị trí');
  assert.ok(hero1Mesh, 'thiếu mesh tướng phe 1 đúng vị trí');
  for (const mesh of afterFirst) {
    assert.ok(
      mesh.material.userData.uAnim instanceof THREE.Vector4,
      `${mesh.name} đang hiện phải có material.userData.uAnim`,
    );
  }
  assert.equal(
    new Set(afterFirst.map((mesh) => mesh.material)).size,
    afterFirst.length,
    'hai mesh đang hiện không được dùng chung material',
  );

  assert.ok(giantAMesh.position.y > 0, 'khổng lồ phải nhún theo world.time');
  assert.ok(Math.abs(giantAMesh.rotation.z) > 1e-4, 'khổng lồ phải lắc theo world.time');
  assert.ok(Math.abs(hero0Mesh.rotation.y) < 1e-6, 'phe 0 phải hướng -z');
  assert.ok(Math.abs(hero1Mesh.rotation.y - Math.PI) < 1e-6, 'phe 1 phải hướng +z');
  assert.ok(Math.abs(giantAMesh.rotation.x) < 1e-6, 'chưa đánh thì khổng lồ không nghiêng');

  const giantBBar = barOf(giantBMesh);
  assert.ok(Math.abs(giantBBar.scale.x - 1) < 1e-6, 'máu đầy thì thanh máu phải đầy');

  // Giảm máu còn một nửa -> thanh máu co còn 0.5, không tạo mesh mới.
  world.hp[giantB] = world.maxHp[giantB] * 0.5;
  big.update(world, 0.016);
  const afterHalf = visibleUnitMeshes(scene);
  const giantBHalfMesh = findAt(afterHalf, world.x[giantB], world.z[giantB]);
  assert.ok(giantBHalfMesh, 'mất mesh khổng lồ B sau khi cập nhật');
  const halfBar = barOf(giantBHalfMesh);
  assert.strictEqual(halfBar, giantBBar, 'thanh máu phải được tái sử dụng, không tạo mới');
  assert.ok(
    Math.abs(halfBar.scale.x - 0.5) < 1e-5,
    `máu còn một nửa thì scale.x phải ≈ 0.5, hiện ${halfBar.scale.x}`,
  );

  // Vừa vung đòn (cd > cooldown * 0.6) -> nghiêng về phía hành quân.
  world.cd[giantB] = UNIT_DEFS[KIND.GIANT].cooldown;
  world.cd[hero1] = UNIT_DEFS[KIND.HERO].cooldown;
  world.cd[hero0] = 0;
  big.update(world, 0.016);
  const afterSwing = visibleUnitMeshes(scene);
  const giantBSwing = findAt(afterSwing, world.x[giantB], world.z[giantB]);
  const hero1Swing = findAt(afterSwing, world.x[hero1], world.z[hero1]);
  const hero0Swing = findAt(afterSwing, world.x[hero0], world.z[hero0]);
  assert.ok(giantBSwing.rotation.x < -1e-4, 'khổng lồ phe 0 phải nghiêng về -z khi vung đòn');
  assert.ok(hero1Swing.rotation.x > 1e-4, 'tướng phe 1 phải nghiêng về +z khi vung đòn');
  assert.ok(Math.abs(hero0Swing.rotation.x) < 1e-6, 'tướng phe 0 chưa đánh thì không nghiêng');

  // Về đúng ngưỡng 0.6 * cooldown thì thẳng người lại.
  world.cd[giantB] = UNIT_DEFS[KIND.GIANT].cooldown * 0.6;
  world.cd[hero1] = 0;
  big.update(world, 0.016);
  const afterCalm = visibleUnitMeshes(scene);
  assert.ok(
    Math.abs(findAt(afterCalm, world.x[giantB], world.z[giantB]).rotation.x) < 1e-6,
    'cd không vượt ngưỡng thì không được nghiêng',
  );

  // Một khổng lồ chết -> hồ bơi giải phóng mesh, còn đúng 3 mesh hiện.
  killUnit(world, giantA);
  big.update(world, 0.016);
  const afterKill = visibleUnitMeshes(scene);
  assert.equal(afterKill.length, 3, `sau khi giết phải còn 3 mesh hiện, hiện có ${afterKill.length}`);
  assert.equal(findAt(afterKill, -3, 10), undefined, 'vị trí khổng lồ đã chết phải bị ẩn');
  const freedGiant = scene.getObjectByName('giant-0-1');
  assert.ok(freedGiant, 'thiếu mesh khổng lồ dự phòng');
  assert.equal(freedGiant.visible, false, 'mesh trống trong hồ phải ẩn');
  assert.equal(barOf(freedGiant).visible, false, 'thanh máu của mesh trống phải ẩn');
  const reusedGiant = findAt(afterKill, world.x[giantB], world.z[giantB]);
  assert.ok(reusedGiant, 'khổng lồ còn sống phải được gán lại mesh trống');
  assert.ok(
    Math.abs(barOf(reusedGiant).scale.x - 0.5) < 1e-5,
    'thanh máu phải giữ tỉ lệ máu sau khi đổi ô hồ bơi',
  );

  // Không còn đơn vị lớn sống (chỉ còn lính) -> ẩn hết.
  world.alive.fill(0);
  spawnUnit(world, 0, KIND.SOLDIER);
  big.update(world, 0.016);
  assert.equal(visibleUnitMeshes(scene).length, 0, 'không còn khổng lồ/tướng thì phải ẩn hết');
  let visibleTotal = 0;
  scene.traverse((obj) => {
    if (obj.isMesh && obj.visible) visibleTotal += 1;
  });
  assert.equal(visibleTotal, 0, 'khi hồ bơi rỗng thì cả thanh máu phải ẩn');

  // (a) Vừa spawn thì thu nhỏ, sau 0.5s trở về kích thước đầy đủ.
  const popScene = new THREE.Scene();
  const popBig = createBigUnits(popScene);
  const popWorld = createWorld(456);
  const popGiant = spawnUnit(popWorld, 0, KIND.GIANT);
  assert.ok(popGiant >= 0, 'spawn thử hiệu ứng nảy thất bại');
  popWorld.x[popGiant] = 4;
  popWorld.z[popGiant] = 5;
  popWorld.cd.fill(0);
  const fullScale = UNIT_DEFS[KIND.GIANT].scale * 1.15;
  popWorld.time = 2;
  popWorld.spawnAt[popGiant] = popWorld.time;
  popBig.update(popWorld, 0.016);
  const bornMesh = findAt(visibleUnitMeshes(popScene), 4, 5);
  assert.ok(bornMesh, 'thiếu mesh vừa spawn');
  assert.ok(
    bornMesh.scale.x < 0.6 * fullScale,
    `vừa spawn scale.x phải nhỏ hơn 0.6 lần đầy đủ, hiện ${bornMesh.scale.x}`,
  );
  popWorld.time += 0.5;
  popBig.update(popWorld, 0.016);
  assert.ok(
    Math.abs(bornMesh.scale.x - fullScale) <= fullScale * 0.02,
    `sau 0.5s scale.x phải về đầy đủ, hiện ${bornMesh.scale.x}`,
  );

  // (b) Vừa bị đánh thì bẹt nhẹ, sau 0.2s trở về kích thước đầy đủ.
  popWorld.spawnAt[popGiant] = popWorld.time - 2;
  popWorld.hurt[popGiant] = popWorld.time;
  popBig.update(popWorld, 0.016);
  const hurtMesh = findAt(visibleUnitMeshes(popScene), 4, 5);
  assert.ok(hurtMesh, 'thiếu mesh khi bị đánh');
  assert.ok(hurtMesh.scale.x > fullScale, 'vừa bị đánh scale.x phải lớn hơn đầy đủ');
  assert.ok(hurtMesh.scale.y < fullScale, 'vừa bị đánh scale.y phải nhỏ hơn đầy đủ');
  popWorld.time += 0.2;
  popBig.update(popWorld, 0.016);
  assert.ok(
    Math.abs(hurtMesh.scale.x - fullScale) <= fullScale * 0.02,
    `sau 0.2s scale.x phải về đầy đủ, hiện ${hurtMesh.scale.x}`,
  );
  assert.ok(
    Math.abs(hurtMesh.scale.y - fullScale) <= fullScale * 0.02,
    `sau 0.2s scale.y phải về đầy đủ, hiện ${hurtMesh.scale.y}`,
  );

  // Đơn vị đang đi không có địch: walkAmt mượt lên, uAnim.y > 0.8 và không đánh.
  const animScene = new THREE.Scene();
  const animBig = createBigUnits(animScene);
  const animWorld = createWorld(789);
  const walkGiant = spawnUnit(animWorld, 0, KIND.GIANT);
  assert.ok(walkGiant >= 0, 'spawn khổng lồ cho kiểm uAnim thất bại');
  animWorld.x[walkGiant] = 3;
  animWorld.z[walkGiant] = 4;
  for (let n = 0; n < 20; n += 1) {
    animWorld.time += 0.016;
    animBig.update(animWorld, 0.016);
  }
  const walkMesh = findAt(visibleUnitMeshes(animScene), 3, 4);
  assert.ok(walkMesh, 'thiếu mesh khổng lồ khi kiểm walkAmt');
  const walkAnim = walkMesh.material.userData.uAnim;
  assert.ok(walkAnim.y > 0.8, `walkAmt sau 20 khung phải > 0.8, hiện ${walkAnim.y}`);
  assert.equal(walkAnim.z, -1, 'không có địch thì uAnim.z phải là -1');

  // Khổng lồ có mục tiêu là lính địch và vừa vung đòn -> uAnim.z trong (0, 1).
  const enemySoldier = spawnUnit(animWorld, 1, KIND.SOLDIER);
  assert.ok(enemySoldier >= 0, 'spawn lính địch thất bại');
  animWorld.target[walkGiant] = enemySoldier;
  animWorld.cd[walkGiant] = UNIT_DEFS[KIND.GIANT].cooldown * 0.9;
  animBig.update(animWorld, 0.016);
  assert.ok(
    walkAnim.z > 0 && walkAnim.z < 1,
    `uAnim.z khi đánh phải trong (0, 1), hiện ${walkAnim.z}`,
  );

  // Chạy liên tục 100 khung với cả hai loại đơn vị, không được lỗi.
  const loopScene = new THREE.Scene();
  const loopBig = createBigUnits(loopScene);
  const loopWorld = createWorld(987);
  const loopGiant = spawnUnit(loopWorld, 0, KIND.GIANT);
  const loopHero = spawnUnit(loopWorld, 1, KIND.HERO);
  assert.ok(loopGiant >= 0 && loopHero >= 0, 'spawn kiểm vòng lặp thất bại');
  for (let n = 0; n < 100; n += 1) {
    loopWorld.time += 1 / 60;
    loopBig.update(loopWorld, 1 / 60);
  }
  assert.equal(visibleUnitMeshes(loopScene).length, 2, 'sau 100 khung phải còn đủ 2 đơn vị lớn');

  console.log('PASS bigunits.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
