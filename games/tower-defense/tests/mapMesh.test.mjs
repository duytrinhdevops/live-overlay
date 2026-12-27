import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMap } from '../src/sim/map.js';
import { createMapMesh } from '../src/render/mapMesh.js';

const EPS = 1e-6;

try {
  const map = createMap();
  const { group, dispose, setBaseRatio, update } = createMapMesh(map);

  assert.ok(group instanceof THREE.Group, 'phải trả về THREE.Group');
  assert.ok(group.children.length > 0, 'group phải có children');
  assert.equal(typeof setBaseRatio, 'function', 'phải có setBaseRatio');
  assert.equal(typeof update, 'function', 'phải có update');

  const castle = group.getObjectByName('base-castle');
  assert.ok(castle, 'phải có lâu đài ở cuối đường');
  for (const axis of ['x', 'y', 'z']) {
    assert.ok(Math.abs(castle.scale[axis] - 1.5) < EPS, `lâu đài scale ${axis} phải là 1.5`);
  }

  const grass = group.children.find((child) => child.userData && child.userData.grass);
  assert.ok(grass, 'phải có nền cỏ');
  assert.ok(grass.material instanceof THREE.MeshLambertMaterial, 'cỏ phải dùng MeshLambertMaterial');
  assert.equal(grass.material.vertexColors, true, 'cỏ phải bật vertexColors');
  assert.ok(grass.geometry.getAttribute('color'), 'cỏ phải có màu đỉnh');

  let expectedPathCount = 0;
  for (let row = 0; row < map.rows; row += 1) {
    for (let col = 0; col < map.cols; col += 1) {
      if (map.isPath(col, row)) expectedPathCount += 1;
    }
  }
  const instancedMeshes = [];
  group.traverse((object) => {
    if (object.isInstancedMesh) instancedMeshes.push(object);
  });

  const pathMesh = instancedMeshes.find((mesh) => mesh.geometry.type === 'BoxGeometry');
  assert.ok(pathMesh, 'phải có InstancedMesh đường');
  assert.equal(pathMesh.count, expectedPathCount, 'count đường phải bằng số ô isPath');
  assert.equal(pathMesh.material.color.getHexString(), 'b9b3a2', 'đá lát đường phải có màu #b9b3a2');
  assert.ok(pathMesh.instanceColor, 'đá lát đường phải có biến thiên màu theo ô');

  const groutMesh = instancedMeshes.find((mesh) => mesh.userData && mesh.userData.grout);
  assert.ok(groutMesh, 'phải có InstancedMesh khe gạch');
  assert.ok(groutMesh.count >= expectedPathCount * 2, 'phải có khe gạch cho từng ô đường');

  const slotMesh = instancedMeshes.find((mesh) => mesh.geometry.type === 'CylinderGeometry');
  assert.ok(slotMesh, 'phải có InstancedMesh slot');
  assert.equal(slotMesh.count, 24, 'count slot phải là 24');
  assert.equal(map.slots.length, 24, 'bản đồ phải có 24 slot');

  const ringMesh = instancedMeshes.find((mesh) => mesh.geometry.type === 'RingGeometry');
  assert.ok(ringMesh, 'phải có InstancedMesh vòng rune');
  assert.equal(ringMesh.count, map.slots.length, 'mỗi slot phải có một vòng rune');

  const sceneryMeshes = instancedMeshes.filter((mesh) => mesh.userData && mesh.userData.scenery === true);
  assert.ok(sceneryMeshes.length > 0, 'phải có InstancedMesh cảnh vật');
  const totalScenery = sceneryMeshes.reduce((sum, mesh) => sum + mesh.count, 0);
  assert.ok(totalScenery > 20, 'tổng số cảnh vật phải lớn hơn 20');
  for (const mesh of sceneryMeshes) {
    assert.ok(mesh.material instanceof THREE.MeshLambertMaterial, `cảnh vật ${mesh.name} phải dùng Lambert`);
    assert.equal(mesh.material.vertexColors, true, `cảnh vật ${mesh.name} phải bật vertexColors`);
    assert.ok(mesh.geometry.getAttribute('color'), `cảnh vật ${mesh.name} phải có màu đỉnh`);
  }

  const matrix = new THREE.Matrix4();
  const instancePosition = new THREE.Vector3();
  for (let index = 0; index < 24; index += 1) {
    slotMesh.getMatrixAt(index, matrix);
    instancePosition.setFromMatrixPosition(matrix);
    const slot = map.slots[index];
    assert.ok(Math.abs(instancePosition.x - slot.x) < EPS, `slot ${index} x phải khớp`);
    assert.ok(Math.abs(instancePosition.z - slot.z) < EPS, `slot ${index} z phải khớp`);
  }

  const slotCells = new Set(map.slots.map((slot) => `${slot.col},${slot.row}`));
  for (const mesh of sceneryMeshes) {
    for (let index = 0; index < mesh.count; index += 1) {
      mesh.getMatrixAt(index, matrix);
      instancePosition.setFromMatrixPosition(matrix);
      const col = Math.round(instancePosition.x / map.cell + (map.cols - 1) / 2);
      const row = Math.round(instancePosition.z / map.cell + (map.rows - 1) / 2);
      assert.equal(
        map.isPath(col, row),
        false,
        `cảnh vật ${mesh.name}[${index}] không được nằm trên ô đường (${col},${row})`,
      );
      assert.equal(
        slotCells.has(`${col},${row}`),
        false,
        `cảnh vật ${mesh.name}[${index}] không được nằm trên ô trụ (${col},${row})`,
      );
    }
  }

  const firstWaypoint = map.waypoints[0];
  const lastWaypoint = map.waypoints[map.waypoints.length - 1];
  const startWorld = map.cellToWorld(firstWaypoint[0], firstWaypoint[1], {});
  const endWorld = map.cellToWorld(lastWaypoint[0], lastWaypoint[1], {});
  group.updateMatrixWorld(true);
  // Bỏ nền cỏ và cảnh vật để bbox kiểm tra đúng các công trình phủ hai đầu đường.
  const bounds = new THREE.Box3();
  for (const child of group.children) {
    if (child.userData && (child.userData.grass || child.userData.scenery)) continue;
    bounds.expandByObject(child);
  }
  assert.ok(
    bounds.containsPoint(new THREE.Vector3(startWorld.x, 0, startWorld.z)),
    'bbox phải phủ điểm đầu đường',
  );
  assert.ok(
    bounds.containsPoint(new THREE.Vector3(endWorld.x, 0, endWorld.z)),
    'bbox phải phủ điểm cuối đường',
  );
  const castleBounds = new THREE.Box3().setFromObject(castle);
  const lastCellBounds = new THREE.Box3(
    new THREE.Vector3(endWorld.x - map.cell / 2, -1, endWorld.z - map.cell / 2),
    new THREE.Vector3(endWorld.x + map.cell / 2, castleBounds.max.y, endWorld.z + map.cell / 2),
  );
  assert.equal(
    castleBounds.intersectsBox(lastCellBounds),
    false,
    'lâu đài không được che ô đường cuối',
  );

  assert.doesNotThrow(() => setBaseRatio(0), 'setBaseRatio(0) không được ném');
  assert.doesNotThrow(() => setBaseRatio(1), 'setBaseRatio(1) không được ném');
  assert.doesNotThrow(() => update(0), 'update(0) không được ném');
  assert.doesNotThrow(() => update(2), 'update(2) không được ném');

  const geometries = new Set();
  group.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
  });
  let geometryDisposeCalls = 0;
  for (const geometry of geometries) {
    const originalDispose = geometry.dispose.bind(geometry);
    geometry.dispose = () => {
      geometryDisposeCalls += 1;
      originalDispose();
    };
  }
  assert.doesNotThrow(() => dispose(), 'dispose không được ném lỗi');
  assert.equal(group.children.length, 0, 'dispose phải gỡ các con khỏi group');
  assert.ok(geometryDisposeCalls > 0, 'dispose phải gọi geometry.dispose');
  assert.equal(geometryDisposeCalls, geometries.size, 'phải giải phóng mọi geometry');

  console.log('mapMesh.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
