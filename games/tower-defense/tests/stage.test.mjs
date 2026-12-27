import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStage } from '../src/render/stage.js';
import { createWorld } from '../src/sim/world.js';

const OLD_CAMERA_DISTANCE_546_960 = 58.164864;

function createFakeRenderer() {
  const calls = { render: 0, setSize: 0, dispose: 0, cameraPositions: [] };
  const renderer = {
    shadowMap: { enabled: true },
    render(scene, camera) {
      calls.render += 1;
      if (camera && camera.position) {
        calls.cameraPositions.push({ x: camera.position.x, y: camera.position.y, z: camera.position.z });
      }
    },
    setSize() { calls.setSize += 1; },
    dispose() { calls.dispose += 1; },
  };
  return { renderer, calls };
}

function allFxRings(scene, type) {
  const prefix = type ? `fx-ring-${type}-` : 'fx-ring-';
  const list = [];
  scene.traverse((object) => {
    if (
      object.isMesh
      && object.geometry
      && object.geometry.type === 'RingGeometry'
      && typeof object.name === 'string'
      && object.name.startsWith(prefix)
    ) {
      list.push(object);
    }
  });
  return list;
}

function visibleFxRings(scene, type) {
  return allFxRings(scene, type).filter((ring) => ring.visible);
}

function findFlashMesh(scene) {
  let found = null;
  scene.traverse((object) => {
    if (
      object.isMesh
      && object.geometry
      && object.geometry.type === 'PlaneGeometry'
      && object.material
      && object.material.color
      && object.material.color.getHexString() === 'ffffff'
      && object.material.depthTest === false
    ) {
      found = object;
    }
  });
  return found;
}

function measureFrameMargins(camera, map) {
  const point = new THREE.Vector3();
  const margins = { left: 1, right: 1, bottom: 1, top: 1 };
  const visit = (x, z) => {
    point.set(x, 0, z).project(camera);
    const nx = (point.x + 1) / 2;
    const ny = (point.y + 1) / 2;
    margins.left = Math.min(margins.left, nx);
    margins.right = Math.min(margins.right, 1 - nx);
    margins.bottom = Math.min(margins.bottom, ny);
    margins.top = Math.min(margins.top, 1 - ny);
  };
  for (const slot of map.slots) visit(slot.x, slot.z);
  for (let row = 0; row < map.rows; row += 1) {
    for (let col = 0; col < map.cols; col += 1) {
      if (!map.isPath(col, row)) continue;
      const world = map.cellToWorld(col, row, {});
      visit(world.x, world.z);
    }
  }
  return margins;
}

function measureCastleBaseMargins(camera, castle) {
  const point = new THREE.Vector3();
  const margins = { left: 1, right: 1, bottom: 1, top: 1 };
  const visit = (x, z) => {
    point.set(x, 0, z).project(camera);
    const nx = (point.x + 1) / 2;
    const ny = (point.y + 1) / 2;
    margins.left = Math.min(margins.left, nx);
    margins.right = Math.min(margins.right, 1 - nx);
    margins.bottom = Math.min(margins.bottom, ny);
    margins.top = Math.min(margins.top, 1 - ny);
  };
  const x = castle.position.x;
  const z = castle.position.z;
  const frontZ = z < 0 ? z - 3 : z + 3;
  visit(x - 3, z);
  visit(x + 3, z);
  visit(x, frontZ);
  visit(x - 3, frontZ);
  visit(x + 3, frontZ);
  return margins;
}

