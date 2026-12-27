import { COLORS, LAYOUT, LEADERBOARD_SIZE, VIEW } from '../core/config.js';

const FONT_FAMILY = '"Segoe UI", Arial, sans-serif';
const FONT_HEADER = `bold 23px ${FONT_FAMILY}`;
const FONT_BADGE = `bold 14px ${FONT_FAMILY}`;
const FONT_AVATAR = `bold 16px ${FONT_FAMILY}`;
const FONT_NAME = `bold 19px ${FONT_FAMILY}`;
const FONT_STAT = `bold 17px ${FONT_FAMILY}`;
const FONT_EMPTY = `19px ${FONT_FAMILY}`;
const FONT_FEED = `17px ${FONT_FAMILY}`;
const FONT_HINT = `17px ${FONT_FAMILY}`;

const TWO_PI = Math.PI * 2;
const BOARD = LAYOUT.board;
const FEED = LAYOUT.feed;
const FEED_VISIBLE = 4;
const ROW_TOP = BOARD.y + BOARD.h * 0.345;
const ROW_BOTTOM = BOARD.y + BOARD.h * 0.86;
const ROW_HEIGHT = (ROW_BOTTOM - ROW_TOP) / LEADERBOARD_SIZE;
const HEADER_Y = BOARD.y + BOARD.h * 0.16;
const BOARD_CX = BOARD.x + BOARD.w / 2;
const BADGE_X = BOARD.x + 40;
const AVATAR_X = BOARD.x + 78;
const NAME_X = BOARD.x + 98;
const WINS_X = BOARD.x + BOARD.w * 0.64;
const STREAK_X = BOARD.x + BOARD.w * 0.84;
const KO_X = BOARD.x + BOARD.w - 44;
// Mép trái cột "thắng" (nửa bề rộng tối đa của số 4 chữ số) để tên không chạm cột số.
const WINS_LEFT_X = WINS_X - 54;
const NAME_MAX_WIDTH = WINS_LEFT_X - NAME_X - 8;
const NAME_MAX_CHARS = 18;
const FEED_ICON_X = FEED.x + 18;
const FEED_TEXT_X = FEED.x + 34;
const FEED_LINE_H = FEED.h / FEED_VISIBLE;
const FEED_PANEL = 'rgba(4, 8, 16, 0.72)';
const FEED_BORDER = 'rgba(37, 244, 238, 0.28)';
const YELLOW = '#ffd23f';
const RANK_COLORS = ['#ffd23f', '#d7dee8', '#d1864f', '#7c8494', '#7c8494'];
const EMPTY_TEXT = 'Chưa có ai được vinh danh · chat !join để tham gia';
const HINT_TEXT = 'Chat !join · Like nạp đà · Quà = chiêu · Follow/Share = hồi sinh';

function drawText(ctx, text, x, y, font, color, align = 'left', alpha = 1) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = alpha;
  ctx.fillText(text, x, y);
  ctx.globalAlpha = 1;
}

function safeCount(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
}

function measureWidth(ctx, text, font) {
  if (ctx) ctx.font = font;
  try {
    if (ctx && typeof ctx.measureText === 'function') {
      const metrics = ctx.measureText(text);
      if (metrics && Number.isFinite(metrics.width)) return metrics.width;
    }
  } catch {
    // Context thiếu measureText thì ước lượng để không làm hỏng vòng vẽ.
  }
  return String(text).length * 10;
}

// Cắt theo code point tối đa rồi rút ngắn dần theo bề rộng đo thật để tên không chạm cột số.
function fitName(ctx, name, font, maxWidth, maxChars) {
  if (name == null) return '';
  const chars = Array.from(String(name));
  if (chars.length === 0) return '';
  const limit = Math.max(1, Math.floor(Number(maxChars)));
  const cap = Number.isFinite(limit) ? Math.min(chars.length, limit) : chars.length;
  const full = chars.join('');
  if (cap === chars.length && measureWidth(ctx, full, font) <= maxWidth) return full;
  for (let count = cap - 1; count > 0; count--) {
    const candidate = `${chars.slice(0, count).join('')}…`;
    if (measureWidth(ctx, candidate, font) <= maxWidth) return candidate;
  }
  return '…';
}

