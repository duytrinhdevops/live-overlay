import assert from 'node:assert/strict';
import { createHubApp } from '../src/hub/app.js';
import { GAMES } from '../src/registry.js';

class FakeClassList {
  constructor() {
    this.tokens = new Set();
  }

  add(...names) {
    for (const name of names) this.tokens.add(name);
  }

  remove(...names) {
    for (const name of names) this.tokens.delete(name);
  }

  contains(name) {
    return this.tokens.has(name);
  }

  toggle(name, force) {
    if (force === undefined) {
      if (this.tokens.has(name)) {
        this.tokens.delete(name);
        return false;
      }
      this.tokens.add(name);
      return true;
    }
    if (force) this.tokens.add(name);
    else this.tokens.delete(name);
    return Boolean(force);
  }
}

function createEvent(type, init = {}) {
  return Object.assign({
    type,
    target: null,
    currentTarget: null,
    stopped: false,
    defaultPrevented: false,
    stopPropagation() {
      this.stopped = true;
    },
    preventDefault() {
      this.defaultPrevented = true;
    },
  }, init);
}

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = String(tagName).toUpperCase();
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.parentNode = null;
    this.classList = new FakeClassList();
    this.textContent = '';
    this.dataset = {};
    this.style = {};
    this.hidden = false;
    this.value = '';
    this.disabled = false;
    this.attributes = new Map();
    this.listeners = new Map();
  }

  get className() {
    return Array.from(this.classList.tokens).join(' ');
  }

  set className(value) {
    this.classList.tokens = new Set(String(value).split(/\s+/).filter(Boolean));
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  appendChild(child) {
    if (child.parentNode) child.remove();
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index !== -1) this.children.splice(index, 1);
    if (child.parentNode === this) child.parentNode = null;
    return child;
  }

  remove() {
    if (this.parentNode && typeof this.parentNode.removeChild === 'function') {
      this.parentNode.removeChild(this);
    } else {
      this.parentNode = null;
    }
  }

  replaceChildren(...nodes) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    for (const node of nodes) this.appendChild(node);
  }

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(listener);
  }

  removeEventListener(type, listener) {
    const list = this.listeners.get(type);
    const index = list ? list.indexOf(listener) : -1;
    if (index !== -1) list.splice(index, 1);
  }

  dispatch(type, init = {}) {
    const event = createEvent(type, init);
    if (!event.target) event.target = this;
    let node = this;
    while (node) {
      event.currentTarget = node;
      const list = node.listeners ? node.listeners.get(type) : null;
      if (list) {
        for (const listener of [...list]) listener(event);
      }
      if (event.stopped) break;
      node = node.parentNode || null;
    }
    return event;
  }
}

class FakeDocument {
  constructor() {
    this.body = new FakeElement('body', this);
    this.body.parentNode = this;
    this.listeners = new Map();
  }

  createElement(tagName) {
    return new FakeElement(tagName, this);
  }

  createElementNS(namespace, tagName) {
    return new FakeElement(tagName, this);
  }

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(listener);
  }

  removeEventListener(type, listener) {
    const list = this.listeners.get(type);
    const index = list ? list.indexOf(listener) : -1;
    if (index !== -1) list.splice(index, 1);
  }
}

function createMemoryStorage() {
  const data = new Map();
  return {
    data,
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
  };
}

function findAllByClass(root, className) {
  const result = [];
  const visit = (node) => {
    if (node.classList && node.classList.contains(className)) result.push(node);
    for (const child of node.children || []) visit(child);
  };
  visit(root);
  return result;
}

function oneByClass(root, className) {
  const found = findAllByClass(root, className);
  assert.equal(found.length, 1, `Expected one .${className}, got ${found.length}`);
  return found[0];
}

function makeManifest(id, status, view) {
  return {
    id,
    name: id,
    tagline: 'tagline',
    description: 'description',
    tags: ['tag'],
    version: '0.1.0',
    status,
    view,
    cover: id,
  };
}

