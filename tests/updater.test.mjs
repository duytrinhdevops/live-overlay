import assert from 'node:assert/strict';
import { createUpdater } from '../electron/updater.js';

const DEFAULT_ERROR = 'Không kiểm tra hoặc tải được bản cập nhật';
const EVENTS = [
  'checking-for-update',
  'update-available',
  'update-not-available',
  'download-progress',
  'update-downloaded',
  'error',
];

class FakeAutoUpdater {
  constructor({ checkForUpdates, downloadUpdate, quitAndInstall } = {}) {
    this.listeners = new Map();
    this.calls = {
      setFeedURL: [],
      checkForUpdates: 0,
      downloadUpdate: 0,
      quitAndInstall: [],
    };
    this.checkImpl = checkForUpdates ?? (async () => {});
    this.downloadImpl = downloadUpdate ?? (async () => {});
    this.quitImpl = quitAndInstall ?? (() => {});

    this.autoDownload = true;
    this.autoInstallOnAppQuit = true;
    this.allowDowngrade = true;
    this.allowPrerelease = true;
  }

  on(event, handler) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(handler);
  }

  emit(event, ...args) {
    for (const handler of this.listeners.get(event) || []) handler(...args);
  }

  setFeedURL(options) {
    this.calls.setFeedURL.push(options);
  }

  async checkForUpdates() {
    this.calls.checkForUpdates += 1;
    return this.checkImpl();
  }

  async downloadUpdate() {
    this.calls.downloadUpdate += 1;
    return this.downloadImpl();
  }

  quitAndInstall(...args) {
    this.calls.quitAndInstall.push(args);
    return this.quitImpl(...args);
  }
}

function createHarness(options = {}) {
  const {
    isPackaged = true,
    currentVersion = '1.0.0',
    beforeInstall,
    overrideUrl,
    ...fakeOptions
  } = options;
  const autoUpdater = fakeOptions.autoUpdater ?? new FakeAutoUpdater(fakeOptions);
  const sent = [];
  const args = {
    autoUpdater,
    isPackaged,
    currentVersion,
    send: (status) => sent.push(status),
  };
  if ('overrideUrl' in options) args.overrideUrl = overrideUrl;
  if ('beforeInstall' in options) args.beforeInstall = beforeInstall;
  const updater = createUpdater(args);
  return { autoUpdater, updater, sent };
}

async function captureConsoleError(callback) {
  const original = console.error;
  const calls = [];
  console.error = (...args) => calls.push(args);
  try {
    return { result: await callback(), calls };
  } finally {
    console.error = original;
  }
}

async function test(name, callback) {
  try {
    await callback();
  } catch (error) {
    console.error(`FAIL: ${name}`);
    throw error;
  }
}

