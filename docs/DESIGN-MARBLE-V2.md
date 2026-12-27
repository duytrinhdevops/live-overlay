# DESIGN-MARBLE-V2 — nâng cấp giao diện, hiệu ứng, âm thanh game Đua bi

Nguồn: ảnh chụp game hiện tại + 3 ảnh concept do ChatGPT vẽ (`.design-refs/marble-concept-*.png`, không nằm trong git; DeepSeek không đọc được ảnh nên mô tả bằng chữ dưới đây). Phong cách: **"arcade đua bi kẹo ngọt, sáng, vui, bóng bẩy"** — thay nền tối xanh hiện tại bằng bầu trời xanh sáng có thành phố xa, đường đua có đèn neon hai bên, bi bóng loáng nhiều hoa văn.

## Bảng màu
- Trời: đỉnh `#3aa0ff` → chân trời `#bfe6ff`, vầng sáng mặt trời `#fff3c4`. Sương (fog) `#a9d4ff`, near 120, far 520.
- Mặt đường: tím-xanh đậm `#2a2f55`, vạch làn nhạt `#46508a`. Thành đường `#3b4372`.
- Neon hai bên: cyan `#25f4ee` và hồng `#ff4fd8`, chạy màu dọc đường (dịch pha theo thời gian).
- Vàng thưởng `#ffc83d`, đỏ cờ `#ff3b4f`, trắng `#ffffff`.
- UI: nền kính xanh navy `rgba(12,20,50,0.78)`, viền `rgba(120,200,255,0.65)` 1.5px + glow nhẹ, chữ trắng đậm có viền tối, nhấn vàng `#ffc83d` và cyan `#25f4ee`, bo góc 14–18px.

## 8 mẫu bi (skin) — `colorIndex % 8`
0 Kẹo sọc đỏ-trắng · 1 Sao trắng trên nền xanh dương · 2 Xoáy tím-trắng · 3 Thiên hà (tím đậm, sao, tinh vân) · 4 Vàng ròng (xoáy vàng) · 5 Pha lê băng (xanh nhạt, bông tuyết) · 6 Dung nham (đá đen, vết nứt cam) · 7 Cầu vồng (dải 6 màu xiên). Bi bóng (Phong shininess ~80, specular trắng), có bóng giả tròn mờ dưới chân. Bi dẫn đầu có vương miện vàng nhỏ nhấp nhô phía trên.

## Hiệu ứng
- Vệt tia lửa/sao đuôi bi (10 bi đầu), nhiều hơn khi đang tăng tốc.
- Mỗi hành động quà có hiệu ứng riêng: Tên lửa (lửa phụt + sóng xung kích), Bẫy dầu (vũng dầu ánh cầu vồng xoay chậm rồi mờ), Lốc xoáy (phễu xoắn quay, 2 giây), Siêu bi (vòng vàng nở + sao), Bão (chớp sáng/tia sét dọc).
- Vòng đích có cổng ca-rô, biểu ngữ đỏ "ĐÍCH", cúp vàng; cờ phấp phới hai bên; biển/cột đèn rải dọc đường.
- Pháo giấy khi có người thắng (đã có, giữ).

## Giao diện (HUD) — giữ nguyên tên lớp `mr__*`
Thanh trên dạng kính bo tròn: bên trái pill trạng thái, giữa huy hiệu đồng hồ tròn có vòng viền chạy (conic), bên phải số người chơi; dưới là thanh tiến độ mảnh có cờ ca-rô ở cuối. Bảng xếp hạng: huy chương tròn 1 vàng / 2 bạc / 3 đồng, hàng 1 có vương miện nhỏ; hàng viền kính. Feed: viên thuốc nền gradient, biểu tượng đầu dòng (🎁 quà, ❤ tim, ➕ vào đua). Đếm ngược lớn giữa màn hình 3-2-1 rồi "XUẤT PHÁT!". Banner thông báo lớn ("VÒNG N", "BÃO TỐ!"). Bảng kết quả có bục 1-2-3 màu vàng/bạc/đồng, tên nhà vô địch to.

## Âm thanh
Tất cả dùng `games/_shared/audio/*` (xem `docs/AUDIO-ENGINE.md`). Nhạc nền vui nhộn ~128 BPM, 8 ô nhịp, cường độ tăng khi đua và khi gần đích. Có tiếng đếm ngược 3-2-1 và "go" cao hơn, còi xuất phát, whoosh khi tăng tốc, "splat" bẫy dầu, gió xoáy, sấm bão, chuông về đích, kèn thắng, tiếng reo đám đông.

## Ràng buộc
Không shadow map, không post-processing, vật liệu rẻ (MeshBasic/Lambert/Phong), InstancedMesh + pool, không cấp phát trong vòng lặp khung. Mọi thứ phải tự dọn trong `dispose()`.