function buildGames(behaviors = {}) {
  const events = { loads: [], mounts: [], destroys: [] };

  function readyGame(id, view) {
    const behavior = behaviors[id] || {};
    return {
      manifest: makeManifest(id, 'ready', view),
      load: async () => {
        events.loads.push(id);
        if (behavior.loadError) throw behavior.loadError;
        return {
          mount: async (host, ctx) => {
            if (behavior.mountError) throw behavior.mountError;
            events.mounts.push({ id, host, ctx });
            return {
              destroy() {
                events.destroys.push(id);
                if (behavior.destroyError) throw behavior.destroyError;
              },
            };
          },
        };
      },
    };
  }

  const list = [
    readyGame('team-battle', { width: 540, height: 960 }),
    { manifest: makeManifest('marble-race', 'soon', { width: 540, height: 960 }), load: null },
    readyGame('tower-defense', { width: 720, height: 1280 }),
  ];

  return { list, events };
}

function createHarness(options = {}) {
  const doc = new FakeDocument();
  const launcherRoot = doc.createElement('div');
  const gameRoot = doc.createElement('div');
  const errorEl = doc.createElement('div');
  doc.body.appendChild(launcherRoot);
  doc.body.appendChild(gameRoot);
  doc.body.appendChild(errorEl);
  launcherRoot.hidden = false;
  gameRoot.hidden = true;

  const brand = { name: 'Live Overlay', logoUrl: 'file://logo.png' };
  const storage = createMemoryStorage();
  const apiCalls = { windowLauncher: 0, game: [], settingsLoad: 0, settingsSave: [], launcherCreatedAtWindowCall: [] };
  const launcher = { created: 0, destroyed: 0, usernames: [], root: null, options: null, slot: null };
  const hub = { created: 0, destroyed: 0, opened: 0, root: null, options: null };
  const updatePanel = { created: 0, destroyed: 0, root: null, options: null };
  let storedSettings = { tiktokUsername: 'old_user', lastGameId: '' };

  let api = null;
  if (options.withApi !== false) {
    const update = {
      state: async () => ({ state: 'idle' }),
      onStatus: () => () => {},
      check: async () => {},
      download: async () => {},
      install: async () => {},
    };
    api = {
      version: '9.9.9',
      update,
      settings: {
        load: async () => {
          apiCalls.settingsLoad += 1;
          return { ...storedSettings };
        },
        save: async (value) => {
          storedSettings = { ...value };
          apiCalls.settingsSave.push({ ...value });
        },
      },
      window: {
        launcher: async () => {
          apiCalls.windowLauncher += 1;
          apiCalls.launcherCreatedAtWindowCall.push(launcher.created);
        },
        game: async (view) => {
          apiCalls.game.push(view);
        },
      },
    };
  }

  let games = GAMES;
  let events = null;
  if (!options.useDefaultGames) {
    const bundle = buildGames(options.behaviors);
    games = bundle.list;
    events = bundle.events;
  }

  const createLauncher = (root, config) => {
    launcher.created += 1;
    launcher.root = root;
    launcher.options = config;
    launcher.slot = doc.createElement('div');
    launcher.slot.className = 'lc__slot';
    root.appendChild(launcher.slot);
    return {
      slot: launcher.slot,
      setUsername(name) {
        launcher.usernames.push(name);
      },
      destroy() {
        launcher.destroyed += 1;
      },
    };
  };

  const createHubSettings = (root, config) => {
    hub.created += 1;
    hub.root = root;
    hub.options = config;
    return {
      open() {
        hub.opened += 1;
      },
      close() {},
      toggle() {},
      isOpen() {
        return false;
      },
      destroy() {
        hub.destroyed += 1;
      },
    };
  };

  const createUpdatePanel = (root, config) => {
    updatePanel.created += 1;
    updatePanel.root = root;
    updatePanel.options = config;
    return {
      destroy() {
        updatePanel.destroyed += 1;
      },
    };
  };

  const app = createHubApp({
    startGameId: options.startGameId,
    launcherRoot,
    gameRoot,
    errorEl,
    api,
    games,
    brand,
    doc,
    storage,
    createLauncher: options.realUi ? undefined : createLauncher,
    createHubSettings: options.realUi ? undefined : createHubSettings,
    createUpdatePanel: options.realUi ? undefined : createUpdatePanel,
    createSettingsClient: options.createSettingsClient,
    createGameContext: options.createGameContext,
  });

  return {
    app,
    api,
    apiCalls,
    brand,
    doc,
    errorEl,
    events,
    gameRoot,
    games,
    hub,
    launcher,
    launcherRoot,
    storage,
    updatePanel,
    getStoredSettings: () => ({ ...storedSettings }),
  };
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
}

