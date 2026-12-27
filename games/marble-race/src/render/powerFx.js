import * as THREE from 'three';

const POOL_SIZE = 6;
const MAX_PER_FRAME = 3;
const KIND_COUNT = 5;
const TWO_PI = Math.PI * 2;
const LIVES = [0.75, 2.5, 1.6, 1.05, 0.4];
const KIND_NAMES = ['boost', 'trap', 'slow', 'big', 'storm'];
const BOOST_PARTICLES = 18;
const SLOW_PARTICLES = 24;
const BIG_PARTICLES = 24;
const STORM_PARTICLES = 30;
const TRAP_RADIUS = 2.4;
const TRAP_OPACITY = 0.88;
const TRAP_FALLBACK_COLOR = 0x9b5cff;
const STORM_X_OFFSETS = [-2.2, 0, 2.2];
const SLOW_RING_SPECS = [
  { inner: 1.35, outer: 1.72, y: 0.12, color: 0xd8f5ff, spin: 7.2 },
  { inner: 1.0, outer: 1.35, y: 0.62, color: 0xaeeeff, spin: -8.4 },
  { inner: 0.65, outer: 1.0, y: 1.12, color: 0x7be4ff, spin: 9.6 },
  { inner: 0.3, outer: 0.65, y: 1.62, color: 0x54d8ff, spin: -10.8 },
];
const RAINBOW_COLORS = [
  '#ff4fd8', '#ff9f1c', '#ffe14d',
  '#58e07a', '#25f4ee', '#4da3ff',
];

function createGlowMaterial(color, opacity) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function createFlatRing(inner, outer, segments, color, opacity) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(inner, outer, segments),
    createGlowMaterial(color, opacity),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  return mesh;
}

