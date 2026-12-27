// HUD Đua bi: dựng DOM một lần, vẽ canvas 2D và chỉ ghi lại khi giá trị đổi.
import { MARBLE_COLORS, RACE } from '../config.js';

const PHASE_LABELS = {
  lobby: 'Sảnh chờ',
  countdown: 'Đếm ngược',
  racing: 'Đang lăn',
  finished: 'Kết quả',
};
const JOIN_TEXT = 'Bình luận bất kỳ để vào đường lăn!';
const WINS_TITLE = 'Được vinh danh nhiều nhất';
const CHAMPION_PREFIX = 'Vinh danh: ';
const BOARD_LIMIT = 8;
const FEED_LIMIT = 6;
const WINS_LIMIT = 5;
const PODIUM_SIZE = 3;
const GO_SECONDS = 1.2;
const BANNER_SECONDS = 2.2;
const URGENT_SECONDS = 10;
const MEDAL_CLASSES = ['mr__medal--1', 'mr__medal--2', 'mr__medal--3'];
const PROGRESS_WIDTH = 540;
const PROGRESS_HEIGHT = 28;
const PROGRESS_PADDING = 12;
const PROGRESS_LEADER_RADIUS = 5.5;
const PROGRESS_DOT_RADIUS = 3.5;

function makeElement(doc, tag, className, text) {
  const element = doc.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = String(text);
  return element;
}

function initHidden(element, hidden) {
  element.hidden = hidden;
  element.style.display = hidden ? 'none' : '';
  element.setAttribute('aria-hidden', hidden ? 'true' : 'false');
}

function setShown(element, shown, cache, key) {
  const next = Boolean(shown);
  if (cache[key] === next) return;
  cache[key] = next;
  element.hidden = !next;
  element.style.display = next ? '' : 'none';
  element.setAttribute('aria-hidden', next ? 'false' : 'true');
}

function writeText(element, value, cache, key) {
  const text = String(value);
  if (cache[key] === text) return;
  element.textContent = text;
  cache[key] = text;
}

function restartAnimation(element, className) {
  element.classList.remove(className);
  // Đọc chiều rộng để trình duyệt thật khởi động lại animation sau khi gỡ lớp.
  if (typeof element.offsetWidth === 'number') void element.offsetWidth;
  element.classList.add(className);
}

function feedIconFor(kind) {
  if (kind === 'gift') return '🎁';
  if (kind === 'join') return '➕';
  return '❤';
}

function formatClock(seconds) {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds)) : 0;
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

function clampPercent(value) {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 100) return 100;
  return value;
}

function percentFor(entry, trackLength) {
  if (!entry || typeof entry !== 'object') return 0;
  if (Number.isFinite(entry.pct)) return clampPercent(entry.pct);
  if (Number.isFinite(entry.percent)) return clampPercent(entry.percent);
  if (Number.isFinite(entry.progress)) {
    const raw = entry.progress <= 1 ? entry.progress * 100 : entry.progress;
    return clampPercent(raw);
  }
  if (Number.isFinite(entry.s)) {
    const length = trackLength > 0 ? trackLength : RACE.trackLength;
    return clampPercent((entry.s / length) * 100);
  }
  return 0;
}

function colorFor(entry) {
  if (entry && typeof entry.color === 'string' && entry.color) return entry.color;
  const raw = entry && Number.isFinite(entry.colorIndex) ? Math.trunc(entry.colorIndex) : 0;
  const size = MARBLE_COLORS.length;
  return MARBLE_COLORS[((raw % size) + size) % size];
}

function nameFor(entry, fallback = '') {
  if (entry === null || entry === undefined) return fallback;
  if (typeof entry !== 'object') return String(entry);
  if (entry.nickname !== null && entry.nickname !== undefined) return String(entry.nickname);
  if (entry.name !== null && entry.name !== undefined) return String(entry.name);
  if (entry.userId !== null && entry.userId !== undefined) return String(entry.userId);
  return fallback;
}

