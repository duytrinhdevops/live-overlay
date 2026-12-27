import * as THREE from 'three';
import { LIMITS } from '../core/config.js';
import { UNIT_DEFS } from '../sim/units.js';

// Bóng giả dùng một InstancedMesh để giữ chi phí vẽ thấp cho OBS.
export function createBlobShadows(scene) {
  const maxCount = 2 * (LIMITS.maxPerTeam + LIMITS.maxBigPerTeam);
  const geometry = new THREE.CircleGeometry(1, 16);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, maxCount);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.name = 'blob-shadows';
  mesh.count = 0;
  scene.add(mesh);

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();

  return {
    update(world) {
      let count = 0;
      for (let i = 0; i < world.cap; i += 1) {
        if (!world.alive[i]) continue;
        const radius = UNIT_DEFS[world.kind[i]].radius;
        const uniformScale = radius * 2.1;
        position.set(world.x[i], 0.035, world.z[i]);
        scale.set(uniformScale, uniformScale, uniformScale);
        matrix.compose(position, quaternion, scale);
        mesh.setMatrixAt(count, matrix);
        count += 1;
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
