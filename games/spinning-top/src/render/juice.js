import { ARENA, COLORS, ITEM_COLORS, LIMITS, TOP_RADIUS, VIEW } from '../core/config.js';
import { SKILL_LABELS } from '../core/settings.js';
const TAU = Math.PI * 2;
// Cùng bộ font với HUD: font chung 'sans-serif' trên Windows/OBS có thể thiếu glyph tiếng Việt hoặc không có độ đậm 800.
const FONT_FAMILY = '"Segoe UI", Arial, sans-serif';
const POPUP_OUTLINE_WIDTH = 3;
const MAX_GHOSTS = 16;
const MAX_POPUPS = 12;
const MAX_RECENT = 64;
const DEDUPE_SECONDS = 0.3;
const GHOST_LIFE = 0.8;
const GHOST_SPEED = 240;
const GHOST_END_SCALE = 0.25;
const POPUP_LIFE = 1.1;
const POPUP_RISE = 40;
const POPUP_POP_TIME = 0.15;
const POPUP_POP_SCALE = 1.35;
const POPUP_FADE_RATIO = 0.3;
const POPUP_EDGE = 8;
// Rung khung hình: chỉ sự kiện hiếm và quan trọng, trần rất thấp. Va chạm/đập tường xảy ra hàng chục lần mỗi giây nên KHÔNG rung,
// nếu không đông quay là khung hình lắc suốt và người xem không nhìn được gì.
const SHAKE_MAX = 4;
const SHAKE_DECAY = 9;
const SHAKE_MIN = 0.02;
const FLASH_DECAY = 2.5;
const COLOR_YELLOW = '#ffd84d', COLOR_BOOST = '#ffa53a', COLOR_REVIVE = '#5dffb0';
const COLOR_OUTLINE = 'rgba(0,0,0,0.85)';
const SIZE_LARGE = 36, SIZE_MEDIUM = 30, SIZE_SMALL = 24;
const SIMPLE_POPUPS = new Map([
  ['shockwave', ['SÓNG XUNG KÍCH!', COLORS.primary, SIZE_LARGE]],
  ['shield', ['KHIÊN!', COLORS.primary, SIZE_MEDIUM]],
  ['boost', ['TĂNG TỐC!', COLOR_BOOST, SIZE_MEDIUM]],
  ['revive', ['HỒI SINH!', COLOR_REVIVE, SIZE_LARGE]],
  ['heal', ['HỒI ĐÀ!', ITEM_COLORS.heal, SIZE_LARGE]],
  ['giant', ['KHỔNG LỒ!', ITEM_COLORS.giant, SIZE_LARGE]],
  ['magnet', ['NAM CHÂM!', ITEM_COLORS.magnet, SIZE_LARGE]],
]);
function readCoord(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
function normalizeHue(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return ((value % 360) + 360) % 360;
}
function readString(value) { return typeof value === 'string' ? value : ''; }
// Chặn key kế thừa như "toString" lọt vào nhãn hoặc màu.
function hasOwnKey(map, key) {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(map, key);
}
function itemColor(item) {
  return hasOwnKey(ITEM_COLORS, item) ? ITEM_COLORS[item] : COLORS.text;
}
function pickupText(item) {
  if (!hasOwnKey(SKILL_LABELS, item)) return 'NHẶT VẬT PHẨM!';
  const label = SKILL_LABELS[item];
  if (typeof label !== 'string' || !label) return 'NHẶT VẬT PHẨM!';
  return 'NHẶT ' + label.toUpperCase() + '!';
}
function findTop(tops, id) {
  if (id === null || id === undefined) return null;
  for (let i = 0; i < tops.length; i += 1) {
    if (tops[i] && tops[i].id === id) return tops[i];
  }
  return null;
}
function makeGhost() { return { active: false, x: 0, y: 0, vx: 0, vy: 0, hue: 0, name: '', avatarUrl: '', life: 0 }; }
function makePopup() { return { active: false, text: '', x: 0, y: 0, color: '', size: SIZE_MEDIUM, life: 0 }; }
function makeRecent() { return { id: null, text: '', time: -1 }; }
function roundTenth(value) { return Math.round(value * 10) / 10 || 0; }
function clampRange(value, lo, hi, fallback) {
  if (hi < lo) return fallback;
  return value < lo ? lo : value > hi ? hi : value;
}
export function createJuice({ rng } = {}) {
  const random = typeof rng === 'function' ? rng : () => 0.5;
  const ghosts = Array.from({ length: MAX_GHOSTS }, makeGhost);
  const popups = Array.from({ length: MAX_POPUPS }, makePopup);
  const recent = Array.from({ length: MAX_RECENT }, makeRecent);
  let ghostNext = 0, popupNext = 0, recentNext = 0, clock = 0, shakeAmp = 0, flashAlpha = 0;
  function addShake(amount) { shakeAmp = Math.min(SHAKE_MAX, shakeAmp + amount); }
  function addFlash(alpha) { flashAlpha = Math.max(flashAlpha, alpha); }
  function eventHue(event, tops) {
    if (typeof event.hue === 'number' && Number.isFinite(event.hue)) return normalizeHue(event.hue);
    const top = findTop(tops, event.id);
    return top ? normalizeHue(top.hue) : 0;
  }
  function addGhost(x, y, hue, name, avatarUrl, arena) {
    const slot = ghosts[ghostNext];
    ghostNext = (ghostNext + 1) % MAX_GHOSTS;
    let cx = ARENA.cx, cy = ARENA.cy;
    if (arena && readCoord(arena.cx) !== null && readCoord(arena.cy) !== null) {
      cx = arena.cx; cy = arena.cy;
    }
    slot.active = true; slot.x = x; slot.y = y; slot.hue = hue;
    slot.name = name; slot.avatarUrl = avatarUrl; slot.life = GHOST_LIFE;
    const dx = x - cx, dy = y - cy, dist = Math.hypot(dx, dy);
    if (dist > 0) {
      slot.vx = (dx / dist) * GHOST_SPEED; slot.vy = (dy / dist) * GHOST_SPEED;
    } else {
      const angle = random() * TAU;
      slot.vx = Math.cos(angle) * GHOST_SPEED; slot.vy = Math.sin(angle) * GHOST_SPEED;
    }
  }
  function isDuplicate(id, text) {
    const keyId = id === undefined ? null : id;
    for (let i = 0; i < MAX_RECENT; i += 1) {
      const entry = recent[i];
      if (entry.text === text && entry.id === keyId && clock - entry.time < DEDUPE_SECONDS) return true;
    }
    return false;
  }
  function addPopup(text, x, y, color, size, id) {
    if (isDuplicate(id, text)) return;
    const entry = recent[recentNext];
    entry.id = id === undefined ? null : id; entry.text = text; entry.time = clock;
    recentNext = (recentNext + 1) % MAX_RECENT;
    const slot = popups[popupNext];
    popupNext = (popupNext + 1) % MAX_POPUPS;
    slot.active = true; slot.text = text; slot.x = x; slot.y = y;
    slot.color = color; slot.size = size; slot.life = POPUP_LIFE;
  }
  function emitPopup(event, text, color, size) {
    const x = readCoord(event.x), y = readCoord(event.y);
    if (x === null || y === null) return;
    addPopup(text, x, y, color, size, event.id);
  }
  function handlePickup(event) {
    emitPopup(event, pickupText(event.item), itemColor(event.item), SIZE_LARGE);
  }
  function handleOut(event, snap, tops) {
    addShake(event.by !== null && event.by !== undefined ? 2.5 : 1.5);
    const x = readCoord(event.x), y = readCoord(event.y);
    if (x === null || y === null) return;
    const victim = findTop(tops, event.id);
    const hue = eventHue(event, tops);
    const name = readString(victim && victim.name) || readString(event.name);
    const avatarUrl = readString(victim && victim.avatarUrl) || readString(event.avatarUrl);
    addGhost(x, y, hue, name, avatarUrl, snap.arena);
    const by = event.by;
    let byName = readString(event.byName).trim();
    if (by !== null && by !== undefined && by !== '') {
      if (!byName && typeof by === 'object') byName = readString(by.name).trim();
      if (!byName) {
        const byTop = findTop(tops, typeof by === 'object' ? by.id : by);
        if (byTop) byName = readString(byTop.name).trim();
      }
      if (byName) {
        addPopup(byName + ' hạ gục!', x, y, COLOR_YELLOW, SIZE_LARGE, event.id);
        return;
      }
    }
    if (event.reason === 'spin') addPopup('HẾT ĐÀ', x, y, COLORS.dim, SIZE_SMALL, event.id);
    else addPopup('RƠI KHỎI SÀN!', x, y, COLORS.secondary, SIZE_LARGE, event.id);
  }
  function handleEvent(event, snap, tops) {
    const type = event.type;
    if (type === 'out') { handleOut(event, snap, tops); return; }
    if (type === 'wall') return;
    // va chạm và đập tường không rung khung hình (xem SHAKE_MAX)
    if (type === 'hit') return;
    if (type === 'pickup') { handlePickup(event); return; }
    if (type === 'win') { addFlash(0.5); addShake(4); return; }
    if (type === 'go') { addFlash(0.35); return; }
    if (type === 'dash') {
      emitPopup(event, 'LAO THẲNG!', 'hsl(' + eventHue(event, tops) + ',90%,62%)', SIZE_MEDIUM);
      return;
    }
    if (type === 'shockwave') addShake(3);
    const spec = SIMPLE_POPUPS.get(type);
    if (spec) emitPopup(event, spec[0], spec[1], spec[2]);
  }
  function onSnapshot(snap) {
    if (!snap || typeof snap !== 'object') return;
    const tops = Array.isArray(snap.tops) ? snap.tops : [];
    const events = Array.isArray(snap.fx) ? snap.fx : [];
    const limit = Math.min(events.length, LIMITS.maxFxPerSnapshot);
    for (let i = 0; i < limit; i += 1) {
      const event = events[i];
      if (event && typeof event === 'object') handleEvent(event, snap, tops);
    }
  }
  function update(dt) {
    let step = Number(dt);
    if (!Number.isFinite(step) || step <= 0) step = 0;
    clock += step;
    for (let i = 0; i < MAX_GHOSTS; i += 1) {
      const slot = ghosts[i];
      if (!slot.active) continue;
      slot.life -= step;
      if (slot.life <= 0) { slot.active = false; continue; }
      slot.x += slot.vx * step; slot.y += slot.vy * step;
    }
    for (let i = 0; i < MAX_POPUPS; i += 1) {
      const slot = popups[i];
      if (!slot.active) continue;
      slot.life -= step;
      if (slot.life <= 0) { slot.active = false; continue; }
      slot.y -= POPUP_RISE * step;
    }
    shakeAmp *= Math.exp(-SHAKE_DECAY * step);
    if (shakeAmp < SHAKE_MIN) shakeAmp = 0;
    flashAlpha = Math.max(0, flashAlpha - FLASH_DECAY * step);
  }
  function shake() {
    if (shakeAmp <= 0) return { x: 0, y: 0 };
    const x = roundTenth((random() * 2 - 1) * shakeAmp), y = roundTenth((random() * 2 - 1) * shakeAmp);
    return { x, y };
  }
  function drawGhosts(ctx, imageFor) {
    if (!ctx) return;
    const getImage = typeof imageFor === 'function' ? imageFor : null;
    for (let i = 0; i < MAX_GHOSTS; i += 1) {
      const slot = ghosts[i];
      if (!slot.active) continue;
      const progress = Math.min(1, Math.max(0, 1 - slot.life / GHOST_LIFE));
      const scale = 1 - (1 - GHOST_END_SCALE) * progress, radius = TOP_RADIUS * scale;
      ctx.globalAlpha = Math.min(1, Math.max(0, slot.life / GHOST_LIFE));
      const image = getImage ? getImage(slot.avatarUrl) : null;
      if (image) {
        ctx.save(); ctx.beginPath(); ctx.arc(slot.x, slot.y, radius, 0, TAU); ctx.clip();
        ctx.drawImage(image, slot.x - radius, slot.y - radius, radius * 2, radius * 2);
        ctx.restore();
      } else {
        const name = readString(slot.name).trim();
        ctx.fillStyle = COLORS.text;
        ctx.font = 'bold ' + Math.max(8, Math.round(radius * 0.9)) + 'px ' + FONT_FAMILY;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(name ? Array.from(name)[0].toUpperCase() : '?', slot.x, slot.y);
      }
      ctx.strokeStyle = 'hsl(' + slot.hue + ',90%,60%)';
      ctx.lineWidth = Math.max(1.5, 4 * scale);
      ctx.beginPath(); ctx.arc(slot.x, slot.y, radius, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function drawPopups(ctx) {
    if (!ctx) return;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (let i = 0; i < MAX_POPUPS; i += 1) {
      const slot = popups[i];
      if (!slot.active) continue;
      const age = POPUP_LIFE - slot.life;
      const scale = age < POPUP_POP_TIME
        ? POPUP_POP_SCALE - (POPUP_POP_SCALE - 1) * Math.max(0, age) / POPUP_POP_TIME
        : 1;
      const fadeStart = POPUP_LIFE * POPUP_FADE_RATIO;
      const alpha = slot.life < fadeStart ? Math.max(0, slot.life / fadeStart) : 1;
      const size = slot.size * scale;
      const halfW = Math.min(VIEW.width * 0.45, slot.text.length * size * 0.34 + size * 0.5);
      const x = clampRange(slot.x, halfW + POPUP_EDGE, VIEW.width - halfW - POPUP_EDGE, VIEW.width * 0.5);
      const halfH = size * 0.65 + POPUP_EDGE;
      const y = clampRange(slot.y, halfH, VIEW.height - halfH, VIEW.height * 0.5);
      ctx.globalAlpha = alpha;
      ctx.font = 'bold ' + Math.max(8, Math.round(size)) + 'px ' + FONT_FAMILY;
      ctx.lineWidth = POPUP_OUTLINE_WIDTH; ctx.strokeStyle = COLOR_OUTLINE; ctx.fillStyle = slot.color;
      ctx.strokeText(slot.text, x, y);
      ctx.fillText(slot.text, x, y);
    }
    ctx.globalAlpha = 1;
  }
  function drawFlash(ctx) {
    if (!ctx) return;
    if (flashAlpha > 0) { ctx.fillStyle = '#ffffff'; ctx.globalAlpha = flashAlpha; ctx.fillRect(0, 0, VIEW.width, VIEW.height); }
    ctx.globalAlpha = 1;
  }
  function reset() {
    for (let i = 0; i < MAX_GHOSTS; i += 1) ghosts[i].active = false;
    for (let i = 0; i < MAX_POPUPS; i += 1) popups[i].active = false;
    for (let i = 0; i < MAX_RECENT; i += 1) { recent[i].id = null; recent[i].text = ''; recent[i].time = -1; }
    ghostNext = 0; popupNext = 0; recentNext = 0;
    clock = 0; shakeAmp = 0; flashAlpha = 0;
  }
  return { onSnapshot, update, shake, drawGhosts, drawPopups, drawFlash, reset };
}