# AGENTS.md — Quy tắc cho mọi agent (DeepSeek/Codex/Claude) làm việc trong repo này

**Live Overlay** là app PC (Electron + Vite + Three.js) gồm NHIỀU game tương tác TikTok LIVE, chạy **offline trên máy người dùng, miễn phí, không server Live Overlay, không thu thập dữ liệu**. Mỗi game là một plugin trong `games/<id>/`. Game đầu tiên: `games/team-battle` (Đại chiến phe 3D).
Đọc `docs/CONTRACTS.md` (hợp đồng của hub) TRƯỚC KHI viết code. Game có tài liệu riêng ở `games/<id>/docs/`. Không tự đổi hợp đồng.

## Quy tắc cứng
1. Chỉ sửa đúng các file trong danh sách "Edit ONLY" của task. Không động file khác, kể cả `package.json`, `docs/CONTRACTS.md`, `AGENTS.md`.
2. JavaScript thuần, ES module (`import`/`export`, đường dẫn import PHẢI có đuôi `.js`), trừ `electron/preload.cjs` (CommonJS). Không TypeScript, không thêm thư viện (chỉ có `three`, `tiktok-live-connector`, `electron`, `vite`, `electron-builder`).
3. KHÔNG dùng file ngoài tải về (ảnh/âm thanh/model/font). Asset tự sinh bằng code (canvas 2D, hình học Three.js, WebAudio). Ngoại lệ DUY NHẤT: biểu tượng app tại `assets/icon/app-icon.png`, ảnh bìa game ở `assets/covers/` (tạo bằng AI theo yêu cầu của tác giả), và ảnh/âm thanh/model đi kèm của các game tác giả đưa từ repo riêng (`spinning-top`, `dungeon`, `temple`, `bar`; nguồn ghi ở CREDITS của từng game). Trang web của game chạy trong iframe nằm ở `games/<id>/web/` hoặc `public/games/<id>/web/`.
4. Không gọi mạng ở runtime, trừ `electron/tiktok-bridge.js` (kết nối TikTok LIVE). Không telemetry, không analytics, không gọi server Live Overlay.
5. Không `git add/commit/push/merge/reset/checkout/clean/stash`. Người điều phối sẽ commit.
6. Chữ hiển thị cho người dùng: tiếng Việt có dấu. Comment: tiếng Việt ngắn gọn, giải thích "vì sao".
7. Mọi chữ do người dùng/người xem nhập gán bằng `textContent`, KHÔNG `innerHTML`.
8. Sau khi sửa: `node --check <file>` cho mọi file .js/.mjs/.cjs bạn đụng, rồi chạy test của task (`node tests/<tên>.test.mjs`).
9. Test: `tests/<tên>.test.mjs` (hub) hoặc `games/<id>/tests/<tên>.test.mjs` (game), dùng `node:assert/strict`, chạy bằng `node` thuần (không trình duyệt, không GPU, không mạng), `process.exit(1)` khi lỗi. Với DOM, dùng đối tượng giả tối thiểu tự viết trong test.
10. Không bịa API: chỉ dùng đúng chữ ký trong `docs/CONTRACTS.md`. Nếu module kia chưa có trong worktree thì KHÔNG tự viết thay.
11. Game KHÔNG import từ `src/` của hub và `src/` của hub KHÔNG import từ `games/*/src/` (chỉ `src/registry.js` được trỏ tới `games/<id>/manifest.js` và nạp động `games/<id>/plugin.js`). Game ĐƯỢC import bộ dùng chung `games/_shared/*` (không phải game; xem `docs/GAMES-CONTRACTS.md`) nhưng KHÔNG import game khác. Giao tiếp với hub chỉ qua `ctx` (CONTRACTS §3).
12. Báo cáo cuối: tối đa 12 dòng — file đã sửa, việc chưa làm được, rủi ro còn lại.
