# DESIGN-TD-V3 — nhân vật chunky + chuyển động thật cho game Thủ thành

Nguồn: ảnh chụp game V2 (nhân vật nhỏ, nhìn thô, quái chỉ trượt trên đường) + 3 ảnh ChatGPT vẽ lại (`.design-refs/td-v3-closeup-game.png`, `td-v3-enemy-walk-sheet.png`, `td-v3-tower-action-sheet.png`, không nằm trong git). DeepSeek không đọc được ảnh nên mô tả bằng chữ.

## Vấn đề cần sửa
1. Nhân vật và trụ **quá nhỏ** trên màn hình dọc 9:16 (mỗi quái chỉ ~40px). Concept: lớn gấp ~2-3 lần, viền tối dày, màu rực, bóng đổ nhẹ, dễ đọc hình bóng.
2. Quái **không có chân tay cử động**, chỉ nhún; trụ không có hoạt hoạ bắn.
3. Thiếu phản hồi khi trúng đòn / xuất hiện / chết.

## Phong cách nhân vật (theo ảnh chuỗi đi bộ)
Đầu **to** (≈40–45% chiều cao), thân ngắn mập, chân tay ngắn dày; nét viền tối dày; màu phẳng rực có một mảng sáng.
- **Slime**: giọt xanh lá bóng, mắt giận, nhảy: lúc chạm đất dẹt rộng, lúc lên cao thon cao (squash & stretch), bắn vài giọt nhỏ.
- **Goblin**: da xanh lá, băng đỏ, tai nhọn, dao nhỏ; **chạy nhanh**, tay vung mạnh, thân nghiêng về phía trước, bụi dưới chân.
- **Orc**: giáp sắt xám, mũ sừng, rìu lớn; **bước nặng nề**, thân lắc hai bên mỗi bước, mỗi bước dậm.
- **Boss**: tím, râu trắng, vương miện vàng, vai gai, áo choàng đỏ, búa lớn; **bước chậm rất nặng**, búa vung lên xuống, mỗi bước rung nhẹ.
Mỗi chu kỳ bước có 4 tư thế: chạm đất (contact) → hạ thấp (down) → qua giữa (passing) → nhấc lên (up): thân nhún xuống ở "down", nâng lên ở "up".

## Trụ (theo ảnh hoạt hoạ bắn)
- **Cung**: bệ gỗ rào chắc, cờ đỏ; cung thủ mũ trùm đỏ: chờ → kéo cung (ngắm) → thả (bắn) → giật nhẹ. Cấp cao: đai sắt rồi viền vàng + cánh vàng.
- **Pháo**: nòng đen trên giá gỗ-đá, khiên đỏ; khi bắn nòng **giật lùi** rồi trở về, loé lửa + khói ở miệng nòng (đã có ở fx). Cấp cao: đai đỏ rồi nòng vàng.
- **Băng**: cụm pha lê xanh trên bệ đá có khiên băng; **nhịp sáng/phập phồng**, khi bắn pha lê giãn nở và xoay nhẹ. Cấp cao: pha lê to + vòng pha lê quanh + viền vàng.

## Khung hình
Camera **gần hơn**: đường đi + toàn bộ ô đặt trụ vẫn nằm trọn màn hình nhưng lề cây bên ngoài bị cắt bớt; lâu đài ở đáy phải thấy rõ hơn.
Chiều cao hiển thị mục tiêu (đơn vị thế giới, 1 ô = 2): slime 1.1, goblin 1.25, orc 1.7, boss 3.0; trụ cao ≈ 3.0; lâu đài cao ≈ 5.5.

## Phản hồi
- Trúng đòn: quái loé trắng ~0.12s.
- Xuất hiện: phình ra từ 0.3 → 1 trong 0.25s (nảy nhẹ).
- Chết: bóng ma co nhỏ + xoay + bay lên 0.35s (cùng đám khói đã có ở fx).
- Bị đóng băng: dừng hẳn chân tay (tư thế đứng), nhuộm xanh băng.
- Thanh máu to hơn, có nền tối.

## Ràng buộc
Không shadow map, không post-processing; InstancedMesh + pool; hoạt hoạ chân tay bằng vertex shader (thuộc tính aPart theo đỉnh + aAnim theo instance), KHÔNG cấp phát trong vòng lặp khung; dispose sạch.
