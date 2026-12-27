import { ARENA, COLORS, FEED_SIZE, LEADERBOARD_SIZE, VIEW } from '../core/config.js';
import { drawTitleBar } from './hud-title.js';
import { drawBoard } from './hud-board.js';
import { drawResults } from './hud-results.js';

// Font dựng sẵn để không tạo chuỗi mới mỗi khung hình.
const FONT_FAMILY = '"Segoe UI", Arial, sans-serif';
const FONT_TITLE = `bold 44px ${FONT_FAMILY}`;
const FONT_STATUS = `bold 27px ${FONT_FAMILY}`;
const FONT_COUNT = `bold 240px ${FONT_FAMILY}`;
const FONT_RESULT_LABEL = `bold 24px ${FONT_FAMILY}`;
const FONT_WINNER_NAME = `bold 32px ${FONT_FAMILY}`;
const FONT_WINNER_STREAK = `bold 27px ${FONT_FAMILY}`;
const FONT_WINNER_TOTAL = `24px ${FONT_FAMILY}`;
const FONT_BOT_NOTE = `bold 26px ${FONT_FAMILY}`;
const FONT_AVATAR = `bold 46px ${FONT_FAMILY}`;
const FONT_LB_TITLE = `bold 23px ${FONT_FAMILY}`;
const FONT_LB_ROW = `22px ${FONT_FAMILY}`;
const FONT_FEED = `19px ${FONT_FAMILY}`;
const FONT_HINT = `17px ${FONT_FAMILY}`;

const CENTER_X = VIEW.width / 2;

// Mọi chữ đều đi qua đây để đồng nhất font, màu và căn lề.
function drawText(ctx, text, x, y, font, color, align = 'center', alpha = 1) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = alpha;
  ctx.fillText(text, x, y);
  ctx.globalAlpha = 1;
}

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function safeCount(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
}

function firstLetter(name) {
  if (name == null) return '?';
  const text = String(name).trim();
  if (!text) return '?';
  return String.fromCodePoint(text.codePointAt(0)).toUpperCase();
}

function feedColor(kind) {
  if (kind === 'join' || kind === 'win') return COLORS.primary;
  if (kind === 'out') return COLORS.secondary;
  return COLORS.text;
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

export function formatTime(sec) {
  const value = Number(sec);
  if (!Number.isFinite(value) || value <= 0) return '0:00';
  // Dưới 1 giây vẫn làm tròn lên 1 giây để đồng hồ không hiện 0:00 sớm.
  const total = value < 1 ? 1 : Math.floor(value);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

export function shortName(name, max) {
  if (name == null) return '';
  const text = String(name);
  const limit = Number(max);
  if (!Number.isFinite(limit)) return text;
  const size = Math.floor(limit);
  if (size <= 0) return '';
  const chars = Array.from(text);
  if (chars.length <= size) return text;
  return `${chars.slice(0, size - 1).join('')}…`;
}

function countdownValue(snap) {
  const direct = finiteNumber(snap.countdown);
  if (direct !== null) return Math.max(0, Math.ceil(direct));
  const left = finiteNumber(snap.timeLeft);
  return left !== null ? Math.max(0, Math.ceil(left)) : null;
}

function drawCountdown(ctx, count, nowMs) {
  const pulse = 1 + Math.sin((nowMs / 900) * Math.PI * 2) * 0.07;
  ctx.save();
  ctx.translate(ARENA.cx, ARENA.cy);
  ctx.scale(pulse, pulse);
  drawText(ctx, String(count), 0, 0, FONT_COUNT, COLORS.primary, 'center');
  ctx.restore();
}

function drawAvatar(ctx, image, name, cx, cy, radius) {
  let drawn = false;
  if (image && image.complete) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    try {
      ctx.drawImage(image, cx - radius, cy - radius, radius * 2, radius * 2);
      drawn = true;
    } catch {
      // Ảnh lỗi thì vẫn dùng chữ cái đầu, không làm hỏng cả khung hình.
    }
    ctx.restore();
  }

  if (!drawn) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = COLORS.secondary;
    ctx.fill();
    drawText(ctx, firstLetter(name), cx, cy + 2, FONT_AVATAR, COLORS.text, 'center');
  }

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = COLORS.primary;
  ctx.lineWidth = 4;
  ctx.stroke();
}

