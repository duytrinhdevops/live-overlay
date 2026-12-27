import { createMenu } from './src/ui/menu.js';
import { createSimSource } from './src/events/sim-source.js';
import { createIpcSource } from './src/events/ipc-source.js';
import { createGame } from './src/game.js';
import { createShowcase } from './src/ui/showcase.js';
import { createSettingsStore } from './src/core/settingsStore.js';
import { createGiftSettings } from './src/ui/giftSettings.js';

function formatError(error) {
  const raw = error && typeof error.message === 'string'
    ? error.message
    : (error == null ? '' : String(error));
  const oneLine = raw.replace(/\s+/g, ' ').trim();
  if (!oneLine) return 'Không xác định';
  return oneLine.length > 240 ? `${oneLine.slice(0, 240)}…` : oneLine;
}

export async function mount(host, ctx) {
  const doc = host.ownerDocument;
  const win = doc && doc.defaultView
    ? doc.defaultView
    : (typeof window !== 'undefined' ? window : null);

  host.classList.add('tb-host');

  const stage = doc.createElement('div');
  stage.className = 'tb-stage';
  const initialCanvas = doc.createElement('canvas');
  initialCanvas.id = 'game';
  const hudRoot = doc.createElement('div');
  hudRoot.className = 'tb-hud';
  stage.appendChild(initialCanvas);
  stage.appendChild(hudRoot);

  const showcaseCanvas = doc.createElement('canvas');
  showcaseCanvas.className = 'tb-showcase';

  const menuRoot = doc.createElement('div');
  menuRoot.className = 'tb-menu';

  const errorEl = doc.createElement('div');
  errorEl.className = 'tb-error';
  errorEl.setAttribute('role', 'alert');

  host.appendChild(stage);
  host.appendChild(showcaseCanvas);
  host.appendChild(menuRoot);
  host.appendChild(errorEl);

  let menu = null;
  let game = null;
  let showcase = null;
  let gameCanvas = initialCanvas;
  let destroyed = false;

  const baseStorage = ctx.storage;
  const store = createSettingsStore(baseStorage);
  store.load().catch(() => {});
  const giftPanel = createGiftSettings(host, {
    getSettings: () => store.getSettings(),
    onSave: (s) => store.setSettings(s),
  });

  function startShowcase() {
    try {
      showcaseCanvas.style.display = 'block';
      if (!showcase) showcase = createShowcase(showcaseCanvas);
      if (win) showcase.resize(win.innerWidth, win.innerHeight);
      showcase.start();
    } catch (error) { showError(error); }
  }

  function stopShowcase() {
    try { if (showcase) showcase.stop(); } catch (error) { showError(error); }
    showcase = null;
    showcaseCanvas.style.display = 'none';
  }

  function onResize() {
    if (showcase && win) showcase.resize(win.innerWidth, win.innerHeight);
  }

  // Lỗi toàn cục hiển thị một dòng nhỏ thay vì để màn hình trắng.
  function showError(error) {
    errorEl.textContent = `Lỗi: ${formatError(error)}`;
  }

  function onWindowError(event) {
    showError((event && event.error) || (event && event.message) || event);
  }

  function showMenu() {
    if (menu) {
      menu.destroy();
      menu = null;
    }
    menu = createMenu(menuRoot, {
      onStart: startGame,
      onOpenGiftSettings: () => giftPanel.open(),
      bridgeAvailable: Boolean(ctx.bridge),
      initialUsername: ctx.settings.getUsername(),
      onUsernameChange: (n) => ctx.settings.setUsername(n),
      onExit: () => ctx.exit(),
    });
    startShowcase();
  }

  function stopGame() {
    if (!game) return;
    const currentGame = game;
    game = null;
    try {
      currentGame.stop();
    } catch (error) {
      showError(error);
    }
  }

  function startGame({ mode, username = '' } = {}) {
    stopGame();
    try {
      if (menu) {
        menu.destroy();
        menu = null;
      }
      stopShowcase();
      stage.classList.add('is-active');
      // HUD không có hàm huỷ nên dọn sạch trước mỗi ván mới.
      hudRoot.replaceChildren();

      // Tạo canvas mới để renderer WebGL luôn có context sạch khi chơi lại.
      const oldCanvas = gameCanvas;
      const canvas = oldCanvas.cloneNode(false);
      canvas.removeAttribute('width');
      canvas.removeAttribute('height');
      canvas.removeAttribute('style');
      oldCanvas.replaceWith(canvas);
      gameCanvas = canvas;

      let source;
      if (mode === 'sim') {
        source = createSimSource(host, { getSettings: () => store.getSettings() });
      } else if (mode === 'tiktok') {
        if (!ctx.bridge) throw new Error('Chỉ có trong bản cài đặt');
        source = createIpcSource(ctx.bridge, { username });
      } else {
        throw new Error('Chế độ chạy không hợp lệ.');
      }

      const nextGame = createGame({
        canvas,
        hudRoot,
        source,
        storage: store.matchStorage,
        giftSettings: store.getSettings(),
      });
      game = nextGame;

      const started = nextGame.start();
      if (started && typeof started.catch === 'function') {
        started.catch((error) => {
          if (game !== nextGame) return;
          stopGame();
          stage.classList.remove('is-active');
          showError(error);
          showMenu();
        });
      }
    } catch (error) {
      stopGame();
      stage.classList.remove('is-active');
      showError(error);
      showMenu();
    }
  }

  function onKeyDown(event) {
    if (!event) return;
    if (event.key === 'F8') {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      giftPanel.toggle();
      return;
    }
    if (event.key !== 'Escape' || giftPanel.isOpen()) return;
    if (game) {
      stopGame();
      stage.classList.remove('is-active');
      showMenu();
    } else {
      ctx.exit();
    }
  }

  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('resize', onResize);
    win.addEventListener('error', onWindowError);
    win.addEventListener('keydown', onKeyDown, true);
  }

  stage.classList.remove('is-active');
  showMenu();

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopGame();
      if (menu) {
        menu.destroy();
        menu = null;
      }
      stopShowcase();
      giftPanel.destroy();
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('keydown', onKeyDown, true);
        win.removeEventListener('resize', onResize);
        win.removeEventListener('error', onWindowError);
      }
      if (ctx.bridge && typeof ctx.bridge.disconnectTikTok === 'function') {
        try {
          const result = ctx.bridge.disconnectTikTok();
          if (result && typeof result.catch === 'function') result.catch(() => {});
        } catch (error) {
          // Lỗi khi đóng kết nối không được chặn việc dọn plugin.
        }
      }
      host.replaceChildren();
      host.classList.remove('tb-host');
    },
  };
}
