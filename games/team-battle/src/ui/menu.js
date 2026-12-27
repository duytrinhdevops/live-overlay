import { createStartMenu } from '../../../_shared/startMenu.js';

// Màn hình bắt đầu; main.js import './ui/menu.css' (không import CSS để test Node thuần).
const USERNAME_PATTERN = /^[A-Za-z0-9._]{2,24}$/;
const STORAGE_KEY = 'tb.username';
const BRAND_NAME = 'Live Overlay';

export function validateTikTokUsername(input) {
  const raw = input == null ? '' : String(input);
  const username = raw.trim().replace(/^@+/, '');
  if (!username) {
    return { ok: false, username, error: 'Vui lòng nhập tên TikTok.' };
  }
  if (username.length < 2) {
    return { ok: false, username, error: 'Tên TikTok phải có ít nhất 2 ký tự.' };
  }
  if (username.length > 24) {
    return { ok: false, username, error: 'Tên TikTok tối đa 24 ký tự.' };
  }
  if (!USERNAME_PATTERN.test(username)) {
    return {
      ok: false,
      username,
      error: 'Tên TikTok chỉ gồm chữ cái không dấu, chữ số, dấu chấm và gạch dưới.',
    };
  }
  return { ok: true, username };
}

function getWindow(doc) {
  if (typeof window !== 'undefined') return window;
  if (doc && doc.defaultView) return doc.defaultView;
  return null;
}

function getStorage(win) {
  try {
    if (win && win.localStorage) return win.localStorage;
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch (error) {
    // Trình duyệt có thể chặn localStorage; bỏ qua để menu vẫn hoạt động.
  }
  return null;
}

function readSavedUsername(win) {
  const storage = getStorage(win);
  if (!storage || typeof storage.getItem !== 'function') return '';
  try {
    const saved = storage.getItem(STORAGE_KEY);
    return typeof saved === 'string' ? saved : '';
  } catch (error) {
    return '';
  }
}

function saveUsername(win, username) {
  const storage = getStorage(win);
  if (!storage || typeof storage.setItem !== 'function') return;
  try {
    storage.setItem(STORAGE_KEY, username);
  } catch (error) {
    // Không lưu được tên không chặn chơi.
  }
}

export function createMenu(
  root,
  { onStart, onOpenGiftSettings, bridgeAvailable, initialUsername, onUsernameChange, onExit } = {},
) {
  if (!root) throw new Error('createMenu cần phần tử gốc');
  const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('createMenu cần document');
  }
  const win = getWindow(doc);
  const start = typeof onStart === 'function' ? onStart : () => {};
  const bridgeReady = typeof bridgeAvailable === 'boolean' ? bridgeAvailable : Boolean(win && win.teamBattle);
  const savedName =
    typeof initialUsername === 'string' && initialUsername.length > 0
      ? initialUsername
      : readSavedUsername(win);

  function handleUsernameChange(username) {
    saveUsername(win, username);
    if (typeof onUsernameChange === 'function') onUsernameChange(username);
  }

  const startMenu = createStartMenu(root, {
    titleTop: 'SÂN KHẤU',
    titleAccent: 'PHE 3D',
    subtitle: 'Hiệu ứng & widget overlay cho TikTok LIVE — miễn phí, chạy offline',
    brand: { name: BRAND_NAME, logoUrl: '' },
    bridgeAvailable: bridgeReady,
    initialUsername: savedName,
    onOpenSettings: onOpenGiftSettings,
    settingsLabel: '⚙ Cài đặt quà tặng',
    onUsernameChange: handleUsernameChange,
    onStart: start,
    onExit,
    document: doc,
  });

  return {
    destroy() {
      startMenu.destroy();
    },
  };
}
