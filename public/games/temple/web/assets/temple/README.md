# Đi Chùa Online — asset contract

Ngày tạo: 2026-11-01. Ảnh do Codex tạo bằng built-in `image_gen`, không dùng ảnh livestream gốc. Chữ, avatar, điểm và nội dung Tâm Ý được vẽ bằng DOM; ảnh không chứa chữ.

## Nguồn và brief


- `exec-d3538b26-bbe2-483b-b603-6d0c4825ec0f.png` — cảnh chính điện 941×1672; brief: portrait 9:16 warm golden Vietnamese Buddhist main hall, seated Buddha upper centre, dark side walls, empty sandstone/burgundy prayer carpet floor, no people/UI/text. Resize Lanczos 1080×1920, RGB WebP quality85.
- `exec-7bb811f9-cbc6-4934-93aa-aedf9088dd9a.png` — atlas 1774×887 alpha, 8 cột × 3 pose: rear-view kneeling worshippers, pink/blue/brown/white robes × short hair/bun, idle/pray/bow, identical knee anchor. Crop theo vùng đo y0–333 / 336–675 / 680–887, alpha bbox, scale chung .79, đặt giữa đáy y254 canvas200×260. Không co giãn từng pose để lấp đầy canvas. WebP quality86, alpha thật.
- `exec-33021a45-cf7f-4593-9db0-3eac17d21aed.png` — atlas1254×1254 alpha, carved gold/walnut/red temple frames, empty quiet centre, no labels. Cắt từng frame theo mép alpha đo thực tế, giữ ngoài alpha.
- `exec-abdbce0f-6a0e-4fcc-b3fb-e65b3a00bb3c.png` và bản extraction `exec-e0b6c308-671f-463e-a360-503dc501e8df.png` — atlas1536×1024, saffron novice seated3/4 + lotus/candle/peach/prayer hands/sparkle/bell/dharma wheel/star/petal; brief real transparent isolated sprites, no text. Dùng bản extraction, crop vùng đo theo object/alpha, contain vào220×300 /96×96 /64×64 với đệm4px; WebP quality88. RGB ở vùng alpha0 còn màu nền nhưng không hiển thị; không color-key hay vẽ checkerboard.

Nguồn được crop/resize/encode bằng Pillow theo skill design-asset; không vẽ thay sprite. Không có ảnh nguồn trong commit sản phẩm.

## Kích thước và 9-slice

- `bg-chinh-dien.webp`:1080×1920 opaque; thumbnail480×270 gồm cảnh dọc ở giữa nền nâu cùng tông.
- `chars/c0..7-{idle,pray,bow}.webp`:200×260 alpha, neo giữa đáy. Các màu theo cặp hồng,lam,nâu,trắng.
- `npc-chu-tieu.webp`:220×300 alpha; `fx-lotus-aura.webp`:512×512 alpha/lỗ giữa; `fx-petal.webp`:64×64 alpha.
- `icons/tamy-*.webp`:96×96 alpha, đủ8 key theo TempleLayout/service.
- Frame native: board421×317; row gold394×147,silver385×144,bronze438×168,plain409×153; name330×97; name-top435×267; wish443×200; tamy248×337; tamy-row384×88; bubble364×219.
- CSS `border-image-slice: 40 fill` cho board/name-top/tamy; `24 fill` cho row/name/wish/tamy-row/bubble. Border width thiết lập theo component. Phần giữa có màu tối/giấy để chữ DOM tương phản. Không nhân bản frame thành ảnh background toàn màn hình.

## Bố cục đo trên ảnh cuối

Tượng Phật và hào quang ở trung tâm x40–60%, y15–31%; bàn thờ kết thúc y43%; sàn trống từ y44%. Bảng trái x2–33% y10–31%; lời chúc y32–42%; Tâm Ý x73–98% y10–39%; NPC đặt ở mé trái trước sàn. Không có UI/hạt đè lên tượng.

`temple-layout.js` UMD deep-frozen:48 slot, `x/y` theo phần trăm khung, neo giữa đáy gối; hàng top3 y51, sau đó5/7/8/8/8/9 slot tại y57/63/69/75/81/87. Scale.48/.53/.60/.67/.74/.82/.90. Runtime chỉ animate transform/opacity; tối đa48 nhân vật/3 nghi lễ/40 hạt.

## Kiểm tra

Dùng `.agents/skills/design-asset/scripts/inspect_asset.py` kiểm alpha/kích thước trên asset cuối, cùng test_temple_wiring.js kiểm file/48slot/tổng≤6MiB. Tổng bộ ảnh khoảng1MiB (xem báo cáo kiểm thử cho số byte cuối). Không yêu cầu alpha cho nền/thumbnail.

## Cảnh Chánh điện A Di Đà

Nhập ngày 2026-11-01 từ repo tiktok-live-temple-rpc (thư mục public/assets/) (chỉ đọc). Không tạo lại artwork. Pillow Lanczos nền1080×1920, WebP q85 method6; sprite q88 giữ nguyên canvas RGBA và alpha/neo chân nguyên bản, không crop từng pose. Idle và kneel cùng nguồn devotee.png.

| File stage | Nguồn | Canvas | Byte | Alpha bbox (neo chân tại đáy bbox) |
|---|---|---|---|---|
| `chanh-dien.webp` | `amitabha_stage.png` | 1080×1920 RGB | 658566 | nền opaque |
| `devotee-idle.webp` | `devotee.png` | 139×190 RGBA | 8108 | (15, 7, 124, 189) |
| `devotee-kneel.webp` | `devotee.png` | 139×190 RGBA | 8108 | (15, 7, 124, 189) |
| `devotee-walk1.webp` | `devotee_walk.png` | 100×240 RGBA | 8480 | (0, 4, 99, 240) |
| `devotee-walk2.webp` | `devotee_walk_2.png` | 100×240 RGBA | 8444 | (1, 4, 100, 240) |
| `devotee-kneel-down.webp` | `devotee_kneel_down.png` | 134×190 RGBA | 8120 | (13, 5, 125, 189) |
| `devotee-bow-mid.webp` | `devotee_bow_mid.png` | 139×190 RGBA | 9294 | (0, 4, 139, 190) |
| `devotee-bow.webp` | `devotee_bow.png` | 140×190 RGBA | 9574 | (0, 4, 140, 190) |
| `devotee-prostrate.webp` | `devotee_prostrate.png` | 134×190 RGBA | 9222 | (0, 4, 134, 190) |
| `devotee-prostrate-deep.webp` | `devotee_prostrate_deep.png` | 140×190 RGBA | 10052 | (0, 4, 140, 190) |

Thumbnail `thumbs/temple-chanh-dien.webp`:480×270 RGB, cảnh dọc đặt giữa nền nâu, WebP q85, 18316byte. Bộ ảnh toàn thư mục khoảng1772692byte trước khi thêm phần README này, dưới3.5MiB. Nền658566byte vượt mục tiêu mềm450KB; giữ đúng q85 và không thay artwork.

Tờ giải quẻ hiện khi bắt đầu lượt nghi lễ; giọng DT có thể đọc trễ do cooldown/hàng đợi riêng. Không có nhạc nền hoặc trình đọc TTS trong overlay. Bố cục nguồn giữ tọa độ tượng x540/y260; lư hương x540/y895; VIP y1188; đạo tràng y1290–1645; thảm trung tâm x540. UI dùng lại 9-slice DT. Sprite stack8pose nạp/decode trước để cùng neo chân, idle dùng cho trạng thái nghỉ.
