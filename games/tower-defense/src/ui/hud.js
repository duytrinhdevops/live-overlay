// HUD overlay cho Thủ thành; game nạp hud.css riêng, module này không import CSS để test Node thuần.
const BOARD_MAX = 5;
const FEED_MAX = 6;
const BOSS_MS = 3000;
const BANNER_SECONDS = 2.4;
const HELP_MS = 12000;
const MEDAL_CLASSES = ['td__medal--1', 'td__medal--2', 'td__medal--3'];
const HELP_TEXT = 'Bình luận: cung · pháo · băng để đặt trụ. Thả tim để trụ bắn nhanh. Quà để nâng cấp, đóng băng, gọi nhân vật lớn!';
const EMPTY_STATE = {};
const EMPTY_ROW = {};

function defaultNow() {
  if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function toNumber(value, fallback) {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function toCount(value) {
  return Math.max(0, Math.floor(toNumber(value, 0)));
}

function readText(value) {
  return value == null ? '' : String(value);
}

function feedIcon(kind) {
  if (kind === 'tower') return '🏹';
  if (kind === 'boss') return '👑';
  return '🎁';
}

function bannerClass(kind) {
  if (kind === 'boss') return 'td__banner--boss';
  if (kind === 'over') return 'td__banner--over';
  return 'td__banner--wave';
}

function formatBossMessage(item) {
  const explicitName = item.name != null ? item.name : item.nickname;
  if (explicitName != null && String(explicitName).trim()) {
    return `NHÂN VẬT LỚN của ${String(explicitName).trim()}!`;
  }
  const raw = item.text == null ? '' : String(item.text).trim();
  if (!raw) return 'BOSS!';
  const prefixed = raw.match(/^BOSS\s+của\s+(.+?)[!！]*$/i);
  if (prefixed) return `NHÂN VẬT LỚN của ${prefixed[1].trim()}!`;
  const called = raw.match(/^(.+?)\s+gọi\s+Boss(?:\s+khổng\s+lồ)?[!！.]*$/i);
  if (called) return `NHÂN VẬT LỚN của ${called[1].trim()}!`;
  const cleaned = raw.replace(/[!！]+$/, '').trim();
  return cleaned ? `NHÂN VẬT LỚN của ${cleaned}!` : 'NHÂN VẬT LỚN!';
}

export function createHud(root, options = {}) {
  if (!root) throw new Error('createHud cần phần tử gốc');
  const doc = options.document
    || root.ownerDocument
    || (typeof document !== 'undefined' ? document : null);
  if (!doc) throw new Error('createHud thiếu document');

  const timeSource = typeof options.now === 'function' ? options.now : defaultNow;
  function readNow() {
    const value = Number(timeSource());
    return Number.isFinite(value) ? value : defaultNow();
  }

  if (root.classList && typeof root.classList.add === 'function') {
    root.classList.add('td');
  } else {
    const current = root.className == null ? '' : String(root.className);
    root.className = current ? `${current} td` : 'td';
  }

  function makeElement(tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  const topEl = makeElement('div', 'td__top');
  const waveEl = makeElement('span', 'td__wave', 'Lượt 0');
  const timerEl = makeElement('span', 'td__timer td__hidden');
  timerEl.style.display = 'none';
  timerEl.hidden = true;
  const baseEl = makeElement('div', 'td__base td__hp');
  const baseFillEl = makeElement('div', 'td__base-fill');
  const baseTextEl = makeElement('span', 'td__base-text');
  baseEl.appendChild(baseFillEl);
  baseEl.appendChild(baseTextEl);
  topEl.appendChild(waveEl);
  topEl.appendChild(timerEl);
  topEl.appendChild(baseEl);

  const boardEl = makeElement('div', 'td__board');
  const boardTitleEl = makeElement('div', 'td__board-title', 'Top người xem');
  const boardRowsEl = makeElement('div', 'td__board-rows');
  boardEl.appendChild(boardTitleEl);
  boardEl.appendChild(boardRowsEl);

  const helpEl = makeElement('div', 'td__help', HELP_TEXT);

  const feedEl = makeElement('div', 'td__feed');
  feedEl.setAttribute('aria-live', 'polite');

  const bossEl = makeElement('div', 'td__boss td__hidden');
  bossEl.style.display = 'none';
  bossEl.hidden = true;

  const overEl = makeElement('div', 'td__over td__hidden');
  const overTextEl = makeElement('div', 'td__over-text');
  overEl.appendChild(overTextEl);
  overEl.style.display = 'none';
  overEl.hidden = true;

  root.appendChild(topEl);
  root.appendChild(boardEl);
  root.appendChild(helpEl);
  root.appendChild(feedEl);
  root.appendChild(bossEl);
  root.appendChild(overEl);

  const visibility = { timer: false, boss: false, over: false, help: true, banner: false };
  let destroyed = false;
  let shownWave = 0;
  let timerSeconds = -1;
  let shownBaseHp = -1;
  let shownBaseMax = -1;
  let basePercent = -1;
  let baseLow = false;
  let bossText = '';
  let overWave = -1;
  let overBest = -1;
  let lastKnownWave = 0;
  let lastKnownBest = 0;
  const boardRows = [];
  const helpUntil = readNow() + HELP_MS;
  let bossUntil = 0;
  let bannerEl = null;
  let bannerElapsed = 0;

  function setVisible(node, key, visible, displayMode = true) {
    if (visibility[key] === visible) return;
    visibility[key] = visible;
    if (visible) {
      node.classList.remove('td__hidden');
      if (displayMode) {
        node.style.display = '';
        node.hidden = false;
      }
    } else {
      node.classList.add('td__hidden');
      if (displayMode) {
        node.style.display = 'none';
        node.hidden = true;
      }
    }
  }

  function expireTimers(tickNow) {
    if (visibility.boss && bossUntil > 0 && tickNow >= bossUntil) {
      setVisible(bossEl, 'boss', false);
    }
    if (visibility.help && tickNow >= helpUntil) {
      setVisible(helpEl, 'help', false, false);
    }
  }

  function syncBoard(source) {
    const count = Array.isArray(source) ? Math.min(source.length, BOARD_MAX) : 0;
    while (boardRows.length > count) {
      const removed = boardRows.pop();
      boardRowsEl.removeChild(removed.el);
    }
    for (let i = 0; i < count; i += 1) {
      const row = source[i] || EMPTY_ROW;
      let ui = boardRows[i];
      if (!ui) {
        const medalEl = makeElement('span', 'td__medal', String(i + 1));
        if (i < MEDAL_CLASSES.length) medalEl.classList.add(MEDAL_CLASSES[i]);
        ui = {
          el: makeElement('div', 'td__board-row'),
          medalEl,
          nameEl: makeElement('span', 'td__board-name'),
          killsEl: makeElement('span', 'td__board-kills'),
          name: null,
          kills: null,
        };
        ui.el.appendChild(ui.medalEl);
        ui.el.appendChild(ui.nameEl);
        ui.el.appendChild(ui.killsEl);
        boardRowsEl.appendChild(ui.el);
        boardRows.push(ui);
      }
      const rawName = row.name != null ? row.name : (row.nickname != null ? row.nickname : row.ownerName);
      const nextName = readText(rawName);
      if (ui.name !== nextName) {
        ui.nameEl.textContent = nextName;
        ui.name = nextName;
      }
      const nextKills = toCount(row.kills != null ? row.kills : row.score);
      if (ui.kills !== nextKills) {
        ui.killsEl.textContent = String(nextKills);
        ui.kills = nextKills;
      }
    }
  }

  function update(state, dt) {
    if (destroyed) return;
    const tickNow = readNow();
    expireTimers(tickNow);
    let delta = dt;
    if (delta === undefined && state && typeof state === 'object' && state.dt != null) {
      delta = state.dt;
    }
    const deltaSeconds = Math.max(0, toNumber(delta, 0));
    if (visibility.banner && bannerEl) {
      bannerElapsed += deltaSeconds;
      if (bannerElapsed >= BANNER_SECONDS - 1e-9) {
        setVisible(bannerEl, 'banner', false);
        bannerElapsed = 0;
      }
    }
    const current = state && typeof state === 'object' ? state : EMPTY_STATE;

    const wave = toCount(current.wave);
    lastKnownWave = wave;
    if (wave !== shownWave) {
      waveEl.textContent = `Lượt ${wave}`;
      shownWave = wave;
    }

    if (current.waveActive) {
      setVisible(timerEl, 'timer', false);
    } else {
      setVisible(timerEl, 'timer', true);
      const seconds = Math.max(0, Math.ceil(toNumber(current.timer, 0)));
      if (seconds !== timerSeconds) {
        timerEl.textContent = `Nghỉ ${seconds}s`;
        timerSeconds = seconds;
      }
    }

    const rawHp = Math.max(0, toNumber(current.baseHp, 0));
    const rawMax = Math.max(0, toNumber(current.baseMax, 0));
    const hpShown = Math.ceil(rawHp);
    const maxShown = Math.ceil(rawMax);
    if (hpShown !== shownBaseHp || maxShown !== shownBaseMax) {
      baseTextEl.textContent = `${hpShown}/${maxShown}`;
      shownBaseHp = hpShown;
      shownBaseMax = maxShown;
    }
    const ratio = rawMax > 0 ? Math.min(1, Math.max(0, rawHp / rawMax)) : 0;
    const percent = Math.round(ratio * 1000) / 10;
    if (percent !== basePercent) {
      baseFillEl.style.width = `${percent}%`;
      basePercent = percent;
    }
    const isLow = rawMax > 0 && ratio < 0.3;
    if (isLow !== baseLow) {
      baseLow = isLow;
      if (isLow) baseEl.classList.add('is-low');
      else baseEl.classList.remove('is-low');
    }

    syncBoard(current.leaderboard);
    if (current.best != null) lastKnownBest = toCount(current.best);
  }

  function banner(text, kind = 'wave') {
    if (destroyed) return;
    const message = readText(text);
    const rawKind = kind == null ? 'wave' : String(kind).trim().toLowerCase();
    const resolvedKind = rawKind === 'boss' || rawKind === 'over' ? rawKind : 'wave';
    if (bannerEl) {
      if (bannerEl.parentNode && typeof bannerEl.parentNode.removeChild === 'function') {
        bannerEl.parentNode.removeChild(bannerEl);
      } else if (typeof bannerEl.remove === 'function') {
        bannerEl.remove();
      }
    }
    bannerEl = makeElement('div', 'td__banner td__hidden');
    bannerEl.style.display = 'none';
    bannerEl.hidden = true;
    bannerEl.classList.add(bannerClass(resolvedKind));
    bannerEl.textContent = message;
    root.appendChild(bannerEl);
    bannerElapsed = 0;
    visibility.banner = false;
    setVisible(bannerEl, 'banner', true);
  }

  function pushFeed(item) {
    if (destroyed) return;
    const tickNow = readNow();
    expireTimers(tickNow);
    const source = item && typeof item === 'object' ? item : { text: item };
    const kind = source.kind == null ? '' : String(source.kind).trim();
    const normalizedKind = kind.toLowerCase();
    const isBoss = normalizedKind === 'boss';
    const rawText = source.text == null ? '' : String(source.text);
    const bossMessage = isBoss ? formatBossMessage(source) : '';
    const text = rawText || (isBoss ? bossMessage : '');
    if (!text) return;

    if (isBoss) {
      if (bossText !== bossMessage) {
        bossEl.textContent = bossMessage;
        bossText = bossMessage;
      }
      bossUntil = tickNow + BOSS_MS;
      setVisible(bossEl, 'boss', true);
    }

    const itemEl = makeElement('div', 'td__feed-item');
    itemEl.appendChild(makeElement('span', 'td__feed-icon', feedIcon(normalizedKind)));
    itemEl.appendChild(makeElement('span', null, text));
    if (normalizedKind) itemEl.dataset.kind = normalizedKind;
    feedEl.appendChild(itemEl);
    while (feedEl.children.length > FEED_MAX) {
      feedEl.removeChild(feedEl.children[0]);
    }
  }

  function showOver(info) {
    if (destroyed) return;
    const source = info && typeof info === 'object' ? info : EMPTY_STATE;
    const result = source.result && typeof source.result === 'object' ? source.result : source;
    let waveValue = typeof info === 'number' ? info : null;
    if (waveValue == null) {
      if (result.wave != null) waveValue = result.wave;
      else if (result.round != null) waveValue = result.round;
      else if (result.reachedWave != null) waveValue = result.reachedWave;
      else if (result.waveReached != null) waveValue = result.waveReached;
      else if (source.wave != null) waveValue = source.wave;
      else waveValue = lastKnownWave;
    }
    let bestValue = result.best != null ? result.best : null;
    if (bestValue == null) {
      if (result.record != null) bestValue = result.record;
      else if (result.bestWave != null) bestValue = result.bestWave;
      else if (result.highScore != null) bestValue = result.highScore;
      else if (source.best != null) bestValue = source.best;
      else if (source.record != null) bestValue = source.record;
      else bestValue = lastKnownBest;
    }
    const wave = toCount(waveValue);
    const best = toCount(bestValue);
    if (wave !== overWave || best !== overBest) {
      overTextEl.textContent = `Kết thúc lượt ${wave} — Mốc cao nhất: ${best}`;
      overWave = wave;
      overBest = best;
    }
    setVisible(overEl, 'over', true);
  }

  function hideOver() {
    if (destroyed) return;
    setVisible(overEl, 'over', false);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    const nodes = [topEl, boardEl, helpEl, feedEl, bossEl, overEl];
    for (const node of nodes) {
      if (node.parentNode === root && typeof root.removeChild === 'function') {
        root.removeChild(node);
      } else if (typeof node.remove === 'function') {
        node.remove();
      }
    }
    if (bannerEl) {
      if (bannerEl.parentNode === root && typeof root.removeChild === 'function') {
        root.removeChild(bannerEl);
      } else if (typeof bannerEl.remove === 'function') {
        bannerEl.remove();
      }
      bannerEl = null;
    }
    if (root.classList && typeof root.classList.remove === 'function') {
      root.classList.remove('td');
    } else {
      const next = String(root.className == null ? '' : root.className)
        .split(/\s+/)
        .filter((token) => token && token !== 'td')
        .join(' ');
      root.className = next;
    }
  }

  return { update, pushFeed, banner, showOver, hideOver, destroy };
}
