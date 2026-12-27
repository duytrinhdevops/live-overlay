import assert from 'node:assert/strict';
import { TD, TOWER_TYPES } from '../src/config.js';
import { createMap } from '../src/sim/map.js';
import { stepTowers } from '../src/sim/towers.js';

const EPS = 1e-5;
const close = (actual, expected, message) => {
  assert.ok(Math.abs(actual - expected) < EPS, `${message}: ${actual} != ${expected}`);
};

function makeWorld({ towers = [], time = 0, hasteMult = 1.6, scores = new Map(), bossNames = [] } = {}) {
  const map = createMap();
  const e = {
    alive: new Uint8Array(TD.maxEnemies),
    type: new Uint8Array(TD.maxEnemies),
    dist: new Float32Array(TD.maxEnemies),
    hp: new Float32Array(TD.maxEnemies),
    maxHp: new Float32Array(TD.maxEnemies),
    slowUntil: new Float32Array(TD.maxEnemies),
    speedMul: new Float32Array(TD.maxEnemies).fill(1),
    owner: new Int32Array(TD.maxEnemies).fill(-1),
    big: new Float32Array(TD.maxEnemies).fill(1),
  };
  const shots = Array.from({ length: TD.maxProjectiles }, () => ({
    x0: 0, z0: 0, x1: 0, z1: 0, t: 0, type: '',
  }));
  const events = [];
  return {
    map, e, towers, time, shots, shotHead: 0, hasteMult, scores, bossNames, events,
    emit(event) {
      events.push(event);
    },
  };
}

function addTower(world, overrides = {}) {
  const tower = {
    slot: 0, type: 'cung', level: 1, ownerId: 'u1', ownerName: 'An',
    cdLeft: 0, hasteUntil: 0, kills: 0, damage: 0, ...overrides,
  };
  world.towers.push(tower);
  return tower;
}

function addEnemy(world, index, { type = 0, dist = 0, hp = 40, owner = -1 } = {}) {
  world.e.alive[index] = 1;
  world.e.type[index] = type;
  world.e.dist[index] = dist;
  world.e.hp[index] = hp;
  world.e.maxHp[index] = hp;
  world.e.owner[index] = owner;
  return index;
}

const eventsOfType = (world, type) => world.events.filter((event) => event.type === type);

