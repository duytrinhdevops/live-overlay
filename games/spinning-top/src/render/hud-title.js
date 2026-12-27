import { COLORS, LAYOUT } from '../core/config.js';

const FONT_FAMILY = '"Segoe UI", Arial, sans-serif';
const FONT_TITLE_BASE = `bold 44px ${FONT_FAMILY}`;
const FONT_STATUS = `bold 20px ${FONT_FAMILY}`;
const TITLE_TEXT = 'ĐẤU TRƯỜNG CON QUAY';
const STATUS_LOBBY = 'Chat !join để tham gia';
const BATTLE_PREFIX = 'Còn ';
const BATTLE_SUFFIX = ' quay';
const PIPE_TEXT = '|';
const YELLOW = '#ffd23f';
const OUTLINE_COLOR = 'rgba(4, 8, 16, 0.92)';
const PILL_FILL = 'rgba(4, 8, 16, 0.78)';

const BANNER = LAYOUT.banner;
const PILL = LAYOUT.pill;
const TITLE_X = BANNER.x + BANNER.w / 2;
const TITLE_Y = BANNER.y + BANNER.h * 0.54;
const TITLE_MAX_WIDTH = BANNER.w * 0.70;
const PILL_CY = PILL.y + PILL.h / 2;
const PILL_RADIUS = PILL.h / 2;
const ICON_X = PILL.x + 26;
const ICON_RADIUS = 8.5;
const TEXT_X = PILL.x + 44 + (PILL.w - 60) / 2;
const BATTLE_GAP = 10;

const titleFontCache = new WeakMap();
const titleGradientCache = new WeakMap();

const canCache = (ctx) => !!ctx && typeof ctx === 'object';

// Đo chữ trước khi xếp đoạn để số vàng nằm đúng vị trí trong dòng trạng thái.
function measureWidth(ctx, text, font) {
  if (ctx) ctx.font = font;
  try {
    if (ctx && typeof ctx.measureText === 'function') {
      const metrics = ctx.measureText(text);
      if (metrics && Number.isFinite(metrics.width)) return metrics.width;
    }
  } catch {
    // Context thiếu measureText thì dùng ước lượng để không làm hỏng vòng vẽ.
  }
  return String(text).length * 10;
}

// Mọi chữ đều đi qua đây để đồng nhất font, màu, viền và luôn trả globalAlpha về 1.
function drawText(ctx, text, x, y, font, color, align = 'center', alpha = 1, maxWidth = null, outline = false) {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = alpha;
  if (outline) {
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    if (maxWidth === null) ctx.strokeText(text, x, y);
    else ctx.strokeText(text, x, y, maxWidth);
  }
  ctx.fillStyle = color;
  if (maxWidth === null) ctx.fillText(text, x, y);
  else ctx.fillText(text, x, y, maxWidth);
  ctx.globalAlpha = 1;
}

// Thu nhỏ cỡ chữ tiêu đề khi cần để bề rộng không vượt 70% bản tin.
function titleFont(ctx) {
  if (canCache(ctx)) {
    const cached = titleFontCache.get(ctx);
    if (cached) return cached;
  }
  let font = FONT_TITLE_BASE;
  const measured = measureWidth(ctx, TITLE_TEXT, FONT_TITLE_BASE);
  if (measured > TITLE_MAX_WIDTH && measured > 0) {
    const size = Math.max(16, Math.floor(44 * TITLE_MAX_WIDTH / measured));
    font = `bold ${size}px ${FONT_FAMILY}`;
  }
  if (canCache(ctx)) titleFontCache.set(ctx, font);
  return font;
}

// Gradient tạo một lần cho mỗi context để không cấp phát lại mỗi khung hình.
function titleGradient(ctx) {
  if (!canCache(ctx)) return COLORS.text;
  const cached = titleGradientCache.get(ctx);
  if (cached) return cached;
  let fill = COLORS.text;
  try {
    if (typeof ctx.createLinearGradient === 'function') {
      const gradient = ctx.createLinearGradient(TITLE_X - TITLE_MAX_WIDTH / 2, TITLE_Y, TITLE_X + TITLE_MAX_WIDTH / 2, TITLE_Y);
      if (gradient && typeof gradient.addColorStop === 'function') {
        gradient.addColorStop(0, COLORS.primary);
        gradient.addColorStop(0.5, COLORS.text);
        gradient.addColorStop(1, COLORS.secondary);
        fill = gradient;
      }
    }
  } catch {
    // Thiếu hỗ trợ gradient thì lùi về chữ trắng, không làm hỏng khung hình.
  }
  titleGradientCache.set(ctx, fill);
  return fill;
}

