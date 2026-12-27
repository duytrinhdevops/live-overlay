import * as THREE from 'three';
import { TD } from '../config.js';

const RING_KINDS = ['hit', 'freeze', 'nuke', 'upgrade'];
const RING_INDEX = { hit: 0, freeze: 1, nuke: 2, upgrade: 3 };
const RING_POOL_PER_TYPE = 8;
const RING_COLORS = [0xffb347, 0x9fe8ff, 0xff6a1e, 0xffc83d];
const RING_INNER = 0.78;
const RING_OUTER = 1;
const RING_SEGMENTS = 40;
const RING_Y = 0.14;
const SPLASH_LIFE = 0.4;
const FREEZE_LIFE = 0.9;
const NUKE_RING_LIFE = 0.72;
const UPGRADE_LIFE = 0.6;
const SPLASH_PER_FRAME = 6;
const SHAKE_LIFE = 0.4;
const SHAKE_AMOUNT = 0.35;
const FLASH_LIFE = 0.6;
const TWO_PI = Math.PI * 2;
const MAX_UINT32 = 4294967296;
const EPSILON = 1e-6;

function makeRgb(hex) {
  const color = new THREE.Color(hex);
  return [color.r, color.g, color.b];
}

// Tính sẵn màu một lần để spawn/update chỉ đọc số, không cấp phát Color mới.
const COLORS = {
  whiteGold: makeRgb('#fff4c2'),
  fireOrange: makeRgb('#ffb347'),
  fireRed: makeRgb('#e63b3b'),
  smokeGray: makeRgb('#a0a0a0'),
  snowWhite: makeRgb('#f4fdff'),
  snowBlue: makeRgb('#c3f3ff'),
  emberYellow: makeRgb('#ffd23f'),
  gold: makeRgb('#ffc83d'),
  goldLight: makeRgb('#fff0a0'),
  grunt: makeRgb('#7bd34a'),
  runner: makeRgb('#f2b630'),
  tank: makeRgb('#9b5cff'),
  bossRed: makeRgb('#e63b3b'),
  bossPurple: makeRgb('#7a3fc4'),
  coin: makeRgb('#ffd23f'),
  leakRed: makeRgb('#e63b3b'),
};
const CONFETTI_COLORS = [
  makeRgb('#fe2c55'),
  makeRgb('#ffc83d'),
  makeRgb('#4fd4ff'),
  makeRgb('#7bd34a'),
  makeRgb('#9b5cff'),
  makeRgb('#ffffff'),
];

