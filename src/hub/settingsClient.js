const USERNAME_PATTERN = /^[A-Za-z0-9._]{2,24}$/;
const GAME_ID_PATTERN = /^[a-z0-9-]{1,32}$/;

export function sanitizeHubSettings(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { tiktokUsername: '', lastGameId: '' };
  }

  let tiktokUsername = '';
  if (typeof raw.tiktokUsername === 'string') {
    const cleaned = raw.tiktokUsername.trim().replace(/^@/, '');
    if (USERNAME_PATTERN.test(cleaned)) tiktokUsername = cleaned;
  }

  const lastGameId = typeof raw.lastGameId === 'string' && GAME_ID_PATTERN.test(raw.lastGameId)
    ? raw.lastGameId
    : '';

  return { tiktokUsername, lastGameId };
}

function createMemoryStorage() {
  const data = new Map();
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    }
  };
}

function resolveStorage(storage) {
  if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
    return storage;
  }
  if (storage == null) {
    try {
      const local = globalThis.localStorage;
      if (local && typeof local.getItem === 'function' && typeof local.setItem === 'function') {
        return local;
      }
    } catch {
      // localStorage có thể bị chặn trong môi trường hạn chế; dùng bộ nhớ tạm
    }
  }
  return createMemoryStorage();
}

export function createSettingsClient({ api = null, storage } = {}) {
  const store = resolveStorage(storage);
  let current = { tiktokUsername: '', lastGameId: '' };

  async function load() {
    try {
      if (api && api.settings) {
        current = sanitizeHubSettings(await api.settings.load());
      } else {
        const raw = store.getItem('dt.settings');
        current = sanitizeHubSettings(raw ? JSON.parse(raw) : null);
      }
    } catch {
      current = { tiktokUsername: '', lastGameId: '' };
    }
    return { ...current };
  }

  async function save(partial) {
    current = sanitizeHubSettings({ ...current, ...partial });
    try {
      if (api && api.settings) {
        await api.settings.save({ ...current });
      } else {
        store.setItem('dt.settings', JSON.stringify(current));
      }
    } catch {
      // Lỗi ghi không chặn cài đặt cục bộ
    }
    return { ...current };
  }

  function get() {
    return { ...current };
  }

  function getUsername() {
    return current.tiktokUsername;
  }

  function setUsername(name) {
    void save({ tiktokUsername: name }).catch(() => {});
  }

  function setLastGame(id) {
    void save({ lastGameId: id }).catch(() => {});
  }

  return { load, get, save, getUsername, setUsername, setLastGame };
}
