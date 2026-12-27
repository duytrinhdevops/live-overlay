import { ASSET, COLORS, TOP_RADIUS } from '../core/config.js';
import { truncateName } from './top-draw.js';

const FONT_FAMILY = '"Segoe UI", Arial, sans-serif';
const FONT_LETTER = `bold 18px ${FONT_FAMILY}`;
const FONT_NAME = `bold 13px ${FONT_FAMILY}`;
const TWO_PI = Math.PI * 2;
const STREAK_OFFSETS = [-1, 0, 1];
const FLAME_SPREAD = [-1.5, -0.5, 0.5, 1.5];

// Đọc số an toàn để trường thiếu không làm hỏng vòng vẽ.
function toNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function firstLetter(name) {
  if (name == null) return '?';
  const chars = Array.from(String(name));
  return chars.length > 0 ? chars[0].toUpperCase() : '?';
}

// Vẽ khung bo góc thủ công để không phụ thuộc roundRect của CEF cũ.
function roundRectPath(ctx, x, y, width, height, radius) {
  const corner = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + corner, y);
  ctx.lineTo(x + width - corner, y);
  ctx.arcTo(x + width, y, x + width, y + corner, corner);
  ctx.lineTo(x + width, y + height - corner);
  ctx.arcTo(x + width, y + height, x + width - corner, y + height, corner);
  ctx.lineTo(x + corner, y + height);
  ctx.arcTo(x, y + height, x, y + height - corner, corner);
  ctx.lineTo(x, y + corner);
  ctx.arcTo(x, y, x + corner, y, corner);
  ctx.closePath();
}

function drawShadow(ctx, x, y, radius) {
  ctx.beginPath();
  ctx.ellipse(x, y + radius * 0.62, radius * 0.95, radius * 0.32, 0, 0, TWO_PI);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();
}

