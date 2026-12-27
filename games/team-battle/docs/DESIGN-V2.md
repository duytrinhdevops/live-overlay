# DESIGN-V2 — Nâng cấp giao diện & nhân vật (mô tả bằng chữ, nguồn sự kiện: bản concept)

Mục tiêu: chuyển phong cách từ "khối vuông thô" sang **đồ chơi chibi low-poly, sáng, nhiều chi tiết vàng**, đọc rõ khi nhìn từ trên cao ở màn hình dọc 9:16, kể cả khi mỗi phe chỉ có 20-40 quân.
Mọi thứ vẫn **sinh bằng code** (hình học Three.js, CSS, SVG dựng bằng `createElementNS`), KHÔNG file ảnh/model ngoài. Không logo TikTok.

## 1. Bảng màu
- Đỏ phe 0: chính 0xfe2c55, tối 0x9b1233, sáng 0xff7a93. Xanh phe 1: chính 0x25f4ee, tối 0x0f8fa0, sáng 0x9ffcf8.
- Vàng huy hiệu 0xf2b630 (sáng 0xffd966, tối 0xb8820f). Thép 0xb9c2cc, thép tối 0x6c7783. Da 0xf0b98a. Gỗ 0x7a4e2c. Đá 0x8b9199 / đá tối 0x676e76 / đá sáng 0xa7aeb6. Cỏ 0x6dbd4b (nền sân). Tóc/mắt 0x2a1d17.
- Mọi hình dùng vertex color (thuộc tính `color`), MeshLambertMaterial, KHÔNG shadow.

## 2. Quy ước hình học (áp dụng cho mọi mô hình)
- Gốc toạ độ ở chân, cao theo +y, mặt trước hướng -z. Thân thể **chibi**: đầu to (chiếm ~35-40% chiều cao), tay chân ngắn.
- Dùng bộ dựng chung `src/assets/parts.js` (`createPartBuilder`, `box`, `cylinder`, `cone`, `sphere`, `octa`, bảng màu `PAL`). Mỗi mô hình là các khối gộp bằng `mergeGeometries`, thuộc tính position/normal/color, không uv, chân minY = 0.
- Số tam giác tối đa: lính 900, tướng 1700, khổng lồ 2200, lâu đài 4500, đuốc 250, cờ 300, thùng 150, đoạn tường 400, núi 300.

## 3. Nhân vật (chiều cao thân ~1.0-1.1 trước khi nhân scale ngoài)
**Lính (Soldier)**: ủng thép tối + quần; áo giáp thân màu PHE (hộp) có đai da + khoá vàng + huy hiệu thoi vàng trước ngực; tay áo màu phe, tay da; ĐẦU TO cầu da với mắt đen to, chân mày chéo (vẻ hầm hố), miệng nhỏ; MŨ thép nửa cầu + vành + gờ mũi, trên đỉnh có CHÓP thép và LÔNG CẮM (plume) màu PHE dựng cao ra phía sau; KHIÊN TRÒN bên trái (viền thép tối, mặt màu phe, núm vàng, thoi vàng); KIẾM bên phải (lưỡi thép dài, chắn vàng, cán da).
**Tướng (Hero)**: dáng như lính nhưng cao hơn một chút: ÁO CHOÀNG màu phe dài tới gối phía sau (2 tấm hộp hơi lệch), vai giáp vàng, MŨ VƯƠNG MIỆN vàng 5 mũi nhọn (cone) + viên ngọc màu phe ở giữa, tóc dài hai bên, THANH KIẾM LỚN phát sáng (lưỡi màu sáng của phe, chắn vàng to) cầm bên phải, giáp ngực màu phe có thoi vàng, thắt lưng vàng.
**Khổng lồ (Giant)**: thân rất rộng, hai VAI GIÁP lớn (thép + màu phe) có đinh vàng, đầu nhỏ có MẶT NẠ/mũ sắt viền vàng và hai mắt sáng (màu sáng của phe), ngực giáp màu phe với thoi vàng, thắt lưng da + khoá vàng, tay/nắm đấm to màu da/đá, chân to ngắn, tay phải cầm BÚA CHIẾN lớn (cán gỗ, đầu búa hộp thép có hai dải vàng). Gù lưng nhẹ, tạo silhouette to bè.
**Lâu đài (Base)**: tháp trung tâm hộp đá có lỗ châu mai (merlon) ở đỉnh, 4 THÁP GÓC hình trụ nhỏ có mái nón MÀU PHE, cổng vòm tối + cánh cổng gỗ, 2 CỜ màu phe hai bên cổng, 2 ĐUỐC hai bên cổng, trên đỉnh một TINH THỂ bát diện lớn màu sáng của phe (to, dễ nhìn từ xa). Rộng ~3.4, cao ~3.2.

