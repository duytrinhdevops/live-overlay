// Camera Orbit quanh nhân vật (Smooth Lerp 360 độ) + rung camera chỉ cho lần render hiện tại
export function createCameraSystem(game) {
  const sys = {
    name: 'camera',
    shakeX: 0,
    shakeY: 0,

    // Trước khi render: đặt vị trí camera, cộng offset rung
    pre(delta) {
      const pPos = game.player.mesh.position;
      const horizDist = game.orbit.distance * Math.cos(game.orbit.pitch);
      const targetCamX = pPos.x + horizDist * Math.sin(game.orbit.angle);
      const targetCamY = pPos.y + game.orbit.distance * Math.sin(game.orbit.pitch);
      const targetCamZ = pPos.z + horizDist * Math.cos(game.orbit.angle);

      // Bám theo mượt theo hàm mũ (độc lập tốc độ khung hình): trước đây "* delta * 7" làm camera
      // giật theo mỗi khi thời gian khung hình dao động. Hệ số 7 giữ nguyên cảm giác bám cũ ở 60 FPS.
      const follow = 1 - Math.exp(-7.0 * delta);
      game.camera.position.x += (targetCamX - game.camera.position.x) * follow;
      game.camera.position.y += (targetCamY - game.camera.position.y) * follow;
      game.camera.position.z += (targetCamZ - game.camera.position.z) * follow;
      game.camera.lookAt(
        pPos.x,
        pPos.y + 0.9,
        pPos.z
      );

      // Rung camera (cộng offset chỉ cho lần render này)
      sys.shakeX = 0;
      sys.shakeY = 0;
      if (game.shake.t > 0) {
        game.shake.t -= delta;
        sys.shakeX = (Math.random() - 0.5) * 2 * game.shake.mag;
        sys.shakeY = (Math.random() - 0.5) * 2 * game.shake.mag;
        game.camera.position.x += sys.shakeX;
        game.camera.position.y += sys.shakeY;
        if (game.shake.t <= 0) game.shake.mag = 0;
      }
    },

    // Sau khi render: gỡ offset rung
    post() {
      if (sys.shakeX !== 0 || sys.shakeY !== 0) {
        game.camera.position.x -= sys.shakeX;
        game.camera.position.y -= sys.shakeY;
      }
    }
  };
  return sys;
}
