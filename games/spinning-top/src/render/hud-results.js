import { ARENA, BATTLE_MAX_SECONDS, COLORS, LAYOUT, REGISTER_SECONDS, VIEW } from '../core/config.js';

const FONT_FAMILY = '"Segoe UI", Arial, sans-serif';
const FONT_START = `bold 86px ${FONT_FAMILY}`;
const FONT_AVATAR = `bold 48px ${FONT_FAMILY}`;
const FONT_BOT = `bold 28px ${FONT_FAMILY}`;
const NAME_BASE_SIZE = 38;
const STREAK_BASE_SIZE = 30;
const TOTAL_BASE_SIZE = 26;
const MVP_BASE_SIZE = 22;
const NAME_MIN_SIZE = 18;
const INFO_MIN_SIZE = 12;
const NAME_MAX_WIDTH_RATIO = 0.62;
const INFO_MAX_WIDTH_RATIO = 0.80;
const GOLD = '#ffd23f';
const OUTLINE_COLOR = 'rgba(4, 8, 16, 0.92)';
const OVERLAY_COLOR = 'rgba(0,0,0,0.55)';
const TRACK_COLOR = 'rgba(37,244,238,0.22)';
const TWO_PI = Math.PI * 2;
const START_ANGLE = -Math.PI / 2;
const START_TEXT = 'BẮT ĐẦU!';
const BOT_TEXT = 'Bot trụ lại lượt này';
const COUNT_BASE_SIZE = 104;
const COUNT_PULSE_SECONDS = 0.35;
const START_FLASH_SECONDS = 1.2;
const CARD_RADIUS = 26;
const AVATAR_RADIUS_RATIO = 0.185;

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function safeCount(value) { const number = Number(value); return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0; }
function textOf(value) { return value == null ? '' : String(value); }

function boldFont(size) { return `bold ${size}px ${FONT_FAMILY}`; }
function plainFont(size) { return `${size}px ${FONT_FAMILY}`; }

function measureWidth(ctx, text, font) {
  ctx.font = font;
  try {
    if (typeof ctx.measureText === 'function') {
      const metrics = ctx.measureText(text);
      if (metrics && Number.isFinite(metrics.width)) return metrics.width;
    }
  } catch {
    // Context thiếu measureText thì ước lượng để không làm hỏng vòng vẽ.
  }
  return String(text).length * 10;
}

// Giảm cỡ chữ theo từng bước tới minSize; vẫn quá rộng thì bước cắt chữ sẽ xử lý.
function fitFont(ctx, text, makeFont, baseSize, minSize, maxWidth) {
  let size = baseSize;
  while (size > minSize && measureWidth(ctx, text, makeFont(size)) > maxWidth) {
    size = Math.max(minSize, size - 2);
  }
  return makeFont(size);
}

// Cắt theo code point và thêm dấu ba chấm cho tới khi vừa bề rộng.
function ellipsize(ctx, text, font, maxWidth) {
  if (measureWidth(ctx, text, font) <= maxWidth) return text;
  const chars = Array.from(String(text));
  for (let count = chars.length - 1; count > 0; count--) {
    const candidate = `${chars.slice(0, count).join('')}…`;
    if (measureWidth(ctx, candidate, font) <= maxWidth) return candidate;
  }
  return '…';
}

// Dòng MVP giữ nhãn và hậu tố, chỉ rút ngắn tên người chơi bằng dấu ba chấm.
function fitMvpText(ctx, name, kos, font, maxWidth) {
  const prefix = 'Hạ gục nhiều nhất: ';
  const suffix = ` (${kos} KO)`;
  const full = `${prefix}${name}${suffix}`;
  if (measureWidth(ctx, full, font) <= maxWidth) return full;
  const chars = Array.from(String(name));
  for (let count = chars.length - 1; count > 0; count--) {
    const candidate = `${prefix}${chars.slice(0, count).join('')}…${suffix}`;
    if (measureWidth(ctx, candidate, font) <= maxWidth) return candidate;
  }
  return `${prefix}…${suffix}`;
}

function firstLetter(name) {
  const text = textOf(name).trim();
  if (!text) return '?';
  return String.fromCodePoint(text.codePointAt(0)).toUpperCase();
}

