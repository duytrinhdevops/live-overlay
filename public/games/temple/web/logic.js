// Sinh từ di-chua-online/src/features/temple (luật nghi thức), chạy ngay trong trang.
(() => {
'use strict';
"use strict";

const FORTUNE_DECK = [
  {
    number: 1,
    rank: 'Thượng Thượng Cát',
    title: 'Nhật Xuất Đông Phương — Mặt Trời Mọc Phương Đông',
    poem: 'Đông phương nhật xuất chiếu Càn Khôn\nHoa nở đầy cành rạng sắc xuân\nCông danh tài lộc đều viên mãn\nGia đạo bình an phúc lộc tồn.',
    meaning: 'Mọi sự mưu cầu đều đại cát đại lợi. Công việc hanh thông, quý nhân phù trợ, gia đình hòa thuận ấm êm.',
    ttsSummary: 'Quẻ số 1, Thượng Thượng Cát, Nhật Xuất Đông Phương. Mọi sự mưu cầu đều đại cát đại lợi, công danh tài lộc viên mãn, quý nhân phù trợ.'
  },
  {
    number: 8,
    rank: 'Thượng Cát',
    title: 'Kim Liên Khai Nở — Sen Vàng Tỏa Ngát',
    poem: 'Sen vàng nở rộ giữa hồ trong\nHương thơm lan tỏa khắp non sông\nLòng thành thắp nén nhang cầu nguyện\nTrời Phật chứng tri thỏa ước mong.',
    meaning: 'Tâm thiện lành ắt gặp phước báu. Cầu tài đắc tài, cầu bình an đắc bình an, bệnh tật tiêu trừ.',
    ttsSummary: 'Quẻ số 8, Thượng Cát, Kim Liên Khai Nở. Tâm thiện lành ắt gặp phước báu, cầu tài đắc tài, cầu bình an đắc bình an.'
  },
  {
    number: 12,
    rank: 'Đại Cát',
    title: 'Long Vân Tương Hội — Rồng Mây Gặp Gỡ',
    poem: 'Rồng thiêng gặp hội tầng mây xanh\nVượt Vũ Môn Quan rạng rỡ danh\nThí chủ kiên tâm hành thiện đạo\nPhúc dày lộc vượng khắp gia đình.',
    meaning: 'Thời vận đang lên mạnh mẽ. Thi cử đỗ đạt, kinh doanh phát đạt, gặp cơ hội lớn đổi đời.',
    ttsSummary: 'Quẻ số 12, Đại Cát, Long Vân Tương Hội. Thời vận đang lên mạnh mẽ, thi cử đỗ đạt, kinh doanh phát đạt.'
  },
  {
    number: 18,
    rank: 'Thượng Cát',
    title: 'Xuân Phong Đắc Ý — Gió Xuân Thuận Buồm',
    poem: 'Thuận buồm xuôi gió vượt trùng khơi\nBến giác bình yên nắng rạng ngời\nTài lộc dồi dào nhân duyên tốt\nBốn mùa hưng thịnh rộn niềm vui.',
    meaning: 'Đi xa gặp may, buôn bán thuận lợi, tình duyên êm đẹp, người thân mạnh khỏe.',
    ttsSummary: 'Quẻ số 18, Thượng Cát, Xuân Phong Đắc Ý. Thuận buồm xuôi gió, tài lộc dồi dào, nhân duyên tốt đẹp.'
  },
  {
    number: 24,
    rank: 'Trung Cát',
    title: 'Vũ Quá Thiên Thanh — Mưa Tạnh Trời Trong',
    poem: 'Mưa qua trời lại sáng trong ngần\nGian khó lùi xa đón phúc phần\nGiữ vững lòng thành đừng nản chí\nHoa thơm trái ngọt đến mười phân.',
    meaning: 'Khó khăn cũ sắp qua đi, vận may mới đang tới. Hãy kiên nhẫn và giữ tâm bình tĩnh.',
    ttsSummary: 'Quẻ số 24, Trung Cát, Vũ Quá Thiên Thanh. Mưa qua trời lại sáng trong, gian khó lùi xa để đón phúc phần mới.'
  },
  {
    number: 36,
    rank: 'Thượng Thượng Cát',
    title: 'Phúc Tinh Cao Chiếu — Sao Phúc Chiếu Mệnh',
    poem: 'Phúc tinh rực sáng giữa đêm rằm\nTừ bi Phật độ suốt quanh năm\nTài lộc tự nhiên về gõ cửa\nTrăm điều như ý vạn điều lành.',
    meaning: 'Sao Phúc chiếu mạng, tai qua nạn khỏi, tiền tài sung túc, gia đạo hưng long.',
    ttsSummary: 'Quẻ số 36, Thượng Thượng Cát, Phúc Tinh Cao Chiếu. Sao Phúc chiếu mạng, tài lộc tự nhiên gõ cửa, trăm điều như ý.'
  },
  {
    number: 52,
    rank: 'Thượng Cát',
    title: 'Ngọc Xuất Côn Sơn — Ngọc Quý Phát Sáng',
    poem: 'Ngọc quý Côn Sơn tỏa ánh ngời\nBấy lâu rèn giũa nay gặp thời\nTri âm tương ngộ cùng nâng đỡ\nSự nghiệp thăng hoa rạng rỡ đời.',
    meaning: 'Nỗ lực bấy lâu nay sắp được đền đáp xứng đáng. Có người tốt nâng đỡ trong công việc và cuộc sống.',
    ttsSummary: 'Quẻ số 52, Thượng Cát, Ngọc Xuất Côn Sơn. Nỗ lực bấy lâu sắp được đền đáp xứng đáng, sự nghiệp thăng hoa.'
  },
  {
    number: 68,
    rank: 'Đại Cát',
    title: 'Lộc Mã Đồng Hương — Lộc Tài Cùng Tới',
    poem: 'Lộc Mã song hành đến tận nhà\nLàm ăn buôn bán nở như hoa\nTâm thành bố thí thêm công đức\nPhú quý vinh hoa khắp một nhà.',
    meaning: 'Quẻ đại lợi về tài lộc và kinh doanh. Nên làm nhiều việc thiện để phúc đức càng thêm bền vững.',
    ttsSummary: 'Quẻ số 68, Đại Cát, Lộc Mã Đồng Hương. Đại lợi về tài lộc và buôn bán, phú quý vinh hoa khắp một nhà.'
  },
  {
    number: 81,
    rank: 'Thượng Cát',
    title: 'Nguyệt Nhập Trung Thiên — Trăng Rằm Giữa Đỉnh',
    poem: 'Trăng tròn vằng vặc giữa trời thu\nSoi sáng muôn phương sạch mây mù\nTình duyên viên mãn gia đình thuận\nTâm an vạn sự chẳng ưu tư.',
    meaning: 'Tình duyên và gia đạo vô cùng tốt đẹp. Người độc thân dễ gặp ý trung nhân, gia đình thêm tin vui.',
    ttsSummary: 'Quẻ số 81, Thượng Cát, Nguyệt Nhập Trung Thiên. Tình duyên viên mãn, gia đình hòa thuận, tâm an vạn sự lành.'
  },
  {
    number: 99,
    rank: 'Thượng Thượng Cát',
    title: 'Vạn Sự Viên Thành — Cửu Cửu Đại Cát',
    poem: 'Chín tầng mây trắng ánh hào quang\nTừ bi Phật Tổ độ nhân gian\nThí chủ lòng thành dâng lễ bái\nTrọn đời trường thọ hưởng vinh khang.',
    meaning: 'Quẻ tối thượng cát tường. Sức khỏe trường thọ, công danh hiển đạt, vạn sự viên thành.',
    ttsSummary: 'Quẻ số 99, Thượng Thượng Cát, Vạn Sự Viên Thành. Quẻ tối thượng cát tường, sức khỏe trường thọ, vạn sự như ý.'
  }
];


"use strict";

const TAMY_KEYS = ['an-lac', 'cat-tuong', 'nhan-duyen', 'sum-vay', 'thinh-vuong', 'binh-yen', 'vien-man', 'dai-phuc'];
const labels = ['An Lạc', 'Cát Tường', 'Nhân Duyên', 'Sum Vầy', 'Thịnh Vượng', 'Bình Yên', 'Viên Mãn', 'Đại Phúc'];
const TAMY_WISH_DEFAULTS = [
  'Chúc {name} thân tâm an lạc, mỗi ngày đều có niềm vui và bình yên.',
  'Chúc {name} vạn sự cát tường, mọi dự định tốt đẹp đều thuận lợi.',
  'Chúc {name} gặp nhiều duyên lành, luôn được yêu thương và trân trọng.',
  'Chúc {name} và gia đình luôn sum vầy, ấm áp và hạnh phúc.',
  'Chúc {name} công việc hanh thông, tài lộc đủ đầy, cuộc sống thịnh vượng.',
  'Chúc {name} và gia đình luôn bình an, lòng nhẹ nhàng trước mọi điều.',
  'Chúc {name} mọi điều như ý, cuộc sống đủ đầy và viên mãn.',
  'Chúc {name} phúc lành rộng mở, sức khỏe dồi dào, gia đạo an vui.',
];
const MERIT_PER_DIAMOND = 1;
const DEFAULT_TEMPLE_CONFIG = {
  scene: 'classic', ttsEnabled: true, sfxEnabled: true, sfxVolume: 80, likeRitual: true, socialRitual: true, lanternEnabled: true, fortuneEnabled: true, hallSize: 40,
  giftTiers: { medium: 5, grand: 100 },
  ritualGifts: { incense: [], prayer: [], fortune: [] },
  ritualGiftOnly: { incense: false, prayer: false, fortune: false },
  keywords: { incense: ['thắp hương', 'dâng hương', 'bái phật', 'lạy phật'], prayer: ['cầu', 'nguyện', 'chúc', 'nam mô', 'a di đà phật', 'bình an'], fortune: ['xin xăm', 'gieo quẻ', 'rút quẻ', 'quẻ'] },
  enabled: false, maxCharacters: 36, characterScale: 100, idleEvictMin: 10, spawnOnJoin: true, spawnOnChat: true, ritualSeconds: 4,
  boardTitle: 'BẢNG VÀNG CÔNG ĐỨC', meritUnit: 'tâm đức', defaultTopic: 'CẦU BÌNH AN',
  topics: [
    { label: 'CẦU SỨC KHỎE', keywords: ['sức khỏe', 'sức khoẻ', 'mạnh khỏe', 'khỏe mạnh', 'bệnh'] },
    { label: 'CẦU BÌNH AN', keywords: ['bình an', 'an lành', 'bình yên'] },
    { label: 'CẦU TÀI LỘC', keywords: ['tài lộc', 'giàu', 'tiền', 'buôn bán', 'làm ăn'] },
    { label: 'CẦU GIA ĐẠO', keywords: ['gia đình', 'gia đạo', 'bố mẹ', 'con cái'] },
    { label: 'CẦU HỌC HÀNH', keywords: ['thi', 'học', 'đỗ'] },
    { label: 'CẦU TÌNH DUYÊN', keywords: ['tình duyên', 'người yêu', 'nhân duyên'] },
  ],
  tamY: TAMY_KEYS.map((key, i) => ({ key, label: `Tâm Ý ${labels[i]}`, giftId: '', giftName: '', giftImageUrl: '', wishTemplate: TAMY_WISH_DEFAULTS[i] })),
  wishTemplates: ['Mến chào bạn {name} ghé thăm không gian tĩnh tâm hôm nay – chúc bạn và gia đình luôn an vui, thư thái!', 'Chú Tiểu chúc {name} {topic_lower} như ý, vạn sự hanh thông.', 'Chúc {name} luôn an vui và gặp nhiều may mắn.', 'Nguyện {topic_lower} đến với {name} và gia đình.', 'Chúc {name} một ngày bình an, hạnh phúc.', 'Chú Tiểu gửi lời chúc tốt đẹp đến {name}.'],
  showTicker: true, tickerText: 'CHÙA LINH THIÊNG – LỄ PHẬT CẦU AN • Bình luận lời nguyện ước để được Chú Tiểu chúc phúc',
  showTamY: true, showWish: true, showBoard: true,
};
const clean = (v, max) => String(v ?? '').replace(/[\x00-\x1f\x7f-\x9f]/g, '').slice(0, max);
const url = v => /^https?:\/\//i.test(String(v || '')) ? clean(v, 2048) : '';
const fold = v => String(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, m => m === 'Đ' ? 'D' : 'd').toLowerCase();

// Text filters adapted from the source temple; classic keeps its existing sanitization.
const WEIRD_SPAM_RE = /[\u{12000}-\u{1254F}\uFDFD\u2800-\u28FF\u2580-\u259F]|[\u0300-\u036F]{3,}/u;
const BRACKET_EMOTE_RE = /\[[^\]]{1,24}\]/g;
const ALLOWED_VI_TEXT_RE = /[^0-9a-zA-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ\s.,!?]/g;
const ALLOWED_VI_NAME_RE = /[^0-9a-zA-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ\s._-]/g;
const VI_LETTER_RE = /[a-zA-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ]/g;
const BAD_WORDS_RE = /(đá dái|địt|lồn|cặc|đm|vcl|vl|yamate|i cư|lừa đảo|lừa à|te-le gram|telegram|bố là trùm)/i;

function isBlockedSpamOrToxic(raw) {
  if (!raw) return true;
  const s = String(raw);
  if (WEIRD_SPAM_RE.test(s)) return true;
  if (BAD_WORDS_RE.test(s)) return true;
  return false;
}

function sanitizeUserName(rawName) {
  const normalized = String(rawName || '')
    .normalize('NFKC')
    .normalize('NFC')
    .replace(BRACKET_EMOTE_RE, ' ')
    .replace(ALLOWED_VI_NAME_RE, ' ')
    .replace(/(.)\1{3,}/gi, '$1$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 26);

  if (!normalized || BAD_WORDS_RE.test(normalized)) {
    return 'Thí Chủ Hữu Duyên';
  }
  const letters = normalized.match(VI_LETTER_RE) || [];
  if (letters.length < 2) {
    return 'Thí Chủ Hữu Duyên';
  }
  return normalized;
}

function sanitizeWishText(rawWish) {
  if (!rawWish) return '';
  const cleaned = String(rawWish)
    .normalize('NFKC')
    .normalize('NFC')
    .replace(BRACKET_EMOTE_RE, ' ')
    .replace(ALLOWED_VI_TEXT_RE, ' ')
    .replace(/([.,!?])\1+/g, '$1')
    .replace(/(.)\1{2,}/gi, '$1$1')
    .replace(/\s+/g, ' ')
    .replace(/^[.,!?\s-]+|[.,!?\s-]+$/g, '')
    .slice(0, 120);

  if (!cleaned || BAD_WORDS_RE.test(cleaned)) return '';
  const letters = cleaned.match(VI_LETTER_RE) || [];
  if (letters.length < 2) return '';
  return cleaned;
}

function normalizeTempleConfig(raw) {
  raw = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_TEMPLE_CONFIG, out = {};
  out.scene = raw.scene === 'chanh-dien' ? 'chanh-dien' : 'classic';
  for (const k of ['ttsEnabled', 'sfxEnabled', 'likeRitual', 'socialRitual', 'lanternEnabled', 'fortuneEnabled']) out[k] = typeof raw[k] === 'boolean' ? raw[k] : d[k];
  // Âm lượng pháp khí (mõ, chuông, khánh) 0–100%; ngoài khoảng thì kẹp lại.
  out.sfxVolume = typeof raw.sfxVolume === 'number' && Number.isFinite(raw.sfxVolume) ? Math.max(0, Math.min(100, Math.round(raw.sfxVolume))) : d.sfxVolume;
  out.hallSize = typeof raw.hallSize === 'number' && Number.isFinite(raw.hallSize) ? Math.max(0, Math.min(60, Math.floor(raw.hallSize))) : d.hallSize;
  const tier = (v, fallback) => typeof v === 'number' && Number.isFinite(v) ? Math.max(1, Math.min(1000000, Math.floor(v))) : fallback;
  out.giftTiers = { medium: tier(raw.giftTiers?.medium, 5), grand: tier(raw.giftTiers?.grand, 100) };
  out.giftTiers.grand = Math.max(out.giftTiers.medium, out.giftTiers.grand);
  const ritualSeen = new Set();
  out.ritualGifts = {}; out.ritualGiftOnly = {};
  for (const key of ['incense', 'prayer', 'fortune']) {
    out.ritualGiftOnly[key] = typeof raw.ritualGiftOnly?.[key] === 'boolean' ? raw.ritualGiftOnly[key] : false;
    out.ritualGifts[key] = [];
    for (const item of (Array.isArray(raw.ritualGifts?.[key]) ? raw.ritualGifts[key] : []).slice(0, 10)) {
      if (!item || typeof item !== 'object') continue;
      const giftId = clean(item.giftId, 32).trim();
      if (!giftId || ritualSeen.has(giftId)) continue;
      ritualSeen.add(giftId);
      out.ritualGifts[key].push({ giftId, giftName: clean(item.giftName, 100), giftImageUrl: url(item.giftImageUrl) });
    }
  }
  out.keywords = Object.fromEntries(['incense', 'prayer', 'fortune'].map(k => [k, (Array.isArray(raw.keywords?.[k]) ? raw.keywords[k] : d.keywords[k]).slice(0, 20).map(x => clean(x, 30).normalize('NFKC').normalize('NFC').trim().slice(0, 30)).filter(Boolean)]));
  for (const k of ['enabled', 'spawnOnJoin', 'spawnOnChat', 'showTicker', 'showTamY', 'showWish', 'showBoard']) out[k] = typeof raw[k] === 'boolean' ? raw[k] : d[k];
  for (const [k, min, max] of [['maxCharacters', 10, 46], ['idleEvictMin', 1, 60], ['ritualSeconds', 2, 10]]) out[k] = typeof raw[k] === 'number' && Number.isFinite(raw[k]) ? Math.max(min, Math.min(max, Math.floor(raw[k]))) : d[k];
  // One size (percent) shared by every human body on both scenes; old presets fall back to 100.
  out.characterScale = typeof raw.characterScale === 'number' && Number.isFinite(raw.characterScale) ? Math.max(50, Math.min(150, Math.floor(raw.characterScale))) : d.characterScale;
  for (const [k, max] of [['boardTitle', 32], ['meritUnit', 12], ['defaultTopic', 24], ['tickerText', 160]]) out[k] = typeof raw[k] === 'string' ? clean(raw[k], max) : d[k];
  const topics = Array.isArray(raw.topics) ? raw.topics : d.topics;
  out.topics = topics.slice(0, 12).filter(x => x && typeof x === 'object').map(x => ({ label: clean(x.label, 24), keywords: (Array.isArray(x.keywords) ? x.keywords : []).slice(0, 8).map(v => clean(v, 20)).filter(Boolean) }));
  const seen = new Set();
  out.tamY = d.tamY.map(base => {
    const item = Array.isArray(raw.tamY) ? raw.tamY.find(x => x && x.key === base.key) || {} : {};
    let giftId = clean(item.giftId, 32), giftName = clean(item.giftName, 100), giftImageUrl = url(item.giftImageUrl);
    if (giftId && seen.has(giftId)) giftId = giftName = giftImageUrl = '';
    if (giftId) seen.add(giftId);
    const wishTemplate = typeof item.wishTemplate === 'string' ? clean(item.wishTemplate, 200).replace(/\{(?!name\}|gift\}|count\}|topic\})[^{}]*\}/g, '').trim() : '';
    return { key: base.key, label: typeof item.label === 'string' ? clean(item.label, 24) : base.label, giftId, giftName, giftImageUrl, wishTemplate: wishTemplate || base.wishTemplate };
  });
  const templates = Array.isArray(raw.wishTemplates) ? raw.wishTemplates.map(x => clean(x, 160).replace(/\{(?!name\}|topic\}|topic_lower\})[^{}]*\}/g, '')).filter(Boolean).slice(0, 10) : [];
  out.wishTemplates = templates.length ? templates : d.wishTemplates.slice();
  return out;
}

