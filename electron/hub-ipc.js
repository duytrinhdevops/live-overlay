import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStorage } from './storage.js';

export const GAME_ID_RE = /^[a-z0-9-]{1,32}$/;
export const USERNAME_RE = /^[A-Za-z0-9._]{2,24}$/;

export const LAUNCHER_VIEW = {
  width: 1100,
  height: 720,
  minWidth: 900,
  minHeight: 600
};

export const GAME_MIN = {
  width: 270,
  height: 480
};

export function isValidGameId(id) {
  return typeof id === 'string' && GAME_ID_RE.test(id);
}

export function sanitizeHubSettings(raw) {
  const data = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  let username = typeof data.tiktokUsername === 'string' ? data.tiktokUsername.trim() : '';
  if (username.startsWith('@')) {
    username = username.slice(1);
  }
  return {
    tiktokUsername: USERNAME_RE.test(username) ? username : '',
    lastGameId: isValidGameId(data.lastGameId) ? data.lastGameId : ''
  };
}

export function clampGameView(view) {
  if (!view || typeof view !== 'object' || Array.isArray(view)) {
    return { width: 540, height: 960 };
  }
  if (!Number.isFinite(view.width) || !Number.isFinite(view.height)) {
    return { width: 540, height: 960 };
  }
  const width = Math.min(1920, Math.max(GAME_MIN.width, Math.round(view.width)));
  const height = Math.min(1920, Math.max(GAME_MIN.height, Math.round(view.height)));
  return { width, height };
}

export function createGameStorages(userDataDir) {
  const dir = path.join(userDataDir, 'games');
  const cache = new Map();

  function getStore(gameId) {
    if (!isValidGameId(gameId)) {
      return null;
    }
    let store = cache.get(gameId);
    if (!store) {
      store = createStorage(dir, `${gameId}.json`);
      cache.set(gameId, store);
    }
    return store;
  }

  return {
    async load(gameId) {
      const store = getStore(gameId);
      if (!store) {
        return null;
      }
      return store.load();
    },
    async save(gameId, obj) {
      const store = getStore(gameId);
      if (!store) {
        throw new TypeError('gameId không hợp lệ');
      }
      await store.save(obj);
    }
  };
}

export function createHubSettingsStore(userDataDir) {
  const store = createStorage(userDataDir, 'hub-settings.json');
  return {
    async load() {
      const data = await store.load();
      return sanitizeHubSettings(data || {});
    },
    async save(obj) {
      await store.save(sanitizeHubSettings(obj));
    }
  };
}

export function isAppUrl(targetUrl, appRoot, devServerUrl) {
  let target;
  try {
    target = new URL(targetUrl);
  } catch {
    return false;
  }

  if (target.protocol === 'file:') {
    try {
      const root = path.resolve(appRoot);
      const file = path.resolve(fileURLToPath(target));
      const rootCmp = process.platform === 'win32' ? root.toLowerCase() : root;
      const fileCmp = process.platform === 'win32' ? file.toLowerCase() : file;
      const relative = path.relative(rootCmp, fileCmp);
      return (
        relative === '' ||
        (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
      );
    } catch {
      return false;
    }
  }

  if (typeof devServerUrl === 'string' && devServerUrl.trim() !== '') {
    try {
      return target.origin === new URL(devServerUrl).origin;
    } catch {
      return false;
    }
  }

  return false;
}
