import { ARENA, GIFT_CONTROL, TEAMS } from '../core/config.js';
import { createGrid } from './grid.js';
import { UNIT_DEFS } from './units.js';

export function stepCombat(world, dt) {
  let grid = world._combatGrid;
  if (!grid) {
    grid = createGrid(3, ARENA.halfW, ARENA.halfD);
    world._combatGrid = grid;
  }
  grid.clear();

  for (let i = 0; i < world.cap; i++) {
    if (world.alive[i]) grid.insert(i, world.x[i], world.z[i]);
  }

  // Tái sử dụng biến tạm để callback lưới không phải cấp phát closure mỗi lính.
  let querySelf = -1;
  let queryTeam = 0;
  let queryX = 0;
  let queryZ = 0;
  let nearestId = -1;
  let nearestDist2 = 0;

  function consider(id) {
    if (id === querySelf || !world.alive[id] || world.team[id] === queryTeam) return;
    const dx = world.x[id] - queryX;
    const dz = world.z[id] - queryZ;
    const dist2 = dx * dx + dz * dz;
    if (dist2 <= 36 && dist2 < nearestDist2) {
      nearestDist2 = dist2;
      nearestId = id;
    }
  }

  for (let i = 0; i < world.cap; i++) {
    if (!world.alive[i]) continue;

    const team = world.team[i];
    const slowed = world.slowUntil && world.slowUntil[team] > world.time;
    world.cd[i] -= dt * (slowed ? GIFT_CONTROL.SLOW_ATTACK : 1);

    const enemy = team === 0 ? 1 : 0;
    const def = UNIT_DEFS[world.kind[i]];
    const xi = world.x[i];
    const zi = world.z[i];

    let target = world.target[i];
    let keep = false;
    if (target >= 0 && world.alive[target] && world.team[target] !== team) {
      const dx = world.x[target] - xi;
      const dz = world.z[target] - zi;
      keep = dx * dx + dz * dz <= 64;
    }

    if (!keep) {
      querySelf = i;
      queryTeam = team;
      queryX = xi;
      queryZ = zi;
      nearestId = -1;
      nearestDist2 = Infinity;
      grid.query(xi, zi, 6, consider);
      target = nearestId;
    }
    world.target[i] = target;

    if (target < 0 && Math.abs(zi - TEAMS[enemy].baseZ) <= def.range + 1.5) {
      target = -2;
      world.target[i] = -2;
    }

    const damage = def.damage * (world.rageUntil[team] > world.time ? 1.5 : 1);

    if (target >= 0) {
      const reach = def.range + UNIT_DEFS[world.kind[target]].radius;
      const dx = world.x[target] - xi;
      const dz = world.z[target] - zi;
      if (dx * dx + dz * dz <= reach * reach && world.cd[i] <= 0) {
        world.hp[target] -= damage;
        if (world.hurt) world.hurt[target] = world.time;
        world.cd[i] = def.cooldown;
        world.fx.push({
          type: 'hit',
          x: world.x[target],
          z: world.z[target],
          team,
        });

        if (world.hp[target] <= 0) {
          world.alive[target] = 0;
          world.owner[target] = null;
          world.target[target] = -1;
          world.fx.push({
            type: 'death',
            x: world.x[target],
            z: world.z[target],
            team: world.team[target],
            kind: world.kind[target],
          });
          world.stats.kills[team] += 1;
        }
      }
    } else if (target === -2 && world.cd[i] <= 0) {
      const enemyBase = world.bases[enemy];
      enemyBase.hp = Math.max(0, enemyBase.hp - damage);
      world.cd[i] = def.cooldown;
      world.fx.push({
        type: 'basehit',
        x: xi,
        z: TEAMS[enemy].baseZ,
        team: enemy,
      });
    }
  }
}
