// Nút "Quay lại" khi đang trong game: làm đúng việc của phím Esc, mọi game đã hỗ trợ sẵn.
export function bindBackButton(button, win) {
  if (!button || !win) return;
  // Không cho nút giữ tiêu điểm, nếu không phím Space/Enter lúc chơi sẽ bấm lại nút này.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => {
    button.blur?.();
    win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
}
