export function createUpdatePanel(parent, { api, document: doc = globalThis.document } = {}) {
  if (!parent || !api || !doc) return { destroy() {} };

  const root = doc.createElement('div');
  root.className = 'up';

  const text = doc.createElement('p');
  text.className = 'up__text';

  const bar = doc.createElement('div');
  bar.className = 'up__bar';

  const fill = doc.createElement('div');
  fill.className = 'up__fill';
  bar.appendChild(fill);

  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.setAttribute('type', 'button');
  btn.className = 'up__btn';

  root.appendChild(text);
  root.appendChild(bar);
  root.appendChild(btn);
  parent.appendChild(root);

  let destroyed = false;
  let receivedStatus = false;
  let currentState = null;
  let unsubscribe = null;

  const render = (status) => {
    if (destroyed || !status || typeof status !== 'object') return;
    receivedStatus = true;
    currentState = status;

    const state = status.state;
    const attention = state === 'available' || state === 'ready';
    const downloading = state === 'downloading';
    const rawPercent = Number(status.percent);
    const percent = Number.isFinite(rawPercent) ? Math.max(0, Math.min(100, Math.trunc(rawPercent))) : 0;
    const version = status.version == null ? '' : String(status.version);

    root.classList.toggle('up--hidden', state === 'disabled');
    root.classList.toggle('up--attention', attention);
    bar.classList.toggle('up__bar--on', downloading);
    fill.style.width = downloading ? `${percent}%` : '0%';
    btn.disabled = state === 'checking' || state === 'downloading';

    switch (state) {
      case 'none':
        text.textContent = 'Đang dùng bản mới nhất';
        btn.textContent = 'Kiểm tra cập nhật';
        break;
      case 'idle':
        text.textContent = '';
        btn.textContent = 'Kiểm tra cập nhật';
        break;
      case 'checking':
        text.textContent = 'Đang kiểm tra…';
        btn.textContent = 'Kiểm tra cập nhật';
        break;
      case 'available':
        text.textContent = `Đã có bản ${version}`;
        btn.textContent = 'Cập nhật';
        break;
      case 'downloading':
        text.textContent = `Đang tải ${percent}%`;
        btn.textContent = 'Cập nhật';
        break;
      case 'ready':
        text.textContent = `Bản ${version} đã tải xong`;
        btn.textContent = 'Khởi động lại để cài';
        break;
      case 'error':
        text.textContent = status.error == null ? '' : String(status.error);
        btn.textContent = 'Thử lại';
        break;
      case 'disabled':
        text.textContent = '';
        btn.textContent = '';
        break;
      default:
        text.textContent = '';
        btn.textContent = '';
    }
  };

  const onClick = () => {
    if (destroyed || !currentState) return;
    const state = currentState.state;
    const action = state === 'available'
      ? 'download'
      : state === 'ready'
        ? 'install'
        : state === 'idle' || state === 'none' || state === 'error'
          ? 'check'
          : null;

    const method = action && api[action];
    if (typeof method !== 'function') return;
    try {
      Promise.resolve(method.call(api)).catch(() => {});
    } catch {
      // Lỗi IPC không được làm hỏng giao diện.
    }
  };

  btn.addEventListener('click', onClick);

  // Đăng ký trước khi lấy trạng thái để không bỏ lỡ sự kiện mới.
  if (typeof api.onStatus === 'function') {
    unsubscribe = api.onStatus(render);
  }

  try {
    Promise.resolve(api.state())
      .then((status) => {
        // Không ghi đè bằng kết quả cũ nếu đã nhận sự kiện trong lúc chờ.
        if (!receivedStatus) render(status);
      })
      .catch(() => {});
  } catch {
    // Bỏ qua lỗi lấy trạng thái ban đầu.
  }

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      btn.removeEventListener('click', onClick);
      if (typeof unsubscribe === 'function') unsubscribe();
      unsubscribe = null;
      root.remove();
    },
  };
}
