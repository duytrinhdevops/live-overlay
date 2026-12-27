// Âm thanh mẫu (Pixabay Content License, xem CREDITS.md): bảng tên sự kiện -> file, hệ số âm lượng, và bộ nạp/giải mã.
// Chưa tải xong hoặc lỗi thì sfx.js tự lùi về âm tổng hợp bằng WebAudio, game không bao giờ im bặt vì thiếu file.

export const SAMPLE_BASE = '/assets/sfx/';

// gain: hệ số riêng từng file (đã cân bằng độ to khi chuẩn hoá); loop: dùng làm nền lặp.
export const SAMPLE_FILES = {
  hit_light: { file: 'hit_light.mp3', gain: 0.85 },
  hit_heavy: { file: 'hit_heavy.mp3', gain: 0.75 },
  ko: { file: 'ko.mp3', gain: 0.8 },
  shockwave: { file: 'shockwave.mp3', gain: 0.8 },
  dash: { file: 'dash.mp3', gain: 0.85 },
  shield: { file: 'shield.mp3', gain: 0.85 },
  boost: { file: 'boost.mp3', gain: 0.75 },
  heal: { file: 'heal.mp3', gain: 0.8 },
  pickup: { file: 'pickup.mp3', gain: 0.9 },
  tick: { file: 'tick.mp3', gain: 0.45 },
  go: { file: 'go.mp3', gain: 0.8 },
  win: { file: 'win.mp3', gain: 0.9 },
  revive: { file: 'revive.mp3', gain: 0.85 },
  giant: { file: 'giant.mp3', gain: 0.8 },
  magnet: { file: 'magnet.mp3', gain: 0.8 },
  crowd: { file: 'crowd.mp3', gain: 0.55, loop: true },
};

const DIRECT = new Set(['shockwave', 'dash', 'shield', 'boost', 'heal', 'pickup', 'tick', 'go', 'win', 'revive', 'giant', 'magnet']);
const HEAVY_HIT_POWER = 0.6;

// Tên sự kiện của game -> khoá mẫu. null = không có mẫu (dùng âm tổng hợp).
export function sampleKeyFor(name, power = 1) {
  if (name === 'hit') return Number(power) >= HEAVY_HIT_POWER ? 'hit_heavy' : 'hit_light';
  if (name === 'wall') return 'hit_light';
  if (name === 'out') return 'ko';
  if (name === 'ko') return 'hit_heavy';
  return DIRECT.has(name) ? name : null;
}

function decode(ctx, arrayBuffer) {
  // Cả hai dạng API: trả Promise (mới) hoặc nhận callback (cũ).
  return new Promise((resolve, reject) => {
    try {
      const maybe = ctx.decodeAudioData(arrayBuffer, resolve, reject);
      if (maybe && typeof maybe.then === 'function') maybe.then(resolve, reject);
    } catch (error) {
      reject(error);
    }
  });
}

export function createSampleBank({ fetchFn, base = SAMPLE_BASE } = {}) {
  const buffers = new Map();
  let loading = null;

  async function loadOne(ctx, key) {
    const entry = SAMPLE_FILES[key];
    try {
      const res = await fetchFn(base + entry.file);
      if (!res || !res.ok) return;
      const decoded = await decode(ctx, await res.arrayBuffer());
      if (decoded) buffers.set(key, { buffer: decoded, gain: entry.gain, loop: Boolean(entry.loop) });
    } catch {
      // Một file hỏng không làm hỏng các file còn lại.
    }
  }

  // Tải song song vài file một lúc để không dồn nghẽn; gọi lại trả về cùng một Promise.
  function load(ctx) {
    if (loading) return loading;
    if (!ctx || typeof fetchFn !== 'function' || typeof ctx.decodeAudioData !== 'function') return Promise.resolve(0);
    const keys = Object.keys(SAMPLE_FILES);
    loading = (async () => {
      for (let i = 0; i < keys.length; i += 4) {
        await Promise.all(keys.slice(i, i + 4).map((key) => loadOne(ctx, key)));
      }
      return buffers.size;
    })();
    return loading;
  }

  return { load, get: (key) => buffers.get(key) || null, count: () => buffers.size };
}
