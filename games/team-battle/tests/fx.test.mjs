import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LIMITS } from '../src/core/config.js';
import { createWorld } from '../src/sim/world.js';
import { createFx } from '../src/render/fx.js';

function assertPositionsFinite(positions, label) {
  for (let i = 0; i < positions.length; i += 1) {
    assert.ok(
      Number.isFinite(positions[i]),
      `${label}: vị trí[${i}] không hữu hạn (${positions[i]})`,
    );
  }
}

try {
  const scene = new THREE.Scene();
  const fx = createFx(scene);
  assert.equal(typeof fx.consume, 'function', 'createFx phải trả về consume(world)');
  assert.equal(typeof fx.update, 'function', 'createFx phải trả về update(dt)');
  assert.equal(
    typeof fx.countActiveParticles,
    'function',
    'createFx phải có countActiveParticles()',
  );

  const points = scene.children.find((child) => child.isPoints);
  assert.ok(points instanceof THREE.Points, 'thiếu hồ hạt THREE.Points');
  assert.equal(points.material.size, 0.35, 'cỡ hạt phải là 0.35');
  assert.equal(points.material.vertexColors, true);
  assert.equal(points.material.transparent, true);
  assert.equal(points.material.depthWrite, false);
  assert.equal(points.material.sizeAttenuation, true);
  assert.ok(points.material.map, 'hạt phải dùng sprite texture');

  const positionAttr = points.geometry.getAttribute('position');
  const colorAttr = points.geometry.getAttribute('color');
  assert.ok(positionAttr instanceof THREE.BufferAttribute, 'thiếu attribute position');
  assert.ok(colorAttr instanceof THREE.BufferAttribute, 'thiếu attribute color');
  assert.equal(positionAttr.count, LIMITS.maxFx, `hồ hạt phải có ${LIMITS.maxFx} ô`);
  assert.equal(colorAttr.count, LIMITS.maxFx, `hồ màu phải có ${LIMITS.maxFx} ô`);
  const positions = positionAttr.array;
  assert.equal(positions.length, LIMITS.maxFx * 3);

  const rings = scene.children.filter(
    (child) => child.isMesh && child.geometry instanceof THREE.RingGeometry,
  );
  assert.equal(rings.length, 24, `phải có 24 vòng nổ, nhận ${rings.length}`);
  for (const ring of rings) {
    assert.equal(ring.visible, false, 'vòng nổ chưa dùng phải ẩn');
    assert.equal(ring.material.transparent, true, 'vòng nổ phải trong suốt');
    assert.equal(ring.material.depthWrite, false, 'vòng nổ không ghi depth');
    assert.ok(Math.abs(ring.rotation.x + Math.PI / 2) < 1e-6, 'vòng nổ phải nằm ngang');
  }

  assert.equal(fx.countActiveParticles(), 0, 'ban đầu chưa có hạt sống');
  assertPositionsFinite(positions, 'sau createFx');

  const world = createWorld(7);
  world.fx.push({ type: 'meteor', x: 0, z: 0, team: 0, radius: 2.2 });
  for (let i = 0; i < 200; i += 1) {
    world.fx.push({ type: 'hit', x: 0, z: 0, team: i % 2 });
  }
  const childCount = scene.children.length;
  fx.consume(world);
  assert.equal(world.fx.length, 0, 'consume phải lấy rỗng hàng đợi world.fx');
  assert.equal(scene.children.length, childCount, 'consume không được thêm đối tượng scene');
  const activeAfterConsume = fx.countActiveParticles();
  assert.ok(activeAfterConsume > 0, 'phải có hạt sống ngay sau consume');
  assert.ok(
    activeAfterConsume <= LIMITS.maxFx,
    `số hạt sống ${activeAfterConsume} vượt LIMITS.maxFx`,
  );
  assertPositionsFinite(positions, 'ngay sau consume');

  const activeRing = rings.find((ring) => ring.visible);
  assert.ok(activeRing, 'meteor phải bật một vòng nổ');
  const startScale = activeRing.scale.x;
  const startOpacity = activeRing.material.opacity;

  for (let i = 0; i < 100; i += 1) {
    fx.update(0.016);
    assertPositionsFinite(positions, `update lần ${i + 1}`);
    assert.ok(
      fx.countActiveParticles() <= LIMITS.maxFx,
      'không bao giờ vượt LIMITS.maxFx hạt',
    );
    if (i === 9) {
      assert.ok(activeRing.scale.x > startScale, 'vòng nổ phải tăng scale');
      assert.ok(activeRing.material.opacity < startOpacity, 'vòng nổ phải mờ dần');
    }
  }

  // 100 khung đầu (1,6s) chưa tới mốc 3s, chạy tiếp tới 3,04s.
  for (let i = 0; i < 90; i += 1) {
    fx.update(0.016);
  }
  assert.equal(fx.countActiveParticles(), 0, 'sau 3 giây mô phỏng phải hết hạt sống');
  for (let i = 0; i < positions.length; i += 3) {
    assert.equal(positions[i + 1], -100, 'hạt chết phải được đưa ra xa y = -100');
  }
  assert.ok(rings.every((ring) => ring.visible === false), 'vòng nổ phải tắt sau 3s');

  // Kiểm tra thêm các loại fx còn lại và giới hạn hồ khi tràn.
  fx.consume(world);
  world.fx.push(
    { type: 'spawn', x: 0, z: 0, team: 0, kind: 0 },
    { type: 'hit', x: 0, z: 0, team: 0 },
    { type: 'death', x: 0, z: 0, team: 1, kind: 0 },
    { type: 'basehit', x: 0, z: 15, team: 0 },
    { type: 'meteor', x: 0, z: 0, team: 0, radius: 2.2 },
    { type: 'heal', x: 0, z: 15, team: 0 },
    { type: 'rage', x: 0, z: -15, team: 1 },
  );
  fx.consume(world);
  assert.equal(fx.countActiveParticles(), 6 + 3 + 8 + 10 + 20 + 12 + 12, 'số hạt mỗi loại sai');
  assert.equal(rings.filter((ring) => ring.visible).length, 4, 'spawn/meteor/heal/rage phải bật 4 vòng');

  for (let i = 0; i < 200; i += 1) {
    world.fx.push({ type: 'hit', x: 0, z: 0, team: 0 });
  }
  fx.consume(world);
  assert.equal(world.fx.length, 0, 'consume tràn hồ vẫn phải làm rỗng world.fx');
  assert.equal(
    fx.countActiveParticles(),
    LIMITS.maxFx,
    'hồ đầy phải dừng đúng ở LIMITS.maxFx hạt',
  );
  fx.update(0.016);
  assertPositionsFinite(positions, 'sau consume tràn hồ');
  assert.ok(fx.countActiveParticles() <= LIMITS.maxFx);

  // Kiểm tra trả danh sách fx, khói khi chết, vòng sáng khi xuất hiện và bỏ qua popup.
  const smokeScene = new THREE.Scene();
  const smokeFx = createFx(smokeScene);
  assert.equal(
    typeof smokeFx.countActivePuffs,
    'function',
    'createFx phải có countActivePuffs()',
  );

  const puffMeshes = smokeScene.children.filter(
    (child) => child.isMesh && child.name.startsWith('fx-puff-'),
  );
  assert.equal(puffMeshes.length, 40, 'phải có hồ 40 cục khói');
  assert.ok(puffMeshes.every((puff) => !puff.visible), 'khói chưa dùng phải ẩn');
  assert.ok(
    puffMeshes.every(
      (puff) => puff.material.opacity === 0
        && puff.material.transparent
        && !puff.material.depthWrite,
    ),
    'material khói ban đầu phải trong suốt, opacity 0, không ghi depth',
  );
  assert.ok(
    puffMeshes.every((puff) => puff.geometry === puffMeshes[0].geometry),
    'các cục khói phải dùng chung geometry',
  );
  assert.ok(
    new Set(puffMeshes.map((puff) => puff.material)).size === puffMeshes.length,
    'mỗi cục khói phải có material riêng',
  );

  const smokeWorld = createWorld(8);
  const popupEvent = { type: 'popup', x: 1, z: 2, team: 0, text: 'Chào' };
  const deathEvent = { type: 'death', x: -1, z: 3, team: 1, kind: 0 };
  smokeWorld.fx.push(popupEvent, deathEvent);
  const returned = smokeFx.consume(smokeWorld);
  assert.ok(Array.isArray(returned), 'consume phải trả về mảng fx');
  assert.equal(returned.length, 2, 'consume phải trả đủ fx đã lấy');
  assert.equal(returned[0], popupEvent, 'consume phải giữ nguyên fx popup');
  assert.equal(returned[1], deathEvent, 'consume phải giữ nguyên fx death');
  assert.equal(smokeFx.countActivePuffs(), 3, 'death phải sinh 3 cục khói');

  const activePuffs = puffMeshes.filter((puff) => puff.visible);
  assert.equal(activePuffs.length, 3, 'phải bật đúng 3 cục khói');
  assert.ok(
    activePuffs.every((puff) => Math.abs(puff.position.y - 0.35) < 1e-6),
    'khói phải ở y = 0.35',
  );
  assert.ok(
    activePuffs.every(
      (puff) => Math.abs(puff.position.x + 1) <= 0.15 + 1e-6
        && Math.abs(puff.position.z - 3) <= 0.15 + 1e-6,
    ),
    'khói phải nằm trong khoảng ngẫu nhiên ±0.15 quanh x, z',
  );

  const samplePuff = activePuffs[0];
  const beforeScale = samplePuff.scale.x;
  const beforeY = samplePuff.position.y;
  smokeFx.update(1 / 60);
  assert.ok(samplePuff.scale.x > beforeScale, 'khói phải lớn dần');
  assert.ok(samplePuff.position.y > beforeY, 'khói phải bay lên');
  assert.ok(
    samplePuff.material.opacity > 0 && samplePuff.material.opacity < 0.55,
    'khói phải mờ dần',
  );
  for (let i = 1; i < 60; i += 1) {
    smokeFx.update(1 / 60);
  }
  assert.equal(smokeFx.countActivePuffs(), 0, 'sau 1 giây khói phải tắt hết');
  assert.ok(
    activePuffs.every((puff) => !puff.visible && puff.material.opacity === 0),
    'khói hết thời gian sống phải ẩn và trong suốt hoàn toàn',
  );

  for (let i = 0; i < 60; i += 1) {
    smokeWorld.fx.push({
      type: 'death',
      x: (i % 5) - 2,
      z: (i % 7) - 3,
      team: i % 2,
      kind: 0,
    });
  }
  assert.doesNotThrow(() => smokeFx.consume(smokeWorld), 'hồ khói đầy không được ném lỗi');
  assert.ok(smokeFx.countActivePuffs() <= 40, 'không được vượt 40 cục khói');
  assert.equal(smokeWorld.fx.length, 0, 'consume tràn hồ khói vẫn phải làm rỗng world.fx');

  smokeWorld.fx.push({ type: 'spawn', x: 2, z: -2, team: 1, kind: 0 });
  const spawnReturned = smokeFx.consume(smokeWorld);
  assert.equal(spawnReturned.length, 1, 'consume phải trả về fx spawn');
  const visibleSmokeRings = smokeScene.children.filter(
    (child) => child.isMesh
      && child.name.startsWith('fx-ring')
      && child.visible,
  );
  assert.ok(visibleSmokeRings.length >= 1, 'spawn phải bật ít nhất 1 vòng sáng');

  smokeWorld.fx.push({ type: 'popup', x: 0, z: 0, team: 0, text: 'Nổi bật' });
  assert.doesNotThrow(() => smokeFx.consume(smokeWorld), 'popup phải được bỏ qua im lặng');

  // Kiểm tra hiệu ứng làm chậm: hai vòng băng, tuyết rơi chậm và tràn hồ.
  const slowScene = new THREE.Scene();
  const slowFx = createFx(slowScene);
  const slowWorld = createWorld(9);
  const slowEvent = { type: 'slow', x: 0, z: 10, team: 1, radius: 5 };
  slowWorld.fx.push(slowEvent);
  const slowReturned = slowFx.consume(slowWorld);
  assert.ok(slowReturned.includes(slowEvent), 'consume phải trả về fx slow');
  assert.ok(slowFx.countActiveParticles() > 0, 'slow phải sinh hạt tuyết ngay');
  const visibleSlowRings = slowScene.children.filter(
    (child) => child.isMesh
      && child.name.startsWith('fx-ring')
      && child.visible,
  );
  assert.ok(visibleSlowRings.length >= 2, 'slow phải bật ít nhất 2 vòng băng');
  const slowPositions = slowScene.children
    .find((child) => child.isPoints)
    .geometry.getAttribute('position').array;
  for (let i = 0; i < 150; i += 1) {
    slowFx.update(1 / 60);
    assertPositionsFinite(slowPositions, `slow update lần ${i + 1}`);
  }
  assert.equal(slowFx.countActiveParticles(), 0, 'slow phải hết hạt sau 2,5 giây');
  assert.ok(slowScene.children.every(
    (child) => !(child.isMesh && child.name.startsWith('fx-ring')) || !child.visible,
  ), 'slow phải ẩn hết vòng sau 2,5 giây');

  for (let i = 0; i < 100; i += 1) {
    slowWorld.fx.push({
      type: 'slow',
      x: (i % 9) - 4,
      z: (i % 13) - 6,
      team: i % 2,
      radius: 5,
    });
  }
  assert.doesNotThrow(() => slowFx.consume(slowWorld), '100 fx slow không được ném lỗi');
  assert.ok(
    slowFx.countActiveParticles() <= LIMITS.maxFx,
    'slow không được vượt LIMITS.maxFx hạt',
  );

  console.log('PASS tests/fx.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
