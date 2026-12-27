import { ASSET, ITEM, ITEM_COLORS } from '../core/config.js';

const TWO_PI = Math.PI * 2;
const GIANT_RATIO = 1.14;
const MAGNET_RATIO = 1.38;
const GIANT_YELLOW = '#ffd23f';
const GIANT_PINK = '#ff4fa3';
const BLINK_MS = 90;
const BLINK_ALPHA = 0.35;

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function toTime(nowMs) {
  return isFiniteNumber(nowMs) ? nowMs : 0;
}

// Chỉ nhận loại vật phẩm có trong bảng màu; dữ liệu rác rơi về màu hồi đà.
function colorOf(type) {
  return typeof type === 'string' && Object.prototype.hasOwnProperty.call(ITEM_COLORS, type)
    ? ITEM_COLORS[type]
    : ITEM_COLORS.heal;
}

// Sắp hết hạn thì nhấp nháy nhanh theo thời gian để người chơi kịp nhặt.
function blinkAlpha(left, nowMs) {
  if (!isFiniteNumber(left) || left > ITEM.blinkLast) return 1;
  return Math.floor(nowMs / BLINK_MS) % 2 === 0 ? 1 : BLINK_ALPHA;
}

function drawHealGlyph(ctx, x, y) {
  ctx.beginPath();
  ctx.moveTo(x - 7, y);
  ctx.lineTo(x + 7, y);
  ctx.moveTo(x, y - 7);
  ctx.lineTo(x, y + 7);
  ctx.stroke();
}

function drawShieldGlyph(ctx, x, y) {
  ctx.beginPath();
  ctx.moveTo(x, y - 8);
  ctx.lineTo(x + 7, y - 5);
  ctx.lineTo(x + 6, y + 2);
  ctx.lineTo(x, y + 8);
  ctx.lineTo(x - 6, y + 2);
  ctx.lineTo(x - 7, y - 5);
  ctx.closePath();
  ctx.stroke();
}

function drawBoostGlyph(ctx, x, y) {
  ctx.beginPath();
  ctx.moveTo(x - 6, y + 1);
  ctx.lineTo(x, y - 5);
  ctx.lineTo(x + 6, y + 1);
  ctx.moveTo(x - 6, y + 7);
  ctx.lineTo(x, y + 1);
  ctx.lineTo(x + 6, y + 7);
  ctx.stroke();
}

function drawMagnetGlyph(ctx, x, y) {
  ctx.beginPath();
  ctx.arc(x, y + 1, 6, 0, Math.PI);
  ctx.moveTo(x - 6, y + 1);
  ctx.lineTo(x - 6, y - 6);
  ctx.moveTo(x + 6, y + 1);
  ctx.lineTo(x + 6, y - 6);
  ctx.stroke();
}

function drawGiantGlyph(ctx, x, y) {
  ctx.beginPath();
  ctx.arc(x, y, ITEM.radius * 0.64, 0, TWO_PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y + 6);
  ctx.lineTo(x, y - 6);
  ctx.moveTo(x - 5, y - 1);
  ctx.lineTo(x, y - 6);
  ctx.lineTo(x + 5, y - 1);
  ctx.stroke();
}

function drawGlyph(ctx, type, x, y) {
  switch (type) {
    case 'heal': drawHealGlyph(ctx, x, y); break;
    case 'shield': drawShieldGlyph(ctx, x, y); break;
    case 'boost': drawBoostGlyph(ctx, x, y); break;
    case 'magnet': drawMagnetGlyph(ctx, x, y); break;
    case 'giant': drawGiantGlyph(ctx, x, y); break;
    default: break;
  }
}

function drawItem(ctx, item, nowMs) {
  if (!item || typeof item !== 'object') return;
  const x = item.x;
  const y = item.y;
  if (!isFiniteNumber(x) || !isFiniteNumber(y)) return;
  const type = typeof item.type === 'string' ? item.type : '';
  const color = colorOf(type);
  const alpha = blinkAlpha(item.left, nowMs);
  // Nhịp thở lệch pha theo vị trí để các viên ngọc không đập cùng nhịp.
  const pulse = 1 + 0.07 * Math.sin(nowMs / 240 + x * 0.013 + y * 0.007);
  const radius = ITEM.radius * pulse;

  // Hào quang mờ thay cho shadowBlur để CEF không giật.
  ctx.globalAlpha = 0.2 * alpha;
  ctx.beginPath();
  ctx.arc(x, y, radius * 1.4, 0, TWO_PI);
  ctx.fillStyle = color;
  ctx.fill();

  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TWO_PI);
  ctx.fillStyle = 'rgba(16,16,28,0.9)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = 3.4;
  drawGlyph(ctx, type, x, y);
}

export function drawItems(ctx, items, nowMs) {
  if (!ctx || typeof ctx !== 'object') return;
  ctx.globalAlpha = 1;
  if (!Array.isArray(items)) return;
  const time = toTime(nowMs);
  for (let index = 0; index < items.length; index += 1) {
    drawItem(ctx, items[index], time);
  }
  ctx.globalAlpha = 1;
}
function drawGiantAura(ctx, x, y, radius, nowMs) {
  const base = radius * ASSET.bladeScale * GIANT_RATIO;
  const breath = 1 + 0.05 * Math.sin(nowMs / 180);

  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = GIANT_YELLOW;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, base * breath, 0, TWO_PI);
  ctx.stroke();

  ctx.globalAlpha = 0.75;
  ctx.strokeStyle = GIANT_PINK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, base * breath * 0.94, 0, TWO_PI);
  ctx.stroke();
}

function drawMagnetAura(ctx, x, y, radius, nowMs) {
  const ring = radius * ASSET.bladeScale * MAGNET_RATIO;
  const spin = nowMs / 420;

  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = ITEM_COLORS.magnet;
  ctx.lineWidth = 4;
  for (let index = 0; index < 3; index += 1) {
    const start = spin + index * (TWO_PI / 3);
    ctx.beginPath();
    ctx.arc(x, y, ring, start, start + Math.PI / 3);
    ctx.stroke();
  }
}

export function drawAuras(ctx, top, nowMs) {
  if (!ctx || typeof ctx !== 'object') return;
  ctx.globalAlpha = 1;
  if (!top || typeof top !== 'object') return;
  if (!isFiniteNumber(top.x) || !isFiniteNumber(top.y)) return;
  if (!isFiniteNumber(top.radius) || top.radius <= 0) return;
  const time = toTime(nowMs);
  if (top.giant) drawGiantAura(ctx, top.x, top.y, top.radius, time);
  if (top.magnet) drawMagnetAura(ctx, top.x, top.y, top.radius, time);
  ctx.globalAlpha = 1;
}