## 4. Đạo cụ & sân
- Đuốc: cột gỗ + chén thép + ngọn lửa (cone màu cam sáng, vertex color sáng). Cờ: cột gỗ + vải màu phe có thoi vàng + đầu cột vàng. Thùng gỗ có đai thép. Đoạn tường đá: dãy khối đá + lỗ châu mai. Núi: cụm 3 nón thấp xám xanh có chóp trắng.
- Sân: nền cỏ sáng (caro nhạt), một **đường đá lát** ở giữa sân (dải rộng ~5, chạy dọc theo trục z, gạch đá xám nhạt viền tối mờ dần ở mép), TƯỜNG ĐÁ có lỗ châu mai quanh sân, ĐUỐC ở 4 góc và 2 giữa mỗi bên (ngọn lửa nhấp nháy bằng scale theo thời gian), CỜ màu phe dựng dọc tường (nửa sân đỏ cờ đỏ, nửa xanh cờ xanh), thùng gỗ + cây + đá trang trí NGOÀI tường, NÚI xa ở phía sau căn cứ phe 1 và hai bên. Trời xanh nhạt, sương mù nhẹ.

## 5. HUD (khung 540x960, đơn vị theo vh/vw, KHÔNG che căn cứ ở giữa)
- Thanh trên cùng: hai tấm kính màu phe (viền sáng, góc bo) với HUY HIỆU KHIÊN (SVG: khiên + hai kiếm bắt chéo) ở mép ngoài; tên phe đậm, "N lính" bên phải; thanh máu dày có vệt bóng (gloss) và chữ "1500 / 1500" nhỏ. Giữa: bảng tròn vàng viền với VƯƠNG MIỆN trên đầu (SVG), chữ "Vòng N", tỉ số lớn "0 : 0" màu phe.
- Bảng top 10: bên TRÁI, rộng ≤ 31% khung, cao tối đa 28%; tiêu đề có vương miện nhỏ; 3 hạng đầu có HUY CHƯƠNG tròn vàng/bạc/đồng, còn lại số thường; mỗi dòng: chấm/viền màu phe, tên (cắt), icon trái tim + điểm.
- Nhật ký sự kiện: góc dưới TRÁI, rộng ≤ 44% khung, tối đa 5 dòng, mỗi dòng mỏng (~3% chiều cao), viền trái màu phe, icon theo loại: tim hồng (like), hộp quà (gift), cờ (vào phe), tia sét (kỹ năng), sao (follow/share).
- Gợi ý ở đáy: một viên thuốc (pill) viền vàng nhỏ, ở giữa đáy: "Gợi ý: Comment 1 = Đỏ · 2 = Xanh · Thả tim = lính · Quà = quái & kỹ năng".
- Banner thắng vòng: bảng lớn ở giữa với vương miện vàng, chữ phe thắng cỡ lớn, đếm ngược.
- Phong cách: kính tối trong (rgba(10,14,28,.62)) + viền vàng hoặc màu phe + bóng đổ mềm, chữ trắng có viền tối nhẹ.

## 6. Menu
Nền là CẢNH 3D THẬT (canvas riêng) hiển thị hai đội quân đối mặt (mỗi phe: 1 khổng lồ, 1 tướng, 3 lính) trước hai lâu đài, bầu trời hoàng hôn chia đôi đỏ-xanh; lên trên là tiêu đề cách điệu (vương miện vàng, "ĐẠI CHIẾN" trắng viền tối, "PHE" đỏ, "3D" cyan, hai dải cờ đỏ-xanh), phụ đề trong khung bo, nút chính đỏ bóng viền vàng, ô nhập kính tối + nút cyan, chú thích pháp lý nhỏ. Các nhân vật nhún nhẹ (idle) và xoay nhẹ.
