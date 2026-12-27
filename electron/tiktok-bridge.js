// Cầu nối TikTok LIVE ở main process (chế độ A).
// Bám đúng tiktok-live-connector 2.6.0: lớp TikTokLiveConnection, sự kiện WebcastEvent
// (chat/like/gift/member/follow/share/social) và ControlEvent (error/disconnected).
// Payload thực tế là proto v3 (user.id/idStr/displayId/nickname, content, count,
// gift.name/diamondCount/type, repeatCount, repeatEnd); vẫn chấp nhận dạng cũ
// (userId/comment/likeCount/giftDetails) để chịu được khác biệt nhỏ và nguồn giả trong test.
import { normalizeEvent } from '../src/core/events.js';

const MAX_EVENTS_PER_SECOND = 200;

// Thông điệp tiếng Việt thân thiện; không lộ username/nickname hay nội dung lỗi thô.
const MESSAGES = {
  notLive: 'Không tìm thấy tài khoản TikTok hoặc tài khoản hiện không đang live. Hãy kiểm tra lại tên TikTok và thử lại.',
  blocked: 'Kết nối bị TikTok chặn hoặc ký yêu cầu thất bại. Vui lòng thử lại sau ít phút.',
  network: 'Mất mạng hoặc không kết nối được tới TikTok. Vui lòng kiểm tra Internet rồi thử lại.',
  unknown: 'Không thể kết nối TikTok LIVE. Vui lòng thử lại.',
  cancelled: 'Đã huỷ kết nối TikTok LIVE.',
  library: 'Không tải được thư viện kết nối TikTok LIVE.',
};

// Tên khớp đúng WebcastEvent / ControlEvent của thư viện 2.6.0.
const EVENT_CHAT = 'chat';
const EVENT_LIKE = 'like';
const EVENT_GIFT = 'gift';
const EVENT_MEMBER = 'member';
const EVENT_JOIN = 'join';
const EVENT_FOLLOW = 'follow';
const EVENT_SHARE = 'share';
const EVENT_SOCIAL = 'social';
const EVENT_ERROR = 'error';
const EVENT_DISCONNECTED = 'disconnected';

function asObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function pickFirst(...values) {
  for (const value of values) {
    if (value !== null && value !== undefined && value !== '') return value;
  }
  return undefined;
}

function toSafeString(value, fallback = '') {
  if (value === null || value === undefined) return fallback;
  try {
    return String(value);
  } catch (error) {
    return fallback;
  }
}

function toFiniteNumber(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'symbol') return fallback;
  let number;
  try {
    number = typeof value === 'number' ? value : Number(value);
  } catch (error) {
    return fallback;
  }
  return Number.isFinite(number) ? number : fallback;
}

// Lấy thông tin người gửi từ payload proto v3 (id/idStr/displayId) hoặc dạng cũ (userId/uniqueId).
function readUser(payload) {
  const raw = asObject(payload);
  const user = asObject(raw.user);
  const source = Object.keys(user).length > 0 ? user : raw;
  const userId = pickFirst(source.userId, source.id, source.idStr, source.uniqueId, source.displayId);
  const nickname = pickFirst(source.nickname, source.nickName);
  return {
    userId: toSafeString(userId, ''),
    nickname: toSafeString(nickname, ''),
  };
}

function mapChat(payload) {
  const raw = asObject(payload);
  return {
    type: 'chat',
    ...readUser(raw),
    text: toSafeString(pickFirst(raw.comment, raw.content), ''),
  };
}

function mapLike(payload) {
  const raw = asObject(payload);
  return {
    type: 'like',
    ...readUser(raw),
    likeCount: toFiniteNumber(pickFirst(raw.likeCount, raw.count), 1),
  };
}

function mapGift(payload) {
  const raw = asObject(payload);
  const details = asObject(raw.giftDetails);
  const gift = asObject(raw.gift);
  const giftType = toFiniteNumber(pickFirst(details.giftType, gift.type, raw.giftType), 0);
  const repeatEnd = raw.repeatEnd === true || raw.repeatEnd === 'true' || toFiniteNumber(raw.repeatEnd, 0) >= 1;
  // Quà streak (giftType === 1) chỉ phát lúc kết thúc chuỗi để không đếm trùng từng nhịp.
  if (giftType === 1 && !repeatEnd) return null;

  const repeatRaw = pickFirst(raw.repeatCount, raw.comboCount);
  const repeatCount = repeatRaw === undefined ? 1 : toFiniteNumber(repeatRaw, 1);
  const diamondCount = toFiniteNumber(pickFirst(details.diamondCount, gift.diamondCount, raw.diamondCount), 0);
  const giftName = pickFirst(details.giftName, gift.name, raw.giftName);
  return {
    type: 'gift',
    ...readUser(raw),
    giftName: toSafeString(giftName, ''),
    giftId: toSafeString(pickFirst(raw.giftId, details.id, gift.id, details.giftId), ''),
    coins: diamondCount * repeatCount,
  };
}