function drawStreaks(ctx, x, y, radius, vx, vy, speed) {
  if (speed <= 140) return;
  const dirX = vx / speed; const dirY = vy / speed;
  const perpX = -dirY; const perpY = dirX;
  const start = radius * 0.72;
  const end = start + Math.min(60, speed * 0.12);
  ctx.beginPath();
  ctx.strokeStyle = COLORS.text;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.28;
  for (let index = 0; index < STREAK_OFFSETS.length; index += 1) {
    const offset = STREAK_OFFSETS[index] * radius * 0.24;
    ctx.moveTo(x - dirX * start + perpX * offset, y - dirY * start + perpY * offset);
    ctx.lineTo(x - dirX * end + perpX * offset, y - dirY * end + perpY * offset);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawEnergyRing(ctx, x, y, tipR, hue, timeMs) {
  ctx.beginPath();
  ctx.arc(x, y, tipR * 1.04, 0, TWO_PI);
  ctx.strokeStyle = `hsl(${hue},95%,58%)`;
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.85 + 0.15 * Math.sin(timeMs / 120);
  ctx.stroke();
  ctx.globalAlpha = 1;
}
function drawBladeImage(ctx, image, x, y, angle, halfSide) {
  if (!image || !image.complete || !(image.naturalWidth > 0)) return false;
  ctx.save();
  try {
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.drawImage(image, -halfSide, -halfSide, halfSide * 2, halfSide * 2);
    return true;
  } catch (err) {
    // Ảnh lưỡi lỗi thì quay về nan hoa vẽ tay.
    return false;
  } finally {
    ctx.restore();
  }
}

function drawSpokes(ctx, x, y, angle, radius, hue) {
  ctx.beginPath();
  ctx.strokeStyle = `hsl(${hue},90%,70%)`;
  ctx.lineWidth = 3;
  for (let index = 0; index < 6; index += 1) {
    const spokeAngle = angle + index * (Math.PI / 3);
    const cos = Math.cos(spokeAngle);
    const sin = Math.sin(spokeAngle);
    ctx.moveTo(x + cos * radius * 0.62, y + sin * radius * 0.62);
    ctx.lineTo(x + cos * radius * 0.95, y + sin * radius * 0.95);
  }
  ctx.stroke();
}

function drawAvatar(ctx, image, x, y, clipR) {
  if (!image || !image.complete || !(image.naturalWidth > 0)) return false;
  ctx.save();
  try {
    ctx.beginPath();
    ctx.arc(x, y, clipR, 0, TWO_PI);
    ctx.clip();
    ctx.drawImage(image, x - clipR, y - clipR, clipR * 2, clipR * 2);
    return true;
  } catch (err) {
    // Ảnh đại diện lỗi thì dùng chữ cái đầu.
    return false;
  } finally {
    ctx.restore();
  }
}

function drawHub(ctx, top, avatarImage, x, y, tipR, hue) {
  const hubR = tipR * ASSET.bladeHubRatio;
  const clipR = hubR * 1.02;
  const avatarDrawn = drawAvatar(ctx, avatarImage, x, y, clipR);

  if (!avatarDrawn) {
    ctx.beginPath();
    ctx.arc(x, y, clipR, 0, TWO_PI);
    ctx.fillStyle = `hsl(${hue},65%,38%)`;
    ctx.fill();
    ctx.font = FONT_LETTER;
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(firstLetter(top.name), x, y);
  }

  ctx.beginPath();
  ctx.arc(x, y, clipR + 2, 0, TWO_PI);
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y, clipR, 0, TWO_PI);
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 2;
  ctx.stroke();
}
function drawShield(ctx, x, y, tipR) {
  ctx.beginPath();
  ctx.arc(x, y, tipR + 8, 0, TWO_PI);
  ctx.fillStyle = 'rgba(37,244,238,0.18)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(37,244,238,0.9)';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawFlames(ctx, x, y, tipR, radius, angle, dirX, dirY, hasMotion) {
  const dotR = Math.max(2.5, radius * 0.14);
  const spread = tipR * 0.3;
  for (let index = 0; index < FLAME_SPREAD.length; index += 1) {
    const lateral = FLAME_SPREAD[index] * spread;
    const back = tipR * (0.95 + (index % 2) * 0.28);
    const flameAngle = angle + index * (Math.PI / 2);
    const fx = hasMotion ? x - dirX * back - dirY * lateral : x + Math.cos(flameAngle) * (tipR + 10);
    const fy = hasMotion ? y - dirY * back + dirX * lateral : y + Math.sin(flameAngle) * (tipR + 10);
    ctx.beginPath();
    ctx.arc(fx, fy, dotR, 0, TWO_PI);
    ctx.fillStyle = index % 2 === 0 ? '#ffb020' : '#ff6a1a';
    ctx.fill();
  }
}

function drawBoost(ctx, x, y, tipR, radius, angle, dirX, dirY, hasMotion, timeMs) {
  ctx.beginPath();
  ctx.arc(x, y, tipR + 6 + 3 * Math.sin(timeMs / 80), 0, TWO_PI);
  ctx.strokeStyle = '#ffb020';
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.75 + 0.25 * Math.sin(timeMs / 70);
  ctx.stroke();
  ctx.globalAlpha = 0.9;
  drawFlames(ctx, x, y, tipR, radius, angle, dirX, dirY, hasMotion);
  ctx.globalAlpha = 1;
}

function drawNameTag(ctx, name, x, y, tipR) {
  const label = truncateName(name, 10);
  ctx.font = FONT_NAME;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const measured = ctx.measureText(label);
  const textWidth = measured && Number.isFinite(measured.width) ? measured.width : label.length * 8;
  const pillWidth = Math.max(30, textWidth + 14);
  const centerY = y - tipR * 1.04 - 18;
  roundRectPath(ctx, x - pillWidth / 2, centerY - 11, pillWidth, 22, 11);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();
  ctx.fillStyle = COLORS.text;
  ctx.fillText(label, x, centerY);
}

function drawSpinBar(ctx, x, y, tipR, spinRatio) {
  const barX = x - 22;
  const barY = y + tipR + 10;
  roundRectPath(ctx, barX, barY, 44, 6, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fill();
  if (spinRatio <= 0) return;
  const color = spinRatio > 0.5 ? '#3ddc84' : spinRatio > 0.25 ? '#ffd23f' : '#fe2c55';
  roundRectPath(ctx, barX, barY, 44 * spinRatio, 6, 3);
  ctx.fillStyle = color;
  ctx.fill();
}
export function drawTopSprite(ctx, top, assets, avatarImage, nowMs, motion) {
  if (!ctx || !top) return;
  const x = toNumber(top.x, 0);
  const y = toNumber(top.y, 0);
  const radius = toNumber(top.radius, TOP_RADIUS);
  const angle = toNumber(top.angle, 0);
  const hue = toNumber(top.hue, 190);
  const timeMs = toNumber(nowMs, 0);
  const vx = motion ? toNumber(motion.vx, 0) : 0;
  const vy = motion ? toNumber(motion.vy, 0) : 0;
  const speed = Math.hypot(vx, vy);
  const tipR = radius * ASSET.bladeScale;
  const halfSide = tipR / ASSET.bladeTipRatio;
  const spinRatio = Math.max(0, Math.min(1, toNumber(top.spinRatio, 0)));

  ctx.globalAlpha = 1;
  drawShadow(ctx, x, y, radius);
  drawStreaks(ctx, x, y, radius, vx, vy, speed);
  drawEnergyRing(ctx, x, y, tipR, hue, timeMs);
  const blade = assets && typeof assets.get === 'function' ? assets.get('blade') : null;
  if (!drawBladeImage(ctx, blade, x, y, angle, halfSide)) {
    drawSpokes(ctx, x, y, angle, radius, hue);
  }
  drawHub(ctx, top, avatarImage, x, y, tipR, hue);
  if (top.shield) drawShield(ctx, x, y, tipR);
  if (top.boost) {
    const hasMotion = speed > 0;
    const dirX = hasMotion ? vx / speed : 0;
    const dirY = hasMotion ? vy / speed : 0;
    drawBoost(ctx, x, y, tipR, radius, angle, dirX, dirY, hasMotion, timeMs);
  }
  drawNameTag(ctx, top.name, x, y, tipR);
  drawSpinBar(ctx, x, y, tipR, spinRatio);
  ctx.globalAlpha = 1;
}