/**
 * Trong app Live Overlay, sự kiện LIVE đến từ khung cha qua postMessage thay cho cầu nối WebSocket.
 * Giữ nguyên chữ ký connectWebSocket(url, bus, onStatus) để phần còn lại của game không đổi.
 */
const clean = (v) => String(v ?? '').slice(0, 100);

// Sự kiện chuẩn của app -> dạng { type, user, giftName, coins, count, text } của game.
export function toGameEvent(e) {
  if (!e || typeof e !== 'object') return null;
  return {
    type: e.type === 'join' ? 'chat' : e.type,
    user: clean(e.nickname) || 'Ẩn danh',
    giftName: clean(e.giftName),
    coins: Number(e.coins) || 0,
    count: Number(e.likeCount ?? e.count) || 1,
    text: clean(e.text)
  };
}

export function connectWebSocket(url, bus, onStatus) {
  const listener = (msg) => {
    if (msg.source !== window.parent) return;
    const data = msg.data;
    if (data?.dt === 'event') {
      const ev = toGameEvent(data.event);
      if (ev) bus.emit(ev);
    } else if (data?.dt === 'status' && typeof onStatus === 'function') {
      onStatus(String(data.state || ''), String(data.message || ''));
    }
  };
  window.addEventListener('message', listener);
  return {
    send() { return true; },
    close() { window.removeEventListener('message', listener); }
  };
}
