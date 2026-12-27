import { ARENA, VIEW } from '../core/config.js';
import { createAssets } from './assets.js';
import { drawHud } from './hud.js';
import { drawAuras, drawItems } from './items-draw.js';
import { createJuice } from './juice.js';
import { createScene, drawShrink } from './scene.js';
import { drawTopBody } from './top-draw.js';
import { drawTopSprite } from './top-sprite.js';

const MAX_AVATARS = 64;
const TWO_D = '2d';
const MAX_DT = 0.1;
const SMOOTH = 0.5;

// Nguồn ảnh mặc định: chỉ tạo Image khi được gọi nên module import được trong Node.
function defaultLoader(url) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  return img;
}

function isUsable(entry) {
  const img = entry.img;
  return !entry.failed && img && img.complete && img.naturalWidth > 0 ? img : null;
}

// Chỉ tạo canvas phụ khi có document để Node import/test không đụng DOM.
function defaultCanvasFactory() {
  if (typeof document === 'undefined') return null;
  return (width, height) => {
    const element = document.createElement('canvas');
    element.width = width;
    element.height = height;
    return element;
  };
}

// Nền trong suốt thì ẩn backdrop nhưng vẫn để scene vẽ sàn, banner và bảng.
function sceneAssetsFor(assets, transparent) {
  if (!transparent) return assets;
  return {
    get(name) {
      if (name === 'backdrop') return null;
      return assets && typeof assets.get === 'function' ? assets.get(name) : null;
    },
    ready() {
      return Boolean(assets && typeof assets.ready === 'function' && assets.ready());
    },
  };
}

