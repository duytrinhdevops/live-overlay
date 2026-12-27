import {
  ITEM,
  MAGNET_PICKUP_MULT,
  MAGNET_PULL_RADIUS,
  MAGNET_PULL_SPEED,
  TOP_RADIUS,
} from './config.js';

const FULL_TURN = Math.PI * 2;
const SPAWN_ATTEMPTS = 5;
const SPAWN_JITTER = 0.2;
const MIN_TOP_GAP = 1.5 * TOP_RADIUS;
const GAP_MARGIN = 1e-9;
const TIME_EPSILON = 1e-12;

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function readArena(ctx) {
  const arena = ctx && typeof ctx === 'object' ? ctx.arena : null;
  if (!arena || typeof arena !== 'object') return null;
  if (!isFiniteNumber(arena.cx) || !isFiniteNumber(arena.cy) || !isFiniteNumber(arena.r)) return null;
  if (arena.r < 0) return null;
  return arena;
}

function readTops(ctx) {
  return ctx && typeof ctx === 'object' && Array.isArray(ctx.tops) ? ctx.tops : null;
}

// Chỉ chọn trong các loại đã mở khoá theo thời gian trận; không truyền elapsed thì coi như mở hết.
function pickType(random, elapsed) {
  const open = ITEM.types.filter((entry) => !(entry.after > elapsed));
  const total = open.reduce((sum, entry) => sum + entry.weight, 0);
  if (!(total > 0)) return ITEM.types[0].type;
  const roll = random() * total;
  let accumulated = 0;
  for (const entry of open) {
    accumulated += entry.weight;
    if (roll < accumulated) return entry.type;
  }
  return open[open.length - 1].type;
}

function isClearOfAliveTops(x, y, tops) {
  if (!tops) return true;
  for (const top of tops) {
    if (!top || !top.alive || !isFiniteNumber(top.x) || !isFiniteNumber(top.y)) continue;
    if (Math.hypot(x - top.x, y - top.y) < MIN_TOP_GAP + GAP_MARGIN) return false;
  }
  return true;
}

function findSpawnPoint(arena, tops, random) {
  const radius = arena.r * ITEM.spawnRadiusRatio;
  for (let attempt = 0; attempt < SPAWN_ATTEMPTS; attempt += 1) {
    const angle = random() * FULL_TURN;
    const distance = radius * Math.sqrt(random());
    const x = arena.cx + Math.cos(angle) * distance;
    const y = arena.cy + Math.sin(angle) * distance;
    if (isClearOfAliveTops(x, y, tops)) return { x, y };
  }
  return null;
}

function nextSpawnDelay(everySec, random) {
  return everySec * (1 - SPAWN_JITTER + random() * SPAWN_JITTER * 2);
}

export function createItems({ rng } = {}) {
  const random = typeof rng === 'function' ? rng : () => 0.5;
  const items = [];
  let spawnTimer = -1;
  let nextId = 1;

  function count() {
    return items.length;
  }

  function reset() {
    items.length = 0;
    // -1 nghĩa là chưa hẹn giờ: lần update bật lại sẽ rút thời gian chờ mới theo rng.
    spawnTimer = -1;
  }

  function snapshot() {
    const result = [];
    for (const item of items) {
      const left = Math.max(0, item.ttl - item.age);
      const life = item.ttl > 0 ? Math.max(0, Math.min(1, left / item.ttl)) : 0;
      result.push({ id: item.id, type: item.type, x: item.x, y: item.y, life, left });
    }
    return result;
  }

  function pullItems(tops, step) {
    if (!tops || !(step > 0)) return;
    const maxMove = MAGNET_PULL_SPEED * step;
    for (const top of tops) {
      if (!top || !top.alive || !(top.magnet > 0)) continue;
      if (!isFiniteNumber(top.x) || !isFiniteNumber(top.y)) continue;
      for (const item of items) {
        const dx = top.x - item.x;
        const dy = top.y - item.y;
        const distance = Math.hypot(dx, dy);
        if (distance <= 0 || distance > MAGNET_PULL_RADIUS) continue;
        const move = Math.min(distance, maxMove);
        item.x += (dx / distance) * move;
        item.y += (dy / distance) * move;
      }
    }
  }
  function pickWithTop(top, onPickup) {
    if (!top || !top.alive || !isFiniteNumber(top.x) || !isFiniteNumber(top.y)) return;
    const topRadius = isFiniteNumber(top.radius) ? top.radius : TOP_RADIUS;
    const magnetMult = top.magnet > 0 ? MAGNET_PICKUP_MULT : 1;
    const reach = (topRadius + ITEM.radius) * magnetMult;
    const reachSq = reach * reach;
    let nearest = -1;
    let nearestDistSq = Infinity;
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      const dx = item.x - top.x;
      const dy = item.y - top.y;
      const distSq = dx * dx + dy * dy;
      if (distSq <= reachSq && distSq < nearestDistSq) {
        nearest = index;
        nearestDistSq = distSq;
      }
    }
    if (nearest < 0) return;
    const picked = items[nearest];
    if (typeof onPickup === 'function') onPickup(picked, top);
    items.splice(nearest, 1);
  }

  function trySpawn(arena, tops, elapsed) {
    const point = findSpawnPoint(arena, tops, random);
    if (!point) return;
    const type = pickType(random, elapsed);
    items.push({ id: nextId, type, x: point.x, y: point.y, age: 0, ttl: ITEM.ttl });
    nextId += 1;
  }

  function update(dt, ctx) {
    const step = isFiniteNumber(dt) && dt > 0 ? dt : 0;
    const arena = readArena(ctx);

    for (let index = items.length - 1; index >= 0; index -= 1) {
      const item = items[index];
      item.age += step;
      let outside = false;
      if (arena) {
        const dx = item.x - arena.cx;
        const dy = item.y - arena.cy;
        outside = dx * dx + dy * dy > arena.r * arena.r;
      }
      if (item.age >= item.ttl || outside) items.splice(index, 1);
    }

    const tops = readTops(ctx);
    if (tops) pullItems(tops, step);
    const onPickup = ctx && typeof ctx === 'object' ? ctx.onPickup : null;
    if (tops) {
      // Duyệt từng quay và xoá ngay sau khi nhặt để quay sau không nhặt trùng.
      for (const top of tops) pickWithTop(top, onPickup);
    }

    const settings = ctx && typeof ctx === 'object' ? ctx.settings : null;
    const itemSettings = settings && typeof settings === 'object' ? settings.items : null;
    if (!itemSettings || !itemSettings.enabled || !arena) return;
    if (!isFiniteNumber(itemSettings.spawnEverySec) || !isFiniteNumber(itemSettings.maxOnField)) return;
    const everySec = itemSettings.spawnEverySec;
    const cap = Math.min(Math.floor(itemSettings.maxOnField), ITEM.maxHard);
    if (!(everySec > 0) || !(cap > 0)) return;

    if (spawnTimer < 0) spawnTimer = nextSpawnDelay(everySec, random);
    spawnTimer -= step;
    if (spawnTimer > TIME_EPSILON) return;
    spawnTimer = nextSpawnDelay(everySec, random);
    if (items.length >= cap) return;
    trySpawn(arena, tops, ctx && isFiniteNumber(ctx.elapsed) ? ctx.elapsed : Infinity);
  }

  return { update, snapshot, reset, count };
}