try {
  // Cung thủ bắn trúng mục tiêu trong tầm, trừ đúng sát thương và ghi tia bắn.
  {
    const world = makeWorld({ time: 0.5 });
    const tower = addTower(world);
    addEnemy(world, 0, { dist: 0, hp: 40 });
    stepTowers(world, 0.1);

    close(world.e.hp[0], 40 - TOWER_TYPES.cung.damage, 'cung phải trừ đúng sát thương');
    assert.equal(world.e.alive[0], 1, 'mục tiêu còn sống sau một phát cung');
    assert.equal(tower.kills, 0);
    close(tower.cdLeft, TOWER_TYPES.cung.cooldown, 'cooldown cung sai');
    assert.equal(world.shotHead, 1, 'phải ghi một tia bắn');
    assert.deepEqual(world.shots[0], {
      x0: -2, z0: -16, x1: 0, z1: -16, t: 0.5, type: 'cung',
    });
    assert.deepEqual(eventsOfType(world, 'hit'), [{ type: 'hit', x: 0, z: -16, splash: 0 }]);
  }

  // Phát 'shot' kèm toạ độ hữu hạn và vẫn giữ sự kiện 'hit'.
  {
    const world = makeWorld({ time: 0.5 });
    addTower(world, { type: 'cung' });
    addEnemy(world, 0, { dist: 0, hp: 40 });
    stepTowers(world, 0.1);

    const shotEvents = eventsOfType(world, 'shot');
    assert.equal(shotEvents.length, 1, 'một phát bắn phải phát một sự kiện shot');
    const shotEvent = shotEvents[0];
    assert.equal(shotEvent.towerType, 'cung');
    assert.ok(Number.isFinite(shotEvent.x), 'x phải hữu hạn');
    assert.ok(Number.isFinite(shotEvent.z), 'z phải hữu hạn');
    assert.ok(Number.isFinite(shotEvent.tx), 'tx phải hữu hạn');
    assert.ok(Number.isFinite(shotEvent.tz), 'tz phải hữu hạn');
    assert.deepEqual(shotEvent, {
      type: 'shot', towerType: 'cung', x: -2, z: -16, tx: 0, tz: -16,
    });
    assert.deepEqual(eventsOfType(world, 'hit'), [{ type: 'hit', x: 0, z: -16, splash: 0 }]);
  }

  // Kẻ địch ngoài tầm thì trụ không bắn.
  {
    const world = makeWorld();
    const tower = addTower(world);
    addEnemy(world, 0, { dist: 12, hp: 40 });
    stepTowers(world, 0.1);

    close(world.e.hp[0], 40, 'kẻ địch ngoài tầm không bị bắn');
    assert.equal(world.events.length, 0, 'không có sự kiện khi ngoài tầm');
    assert.equal(world.shotHead, 0, 'không ghi tia bắn khi ngoài tầm');
    close(tower.cdLeft, -0.1, 'cdLeft vẫn phải giảm khi không có mục tiêu');
  }

  // Chọn kẻ địch sống trong tầm có dist lớn nhất.
  {
    const world = makeWorld();
    addTower(world);
    addEnemy(world, 0, { dist: 2, hp: 40 });
    addEnemy(world, 1, { dist: 10, hp: 40 });
    stepTowers(world, 0.1);

    close(world.e.hp[0], 40, 'kẻ địch gần hơn không bị bắn');
    close(world.e.hp[1], 31, 'phải bắn kẻ địch có dist lớn nhất trong tầm');
    assert.equal(world.shots[0].x1, -4, 'tọa độ x mục tiêu sai');
    assert.equal(world.shots[0].z1, -10, 'tọa độ z mục tiêu sai');
  }

  // Pháo gây splash cho mọi kẻ địch sống quanh mục tiêu, kể cả đúng mép bán kính.
  {
    const world = makeWorld();
    addTower(world, { type: 'phao' });
    addEnemy(world, 0, { dist: 12, hp: 100 });
    addEnemy(world, 1, { dist: 10, hp: 100 });
    addEnemy(world, 2, { dist: 0, hp: 100 });
    stepTowers(world, 0.1);

    close(world.e.hp[0], 100 - TOWER_TYPES.phao.damage, 'mục tiêu chính phải nhận sát thương pháo');
    close(world.e.hp[1], 100 - TOWER_TYPES.phao.damage, 'kẻ địch lân cận phải nhận splash');
    close(world.e.hp[2], 100, 'kẻ địch ngoài bán kính splash không bị ảnh hưởng');
    assert.deepEqual(eventsOfType(world, 'hit'), [{ type: 'hit', x: -6, z: -10, splash: 2 }]);
  }

  // Trụ băng đặt slowUntil = time + 1.5.
  {
    const world = makeWorld({ time: 7.25 });
    addTower(world, { type: 'bang' });
    addEnemy(world, 0, { dist: 0, hp: 40 });
    stepTowers(world, 0.1);

    close(world.e.hp[0], 40 - TOWER_TYPES.bang.damage, 'trụ băng phải trừ sát thương');
    close(world.e.slowUntil[0], 8.75, 'slowUntil phải bằng time + 1.5');
  }

  // Haste rút ngắn cooldown và bắn nhiều hơn trong cùng khoảng thời gian.
  {
    const normal = makeWorld();
    const normalTower = addTower(normal);
    addEnemy(normal, 0, { dist: 0, hp: 100000 });
    stepTowers(normal, 0.1);
    close(normalTower.cdLeft, TOWER_TYPES.cung.cooldown, 'cooldown thường sai');

    const hasted = makeWorld({ hasteMult: 2 });
    const hastedTower = addTower(hasted, { hasteUntil: 10 });
    addEnemy(hasted, 0, { dist: 0, hp: 100000 });
    stepTowers(hasted, 0.1);
    close(hastedTower.cdLeft, TOWER_TYPES.cung.cooldown / 2, 'cooldown khi haste sai');

    const normalRun = makeWorld();
    addTower(normalRun);
    addEnemy(normalRun, 0, { dist: 0, hp: 100000 });
    for (let i = 0; i < 40; i += 1) {
      normalRun.time = i * 0.05;
      stepTowers(normalRun, 0.05);
    }

    const hasteRun = makeWorld({ hasteMult: 2 });
    addTower(hasteRun, { hasteUntil: 10 });
    addEnemy(hasteRun, 0, { dist: 0, hp: 100000 });
    for (let i = 0; i < 40; i += 1) {
      hasteRun.time = i * 0.05;
      stepTowers(hasteRun, 0.05);
    }

    const normalHits = eventsOfType(normalRun, 'hit').length;
    const hasteHits = eventsOfType(hasteRun, 'hit').length;
    assert.ok(hasteHits > normalHits, `haste phải bắn nhiều hơn: ${hasteHits} <= ${normalHits}`);
  }

  // Cấp cao gây nhiều sát thương hơn.
  {
    const low = makeWorld();
    addTower(low, { level: 1 });
    addEnemy(low, 0, { dist: 0, hp: 40 });
    stepTowers(low, 0.1);

    const high = makeWorld();
    addTower(high, { level: 3 });
    addEnemy(high, 0, { dist: 0, hp: 40 });
    stepTowers(high, 0.1);

    close(low.e.hp[0], 31, 'sát thương cấp 1 sai');
    close(high.e.hp[0], 22, 'sát thương cấp 3 sai');
    assert.ok(high.e.hp[0] < low.e.hp[0], 'trụ cấp cao phải gây nhiều sát thương hơn');
  }

  // Hạ gục kẻ địch: cộng kills, điểm cho chủ trụ và phát đúng sự kiện kill.
  {
    const world = makeWorld({ time: 3 });
    addTower(world, { ownerId: 'u1', ownerName: 'An' });
    addEnemy(world, 0, { type: 0, dist: 0, hp: 5, owner: -1 });
    stepTowers(world, 0.1);

    const tower = world.towers[0];
    assert.equal(world.e.alive[0], 0, 'kẻ địch phải chết');
    close(world.e.hp[0], 0, 'hp kẻ địch chết phải bằng 0');
    assert.equal(tower.kills, 1, 'tower.kills phải tăng');
    assert.deepEqual(world.scores.get('u1'), { name: 'An', kills: 1, points: 1 });
    assert.deepEqual(eventsOfType(world, 'kill'), [{
      type: 'kill', enemyType: 'grunt', owner: -1, x: 0, z: -16, reward: 1, towerOwnerId: 'u1',
    }]);
    assert.deepEqual(eventsOfType(world, 'hit'), [{ type: 'hit', x: 0, z: -16, splash: 0 }]);
  }

  // Boss có người gọi bị hạ gục thì phát bossDown với tên trong bossNames; boss tự nhiên thì không.
  {
    const world = makeWorld({ time: 4, bossNames: ['Một', 'Hai', 'Người gọi boss'] });
    addTower(world, { ownerId: 'u2', ownerName: 'Bình' });
    addEnemy(world, 0, { type: 3, dist: 0, hp: 5, owner: 2 });
    stepTowers(world, 0.1);

    const killEvent = eventsOfType(world, 'kill')[0];
    assert.equal(killEvent.enemyType, 'boss');
    assert.equal(killEvent.owner, 2);
    assert.equal(killEvent.reward, 20);
    assert.deepEqual(eventsOfType(world, 'bossDown'), [
      { type: 'bossDown', ownerName: 'Người gọi boss' },
    ]);
    assert.deepEqual(world.scores.get('u2'), { name: 'Bình', kills: 1, points: 20 });

    const natural = makeWorld();
    addTower(natural);
    addEnemy(natural, 0, { type: 3, dist: 0, hp: 5, owner: -1 });
    stepTowers(natural, 0.1);
    assert.equal(eventsOfType(natural, 'bossDown').length, 0, 'boss tự nhiên không phát bossDown');
  }

  // Splash hạ gục nhiều kẻ địch thì cộng kills/điểm cho từng kẻ địch.
  {
    const world = makeWorld({ time: 1 });
    addTower(world, { type: 'phao', ownerId: 'u3', ownerName: 'Chi' });
    addEnemy(world, 0, { type: 0, dist: 12, hp: 10 });
    addEnemy(world, 1, { type: 0, dist: 10, hp: 10 });
    addEnemy(world, 2, { type: 0, dist: 0, hp: 100 });
    stepTowers(world, 0.1);

    assert.equal(world.e.alive[0], 0, 'mục tiêu chính phải chết');
    assert.equal(world.e.alive[1], 0, 'kẻ địch trong splash phải chết');
    assert.equal(world.e.alive[2], 1, 'kẻ địch ngoài splash còn sống');
    close(world.e.hp[2], 100, 'kẻ địch ngoài splash không bị trừ hp');
    assert.equal(world.towers[0].kills, 2, 'phải cộng 2 kills');
    assert.deepEqual(world.scores.get('u3'), { name: 'Chi', kills: 2, points: 2 });
    assert.equal(eventsOfType(world, 'kill').length, 2, 'phải phát 2 sự kiện kill');
  }

  // Không bắn khi cdLeft còn dương.
  {
    const world = makeWorld();
    const tower = addTower(world, { cdLeft: 0.2 });
    addEnemy(world, 0, { dist: 0, hp: 40 });
    stepTowers(world, 0.1);

    close(tower.cdLeft, 0.1, 'cdLeft phải giảm nhưng vẫn dương');
    close(world.e.hp[0], 40, 'chưa hết cooldown thì không bắn');
    assert.equal(world.events.length, 0, 'chưa hết cooldown thì không phát sự kiện');
    assert.equal(world.shotHead, 0, 'chưa hết cooldown thì không ghi tia');
  }

  // Không lỗi khi không có trụ hoặc không có kẻ địch.
  {
    const empty = makeWorld();
    assert.doesNotThrow(() => stepTowers(empty, 0.1), 'không có trụ thì không lỗi');
    assert.equal(empty.events.length, 0);

    const idle = makeWorld();
    const tower = addTower(idle);
    stepTowers(idle, 0.1);
    assert.equal(idle.events.length, 0, 'không có kẻ địch thì không phát sự kiện');
    close(tower.cdLeft, -0.1, 'không có kẻ địch vẫn giảm cdLeft');
  }

  console.log('towers.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
