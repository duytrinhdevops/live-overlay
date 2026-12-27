import * as THREE from 'three';

const TWO_PI = Math.PI * 2;

// Bộ sinh ngẫu nhiên nội bộ để burst luôn tất định, không phụ thuộc random toàn cục.
function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function createSpriteTexture() {
  if (typeof document === 'undefined' || !document || typeof document.createElement !== 'function') {
    return null;
  }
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
    texture.needsUpdate = true;
    return texture;
  } catch {
    return null;
  }
}

export function createSparks(scene, { max = 700, gravity = -4, size = 0.38 } = {}) {
  const capacity = Math.max(1, Math.floor(max));
  const positions = new Float32Array(capacity * 3);
  const colors = new Float32Array(capacity * 3);

  // Pool vòng lưu trạng thái hạt trong mảng typed để không cấp phát khi chạy.
  const vx = new Float32Array(capacity);
  const vy = new Float32Array(capacity);
  const vz = new Float32Array(capacity);
  const life = new Float32Array(capacity);
  const maxLife = new Float32Array(capacity);
  const baseR = new Float32Array(capacity);
  const baseG = new Float32Array(capacity);
  const baseB = new Float32Array(capacity);
  const alive = new Uint8Array(capacity);

  for (let i = 0; i < capacity; i++) {
    positions[i * 3 + 1] = -1000;
  }

  const geometry = new THREE.BufferGeometry();
  const positionAttribute = new THREE.BufferAttribute(positions, 3);
  const colorAttribute = new THREE.BufferAttribute(colors, 3);
  positionAttribute.setUsage(THREE.DynamicDrawUsage);
  colorAttribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttribute);
  geometry.setAttribute('color', colorAttribute);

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
  points.name = 'sparks';
  points.frustumCulled = false;
  if (scene && typeof scene.add === 'function') scene.add(points);

  const rng = createRng(0x9e3779b9);
  let nextIndex = 0;
  let aliveCount = 0;
  let disposed = false;

  function emit(x, y, z, sx, sy, sz, particleLife, r, g, b) {
    if (disposed) return;
    const ttl = particleLife > 0 ? particleLife : 0;
    const index = nextIndex;
    nextIndex = (nextIndex + 1) % capacity;

    if (alive[index] === 0) aliveCount++;
    alive[index] = 1;

    vx[index] = sx;
    vy[index] = sy;
    vz[index] = sz;
    life[index] = ttl;
    maxLife[index] = ttl;
    baseR[index] = r;
    baseG[index] = g;
    baseB[index] = b;

    const offset = index * 3;
    positions[offset] = x;
    positions[offset + 1] = y;
    positions[offset + 2] = z;
    colors[offset] = r;
    colors[offset + 1] = g;
    colors[offset + 2] = b;

    positionAttribute.needsUpdate = true;
    colorAttribute.needsUpdate = true;
  }

  function burst(x, y, z, count, speed, particleLife, r, g, b) {
    if (disposed) return;
    for (let i = 0; i < count; i++) {
      const u = rng();
      const v = rng();
      const w = rng();
      const dz = 2 * u - 1;
      const radial = Math.sqrt(Math.max(0, 1 - dz * dz));
      const phi = TWO_PI * v;
      const magnitude = speed * (0.5 + 0.5 * w);
      const dx = radial * Math.cos(phi);
      const dy = radial * Math.sin(phi);
      emit(x, y, z, dx * magnitude, dy * magnitude, dz * magnitude, particleLife, r, g, b);
    }
  }

  function update(dt) {
    if (disposed || !(dt > 0) || aliveCount === 0) return;

    for (let i = 0; i < capacity; i++) {
      if (alive[i] === 0) continue;

      const remaining = life[i] - dt;
      life[i] = remaining;
      const offset = i * 3;

      if (remaining <= 0) {
        alive[i] = 0;
        aliveCount--;
        positions[offset + 1] = -1000;
        colors[offset] = 0;
        colors[offset + 1] = 0;
        colors[offset + 2] = 0;
        continue;
      }

      vy[i] += gravity * dt;
      positions[offset] += vx[i] * dt;
      positions[offset + 1] += vy[i] * dt;
      positions[offset + 2] += vz[i] * dt;

      const fade = remaining / maxLife[i];
      colors[offset] = baseR[i] * fade;
      colors[offset + 1] = baseG[i] * fade;
      colors[offset + 2] = baseB[i] * fade;
    }

    positionAttribute.needsUpdate = true;
    colorAttribute.needsUpdate = true;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (scene && typeof scene.remove === 'function') scene.remove(points);
    geometry.dispose();
    material.dispose();
    if (texture) texture.dispose();
  }

  function activeCount() {
    return aliveCount;
  }

  return { emit, burst, update, dispose, activeCount, points };
}
