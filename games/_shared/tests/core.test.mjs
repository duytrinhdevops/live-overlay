import assert from 'node:assert/strict';
import { createRng, hashString } from '../rng.js';
import { EVENT_TYPES, normalizeEvent, normalizeText, parseCommand } from '../events.js';

const take = (rng, count) => Array.from({ length: count }, () => rng.next());

try {
  // RNG: cùng seed phải cho cùng dãy; seed khác hoặc seed chuỗi đều xác định.
  assert.deepEqual(take(createRng(12345), 30), take(createRng(12345), 30));
  assert.deepEqual(take(createRng('abc'), 30), take(createRng(hashString('abc')), 30));
  assert.notDeepEqual(take(createRng(12345), 30), take(createRng(12346), 30));
  assert.notDeepEqual(take(createRng('abc'), 30), take(createRng('abd'), 30));

  const unitRng = createRng(42);
  for (let index = 0; index < 1000; index += 1) {
    const value = unitRng.next();
    assert.ok(value >= 0 && value < 1, `next() phải nằm trong [0,1), nhận ${value}`);
  }

  const floatRng = createRng(7);
  for (let index = 0; index < 1000; index += 1) {
    const value = floatRng.range(2, 5);
    assert.ok(value >= 2 && value < 5, `range(2,5) phải nằm trong [2,5), nhận ${value}`);
  }

  const intRng = createRng(99);
  const seen = new Set();
  for (let index = 0; index < 2000; index += 1) {
    const value = intRng.int(1, 3);
    assert.ok(Number.isInteger(value), `int(1,3) phải là số nguyên, nhận ${value}`);
    assert.ok(value >= 1 && value <= 3, `int(1,3) phải nằm trong [1,3], nhận ${value}`);
    seen.add(value);
  }
  assert.deepEqual([...seen].sort(), [1, 2, 3], 'int(1,3) phải xuất hiện đủ hai đầu');
  assert.equal(createRng(1).int(5, 5), 5, 'int(5,5) phải trả đúng 5');

  const pickRng = createRng('pick');
  assert.equal(pickRng.pick([]), undefined, 'pick mảng rỗng phải trả undefined');
  const values = ['a', 'b', 'c'];
  const picked = new Set();
  for (let index = 0; index < 200; index += 1) {
    const value = pickRng.pick(values);
    assert.ok(values.includes(value));
    picked.add(value);
  }
  assert.deepEqual([...picked].sort(), ['a', 'b', 'c']);

  const chanceRng = createRng(11);
  let hits = 0;
  for (let index = 0; index < 300; index += 1) {
    assert.equal(typeof chanceRng.chance(0.5), 'boolean');
    if (chanceRng.chance(0.5)) hits += 1;
  }
  assert.ok(hits > 0 && hits < 300);
  assert.equal(chanceRng.chance(0), false);
  assert.equal(chanceRng.chance(1), true);

  // FNV-1a 32-bit: ổn định, trả uint32 và khớp vector chuẩn.
  assert.equal(hashString('abc'), hashString('abc'));
  assert.equal(hashString(''), 0x811c9dc5);
  assert.equal(hashString('abc'), 0x1a47e90b);
  assert.ok(hashString('Trụ Đỏ') >= 0 && hashString('Trụ Đỏ') <= 0xffffffff);
  assert.notEqual(hashString('abc'), hashString('abd'));

  // Sự kiện chuẩn: sao chép đúng hành vi hub.
  assert.deepEqual(EVENT_TYPES, ['chat', 'like', 'gift', 'follow', 'share', 'join']);
  assert.equal(normalizeEvent(null), null);
  assert.equal(normalizeEvent([]), null);
  assert.equal(normalizeEvent({ type: 'unknown', nickname: 'An' }), null);

  assert.deepEqual(
    normalizeEvent({ type: 'chat', userId: 42, nickname: '  An  ', text: 'xin chào' }),
    { type: 'chat', userId: '42', nickname: 'An', text: 'xin chào' },
  );
  assert.equal(normalizeEvent({ type: 'chat', nickname: '   ', text: 'hi' }).nickname, 'Ẩn danh');
  assert.equal(normalizeEvent({ type: 'chat', nickname: '', text: 'hi' }).nickname, 'Ẩn danh');
  assert.equal(normalizeEvent({ type: 'chat', nickname: 'a'.repeat(30), text: 'hi' }).nickname, 'a'.repeat(24));
  assert.equal(normalizeEvent({ type: 'chat', nickname: 'An', text: 'b'.repeat(150) }).text.length, 100);

  assert.deepEqual(
    normalizeEvent({ type: 'like', userId: 'u1', nickname: 'An', likeCount: 0 }),
    { type: 'like', userId: 'u1', nickname: 'An', likeCount: 1 },
  );
  assert.equal(normalizeEvent({ type: 'like', nickname: 'An', likeCount: 999 }).likeCount, 100);
  assert.equal(normalizeEvent({ type: 'like', nickname: 'An', likeCount: 'x' }).likeCount, 1);

  assert.deepEqual(
    normalizeEvent({ type: 'gift', nickname: 'An', giftName: 'Hoa', giftId: 'rose_1', coins: 0 }),
    { type: 'gift', userId: '', nickname: 'An', giftName: 'Hoa', coins: 1, giftId: 'rose_1' },
  );
  assert.equal(normalizeEvent({ type: 'gift', nickname: 'An', giftId: 'rose_1', coins: 999999 }).coins, 100000);
  assert.equal(normalizeEvent({ type: 'gift', nickname: 'An', giftId: 123 }).giftId, '123');

  const unsafeGift = normalizeEvent({ type: 'gift', nickname: 'An', giftId: '<bad>' });
  assert.equal('giftId' in unsafeGift, false, 'giftId không an toàn phải bị bỏ');
  assert.equal('giftId' in normalizeEvent({ type: 'gift', nickname: 'An', giftId: 'a'.repeat(21) }), false);
  assert.equal('giftId' in normalizeEvent({ type: 'gift', nickname: 'An', giftId: 'bad space' }), false);
  assert.equal('giftId' in normalizeEvent({ type: 'chat', nickname: 'An', giftId: 'rose_1' }), false);

  // Chuẩn hoá chữ và lệnh.
  assert.equal(normalizeText('Trụ  Đỏ!'), 'tru do');
  assert.equal(normalizeText('  ĐỎ   Xanh!! '), 'do xanh');
  assert.equal(normalizeText('phe1!'), 'phe1');
  assert.deepEqual(parseCommand('!Trụ 3'), { cmd: 'tru', args: ['3'] });
  assert.deepEqual(parseCommand('/BOM'), { cmd: 'bom', args: [] });
  assert.deepEqual(parseCommand('Cung'), { cmd: 'cung', args: [] });
  assert.deepEqual(parseCommand('  /Trụ   Đỏ   3 '), { cmd: 'tru', args: ['do', '3'] });
  assert.equal(parseCommand('   '), null);
  assert.equal(parseCommand(5), null);
  assert.equal(parseCommand(null), null);
  assert.equal(parseCommand('!'), null);

  console.log('PASS games/_shared/tests/core.test.mjs');
} catch (error) {
  console.error('FAIL games/_shared/tests/core.test.mjs');
  console.error(error);
  process.exit(1);
}
