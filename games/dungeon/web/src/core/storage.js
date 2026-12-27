// localStorage có thể ném lỗi (chế độ riêng tư, bị chặn) -> luôn bọc try/catch
export function getStorage() {
  try {
    return window.localStorage;
  } catch (err) {
    return null;
  }
}