function readPodium(result) {
  if (Array.isArray(result)) return result.slice(0, PODIUM_SIZE);
  if (!result || typeof result !== 'object') return [];
  const keys = ['podium', 'top3', 'topThree', 'top', 'standings', 'results', 'racers'];
  for (let i = 0; i < keys.length; i += 1) {
    const value = result[keys[i]];
    if (Array.isArray(value)) return value.slice(0, PODIUM_SIZE);
  }
  const fallback = [];
  if (result.first !== null && result.first !== undefined) fallback.push(result.first);
  if (result.second !== null && result.second !== undefined) fallback.push(result.second);
  if (result.third !== null && result.third !== undefined) fallback.push(result.third);
  return fallback.slice(0, PODIUM_SIZE);
}

function readChampion(result, podium) {
  if (result && typeof result === 'object' && !Array.isArray(result)) {
    let candidate = result.champion;
    if (candidate === null || candidate === undefined) candidate = result.winner;
    if (candidate === null || candidate === undefined) candidate = result.win;
    if (candidate === null || candidate === undefined) candidate = result.winnerName;
    if (candidate === null || candidate === undefined) candidate = result.nickname;
    if (candidate === null || candidate === undefined) candidate = result.name;
    const name = nameFor(candidate);
    if (name) return name;
  }
  for (let i = 0; i < podium.length; i += 1) {
    const entry = podium[i];
    if (entry && (Number(entry.rank) === 1 || entry.finished === true)) return nameFor(entry);
  }
  return nameFor(podium[0]);
}

