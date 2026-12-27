import * as THREE from 'three';
import { LIMITS, TEAMS } from '../core/config.js';
import { makeSpriteTexture } from '../assets/textures.js';
import { drainFx } from '../sim/world.js';

const MAX_PARTICLES = LIMITS.maxFx;
const MAX_RINGS = 24;
const MAX_PUFFS = 40;
const PARTICLE_SIZE = 0.35;
const DEAD_Y = -100;
const GRAVITY = 4.5;
const TAU = Math.PI * 2;

const RING_Y = 0.08;
const RING_INNER = 0.92;
const RING_OUTER = 1;
const RING_SEGMENTS = 48;
const RING_START_SCALE = 0.22;
const RING_OPACITY = 0.85;
const RING_LIFE_METEOR = 0.72;
const RING_LIFE_HEAL = 0.78;
const RING_LIFE_RAGE = 0.62;
const RING_LIFE_SPAWN = 0.45;
const RING_LIFE_SLOW_BIG = 0.9;
const RING_LIFE_SLOW_SMALL = 0.6;
const METEOR_RADIUS = 2.2;
const HEAL_RADIUS = 2.6;
const RAGE_RADIUS = 2.4;
const SPAWN_RING_RADIUS = 0.9;
const SLOW_RADIUS = 5;
const SLOW_SMALL_RADIUS_FACTOR = 0.6;
const SLOW_PARTICLE_COUNT = 16;
const METEOR_RING_COLOR = 0xff6a1e;
const HEAL_RING_COLOR = 0x3cff7c;
const RAGE_RING_COLOR = 0xff861a;
const SLOW_RING_COLOR = 0x9fe8ff;
const SLOW_SMALL_RING_COLOR = 0xffffff;
const PUFF_COLOR = 0xe9edf1;
const PUFF_COUNT = 3;
const PUFF_SPREAD = 0.15;
const PUFF_Y = 0.35;
const PUFF_LIFE_MIN = 0.55;
const PUFF_LIFE_MAX = 0.75;
const PUFF_START_SCALE = 0.22;
const PUFF_SCALE_GROWTH = 0.55;
const PUFF_RISE = 0.9;
const PUFF_OPACITY = 0.55;

const HIT_PALETTE = [
  { r: 1, g: 0.98, b: 0.72 },
  { r: 1, g: 0.9, b: 0.42 },
];
const FIRE_PALETTE = [
  { r: 1, g: 0.18, b: 0.04 },
  { r: 1, g: 0.34, b: 0.06 },
  { r: 1, g: 0.55, b: 0.1 },
  { r: 1, g: 0.78, b: 0.22 },
];
const EMBER_PALETTE = [
  { r: 1, g: 0.12, b: 0.03 },
  { r: 1, g: 0.24, b: 0.05 },
  { r: 1, g: 0.38, b: 0.07 },
];
const HEAL_PALETTE = [
  { r: 0.25, g: 1, b: 0.45 },
  { r: 0.5, g: 1, b: 0.62 },
];
const RAGE_PALETTE = [
  { r: 1, g: 0.32, b: 0.04 },
  { r: 1, g: 0.55, b: 0.08 },
  { r: 1, g: 0.75, b: 0.16 },
];
const SNOW_PALETTE = [
  { r: 1, g: 1, b: 1 },
  { r: 0.7, g: 0.93, b: 1 },
];

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function pickColor(palette) {
  return palette[(Math.random() * palette.length) | 0];
}

