# Ghi công & giấy phép

## Tài sản sinh bằng code

Phần lớn tài sản trong **Sân khấu hai phe 3D** — mô hình 3D, texture, biểu tượng, nhạc nền và hầu hết hiệu ứng âm thanh — được sinh bằng code trong chính repo này. Không sử dụng hình ảnh, mô hình hay font tải về từ bên thứ ba. Ngoại lệ duy nhất là tiếng đòn đánh (`hit`, 3 biến thể) và tiếng kiếm chạm nhau (`clash`, 1 biến thể) được chuyển thể từ hiệu ứng âm thanh của Pixabay theo Pixabay Content License (xem mục **Âm thanh từ Pixabay** bên dưới).

- **Hình 3D:** mô hình dựng từ hình học Three.js trong `src/assets/models.js` (lính, khổng lồ, tướng, căn cứ, cây, đá).
- **Texture:** sinh pixel RGBA bằng thuật toán trong `src/assets/textures.js` (mặt sân và hạt hiệu ứng).
- **Âm thanh:** nhạc nền và hầu hết hiệu ứng âm thanh được tổng hợp bằng toán học/WebAudio trong `src/assets/audio.js`; riêng `hit` (3 biến thể) và `clash` (1 biến thể) được chuyển thể từ Pixabay và nhúng trong `src/assets/sfx/samples.js`.
- **Biểu tượng:** vẽ pixel và tự mã hoá PNG/ICO thủ công trong `scripts/make-icon.mjs`.
- **Giao diện:** dựng bằng HTML/CSS/Canvas và dùng font hệ thống, không nhúng font bên ngoài.

## Âm thanh từ Pixabay

| Tên | Tác giả | Dùng cho | Trang gốc |
| --- | --- | --- | --- |
| Sword Slice 2 | DRAGON-STUDIO | hit (biến thể 1) | https://pixabay.com/vi/sound-effects/phim-hi%E1%BB%87u-%E1%BB%A9ng-%C4%91%E1%BA%B7c-bi%E1%BB%87t-sword-slice-2-393845/ |
| Sword Slice | DRAGON-STUDIO | hit (biến thể 2) | https://pixabay.com/vi/sound-effects/phim-hi%E1%BB%87u-%E1%BB%A9ng-%C4%91%E1%BA%B7c-bi%E1%BB%87t-sword-slice-393847/ |
| Violent Sword Slice | DRAGON-STUDIO | hit (biến thể 3) | https://pixabay.com/vi/sound-effects/phim-hi%E1%BB%87u-%E1%BB%A9ng-%C4%91%E1%BA%B7c-bi%E1%BB%87t-violent-sword-slice-393839/ |
| Sword Clash/Hit | DRAGON-STUDIO | clash | https://pixabay.com/vi/sound-effects/phim-hi%E1%BB%87u-%E1%BB%A9ng-%C4%91%E1%BA%B7c-bi%E1%BB%87t-sword-clashhit-393837/ |

Các hiệu ứng trên được chuyển thể theo **Pixabay Content License** (https://pixabay.com/service/license-summary/): dùng miễn phí, không bắt buộc ghi nguồn (vẫn ghi để cảm ơn tác giả), được chuyển thể. Các đoạn đã được CẮT, LÀM MỜ đầu/cuối, CHUẨN HOÁ âm lượng, chuyển về WAV mono 44.1kHz và nhúng dạng base64 trong `src/assets/sfx/samples.js`; file gốc không được phân phối riêng lẻ. Không dùng âm thanh này làm nhãn hiệu/tên thương hiệu.

## Thư viện bên thứ ba

| Thư viện | Giấy phép | Vai trò |
| --- | --- | --- |
| `three` | MIT | Dựng cảnh và mô hình 3D (runtime) |
| `electron` | MIT | Ứng dụng desktop (runtime) |
| `vite` | MIT | Công cụ phát triển và đóng gói giao diện |
| `electron-builder` | MIT | Đóng gói bộ cài Windows |
| `tiktok-live-connector` | AGPL-3.0-only kèm ngoại lệ (mục 18–20) | Kết nối TikTok LIVE (runtime); `package.json` ghi `AGPL-3.0-only`, tệp `LICENSE` có thêm ngoại lệ; phiên bản 2.6.0 |

Ghi chú về `tiktok-live-connector`: phần **Additional Permissions & Exceptions (Pursuant to Section 7)** ở cuối `node_modules/tiktok-live-connector/LICENSE` là AGPL-3.0 kèm ngoại lệ. Mục 18 (Library Integration Permissions) cho phép liên kết, nhập hoặc tích hợp thư viện (kể cả Protobuf bindings, schema và logic tuần tự hoá) vào ứng dụng/game TikTok LIVE mà không buộc dự án hạ nguồn phải dùng AGPL-3.0. Ngoại lệ này **không áp dụng** nếu thư viện được dùng để cung cấp dịch vụ mạng cho bên thứ ba (mục 19), như SaaS, relay WebSocket hoặc API. Game này chạy hoàn toàn trên máy người dùng và không cung cấp dịch vụ mạng cho ai, nên mã nguồn riêng của game giữ giấy phép MIT; nguyên văn giấy phép của thư viện được kèm trong THIRD_PARTY_LICENSES.txt.

Ghi chú: toàn văn ở THIRD_PARTY_LICENSES.txt (tệp do `node scripts/gen-licenses.mjs` sinh cho các thư viện runtime và phụ thuộc; với các công cụ build, xem thêm tệp giấy phép trong `node_modules`).

## Thương hiệu Live Overlay

Logo và tên Live Overlay ở menu (`src/assets/brand/app-icon.png`) là thương hiệu của chính tác giả game, nhúng cục bộ, không tải từ mạng.

## Không liên kết với TikTok

**Không liên kết với TikTok; TikTok là nhãn hiệu của chủ sở hữu.**

Sân khấu hai phe 3D là dự án độc lập, không được TikTok tài trợ, xác nhận hay liên kết.

## Giấy phép dự án

Mã nguồn của Sân khấu hai phe 3D được phát hành theo MIT License — Copyright (c) 2026 Live Overlay. Xem tệp `LICENSE`.
