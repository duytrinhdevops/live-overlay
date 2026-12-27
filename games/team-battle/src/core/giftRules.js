import { GIFT_CATALOG, POPULAR_GIFT_IDS } from '../data/gift-catalog.js';
import { TEAMS } from './config.js';

export const GIFT_ACTIONS = [
  { id: 'monster_red', label: 'Thả nhân vật phe Đỏ', kind: 'monster', team: TEAMS[0].id },
  { id: 'monster_blue', label: 'Thả nhân vật phe Xanh', kind: 'monster', team: TEAMS[1].id },
  { id: 'heal_red', label: 'Nạp năng lượng phe Đỏ', kind: 'heal', team: TEAMS[0].id },
  { id: 'heal_blue', label: 'Nạp năng lượng phe Xanh', kind: 'heal', team: TEAMS[1].id },
  { id: 'slow_red', label: 'Làm chậm phe Đỏ', kind: 'slow', team: TEAMS[0].id },
  { id: 'slow_blue', label: 'Làm chậm phe Xanh', kind: 'slow', team: TEAMS[1].id },
];

const ACTION_BY_ID = new Map(GIFT_ACTIONS.map((action) => [action.id, action]));
const GIFT_ID_PATTERN = /^[A-Za-z0-9_-]{1,20}$/;

export const DEFAULT_RULES = [
  { giftId: '5655', action: 'heal_red' },
  { giftId: '5269', action: 'heal_blue' },
  { giftId: '5487', action: 'slow_red' },
  { giftId: '8635', action: 'slow_blue' },
  { giftId: '5660', action: 'monster_red' },
  { giftId: '6766', action: 'monster_blue' },
];

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getAction(id) {
  return ACTION_BY_ID.get(id) || null;
}

export function createDefaultSettings() {
  return {
    rules: DEFAULT_RULES.map((rule) => ({ ...rule })),
    fallbackTiers: true,
  };
}

export function sanitizeSettings(raw) {
  if (!isRecord(raw)) return createDefaultSettings();

  let rules;
  if (!Array.isArray(raw.rules)) {
    rules = createDefaultSettings().rules;
  } else {
    const byGiftId = new Map();
    for (const entry of raw.rules) {
      if (!isRecord(entry) || entry.giftId == null) continue;
      const giftId = String(entry.giftId).trim();
      if (!GIFT_ID_PATTERN.test(giftId)) continue;
      if (!ACTION_BY_ID.has(entry.action)) continue;
      byGiftId.set(giftId, { giftId, action: entry.action });
    }
    rules = Array.from(byGiftId.values()).slice(0, 100);
  }

  return {
    rules,
    fallbackTiers: raw.fallbackTiers !== false,
  };
}

export function findRule(settings, giftId) {
  if (!isRecord(settings) || !Array.isArray(settings.rules) || giftId == null) return null;
  const target = String(giftId);
  let found = null;
  for (const rule of settings.rules) {
    if (isRecord(rule) && rule.giftId != null && String(rule.giftId) === target) {
      found = getAction(rule.action);
    }
  }
  return found;
}

let catalogMap = null;

function getCatalogMap() {
  if (catalogMap) return catalogMap;
  catalogMap = new Map();
  for (const entry of GIFT_CATALOG) {
    const id = String(entry[0]);
    catalogMap.set(id, { id, name: entry[1], coins: entry[2] });
  }
  return catalogMap;
}

export function getCatalogEntry(giftId) {
  if (giftId == null) return null;
  const entry = getCatalogMap().get(String(giftId).trim());
  return entry ? { ...entry } : null;
}

export function giftLabel(giftId) {
  const entry = getCatalogEntry(giftId);
  if (!entry) return `Quà #${String(giftId)} (ngoài danh sách)`;
  return `${entry.name} — ${entry.coins} xu #${entry.id}`;
}

function normalizeText(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function compareCatalogEntries(a, b) {
  if (a.coins !== b.coins) return a.coins - b.coins;
  return String(a.name).localeCompare(String(b.name), 'vi');
}

export function searchCatalog(query, limit = 40) {
  const max = Number.isFinite(Number(limit)) ? Math.max(0, Math.floor(Number(limit))) : 40;
  const entries = Array.from(getCatalogMap().values());
  const popularIds = POPULAR_GIFT_IDS.map((id) => String(id));
  const popularRank = new Map(popularIds.map((id, index) => [id, index]));
  const trimmed = String(query ?? '').trim();
  const normalizedQuery = normalizeText(trimmed);
  const idQuery = normalizeText(trimmed.startsWith('#') ? trimmed.slice(1) : trimmed);

  if (!normalizedQuery) {
    const popular = popularIds
      .map((id) => getCatalogMap().get(id))
      .filter(Boolean)
      .slice(0, max)
      .map((entry) => ({ ...entry, popular: true }));
    const rest = entries
      .filter((entry) => !popularRank.has(entry.id))
      .sort(compareCatalogEntries)
      .slice(0, Math.max(0, max - popular.length))
      .map((entry) => ({ ...entry, popular: false }));
    return popular.concat(rest);
  }

  const matched = [];
  for (const entry of entries) {
    const name = normalizeText(entry.name);
    const id = normalizeText(entry.id);
    const coins = String(entry.coins);
    const exact = id === idQuery || coins === trimmed;
    const starts = name.startsWith(normalizedQuery);
    const contains = name.includes(normalizedQuery);
    if (!exact && !starts && !contains) continue;
    matched.push({
      entry,
      group: exact ? 0 : starts ? 1 : 2,
      popular: popularRank.has(entry.id),
    });
  }

  matched.sort((a, b) => {
    if (a.group !== b.group) return a.group - b.group;
    if (a.popular !== b.popular) return a.popular ? -1 : 1;
    if (a.entry.coins !== b.entry.coins) return a.entry.coins - b.entry.coins;
    return String(a.entry.name).localeCompare(String(b.entry.name), 'vi');
  });

  return matched
    .slice(0, max)
    .map(({ entry, popular }) => ({ ...entry, popular }));
}

export function findDuplicateGiftIds(rules) {
  if (!Array.isArray(rules)) return [];
  const counts = new Map();
  const order = [];
  for (const rule of rules) {
    if (!isRecord(rule) || rule.giftId == null) continue;
    const giftId = String(rule.giftId).trim();
    if (!giftId) continue;
    if (!counts.has(giftId)) {
      counts.set(giftId, 1);
      order.push(giftId);
    } else {
      counts.set(giftId, counts.get(giftId) + 1);
    }
  }
  return order.filter((giftId) => counts.get(giftId) > 1);
}
