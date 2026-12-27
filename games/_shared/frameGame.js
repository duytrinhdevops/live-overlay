// Khung chung cho game chạy thành trang riêng trong iframe: menu, nguồn sự kiện, Esc và dọn dẹp.
// Game con chỉ nhận sự kiện qua postMessage nên không chạm được vào cầu nối của hub.
import { createStartMenu } from './startMenu.js';
import { createSimSource } from './simSource.js';
import { createIpcSource } from './ipcSource.js';

export function createFrameGame(host, ctx, options) {
  const doc = host.ownerDocument;
  const win = doc.defaultView || window;
  host.classList.add('fg-host');

  const make = (tag, className) => {
    const el = doc.createElement(tag);
    el.className = className;
    host.appendChild(el);
    return el;
  };
  const menuRoot = make('div', 'fg-menu');
  const errorEl = make('div', 'fg-error');

  let menu = null;
  let run = null;
  let overlay = null;
  let overlayFrame = null;
  let destroyed = false;

  const post = (message) => run?.frame.contentWindow?.postMessage(message, '*');

  function closeOverlay() {
    if (!overlay) return false;
    overlay.remove();
    overlay = null;
    overlayFrame = null;
    run?.frame?.contentWindow?.focus?.();
    return true;
  }

  function openOverlay(src) {
    if (overlay) return;
    const nextOverlay = make('div', 'fg-overlay');
    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'fg-close su-btn su-btn--sm';
    close.textContent = '✕ Đóng';
    close.addEventListener('click', closeOverlay);
    const frame = doc.createElement('iframe');
    frame.className = 'fg-frame';
    frame.src = src;
    nextOverlay.appendChild(close);
    nextOverlay.appendChild(frame);
    overlay = nextOverlay;
    overlayFrame = frame;
  }

  function stopRun() {
    closeOverlay();
    if (!run) return;
    const current = run;
    run = null;
    current.frame.remove();
    Promise.resolve(current.source.stop()).catch(() => {});
    // Bảng nút thử do nguồn mô phỏng thêm vào host.
    for (const el of [...host.children]) {
      if (el !== menuRoot && el !== errorEl) el.remove();
    }
  }

  function showMenu() {
    menu?.destroy();
    menu = createStartMenu(menuRoot, {
      ...options.menu,
      brand: ctx.brand,
      bridgeAvailable: Boolean(ctx.bridge),
      initialUsername: ctx.settings.getUsername(),
      onUsernameChange: (name) => ctx.settings.setUsername(name),
      onExit: () => ctx.exit(),
      onStart: startRun,
      ...(options.settingsSrc
        ? {
            settingsLabel: '⚙ Cài đặt overlay',
            onOpenSettings: () => openOverlay(options.settingsSrc),
          }
        : {}),
    });
  }

  function startRun({ mode, username = '' } = {}) {
    stopRun();
    if (mode === 'tiktok' && !ctx.bridge) {
      menu?.setError('Chỉ có trong bản cài đặt');
      return;
    }
    errorEl.textContent = '';
    menu?.destroy();
    menu = null;

    const frame = make('iframe', 'fg-frame');
    frame.allow = 'autoplay';
    const source = mode === 'tiktok'
      ? createIpcSource(ctx.bridge, { username })
      : createSimSource(host, { title: 'Mô phỏng sự kiện', actions: options.actions });
    const current = { frame, source, ready: false, queue: [] };
    run = current;

    source.onEvent((event) => {
      const message = { dt: 'event', event };
      if (current.ready) post(message);
      else if (current.queue.length < 200) current.queue.push(message);
    });
    source.onStatus?.((status) => {
      errorEl.textContent = status?.state === 'error' ? `Lỗi: ${status.message || 'Không kết nối được'}` : '';
      post({ dt: 'status', state: status?.state || '', message: status?.message || '' });
    });

    frame.addEventListener('load', () => {
      if (run !== current) return;
      current.ready = true;
      for (const message of current.queue.splice(0)) post(message);
      frame.contentWindow?.focus();
    });
    frame.src = options.src;
    Promise.resolve(source.start()).catch((error) => {
      errorEl.textContent = `Lỗi: ${error?.message || error}`;
    });
  }

  function goBack() {
    if (closeOverlay()) return;
    if (run) {
      stopRun();
      showMenu();
    } else ctx.exit();
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') goBack();
  }

  function onMessage(event) {
    // Chỉ nhận lệnh từ khung game hoặc khung cài đặt do mình tạo.
    const gameWindow = run?.frame?.contentWindow;
    const settingsWindow = overlayFrame?.contentWindow;
    if (!event.source || (event.source !== gameWindow && event.source !== settingsWindow)) return;
    const data = event.data;
    if (data?.dt === 'escape') goBack();
    else if (data?.dt === 'open-settings' && options.settingsSrc) openOverlay(options.settingsSrc);
  }

  win.addEventListener('keydown', onKeyDown);
  win.addEventListener('message', onMessage);
  showMenu();

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopRun();
      menu?.destroy();
      menu = null;
      win.removeEventListener('keydown', onKeyDown);
      win.removeEventListener('message', onMessage);
      host.replaceChildren();
      host.classList.remove('fg-host');
    },
  };
}
