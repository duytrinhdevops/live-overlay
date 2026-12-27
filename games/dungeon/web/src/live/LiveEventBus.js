/**
 * LiveEventBus - Chuẩn hoá & phát sự kiện live (quà, follow, like, comment, share).
 * Không import THREE / DOM để test được bằng Node.
 */

const VALID_TYPES = ['gift', 'follow', 'like', 'comment', 'share'];

// Xoá ký tự điều khiển (C0, DEL, C1) và cắt độ dài
function cleanText(value, maxLen) {
  if (value === undefined || value === null) return '';
  let s = String(value);
  s = s.replace(/[\u0000-\u001f\u007f-\u009f]/g, '');
  s = s.trim();
  if (s.length > maxLen) s = s.slice(0, maxLen);
  return s;
}

function clampInt(value, min, max, fallback) {
  let n = Math.floor(Number(value));
  if (!Number.isFinite(n)) n = fallback;
  return Math.min(max, Math.max(min, n));
}

export function normalizeEvent(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (typeof raw.type !== 'string' || !VALID_TYPES.includes(raw.type)) return null;

  const user = cleanText(raw.user, 24) || 'Ẩn danh';
  const ev = {
    type: raw.type,
    user,
    giftName: '',
    coins: 1,
    count: 1,
    text: '',
    ts: Date.now()
  };

  if (raw.type === 'gift') {
    ev.giftName = cleanText(raw.giftName, 32);
    ev.coins = clampInt(raw.coins, 1, 100000, 1);
    ev.count = clampInt(raw.count, 1, 999, 1);
  } else if (raw.type === 'like') {
    ev.count = clampInt(raw.count, 1, 999, 1);
  }
  if (raw.type === 'comment') {
    ev.text = cleanText(raw.text, 120);
  }
  return ev;
}

export class LiveEventBus {
  constructor() {
    this.listeners = [];
  }

  on(fn) {
    if (typeof fn !== 'function') return () => {};
    this.listeners.push(fn);
    return () => {
      const i = this.listeners.indexOf(fn);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  emit(raw) {
    const ev = normalizeEvent(raw);
    if (!ev) return null;
    for (const fn of this.listeners.slice()) {
      try {
        fn(ev);
      } catch (err) {
        console.warn('[LiveEventBus] listener lỗi:', err);
      }
    }
    return ev;
  }
}