export function createFx(scene) {
  // Hồ cố định để không cấp phát/thu gom rác khi có nhiều sự kiện mỗi khung hình.
  const positions = new Float32Array(MAX_PARTICLES * 3);
  for (let i = 1; i < positions.length; i += 3) positions[i] = DEAD_Y;
  const velocities = new Float32Array(MAX_PARTICLES * 3);
  const baseColors = new Float32Array(MAX_PARTICLES * 3);
  const ages = new Float32Array(MAX_PARTICLES);
  const maxAges = new Float32Array(MAX_PARTICLES);

  const geometry = new THREE.BufferGeometry();
  const positionAttr = new THREE.BufferAttribute(positions, 3);
  positionAttr.setUsage(THREE.DynamicDrawUsage);
  const colorAttr = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3);
  colorAttr.setUsage(THREE.DynamicDrawUsage);
  const colors = colorAttr.array;
  geometry.setAttribute('position', positionAttr);
  geometry.setAttribute('color', colorAttr);

  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      map: makeSpriteTexture(),
      size: PARTICLE_SIZE,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  );
  points.name = 'fx-points';
  // Vị trí cập nhật mỗi khung hình nên tắt culling để không tính lại bounding sphere.
  points.frustumCulled = false;
  scene.add(points);

  const ringGeometry = new THREE.RingGeometry(RING_INNER, RING_OUTER, RING_SEGMENTS);
  const rings = new Array(MAX_RINGS);
  const ringLives = new Float32Array(MAX_RINGS);
  const ringMaxLives = new Float32Array(MAX_RINGS);
  const ringRadii = new Float32Array(MAX_RINGS);
  for (let i = 0; i < MAX_RINGS; i += 1) {
    // Mỗi vòng một material riêng để tự chỉnh màu, độ mờ độc lập.
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: METEOR_RING_COLOR,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.name = `fx-ring-${i}`;
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = RING_Y;
    ring.scale.setScalar(0.001);
    ring.visible = false;
    scene.add(ring);
    rings[i] = ring;
  }

  const puffGeometry = new THREE.SphereGeometry(1, 6, 4);
  const puffs = new Array(MAX_PUFFS);
  const puffAges = new Float32Array(MAX_PUFFS);
  const puffLives = new Float32Array(MAX_PUFFS);
  for (let i = 0; i < MAX_PUFFS; i += 1) {
    // Mỗi cục khói một material riêng để chỉnh độ mờ độc lập.
    const puffMaterial = new THREE.MeshBasicMaterial({
      color: PUFF_COLOR,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(puffGeometry, puffMaterial);
    puff.name = `fx-puff-${i}`;
    puff.visible = false;
    scene.add(puff);
    puffs[i] = puff;
  }

  const teamColors = TEAMS.map((team) => new THREE.Color(team.color));
  const meteorRingColor = new THREE.Color(METEOR_RING_COLOR);
  const healRingColor = new THREE.Color(HEAL_RING_COLOR);
  const rageRingColor = new THREE.Color(RAGE_RING_COLOR);
  const slowRingColor = new THREE.Color(SLOW_RING_COLOR);
  const slowSmallRingColor = new THREE.Color(SLOW_SMALL_RING_COLOR);
  const fallbackBackground = new THREE.Color(0x8fd3ff);
  const background = scene.background && scene.background.isColor
    ? scene.background
    : fallbackBackground;
  const bgR = background.r;
  const bgG = background.g;
  const bgB = background.b;

  function addParticle(x, y, z, vx, vy, vz, life, color) {
    let slot = -1;
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      if (maxAges[i] <= 0) {
        slot = i;
        break;
      }
    }
    // Hồ đầy thì bỏ qua hạt, không ném lỗi và không cấp phát thêm.
    if (slot < 0) return;

    const p = slot * 3;
    positions[p] = x;
    positions[p + 1] = y;
    positions[p + 2] = z;
    velocities[p] = vx;
    velocities[p + 1] = vy;
    velocities[p + 2] = vz;
    baseColors[p] = color.r;
    baseColors[p + 1] = color.g;
    baseColors[p + 2] = color.b;
    colors[p] = color.r;
    colors[p + 1] = color.g;
    colors[p + 2] = color.b;
    ages[slot] = 0;
    maxAges[slot] = life;
  }

  function addRing(color, radius, life, x, z) {
    let slot = -1;
    for (let i = 0; i < MAX_RINGS; i += 1) {
      if (ringMaxLives[i] <= 0) {
        slot = i;
        break;
      }
    }
    // Hồ vòng đầy thì bỏ qua vòng nổ.
    if (slot < 0) return;

    const ring = rings[slot];
    ring.position.x = x;
    ring.position.z = z;
    ring.scale.setScalar(radius * RING_START_SCALE);
    ring.material.color.copy(color);
    ring.material.opacity = RING_OPACITY;
    ring.visible = true;
    ringLives[slot] = life;
    ringMaxLives[slot] = life;
    ringRadii[slot] = radius;
  }

  function emitSpawn(x, z, color) {
    addRing(color, SPAWN_RING_RADIUS, RING_LIFE_SPAWN, x, z);
    for (let i = 0; i < 6; i += 1) {
      const angle = randRange(0, TAU);
      const radius = randRange(0.05, 0.22);
      addParticle(
        x + Math.cos(angle) * radius,
        randRange(0.2, 0.35),
        z + Math.sin(angle) * radius,
        randRange(-0.9, 0.9),
        randRange(2.1, 3.4),
        randRange(-0.9, 0.9),
        randRange(0.55, 0.85),
        color,
      );
    }
  }

  function emitHit(x, z) {
    for (let i = 0; i < 3; i += 1) {
      const angle = randRange(0, TAU);
      const speed = randRange(1.1, 2.2);
      addParticle(
        x + Math.cos(angle) * 0.12,
        randRange(0.45, 0.7),
        z + Math.sin(angle) * 0.12,
        Math.cos(angle) * speed + randRange(-0.5, 0.5),
        randRange(0.9, 2.3),
        Math.sin(angle) * speed + randRange(-0.5, 0.5),
        randRange(0.28, 0.45),
        HIT_PALETTE[i % HIT_PALETTE.length],
      );
    }
  }

  function addPuffs(x, z) {
    let remaining = PUFF_COUNT;
    for (let i = 0; i < MAX_PUFFS && remaining > 0; i += 1) {
      if (puffLives[i] > 0) continue;
      const puff = puffs[i];
      puff.position.set(
        x + randRange(-PUFF_SPREAD, PUFF_SPREAD),
        PUFF_Y,
        z + randRange(-PUFF_SPREAD, PUFF_SPREAD),
      );
      puff.scale.setScalar(PUFF_START_SCALE);
      puff.material.opacity = PUFF_OPACITY;
      puff.visible = true;
      puffAges[i] = 0;
      puffLives[i] = randRange(PUFF_LIFE_MIN, PUFF_LIFE_MAX);
      remaining -= 1;
    }
  }

  function emitDeath(x, z, color) {
    for (let i = 0; i < 8; i += 1) {
      const angle = randRange(0, TAU);
      const radius = randRange(0.05, 0.36);
      addParticle(
        x + Math.cos(angle) * radius,
        randRange(0.45, 0.85),
        z + Math.sin(angle) * radius,
        randRange(-0.9, 0.9),
        randRange(-0.6, 0.45),
        randRange(-0.9, 0.9),
        randRange(0.55, 0.9),
        color,
      );
    }
    addPuffs(x, z);
  }

  function emitBaseHit(x, z, team) {
    const dir = TEAMS[team].dir;
    for (let i = 0; i < 10; i += 1) {
      const angle = randRange(0, TAU);
      addParticle(
        x + randRange(-0.85, 0.85),
        randRange(0.4, 1.05),
        z + randRange(-0.5, 0.5),
        Math.cos(angle) * randRange(1.2, 3.2),
        randRange(1.3, 3.5),
        dir * randRange(0.4, 1.8) + Math.sin(angle) * randRange(0.5, 1.8),
        randRange(0.45, 0.75),
        pickColor(EMBER_PALETTE),
      );
    }
  }

  function emitMeteor(x, z, radius) {
    addRing(meteorRingColor, radius, RING_LIFE_METEOR, x, z);
    for (let i = 0; i < 20; i += 1) {
      const angle = randRange(0, TAU);
      const distance = Math.sqrt(Math.random()) * radius * 0.85;
      const speed = randRange(1.5, 4.2);
      addParticle(
        x + Math.cos(angle) * distance,
        randRange(0.15, 0.75),
        z + Math.sin(angle) * distance,
        Math.cos(angle) * speed,
        randRange(1.0, 3.8),
        Math.sin(angle) * speed,
        randRange(0.55, 0.95),
        pickColor(FIRE_PALETTE),
      );
    }
  }

  function emitHeal(x, z) {
    addRing(healRingColor, HEAL_RADIUS, RING_LIFE_HEAL, x, z);
    for (let i = 0; i < 12; i += 1) {
      const angle = randRange(0, TAU);
      const distance = Math.sqrt(Math.random()) * HEAL_RADIUS * 0.85;
      const speed = randRange(0.4, 1.4);
      addParticle(
        x + Math.cos(angle) * distance,
        randRange(0.2, 0.5),
        z + Math.sin(angle) * distance,
        Math.cos(angle) * speed,
        randRange(1.6, 3.0),
        Math.sin(angle) * speed,
        randRange(0.55, 0.85),
        pickColor(HEAL_PALETTE),
      );
    }
  }

  function emitRage(x, z) {
    addRing(rageRingColor, RAGE_RADIUS, RING_LIFE_RAGE, x, z);
    for (let i = 0; i < 12; i += 1) {
      const angle = randRange(0, TAU);
      const distance = Math.sqrt(Math.random()) * RAGE_RADIUS * 0.85;
      const speed = randRange(1.4, 3.4);
      addParticle(
        x + Math.cos(angle) * distance,
        randRange(0.2, 0.65),
        z + Math.sin(angle) * distance,
        Math.cos(angle) * speed,
        randRange(0.9, 2.6),
        Math.sin(angle) * speed,
        randRange(0.5, 0.8),
        pickColor(RAGE_PALETTE),
      );
    }
  }

  function emitSlow(x, z, radius) {
    addRing(slowRingColor, radius, RING_LIFE_SLOW_BIG, x, z);
    addRing(
      slowSmallRingColor,
      radius * SLOW_SMALL_RADIUS_FACTOR,
      RING_LIFE_SLOW_SMALL,
      x,
      z,
    );
    for (let i = 0; i < SLOW_PARTICLE_COUNT; i += 1) {
      const angle = randRange(0, TAU);
      const distance = Math.sqrt(Math.random()) * radius;
      addParticle(
        x + Math.cos(angle) * distance,
        randRange(2.5, 3.5),
        z + Math.sin(angle) * distance,
        randRange(-0.3, 0.3),
        randRange(-1.2, -0.6),
        randRange(-0.3, 0.3),
        randRange(1.2, 1.8),
        pickColor(SNOW_PALETTE),
      );
    }
  }

  function consume(world) {
    const list = drainFx(world);
    for (let i = 0; i < list.length; i += 1) {
      const fx = list[i];
      if (!fx) continue;
      const x = Number.isFinite(fx.x) ? fx.x : 0;
      const z = Number.isFinite(fx.z) ? fx.z : 0;
      const team = fx.team === 1 ? 1 : 0;

      switch (fx.type) {
        case 'spawn':
          emitSpawn(x, z, teamColors[team]);
          break;
        case 'hit':
          emitHit(x, z);
          break;
        case 'death':
          emitDeath(x, z, teamColors[team]);
          break;
        case 'basehit':
          emitBaseHit(x, z, team);
          break;
        case 'meteor': {
          const radius = Number.isFinite(fx.radius) && fx.radius > 0
            ? fx.radius
            : METEOR_RADIUS;
          emitMeteor(x, z, radius);
          break;
        }
        case 'heal':
          emitHeal(x, z);
          break;
        case 'rage':
          emitRage(x, z);
          break;
        case 'slow': {
          const radius = Number.isFinite(fx.radius) && fx.radius > 0
            ? fx.radius
            : SLOW_RADIUS;
          emitSlow(x, z, radius);
          break;
        }
        default:
          break;
      }
    }
    positionAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;
    return list;
  }

  function update(dt) {
    const delta = Number.isFinite(dt) && dt > 0 ? dt : 0;

    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      if (maxAges[i] <= 0) continue;
      const age = ages[i] + delta;
      const p = i * 3;

      if (age >= maxAges[i]) {
        // Hạt chết được đẩy xa khỏi sân thay vì co mảng.
        positions[p + 1] = DEAD_Y;
        colors[p] = 0;
        colors[p + 1] = 0;
        colors[p + 2] = 0;
        ages[i] = 0;
        maxAges[i] = 0;
        continue;
      }

      ages[i] = age;
      positions[p] += velocities[p] * delta;
      positions[p + 1] += velocities[p + 1] * delta;
      positions[p + 2] += velocities[p + 2] * delta;
      velocities[p + 1] -= GRAVITY * delta;

      const fade = age / maxAges[i];
      colors[p] = baseColors[p] + (bgR - baseColors[p]) * fade;
      colors[p + 1] = baseColors[p + 1] + (bgG - baseColors[p + 1]) * fade;
      colors[p + 2] = baseColors[p + 2] + (bgB - baseColors[p + 2]) * fade;
    }

    for (let i = 0; i < MAX_RINGS; i += 1) {
      if (ringMaxLives[i] <= 0) continue;
      const life = ringLives[i] - delta;
      if (life <= 0) {
        ringLives[i] = 0;
        ringMaxLives[i] = 0;
        rings[i].visible = false;
        rings[i].material.opacity = 0;
        continue;
      }

      ringLives[i] = life;
      const remaining = life / ringMaxLives[i];
      const growth = 1 - remaining * remaining;
      const ring = rings[i];
      ring.scale.setScalar(
        ringRadii[i] * (RING_START_SCALE + (1 - RING_START_SCALE) * growth),
      );
      ring.material.opacity = RING_OPACITY * remaining;
    }

    for (let i = 0; i < MAX_PUFFS; i += 1) {
      const life = puffLives[i];
      if (life <= 0) continue;
      const age = puffAges[i] + delta;
      const puff = puffs[i];
      if (age >= life) {
        puffAges[i] = 0;
        puffLives[i] = 0;
        puff.visible = false;
        puff.material.opacity = 0;
        continue;
      }

      puffAges[i] = age;
      const k = age / life;
      puff.scale.setScalar(PUFF_START_SCALE + PUFF_SCALE_GROWTH * k);
      puff.position.y += delta * PUFF_RISE;
      const fade = 1 - k;
      puff.material.opacity = PUFF_OPACITY * fade * fade;
    }

    positionAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;
  }

  function countActiveParticles() {
    let total = 0;
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      if (maxAges[i] > 0) total += 1;
    }
    return total;
  }

  function countActivePuffs() {
    let total = 0;
    for (let i = 0; i < MAX_PUFFS; i += 1) {
      if (puffLives[i] > 0) total += 1;
    }
    return total;
  }

  return { consume, update, countActiveParticles, countActivePuffs };
}