async function main() {
  await test('khởi tạo mặc định, cấu hình và trả bản sao trạng thái', async () => {
    const h = createHarness();
    const expected = {
      state: 'idle',
      current: '1.0.0',
      version: '',
      percent: 0,
      error: '',
    };

    assert.deepEqual(h.updater.getState(), expected);
    assert.equal(h.autoUpdater.autoDownload, false);
    assert.equal(h.autoUpdater.autoInstallOnAppQuit, false);
    assert.equal(h.autoUpdater.allowDowngrade, false);
    assert.equal(h.autoUpdater.allowPrerelease, false);
    assert.equal(h.sent.length, 0);
    assert.deepEqual([...h.autoUpdater.listeners.keys()].sort(), [...EVENTS].sort());

    const first = h.updater.getState();
    first.state = 'error';
    first.percent = 80;
    assert.deepEqual(h.updater.getState(), expected);
    assert.notEqual(h.updater.getState(), h.updater.getState());
  });

  await test('isPackaged=false giữ disabled và không gọi autoUpdater', async () => {
    let beforeInstallCalls = 0;
    const h = createHarness({
      isPackaged: false,
      beforeInstall: async () => {
        beforeInstallCalls += 1;
      },
    });
    const disabled = {
      state: 'disabled',
      current: '1.0.0',
      version: '',
      percent: 0,
      error: '',
    };

    assert.deepEqual(h.updater.getState(), disabled);
    assert.deepEqual(await h.updater.check(), disabled);
    assert.deepEqual(await h.updater.download(), disabled);
    assert.deepEqual(await h.updater.install(), disabled);
    assert.equal(h.autoUpdater.calls.checkForUpdates, 0);
    assert.equal(h.autoUpdater.calls.downloadUpdate, 0);
    assert.equal(h.autoUpdater.calls.quitAndInstall.length, 0);
    assert.equal(beforeInstallCalls, 0);
    assert.equal(h.sent.length, 0);
  });

  await test('overrideUrl chỉ nhận localhost hoặc 127.0.0.1', async () => {
    for (const url of ['http://localhost:8080/updates', 'https://127.0.0.1:9000/feed']) {
      const h = createHarness({ overrideUrl: url });
      assert.deepEqual(h.autoUpdater.calls.setFeedURL, [{ provider: 'generic', url }]);
    }

    for (const url of ['', 'khong-phai-url', 'https://example.com/updates', 'http://localhost.example.com/updates']) {
      const h = createHarness({ overrideUrl: url });
      assert.deepEqual(h.autoUpdater.calls.setFeedURL, []);
      assert.equal(h.updater.getState().state, 'idle');
    }
  });

  await test('ánh xạ sự kiện, làm tròn kẹp phần trăm và gửi bản sao', async () => {
    const h = createHarness();

    h.autoUpdater.emit('checking-for-update');
    assert.deepEqual(h.updater.getState(), {
      state: 'checking',
      current: '1.0.0',
      version: '',
      percent: 0,
      error: '',
    });

    const sentChecking = h.sent.at(-1);
    sentChecking.state = 'available';
    sentChecking.percent = 99;
    assert.equal(h.updater.getState().state, 'checking');
    assert.equal(h.updater.getState().percent, 0);

    h.autoUpdater.emit('update-available', { version: '2.3.4' });
    assert.deepEqual(h.updater.getState(), {
      state: 'available',
      current: '1.0.0',
      version: '2.3.4',
      percent: 0,
      error: '',
    });

    const progressCases = [
      [-10, 0],
      [0, 0],
      [41.4, 41],
      [41.5, 42],
      [99.6, 100],
      [150, 100],
    ];
    for (const [raw, expected] of progressCases) {
      h.autoUpdater.emit('download-progress', { percent: raw });
      const state = h.updater.getState();
      assert.equal(state.state, 'downloading');
      assert.equal(state.version, '2.3.4');
      assert.equal(state.percent, expected);
      assert.equal(Number.isInteger(state.percent), true);
    }

    h.autoUpdater.emit('update-downloaded', { version: '2.3.4' });
    assert.deepEqual(h.updater.getState(), {
      state: 'ready',
      current: '1.0.0',
      version: '2.3.4',
      percent: 100,
      error: '',
    });

    h.autoUpdater.emit('update-not-available');
    assert.deepEqual(h.updater.getState(), {
      state: 'none',
      current: '1.0.0',
      version: '',
      percent: 0,
      error: '',
    });

    const detail = new Error('chi tiết nội bộ bí mật');
    const { result, calls } = await captureConsoleError(() => {
      h.autoUpdater.emit('error', detail);
      return h.updater.getState();
    });
    assert.equal(calls.length, 1);
    assert.ok(calls[0].includes(detail));
    assert.deepEqual(result, {
      state: 'error',
      current: '1.0.0',
      version: '',
      percent: 0,
      error: DEFAULT_ERROR,
    });
    assert.equal(JSON.stringify(h.sent).includes(detail.message), false);
    assert.equal(JSON.stringify(result).includes(detail.message), false);
  });

  await test('check bỏ qua khi checking/downloading/ready', async () => {
    let releaseCheck;
    const pendingCheck = new Promise((resolve) => {
      releaseCheck = resolve;
    });
    const h = createHarness({
      checkForUpdates: async () => {
        assert.equal(h.updater.getState().state, 'checking');
        await pendingCheck;
      },
    });

    const first = h.updater.check();
    const second = h.updater.check();
    const third = h.updater.check();
    assert.equal(h.autoUpdater.calls.checkForUpdates, 1);
    assert.deepEqual(h.sent.map((status) => status.state), ['checking']);
    releaseCheck();
    await Promise.all([first, second, third]);

    h.autoUpdater.emit('update-available', { version: '2.0.0' });
    h.autoUpdater.emit('download-progress', { percent: 15 });
    assert.deepEqual(await h.updater.check(), {
      state: 'downloading',
      current: '1.0.0',
      version: '2.0.0',
      percent: 15,
      error: '',
    });
    assert.equal(h.autoUpdater.calls.checkForUpdates, 1);

    h.autoUpdater.emit('update-downloaded', { version: '2.0.0' });
    assert.deepEqual(await h.updater.check(), {
      state: 'ready',
      current: '1.0.0',
      version: '2.0.0',
      percent: 100,
      error: '',
    });
    assert.equal(h.autoUpdater.calls.checkForUpdates, 1);
  });

  await test('check từ none/error gọi lại bình thường, reject chuyển error', async () => {
    const detail = new Error('lỗi máy chủ nội bộ');
    let attempts = 0;
    const h = createHarness({
      checkForUpdates: async () => {
        attempts += 1;
        if (attempts === 2) throw detail;
      },
    });

    h.autoUpdater.emit('update-not-available');
    await h.updater.check();
    assert.equal(attempts, 1);
    assert.equal(h.updater.getState().state, 'checking');
    h.autoUpdater.emit('update-not-available');

    const failed = await captureConsoleError(() => h.updater.check());
    assert.equal(failed.calls.length, 1);
    assert.ok(failed.calls[0].includes(detail));
    assert.deepEqual(failed.result, {
      state: 'error',
      current: '1.0.0',
      version: '',
      percent: 0,
      error: DEFAULT_ERROR,
    });
    assert.equal(JSON.stringify(h.sent).includes(detail.message), false);

    const retried = await h.updater.check();
    assert.equal(attempts, 3);
    assert.equal(retried.state, 'checking');
    assert.equal(retried.error, '');
    assert.equal(h.autoUpdater.calls.checkForUpdates, 3);
  });

  await test('download chỉ chạy từ available, đặt percent 0 trước khi tải', async () => {
    let observed;
    const h = createHarness({
      downloadUpdate: async () => {
        observed = h.updater.getState();
        h.autoUpdater.emit('download-progress', { percent: 45 });
        h.autoUpdater.emit('update-downloaded', { version: '2.4.0' });
      },
    });

    await h.updater.download();
    assert.equal(h.autoUpdater.calls.downloadUpdate, 0);

    h.autoUpdater.emit('update-available', { version: '2.4.0' });
    const sentBefore = h.sent.length;
    const result = await h.updater.download();
    assert.equal(h.autoUpdater.calls.downloadUpdate, 1);
    assert.deepEqual(observed, {
      state: 'downloading',
      current: '1.0.0',
      version: '2.4.0',
      percent: 0,
      error: '',
    });
    assert.deepEqual(h.sent[sentBefore], observed);
    assert.deepEqual(h.sent[sentBefore + 1], {
      state: 'downloading',
      current: '1.0.0',
      version: '2.4.0',
      percent: 45,
      error: '',
    });
    assert.deepEqual(result, {
      state: 'ready',
      current: '1.0.0',
      version: '2.4.0',
      percent: 100,
      error: '',
    });

    assert.deepEqual(await h.updater.download(), result);
    assert.equal(h.autoUpdater.calls.downloadUpdate, 1);
  });

  await test('download reject không reject ra ngoài và cho phép check lại', async () => {
    const detail = new Error('tải hỏng nội bộ');
    const h = createHarness({
      downloadUpdate: async () => {
        throw detail;
      },
    });
    h.autoUpdater.emit('update-available', { version: '3.0.0' });

    const failed = await captureConsoleError(() => h.updater.download());
    assert.equal(failed.calls.length, 1);
    assert.ok(failed.calls[0].includes(detail));
    assert.deepEqual(failed.result, {
      state: 'error',
      current: '1.0.0',
      version: '3.0.0',
      percent: 0,
      error: DEFAULT_ERROR,
    });
    assert.equal(JSON.stringify(h.sent).includes(detail.message), false);

    const retried = await h.updater.check();
    assert.equal(h.autoUpdater.calls.checkForUpdates, 1);
    assert.equal(retried.state, 'checking');
    assert.equal(retried.error, '');
  });

  await test('install chỉ chạy khi ready, gọi beforeInstall rồi quitAndInstall(false, true)', async () => {
    const order = [];
    const h = createHarness({
      beforeInstall: async () => {
        order.push('before');
      },
      quitAndInstall: (...args) => {
        order.push(['quit', ...args]);
      },
    });

    await h.updater.install();
    h.autoUpdater.emit('update-available', { version: '4.0.0' });
    await h.updater.install();
    h.autoUpdater.emit('download-progress', { percent: 50 });
    await h.updater.install();
    assert.equal(order.length, 0);
    assert.equal(h.autoUpdater.calls.quitAndInstall.length, 0);

    h.autoUpdater.emit('update-downloaded', { version: '4.0.0' });
    const result = await h.updater.install();
    assert.deepEqual(order, ['before', ['quit', false, true]]);
    assert.deepEqual(h.autoUpdater.calls.quitAndInstall, [[false, true]]);
    assert.equal(result.state, 'ready');
  });

  await test('install nuốt lỗi beforeInstall và chỉ quitAndInstall một lần khi gọi liên tiếp', async () => {
    let beforeCalls = 0;
    const h = createHarness({
      beforeInstall: async () => {
        beforeCalls += 1;
        throw new Error('dọn dẹp lỗi');
      },
    });
    h.autoUpdater.emit('update-available', { version: '5.0.0' });
    h.autoUpdater.emit('update-downloaded', { version: '5.0.0' });

    await h.updater.install();
    await h.updater.install();
    assert.equal(beforeCalls, 1);
    assert.equal(h.autoUpdater.calls.quitAndInstall.length, 1);

    let releaseBefore;
    let concurrentBeforeCalls = 0;
    const concurrent = createHarness({
      beforeInstall: () => {
        concurrentBeforeCalls += 1;
        return new Promise((resolve) => {
          releaseBefore = resolve;
        });
      },
    });
    concurrent.autoUpdater.emit('update-available', { version: '6.0.0' });
    concurrent.autoUpdater.emit('update-downloaded', { version: '6.0.0' });

    const first = concurrent.updater.install();
    const second = concurrent.updater.install();
    assert.equal(concurrentBeforeCalls, 1);
    assert.equal(concurrent.autoUpdater.calls.quitAndInstall.length, 0);
    assert.equal((await second).state, 'ready');
    releaseBefore();
    await first;
    assert.equal(concurrent.autoUpdater.calls.quitAndInstall.length, 1);
  });

  console.log('updater.test.mjs: PASS');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