export function createFx(scene, particles, map) {
  const cols = map && Number.isFinite(map.cols) && map.cols > 0 ? map.cols : TD.cols;
  const rows = map && Number.isFinite(map.rows) && map.rows > 0 ? map.rows : TD.rows;
  const cell = map && Number.isFinite(map.cell) && map.cell > 0 ? map.cell : TD.cell;
  const halfWidth = cols * cell * 0.5;
  const halfDepth = rows * cell * 0.5;
  // Bán kính đủ phủ tới góc xa nhất để vòng băng/bom phủ kín sân.
  const fieldRadius = Math.hypot(halfWidth, halfDepth) * 1.02;

  // Pool vòng dựng sẵn: mỗi loại 8 mesh, hết pool thì bỏ qua yêu cầu mới.
  const ringGeometry = new THREE.RingGeometry(RING_INNER, RING_OUTER, RING_SEGMENTS);
  ringGeometry.computeBoundingBox();
  const rings = [];
  for (let kind = 0; kind < RING_KINDS.length; kind += 1) {
    for (let index = 0; index < RING_POOL_PER_TYPE; index += 1) {
      const material = new THREE.MeshBasicMaterial({
        color: RING_COLORS[kind],
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(ringGeometry, material);
      mesh.name = `fx-ring-${RING_KINDS[kind]}-${index}`;
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = RING_Y;
      mesh.scale.setScalar(0.001);
      mesh.visible = false;
      mesh.renderOrder = 5;
      scene.add(mesh);
      rings.push({
        mesh,
        material,
        active: false,
        age: 0,
        life: 0,
        startScale: 0,
        endScale: 0,
        startY: 0,
        endY: 0,
        opacity: 0,
      });
    }
  }

  let seed = 0x51f15e;
  let splashThisFrame = 0;
  let shakeRemaining = 0;
  let flashRemaining = 0;
  let disposed = false;

  function nextUnit() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / MAX_UINT32;
  }

  function range(min, max) {
    return min + (max - min) * nextUnit();
  }

  function emitParticle(x, y, z, vx, vy, vz, life, color) {
    if (!particles || typeof particles.emit !== 'function') return;
    particles.emit(x, y, z, vx, vy, vz, life, color[0], color[1], color[2]);
  }

  function burstParticles(x, y, z, count, speed, life, color) {
    if (!particles || typeof particles.burst !== 'function') return;
    particles.burst(x, y, z, count, speed, life, color[0], color[1], color[2]);
  }

  function findFreeRing(kindIndex) {
    const start = kindIndex * RING_POOL_PER_TYPE;
    const end = start + RING_POOL_PER_TYPE;
    for (let index = start; index < end; index += 1) {
      const ring = rings[index];
      if (!ring.active) return ring;
    }
    return null;
  }

  function startRing(kindIndex, x, z, y, life, startScale, endScale, opacity, rise) {
    const ring = findFreeRing(kindIndex);
    if (!ring) return false;
    ring.active = true;
    ring.age = 0;
    ring.life = life;
    ring.startScale = startScale;
    ring.endScale = endScale;
    ring.startY = y;
    ring.endY = y + rise;
    ring.opacity = opacity;
    ring.mesh.position.set(x, y, z);
    ring.mesh.scale.setScalar(startScale);
    ring.mesh.visible = true;
    ring.material.opacity = opacity;
    return true;
  }

  function spawnHit(x, z, splash) {
    if (!(splash > 0)) {
      burstParticles(x, 0.55, z, 6, 2.4, 0.34, COLORS.whiteGold);
      return;
    }
    // Chặn bão hit-splash trong một khung để không nổ kín cảnh.
    if (splashThisFrame >= SPLASH_PER_FRAME) return;
    splashThisFrame += 1;

    burstParticles(x, 0.58, z, 12, 4.8, 0.55, COLORS.fireOrange);
    burstParticles(x, 0.58, z, 12, 4.0, 0.5, COLORS.fireRed);
    for (let index = 0; index < 10; index += 1) {
      const angle = range(0, TWO_PI);
      const radius = range(0.05, 0.5);
      emitParticle(
        x + Math.cos(angle) * radius,
        range(0.4, 0.75),
        z + Math.sin(angle) * radius,
        range(-0.25, 0.25),
        range(0.65, 1.45),
        range(-0.25, 0.25),
        range(1.0, 1.6),
        COLORS.smokeGray,
      );
    }

    const endScale = Math.max(0.8, splash * 1.25);
    startRing(
      RING_INDEX.hit,
      x,
      z,
      RING_Y,
      SPLASH_LIFE,
      Math.max(0.25, endScale * 0.22),
      endScale,
      0.9,
      0,
    );
  }

  function spawnFreeze() {
    startRing(
      RING_INDEX.freeze,
      0,
      0,
      0.13,
      FREEZE_LIFE,
      Math.max(0.2, fieldRadius * 0.02),
      fieldRadius,
      0.92,
      0,
    );
    for (let index = 0; index < 60; index += 1) {
      const color = (index & 1) === 0 ? COLORS.snowWhite : COLORS.snowBlue;
      emitParticle(
        range(-halfWidth, halfWidth),
        range(1.2, 5.4),
        range(-halfDepth, halfDepth),
        range(-0.35, 0.35),
        range(-0.75, -0.15),
        range(-0.35, 0.35),
        range(1.25, 2.0),
        color,
      );
    }
  }

  function spawnNuke() {
    flashRemaining = FLASH_LIFE;
    startRing(
      RING_INDEX.nuke,
      0,
      0,
      0.17,
      NUKE_RING_LIFE,
      Math.max(0.4, fieldRadius * 0.05),
      fieldRadius,
      0.95,
      0,
    );
    burstParticles(0, 0.95, 0, 60, 8.4, 1.25, COLORS.fireOrange);
    burstParticles(0, 0.95, 0, 60, 7.6, 1.15, COLORS.fireRed);
    burstParticles(0, 0.75, 0, 40, 6.4, 1.45, COLORS.emberYellow);
  }

  function spawnUpgrade(event) {
    let slotX = 0;
    let slotZ = 0;
    const slotIndex = Number.isInteger(event.slot) ? event.slot : -1;
    if (map && map.slots && slotIndex >= 0 && slotIndex < map.slots.length) {
      const slot = map.slots[slotIndex];
      if (slot && Number.isFinite(slot.x) && Number.isFinite(slot.z)) {
        slotX = slot.x;
        slotZ = slot.z;
      }
    }

    startRing(RING_INDEX.upgrade, slotX, slotZ, 0.12, UPGRADE_LIFE, 0.4, 1.45, 0.95, 2.0);
    for (let index = 0; index < 16; index += 1) {
      const angle = range(0, TWO_PI);
      const radius = range(0.05, 0.52);
      const color = (index & 1) === 0 ? COLORS.gold : COLORS.goldLight;
      emitParticle(
        slotX + Math.cos(angle) * radius,
        range(0.25, 0.6),
        slotZ + Math.sin(angle) * radius,
        range(-0.35, 0.35),
        range(1.25, 2.8),
        range(-0.35, 0.35),
        range(0.5, 0.9),
        color,
      );
    }
  }

  function spawnKill(event, x, z) {
    if (event.enemyType === 'boss') {
      burstParticles(x, 0.8, z, 20, 3.8, 0.9, COLORS.bossRed);
      burstParticles(x, 0.8, z, 20, 3.4, 0.85, COLORS.bossPurple);
      burstParticles(x, 0.7, z, 16, 4.4, 0.9, COLORS.coin);
      return;
    }
    let color = COLORS.grunt;
    if (event.enemyType === 'runner') color = COLORS.runner;
    else if (event.enemyType === 'tank') color = COLORS.tank;
    burstParticles(x, 0.55, z, 10, 2.8, 0.55, color);
  }

  function spawn(event) {
    if (disposed || !event || typeof event.type !== 'string') return;
    const x = Number.isFinite(event.x) ? event.x : 0;
    const z = Number.isFinite(event.z) ? event.z : 0;

    if (event.type === 'hit') {
      const splash = Number.isFinite(event.splash) ? event.splash : 0;
      spawnHit(x, z, splash);
      return;
    }
    if (event.type === 'freeze') {
      spawnFreeze();
      return;
    }
    if (event.type === 'nuke') {
      spawnNuke();
      return;
    }
    if (event.type === 'upgrade') {
      spawnUpgrade(event);
      return;
    }
    if (event.type === 'kill') {
      spawnKill(event, x, z);
      return;
    }
    if (event.type === 'bossDown') {
      for (let index = 0; index < CONFETTI_COLORS.length; index += 1) {
        burstParticles(x, 1.0, z, 10, 6.4 + (index % 2) * 0.6, 1.35, CONFETTI_COLORS[index]);
      }
      return;
    }
    if (event.type === 'leak') {
      shakeRemaining = SHAKE_LIFE;
      burstParticles(x, 0.45, z, 12, 2.8, 0.56, COLORS.leakRed);
    }
  }

  function update(dt) {
    if (disposed) return;
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    if (step > 0) {
      for (let index = 0; index < rings.length; index += 1) {
        const ring = rings[index];
        if (!ring.active) continue;
        ring.age += step;
        const t = ring.life > 0 ? Math.min(1, ring.age / ring.life) : 1;
        const eased = 1 - (1 - t) * (1 - t);
        ring.mesh.scale.setScalar(ring.startScale + (ring.endScale - ring.startScale) * eased);
        ring.mesh.position.y = ring.startY + (ring.endY - ring.startY) * eased;
        ring.material.opacity = ring.opacity * (1 - t);
        if (ring.age + EPSILON >= ring.life) {
          ring.active = false;
          ring.mesh.visible = false;
          ring.material.opacity = 0;
        }
      }
      if (shakeRemaining > 0) {
        shakeRemaining -= step;
        if (shakeRemaining <= EPSILON) shakeRemaining = 0;
      }
      if (flashRemaining > 0) {
        flashRemaining -= step;
        if (flashRemaining <= EPSILON) flashRemaining = 0;
      }
    }
    // Mỗi lần update là sang khung mới nên mở lại hạn mức hit-splash.
    splashThisFrame = 0;
    if (particles && typeof particles.update === 'function') particles.update(dt);
  }

  function getShake() {
    if (disposed || shakeRemaining <= 0) return 0;
    return SHAKE_AMOUNT * (shakeRemaining / SHAKE_LIFE);
  }

  function getFlash() {
    if (disposed || flashRemaining <= 0) return 0;
    return flashRemaining / FLASH_LIFE;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (let index = 0; index < rings.length; index += 1) {
      const ring = rings[index];
      ring.active = false;
      ring.mesh.visible = false;
      ring.material.opacity = 0;
      if (scene && typeof scene.remove === 'function') scene.remove(ring.mesh);
      if (ring.material && typeof ring.material.dispose === 'function') ring.material.dispose();
    }
    if (ringGeometry && typeof ringGeometry.dispose === 'function') ringGeometry.dispose();
    splashThisFrame = 0;
    shakeRemaining = 0;
    flashRemaining = 0;
  }

  return { spawn, update, getShake, getFlash, dispose };
}
