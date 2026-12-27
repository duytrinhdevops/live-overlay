import { ENEMY_TYPES, TOWER_TYPES } from '../config.js';

const ENEMY_TYPE_NAMES = ['grunt', 'runner', 'tank', 'boss'];
// Dùng chung một vector tạm để không cấp phát trong vòng lặp mỗi khung hình.
const pointTmp = { x: 0, z: 0, dx: 0, dz: 0 };

function damageEnemy(world, tower, index, amount, x, z, time) {
  const e = world.e;
  if (!e.alive[index]) return;
  if (tower.type === 'bang') e.slowUntil[index] = time + 1.5;
  const nextHp = e.hp[index] - amount;
  e.hp[index] = nextHp > 0 ? nextHp : 0;
  if (nextHp > 0) return;
  e.alive[index] = 0;
  tower.kills += 1;
  const enemyType = ENEMY_TYPE_NAMES[e.type[index]];
  if (!enemyType) return;
  const reward = ENEMY_TYPES[enemyType].reward;
  if (world.scores) {
    let score = world.scores.get(tower.ownerId);
    if (!score) {
      score = { name: tower.ownerName, kills: 0, points: 0 };
      world.scores.set(tower.ownerId, score);
    }
    score.kills += 1;
    score.points += reward;
  }
  world.emit({
    type: 'kill', enemyType, owner: e.owner[index], x, z, reward,
    towerOwnerId: tower.ownerId,
  });
  if (e.type[index] === 3 && e.owner[index] >= 0) {
    world.emit({ type: 'bossDown', ownerName: world.bossNames[e.owner[index]] });
  }
}

export function stepTowers(world, dt) {
  const towers = world.towers;
  if (!towers || towers.length === 0) return;
  const map = world.map;
  const e = world.e;
  const alive = e.alive;
  const count = alive.length;
  const time = world.time;
  const shots = world.shots;
  const shotCount = shots ? shots.length : 0;
  let shotHead = world.shotHead;
  if (!Number.isInteger(shotHead) || shotHead < 0 || shotHead >= shotCount) shotHead = 0;

  for (let t = 0; t < towers.length; t += 1) {
    const tower = towers[t];
    tower.cdLeft -= dt;
    if (tower.cdLeft > 0) continue;
    const spec = TOWER_TYPES[tower.type];
    if (!spec) continue;
    const slot = map.slots[tower.slot];
    if (!slot) continue;

    const level = tower.level;
    const range = spec.range * (1 + 0.04 * (level - 1));
    const rangeSq = range * range;
    let target = -1;
    let targetDist = -1;
    for (let i = 0; i < count; i += 1) {
      if (!alive[i]) continue;
      const dist = e.dist[i];
      if (dist <= targetDist) continue;
      map.pointAt(dist, pointTmp);
      const dx = pointTmp.x - slot.x;
      const dz = pointTmp.z - slot.z;
      if (dx * dx + dz * dz <= rangeSq) {
        target = i;
        targetDist = dist;
      }
    }
    if (target < 0) continue;

    map.pointAt(e.dist[target], pointTmp);
    const x1 = pointTmp.x;
    const z1 = pointTmp.z;
    const damage = spec.damage * (1 + 0.5 * (level - 1));
    const splash = spec.splash;
    if (splash > 0) {
      const splashSq = splash * splash;
      for (let i = 0; i < count; i += 1) {
        if (!alive[i]) continue;
        map.pointAt(e.dist[i], pointTmp);
        const dx = pointTmp.x - x1;
        const dz = pointTmp.z - z1;
        if (dx * dx + dz * dz <= splashSq) {
          damageEnemy(world, tower, i, damage, pointTmp.x, pointTmp.z, time);
        }
      }
    } else {
      damageEnemy(world, tower, target, damage, x1, z1, time);
    }

    if (shotCount > 0) {
      const shot = shots[shotHead];
      if (shot) {
        shot.x0 = slot.x;
        shot.z0 = slot.z;
        shot.x1 = x1;
        shot.z1 = z1;
        shot.t = time;
        shot.type = tower.type;
      }
      shotHead += 1;
      if (shotHead >= shotCount) shotHead = 0;
      world.shotHead = shotHead;
    }
    world.emit({ type: 'hit', x: x1, z: z1, splash });
    world.emit({ type: 'shot', towerType: tower.type, x: slot.x, z: slot.z, tx: x1, tz: z1 });
    tower.cdLeft = spec.cooldown / (time < tower.hasteUntil ? (world.hasteMult || 1.6) : 1);
  }
}
