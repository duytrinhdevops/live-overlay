# CONTRACTS — hợp đồng của Live Overlay (nguồn sự thật duy nhất)

## 0. Chung
- ES module, JS thuần. `electron/preload.cjs` là CommonJS. Mọi chữ hiển thị tiếng Việt có dấu.
- Palette Live Overlay: nền tối `#0b0b10`/`#11131c`, chữ `#f2f5fa`, chữ phụ `#9fb0c8`, nhấn chính cyan `#25f4ee`, nhấn phụ đỏ `#fe2c55`, viền vàng game `#f2b630`. Font hệ thống (`system-ui`), không tải font ngoài.
- Logo: `assets/icon/app-icon.png` (512x512). Trong code renderer lấy URL bằng `new URL('../../assets/icon/app-icon.png', import.meta.url).href` (đường dẫn tính từ file gọi; Vite tự bó khi build).

## 1. Manifest game (`games/<id>/manifest.js`, `export default`)
```js
{
  id: 'team-battle',            // /^[a-z0-9-]{1,32}$/, trùng tên thư mục
  name: 'Đại chiến phe 3D',
  tagline: 'Hai phe đối đầu, người xem tặng quà để đổi cục diện',
  description: 'văn bản 1-3 câu',
  tags: ['2 phe', 'Quà tặng', 'Live dọc 9:16'],   // 1..4 nhãn ngắn
  version: '0.1.0',
  status: 'ready',              // 'ready' | 'soon'
  view: { width: 540, height: 960 },   // kích thước cửa sổ khi chơi (tỉ lệ khoá theo width/height)
  cover: 'team-battle',         // khoá ảnh bìa vẽ bằng code (src/ui/covers.js)
}
```
Game `status:'soon'` chỉ có manifest (không có plugin), hiện thẻ "Sắp ra mắt" không bấm được.

## 2. Registry (`src/registry.js`)
```js
export const GAMES: Array<{ manifest, load: null | (() => Promise<{ mount }>) }>  // thứ tự hiển thị
export function getGame(id) -> entry | null
export function listManifests() -> manifest[]
export function validateManifest(m) -> { ok: boolean, errors: string[] }
```
- `load()` của game `ready` = nạp `games/<id>/styles.js` (nếu có) rồi `import('../games/<id>/plugin.js')`.
- Hiện có 3 mục: `team-battle` (ready), `marble-race` "Đua bi" (soon), `tower-defense` "Thủ thành" (soon).

## 3. Plugin game (`games/<id>/plugin.js`)
```js
export async function mount(host, ctx) -> { destroy(): void }
```
- `host`: phần tử DOM trống do hub cấp (full cửa sổ, `position:relative`). Game tự tạo mọi DOM con TRONG `host`, và `destroy()` phải gỡ sạch (DOM, listener `window`/`document`, vòng `requestAnimationFrame`, renderer WebGL, kết nối TikTok).
- `ctx` (do `src/hub/context.js` tạo):
```js
{
  gameId: 'team-battle',
  bridge: null | {                     // null khi không chạy trong Electron
    connectTikTok(username) -> Promise<{ ok: boolean, error?: string }>,
    disconnectTikTok() -> Promise<void>,
    onTikTokEvent(cb) -> unsubscribe,  // cb(event) — event chuẩn hoá theo src/core/events.js
    onTikTokStatus(cb) -> unsubscribe, // cb(status)
  },
  storage: { loadData() -> Promise<object|null>, saveData(obj) -> Promise<void> },  // riêng từng game
  settings: { getUsername() -> string, setUsername(name) -> void },                  // tên TikTok dùng chung
  brand: { name: 'Live Overlay', logoUrl: string },
  exit(): void,                        // quay về launcher (hub sẽ gọi destroy)
}
```