async function run(name, fn) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    console.error(error);
    process.exit(1);
  }
}

await run('start dựng launcher với 7 manifest và nối cài đặt', async () => {
  const h = createHarness({ useDefaultGames: true });
  await h.app.start();

  assert.equal(h.apiCalls.windowLauncher, 1);
  assert.deepEqual(h.apiCalls.launcherCreatedAtWindowCall, [0]);
  assert.equal(h.launcher.root, h.launcherRoot);
  assert.equal(h.launcher.options.games.length, 7);
  assert.deepEqual(h.launcher.options.games, GAMES.map((entry) => entry.manifest));
  assert.equal(h.launcher.options.brand, h.brand);
  assert.equal(h.launcher.options.version, '9.9.9');
  assert.equal(h.launcher.options.username, 'old_user');
  assert.equal(h.updatePanel.created, 1);
  assert.equal(h.updatePanel.root, h.launcher.slot);
  assert.equal(h.updatePanel.options.api, h.api.update);
  assert.equal(h.updatePanel.options.document, h.doc);
  assert.equal(h.launcherRoot.hidden, false);
  assert.equal(h.gameRoot.hidden, true);
  assert.equal(h.app.isPlaying(), false);

  assert.equal(h.hub.root, h.doc.body);
  assert.deepEqual(h.hub.options.getSettings(), { tiktokUsername: 'old_user', lastGameId: '' });
  h.launcher.options.onOpenSettings();
  assert.equal(h.hub.opened, 1);

  await h.hub.options.onSave({ tiktokUsername: 'New_Name', lastGameId: 'team-battle' });
  assert.deepEqual(h.getStoredSettings(), { tiktokUsername: 'New_Name', lastGameId: 'team-battle' });
  assert.deepEqual(h.launcher.usernames, ['New_Name']);
});

await run('playGame gọi window.game, mount host/ctx và ctx.exit dọn đúng', async () => {
  const h = createHarness();
  await h.app.start();
  await h.app.playGame('team-battle');

  assert.equal(h.apiCalls.game.length, 1);
  assert.equal(h.apiCalls.game[0], h.games[0].manifest.view);
  assert.deepEqual(h.events.loads, ['team-battle']);
  assert.equal(h.events.mounts.length, 1);

  const { host, ctx } = h.events.mounts[0];
  assert.equal(host.parentNode, h.gameRoot);
  assert.equal(h.gameRoot.children.length, 1);
  assert.equal(h.gameRoot.children[0], host);
  assert.equal(host.style.position, 'relative');
  assert.equal(host.style.width, '100%');
  assert.equal(host.style.height, '100%');
  assert.equal(ctx.gameId, 'team-battle');
  assert.equal(ctx.brand, h.brand);
  assert.equal(ctx.bridge, null);
  assert.equal(h.app.isPlaying(), true);
  assert.equal(h.launcherRoot.hidden, true);
  assert.equal(h.gameRoot.hidden, false);
  assert.deepEqual(h.getStoredSettings(), { tiktokUsername: 'old_user', lastGameId: 'team-battle' });

  ctx.exit();
  assert.deepEqual(h.events.destroys, ['team-battle']);
  assert.equal(h.apiCalls.windowLauncher, 2);
  assert.equal(h.launcherRoot.hidden, false);
  assert.equal(h.gameRoot.hidden, true);
  assert.equal(h.gameRoot.children.length, 0);
  await flush();
  assert.equal(h.app.isPlaying(), false);

  ctx.exit();
  await h.app.exitGame();
  await flush();
  assert.deepEqual(h.events.destroys, ['team-battle']);
  assert.equal(h.apiCalls.windowLauncher, 2);
});