// CEF cũ không có roundRect nên vẫn cần đường bo góc thủ công.
function pillPath(ctx) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(PILL.x, PILL.y, PILL.w, PILL.h, PILL_RADIUS);
    return;
  }
  const { x, y, w, h } = PILL;
  const radius = Math.min(PILL_RADIUS, w / 2, h / 2);
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function drawPill(ctx) {
  ctx.save();
  pillPath(ctx);
  ctx.fillStyle = PILL_FILL;
  ctx.fill();
  ctx.strokeStyle = COLORS.primary;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawStopwatch(ctx) {
  const y = PILL_CY + 2;
  ctx.save();
  ctx.strokeStyle = COLORS.primary;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  // Nút bấm trên đỉnh và núm phụ bên phải.
  ctx.beginPath();
  ctx.moveTo(ICON_X - 3, y - ICON_RADIUS - 3);
  ctx.lineTo(ICON_X + 3, y - ICON_RADIUS - 3);
  ctx.moveTo(ICON_X + 5.5, y - 6.5);
  ctx.lineTo(ICON_X + 8, y - 9);
  ctx.stroke();
  // Thân đồng hồ và hai kim.
  ctx.beginPath();
  ctx.arc(ICON_X, y, ICON_RADIUS, 0, Math.PI * 2);
  ctx.moveTo(ICON_X, y);
  ctx.lineTo(ICON_X, y - 5);
  ctx.moveTo(ICON_X, y);
  ctx.lineTo(ICON_X + 3.5, y + 2);
  ctx.stroke();
  ctx.restore();
}

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function safeCount(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
}

function countdownValue(state) {
  const direct = finiteNumber(state.countdown);
  if (direct !== null) return Math.max(0, Math.ceil(direct));
  const left = finiteNumber(state.timeLeft);
  return left !== null ? Math.max(0, Math.ceil(left)) : 0;
}

function roundValue(state) {
  const round = finiteNumber(state.round);
  return round === null ? 1 : Math.max(0, Math.floor(round));
}

// Làm tròn lên để đồng hồ không hiện 0:00 sớm khi ván còn dưới một giây.
function fmtTime(sec) {
  const value = Number(sec);
  if (!Number.isFinite(value) || value <= 0) return '0:00';
  const total = Math.ceil(value);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

function drawTitle(ctx) {
  const font = titleFont(ctx);
  drawText(ctx, TITLE_TEXT, TITLE_X, TITLE_Y, font, titleGradient(ctx), 'center', 1, TITLE_MAX_WIDTH, true);
}

function drawBattleStatus(ctx, state) {
  let alive = 0;
  let total = 0;
  if (state.counts && typeof state.counts === 'object') {
    alive = safeCount(state.counts.alive);
    total = safeCount(state.counts.total);
  } else if (Array.isArray(state.tops)) {
    total = state.tops.length;
    for (let index = 0; index < state.tops.length; index++) {
      if (state.tops[index] && state.tops[index].alive) alive += 1;
    }
  }

  const timeText = fmtTime(state.timeLeft);
  const aliveText = String(alive);
  const restText = `${BATTLE_PREFIX}${aliveText}/${total}${BATTLE_SUFFIX}`;
  const timeWidth = measureWidth(ctx, timeText, FONT_STATUS);
  const pipeWidth = measureWidth(ctx, PIPE_TEXT, FONT_STATUS);
  const restWidth = measureWidth(ctx, restText, FONT_STATUS);
  const totalWidth = timeWidth + pipeWidth + restWidth + BATTLE_GAP * 2;
  const startX = TEXT_X - totalWidth / 2;
  const pipeX = startX + timeWidth + BATTLE_GAP;
  const restX = pipeX + pipeWidth + BATTLE_GAP;

  drawText(ctx, timeText, startX, PILL_CY, FONT_STATUS, COLORS.text, 'left');
  drawText(ctx, PIPE_TEXT, pipeX, PILL_CY, FONT_STATUS, COLORS.dim, 'left');
  drawText(ctx, restText, restX, PILL_CY, FONT_STATUS, COLORS.text, 'left');
  // Vẽ lại riêng số quay còn sống bằng màu vàng đè lên dòng chữ trắng.
  const prefixWidth = measureWidth(ctx, BATTLE_PREFIX, FONT_STATUS);
  drawText(ctx, aliveText, restX + prefixWidth, PILL_CY, FONT_STATUS, YELLOW, 'left');
}

function drawStatus(ctx, state) {
  const phase = typeof state.phase === 'string' ? state.phase : '';
  if (phase === 'lobby') {
    drawText(ctx, STATUS_LOBBY, TEXT_X, PILL_CY, FONT_STATUS, COLORS.text, 'center');
  } else if (phase === 'countdown') {
    drawText(ctx, `Đăng ký còn ${countdownValue(state)} giây`, TEXT_X, PILL_CY, FONT_STATUS, COLORS.text, 'center');
  } else if (phase === 'battle') {
    drawBattleStatus(ctx, state);
  } else if (phase === 'results') {
    drawText(ctx, `Ván ${roundValue(state)} kết thúc`, TEXT_X, PILL_CY, FONT_STATUS, COLORS.text, 'center');
  }
}

export function drawTitleBar(ctx, snap, assets, nowMs) {
  if (!ctx) return;
  const state = snap && typeof snap === 'object' ? snap : {};
  drawTitle(ctx);
  drawPill(ctx);
  drawStopwatch(ctx);
  drawStatus(ctx, state);
  ctx.globalAlpha = 1;
}