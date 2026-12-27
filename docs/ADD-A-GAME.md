# Thêm game mới vào Live Overlay

Tài liệu này hướng dẫn từng bước thêm một game mới vào Live Overlay. Hợp đồng giao tiếp bắt buộc nằm ở `docs/CONTRACTS.md`; tài liệu này chỉ mô tả quy trình và ví dụ ngắn, không thay đổi hợp đồng.

## 1. Tạo thư mục game

Tạo thư mục riêng `games/<id>/`, trong đó `<id>` là định danh chữ thường, ngắn và ổn định.

### `manifest.js`

Tạo `games/<id>/manifest.js` với `export default` đúng các trường theo `docs/CONTRACTS.md` §1:

- `id`: khớp `/^[a-z0-9-]{1,32}$/` và trùng tên thư mục.
- `name`, `tagline`, `description`: tên, khẩu hiệu và mô tả ngắn (1–3 câu).
- `tags`: mảng 1–4 nhãn ngắn.
- `version`: chuỗi phiên bản.
- `status`: `'soon'` hoặc `'ready'`. Game `'soon'` chỉ có manifest, chưa có plugin và không bấm chơi được.
- `view`: `{ width, height }` là kích thước cửa sổ khi chơi (khoá tỉ lệ theo width/height); width trong 270–1920, height trong 480–1920.
- `cover`: khoá ảnh bìa, phải khớp `COVER_KEYS` trong `src/ui/covers.js`.

```js
export default {
  id: 'my-game',
  name: 'Game mới',
  tagline: 'Khẩu hiệu ngắn',
  description: 'Mô tả ngắn cho người dùng.',
  tags: ['Giải trí', 'Live dọc 9:16'],
  version: '0.1.0',
  status: 'soon',
  view: { width: 540, height: 960 },
  cover: 'my-game',
};
```

### `plugin.js`

Tạo `games/<id>/plugin.js` xuất `export async function mount(host, ctx)` và trả về đối tượng có `destroy()` (chữ ký `mount(host, ctx) -> { destroy() }`).

`host` là phần tử DOM trống do hub cấp (full cửa sổ, `position:relative`). Game tự tạo mọi DOM con bên trong `host`.

`ctx` do `src/hub/context.js` tạo, gồm đúng các kênh sau:

- `ctx.gameId`: id game hiện tại.
- `ctx.bridge`: `null` khi chạy ngoài Electron; nếu có thì gồm `connectTikTok(username)`, `disconnectTikTok()`, `onTikTokEvent(cb) -> unsubscribe`, `onTikTokStatus(cb) -> unsubscribe`. Sự kiện TikTok đã được chuẩn hoá theo `src/core/events.js`.
- `ctx.storage`: `loadData() -> Promise<object|null>`, `saveData(obj) -> Promise<void>`; dữ liệu riêng của từng game.
- `ctx.settings`: `getUsername() -> string`, `setUsername(name) -> void`; tên TikTok dùng chung.
- `ctx.brand`: `{ name: 'Live Overlay', logoUrl }`.
- `ctx.exit()`: quay về launcher; hub sẽ gọi `destroy()`.

```js
export async function mount(host, ctx) {
  const doc = host.ownerDocument;
  const root = doc.createElement('div');
  root.className = 'my-game';
  const title = doc.createElement('h2');
  title.textContent = 'Game mới';
  root.append(title);
  host.append(root);

  const unsubscribe = ctx.bridge
    ? ctx.bridge.onTikTokEvent((event) => {
        // Xử lý event TikTok đã chuẩn hoá.
      })
    : null;

  let rafId = 0;
  const frame = () => {
    rafId = requestAnimationFrame(frame);
  };
  rafId = requestAnimationFrame(frame);

  return {
    destroy() {
      cancelAnimationFrame(rafId);
      if (unsubscribe) unsubscribe();
      // Gỡ listener window/document, giải phóng WebGL và ngắt TikTok nếu đã kết nối.
      root.remove();
    },
  };
}
```

