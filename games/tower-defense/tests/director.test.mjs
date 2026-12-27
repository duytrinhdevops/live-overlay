import assert from 'node:assert/strict';
import { TD, TOWER_TYPES } from '../src/config.js';
import { spawnEnemy } from '../src/sim/stepper.js';
import { createWorld } from '../src/sim/world.js';
import { createDirector } from '../src/sim/director.js';

const EPS = 1e-5;

function close(actual, expected, message) {
  assert.ok(Number.isFinite(actual), message);
  assert.ok(Math.abs(actual - expected) <= EPS, `${message}: ${actual} != ${expected}`);
}

async function flush() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

async function run() {
  {
    const world = createWorld({ seed: 1 });
    const director = createDirector({ world });
    const aliases = [
      ['u1', 'An', 'cung', 'cung'],
      ['u2', 'Bình', '!Trụ 3', 'cung'],
      ['u3', 'Chi', 't1', 'cung'],
      ['u4', 'Dũng', 'phao', 'phao'],
      ['u5', 'Em', 'BOM', 'phao'],
      ['u6', 'Phong', 't2', 'phao'],
      ['u7', 'Giang', 'bang', 'bang'],
      ['u8', 'Hà', 'ice', 'bang'],
      ['u9', 'Inh', 't3', 'bang'],
    ];
    for (let i = 0; i < aliases.length; i += 1) {
      const [userId, nickname, text, expectedType] = aliases[i];
      const feed = director.handle({ type: 'chat', userId, nickname, text });
      assert.deepEqual(feed, {
        text: `${nickname} đặt ${TOWER_TYPES[expectedType].name}`,
        kind: 'tower',
      });
      const tower = world.towers[world.towers.length - 1];
      assert.equal(tower.type, expectedType);
      assert.equal(tower.ownerId, userId);
      assert.equal(tower.level, 1);
    }
    const towerCount = world.towers.length;
    assert.equal(
      director.handle({ type: 'chat', userId: 'u10', nickname: 'Khách', text: 'xin chào' }),
      null,
    );
    assert.equal(world.towers.length, towerCount, 'chat thường không đặt trụ');
  }

  {
    const world = createWorld({ seed: 1 });
    const director = createDirector({ world });
    assert.ok(director.handle({ type: 'chat', userId: 'u1', nickname: 'An', text: 'cung' }));
    world.time = TD.placeCooldown;
    assert.ok(director.handle({ type: 'chat', userId: 'u1', nickname: 'An', text: 'phao' }));
    world.time = TD.placeCooldown * 2;
    assert.deepEqual(
      director.handle({ type: 'chat', userId: 'u1', nickname: 'An', text: 'bang' }),
      { text: `An: bạn đã có ${TD.ownerTowerLimit} trụ`, kind: 'info' },
    );
    assert.equal(world.towers.length, TD.ownerTowerLimit);

    const fullWorld = createWorld({ seed: 1 });
    for (let i = 0; i < TD.maxTowers; i += 1) {
      assert.equal(fullWorld.addTower(`f${i}`, `F${i}`, 'cung', { free: true }).ok, true);
    }
    const fullDirector = createDirector({ world: fullWorld });
    assert.deepEqual(
      fullDirector.handle({ type: 'chat', userId: 'u99', nickname: 'Khách', text: 'cung' }),
      { text: 'Khách: hết chỗ đặt trụ', kind: 'info' },
    );
  }

  {
    const world = createWorld({ seed: 1 });
    const director = createDirector({ world });
    world.time = 10;
    assert.ok(director.handle({ type: 'chat', userId: 'u1', nickname: 'An', text: 'cung' }));
    const tower = world.towers[0];
    assert.equal(director.handle({ type: 'like', userId: 'u1', nickname: 'An' }), null);
    close(tower.hasteUntil, 10 + TD.likeHasteSeconds, 'like đầu bật haste');
    assert.equal(world.hasteMult, TD.likeHasteMult);

    world.time = 10.5;
    director.handle({ type: 'like', userId: 'u1', nickname: 'An' });
    close(tower.hasteUntil, 10 + TD.likeHasteSeconds, 'like trong cooldown bị bỏ qua');

    world.time = 10 + TD.likeCooldown;
    director.handle({ type: 'like', userId: 'u1', nickname: 'An' });
    close(tower.hasteUntil, world.time + TD.likeHasteSeconds, 'like sau cooldown bật lại');

    world.hasteMult = 1;
    director.handle({ type: 'like', userId: 'u2', nickname: 'Bình' });
    assert.equal(world.hasteMult, 1, 'like của người chưa có trụ bị bỏ qua');
  }

  {
    const world = createWorld({ seed: 1 });
    const director = createDirector({ world });
    assert.deepEqual(
      director.handle({ type: 'follow', userId: 'u2', nickname: 'Bình' }),
      { text: 'Bình đặt Cung thủ', kind: 'tower' },
    );
    assert.equal(world.towers.length, 1);
    assert.equal(world.towers[0].type, 'cung');
    assert.equal(world.towers[0].ownerId, 'u2');
    assert.equal(director.handle({ type: 'follow', userId: 'u2', nickname: 'Bình' }), null);
    assert.equal(world.towers.length, 1, 'follow chỉ đặt cung miễn phí một lần');

    assert.ok(director.handle({ type: 'join', userId: 'u3', nickname: 'Chi' }));
    assert.ok(director.handle({ type: 'share', userId: 'u4', nickname: 'Dũng' }));
    assert.equal(world.towers.length, 3, 'join/share cũng đặt cung miễn phí');
  }

  {
    const world = createWorld({ seed: 1 });
    const director = createDirector({ world });
    assert.deepEqual(
      director.handle({ type: 'gift', userId: 'u1', nickname: 'An', giftName: 'Hoa hồng', coins: 5 }),
      { text: 'An tặng Hoa hồng: Nâng cấp!', kind: 'gift' },
    );
    assert.equal(world.towers.length, 1);
    assert.equal(world.towers[0].type, 'cung');
    assert.equal(world.towers[0].level, 2, 'quà 1-9 tự đặt cung rồi nâng cấp');

    director.handle({ type: 'gift', userId: 'u1', nickname: 'An', giftName: 'Hoa hồng', coins: 5 });
    assert.equal(world.towers.length, 1, 'đã có trụ thì không đặt thêm');
    assert.equal(world.towers[0].level, 3, 'quà kế tiếp nâng cấp trụ hiện có');
  }

  {
    const world = createWorld({ seed: 1 });
    world.baseHp = 10;
    const director = createDirector({ world });
    assert.deepEqual(
      director.handle({ type: 'gift', userId: 'u2', nickname: 'Bình', giftName: 'Kẹo', coins: 30 }),
      { text: 'Bình tặng Kẹo: Nạp năng lượng!', kind: 'gift' },
    );
    assert.equal(world.towers.length, 1);
    assert.equal(world.towers[0].type, 'cung');
    assert.equal(world.towers[0].level, 2);
    close(world.baseHp, 10 + world.baseMax * 0.15, 'quà 10-49 hồi máu 15%');
  }

  {
    const world = createWorld({ seed: 1 });
    const grunt = spawnEnemy(world, 'grunt');
    const director = createDirector({ world });
    assert.deepEqual(
      director.handle({ type: 'gift', userId: 'u3', nickname: 'Chi', giftName: 'Trống', coins: 70 }),
      { text: 'Chi tặng Trống: Đóng băng!', kind: 'gift' },
    );
    assert.equal(world.towers.length, 1);
    assert.equal(world.towers[0].level, 2);
    close(world.freezeUntil, world.time + TD.freezeSeconds, 'quà 50-99 đóng băng');
    assert.equal(world.e.speedMul[grunt], 0);
  }

  {
    const world = createWorld({ seed: 1 });
    const director = createDirector({ world });
    assert.deepEqual(
      director.handle({ type: 'gift', userId: 'u4', nickname: 'Dũng', giftName: 'Pháo', coins: 150 }),
      { text: 'Dũng tặng Pháo: Nhân vật lớn!', kind: 'boss' },
    );
    let boss = -1;
    for (let i = 0; i < world.e.alive.length; i += 1) {
      if (world.e.alive[i] && world.e.type[i] === 3) {
        boss = i;
        break;
      }
    }
    assert.ok(boss >= 0, 'quà 100-499 phải sinh boss');
    close(world.e.maxHp[boss], 400 + 6 * 150, 'máu tối đa boss');
    close(world.e.hp[boss], 400 + 6 * 150, 'máu boss');
    assert.equal(world.e.big[boss], 1);
    assert.equal(world.bossNames[world.e.owner[boss]], 'Dũng');
    assert.equal(world.towers.length, 0);
  }

  {
    const world = createWorld({ seed: 1 });
    const grunt = spawnEnemy(world, 'grunt');
    const director = createDirector({ world });
    assert.deepEqual(
      director.handle({ type: 'gift', userId: 'u5', nickname: 'Em', giftName: 'Pháo', coins: 600 }),
      { text: 'Em tặng Pháo: Nhân vật khổng lồ!', kind: 'boss' },
    );
    let boss = -1;
    for (let i = 0; i < world.e.alive.length; i += 1) {
      if (world.e.alive[i] && world.e.type[i] === 3) {
        boss = i;
        break;
      }
    }
    assert.ok(boss >= 0, 'quà từ 500 phải sinh boss khổng lồ');
    close(world.e.maxHp[boss], 400 + 6 * 600, 'máu tối đa boss khổng lồ');
    close(world.e.hp[boss], 400 + 6 * 600 - 60, 'boss khổng lồ ăn nuke 60');
    close(world.e.big[boss], 1.6, 'hệ số kích thước boss khổng lồ');
    close(world.e.baseSpeed[boss], 1.5 * 0.7, 'boss khổng lồ chậm hơn');
    assert.equal(world.e.alive[grunt], 0, 'nuke phải diệt quái thường');
    assert.equal(world.e.hp[grunt], 0);
    assert.equal(world.bossNames[world.e.owner[boss]], 'Em');
  }

  {
    let resolveLoad;
    const saves = [];
    const storage = {
      loadData() {
        return new Promise((resolve) => {
          resolveLoad = resolve;
        });
      },
      async saveData(data) {
        saves.push(JSON.parse(JSON.stringify(data)));
      },
    };
    const world = createWorld({ seed: 1 });
    const director = createDirector({ world, storage });
    assert.equal(director.best(), 0);
    resolveLoad({ best: 4 });
    await flush();
    assert.equal(director.best(), 4);

    director.consume([{ type: 'wave', wave: 9 }, { type: 'over', wave: 3 }]);
    assert.equal(director.best(), 4);
    assert.equal(saves.length, 0);

    director.consume([{ type: 'over', wave: 7 }]);
    assert.equal(director.best(), 7);
    assert.deepEqual(saves, [{ best: 7 }]);

    director.consume([{ type: 'over', wave: 6 }]);
    assert.equal(director.best(), 7);
    assert.equal(saves.length, 1);
    assert.doesNotThrow(() => director.tick(0.1));
  }

  {
    let loadCalls = 0;
    const storage = {
      loadData() {
        loadCalls += 1;
        throw new Error('đọc lỗi');
      },
      saveData() {
        throw new Error('ghi lỗi');
      },
    };
    const director = createDirector({ world: createWorld({ seed: 1 }), storage });
    await flush();
    assert.equal(loadCalls, 1);
    assert.equal(director.best(), 0);
    assert.doesNotThrow(() => director.consume([{ type: 'over', wave: 2 }]));
    assert.equal(director.best(), 2);
  }

  console.log('director.test.mjs: PASS');
}

try {
  await run();
} catch (error) {
  console.error(error);
  process.exit(1);
}