function firstLetter(name) {
  if (name == null) return '?';
  const text = String(name).trim();
  if (!text) return '?';
  return String.fromCodePoint(text.codePointAt(0)).toUpperCase();
}

// Cắt theo code point để emoji không bị vỡ giữa chừng.
function cut(name, max) {
  if (name == null) return '';
  const text = String(name);
  const limit = Math.floor(Number(max));
  if (!Number.isFinite(limit)) return text;
  if (limit <= 0) return '';
  const chars = Array.from(text);
  if (chars.length <= limit) return text;
  return `${chars.slice(0, limit - 1).join('')}…`;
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

function drawAvatar(ctx, image, name, cx, cy, radius) {
  let drawn = false;
  if (image && image.complete && image.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TWO_PI);
    ctx.closePath();
    ctx.clip();
    try {
      ctx.drawImage(image, cx - radius, cy - radius, radius * 2, radius * 2);
      drawn = true;
    } catch {
      // Ảnh lỗi thì lùi về chữ cái đầu, không làm hỏng khung hình.
    }
    ctx.restore();
  }
  if (!drawn) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TWO_PI);
    ctx.closePath();
    ctx.fillStyle = COLORS.secondary;
    ctx.fill();
    drawText(ctx, firstLetter(name), cx, cy + 1, FONT_AVATAR, COLORS.text, 'center');
  }
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TWO_PI);
  ctx.strokeStyle = COLORS.primary;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawRankBadge(ctx, index, cx, cy, radius) {
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TWO_PI);
  ctx.closePath();
  ctx.fillStyle = RANK_COLORS[index] || COLORS.dim;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  drawText(ctx, String(index + 1), cx, cy + 1, FONT_BADGE, index < 3 ? COLORS.bg : COLORS.text, 'center');
}

function drawLeaderboardRow(ctx, entry, index) {
  const row = entry && typeof entry === 'object' ? entry : {};
  const y = ROW_TOP + ROW_HEIGHT * (index + 0.5);
  drawRankBadge(ctx, index, BADGE_X, y, Math.min(11, ROW_HEIGHT * 0.34));
  drawAvatar(ctx, row.avatarImage, row.name, AVATAR_X, y, Math.min(14, ROW_HEIGHT * 0.4));
  drawText(ctx, fitName(ctx, row.name, FONT_NAME, NAME_MAX_WIDTH, NAME_MAX_CHARS) || '?', NAME_X, y, FONT_NAME, COLORS.text, 'left');

  const wins = safeCount(row.wins);
  const streak = safeCount(row.streak);
  const kos = safeCount(row.kos);
  drawText(ctx, `${wins} lần`, WINS_X, y, FONT_STAT, COLORS.text, 'center');
  if (streak >= 2) drawText(ctx, `chuỗi ${streak}`, STREAK_X, y, FONT_STAT, COLORS.primary, 'right');
  if (kos >= 1) drawText(ctx, `${kos} KO`, KO_X, y, FONT_STAT, COLORS.secondary, 'right');
}

function drawEmptyState(ctx) {
  drawText(ctx, EMPTY_TEXT, BOARD_CX, (ROW_TOP + ROW_BOTTOM) / 2, FONT_EMPTY, COLORS.dim, 'center');
}

function feedColor(kind) {
  if (kind === 'out' || kind === 'ko') return COLORS.secondary;
  if (kind === 'join') return COLORS.primary;
  return COLORS.text;
}

