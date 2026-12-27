import assert from 'node:assert/strict';
import { toGameEvent, connectWebSocket } from '../web/src/live/WebSocketAdapter.js';

const gift = toGameEvent({ type: 'gift', nickname: 'An', giftName: 'Rose', coins: 5 });
assert.deepEqual(gift, { type: 'gift', user: 'An', giftName: 'Rose', coins: 5, count: 1, text: '' });
assert.equal(toGameEvent({ type: 'like', likeCount: 15 }).count, 15);
assert.equal(toGameEvent({ type: 'join' }).type, 'chat');
assert.equal(toGameEvent(null), null);

// Chỉ nhận sự kiện từ đúng khung cha.
const parent = {};
let listener = null;
globalThis.window = { parent, addEventListener: (_t, fn) => { listener = fn; }, removeEventListener: () => { listener = null; } };
const got = [];
const conn = connectWebSocket('host', { emit: (e) => got.push(e) }, () => {});
listener({ source: {}, data: { dt: 'event', event: { type: 'follow' } } });
listener({ source: parent, data: { dt: 'event', event: { type: 'follow' } } });
assert.equal(got.length, 1);
conn.close();
assert.equal(listener, null);
