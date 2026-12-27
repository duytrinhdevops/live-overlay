import * as THREE from 'three';
import { KIND, LIMITS, TEAMS } from '../core/config.js';
import { buildGiantGeometry, buildHeroGeometry } from '../assets/models.js';
import { RIGS } from '../assets/rigs.js';
import { UNIT_DEFS } from '../sim/units.js';
import { createRigMaterial } from './rigMaterial.js';

// Thanh máu là con của mesh nên nằm trong không gian cục bộ (đã nhân scale theo loại).
const BAR_WIDTH = 0.62;
const BAR_HEIGHT = 0.075;
const BAR_DEPTH = 0.04;
// Đỉnh mô hình: khổng lồ ~1.03, tướng ~1.20 (trước khi nhân scale) -> đặt thanh máu sát trên đầu.
const BAR_Y = [];
BAR_Y[KIND.GIANT] = 1.15;
BAR_Y[KIND.HERO] = 1.32;
const VISUAL_SCALE = 1.15;

// cd > cooldown * ngưỡng này nghĩa là vừa vung đòn, cần nghiêng người về phía trước.
const LEAN_START = 0.6;
const BIG_KINDS = [KIND.GIANT, KIND.HERO];

const WALK = [];
WALK[KIND.GIANT] = { freq: 3.2, bob: 0.12, swayFreq: 1.8, sway: 0.05, lean: 0.28 };
WALK[KIND.HERO] = { freq: 6.4, bob: 0.065, swayFreq: 3.6, sway: 0.07, lean: 0.32 };

function bigName(kind, teamId, slot) {
  return `${kind === KIND.GIANT ? 'giant' : 'hero'}-${teamId}-${slot}`;
}

