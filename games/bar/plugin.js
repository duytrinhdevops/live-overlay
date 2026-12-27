// Plugin Live Overlay cho Đi bar: bảng bật/tắt game Unity chạy ở cửa sổ riêng.
export async function mount(host, ctx) {
  const doc = host.ownerDocument;
  const win = doc.defaultView || window;
  const make = (tag, className, text) => {
    const el = doc.createElement(tag);
    el.className = className;
    if (text) el.textContent = text;
    return el;
  };
  const button = (text, className, onClick) => {
    const el = make('button', `bar__button su-btn su-btn--block ${className}`, text);
    el.type = 'button';
    el.addEventListener('click', onClick);
    return el;
  };

  const root = make('div', 'bar');
  const card = make('div', 'bar__card su-panel');
  const status = make('div', 'bar__status');
  let destroyed = false;

  function say(text, isError = false) {
    status.textContent = text;
    status.className = isError ? 'bar__status bar__status--error' : 'bar__status';
  }

  async function refresh() {
    if (!ctx.bar || destroyed) return;
    const state = await ctx.bar.status();
    if (destroyed) return;
    start.disabled = !state.installed || state.game;
    panel.disabled = !state.installed;
    stop.disabled = !state.game && !state.bridge;
    if (!state.installed) say('Bản này không kèm file overlay Đi bar', true);
    else if (state.game) say('Sàn nhảy đang chạy');
    else if (!status.className.includes('error')) say('Sẵn sàng');
  }

  const start = button('▶ Mở sàn nhảy', 'bar__button--main su-btn--primary', async () => {
    start.disabled = true;
    say('Đang khởi động...');
    const result = await ctx.bar.start();
    if (destroyed) return;
    say(result.ok ? 'Sàn nhảy đang chạy' : result.error, !result.ok);
    await refresh();
  });
  const panel = button('⚙ Bảng điều khiển (kết nối TikTok, luật quà)', '', () => ctx.bar.openPanel());
  const stop = button('■ Tắt sàn nhảy', 'su-btn--danger', async () => {
    await ctx.bar.stop();
    say('Đã tắt');
    await refresh();
  });
  const back = button('← Live Overlay', 'bar__exit', () => ctx.exit());

  const username = ctx.settings.getUsername();
  card.append(
    make('h1', 'bar__title', 'Đi bar'),
    make('p', 'bar__text', 'Mở sàn nhảy, sau đó vào bảng điều khiển trên trình duyệt để kết nối TikTok'
      + (username ? ` (@${username}).` : '.') + ' Trong OBS hãy quay cửa sổ overlay. Rời màn này sẽ tắt sàn nhảy.'),
    start, panel, stop, status,
  );
  root.append(back, card);
  host.append(root);

  let timer = 0;
  if (ctx.bar) {
    await refresh();
    timer = win.setInterval(refresh, 2000);
  } else {
    start.disabled = panel.disabled = stop.disabled = true;
    say('Chỉ chạy trong bản cài đặt', true);
  }

  const onKeyDown = (event) => {
    if (event.key === 'Escape') ctx.exit();
  };
  win.addEventListener('keydown', onKeyDown);

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      win.clearInterval(timer);
      win.removeEventListener('keydown', onKeyDown);
      ctx.bar?.stop();
      root.remove();
    },
  };
}
