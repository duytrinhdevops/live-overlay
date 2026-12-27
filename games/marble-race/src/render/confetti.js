import * as THREE from 'three';
import { createRng } from '../../../_shared/rng.js';

const PARTICLE_COUNT = 150;
const LIFE_SECONDS = 2.2;
const GRAVITY = -12;
const HIDDEN_Y = -1000;
const CONFETTI_SEED = 0xc0ffee;
const COLOR_TABLE = [
  0xff4d6d,
  0xffb703,
  0x8ecae6,
  0x52b788,
  0xb388ff,
  0xffffff,
];

// Tính sẵn các kênh màu để burst không phải cấp phát Color mới.
const COLOR_COMPONENTS = new Float32Array(COLOR_TABLE.length * 3);
for (let index = 0; index < COLOR_TABLE.length; index += 1) {
  const color = new THREE.Color(COLOR_TABLE[index]);
  const offset = index * 3;
  COLOR_COMPONENTS[offset] = color.r;
  COLOR_COMPONENTS[offset + 1] = color.g;
  COLOR_COMPONENTS[offset + 2] = color.b;
}

export function createConfetti(scene) {
  const rng = createRng(CONFETTI_SEED);
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const colors = new Float32Array(PARTICLE_COUNT * 3);
  const velocities = new Float32Array(PARTICLE_COUNT * 3);
  const ages = new Float32Array(PARTICLE_COUNT);
  let aliveCount = 0;

  for (let index = 0; index < PARTICLE_COUNT; index += 1) {
    const offset = index * 3;
    const colorOffset = (index % COLOR_TABLE.length) * 3;
    positions[offset + 1] = HIDDEN_Y;
    colors[offset] = COLOR_COMPONENTS[colorOffset];
    colors[offset + 1] = COLOR_COMPONENTS[colorOffset + 1];
    colors[offset + 2] = COLOR_COMPONENTS[colorOffset + 2];
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    vertexColors: true,
    size: 0.35,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  if (scene && typeof scene.add === 'function') {
    scene.add(points);
  }

  function burst(x, y, z) {
    for (let index = 0; index < PARTICLE_COUNT; index += 1) {
      const offset = index * 3;
      const angle = rng.next() * Math.PI * 2;
      const horizontalSpeed = 1.5 + rng.next() * 4.5;
      const colorOffset = (index % COLOR_TABLE.length) * 3;
      positions[offset] = x;
      positions[offset + 1] = y;
      positions[offset + 2] = z;
      velocities[offset] = Math.cos(angle) * horizontalSpeed;
      velocities[offset + 1] = 2 + rng.next() * 3;
      velocities[offset + 2] = Math.sin(angle) * horizontalSpeed;
      ages[index] = 0;
      colors[offset] = COLOR_COMPONENTS[colorOffset];
      colors[offset + 1] = COLOR_COMPONENTS[colorOffset + 1];
      colors[offset + 2] = COLOR_COMPONENTS[colorOffset + 2];
    }
    aliveCount = PARTICLE_COUNT;
    points.visible = true;
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  }

  function update(dt) {
    if (aliveCount === 0 || !(dt > 0)) {
      return;
    }

    let nextAliveCount = 0;
    for (let index = 0; index < PARTICLE_COUNT; index += 1) {
      const offset = index * 3;
      const age = ages[index] + dt;
      ages[index] = age;
      if (age >= LIFE_SECONDS) {
        positions[offset + 1] = HIDDEN_Y;
        continue;
      }

      velocities[offset + 1] += GRAVITY * dt;
      positions[offset] += velocities[offset] * dt;
      positions[offset + 1] += velocities[offset + 1] * dt;
      positions[offset + 2] += velocities[offset + 2] * dt;
      nextAliveCount += 1;
    }

    aliveCount = nextAliveCount;
    if (aliveCount === 0) {
      points.visible = false;
    }
    geometry.attributes.position.needsUpdate = true;
  }

  function dispose() {
    if (scene && typeof scene.remove === 'function') {
      scene.remove(points);
    }
    geometry.dispose();
    material.dispose();
  }

  return { burst, update, dispose, points };
}
