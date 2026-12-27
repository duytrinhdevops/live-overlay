import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFx } from '../src/render/fx.js';
import { createMap } from '../src/sim/map.js';

const RING_TYPES = ['hit', 'freeze', 'nuke', 'upgrade'];
const TOL = 1e-5;

function createFakeParticles() {
  const calls = { burst: [], emit: [], update: [] };
  return {
    calls,
    burst(x, y, z, count, speed, life, r, g, b) {
      calls.burst.push({ x, y, z, count, speed, life, r, g, b });
    },
    emit(x, y, z, vx, vy, vz, life, r, g, b) {
      calls.emit.push({ x, y, z, vx, vy, vz, life, r, g, b });
    },
    update(dt) {
      calls.update.push(dt);
    },
  };
}

function resetCalls(fake) {
  fake.calls.burst.length = 0;
  fake.calls.emit.length = 0;
  fake.calls.update.length = 0;
}

function burstTotal(fake) {
  let total = 0;
  for (let index = 0; index < fake.calls.burst.length; index += 1) {
    total += fake.calls.burst[index].count;
  }
  return total;
}

function particleTotal(fake) {
  return burstTotal(fake) + fake.calls.emit.length;
}

function allRings(scene) {
  const list = [];
  scene.traverse((object) => {
    if (object.isMesh && object.geometry && object.geometry.type === 'RingGeometry') {
      list.push(object);
    }
  });
  return list;
}

function visibleRings(scene, type) {
  const prefix = type ? `fx-ring-${type}-` : 'fx-ring-';
  return allRings(scene).filter((ring) => ring.visible && ring.name.startsWith(prefix));
}

function matchesHex(call, hex) {
  const color = new THREE.Color(hex);
  return Math.abs(call.r - color.r) < TOL
    && Math.abs(call.g - color.g) < TOL
    && Math.abs(call.b - color.b) < TOL;
}

function assertColor(call, hex) {
  assert.ok(matchesHex(call, hex), `màu hạt phải là ${hex}`);
}

function assertClose(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < TOL, message);
}

