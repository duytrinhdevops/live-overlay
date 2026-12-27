import * as THREE from 'three';
import { KIND, LIMITS, TEAMS } from '../core/config.js';
import { UNIT_DEFS } from '../sim/units.js';
import { RIGS } from '../assets/rigs.js';
import { buildSoldierGeometry } from '../assets/models.js';
import { createRigMaterial } from './rigMaterial.js';

// Nhịp nhún khi hành quân, đủ nhẹ để đám đông không rối mắt.
const BOB_FREQ = 8;
const BOB_HEIGHT = 0.11;
const ATTACK_CD_RATIO = 0.6;
const HURT_FLASH_SECONDS = 0.16;
const SPAWN_POP_SECONDS = 0.35;
// Mô hình chibi mới cần to hơn để đọc rõ khi mỗi phe chỉ có 20-40 quân.
const VISUAL_SCALE = 1.35;

// Nảy quá đích nhẹ khi lính mới xuất hiện.
function easeOutBack(x) {
  return 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);
}

export function createCrowd(scene) {
  const soldierDef = UNIT_DEFS[KIND.SOLDIER];
  const meshes = [];
  const counts = new Int32Array(TEAMS.length);
  const white = new THREE.Color(1, 1, 1);
  const animArrays = [];
  const walkAmt = new Float32Array(2 * (LIMITS.maxPerTeam + LIMITS.maxBigPerTeam));

  for (let t = 0; t < TEAMS.length; t += 1) {
    const geometry = buildSoldierGeometry(TEAMS[t].color);
    const material = createRigMaterial('soldier', { instanced: true });
    const anim = new THREE.InstancedBufferAttribute(
      new Float32Array(LIMITS.maxPerTeam * 4),
      4,
    );
    anim.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aAnim', anim);
    animArrays.push(anim.array);
    const mesh = new THREE.InstancedMesh(geometry, material, LIMITS.maxPerTeam);
    mesh.setColorAt(0, white);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    scene.add(mesh);
    meshes.push(mesh);
  }

  // Đối tượng tạm tái sử dụng để không cấp phát thêm trong vòng lặp mỗi khung hình.
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const visualScale = soldierDef.scale * VISUAL_SCALE;
  const scale = new THREE.Vector3(visualScale, visualScale, visualScale);
  const color = new THREE.Color();
  const attackThreshold = soldierDef.cooldown * ATTACK_CD_RATIO;

  function update(world, dt) {
    counts.fill(0);
    const time = world.time;
    const cap = world.cap;
    const walkLerp = Math.min(1, (dt || 0.016) * 10);

    for (let i = 0; i < cap; i += 1) {
      if (!world.alive[i] || world.kind[i] !== KIND.SOLDIER) continue;

      const team = world.team[i];
      const mesh = meshes[team];
      if (!mesh) continue;
      const slot = counts[team];
      if (slot >= LIMITS.maxPerTeam) continue;

      // Mô hình có mặt trước hướng -z: yaw 0 hướng -z (phe 0), yaw PI hướng +z (phe 1).
      let yaw = TEAMS[team].dir < 0 ? 0 : Math.PI;
      let walking = true;

      const target = world.target[i];
      if (target >= 0 && target < cap && target !== i && world.alive[target]) {
        const dx = world.x[target] - world.x[i];
        const dz = world.z[target] - world.z[i];
        const distSq = dx * dx + dz * dz;
        if (distSq > 1e-9) {
          // Xoay mặt trước (0, 0, -1) về phía mục tiêu.
          yaw = Math.atan2(-dx, -dz);
        }
        const reach = soldierDef.range + UNIT_DEFS[world.kind[target]].radius;
        walking = distSq > reach * reach;
      }

      walkAmt[i] += ((walking ? 1 : 0) - walkAmt[i]) * walkLerp;
      const walk = walkAmt[i];
      const bob = Math.abs(Math.sin(time * BOB_FREQ + i)) * BOB_HEIGHT * walk;

      let attack = -1;
      if ((target >= 0 || target === -2) && world.cd[i] > attackThreshold) {
        attack = (soldierDef.cooldown - world.cd[i]) / (soldierDef.cooldown - attackThreshold);
        if (attack < 0) attack = 0;
        else if (attack > 1) attack = 1;
      }

      const phase = time * RIGS.soldier.freq + i * 1.7;
      const anim = animArrays[team];
      const animOffset = slot * 4;
      anim[animOffset] = phase;
      anim[animOffset + 1] = walk;
      anim[animOffset + 2] = attack;
      anim[animOffset + 3] = 0;

      let flash = 0;
      if (world.hurt) {
        flash = 1 - (time - world.hurt[i]) / HURT_FLASH_SECONDS;
        if (flash < 0) flash = 0;
        else if (flash > 1) flash = 1;
      }
      color.setRGB(1 + flash * 1.6, 1 + flash * 1.6, 1 + flash * 1.6);
      // Bị chậm thì ngả xanh băng để dễ nhận biết.
      if (world.slowUntil && world.slowUntil[team] > time) {
        color.r *= 0.72;
        color.g *= 0.95;
        color.b *= 1.35;
      }
      mesh.setColorAt(slot, color);

      let pop = 1;
      if (world.spawnAt) {
        const t = (time - world.spawnAt[i]) / SPAWN_POP_SECONDS;
        if (t < 1) {
          const clamped = t < 0 ? 0 : t;
          pop = easeOutBack(clamped);
          if (pop < 0.05) pop = 0.05;
        }
      }
      const currentScale = visualScale * pop;
      scale.set(currentScale, currentScale, currentScale);

      position.set(world.x[i], bob, world.z[i]);
      // Nghiêng nhẹ về phía trước theo hệ toạ độ mô hình rồi mới yaw (YXZ).
      euler.set(-0.08 * walk, yaw, 0, 'YXZ');
      quaternion.setFromEuler(euler);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(slot, matrix);
      counts[team] = slot + 1;
    }

    for (let t = 0; t < meshes.length; t += 1) {
      meshes[t].count = counts[t];
      meshes[t].instanceMatrix.needsUpdate = true;
      meshes[t].geometry.attributes.aAnim.needsUpdate = true;
      if (meshes[t].count > 0) meshes[t].instanceColor.needsUpdate = true;
    }
  }

  return { update };
}
