import assert from 'node:assert/strict';
import {
  donorTier,
  formatCoins,
  raceSplit,
  formatDonorRows,
  createHonorPresenter,
} from '../src/ui/honor.js';

try {
  // Ngưỡng danh hiệu: bậc đầu tiên có min <= xu; 0 hoặc không phải số trả rỗng.
  assert.equal(donorTier(0), '');
  assert.equal(donorTier(1), 'Cổ động viên');
  assert.equal(donorTier(49), 'Cổ động viên');
  assert.equal(donorTier(50), 'Hiệp sĩ');
  assert.equal(donorTier(300), 'Tướng quân');
  assert.equal(donorTier(1000), 'Vua');

  // Xu rút gọn K/M, bỏ phần thập phân .0; giá trị âm hoặc NaN về 0.
  assert.equal(formatCoins(0), '0');
  assert.equal(formatCoins(999), '999');
  assert.equal(formatCoins(1000), '1K');
  assert.equal(formatCoins(1234), '1.2K');
  assert.equal(formatCoins(2500000), '2.5M');
  assert.equal(formatCoins(-5), '0');
  assert.equal(formatCoins(NaN), '0');

  // Tỉ lệ hai phe luôn cộng đủ 100, kẹp mỗi bên trong [8, 92] khi có xu.
  assert.deepEqual(raceSplit(0, 0), { redPct: 50, bluePct: 50, leader: null });
  assert.equal(raceSplit(100, 0).redPct, 92);
  assert.equal(raceSplit(0, 100).bluePct, 92);
  assert.deepEqual(raceSplit(30, 70), { redPct: 30, bluePct: 70, leader: 1 });
  assert.equal(raceSplit(70, 30).redPct + raceSplit(70, 30).bluePct, 100);

  // Bảng nhà tài trợ: cắt tên quá 12 ký tự, tối đa max dòng, hạng 1 là vua.
  const rows = formatDonorRows([
    { nickname: 'MotNicknameRatDai', coins: 1000 },
    { nickname: 'B', coins: 50 },
    { nickname: 'C', coins: 1 },
  ], 2);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].rank, 1);
  assert.equal(rows[0].nickname, 'MotNicknameR…');
  assert.equal(rows[0].coinsText, '1K');
  assert.equal(rows[0].tier, 'Vua');
  assert.equal(rows[0].isKing, true);
  assert.equal(rows[1].isKing, false);

  // Thẻ cảm ơn giữ đủ thời lượng, chỉ lần pull đầu đánh dấu isNew.
  let clock = 100;
  const presenter = createHonorPresenter({ now: () => clock });
  const match = {
    honor: {
      queue: [
        { type: 'thanks', nickname: 'A', team: 0, coins: 10 },
        { type: 'thanks', nickname: 'B', team: 1, coins: 20 },
      ],
    },
  };
  const first = presenter.pull(match);
  assert.equal(first.nickname, 'A');
  assert.equal(first.isNew, true);
  const same = presenter.pull(match);
  assert.equal(same, first);
  assert.equal(same.isNew, false);
  clock += 4;
  const second = presenter.pull(match);
  assert.equal(second.nickname, 'B');
  assert.equal(second.isNew, true);

  // Hàng đợi có cả cảm ơn và vua thì rút vua trước.
  const kingPresenter = createHonorPresenter({ now: () => clock });
  const kingMatch = {
    honor: {
      queue: [
        { type: 'thanks', nickname: 'T', team: 0, coins: 1 },
        { type: 'king', nickname: 'K', team: 1, coins: 1000 },
      ],
    },
  };
  const king = kingPresenter.pull(kingMatch);
  assert.equal(king.type, 'king');
  assert.equal(king.nickname, 'K');
  assert.equal(kingMatch.honor.queue.length, 1);

  // Hàng đợi rỗng không tạo thẻ.
  const emptyPresenter = createHonorPresenter({ now: () => clock });
  assert.equal(emptyPresenter.pull({ honor: { queue: [] } }), null);

  // Thẻ vua hết hạn sau 3.5 giây.
  clock = 0;
  const kingExpiry = createHonorPresenter({ now: () => clock });
  const expiryMatch = { honor: { queue: [{ type: 'king', nickname: 'K', team: 0, coins: 1000 }] } };
  assert.equal(kingExpiry.pull(expiryMatch).type, 'king');
  clock = 3.5;
  assert.equal(kingExpiry.pull({ honor: { queue: [] } }), null);

  console.log('honor.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
