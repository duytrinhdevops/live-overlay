import { ARENA, ASSET, COLORS, LAYOUT, VIEW } from '../core/config.js';

const TWO_PI = Math.PI * 2;
const BOARD_UNDERLAY = 'rgba(4,8,16,0.55)';
const BOARD_RADIUS = 24;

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

// Lấy ảnh an toàn: thiếu ảnh thì phần tương ứng tự vẽ phẳng.
function imageFor(assets, name) {
  if (!assets || typeof assets.get !== 'function') return null;
  try {
    return assets.get(name) || null;
  } catch {
    return null;
  }
}

function assetsReady(assets) {
  if (!assets || typeof assets.ready !== 'function') return false;
  try {
    return Boolean(assets.ready());
  } catch {
    return false;
  }
}

function drawFlatArena(ctx) {
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(ARENA.cx, ARENA.cy, ARENA.r, 0, TWO_PI);
  ctx.fillStyle = '#14141f';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ARENA.cx, ARENA.cy, ARENA.r, 0, TWO_PI);
  ctx.strokeStyle = COLORS.primary;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawBoardUnderlay(ctx) {
  ctx.fillStyle = BOARD_UNDERLAY;
  roundRectPath(ctx, LAYOUT.board.x, LAYOUT.board.y, LAYOUT.board.w, LAYOUT.board.h, BOARD_RADIUS);
  ctx.fill();
}

function paintStatic(ctx, assets) {
  ctx.globalAlpha = 1;

  const backdrop = imageFor(assets, 'backdrop');
  if (backdrop) {
    ctx.drawImage(backdrop, 0, 0, VIEW.width, VIEW.height);
  } else {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  const arenaImage = imageFor(assets, 'arena');
  if (arenaImage) {
    const half = ARENA.r / ASSET.arenaRimRatio;
    ctx.drawImage(arenaImage, ARENA.cx - half, ARENA.cy - half, half * 2, half * 2);
  } else {
    drawFlatArena(ctx);
  }

  const banner = imageFor(assets, 'titleBanner');
  if (banner) {
    const box = LAYOUT.banner;
    ctx.drawImage(banner, box.x, box.y, box.w, box.h);
  }

  const board = imageFor(assets, 'boardPanel');
  if (board) {
    const box = LAYOUT.board;
    drawBoardUnderlay(ctx);
    ctx.drawImage(board, box.x, box.y, box.w, box.h);
  }

  ctx.globalAlpha = 1;
}
export function createScene({ assets, createCanvas = null } = {}) {
  const cache = { canvas: null, ctx: null, valid: false, lastReady: null };

  function invalidate() {
    cache.valid = false;
  }

  function ensureOffscreen() {
    if (cache.ctx) return cache.ctx;
    if (typeof createCanvas !== 'function') return null;
    const canvas = createCanvas(VIEW.width, VIEW.height);
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    const offCtx = canvas.getContext('2d');
    if (!offCtx) return null;
    cache.canvas = canvas;
    cache.ctx = offCtx;
    return offCtx;
  }

  function draw(ctx, nowMs) {
    if (!ctx) return;
    const ready = assetsReady(assets);
    if (ready !== cache.lastReady) {
      cache.lastReady = ready;
      cache.valid = false;
    }

    if (ready) {
      const offCtx = ensureOffscreen();
      if (offCtx) {
        if (!cache.valid) {
          paintStatic(offCtx, assets);
          cache.valid = true;
        }
        ctx.globalAlpha = 1;
        ctx.drawImage(cache.canvas, 0, 0, VIEW.width, VIEW.height);
        return;
      }
    }

    paintStatic(ctx, assets);
  }

  return { draw, invalidate };
}

export function drawShrink(ctx, arena = ARENA, nowMs = 0) {
  if (!ctx) return;
  const state = arena || ARENA;
  const radius = Number.isFinite(state.r) ? state.r : ARENA.r;
  if (!(radius < ARENA.r - 1)) {
    ctx.globalAlpha = 1;
    return;
  }
  const cx = Number.isFinite(state.cx) ? state.cx : ARENA.cx;
  const cy = Number.isFinite(state.cy) ? state.cy : ARENA.cy;
  const time = Number.isFinite(nowMs) ? nowMs : 0;

  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, ARENA.r, 0, TWO_PI);
  ctx.arc(cx, cy, radius, 0, TWO_PI);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill('evenodd');
  const redAlpha = 0.18 + 0.10 * Math.sin(time / 180);
  ctx.fillStyle = `rgba(254,44,85,${redAlpha})`;
  ctx.fill('evenodd');

  const strokeAlpha = 0.65 + 0.25 * Math.sin(time / 160);
  ctx.globalAlpha = strokeAlpha;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TWO_PI);
  ctx.strokeStyle = COLORS.secondary;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.globalAlpha = 1;
}