// Plugin Live Overlay cho Đấu trường con quay: nối lõi canvas 2D của game với ctx của hub.
import { createStartMenu } from '../_shared/startMenu.js';
import { createSimSource } from '../_shared/simSource.js';
import { createIpcSource } from '../_shared/ipcSource.js';
import { createOverlay } from './src/overlay/main.js';
import { createGame } from './src/core/game.js';
import { createEventMapper } from './src/core/events.js';
import { normalizeSettings } from './src/core/settings.js';
import { createFx } from './src/render/fx.js';
import { createRenderer } from './src/render/renderer.js';
import { createSfx } from './src/audio/sfx.js';
import { createSampleBank } from './src/audio/samples.js';
import { SFX_BASE64 } from './src/audio/sfx-data.js';
import { initSettingsPage } from './src/ui/settings-page.js';
import { SETTINGS_HTML } from './src/ui/settings-view.js';

// Ảnh đi kèm game; `new URL` để Vite gói vào bản build mà Node vẫn import được module này.
const IMAGE_URLS = {
  'arena.webp': new URL('./assets/arena.webp', import.meta.url).href,
  'backdrop.webp': new URL('./assets/backdrop.webp', import.meta.url).href,
  'blade.webp': new URL('./assets/blade.webp', import.meta.url).href,
  'leaderboard-panel.webp': new URL('./assets/leaderboard-panel.webp', import.meta.url).href,
  'title-banner.webp': new URL('./assets/title-banner.webp', import.meta.url).href,
  'winner-card.webp': new URL('./assets/winner-card.webp', import.meta.url).href,
};

const SIM_ACTIONS = [
  { id: 'join', label: 'Vào sàn', weight: 30, build: () => ({ type: 'chat', text: 'join' }) },
  { id: 'like', label: 'Thả tim', weight: 30, build: () => ({ type: 'like', likeCount: 10 }) },
  { id: 'follow', label: 'Follow', weight: 4, build: () => ({ type: 'follow' }) },
  { id: 'share', label: 'Chia sẻ', weight: 3, build: () => ({ type: 'share' }) },
  { id: 'gift1', label: 'Quà 1 xu', weight: 10, build: () => ({ type: 'gift', giftName: 'Rose', coins: 1 }) },
  { id: 'gift10', label: 'Quà 10 xu', weight: 6, build: () => ({ type: 'gift', giftName: 'Gấu bông', coins: 10 }) },
  { id: 'gift30', label: 'Quà 30 xu', weight: 4, build: () => ({ type: 'gift', giftName: 'Mũ', coins: 30 }) },
  { id: 'gift100', label: 'Quà 100 xu', weight: 3, build: () => ({ type: 'gift', giftName: 'Pháo hoa', coins: 100 }) },
  { id: 'gift500', label: 'Quà 500 xu', weight: 1, build: () => ({ type: 'gift', giftName: 'Lâu đài', coins: 500 }) },
];

// Chỉ nạp ảnh đi kèm; không tải ảnh từ mạng.
function loadLocalImage(url) {
  const local = IMAGE_URLS[String(url).split('/').pop()];
  if (!local || typeof Image !== 'function') return null;
  const image = new Image();
  image.src = local;
  return image;
}

// Âm thanh nhúng sẵn trong mã nên không cần fetch.
async function readSample(path) {
  const data = SFX_BASE64[String(path).split('/').pop()];
  if (!data) return { ok: false };
  return {
    ok: true,
    arrayBuffer: async () => Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer,
  };
}