// Ảnh giả trong test có thể thiếu vài trường nên chỉ loại ảnh rõ ràng chưa sẵn sàng.
function isDrawableImage(image) {
  if (!image || typeof image !== 'object' || image.complete === false) return false;
  return !('naturalWidth' in image) || image.naturalWidth > 0;
}

// Vẽ khung bo góc thủ công để không phụ thuộc roundRect của CEF cũ.
function roundedRectPath(ctx, x, y, width, height, radius) {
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

function drawText(ctx, text, x, y, font, color, align = 'center', alpha = 1, maxWidth = null, outline = false) {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = alpha;
  if (outline) {
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    if (maxWidth === null) ctx.strokeText(text, x, y);
    else ctx.strokeText(text, x, y, maxWidth);
  }
  ctx.fillStyle = color;
  if (maxWidth === null) ctx.fillText(text, x, y);
  else ctx.fillText(text, x, y, maxWidth);
  ctx.globalAlpha = 1;
}

function getCardImage(assets) {
  if (!assets || typeof assets.get !== 'function') return null;
  try {
    return assets.get('winnerCard') || null;
  } catch {
    // Nguồn ảnh lỗi thì dùng bảng vẽ bằng code.
    return null;
  }
}

function countdownScale(remaining) {
  const fraction = remaining - Math.floor(remaining);
  const sinceChange = (1 - fraction) % 1;
  const pulse = Math.max(0, 1 - sinceChange / COUNT_PULSE_SECONDS);
  return 1 + 0.22 * pulse;
}

function drawCountdown(ctx, state) {
  const left = finiteNumber(state.timeLeft);
  const direct = finiteNumber(state.countdown);
  const remaining = left !== null ? left : direct !== null ? direct : REGISTER_SECONDS;
  const number = direct !== null ? Math.max(0, direct) : left === null ? 0 : Math.max(0, Math.ceil(left));
  const ratio = Math.min(1, Math.max(0, remaining / REGISTER_SECONDS));
  const scale = countdownScale(remaining);
  const radius = ARENA.r * 0.44;
  const font = `bold ${Math.round(COUNT_BASE_SIZE * scale)}px ${FONT_FAMILY}`;

  ctx.save();
  ctx.beginPath();
  ctx.arc(ARENA.cx, ARENA.cy, radius, 0, TWO_PI);
  ctx.strokeStyle = TRACK_COLOR;
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(ARENA.cx, ARENA.cy, radius, START_ANGLE, START_ANGLE + TWO_PI * ratio);
  ctx.strokeStyle = COLORS.primary;
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.stroke();
  drawText(ctx, String(number), ARENA.cx, ARENA.cy, font, COLORS.primary, 'center', 1, null, true);
  ctx.restore();
}

function drawBattleStart(ctx, state) {
  const left = finiteNumber(state.timeLeft);
  if (left === null || left <= BATTLE_MAX_SECONDS - START_FLASH_SECONDS) return;
  const elapsed = Math.min(START_FLASH_SECONDS, Math.max(0, BATTLE_MAX_SECONDS - left));
  const progress = elapsed / START_FLASH_SECONDS;
  const ease = 1 - (1 - progress) * (1 - progress);
  const scale = 1.6 - 0.6 * ease;
  const alpha = 1 - progress;

  ctx.save();
  ctx.translate(ARENA.cx, ARENA.cy);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.font = FONT_START;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE_COLOR;
  ctx.lineWidth = 10;
  ctx.strokeText(START_TEXT, 0, 0);
  ctx.fillStyle = COLORS.primary;
  ctx.fillText(START_TEXT, 0, 0);
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawFallbackCard(ctx, card) {
  ctx.save();
  roundedRectPath(ctx, card.x, card.y, card.w, card.h, CARD_RADIUS);
  ctx.clip();
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(card.x, card.y, card.w, card.h);
  ctx.restore();

  roundedRectPath(ctx, card.x, card.y, card.w, card.h, CARD_RADIUS);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.stroke();
}

function drawCard(ctx, card, image) {
  if (image) {
    try {
      ctx.drawImage(image, card.x, card.y, card.w, card.h);
      return;
    } catch {
      // Ảnh thẻ lỗi thì dùng bảng vẽ bằng code.
    }
  }
  drawFallbackCard(ctx, card);
}

function drawAvatar(ctx, winner, cx, cy, radius) {
  const image = winner.avatarImage;
  let drawn = false;
  if (isDrawableImage(image)) {
    ctx.save();
    try {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, TWO_PI);
      ctx.clip();
      ctx.drawImage(image, cx - radius, cy - radius, radius * 2, radius * 2);
      drawn = true;
    } catch {
      // Ảnh đại diện lỗi thì dùng chữ cái đầu.
      drawn = false;
    }
    ctx.restore();
  }

  if (!drawn) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TWO_PI);
    ctx.fillStyle = COLORS.secondary;
    ctx.fill();
    drawText(ctx, firstLetter(winner.name), cx, cy + 2, FONT_AVATAR, COLORS.text, 'center');
  }

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TWO_PI);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 5;
  ctx.stroke();
}

