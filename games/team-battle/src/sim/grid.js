// Lưới băm 2D: ô cố định để truy vấn lân cận nhanh mà không cấp phát lại mảng ô.
export function createGrid(cellSize, halfW, halfD) {
  const cols = Math.max(1, Math.ceil((halfW * 2) / cellSize));
  const rows = Math.max(1, Math.ceil((halfD * 2) / cellSize));
  const cells = new Array(cols * rows);
  for (let i = 0; i < cells.length; i++) cells[i] = [];

  // Toạ độ ngoài sân được kẹp vào ô biên để không tạo ô mới ngoài kích thước cố định.
  function colOf(x) {
    const col = Math.floor((x + halfW) / cellSize);
    if (col < 0) return 0;
    if (col >= cols) return cols - 1;
    return col;
  }

  function rowOf(z) {
    const row = Math.floor((z + halfD) / cellSize);
    if (row < 0) return 0;
    if (row >= rows) return rows - 1;
    return row;
  }

  function clear() {
    // Chỉ xoá phần tử, giữ nguyên các mảng ô đã cấp phát.
    for (let i = 0; i < cells.length; i++) cells[i].length = 0;
  }

  function insert(id, x, z) {
    cells[rowOf(z) * cols + colOf(x)].push(id);
  }

  function query(x, z, r, fn) {
    const minCol = colOf(x - r);
    const maxCol = colOf(x + r);
    const minRow = rowOf(z - r);
    const maxRow = rowOf(z + r);
    for (let row = minRow; row <= maxRow; row++) {
      const base = row * cols;
      for (let col = minCol; col <= maxCol; col++) {
        const bucket = cells[base + col];
        for (let i = 0; i < bucket.length; i++) fn(bucket[i]);
      }
    }
  }

  return { clear, insert, query };
}