try {
  {
    const scene = new THREE.Scene();
    const fake = createFakeParticles();
    const map = createMap();
    const fx = createFx(scene, fake, map);

    assert.equal(typeof fx.spawn, 'function', 'createFx phải trả về spawn');
    assert.equal(typeof fx.update, 'function', 'createFx phải trả về update');
    assert.equal(typeof fx.getShake, 'function', 'createFx phải trả về getShake');
    assert.equal(typeof fx.getFlash, 'function', 'createFx phải trả về getFlash');
    assert.equal(typeof fx.dispose, 'function', 'createFx phải trả về dispose');
    assert.equal(fx.getShake(), 0, 'chưa rung thì getShake = 0');
    assert.equal(fx.getFlash(), 0, 'chưa loé thì getFlash = 0');

    const rings = allRings(scene);
    assert.equal(scene.children.length, 32, 'scene có sẵn pool 4 loại x 8 vòng');
    assert.equal(rings.length, 32, 'tổng số mesh RingGeometry phải là 32');
    for (const type of RING_TYPES) {
      const list = rings.filter((ring) => ring.name.startsWith(`fx-ring-${type}-`));
      assert.equal(list.length, 8, `loại ${type} phải có đúng 8 vòng dựng sẵn`);
      for (const ring of list) {
        assert.equal(ring.visible, false, 'vòng dựng sẵn ban đầu phải ẩn');
        assert.equal(ring.material.transparent, true, 'material vòng phải transparent');
        assert.equal(ring.material.opacity, 0, 'material vòng ban đầu trong suốt');
        assert.equal(ring.material.depthWrite, false, 'vòng không ghi depth');
        assert.equal(ring.geometry.type, 'RingGeometry', 'geometry phải là RingGeometry');
        assert.ok(ring.geometry.attributes.position.count > 0, 'RingGeometry phải có đỉnh');
        assert.ok(ring.geometry.boundingBox, 'bounding box phải được tính');
        assertClose(ring.rotation.x, -Math.PI / 2, 'vòng phải nằm ngang trên mặt đất');
      }
    }

    const byType = (type) => rings.find((ring) => ring.name.startsWith(`fx-ring-${type}-`)).material.color;
    assert.equal(`#${byType('hit').getHexString()}`, '#ffb347', 'vòng nổ màu cam');
    assert.equal(`#${byType('freeze').getHexString()}`, '#9fe8ff', 'vòng băng màu xanh');
    assert.equal(`#${byType('upgrade').getHexString()}`, '#ffc83d', 'vòng nâng cấp màu vàng');

    fx.update(0.016);
    assert.equal(fake.calls.update.length, 1, 'update phải gọi particles.update');
    assert.equal(fake.calls.update[0], 0.016, 'update phải chuyển đúng dt');

    const geometries = new Set();
    const materials = new Set();
    scene.traverse((object) => {
      if (!object.isMesh) return;
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
    });
    let geometryDisposed = 0;
    let materialDisposed = 0;
    for (const geometry of geometries) {
      const original = geometry.dispose.bind(geometry);
      geometry.dispose = () => {
        geometryDisposed += 1;
        original();
      };
    }
    for (const material of materials) {
      const original = material.dispose.bind(material);
      material.dispose = () => {
        materialDisposed += 1;
        original();
      };
    }
    assert.doesNotThrow(() => fx.dispose(), 'dispose không được ném');
    assert.equal(geometryDisposed, geometries.size, 'dispose giải phóng geometry');
    assert.equal(materialDisposed, materials.size, 'dispose giải phóng mọi material');
    assert.equal(scene.children.length, 0, 'dispose gỡ mọi vòng khỏi scene');
    assert.doesNotThrow(() => fx.dispose(), 'gọi dispose lần hai không ném');
  }

  {
    const scene = new THREE.Scene();
    const fake = createFakeParticles();
    const fx = createFx(scene, fake, createMap());

    fx.spawn({ type: 'hit', x: 1, z: -2, splash: 0 });
    assert.equal(fake.calls.burst.length, 1, 'hit thường dùng một burst');
    assert.equal(fake.calls.burst[0].count, 6, 'hit thường có đúng 6 hạt');
    assertColor(fake.calls.burst[0], '#fff4c2');
    assert.equal(fake.calls.emit.length, 0, 'hit thường không emit lẻ');
    assertClose(fake.calls.burst[0].x, 1, 'hạt phải tại x trúng');
    assertClose(fake.calls.burst[0].z, -2, 'hạt phải tại z trúng');
    assert.equal(visibleRings(scene, 'hit').length, 0, 'hit thường không có vòng nổ');

    resetCalls(fake);
    fx.spawn({ type: 'hit', x: 2, z: 3, splash: 2 });
    assert.equal(burstTotal(fake), 24, 'hit splash có 24 hạt lửa');
    assert.equal(fake.calls.emit.length, 10, 'hit splash có 10 hạt khói');
    assert.equal(particleTotal(fake), 34, 'tổng hạt hit splash phải là 34');
    for (const call of fake.calls.emit) {
      assert.ok(call.vy > 0, 'khói phải bay lên');
    }
    const hitRings = visibleRings(scene, 'hit');
    assert.equal(hitRings.length, 1, 'hit splash phải bật một vòng nổ');
    const ring = hitRings[0];
    assertColor({ r: ring.material.color.r, g: ring.material.color.g, b: ring.material.color.b }, '#ffb347');
    const startScale = ring.scale.x;
    const startOpacity = ring.material.opacity;
    fx.update(0.1);
    assert.ok(ring.scale.x > startScale, 'vòng nổ phải nở ra');
    assert.ok(ring.material.opacity < startOpacity, 'vòng nổ phải mờ dần');
    fx.update(0.4);
    assert.equal(visibleRings(scene, 'hit').length, 0, 'vòng nổ phải tắt sau 0.4s');

    resetCalls(fake);
    for (let index = 0; index < 50; index += 1) {
      fx.spawn({ type: 'hit', x: 0, z: 0, splash: 1 + (index % 3) });
    }
    assert.equal(visibleRings(scene, 'hit').length, 6, 'mỗi khung tối đa 6 hit-splash');
    assert.equal(particleTotal(fake), 6 * 34, 'quá 6 hit-splash trong khung bị chặn');
    assert.equal(scene.children.length, 32, 'spawn không thêm mesh mới');

    fx.update(0.01);
    resetCalls(fake);
    for (let index = 0; index < 10; index += 1) {
      fx.spawn({ type: 'hit', x: 0, z: 0, splash: 1 });
    }
    assert.equal(visibleRings(scene, 'hit').length, 8, 'pool vòng hit tối đa 8');
    assert.equal(particleTotal(fake), 6 * 34, 'vẫn chỉ 6 hit-splash mỗi khung');
    fx.update(0.5);
    assert.equal(visibleRings(scene, 'hit').length, 0, 'mọi vòng nổ phải tắt');
    fx.dispose();
  }

  {
    const scene = new THREE.Scene();
    const fake = createFakeParticles();
    const fx = createFx(scene, fake, createMap());

    fx.spawn({ type: 'freeze' });
    assert.equal(fake.calls.emit.length, 60, 'freeze có đúng 60 bông tuyết');
    assert.equal(fake.calls.burst.length, 0, 'freeze không dùng burst');
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const call of fake.calls.emit) {
      assert.ok(call.vy < 0, 'bông tuyết phải rơi xuống');
      minX = Math.min(minX, call.x);
      maxX = Math.max(maxX, call.x);
      minZ = Math.min(minZ, call.z);
      maxZ = Math.max(maxZ, call.z);
    }
    assert.ok(maxX - minX > 10 && maxZ - minZ > 16, 'bông tuyết phải rải khắp sân');
    const freezeRings = visibleRings(scene, 'freeze');
    assert.equal(freezeRings.length, 1, 'freeze phải bật một vòng băng');
    const ring = freezeRings[0];
    assert.equal(`#${ring.material.color.getHexString()}`, '#9fe8ff', 'vòng băng đúng màu');
    const startScale = ring.scale.x;
    fx.update(0.45);
    assert.equal(ring.visible, true, 'vòng băng còn nở ở 0.45s');
    assert.ok(ring.scale.x > startScale, 'vòng băng phải nở từ giữa sân');
    assert.ok(ring.material.opacity > 0, 'vòng băng còn mờ dần');
    fx.update(0.46);
    assert.equal(ring.visible, false, 'vòng băng phải tắt sau 0.9s');

    resetCalls(fake);
    for (let index = 0; index < 12; index += 1) fx.spawn({ type: 'freeze' });
    assert.equal(visibleRings(scene, 'freeze').length, 8, 'pool vòng băng tối đa 8');
    assert.equal(fake.calls.emit.length, 12 * 60, 'yêu cầu vòng thừa vẫn không ném');
    fx.update(1);
    assert.equal(visibleRings(scene, 'freeze').length, 0, 'vòng băng tắt hết sau 1s');
    fx.dispose();
  }

  {
    const scene = new THREE.Scene();
    const fake = createFakeParticles();
    const fx = createFx(scene, fake, createMap());

    fx.spawn({ type: 'nuke' });
    assert.ok(fx.getFlash() > 0.99, 'nuke phải bật loé trắng');
    assert.equal(particleTotal(fake), 160, 'nuke có 120 lửa + 40 tàn lửa');
    assert.deepEqual(fake.calls.burst.map((call) => call.count), [60, 60, 40], 'chia đúng nhóm hạt nuke');
    const nukeRings = visibleRings(scene, 'nuke');
    assert.equal(nukeRings.length, 1, 'nuke phải bật vòng lửa');
    const ring = nukeRings[0];
    const startScale = ring.scale.x;
    fx.update(0.3);
    assert.ok(ring.scale.x > startScale, 'vòng lửa phải nở');
    assert.ok(fx.getFlash() > 0 && fx.getFlash() < 1, 'loé trắng phải giảm dần');
    fx.update(0.7);
    assert.equal(fx.getFlash(), 0, 'loé trắng phải về 0 sau 1s');
    assert.equal(visibleRings(scene, 'nuke').length, 0, 'vòng lửa phải tắt');

    resetCalls(fake);
    for (let index = 0; index < 12; index += 1) fx.spawn({ type: 'nuke' });
    assert.equal(visibleRings(scene, 'nuke').length, 8, 'pool vòng lửa tối đa 8');
    assertClose(fx.getFlash(), 1, 'nuke mới phải đặt lại loé trắng');
    fx.update(1);
    assert.equal(fx.getFlash(), 0, 'loé trắng về 0');
    assert.equal(visibleRings(scene, 'nuke').length, 0, 'vòng lửa tắt hết');
    fx.dispose();
  }

  {
    const scene = new THREE.Scene();
    const fake = createFakeParticles();
    const map = createMap();
    const fx = createFx(scene, fake, map);
    const slot = map.slots[5];

    fx.spawn({ type: 'upgrade', slot: 5 });
    assert.equal(fake.calls.emit.length, 16, 'upgrade có đúng 16 hạt vàng');
    assert.equal(fake.calls.burst.length, 0, 'upgrade không dùng burst');
    assert.ok(fake.calls.emit.every((call) => call.vy > 0), 'hạt vàng phải bay lên');
    assert.ok(fake.calls.emit.some((call) => matchesHex(call, '#ffc83d')), 'có hạt màu vàng chỉ định');
    const upgradeRings = visibleRings(scene, 'upgrade');
    assert.equal(upgradeRings.length, 1, 'upgrade phải bật vòng vàng');
    const ring = upgradeRings[0];
    assert.equal(`#${ring.material.color.getHexString()}`, '#ffc83d', 'vòng nâng cấp đúng màu');
    assertClose(ring.position.x, slot.x, 'vòng phải ở x của trụ');
    assertClose(ring.position.z, slot.z, 'vòng phải ở z của trụ');
    const startY = ring.position.y;
    const startScale = ring.scale.x;
    fx.update(0.2);
    assert.ok(ring.position.y > startY, 'vòng nâng cấp phải bay lên');
    assert.ok(ring.scale.x > startScale, 'vòng nâng cấp phải nở');
    fx.update(0.5);
    assert.equal(ring.visible, false, 'vòng nâng cấp phải tắt');

    resetCalls(fake);
    for (let index = 0; index < 12; index += 1) {
      fx.spawn({ type: 'upgrade', slot: index % map.slots.length });
    }
    assert.equal(visibleRings(scene, 'upgrade').length, 8, 'pool vòng nâng cấp tối đa 8');
    assert.equal(fake.calls.emit.length, 12 * 16, 'mỗi upgrade vẫn phát 16 hạt');
    fx.update(1);
    assert.equal(visibleRings(scene, 'upgrade').length, 0, 'vòng nâng cấp tắt hết');
    fx.dispose();
  }

  {
    const scene = new THREE.Scene();
    const fake = createFakeParticles();
    const fx = createFx(scene, fake, createMap());
    const expected = { grunt: '#7bd34a', runner: '#f2b630', tank: '#9b5cff' };

    for (const [enemyType, hex] of Object.entries(expected)) {
      resetCalls(fake);
      fx.spawn({ type: 'kill', enemyType, x: 1, z: -2, reward: 1 });
      assert.equal(particleTotal(fake), 10, `${enemyType} chết có 10 hạt`);
      assert.equal(fake.calls.burst.length, 1, `${enemyType} dùng một burst`);
      assertColor(fake.calls.burst[0], hex);
    }

    resetCalls(fake);
    fx.spawn({ type: 'kill', enemyType: 'boss', x: 2, z: 3, reward: 20 });
    assert.equal(particleTotal(fake), 56, 'boss chết có 40 hạt màu + 16 xu');
    assert.ok(fake.calls.burst.some((call) => matchesHex(call, '#e63b3b')), 'boss có màu đỏ');
    assert.ok(fake.calls.burst.some((call) => matchesHex(call, '#7a3fc4')), 'boss có màu tím');
    assert.ok(fake.calls.burst.some((call) => call.count === 16 && matchesHex(call, '#ffd23f')), 'boss có 16 xu vàng');
    assert.equal(visibleRings(scene, null).length, 0, 'kill không tạo vòng');

    resetCalls(fake);
    fx.spawn({ type: 'bossDown', ownerName: 'Minh' });
    assert.equal(particleTotal(fake), 60, 'bossDown có đúng 60 hạt pháo giấy');
    const colors = new Set(fake.calls.burst.map((call) => `${call.r.toFixed(4)}|${call.g.toFixed(4)}|${call.b.toFixed(4)}`));
    assert.ok(colors.size >= 6, 'pháo giấy phải nhiều màu');
    assert.ok(fake.calls.burst.every((call) => call.speed > 5), 'pháo giấy phải bắn cao');
    fx.dispose();
  }

  {
    const scene = new THREE.Scene();
    const fake = createFakeParticles();
    const fx = createFx(scene, fake, createMap());

    fx.spawn({ type: 'leak', x: -4, z: 5, enemyType: 'grunt' });
    assertClose(fx.getShake(), 0.35, 'leak phải rung 0.35');
    assert.equal(particleTotal(fake), 12, 'leak có đúng 12 hạt đỏ');
    assertColor(fake.calls.burst[0], '#e63b3b');
    assertClose(fake.calls.burst[0].x, -4, 'hạt leak tại x');
    assertClose(fake.calls.burst[0].z, 5, 'hạt leak tại z');
    fx.update(0.2);
    assert.ok(fx.getShake() > 0 && fx.getShake() < 0.35, 'rung phải giảm dần');
    fx.update(0.5);
    assert.equal(fx.getShake(), 0, 'rung phải về 0');

    resetCalls(fake);
    assert.doesNotThrow(() => fx.spawn(null), 'spawn null không ném');
    assert.doesNotThrow(() => fx.spawn({}), 'spawn thiếu type không ném');
    assert.doesNotThrow(() => fx.spawn({ type: 42 }), 'spawn type không phải chuỗi không ném');
    assert.doesNotThrow(() => fx.spawn({ type: 'khong-biet' }), 'event lạ không ném');
    assert.equal(particleTotal(fake), 0, 'event lạ không phát hạt');

    fx.update(0.016);
    assert.equal(fake.calls.update[fake.calls.update.length - 1], 0.016, 'update phải gọi particles.update(dt)');
    assert.doesNotThrow(() => fx.dispose(), 'dispose không ném');
    assert.doesNotThrow(() => fx.update(0.1), 'update sau dispose không ném');
    assert.doesNotThrow(() => fx.spawn({ type: 'nuke' }), 'spawn sau dispose không ném');
    assert.equal(fx.getFlash(), 0, 'sau dispose không còn loé trắng');
  }

  console.log('fx.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
