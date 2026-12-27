// Chuyển phím Esc và lệnh mở cài đặt lên khung cha của app.
export const embedded = window.parent !== window;
export const toHost = (dt) => window.parent.postMessage({ dt }, '*');

if (embedded) {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.pointerLockElement) toHost('escape');
  });
}
