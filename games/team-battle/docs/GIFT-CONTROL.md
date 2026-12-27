# GIFT-CONTROL — Cài đặt quà tặng điều khiển trận (kịch bản & quyết định thiết kế)

Streamer chọn **món quà TikTok nào** sẽ kích hoạt **hành động nào** lên **phe nào**. Người xem tặng đúng món quà đó thì tác động ngay vào trận, không cần chọn phe.

## 1. Sáu hành động (mỗi hành động nhắm vào MỘT phe cụ thể)
| Mã | Tên hiển thị | Tác dụng lên phe được nêu tên |
|---|---|---|
| `monster_red` / `monster_blue` | Thả quái phe Đỏ / Xanh | Sinh ra 1 **Khổng lồ** cho phe đó (tối đa 3 mỗi sự kiện khi tặng combo). Chủ sở hữu = người tặng (tên hiện trên đầu). |
| `heal_red` / `heal_blue` | Hồi máu phe Đỏ / Xanh | Căn cứ +20% máu tối đa, mọi quân của phe +50% máu tối đa (luật `heal` sẵn có). Hồi chiêu 4 giây mỗi phe để không bất tử vĩnh viễn. |
| `slow_red` / `slow_blue` | Làm chậm phe Đỏ / Xanh | **Debuff** lên phe đó trong 8 giây: tốc độ di chuyển ×0.5, tốc độ đánh ×0.6 (hồi chiêu chạy chậm). Tặng lại khi đang chậm thì **làm mới** thời gian, không cộng dồn. |

**Quy ước:** hành động nhắm vào phe được NÊU TÊN, không phụ thuộc phe của người tặng. "Thả quái phe Xanh" = quái chiến đấu CHO Xanh; "Làm chậm phe Xanh" = Xanh bị chậm. Nhờ vậy người xem phe nào cũng có thể giúp phe mình hoặc phá phe kia.

## 2. Quy tắc ghép quà
- Một **quy tắc** = `{ giftId, action }`. Khớp theo **giftId** (không theo tên: có 11 tên bị trùng nhưng khác ID). Một quà chỉ gắn một hành động; một hành động có thể có nhiều quà.
- Quà **đã cài**: chạy hành động điều khiển (thay cho luật bậc xu cũ), vẫn cộng điểm, vẫn cộng xu cho bảng đại gia và thẻ cảm ơn.
- Quà **chưa cài**: nếu bật "Quà chưa cài dùng bậc xu mặc định" (mặc định BẬT) thì chạy luật bậc xu cũ (`GIFT_TIERS`); nếu tắt thì chỉ cộng điểm/xu (không sinh quân).
- Combo (quà dạng chuỗi): số lần = `round(coins / xu của quà trong danh mục)`, giới hạn: quái ≤ 3, hồi máu ≤ 3 (vẫn tuân thủ hồi chiêu), làm chậm = một lần làm mới.
- Người tặng chưa có phe: được xếp vào phe MÀ HỌ ĐANG GIÚP (quái/hồi máu phe X -> phe X; làm chậm phe X -> phe đối diện).

## 3. Mặc định gợi ý (chọn theo quà phổ biến thật, mã đã kiểm với danh mục)
| Quà (ID, xu) | Hành động |
|---|---|
| Rose (5655, 1) | Hồi máu phe Đỏ |
| TikTok (5269, 1) | Hồi máu phe Xanh |
| Finger Heart (5487, 5) | Làm chậm phe Đỏ |
| Okay (8635, 5) | Làm chậm phe Xanh |
| Hand Heart (5660, 100) | Thả quái phe Đỏ |
| Bouquet (6766, 100) | Thả quái phe Xanh |
Cặp đối xứng cùng giá giữa hai phe cho công bằng. Streamer đổi tuỳ ý.

## 4. Danh sách quà
566 quà, bản chụp từ API công khai `/api/gift-catalog` (2026-12-24): `[giftId, giftName, diamondCount]` trong `src/data/gift-catalog.js`, kèm `POPULAR_GIFT_IDS`. **Không nhúng ảnh quà** (tài sản của TikTok) và **không gọi server lúc chạy** (game offline). Cập nhật bằng `node scripts/update-gift-catalog.mjs`.

## 5. Giao diện cài đặt
Nút "⚙ Cài đặt quà tặng" ở menu và phím **F8** (bật/tắt) trong trận. Bảng: danh sách quy tắc (ô chọn quà có tìm kiếm theo tên/ID/xu, hiển thị `Tên — N xu #ID`; ô chọn hành động; nút xoá), "+ Thêm quy tắc", cảnh báo quà bị gán hai lần, công tắc "Quà chưa cài dùng bậc xu mặc định", nút Khôi phục mặc định, Lưu. Lưu cục bộ cùng dữ liệu trận (`giftSettings`). Áp dụng ngay, không cần khởi động lại.

## 6. Hiệu ứng, âm thanh, hiển thị
Làm chậm: vòng băng + lính phe bị chậm ngả màu xanh lạnh + biểu tượng "CHẬM n giây" trên thanh phe + tiếng `slow`. Quái: popup "QUÁI PHE XANH!" + tiếng dậm; hồi máu: hiệu ứng `heal` sẵn có đặt tại căn cứ phe được hồi; mỗi hành động có dòng nhật ký riêng ("X thả quái cho phe Xanh", "X hồi máu phe Đỏ", "X làm chậm phe Xanh").
