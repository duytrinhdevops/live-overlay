# Phát hành

1. Điền link repo vào `repoUrl` trong `package.json` (dạng `https://github.com/<owner>/<repo>`). Để trống thì app không kiểm tra cập nhật.
2. Tăng `version`, chạy `npm run dist`.
3. Tạo GitHub Release với tag `v<version>` trên repo đó, đính kèm 3 file trong `release/`: `Live-Overlay-Setup-<version>.exe`, file `.blockmap` và `latest.yml`.

Repo phải công khai thì người dùng mới tải được bản cập nhật.
