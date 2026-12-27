import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPowerFx } from '../src/render/powerFx.js';
import { createSparks } from '../src/render/sparks.js';

const KINDS = ['boost', 'trap', 'slow', 'big', 'storm'];

function run(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    console.error(error);
    process.exit(1);
  }
}

function countVisible(scene) {
  let count = 0;
  for (let index = 0; index < scene.children.length; index += 1) {
    if (scene.children[index].visible) count += 1;
  }
  return count;
}

function countVisibleDeep(object) {
  let count = 0;
  object.traverse((child) => {
    if (child !== object && child.visible) count += 1;
  });
  return count;
}

run('dung san pool, an khi ranh va du cau truc', () => {
  const scene = new THREE.Scene();
  const fx = createPowerFx(scene, null);

  assert.equal(scene.children.length, 30, 'phải dựng sẵn 6 đối tượng cho mỗi loại');
  assert.equal(countVisible(scene), 0, 'ban đầu mọi hiệu ứng phải ẩn');
  for (const child of scene.children) {
    assert.ok(child instanceof THREE.Group, 'mỗi ô pool phải là Group');
    assert.equal(child.visible, false, 'Group rảnh phải ẩn');
    assert.equal(countVisibleDeep(child), 0, 'con của Group rảnh cũng phải ẩn');
  }

  for (const kind of KINDS) {
    const entries = scene.children.filter((child) => child.userData.kind === kind);
    assert.equal(entries.length, 6, `${kind} phải có đúng 6 ô pool`);
  }

  const boost = scene.children.find((child) => child.userData.kind === 'boost');
  assert.equal(boost.children.length, 1, 'boost có một vòng ring');
  assert.ok(boost.children[0].geometry instanceof THREE.RingGeometry);
  assert.ok(boost.children[0].geometry.attributes.position.count > 0);

  const trap = scene.children.find((child) => child.userData.kind === 'trap');
  const disc = trap.children[0];
  assert.ok(disc.geometry instanceof THREE.CircleGeometry);
  assert.equal(disc.geometry.parameters.radius, 2.4, 'vũng dầu bán kính 2.4');
  assert.ok(Math.abs(disc.rotation.x + Math.PI / 2) < 1e-6, 'đĩa phải nằm phẳng');
  assert.equal(disc.material.map, null, 'không có document thì không tạo CanvasTexture');
  assert.equal(disc.material.color.getHex(), 0x9b5cff, 'không có document phải dùng màu tím');
  assert.equal(disc.material.transparent, true);

  const slow = scene.children.find((child) => child.userData.kind === 'slow');
  assert.equal(slow.children.length, 4, 'lốc xoáy có 4 vòng ring');
  let previousOuter = Infinity;
  let previousY = -Infinity;
  for (const ring of slow.children) {
    assert.ok(ring.geometry instanceof THREE.RingGeometry);
    assert.ok(ring.geometry.parameters.outerRadius < previousOuter, 'ring phải nhỏ dần');
    assert.ok(ring.position.y > previousY, 'ring phải xếp cao dần');
    previousOuter = ring.geometry.parameters.outerRadius;
    previousY = ring.position.y;
  }

  const big = scene.children.find((child) => child.userData.kind === 'big');
  assert.ok(big.children[0].geometry instanceof THREE.RingGeometry);
  assert.equal(big.children[0].material.color.getHex(), 0xffc83d);

  const storm = scene.children.find((child) => child.userData.kind === 'storm');
  assert.equal(storm.children.length, 3, 'bão có 3 cột sáng');
  for (const column of storm.children) {
    assert.ok(column.geometry instanceof THREE.CylinderGeometry);
  }
  const offsets = storm.children.map((column) => column.position.x).sort((a, b) => a - b);
  assert.deepEqual(offsets, [-2.2, 0, 2.2], 'cột sáng phải lệch x xác định quanh tâm');

  fx.dispose();
});

run('trigger tung kind hien, cap nhat roi an lai', () => {
  for (const kind of KINDS) {
    const scene = new THREE.Scene();
    const sparkScene = new THREE.Scene();
    const sparks = createSparks(sparkScene, { max: 200, gravity: 0 });
    const fx = createPowerFx(scene, sparks);

    fx.trigger(kind, 3, 4, -5);
    assert.equal(countVisible(scene), 1, `${kind} phải làm hiện một hiệu ứng`);
    const visibleGroup = scene.children.find((child) => child.visible);
    assert.ok(visibleGroup, `${kind} phải có Group visible`);
    assert.equal(visibleGroup.position.x, 3);
    assert.equal(visibleGroup.position.y, 4);
    assert.equal(visibleGroup.position.z, -5);

    if (kind === 'boost') {
      assert.equal(sparks.activeCount(), 18, 'boost phải phụt 18 hạt');
      const positions = sparks.points.geometry.attributes.position.array;
      sparks.update(0.1);
      for (let index = 0; index < 18; index += 1) {
        assert.ok(positions[index * 3 + 2] > -5, 'hạt boost phải phụt về phía sau +z');
      }
    } else if (kind === 'trap') {
      assert.equal(sparks.activeCount(), 0, 'vũng dầu không phát hạt');
    } else if (kind === 'slow') {
      assert.ok(sparks.activeCount() > 0, 'lốc xoáy phải có hạt trắng xanh');
    } else if (kind === 'big') {
      assert.equal(sparks.activeCount(), 24, 'siêu bi phải có 24 hạt vàng-trắng');
    } else if (kind === 'storm') {
      assert.equal(sparks.activeCount(), 30, 'bão phải có 30 hạt xanh nhạt');
    }

    const firstMesh = visibleGroup.children[0];
    const opacityBefore = firstMesh.material.opacity;
    const scaleBefore = firstMesh.scale.x;
    const rotationBefore = firstMesh.rotation.z;
    fx.update(0.1);
    assert.ok(
      firstMesh.material.opacity !== opacityBefore
        || firstMesh.scale.x !== scaleBefore
        || firstMesh.rotation.z !== rotationBefore,
      `${kind} phải đổi mờ/kích thước/xoay khi update`,
    );
    assert.equal(countVisible(scene), 1, `${kind} vẫn còn trong thời gian tồn tại`);

    fx.update(3);
    assert.equal(countVisible(scene), 0, `${kind} phải ẩn sau đủ thời gian`);
    assert.equal(countVisibleDeep(visibleGroup), 0, `${kind} phải ẩn cả mesh con`);

    fx.dispose();
    sparks.dispose();
  }
});

