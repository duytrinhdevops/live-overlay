import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createTikTokBridge } from '../electron/tiktok-bridge.js';

// Kết nối giả mô phỏng .on/.connect/.disconnect của TikTokLiveConnection, không cần mạng.
class FakeConnection extends EventEmitter {
  constructor(behavior = {}) {
    super();
    this.behavior = behavior;
    this.username = null;
    this.connectCalls = 0;
    this.disconnectCalls = 0;
  }

  async connect() {
    this.connectCalls += 1;
    if (this.behavior.connectError) throw this.behavior.connectError;
    return { isConnected: true, roomId: 'room-1' };
  }

  async disconnect() {
    this.disconnectCalls += 1;
    if (this.behavior.disconnectError) throw this.behavior.disconnectError;
  }
}

function createHarness(behavior = {}) {
  const events = [];
  const statuses = [];
  const connections = [];
  const connectionFactory = (username) => {
    const connection = new FakeConnection(behavior);
    connection.username = username;
    connections.push(connection);
    return connection;
  };
  const bridge = createTikTokBridge({
    onEvent: (event) => events.push(event),
    onStatus: (status) => statuses.push(status),
    connectionFactory,
  });
  return { bridge, events, statuses, connections };
}

try {
  // 1) chat/like/gift/follow/share/member ánh xạ đúng Event chuẩn hoá (cả dạng proto v3 lẫn dạng cũ).
  {
    const { bridge, events, statuses, connections } = createHarness();
    const result = await bridge.connect('nguoi_dung');
    assert.deepEqual(result, { ok: true });
    assert.deepEqual(statuses, [{ state: 'connecting' }, { state: 'connected' }]);
    assert.equal(connections.length, 1);
    const conn = connections[0];
    assert.equal(conn.username, 'nguoi_dung');

    // Chat proto v3 thật của thư viện 2.6.0: user.id/idStr/displayId/nickname + content.
    conn.emit('chat', {
      user: { id: '101', idStr: '101', displayId: 'user_a', nickname: 'An' },
      content: 'xin chào đỏ',
    });
    assert.deepEqual(events[0], {
      type: 'chat',
      userId: '101',
      nickname: 'An',
      text: 'xin chào đỏ',
    });

    // Chat dạng cũ: user.userId/uniqueId/nickname + comment.
    conn.emit('chat', {
      user: { userId: 202, uniqueId: 'user_b', nickname: 'Bình' },
      comment: 'xanh',
    });
    assert.deepEqual(events[1], {
      type: 'chat',
      userId: '202',
      nickname: 'Bình',
      text: 'xanh',
    });

    // Like: proto v3 dùng count; dạng cũ dùng likeCount.
    conn.emit('like', { user: { id: '303', nickname: 'Cường' }, count: 25 });
    conn.emit('like', { user: { userId: '404', nickname: 'Dung' }, likeCount: 7 });
    assert.deepEqual(events[2], { type: 'like', userId: '303', nickname: 'Cường', likeCount: 25 });
    assert.deepEqual(events[3], { type: 'like', userId: '404', nickname: 'Dung', likeCount: 7 });

    // Gift không streak dạng cũ giftDetails.
    conn.emit('gift', {
      user: { userId: '505', nickname: 'Em' },
      giftDetails: { giftName: 'Hoa hồng', diamondCount: 5, giftType: 0 },
      repeatCount: 2,
      repeatEnd: false,
    });
    assert.deepEqual(events[4], {
      type: 'gift',
      userId: '505',
      nickname: 'Em',
      giftName: 'Hoa hồng',
      coins: 10,
    });

    // Gift không streak proto v3: gift.name/diamondCount/type.
    conn.emit('gift', {
      user: { id: '606', nickname: 'Phúc' },
      gift: { name: 'Sư tử', diamondCount: 10, type: 0 },
      repeatCount: 1,
      repeatEnd: 0,
    });
    assert.deepEqual(events[5], {
      type: 'gift',
      userId: '606',
      nickname: 'Phúc',
      giftName: 'Sư tử',
      coins: 10,
    });

    // follow/share/member -> type chuẩn hoá.
    conn.emit('follow', { user: { id: '707', nickname: 'Giang' } });
    conn.emit('share', { user: { id: '808', nickname: 'Hạnh' } });
    conn.emit('member', { user: { id: '909', nickname: 'Inh' }, memberCount: 3 });
    assert.deepEqual(events[6], { type: 'follow', userId: '707', nickname: 'Giang' });
    assert.deepEqual(events[7], { type: 'share', userId: '808', nickname: 'Hạnh' });
    assert.deepEqual(events[8], { type: 'join', userId: '909', nickname: 'Inh' });

    // Sự kiện social vẫn phân biệt follow/share; social lạ bị bỏ.
    conn.emit('social', {
      user: { id: '1001', nickname: 'Kim' },
      common: { displayText: { key: 'ttlive_follow_notice' } },
    });
    conn.emit('social', {
      user: { id: '1002', nickname: 'Lan' },
      displayType: 'share_popup',
    });
    conn.emit('social', { user: { id: '1003', nickname: 'Minh' }, action: 'unknown' });
    assert.deepEqual(events[9], { type: 'follow', userId: '1001', nickname: 'Kim' });
    assert.deepEqual(events[10], { type: 'share', userId: '1002', nickname: 'Lan' });
    assert.equal(events.length, 11);

    await bridge.disconnect();
  }

  // 2) Quà streak (giftType === 1) chỉ phát khi repeatEnd; coins = diamondCount * repeatCount.
  {
    const { bridge, events, connections } = createHarness();
    await bridge.connect('live_user');
    const conn = connections[0];

    conn.emit('gift', {
      user: { userId: '1', nickname: 'A' },
      giftDetails: { giftName: 'Hoa', diamondCount: 1, giftType: 1 },
      repeatCount: 1,
      repeatEnd: false,
    });
    conn.emit('gift', {
      user: { id: '2', nickname: 'B' },
      gift: { name: 'Hoa', diamondCount: 1, type: 1 },
      repeatCount: 2,
      repeatEnd: 0,
    });
    assert.equal(events.length, 0, 'streak chưa kết thúc không được phát');

    conn.emit('gift', {
      user: { userId: '3', nickname: 'C' },
      giftDetails: { giftName: 'Hoa', diamondCount: 1, giftType: 1 },
      repeatCount: 5,
      repeatEnd: true,
    });
    assert.deepEqual(events[0], {
      type: 'gift',
      userId: '3',
      nickname: 'C',
      giftName: 'Hoa',
      coins: 5,
    });

    conn.emit('gift', {
      user: { id: '4', nickname: 'D' },
      gift: { name: 'Hoa', diamondCount: 2, type: 1 },
      repeatCount: 4,
      repeatEnd: 1,
    });
    assert.deepEqual(events[1], {
      type: 'gift',
      userId: '4',
      nickname: 'D',
      giftName: 'Hoa',
      coins: 8,
    });

    // Quà thường phát ngay dù repeatEnd false.
    conn.emit('gift', {
      user: { userId: '5', nickname: 'E' },
      giftDetails: { giftName: 'Kẹo', diamondCount: 3, giftType: 0 },
      repeatCount: 1,
      repeatEnd: false,
    });
    assert.equal(events.length, 3);
    assert.equal(events[2].coins, 3);

    await bridge.disconnect();
  }

  // 3) connect lỗi -> { ok:false, error } + status 'error' với thông điệp tiếng Việt thân thiện.
  {
    const { bridge, events, statuses, connections } = createHarness({
      connectError: new Error("The requested user isn't online :("),
    });
    const result = await bridge.connect('nguoi_an');
    assert.equal(result.ok, false);
    assert.equal(typeof result.error, 'string');
    assert.ok(result.error.length > 0);
    assert.match(result.error, /tìm thấy|live/i);
    assert.deepEqual(statuses, [
      { state: 'connecting' },
      { state: 'error', message: result.error },
    ]);
    assert.equal(events.length, 0);
    assert.equal(connections[0].connectCalls, 1);
  }

  {
    const cases = [
      { error: new Error('InvalidUniqueIdError: Missing or invalid username'), pattern: /tìm thấy|live/i },
      { error: new Error('User is offline'), pattern: /tìm thấy|live/i },
      { error: new Error('Request blocked by sign server (403 Forbidden)'), pattern: /chặn|ký/i },
      { error: new Error('SignAPIError: SIGN_NOT_200'), pattern: /chặn|ký/i },
      { error: new Error('getaddrinfo ENOTFOUND api.tiktok.com'), pattern: /mạng/i },
      { error: new Error('connect ETIMEDOUT'), pattern: /mạng/i },
      { error: new Error('không tìm thấy tài khoản'), pattern: /tìm thấy|live/i },
      { error: new Error('bị chặn ký thất bại'), pattern: /chặn|ký/i },
      { error: new Error('mất mạng rồi'), pattern: /mạng/i },
    ];
    for (const { error, pattern } of cases) {
      const { bridge, statuses } = createHarness({ connectError: error });
      const result = await bridge.connect('user_x');
      assert.equal(result.ok, false);
      assert.match(result.error, pattern, `thông điệp lỗi cho: ${error.message}`);
      assert.deepEqual(statuses.at(-1), { state: 'error', message: result.error });
    }
  }

  // Factory ném lỗi (vd không tải được thư viện) cũng không văng ra ngoài.
  {
    const events = [];
    const statuses = [];
    let factoryCalls = 0;
    const bridge = createTikTokBridge({
      onEvent: (event) => events.push(event),
      onStatus: (status) => statuses.push(status),
      connectionFactory: async () => {
        factoryCalls += 1;
        throw new Error('network down');
      },
    });
    const result = await bridge.connect('abc');
    assert.equal(factoryCalls, 1);
    assert.equal(result.ok, false);
    assert.match(result.error, /mạng/i);
    assert.equal(statuses[0].state, 'connecting');
    assert.equal(statuses[1].state, 'error');
    assert.equal(events.length, 0);
  }

  // 4) Sự kiện error/disconnected từ kết nối; sau khi rớt thì sự kiện cũ bị bỏ.
  {
    const { bridge, events, statuses, connections } = createHarness();
    await bridge.connect('abc');
    const conn = connections[0];

    conn.emit('error', {
      info: 'WebSocket Error after connecting',
      exception: new Error('read ECONNRESET'),
    });
    assert.equal(statuses.at(-1).state, 'error');
    assert.match(statuses.at(-1).message, /mạng/i);

    conn.emit('disconnected', { code: 1006, reason: 'lost' });
    assert.deepEqual(statuses.at(-1), { state: 'disconnected' });
    assert.equal(conn.disconnectCalls, 0, 'kết nối tự rớt không cần gọi disconnect thêm');

    const statusCount = statuses.length;
    conn.emit('chat', { user: { id: '1', nickname: 'A' }, content: 'sau khi rớt' });
    assert.equal(statuses.length, statusCount);
    assert.equal(events.length, 0);
  }

  // 5) disconnect -> status 'disconnected' + gọi disconnect của kết nối; lỗi ngắt không văng ra.
  {
    const { bridge, events, statuses, connections } = createHarness();
    await bridge.connect('abc');
    const conn = connections[0];

    await bridge.disconnect();
    assert.equal(conn.disconnectCalls, 1);
    assert.deepEqual(statuses.at(-1), { state: 'disconnected' });

    await bridge.disconnect();
    assert.equal(conn.disconnectCalls, 1, 'không ngắt lại kết nối đã đóng');
    assert.equal(statuses.filter((status) => status.state === 'disconnected').length, 1);

    conn.emit('chat', { user: { id: '1', nickname: 'A' }, content: 'sau khi ngắt' });
    assert.equal(events.length, 0);
  }

  {
    const { bridge, statuses, connections } = createHarness({
      disconnectError: new Error('ngắt lỗi'),
    });
    await bridge.connect('abc');
    await bridge.disconnect();
    assert.equal(connections[0].disconnectCalls, 1);
    assert.deepEqual(statuses.at(-1), { state: 'disconnected' });
  }

  // 6) connect hai lần ngắt kết nối đầu; sự kiện của kết nối cũ bị bỏ qua.
  {
    const { bridge, events, statuses, connections } = createHarness();
    await bridge.connect('lan1');
    await bridge.connect('lan2');
    assert.equal(connections.length, 2);
    assert.equal(connections[0].disconnectCalls, 1, 'phải ngắt kết nối đầu');
    assert.equal(connections[1].connectCalls, 1);
    assert.equal(connections[0].username, 'lan1');
    assert.equal(connections[1].username, 'lan2');
    assert.deepEqual(statuses.map((status) => status.state), [
      'connecting',
      'connected',
      'disconnected',
      'connecting',
      'connected',
    ]);

    connections[0].emit('chat', { user: { id: '1', nickname: 'A' }, content: 'cũ' });
    connections[1].emit('chat', { user: { id: '2', nickname: 'B' }, content: 'mới' });
    assert.equal(events.length, 1);
    assert.equal(events[0].text, 'mới');
    await bridge.disconnect();
  }

  // 7) Dữ liệu thiếu trường / sai dạng không ném lỗi.
  {
    const { bridge, events, connections } = createHarness();
    await bridge.connect('abc');
    const conn = connections[0];

    conn.emit('chat');
    conn.emit('chat', null);
    conn.emit('chat', {});
    conn.emit('chat', []);
    conn.emit('like');
    conn.emit('like', null);
    conn.emit('gift');
    conn.emit('gift', {});
    conn.emit('member');
    conn.emit('follow', null);
    conn.emit('share', {});
    conn.emit('social', null);
    conn.emit('social', {});
    conn.emit('join', {});

    assert.equal(events.length, 12);
    for (let i = 0; i < 4; i += 1) {
      assert.deepEqual(events[i], { type: 'chat', userId: '', nickname: 'Ẩn danh', text: '' });
    }
    for (let i = 4; i < 6; i += 1) {
      assert.deepEqual(events[i], { type: 'like', userId: '', nickname: 'Ẩn danh', likeCount: 1 });
    }
    for (let i = 6; i < 8; i += 1) {
      assert.deepEqual(events[i], { type: 'gift', userId: '', nickname: 'Ẩn danh', giftName: '', coins: 1 });
    }
    assert.deepEqual(events[8], { type: 'join', userId: '', nickname: 'Ẩn danh' });
    assert.deepEqual(events[9], { type: 'follow', userId: '', nickname: 'Ẩn danh' });
    assert.deepEqual(events[10], { type: 'share', userId: '', nickname: 'Ẩn danh' });
    assert.deepEqual(events[11], { type: 'join', userId: '', nickname: 'Ẩn danh' });
  }

  // 8) Chống rác: tối đa 200 sự kiện/giây, like bị bỏ trước.
  {
    const { bridge, events, connections } = createHarness();
    await bridge.connect('abc');
    const conn = connections[0];
    for (let i = 0; i < 260; i += 1) {
      conn.emit('like', { user: { id: String(i), nickname: 'A' }, count: 1 });
    }
    assert.equal(events.length, 200, 'tối đa 200 sự kiện/giây; like vượt bị bỏ');
    assert.ok(events.every((event) => event.type === 'like'));
  }

  {
    const { bridge, events, connections } = createHarness();
    await bridge.connect('abc');
    const conn = connections[0];
    for (let i = 0; i < 150; i += 1) {
      conn.emit('chat', { user: { id: 'u', nickname: 'A' }, content: `c${i}` });
    }
    for (let i = 0; i < 100; i += 1) {
      conn.emit('like', { user: { id: 'u', nickname: 'A' }, count: 1 });
    }
    assert.equal(events.length, 200);
    assert.equal(events.filter((event) => event.type === 'chat').length, 150);
    assert.equal(events.filter((event) => event.type === 'like').length, 50);
  }

  // 9) disconnect khi connect còn đang chờ: gọi disconnect kết nối, không phát 'connected' muộn.
  {
    const connection = new FakeConnection();
    let resolveConnect;
    let disconnectCalls = 0;
    connection.connect = () => new Promise((resolve) => { resolveConnect = resolve; });
    connection.disconnect = async () => { disconnectCalls += 1; };
    const statuses = [];
    const bridge = createTikTokBridge({
      onEvent: () => {},
      onStatus: (status) => statuses.push(status),
      connectionFactory: () => connection,
    });

    const connectPromise = bridge.connect('abc');
    await new Promise((resolve) => setImmediate(resolve));
    await bridge.disconnect();
    assert.equal(disconnectCalls, 1);
    assert.equal(statuses.at(-1).state, 'disconnected');

    resolveConnect({ isConnected: true });
    const result = await connectPromise;
    assert.equal(result.ok, false);
    assert.ok(!statuses.some((status) => status.state === 'connected'));
  }

  // 10) Không ghi username/nickname ra console.
  {
    const original = { log: console.log, warn: console.warn, error: console.error };
    const logged = [];
    const capture = (...args) => logged.push(args.map((arg) => String(arg)).join(' '));
    console.log = capture;
    console.warn = capture;
    console.error = capture;
    try {
      const { bridge, connections } = createHarness();
      await bridge.connect('tai_khoan_bi_mat');
      connections[0].emit('chat', {
        user: { id: '1', nickname: 'Nickname_Bi_Mat' },
        content: 'xin chào',
      });
      connections[0].emit('error', new Error('network ECONNRESET cho tai_khoan_bi_mat'));
      await bridge.disconnect();
    } finally {
      console.log = original.log;
      console.warn = original.warn;
      console.error = original.error;
    }
    const joined = logged.join('\n');
    assert.ok(!joined.includes('tai_khoan_bi_mat'), 'không log username');
    assert.ok(!joined.includes('Nickname_Bi_Mat'), 'không log nickname');
  }

  // 11) Quà lấy giftId từ payload và bỏ chuỗi rỗng khi chuẩn hoá.
  {
    const { bridge, events, connections } = createHarness();
    await bridge.connect('gift_user');
    const conn = connections[0];

    conn.emit('gift', {
      giftId: 5487,
      giftName: 'Finger Heart',
      diamondCount: 5,
      repeatCount: 1,
      repeatEnd: true,
      user: { id: '1201', nickname: 'Mai' },
    });
    assert.equal(events[0].giftId, '5487');

    conn.emit('gift', {
      user: { id: '1202', nickname: 'Nam' },
      gift: { id: 8635, name: 'Okay', diamondCount: 5, type: 0 },
      repeatCount: 1,
      repeatEnd: true,
    });
    assert.equal(events[1].giftId, '8635');

    conn.emit('gift', {
      user: { id: '1203', nickname: 'Lan' },
      giftName: 'Rose',
      diamondCount: 1,
      repeatCount: 1,
      repeatEnd: true,
    });
    assert.equal(events[2].giftId, undefined);
    assert.equal('giftId' in events[2], false);

    await bridge.disconnect();
  }

  console.log('PASS tests/bridge.test.mjs');
} catch (error) {
  console.error('FAIL tests/bridge.test.mjs');
  console.error(error);
  process.exit(1);
}
