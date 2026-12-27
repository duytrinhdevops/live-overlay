// Chuẩn hoá sự kiện từ mọi nguồn về một dạng Event thống nhất.
// Loại sự kiện hợp lệ; mọi loại khác bị loại bỏ khi chuẩn hoá.
export const EVENT_TYPES = ['chat', 'like', 'gift', 'follow', 'share', 'join'];

// Chuẩn hoá chữ: thường, bỏ dấu tiếng Việt, đ→d, bỏ ký tự lạ, gộp khoảng trắng.
export function normalizeText(text) {
  let value = (text == null ? '' : String(text)).toLowerCase().replace(/đ/g, 'd');
  value = value.normalize('NFD').replace(/\p{M}/gu, '');
  value = value.replace(/[^\p{L}\p{N}\s]/gu, '');
  return value.replace(/\s+/g, ' ').trim();
}

export function parseCommand(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed) return null;

  // Bỏ tiền tố lệnh trước khi chuẩn hoá để giữ đúng từ đầu tiên.
  const body = trimmed[0] === '!' || trimmed[0] === '/' ? trimmed.slice(1) : trimmed;
  const normalized = normalizeText(body);
  if (!normalized) return null;

  const parts = normalized.split(' ');
  return { cmd: parts[0], args: parts.slice(1) };
}

// Kẹp số về [min, max]; giá trị không phải số thì lấy mặc định.
function clampCount(value, min, max, fallback) {
  const number = Number(value);
  const safe = Number.isNaN(number) ? fallback : number;
  return Math.min(max, Math.max(min, safe));
}

function normalizeNickname(value) {
  const text = (value == null ? '' : String(value)).trim();
  if (!text) return 'Ẩn danh';
  return text.slice(0, 24);
}

export function normalizeEvent(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const type = raw.type;
  if (!EVENT_TYPES.includes(type)) return null;

  const event = {
    type,
    userId: raw.userId == null ? '' : String(raw.userId),
    nickname: normalizeNickname(raw.nickname),
  };

  // Text chỉ có khi nguồn gửi; cắt tối đa 100 ký tự.
  if (raw.text != null) {
    event.text = String(raw.text).slice(0, 100);
  }

  // Like luôn có likeCount; gift luôn có giftName và coins.
  if (type === 'like' || raw.likeCount != null) {
    event.likeCount = clampCount(raw.likeCount, 1, 100, 1);
  }
  if (type === 'gift' || raw.giftName != null) {
    event.giftName = raw.giftName == null ? '' : String(raw.giftName);
  }
  if (type === 'gift' || raw.coins != null) {
    event.coins = clampCount(raw.coins, 1, 100000, 1);
  }
  // Chỉ nhận giftId an toàn để khớp quà theo ID, không theo tên.
  if (type === 'gift' && (typeof raw.giftId === 'number' || typeof raw.giftId === 'string')) {
    const giftId = String(raw.giftId).trim();
    if (/^[A-Za-z0-9_-]{1,20}$/.test(giftId)) {
      event.giftId = giftId;
    }
  }

  return event;
}
