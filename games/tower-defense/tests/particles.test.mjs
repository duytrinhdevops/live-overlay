import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createParticles } from '../src/render/particles.js';

function assertClose(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-5, `${actual} phải gần ${expected}`);
}

{
  const scene = new THREE.Scene();
  const particles = createParticles(scene, { max: 12, gravity: -5, size: 0.75 });
  const { points } = particles;
  const position = points.geometry.getAttribute('position');
  const color = points.geometry.getAttribute('color');

  assert.ok(points instanceof THREE.Points);
  assert.equal(points.parent, scene);
  assert.equal(scene.children.includes(points), true);
  assert.equal(points.frustumCulled, false);
  assert.ok(position.array instanceof Float32Array);
  assert.ok(color.array instanceof Float32Array);
  assert.equal(position.count, 12);
  assert.equal(color.count, 12);
  assert.equal(position.array.length, 36);
  assert.equal(color.array.length, 36);
  assert.equal(points.material.size, 0.75);
  assert.equal(points.material.sizeAttenuation, true);
  assert.equal(points.material.vertexColors, true);
  assert.equal(points.material.transparent, true);
  assert.equal(points.material.blending, THREE.AdditiveBlending);
  assert.equal(points.material.depthWrite, false);
  points.geometry.computeBoundingBox();
  assert.ok(points.geometry.boundingBox);
  particles.dispose();
}

{
  const scene = new THREE.Scene();
  const particles = createParticles(scene, { max: 8 });
  const position = particles.points.geometry.getAttribute('position');
  const color = particles.points.geometry.getAttribute('color');
  const positionVersion = position.version;

  assert.equal(particles.activeCount(), 0);
  particles.emit(1, 2, 3, 0, 0, 0, 0.5, 1, 0.5, 0.25);
  assert.equal(particles.activeCount(), 1);
  assert.ok(position.version > positionVersion);
  assertClose(position.array[0], 1);
  assertClose(position.array[1], 2);
  assertClose(position.array[2], 3);
  assertClose(color.array[0], 1);
  assertClose(color.array[1], 0.5);
  assertClose(color.array[2], 0.25);

  particles.update(0.25);
  assert.equal(particles.activeCount(), 1);
  assertClose(color.array[0], 0.5);
  assertClose(color.array[1], 0.25);
  assertClose(color.array[2], 0.125);

  const versionAfterLife = position.version;
  particles.update(0.25);
  assert.equal(particles.activeCount(), 0);
  assertClose(position.array[1], -1000);
  assertClose(color.array[0], 0);
  assert.ok(position.version > versionAfterLife);

  const idleVersion = position.version;
  particles.update(0.1);
  assert.equal(position.version, idleVersion);
  particles.dispose();
}

{
  const scene = new THREE.Scene();
  const particles = createParticles(scene, { max: 3 });

  for (let index = 0; index < 10; index += 1) {
    particles.emit(index, index + 1, 0, 0, 0, 0, 1, 1, 1, 1);
  }

  assert.equal(particles.activeCount(), 3);
  assert.equal(particles.points.geometry.getAttribute('position').count, 3);
  particles.update(2);
  assert.equal(particles.activeCount(), 0);
  particles.dispose();
}

{
  const scene = new THREE.Scene();
  const particles = createParticles(scene, { max: 4, gravity: -10 });
  const position = particles.points.geometry.getAttribute('position');

  particles.emit(0, 10, 0, 0, 0, 0, 1, 1, 1, 1);
  particles.update(0.5);
  assert.ok(position.array[1] < 10);
  particles.dispose();
}

{
  const firstScene = new THREE.Scene();
  const secondScene = new THREE.Scene();
  const first = createParticles(firstScene, { max: 64 });
  const second = createParticles(secondScene, { max: 64 });

  first.burst(1, 2, 3, 40, 5, 1, 1, 0.8, 0.2);
  second.burst(1, 2, 3, 40, 5, 1, 1, 0.8, 0.2);

  assert.equal(first.activeCount(), 40);
  assert.equal(second.activeCount(), 40);
  const firstPositions = first.points.geometry.getAttribute('position').array;
  const secondPositions = second.points.geometry.getAttribute('position').array;
  for (let index = 0; index < 40 * 3; index += 1) {
    assertClose(firstPositions[index], secondPositions[index]);
  }
  first.dispose();
  second.dispose();
}

{
  const scene = new THREE.Scene();
  const particles = createParticles(scene, { max: 4 });

  assert.equal(scene.children.includes(particles.points), true);
  particles.dispose();
  assert.equal(scene.children.includes(particles.points), false);
  assert.equal(particles.points.parent, null);
}

{
  const scene = new THREE.Scene();
  const particles = createParticles(scene, { max: 2 });

  assert.equal(particles.points.material.size, 0.34);
  assert.ok(particles.points.material.map == null);
  particles.dispose();
}

{
  const previousDocument = globalThis.document;
  const stops = [];
  const context = {
    fillStyle: null,
    createRadialGradient() {
      return {
        addColorStop(offset, color) {
          stops.push([offset, color]);
        },
      };
    },
    fillRect() {},
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext(type) {
      assert.equal(type, '2d');
      return context;
    },
  };
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      return canvas;
    },
  };

  try {
    const scene = new THREE.Scene();
    const particles = createParticles(scene, { max: 2 });
    const texture = particles.points.material.map;

    assert.ok(texture instanceof THREE.CanvasTexture);
    assert.equal(texture.colorSpace, THREE.SRGBColorSpace);
    assert.equal(canvas.width, 64);
    assert.equal(canvas.height, 64);
    assert.equal(stops.length, 3);

    let textureDisposed = false;
    texture.dispose = () => {
      textureDisposed = true;
    };
    particles.dispose();
    assert.equal(textureDisposed, true);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
}

console.log('particles.test.mjs: PASS');