// Vẽ vũng dầu ánh cầu vồng bằng canvas 2D; không có DOM thì trả null để dùng màu tím.
function createRainbowTexture() {
  if (typeof document === 'undefined' || !document || typeof document.createElement !== 'function') {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!context) return null;

    const center = 128;
    context.fillStyle = 'rgba(22, 9, 42, 0.82)';
    context.fillRect(0, 0, 256, 256);
    context.lineWidth = 10;
    context.lineCap = 'round';
    context.globalAlpha = 0.82;

    for (let band = 0; band < RAINBOW_COLORS.length; band += 1) {
      context.strokeStyle = RAINBOW_COLORS[band];
      context.beginPath();
      const phase = (band / RAINBOW_COLORS.length) * TWO_PI;
      for (let step = 0; step <= 64; step += 1) {
        const t = step / 64;
        const angle = phase + t * TWO_PI * 1.55;
        const radius = 12 + t * 108;
        const px = center + Math.cos(angle) * radius;
        const py = center + Math.sin(angle) * radius;
        if (step === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.stroke();
    }

    context.globalAlpha = 0.55;
    context.strokeStyle = '#ffffff';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(center, center, 55, 0.3, 2.5);
    context.stroke();
    context.beginPath();
    context.arc(center, center, 92, Math.PI + 0.2, Math.PI + 1.35);
    context.stroke();

    const texture = new THREE.CanvasTexture(canvas);
    if ('colorSpace' in texture) texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  } catch {
    return null;
  }
}

export function createPowerFx(scene, sparks) {
  const pools = [];
  const frameCounts = new Uint8Array(KIND_COUNT);
  const hasEmit = !!(sparks && typeof sparks.emit === 'function');
  const hasBurst = !!(sparks && typeof sparks.burst === 'function');
  let rainbowTexture = createRainbowTexture();
  let disposed = false;

  for (let typeIndex = 0; typeIndex < KIND_COUNT; typeIndex += 1) {
    const slots = [];
    for (let slotIndex = 0; slotIndex < POOL_SIZE; slotIndex += 1) {
      const kind = KIND_NAMES[typeIndex];
      const group = new THREE.Group();
      group.name = `powerFx-${kind}-${slotIndex}`;
      group.userData.kind = kind;
      group.userData.slot = slotIndex;
      group.visible = false;
      const meshes = [];

      if (typeIndex === 0) {
        const ring = createFlatRing(0.72, 0.98, 32, 0x25f4ee, 0.95);
        ring.name = 'powerFx-boost-ring';
        group.add(ring);
        meshes.push(ring);
      } else if (typeIndex === 1) {
        const disc = new THREE.Mesh(
          new THREE.CircleGeometry(TRAP_RADIUS, 48),
          new THREE.MeshBasicMaterial({
            map: rainbowTexture,
            color: rainbowTexture ? 0xffffff : TRAP_FALLBACK_COLOR,
            transparent: true,
            opacity: TRAP_OPACITY,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        disc.name = 'powerFx-trap-disc';
        disc.rotation.x = -Math.PI / 2;
        disc.visible = false;
        group.add(disc);
        meshes.push(disc);
      } else if (typeIndex === 2) {
        for (let ringIndex = 0; ringIndex < SLOW_RING_SPECS.length; ringIndex += 1) {
          const spec = SLOW_RING_SPECS[ringIndex];
          const ring = createFlatRing(spec.inner, spec.outer, 28, spec.color, 0.92);
          ring.position.y = spec.y;
          ring.name = `powerFx-slow-ring-${ringIndex}`;
          group.add(ring);
          meshes.push(ring);
        }
      } else if (typeIndex === 3) {
        const ring = createFlatRing(0.78, 1.05, 36, 0xffc83d, 0.95);
        ring.name = 'powerFx-big-ring';
        group.add(ring);
        meshes.push(ring);
      } else {
        for (let columnIndex = 0; columnIndex < STORM_X_OFFSETS.length; columnIndex += 1) {
          const column = new THREE.Mesh(
            new THREE.CylinderGeometry(0.16, 0.26, 14, 10, 1, true),
            createGlowMaterial(0xd9f4ff, 0.85),
          );
          column.position.x = STORM_X_OFFSETS[columnIndex];
          column.name = `powerFx-storm-column-${columnIndex}`;
          column.visible = false;
          group.add(column);
          meshes.push(column);
        }
      }

      if (scene && typeof scene.add === 'function') scene.add(group);
      slots.push({
        group,
        meshes,
        age: 0,
        active: false,
        life: LIVES[typeIndex],
      });
    }
    pools.push(slots);
  }

  function setVisible(slot, visible) {
    slot.group.visible = visible;
    const meshes = slot.meshes;
    for (let index = 0; index < meshes.length; index += 1) {
      meshes[index].visible = visible;
    }
  }

  function deactivate(slot) {
    slot.active = false;
    slot.age = 0;
    setVisible(slot, false);
  }

  function emitBoost(x, y, z) {
    if (!sparks) return;
    if (hasEmit) {
      for (let index = 0; index < BOOST_PARTICLES; index += 1) {
        const angle = (index / BOOST_PARTICLES) * TWO_PI;
        const side = Math.cos(angle) * (0.55 + (index % 4) * 0.16);
        const lift = 0.35 + (index % 5) * 0.22;
        // Đường đua tiến về -z nên +z là phía sau.
        const backward = 4.2 + (index % 6) * 0.82;
        const life = 0.55 + (index % 3) * 0.05;
        sparks.emit(x, y, z, side, lift, backward, life, 1.0, 0.8, 0.26);
      }
      return;
    }
    if (hasBurst) {
      sparks.burst(x, y, z, BOOST_PARTICLES, 6.5, 0.7, 1.0, 0.8, 0.26);
    }
  }

  function emitSlow(x, y, z) {
    if (!sparks) return;
    if (hasEmit) {
      for (let index = 0; index < SLOW_PARTICLES; index += 1) {
        const angle = (index / SLOW_PARTICLES) * TWO_PI;
        const radius = 1.7 + (index % 4) * 0.35;
        const sideX = Math.cos(angle) * radius;
        const sideZ = Math.sin(angle) * radius;
        const lift = 1.5 + (index % 5) * 0.42;
        const life = 0.85 + (index % 3) * 0.08;
        if (index % 2 === 0) {
          sparks.emit(x, y, z, sideX, lift, sideZ, life, 0.96, 0.98, 1.0);
        } else {
          sparks.emit(x, y, z, sideX, lift, sideZ, life, 0.52, 0.84, 1.0);
        }
      }
      return;
    }
    if (hasBurst) {
      sparks.burst(x, y, z, SLOW_PARTICLES, 4.5, 0.95, 0.82, 0.94, 1.0);
    }
  }

  function emitBig(x, y, z) {
    if (!sparks) return;
    if (hasEmit) {
      for (let index = 0; index < BIG_PARTICLES; index += 1) {
        const angle = (index / BIG_PARTICLES) * TWO_PI;
        const speed = 4.6 + (index % 6) * 0.65;
        const sideX = Math.cos(angle) * speed;
        const sideZ = Math.sin(angle) * speed;
        const lift = 1.2 + (index % 5) * 0.55;
        const life = 0.65 + (index % 4) * 0.07;
        if (index % 2 === 0) {
          sparks.emit(x, y, z, sideX, lift, sideZ, life, 1.0, 0.78, 0.24);
        } else {
          sparks.emit(x, y, z, sideX, lift, sideZ, life, 1.0, 0.98, 0.86);
        }
      }
      return;
    }
    if (hasBurst) {
      sparks.burst(x, y, z, BIG_PARTICLES, 7.2, 0.8, 1.0, 0.9, 0.62);
    }
  }

  function emitStorm(x, y, z) {
    if (!sparks) return;
    if (hasBurst) {
      sparks.burst(x, y, z, STORM_PARTICLES, 9.0, 0.65, 0.62, 0.86, 1.0);
      return;
    }
    if (hasEmit) {
      for (let index = 0; index < STORM_PARTICLES; index += 1) {
        const angle = (index / STORM_PARTICLES) * TWO_PI;
        const speed = 3.5 + (index % 6) * 0.8;
        const sideX = Math.cos(angle) * speed;
        const sideZ = Math.sin(angle) * speed;
        const lift = 1.0 + (index % 6) * 0.9;
        const life = 0.5 + (index % 4) * 0.08;
        sparks.emit(x, y, z, sideX, lift, sideZ, life, 0.62, 0.86, 1.0);
      }
    }
  }

  function activate(slot, typeIndex, x, y, z) {
    slot.active = true;
    slot.age = 0;
    slot.life = LIVES[typeIndex];

    const group = slot.group;
    group.position.set(x, y, z);
    group.rotation.set(0, 0, 0);
    group.scale.set(1, 1, 1);

    const meshes = slot.meshes;
    for (let index = 0; index < meshes.length; index += 1) {
      const mesh = meshes[index];
      mesh.visible = true;
      mesh.scale.set(1, 1, 1);
      mesh.rotation.z = 0;
    }

    if (typeIndex === 0) {
      const ring = meshes[0];
      ring.scale.setScalar(0.65);
      ring.material.opacity = 0.95;
      setVisible(slot, true);
      emitBoost(x, y, z);
    } else if (typeIndex === 1) {
      meshes[0].material.opacity = TRAP_OPACITY;
      setVisible(slot, true);
    } else if (typeIndex === 2) {
      for (let index = 0; index < meshes.length; index += 1) {
        meshes[index].material.opacity = 0.92;
      }
      setVisible(slot, true);
      emitSlow(x, y, z);
    } else if (typeIndex === 3) {
      const ring = meshes[0];
      ring.scale.setScalar(0.7);
      ring.material.opacity = 0.95;
      setVisible(slot, true);
      emitBig(x, y, z);
    } else {
      for (let index = 0; index < meshes.length; index += 1) {
        const column = meshes[index];
        column.material.opacity = 0.85;
        column.scale.set(1, 1, 1);
      }
      setVisible(slot, true);
      emitStorm(x, y, z);
    }
  }

  function trigger(kind, x, y, z) {
    if (disposed) return;
    let typeIndex = -1;
    if (kind === 'boost') typeIndex = 0;
    else if (kind === 'trap') typeIndex = 1;
    else if (kind === 'slow') typeIndex = 2;
    else if (kind === 'big') typeIndex = 3;
    else if (kind === 'storm') typeIndex = 4;
    if (typeIndex < 0) return;
    if (frameCounts[typeIndex] >= MAX_PER_FRAME) return;

    const slots = pools[typeIndex];
    let slot = null;
    for (let index = 0; index < POOL_SIZE; index += 1) {
      if (!slots[index].active) {
        slot = slots[index];
        break;
      }
    }
    if (!slot) return;

    frameCounts[typeIndex] += 1;
    const px = Number.isFinite(x) ? x : 0;
    const py = Number.isFinite(y) ? y : 0;
    const pz = Number.isFinite(z) ? z : 0;
    activate(slot, typeIndex, px, py, pz);
  }

  function update(dt) {
    if (disposed) return;
    frameCounts.fill(0);
    if (!Number.isFinite(dt) || !(dt > 0)) return;

    for (let typeIndex = 0; typeIndex < KIND_COUNT; typeIndex += 1) {
      const slots = pools[typeIndex];
      const life = LIVES[typeIndex];
      for (let slotIndex = 0; slotIndex < POOL_SIZE; slotIndex += 1) {
        const slot = slots[slotIndex];
        if (!slot.active) continue;

        const age = slot.age + dt;
        slot.age = age;
        if (age >= life) {
          deactivate(slot);
          continue;
        }

        const t = age / life;
        const inv = 1 - t;
        const meshes = slot.meshes;

        if (typeIndex === 0) {
          const ring = meshes[0];
          const scale = 0.65 + 4.0 * (1 - inv * inv);
          ring.scale.setScalar(scale);
          ring.rotation.z = age * 4.5;
          ring.material.opacity = 0.95 * inv;
        } else if (typeIndex === 1) {
          const disc = meshes[0];
          disc.rotation.z = age * 0.55;
          disc.material.opacity = TRAP_OPACITY * inv;
        } else if (typeIndex === 2) {
          const radial = 0.86 + 0.22 * t;
          slot.group.scale.set(radial, 1, radial);
          slot.group.rotation.y = age * 2.2;
          for (let meshIndex = 0; meshIndex < meshes.length; meshIndex += 1) {
            const ring = meshes[meshIndex];
            ring.rotation.z = age * SLOW_RING_SPECS[meshIndex].spin;
            ring.material.opacity = 0.92 * inv;
          }
        } else if (typeIndex === 3) {
          const ring = meshes[0];
          const ease = 1 - inv * inv * inv;
          const scale = 0.7 + 4.3 * ease;
          ring.scale.setScalar(scale);
          ring.rotation.z = -age * 2.8;
          ring.material.opacity = 0.95 * inv;
        } else {
          const fade = Math.min(1, inv * 1.6);
          const height = 0.78 + 0.32 * (1 - inv * inv);
          for (let meshIndex = 0; meshIndex < meshes.length; meshIndex += 1) {
            const column = meshes[meshIndex];
            const flicker = 0.35 + 0.65 * Math.abs(Math.sin(age * 48 + meshIndex * 1.7));
            column.material.opacity = Math.min(1, fade * flicker);
            column.scale.set(1, height, 1);
          }
        }
      }
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    frameCounts.fill(0);

    for (let typeIndex = 0; typeIndex < KIND_COUNT; typeIndex += 1) {
      const slots = pools[typeIndex];
      for (let slotIndex = 0; slotIndex < POOL_SIZE; slotIndex += 1) {
        const slot = slots[slotIndex];
        slot.active = false;
        slot.age = 0;
        slot.group.visible = false;
        const meshes = slot.meshes;
        for (let meshIndex = 0; meshIndex < meshes.length; meshIndex += 1) {
          const mesh = meshes[meshIndex];
          mesh.visible = false;
          if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
            mesh.geometry.dispose();
          }
          if (mesh.material && typeof mesh.material.dispose === 'function') {
            mesh.material.dispose();
          }
        }
        if (scene && typeof scene.remove === 'function') scene.remove(slot.group);
      }
    }

    if (rainbowTexture && typeof rainbowTexture.dispose === 'function') {
      rainbowTexture.dispose();
    }
    rainbowTexture = null;
  }

  return { trigger, update, dispose };
}