await run('bỏ qua game soon, không tồn tại hoặc thiếu load', async () => {
  const h = createHarness();
  await h.app.start();
  await h.app.playGame('marble-race');
  await h.app.playGame('khong-ton-tai');
  h.games[0].load = null;
  await h.app.playGame('team-battle');

  assert.equal(h.apiCalls.game.length, 0);
  assert.deepEqual(h.events.loads, []);
  assert.equal(h.events.mounts.length, 0);
  assert.equal(h.launcherRoot.hidden, false);
  assert.equal(h.gameRoot.hidden, true);
  assert.equal(h.app.isPlaying(), false);
  assert.equal(h.apiCalls.windowLauncher, 1);
});

await run('load ném lỗi hiện thông báo một dòng và quay về launcher', async () => {
  const error = new Error('dòng 1\ndòng 2 ' + 'x'.repeat(300));
  const h = createHarness({ behaviors: { 'team-battle': { loadError: error } } });
  await h.app.start();
  await h.app.playGame('team-battle');

  const prefix = 'Không mở được overlay: ';
  assert.ok(h.errorEl.textContent.startsWith(prefix));
  const detail = h.errorEl.textContent.slice(prefix.length);
  assert.ok(detail.startsWith('dòng 1 dòng 2 '));
  assert.equal(detail.includes('\n'), false);
  assert.ok(detail.length <= 200);
  assert.deepEqual(h.apiCalls.game, [h.games[0].manifest.view]);
  assert.deepEqual(h.events.loads, ['team-battle']);
  assert.equal(h.events.mounts.length, 0);
  assert.equal(h.apiCalls.windowLauncher, 2);
  assert.equal(h.launcherRoot.hidden, false);
  assert.equal(h.gameRoot.hidden, true);
  assert.equal(h.gameRoot.children.length, 0);
  assert.equal(h.app.isPlaying(), false);
});

await run('mount ném lỗi dọn host và quay về launcher', async () => {
  const h = createHarness({ behaviors: { 'team-battle': { mountError: new Error('mount hỏng') } } });
  await h.app.start();
  await h.app.playGame('team-battle');

  assert.ok(h.errorEl.textContent.includes('Không mở được overlay'));
  assert.ok(h.errorEl.textContent.includes('mount hỏng'));
  assert.equal(h.launcherRoot.hidden, false);
  assert.equal(h.gameRoot.hidden, true);
  assert.equal(h.gameRoot.children.length, 0);
  assert.equal(h.apiCalls.windowLauncher, 2);
  assert.equal(h.app.isPlaying(), false);
});

await run('exitGame khi plugin destroy lỗi vẫn quay về launcher', async () => {
  const h = createHarness({ behaviors: { 'team-battle': { destroyError: new Error('destroy hỏng') } } });
  await h.app.start();
  await h.app.playGame('team-battle');
  assert.equal(h.app.isPlaying(), true);

  await assert.doesNotReject(() => h.app.exitGame());
  assert.deepEqual(h.events.destroys, ['team-battle']);
  assert.ok(h.errorEl.textContent.includes('Không đóng được overlay'));
  assert.ok(h.errorEl.textContent.includes('destroy hỏng'));
  assert.equal(h.apiCalls.windowLauncher, 2);
  assert.equal(h.launcherRoot.hidden, false);
  assert.equal(h.gameRoot.hidden, true);
  assert.equal(h.gameRoot.children.length, 0);
  assert.equal(h.app.isPlaying(), false);

  await h.app.exitGame();
  assert.deepEqual(h.events.destroys, ['team-battle']);
  assert.equal(h.apiCalls.windowLauncher, 2);
});

