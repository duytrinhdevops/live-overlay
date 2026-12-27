import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEFAULT_BASE = process.env.GIFT_API_BASE || '';
const DEFAULT_OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/data/gift-catalog.js');
const PAGE_SIZE = 500;
const POPULAR_LIMIT = 60;
const REQUEST_DELAY_MS = 1500;
const USER_AGENT = 'tb3d-catalog-update';
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/g;
const UNSAFE_RE = /[<>"\\]/g;

function cleanGiftName(value) {
  return String(value ?? '')
    .replace(CONTROL_RE, '')
    .replace(UNSAFE_RE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

function normalizeCoins(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.floor(number);
}

function escapeSingleQuoted(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildCatalogModule(items, dateString, popularIds = []) {
  const normalized = [];
  const seen = new Set();

  for (const item of Array.isArray(items) ? items : []) {
    if (!item || item.giftId === undefined || item.giftId === null) continue;
    const id = String(item.giftId).trim();
    const name = cleanGiftName(item.giftName);
    if (!id || !name) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    normalized.push({ id, name, coins: normalizeCoins(item.diamondCount) });
  }

  normalized.sort((a, b) => (
    a.coins - b.coins
    || a.name.localeCompare(b.name, 'vi')
    || a.id.localeCompare(b.id, 'vi')
  ));

  const catalogIds = new Set(normalized.map((item) => item.id));
  const popular = [];
  const popularSeen = new Set();
  for (const rawId of Array.isArray(popularIds) ? popularIds : []) {
    if (rawId === undefined || rawId === null) continue;
    const id = String(rawId).trim();
    if (!id || !catalogIds.has(id) || popularSeen.has(id)) continue;
    popularSeen.add(id);
    popular.push(id);
  }

  const safeDate = String(dateString ?? '').replace(/[\r\n]+/g, ' ');
  const lines = [
    `// Danh sách quà TikTok (ID, tên, xu) — bản chụp từ API công khai GIFT_API_BASE/api/gift-catalog ngày ${safeDate}.`,
    '// game offline nên chỉ nhúng bản chụp; khi chạy không gọi mạng.',
    '// Mỗi phần tử: [giftId, giftName, diamondCount]; khớp quà theo ID.',
    '',
    'export const GIFT_CATALOG = [',
    ...normalized.map((item) => `  ['${escapeSingleQuoted(item.id)}', '${escapeSingleQuoted(item.name)}', ${item.coins}],`),
    '];',
    '',
    `export const POPULAR_GIFT_IDS = [${popular.map((id) => `'${escapeSingleQuoted(id)}'`).join(', ')}];`,
    '',
  ];
  return lines.join('\n');
}

function parseArgs(argv) {
  let out = DEFAULT_OUT;
  let base = DEFAULT_BASE;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out') {
      const value = argv[i + 1];
      if (!value) throw new Error('Thiếu đường dẫn sau --out.');
      out = path.resolve(value);
      i += 1;
    } else if (arg === '--base') {
      const value = argv[i + 1];
      if (!value) throw new Error('Thiếu URL sau --base.');
      base = value.replace(/\/+$/, '');
      i += 1;
    } else {
      throw new Error(`Tham số không hợp lệ: ${arg}`);
    }
  }
  return { out, base };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson(request, url) {
  if (request.started) await sleep(REQUEST_DELAY_MS);
  request.started = true;
  let response;
  try {
    response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    });
  } catch (error) {
    throw new Error(`Lỗi mạng khi gọi ${url}: ${error.message}`);
  }
  if (!response.ok) throw new Error(`Máy chủ trả về mã ${response.status} khi gọi ${url}.`);
  try {
    return await response.json();
  } catch (error) {
    throw new Error(`Dữ liệu trả về không phải JSON hợp lệ từ ${url}: ${error.message}`);
  }
}

function readItems(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.items)) return payload.items;
  if (payload && Array.isArray(payload.gifts)) return payload.gifts;
  return [];
}

function readTotal(payload, fallback) {
  const total = payload && typeof payload === 'object' ? Number(payload.total) : NaN;
  return Number.isFinite(total) && total >= 0 ? total : fallback;
}

async function updateCatalog({ out, base }) {
  const request = { started: false };
  const items = [];
  let offset = 0;
  let total = Infinity;

  while (offset < total) {
    const url = `${base}/api/gift-catalog?limit=${PAGE_SIZE}&offset=${offset}`;
    const payload = await fetchJson(request, url);
    const pageItems = readItems(payload);
    items.push(...pageItems);
    offset += PAGE_SIZE;
    total = readTotal(payload, pageItems.length < PAGE_SIZE ? offset : Infinity);
    if (pageItems.length === 0) break;
  }

  const popularPayload = await fetchJson(request, `${base}/api/gift-catalog?limit=${POPULAR_LIMIT}&sort=recent`);
  const popularIds = readItems(popularPayload).map((item) => item && item.giftId);

  const today = new Date().toISOString().slice(0, 10);
  const source = buildCatalogModule(items, today, popularIds);
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, source, 'utf8');
  console.log(`Đã cập nhật ${items.length} quà vào ${out}.`);
}

const isMain = process.argv[1]
  && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  try {
    const options = parseArgs(process.argv.slice(2));
    await updateCatalog(options);
  } catch (error) {
    console.error(`Không cập nhật được danh mục quà: ${error.message}`);
    process.exitCode = 1;
  }
}
