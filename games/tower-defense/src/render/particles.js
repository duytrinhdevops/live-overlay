import * as THREE from 'three';

const TWO_PI = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const DEAD_Y = -1000;
const MAX_UINT32 = 4294967296;

function createSpriteTexture() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;

  try {
    const canvas = document.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return null;

    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    if (!context) return null;

    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.4, 'rgba(255, 255, 255, 0.45)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  } catch {
    return null;
  }
}

export function createParticles(scene, { max = 900, gravity = -5, size = 0.34 } = {}) {
  const total = Math.max(0, Math.floor(Number(max) || 0));
  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const velocities = new Float32Array(total * 3);
  const baseColors = new Float32Array(total * 3);
  const lives = new Float32Array(total);
  const maxLives = new Float32Array(total);

  for (let index = 0; index < total; index += 1) {
    positions[index * 3 + 1] = DEAD_Y;
  }

  const geometry = new THREE.BufferGeometry();
  const positionAttribute = new THREE.BufferAttribute(positions, 3);
  const colorAttribute = new THREE.BufferAttribute(colors, 3);
  positionAttribute.setUsage(THREE.DynamicDrawUsage);
  colorAttribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttribute);
  geometry.setAttribute('color', colorAttribute);
  geometry.computeBoundingBox();

  const texture = createSpriteTexture();
  const material = new THREE.PointsMaterial({
    size,
    map: texture,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'tower-defense-particles';
  points.frustumCulled = false;
  scene.add(points);

  let cursor = 0;
  let active = 0;
  let seed = 0x9e3779b9;

  function nextUnit() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / MAX_UINT32;
  }

  function emit(x, y, z, vx, vy, vz, life, r, g, b) {
    if (total === 0 || !(life > 0)) return;

    const index = cursor;
    cursor = (cursor + 1) % total;
    const offset = index * 3;

    if (lives[index] <= 0) active += 1;

    positions[offset] = x;
    positions[offset + 1] = y;
    positions[offset + 2] = z;
    velocities[offset] = vx;
    velocities[offset + 1] = vy;
    velocities[offset + 2] = vz;
    lives[index] = life;
    maxLives[index] = life;
    baseColors[offset] = r;
    baseColors[offset + 1] = g;
    baseColors[offset + 2] = b;
    colors[offset] = r;
    colors[offset + 1] = g;
    colors[offset + 2] = b;

    positionAttribute.needsUpdate = true;
    colorAttribute.needsUpdate = true;
  }

  function burst(x, y, z, count, speed, life, r, g, b) {
    if (total === 0 || !(count > 0)) return;

    const amount = Math.floor(count);
    const rotation = nextUnit() * TWO_PI;

    for (let index = 0; index < amount; index += 1) {
      const directionY = 1 - (2 * index + 1) / amount;
      const radius = Math.sqrt(Math.max(0, 1 - directionY * directionY));
      const theta = index * GOLDEN_ANGLE + rotation;
      const speedScale = speed * (0.5 + nextUnit() * 0.5);

      emit(
        x,
        y,
        z,
        Math.cos(theta) * radius * speedScale,
        directionY * speedScale,
        Math.sin(theta) * radius * speedScale,
        life,
        r,
        g,
        b,
      );
    }
  }

  function update(dt) {
    if (total === 0 || !(dt > 0)) return;

    let changed = false;

    for (let index = 0; index < total; index += 1) {
      const offset = index * 3;
      const life = lives[index];
      if (life <= 0) continue;

      const nextLife = life - dt;
      if (nextLife <= 0) {
        lives[index] = 0;
        positions[offset + 1] = DEAD_Y;
        colors[offset] = 0;
        colors[offset + 1] = 0;
        colors[offset + 2] = 0;
        active -= 1;
      } else {
        lives[index] = nextLife;
        velocities[offset + 1] += gravity * dt;
        positions[offset] += velocities[offset] * dt;
        positions[offset + 1] += velocities[offset + 1] * dt;
        positions[offset + 2] += velocities[offset + 2] * dt;

        const fade = nextLife / maxLives[index];
        colors[offset] = baseColors[offset] * fade;
        colors[offset + 1] = baseColors[offset + 1] * fade;
        colors[offset + 2] = baseColors[offset + 2] * fade;
      }

      changed = true;
    }

    if (changed) {
      positionAttribute.needsUpdate = true;
      colorAttribute.needsUpdate = true;
    }
  }

  function dispose() {
    scene.remove(points);
    geometry.dispose();
    material.dispose();
    if (texture) texture.dispose();
  }

  function activeCount() {
    return active;
  }

  return { emit, burst, update, dispose, activeCount, points };
}