try {
  const { renderer, calls } = createFakeRenderer();
  const canvas = { width: 540, height: 960 };
  const stage = createStage(canvas, { renderer });

  assert.equal(stage.renderer, renderer, 'phải dùng renderer được tiêm');
  assert.equal(renderer.shadowMap.enabled, false, 'không bật shadow map');
  assert.equal(`#${stage.scene.background.getHexString()}`, '#8fd0ff', 'nền trời đúng màu');
  assert.ok(stage.scene.fog, 'sân khấu phải có sương nhẹ');
  assert.equal(`#${stage.scene.fog.color.getHexString()}`, '#bfe6ff', 'màu sương đúng');
  assert.equal(stage.scene.fog.near, 40, 'sương bắt đầu ở 40');
  assert.equal(stage.scene.fog.far, 140, 'sương kết thúc ở 140');
  assert.ok(stage.scene.getObjectByName('skyDome'), 'createStage phải dùng createSky');
  assert.ok(stage.sky, 'stage phải giữ sky');
  assert.ok(stage.particles, 'stage phải tạo particles');
  assert.ok(stage.fx, 'stage phải tạo fx');
  assert.equal(allFxRings(stage.scene).length, 32, 'fx dựng sẵn 32 vòng');
  assert.equal(visibleFxRings(stage.scene).length, 0, 'vòng fx ban đầu phải ẩn');
  let particleCount = 0;
  stage.scene.traverse((object) => {
    if (object.isPoints && object.name === 'tower-defense-particles') particleCount += 1;
  });
  assert.equal(particleCount, 1, 'chỉ tạo một hệ hạt cho sân khấu');

  const lights = [];
  stage.scene.traverse((object) => {
    if (object.isLight) lights.push(object);
  });
  const hemi = lights.find((light) => light.isHemisphereLight);
  const dir = lights.find((light) => light.isDirectionalLight);
  assert.ok(hemi, 'phải có HemisphereLight');
  assert.ok(dir, 'phải có DirectionalLight');
  assert.equal(`#${hemi.color.getHexString()}`, '#ffffff', 'HemisphereLight trời sáng');
  assert.equal(`#${hemi.groundColor.getHexString()}`, '#5a7a4a', 'HemisphereLight đất xanh');
  assert.equal(hemi.intensity, 1.1, 'HemisphereLight cường độ 1.1');
  assert.equal(`#${dir.color.getHexString()}`, '#fff6e0', 'DirectionalLight màu nắng');
  assert.equal(dir.intensity, 1.4, 'DirectionalLight cường độ 1.4');

  const cam = stage.camera;
  assert.ok(cam.isPerspectiveCamera, 'camera phải là PerspectiveCamera');
  assert.equal(cam.fov, 45, 'FOV camera phải là 45');
  assert.ok(cam.position.y > 0 && cam.position.z > 0, 'camera phải ở phía +z cao');
  const portraitDistance = cam.position.length();
  assert.ok(Math.abs(cam.aspect - 9 / 16) < 1e-6, 'aspect ban đầu phải 9:16');

  stage.resize(960, 540);
  assert.ok(Math.abs(cam.aspect - 16 / 9) < 1e-6, 'resize phải đổi aspect');
  assert.ok(cam.position.length() < portraitDistance, 'khung ngang camera phải gần hơn khung dọc');
  assert.ok(cam.position.y > 0 && cam.position.z > 0, 'camera vẫn ở phía +z cao sau resize');
  stage.resize(540, 960);

  const world = createWorld({ seed: 3 });
  stage.setMap(world.map);
  assert.ok(stage.enemies, 'setMap phải tạo enemies');
  assert.ok(stage.towers, 'setMap phải tạo towers');
  assert.ok(stage.mapMesh, 'setMap phải tạo mapMesh');

  stage.resize(546, 960);
  assert.ok(Math.abs(cam.aspect - 546 / 960) < 1e-6, 'aspect sau resize 546x960 phải khớp');
  const cameraDirection = cam.getWorldDirection(new THREE.Vector3()).negate().normalize();
  const cameraTargetDistance = cam.position.y / cameraDirection.y;
  assert.ok(
    cameraTargetDistance < OLD_CAMERA_DISTANCE_546_960,
    'khoảng cách camera-tới-điểm ngắm phải nhỏ hơn khoảng cách ngắm gốc cũ',
  );
  const frameMargins = measureFrameMargins(cam, world.map);
  assert.ok(
    frameMargins.left >= 0.02 && frameMargins.right >= 0.02,
    'slot và đường đi phải nằm trong 0.02 <= nx <= 0.98',
  );
  assert.ok(
    frameMargins.bottom >= 0.01 && frameMargins.top >= 0.12,
    'slot và đường đi phải nằm trong 0.01 <= ny <= 0.88',
  );
  const castle = stage.mapMesh.group.getObjectByName('base-castle');
  assert.ok(castle, 'mapMesh phải có lâu đài base-castle');
  const castleBaseMargins = measureCastleBaseMargins(cam, castle);
  assert.ok(
    castleBaseMargins.left >= 0.02 && castleBaseMargins.right >= 0.02,
    'đế lâu đài phải nằm trong 0.02 <= nx <= 0.98',
  );
  assert.ok(
    castleBaseMargins.bottom >= 0.01 && castleBaseMargins.top >= 0.12,
    'đế lâu đài phải nằm trong 0.01 <= ny <= 0.88',
  );
  const slotNx = (slot) => {
    const point = new THREE.Vector3(slot.x, 0, slot.z).project(cam);
    return (point.x + 1) * 0.5;
  };
  const leftColumn = Math.min(...world.map.slots.map((slot) => slot.col));
  const rightColumn = Math.max(...world.map.slots.map((slot) => slot.col));
  const outerLeftNx = Math.min(
    ...world.map.slots.filter((slot) => slot.col === leftColumn).map(slotNx),
  );
  const outerRightNx = Math.max(
    ...world.map.slots.filter((slot) => slot.col === rightColumn).map(slotNx),
  );
  assert.ok(
    outerRightNx - outerLeftNx >= 0.85,
    'slot cột ngoài cùng trái và phải phải cách nhau ít nhất 0.85 bề rộng khung',
  );
  const oldCameraDirection = new THREE.Vector3(0, 0.85, 0.55).normalize();
  assert.ok(cameraDirection.distanceTo(oldCameraDirection) < 1e-9, 'góc nhìn nghiêng phải giữ như cũ');
  assert.doesNotThrow(() => stage.resize(960, 540), 'resize ngang sau setMap không được ném');
  stage.resize(540, 960);

  const updateOrder = [];
  const skyTimes = [];
  const mapTimes = [];
  const ratios = [];
  const fxDts = [];
  const skyUpdate = stage.sky.update;
  stage.sky.update = (time) => { updateOrder.push('sky'); skyTimes.push(time); skyUpdate(time); };
  const mapUpdate = stage.mapMesh.update;
  stage.mapMesh.update = (time) => { updateOrder.push('map'); mapTimes.push(time); mapUpdate(time); };
  const mapRatio = stage.mapMesh.setBaseRatio;
  stage.mapMesh.setBaseRatio = (ratio) => { updateOrder.push('ratio'); ratios.push(ratio); mapRatio(ratio); };
  const enemiesUpdate = stage.enemies.update;
  stage.enemies.update = (currentWorld, step) => { updateOrder.push('enemies'); enemiesUpdate(currentWorld, step); };
  const towersUpdate = stage.towers.update;
  stage.towers.update = (currentWorld, step) => { updateOrder.push('towers'); towersUpdate(currentWorld, step); };
  const fxUpdate = stage.fx.update;
  stage.fx.update = (step) => { updateOrder.push('fx'); fxDts.push(step); fxUpdate(step); };

  assert.doesNotThrow(() => stage.update(world, 1 / 60), 'update không được ném lỗi');
  assert.equal(calls.render, 1, 'update phải gọi renderer.render');
  assert.deepEqual(updateOrder, ['sky', 'map', 'ratio', 'enemies', 'towers', 'fx'], 'update gọi đủ theo thứ tự');
  assert.ok(Math.abs(skyTimes[0] - 1 / 60) < 1e-9, 'sky.update nhận thời gian tích lũy');
  assert.ok(Math.abs(mapTimes[0] - 1 / 60) < 1e-9, 'mapMesh.update nhận thời gian tích lũy');
  assert.equal(ratios[0], 1, 'mapMesh.setBaseRatio nhận tỉ lệ máu căn cứ');
  assert.equal(fxDts[0], 1 / 60, 'fx.update nhận dt');

  const savedBaseHp = world.baseHp;
  world.baseHp = -4;
  stage.update(world, 0);
  assert.equal(ratios[ratios.length - 1], 0, 'tỉ lệ máu căn cứ kẹp dưới 0');
  world.baseHp = savedBaseHp + 100;
  stage.update(world, 0);
  assert.equal(ratios[ratios.length - 1], 1, 'tỉ lệ máu căn cứ kẹp trên 1');
  world.baseHp = savedBaseHp;
  stage.update(world, 0);
  assert.equal(ratios[ratios.length - 1], 1, 'máu đầy trả tỉ lệ 1');

  const centerOut = {};
  const center = stage.project(0, 0, 0, centerOut);
  assert.equal(center, centerOut, 'project phải ghi vào out');
  assert.equal(center.visible, true, 'tâm bản đồ phải visible');
  assert.ok(Math.abs(center.x - 270) < 1e-3, 'tâm bản đồ phải ở giữa ngang');
  const targetForward = cam.getWorldDirection(new THREE.Vector3());
  const targetDistance = cam.position.y / -targetForward.y;
  const target = cam.position.clone().addScaledVector(targetForward, targetDistance);
  const targetCenter = stage.project(target.x, target.y, target.z, {});
  assert.ok(Math.abs(targetCenter.x - 270) < 1e-3, 'điểm ngắm camera phải ở giữa ngang');
  assert.ok(Math.abs(targetCenter.y - 480) < 1e-3, 'điểm ngắm camera phải ở giữa dọc');

  const fxSpawnTypes = [];
  const originalFxSpawn = stage.fx.spawn;
  stage.fx.spawn = (event) => {
    fxSpawnTypes.push(event && event.type);
    return originalFxSpawn(event);
  };
  let particleOps = 0;
  const originalBurst = stage.particles.burst;
  stage.particles.burst = (...args) => {
    particleOps += 1;
    return originalBurst(...args);
  };
  const originalEmit = stage.particles.emit;
  stage.particles.emit = (...args) => {
    particleOps += 1;
    return originalEmit(...args);
  };

  let beforeOps = particleOps;
  let beforeSpawns = fxSpawnTypes.length;
  assert.doesNotThrow(() => stage.spawnFx({ type: 'hit', x: 1, z: -2, splash: 2 }), 'hit có splash không được ném');
  assert.equal(fxSpawnTypes.length, beforeSpawns + 1, 'hit phải gọi fx.spawn');
  assert.equal(fxSpawnTypes[fxSpawnTypes.length - 1], 'hit', 'fx nhận đúng event hit');
  assert.ok(particleOps > beforeOps, 'hit có splash phải phát hạt');
  let visible = visibleFxRings(stage.scene, 'hit');
  assert.equal(visible.length, 1, 'hit có splash phải hiện một vòng nổ');
  const splashRing = visible[0];
  const startScale = splashRing.scale.x;
  const startOpacity = splashRing.material.opacity;
  assert.ok(startOpacity > 0, 'vòng nổ phải có opacity ban đầu');
  stage.update(world, 0.1);
  assert.ok(splashRing.scale.x > startScale, 'vòng nổ phải tăng scale');
  assert.ok(splashRing.material.opacity < startOpacity, 'vòng nổ phải mờ dần');
  stage.update(world, 0.4);
  assert.equal(visibleFxRings(stage.scene, 'hit').length, 0, 'vòng nổ phải ẩn sau 0.4s');

  for (let i = 0; i < 40; i += 1) {
    stage.spawnFx({ type: 'hit', x: 0, z: 0, splash: 1 + (i % 3) });
  }
  assert.ok(visibleFxRings(stage.scene, 'hit').length <= 8, 'vòng hit không vượt pool 8');
  assert.ok(allFxRings(stage.scene, 'hit').length <= 8, 'tổng số mesh hit không vượt 8');
  stage.update(world, 0.5);
  assert.equal(visibleFxRings(stage.scene, 'hit').length, 0, 'các vòng hit phải ẩn hết');

  beforeOps = particleOps;
  beforeSpawns = fxSpawnTypes.length;
  assert.doesNotThrow(() => stage.spawnFx({ type: 'freeze' }), 'freeze không được ném');
  assert.equal(fxSpawnTypes.length, beforeSpawns + 1, 'freeze phải gọi fx.spawn');
  assert.equal(fxSpawnTypes[fxSpawnTypes.length - 1], 'freeze', 'fx nhận đúng event freeze');
  assert.ok(particleOps > beforeOps, 'freeze phải phát tuyết');
  visible = visibleFxRings(stage.scene, 'freeze');
  assert.equal(visible.length, 1, 'freeze phải hiện vòng băng');
  assert.equal(`#${visible[0].material.color.getHexString()}`, '#9fe8ff', 'vòng băng phải xanh nhạt');
  stage.update(world, 0.4);
  assert.equal(visibleFxRings(stage.scene, 'freeze').length, 1, 'vòng băng còn hiện trước 0.9s');
  stage.update(world, 0.5);
  assert.equal(visibleFxRings(stage.scene, 'freeze').length, 0, 'vòng băng phải ẩn sau 0.9s');

  beforeOps = particleOps;
  beforeSpawns = fxSpawnTypes.length;
  assert.doesNotThrow(() => stage.spawnFx({ type: 'nuke' }), 'nuke không được ném');
  assert.equal(fxSpawnTypes.length, beforeSpawns + 1, 'nuke phải gọi fx.spawn');
  assert.equal(fxSpawnTypes[fxSpawnTypes.length - 1], 'nuke', 'fx nhận đúng event nuke');
  assert.ok(particleOps > beforeOps, 'nuke phải phát tàn lửa');
  const nukeMesh = findFlashMesh(stage.scene);
  assert.ok(nukeMesh, 'phải có mesh phẳng trắng làm lớp loé');
  assert.equal(nukeMesh.visible, true, 'nuke phải hiện loé trắng');
  const nukeStart = nukeMesh.material.opacity;
  assert.ok(nukeStart > 0, 'loé nuke phải có cường độ ban đầu');
  stage.update(world, 0.25);
  assert.ok(nukeMesh.material.opacity < nukeStart, 'loé nuke phải mờ dần');
  assert.equal(nukeMesh.visible, true, 'loé nuke còn hiện trước 0.6s');
  stage.update(world, 0.4);
  assert.equal(nukeMesh.visible, false, 'loé nuke phải tắt sau 0.6s');
  assert.equal(nukeMesh.material.opacity, 0, 'loé nuke phải về opacity 0');

  beforeOps = particleOps;
  beforeSpawns = fxSpawnTypes.length;
  assert.doesNotThrow(() => stage.spawnFx({ type: 'upgrade', slot: 0 }), 'upgrade không được ném');
  assert.equal(fxSpawnTypes.length, beforeSpawns + 1, 'upgrade phải gọi fx.spawn');
  assert.equal(fxSpawnTypes[fxSpawnTypes.length - 1], 'upgrade', 'fx nhận đúng event upgrade');
  assert.ok(particleOps > beforeOps, 'upgrade phải phát hạt vàng');
  visible = visibleFxRings(stage.scene, 'upgrade');
  assert.equal(visible.length, 1, 'upgrade phải hiện vòng vàng');
  assert.equal(`#${visible[0].material.color.getHexString()}`, '#ffc83d', 'vòng nâng cấp màu vàng');

  beforeOps = particleOps;
  beforeSpawns = fxSpawnTypes.length;
  const ghostCalls = [];
  const originalAddGhost = stage.enemies.addGhost;
  stage.enemies.addGhost = (typeIndex, x, z, scale) => {
    ghostCalls.push([typeIndex, x, z, scale]);
    return originalAddGhost(typeIndex, x, z, scale);
  };
  assert.doesNotThrow(() => stage.spawnFx({ type: 'kill', x: 1, z: 1, enemyType: 'grunt' }), 'kill không được ném');
  assert.equal(fxSpawnTypes.length, beforeSpawns + 1, 'kill phải gọi fx.spawn');
  assert.equal(fxSpawnTypes[fxSpawnTypes.length - 1], 'kill', 'fx nhận đúng event kill');
  assert.ok(particleOps > beforeOps, 'kill phải phát hạt');
  assert.deepEqual(ghostCalls[0], [0, 1, 1, 1.7], 'kill grunt phải gọi addGhost đúng loại');

  for (const [enemyType, typeIndex, targetHeight] of [
    ['runner', 1, 2.0],
    ['tank', 2, 2.6],
    ['boss', 3, 4.0],
  ]) {
    stage.spawnFx({ type: 'kill', x: 2, z: -3, enemyType });
    const call = ghostCalls[ghostCalls.length - 1];
    assert.equal(call[0], typeIndex, `kill ${enemyType} phải gọi addGhost đúng chỉ số loại`);
    assert.equal(call[1], 2, `kill ${enemyType} phải truyền x`);
    assert.equal(call[2], -3, `kill ${enemyType} phải truyền z`);
    assert.ok(
      Math.abs(call[3] - targetHeight) < 1e-9,
      `kill ${enemyType} phải truyền scale theo chiều cao mô hình`,
    );
  }

  const baseCamera = cam.position.clone();
  beforeOps = particleOps;
  beforeSpawns = fxSpawnTypes.length;
  assert.doesNotThrow(() => stage.spawnFx({ type: 'leak', x: 0, z: 0 }), 'leak không được ném');
  assert.equal(fxSpawnTypes.length, beforeSpawns + 1, 'leak phải gọi fx.spawn');
  assert.equal(fxSpawnTypes[fxSpawnTypes.length - 1], 'leak', 'fx nhận đúng event leak');
  assert.ok(particleOps > beforeOps, 'leak phải phát hạt đỏ');
  assert.ok(stage.fx.getShake() > 0, 'leak phải kích rung camera');
  const renderCountBeforeLeak = calls.cameraPositions.length;
  stage.update(world, 0.016);
  assert.ok(calls.cameraPositions.length > renderCountBeforeLeak, 'update sau leak phải render');
  const shaken = calls.cameraPositions[calls.cameraPositions.length - 1];
  const offsetX = shaken.x - baseCamera.x;
  const offsetY = shaken.y - baseCamera.y;
  const displacement = Math.hypot(offsetX, offsetY);
  assert.ok(displacement > 0, 'rung camera phải lệch vị trí khi render');
  assert.ok(displacement <= stage.fx.getShake() * 0.25 + 1e-6, 'rung camera không vượt biên độ');
  assert.ok(Math.abs(cam.position.x - baseCamera.x) < 1e-12, 'khôi phục camera trục x sau render');
  assert.ok(Math.abs(cam.position.y - baseCamera.y) < 1e-12, 'khôi phục camera trục y sau render');
  stage.update(world, 0.5);
  assert.equal(stage.fx.getShake(), 0, 'rung camera phải tắt sau 0.4s');

  const uniqueGeometries = new Set();
  const uniqueMaterials = new Set();
  stage.scene.traverse((object) => {
    if (object.geometry && !object.isSprite) uniqueGeometries.add(object.geometry);
    if (object.material) uniqueMaterials.add(object.material);
  });
  let disposedGeometries = 0;
  let disposedMaterials = 0;
  for (const geometry of uniqueGeometries) {
    const original = geometry.dispose.bind(geometry);
    geometry.dispose = () => { disposedGeometries += 1; original(); };
  }
  for (const material of uniqueMaterials) {
    const original = material.dispose.bind(material);
    material.dispose = () => { disposedMaterials += 1; original(); };
  }
  assert.doesNotThrow(
    () => stage.enemies.addGhost(2, 0, 0, 1.7),
    'thêm bóng ma ngay trước dispose không được ném',
  );
  stage.dispose();
  assert.equal(calls.dispose, 1, 'dispose phải gọi renderer.dispose');
  assert.equal(stage.scene.children.length, 0, 'dispose phải gỡ mọi thứ khỏi scene');
  assert.equal(disposedGeometries, uniqueGeometries.size, 'dispose phải giải phóng mọi geometry');
  assert.equal(disposedMaterials, uniqueMaterials.size, 'dispose phải giải phóng mọi material');
  assert.equal(stage.enemies, null, 'dispose phải xóa tham chiếu enemies');
  assert.equal(stage.towers, null, 'dispose phải xóa tham chiếu towers');
  assert.equal(stage.mapMesh, null, 'dispose phải xóa tham chiếu mapMesh');
  assert.equal(stage.fx, null, 'dispose phải xóa tham chiếu fx');

  const secondRenderer = createFakeRenderer();
  const second = createStage({ width: 540, height: 960 }, { renderer: secondRenderer.renderer });
  second.setMap(world.map);
  const oldTowers = second.towers;
  const oldEnemies = second.enemies;
  const oldMap = second.mapMesh;
  const oldFx = second.fx;
  const childCountAfterFirstMap = second.scene.children.length;
  let towersDisposed = false;
  let enemiesDisposed = false;
  let mapDisposed = false;
  let fxDisposed = false;
  const oldTowersDispose = oldTowers.dispose.bind(oldTowers);
  const oldEnemiesDispose = oldEnemies.dispose.bind(oldEnemies);
  const oldMapDispose = oldMap.dispose.bind(oldMap);
  const oldFxDispose = oldFx.dispose.bind(oldFx);
  oldTowers.dispose = () => { towersDisposed = true; oldTowersDispose(); };
  oldEnemies.dispose = () => { enemiesDisposed = true; oldEnemiesDispose(); };
  oldMap.dispose = () => { mapDisposed = true; oldMapDispose(); };
  oldFx.dispose = () => { fxDisposed = true; oldFxDispose(); };
  second.setMap(world.map);
  assert.equal(towersDisposed, true, 'setMap phải dispose towers cũ');
  assert.equal(enemiesDisposed, true, 'setMap phải dispose enemies cũ');
  assert.equal(mapDisposed, true, 'setMap phải dispose mapMesh cũ');
  assert.equal(fxDisposed, true, 'setMap phải dispose fx cũ');
  assert.equal(second.scene.children.length, childCountAfterFirstMap, 'setMap lần hai không rò object');
  assert.equal(allFxRings(second.scene).length, 32, 'setMap lại vẫn giữ đúng pool fx');
  let secondParticleCount = 0;
  second.scene.traverse((object) => {
    if (object.isPoints && object.name === 'tower-defense-particles') secondParticleCount += 1;
  });
  assert.equal(secondParticleCount, 1, 'setMap không tạo thêm hệ hạt');
  second.dispose();
  assert.equal(second.scene.children.length, 0, 'dispose lần hai phải gỡ sạch scene');
  assert.equal(secondRenderer.calls.dispose, 1, 'dispose lần hai phải gọi renderer.dispose');

  console.log('stage.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
