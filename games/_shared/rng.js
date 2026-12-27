// FNV-1a 32-bit: băm chuỗi seed thành uint32 ổn định giữa các lần chạy.
export function hashString(str) {
  const value = String(str);
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

// Mulberry32: nhanh, tái lập được cùng seed; seed lạ được băm để vẫn xác định.
export function createRng(seed) {
  let state = typeof seed === 'number' && Number.isFinite(seed) ? seed >>> 0 : hashString(String(seed));

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }

  function int(min, max) {
    return min + Math.floor(next() * (max - min + 1));
  }

  function range(a, b) {
    return a + (b - a) * next();
  }

  function pick(array) {
    if (!array || array.length === 0) return undefined;
    return array[int(0, array.length - 1)];
  }

  function chance(p) {
    return next() < p;
  }

  return { next, int, range, pick, chance };
}
