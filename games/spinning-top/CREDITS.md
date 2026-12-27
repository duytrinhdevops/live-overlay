# Ghi nguồn — Sân khấu con quay

Overlay được đưa vào Live Overlay từ repo `tiktok-spinning-top-arena` (nhánh `main`).

**Ngoại lệ so với quy tắc "asset sinh bằng code":** game này dùng ảnh do ChatGPT tạo (`assets/*.webp`) và đoạn âm thanh Pixabay đã xử lý, nhúng trong `src/audio/sfx-data.js`. Không phát tán riêng các file âm thanh.

## Âm thanh (Pixabay)

Các file trong `assets/sfx/` lấy từ [Pixabay](https://pixabay.com/sound-effects/) theo **Pixabay Content License** (https://pixabay.com/service/license-summary/): dùng miễn phí kể cả thương mại, không bắt buộc ghi nguồn. Giấy phép không cho phép bán hay phát tán lại các file âm thanh **như một sản phẩm độc lập**; ở đây chúng chỉ là một phần của game. Tác giả và trang gốc được ghi ở đây để tôn trọng người làm ra chúng.

Các file đã được chỉnh sửa: cắt đầu im lặng, cắt đúng độ dài cần dùng, làm mờ cuối, chuẩn hoá âm lượng, chuyển mono 44,1 kHz mp3 (riêng `crowd.mp3` được ghép đuôi vào đầu để lặp liền mạch).

| File | Dùng cho | Tên gốc | Tác giả | Trang gốc |
|---|---|---|---|---|
| `assets/sfx/hit_light.mp3` | va chạm nhẹ | Metal Hit | Universfield | https://pixabay.com/sound-effects/film-special-effects-metal-hit-153323/ |
| `assets/sfx/hit_heavy.mp3` | va chạm mạnh / hạ gục | A massive axe impact hitting metal (1) | Yodguard | https://pixabay.com/sound-effects/a-massive-axe-impact-hitting-metal-1-450251/ |
| `assets/sfx/ko.mp3` | con quay bị loại (khán giả ồ lên) | Crowd Shocked Reaction | Universfield | https://pixabay.com/sound-effects/people-crowd-shocked-reaction-352766/ |
| `assets/sfx/shockwave.mp3` | sóng xung kích | BOOM. | DRAGON-STUDIO | https://pixabay.com/sound-effects/film-special-effects-boom-425459/ |
| `assets/sfx/dash.mp3` | lao thẳng | Fast Whoosh | StudioKolomna | https://pixabay.com/sound-effects/film-special-effects-fast-whoosh-118248/ |
| `assets/sfx/shield.mp3` | khiên | Sci Fi Energy Shield Activation | Vadim_Makes_Sound | https://pixabay.com/sound-effects/film-special-effects-sci-fi-energy-shield-activation-566095/ |
| `assets/sfx/boost.mp3` | tăng tốc | Power Up Game Sound Effect | PWLPL | https://pixabay.com/sound-effects/film-special-effects-power-up-game-sound-effect-359227/ |
| `assets/sfx/heal.mp3` | hồi đà | Healing Magic (4) | Yodguard | https://pixabay.com/sound-effects/film-special-effects-healing-magic-4-378668/ |
| `assets/sfx/pickup.mp3` | nhặt vật phẩm | Retro Arcade Item Pickup | Vadim_Makes_Sound | https://pixabay.com/sound-effects/film-special-effects-retro-arcade-item-pickup-554465/ |
| `assets/sfx/tick.mp3` | đếm ngược 3-2-1 | Countdown beep | PWLPL | https://pixabay.com/sound-effects/film-special-effects-countdown-beep-377323/ |
| `assets/sfx/go.mp3` | bắt đầu lượt | Air Horn | Waitwhatimsignedin | https://pixabay.com/sound-effects/film-special-effects-air-horn-273892/ |
| `assets/sfx/win.mp3` | được vinh danh | Victory Fanfare | Universfield | https://pixabay.com/sound-effects/musical-victory-fanfare-152480/ |
| `assets/sfx/revive.mp3` | hồi sinh | revive | freesound_community | https://pixabay.com/sound-effects/musical-revive-84898/ |
| `assets/sfx/giant.mp3` | khổng lồ | Monster Growl | DRAGON-STUDIO | https://pixabay.com/sound-effects/horror-monster-growl-376892/ |
| `assets/sfx/magnet.mp3` | nam châm | Sci-Fi Sound Effect - Designed Circuits - Hum 24 | GregorQuendel | https://pixabay.com/sound-effects/film-special-effects-sci-fi-sound-effect-designed-circuits-hum-24-200825/ |
| `assets/sfx/crowd.mp3` | âm nền khán đài (lặp liền mạch) | Crowd Noise | SoundReality | https://pixabay.com/sound-effects/people-crowd-noise-375725/ |

Nếu một âm thanh chưa tải được, overlay tự dùng âm tổng hợp bằng WebAudio (`src/audio/sfx.js`).

## Hình ảnh

Các ảnh trong `assets/` (sân khấu, lưỡi quay, nền, banner, bảng, thẻ vinh danh) được tạo bằng ChatGPT từ ảnh chụp màn hình của game, rồi xử lý bằng script. Hãy kiểm tra điều khoản sử dụng ảnh do ChatGPT tạo ra trước khi phát hành thương mại.
