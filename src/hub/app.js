import { createLauncher } from '../ui/launcher.js';
import { createHubSettings } from '../ui/hubSettings.js';
import { createUpdatePanel } from '../ui/updatePanel.js';
import { createSettingsClient } from './settingsClient.js';
import { createGameContext } from './context.js';
import { GAMES } from './../registry.js';

function trimMessage(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
}

function removeChildNode(parent, child) {
  if (!parent || !child) return;
  if (typeof parent.removeChild === 'function') {
    try {
      parent.removeChild(child);
      return;
    } catch {
      // Tiếp tục dùng remove() nếu nút đã bị gỡ trước đó.
    }
  }
  if (typeof child.remove === 'function') child.remove();
}

export function createHubApp(opts = {}) {
  const launcherRoot = opts.launcherRoot;
  const gameRoot = opts.gameRoot;
  const errorEl = opts.errorEl;
  const api = opts.api ?? null;
  const games = opts.games ?? GAMES;
  const brand = opts.brand;
  const doc = opts.doc ?? globalThis.document ?? launcherRoot?.ownerDocument ?? null;
  const storage = opts.storage;
  // Cửa sổ game được mở với ?game=<id>: chỉ chạy game đó, không dựng danh sách.
  const startGameId = opts.startGameId || '';
  const view = opts.win ?? globalThis.window;
  const makeLauncher = opts.createLauncher ?? createLauncher;
  const makeHubSettings = opts.createHubSettings ?? createHubSettings;
  const makeUpdatePanel = opts.createUpdatePanel ?? createUpdatePanel;
  const makeSettingsClient = opts.createSettingsClient ?? createSettingsClient;
  const makeGameContext = opts.createGameContext ?? createGameContext;

  let settings = null;
  let hubSettings = null;
  let launcher = null;
  let updatePanel = null;
  let playing = false;
  let opening = false;
  let exiting = false;
  let host = null;
  let handle = null;
  let destroyed = false;

  function showError(prefix, error) {
    const message = error && error.message ? error.message : error;
    if (errorEl) errorEl.textContent = prefix + trimMessage(message);
  }

  function cleanHost() {
    if (host && gameRoot) removeChildNode(gameRoot, host);
    host = null;
  }

  function findGame(id) {
    return games.find((entry) => entry?.manifest?.id === id);
  }

  async function exitGame() {
    if (!playing || exiting) return;
    exiting = true;
    const currentHandle = handle;
    handle = null;
    try {
      if (currentHandle && typeof currentHandle.destroy === 'function') {
        try {
          currentHandle.destroy();
        } catch (error) {
          showError('Không đóng được overlay: ', error);
        }
      }
      cleanHost();
      if (gameRoot) gameRoot.hidden = true;
      if (startGameId) {
        await api?.window?.close?.();
        return;
      }
      if (launcherRoot) launcherRoot.hidden = false;
      try {
        await api?.window?.launcher?.();
      } catch (error) {
        if (!errorEl || !errorEl.textContent) showError('Không quay lại launcher được: ', error);
      }
    } finally {
      playing = false;
      exiting = false;
    }
  }

  async function playGame(id) {
    if (playing || opening || exiting) return;
    const entry = findGame(id);
    if (!entry || entry.manifest?.status !== 'ready' || typeof entry.load !== 'function') return;

    const manifest = entry.manifest;
    opening = true;
    try {
      // Cửa sổ danh sách giữ nguyên, game mở ở cửa sổ riêng.
      if (!startGameId && api?.window?.open) {
        try {
          await api.window.open(id, manifest.view);
          // Đọc lại trước khi ghi để không đè tên TikTok vừa nhập trong cửa sổ game.
          await settings.load();
          settings.setLastGame(id);
          if (errorEl) errorEl.textContent = '';
        } catch (error) {
          showError('Không mở được overlay: ', error);
        }
        return;
      }

      await api?.window?.game?.(manifest.view);
      if (launcherRoot) launcherRoot.hidden = true;
      if (gameRoot) gameRoot.hidden = false;
      host = doc.createElement('div');
      host.style.position = 'relative';
      host.style.width = '100%';
      host.style.height = '100%';
      if (gameRoot) gameRoot.appendChild(host);

      const ctx = makeGameContext({
        gameId: id,
        api,
        brand,
        getUsername: settings.getUsername,
        setUsername: settings.setUsername,
        exit: () => {
          exitGame();
        },
        storage,
      });

      try {
        const mod = await entry.load();
        handle = await mod.mount(host, ctx);
        settings.setLastGame(id);
        playing = true;
        if (errorEl) errorEl.textContent = '';
      } catch (error) {
        showError('Không mở được overlay: ', error);
        const failedHandle = handle;
        handle = null;
        if (failedHandle && typeof failedHandle.destroy === 'function') {
          try {
            failedHandle.destroy();
          } catch {
            // Giữ nguyên thông báo lỗi mở game đã hiển thị.
          }
        }
        cleanHost();
        if (gameRoot) gameRoot.hidden = true;
        if (launcherRoot) launcherRoot.hidden = false;
        try {
          await api?.window?.launcher?.();
        } catch {
          // Giữ nguyên thông báo lỗi mở game đã hiển thị.
        }
        playing = false;
      }
    } finally {
      opening = false;
    }
  }

  async function start() {
    if (destroyed) return;
    settings = makeSettingsClient({ api, storage });
    await settings.load();

    if (startGameId) {
      if (launcherRoot) launcherRoot.hidden = true;
      await playGame(startGameId);
      return;
    }

    const settingsRoot = (doc && doc.body) || launcherRoot;
    hubSettings = makeHubSettings(settingsRoot, {
      getSettings: settings.get,
      onSave: async (nextSettings) => {
        await settings.save(nextSettings);
        launcher.setUsername(settings.getUsername());
      },
      ...(doc ? { document: doc } : {}),
    });

    await api?.window?.launcher?.();
    launcher = makeLauncher(launcherRoot, {
      games: games.map((entry) => entry.manifest),
      brand,
      version: api?.version || '',
      username: settings.getUsername(),
      lastGameId: settings.get?.()?.lastGameId || '',
      onPlay: (id) => playGame(id),
      onOpenSettings: () => hubSettings.open(),
    });
    // Tên TikTok có thể được đổi trong cửa sổ game.
    view?.addEventListener?.('focus', refreshSettings);
    updatePanel = makeUpdatePanel(launcher.slot, {
      api: api?.update ?? null,
      ...(doc ? { document: doc } : {}),
    });
    if (launcherRoot) launcherRoot.hidden = false;
    if (gameRoot) gameRoot.hidden = true;
  }

  async function refreshSettings() {
    await settings.load();
    launcher?.setUsername(settings.getUsername());
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    view?.removeEventListener?.('focus', refreshSettings);
    if (playing && !exiting) void exitGame();
    updatePanel?.destroy?.();
    if (launcher && typeof launcher.destroy === 'function') launcher.destroy();
    if (hubSettings && typeof hubSettings.destroy === 'function') hubSettings.destroy();
  }

  function isPlaying() {
    return playing;
  }

  return { start, destroy, playGame, exitGame, isPlaying };
}
