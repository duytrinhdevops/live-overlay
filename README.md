# Live Overlay

Live Overlay là công cụ hiệu ứng & widget overlay hỗ trợ livestream. Ứng dụng máy tính chạy offline, miễn phí, không có server Live Overlay và không thu thập dữ liệu.

## Danh sách overlay

- **Sân khấu hai phe 3D** — sẵn sàng.
- **Bi lăn** — sẵn sàng. Mỗi người xem một viên bi: bình luận "vào đua", thả tim để tăng tốc, quà để tạo hiệu ứng.
- **Phố thành 3D** — sẵn sàng. Bình luận cung/pháo/băng để đặt trụ, thả tim để trụ bắn nhanh, quà nâng cấp, đóng băng hoặc gọi nhân vật lớn.
- **Sân khấu con quay** — sẵn sàng. Bình luận "join" để thả con quay, quà và tim kích hoạt hiệu ứng.
- **Hầm cổ 3D** — sẵn sàng, khung ngang 16:9. Quà và tim thả nhân vật, thiên thạch hoặc hiệu ứng trong hầm cổ 3D. Lần mở đầu có thể mất gần 1 phút.
- **Đi chùa online** — sẵn sàng. Thắp hương, gieo quẻ, dâng lễ trước Chánh Điện.
- **Đi bar** — sàn nhảy 3D chạy ở cửa sổ riêng (cần cổng 3000 trống); kết nối TikTok trong bảng điều khiển của overlay.

## Cách sử dụng

1. Mở ứng dụng Live Overlay.
2. Bấm **Mở** ở overlay bạn muốn dùng.
3. Trong overlay, chọn **Chạy thử bằng bàn phím** hoặc nhập tên TikTok rồi bấm **Kết nối LIVE**.
4. Tên TikTok đã lưu trong **Cài đặt chung** được dùng chung cho mọi overlay.
5. Bấm **Esc** hoặc nút **← Live Overlay** để quay về danh sách overlay.

## Cài đặt

Tải bản cài `Live-Overlay-Setup-x.y.z.exe` và chạy để cài đặt. Windows SmartScreen có thể cảnh báo vì bản cài chưa được ký số: bấm **Thông tin thêm** rồi chọn **Vẫn chạy**.

## Cập nhật

Khi mở ứng dụng, Live Overlay tự kiểm tra xem có bản mới. Người dùng bấm **Cập nhật** thì ứng dụng mới tải; quá trình kiểm tra và tải cần mạng. Ứng dụng không gửi dữ liệu cá nhân.

Hướng dẫn phát hành bản mới cho người quản lý ứng dụng: [docs/RELEASE.md](docs/RELEASE.md).

## Phát triển

Cài phụ thuộc và chạy các lệnh sau:

```powershell
npm install
npm run dev
npm start
npm test
npm run check
npm run dist
```

Cấu trúc thư mục chính:

- `electron/` — tiến trình Electron và cầu nối TikTok LIVE.
- `src/` — mã nguồn hub.
- `games/<id>/` — các plugin overlay.
- `docs/` — tài liệu, gồm cả hướng dẫn thêm overlay tại [docs/ADD-A-GAME.md](docs/ADD-A-GAME.md).

## Lưu ý kết nối TikTok

Kết nối TikTok LIVE cần mạng và sử dụng thư viện `tiktok-live-connector` cùng dịch vụ ký của bên thứ ba; kết nối có thể hỏng khi TikTok thay đổi API. Live Overlay không liên kết với TikTok.

## Giấy phép và ghi công

Xem `CREDITS.md` và `LICENSE`.

## Chạy trên Windows

Tải thư mục về, rồi bấm lần lượt:

| File | Việc |
|---|---|
| `cai-dat.bat` | Cài mọi thứ, chạy một lần. Máy chưa có Node.js thì tự cài. Cần mạng. |
| `chay.bat` | Dựng và mở app, đủ mọi mục |
| `dong-goi.bat` | (Không bắt buộc) tạo file cài `.exe` trong `release/` |

Mục Đi bar là chương trình của bên thứ ba (MIT), xem `external/bar/LICENSE`.
