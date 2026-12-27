// Đầu vào: phím F3 / P, resize, chuột (Pointer Lock, xoay camera, chém, zoom)

export function initKeys(game) {
  // Phím F3: mở trang cài đặt ở tab mới (bỏ qua khi đang gõ trong ô nhập)
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'F3') return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    e.preventDefault();
    if (!e.repeat) game.openSettings();
  });

  // Phím P: tạm dừng / tiếp tục nhận quái
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    if (e.code === 'KeyP' && !e.repeat) {
      game.livePaused = !game.livePaused;
      game.hud.setLivePaused(game.livePaused);
    }
  });
}

export function initEvents(game) {
  window.addEventListener('resize', () => game.applyLayout());
}

// Điều khiển ẩn chuột (Pointer Lock) & chuột luôn luôn chỉnh hướng 360 độ
export function initMouseOrbit(game) {
  const canvas = game.renderer.domElement;

  // Ngăn menu ngữ cảnh mặc định của chuột phải
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Nhấp chuột vào màn hình game để khóa chuột (Ẩn con trỏ chuột)
  canvas.addEventListener('click', () => {
    if (document.pointerLockElement !== canvas) {
      canvas.requestPointerLock();
    }
  });

  // Lắng nghe thay đổi trạng thái khóa chuột (ẩn/hiện con trỏ)
  document.addEventListener('pointerlockchange', () => {
    const isLocked = (document.pointerLockElement === canvas);
    game.isPointerLocked = isLocked;
    if (game.hud) {
      game.hud.setPointerLocked(isLocked);
    }
  });

  // Di chuyển chuột: Khi chuột đã khóa -> Luôn luôn xoay camera & hướng nhìn 360 độ
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas) {
      // Xoay ngang 360 độ quanh nhân vật (Yaw)
      game.orbit.angle -= e.movementX * 0.0032;

      // Xoay góc cao nhìn xuống (Pitch: giới hạn 15 độ tới 75 độ)
      game.orbit.pitch = Math.max(0.22, Math.min(1.28, game.orbit.pitch + e.movementY * 0.0030));
    }
  });

  // Nhấn chuột trái để chém kiếm (Chỉ chém 1 lần trên mỗi lượt click, không phát lặp)
  window.addEventListener('mousedown', (e) => {
    if (e.button === 0 && document.pointerLockElement === canvas) {
      game.player.attack();
    }
  });

  // Cuộn chuột: Phóng to / Thu nhỏ camera mượt mà (Zoom)
  window.addEventListener('wheel', (e) => {
    game.orbit.distance = Math.max(8.0, Math.min(26.0, game.orbit.distance + e.deltaY * 0.015));
  }, { passive: true });
}
