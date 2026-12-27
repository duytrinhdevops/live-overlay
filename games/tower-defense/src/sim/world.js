import { TD, TOWER_TYPES } from '../config.js';
import { createMap } from './map.js';
import { stepWorld, spawnEnemy } from './stepper.js';

const SHOT_POOL_SIZE = 96;

function makeShot() {
  return { x0: 0, z0: 0, x1: 0, z1: 0, t: 0, type: '' };
}

export function createWorld({ seed = 1 } = {}) {
  const map = createMap();
  const capacity = TD.maxEnemies;
  const lastPlacedAt = new Map();
  let queue = [];
  let nextQueue = [];

  function emit(event) {
    if (queue.length >= 256) queue.shift();
    queue.push(event);
    if (event.type === 'bossDown') world.onBossDown();
  }

  const world = {
    map,
    time: 0,
    wave: 0,
    baseHp: TD.baseHp,
    baseMax: TD.baseHp,
    state: 'playing',
    timer: TD.waveBreak,
    waveActive: false,
    hasteMult: 1.6,
    freezeUntil: 0,
    e: {
      alive: new Uint8Array(capacity),
      type: new Uint8Array(capacity),
      dist: new Float32Array(capacity),
      hp: new Float32Array(capacity),
      maxHp: new Float32Array(capacity),
      slowUntil: new Float32Array(capacity),
      speedMul: new Float32Array(capacity).fill(1),
      owner: new Int32Array(capacity).fill(-1),
      big: new Float32Array(capacity).fill(1),
      baseSpeed: new Float32Array(capacity),
    },
    towers: [],
    shots: Array.from({ length: SHOT_POOL_SIZE }, makeShot),
    shotHead: 0,
    scores: new Map(),
    bossNames: [],
    spawn: { entries: [], next: 0, t: 0 },
    emit,
    onBossDown() {
      for (let i = 0; i < world.towers.length; i += 1) {
        const tower = world.towers[i];
        tower.level = Math.min(TD.maxLevel, tower.level + 1);
      }
      world.healBase(0.1);
    },
    addTower(ownerId, ownerName, typeId, { free = false } = {}) {
      if (!Object.prototype.hasOwnProperty.call(TOWER_TYPES, typeId)) {
        return { ok: false, reason: 'type' };
      }
      let owned = 0;
      for (let i = 0; i < world.towers.length; i += 1) {
        if (world.towers[i].ownerId === ownerId) owned += 1;
      }
      if (owned >= TD.ownerTowerLimit) {
        return { ok: false, reason: 'limit' };
      }
      const last = lastPlacedAt.get(ownerId);
      if (!free && last !== undefined && world.time - last < TD.placeCooldown) {
        return { ok: false, reason: 'cooldown' };
      }
      let slot = -1;
      for (let i = 0; i < world.map.slots.length; i += 1) {
        if (world.map.slots[i].ownerIndex === -1) {
          slot = i;
          break;
        }
      }
      if (slot < 0) return { ok: false, reason: 'full' };

      const tower = {
        slot,
        type: typeId,
        level: 1,
        ownerId,
        ownerName,
        cdLeft: 0,
        hasteUntil: 0,
        kills: 0,
        damage: 0,
      };
      world.towers.push(tower);
      world.map.slots[slot].ownerIndex = world.towers.length - 1;
      lastPlacedAt.set(ownerId, world.time);
      world.emit({ type: 'place', slot, towerType: tower.type });
      return { ok: true, tower };
    },
    upgradeTower(tower) {
      if (!tower || tower.level >= TD.maxLevel) return false;
      tower.level += 1;
      world.emit({ type: 'upgrade', slot: tower.slot });
      return true;
    },
    upgradeOwner(ownerId) {
      let target = null;
      for (let i = 0; i < world.towers.length; i += 1) {
        const tower = world.towers[i];
        if (tower.ownerId !== ownerId) continue;
        if (!target || tower.level < target.level) target = tower;
      }
      if (!target || !world.upgradeTower(target)) return null;
      return target;
    },
    haste(ownerId, seconds, mult) {
      const until = world.time + seconds;
      for (let i = 0; i < world.towers.length; i += 1) {
        if (world.towers[i].ownerId === ownerId) world.towers[i].hasteUntil = until;
      }
      world.hasteMult = mult;
    },
    healBase(fraction) {
      world.baseHp = Math.min(world.baseMax, world.baseHp + world.baseMax * fraction);
    },
    freezeAll(seconds) {
      world.freezeUntil = world.time + seconds;
      for (let i = 0; i < capacity; i += 1) {
        if (world.e.alive[i]) world.e.speedMul[i] = 0;
      }
      world.emit({ type: 'freeze' });
    },
    nuke(damage) {
      for (let i = 0; i < capacity; i += 1) {
        if (!world.e.alive[i]) continue;
        world.e.hp[i] -= damage;
        if (world.e.hp[i] <= 0) {
          world.e.hp[i] = 0;
          world.e.alive[i] = 0;
        }
      }
      world.emit({ type: 'nuke' });
    },
    spawnBoss(ownerName, hp, { giant = false } = {}) {
      const owner = world.bossNames.length;
      world.bossNames.push(ownerName);
      const boss = spawnEnemy(world, 'boss', {
        hp,
        owner,
        big: giant ? 1.6 : 1,
        speedScale: giant ? 0.7 : 1,
      });
      world.emit({ type: 'bossSpawn', giant, ownerName });
      return boss;
    },
    restart() {
      const e = world.e;
      e.alive.fill(0);
      e.type.fill(0);
      e.dist.fill(0);
      e.hp.fill(0);
      e.maxHp.fill(0);
      e.slowUntil.fill(0);
      e.speedMul.fill(1);
      e.owner.fill(-1);
      e.big.fill(1);
      e.baseSpeed.fill(0);
      world.towers.length = 0;
      world.bossNames.length = 0;
      world.scores.clear();
      world.spawn.entries.length = 0;
      world.spawn.next = 0;
      world.spawn.t = 0;
      world.shotHead = 0;
      for (let i = 0; i < world.shots.length; i += 1) {
        const shot = world.shots[i];
        shot.x0 = 0;
        shot.z0 = 0;
        shot.x1 = 0;
        shot.z1 = 0;
        shot.t = 0;
        shot.type = '';
      }
      for (let i = 0; i < world.map.slots.length; i += 1) {
        world.map.slots[i].ownerIndex = -1;
      }
      lastPlacedAt.clear();
      world.wave = 0;
      world.baseHp = world.baseMax;
      world.state = 'playing';
      world.timer = TD.waveBreak;
      world.waveActive = false;
      world.freezeUntil = 0;
    },
    leaderboard(limit = 5) {
      const rows = [];
      for (const [ownerId, score] of world.scores) {
        rows.push({ ownerId, name: score.name, kills: score.kills });
      }
      rows.sort((a, b) => b.kills - a.kills);
      return rows.slice(0, limit);
    },
    drain() {
      nextQueue.length = 0;
      const out = queue;
      queue = nextQueue;
      nextQueue = out;
      return out;
    },
    step(dt) {
      return stepWorld(world, dt);
    },
  };

  return world;
}