export function createBigUnits(scene) {
  const barGeometry = new THREE.BoxGeometry(BAR_WIDTH, BAR_HEIGHT, BAR_DEPTH);
  const barMaterials = TEAMS.map((team) => new THREE.MeshBasicMaterial({ color: team.color }));

  // Hồ bơi chia theo (phe, loại): mỗi đơn vị lớn tái dùng một mesh cố định.
  const pools = [[], []];
  for (const team of TEAMS) {
    pools[team.id] = [];
    for (const kind of BIG_KINDS) {
      const geometry = kind === KIND.GIANT
        ? buildGiantGeometry(team.color)
        : buildHeroGeometry(team.color);
      const def = UNIT_DEFS[kind];
      const items = [];
      for (let slot = 0; slot < LIMITS.maxBigPerTeam; slot += 1) {
        const material = createRigMaterial(kind === KIND.GIANT ? 'giant' : 'hero');
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = bigName(kind, team.id, slot);
        mesh.scale.setScalar(def.scale * VISUAL_SCALE);
        // Mô hình có mặt trước hướng -z: phe 0 quay sẵn vào sân, phe 1 xoay PI.
        mesh.rotation.y = team.id === 0 ? 0 : Math.PI;
        mesh.visible = false;

        const bar = new THREE.Mesh(barGeometry, barMaterials[team.id]);
        bar.name = `bigbar-${mesh.name}`;
        bar.position.set(0, BAR_Y[kind], 0);
        bar.visible = false;
        mesh.add(bar);

        scene.add(mesh);
        items.push({ mesh, bar, material, walkAmt: 0 });
      }
      pools[team.id][kind] = items;
    }
  }

  // Đếm số mesh đã dùng cho từng hồ mỗi khung, tái sử dụng mảng để không cấp phát.
  const used = [[0, 0, 0], [0, 0, 0]];

  function update(world, dt) {
    used[0][KIND.GIANT] = 0;
    used[0][KIND.HERO] = 0;
    used[1][KIND.GIANT] = 0;
    used[1][KIND.HERO] = 0;

    const time = Number.isFinite(world.time) ? world.time : 0;
    const walkLerp = Math.min(1, (Number.isFinite(dt) && dt >= 0 ? dt : 0.016) * 10);

    for (let i = 0; i < world.cap; i += 1) {
      if (!world.alive[i]) continue;
      const kind = world.kind[i];
      if (kind !== KIND.GIANT && kind !== KIND.HERO) continue;

      const teamId = world.team[i];
      const items = pools[teamId] ? pools[teamId][kind] : null;
      if (!items) continue;

      const slot = used[teamId][kind];
      used[teamId][kind] = slot + 1;
      if (slot >= items.length) continue;

      const item = items[slot];
      const mesh = item.mesh;
      const bar = item.bar;
      const def = UNIT_DEFS[kind];
      const walk = WALK[kind];
      const rigName = kind === KIND.GIANT ? 'giant' : 'hero';
      const rig = RIGS[rigName];
      // Lệch pha theo ô để các đơn vị không nhún giống hệt nhau.
      const offset = i * 1.7;
      const phase = time * rig.freq + offset;

      const target = world.target[i];
      let walking = true;
      if (target === -2) {
        walking = false;
      } else if (target >= 0 && target < world.cap && target !== i && world.alive[target]) {
        const dx = world.x[target] - world.x[i];
        const dz = world.z[target] - world.z[i];
        const reach = def.range + UNIT_DEFS[world.kind[target]].radius;
        walking = dx * dx + dz * dz > reach * reach;
      }
      item.walkAmt += ((walking ? 1 : 0) - item.walkAmt) * walkLerp;

      // Nhún theo bước đi, giữ chân không lún xuống dưới mặt sân.
      const bob = Math.abs(Math.sin(time * walk.freq + offset)) * walk.bob * item.walkAmt;
      mesh.visible = true;
      mesh.position.set(world.x[i], bob, world.z[i]);
      mesh.rotation.z = Math.sin(time * walk.swayFreq + offset * 0.7) * walk.sway;

      // Nghiêng về phía hành quân khi vừa đánh, giảm dần tới ngưỡng rồi thẳng người.
      let attack = -1;
      const threshold = def.cooldown * LEAN_START;
      if ((target >= 0 || target === -2) && world.cd[i] > threshold && def.cooldown > threshold) {
        attack = (def.cooldown - world.cd[i]) / (def.cooldown - threshold);
        if (attack < 0) attack = 0;
        else if (attack > 1) attack = 1;
      }
      item.material.userData.uAnim.set(phase, item.walkAmt, attack, 0);

      let lean = 0;
      if (world.cd[i] > threshold && def.cooldown > threshold) {
        lean = Math.min(1, (world.cd[i] - threshold) / (def.cooldown - threshold));
      }
      mesh.rotation.x = lean * walk.lean * 0.25 * TEAMS[teamId].dir;

      let popT = 1;
      if (world.spawnAt) {
        popT = (time - world.spawnAt[i]) / 0.45;
        if (popT < 0) popT = 0;
        else if (popT > 1) popT = 1;
        if (!Number.isFinite(popT)) popT = 1;
      }
      const back = popT - 1;
      const pop = Math.max(0.05, 1 + 2.70158 * back * back * back + 1.70158 * back * back);
      let flash = 0;
      if (world.hurt) {
        flash = 1 - (time - world.hurt[i]) / 0.18;
        if (flash < 0) flash = 0;
        else if (flash > 1) flash = 1;
        if (!Number.isFinite(flash)) flash = 0;
      }
      const base = def.scale * VISUAL_SCALE;
      mesh.scale.set(
        base * pop * (1 + 0.06 * flash),
        base * pop * (1 - 0.05 * flash),
        base * pop * (1 + 0.06 * flash),
      );

      let ratio = world.maxHp[i] > 0 ? world.hp[i] / world.maxHp[i] : 0;
      if (!Number.isFinite(ratio)) ratio = 0;
      ratio = Math.min(1, Math.max(0, ratio));
      bar.scale.x = ratio;
      // Giữ mép trái thanh máu cố định khi co lại theo tỉ lệ máu.
      bar.position.x = BAR_WIDTH * 0.5 * (ratio - 1);
      bar.visible = true;
    }

    for (const team of TEAMS) {
      for (const kind of BIG_KINDS) {
        const items = pools[team.id][kind];
        for (let slot = used[team.id][kind]; slot < items.length; slot += 1) {
          const item = items[slot];
          item.mesh.visible = false;
          item.bar.visible = false;
        }
      }
    }
  }

  return { update };
}