export function createHud(root, options = {}) {
  if (!root) throw new Error('createHud cần phần tử gốc');
  const doc = options.document || (typeof globalThis !== 'undefined' ? globalThis.document : null);
  if (!doc) throw new Error('createHud cần document');

  const container = makeElement(doc, 'div', 'mr');

  // Thanh trên cùng: pha, đồng hồ, vòng và số người chơi.
  const topEl = makeElement(doc, 'div', 'mr__top');
  const phaseEl = makeElement(doc, 'div', 'mr__phase', PHASE_LABELS.lobby);
  const timerEl = makeElement(doc, 'div', 'mr__timer', '00:00');
  const roundEl = makeElement(doc, 'div', 'mr__round', 'Vòng 1');
  const playersEl = makeElement(doc, 'div', 'mr__players', '0 người xem');
  topEl.appendChild(phaseEl);
  topEl.appendChild(timerEl);
  topEl.appendChild(roundEl);
  topEl.appendChild(playersEl);

  // Bảng xếp hạng top 8; các dòng được dựng lại khi dữ liệu đổi.
  const boardEl = makeElement(doc, 'div', 'mr__board');

  // Thanh tiến độ là chính canvas 2D để tiết kiệm lớp DOM.
  const progressEl = makeElement(doc, 'canvas', 'mr__progress');
  progressEl.width = PROGRESS_WIDTH;
  progressEl.height = PROGRESS_HEIGHT;
  progressEl.setAttribute('width', String(PROGRESS_WIDTH));
  progressEl.setAttribute('height', String(PROGRESS_HEIGHT));
  progressEl.setAttribute('aria-hidden', 'true');

  // Nhật ký tối đa 6 dòng, CSS tự làm mờ dần.
  const feedEl = makeElement(doc, 'div', 'mr__feed');

  const joinEl = makeElement(doc, 'div', 'mr__join', JOIN_TEXT);
  initHidden(joinEl, true);

  const countEl = makeElement(doc, 'div', 'mr__count', '0');
  initHidden(countEl, true);

  const countdownEl = makeElement(doc, 'div', 'mr__countdown', '');
  initHidden(countdownEl, true);

  const bannerEl = makeElement(doc, 'div', 'mr__banner', '');
  initHidden(bannerEl, true);

  const winsEl = makeElement(doc, 'div', 'mr__wins');
  const winsTitleEl = makeElement(doc, 'div', 'mr__wins-title', WINS_TITLE);
  winsEl.appendChild(winsTitleEl);
  initHidden(winsEl, true);

  // Bảng kết quả có sẵn 3 bục để tên luôn đi qua textContent.
  const resultEl = makeElement(doc, 'div', 'mr__result');
  const resultTitleEl = makeElement(doc, 'div', 'mr__result-title', PHASE_LABELS.finished);
  const championEl = makeElement(doc, 'div', 'mr__result-champion', `${CHAMPION_PREFIX}—`);
  const podiumEl = makeElement(doc, 'div', 'mr__podium');
  const podiumSlots = [];
  for (let i = 0; i < PODIUM_SIZE; i += 1) {
    const itemEl = makeElement(doc, 'div', 'mr__podium-item');
    const rankEl = makeElement(doc, 'span', 'mr__podium-rank', String(i + 1));
    const dotEl = makeElement(doc, 'span', 'mr__podium-dot');
    const nameEl = makeElement(doc, 'span', 'mr__podium-name', '');
    itemEl.dataset.rank = String(i + 1);
    itemEl.appendChild(rankEl);
    itemEl.appendChild(dotEl);
    itemEl.appendChild(nameEl);
    initHidden(itemEl, true);
    podiumEl.appendChild(itemEl);
    podiumSlots.push({ itemEl, rankEl, dotEl, nameEl });
  }
  resultEl.appendChild(resultTitleEl);
  resultEl.appendChild(podiumEl);
  resultEl.appendChild(championEl);
  initHidden(resultEl, true);

  container.appendChild(topEl);
  container.appendChild(boardEl);
  container.appendChild(progressEl);
  container.appendChild(feedEl);
  container.appendChild(joinEl);
  container.appendChild(countEl);
  container.appendChild(countdownEl);
  container.appendChild(bannerEl);
  container.appendChild(winsEl);
  container.appendChild(resultEl);
  root.appendChild(container);

  const cache = {
    phase: PHASE_LABELS.lobby,
    timer: '00:00',
    round: 'Vòng 1',
    players: '0 người xem',
    joinShown: false,
    countShown: false,
    countText: '0',
    rawPhase: 'lobby',
    countdownShown: false,
    countdownText: '',
    countdownGo: false,
    goRemaining: 0,
    timerUrgent: false,
    bannerShown: false,
    bannerRemaining: 0,
    winsShown: false,
    winsKey: null,
    boardKey: null,
    progressKey: null,
    resultShown: false,
    resultKey: null,
    resultChampion: `${CHAMPION_PREFIX}—`,
    podiumShown: [false, false, false],
    podiumRank: ['1', '2', '3'],
    podiumName: ['', '', ''],
    podiumColor: ['', '', ''],
  };

  function renderStandings(standings, trackLength) {
    const list = Array.isArray(standings) ? standings : [];
    const count = Math.min(list.length, BOARD_LIMIT);
    let key = `${trackLength}`;
    for (let i = 0; i < count; i += 1) {
      const entry = list[i] || {};
      const rankValue = Number(entry.rank);
      const rank = Number.isFinite(rankValue) && rankValue > 0 ? Math.floor(rankValue) : i + 1;
      const pct = percentFor(entry, trackLength);
      key += `\u001f${rank}\u001e${colorFor(entry)}\u001e${Math.round(pct)}\u001e${nameFor(entry)}`;
    }
    if (cache.boardKey === key) return;
    cache.boardKey = key;

    const rows = [];
    for (let i = 0; i < count; i += 1) {
      const entry = list[i] || {};
      const rankValue = Number(entry.rank);
      const rank = Number.isFinite(rankValue) && rankValue > 0 ? Math.floor(rankValue) : i + 1;
      const pct = Math.round(percentFor(entry, trackLength));
      const row = makeElement(doc, 'div', 'mr__board-row');
      const rankEl = makeElement(doc, 'span', 'mr__rank mr__medal', String(rank));
      if (rank >= 1 && rank <= PODIUM_SIZE) rankEl.classList.add(MEDAL_CLASSES[rank - 1]);
      const dotEl = makeElement(doc, 'span', 'mr__dot');
      dotEl.style.backgroundColor = colorFor(entry);
      const nameEl = makeElement(doc, 'span', 'mr__name', nameFor(entry));
      if (rank === 1) nameEl.appendChild(makeElement(doc, 'span', 'mr__crown', ''));
      const pctEl = makeElement(doc, 'span', 'mr__pct', `${pct}%`);
      row.appendChild(rankEl);
      row.appendChild(dotEl);
      row.appendChild(nameEl);
      row.appendChild(pctEl);
      rows.push(row);
    }
    boardEl.replaceChildren(...rows);
  }

  function drawProgress(standings, trackLength) {
    const list = Array.isArray(standings) ? standings : [];
    const count = Math.min(list.length, RACE.maxMarbles);
    let key = `${PROGRESS_WIDTH}\u001f${PROGRESS_HEIGHT}\u001f${trackLength}\u001f${count}`;
    for (let i = 0; i < count; i += 1) {
      const entry = list[i] || {};
      key += `\u001f${Math.round(percentFor(entry, trackLength) * 10)}\u001e${colorFor(entry)}`;
    }
    if (cache.progressKey === key) return;
    if (typeof progressEl.getContext !== 'function') return;
    const ctx = progressEl.getContext('2d');
    if (!ctx) return;
    cache.progressKey = key;

    const width = PROGRESS_WIDTH;
    const height = PROGRESS_HEIGHT;
    const midY = height / 2;
    const plotWidth = width - PROGRESS_PADDING * 2;

    if (typeof ctx.clearRect === 'function') ctx.clearRect(0, 0, width, height);
    if (typeof ctx.save === 'function') ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(159, 176, 200, 0.35)';
    if (typeof ctx.beginPath === 'function') {
      ctx.beginPath();
      if (typeof ctx.moveTo === 'function') ctx.moveTo(PROGRESS_PADDING, midY);
      if (typeof ctx.lineTo === 'function') ctx.lineTo(width - PROGRESS_PADDING, midY);
      if (typeof ctx.stroke === 'function') ctx.stroke();
    }

    // Vẽ bi thường trước, bi dẫn đầu sau để luôn nằm trên cùng.
    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = 0; i < count; i += 1) {
        const isLeader = i === 0;
        if (pass === 0 && isLeader) continue;
        if (pass === 1 && !isLeader) continue;
        const entry = list[i] || {};
        const pct = percentFor(entry, trackLength);
        const x = PROGRESS_PADDING + plotWidth * (pct / 100);
        const radius = isLeader ? PROGRESS_LEADER_RADIUS : PROGRESS_DOT_RADIUS;
        ctx.fillStyle = colorFor(entry);
        if (typeof ctx.beginPath === 'function') {
          ctx.beginPath();
          if (typeof ctx.arc === 'function') {
            ctx.arc(x, midY, radius, 0, Math.PI * 2);
          }
          if (typeof ctx.fill === 'function') ctx.fill();
          if (typeof ctx.closePath === 'function') ctx.closePath();
        }
      }
    }
    if (typeof ctx.restore === 'function') ctx.restore();
  }

  function renderWins(wins) {
    const list = Array.isArray(wins) ? wins : [];
    const count = Math.min(list.length, WINS_LIMIT);
    let key = `${count}`;
    for (let i = 0; i < count; i += 1) {
      const entry = list[i] || {};
      const rawWins = Number(entry.wins);
      const winsValue = Number.isFinite(rawWins) ? Math.max(0, Math.floor(rawWins)) : 0;
      key += `\u001f${nameFor(entry)}\u001e${winsValue}`;
    }
    if (cache.winsKey === key) return;
    cache.winsKey = key;

    const nodes = [winsTitleEl];
    for (let i = 0; i < count; i += 1) {
      const entry = list[i] || {};
      const rawWins = Number(entry.wins);
      const winsValue = Number.isFinite(rawWins) ? Math.max(0, Math.floor(rawWins)) : 0;
      const row = makeElement(doc, 'div', 'mr__wins-row');
      const rankEl = makeElement(doc, 'span', 'mr__wins-rank', String(i + 1));
      const nameEl = makeElement(doc, 'span', 'mr__wins-name', nameFor(entry));
      const countEl = makeElement(doc, 'span', 'mr__wins-count', String(winsValue));
      row.appendChild(rankEl);
      row.appendChild(nameEl);
      row.appendChild(countEl);
      nodes.push(row);
    }
    winsEl.replaceChildren(...nodes);
  }

  function hideCountdown() {
    if (cache.countdownGo) {
      countdownEl.classList.remove('mr__countdown--go');
      cache.countdownGo = false;
    }
    if (cache.countdownText !== '') {
      countdownEl.textContent = '';
      cache.countdownText = '';
    }
    setShown(countdownEl, false, cache, 'countdownShown');
    cache.goRemaining = 0;
  }

  function updateCountdown(phase, timer, frameDt, previousPhase) {
    const wasShown = cache.countdownShown;
    if (phase === 'countdown') {
      setShown(countdownEl, true, cache, 'countdownShown');
      if (cache.countdownGo) {
        countdownEl.classList.remove('mr__countdown--go');
        cache.countdownGo = false;
      }
      cache.goRemaining = 0;
      const text = String(Math.max(0, Math.ceil(timer)));
      if (!wasShown || cache.countdownText !== text) {
        cache.countdownText = text;
        countdownEl.textContent = text;
        restartAnimation(countdownEl, 'mr__countdown');
      }
      return;
    }
    if (phase === 'racing') {
      if (previousPhase !== 'racing') {
        if (cache.countdownGo) countdownEl.classList.remove('mr__countdown--go');
        cache.countdownGo = true;
        cache.goRemaining = GO_SECONDS;
        cache.countdownText = 'XUẤT PHÁT!';
        countdownEl.textContent = 'XUẤT PHÁT!';
        countdownEl.classList.add('mr__countdown--go');
        setShown(countdownEl, true, cache, 'countdownShown');
        restartAnimation(countdownEl, 'mr__countdown');
      } else if (cache.goRemaining > 0) {
        cache.goRemaining = Math.max(0, cache.goRemaining - frameDt);
      }
      if (cache.goRemaining <= 0) hideCountdown();
      return;
    }
    hideCountdown();
  }

  function update(state) {
    const value = state && typeof state === 'object' ? state : {};
    const phase = value.phase === null || value.phase === undefined ? 'lobby' : String(value.phase);
    const rawDt = arguments.length > 1 ? arguments[1] : value.dt;
    const parsedDt = Number(rawDt);
    const frameDt = Number.isFinite(parsedDt) && parsedDt > 0 ? parsedDt : 0;
    const previousPhase = cache.rawPhase;
    const rawTimer = Number(value.timer);
    const timer = Number.isFinite(rawTimer) ? rawTimer : 0;
    const rawRound = Number(value.round);
    const round = Number.isFinite(rawRound) && rawRound > 0 ? Math.floor(rawRound) : 1;
    const rawCount = Number(value.count);
    const count = Number.isFinite(rawCount) ? Math.max(0, Math.floor(rawCount)) : 0;

    writeText(phaseEl, PHASE_LABELS[phase] || phase, cache, 'phase');
    writeText(timerEl, formatClock(timer), cache, 'timer');
    writeText(roundEl, `Vòng ${round}`, cache, 'round');
    writeText(playersEl, `${count} người xem`, cache, 'players');

    let trackLength = Number(value.trackLength);
    if (!(trackLength > 0) && value.track && Number.isFinite(Number(value.track.length))) {
      trackLength = Number(value.track.length);
    }
    if (!(trackLength > 0)) trackLength = RACE.trackLength;

    renderStandings(value.standings, trackLength);
    drawProgress(value.standings, trackLength);

    const isLobby = phase === 'lobby';
    setShown(joinEl, isLobby, cache, 'joinShown');
    setShown(winsEl, isLobby, cache, 'winsShown');
    if (isLobby) renderWins(value.wins);

    const isCountdown = phase === 'countdown';
    setShown(countEl, isCountdown, cache, 'countShown');
    if (isCountdown) {
      const countdown = Math.max(0, Math.ceil(timer));
      writeText(countEl, String(countdown), cache, 'countText');
    }

    const urgent = phase === 'racing' && RACE.maxRaceSeconds - timer <= URGENT_SECONDS;
    if (cache.timerUrgent !== urgent) {
      cache.timerUrgent = urgent;
      if (urgent) timerEl.classList.add('is-urgent');
      else timerEl.classList.remove('is-urgent');
    }

    updateCountdown(phase, timer, frameDt, previousPhase);
    if (cache.bannerRemaining > 0) {
      cache.bannerRemaining = Math.max(0, cache.bannerRemaining - frameDt);
      if (cache.bannerRemaining <= 0) {
        cache.bannerRemaining = 0;
        setShown(bannerEl, false, cache, 'bannerShown');
      }
    }
    cache.rawPhase = phase;
  }

  function pushFeed(item) {
    if (item === null || item === undefined) return;
    const text = typeof item === 'object'
      ? (item.text === null || item.text === undefined ? '' : String(item.text))
      : String(item);
    if (!text) return;
    const kind = typeof item === 'object' && item.kind !== null && item.kind !== undefined
      ? String(item.kind)
      : '';
    const row = makeElement(doc, 'div', 'mr__feed-item');
    if (kind) row.dataset.kind = kind;
    row.textContent = text;
    const iconEl = makeElement(doc, 'span', 'mr__feed-icon', feedIconFor(kind));
    if (typeof row.insertBefore === 'function' && row.firstChild) row.insertBefore(iconEl, row.firstChild);
    else row.appendChild(iconEl);
    feedEl.appendChild(row);
    while (feedEl.children.length > FEED_LIMIT) {
      const oldest = feedEl.children[0];
      feedEl.removeChild(oldest);
    }
  }

  function showResult(result) {
    const podium = readPodium(result);
    const champion = readChampion(result, podium);
    let key = champion;
    for (let i = 0; i < PODIUM_SIZE; i += 1) {
      const entry = podium[i];
      key += `\u001f${entry ? nameFor(entry) : ''}\u001e${entry ? colorFor(entry) : ''}`;
    }
    const wasShown = cache.resultShown;
    setShown(resultEl, true, cache, 'resultShown');
    if (wasShown && cache.resultKey === key) return;
    cache.resultKey = key;

    writeText(championEl, `${CHAMPION_PREFIX}${champion || '—'}`, cache, 'resultChampion');
    for (let i = 0; i < PODIUM_SIZE; i += 1) {
      const slot = podiumSlots[i];
      const entry = podium[i];
      setShown(slot.itemEl, Boolean(entry), cache, `podiumShown${i}`);
      if (!entry) continue;
      const rawRank = Number(entry.rank);
      const rank = Number.isFinite(rawRank) && rawRank > 0 ? Math.floor(rawRank) : i + 1;
      writeText(slot.rankEl, String(rank), cache, `podiumRank${i}`);
      writeText(slot.nameEl, nameFor(entry), cache, `podiumName${i}`);
      slot.itemEl.dataset.rank = String(rank);
      const color = colorFor(entry);
      if (cache.podiumColor[i] !== color) {
        cache.podiumColor[i] = color;
        slot.dotEl.style.backgroundColor = color;
      }
    }
  }

  function hideResult() {
    setShown(resultEl, false, cache, 'resultShown');
  }

  function flash(text, kind = 'info') {
    const label = text === null || text === undefined ? '' : String(text);
    const type = kind === null || kind === undefined ? 'info' : String(kind);
    bannerEl.classList.remove('mr__banner--gift');
    bannerEl.classList.remove('mr__banner--storm');
    if (type === 'gift') bannerEl.classList.add('mr__banner--gift');
    else if (type === 'storm') bannerEl.classList.add('mr__banner--storm');
    bannerEl.textContent = label;
    setShown(bannerEl, true, cache, 'bannerShown');
    restartAnimation(bannerEl, 'mr__banner');
    cache.bannerRemaining = BANNER_SECONDS;
  }

  function destroy() {
    if (container.parentNode) {
      container.parentNode.removeChild(container);
    } else if (typeof container.remove === 'function') {
      container.remove();
    }
  }

  return { update, pushFeed, showResult, hideResult, flash, destroy };
}
