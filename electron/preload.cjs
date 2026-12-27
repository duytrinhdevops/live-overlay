'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const subscribeTikTok = (channel, callback) => {
  if (typeof callback !== 'function') return () => {};
  const listener = (_event, payload) => {
    callback(payload);
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
};

let version = '';
try {
  const currentVersion = ipcRenderer.sendSync('app:version');
  if (typeof currentVersion === 'string') version = currentVersion;
} catch (_error) {
  version = '';
}

contextBridge.exposeInMainWorld('liveapp', {
  version,
  tiktok: {
    connect: (username) => ipcRenderer.invoke('tiktok:connect', username),
    disconnect: () => ipcRenderer.invoke('tiktok:disconnect'),
    onEvent: (callback) => subscribeTikTok('tiktok:event', callback),
    onStatus: (callback) => subscribeTikTok('tiktok:status', callback),
  },
  storage: {
    load: (gameId) => ipcRenderer.invoke('game-data:load', gameId),
    save: (gameId, data) => ipcRenderer.invoke('game-data:save', gameId, data),
  },
  settings: {
    load: () => ipcRenderer.invoke('hub-settings:load'),
    save: (data) => ipcRenderer.invoke('hub-settings:save', data),
  },
  bar: {
    start: () => ipcRenderer.invoke('bar:start'),
    stop: () => ipcRenderer.invoke('bar:stop'),
    status: () => ipcRenderer.invoke('bar:status'),
    openPanel: () => ipcRenderer.invoke('bar:panel'),
  },
  window: {
    launcher: () => ipcRenderer.invoke('window:launcher'),
    game: (view) => ipcRenderer.invoke('window:game', view),
    open: (gameId, view) => ipcRenderer.invoke('window:open', gameId, view),
    close: () => ipcRenderer.invoke('window:close'),
  },
  update: {
    state: () => ipcRenderer.invoke('update:state'),
    check: () => ipcRenderer.invoke('update:check'),
    download: () => ipcRenderer.invoke('update:download'),
    install: () => ipcRenderer.invoke('update:install'),
    onStatus: (callback) => subscribeTikTok('update:status', callback),
  },
});
