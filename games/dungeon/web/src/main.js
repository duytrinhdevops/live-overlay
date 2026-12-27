import * as THREE from 'three';
import { Game } from './core/Game.js';
import './embed.js';
import { FpsMeter } from './ui/FpsMeter.js';

// Khởi chạy game khi DOM sẵn sàng (Game.create async: Phần B sẽ await khởi tạo vật lý ở đây)
window.addEventListener('DOMContentLoaded', async () => {
  // Chữ "Đang tải..." trong lúc khởi tạo vật lý (WASM) và dựng game
  const loading = document.createElement('div');
  loading.textContent = 'Đang tải hầm ngục... (lần đầu có thể mất gần 1 phút)';
  loading.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#ddd;font:20px sans-serif;background:#181c26;z-index:9999';
  document.body.appendChild(loading);
  const fps = new FpsMeter(); // F4: đồng hồ FPS / thời gian khung hình, F6: xuất báo cáo JSON
  let game;
  try {
    game = await Game.create(fps);
  } catch (err) {
    // Không để màn "Đang tải..." treo vĩnh viễn: báo lỗi rõ ràng
    console.error('[Game] khởi tạo thất bại:', err);
    loading.textContent = 'Không khởi động được overlay. Hãy tải lại trang (F5). Chi tiết lỗi trong Console (F12).';
    return;
  }
  loading.remove();
  const clock = new THREE.Clock();
  let lastFrame = 0; // thời điểm vẽ khung trước (chỉ dùng khi giới hạn FPS)
  const loop = (now) => {
    requestAnimationFrame(loop);
    const cap = game.graphics && game.graphics.fpsCap;
    if (cap > 0) {
      const t = now !== undefined ? now : performance.now();
      const interval = 1000 / cap;
      const elapsed = t - lastFrame;
      if (elapsed < interval - 1) return; // bỏ khung này: không tick FPS, không update
      // Giữ phần dư để màn 144 Hz vẫn đạt đúng ~60 FPS (không tụt về 48); bị treo lâu thì đặt lại mốc
      lastFrame = elapsed > interval * 4 ? t : t - (Math.max(0, elapsed - interval) % interval);
    }
    const raw = clock.getDelta();
    fps.tick(raw);
    game.update(Math.min(raw, 0.1));
  };
  loop(performance.now());
});
