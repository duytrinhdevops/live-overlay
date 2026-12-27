import { createStartMenu } from '../_shared/startMenu.js';
import { createSimSource } from '../_shared/simSource.js';
import { createIpcSource } from '../_shared/ipcSource.js';
import { createTowerGame } from './src/game.js';

const BRIDGE_ONLY_ERROR = 'Chỉ có trong bản cài đặt';
const SIM_ACTIONS = [
  { id: 'cung', label: 'Đặt cung', weight: 25, build: () => ({ type: 'chat', text: 'cung' }) },
  { id: 'phao', label: 'Đặt pháo', weight: 15, build: () => ({ type: 'chat', text: 'pháo' }) },
  { id: 'bang', label: 'Đặt băng', weight: 10, build: () => ({ type: 'chat', text: 'băng' }) },
  { id: 'like', label: 'Thả tim', weight: 30, build: () => ({ type: 'like', likeCount: 5 }) },
  { id: 'gift1', label: 'Quà 1 xu', weight: 10, build: () => ({ type: 'gift', giftName: 'Hoa hồng', coins: 1 }) },
  { id: 'gift20', label: 'Quà 20 xu', weight: 5, build: () => ({ type: 'gift', giftName: 'Kẹo', coins: 20 }) },
  { id: 'gift60', label: 'Quà 60 xu', weight: 3, build: () => ({ type: 'gift', giftName: 'Gấu bông', coins: 60 }) },
  { id: 'gift150', label: 'Quà 150 xu (nhân vật lớn)', weight: 1, build: () => ({ type: 'gift', giftName: 'Pháo hoa', coins: 150 }) },
  { id: 'gift600', label: 'Quà 600 xu (nhân vật khổng lồ)', weight: 0.2, build: () => ({ type: 'gift', giftName: 'Lâu đài', coins: 600 }) },
];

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

  host.classList.add('td-host');

  const canvas = doc.createElement('canvas');
  canvas.className = 'td-canvas';
  const hudRoot = doc.createElement('div');
  hudRoot.className = 'td-hud';
  const labelRoot = doc.createElement('div');
  labelRoot.className = 'td-labels';
  const menuRoot = doc.createElement('div');
  menuRoot.className = 'td-menu';
  const errorEl = doc.createElement('div');
  errorEl.className = 'td-error';
  errorEl.setAttribute('role', 'alert');

  host.appendChild(canvas);
  host.appendChild(hudRoot);
  host.appendChild(labelRoot);
  host.appendChild(menuRoot);
  host.appendChild(errorEl);

  let menu = null;
  let game = null;
  let destroyed = false;

  function showError(error) {
    errorEl.textContent = `Lỗi: ${formatError(error)}`;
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

  function destroyMenu() {
    if (!menu) return;
    const currentMenu = menu;
    menu = null;
    currentMenu.destroy();
  }

  function showMenu() {
    destroyMenu();
    menu = createStartMenu(menuRoot, {
      titleTop: 'PHỐ THÀNH',
      titleAccent: '3D',
      subtitle: 'Chat đặt trụ — quà tặng gọi nhân vật lớn',
      accent: '#25f4ee',
      brand: ctx.brand,
      bridgeAvailable: Boolean(ctx.bridge),
      initialUsername: ctx.settings.getUsername(),
      onUsernameChange: (name) => ctx.settings.setUsername(name),
      onExit: () => ctx.exit(),
      onStart: startGame,
    });
  }

  function startGame({ mode, username = '' } = {}) {
    stopGame();
    try {
      let source;
      if (mode === 'sim') {
        source = createSimSource(host, {
          title: 'Mô phỏng sự kiện',
          actions: SIM_ACTIONS,
        });
      } else if (mode === 'tiktok') {
        if (!ctx.bridge) {
          if (menu) menu.setError(BRIDGE_ONLY_ERROR);
          return;
        }
        source = createIpcSource(ctx.bridge, { username });
      } else {
        throw new Error('Chế độ chạy không hợp lệ.');
      }

      errorEl.textContent = '';
      destroyMenu();

      const nextGame = createTowerGame({
        canvas,
        hudRoot,
        labelRoot,
        source,
        storage: ctx.storage,
      });
      game = nextGame;

      const started = nextGame.start();
      if (started && typeof started.catch === 'function') {
        started.catch((error) => {
          if (game !== nextGame) return;
          stopGame();
          showError(error);
          showMenu();
        });
      }
    } catch (error) {
      stopGame();
      showError(error);
      showMenu();
    }
  }

  function onKeyDown(event) {
    if (!event || event.key !== 'Escape') return;
    if (game) {
      stopGame();
      showMenu();
    } else {
      ctx.exit();
    }
  }

  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('keydown', onKeyDown, true);
  }

  showMenu();

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopGame();
      destroyMenu();
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('keydown', onKeyDown, true);
      }
      if (ctx.bridge && typeof ctx.bridge.disconnectTikTok === 'function') {
        try {
          const result = ctx.bridge.disconnectTikTok();
          if (result && typeof result.catch === 'function') result.catch(() => {});
        } catch {
          // Lỗi khi đóng kết nối không được chặn việc dọn plugin.
        }
      }
      host.replaceChildren();
      host.classList.remove('td-host');
    },
  };
}
