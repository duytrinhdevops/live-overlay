// Mulberry32: nhanh và tái lập được theo seed cho mô phỏng.
export function createRng(seed) {
  let state = Number(seed) >>> 0;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    next,
    range(a, b) {
      return a + (b - a) * next();
    },
    int(a, b) {
      return a + Math.floor(next() * (b - a + 1));
    },
  };
}
