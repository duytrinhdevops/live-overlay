import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createHud,
  formatSlowText,
  formatLeaderboardRows,
  inferFeedKind,
  rankClass,
  trimFeed,
} from '../src/ui/hud.js';

try {
  assert.equal(typeof createHud, 'function');

  // formatLeaderboardRows giữ nguyên thứ tự đầu vào, đánh rank từ 1.
  {
    const players = [
      { userId: 'a', nickname: 'An', score: 5, team: 0 },
      { userId: 'b', nickname: 'Bình', score: 30, team: 1 },
      { userId: 'c', nickname: 'Chi', score: 10, team: 0 },
    ];
    assert.deepEqual(formatLeaderboardRows(players), [
      { rank: 1, nickname: 'An', score: 5, team: 0 },
      { rank: 2, nickname: 'Bình', score: 30, team: 1 },
      { rank: 3, nickname: 'Chi', score: 10, team: 0 },
    ]);
    assert.equal(players.length, 3);
    assert.equal('rank' in players[0], false);
  }

  // Cắt nickname dài đúng 14 ký tự + '…'; tên đúng 14 ký tự giữ nguyên.
  {
    const exact = '12345678901234';
    const long = '12345678901234567890';
    const rows = formatLeaderboardRows([
      { nickname: exact, score: 2, team: 1 },
      { nickname: long, score: 1, team: 0 },
    ]);
    assert.equal(rows[0].nickname, exact);
    assert.equal(rows[1].nickname, '12345678901234…');
  }

  // max mặc định 10; max tuỳ chọn giới hạn số dòng.
  {
    const players = Array.from({ length: 12 }, (_, i) => ({
      nickname: `Người ${i + 1}`,
      score: i + 1,
      team: i % 2,
    }));
    const top = formatLeaderboardRows(players);
    assert.equal(top.length, 10);
    assert.equal(top[0].rank, 1);
    assert.equal(top[9].rank, 10);
    assert.equal(top[9].nickname, 'Người 10');

    const two = formatLeaderboardRows(players, 2);
    assert.equal(two.length, 2);
    assert.deepEqual(two.map((row) => row.rank), [1, 2]);
    assert.deepEqual(formatLeaderboardRows(players, 0), []);
  }

  // trimFeed trả mảng mới giữ max phần tử cuối, không sửa mảng gốc.
  {
    const original = [1, 2, 3, 4, 5, 6, 7];
    const trimmed = trimFeed(original, 3);
    assert.deepEqual(trimmed, [5, 6, 7]);
    assert.deepEqual(original, [1, 2, 3, 4, 5, 6, 7]);
    assert.notEqual(trimmed, original);

    assert.deepEqual(trimFeed(original), [2, 3, 4, 5, 6, 7]);
    const copy = trimFeed([1, 2, 3]);
    assert.deepEqual(copy, [1, 2, 3]);
    assert.notEqual(copy, original);
    assert.deepEqual(trimFeed([], 6), []);
    assert.deepEqual(trimFeed(original, 0), []);
  }

  // inferFeedKind: ưu tiên kind có sẵn; thiếu thì suy từ text.
  {
    assert.equal(inferFeedKind({ kind: 'gift', text: 'An thả tim +2 lính' }), 'gift');
    assert.equal(inferFeedKind({ kind: 'share', text: 'An theo dõi' }), 'share');
    assert.equal(inferFeedKind({ text: 'An thả tim +3 lính' }), 'like');
    assert.equal(inferFeedKind({ text: 'An tặng Hoa hồng → 3 Lính' }), 'gift');
    assert.equal(inferFeedKind({ text: 'An vào phe Đỏ' }), 'join');
    assert.equal(inferFeedKind({ text: 'An gọi mưa thiên thạch!' }), 'skill');
    assert.equal(inferFeedKind({ text: 'An hồi máu căn cứ!' }), 'skill');
    assert.equal(inferFeedKind({ text: 'An kích hoạt cuồng nộ!' }), 'skill');
    assert.equal(inferFeedKind({ text: 'An theo dõi +2 lính' }), 'follow');
    assert.equal(inferFeedKind({ text: 'An chia sẻ +2 lính' }), 'follow');
    assert.equal(inferFeedKind({}), 'follow');
    assert.equal(inferFeedKind(null), 'follow');
  }

  // rankClass: chỉ hạng 1-3 có huy chương.
  {
    assert.equal(rankClass(1), 'hud__rank--gold');
    assert.equal(rankClass(2), 'hud__rank--silver');
    assert.equal(rankClass(3), 'hud__rank--bronze');
    assert.equal(rankClass(0), '');
    assert.equal(rankClass(4), '');
    assert.equal(rankClass(10), '');
    assert.equal(rankClass(null), '');
    assert.equal(rankClass(undefined), '');
  }

  // formatSlowText: rỗng khi hết thời gian, còn lại làm tròn lên.
  {
    assert.equal(formatSlowText(0), '');
    assert.equal(formatSlowText(-1), '');
    assert.equal(formatSlowText(0.2), 'CHẬM 1s');
    assert.equal(formatSlowText(7.3), 'CHẬM 8s');
  }

  // An toàn DOM: chỉ gán chữ bằng textContent, không dùng API chèn chuỗi đánh dấu.
  {
    const source = readFileSync(new URL('../src/ui/hud.js', import.meta.url), 'utf8');
    assert.equal(source.includes('innerHTML'), false);
    assert.equal(source.includes('insertAdjacentHTML'), false);
    for (const token of [
      'hud__honor',
      'hud__donor',
      'hud__race',
      'hud__card',
      'hud__banner-mvp',
      'onHonor',
      'createHonorPresenter',
      'hud__slow',
      'slowUntil',
    ]) {
      assert.equal(source.includes(token), true);
    }
  }

  console.log('PASS hud.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