// Scene tự tô nền COLORS.bg khi thiếu ảnh; chặn lần tô kín khung đó lúc nền trong suốt.
function sceneContextFor(raw, transparent, cache) {
  if (!transparent || !raw) return raw;
  if (cache.raw === raw) return cache.proxy;
  const proxy = new Proxy(raw, {
    get(target, prop) {
      const value = target[prop];
      if (typeof value !== 'function') return value;
      if (prop === 'fillRect') {
        return (x, y, width, height) => (x === 0 && y === 0 && width === VIEW.width && height === VIEW.height
          ? undefined : value.call(target, x, y, width, height));
      }
      return value.bind(target);
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
  cache.raw = raw; cache.proxy = proxy;
  return proxy;
}

export function createRenderer(canvas, {
  fx = null, loadImage = defaultLoader, transparent = false, assets = null, juice = null, createCanvas = null,
} = {}) {
  const imageLoader = typeof loadImage === 'function' ? loadImage : defaultLoader;
  let assetLayer = assets;
  if (!assetLayer) {
    assetLayer = createAssets({ loadImage: imageLoader });
    if (typeof assetLayer.load === 'function') assetLayer.load();
  }
  const juiceLayer = juice || createJuice({ rng: Math.random });
  const canvasFactory = createCanvas || defaultCanvasFactory();
  // Tạo một lần: scene giữ cache lớp tĩnh giữa các khung hình.
  const scene = createScene({ assets: sceneAssetsFor(assetLayer, transparent), createCanvas: transparent ? null : canvasFactory });
  const sceneCtxCache = { raw: null, proxy: null }; const cache = new Map(); const motionById = new Map();
  let lastNow = null; let frameStamp = 0;

  // Lấy ảnh theo URL; tải lần đầu và nhớ lỗi để không thử lại mỗi khung hình.
  function imageFor(url) {
    if (typeof url !== 'string' || url === '') return null;
    let entry = cache.get(url);
    if (!entry) {
      // Map giữ thứ tự chèn nên khoá đầu tiên là ảnh cũ nhất.
      if (cache.size >= MAX_AVATARS) cache.delete(cache.keys().next().value);
      let img = null;
      try { img = imageLoader(url); } catch (err) { img = null; }
      entry = { img, failed: false };
      if (img && typeof img === 'object' && (typeof img.addEventListener === 'function' || 'onerror' in img)) {
        img.onerror = () => { entry.failed = true; };
      }
      cache.set(url, entry);
    }
    return isUsable(entry);
  }  function clearAvatarCache() { cache.clear(); }

  // dt kẹp 0..0.1 để một khung hình trễ không làm hiệu ứng nhảy cóc.
  function frameDt(now) {
    let dt = lastNow === null ? 0 : (now - lastNow) / 1000;
    lastNow = now;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    else if (dt > MAX_DT) dt = MAX_DT;
    return dt;
  }

  // Vận tốc ước lượng từ chênh vị trí giữa hai lần render, làm mượt để vệt không giật.
  function motionFor(top, dt) {
    if (!top || top.id === undefined || top.id === null) return null;
    const x = Number.isFinite(top.x) ? top.x : 0; const y = Number.isFinite(top.y) ? top.y : 0;
    let entry = motionById.get(top.id);
    if (!entry) {
      entry = { x, y, vx: 0, vy: 0, stamp: frameStamp };
      motionById.set(top.id, entry);
      return entry;
    }
    if (dt > 0) {
      const inv = 1 / dt;
      entry.vx += ((x - entry.x) * inv - entry.vx) * SMOOTH;
      entry.vy += ((y - entry.y) * inv - entry.vy) * SMOOTH;
    }
    entry.x = x; entry.y = y; entry.stamp = frameStamp;
    return entry;
  }

  function pruneMotion() {
    for (const [id, entry] of motionById) {
      if (entry.stamp !== frameStamp) motionById.delete(id);
    }
  }

  function bladeImage() {
    if (!assetLayer || typeof assetLayer.get !== 'function') return null;
    try {
      return assetLayer.get('blade') || null;
    } catch (err) {
      return null;
    }
  }

  function drawTops(ctx, tops, now, dt) {
    frameStamp += 1;
    const blade = bladeImage();
    if (Array.isArray(tops)) {
      for (let i = 0; i < tops.length; i += 1) {
        const top = tops[i];
        if (!top || !top.alive) continue;
        const avatar = imageFor(top.avatarUrl);
        const motion = motionFor(top, dt);
        if (blade) drawTopSprite(ctx, top, assetLayer, avatar, now, motion);
        else drawTopBody(ctx, top, avatar, now);
        drawAuras(ctx, top, now);
      }
    }
    pruneMotion();
  }

  function attachAvatar(person) {
    if (!person || typeof person !== 'object') return;
    person.avatarImage = imageFor(person.avatarUrl);
  }

  // Bảng vinh danh chỉ nhận người từng thắng; lọc trước để khỏi tải ảnh người chưa thắng.
  function prepareHud(state) {
    if (Array.isArray(state.leaderboard)) {
      state.leaderboard = state.leaderboard.filter((entry) => entry && Number(entry.wins) >= 1);
      for (let i = 0; i < state.leaderboard.length; i += 1) attachAvatar(state.leaderboard[i]);
    }
    attachAvatar(state.winner);
    attachAvatar(state.mvp);
  }

  function render(snap, nowMs) {
    const state = snap && typeof snap === 'object' ? snap : {};
    const ctx = canvas.getContext(TWO_D);
    if (!ctx) return;
    if (canvas.width !== VIEW.width || canvas.height !== VIEW.height) { canvas.width = VIEW.width; canvas.height = VIEW.height; }
    const now = Number.isFinite(nowMs) ? nowMs : 0;
    const dt = frameDt(now);
    juiceLayer.update(dt);
    juiceLayer.onSnapshot(state);
    const shake = juiceLayer.shake();
    const shakeX = shake && Number.isFinite(shake.x) ? shake.x : 0;
    const shakeY = shake && Number.isFinite(shake.y) ? shake.y : 0;

    if (transparent) ctx.clearRect(0, 0, VIEW.width, VIEW.height);

    ctx.save();
    ctx.translate(shakeX, shakeY);
    scene.draw(sceneContextFor(ctx, transparent, sceneCtxCache), now);
    drawShrink(ctx, state.arena || ARENA, now);
    juiceLayer.drawGhosts(ctx, imageFor);
    if (Array.isArray(state.items)) drawItems(ctx, state.items, now);
    drawTops(ctx, state.tops, now, dt);
    if (fx) fx.draw(ctx);
    juiceLayer.drawPopups(ctx);
    ctx.restore();

    prepareHud(state);
    drawHud(ctx, state, now, assetLayer);
    juiceLayer.drawFlash(ctx);
  }

  return { render, clearAvatarCache };
}