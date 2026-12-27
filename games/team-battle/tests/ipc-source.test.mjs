import assert from 'node:assert/strict';
import { createIpcSource } from '../src/events/ipc-source.js';

// API giả mô phỏng window.teamBattle để test thuần Node, không cần Electron.
function createFakeApi() {
  const state = {
    eventHandlers: [],
    statusHandlers: [],
    eventUnsubscribes: 0,
    statusUnsubscribes: 0,
    connectCalls: [],
    disconnectCalls: 0,
    connectResult: { ok: true },
    connectError: null,
    disconnectError: null,
    subscribeEventError: null,
    subscribeStatusError: null,
  };

  const api = {
    onTikTokEvent(cb) {
      if (state.subscribeEventError) throw state.subscribeEventError;
      state.eventHandlers.push(cb);
      return () => {
        state.eventUnsubscribes += 1;
        state.eventHandlers = state.eventHandlers.filter((item) => item !== cb);
      };
    },
    onTikTokStatus(cb) {
      if (state.subscribeStatusError) throw state.subscribeStatusError;
      state.statusHandlers.push(cb);
      return () => {
        state.statusUnsubscribes += 1;
        state.statusHandlers = state.statusHandlers.filter((item) => item !== cb);
      };
    },
    async connectTikTok(username) {
      state.connectCalls.push(username);
      if (state.connectError) throw state.connectError;
      return state.connectResult;
    },
    async disconnectTikTok() {
      state.disconnectCalls += 1;
      if (state.disconnectError) throw state.disconnectError;
    },
  };

  return { api, state };
}

