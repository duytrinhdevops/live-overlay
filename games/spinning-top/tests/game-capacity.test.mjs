// Giới hạn MAX_TOPS con quay mỗi ván; người đến sau lúc sảnh đầy xếp hàng sang ván kế tiếp.
import assert from 'node:assert/strict';
import { createGame } from '../src/core/game.js';
import { MAX_TOPS } from '../src/core/config.js';

assert.equal(MAX_TOPS, 10, 'giới hạn 10 con quay');
function lcg(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const DT = 1 / 60;
const join = (game, id) => game.act({ type: 'join', userId: id, name: id, avatarUrl: '' });

const game = createGame({ rng: lcg(77) });
const ids = Array.from({ length: MAX_TOPS + 5 }, (_, i) => 'u' + i);
for (const id of ids) join(game, id);
join(game, 'u0'); // trùng: bỏ qua
let snap = game.snapshot();
assert.equal(snap.phase, 'countdown');
assert.equal(snap.tops.length, MAX_TOPS, 'sảnh chỉ nhận MAX_TOPS người');
assert.deepEqual(snap.tops.map((t) => t.userId), ids.slice(0, MAX_TOPS), 'người đến trước được vào');

// Vào trận vẫn chỉ MAX_TOPS (không có bot thừa vì đã đủ)
for (let f = 0; snap.phase !== 'battle' && f < 3000; f++) { game.update(DT); snap = game.snapshot(); }
assert.equal(snap.phase, 'battle');
assert.equal(snap.tops.length, MAX_TOPS);
assert.ok(snap.tops.every((t) => !t.isBot), 'đủ người thật thì không thêm bot');

// Đánh hết ván: 5 người xếp hàng được đưa vào ván kế tiếp
for (let f = 0; snap.phase !== 'results' && f < 60 * 120; f++) { game.update(DT); snap = game.snapshot(); }
assert.equal(snap.phase, 'results');
for (let f = 0; snap.phase === 'results' && f < 60 * 20; f++) { game.update(DT); snap = game.snapshot(); }
assert.ok(snap.phase === 'countdown' || snap.phase === 'lobby', `sau results: ${snap.phase}`);
assert.equal(snap.phase, 'countdown', 'có hàng chờ nên vào thẳng đăng ký ván mới');
const next = snap.tops.map((t) => t.userId);
for (const id of ids.slice(MAX_TOPS)) assert.ok(next.includes(id), `${id} đã xếp hàng phải vào ván kế tiếp`);
assert.equal(snap.tops.length, 5, 'ván mới chỉ gồm những người từng xếp hàng');
console.log('game-capacity ok');
