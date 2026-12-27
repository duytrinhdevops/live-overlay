import { createDefaultSettings, sanitizeSettings } from './giftRules.js';

function cloneDeep(value) {
  if (Array.isArray(value)) {
    return value.map(cloneDeep);
  }
  if (value && typeof value === 'object') {
    const copy = {};
    for (const key of Object.keys(value)) {
      copy[key] = cloneDeep(value[key]);
    }
    return copy;
  }
  return value;
}

export function createSettingsStore(storage) {
  let doc = {};
  const live = createDefaultSettings();

  async function save() {
    try {
      await storage.saveData(doc);
    } catch {
      // Lỗi lưu không được làm gián đoạn game.
    }
  }

  function updateLive(next) {
    live.rules.length = 0;
    live.rules.push(...next.rules);
    live.fallbackTiers = next.fallbackTiers;
    return live;
  }

  async function load() {
    let loaded;
    try {
      loaded = await storage.loadData();
    } catch {
      loaded = null;
    }
    doc = loaded && typeof loaded === 'object' && !Array.isArray(loaded) ? loaded : {};
    const next = doc.giftSettings === undefined
      ? createDefaultSettings()
      : sanitizeSettings(doc.giftSettings);
    return updateLive(next);
  }

  function getSettings() {
    return live;
  }

  async function setSettings(next) {
    const clean = sanitizeSettings(next);
    updateLive(clean);
    doc.giftSettings = cloneDeep(clean);
    await save();
    return live;
  }

  const matchStorage = {
    async loadData() {
      const snapshot = { ...doc };
      delete snapshot.giftSettings;
      return snapshot;
    },
    async saveData(obj) {
      const incoming = { ...(obj || {}) };
      delete incoming.giftSettings;
      Object.assign(doc, incoming);
      await save();
    },
  };

  return { load, getSettings, setSettings, matchStorage };
}
