const GAME_ID_PATTERN = /^[a-z0-9-]{1,32}$/;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function resolveFallbackStorage(storage) {
  if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
    return storage;
  }

  if (storage == null) {
    try {
      const local = globalThis.localStorage;
      if (local && typeof local.getItem === 'function' && typeof local.setItem === 'function') {
        return local;
      }
    } catch {}
  }

  const values = new Map();
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => {
      values.set(key, String(value));
    }
  };
}

export function createGameContext({
  gameId,
  api,
  brand,
  getUsername,
  setUsername,
  exit,
  storage
} = {}) {
  if (typeof gameId !== 'string' || !GAME_ID_PATTERN.test(gameId)) {
    throw new Error('gameId không hợp lệ');
  }

  const hasTikTok = Boolean(api && api.tiktok);
  const bridge = hasTikTok
    ? {
        connectTikTok: (username) => api.tiktok.connect(username),
        disconnectTikTok: () => api.tiktok.disconnect(),
        onTikTokEvent: (callback) => api.tiktok.onEvent(callback),
        onTikTokStatus: (callback) => api.tiktok.onStatus(callback)
      }
    : null;

  let storageAdapter;
  if (api && api.storage) {
    storageAdapter = {
      loadData: async () => api.storage.load(gameId),
      saveData: async (data) => api.storage.save(gameId, data)
    };
  } else {
    const fallbackStorage = resolveFallbackStorage(storage);
    const storageKey = 'dt.' + gameId + '.data';
    storageAdapter = {
      loadData: async () => {
        try {
          const raw = fallbackStorage.getItem(storageKey);
          if (typeof raw !== 'string') return null;
          const parsed = JSON.parse(raw);
          return isPlainObject(parsed) ? parsed : null;
        } catch {
          return null;
        }
      },
      saveData: async (data) => {
        try {
          fallbackStorage.setItem(storageKey, JSON.stringify(data));
        } catch {}
      }
    };
  }

  return {
    gameId,
    bridge,
    // Chỉ game Đi bar được điều khiển chương trình ngoài.
    bar: gameId === 'bar' && api?.bar ? api.bar : null,
    storage: storageAdapter,
    settings: {
      getUsername: () => {
        if (typeof getUsername !== 'function') return '';
        try {
          const value = getUsername();
          return typeof value === 'string' ? value : '';
        } catch {
          return '';
        }
      },
      setUsername: (value) => {
        if (typeof setUsername === 'function') setUsername(value);
      }
    },
    brand: brand ?? { name: 'Live Overlay', logoUrl: '' },
    exit: () => {
      if (typeof exit === 'function') exit();
    }
  };
}
