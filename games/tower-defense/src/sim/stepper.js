import { TD, ENEMY_TYPES } from '../config.js';
import { waveSpec } from './waves.js';
import { stepTowers } from './towers.js';

const TYPE_BY_NAME = { grunt: 0, runner: 1, tank: 2, boss: 3 };
const spawnOptions = { hp: 0, owner: -1, big: 1, speedScale: 1 };

let tempSpeed = 0;
const tempPoint = { x: 0, z: 0, dx: 0, dz: 0 };
let tempType = 0;

export function spawnEnemy(world, typeName, { hp, owner = -1, big = 1, speedScale = 1 } = {}) {
  const e = world.e;
  let idx = -1;
  for (let i = 0; i < e.alive.length; i += 1) {
    if (e.alive[i] === 0) {
      idx = i;
      break;
    }
  }
  if (idx === -1) return -1;

  const type = TYPE_BY_NAME[typeName];
  const maxHp = hp === undefined ? ENEMY_TYPES[typeName].hp : hp;
  e.alive[idx] = 1;
  e.type[idx] = type;
  e.dist[idx] = 0;
  e.maxHp[idx] = maxHp;
  e.hp[idx] = maxHp;
  e.slowUntil[idx] = 0;
  e.speedMul[idx] = world.time < world.freezeUntil ? 0 : 1;
  e.owner[idx] = owner;
  e.big[idx] = big;
  e.baseSpeed[idx] = ENEMY_TYPES[typeName].speed * speedScale;
  return idx;
}

export function stepWorld(world, dt) {
  let step = dt;
  if (!(step > 0)) step = 0;
  else if (step > 0.1) step = 0.1;

  if (world.state === 'over') {
    world.timer -= step;
    if (world.timer <= 0) world.restart();
    return;
  }

  world.time += step;

  const e = world.e;
  const capacity = e.alive.length;

  if (world.freezeUntil > 0 && world.time >= world.freezeUntil) {
    for (let i = 0; i < capacity; i += 1) {
      if (e.alive[i]) e.speedMul[i] = 1;
    }
    world.freezeUntil = 0;
  }

  if (!world.waveActive) {
    world.timer -= step;
    if (world.timer <= 0) {
      world.wave += 1;
      world.waveActive = true;
      world.spawn.entries = waveSpec(world.wave).entries;
      world.spawn.next = 0;
      world.spawn.t = 0;
      world.emit({ type: 'wave', wave: world.wave });
    }
  }

  if (world.waveActive) {
    world.spawn.t += step;
    const entries = world.spawn.entries;
    while (world.spawn.next < entries.length && entries[world.spawn.next].delay <= world.spawn.t) {
      const entry = entries[world.spawn.next];
      spawnOptions.hp = entry.type === 'boss'
        ? 600 + 120 * world.wave
        : ENEMY_TYPES[entry.type].hp * (1 + 0.12 * (world.wave - 1));
      spawnEnemy(world, entry.type, spawnOptions);
      world.spawn.next += 1;
    }
  }

  const pathLength = world.map.pathLength;
  for (let i = 0; i < capacity; i += 1) {
    if (!e.alive[i]) continue;
    tempSpeed = e.baseSpeed[i] * e.speedMul[i] * (world.time < e.slowUntil[i] ? 0.5 : 1);
    e.dist[i] += tempSpeed * step;
    if (e.dist[i] >= pathLength) {
      tempType = e.type[i];
      world.baseHp -= tempType === 3 ? 5 : 1;
      e.alive[i] = 0;
      world.map.pointAt(pathLength, tempPoint);
      world.emit({ type: 'leak', enemyType: tempType, x: tempPoint.x, z: tempPoint.z });
    }
  }

  stepTowers(world, step);

  if (world.waveActive && world.spawn.next >= world.spawn.entries.length) {
    let anyAlive = false;
    for (let i = 0; i < capacity; i += 1) {
      if (e.alive[i]) {
        anyAlive = true;
        break;
      }
    }
    if (!anyAlive) {
      world.waveActive = false;
      world.timer = TD.waveBreak;
    }
  }

  if (world.baseHp <= 0 && world.state === 'playing') {
    world.baseHp = 0;
    world.state = 'over';
    world.timer = TD.resultSeconds;
    world.emit({ type: 'over', wave: world.wave });
  }
}