run('thoi gian ton tai cua trap, slow, storm dung dac ta', () => {
  function check(kind, visibleAt, hiddenAfter) {
    const scene = new THREE.Scene();
    const fx = createPowerFx(scene, null);
    fx.trigger(kind, 0, 0, 0);
    fx.update(visibleAt);
    assert.equal(countVisible(scene), 1, `${kind} phải còn hiển thị ở ${visibleAt}s`);
    fx.update(hiddenAfter - visibleAt + 0.001);
    assert.equal(countVisible(scene), 0, `${kind} phải ẩn sau ${hiddenAfter}s`);
    fx.dispose();
  }

  check('trap', 2.4, 2.5);
  check('slow', 1.5, 1.6);
  check('storm', 0.3, 0.4);
});

run('toi da 3 trigger cung kind moi khung va toi da 6 trong pool', () => {
  for (const kind of KINDS) {
    const scene = new THREE.Scene();
    const fx = createPowerFx(scene, null);

    for (let index = 0; index < 20; index += 1) {
      fx.trigger(kind, index, 0, 0);
    }
    assert.equal(countVisible(scene), 3, `${kind}: cùng khung chỉ nhận tối đa 3`);

    fx.update(0.01);
    for (let index = 0; index < 20; index += 1) {
      fx.trigger(kind, index, 0, 0);
    }
    assert.equal(countVisible(scene), 6, `${kind}: pool tối đa 6 đối tượng`);

    fx.update(0.01);
    for (let index = 0; index < 20; index += 1) {
      fx.trigger(kind, index, 0, 0);
    }
    assert.equal(countVisible(scene), 6, `${kind}: hết pool thì bỏ qua yêu cầu mới`);

    fx.update(5);
    assert.equal(countVisible(scene), 0, `${kind}: đủ thời gian thì ẩn hết`);

    for (let index = 0; index < 20; index += 1) {
      fx.trigger(kind, index, 0, 0);
    }
    assert.equal(countVisible(scene), 3, `${kind}: bộ đếm khung phải reset sau update`);
    fx.dispose();
  }
});

run('kind la khong nem va khong lam hien hieu ung', () => {
  const scene = new THREE.Scene();
  const fx = createPowerFx(scene, null);

  assert.doesNotThrow(() => fx.trigger('unknown', 1, 2, 3));
  assert.doesNotThrow(() => fx.trigger('', 0, 0, 0));
  assert.doesNotThrow(() => fx.trigger(null, 0, 0, 0));
  assert.doesNotThrow(() => fx.trigger({}, 0, 0, 0));
  assert.equal(countVisible(scene), 0);

  assert.doesNotThrow(() => fx.trigger('storm', NaN, undefined, Infinity));
  assert.equal(countVisible(scene), 1, 'kind hợp lệ với tọa độ lạ vẫn chạy an toàn');
  const stormGroup = scene.children.find((child) => child.visible);
  assert.deepEqual([stormGroup.position.x, stormGroup.position.y, stormGroup.position.z], [0, 0, 0]);

  assert.doesNotThrow(() => fx.update(NaN));
  assert.doesNotThrow(() => fx.update(0));
  assert.doesNotThrow(() => fx.update(-1));
  fx.dispose();
});

run('dispose giai phong geometry/material va go het khoi scene', () => {
  const scene = new THREE.Scene();
  const fx = createPowerFx(scene, null);

  const geometries = [];
  const materials = [];
  scene.traverse((object) => {
    if (!object.isMesh) return;
    geometries.push(object.geometry);
    materials.push(object.material);
  });
  assert.ok(geometries.length > 0, 'phải có mesh dựng sẵn để giải phóng');

  let geometryDisposeCalls = 0;
  let materialDisposeCalls = 0;
  for (const geometry of geometries) {
    const original = geometry.dispose.bind(geometry);
    geometry.dispose = () => {
      geometryDisposeCalls += 1;
      original();
    };
  }
  for (const material of materials) {
    const original = material.dispose.bind(material);
    material.dispose = () => {
      materialDisposeCalls += 1;
      original();
    };
  }

  fx.trigger('boost', 1, 2, 3);
  fx.trigger('trap', 1, 2, 3);
  fx.dispose();

  assert.equal(scene.children.length, 0, 'dispose phải gỡ hết khỏi scene');
  assert.equal(geometryDisposeCalls, geometries.length, 'mọi geometry phải được dispose');
  assert.equal(materialDisposeCalls, materials.length, 'mọi material phải được dispose');

  assert.doesNotThrow(() => fx.dispose(), 'dispose lần hai không được ném');
  assert.doesNotThrow(() => fx.trigger('big', 0, 0, 0), 'trigger sau dispose là no-op');
  assert.doesNotThrow(() => fx.update(0.1), 'update sau dispose là no-op');
  assert.equal(scene.children.length, 0);
});

console.log('PASS games/marble-race/tests/powerFx.test.mjs');