export async function mount(host, ctx) {
  const doc = host.ownerDocument;
  const win = doc.defaultView || window;
  host.classList.add('st-host');

  const make = (tag, className) => {
    const el = doc.createElement(tag);
    el.className = className;
    host.appendChild(el);
    return el;
  };
  const canvas = make('canvas', 'st-canvas');
  const menuRoot = make('div', 'st-menu');
  const errorEl = make('div', 'st-error');
  const rulesButton = make('button', 'st-rules su-btn su-btn--sm');
  rulesButton.type = 'button';
  rulesButton.textContent = '⚙ Luật quà (F8)';

  let data = {};
  try {
    data = (await ctx.storage.loadData()) || {};
  } catch {
    data = {};
  }
  const persist = () => Promise.resolve(ctx.storage.saveData(data));

  let menu = null;
  let run = null;
  let settingsEl = null;
  let destroyed = false;

  function stopRun() {
    if (!run) return;
    const current = run;
    run = null;
    win.cancelAnimationFrame(current.raf);
    win.removeEventListener('pointerdown', current.unlock);
    win.removeEventListener('keydown', current.unlock);
    current.sfx.setAmbience(false);
    if (current.audioContext) current.audioContext.close().catch(() => {});
    Promise.resolve(current.source.stop()).catch(() => {});
  }

  function closeSettings() {
    if (!settingsEl) return;
    settingsEl.remove();
    settingsEl = null;
  }

  function openSettings() {
    closeSettings();
    settingsEl = make('div', 'st-settings');
    // Khung tĩnh của game (không chứa chữ người xem nhập).
    const parsed = new win.DOMParser().parseFromString(SETTINGS_HTML, 'text/html');
    settingsEl.append(...parsed.body.childNodes);
    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'st-close su-btn su-btn--sm';
    close.textContent = '✕ Đóng';
    close.addEventListener('click', closeSettings);
    settingsEl.prepend(close);
    initSettingsPage(settingsEl, {
      load: async () => data.settings ?? {},
      save: async (settings) => {
        data.settings = settings;
        await persist();
        // Áp dụng ngay cho ván đang chạy.
        if (run) run.overlay.handleRaw({ type: 'config', settings });
      },
    });
  }

  function showMenu() {
    if (menu) menu.destroy();
    rulesButton.hidden = true;
    menu = createStartMenu(menuRoot, {
      titleTop: 'ĐẤU TRƯỜNG',
      titleAccent: 'CON QUAY',
      subtitle: 'Bình luận "join" để vào sàn — trụ lại cuối cùng được vinh danh',
      accent: '#25f4ee',
      brand: ctx.brand,
      bridgeAvailable: Boolean(ctx.bridge),
      initialUsername: ctx.settings.getUsername(),
      onUsernameChange: (name) => ctx.settings.setUsername(name),
      onExit: () => ctx.exit(),
      onOpenSettings: openSettings,
      settingsLabel: '⚙ Cài đặt luật quà',
      onStart: startRun,
    });
  }

  function startRun({ mode, username = '' } = {}) {
    stopRun();
    if (mode === 'tiktok' && !ctx.bridge) {
      if (menu) menu.setError('Chỉ có trong bản cài đặt');
      return;
    }
    errorEl.textContent = '';
    if (menu) menu.destroy();
    menu = null;
    rulesButton.hidden = false;

    const source = mode === 'tiktok'
      ? createIpcSource(ctx.bridge, { username })
      : createSimSource(host, { title: 'Mô phỏng sự kiện', actions: SIM_ACTIONS });

    const current = { source, raf: 0, audioContext: null, unlock: null, overlay: null, sfx: null };
    const now = () => win.performance.now();
    const fx = createFx({});
    const AudioBase = win.AudioContext || win.webkitAudioContext;
    // Giữ lại AudioContext để đóng được khi thoát game.
    const AudioContextClass = AudioBase && class extends AudioBase {
      constructor(...args) {
        super(...args);
        current.audioContext = this;
      }
    };
    current.sfx = createSfx({ AudioContextClass, volume: 0.6, samples: createSampleBank({ fetchFn: readSample }) });
    current.sfx.loadSamples();

    const mapper = createEventMapper({ now });
    const game = createGame({ rng: Math.random });
    if (data.settings) {
      const settings = normalizeSettings(data.settings);
      mapper.setSettings(settings);
      game.setSettings(settings);
    }

    current.overlay = createOverlay({
      canvas,
      params: {},
      rng: Math.random,
      now,
      openStream: (onRaw) => {
        source.onEvent(onRaw);
        source.onStatus?.((status) => {
          errorEl.textContent = status && status.state === 'error' ? `Lỗi: ${status.message || 'Không kết nối được'}` : '';
        });
        Promise.resolve(source.start()).catch((error) => {
          errorEl.textContent = `Lỗi: ${error?.message || error}`;
        });
      },
      sfx: current.sfx,
      renderer: createRenderer(canvas, { fx, loadImage: loadLocalImage }),
      fx,
      game,
      mapper,
      boardStore: {
        load: async () => data.board ?? null,
        save: async (board) => {
          data.board = board;
          await persist();
        },
      },
    });

    current.unlock = () => current.sfx.unlock();
    win.addEventListener('pointerdown', current.unlock);
    win.addEventListener('keydown', current.unlock);
    // Người dùng vừa bấm "Chơi" nên mở âm thanh được ngay.
    current.sfx.unlock();

    let last = null;
    const frame = (time) => {
      const dt = last === null ? 0 : (time - last) / 1000;
      last = time;
      try {
        current.overlay.tick(dt);
      } catch (error) {
        errorEl.textContent = `Lỗi: ${error?.message || error}`;
      }
      if (run === current) current.raf = win.requestAnimationFrame(frame);
    };
    run = current;
    current.raf = win.requestAnimationFrame(frame);
  }

  function onKeyDown(event) {
    if (event.key === 'F8') {
      if (settingsEl) closeSettings();
      else openSettings();
    } else if (event.key === 'Escape') {
      if (settingsEl) closeSettings();
      else if (run) {
        stopRun();
        showMenu();
      } else ctx.exit();
    }
  }

  rulesButton.addEventListener('click', openSettings);
  win.addEventListener('keydown', onKeyDown, true);
  showMenu();

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopRun();
      closeSettings();
      if (menu) menu.destroy();
      menu = null;
      win.removeEventListener('keydown', onKeyDown, true);
      host.replaceChildren();
      host.classList.remove('st-host');
    },
  };
}
