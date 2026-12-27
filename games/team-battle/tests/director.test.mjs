import assert from 'node:assert/strict';
import {
  BASE_HP,
  FOLLOW_SPAWN,
  KIND,
  LIKE_MAX_SPAWN,
  LIMITS,
  RAGE_SECONDS,
  TEAMS,
} from '../src/core/config.js';
import { assignTeam, createMatch, getTeam, tickMatch } from '../src/sim/match.js';
import { createDirector } from '../src/sim/director.js';
import { countTeam, createWorld, spawnUnit } from '../src/sim/world.js';

function makeDirector(seed = 1) {
  const world = createWorld(seed);
  const match = createMatch();
  return { world, match, director: createDirector({ world, match }) };
}

function makeDirectorWithSettings(seed, settings) {
  const world = createWorld(seed);
  const match = createMatch();
  return { world, match, director: createDirector({ world, match, settings }) };
}

try {
  // 1) chat/join chọn phe: có feed tên phe; câu không chọn phe trả null.
  {
    const { world, match, director } = makeDirector(1);

    const res = director.handle({ type: 'chat', userId: 'u1', nickname: 'An', text: '1' });
    assert.ok(res);
    assert.equal(res.team, 0);
    assert.equal(res.kind, 'join');
    assert.equal(getTeam(match, 'u1'), 0);
    assert.ok(res.text.includes('An'), 'feed phải có tên người');
    assert.ok(res.text.includes(TEAMS[0].name), 'feed phải có tên phe');

    assert.equal(
      director.handle({ type: 'chat', userId: 'u2', nickname: 'Bình', text: 'hello' }),
      null,
    );
    assert.equal(getTeam(match, 'u2'), null);

    const joined = director.handle({ type: 'join', userId: 'u3', nickname: 'Chi', text: '2' });
    assert.ok(joined);
    assert.equal(joined.team, 1);
    assert.equal(joined.kind, 'join');
    assert.equal(getTeam(match, 'u3'), 1);
    assert.ok(joined.text.includes(TEAMS[1].name));

    assert.equal(
      director.handle({ type: 'join', userId: 'u4', nickname: 'Dũng', text: 'abc' }),
      null,
    );
    assert.equal(getTeam(match, 'u4'), null);

    // Người đã có phe đổi phe khi chọn phe khác lúc đang playing.
    const changed = director.handle({ type: 'chat', userId: 'u1', nickname: 'An', text: 'xanh' });
    assert.equal(changed.team, 1);
    assert.equal(changed.kind, 'join');
    assert.equal(getTeam(match, 'u1'), 1);
    assert.equal(countTeam(world, 0) + countTeam(world, 1), 0);
  }

  // 2) like: người chưa phe tự cân bằng; sinh min(likeCount, LIKE_MAX_SPAWN);
  //    điểm bằng số lính sinh thành công.
  {
    const { world, match, director } = makeDirector(2);

    const res = director.handle({ type: 'like', userId: 'u10', nickname: 'Mai', likeCount: 3 });
    assert.ok(res);
    assert.equal(res.team, 0); // hoà -> phe 0
    assert.equal(res.kind, 'like');
    assert.equal(getTeam(match, 'u10'), 0);
    assert.equal(countTeam(world, 0, KIND.SOLDIER), 3);
    assert.equal(countTeam(world, 1), 0);
    assert.equal(match.players.get('u10').score, 3);
    assert.equal(match.allTime.get('u10').score, 3);
    assert.ok(res.text.includes('3'));

    const bigLike = director.handle({ type: 'like', userId: 'u11', nickname: 'Nam', likeCount: 50 });
    assert.ok(bigLike);
    assert.equal(bigLike.team, 1); // phe 1 đang ít người hơn
    assert.equal(bigLike.kind, 'like');
    assert.equal(countTeam(world, 1, KIND.SOLDIER), LIKE_MAX_SPAWN);
    assert.equal(match.players.get('u11').score, LIKE_MAX_SPAWN);
    assert.equal(match.allTime.get('u11').score, LIKE_MAX_SPAWN);
    assert.ok(bigLike.text.includes(String(LIKE_MAX_SPAWN)));
  }

  // 2b) like khi phe đầy: chỉ đếm số lính sinh thành công.
  {
    const { world, match, director } = makeDirector(20);
    assignTeam(match, 'u12', 'Đầy', 0);
    for (let i = 0; i < LIMITS.maxPerTeam - 2; i += 1) {
      assert.notEqual(spawnUnit(world, 0, KIND.SOLDIER), -1);
    }

    const res = director.handle({ type: 'like', userId: 'u12', nickname: 'Đầy', likeCount: 8 });
    assert.ok(res);
    assert.equal(res.team, 0);
    assert.equal(res.kind, 'like');
    assert.equal(countTeam(world, 0, KIND.SOLDIER), LIMITS.maxPerTeam);
    assert.equal(match.players.get('u12').score, 2);
    assert.equal(match.allTime.get('u12').score, 2);
    assert.ok(res.text.includes('+2'));
  }

  // 3) gift theo bậc coins: spawn / skill và cộng điểm đúng bằng coins.
  {
    // 1 xu -> 3 lính; thiếu giftName hiển thị "quà".
    const { world, match, director } = makeDirector(3);
    const res = director.handle({
      type: 'gift',
      userId: 'g1',
      nickname: 'Gia',
      giftName: 'Hoa hồng',
      coins: 1,
    });
    assert.ok(res);
    assert.equal(res.team, 0);
    assert.equal(res.kind, 'gift');
    assert.equal(countTeam(world, 0, KIND.SOLDIER), 3);
    assert.equal(match.players.get('g1').score, 1);
    assert.equal(match.allTime.get('g1').score, 1);
    assert.ok(res.text.includes('Hoa hồng'));
    assert.ok(res.text.includes('Nhân vật nhỏ'));

    const noName = director.handle({ type: 'gift', userId: 'g2', nickname: 'Giang', coins: 1 });
    assert.ok(noName);
    assert.equal(noName.kind, 'gift');
    assert.ok(noName.text.includes('quà'));
  }

  {
    // 5 xu -> 10 lính.
    const { world, match, director } = makeDirector(4);
    const res = director.handle({
      type: 'gift',
      userId: 'g5',
      nickname: 'Hà',
      giftName: 'Nến',
      coins: 5,
    });
    assert.ok(res);
    assert.equal(res.team, 0);
    assert.equal(res.kind, 'gift');
    assert.equal(countTeam(world, 0, KIND.SOLDIER), 10);
    assert.equal(match.players.get('g5').score, 5);
    assert.equal(match.allTime.get('g5').score, 5);
  }

  {
    // 20 xu -> cuồng nộ.
    const { world, match, director } = makeDirector(5);
    const before = world.rageUntil[0];
    const res = director.handle({
      type: 'gift',
      userId: 'g20',
      nickname: 'Huy',
      giftName: 'Kem',
      coins: 20,
    });
    assert.ok(res);
    assert.equal(res.team, 0);
    assert.equal(res.kind, 'skill');
    assert.ok(world.rageUntil[res.team] > before, 'rageUntil phải tăng');
    assert.equal(world.rageUntil[res.team], world.time + RAGE_SECONDS);
    assert.equal(match.players.get('g20').score, 20);
    assert.equal(countTeam(world, 0), 0);
  }

  {
    // 50 xu -> 1 tướng.
    const { world, match, director } = makeDirector(6);
    const res = director.handle({
      type: 'gift',
      userId: 'g50',
      nickname: 'Hạnh',
      giftName: 'Xe',
      coins: 50,
    });
    assert.ok(res);
    assert.equal(res.team, 0);
    assert.equal(res.kind, 'gift');
    assert.equal(countTeam(world, 0, KIND.HERO), 1);
    assert.equal(countTeam(world, 0, KIND.GIANT), 0);
    assert.equal(countTeam(world, 0, KIND.SOLDIER), 0);
    assert.equal(match.players.get('g50').score, 50);
    assert.ok(res.text.includes('Nhân vật vàng'));
    assert.ok(res.text.includes('Xe'));
  }

  {
    // 100 xu -> 1 khổng lồ.
    const { world, match, director } = makeDirector(7);
    const res = director.handle({
      type: 'gift',
      userId: 'g100',
      nickname: 'Hải',
      giftName: 'Ngựa',
      coins: 100,
    });
    assert.ok(res);
    assert.equal(res.team, 0);
    assert.equal(res.kind, 'gift');
    assert.equal(countTeam(world, 0, KIND.GIANT), 1);
    assert.equal(countTeam(world, 0, KIND.HERO), 0);
    assert.equal(match.players.get('g100').score, 100);
    assert.ok(res.text.includes('Khổng lồ'));
  }

  {
    // 300 xu -> hồi máu căn cứ đã bị trừ trước đó.
    const { world, match, director } = makeDirector(8);
    assignTeam(match, 'g300', 'Hoa', 0);
    world.bases[0].hp = 1000;
    const enemyHp = world.bases[1].hp;
    const res = director.handle({
      type: 'gift',
      userId: 'g300',
      nickname: 'Hoa',
      giftName: 'Máy bay',
      coins: 300,
    });
    assert.ok(res);
    assert.equal(res.team, 0);
    assert.equal(res.kind, 'skill');
    assert.ok(world.bases[0].hp > 1000, 'hồi máu phải tăng hp căn cứ');
    assert.equal(world.bases[0].hp, 1300); // +20% của maxHp 1500
    assert.equal(world.bases[1].hp, enemyHp);
    assert.equal(match.players.get('g300').score, 300);
    assert.equal(match.allTime.get('g300').score, 300);
  }

  {
    // 700 xu -> mưa thiên thạch.
    const { world, match, director } = makeDirector(9);
    const res = director.handle({
      type: 'gift',
      userId: 'g700',
      nickname: 'Hùng',
      giftName: 'Mặt trời',
      coins: 700,
    });
    assert.ok(res);
    assert.equal(res.team, 0);
    assert.equal(res.kind, 'skill');
    assert.ok(world.timers.length > 0, 'thiên thạch phải tạo timers');
    assert.equal(match.players.get('g700').score, 700);
    assert.equal(match.allTime.get('g700').score, 700);
    assert.ok(res.text.includes('mưa thiên thạch'));
  }

  {
    // Không bậc quà nào khớp -> null, không sinh lính, không ghi nhận người chơi.
    const { world, match, director } = makeDirector(10);
    const res = director.handle({
      type: 'gift',
      userId: 'g0',
      nickname: 'Không',
      giftName: 'Lạ',
      coins: 0,
    });
    assert.equal(res, null);
    assert.equal(countTeam(world, 0) + countTeam(world, 1), 0);
    assert.equal(match.players.size, 0);
  }

  // 4) follow/share sinh FOLLOW_SPAWN lính, không cộng điểm.
  {
    const { world, match, director } = makeDirector(11);
    const followed = director.handle({ type: 'follow', userId: 'f1', nickname: 'Lan' });
    assert.ok(followed);
    assert.equal(followed.team, 0);
    assert.equal(followed.kind, 'follow');
    assert.equal(getTeam(match, 'f1'), 0);
    assert.equal(countTeam(world, 0, KIND.SOLDIER), FOLLOW_SPAWN);
    assert.equal(match.players.get('f1').score, 0);
    assert.equal(match.allTime.get('f1').score, 0);
    assert.ok(followed.text.includes(String(FOLLOW_SPAWN)));

    const shared = director.handle({ type: 'share', userId: 'f2', nickname: 'Long' });
    assert.ok(shared);
    assert.equal(shared.team, 1); // cân bằng sang phe ít người hơn
    assert.equal(shared.kind, 'share');
    assert.equal(getTeam(match, 'f2'), 1);
    assert.equal(countTeam(world, 1, KIND.SOLDIER), FOLLOW_SPAWN);
    assert.ok(shared.text.includes(String(FOLLOW_SPAWN)));
  }

  // 5) Điểm cộng dồn đúng qua like/gift; follow không cộng điểm.
  {
    const { world, match, director } = makeDirector(12);
    director.handle({ type: 'like', userId: 'p1', nickname: 'Phúc', likeCount: 3 });
    assert.equal(match.players.get('p1').score, 3);
    assert.equal(match.allTime.get('p1').score, 3);

    director.handle({ type: 'gift', userId: 'p1', nickname: 'Phúc', giftName: 'Tim', coins: 5 });
    assert.equal(match.players.get('p1').score, 8);
    assert.equal(match.allTime.get('p1').score, 8);

    director.handle({ type: 'gift', userId: 'p1', nickname: 'Phúc', giftName: 'Hoa', coins: 50 });
    assert.equal(match.players.get('p1').score, 58);
    assert.equal(match.allTime.get('p1').score, 58);

    director.handle({ type: 'follow', userId: 'p1', nickname: 'Phúc' });
    assert.equal(match.players.get('p1').score, 58);
    assert.equal(match.allTime.get('p1').score, 58);
    assert.equal(countTeam(world, 0, KIND.SOLDIER), 3 + 10 + FOLLOW_SPAWN);
    assert.equal(countTeam(world, 0, KIND.HERO), 1);
  }

  // 6) match.state = 'ended': mọi event trả null, không sinh lính, không đổi trạng thái.
  {
    const { world, match, director } = makeDirector(13);
    match.state = 'ended';
    const events = [
      { type: 'chat', userId: 'e1', nickname: 'A', text: '1' },
      { type: 'join', userId: 'e2', nickname: 'B', text: '2' },
      { type: 'like', userId: 'e3', nickname: 'C', likeCount: 50 },
      { type: 'gift', userId: 'e4', nickname: 'D', giftName: 'Hoa', coins: 1 },
      { type: 'gift', userId: 'e5', nickname: 'E', giftName: 'Kem', coins: 20 },
      { type: 'gift', userId: 'e6', nickname: 'F', giftName: 'Máy bay', coins: 300 },
      { type: 'gift', userId: 'e7', nickname: 'G', giftName: 'Mặt trời', coins: 700 },
      { type: 'follow', userId: 'e8', nickname: 'H' },
      { type: 'share', userId: 'e9', nickname: 'I' },
    ];

    for (const event of events) {
      assert.equal(director.handle(event), null, `event ${event.type} phải bỏ qua khi ended`);
    }

    assert.equal(world.stats.spawned[0] + world.stats.spawned[1], 0);
    assert.equal(countTeam(world, 0), 0);
    assert.equal(countTeam(world, 1), 0);
    assert.equal(world.timers.length, 0);
    assert.equal(world.rageUntil[0], 0);
    assert.equal(world.rageUntil[1], 0);
    assert.equal(world.bases[0].hp, BASE_HP);
    assert.equal(world.bases[1].hp, BASE_HP);
    assert.equal(match.players.size, 0);
    assert.equal(match.allTime.size, 0);
  }

  // 7) Event rỗng hoặc loại lạ trả null.
  {
    const { director } = makeDirector(14);
    assert.equal(director.handle(null), null);
    assert.equal(director.handle({ type: 'unknown', userId: 'x', nickname: 'X' }), null);
  }

  // 8) Popup fx cho hành động sinh lính / kỹ năng.
  {
    const { world, director } = makeDirector(15);
    const res = director.handle({ type: 'like', userId: 'bo', nickname: 'Bo', likeCount: 3 });
    const popups = world.fx.filter((fx) => fx && fx.type === 'popup');
    assert.equal(popups.length, 1);
    assert.equal(popups[0].nick, 'Bo');
    assert.equal(popups[0].text, '+3');
    assert.equal(popups[0].team, res.team);
    assert.ok(Math.abs(popups[0].x) <= 3);
    assert.equal(
      popups[0].z,
      TEAMS[popups[0].team].baseZ + TEAMS[popups[0].team].dir * 3.2,
    );
  }

  {
    const { world, director } = makeDirector(16);
    director.handle({ type: 'gift', userId: 'g50p', nickname: 'Hạnh', giftName: 'Xe', coins: 50 });
    const popups = world.fx.filter((fx) => fx && fx.type === 'popup');
    assert.equal(popups.length, 1);
    assert.equal(popups[0].text, 'NHÂN VẬT VÀNG!');
  }

  {
    const { world, director } = makeDirector(17);
    director.handle({ type: 'gift', userId: 'g100p', nickname: 'Hải', giftName: 'Ngựa', coins: 100 });
    const popups = world.fx.filter((fx) => fx && fx.type === 'popup');
    assert.equal(popups.length, 1);
    assert.equal(popups[0].text, 'KHỔNG LỒ!');
  }

  {
    const { world, director } = makeDirector(18);
    director.handle({ type: 'gift', userId: 'g700p', nickname: 'Hùng', giftName: 'Mặt trời', coins: 700 });
    const popups = world.fx.filter((fx) => fx && fx.type === 'popup');
    assert.equal(popups.length, 1);
    assert.equal(popups[0].text, 'MƯA THIÊN THẠCH!');
  }

  {
    const { world, director } = makeDirector(19);
    director.handle({ type: 'chat', userId: 'joinp', nickname: 'An', text: '1' });
    assert.equal(world.fx.filter((fx) => fx && fx.type === 'popup').length, 0);
  }

  // 9) Vinh danh: gift dưới ngưỡng vẫn cộng xu nhưng không xếp hàng.
  {
    const { match, director } = makeDirector(21);
    const res = director.handle({
      type: 'gift',
      userId: 'h5',
      nickname: 'Hà',
      giftName: 'Nến',
      coins: 5,
    });
    assert.ok(res);
    assert.equal(match.players.get('h5').coins, 5);
    assert.equal(match.honor.queue.length, 0);
  }

  // 10) Gift 20 xu -> đúng một sự kiện 'thanks' kèm đúng giftName.
  {
    const { match, director } = makeDirector(22);
    director.handle({
      type: 'gift',
      userId: 'h20',
      nickname: 'Huy',
      giftName: 'Kem',
      coins: 20,
    });
    assert.equal(match.honor.queue.length, 1);
    const honor = match.honor.queue[0];
    assert.equal(honor.type, 'thanks');
    assert.equal(honor.nickname, 'Huy');
    assert.equal(honor.team, 0);
    assert.equal(honor.giftName, 'Kem');
    assert.equal(honor.coins, 20);
  }

  // 11) Vua phe: A 100 xu lên ngôi; B 30 xu chưa vượt; B +100 xu thì thay ngôi.
  {
    const { world, match, director } = makeDirector(23);
    assignTeam(match, 'A', 'A', 0);
    director.handle({
      type: 'gift',
      userId: 'A',
      nickname: 'A',
      giftName: 'Ngựa',
      coins: 100,
    });
    assert.deepEqual(
      match.honor.queue.map((item) => item.type),
      ['thanks', 'king'],
    );
    assert.equal(match.honor.queue[1].coins, 100);
    assert.equal(match.honor.kings[0], 'A');

    assignTeam(match, 'B', 'B', 0);
    director.handle({
      type: 'gift',
      userId: 'B',
      nickname: 'B',
      giftName: 'Kem',
      coins: 30,
    });
    assert.equal(match.players.get('B').coins, 30);
    assert.equal(match.honor.kings[0], 'A');
    const kingsAfterB30 = match.honor.queue.filter((item) => item.type === 'king');
    assert.equal(kingsAfterB30.length, 1);
    assert.equal(kingsAfterB30[0].nickname, 'A');

    director.handle({
      type: 'gift',
      userId: 'B',
      nickname: 'B',
      giftName: 'Ngựa',
      coins: 100,
    });
    assert.equal(match.players.get('B').coins, 130);
    assert.equal(match.honor.kings[0], 'B');
    const newKing = match.honor.queue.find(
      (item) => item.type === 'king' && item.nickname === 'B',
    );
    assert.ok(newKing);
    assert.equal(newKing.coins, 130);

    match.state = 'ended';
    match.endTimer = 0;
    assert.equal(tickMatch(match, world, 0), 'reset');
    assert.equal(match.honor.queue.length, 0);
    assert.deepEqual(match.honor.kings, [null, null]);
  }

  // 12) like/follow/share không thêm vinh danh vào hàng chờ.
  {
    const { match, director } = makeDirector(24);
    director.handle({
      type: 'gift',
      userId: 'h20b',
      nickname: 'Huy',
      giftName: 'Kem',
      coins: 20,
    });
    const queueRef = match.honor.queue;
    const firstHonor = match.honor.queue[0];
    const beforeLength = match.honor.queue.length;

    director.handle({ type: 'like', userId: 'hlike', nickname: 'Like', likeCount: 30 });
    director.handle({ type: 'follow', userId: 'hfollow', nickname: 'Theo' });
    director.handle({ type: 'share', userId: 'hshare', nickname: 'Chia' });

    assert.equal(match.honor.queue, queueRef);
    assert.equal(match.honor.queue.length, beforeLength);
    assert.equal(match.honor.queue[0], firstHonor);
    assert.deepEqual(match.honor.kings, [null, null]);
  }

  // 13) Quà điều khiển: quái/làm chậm/hồi máu theo phe, combo, fallback và rules sống.
  {
    const settings = {
      rules: [
        { giftId: '5655', action: 'heal_red' },
        { giftId: '5660', action: 'monster_blue' },
        { giftId: '5487', action: 'slow_blue' },
      ],
      fallbackTiers: true,
    };

    // 5660 (100 xu) từ người chưa có phe -> xếp phe Xanh, 1 khổng lồ phe Xanh.
    const monster = makeDirectorWithSettings(30, settings);
    const monsterRes = monster.director.handle({
      type: 'gift',
      userId: 'mblue',
      nickname: 'Minh',
      giftName: 'Hand Heart',
      giftId: '5660',
      coins: 100,
    });
    assert.ok(monsterRes);
    assert.equal(monsterRes.team, 1);
    assert.equal(monsterRes.kind, 'gift');
    assert.ok(monsterRes.text.includes('thả nhân vật cho phe Xanh'));
    assert.equal(countTeam(monster.world, 1, KIND.GIANT), 1);
    assert.equal(countTeam(monster.world, 0, KIND.GIANT), 0);
    assert.equal(getTeam(monster.match, 'mblue'), 1);
    assert.equal(monster.match.players.get('mblue').coins, 100);
    let giantOwner = null;
    for (let i = 0; i < monster.world.cap; i += 1) {
      if (
        monster.world.alive[i]
        && monster.world.team[i] === 1
        && monster.world.kind[i] === KIND.GIANT
      ) {
        giantOwner = monster.world.owner[i];
      }
    }
    assert.equal(giantOwner, 'mblue');
    assert.ok(monster.world.fx.some((fx) => fx && fx.type === 'popup' && fx.text === 'NHÂN VẬT PHE XANH!'));

    // 5487 (5 xu) làm chậm phe Xanh; người tặng chưa có phe xếp phe Đỏ.
    const slow = makeDirectorWithSettings(31, settings);
    const slowRes = slow.director.handle({
      type: 'gift',
      userId: 'sblue',
      nickname: 'Sơn',
      giftName: 'Finger Heart',
      giftId: '5487',
      coins: 5,
    });
    assert.ok(slowRes);
    assert.equal(slowRes.team, 1);
    assert.equal(slowRes.kind, 'skill');
    assert.ok(slow.world.slowUntil[1] > slow.world.time);
    assert.equal(slow.world.slowUntil[0], 0);
    assert.equal(getTeam(slow.match, 'sblue'), 0);
    assert.ok(slowRes.text.includes('làm chậm phe Xanh'));

    // 5655 (1 xu) hồi máu phe Đỏ, hồi chiêu 4 giây tính theo world.time.
    const heal = makeDirectorWithSettings(32, settings);
    heal.world.bases[0].hp = 1000;
    const healFirst = heal.director.handle({
      type: 'gift',
      userId: 'hred',
      nickname: 'Hoa',
      giftName: 'Rose',
      giftId: '5655',
      coins: 1,
    });
    assert.ok(healFirst);
    assert.equal(healFirst.team, 0);
    assert.equal(healFirst.kind, 'skill');
    assert.equal(heal.world.bases[0].hp, 1300);
    const popupsAfterHeal = heal.world.fx.filter((fx) => fx && fx.type === 'popup').length;
    const healSecond = heal.director.handle({
      type: 'gift',
      userId: 'hred',
      nickname: 'Hoa',
      giftName: 'Rose',
      giftId: '5655',
      coins: 1,
    });
    assert.ok(healSecond);
    assert.equal(heal.world.bases[0].hp, 1300);
    assert.ok(healSecond.text.includes('(đang hồi chiêu)'));
    assert.equal(heal.world.fx.filter((fx) => fx && fx.type === 'popup').length, popupsAfterHeal);
    heal.world.bases[0].hp = 1000;
    heal.world.time += 5;
    const healThird = heal.director.handle({
      type: 'gift',
      userId: 'hred',
      nickname: 'Hoa',
      giftName: 'Rose',
      giftId: '5655',
      coins: 1,
    });
    assert.ok(healThird);
    assert.equal(heal.world.bases[0].hp, 1300);
    assert.ok(!healThird.text.includes('(đang hồi chiêu)'));

    // Không có giftId hoặc giftId lạ với fallbackTiers bật -> bậc xu cũ (50 xu ra tướng).
    const noId = makeDirectorWithSettings(33, settings);
    const noIdRes = noId.director.handle({
      type: 'gift',
      userId: 'tier-no-id',
      nickname: 'Tí',
      giftName: 'Ngựa',
      coins: 50,
    });
    assert.ok(noIdRes);
    assert.equal(noIdRes.kind, 'gift');
    assert.equal(countTeam(noId.world, noIdRes.team, KIND.HERO), 1);

    const unknown = makeDirectorWithSettings(34, settings);
    const unknownRes = unknown.director.handle({
      type: 'gift',
      userId: 'tier-unknown',
      nickname: 'Sửu',
      giftName: 'Ngựa',
      giftId: 'khong-co-trong-danh-sach',
      coins: 50,
    });
    assert.ok(unknownRes);
    assert.equal(unknownRes.kind, 'gift');
    assert.equal(countTeam(unknown.world, unknownRes.team, KIND.HERO), 1);

    // fallbackTiers tắt: quà chưa cài chỉ ghi nhận xu/điểm, không sinh quân.
    const noFallback = makeDirectorWithSettings(35, {
      rules: settings.rules,
      fallbackTiers: false,
    });
    const noFallbackRes = noFallback.director.handle({
      type: 'gift',
      userId: 'off',
      nickname: 'Ổn',
      giftName: 'Ngựa',
      giftId: 'khong-co-trong-danh-sach',
      coins: 50,
    });
    assert.ok(noFallbackRes);
    assert.equal(noFallbackRes.kind, 'gift');
    assert.equal(noFallbackRes.text, 'Ổn tặng Ngựa');
    assert.equal(countTeam(noFallback.world, 0) + countTeam(noFallback.world, 1), 0);
    assert.equal(noFallback.match.players.get('off').coins, 50);
    assert.equal(noFallback.match.players.get('off').score, 50);

    // Người đã có phe Đỏ tặng quái phe Xanh: vẫn ở phe Đỏ, quái thuộc phe Xanh.
    const owned = makeDirectorWithSettings(36, settings);
    assignTeam(owned.match, 'redfan', 'Red', 0);
    const ownedRes = owned.director.handle({
      type: 'gift',
      userId: 'redfan',
      nickname: 'Red',
      giftName: 'Hand Heart',
      giftId: '5660',
      coins: 100,
    });
    assert.ok(ownedRes);
    assert.equal(ownedRes.team, 1);
    assert.equal(ownedRes.kind, 'gift');
    assert.equal(getTeam(owned.match, 'redfan'), 0);
    assert.equal(countTeam(owned.world, 1, KIND.GIANT), 1);
    assert.equal(countTeam(owned.world, 0, KIND.GIANT), 0);
    let redFanOwner = null;
    for (let i = 0; i < owned.world.cap; i += 1) {
      if (
        owned.world.alive[i]
        && owned.world.team[i] === 1
        && owned.world.kind[i] === KIND.GIANT
      ) {
        redFanOwner = owned.world.owner[i];
      }
    }
    assert.equal(redFanOwner, 'redfan');

    // Combo 300 xu với quà 100 xu -> mult 3; 1000 xu vẫn tối đa 3 khổng lồ.
    const comboThree = makeDirectorWithSettings(37, settings);
    const comboThreeRes = comboThree.director.handle({
      type: 'gift',
      userId: 'combo3',
      nickname: 'Combo',
      giftName: 'Hand Heart',
      giftId: '5660',
      coins: 300,
    });
    assert.ok(comboThreeRes);
    assert.equal(comboThreeRes.team, 1);
    assert.equal(countTeam(comboThree.world, 1, KIND.GIANT), 3);

    const comboMax = makeDirectorWithSettings(38, settings);
    const comboMaxRes = comboMax.director.handle({
      type: 'gift',
      userId: 'combo1000',
      nickname: 'Max',
      giftName: 'Hand Heart',
      giftId: '5660',
      coins: 1000,
    });
    assert.ok(comboMaxRes);
    assert.equal(comboMaxRes.team, 1);
    assert.equal(countTeam(comboMax.world, 1, KIND.GIANT), 3);

    // settings.rules.push tại chỗ có hiệu lực ngay ở sự kiện tiếp theo.
    const liveSettings = {
      rules: [{ giftId: '5660', action: 'monster_blue' }],
      fallbackTiers: false,
    };
    const live = makeDirectorWithSettings(39, liveSettings);
    const beforePush = live.director.handle({
      type: 'gift',
      userId: 'live1',
      nickname: 'Lâm',
      giftName: 'Rose',
      giftId: '5655',
      coins: 1,
    });
    assert.ok(beforePush);
    assert.equal(countTeam(live.world, 0) + countTeam(live.world, 1), 0);
    liveSettings.rules.push({ giftId: '5655', action: 'heal_red' });
    live.world.bases[0].hp = 1000;
    const afterPush = live.director.handle({
      type: 'gift',
      userId: 'live2',
      nickname: 'Linh',
      giftName: 'Rose',
      giftId: '5655',
      coins: 1,
    });
    assert.ok(afterPush);
    assert.equal(afterPush.team, 0);
    assert.equal(afterPush.kind, 'skill');
    assert.ok(live.world.bases[0].hp > 1000);
  }

  console.log('PASS tests/director.test.mjs');
} catch (error) {
  console.error('FAIL tests/director.test.mjs');
  console.error(error);
  process.exit(1);
}
