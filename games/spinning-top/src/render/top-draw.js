import { ARENA, COLORS } from '../core/config.js';

const FONT_FAMILY = '"Segoe UI", Arial, sans-serif';
const FONT_LETTER = `bold 24px ${FONT_FAMILY}`;
const FONT_NAME = `bold 16px ${FONT_FAMILY}`;
const TWO_PI = Math.PI * 2;

// Lấy ký tự đầu theo code point để emoji không bị cắt đôi.
function firstLetter(name) {
  if (name == null) return '?';
  const chars = Array.from(String(name));
  return chars.length > 0 ? chars[0].toUpperCase() : '?';
}

export function truncateName(name, max) {
  if (name == null) return '';
  const limit = Math.floor(Number(max));
  if (!Number.isFinite(limit) || limit <= 0) return '';
  const chars = Array.from(String(name));
  if (chars.length <= limit) return chars.join('');
  return `${chars.slice(0, limit - 1).join('')}…`;
}

export function drawArenaDisc(ctx, arena, nowMs) {
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.arc(arena.cx, arena.cy, arena.r, 0, TWO_PI);
  ctx.fillStyle = '#14141f';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(arena.cx, arena.cy, arena.r, 0, TWO_PI);
  ctx.strokeStyle = COLORS.primary;
  ctx.lineWidth = 6;
  ctx.stroke();

  // Hai vòng dẫn hướng mờ giúp thấy bán kính sàn.
  ctx.strokeStyle = COLORS.primary;
  ctx.lineWidth = 1.5;
  for (let k = 1; k <= 2; k += 1) {
    ctx.globalAlpha = 0.12;
    ctx.beginPath();
    ctx.arc(arena.cx, arena.cy, arena.r * 0.33 * k, 0, TWO_PI);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Vành đỏ nhấp nháy ở phần sàn đã mất khi sàn thu nhỏ.
  if (arena.r < ARENA.r - 1) {
    ctx.globalAlpha = 0.15 + 0.1 * Math.sin(nowMs / 200);
    ctx.beginPath();
    ctx.arc(arena.cx, arena.cy, (arena.r + ARENA.r) / 2, 0, TWO_PI);
    ctx.strokeStyle = COLORS.secondary;
    ctx.lineWidth = ARENA.r - arena.r;
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
}

export function drawTopBody(ctx, top, avatarImage, nowMs) {
  const x = top.x;
  const y = top.y;
  const radius = top.radius;
  const hue = top.hue;
  const innerRadius = radius * 0.62;
  const spinRatio = Number.isFinite(top.spinRatio) ? Math.max(0, Math.min(1, top.spinRatio)) : 0;

  ctx.globalAlpha = 1;

  if (top.boost) {
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(x, y, radius + 6 + 3 * Math.sin(nowMs / 80), 0, TWO_PI);
    ctx.strokeStyle = '#ffb020';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TWO_PI);
  ctx.fillStyle = `hsl(${hue},70%,28%)`;
  ctx.fill();
  ctx.strokeStyle = `hsl(${hue},90%,60%)`;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Sáu nan hoa quay theo góc của con quay.
  ctx.beginPath();
  ctx.strokeStyle = `hsl(${hue},90%,70%)`;
  ctx.lineWidth = 3;
  for (let k = 0; k < 6; k += 1) {
    const angle = top.angle + k * (Math.PI / 3);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ctx.moveTo(x + cos * radius * 0.62, y + sin * radius * 0.62);
    ctx.lineTo(x + cos * radius * 0.95, y + sin * radius * 0.95);
  }
  ctx.stroke();
  let avatarDrawn = false;
  if (avatarImage && avatarImage.complete && avatarImage.naturalWidth > 0) {
    ctx.save();
    try {
      ctx.beginPath();
      ctx.arc(x, y, innerRadius, 0, TWO_PI);
      ctx.clip();
      ctx.drawImage(avatarImage, x - innerRadius, y - innerRadius, innerRadius * 2, innerRadius * 2);
      avatarDrawn = true;
    } catch (err) {
      // Ảnh lỗi thì quay về chữ cái đầu.
      avatarDrawn = false;
    }
    ctx.restore();
  }

  if (!avatarDrawn) {
    ctx.beginPath();
    ctx.arc(x, y, innerRadius, 0, TWO_PI);
    ctx.fillStyle = `hsl(${hue},60%,40%)`;
    ctx.fill();
    ctx.font = FONT_LETTER;
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(firstLetter(top.name), x, y);
  }

  if (top.shield) {
    ctx.beginPath();
    ctx.arc(x, y, radius + 8, 0, TWO_PI);
    ctx.fillStyle = 'rgba(37,244,238,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(37,244,238,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  ctx.font = FONT_NAME;
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(truncateName(top.name, 10), x, y - radius - 10);

  const barX = x - 20;
  const barY = y + radius + 8;
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(barX, barY, 40, 5);
  ctx.fillStyle = spinRatio > 0.5 ? '#3ddc84' : spinRatio > 0.25 ? '#ffd23f' : '#fe2c55';
  ctx.fillRect(barX, barY, 40 * spinRatio, 5);

  ctx.globalAlpha = 1;
}