## 4. `window.liveapp` (preload `electron/preload.cjs`, qua contextBridge)
```js
{
  version: string,
  tiktok: { connect(username), disconnect(), onEvent(cb)->unsub, onStatus(cb)->unsub },
  storage: { load(gameId) -> Promise<object|null>, save(gameId, obj) -> Promise<void> },
  settings: { load() -> Promise<object>, save(obj) -> Promise<void> },
  window: { launcher() -> Promise<void>, game({width,height}) -> Promise<void> },
}
```
Kênh IPC (thêm `app:version` đồng bộ qua `sendSync`, trả chuỗi phiên bản): `tiktok:connect`, `tiktok:disconnect`, `tiktok:event`, `tiktok:status`, `game-data:load`, `game-data:save`, `hub-settings:load`, `hub-settings:save`, `window:launcher`, `window:game`.
- `gameId` hợp lệ khi khớp `/^[a-z0-9-]{1,32}$/`; dữ liệu game lưu ở `<userData>/games/<gameId>.json` (tối đa 1MB, tái dùng `electron/storage.js`).
- Cài đặt hub lưu `<userData>/hub-settings.json`: `{ tiktokUsername: string, lastGameId: string }` (làm sạch khi nạp: tên TikTok khớp `/^[A-Za-z0-9._]{2,24}$/` hoặc `''`; `lastGameId` khớp mẫu gameId hoặc `''`).
- Cửa sổ chế độ launcher: nội dung 1100x720, tối thiểu 900x600, KHÔNG khoá tỉ lệ. Chế độ game: nội dung `view.width x view.height` (kẹp 270..1920 / 480..1920), khoá tỉ lệ `width/height`, tối thiểu 270x480.

## 5. Luồng app (`src/main.js`)
1. Nạp `settings`, hiện launcher (`window.liveapp.window.launcher()`).
2. Bấm "Chơi" ở thẻ game `ready`: gọi `window.game(manifest.view)`, ẩn launcher, tạo `host`, `const mod = await entry.load()`, `handle = await mod.mount(host, ctx)`. Lỗi nạp/mount → hiện thông báo lỗi 1 dòng và quay về launcher.
3. `ctx.exit()` hoặc plugin gọi → `handle.destroy()` (bọc try/catch), gỡ `host`, `window.launcher()`, hiện lại launcher, lưu `lastGameId`.
4. Chạy ngoài Electron (trình duyệt dev): `window.liveapp` không có → `ctx.bridge = null`, storage dùng `localStorage` khoá `dt.<gameId>.data`, settings khoá `dt.settings`.

## 6. Launcher UI (`src/ui/launcher.js`)
```js
export function createLauncher(root, { games, brand, version, onPlay(gameId), onOpenSettings(), username }) -> { destroy(), setUsername(name) }
```
- Lớp CSS có tiền tố `lc__`. Cấu trúc: `.lc` > `.lc__header` (logo `.lc__logo`, tên `.lc__brand` = Live Overlay, phụ đề, nút `.lc__settings` "⚙ Cài đặt chung"), `.lc__hero`, lưới `.lc__grid` gồm các thẻ `.lc__card` (`.lc__cover` canvas, `.lc__name`, `.lc__tagline`, `.lc__tags`, nút `.lc__play`; thẻ soon có class `lc__card--soon` và nút `disabled` ghi "Sắp ra mắt"), chân trang `.lc__footer` (ghi chú pháp lý + phiên bản).

## 7. Cài đặt chung (`src/ui/hubSettings.js`)
```js
export function createHubSettings(root, { getSettings(): {tiktokUsername,lastGameId}, onSave(settings): void|Promise, document? }) -> { open(), close(), toggle(), isOpen(), destroy() }
```
Lớp CSS `hs__`. Một ô nhập tên TikTok (kiểm tra `/^[A-Za-z0-9._]{2,24}$/` sau khi bỏ `@`, rỗng cũng được), nút Lưu/Đóng, Esc đóng.

## 8. Ảnh bìa vẽ bằng code (`src/ui/covers.js`)
```js
export const COVER_KEYS: string[]   // ['team-battle','marble-race','tower-defense']
export function drawCover(canvas, key) -> void   // vẽ canvas 2D (đặt canvas.width=480, canvas.height=270 nếu chưa đặt), khoá lạ → vẽ nền mặc định
```
