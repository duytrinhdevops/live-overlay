import teamBattleManifest from '../games/team-battle/manifest.js';
import marbleRaceManifest from '../games/marble-race/manifest.js';
import towerDefenseManifest from '../games/tower-defense/manifest.js';
import spinningTopManifest from '../games/spinning-top/manifest.js';
import dungeonManifest from '../games/dungeon/manifest.js';
import templeManifest from '../games/temple/manifest.js';
import barManifest from '../games/bar/manifest.js';

const ID_PATTERN = /^[a-z0-9-]{1,32}$/;
const STATUSES = new Set(['ready', 'soon']);

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function validateManifest(m) {
  const errors = [];
  if (typeof m !== 'object' || m === null || Array.isArray(m)) {
    return { ok: false, errors: ['Manifest phải là một đối tượng.'] };
  }

  if (typeof m.id !== 'string' || !ID_PATTERN.test(m.id)) {
    errors.push('id phải khớp mẫu /^[a-z0-9-]{1,32}$/.');
  }
  if (!isNonEmptyString(m.name)) errors.push('name phải là chuỗi không rỗng.');
  if (!isNonEmptyString(m.tagline)) errors.push('tagline phải là chuỗi không rỗng.');
  if (!isNonEmptyString(m.description)) errors.push('description phải là chuỗi không rỗng.');
  if (
    !Array.isArray(m.tags) ||
    m.tags.length < 1 ||
    m.tags.length > 4 ||
    !m.tags.every(isNonEmptyString)
  ) {
    errors.push('tags phải là mảng từ 1 đến 4 chuỗi không rỗng.');
  }
  if (typeof m.version !== 'string') errors.push('version phải là chuỗi.');
  if (!STATUSES.has(m.status)) errors.push('status phải là ready hoặc soon.');
  if (
    typeof m.view !== 'object' ||
    m.view === null ||
    !Number.isInteger(m.view.width) ||
    m.view.width < 270 ||
    m.view.width > 1920
  ) {
    errors.push('view.width phải là số nguyên từ 270 đến 1920.');
  }
  if (
    typeof m.view !== 'object' ||
    m.view === null ||
    !Number.isInteger(m.view.height) ||
    m.view.height < 480 ||
    m.view.height > 1920
  ) {
    errors.push('view.height phải là số nguyên từ 480 đến 1920.');
  }
  if (!isNonEmptyString(m.cover)) errors.push('cover phải là chuỗi không rỗng.');

  return { ok: errors.length === 0, errors };
}

export const GAMES = [
  {
    manifest: teamBattleManifest,
    load: async () => {
      await import('../games/team-battle/styles.js');
      return import('../games/team-battle/plugin.js');
    },
  },
  {
    manifest: marbleRaceManifest,
    load: async () => {
      await import('../games/marble-race/styles.js');
      return import('../games/marble-race/plugin.js');
    },
  },
  {
    manifest: towerDefenseManifest,
    load: async () => {
      await import('../games/tower-defense/styles.js');
      return import('../games/tower-defense/plugin.js');
    },
  },
  {
    manifest: spinningTopManifest,
    load: async () => {
      await import('../games/spinning-top/styles.js');
      return import('../games/spinning-top/plugin.js');
    },
  },
  {
    manifest: dungeonManifest,
    load: async () => {
      await import('../games/dungeon/styles.js');
      return import('../games/dungeon/plugin.js');
    },
  },
  {
    manifest: templeManifest,
    load: async () => {
      await import('../games/temple/styles.js');
      return import('../games/temple/plugin.js');
    },
  },
  {
    manifest: barManifest,
    load: async () => {
      await import('../games/bar/styles.js');
      return import('../games/bar/plugin.js');
    },
  },
];

export function getGame(id) {
  return GAMES.find((entry) => entry.manifest.id === id) ?? null;
}

export function listManifests() {
  return GAMES.map((entry) => entry.manifest);
}
