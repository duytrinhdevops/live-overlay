import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const Module = require('node:module');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const preloadPath = path.resolve(__dirname, '../electron/preload.cjs');

const calls = {
  expose: [],
  invoke: [],
  on: [],
  removeListener: [],
  sendSync: [],
};

let exposedName;
let exposedApi;

const electronMock = {
  contextBridge: {
    exposeInMainWorld(name, api) {
      exposedName = name;
      exposedApi = api;
      calls.expose.push([name, api]);
    },
  },
  ipcRenderer: {
    invoke(...args) {
      calls.invoke.push(args);
      return Promise.resolve();
    },
    on(...args) {
      calls.on.push(args);
    },
    removeListener(...args) {
      calls.removeListener.push(args);
    },
    sendSync(...args) {
      calls.sendSync.push(args);
      return '2.5.0';
    },
  },
};

const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === 'electron') return electronMock;
  return originalLoad.call(this, request, parent, isMain);
};

try {
  delete require.cache[require.resolve(preloadPath)];
  require(preloadPath);
} finally {
  Module._load = originalLoad;
}

assert.equal(exposedName, 'liveapp');
assert.deepEqual(
  Object.keys(exposedApi).sort(),
  ['bar', 'settings', 'storage', 'tiktok', 'update', 'version', 'window'],
);
assert.equal(exposedApi.version, '2.5.0');
assert.deepEqual(calls.sendSync, [['app:version']]);

assert.deepEqual(Object.keys(exposedApi.tiktok).sort(), [
  'connect',
  'disconnect',
  'onEvent',
  'onStatus',
]);
assert.deepEqual(Object.keys(exposedApi.storage).sort(), ['load', 'save']);
assert.deepEqual(Object.keys(exposedApi.settings).sort(), ['load', 'save']);
assert.deepEqual(Object.keys(exposedApi.window).sort(), ['close', 'game', 'launcher', 'open']);
assert.deepEqual(Object.keys(exposedApi.update).sort(), [
  'check',
  'download',
  'install',
  'onStatus',
  'state',
]);

await exposedApi.tiktok.connect('viewer');
assert.deepEqual(calls.invoke.at(-1), ['tiktok:connect', 'viewer']);

await exposedApi.tiktok.disconnect();
assert.deepEqual(calls.invoke.at(-1), ['tiktok:disconnect']);

await exposedApi.storage.load('team-battle');
assert.deepEqual(calls.invoke.at(-1), ['game-data:load', 'team-battle']);

const savedGame = { score: 10 };
await exposedApi.storage.save('team-battle', savedGame);
assert.deepEqual(calls.invoke.at(-1), ['game-data:save', 'team-battle', savedGame]);

await exposedApi.settings.load();
assert.deepEqual(calls.invoke.at(-1), ['hub-settings:load']);

const savedSettings = { volume: 0.8 };
await exposedApi.settings.save(savedSettings);
assert.deepEqual(calls.invoke.at(-1), ['hub-settings:save', savedSettings]);

await exposedApi.window.launcher();
assert.deepEqual(calls.invoke.at(-1), ['window:launcher']);

await exposedApi.window.game('team-battle');
assert.deepEqual(calls.invoke.at(-1), ['window:game', 'team-battle']);

await exposedApi.window.open('team-battle', { width: 540, height: 960 });
assert.deepEqual(calls.invoke.at(-1), ['window:open', 'team-battle', { width: 540, height: 960 }]);

await exposedApi.window.close();
assert.deepEqual(calls.invoke.at(-1), ['window:close']);

await exposedApi.update.state();
assert.deepEqual(calls.invoke.at(-1), ['update:state']);

await exposedApi.update.check();
assert.deepEqual(calls.invoke.at(-1), ['update:check']);

await exposedApi.update.download();
assert.deepEqual(calls.invoke.at(-1), ['update:download']);

await exposedApi.update.install();
assert.deepEqual(calls.invoke.at(-1), ['update:install']);

const eventPayloads = [];
const cancelEvent = exposedApi.tiktok.onEvent((payload) => eventPayloads.push(payload));
assert.equal(typeof cancelEvent, 'function');
assert.equal(calls.on.length, 1);
assert.equal(calls.on[0][0], 'tiktok:event');
const eventListener = calls.on[0][1];
eventListener({}, { type: 'gift' });
assert.deepEqual(eventPayloads, [{ type: 'gift' }]);
cancelEvent();
assert.deepEqual(calls.removeListener, [['tiktok:event', eventListener]]);

const statusPayloads = [];
const cancelStatus = exposedApi.tiktok.onStatus((payload) => statusPayloads.push(payload));
assert.equal(typeof cancelStatus, 'function');
assert.equal(calls.on.length, 2);
assert.equal(calls.on[1][0], 'tiktok:status');
const statusListener = calls.on[1][1];
statusListener({}, { status: 'connected' });
assert.deepEqual(statusPayloads, [{ status: 'connected' }]);
cancelStatus();
assert.deepEqual(calls.removeListener.at(-1), ['tiktok:status', statusListener]);

const updateStatuses = [];
const cancelUpdateStatus = exposedApi.update.onStatus((payload) => updateStatuses.push(payload));
assert.equal(typeof cancelUpdateStatus, 'function');
assert.equal(calls.on.length, 3);
assert.equal(calls.on[2][0], 'update:status');
const updateStatusListener = calls.on[2][1];
const updateState = {
  state: 'available',
  current: '2.5.0',
  version: '2.6.0',
  percent: 0,
  error: '',
};
updateStatusListener({}, updateState);
assert.deepEqual(updateStatuses, [updateState]);
cancelUpdateStatus();
assert.deepEqual(calls.removeListener.at(-1), ['update:status', updateStatusListener]);

const onCountBefore = calls.on.length;
const removeCountBefore = calls.removeListener.length;
assert.equal(typeof exposedApi.tiktok.onEvent(null), 'function');
assert.equal(typeof exposedApi.tiktok.onStatus(undefined), 'function');
assert.equal(typeof exposedApi.update.onStatus(null), 'function');
assert.equal(calls.on.length, onCountBefore);
assert.equal(calls.removeListener.length, removeCountBefore);

console.log('preload.test.mjs: PASS');
