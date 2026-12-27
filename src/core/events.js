// Chuẩn hoá sự kiện từ mọi nguồn về một dạng Event thống nhất.
// Bản dùng chung của hub: nhận diện từ khoá chọn phe 1/2 (game chọn phe tự quyết ý nghĩa).
const TEAM_ALIASES = [
  ['1', 'do', 'red', 'team1', 'phe1', 'phedo', 'dodo'],
  ['2', 'xanh', 'blue', 'team2', 'phe2', 'phexanh', 'cyan'],
];

// Loại sự kiện hợp lệ; mọi loại khác bị loại bỏ khi chuẩn hoá.
export const EVENT_TYPES = ['chat', 'like', 'gift', 'follow', 'share', 'join'];

// Bảng tra alias -> phe, dựng sẵn một lần để so khớp nhanh.
const ALIAS_TO_TEAM = new Map();
for (let team = 0; team < TEAM_ALIASES.length; team += 1) {
  for (const alias of TEAM_ALIASES[team]) {
    ALIAS_TO_TEAM.set(alias, team);
  }
}

// Chuẩn hoá chữ: thường, bỏ dấu tiếng Việt, bỏ ký tự lạ, gộp khoảng trắng.
function normalizeText(text) {
  let value = text.toLowerCase().replace(/đ/g, 'd');
  value = value.normalize('NFD').replace(/\p{M}/gu, '');
  value = value.replace(/[^\p{L}\p{N}\s]/gu, '');
  return value.replace(/\s+/g, ' ').trim();
}

export function parseTeamChoice(text) {
  if (typeof text !== 'string') return null;

  const normalized = normalizeText(text);
  if (!normalized) return null;

  // Khớp cả chuỗi sau chuẩn hoá (vd "đỏ", "phe1", "Xanh!").
  const exact = ALIAS_TO_TEAM.get(normalized);
  if (exact !== undefined) return exact;

  // Hoặc khớp từ đầu tiên (vd "1 nhé", "đỏ đỏ đỏ").
  const spaceIndex = normalized.indexOf(' ');
  if (spaceIndex !== -1) {
    const firstWord = normalized.slice(0, spaceIndex);
    const first = ALIAS_TO_TEAM.get(firstWord);
    if (first !== undefined) return first;
  }

  return null;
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