try {
  // 1) Sự kiện hợp lệ được chuẩn hoá rồi chuyển tới cb; rác bị loại.
  {
    const { api, state } = createFakeApi();
    const source = createIpcSource(api, { username: 'nguoi_dung' });
    const events = [];
    source.onEvent((event) => events.push(event));

    await source.start();
    assert.deepEqual(state.connectCalls, ['nguoi_dung'], 'connectTikTok phải nhận username');
    assert.equal(state.eventHandlers.length, 1, 'phải đăng ký đúng một listener sự kiện');

    const handler = state.eventHandlers[0];
    handler({
      type: 'chat',
      userId: 987654,
      nickname: '  An  ',
      text: 'xin chào',
    });
    assert.equal(events.length, 1);
    assert.deepEqual(events[0], {
      type: 'chat',
      userId: '987654',
      nickname: 'An',
      text: 'xin chào',
    });

    // Like quá lớn bị kẹp theo normalizeEvent.
    handler({ type: 'like', userId: 'u2', nickname: 'Bình', likeCount: 999 });
    assert.equal(events.length, 2);
    assert.equal(events[1].likeCount, 100);

    // Loại rác: type lạ, null, undefined, mảng.
    handler({ type: 'unknown', userId: 'u3', nickname: 'Lạ' });
    handler(null);
    handler(undefined);
    handler([]);
    assert.equal(events.length, 2, 'sự kiện rác không được phát ra');

    await source.stop();
  }

  // 2) Trạng thái 'connected' được chuyển nguyên vẹn tới cbStatus.
  {
    const { api, state } = createFakeApi();
    const source = createIpcSource(api, { username: 'abc' });
    const statuses = [];
    source.onStatus((status) => statuses.push(status));

    await source.start();
    state.statusHandlers[0]({ state: 'connected', message: 'ok' });
    assert.deepEqual(statuses, [{ state: 'connected', message: 'ok' }]);

    await source.stop();
  }

  // 3) stop() gọi unsubscribe của cả hai kênh và disconnectTikTok.
  {
    const { api, state } = createFakeApi();
    const source = createIpcSource(api, { username: 'abc' });
    await source.start();
    assert.equal(state.eventUnsubscribes, 0);
    assert.equal(state.statusUnsubscribes, 0);
    assert.equal(state.disconnectCalls, 0);

    await source.stop();
    assert.equal(state.eventUnsubscribes, 1, 'phải huỷ đăng ký sự kiện');
    assert.equal(state.statusUnsubscribes, 1, 'phải huỷ đăng ký trạng thái');
    assert.equal(state.disconnectCalls, 1, 'phải gọi disconnectTikTok');
    assert.equal(state.eventHandlers.length, 0);
    assert.equal(state.statusHandlers.length, 0);
  }

  // 4) start() lần hai khi đã chạy bị bỏ qua.
  {
    const { api, state } = createFakeApi();
    const source = createIpcSource(api, { username: 'abc' });
    await source.start();
    await source.start();
    assert.equal(state.connectCalls.length, 1, 'không gọi connect lần hai');
    assert.equal(state.eventHandlers.length, 1, 'không đăng ký trùng listener');
    assert.equal(state.statusHandlers.length, 1);
    await source.stop();
  }

  // 5) connectTikTok trả {ok:false, error:'x'} -> cbStatus nhận trạng thái error 'x'.
  {
    const { api, state } = createFakeApi();
    state.connectResult = { ok: false, error: 'x' };
    const source = createIpcSource(api, { username: 'abc' });
    const statuses = [];
    source.onStatus((status) => statuses.push(status));

    await source.start();
    assert.deepEqual(statuses, [{ state: 'error', message: 'x' }]);
    await source.stop();
  }

  // 6) API ném lỗi (connect, đăng ký, disconnect) không văng ra ngoài,
  //    đồng thời báo trạng thái 'error'.
  {
    const { api, state } = createFakeApi();
    state.connectError = new Error('mất mạng');
    const source = createIpcSource(api, { username: 'abc' });
    const statuses = [];
    source.onStatus((status) => statuses.push(status));

    await source.start(); // không được reject
    assert.equal(statuses.length, 1);
    assert.equal(statuses[0].state, 'error');
    assert.equal(statuses[0].message, 'mất mạng');
    await source.stop();
  }

  {
    const { api, state } = createFakeApi();
    state.subscribeEventError = new Error('ipc hỏng');
    const source = createIpcSource(api, { username: 'abc' });
    const statuses = [];
    source.onStatus((status) => statuses.push(status));

    await source.start(); // không được ném/reject
    assert.equal(statuses.length, 1);
    assert.equal(statuses[0].state, 'error');
    assert.equal(statuses[0].message, 'ipc hỏng');
    assert.equal(state.connectCalls.length, 0);
    await source.stop();
  }

  {
    const { api, state } = createFakeApi();
    state.subscribeStatusError = new Error('kênh trạng thái hỏng');
    const source = createIpcSource(api, { username: 'abc' });
    const statuses = [];
    source.onStatus((status) => statuses.push(status));

    await source.start();
    assert.equal(statuses.length, 1);
    assert.equal(statuses[0].state, 'error');
    assert.equal(statuses[0].message, 'kênh trạng thái hỏng');
    assert.equal(state.connectCalls.length, 0);
    await source.stop();
    assert.equal(state.eventUnsubscribes, 1, 'stop vẫn dọn listener đã đăng ký');
  }

  {
    const { api, state } = createFakeApi();
    state.disconnectError = new Error('ngắt lỗi');
    const source = createIpcSource(api, { username: 'abc' });
    const statuses = [];
    source.onStatus((status) => statuses.push(status));
    await source.start();

    await source.stop(); // không được reject
    assert.equal(statuses.length, 1);
    assert.equal(statuses[0].state, 'error');
    assert.equal(statuses[0].message, 'ngắt lỗi');
  }

  // 7) Không truyền username -> connectTikTok nhận undefined.
  {
    const { api, state } = createFakeApi();
    const source = createIpcSource(api);
    await source.start();
    assert.deepEqual(state.connectCalls, [undefined]);
    await source.stop();
  }

  console.log('PASS tests/ipc-source.test.mjs');
} catch (error) {
  console.error('FAIL tests/ipc-source.test.mjs');
  console.error(error);
  process.exit(1);
}
