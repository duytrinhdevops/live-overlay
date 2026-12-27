import assert from 'node:assert/strict';
import { BASE_HP, HONOR, LEADERBOARD_SIZE, ROUND_END_SECONDS } from '../src/core/config.js';
import { createWorld } from '../src/sim/world.js';
import {
  addCoins,
  addScore,
  allTimeDonors,
  assignTeam,
  createMatch,
  getTeam,
  pushHonor,
  restore,
  serialize,
  shiftHonor,
  teamCoins,
  teamCounts,
  tickMatch,
  topDonors,
  topPlayers,
} from '../src/sim/match.js';

try {
  // 1) createMatch khởi tạo đúng cấu trúc hợp đồng.
  {
    const match = createMatch();
    assert.ok(match.players instanceof Map);
    assert.ok(match.allTime instanceof Map);
    assert.equal(match.round, 1);
    assert.deepEqual(match.wins, [0, 0]);
    assert.equal(match.state, 'playing');
    assert.equal(match.winner, null);
    assert.equal(match.endTimer, 0);
    assert.deepEqual(match.honor, { queue: [], kings: [null, null] });
    assert.equal(match.roundSummary, null);
  }

  // 2) assignTeam cân bằng 10 người không chọn phe -> 5/5; người lạ getTeam null.
  {
    const match = createMatch();
    for (let i = 0; i < 10; i += 1) {
      assert.equal(assignTeam(match, `u${i}`, `Người ${i}`), i % 2);
    }
    assert.deepEqual(teamCounts(match), [5, 5]);
    assert.equal(getTeam(match, 'u0'), 0);
    assert.equal(getTeam(match, 'u9'), 1);
    assert.equal(getTeam(match, 'nguoi-la'), null);
    assert.deepEqual(match.players.get('u0'), {
      userId: 'u0',
      nickname: 'Người 0',
      team: 0,
      score: 0,
      coins: 0,
    });
    assert.deepEqual(match.allTime.get('u0'), {
      userId: 'u0',
      nickname: 'Người 0',
      score: 0,
      coins: 0,
    });

    // Gọi lại cập nhật biệt danh mới nhất nhưng không đổi phe khi preferred null.
    assert.equal(assignTeam(match, 'u0', 'Tên mới'), 0);
    assert.equal(match.players.get('u0').nickname, 'Tên mới');
    assert.equal(match.allTime.get('u0').nickname, 'Tên mới');
    assert.deepEqual(teamCounts(match), [5, 5]);
  }

  // 3) preferred được tôn trọng; đổi phe khi đang playing; giữ phe khi đã ended.
  {
    const match = createMatch();
    assert.equal(assignTeam(match, 'a', 'An', 1), 1);
    assert.equal(assignTeam(match, 'b', 'Bình', 1), 1);
    assert.equal(getTeam(match, 'a'), 1);
    assert.deepEqual(teamCounts(match), [0, 2]);

    // Người đã có phe vẫn đổi khi preferred khác và state === 'playing'.
    assert.equal(assignTeam(match, 'a', 'An', 0), 0);
    assert.equal(getTeam(match, 'a'), 0);
    assert.deepEqual(teamCounts(match), [1, 1]);

    assert.equal(assignTeam(match, 'a', 'An', 1), 1);
    assert.equal(getTeam(match, 'a'), 1);

    match.state = 'ended';
    assert.equal(assignTeam(match, 'a', 'An', 0), 1);
    assert.equal(getTeam(match, 'a'), 1);
  }

  // 4) addScore cộng cả điểm vòng và allTime; topPlayers sắp giảm dần và cắt n.
  {
    const match = createMatch();
    assignTeam(match, 'a', 'An', 0);
    assignTeam(match, 'b', 'Bình', 1);
    assignTeam(match, 'c', 'Chi', 0);
    assignTeam(match, 'd', 'Dũng', 1);

    addScore(match, 'a', 10);
    addScore(match, 'b', 30);
    addScore(match, 'c', 20);
    addScore(match, 'd', 5);

    assert.equal(match.players.get('b').score, 30);
    assert.equal(match.allTime.get('b').score, 30);

    assert.deepEqual(
      topPlayers(match).map((p) => [p.userId, p.score]),
      [['b', 30], ['c', 20], ['a', 10], ['d', 5]],
    );
    assert.deepEqual(
      topPlayers(match, 2).map((p) => [p.userId, p.team, p.score]),
      [['b', 1, 30], ['c', 0, 20]],
    );
    assert.deepEqual(topPlayers(match, 0), []);
    assert.equal(topPlayers(match, 2)[0].nickname, 'Bình');

    // allTime=true sắp theo điểm allTime, vẫn lấy phe từ players nếu có.
    assert.deepEqual(
      topPlayers(match, 10, true).map((p) => [p.userId, p.team, p.score]),
      [['b', 1, 30], ['c', 0, 20], ['a', 0, 10], ['d', 1, 5]],
    );

    // Nhiều người hơn LEADERBOARD_SIZE thì bảng mặc định cắt còn 10.
    const crowded = createMatch();
    for (let i = 0; i < LEADERBOARD_SIZE + 2; i += 1) {
      assignTeam(crowded, `p${i}`, `P${i}`);
      addScore(crowded, `p${i}`, i + 1);
    }
    const top = topPlayers(crowded);
    assert.equal(top.length, LEADERBOARD_SIZE);
    assert.equal(top[0].score, LEADERBOARD_SIZE + 2);
    assert.equal(top[top.length - 1].score, 3);
  }

  // 5) tickMatch: căn cứ chết -> ended; đếm lùi hết ROUND_END_SECONDS -> reset.
  {
    const match = createMatch();
    const world = createWorld(5);
    assignTeam(match, 'a', 'An', 0);
    assignTeam(match, 'b', 'Bình', 1);
    addScore(match, 'a', 12);
    addScore(match, 'b', 7);

    world.bases[1].hp = 0;
    world.rageUntil[0] = 5;
    world.rageUntil[1] = 4;

    assert.equal(tickMatch(match, world, 0.5), 'ended');
    assert.equal(match.state, 'ended');
    assert.equal(match.winner, 0);
    assert.deepEqual(match.wins, [1, 0]);
    assert.equal(match.endTimer, ROUND_END_SECONDS);

    const steps = Math.round(ROUND_END_SECONDS / 0.5);
    let result = 'continue';
    for (let i = 0; i < steps; i += 1) {
      result = tickMatch(match, world, 0.5);
      if (i < steps - 1) {
        assert.equal(result, 'continue');
        assert.equal(match.state, 'ended');
      }
    }
    assert.equal(result, 'reset');
    assert.equal(match.round, 2);
    assert.equal(match.state, 'playing');
    assert.equal(match.winner, null);
    assert.equal(match.endTimer, 0);
    assert.deepEqual(match.wins, [1, 0]);

    assert.equal(world.bases[0].hp, BASE_HP);
    assert.equal(world.bases[1].hp, BASE_HP);
    assert.equal(world.bases[0].maxHp, BASE_HP);
    assert.equal(world.bases[1].maxHp, BASE_HP);
    assert.deepEqual(world.rageUntil, [0, 0]);

    assert.equal(match.players.get('a').score, 0);
    assert.equal(match.players.get('b').score, 0);
    assert.equal(match.players.get('a').team, 0);
    assert.equal(match.players.get('b').team, 1);
    assert.equal(match.allTime.get('a').score, 12);
    assert.equal(match.allTime.get('b').score, 7);

    assert.equal(tickMatch(match, world, 0.5), 'continue');

    // Trường hợp phe 1 thua -> winner 1, wins[1] tăng.
    const other = createMatch();
    const otherWorld = createWorld(6);
    otherWorld.bases[0].hp = 0;
    assert.equal(tickMatch(other, otherWorld, 0.5), 'ended');
    assert.equal(other.winner, 1);
    assert.deepEqual(other.wins, [0, 1]);
  }

  // 6) serialize giữ tối đa 200 người; round-trip JSON -> restore giữ wins + allTime.
  {
    const match = createMatch();
    assignTeam(match, 'a', 'An', 0);
    assignTeam(match, 'b', 'Bình', 1);
    addScore(match, 'a', 25);
    addScore(match, 'b', 40);
    match.wins[0] = 2;
    match.wins[1] = 3;

    const saved = serialize(match);
    assert.deepEqual(saved.wins, [2, 3]);
    assert.deepEqual(saved.allTime, [
      { userId: 'b', nickname: 'Bình', score: 40, coins: 0 },
      { userId: 'a', nickname: 'An', score: 25, coins: 0 },
    ]);

    const parsed = JSON.parse(JSON.stringify(saved));
    const restored = createMatch();
    restore(restored, parsed);

    assert.deepEqual(restored.wins, [2, 3]);
    assert.equal(restored.allTime.size, 2);
    assert.deepEqual(restored.allTime.get('a'), { userId: 'a', nickname: 'An', score: 25, coins: 0 });
    assert.deepEqual(restored.allTime.get('b'), { userId: 'b', nickname: 'Bình', score: 40, coins: 0 });
    assert.deepEqual(topPlayers(restored, 10, true), [
      { userId: 'b', nickname: 'Bình', team: null, score: 40 },
      { userId: 'a', nickname: 'An', team: null, score: 25 },
    ]);

    // Có player trở lại thì bảng allTime lấy phe từ players.
    assignTeam(restored, 'a', 'An', 0);
    assignTeam(restored, 'b', 'Bình', 1);
    assert.equal(restored.allTime.get('a').score, 25);
    assert.deepEqual(
      topPlayers(restored, 10, true).map((p) => [p.userId, p.team, p.score]),
      [['b', 1, 40], ['a', 0, 25]],
    );

    // Chỉ lưu 200 người điểm allTime cao nhất.
    const many = createMatch();
    for (let i = 0; i < 230; i += 1) {
      addScore(many, `user-${i}`, i + 1);
    }
    const capped = serialize(many);
    assert.equal(capped.allTime.length, 200);
    assert.equal(capped.allTime[0].userId, 'user-229');
    assert.equal(capped.allTime[0].score, 230);
    assert.equal(capped.allTime[199].score, 31);
  }

  // 7) restore chịu được dữ liệu null/thiếu trường/sai kiểu, không ném lỗi.
  {
    const match = createMatch();
    assert.doesNotThrow(() => restore(match, null));
    assert.doesNotThrow(() => restore(match, undefined));
    assert.doesNotThrow(() => restore(match, { wins: 'x' }));
    assert.deepEqual(match.wins, [0, 0]);
    assert.equal(match.allTime.size, 0);

    assert.doesNotThrow(() => restore(match, {
      wins: [4, 'x'],
      allTime: [
        null,
        'bad',
        { userId: 'ok', nickname: 'OK', score: 10 },
        { userId: 'missing-score', nickname: 'Thiếu điểm' },
        { userId: 'bad-score', nickname: 'Sai điểm', score: '10' },
        { userId: 'negative', nickname: 'Âm', score: -1 },
        { nickname: 'Thiếu id', score: 7 },
        { userId: 'no-nick', score: 5 },
      ],
    }));
    assert.deepEqual(match.wins, [4, 0]);
    assert.equal(match.allTime.size, 2);
    assert.deepEqual(match.allTime.get('ok'), { userId: 'ok', nickname: 'OK', score: 10, coins: 0 });
    assert.deepEqual(match.allTime.get('no-nick'), { userId: 'no-nick', nickname: '', score: 5, coins: 0 });
    assert.equal(match.allTime.has('missing-score'), false);
    assert.equal(match.allTime.has('bad-score'), false);
    assert.equal(match.allTime.has('negative'), false);
  }

  // 8) addCoins bỏ qua giá trị không hợp lệ; cộng dồn vòng + allTime.
  {
    const match = createMatch();
    assignTeam(match, 'a', 'An', 0);
    assignTeam(match, 'b', 'Bình', 1);
    assignTeam(match, 'c', 'Chi', 0);
    assignTeam(match, 'd', 'Dũng', 1);
    assignTeam(match, 'f', 'Phương', 0);

    addCoins(match, 'a', 100);
    addCoins(match, 'a', 50);
    addCoins(match, 'b', 100);
    addCoins(match, 'c', 100);
    addCoins(match, 'd', 50);
    addCoins(match, 'f', 100);
    addCoins(match, 'e', 25);

    addCoins(match, 'zero', 0);
    addCoins(match, 'negative', -5);
    addCoins(match, 'nan', NaN);
    addCoins(match, 'infinity', Infinity);
    addCoins(match, 'string', '10');

    assert.equal(match.players.get('a').coins, 150);
    assert.equal(match.allTime.get('a').coins, 150);
    assert.equal(match.players.get('e').team, null);
    assert.equal(match.players.get('e').nickname, 'e');
    assert.equal(match.players.get('e').coins, 25);
    assert.equal(match.allTime.get('e').coins, 25);
    assert.equal(match.players.has('zero'), false);
    assert.equal(match.players.has('negative'), false);
    assert.equal(match.players.has('nan'), false);
    assert.equal(match.players.has('infinity'), false);
    assert.equal(match.players.has('string'), false);
    assert.equal(match.allTime.has('zero'), false);
  }

  // 9) topDonors/allTimeDonors/teamCoins lọc phe, sắp xếp, cắt n và bỏ người 0 xu.
  {
    const match = createMatch();
    assignTeam(match, 'a', 'An', 0);
    assignTeam(match, 'b', 'Bình', 1);
    assignTeam(match, 'c', 'Chi', 0);
    assignTeam(match, 'd', 'Dũng', 1);
    assignTeam(match, 'f', 'Phương', 0);
    assignTeam(match, 'z', 'Zero', 0);
    addCoins(match, 'a', 150);
    addCoins(match, 'b', 100);
    addCoins(match, 'c', 100);
    addCoins(match, 'd', 50);
    addCoins(match, 'f', 100);
    addCoins(match, 'e', 25);

    assert.deepEqual(
      topDonors(match, 0, 10).map((item) => [item.userId, item.nickname, item.team, item.coins]),
      [['a', 'An', 0, 150], ['c', 'Chi', 0, 100], ['f', 'Phương', 0, 100]],
    );
    assert.deepEqual(topDonors(match, 0, 2).map((item) => item.userId), ['a', 'c']);
    assert.deepEqual(topDonors(match, 1, 10).map((item) => item.userId), ['b', 'd']);
    assert.deepEqual(topDonors(match, 0, 0), []);
    assert.equal(topDonors(match, 0, 10).some((item) => item.userId === 'z'), false);

    assert.deepEqual(teamCoins(match), [350, 150]);
    assert.deepEqual(allTimeDonors(match, 10).map((item) => [item.userId, item.coins]), [
      ['a', 150],
      ['b', 100],
      ['c', 100],
      ['f', 100],
      ['d', 50],
      ['e', 25],
    ]);
    assert.deepEqual(allTimeDonors(match, 2).map((item) => item.userId), ['a', 'b']);
  }

  // 10) Hàng đợi vinh danh giữ giới hạn, bỏ cũ nhất, FIFO.
  {
    const match = createMatch();
    for (let i = 0; i < 6; i += 1) {
      pushHonor(match, { type: 'thanks', nickname: `N${i}`, team: i % 2 });
    }
    assert.equal(match.honor.queue.length, HONOR.QUEUE_MAX);
    assert.deepEqual(
      match.honor.queue.map((item) => item.nickname),
      Array.from({ length: HONOR.QUEUE_MAX }, (_, i) => `N${6 - HONOR.QUEUE_MAX + i}`),
    );

    const first = shiftHonor(match);
    assert.equal(first.nickname, `N${6 - HONOR.QUEUE_MAX}`);
    assert.equal(shiftHonor(match).nickname, `N${7 - HONOR.QUEUE_MAX}`);
    while (match.honor.queue.length > 0) shiftHonor(match);
    assert.equal(shiftHonor(match), null);
  }

  // 11) tickMatch chốt vòng -> roundSummary; reset xoá xu vòng, honor, giữ allTime.
  {
    const match = createMatch();
    const world = createWorld(7);
    assignTeam(match, 'a', 'An', 0);
    assignTeam(match, 'b', 'Bình', 1);
    addCoins(match, 'a', 100);
    addCoins(match, 'b', 200);
    pushHonor(match, { type: 'king', nickname: 'Bình', team: 1 });
    match.honor.kings = ['x', 'y'];
    const queueRef = match.honor.queue;

    world.bases[1].hp = 0;
    assert.equal(tickMatch(match, world, 0.5), 'ended');
    assert.equal(match.roundSummary.winner, 0);
    assert.equal(match.roundSummary.mvp.nickname, 'An');
    assert.equal(match.roundSummary.mvp.team, 0);
    assert.equal(match.roundSummary.mvp.coins, 100);
    assert.equal(match.roundSummary.topDonor.nickname, 'Bình');
    assert.equal(match.roundSummary.topDonor.team, 1);
    assert.equal(match.roundSummary.topDonor.coins, 200);

    const steps = Math.round(ROUND_END_SECONDS / 0.5);
    let result = 'continue';
    for (let i = 0; i < steps; i += 1) {
      result = tickMatch(match, world, 0.5);
    }
    assert.equal(result, 'reset');
    assert.equal(match.players.get('a').coins, 0);
    assert.equal(match.players.get('b').coins, 0);
    assert.equal(match.allTime.get('a').coins, 100);
    assert.equal(match.allTime.get('b').coins, 200);
    assert.equal(match.honor.queue, queueRef);
    assert.equal(match.honor.queue.length, 0);
    assert.deepEqual(match.honor.kings, [null, null]);
    assert.equal(match.roundSummary, null);
  }

  // 12) serialize -> JSON -> restore khôi phục coins; dữ liệu cũ thiếu coins -> 0.
  {
    const match = createMatch();
    assignTeam(match, 'a', 'An', 0);
    assignTeam(match, 'b', 'Bình', 1);
    addScore(match, 'a', 10);
    addScore(match, 'b', 20);
    addCoins(match, 'a', 37);
    addCoins(match, 'b', 58);

    const saved = serialize(match);
    assert.deepEqual(saved.allTime.map((entry) => [entry.userId, entry.coins]), [
      ['b', 58],
      ['a', 37],
    ]);

    const restored = createMatch();
    restore(restored, JSON.parse(JSON.stringify(saved)));
    assert.equal(restored.allTime.get('a').coins, 37);
    assert.equal(restored.allTime.get('b').coins, 58);

    const legacy = createMatch();
    restore(legacy, {
      wins: [1, 2],
      allTime: [{ userId: 'old', nickname: 'Cũ', score: 9 }],
    });
    assert.deepEqual(legacy.allTime.get('old'), { userId: 'old', nickname: 'Cũ', score: 9, coins: 0 });
  }

  console.log('PASS match.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