`destroy()` phải dọn sạch mọi thứ game đã tạo: DOM trong `host`, listener trên `window`/`document`, vòng `requestAnimationFrame`, renderer/tài nguyên WebGL và kết nối TikTok (hủy đăng ký `onTikTokEvent`/`onTikTokStatus`, gọi `disconnectTikTok()` nếu game đã kết nối). Không để lại callback hay tài nguyên chạy ngầm sau khi game bị gỡ.

### `styles.js`

Tạo `games/<id>/styles.js` để nạp CSS của game. `src/registry.js` import file này trước khi nạp động `plugin.js`, nên CSS phải sẵn sàng trước khi `mount` chạy. Dùng tiền tố lớp riêng của game (ví dụ `.my-game__`) để không đụng CSS của hub hay game khác.

```js
// games/my-game/styles.js
import './styles.css';
```

Trong `games/my-game/styles.css`, mọi selector nên nằm dưới `.my-game` hoặc dùng tiền tố `.my-game-`.

### `CREDITS.md` và `tests/`

- Tạo `games/<id>/CREDITS.md` riêng: ghi rõ nguồn, tác giả và giấy phép của mọi asset; nếu game tự sinh toàn bộ asset bằng code thì ghi rõ điều đó. Không chép CREDITS của game khác.
- Tạo `games/<id>/tests/` riêng, đặt file `<ten>.test.mjs`, dùng `node:assert/strict` và chạy bằng `node` thuần (không trình duyệt, GPU hay mạng). Với DOM, tự viết đối tượng giả tối thiểu trong test.

## 2. Thêm game vào `src/registry.js`

`src/registry.js` giữ mảng `GAMES` theo thứ tự hiển thị. Mỗi phần tử có `{ manifest, load }`; `manifest` lấy từ `games/<id>/manifest.js`, còn `load` là `null` với game `'soon'` và là hàm nạp động với game `'ready'`.

1. Import manifest ở đầu file:

```js
import myGameManifest from '../games/my-game/manifest.js';
```

2. Khi game còn ở trạng thái `'soon'`, thêm vào `GAMES`:

```js
{ manifest: myGameManifest, load: null },
```

3. Khi game hoàn thiện, đổi `status` trong `manifest.js` từ `'soon'` sang `'ready'`, rồi thay `load: null` bằng nạp động `styles.js` và `plugin.js`:

```js
{
  manifest: myGameManifest,
  load: async () => {
    await import('../games/my-game/styles.js');
    return import('../games/my-game/plugin.js');
  },
}
```

Hub gọi `entry.load()` khi người dùng bấm Chơi, rồi gọi `mod.mount(host, ctx)`. Không import tĩnh plugin vào registry.

## 3. Thêm ảnh bìa vào `src/ui/covers.js`

Ảnh bìa được vẽ hoàn toàn bằng canvas 2D trong `src/ui/covers.js`; không dùng file ảnh ngoài.

1. Thêm khoá ảnh bìa vào mảng `COVER_KEYS` (phải trùng `manifest.cover`):

```js
export const COVER_KEYS = ['team-battle', 'marble-race', 'tower-defense', 'my-game'];
```

2. Viết hàm vẽ riêng cho game (kích thước chuẩn 480x270, chỉ vẽ canvas 2D):

```js
function drawMyGame(ctx) {
  ctx.fillStyle = '#0b0b10';
  ctx.fillRect(0, 0, 480, 270);
  // Vẽ thêm hình học/đối tượng bằng canvas 2D.
}
```

3. Gọi hàm đó trong `drawCover(canvas, key)`:

```js
} else if (key === 'my-game') {
  drawMyGame(ctx);
}
```

Khoá lạ sẽ được vẽ nền mặc định; vì vậy phải thêm cả `COVER_KEYS` lẫn nhánh trong `drawCover`.

## 4. Quy tắc bắt buộc

