import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TD, TOWER_TYPES } from '../src/config.js';
import { createWorld } from '../src/sim/world.js';
import { createTowers } from '../src/render/towers.js';
import { buildArcherTower } from '../src/render/models/archer.js';
import { buildCannonTower } from '../src/render/models/cannon.js';
import { buildIceTower } from '../src/render/models/iceTower.js';

const EPS = 1e-5;
const TYPE_KEYS = ['cung', 'phao', 'bang'];
const MODEL_BUILDERS = {
  cung: buildArcherTower,
  phao: buildCannonTower,
  bang: buildIceTower,
};
const RIG_NAMES = { cung: 'archer', phao: 'cannon', bang: 'ice' };
const EMISSIVE_BY_TYPE = { cung: '#241006', phao: '#101018', bang: '#1b6d99' };

function close(actual, expected, message, eps = EPS) {
  assert.ok(Math.abs(actual - expected) <= eps, `${message}: ${actual} != ${expected}`);
}

function hex(color) {
  return `#${color.getHexString()}`;
}

try {
  const world = createWorld({ seed: 5 });
  const scene = new THREE.Scene();
  const towers = createTowers(scene, world.map);

  const instanced = [];
  let lines = null;
  scene.traverse((object) => {
    if (object.isInstancedMesh) instanced.push(object);
    if (object.isLineSegments) lines = object;
  });

  assert.equal(instanced.length, 10, 'phải có 9 InstancedMesh mô hình và 1 vòng cấp trước khi đặt trụ');
  assert.ok(lines, 'phải có LineSegments cho tia bắn');
  assert.equal(lines.geometry.attributes.position.count, 96 * 2, 'pool tia phải có 96 đoạn');
  assert.ok(lines.geometry.attributes.color, 'tia bắn phải có màu theo loại');
  assert.equal(lines.material.vertexColors, true, 'material tia phải dùng màu đỉnh');

  const expectedByPositionCount = new Map();
  for (const typeId of TYPE_KEYS) {
    for (let tier = 0; tier < 3; tier += 1) {
      const geometry = MODEL_BUILDERS[typeId](tier);
      const count = geometry.getAttribute('position').count;
      assert.ok(!expectedByPositionCount.has(count), 'các mô hình loại/bậc phải có số đỉnh khác nhau');
      expectedByPositionCount.set(count, { typeId, tier });
      geometry.dispose();
    }
  }

  const modelMeshes = instanced.filter((mesh) => (
    mesh.material.isMeshLambertMaterial && mesh.material.vertexColors === true
  ));
  assert.equal(modelMeshes.length, 9, 'phải có đúng 9 InstancedMesh mô hình trụ');
  const modelByKey = new Map();
  for (const mesh of modelMeshes) {
    assert.ok(mesh.geometry.getAttribute('color'), 'geometry mô hình phải có màu đỉnh');
    assert.equal(mesh.material.vertexColors, true, 'material mô hình phải dùng màu đỉnh');
    assert.equal(mesh.material.defines.RIG_INSTANCED, '', 'material mô hình phải là material rig instanced');
    assert.equal(mesh.instanceMatrix.count, TD.maxTowers, 'mỗi mesh mô hình phải đủ dung lượng maxTowers');
    assert.equal(mesh.count, 0, 'ban đầu chưa có trụ nào');
    const anim = mesh.geometry.getAttribute('aAnim');
    assert.ok(anim, 'geometry mô hình phải có thuộc tính aAnim');
    assert.equal(anim.itemSize, 4, 'aAnim phải có itemSize 4');
    assert.equal(anim.count, TD.maxTowers, 'aAnim phải đủ dung lượng maxTowers');
    assert.equal(anim.usage, THREE.DynamicDrawUsage, 'aAnim phải dùng DynamicDrawUsage');
    const key = expectedByPositionCount.get(mesh.geometry.getAttribute('position').count);
    assert.ok(key, 'geometry phải khớp mô hình build theo loại và bậc');
    assert.equal(
      mesh.material.customProgramCacheKey(),
      `td-tower-rig-${RIG_NAMES[key.typeId]}`,
      'material mô hình phải dùng createTowerRigMaterial theo loại trụ',
    );
    assert.equal(
      hex(mesh.material.emissive),
      EMISSIVE_BY_TYPE[key.typeId],
      'emissive của mô hình phải theo loại trụ',
    );
    const id = `${key.typeId}:${key.tier}`;
    assert.ok(!modelByKey.has(id), `không được trùng mesh ${id}`);
    modelByKey.set(id, mesh);
  }
  function model(typeId, tier) {
    const mesh = modelByKey.get(`${typeId}:${tier}`);
    assert.ok(mesh, `phải có mesh ${typeId} bậc ${tier}`);
    return mesh;
  }
  for (const typeId of TYPE_KEYS) {
    for (let tier = 0; tier < 3; tier += 1) model(typeId, tier);
  }

  let footByType = null;
  function foot(typeId) {
    const mesh = footByType ? footByType.get(typeId) : null;
    assert.ok(mesh, `phải có vòng chân ${typeId}`);
    return mesh;
  }

  const ringMesh = instanced.find((mesh) => mesh.geometry.type === 'TorusGeometry');
  assert.ok(ringMesh, 'phải có InstancedMesh vòng cấp');
  assert.equal(ringMesh.geometry.parameters.radius, 0.55);
  assert.equal(ringMesh.geometry.parameters.tube, 0.06);
  assert.equal(ringMesh.geometry.parameters.radialSegments, 6);
  assert.equal(ringMesh.geometry.parameters.tubularSegments, 16);
  assert.equal(ringMesh.instanceMatrix.count, TD.maxTowers * 4, 'vòng cấp phải đủ dung lượng maxTowers*4');
  assert.equal(hex(ringMesh.material.color), '#f2b630', 'vòng cấp phải màu vàng #f2b630');

  const cungA = world.addTower('u1', 'An', 'cung', { free: true }).tower;
  const cungB = world.addTower('u2', 'Binh', 'cung', { free: true }).tower;
  const phao = world.addTower('u3', 'Chi', 'phao', { free: true }).tower;
  const bang = world.addTower('u4', 'Dung', 'bang', { free: true }).tower;
  assert.ok(cungA && cungB && phao && bang, 'phải đặt được đủ loại trụ');

  world.upgradeTower(cungA);
  world.time = 0;
  towers.update(world, 0.016);

  const footRings = [];
  scene.traverse((object) => {
    if (object.isInstancedMesh && object.material.isMeshBasicMaterial) footRings.push(object);
  });
  assert.equal(footRings.length, 3, 'phải có 3 vòng màu dưới chân sau khi đặt trụ');
  for (const mesh of footRings) {
    assert.equal(mesh.geometry.type, 'RingGeometry', 'vòng màu chân phải dùng RingGeometry');
    assert.ok(
      mesh.geometry.parameters.innerRadius > 0
      && mesh.geometry.parameters.outerRadius > mesh.geometry.parameters.innerRadius,
      'RingGeometry phải có bán kính hợp lệ',
    );
    assert.equal(mesh.instanceMatrix.count, TD.maxTowers, 'vòng chân phải đủ dung lượng maxTowers');
    assert.ok(mesh.count > 0, 'vòng chân đang dùng phải có instance');
  }
  footByType = new Map();
  for (const typeId of TYPE_KEYS) {
    const mesh = footRings.find((item) => hex(item.material.color) === TOWER_TYPES[typeId].color);
    assert.ok(mesh, `phải có vòng chân màu ${TOWER_TYPES[typeId].color} của ${typeId}`);
    footByType.set(typeId, mesh);
  }

  assert.equal(model('cung', 0).count, 2, 'cấp 1-2 của cung phải vào mesh bậc 0');
  assert.equal(model('phao', 0).count, 1, 'cấp 1 của pháo phải vào mesh bậc 0');
  assert.equal(model('bang', 0).count, 1, 'cấp 1 của băng phải vào mesh bậc 0');
  for (const typeId of TYPE_KEYS) {
    for (let tier = 0; tier < 3; tier += 1) {
      if ((typeId === 'cung' && tier === 0) || (typeId !== 'cung' && tier === 0)) continue;
      assert.equal(model(typeId, tier).count, 0, `mesh ${typeId} bậc ${tier} chưa dùng phải rỗng`);
    }
  }

  world.upgradeTower(cungA);
  towers.update(world, 0.016);
  assert.equal(model('cung', 0).count, 1, 'nâng cấp 2 lên 3 phải rời mesh bậc 0');
  assert.equal(model('cung', 1).count, 1, 'nâng cấp 2 lên 3 phải sang mesh bậc 1');
  assert.equal(model('cung', 2).count, 0, 'cấp 3 chưa được vào mesh bậc 2');
  assert.equal(model('phao', 0).count, 1, 'pháo cấp 1 vẫn ở bậc 0');
  assert.equal(model('bang', 0).count, 1, 'băng cấp 1 vẫn ở bậc 0');
  for (const typeId of TYPE_KEYS) {
    for (let tier = 0; tier < 3; tier += 1) {
      if (typeId === 'cung' || tier === 0) continue;
      assert.equal(model(typeId, tier).count, 0, `mesh ${typeId} bậc ${tier} khác phải rỗng`);
    }
  }

  for (let i = 0; i < 4; i += 1) world.upgradeTower(phao);
  world.time = 1;
  towers.update(world, 0.016);
  assert.equal(model('cung', 0).count, 1, 'cung cấp 1 ở bậc 0');
  assert.equal(model('cung', 1).count, 1, 'cung cấp 3 ở bậc 1');
  assert.equal(model('cung', 2).count, 0, 'cung chưa lên bậc 2');
  assert.equal(model('phao', 0).count, 0, 'pháo cấp 5 không còn ở bậc 0');
  assert.equal(model('phao', 1).count, 0, 'pháo cấp 5 không còn ở bậc 1');
  assert.equal(model('phao', 2).count, 1, 'pháo cấp 5 phải vào mesh bậc 2');
  assert.equal(model('bang', 0).count, 1, 'băng cấp 1 ở bậc 0');
  assert.equal(model('bang', 1).count, 0, 'băng chưa lên bậc 1');
  assert.equal(model('bang', 2).count, 0, 'băng chưa lên bậc 2');
  assert.equal(foot('cung').count, 2, 'vòng chân cung phải theo số trụ cung');
  assert.equal(foot('phao').count, 1, 'vòng chân pháo phải theo số trụ pháo');
  assert.equal(foot('bang').count, 1, 'vòng chân băng phải theo số trụ băng');
  assert.equal(ringMesh.count, 6, 'tổng vòng cấp phải theo cấp các trụ');

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const firstSlot = world.map.slots[cungA.slot];
  const secondSlot = world.map.slots[cungB.slot];
  const phaoSlot = world.map.slots[phao.slot];
  const bangSlot = world.map.slots[bang.slot];

  model('cung', 1).getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  close(position.x, firstSlot.x, 'vị trí trụ cung cấp 3 phải theo slot');
  close(position.y, 0, 'trụ mô hình phải đặt tại y = 0');
  close(position.z, firstSlot.z, 'vị trí trụ cung cấp 3 phải theo slot');
  close(scale.x, 1.35, 'trụ thường scale hiển thị 1.35');
  facing.set(0, 0, 1).applyQuaternion(quaternion);
  close(facing.x, 0, 'không có dữ liệu bắn thì trụ hướng +Z');
  close(facing.z, 1, 'không có dữ liệu bắn thì trụ hướng +Z');

  model('cung', 0).getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  close(position.x, secondSlot.x, 'vị trí trụ cung thứ hai phải theo slot');
  close(position.y, 0, 'trụ cung thứ hai phải đặt tại y = 0');
  close(position.z, secondSlot.z, 'vị trí trụ cung thứ hai phải theo slot');

  foot('cung').getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  close(position.x, firstSlot.x, 'vòng chân cung phải theo slot');
  close(position.z, firstSlot.z, 'vòng chân cung phải theo slot');
  close(scale.x, 1.35, 'vòng chân phải nâng bán kính theo scale trụ');
  assert.ok(position.y > 0 && position.y < 0.2, 'vòng chân phải nằm sát mặt đất');
  facing.set(0, 0, 1).applyQuaternion(quaternion);
  close(facing.y, 1, 'vòng chân phải nằm phẳng ngửa lên');

  const ringPositions = [];
  for (let i = 0; i < ringMesh.count; i += 1) {
    ringMesh.getMatrixAt(i, matrix);
    matrix.decompose(position, quaternion, scale);
    ringPositions.push(position.y);
  }
  assert.ok(ringPositions[1] > ringPositions[0], 'vòng cấp phải xếp chồng theo cấp');
  assert.ok(ringPositions[5] > ringPositions[2], 'vòng cấp cao phải xếp chồng thêm');

  world.haste('u1', 5, TD.likeHasteMult);
  towers.update(world, 0.016);
  model('cung', 1).getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  close(scale.x, 1.485, 'trụ đang haste phải to hơn với scale 1.485');
  const hastedScale = scale.x;
  model('phao', 2).getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  close(scale.x, 1.35, 'trụ không haste giữ scale hiển thị 1.35');
  assert.ok(hastedScale > scale.x, 'trụ đang haste phải lớn hơn trụ thường');

  world.time = 10;
  world.shots[0] = {
    x0: firstSlot.x, z0: firstSlot.z, x1: firstSlot.x + 4, z1: firstSlot.z - 3, t: 10, type: 'cung',
  };
  world.shots[1] = {
    x0: phaoSlot.x, z0: phaoSlot.z, x1: phaoSlot.x + 3, z1: phaoSlot.z + 4, t: 9.5, type: 'phao',
  };
  towers.update(world, 0.016);

  model('cung', 1).getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  close(scale.x, 1.35, 'trụ vừa bắn không còn nhấp nháy scale');
  facing.set(0, 0, 1).applyQuaternion(quaternion);
  close(facing.x, 0.8, 'trụ cung phải quay mặt về mục tiêu theo trục X');
  close(facing.z, -0.6, 'trụ cung phải quay mặt về mục tiêu theo trục Z');
  model('phao', 2).getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  facing.set(0, 0, 1).applyQuaternion(quaternion);
  close(facing.x, 0.6, 'trụ pháo phải quay mặt về mục tiêu theo trục X');
  close(facing.z, 0.8, 'trụ pháo phải quay mặt về mục tiêu theo trục Z');
  model('bang', 0).getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  facing.set(0, 0, 1).applyQuaternion(quaternion);
  close(facing.x, 0, 'trụ băng không cần quay');
  close(facing.z, 1, 'trụ băng giữ hướng +Z');
  const cungAnim = model('cung', 1).geometry.getAttribute('aAnim');
  close(cungAnim.getX(0), 0, 'trụ vừa bắn phải có aAnim.x bằng 0');
  close(cungAnim.getY(0), 10, 'aAnim.y phải là thời gian thế giới');
  close(cungAnim.getZ(0), 0, 'aAnim.z phải bằng 0');
  close(cungAnim.getW(0), 0, 'aAnim.w phải bằng 0');
  assert.equal(
    model('cung', 0).geometry.getAttribute('aAnim').getX(0),
    999,
    'trụ cung chưa từng bắn phải có aAnim.x = 999',
  );
  const phaoAnim = model('phao', 2).geometry.getAttribute('aAnim');
  close(phaoAnim.getX(0), 0.5, 'aAnim.x phải là thời gian kể từ lần bắn gần nhất');
  assert.equal(
    model('bang', 0).geometry.getAttribute('aAnim').getX(0),
    999,
    'trụ băng chưa từng bắn phải có aAnim.x = 999',
  );

  const positionAttribute = lines.geometry.attributes.position;
  const colorAttribute = lines.geometry.attributes.color;
  close(positionAttribute.getX(0), world.shots[0].x0, 'tia phải bắt đầu từ x0');
  close(positionAttribute.getZ(0), world.shots[0].z0, 'tia phải bắt đầu từ z0');
  close(positionAttribute.getX(1), world.shots[0].x1, 'tia phải kết thúc ở x1');
  close(positionAttribute.getZ(1), world.shots[0].z1, 'tia phải kết thúc ở z1');
  assert.ok(positionAttribute.getY(0) > positionAttribute.getY(1), 'tia bắn từ trên trụ xuống mục tiêu');
  const cungColor = new THREE.Color(TOWER_TYPES.cung.color);
  close(colorAttribute.getX(0), cungColor.r, 'màu tia cung phải theo loại');
  close(colorAttribute.getY(1), cungColor.g, 'màu tia cung phải theo loại');
  close(colorAttribute.getZ(1), cungColor.b, 'màu tia cung phải theo loại');
  close(positionAttribute.getX(2), positionAttribute.getX(3), 'tia hết hạn phải thu về cùng điểm x');
  close(positionAttribute.getY(2), positionAttribute.getY(3), 'tia hết hạn phải thu về cùng điểm y');
  close(positionAttribute.getZ(2), positionAttribute.getZ(3), 'tia hết hạn phải thu về cùng điểm z');
  assert.ok(positionAttribute.getY(2) < 0, 'điểm ẩn của tia hết hạn phải nằm dưới bản đồ');

  const animVersionsBefore = modelMeshes.map((mesh) => mesh.geometry.getAttribute('aAnim').version);
  world.time = 10.06;
  towers.update(world, 0.016);
  for (let i = 0; i < modelMeshes.length; i += 1) {
    assert.ok(
      modelMeshes[i].geometry.getAttribute('aAnim').version > animVersionsBefore[i],
      'mỗi khung phải needsUpdate aAnim cho cả 9 mesh',
    );
  }
  model('cung', 1).getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  close(scale.x, 1.35, 'trụ vừa bắn vẫn giữ scale hiển thị 1.35');
  close(cungAnim.getX(0), 0.06, 'aAnim.x phải tăng theo thời gian kể từ lần bắn');
  assert.ok(cungAnim.getX(0) < 0.2, 'trụ vừa bắn phải có aAnim.x nhỏ hơn 0.2');

  world.time = 10.2;
  towers.update(world, 0.016);
  model('cung', 1).getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  close(scale.x, 1.35, 'sau khoảng 0.12 giây trụ vẫn giữ scale hiển thị 1.35');
  close(positionAttribute.getX(0), positionAttribute.getX(1), 'tia quá 0.2 giây phải thu về điểm ẩn');
  close(positionAttribute.getY(0), positionAttribute.getY(1), 'tia quá 0.2 giây phải thu về điểm ẩn');
  close(positionAttribute.getZ(0), positionAttribute.getZ(1), 'tia quá 0.2 giây phải thu về điểm ẩn');

  world.shots[1] = {
    x0: phaoSlot.x, z0: phaoSlot.z, x1: phaoSlot.x - 3, z1: phaoSlot.z + 5, t: 10.2, type: 'phao',
  };
  towers.update(world, 0.016);
  const phaoColor = new THREE.Color(TOWER_TYPES.phao.color);
  close(colorAttribute.getX(2), phaoColor.r, 'màu tia pháo phải theo loại');
  close(colorAttribute.getY(3), phaoColor.g, 'màu tia pháo phải theo loại');
  close(colorAttribute.getZ(3), phaoColor.b, 'màu tia pháo phải theo loại');

  world.shots[2] = {
    x0: firstSlot.x, z0: firstSlot.z, x1: firstSlot.x - 2, z1: firstSlot.z, t: 10.2, type: 'cung',
  };
  world.shots[3] = {
    x0: bangSlot.x, z0: bangSlot.z, x1: bangSlot.x + 2, z1: bangSlot.z, t: 10.2, type: 'bang',
  };
  world.time = 10.26;
  towers.update(world, 0.016);
  model('cung', 1).getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  close(scale.x, 1.35, 'lần bắn mới nhất không tạo xung scale nữa');
  close(cungAnim.getX(0), 0.06, 'aAnim.x phải theo lần bắn mới nhất');
  assert.ok(cungAnim.getX(0) < 0.2, 'trụ vừa bắn lại phải có aAnim.x nhỏ hơn 0.2');
  facing.set(0, 0, 1).applyQuaternion(quaternion);
  close(facing.x, -1, 'phải quay theo tia bắn mới nhất');
  close(facing.z, 0, 'phải quay theo tia bắn mới nhất');
  model('bang', 0).getMatrixAt(0, matrix);
  matrix.decompose(position, quaternion, scale);
  close(scale.x, 1.35, 'trụ băng vẫn giữ scale hiển thị 1.35 khi bắn');
  const bangAnim = model('bang', 0).geometry.getAttribute('aAnim');
  close(bangAnim.getX(0), 0.06, 'trụ băng vừa bắn phải có aAnim.x theo lần bắn');
  assert.ok(bangAnim.getX(0) < 0.2, 'trụ băng vừa bắn phải có aAnim.x nhỏ hơn 0.2');
  facing.set(0, 0, 1).applyQuaternion(quaternion);
  close(facing.x, 0, 'trụ băng không quay theo tia');
  close(facing.z, 1, 'trụ băng giữ hướng +Z');

  const out = new THREE.Vector3(999, 999, 999);
  assert.equal(towers.getWorldPosition(2, out), out, 'getWorldPosition phải trả về out');
  close(out.x, phaoSlot.x, 'getWorldPosition.x phải khớp slot');
  close(out.z, phaoSlot.z, 'getWorldPosition.z phải khớp slot');

  const originalClone = THREE.Vector3.prototype.clone;
  let cloneCalls = 0;
  THREE.Vector3.prototype.clone = function clone(...args) {
    cloneCalls += 1;
    return originalClone.apply(this, args);
  };
  try {
    for (let i = 0; i < 1000; i += 1) towers.update(world, 0.016);
  } finally {
    THREE.Vector3.prototype.clone = originalClone;
  }
  assert.equal(cloneCalls, 0, 'update không được tạo Vector3 mới');

  const geometries = new Set();
  const materials = new Set();
  scene.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) materials.add(object.material);
  });
  let geometryDisposeCalls = 0;
  let materialDisposeCalls = 0;
  for (const geometry of geometries) {
    const originalDispose = geometry.dispose.bind(geometry);
    geometry.dispose = () => {
      geometryDisposeCalls += 1;
      originalDispose();
    };
  }
  for (const material of materials) {
    const originalDispose = material.dispose.bind(material);
    material.dispose = () => {
      materialDisposeCalls += 1;
      originalDispose();
    };
  }
  assert.doesNotThrow(() => towers.dispose(), 'dispose không được ném lỗi');
  assert.equal(geometryDisposeCalls, geometries.size, 'dispose phải giải phóng mọi geometry');
  assert.equal(materialDisposeCalls, materials.size, 'dispose phải giải phóng mọi material');
  assert.equal(scene.children.length, 0, 'dispose phải gỡ mọi mesh khỏi scene');

  console.log('towersRender.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
