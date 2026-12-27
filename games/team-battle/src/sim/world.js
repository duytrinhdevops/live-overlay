import { ARENA, BASE_HP, KIND, LIMITS, TEAMS } from '../core/config.js';
import { createRng } from '../core/rng.js';
import { stepCombat } from './combat.js';
import { stepMovement } from './movement.js';
import { UNIT_DEFS } from './units.js';

const CAP = 2 * (LIMITS.maxPerTeam + LIMITS.maxBigPerTeam);
const SPAWN_OFFSET = 1.5; // Sinh phía trước căn cứ, trong sân.
const SPAWN_SPREAD = 0.8;

export function createWorld(seed = 1) {
  const cap = CAP;
  return {
    time: 0,
    rng: createRng(seed),
    cap,
    x: new Float32Array(cap),
    z: new Float32Array(cap),
    hp: new Float32Array(cap),
    maxHp: new Float32Array(cap),
    hurt: new Float32Array(cap).fill(-1000),
    spawnAt: new Float32Array(cap),
    cd: new Float32Array(cap),
    team: new Uint8Array(cap),
    kind: new Uint8Array(cap),
    alive: new Uint8Array(cap),
    target: new Int16Array(cap).fill(-1),
    owner: new Array(cap).fill(null),
    bases: [
      { hp: BASE_HP, maxHp: BASE_HP },
      { hp: BASE_HP, maxHp: BASE_HP },
    ],
    rageUntil: [0, 0],
    slowUntil: [0, 0],
    fx: [],
    timers: [],
    stats: { kills: [0, 0], spawned: [0, 0] },
  };
}

export function spawnUnit(world, team, kind, ownerId = null) {
  const teamDef = TEAMS[team];
  const def = UNIT_DEFS[kind];
  if (!Number.isInteger(team) || !Number.isInteger(kind) || !teamDef || !def) {
    throw new Error(`Phe hoặc loại lính không hợp lệ: ${team}/${kind}`);
  }

  if (kind === KIND.SOLDIER) {
    if (countTeam(world, team, KIND.SOLDIER) >= LIMITS.maxPerTeam) return -1;
  } else {
    const bigCount = countTeam(world, team, KIND.GIANT) + countTeam(world, team, KIND.HERO);
    if (bigCount >= LIMITS.maxBigPerTeam) return -1;
  }

  let slot = -1;
  for (let i = 0; i < world.cap; i++) {
    if (world.alive[i] === 0) {
      slot = i;
      break;
    }
  }
  if (slot < 0) return -1;

  const x = world.rng.range(-SPAWN_SPREAD * ARENA.halfW, SPAWN_SPREAD * ARENA.halfW);
  const z = teamDef.baseZ + teamDef.dir * SPAWN_OFFSET;

  world.x[slot] = x;
  world.z[slot] = z;
  world.hp[slot] = def.hp;
  world.maxHp[slot] = def.hp;
  // Lệch hồi chiêu ngẫu nhiên để lính không cùng lúc vung đòn.
  world.cd[slot] = world.rng.range(0, def.cooldown);
  world.team[slot] = team;
  world.kind[slot] = kind;
  world.alive[slot] = 1;
  world.target[slot] = -1;
  world.owner[slot] = ownerId;
  world.spawnAt[slot] = world.time;
  world.hurt[slot] = -1000;
  world.fx.push({ type: 'spawn', x: world.x[slot], z: world.z[slot], team, kind });
  world.stats.spawned[team] += 1;
  return slot;
}

export function killUnit(world, i) {
  if (i < 0 || i >= world.cap) return;
  world.alive[i] = 0;
  world.hp[i] = 0;
  world.owner[i] = null;
  world.target[i] = -1;
}

export function countTeam(world, team, kind = null) {
  let total = 0;
  for (let i = 0; i < world.cap; i++) {
    if (
      world.alive[i]
      && world.team[i] === team
      && (kind === null || world.kind[i] === kind)
    ) {
      total += 1;
    }
  }
  return total;
}

export function damageBase(world, team, amount) {
  const base = world.bases[team];
  base.hp = Math.max(0, base.hp - amount);
  world.fx.push({ type: 'basehit', x: 0, z: TEAMS[team].baseZ, team });
}

export function step(world, dt) {
  dt = Math.min(dt, 0.05);

  if (world.timers.length > 0) {
    // Tách danh sách cũ để timer thêm timer mới không làm lệch vòng lặp.
    const timers = world.timers;
    world.timers = [];
    for (let i = 0; i < timers.length; i++) {
      const timer = timers[i];
      if (timer.at <= world.time) timer.run(world);
      else world.timers.push(timer);
    }
  }

  stepCombat(world, dt);
  stepMovement(world, dt);
  world.time += dt;
}

export function drainFx(world) {
  const fx = world.fx;
  world.fx = [];
  if (fx.length > LIMITS.maxFx) fx.splice(0, fx.length - LIMITS.maxFx);
  return fx;
}

export function resetWorld(world) {
  world.time = 0;
  world.x.fill(0);
  world.z.fill(0);
  world.hp.fill(0);
  world.maxHp.fill(0);
  world.hurt.fill(-1000);
  world.spawnAt.fill(0);
  world.cd.fill(0);
  world.team.fill(0);
  world.kind.fill(0);
  world.alive.fill(0);
  world.target.fill(-1);
  world.owner.fill(null);
  for (let i = 0; i < world.bases.length; i++) {
    world.bases[i].hp = BASE_HP;
    world.bases[i].maxHp = BASE_HP;
  }
  world.rageUntil[0] = 0;
  world.rageUntil[1] = 0;
  world.slowUntil[0] = 0;
  world.slowUntil[1] = 0;
  world.fx = [];
  world.timers = [];
  world.stats.kills[0] = 0;
  world.stats.kills[1] = 0;
  world.stats.spawned[0] = 0;
  world.stats.spawned[1] = 0;
  // Giữ nguyên world.rng để ván sau tiếp tục cùng dãy ngẫu nhiên.
}
