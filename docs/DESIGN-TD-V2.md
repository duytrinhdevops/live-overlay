# DESIGN-TD-V2 — nâng cấp giao diện, hiệu ứng, âm thanh game Thủ thành

Nguồn: ảnh chụp game hiện tại (sân cỏ phẳng, trụ là hình khối) + 3 ảnh concept ChatGPT (`.design-refs/td-concept-*.png`, không nằm trong git). Phong cách: **"tower defense hoạt hình dễ thương, khối tròn mập, màu rực, viền vàng"**.

## Bảng màu
- Trời xanh `#7fc8ff`→`#dff4ff`, mây trắng, núi xa xanh lam `#6aa7c8`.
- Cỏ `#6fd14a` (biến thể nhạt/đậm `#82e05a`, `#5cbf3e`), đá lát đường `#b9b3a2` (khe `#8c8672`), viền cỏ đường.
- Gỗ `#a8672b`, đá xám `#8c93a3`, vàng `#ffc83d`, đỏ `#e63b3b`, pha lê xanh `#4fd4ff`, quái xanh lá `#7bd34a`, orc xanh đậm `#5a9a3a`, boss tím `#7a3fc4` có áo choàng đỏ.
- UI: nền tối `rgba(20,24,40,0.88)` viền vàng `#ffc83d` 2px + bóng, tiêu đề vàng có cánh nhỏ, chữ trắng đậm.

## Mô hình (dựng bằng hình khối gộp + màu đỉnh, không file ngoài)
- **Trụ cung** (cung thủ mũ trùm đỏ trên bệ gỗ rào, cờ đỏ) → cấp cao thêm đinh sắt, rồi viền vàng + cánh vàng. **Trụ pháo** (nòng pháo đen trên bệ gỗ-đá) → nòng viền đỏ → nòng vàng + khiên. **Trụ băng** (cụm pha lê xanh trên bệ đá) → pha lê to hơn + khiên băng. 3 bậc hiển thị: cấp 1-2, 3-4, 5.
- **Quái**: Slime (giọt xanh lá mặt giận) = `grunt`; Goblin (băng đỏ trên đầu, dao) = `runner`; Orc (giáp sắt, rìu, sừng) = `tank`; **Boss** (quái tím râu trắng, vương miện vàng, giáp vai gai, búa lớn, áo choàng đỏ) = `boss`.
- **Lâu đài** (căn cứ): tường đá xám, 4 tháp mái nhọn xanh, pha lê xanh khổng lồ trên đỉnh phát sáng, cổng vàng; sáng yếu dần khi mất máu.
- **Môi trường**: cây tròn (3 biến thể), đá, bụi hoa, bụi cỏ; viền cây dày quanh sân; ô đặt trụ là vòng rune xanh lục phát sáng nhẹ.

## Hiệu ứng
Mũi tên (tia trắng + vệt), đạn pháo (nổ cam + khói xám + sóng xung kích), băng (mảnh băng + vòng xanh + bông tuyết rơi), nổ bom toàn bản đồ (loé trắng, cầu lửa, tàn lửa), đóng băng toàn bản đồ (vòng băng lan ra), lên cấp trụ (vòng vàng bay lên + lấp lánh), quái chết (đám khói màu + đồng xu), hạ boss (pháo giấy), căn cứ mất máu (loé đỏ + rung camera nhẹ), boss xuất hiện (banner cảnh báo).

## Giao diện (HUD) — giữ nguyên tên lớp `td__*`
Trên cùng: huy hiệu khiên đỏ-vàng "Đợt N" bên trái, thanh máu căn cứ dài gradient đỏ→vàng→xanh với số `20/20` ở giữa. Góc phải: thẻ "TOP XẠ THỦ" viền vàng có cánh, huy chương 1-2-3. Feed: viên thuốc nền tối viền màu theo loại, biểu tượng đầu dòng; dòng boss nền cam-đỏ có vương miện. Banner lớn giữa màn hình khi sắp có boss / bắt đầu đợt / thua.

## Âm thanh
Dùng `games/_shared/audio/*` (xem `docs/AUDIO-ENGINE.md`). Nhạc nền phiêu lưu ~110 BPM, 8 ô nhịp, căng hơn khi đợt đang đánh và khi có boss. Tiếng: cung (dây bật), pháo (bùm + khói), băng (kính vỡ lấp lánh), trúng đòn, quái chết, đặt trụ (búa + chuông), lên cấp, còi bắt đầu đợt, gầm boss, căn cứ trúng đòn, thắng/thua.

## Ràng buộc
Không shadow map, không post-processing, InstancedMesh + pool, không cấp phát trong vòng lặp khung, `dispose()` dọn sạch.
