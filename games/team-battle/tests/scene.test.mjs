import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ARENA } from '../src/core/config.js';
import { createScene, fitCamera } from '../src/render/scene.js';

try {
  assert.equal(typeof createScene, 'function');
  assert.equal(typeof fitCamera, 'function');

  const aspects = [540 / 960, 1080 / 1920, 0.75];
  for (const aspect of aspects) {
    const camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 200);
    fitCamera(camera, aspect);

    assert.equal(camera.aspect, aspect, `aspect chưa được cập nhật cho ${aspect}`);
    const distance = camera.position.length();
    assert.ok(
      Number.isFinite(distance) && distance > 0,
      `khoảng cách camera không hợp lệ cho aspect ${aspect}: ${distance}`,
    );

    let largest = 0;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE.Vector3(
          sx * (ARENA.halfW + 0.5),
          0,
          sz * (ARENA.halfD + 1),
        );
        corner.project(camera);
        assert.ok(
          Number.isFinite(corner.x) && Number.isFinite(corner.y),
          `góc sân chiếu ra số không hữu hạn ở aspect ${aspect}`,
        );
        assert.ok(Math.abs(corner.x) <= 1, `góc sân vượt NDC x ở aspect ${aspect}: ${corner.x}`);
        assert.ok(Math.abs(corner.y) <= 1, `góc sân vượt NDC y ở aspect ${aspect}: ${corner.y}`);
        largest = Math.max(largest, Math.abs(corner.x), Math.abs(corner.y));
      }
    }
    assert.ok(largest > 0.8, `sân bị thu quá nhỏ ở aspect ${aspect}: ${largest}`);
    assert.ok(
      largest <= 0.931,
      `góc sân vượt margin 0.93 ở aspect ${aspect}: ${largest}`,
    );
  }

  console.log('PASS scene.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
