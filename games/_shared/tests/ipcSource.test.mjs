import assert from 'node:assert/strict';
import { createIpcSource } from '../ipcSource.js';

// Bridge giả ghi lại mọi lời gọi IPC để test thuần Node, không cần Electron.
function createFakeBridge() {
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

  const bridge = {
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

  return { bridge, state };
}

try {
  // Sự kiện hợp lệ được chuẩn hoá rồi phát tới onEvent; sự kiện sai loại bị bỏ.
  {
    const { bridge, state } = createFakeBridge();
    const source = createIpcSource(bridge, { username: 'nguoi_dung' });
    const events = [];
    source.onEvent((event) => events.push(event));

    await source.start();
    assert.deepEqual(state.connectCalls, ['nguoi_dung'], 'connectTikTok phải nhận username đúng một lần');
    assert.equal(state.eventHandlers.length, 1, 'phải đăng ký đúng một listener sự kiện');
    assert.equal(state.statusHandlers.length, 1, 'phải đăng ký đúng một listener trạng thái');

    const onRawEvent = state.eventHandlers[0];
    onRawEvent({ type: 'chat', userId: 987654, nickname: '  An  ', text: 'xin chào' });
    assert.deepEqual(events, [
      { type: 'chat', userId: '987654', nickname: 'An', text: 'xin chào' },
    ]);

    onRawEvent({ type: 'like', userId: 'u2', nickname: 'Bình', likeCount: 999 });
    assert.equal(events.length, 2);
    assert.equal(events[1].likeCount, 100, 'likeCount phải được kẹp theo normalizeEvent');

    onRawEvent({ type: 'unknown', userId: 'u3', nickname: 'Lạ' });
    onRawEvent(null);
    onRawEvent(undefined);
    onRawEvent([]);
    assert.equal(events.length, 2, 'sự kiện sai loại hoặc rác không được phát ra');

    await source.stop();
  }

  // connectTikTok trả {ok:false, error} -> phát trạng thái error.
  {
    const { bridge, state } = createFakeBridge();
    state.connectResult = { ok: false, error: 'không kết nối được' };
    const source = createIpcSource(bridge, { username: 'abc' });
    const statuses = [];
    source.onStatus((status) => statuses.push(status));

    await source.start();
    assert.deepEqual(statuses, [{ state: 'error', message: 'không kết nối được' }]);
    await source.stop();
  }

  // stop() huỷ cả hai đăng ký và gọi disconnectTikTok đúng một lần.
  {
    const { bridge, state } = createFakeBridge();
    const source = createIpcSource(bridge, { username: 'abc' });
    await source.start();
    await source.stop();

    assert.equal(state.eventUnsubscribes, 1, 'phải huỷ đăng ký sự kiện');
    assert.equal(state.statusUnsubscribes, 1, 'phải huỷ đăng ký trạng thái');
    assert.equal(state.disconnectCalls, 1, 'phải gọi disconnectTikTok');
    assert.equal(state.eventHandlers.length, 0);
    assert.equal(state.statusHandlers.length, 0);
  }

  // start() lần hai khi đã chạy chỉ kết nối và đăng ký một lần.
  {
    const { bridge, state } = createFakeBridge();
    const source = createIpcSource(bridge, { username: 'abc' });
    await source.start();
    await source.start();

    assert.equal(state.connectCalls.length, 1, 'không gọi connect lần hai');
    assert.equal(state.eventHandlers.length, 1, 'không đăng ký trùng listener sự kiện');
    assert.equal(state.statusHandlers.length, 1, 'không đăng ký trùng listener trạng thái');
    await source.stop();
  }

  // Lỗi bridge ném ra được chuyển thành trạng thái error, không ném ra ngoài.
  for (const [setup, expected] of [
    [(state) => { state.connectError = new Error('mất mạng'); }, 'mất mạng'],
    [(state) => { state.subscribeEventError = new Error('ipc sự kiện hỏng'); }, 'ipc sự kiện hỏng'],
    [(state) => { state.subscribeStatusError = new Error('ipc trạng thái hỏng'); }, 'ipc trạng thái hỏng'],
  ]) {
    const { bridge, state } = createFakeBridge();
    setup(state);
    const source = createIpcSource(bridge, { username: 'abc' });
    const statuses = [];
    source.onStatus((status) => statuses.push(status));

    await source.start();
    assert.deepEqual(statuses, [{ state: 'error', message: expected }]);
    await source.stop();
  }

  // Lỗi disconnectTikTok cũng không ném ra ngoài mà phát trạng thái error.
  {
    const { bridge, state } = createFakeBridge();
    state.disconnectError = new Error('ngắt lỗi');
    const source = createIpcSource(bridge, { username: 'abc' });
    const statuses = [];
    source.onStatus((status) => statuses.push(status));
    await source.start();

    await source.stop();
    assert.deepEqual(statuses, [{ state: 'error', message: 'ngắt lỗi' }]);
  }

  console.log('PASS games/_shared/tests/ipcSource.test.mjs');
} catch (error) {
  console.error('FAIL games/_shared/tests/ipcSource.test.mjs');
  console.error(error);
  process.exit(1);
}