function drawWinner(ctx, state, assets) {
  const winner = state.winner;
  if (!winner || typeof winner !== 'object') return;

  ctx.fillStyle = OVERLAY_COLOR;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const card = LAYOUT.winnerCard;
  drawCard(ctx, card, getCardImage(assets));

  const centerX = card.x + card.w * 0.5;
  const avatarY = card.y + card.h * 0.31;
  const avatarRadius = card.w * AVATAR_RADIUS_RATIO;
  drawAvatar(ctx, winner, centerX, avatarY, avatarRadius);

  const nameY = card.y + card.h * 0.53;
  const nameMaxWidth = card.w * NAME_MAX_WIDTH_RATIO;
  const nameFont = fitFont(ctx, textOf(winner.name), boldFont, NAME_BASE_SIZE, NAME_MIN_SIZE, nameMaxWidth);
  const nameText = ellipsize(ctx, textOf(winner.name), nameFont, nameMaxWidth);
  drawText(ctx, nameText, centerX, nameY, nameFont, COLORS.text, 'center', 1, nameMaxWidth, true);

  if (winner.isBot) {
    drawText(ctx, BOT_TEXT, centerX, card.y + card.h * 0.67, FONT_BOT, COLORS.primary, 'center', 1, card.w * 0.70, true);
  } else {
    const infoMaxWidth = card.w * INFO_MAX_WIDTH_RATIO;
    const streakText = `Chuỗi vinh danh ${safeCount(winner.streak)}`;
    const totalText = `Tổng vinh danh ${safeCount(winner.wins)}`;
    const streakFont = fitFont(ctx, streakText, boldFont, STREAK_BASE_SIZE, INFO_MIN_SIZE, infoMaxWidth);
    const totalFont = fitFont(ctx, totalText, plainFont, TOTAL_BASE_SIZE, INFO_MIN_SIZE, infoMaxWidth);
    drawText(ctx, ellipsize(ctx, streakText, streakFont, infoMaxWidth), centerX, card.y + card.h * 0.67, streakFont, COLORS.primary, 'center', 1, infoMaxWidth);
    drawText(ctx, ellipsize(ctx, totalText, totalFont, infoMaxWidth), centerX, card.y + card.h * 0.765, totalFont, COLORS.text, 'center', 1, infoMaxWidth);
  }

  const mvp = state.mvp && typeof state.mvp === 'object' ? state.mvp : null;
  if (mvp) {
    const mvpMaxWidth = card.w * INFO_MAX_WIDTH_RATIO;
    const mvpName = textOf(mvp.name);
    const mvpKos = safeCount(mvp.kos);
    const mvpFull = `Hạ gục nhiều nhất: ${mvpName} (${mvpKos} KO)`;
    const mvpFont = fitFont(ctx, mvpFull, boldFont, MVP_BASE_SIZE, INFO_MIN_SIZE, mvpMaxWidth);
    const mvpText = fitMvpText(ctx, mvpName, mvpKos, mvpFont, mvpMaxWidth);
    drawText(ctx, mvpText, centerX, card.y + card.h * 0.86, mvpFont, GOLD, 'center', 1, mvpMaxWidth, true);
  }
}

export function drawResults(ctx, snap, assets, nowMs) {
  if (!ctx) return;
  const state = snap && typeof snap === 'object' ? snap : {};
  const phase = typeof state.phase === 'string' ? state.phase : '';
  if (phase === 'countdown') drawCountdown(ctx, state);
  else if (phase === 'battle') drawBattleStart(ctx, state);
  else if (phase === 'results') drawWinner(ctx, state, assets);
  ctx.globalAlpha = 1;
}