await run('destroy() lỗi trong plugin vẫn quay về launcher và dọn UI', async () => {
  const h = createHarness({ behaviors: { 'team-battle': { destroyError: new Error('destroy hỏng') } } });
  await h.app.start();
  await h.app.playGame('team-battle');

  assert.doesNotThrow(() => h.app.destroy());
  assert.deepEqual(h.events.destroys, ['team-battle']);
  assert.equal(h.launcher.destroyed, 1);
  assert.equal(h.hub.destroyed, 1);
  assert.equal(h.updatePanel.destroyed, 1);
  assert.equal(h.launcherRoot.hidden, false);
  assert.equal(h.gameRoot.hidden, true);
  assert.equal(h.gameRoot.children.length, 0);
  assert.ok(h.errorEl.textContent.includes('Không đóng được overlay'));
  await flush();
  assert.equal(h.app.isPlaying(), false);
  assert.equal(h.apiCalls.windowLauncher, 2);
});

await run('chơi game thứ hai sau khi thoát game đầu', async () => {
  const h = createHarness();
  await h.app.start();
  await h.app.playGame('team-battle');
  await h.app.exitGame();
  assert.equal(h.app.isPlaying(), false);
  assert.equal(h.launcherRoot.hidden, false);

  await h.app.playGame('tower-defense');
  assert.equal(h.apiCalls.game.length, 2);
  assert.equal(h.apiCalls.game[1], h.games[2].manifest.view);
  assert.deepEqual(h.events.loads, ['team-battle', 'tower-defense']);
  const second = h.events.mounts[1];
  assert.equal(second.id, 'tower-defense');
  assert.equal(second.ctx.gameId, 'tower-defense');
  assert.equal(h.gameRoot.children[0], second.host);
  assert.equal(h.app.isPlaying(), true);
  assert.equal(h.launcherRoot.hidden, true);
  assert.equal(h.gameRoot.hidden, false);

  await h.app.exitGame();
  assert.deepEqual(h.events.destroys, ['team-battle', 'tower-defense']);
  assert.equal(h.apiCalls.windowLauncher, 3);
  assert.equal(h.gameRoot.children.length, 0);
  assert.equal(h.launcherRoot.hidden, false);
  assert.equal(h.app.isPlaying(), false);
});

await run('dùng các hàm createSettingsClient/createGameContext được tiêm', async () => {
  const settingsArgs = [];
  const contextArgs = [];
  let username = 'injected_user';
  let lastGame = '';
  const settings = {
    load: async () => {},
    get: () => ({ tiktokUsername: username, lastGameId: lastGame }),
    save: async (value) => {
      username = value.tiktokUsername;
      lastGame = value.lastGameId;
    },
    getUsername: () => username,
    setUsername: (value) => {
      username = value;
    },
    setLastGame: (value) => {
      lastGame = value;
    },
  };

  const h = createHarness({
    createSettingsClient: (arg) => {
      settingsArgs.push(arg);
      return settings;
    },
    createGameContext: (arg) => {
      contextArgs.push(arg);
      return { gameId: arg.gameId, exit: arg.exit };
    },
  });

  await h.app.start();
  assert.equal(settingsArgs.length, 1);
  assert.equal(settingsArgs[0].api, h.api);
  assert.equal(settingsArgs[0].storage, h.storage);
  assert.equal(h.hub.options.getSettings, settings.get);

  await h.hub.options.onSave({ tiktokUsername: 'saved_user', lastGameId: '' });
  assert.deepEqual(h.launcher.usernames, ['saved_user']);

  await h.app.playGame('team-battle');
  assert.equal(contextArgs.length, 1);
  assert.equal(contextArgs[0].gameId, 'team-battle');
  assert.equal(contextArgs[0].api, h.api);
  assert.equal(contextArgs[0].brand, h.brand);
  assert.equal(contextArgs[0].getUsername, settings.getUsername);
  assert.equal(contextArgs[0].setUsername, settings.setUsername);
  assert.equal(contextArgs[0].storage, h.storage);
  assert.equal(typeof contextArgs[0].exit, 'function');
  assert.equal(lastGame, 'team-battle');
});