function mapJoin(payload) {
  return { type: 'join', ...readUser(payload) };
}

function mapSocial(type, payload) {
  return { type, ...readUser(payload) };
}

// Sự kiện 'social' của thư viện gộp cả follow/share; xác định loại theo nội dung thông điệp.
function classifySocial(payload) {
  const raw = asObject(payload);
  const common = asObject(raw.common);
  const displayText = asObject(common.displayText);
  const candidates = [
    displayText.key,
    displayText.displayType,
    raw.displayType,
    raw.action,
    raw.shareType,
    raw.type,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const text = candidate.toLowerCase();
    if (text.includes('follow')) return 'follow';
    if (text.includes('share')) return 'share';
  }
  if (raw.follow === true) return 'follow';
  if (raw.share === true) return 'share';
  return null;
}

// Gom mọi trường có thể chứa nội dung lỗi, kể cả payload { info, exception } của thư viện.
function collectErrorText(error) {
  const parts = [];
  const seen = new Set();

  function add(value) {
    if (value === null || value === undefined) return;
    if (typeof value === 'string') {
      parts.push(value);
      return;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      parts.push(String(value));
      return;
    }
    if (typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    if (typeof value.name === 'string') parts.push(value.name);
    if (typeof value.message === 'string') parts.push(value.message);
    if (typeof value.info === 'string') parts.push(value.info);
    if (typeof value.reason === 'string') parts.push(value.reason);
    if (typeof value.code === 'string' || typeof value.code === 'number') parts.push(String(value.code));
    add(value.exception);
    add(value.cause);
    const requestErrs = value.config && value.config.requestErrs;
    if (Array.isArray(requestErrs)) {
      for (const item of requestErrs) add(item);
    }
  }

  add(error);
  return parts.join(' ').toLowerCase();
}

function friendlyError(error) {
  const text = collectErrorText(error);
  if (!text) return MESSAGES.unknown;
  // Mã mạng rõ ràng phải xét trước để ENOTFOUND không bị hiểu nhầm là không tìm thấy tài khoản.
  if (/(enetunreach|econnrefused|econnreset|enotfound|ehostunreach|etimedout|eai_again|econnaborted|epipe|und_err|getaddrinfo|timeout|timed out)/.test(text)) {
    return MESSAGES.network;
  }
  if (/(useroffline|(?:user|streamer|creator|host).*offline|isn't online|is not online|not online|not live|isn't live|not currently live|invaliduniqueid|invalid unique|invalid.*(?:username|user|uniqueid)|missing.*uniqueid|uniqueid|could not find|user.*not found|user.*not exist|no such user|room not found|room.?info|no room|404|not found|không tìm thấy|khong tim thay|không.*live|khong.*live|không.*phát trực tiếp|khong.*phat truc tiep)/.test(text)) {
    return MESSAGES.notLive;
  }
  if (/(\bsign|signature|blocked|forbidden|403|rate.?limit|ratelimit|too many|premium|authenticat|cookie|unauthor|denied|captcha|chặn|bi chan|ký|thất bại|that bai)/.test(text)) {
    return MESSAGES.blocked;
  }
  if (/(network|fetch failed|socket|offline|mất mạng|mat mang|mất kết nối|mat ket noi|kết nối mạng|ket noi mang)/.test(text)) {
    return MESSAGES.network;
  }
  return MESSAGES.unknown;
}

async function defaultConnectionFactory(username) {
  // Tải lười: chế độ sim không cần nạp thư viện mạng khi khởi động ứng dụng.
  const library = await import('tiktok-live-connector');
  const Connection = library.TikTokLiveConnection;
  if (typeof Connection !== 'function') throw new Error(MESSAGES.library);
  return new Connection(username);
}

async function safeDisconnect(connection) {
  if (!connection || typeof connection.disconnect !== 'function') return;
  try {
    await connection.disconnect();
  } catch (error) {
    // Ngắt lỗi vẫn coi như đã đóng; không để UI kẹt ở trạng thái cũ.
  }
}

export function createTikTokBridge({ onEvent, onStatus, connectionFactory } = {}) {
  const emitEvent = typeof onEvent === 'function' ? onEvent : () => {};
  const emitStatus = typeof onStatus === 'function' ? onStatus : () => {};
  const createConnection = typeof connectionFactory === 'function' ? connectionFactory : defaultConnectionFactory;

  let current = null;
  let generation = 0;

  // Cửa sổ 1 giây; khi đủ 200 sự kiện thì ưu tiên giữ chat/gift/..., bỏ like trước.
  let windowStart = 0;
  let windowCount = 0;
  let windowLikes = 0;

  function status(state, message) {
    if (message === undefined) emitStatus({ state });
    else emitStatus({ state, message });
  }

  function allowEvent(type) {
    const now = Date.now();
    if (now - windowStart >= 1000) {
      windowStart = now;
      windowCount = 0;
      windowLikes = 0;
    }
    if (windowCount < MAX_EVENTS_PER_SECOND) {
      windowCount += 1;
      if (type === 'like') windowLikes += 1;
      return true;
    }
    if (type === 'like') return false;
    if (windowLikes > 0) {
      // Nhường suất của một like trong cửa sổ cho sự kiện quan trọng hơn.
      windowLikes -= 1;
      return true;
    }
    return false;
  }

  function deliver(rawEvent) {
    if (!rawEvent) return;
    const event = normalizeEvent(rawEvent);
    if (!event) return;
    if (!allowEvent(event.type)) return;
    emitEvent(event);
  }

  function attach(session) {
    const connection = session.connection;
    // Bỏ qua sự kiện của phiên cũ hoặc sau khi đã ngắt; lỗi dữ liệu không làm sập main process.
    const guard = (handler) => (payload) => {
      if (session.closed || current !== session) return;
      try {
        handler(payload);
      } catch (error) {
        // Dữ liệu bất thường từ TikTok bị bỏ qua.
      }
    };

    connection.on(EVENT_CHAT, guard((payload) => deliver(mapChat(payload))));
    connection.on(EVENT_LIKE, guard((payload) => deliver(mapLike(payload))));
    connection.on(EVENT_GIFT, guard((payload) => deliver(mapGift(payload))));
    connection.on(EVENT_MEMBER, guard((payload) => deliver(mapJoin(payload))));
    // Thư viện 2.x dùng 'member'; nghe thêm 'join' cho nguồn giả/phiên bản cũ.
    connection.on(EVENT_JOIN, guard((payload) => deliver(mapJoin(payload))));
    connection.on(EVENT_FOLLOW, guard((payload) => deliver(mapSocial('follow', payload))));
    connection.on(EVENT_SHARE, guard((payload) => deliver(mapSocial('share', payload))));
    connection.on(EVENT_SOCIAL, guard((payload) => {
      const type = classifySocial(payload);
      if (type) deliver(mapSocial(type, payload));
    }));
    connection.on(EVENT_ERROR, guard((payload) => {
      const message = friendlyError(payload);
      // Lỗi khi đang connect thường cũng làm connect() reject; tránh báo trùng cùng nội dung.
      if (session.lastErrorMessage === message && session.connecting) return;
      session.lastErrorMessage = message;
      status('error', message);
    }));
    connection.on(EVENT_DISCONNECTED, guard(() => {
      // Kết nối tự rớt hoặc stream kết thúc.
      session.closed = true;
      if (current === session) current = null;
      status('disconnected');
    }));
  }

  async function closeSession(session, reportDisconnected) {
    if (!session || session.closed) return;
    session.closed = true;
    if (current === session) current = null;
    await safeDisconnect(session.connection);
    if (reportDisconnected) status('disconnected');
  }

  async function connect(username) {
    const myGeneration = ++generation;
    // Có kết nối cũ thì ngắt trước để tránh hai luồng sự kiện chồng nhau.
    if (current) await closeSession(current, true);
    if (myGeneration !== generation) return { ok: false, error: MESSAGES.cancelled };

    status('connecting');

    let connection;
    try {
      connection = await createConnection(username);
      if (!connection || typeof connection.on !== 'function' || typeof connection.connect !== 'function') {
        throw new Error(MESSAGES.library);
      }
    } catch (error) {
      if (myGeneration !== generation) return { ok: false, error: MESSAGES.cancelled };
      const message = friendlyError(error);
      status('error', message);
      return { ok: false, error: message };
    }

    if (myGeneration !== generation) {
      await safeDisconnect(connection);
      return { ok: false, error: MESSAGES.cancelled };
    }

    const session = {
      connection,
      closed: false,
      connecting: true,
      lastErrorMessage: '',
    };
    current = session;

    try {
      attach(session);
    } catch (error) {
      current = null;
      session.closed = true;
      await safeDisconnect(connection);
      if (myGeneration !== generation) return { ok: false, error: MESSAGES.cancelled };
      const message = friendlyError(error);
      status('error', message);
      return { ok: false, error: message };
    }

    try {
      await connection.connect();
    } catch (error) {
      if (session.closed || current !== session) return { ok: false, error: MESSAGES.cancelled };
      session.closed = true;
      session.connecting = false;
      current = null;
      const message = friendlyError(error);
      if (session.lastErrorMessage !== message) status('error', message);
      return { ok: false, error: message };
    }

    if (session.closed || current !== session) return { ok: false, error: MESSAGES.cancelled };
    session.connecting = false;
    status('connected');
    return { ok: true };
  }

  async function disconnect() {
    generation += 1;
    const session = current;
    if (!session) return;
    await closeSession(session, true);
  }

  return { connect, disconnect };
}
