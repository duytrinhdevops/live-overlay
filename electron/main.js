import { app, BrowserWindow, ipcMain, session, shell } from 'electron';
import electronUpdater from 'electron-updater';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTikTokBridge } from './tiktok-bridge.js';
import { createBarLauncher, BAR_PANEL_URL } from './bar-launcher.js';
import { createUpdater } from './updater.js';
import { parseRepo } from './repo.js';
import { readFileSync } from 'node:fs';
import {
  LAUNCHER_VIEW,
  GAME_MIN,
  clampGameView,
  isAppUrl,
  isValidGameId,
  createGameStorages,
  createHubSettingsStore,
} from './hub-ipc.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');
const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL || '';
const USERNAME_RE = /^[A-Za-z0-9._]{2,24}$/;

let win = null;
let gameWin = null;
let gameId = '';
let gameStorages = null;
let hubSettings = null;
let updater = null;
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
let inGame = false;

function sendToWindow(channel, payload, target = win) {
  if (target && !target.isDestroyed()) {
    target.webContents.send(channel, payload);
  }
}

const bridge = createTikTokBridge({
  onEvent: (event) => sendToWindow('tiktok:event', event, gameWin),
  onStatus: (status) => sendToWindow('tiktok:status', status, gameWin),
});

const barLauncher = createBarLauncher({
  dir: app.isPackaged ? path.join(process.resourcesPath, 'bar') : path.join(APP_ROOT, 'external', 'bar'),
});

// Cửa sổ nào của app cũng dùng chung một mức khoá: preload riêng, cấm mở cửa sổ và cấm rời app.
function createAppWindow(options, query) {
  const target = new BrowserWindow({
    title: 'Live Overlay',
    useContentSize: true,
    backgroundColor: '#0b0b10',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Game vẫn phải chạy đều khi người dùng bấm sang cửa sổ khác (OBS đang quay).
      backgroundThrottling: false,
    },
    ...options,
  });

  target.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  target.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url, APP_ROOT, DEV_SERVER_URL)) {
      event.preventDefault();
    }
  });

  if (DEV_SERVER_URL) {
    const url = new URL(DEV_SERVER_URL);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    target.loadURL(url.toString());
  } else {
    target.loadFile(path.join(__dirname, '../dist/index.html'), { query });
  }

  return target;
}

function createWindow() {
  win = createAppWindow({
    width: LAUNCHER_VIEW.width,
    height: LAUNCHER_VIEW.height,
    minWidth: LAUNCHER_VIEW.minWidth,
    minHeight: LAUNCHER_VIEW.minHeight,
  }, {});
  win.on('closed', () => {
    win = null;
  });
}

// Rời game: ngắt TikTok và tắt game ngoài, vì cửa sổ đóng thì plugin không kịp tự dọn.
function releaseGame() {
  gameWin = null;
  gameId = '';
  inGame = false;
  barLauncher.stop();
  Promise.resolve(bridge.disconnect()).catch((error) => console.error('Lỗi khi ngắt kết nối TikTok:', error));
}

function openGameWindow(id, arg) {
  if (gameWin && !gameWin.isDestroyed()) {
    if (gameId === id) {
      if (gameWin.isMinimized()) gameWin.restore();
      gameWin.focus();
      return;
    }
    const previous = gameWin;
    releaseGame();
    previous.destroy();
  }
  const view = clampGameView(arg);
  const target = createAppWindow({
    width: view.width,
    height: view.height,
    minWidth: GAME_MIN.width,
    minHeight: GAME_MIN.height,
  }, { game: id });
  target.setAspectRatio(view.width / view.height);
  target.on('closed', () => {
    if (gameWin === target) releaseGame();
  });
  gameWin = target;
  gameId = id;
  inGame = true;
}

