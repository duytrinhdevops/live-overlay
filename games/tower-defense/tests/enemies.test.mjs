import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TD } from '../src/config.js';
import { createWorld } from '../src/sim/world.js';
import { spawnEnemy } from '../src/sim/stepper.js';
import { createEnemies } from '../src/render/enemies.js';
import { RIGS } from '../src/render/rig.js';
import { buildSlime, buildGoblin } from '../src/render/models/smallEnemies.js';
import { buildOrc, buildBoss } from '../src/render/models/bigEnemies.js';

const EPS = 1e-5;
const TYPE_KEYS = ['grunt', 'runner', 'tank', 'boss'];
const RIG_KEYS = ['slime', 'goblin', 'orc', 'boss'];
const TARGET_HEIGHTS = [1.7, 2.0, 2.6, 4.0];
const MODEL_BUILDERS = [buildSlime, buildGoblin, buildOrc, buildBoss];

function expectedYaw(dx, dz) {
  const heading = Math.atan2(dx, dz);
  return (Math.abs(heading) <= Math.PI / 2
    ? heading
    : Math.sign(heading) * (Math.PI - Math.abs(heading))) * 0.45;
}

try {
  const world = createWorld({ seed: 3 });
  const scene = new THREE.Scene();
  const enemies = createEnemies(scene, world.map);

  const meshes = [];
  scene.traverse((object) => {
    if (object.isInstancedMesh) meshes.push(object);
  });
  const modelMeshes = meshes.filter((mesh) => mesh.geometry.getAttribute('aAnim'));
  const healthMesh = meshes.find(
    (mesh) => mesh.geometry.type === 'PlaneGeometry'
      && mesh.material.color.getHexString() === '3ddc84',
  );
  const healthBackMesh = meshes.find(
    (mesh) => mesh.geometry.type === 'PlaneGeometry'
      && mesh.material.color.getHexString() === '1a1020',
  );
  assert.ok(healthMesh, 'phải có InstancedMesh thanh máu');
  assert.ok(healthBackMesh, 'phải có InstancedMesh nền thanh máu tối');
  assert.equal(modelMeshes.length, TYPE_KEYS.length, 'phải có 4 InstancedMesh mô hình quái');
  assert.equal(meshes.length, TYPE_KEYS.length + 2, 'phải có đúng 4 mesh quái và 2 mesh thanh máu');

  const modelVertexCounts = MODEL_BUILDERS.map((builder) => {
    const geometry = builder();
    const count = geometry.getAttribute('position').count;
    geometry.dispose();
    return count;
  });
  const modelByType = {};
  for (let type = 0; type < TYPE_KEYS.length; type += 1) {
    const matches = modelMeshes.filter(
      (mesh) => mesh.geometry.getAttribute('position').count === modelVertexCounts[type],
    );
    assert.equal(matches.length, 1, `mesh của ${TYPE_KEYS[type]} phải xác định`);
    modelByType[TYPE_KEYS[type]] = matches[0];
  }
  assert.equal(new Set(modelMeshes).size, TYPE_KEYS.length, '4 loại quái phải dùng 4 mesh khác nhau');

  const baseScales = {};
  for (let type = 0; type < TYPE_KEYS.length; type += 1) {
    const typeKey = TYPE_KEYS[type];
    const mesh = modelByType[typeKey];
    assert.ok(mesh.material.isMeshLambertMaterial, `${TYPE_KEYS[type]} phải dùng MeshLambertMaterial`);
    assert.equal(mesh.material.vertexColors, true, `${TYPE_KEYS[type]} phải dùng màu đỉnh`);
    assert.equal(
      mesh.material.customProgramCacheKey(),
      `td-unit-rig-${RIG_KEYS[type]}`,
      `${typeKey} phải dùng rig ${RIG_KEYS[type]}`,
    );
    assert.equal(mesh.instanceMatrix.count, TD.maxEnemies, `${TYPE_KEYS[type]} phải đủ dung lượng`);
    assert.ok(mesh.instanceColor, `${TYPE_KEYS[type]} phải khởi tạo instanceColor`);
    assert.equal(mesh.instanceColor.count, TD.maxEnemies, `${TYPE_KEYS[type]} phải đủ màu phiên bản`);
    assert.equal(mesh.count, 0, `${TYPE_KEYS[type]} ban đầu phải rỗng`);
    const anim = mesh.geometry.getAttribute('aAnim');
    assert.ok(anim instanceof THREE.InstancedBufferAttribute, `${typeKey} phải có aAnim`);
    assert.equal(anim.itemSize, 4, `${typeKey} aAnim phải có 4 thành phần`);
    assert.equal(anim.count, TD.maxEnemies, `${typeKey} aAnim phải đủ dung lượng`);
    assert.equal(anim.usage, THREE.DynamicDrawUsage, `${typeKey} aAnim phải cập nhật động`);
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    baseScales[typeKey] = TARGET_HEIGHTS[type] / (box.max.y - box.min.y);
  }
  assert.equal(healthMesh.instanceMatrix.count, TD.maxEnemies, 'thanh máu phải đủ dung lượng');
  assert.equal(healthMesh.count, 0, 'ban đầu chưa có thanh máu');
  assert.ok(Math.abs(healthMesh.geometry.parameters.width - 1.4) < EPS, 'thanh máu rộng 1.4');
  assert.ok(Math.abs(healthMesh.geometry.parameters.height - 0.2) < EPS, 'thanh máu cao 0.2');
  assert.ok(
    healthBackMesh.geometry.parameters.width > healthMesh.geometry.parameters.width,
    'nền thanh máu phải rộng hơn thanh máu',
  );
  assert.ok(Math.abs(healthBackMesh.geometry.parameters.width - 1.52) < EPS, 'nền thanh máu rộng 1.52');
  assert.ok(
    healthBackMesh.geometry.parameters.height > healthMesh.geometry.parameters.height,
    'nền thanh máu phải cao hơn thanh máu',
  );
  assert.equal(healthBackMesh.instanceMatrix.count, TD.maxEnemies, 'nền thanh máu phải đủ dung lượng');
  assert.equal(healthBackMesh.count, 0, 'ban đầu chưa có nền thanh máu');

  const grunt = spawnEnemy(world, 'grunt', { hp: 40, big: 1 });
  const runner = spawnEnemy(world, 'runner', { hp: 22, big: 1 });
  const tank = spawnEnemy(world, 'tank', { hp: 160, big: 1 });
  const boss = world.spawnBoss('Boss', 1200);
  world.time = 0.5;
  world.e.dist[grunt] = 8;
  world.e.dist[runner] = 4;
  world.e.dist[tank] = 6;
  world.e.dist[boss] = 12.5;

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const euler = new THREE.Euler();
  const point = { x: 0, z: 0, dx: 0, dz: 0 };
  const color = new THREE.Color();
  const white = new THREE.Color(1, 1, 1);
  const slowTint = new THREE.Color().setRGB(0.55, 0.85, 1.2);

  enemies.update(world, 0.016);
  for (const typeKey of TYPE_KEYS) {
    assert.equal(modelByType[typeKey].count, 1, `mesh ${typeKey} phải có đúng 1 quái`);
  }
  assert.equal(healthMesh.count, 1, 'boss luôn có thanh máu dù đầy máu');
  assert.equal(healthBackMesh.count, 1, 'boss luôn có nền thanh máu');

  modelByType.grunt.getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  world.map.pointAt(world.e.dist[grunt], point);
  assert.ok(Math.abs(position.x - point.x) < EPS, 'x thân quái phải theo map.pointAt');
  assert.ok(Math.abs(position.z - point.z) < EPS, 'z thân quái phải theo map.pointAt');
  assert.ok(Number.isFinite(position.y), 'y thân quái phải hữu hạn');
  assert.ok(Math.abs(scale.x - scale.y) < EPS, 'quái phải phình đều cả ba trục');
  assert.ok(Math.abs(scale.x - scale.z) < EPS, 'quái phải phình đều cả ba trục');
  assert.ok(scale.y < baseScales.grunt, 'quái mới phải nhỏ hơn kích thước đầy đủ ở khung đầu');
  assert.ok(Math.abs(scale.y - baseScales.grunt * 0.3) < EPS, 'quái mới phải phình từ 0.3');
  euler.setFromQuaternion(quaternion, 'YXZ');
  assert.ok(
    Math.abs(euler.y - expectedYaw(point.dx, point.dz)) < EPS,
    'quái phải nghiêng về phía camera theo hướng đi',
  );

  modelByType.boss.getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  const bossBaseScale = baseScales.boss * world.e.big[boss];
  assert.ok(scale.y < bossBaseScale, 'boss mới cũng phải phình dần');
  assert.ok(scale.y > baseScales.grunt * 0.3, 'boss phải lớn hơn grunt');

  healthMesh.getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  world.map.pointAt(world.e.dist[boss], point);
  assert.ok(Math.abs(position.x - point.x) < EPS, 'x thanh máu boss phải theo boss');
  assert.ok(Math.abs(position.z - point.z) < EPS, 'z thanh máu boss phải theo boss');
  assert.ok(Math.abs(scale.x - 1) < EPS, 'boss đầy máu vẫn có thanh máu đầy');
  assert.ok(
    Math.abs(position.y - (TARGET_HEIGHTS[3] + 0.35)) < EPS,
    'thanh máu boss phải đặt trên đầu mô hình',
  );

  const originalPointAt = world.map.pointAt;
  try {
    for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      world.map.pointAt = (dist, out = {}) => {
        out.x = 0;
        out.z = 0;
        out.dx = dx;
        out.dz = dz;
        return out;
      };
      enemies.update(world, 0.016);
      modelByType.grunt.getMatrixAt(0, matrix);
      matrix.decompose(position, quaternion, scale);
      euler.setFromQuaternion(quaternion, 'YXZ');
      assert.ok(
        Math.abs(euler.y - expectedYaw(dx, dz)) < EPS,
        `quái phải hướng đúng với hướng đi (${dx}, ${dz})`,
      );
      assert.ok(
        euler.y >= -Math.PI / 4 && euler.y <= Math.PI / 4,
        `yaw quái phải nằm trong [-PI/4, PI/4] với hướng đi (${dx}, ${dz})`,
      );
    }
  } finally {
    world.map.pointAt = originalPointAt;
  }

  world.time = 0.8;
  enemies.update(world, 0.016);
  modelByType.grunt.getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  assert.ok(Math.abs(scale.x - scale.y) < EPS && Math.abs(scale.y - scale.z) < EPS, 'scale phải đều');
  assert.ok(Math.abs(scale.y - baseScales.grunt) < EPS, 'quái mới phải phình xong sau 0.3s');
  modelByType.boss.getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  assert.ok(Math.abs(scale.y - bossBaseScale) < EPS, 'boss phải phình xong sau 0.3s');

  const slimeAnim = modelByType.grunt.geometry.getAttribute('aAnim').array;
  const slimePhase = world.time * RIGS.slime.hopHz * Math.PI * 2 + grunt;
  assert.ok(Math.abs(slimeAnim[0] - slimePhase) < EPS, 'slime: aAnim.x phải theo nhịp nhảy');
  assert.ok(Math.abs(slimeAnim[1] - 1) < EPS, 'slime: aAnim.y phải là 1 khi đi bình thường');
  assert.ok(Math.abs(slimeAnim[2] + 1) < EPS, 'slime: aAnim.z phải là -1');
  assert.ok(Math.abs(slimeAnim[3]) < EPS, 'slime: aAnim.w phải là 0 khi chưa trúng đòn');
  const enemyIndices = [grunt, runner, tank, boss];
  for (let type = 1; type < TYPE_KEYS.length; type += 1) {
    const typeKey = TYPE_KEYS[type];
    const anim = modelByType[typeKey].geometry.getAttribute('aAnim').array;
    const expectedPhase = world.e.dist[enemyIndices[type]] * RIGS[RIG_KEYS[type]].strideRad;
    assert.ok(Math.abs(anim[0] - expectedPhase) < EPS, `${typeKey}: aAnim.x phải theo e.dist`);
    assert.ok(Math.abs(anim[1] - 1) < EPS, `${typeKey}: aAnim.y phải là 1 khi đi bình thường`);
    assert.ok(Math.abs(anim[2] + 1) < EPS, `${typeKey}: aAnim.z phải là -1`);
    assert.ok(Math.abs(anim[3]) < EPS, `${typeKey}: aAnim.w phải là 0 khi chưa trúng đòn`);
  }

  const runnerAnim = modelByType.runner.geometry.getAttribute('aAnim').array;
  const runnerPhaseBefore = runnerAnim[0];
  world.e.dist[runner] = 9.5;
  enemies.update(world, 0.016);
  assert.ok(runnerAnim[0] > runnerPhaseBefore, 'aAnim.x phải tăng khi e.dist tăng');
  assert.ok(
    Math.abs(runnerAnim[0] - 9.5 * RIGS.goblin.strideRad) < EPS,
    'aAnim.x phải tỉ lệ với e.dist',
  );

  for (const typeKey of TYPE_KEYS) {
    modelByType[typeKey].getColorAt(0, color);
    assert.ok(
      Math.abs(color.r - white.r) < EPS
        && Math.abs(color.g - white.g) < EPS
        && Math.abs(color.b - white.b) < EPS,
      `${typeKey} bình thường phải có màu trắng`,
    );
  }

  world.e.slowUntil[grunt] = world.time + 0.5;
  enemies.update(world, 0.016);
  modelByType.grunt.getColorAt(0, color);
  assert.ok(
    Math.abs(color.r - slowTint.r) < EPS
      && Math.abs(color.g - slowTint.g) < EPS
      && Math.abs(color.b - slowTint.b) < EPS,
    'quái bị làm chậm phải nhuộm xanh băng',
  );
  assert.ok(
    color.r !== white.r || color.g !== white.g || color.b !== white.b,
    'màu quái chậm phải khác trắng',
  );
  assert.ok(Math.abs(slimeAnim[1] - 0.5) < EPS, 'quái bị làm chậm phải đi chậm 0.5');
  modelByType.boss.getColorAt(0, color);
  assert.ok(
    Math.abs(color.r - white.r) < EPS
      && Math.abs(color.g - white.g) < EPS
      && Math.abs(color.b - white.b) < EPS,
    'quái không bị chậm phải giữ màu trắng',
  );

  world.e.slowUntil[grunt] = 0;
  world.e.speedMul[grunt] = 0;
  enemies.update(world, 0.016);
  modelByType.grunt.getColorAt(0, color);
  assert.ok(
    Math.abs(color.r - slowTint.r) < EPS
      && Math.abs(color.g - slowTint.g) < EPS
      && Math.abs(color.b - slowTint.b) < EPS,
    'quái bị đóng băng phải nhuộm xanh băng',
  );
  assert.ok(Math.abs(slimeAnim[1]) < EPS, 'quái đóng băng phải có aAnim.y = 0');
  world.e.speedMul[grunt] = 1;

  world.e.hp[grunt] = 20;
  enemies.update(world, 0.016);
  assert.ok(slimeAnim[3] > 0, 'hp giảm phải làm quái loé trắng');
  assert.ok(Math.abs(slimeAnim[1] - 1) < EPS, 'hết đóng băng phải đi lại bình thường');
  assert.equal(healthMesh.count, 2, 'quái bị thương và boss đều có thanh máu');
  assert.equal(healthBackMesh.count, 2, 'quái bị thương và boss đều có nền thanh máu');
  healthMesh.getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  world.map.pointAt(world.e.dist[grunt], point);
  assert.ok(Math.abs(position.x - point.x) < EPS, 'x thanh máu phải theo quái');
  assert.ok(Math.abs(position.z - point.z) < EPS, 'z thanh máu phải theo quái');
  assert.ok(Math.abs(scale.x - 0.5) < EPS, 'scale x thanh máu phải theo hp/maxHp');
  const healthY = position.y;

  modelByType.grunt.getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  modelByType.grunt.geometry.computeBoundingBox();
  const gruntTop = modelByType.grunt.geometry.boundingBox.max.y * scale.y + position.y;
  healthMesh.getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  assert.ok(position.y > gruntTop, 'thanh máu phải nằm trên đỉnh mô hình');
  healthBackMesh.getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  assert.ok(scale.x > 0.5, 'nền thanh máu phải rộng hơn phần máu còn lại');
  assert.ok(position.y < healthY, 'nền thanh máu phải nằm phía sau thanh máu');

  world.time += 0.06;
  enemies.update(world, 0.016);
  assert.ok(slimeAnim[3] > 0 && slimeAnim[3] < 1, 'loé trắng phải giảm dần');
  world.time += 0.06;
  enemies.update(world, 0.016);
  assert.ok(slimeAnim[3] < EPS, 'loé trắng phải tắt sau 0.12s');

  const tankFlash = modelByType.tank.geometry.getAttribute('aAnim').array;
  world.e.hp[tank] = 150;
  enemies.update(world, 0.016);
  assert.ok(tankFlash[3] > 0.99, 'trúng đòn đầu tiên phải loé trắng');
  world.time += 0.05;
  world.e.hp[tank] = 140;
  enemies.update(world, 0.016);
  assert.ok(
    tankFlash[3] > 0 && tankFlash[3] < 0.7,
    'trúng đòn hai lần cách nhau 0.05s chỉ loé một lần',
  );
  world.time += 0.33;
  world.e.hp[tank] = 130;
  enemies.update(world, 0.016);
  assert.ok(tankFlash[3] > 0.99, 'sau hơn 0.37s trúng lại thì loé tiếp');

  world.e.hp[runner] = world.e.maxHp[runner];
  world.e.hp[tank] = 80;
  world.e.hp[boss] = world.e.maxHp[boss];
  enemies.update(world, 0.016);
  assert.equal(healthMesh.count, 3, 'chỉ quái bị thương và boss luôn có thanh máu');
  assert.equal(healthBackMesh.count, 3, 'nền thanh máu phải khớp số thanh máu');

  const bossPoint = { x: 0, z: 0, dx: 0, dz: 0 };
  world.map.pointAt(world.e.dist[boss], bossPoint);
  const out = new THREE.Vector3();
  assert.equal(enemies.getWorldPosition(boss, out), out, 'getWorldPosition phải trả về out');
  for (const value of [out.x, out.y, out.z]) {
    assert.ok(Number.isFinite(value), 'getWorldPosition phải trả toạ độ hữu hạn');
  }
  assert.ok(Math.abs(out.x - bossPoint.x) < EPS, 'getWorldPosition.x phải khớp map.pointAt');
  assert.ok(Math.abs(out.z - bossPoint.z) < EPS, 'getWorldPosition.z phải khớp map.pointAt');
  assert.ok(out.y > 0, 'getWorldPosition.y phải nằm giữa thân quái');
  const col = Math.round(out.x / world.map.cell + (world.map.cols - 1) / 2);
  const row = Math.round(out.z / world.map.cell + (world.map.rows - 1) / 2);
  assert.ok(world.map.isPath(col, row), 'getWorldPosition phải nằm đúng ô đường');

  world.e.alive[runner] = 0;
  enemies.update(world, 0.016);
  assert.equal(modelByType.runner.count, 0, 'mesh runner phải rỗng sau khi quái chết');
  assert.equal(modelByType.grunt.count, 1, 'mesh grunt vẫn giữ quái sống');
  out.set(999, 999, 999);
  enemies.getWorldPosition(boss, out);
  assert.ok(Math.abs(out.x - bossPoint.x) < EPS, 'getWorldPosition vẫn đúng sau khi gom mảng');

  const respawned = spawnEnemy(world, 'runner', { hp: 22, big: 1 });
  assert.equal(respawned, runner, 'quái mới phải vào lại ô vừa trống');
  world.e.dist[respawned] = 9.5;
  world.time = 3.0;
  enemies.update(world, 0.016);
  assert.equal(modelByType.runner.count, 1, 'mesh runner phải có lại quái mới');
  modelByType.runner.getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  assert.ok(scale.y < baseScales.runner, 'quái mới vào ô cũ phải phình lại từ nhỏ');
  assert.ok(
    Math.abs(scale.y - baseScales.runner * 0.3) < EPS,
    'quái mới vào ô cũ phải bắt đầu từ 0.3',
  );
  world.time = 3.3;
  enemies.update(world, 0.016);
  modelByType.runner.getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  assert.ok(
    Math.abs(scale.y - baseScales.runner) < EPS,
    'quái mới vào ô cũ phải phình xong sau 0.3s',
  );

  const originalClone = THREE.Vector3.prototype.clone;
  let cloneCalls = 0;
  THREE.Vector3.prototype.clone = function clone(...args) {
    cloneCalls += 1;
    return originalClone.apply(this, args);
  };
  try {
    for (let i = 0; i < 1000; i += 1) enemies.update(world, 0.016);
  } finally {
    THREE.Vector3.prototype.clone = originalClone;
  }
  assert.equal(cloneCalls, 0, 'update không được tạo Vector3 mới');

  assert.equal(
    enemies.addGhost(2, 4.25, -3.5, baseScales.tank),
    true,
    'addGhost phải nhận bóng ma vào pool',
  );
  enemies.update(world, 0.016);
  assert.equal(modelByType.tank.count, 2, 'addGhost phải tăng count của mesh đúng loại');
  modelByType.tank.getMatrixAt(1, matrix);
  matrix.decompose(position, quaternion, scale);
  assert.ok(Math.abs(position.x - 4.25) < EPS, 'bóng ma phải đúng x');
  assert.ok(Math.abs(position.z + 3.5) < EPS, 'bóng ma phải đúng z');
  assert.ok(position.y > 0 && position.y < 0.8, 'bóng ma phải bay lên dần');
  assert.ok(scale.x < baseScales.tank, 'bóng ma phải co nhỏ hơn kích thước ban đầu');
  assert.ok(scale.x > baseScales.tank * 0.15, 'bóng ma chưa được nhỏ hơn 0.15');
  euler.setFromQuaternion(quaternion, 'YXZ');
  assert.ok(Math.abs(euler.y - 0.016 * 8) < 1e-4, 'bóng ma phải xoay Y 8 rad/giây');
  const ghostAnim = modelByType.tank.geometry.getAttribute('aAnim').array;
  assert.ok(Math.abs(ghostAnim[1 * 4]) < EPS, 'bóng ma: aAnim.x phải là 0');
  assert.ok(Math.abs(ghostAnim[1 * 4 + 1]) < EPS, 'bóng ma: walk phải là 0');
  assert.ok(Math.abs(ghostAnim[1 * 4 + 2] + 1) < EPS, 'bóng ma: aAnim.z phải là -1');
  assert.ok(Math.abs(ghostAnim[1 * 4 + 3] - 0.6) < EPS, 'bóng ma: flash w phải là 0.6');
  modelByType.tank.getColorAt(1, color);
  assert.ok(
    Math.abs(color.r - white.r) < EPS
      && Math.abs(color.g - white.g) < EPS
      && Math.abs(color.b - white.b) < EPS,
    'bóng ma phải giữ màu trắng',
  );
  enemies.update(world, 0.4);
  assert.equal(modelByType.tank.count, 1, 'bóng ma phải biến mất sau 0.4s');

  let ghostAccepted = 0;
  for (let i = 0; i < 30; i += 1) {
    if (enemies.addGhost(0, i, -i, baseScales.grunt)) ghostAccepted += 1;
  }
  assert.equal(ghostAccepted, 24, 'pool bóng ma tối đa 24');
  enemies.update(world, 0.016);
  assert.equal(modelByType.grunt.count, 25, 'mesh phải gồm quái sống và 24 bóng ma');
  assert.ok(modelByType.grunt.count <= TD.maxEnemies, 'mesh không được vượt sức chứa');
  enemies.update(world, 0.4);
  assert.equal(modelByType.grunt.count, 1, 'bóng ma hết hạn phải trả count về như cũ');

  world.e.alive.fill(1);
  world.e.type.fill(0);
  world.e.hp.fill(1);
  world.e.maxHp.fill(1);
  world.e.dist.fill(2);
  world.e.big.fill(1);
  world.e.speedMul.fill(1);
  world.e.slowUntil.fill(0);
  for (let i = 0; i < 30; i += 1) enemies.addGhost(0, 0, 0, baseScales.grunt);
  enemies.update(world, 0.016);
  assert.equal(modelByType.grunt.count, TD.maxEnemies, 'quái đầy chỗ không được vượt sức chứa');
  assert.equal(modelByType.runner.count, 0, 'không còn quái runner sống');

  const animAttributes = modelMeshes.map((mesh) => mesh.geometry.getAttribute('aAnim'));
  let animDisposed = 0;
  for (const attribute of animAttributes) {
    const originalDispose = attribute.dispose.bind(attribute);
    attribute.dispose = () => {
      animDisposed += 1;
      return originalDispose();
    };
  }
  assert.doesNotThrow(() => enemies.dispose(), 'dispose không được ném lỗi');
  for (const mesh of meshes) {
    assert.equal(scene.children.includes(mesh), false, 'dispose phải gỡ quái khỏi scene');
  }
  assert.equal(healthMesh.count, 0, 'dispose phải đưa thanh máu về rỗng');
  assert.equal(healthBackMesh.count, 0, 'dispose phải đưa nền thanh máu về rỗng');
  assert.equal(animDisposed, TYPE_KEYS.length, 'dispose phải giải phóng thuộc tính aAnim');

  console.log('enemies.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