function drawWinnerPanel(ctx, winner) {
  const panelWidth = 460;
  const panelHeight = 372;
  const panelX = CENTER_X - panelWidth / 2;
  const panelY = 408;

  ctx.save();
  ctx.globalAlpha = 0.9;
  roundRectPath(ctx, panelX, panelY, panelWidth, panelHeight, 26);
  ctx.fillStyle = COLORS.bg;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = COLORS.primary;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  drawText(ctx, 'NGƯỜI THẮNG', CENTER_X, 462, FONT_RESULT_LABEL, COLORS.primary, 'center');

  if (!winner || typeof winner !== 'object') {
    drawText(ctx, 'Chưa có ai được vinh danh', CENTER_X, 590, FONT_BOT_NOTE, COLORS.dim, 'center');
    return;
  }

  drawAvatar(ctx, winner.avatarImage, winner.name, CENTER_X, 532, 52);
  drawText(ctx, shortName(winner.name, 18), CENTER_X, 620, FONT_WINNER_NAME, COLORS.text, 'center');

  if (winner.isBot) {
    drawText(ctx, 'Bot trụ lại lượt này', CENTER_X, 674, FONT_BOT_NOTE, COLORS.primary, 'center');
    return;
  }

  drawText(
    ctx,
    `Chuỗi vinh danh ${safeCount(winner.streak)}`,
    CENTER_X,
    668,
    FONT_WINNER_STREAK,
    COLORS.primary,
    'center',
  );
  drawText(
    ctx,
    `Tổng vinh danh ${safeCount(winner.wins)}`,
    CENTER_X,
    714,
    FONT_WINNER_TOTAL,
    COLORS.dim,
    'center',
  );
}

function drawFooter(ctx, snap) {
  drawText(ctx, 'BẢNG VINH DANH', CENTER_X, 964, FONT_LB_TITLE, COLORS.primary, 'center');

  const leaderboard = Array.isArray(snap.leaderboard) ? snap.leaderboard : [];
  const boardCount = Math.min(leaderboard.length, LEADERBOARD_SIZE);
  for (let index = 0; index < boardCount; index++) {
    const row = leaderboard[index];
    const name = shortName(row ? row.name : '', 18);
    const wins = row ? safeCount(row.wins) : 0;
    const streak = row ? safeCount(row.streak) : 0;
    const line = `#${index + 1} ${name}  ·  ${wins} lần  ·  chuỗi ${streak}`;
    drawText(ctx, line, CENTER_X, 992 + index * 26, FONT_LB_ROW, COLORS.text, 'center');
  }

  const feed = Array.isArray(snap.feed) ? snap.feed : [];
  const feedCount = Math.min(feed.length, FEED_SIZE);
  const feedStart = feed.length - feedCount;
  for (let index = 0; index < feedCount; index++) {
    const item = feed[feedStart + index];
    const line = shortName(item ? item.text : '', 56);
    const alpha = feedCount > 1 ? 0.45 + (0.55 * index) / (feedCount - 1) : 1;
    drawText(ctx, line, CENTER_X, 1124 + index * 19, FONT_FEED, feedColor(item ? item.kind : ''), 'center', alpha);
  }

  drawText(
    ctx,
    'Chat !join · Like nạp đà · Quà = chiêu · Follow/Share = hồi sinh',
    CENTER_X,
    VIEW.height - 22,
    FONT_HINT,
    COLORS.dim,
    'center',
  );
}

export function drawHud(ctx, snap, nowMs, assets) {
  if (assets && typeof assets.ready === 'function' && assets.ready()) {
    drawTitleBar(ctx, snap, assets, nowMs);
    drawBoard(ctx, snap, assets, nowMs);
    drawResults(ctx, snap, assets, nowMs);
    return;
  }
  if (!ctx) return;
  const state = snap && typeof snap === 'object' ? snap : {};
  const timeMs = finiteNumber(nowMs) ?? 0;
  const phase = typeof state.phase === 'string' ? state.phase : '';

  drawText(ctx, 'ĐẤU TRƯỜNG CON QUAY', CENTER_X, 74, FONT_TITLE, COLORS.primary, 'center');

  switch (phase) {
    case 'lobby':
      drawText(ctx, 'Chat !join để tham gia', CENTER_X, 128, FONT_STATUS, COLORS.text, 'center');
      break;
    case 'countdown': {
      const count = countdownValue(state);
      drawText(ctx, `Đăng ký còn ${count ?? 0} giây`, CENTER_X, 128, FONT_STATUS, COLORS.text, 'center');
      if (count !== null) drawCountdown(ctx, count, timeMs);
      break;
    }
    case 'battle': {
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
      drawText(
        ctx,
        `${formatTime(state.timeLeft)} · Còn ${alive}/${total} quay`,
        CENTER_X,
        128,
        FONT_STATUS,
        COLORS.text,
        'center',
      );
      break;
    }
    case 'results': {
      const round = finiteNumber(state.round);
      drawText(
        ctx,
        `Ván ${round === null ? 1 : Math.floor(round)} kết thúc`,
        CENTER_X,
        128,
        FONT_STATUS,
        COLORS.text,
        'center',
      );
      drawWinnerPanel(ctx, state.winner);
      break;
    }
    default:
      break;
  }

  // Đường phân cách mảnh, nằm ngoài sàn để không che con quay.
  ctx.strokeStyle = COLORS.primary;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(200, 162);
  ctx.lineTo(VIEW.width - 200, 162);
  ctx.stroke();
  ctx.globalAlpha = 1;

  drawFooter(ctx, state);
}