await run('bấm Chơi mở cửa sổ riêng, danh sách giữ nguyên', async () => {
  const h = createHarness();
  const opened = [];
  h.api.window.open = async (id, view) => { opened.push([id, view]); };
  await h.app.start();
  await h.app.playGame('team-battle');

  assert.deepEqual(opened, [['team-battle', h.games[0].manifest.view]]);
  assert.equal(h.events.mounts.length, 0);
  assert.equal(h.apiCalls.game.length, 0);
  assert.equal(h.launcherRoot.hidden, false);
  assert.equal(h.app.isPlaying(), false);
  await flush();
  assert.equal(h.getStoredSettings().lastGameId, 'team-battle');
});

await run('cửa sổ game chỉ chạy game và đóng cửa sổ khi thoát', async () => {
  const h = createHarness({ startGameId: 'team-battle' });
  let closed = 0;
  h.api.window.open = async () => assert.fail('cửa sổ game không mở thêm cửa sổ');
  h.api.window.close = async () => { closed += 1; };
  await h.app.start();

  assert.equal(h.launcher.created, 0);
  assert.equal(h.events.mounts.length, 1);
  assert.equal(h.launcherRoot.hidden, true);
  await h.app.exitGame();
  assert.equal(closed, 1);
  assert.equal(h.launcherRoot.hidden, true);
  assert.equal(h.apiCalls.windowLauncher, 0);
});

await run('chạy không có window.liveapp', async () => {
  const h = createHarness({ withApi: false });
  await h.app.start();
  assert.equal(h.updatePanel.created, 1);
  assert.equal(h.updatePanel.options.api, null);
  assert.equal(h.launcher.options.version, '');
  assert.equal(h.launcher.options.username, '');
  await h.app.playGame('team-battle');
  assert.equal(h.events.mounts.length, 1);
  assert.equal(h.app.isPlaying(), true);
  assert.equal(h.launcherRoot.hidden, true);
  await h.app.exitGame();
  assert.equal(h.app.isPlaying(), false);
  assert.equal(h.launcherRoot.hidden, false);
});

await run('nối nút Chơi và Cài đặt của UI thật qua Fake DOM', async () => {
  const h = createHarness({ realUi: true });
  await h.app.start();

  const lc = oneByClass(h.launcherRoot, 'lc');
  const cards = findAllByClass(lc, 'lc__card');
  assert.equal(cards.length, 3);

  oneByClass(lc, 'lc__settings').dispatch('click');
  const backdrop = oneByClass(h.doc.body, 'hs__backdrop');
  assert.equal(backdrop.classList.contains('hs__backdrop--hidden'), false);
  oneByClass(backdrop, 'hs__cancel').dispatch('click');
  assert.equal(backdrop.classList.contains('hs__backdrop--hidden'), true);

  oneByClass(cards[0], 'lc__play').dispatch('click');
  for (let index = 0; index < 6; index += 1) await Promise.resolve();
  assert.equal(h.events.mounts.length, 1);
  assert.equal(h.events.mounts[0].ctx.gameId, 'team-battle');
  assert.equal(h.gameRoot.children.length, 1);
  assert.equal(h.launcherRoot.hidden, true);
  assert.equal(h.app.isPlaying(), true);

  await h.app.exitGame();
  assert.equal(h.launcherRoot.hidden, false);
  assert.equal(h.gameRoot.hidden, true);
  assert.equal(h.gameRoot.children.length, 0);
});
