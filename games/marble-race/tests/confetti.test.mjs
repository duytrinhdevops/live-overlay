import assert from 'node:assert/strict';
import { createConfetti } from '../src/render/confetti.js';

const PARTICLE_COUNT = 150;

function createScene() {
  const children = [];
  return {
    children,
    add(object) {
      children.push(object);
    },
    remove(object) {
      const index = children.indexOf(object);
      if (index >= 0) {
        children.splice(index, 1);
      }
    },
  };
}

try {
  const scene = createScene();
  const confetti = createConfetti(scene);
  const { points } = confetti;
  assert.ok(points, 'phải trả về points để stage gắn vào scene');
  assert.equal(scene.children.length, 1, 'points phải được thêm vào scene');
  assert.equal(scene.children[0], points);
  assert.equal(points.visible, false, 'ban đầu chưa có hạt nên points phải ẩn');

  const geometry = points.geometry;
  const material = points.material;
  const position = geometry.attributes.position;
  const color = geometry.attributes.color;
  assert.ok(position && color, 'BufferGeometry phải có attribute position và color');
  assert.equal(position.count, PARTICLE_COUNT, 'pool phải có đúng 150 hạt');
  assert.equal(color.count, PARTICLE_COUNT, 'pool màu phải có đúng 150 hạt');
  assert.equal(material.vertexColors, true, 'PointsMaterial phải bật vertexColors');
  assert.equal(material.size, 0.35, 'kích thước hạt phải là 0.35');
  assert.equal(material.sizeAttenuation, true, 'hạt phải nhỏ dần theo khoảng cách');

  const positions = position.array;
  const colors = color.array;
  for (let index = 0; index < PARTICLE_COUNT; index += 1) {
    assert.equal(positions[index * 3 + 1], -1000, 'hạt chưa bắn phải được ẩn ở y=-1000');
  }

  const burstX = 4;
  const burstY = 8;
  const burstZ = -2;
  confetti.burst(burstX, burstY, burstZ);
  assert.equal(points.visible, true, 'sau burst phải hiển thị points');

  const uniqueColors = new Set();
  for (let index = 0; index < PARTICLE_COUNT; index += 1) {
    const offset = index * 3;
    assert.equal(positions[offset], burstX, 'mọi hạt phải bắt đầu tại x của burst');
    assert.equal(positions[offset + 1], burstY, 'mọi hạt phải bắt đầu tại y của burst');
    assert.equal(positions[offset + 2], burstZ, 'mọi hạt phải bắt đầu tại z của burst');
    uniqueColors.add(`${colors[offset]},${colors[offset + 1]},${colors[offset + 2]}`);
  }
  assert.equal(uniqueColors.size, 6, 'hạt phải lấy màu từ bảng 6 màu');

  confetti.update(0.1);
  for (let index = 0; index < PARTICLE_COUNT; index += 1) {
    const offset = index * 3;
    assert.ok(positions[offset + 1] > burstY, 'vận tốc ban đầu phải hướng lên');
    const dx = positions[offset] - burstX;
    const dz = positions[offset + 2] - burstZ;
    assert.ok(Math.hypot(dx, dz) > 0.1, 'vận tốc ngang phải bắn ra ngoài tâm');
  }
  assert.equal(points.visible, true, 'hạt còn sống thì points vẫn hiển thị');

  confetti.update(0.5);
  for (let index = 0; index < PARTICLE_COUNT; index += 1) {
    assert.ok(positions[index * 3 + 1] < burstY, 'trọng lực phải kéo hạt rơi xuống');
  }

  confetti.update(3);
  for (let index = 0; index < PARTICLE_COUNT; index += 1) {
    assert.equal(positions[index * 3 + 1], -1000, 'hết tuổi 2.2 giây hạt phải ẩn ở y=-1000');
  }
  assert.equal(points.visible, false, 'sau 3 giây không còn hạt sống nên points phải ẩn');

  confetti.burst(1, 2, 3);
  assert.equal(geometry.attributes.position, position, 'burst lần hai phải tái sử dụng BufferAttribute');
  assert.equal(geometry.attributes.color, color, 'burst lần hai phải tái sử dụng BufferAttribute màu');
  assert.equal(position.count, PARTICLE_COUNT, 'số phần tử position không đổi sau burst lần hai');
  assert.equal(color.count, PARTICLE_COUNT, 'số phần tử color không đổi sau burst lần hai');
  assert.equal(position.array, positions, 'burst lần hai phải dùng lại mảng position');
  assert.equal(colors, color.array, 'burst lần hai phải dùng lại mảng color');
  assert.equal(points.visible, true, 'burst lần hai phải hiển thị lại points');

  let geometryDisposeCalls = 0;
  let materialDisposeCalls = 0;
  const disposeGeometry = geometry.dispose.bind(geometry);
  const disposeMaterial = material.dispose.bind(material);
  geometry.dispose = () => {
    geometryDisposeCalls += 1;
    disposeGeometry();
  };
  material.dispose = () => {
    materialDisposeCalls += 1;
    disposeMaterial();
  };

  assert.doesNotThrow(() => confetti.dispose(), 'dispose không được ném lỗi');
  assert.equal(geometryDisposeCalls, 1, 'dispose phải giải phóng geometry');
  assert.equal(materialDisposeCalls, 1, 'dispose phải giải phóng material');
  assert.equal(scene.children.length, 0, 'dispose phải gỡ points khỏi scene');

  console.log('PASS games/marble-race/tests/confetti.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/confetti.test.mjs');
  console.error(error);
  process.exit(1);
}
