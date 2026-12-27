import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildCatalogModule } from '../scripts/update-gift-catalog.mjs';

const longName = 'Một món quà có tên rất dài để kiểm tra việc cắt bớt bốn mươi ký tự';
const items = [
  { giftId: 3, giftName: "Quà 'đặc biệt' <3", diamondCount: 20 },
  { giftId: '1', giftName: longName, diamondCount: 50 },
  { giftId: 4, giftName: '   ', diamondCount: 999 },
  { giftId: 5, giftName: "Quà 'đặc biệt' <3", diamondCount: 5 },
];

const source = buildCatalogModule(items, '2026-12-24', ['5', '999', '1']);
const header = source.slice(0, source.indexOf('export const GIFT_CATALOG'));
assert.match(header, /GIFT_API_BASE/);
assert.match(header, /2026-12-24/);
assert.match(header.toLowerCase(), /game offline nên chỉ nhúng bản chụp/);
assert.match(source, /export const GIFT_CATALOG = \[/);
assert.match(source, /export const POPULAR_GIFT_IDS = \[/);

const dir = mkdtempSync(path.join(os.tmpdir(), 'tb3d-gift-catalog-'));
const file = path.join(dir, 'gift-catalog.mjs');
try {
  writeFileSync(file, source, 'utf8');
  const mod = await import(pathToFileURL(file).href);
  assert.ok(Array.isArray(mod.GIFT_CATALOG));
  assert.equal(mod.GIFT_CATALOG.length, 3);

  for (const [id, name, coins] of mod.GIFT_CATALOG) {
    assert.equal(typeof id, 'string');
    assert.equal(typeof name, 'string');
    assert.ok(name.length <= 40);
    assert.ok(!name.includes('<'));
    assert.ok(!name.includes('"'));
    assert.ok(!name.includes('\\'));
    assert.ok(Number.isInteger(coins));
    assert.ok(coins >= 0);
  }

  assert.deepEqual(
    mod.GIFT_CATALOG.map((entry) => entry[2]),
    [5, 20, 50],
  );
  assert.equal(mod.GIFT_CATALOG[0][0], '5');
  assert.equal(mod.GIFT_CATALOG[1][0], '3');
  assert.equal(mod.GIFT_CATALOG[0][1], "Quà 'đặc biệt' 3");
  assert.equal(mod.GIFT_CATALOG[1][1], "Quà 'đặc biệt' 3");
  assert.equal(
    mod.GIFT_CATALOG.find((entry) => entry[0] === '1')[1],
    longName.slice(0, 40),
  );

  const catalogIds = new Set(mod.GIFT_CATALOG.map((entry) => entry[0]));
  assert.deepEqual(mod.POPULAR_GIFT_IDS, ['5', '1']);
  for (const id of mod.POPULAR_GIFT_IDS) assert.ok(catalogIds.has(id));
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log('update-gift-catalog: PASS');
