// Nguồn sự kiện TikTok qua IPC (chế độ A, phía giao diện).
import { normalizeEvent } from '../core/events.js';

// Ép mọi lỗi thành thông điệp hiển thị được, kể cả lỗi không phải Error.
function toErrorMessage(error) {
  if (error && typeof error.message === 'string' && error.message) return error.message;
  if (error == null) return 'Lỗi không xác định';
  return String(error);
}

export function createIpcSource(api, { username } = {}) {
  const eventListeners = new Set();
  const statusListeners = new Set();
  let unsubscribers = [];
  let started = false;

  function emitStatus(status) {
    for (const cb of statusListeners) {
      // Lỗi của một người nghe không nên làm gãy nguồn sự kiện.
      try {
        cb(status);
      } catch (error) {
        // Bỏ qua để tiếp tục phát cho người nghe còn lại.
      }
    }
  }

  function emitError(error) {
    emitStatus({ state: 'error', message: toErrorMessage(error) });
  }

  function cleanupSubscriptions() {
    const list = unsubscribers;
    unsubscribers = [];
    for (const unsubscribe of list) {
      if (typeof unsubscribe !== 'function') continue;
      try {
        unsubscribe();
      } catch (error) {
        emitError(error);
      }
    }
  }

  return {
    onEvent(cb) {
      if (typeof cb === 'function') eventListeners.add(cb);
    },

    onStatus(cb) {
      if (typeof cb === 'function') statusListeners.add(cb);
    },

    async start() {
      if (started) return;
      started = true;

      try {
        const unsubscribeEvent = api.onTikTokEvent((raw) => {
          const event = normalizeEvent(raw);
          if (!event) return;
          for (const cb of eventListeners) cb(event);
        });
        if (typeof unsubscribeEvent === 'function') unsubscribers.push(unsubscribeEvent);

        const unsubscribeStatus = api.onTikTokStatus((status) => {
          emitStatus(status);
        });
        if (typeof unsubscribeStatus === 'function') unsubscribers.push(unsubscribeStatus);

        const result = await api.connectTikTok(username);
        if (result && result.ok === false) {
          emitStatus({ state: 'error', message: result.error });
        }
      } catch (error) {
        emitError(error);
      }
    },

    async stop() {
      started = false;
      cleanupSubscriptions();
      try {
        await api.disconnectTikTok();
      } catch (error) {
        emitError(error);
      }
    },
  };
}