function registerIpc() {
  ipcMain.on('app:version', (event) => {
    event.returnValue = app.getVersion();
  });

  ipcMain.handle('update:state', () => updater.getState());
  ipcMain.handle('update:check', () => updater.check());
  ipcMain.handle('update:download', () => updater.download());
  ipcMain.handle('update:install', () => {
    if (inGame) {
      return updater.getState();
    }
    return updater.install();
  });

  ipcMain.handle('tiktok:connect', async (_event, username) => {
    if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
      return { ok: false, error: 'Tên TikTok không hợp lệ' };
    }
    try {
      const result = await bridge.connect(username);
      return result || { ok: true };
    } catch (error) {
      console.error('Lỗi kết nối TikTok:', error);
      return { ok: false, error: 'Không thể kết nối TikTok' };
    }
  });

  ipcMain.handle('tiktok:disconnect', () => bridge.disconnect());

  ipcMain.handle('game-data:load', (_event, gameId) => {
    if (!isValidGameId(gameId)) {
      return null;
    }
    return gameStorages.load(gameId);
  });

  ipcMain.handle('game-data:save', async (_event, gameId, obj) => {
    try {
      await gameStorages.save(gameId, obj);
    } catch (error) {
      console.error('Không thể lưu dữ liệu game:', error);
    }
  });

  ipcMain.handle('hub-settings:load', () => hubSettings.load());
  ipcMain.handle('hub-settings:save', (_event, obj) => hubSettings.save(obj));

  ipcMain.handle('bar:start', () => barLauncher.start());
  ipcMain.handle('bar:stop', () => barLauncher.stop());
  ipcMain.handle('bar:status', () => barLauncher.status());
  ipcMain.handle('bar:panel', () => shell.openExternal(BAR_PANEL_URL));

  ipcMain.handle('window:open', (_event, id, view) => {
    if (!isValidGameId(id)) return false;
    openGameWindow(id, view);
    return true;
  });

  ipcMain.handle('window:close', (event) => {
    if (gameWin && !gameWin.isDestroyed() && event.sender === gameWin.webContents) gameWin.close();
  });

  ipcMain.handle('window:launcher', (event) => {
    if (!win || win.isDestroyed() || event.sender !== win.webContents) return;
    if (!gameWin) inGame = false;
    if (!win || win.isDestroyed()) {
      return;
    }
    win.setAspectRatio(0);
    win.setMinimumSize(LAUNCHER_VIEW.minWidth, LAUNCHER_VIEW.minHeight);
    win.setContentSize(LAUNCHER_VIEW.width, LAUNCHER_VIEW.height);
    win.center();
  });

  ipcMain.handle('window:game', (event, arg) => {
    const target = BrowserWindow.fromWebContents(event.sender);
    inGame = true;
    if (!target || target.isDestroyed()) {
      return;
    }
    const view = clampGameView(arg);
    target.setMinimumSize(GAME_MIN.width, GAME_MIN.height);
    target.setContentSize(view.width, view.height);
    target.setAspectRatio(view.width / view.height);
    target.center();
  });
}

const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win && app.isReady()) createWindow();
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) {
        win.restore();
      }
      win.show();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    const userDataDir = app.getPath('userData');
    gameStorages = createGameStorages(userDataDir);
    hubSettings = createHubSettingsStore(userDataDir);

    // Chỉ mở khoá con trỏ (Vượt ngục xoay camera bằng chuột); mọi quyền khác vẫn từ chối.
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      callback(permission === 'pointerLock');
    });

    updater = createUpdater({
      autoUpdater: electronUpdater.autoUpdater,
      isPackaged: app.isPackaged && Boolean(parseRepo(pkg.repoUrl)),
      currentVersion: app.getVersion(),
      send: (s) => sendToWindow('update:status', s),
      overrideUrl: process.env.LIVEOVERLAY_UPDATE_URL || '',
      beforeInstall: async () => {
        barLauncher.stop();
        await bridge.disconnect();
      },
    });

    registerIpc();
    createWindow();
    if (app.isPackaged) {
      setTimeout(() => updater.check(), 5000);
    }
  });

  app.on('window-all-closed', () => {
    barLauncher.stop();
    bridge.disconnect();
    app.quit();
  });

  app.on('before-quit', () => {
    barLauncher.stop();
    try {
      bridge.disconnect();
    } catch (error) {
      console.error('Lỗi khi ngắt kết nối TikTok:', error);
    }
  });
}
