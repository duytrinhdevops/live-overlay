// Hiệu ứng thế giới: troll Bóng Tối (ánh sáng / sương mù) và rung camera
export function createWorldFxSystem(game) {
  const sys = {
    name: 'worldFx',

    // ---- Troll Bóng Tối: giảm ánh sáng môi trường còn ~15% và kéo sương mù lại gần ----
    updateDarkness(delta) {
      const tw = game.trollWorld;
      if (tw.darkness > 0) tw.darkness = Math.max(0, tw.darkness - delta);
      const target = tw.darkness > 0 ? 1 : 0;
      game.darkLevel += (target - game.darkLevel) * Math.min(1, delta * 3);
      if (target === 0 && game.darkLevel < 0.002) game.darkLevel = 0;
      const k = 1 - 0.85 * game.darkLevel;
      game.hemiLight.intensity = game.lightBase.hemi * k;
      game.ambientLight.intensity = game.lightBase.ambient * k;
      game.moonLight.intensity = game.lightBase.moon * k;
      if (game.scene.fog) {
        game.scene.fog.near = game.fogBase.near + (4 - game.fogBase.near) * game.darkLevel;
        game.scene.fog.far = game.fogBase.far + (16 - game.fogBase.far) * game.darkLevel;
      }
    },

    // ---- Rung camera: không cộng dồn (lấy max) ----
    addShake(sec, mag) {
      game.shake.t = Math.max(game.shake.t, sec);
      game.shake.mag = Math.max(game.shake.mag, mag);
    },

    update(delta) {
      sys.updateDarkness(delta);
    }
  };
  return sys;
}