function createTempleService({ emit = () => {}, now = Date.now, schedule = setTimeout } = {}) {
  const rooms = new Map();
  function create(seq = 0) { const t = now(); return { seq, sessionStart: t, worshippers: new Map(), merit: new Map(), tamYCount: {}, wish: null, active: [], queue: [], tokens: 2, tokenAt: t, lastSweep: t, lastWishAt: -Infinity, lastTemplate: -1, cooldown: new Map(), epoch: 0, carpetQueue: [], carpetActive: null, likeUsers: new Map(), socialUsers: new Map(), fortuneUsers: new Map(), likePending: 0, likeTimer: false, likeAt: -Infinity }; }
  function room(id) { if (!rooms.has(id)) rooms.set(id, create()); return rooms.get(id); }
  function bindConfig(r, cfg) {
    if (r.cfg && (r.scene !== (cfg.scene || 'classic') || r.enabled !== cfg.enabled)) {
      r.epoch++; r.carpetQueue.length = 0; r.carpetActive = null; r.likePending = 0; r.likeTimer = false; r.active.length = 0; r.queue.length = 0;
    }
    r.cfg = cfg; r.scene = cfg.scene || 'classic'; r.enabled = cfg.enabled;
  }
  function current(id, r, epoch) { return rooms.get(id) === r && r.epoch === epoch && r.cfg?.enabled && r.cfg.scene === 'chanh-dien'; }
  function stamp(map, key, t) { map.delete(key); map.set(key, t); if (map.size > 600) map.delete(map.keys().next().value); }
  function send(id, r, type, data = {}) { emit(id, 'templeEvent', { seq: ++r.seq, type, ...data }); }
  function ranking(r) { return [...r.merit.values()].sort((a, b) => b.merit - a.merit || a.reachedAt - b.reachedAt || a.order - b.order); }
  function sanitize(user, cfg) { const name = cfg?.scene === 'chanh-dien' ? sanitizeUserName(user?.name) : clean(user?.name, 40); return { uid: clean(user?.uid || name.toLowerCase(), 100), name, avatar: url(user?.avatar) }; }
  function speak(id, r, user, text) {
    if (!r.cfg.ttsEnabled || !current(id, r, r.epoch) || isBlockedSpamOrToxic(text)) return;
    // Speech is forwarded immediately; the dashboard's durable FIFO owns playback.
    // Full source ritual formulas include a 120-character wish and a 26-character name.
    const safe = clean(text, 320).normalize('NFKC').normalize('NFC').slice(0, 320); if (!safe) return;
    emit(id, 'speak', { text: safe });
  }
  function startCarpet(id, r) {
    if (r.carpetActive || !r.carpetQueue.length) return;
    const item = r.carpetQueue.shift(), epoch = r.epoch;
    const key = item.type === 'lantern' ? 'prayer' : item.type;
    if ((!item.gift && r.cfg.ritualGiftOnly?.[key]) || (item.type === 'lantern' && !r.cfg.lanternEnabled) || (item.type === 'fortune' && !r.cfg.fortuneEnabled)) { startCarpet(id, r); return; }
    r.carpetActive = { ...item, until: now() + 8000 };
    send(id, r, item.type, { ...r.carpetActive });
    schedule(() => { if (!current(id, r, epoch)) return; r.carpetActive = null; startCarpet(id, r); }, 8000);
  }
  function enqueueCarpet(id, r, item) {
    // A valid ritual keeps its speech even if the bounded visual queue evicts it.
    if (item.speech) { speak(id, r, item.user, item.speech); item.speech = ''; }
    // One active visitor + eight waiting. Gifts move ahead of ordinary requests.
    if (r.carpetQueue.length >= 8) {
      const index = r.carpetQueue.findIndex(x => !x.gift);
      if (index < 0) { if (!item.gift) return; r.carpetQueue.shift(); } else r.carpetQueue.splice(index, 1);
    }
    if (item.gift) { const index = r.carpetQueue.findIndex(x => !x.gift); if (index < 0) r.carpetQueue.push(item); else r.carpetQueue.splice(index, 0, item); }
    else r.carpetQueue.push(item);
    startCarpet(id, r);
  }
  function parseViewerComment(text, cfg) {
    if (isBlockedSpamOrToxic(text)) return null;
    const wish = sanitizeWishText(text); if (wish.length < 3) return null;
    const lower = fold(wish), has = key => cfg.keywords[key].some(k => lower.includes(fold(k)));
    if (has('fortune')) return cfg.fortuneEnabled && !cfg.ritualGiftOnly?.fortune ? { type: 'fortune', text: wish } : null;
    if (lower.includes('chuong')) return { type: 'bell', count: 1, text: wish };
    if (lower.includes('go mo') || lower.includes('tung kinh')) return { type: 'woodfish', count: 3, text: wish };
    if (has('incense')) return cfg.ritualGiftOnly?.incense ? null : { type: 'incense', count: 3, text: wish };
    const prayer = has('prayer') || ['mo phat', 'a di da', 'tai loc'].some(k => lower.includes(k));
    if (prayer) return cfg.lanternEnabled && !cfg.ritualGiftOnly?.prayer ? { type: 'lantern', text: wish } : null;
    return cfg.ritualGiftOnly?.incense ? null : { type: 'incense', count: 1, text: wish };
  }
  function ritualSpeech(user, item, fortune) {
    return fortune ? `Thí chủ ${user.name} vừa gieo được ${fortune.ttsSummary}`
      : item.type === 'bell' ? `Thí chủ ${user.name} thỉnh Đại Hồng Chung cầu nguyện: ${item.text}.`
      : item.type === 'lantern' ? `Lời cầu nguyện của thí chủ ${user.name}: ${item.text}. Nam mô A Di Đà Phật.`
      : item.type === 'incense' ? `Nam mô A Di Đà Phật. Cảm tạ thí chủ ${user.name} đã thành tâm thắp ${item.count} nén hương thơm. ${item.text}.` : '';
  }
  function onLike(id, cfg, user, count = 1) {
    if (!cfg.enabled || cfg.scene !== 'chanh-dien') return;
    const r = room(id); bindConfig(r, cfg); if (!cfg.likeRitual || isBlockedSpamOrToxic(user?.name)) return;
    const u = sanitize(user, cfg); if (!u.uid || now() - (r.likeUsers.get(u.uid) ?? -Infinity) < 3000) return;
    stamp(r.likeUsers, u.uid, now()); r.likePending = Math.min(1000000, r.likePending + Math.max(1, Math.min(1000000, Math.floor(Number(count) || 1))));
    if (r.likeTimer) return;
    const epoch = r.epoch, delay = Math.max(0, 1200 - (now() - r.likeAt));
    const flush = () => { if (!current(id, r, epoch)) return; r.likeTimer = false; if (!r.cfg.likeRitual) { r.likePending = 0; return; } const amount = r.likePending; r.likePending = 0; r.likeAt = now(); if (amount) send(id, r, 'woodfish', { count: amount }); };
    if (delay) { r.likeTimer = true; schedule(flush, delay); } else flush();
  }
  function onSocial(id, cfg, user, kind) {
    if (!cfg.enabled || cfg.scene !== 'chanh-dien' || !['follow', 'share'].includes(kind)) return;
    const r = room(id); bindConfig(r, cfg); if (!cfg.socialRitual || isBlockedSpamOrToxic(user?.name)) return;
    const u = sanitize(user, cfg), key = `${u.uid}:${kind}`; if (!u.uid || now() - (r.socialUsers.get(key) ?? -Infinity) < 60000) return;
    stamp(r.socialUsers, key, now()); send(id, r, 'bell', { user: u, kind });
  }
  function evict(id, r, w) { r.worshippers.delete(w.uid); r.cooldown.delete(w.uid); send(id, r, 'evict', { uid: w.uid }); }
  function sweep(id, r, cfg) {
    const t = now();
    if (t - r.lastSweep >= 30000) { r.lastSweep = t; for (const w of r.worshippers.values()) if (w.slot >= 3 && t - w.lastActive >= cfg.idleEvictMin * 60000) evict(id, r, w); }
    for (const w of [...r.worshippers.values()]) if (w.slot >= cfg.maxCharacters) evict(id, r, w);
  }
  function freeSlot(r, max) { const used = new Set([...r.worshippers.values()].map(w => w.slot)); for (let i = 3; i < max; i++) if (!used.has(i)) return i; return -1; }
  function outfit(uid) { let h = 2166136261; for (let i = 0; i < uid.length; i++) { h ^= uid.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 8; }
  function spawn(id, r, cfg, user, force) {
    let w = r.worshippers.get(user.uid);
    if (w) { const changed = w.name !== user.name || w.avatar !== user.avatar; Object.assign(w, user, { lastActive: now() }); if (changed) send(id, r, 'move', { uid: w.uid, slot: w.slot, worshipper: { ...w } }); return { w, created: false }; }
    if (!user.uid) return {};
    if (!force) { const t = now(); r.tokens = Math.min(2, r.tokens + Math.max(0, t - r.tokenAt) * 2 / 1000); r.tokenAt = t; if (r.tokens < 1) return {}; }
    let slot = freeSlot(r, cfg.maxCharacters);
    if (slot < 0) { const old = [...r.worshippers.values()].filter(x => x.slot >= 3).sort((a, b) => a.lastActive - b.lastActive)[0]; if (!old || (!force && now() - old.lastActive < 60000)) return {}; slot = old.slot; evict(id, r, old); }
    if (!force) r.tokens--;
    w = { ...user, outfit: outfit(user.uid), slot, lastActive: now(), topic: '', topicAt: 0 }; r.worshippers.set(user.uid, w); send(id, r, 'spawn', { worshipper: { ...w } }); return { w, created: true };
  }
  function wish(id, r, cfg, w, force, override) {
    if (!force && now() - r.lastWishAt < 8000) return;
    let index = Math.floor(Math.random() * cfg.wishTemplates.length); if (cfg.wishTemplates.length > 1 && index === r.lastTemplate) index = (index + 1) % cfg.wishTemplates.length;
    r.lastTemplate = index; r.lastWishAt = now(); const topic = w.topic && now() - w.topicAt <= 600000 ? w.topic : cfg.defaultTopic;
    const text = override === undefined ? cfg.wishTemplates[index].replace(/\{(name|topic|topic_lower)\}/g, (_, k) => k === 'name' ? w.name : k === 'topic' ? topic : topic.toLowerCase()) : override;
    r.wish = { name: w.name, text, at: now() }; send(id, r, 'wish', { wish: r.wish });
  }
  function rerank(id, r, cfg) {
    const top = ranking(r).slice(0, 3), ids = new Set(top.map(x => x.uid));
    for (const w of r.worshippers.values()) if (w.slot < 3 && !ids.has(w.uid)) { w.slot = -1; }
    for (let i = 0; i < top.length; i++) { let w = r.worshippers.get(top[i].uid); if (!w) { const made = spawn(id, r, cfg, top[i], true); w = made.w; } if (w && w.slot !== i) { w.slot = i; send(id, r, 'move', { uid: w.uid, slot: i }); } }
    for (const w of [...r.worshippers.values()]) if (w.slot === -1) { const slot = freeSlot(r, cfg.maxCharacters); if (slot < 0) evict(id, r, w); else { w.slot = slot; send(id, r, 'move', { uid: w.uid, slot }); } }
    send(id, r, 'rank', { top5: ranking(r).slice(0, 5), top6: ranking(r).slice(0, 6) });
  }
  function runRitual(id, r, cfg, item) {
    const active = { ...item, until: now() + cfg.ritualSeconds * 1000 }; r.active.push(active); send(id, r, 'ritual', { ritual: active });
    schedule(() => { if (rooms.get(id) !== r) return; const at = r.active.indexOf(active); if (at < 0) return; r.active.splice(at, 1); if (!r.cfg?.enabled || (r.cfg.scene || 'classic') !== 'classic') { r.queue.length = 0; return; } if (r.queue.length) runRitual(id, r, r.cfg, r.queue.shift()); }, cfg.ritualSeconds * 1000);
  }
  function onJoin(id, cfg, user) { if (!cfg.enabled) return; const r = room(id); bindConfig(r, cfg); sweep(id, r, cfg); const u = sanitize(user, cfg); if (!cfg.spawnOnJoin && !r.worshippers.has(u.uid)) return; const result = spawn(id, r, cfg, u, false); if (result.created) wish(id, r, cfg, result.w, false); }
  function onChat(id, cfg, user, text) { if (!cfg.enabled) return;
    if (cfg.scene === 'chanh-dien') {
      if (isBlockedSpamOrToxic(text) || !sanitizeWishText(text)) return;
      const r = room(id); bindConfig(r, cfg); sweep(id, r, cfg); const u = sanitize(user, cfg);
      let w = r.worshippers.get(u.uid), created = false; if (w || cfg.spawnOnChat) ({ w, created } = spawn(id, r, cfg, u, false));
      if (!w) return;
      if (created) wish(id, r, cfg, w, false);
      const topic = cfg.topics.find(x => x.keywords.some(k => fold(text).includes(fold(k))));
      if (topic) { w.topic = topic.label; w.topicAt = now(); }
      const parsed = parseViewerComment(text, cfg); if (!parsed || now() - (r.cooldown.get(u.uid) ?? -Infinity) < 4000) return;
      if (parsed.type === 'fortune' && now() - (r.fortuneUsers.get(u.uid) ?? -Infinity) < 60000) return;
      stamp(r.cooldown, u.uid, now());
      const fortune = parsed.type === 'fortune' ? FORTUNE_DECK[Math.floor(Math.random() * FORTUNE_DECK.length)] : undefined;
      if (fortune) stamp(r.fortuneUsers, u.uid, now());
      const speech = ritualSpeech(u, parsed, fortune);
      if (parsed.type === 'bell' || parsed.type === 'woodfish') {
        send(id, r, parsed.type, { uid: u.uid, user: u, count: parsed.count, text: parsed.text });
        if (speech) speak(id, r, u, speech);
      } else enqueueCarpet(id, r, { ...parsed, uid: u.uid, user: u, fortune, gift: false, speech });
      return;
    } const r = room(id); bindConfig(r, cfg); sweep(id, r, cfg); const u = sanitize(user, cfg); let w = r.worshippers.get(u.uid), created = false; if (w || cfg.spawnOnChat) ({ w, created } = spawn(id, r, cfg, u, false)); if (!w) return; if (created) wish(id, r, cfg, w, false); const folded = fold(clean(text, 200)); const topic = cfg.topics.find(x => x.keywords.some(k => folded.includes(fold(k)))); if (topic) { w.topic = topic.label; w.topicAt = now(); if (now() - (r.cooldown.get(w.uid) ?? -Infinity) >= 4000) { r.cooldown.set(w.uid, now()); send(id, r, 'pray', { uid: w.uid, topic: w.topic }); } } }
  function onGift(id, cfg, user, gift = {}) {
    if (!cfg.enabled) return; const r = room(id); bindConfig(r, cfg); sweep(id, r, cfg); const u = sanitize(user, cfg); if (!u.uid) return;
    let { w } = spawn(id, r, cfg, u, true); const count = Math.max(1, Math.min(1000000, Math.floor(Number(gift.count) || 1))), diamonds = Math.max(0, Math.min(1000000, Number(gift.diamonds) || 0));
    if (diamonds) { const m = r.merit.get(u.uid) || { ...u, merit: 0, order: r.merit.size }; Object.assign(m, u, { merit: m.merit + diamonds * count * MERIT_PER_DIAMOND, reachedAt: now() }); r.merit.set(u.uid, m); rerank(id, r, cfg); w = r.worshippers.get(u.uid) || w; }
    if (!w) return; const match = cfg.tamY.find(x => x.giftId && x.giftId === String(gift.giftId || '')); let bubble;
    if (match) { r.tamYCount[match.key] = (r.tamYCount[match.key] || 0) + count; send(id, r, 'tamY', { key: match.key, count: r.tamYCount[match.key] }); bubble = `${match.label.toUpperCase()} x${count}!`; }
    else bubble = `Dâng lễ ${(w.topic && now() - w.topicAt <= 600000 ? w.topic : cfg.defaultTopic).toUpperCase()} x${count}!`;
    // Replace only tokens in the template, once: donor text cannot inject another token.
    const topic = w.topic && now() - w.topicAt <= 600000 ? w.topic : cfg.defaultTopic;
    const blessing = match ? clean(match.wishTemplate.replace(/\{([^{}]*)\}/g, (_, key) => ({ name: w.name, gift: clean(gift.giftName || match.giftName, 100), count: String(count), topic })[key] ?? ''), 320) : undefined;
    if (cfg.scene === 'chanh-dien') {
      if (match) speak(id, r, u, blessing);
      const amount = diamonds * count, tier = amount >= cfg.giftTiers.grand ? 'grand' : amount >= cfg.giftTiers.medium ? 'medium' : 'small';
      send(id, r, 'offering', { uid: u.uid, user: u, tier, diamonds: amount, count, bubble });
      const key = ['incense', 'prayer', 'fortune'].find(k => cfg.ritualGifts?.[k]?.some(x => x.giftId === String(gift.giftId || '')));
      const type = key === 'prayer' ? 'lantern' : key || 'incense';
      if ((type !== 'lantern' || cfg.lanternEnabled) && (type !== 'fortune' || cfg.fortuneEnabled)) {
        const fortune = type === 'fortune' ? FORTUNE_DECK[Math.floor(Math.random() * FORTUNE_DECK.length)] : undefined;
        const item = { type, ...(key === 'incense' ? { count: 3 } : {}), uid: u.uid, user: u, text: bubble, gift: true, fortune };
        item.speech = match ? '' : key ? ritualSpeech(u, item, fortune) : `Cảm tạ ${u.name} đã dâng lễ ${amount} xu. Nguyện gia đình bình an, vạn sự cát tường.`;
        enqueueCarpet(id, r, item);
      }
      wish(id, r, cfg, w, true, blessing); return;
    }
    const item = { uid: w.uid, count, bubble }; if (r.active.length < 3) runRitual(id, r, cfg, item); else { const queued = r.queue.find(x => x.uid === w.uid); if (queued) { queued.count += count; queued.bubble = queued.bubble.replace(/x\d+!$/, `x${queued.count}!`); } else if (r.queue.length < 20) r.queue.push(item); }
    wish(id, r, cfg, w, true, blessing);
  }
  function snapshot(id, cfg) { const r = room(id); bindConfig(r, cfg); if (!cfg.enabled) r.queue.length = 0; else sweep(id, r, cfg); return { seq: r.seq, sessionStart: r.sessionStart, worshippers: [...r.worshippers.values()].map(x => ({ ...x })), top5: ranking(r).slice(0, 5).map(x => ({ ...x })), top6: ranking(r).slice(0, 6).map(x => ({ ...x })), carpetActive: r.carpetActive ? { ...r.carpetActive } : null, carpetQueue: r.carpetQueue.map(x => ({ uid: x.uid, type: x.type, gift: x.gift })), tamY: cfg.tamY.map(x => ({ key: x.key, label: x.label, giftImageUrl: x.giftImageUrl, count: r.tamYCount[x.key] || 0 })), wish: r.wish, rituals: r.active.map(x => ({ ...x })), view: Object.fromEntries(['scene', 'ttsEnabled', 'sfxEnabled', 'sfxVolume', 'hallSize', 'enabled', 'boardTitle', 'meritUnit', 'tickerText', 'showTicker', 'showTamY', 'showWish', 'showBoard', 'maxCharacters', 'characterScale'].map(k => [k, cfg[k]])) }; }
  function reset(id) { const old = room(id), r = create(old.seq); rooms.set(id, r); send(id, r, 'reset'); }
  function simulate(id, cfg, kind, opts = {}) { const uid = `sim:${clean(opts.uid || `${now()}:${Math.random()}`, 80)}`, user = { uid, name: clean(opts.name || 'Khách hành hương', 40), avatar: '' }; if (['incense', 'prayer', 'fortune', 'like', 'follow', 'share', 'grand'].includes(kind)) { if (cfg.scene !== 'chanh-dien') return; if (kind === 'like') onLike(id, cfg, user, 5); else if (kind === 'follow' || kind === 'share') onSocial(id, cfg, user, kind); else if (kind === 'grand') onGift(id, cfg, user, { count: 1, diamonds: cfg.giftTiers.grand }); else onChat(id, cfg, user, kind === 'incense' ? (cfg.keywords.incense[0] || 'thắp hương') : kind === 'fortune' ? (cfg.keywords.fortune[0] || 'xin xăm') : (cfg.keywords.prayer[0] || 'cầu') + ' bình an cho gia đình'); } else if (kind === 'crowd') { if (cfg.scene === 'chanh-dien') { if (!cfg.enabled) return; const r = room(id); bindConfig(r, cfg); sweep(id, r, cfg); for (let i = 0; i < 30; i++) spawn(id, r, cfg, sanitize({ ...user, uid: `${uid}:${i}`, name: `Khách ${i + 1}` }, cfg), true); return; } for (let i = 0; i < 30; i++) onJoin(id, cfg, { ...user, uid: `${uid}:${i}`, name: `Khách ${i + 1}` }); } else if (kind === 'join') onJoin(id, cfg, user); else if (kind === 'chat') onChat(id, cfg, user, opts.text || 'Cầu bình an'); else if (kind === 'gift' || kind === 'combo') onGift(id, cfg, user, { giftId: opts.giftId, count: kind === 'combo' ? 7 : 1, diamonds: 1 }); }
  return { onJoin, onChat, onGift, onLike, onSocial, snapshot, reset, simulate };
}
window.TempleLogic = { createTempleService, normalizeTempleConfig };
})();
