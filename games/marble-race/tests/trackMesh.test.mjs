import assert from 'node:assert/strict';
import * as THREE from 'three';
import { generateTrack, sampleTrack } from '../src/sim/track.js';
import { createTrackMesh } from '../src/render/trackMesh.js';

const near = (actual, expected, tolerance = 1e-4) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `mong đợi ${expected}, nhận ${actual}`);
};

const containsPoint = (box, point) =>
  point.x >= box.min.x - 1e-4 &&
  point.x <= box.max.x + 1e-4 &&
  point.y >= box.min.y - 1e-4 &&
  point.y <= box.max.y + 1e-4 &&
  point.z >= box.min.z - 1e-4 &&
  point.z <= box.max.z + 1e-4;

try {
  assert.equal(typeof globalThis.document, 'undefined', 'test cần môi trường không có document');
  const track = generateTrack(2026);
  const mesh = createTrackMesh(track);

  assert.ok(mesh.group instanceof THREE.Group, 'phải trả về THREE.Group');
  assert.ok(mesh.group.children.length > 0, 'group phải có con');

  const road = mesh.group.getObjectByName('road');
  assert.ok(road?.isMesh, 'phải có mặt đường');
  const positions = road.geometry.getAttribute('position');
  assert.equal(positions.count, 2 * track.sampleCount, 'số đỉnh mặt đường phải bằng 2*sampleCount');
  assert.equal(road.geometry.index.count, 6 * (track.sampleCount - 1), 'số chỉ số phải bằng 6*(sampleCount-1)');
  assert.ok(road.geometry.getAttribute('color'), 'mặt đường phải có vertex color');

  const colors = road.geometry.getAttribute('color');
  assert.notDeepEqual(
    [colors.getX(0), colors.getY(0), colors.getZ(0)],
    [colors.getX(2), colors.getY(2), colors.getZ(2)],
    'màu sọc phải xen kẽ theo mẫu',
  );

  const head = sampleTrack(track, 0);
  const tail = sampleTrack(track, track.length);
  road.geometry.computeBoundingBox();
  assert.ok(road.geometry.boundingBox, 'mặt đường phải có bounding box');
  assert.ok(containsPoint(road.geometry.boundingBox, head), 'bounding box phải chứa điểm đầu');
  assert.ok(containsPoint(road.geometry.boundingBox, tail), 'bounding box phải chứa điểm cuối');
  const groupBox = new THREE.Box3().setFromObject(mesh.group);
  assert.ok(containsPoint(groupBox, head), 'bounding box group phải chứa điểm đầu');
  assert.ok(containsPoint(groupBox, tail), 'bounding box group phải chứa điểm cuối');

  const bumperMesh = mesh.group.getObjectByName('bumpers');
  const padMesh = mesh.group.getObjectByName('pads');
  assert.ok(bumperMesh instanceof THREE.InstancedMesh, 'bumper phải là InstancedMesh');
  assert.ok(padMesh instanceof THREE.InstancedMesh, 'pad phải là InstancedMesh');
  assert.equal(bumperMesh.count, track.bumpers.length, 'count bumper phải khớp track');
  assert.equal(padMesh.count, track.pads.length, 'count pad phải khớp track');
  assert.ok(bumperMesh.material instanceof THREE.MeshBasicMaterial, 'bumper dùng MeshBasicMaterial');
  assert.ok(padMesh.material instanceof THREE.MeshBasicMaterial, 'pad dùng MeshBasicMaterial');
  near(padMesh.material.color.r, new THREE.Color(0x25f4ee).r, 1e-4);
  near(padMesh.material.color.g, new THREE.Color(0x25f4ee).g, 1e-4);
  near(padMesh.material.color.b, new THREE.Color(0x25f4ee).b, 1e-4);

  const padMatrix = new THREE.Matrix4();
  padMesh.getMatrixAt(0, padMatrix);
  const padPosition = new THREE.Vector3().setFromMatrixPosition(padMatrix);
  const padSample = sampleTrack(track, track.pads[0].s);
  near(padPosition.y, padSample.y + 0.02, 1e-3);

  const startLine = mesh.group.getObjectByName('start-line');
  assert.ok(startLine?.isMesh, 'phải có vạch xuất phát');
  assert.equal(startLine.material.vertexColors, true, 'không có document phải rơi về vertex color');
  assert.equal(startLine.material.map ?? null, null, 'không có document không được tạo texture');
  assert.ok(startLine.geometry.getAttribute('color'), 'vạch xuất phát phải có vertex color');

  const gate = mesh.group.getObjectByName('finish-gate');
  assert.ok(gate instanceof THREE.Group, 'phải có cổng đích');
  const gateMeshes = gate.children.filter((child) => child.isMesh);
  assert.equal(gateMeshes.length, 3, 'cổng đích gồm hai cột và một thanh ngang');
  const bar = gate.getObjectByName('finish-bar');
  assert.ok(bar, 'phải có thanh ngang cổng đích');
  near(bar.position.x, tail.x, 1e-3);
  near(bar.position.z, tail.z, 1e-3);
  assert.ok(bar.position.y > tail.y, 'thanh ngang phải cao hơn mặt đường cuối');

  const disposedGeometries = new Set();
  const disposedMaterials = new Set();
  mesh.group.traverse((object) => {
    if (!object.isMesh) return;
    disposedGeometries.add(object.geometry);
    disposedMaterials.add(object.material);
  });
  let geometryDisposeCalls = 0;
  let materialDisposeCalls = 0;
  for (const geometry of disposedGeometries) {
    const original = geometry.dispose.bind(geometry);
    geometry.dispose = () => {
      geometryDisposeCalls += 1;
      original();
    };
  }
  for (const material of disposedMaterials) {
    const original = material.dispose.bind(material);
    material.dispose = () => {
      materialDisposeCalls += 1;
      original();
    };
  }

  assert.doesNotThrow(() => mesh.dispose(), 'dispose không được ném lỗi');
  assert.equal(geometryDisposeCalls, disposedGeometries.size, 'dispose phải gọi dispose của mọi geometry');
  assert.equal(materialDisposeCalls, disposedMaterials.size, 'dispose phải gọi dispose của mọi material');

  console.log('PASS games/marble-race/tests/trackMesh.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/trackMesh.test.mjs');
  console.error(error);
  process.exit(1);
}
