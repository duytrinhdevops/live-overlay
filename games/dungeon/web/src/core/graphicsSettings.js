// Cài đặt đồ hoạ theo cấu hình máy. Module thuần: không import THREE, không dùng DOM.
// Lưu riêng theo từng máy (khoá riêng, KHÔNG nằm trong liveConfig nên không đi theo file xuất/nhập luật quà).
export const GRAPHICS_KEY = 'dc3d.graphics.v1';

export const PRESET_NAMES = ['low', 'medium', 'high', 'ultra'];

// Preset 'high' = đúng hình ảnh và hành vi hiện tại của game
export const GRAPHICS_PRESETS = {
  low: { renderScale: 1, bloom: 'off', torchShadows: 2, farShadowRefresh: 8, enemyShadows: false, hudBlur: false, fpsCap: 60 },
  medium: { renderScale: 1, bloom: 'half', torchShadows: 4, farShadowRefresh: 8, enemyShadows: false, hudBlur: true, fpsCap: 60 },
  high: { renderScale: 2, bloom: 'full', torchShadows: 4, farShadowRefresh: 4, enemyShadows: true, hudBlur: true, fpsCap: 0 },
  ultra: { renderScale: 2, bloom: 'full', torchShadows: 12, farShadowRefresh: 4, enemyShadows: true, hudBlur: true, fpsCap: 0 }
};

export const DEFAULT_GRAPHICS = { preset: 'high', ...GRAPHICS_PRESETS.high };

const FIELD_KEYS = Object.keys(GRAPHICS_PRESETS.high);
const ALLOWED = {
  renderScale: [0.75, 1, 1.5, 2],
  bloom: ['off', 'half', 'full'],
  torchShadows: [0, 2, 4, 6, 12],
  farShadowRefresh: [0, 4, 8],
  fpsCap: [0, 30, 60]
};

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

// Bản sao đầy đủ của một preset (kèm tên preset)
export function applyPreset(name) {
  const p = GRAPHICS_PRESETS[name] || GRAPHICS_PRESETS.high;
  return { preset: GRAPHICS_PRESETS[name] ? name : 'high', ...p };
}

// Dữ liệu lạ -> mặc định của từng trường; preset khác 'custom' -> mọi trường theo preset
export function sanitizeGraphics(raw) {
  if (!isPlainObject(raw)) return applyPreset('high');
  const preset = raw.preset === 'custom' || PRESET_NAMES.includes(raw.preset) ? raw.preset : 'high';
  if (preset !== 'custom') return applyPreset(preset);
  const out = { preset: 'custom' };
  for (const k of FIELD_KEYS) {
    const def = DEFAULT_GRAPHICS[k];
    const v = raw[k];
    if (typeof def === 'boolean') out[k] = typeof v === 'boolean' ? v : def;
    else out[k] = ALLOWED[k].includes(v) ? v : def;
  }
  return out;
}

// Mọi lỗi (storage null, ném lỗi, JSON hỏng) -> mặc định
export function loadGraphics(storage) {
  try {
    if (!storage) return applyPreset('high');
    const text = storage.getItem(GRAPHICS_KEY);
    if (!text) return applyPreset('high');
    return sanitizeGraphics(JSON.parse(text));
  } catch (err) {
    return applyPreset('high');
  }
}

export function saveGraphics(storage, g) {
  try {
    if (!storage) return false;
    storage.setItem(GRAPHICS_KEY, JSON.stringify(sanitizeGraphics(g)));
    return true;
  } catch (err) {
    return false;
  }
}

// Khớp preset nào thì trả tên preset đó, không khớp -> 'custom'
export function detectPreset(g) {
  if (!isPlainObject(g)) return 'custom';
  for (const name of PRESET_NAMES) {
    const p = GRAPHICS_PRESETS[name];
    if (FIELD_KEYS.every((k) => g[k] === p[k])) return name;
  }
  return 'custom';
}

// Cài đặt hiệu lực: công tắc URL (?perf=1) ghi đè trường tương ứng; luôn thêm torchMode / shadowNear dẫn xuất
export function mergePerfFlags(g, perfFlags) {
  const out = { ...g };
  if (perfFlags && perfFlags.enabled) {
    if (perfFlags.bloom === 'full') out.bloom = 'full';
    else if (perfFlags.bloom === 'half') out.bloom = 'half';
    else if (perfFlags.bloom === '0') out.bloom = 'off';
    if (perfFlags.torchShadows === 'all') out.torchShadows = 12;
    else if (perfFlags.torchShadows === '0') out.torchShadows = 0;
    else if (perfFlags.torchShadows === 'near') {
      out.torchShadows = Number.isFinite(perfFlags.shadowNear) ? Math.max(0, perfFlags.shadowNear) : 4;
    }
    if (Number.isFinite(perfFlags.shadowFar)) out.farShadowRefresh = Math.max(0, perfFlags.shadowFar);
    if (perfFlags.hudBlur === '0') out.hudBlur = false;
    if (perfFlags.pr === '1') out.renderScale = 1;
  }
  out.torchMode = out.torchShadows === 0 ? '0' : out.torchShadows === 12 ? 'all' : 'near';
  out.shadowNear = out.torchShadows;
  return out;
}