function drawFeedIcon(ctx, kind, x, y, alpha) {
  if (kind !== 'join' && kind !== 'out' && kind !== 'power' && kind !== 'ko' && kind !== 'win') return;
  ctx.globalAlpha = alpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  if (kind === 'join') {
    ctx.strokeStyle = COLORS.primary; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.lineTo(x + 6, y);
    ctx.moveTo(x, y - 6);
    ctx.lineTo(x, y + 6);
    ctx.stroke();
  } else if (kind === 'out') {
    ctx.strokeStyle = COLORS.secondary; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x - 5, y - 5);
    ctx.lineTo(x + 5, y + 5);
    ctx.moveTo(x + 5, y - 5);
    ctx.lineTo(x - 5, y + 5);
    ctx.stroke();
  } else if (kind === 'power') {
    ctx.fillStyle = YELLOW; ctx.beginPath();
    ctx.moveTo(x + 1, y - 8);
    ctx.lineTo(x - 5, y + 1);
    ctx.lineTo(x, y + 1);
    ctx.lineTo(x - 1, y + 8);
    ctx.lineTo(x + 5, y - 1);
    ctx.lineTo(x, y - 1);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'ko') {
    ctx.fillStyle = COLORS.secondary; ctx.beginPath();
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x + 7, y + 6);
    ctx.lineTo(x - 7, y + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = COLORS.bg; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y - 2.5);
    ctx.lineTo(x, y + 1.5);
    ctx.moveTo(x, y + 4);
    ctx.lineTo(x, y + 5);
    ctx.stroke();
  } else {
    ctx.fillStyle = YELLOW; ctx.beginPath();
    for (let point = 0; point < 10; point++) {
      const angle = -Math.PI / 2 + (point * Math.PI) / 5;
      const radius = point % 2 === 0 ? 7.5 : 3.4;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      if (point === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFeedPanel(ctx, state) {
  roundRectPath(ctx, FEED.x, FEED.y, FEED.w, FEED.h, 16);
  ctx.fillStyle = FEED_PANEL; ctx.fill();
  ctx.strokeStyle = FEED_BORDER; ctx.lineWidth = 1.5;
  ctx.stroke();

  const feed = Array.isArray(state.feed) ? state.feed : [];
  const count = Math.min(feed.length, FEED_VISIBLE);
  const start = feed.length - count;
  for (let index = 0; index < count; index++) {
    const item = feed[start + index];
    const kind = item && typeof item.kind === 'string' ? item.kind : '';
    const text = cut(item && typeof item === 'object' ? item.text : '', 54);
    const alpha = count > 1 ? 0.45 + (0.55 * index) / (count - 1) : 1;
    const y = FEED.y + FEED_LINE_H * (index + 0.5);
    drawFeedIcon(ctx, kind, FEED_ICON_X, y, alpha);
    drawText(ctx, text, FEED_TEXT_X, y, FONT_FEED, feedColor(kind), 'left', alpha);
  }
  ctx.globalAlpha = 1;
}

// assets/nowMs giữ đúng chữ ký HUD chung; bảng chỉ vẽ chữ và hình bằng code.
export function drawBoard(ctx, snap, assets, nowMs) {
  if (!ctx) return;
  const state = snap && typeof snap === 'object' ? snap : {};
  ctx.globalAlpha = 1;
  drawText(ctx, 'BẢNG VINH DANH', BOARD_CX, HEADER_Y, FONT_HEADER, COLORS.primary, 'center');

  const leaderboard = Array.isArray(state.leaderboard) ? state.leaderboard : [];
  const count = Math.min(leaderboard.length, LEADERBOARD_SIZE);
  if (count === 0) drawEmptyState(ctx);
  else for (let index = 0; index < count; index++) drawLeaderboardRow(ctx, leaderboard[index], index);

  drawFeedPanel(ctx, state);
  drawText(ctx, HINT_TEXT, VIEW.width / 2, LAYOUT.hintY, FONT_HINT, COLORS.dim, 'center', 0.85);
  ctx.globalAlpha = 1;
}