- Game không import từ `src/` của hub (hub cũng không import từ `games/*/src/`); chỉ giao tiếp qua `ctx`.
- Không gọi mạng trong game (không `fetch`, WebSocket, telemetry/analytics hay server Live Overlay); kết nối TikTok chỉ đi qua `ctx.bridge`.
- Không dùng `innerHTML` cho chữ do người dùng/người xem nhập; luôn gán bằng `textContent`.
- Không tải asset/font ngoài; asset phải tự sinh bằng code (canvas 2D, hình học Three.js, WebAudio). Ngoại lệ duy nhất là biểu tượng app tại `assets/icon/app-icon.png`.
- Không dùng logo TikTok trong asset, ảnh bìa hay giao diện game.
- Không cấp phát đối tượng mới trong vòng lặp mỗi khung hình.
- Dùng JavaScript ES module thuần; đường dẫn import phải có đuôi `.js`; không thêm thư viện ngoài.
- Chữ hiển thị cho người dùng là tiếng Việt có dấu; comment tiếng Việt ngắn gọn, giải thích vì sao.

## 5. Dùng bộ dùng chung `games/_shared`

Game được import bộ dùng chung trong `games/_shared/` nhưng không được import game khác. Các module và tệp dùng chung gồm:

- `startMenu.js`: màn hình bắt đầu dùng chung.
- `simSource.js`: nguồn sự kiện mô phỏng và bảng nút thử.
- `ipcSource.js`: nguồn sự kiện TikTok LIVE qua `ctx.bridge`.
- `labels.js`: nhãn tên nổi trên màn hình.
- `sfx.js`: âm thanh tổng hợp bằng WebAudio.
- `rng.js`: sinh số ngẫu nhiên có seed.
- `events.js`: chuẩn hoá sự kiện TikTok và lệnh chat.
- `shared.css`: CSS dùng chung cho bảng mô phỏng, menu bắt đầu và nhãn nổi.

Hợp đồng chi tiết và chữ ký hàm của từng module nằm ở `docs/GAMES-CONTRACTS.md`.

## 6. Chạy test và thử trong app

Chạy toàn bộ test hub và test của mọi game:

```powershell
npm test
```

`npm test` (qua `scripts/run-tests.mjs`) chạy cả `tests/*.test.mjs` của hub và `games/*/tests/*.test.mjs` của tất cả game. Có thể chạy riêng test của game hoặc test tài liệu:

```powershell
node games/<id>/tests/<ten>.test.mjs
node tests/add-a-game-doc.test.mjs
```

Trước khi chạy test, kiểm tra cú pháp các file đã sửa bằng `node --check <file.js>`.

Thử game trong app:

```powershell
npm run dev
npm start
```

- `npm run dev`: chạy Vite trong trình duyệt dev; ngoài Electron, `ctx.bridge` là `null` và storage dùng `localStorage`.
- `npm start`: chạy app Electron để thử với `window.liveapp` và cầu TikTok.

Kiểm tra cả trường hợp có và không có `ctx.bridge`.

## 7. Danh sách kiểm trước khi phát hành

- [ ] Đã kiểm tra giấy phép của mọi asset và ghi đầy đủ vào `games/<id>/CREDITS.md` (hoặc ghi rõ asset tự sinh bằng code).
- [ ] Không có asset ngoài tải về; asset được sinh bằng code, trừ biểu tượng app.
- [ ] Không có logo TikTok trong asset, ảnh bìa hoặc giao diện.
- [ ] Game không import từ `src/` của hub; mọi giao tiếp đi qua `ctx` (`ctx.bridge`, `ctx.storage`, `ctx.settings`, `ctx.exit`).
- [ ] Không gọi mạng/telemetry/analytics/server Live Overlay ngoài kênh TikTok LIVE qua `ctx.bridge`.
- [ ] Mọi chữ do người dùng/người xem nhập dùng `textContent`, không dùng `innerHTML`.
- [ ] `destroy()` dọn sạch DOM, listener, RAF (`requestAnimationFrame`), WebGL và kết nối TikTok.
- [ ] `manifest.js` đúng các trường trong `docs/CONTRACTS.md` §1; `status` đã đổi từ `'soon'` sang `'ready'`.
- [ ] `src/registry.js` nạp động `styles.js` và `plugin.js`; game không import tĩnh plugin.
- [ ] `manifest.cover` khớp `COVER_KEYS`; đã thêm hàm vẽ và nhánh xử lý trong `drawCover` ở `src/ui/covers.js`.
- [ ] `npm test` (chạy cả `games/*/tests`) và test riêng của game đều qua; đã thử `npm run dev`/`npm start`.
