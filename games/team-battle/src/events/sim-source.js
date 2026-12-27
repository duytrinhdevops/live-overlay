// Nguồn sự kiện mô phỏng (chế độ B): bàn phím, nút bấm và tự động chơi.
import { TEAMS } from '../core/config.js';
import { normalizeEvent } from '../core/events.js';
import { DEFAULT_RULES, GIFT_ACTIONS, getCatalogEntry } from '../core/giftRules.js';
import { createRng } from '../core/rng.js';

const SIM_SEED = 0x51a7;

const SIM_NAME_NOUNS = [
  'Cá', 'Mèo', 'Gà', 'Vịt', 'Heo', 'Gấu', 'Thỏ', 'Sói', 'Rồng', 'Mực',
  'Tôm', 'Cua', 'Ếch', 'Nai', 'Khỉ', 'Voi', 'Hổ', 'Báo', 'Chim', 'Ong',
  'Bướm', 'Bún', 'Phở', 'Cháo', 'Xôi', 'Kem', 'Trà', 'Bánh', 'Kẹo', 'Xoài',
];

const SIM_NAME_TRAITS = [
  'Nhanh', 'Lười', 'Vui', 'Ngầu', 'Béo', 'Nhỏ', 'Tinh', 'Khéo', 'Ngoan', 'Quậy',
  'Ngáo', 'Mập', 'Gầy', 'Tí', 'Tèo', 'Bơ', 'Mơ', 'Lơ', 'Khờ', 'Hũ',
  'Sữa', 'Đường', 'Chanh', 'Muối', 'Cay', 'Ngọt', 'Thơm', 'Nóng', 'Mát', 'Lạnh',
];

const GIFT_NAMES = {
  1: 'Hoa hồng',
  5: 'Kẹo',
  20: 'Gấu bông',
  50: 'Siêu xe',
  100: 'Pháo hoa',
  300: 'Lâu đài',
  700: 'Vũ trụ',
};

const PANEL_ACTIONS = [
  { action: 'like', label: 'Thả tim' },
  { action: 'gift1', label: 'Hoa hồng 1' },
  { action: 'gift5', label: 'Kẹo 5' },
  { action: 'gift20', label: 'Gấu bông 20' },
  { action: 'gift50', label: 'Siêu xe 50' },
  { action: 'gift100', label: 'Pháo hoa 100' },
  { action: 'gift300', label: 'Lâu đài 300' },
  { action: 'gift700', label: 'Vũ trụ 700' },
  { action: 'follow', label: 'Theo dõi' },
];

const KEY_ACTIONS = {
  q: { team: 0, action: 'like' },
  p: { team: 1, action: 'like' },
  a: { team: 0, action: 'gift5' },
  l: { team: 1, action: 'gift5' },
  s: { team: 0, action: 'gift50' },
  k: { team: 1, action: 'gift50' },
  d: { team: 0, action: 'gift100' },
  j: { team: 1, action: 'gift100' },
  f: { team: 0, action: 'gift300' },
  h: { team: 1, action: 'gift300' },
  z: { team: 0, action: 'gift20' },
  m: { team: 1, action: 'gift20' },
  x: { team: 0, action: 'gift700' },
  n: { team: 1, action: 'gift700' },
};

const AUTO_ACTIONS = [
  { action: 'like', weight: 70 },
  { action: 'gift5', weight: 18 },
  { action: 'gift20', weight: 6 },
  { action: 'gift50', weight: 4 },
  { action: 'gift100', weight: 1.5 },
  { action: 'gift300', weight: 0.5 },
];

function applyStyles(element, styles) {
  if (!element || !element.style) return;
  for (const key of Object.keys(styles)) {
    element.style[key] = styles[key];
  }
}

function makeSimEvent(user, fields) {
  const userId = user && user.userId != null ? String(user.userId) : 'sim-user';
  const nickname = user && user.nickname != null ? String(user.nickname) : 'Ẩn danh';
  return normalizeEvent({ ...fields, userId, nickname });
}

export function createSimUsers(rng, perTeam = 30) {
  const source = rng && typeof rng.int === 'function' ? rng : createRng(SIM_SEED);
  const rawCount = Number(perTeam);
  const count = perTeam == null
    ? 30
    : (Number.isFinite(rawCount) ? Math.max(0, Math.floor(rawCount)) : 0);
  const users = [];
  const usedNames = new Set();

  function nextNickname() {
    let nickname = '';
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const noun = SIM_NAME_NOUNS[source.int(0, SIM_NAME_NOUNS.length - 1)];
      const trait = SIM_NAME_TRAITS[source.int(0, SIM_NAME_TRAITS.length - 1)];
      nickname = `${noun} ${trait}`;
      if (!usedNames.has(nickname)) break;
    }
    usedNames.add(nickname);
    return nickname;
  }

  for (let team = 0; team < TEAMS.length; team += 1) {
    const mark = team === 0 ? 'r' : 'b';
    for (let index = 1; index <= count; index += 1) {
      users.push({
        userId: `sim-${mark}-${index}`,
        nickname: nextNickname(),
        team,
      });
    }
  }

  return users;
}

export function buildSimEvent(user, action) {
  if (action === 'like') {
    return makeSimEvent(user, { type: 'like', likeCount: 5 });
  }
  if (action === 'follow') {
    return makeSimEvent(user, { type: 'follow' });
  }
  if (typeof action === 'string' && action.startsWith('gift')) {
    const coins = Number(action.slice(4));
    if (
      Number.isInteger(coins)
      && coins > 0
      && Object.prototype.hasOwnProperty.call(GIFT_NAMES, coins)
    ) {
      return makeSimEvent(user, {
        type: 'gift',
        giftName: GIFT_NAMES[coins],
        coins,
      });
    }
  }
  return null;
}

export function buildControlEvent(user, giftId) {
  const entry = getCatalogEntry(giftId);
  return makeSimEvent(user, {
    type: 'gift',
    giftId: entry ? entry.id : String(giftId ?? ''),
    giftName: entry ? entry.name : 'Quà',
    coins: entry ? entry.coins : 1,
  });
}

export function createSimSource(root, options = {}) {
  const rng = createRng(SIM_SEED);
  const users = createSimUsers(rng);
  const usersByTeam = [[], []];
  for (const user of users) {
    if (usersByTeam[user.team]) usersByTeam[user.team].push(user);
  }

  const listeners = new Set();
  const timers = new Set();
  let started = false;
  let autoOn = false;
  let autoTimer = null;
  let boundWindow = null;
  let panelElement = null;
  let autoButton = null;

  function onEvent(callback) {
    if (typeof callback !== 'function') return () => {};
    listeners.add(callback);
    return () => listeners.delete(callback);
  }

  function emit(event) {
    const normalized = normalizeEvent(event);
    if (!normalized) return;
    for (const callback of listeners) {
      callback(normalized);
    }
  }

  function scheduleTimer(delay, callback) {
    const timerId = setTimeout(() => {
      timers.delete(timerId);
      callback();
    }, delay);
    timers.add(timerId);
    return timerId;
  }

  function cancelTimer(timerId) {
    if (timerId == null) return null;
    timers.delete(timerId);
    clearTimeout(timerId);
    return null;
  }

  function randomUserForTeam(team) {
    const teamUsers = usersByTeam[team];
    if (!teamUsers || teamUsers.length === 0) return null;
    return teamUsers[rng.int(0, teamUsers.length - 1)];
  }

  function emitUserAction(team, action) {
    const user = randomUserForTeam(team);
    if (!user) return;
    const event = buildSimEvent(user, action);
    if (event) emit(event);
  }

  function findControlGiftId(action) {
    const getSettings = options && typeof options.getSettings === 'function'
      ? options.getSettings
      : null;
    const settings = getSettings ? getSettings() : null;
    const rules = settings && Array.isArray(settings.rules) ? settings.rules : DEFAULT_RULES;
    for (const rule of rules) {
      if (rule && rule.action === action && rule.giftId != null && String(rule.giftId).trim()) {
        return String(rule.giftId).trim();
      }
    }
    if (rules !== DEFAULT_RULES) {
      for (const rule of DEFAULT_RULES) {
        if (rule && rule.action === action && rule.giftId != null && String(rule.giftId).trim()) {
          return String(rule.giftId).trim();
        }
      }
    }
    return null;
  }

  function emitControlAction(action) {
    const giftId = findControlGiftId(action.id);
    if (!giftId) return;
    const team = action.kind === 'slow' ? 1 - action.team : action.team;
    const user = randomUserForTeam(team);
    if (!user) return;
    emit(buildControlEvent(user, giftId));
  }

  function pickAutoAction() {
    const roll = rng.next() * 100;
    let accumulated = 0;
    for (const entry of AUTO_ACTIONS) {
      accumulated += entry.weight;
      if (roll < accumulated) return entry.action;
    }
    return 'like';
  }

  function emitAutoEvent() {
    const team = rng.next() < 0.5 ? 0 : 1;
    emitUserAction(team, pickAutoAction());
  }

  function scheduleAuto() {
    autoTimer = cancelTimer(autoTimer);
    if (!autoOn) return;
    autoTimer = scheduleTimer(rng.int(120, 400), () => {
      autoTimer = null;
      if (!autoOn) return;
      emitAutoEvent();
      scheduleAuto();
    });
  }

  function updateAutoButton() {
    if (autoButton) autoButton.textContent = autoOn ? 'Tự động chạy (bật)' : 'Tự động chạy';
  }

  function toggleAuto() {
    autoOn = !autoOn;
    updateAutoButton();
    if (autoOn) scheduleAuto();
    else autoTimer = cancelTimer(autoTimer);
  }

  function onKeyDown(event) {
    if (!event) return;

    const target = event.target;
    if (target) {
      const tagName = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
      if (tagName === 'INPUT' || tagName === 'TEXTAREA' || target.isContentEditable === true) return;
    }

    const key = typeof event.key === 'string' ? event.key.toLowerCase() : '';
    const isSpace = key === ' ' || key === 'spacebar' || event.code === 'Space';
    if (isSpace) {
      if (event.repeat) return;
      if (typeof event.preventDefault === 'function') event.preventDefault();
      toggleAuto();
      return;
    }

    const binding = KEY_ACTIONS[key];
    if (!binding || !binding.action) return;
    if (event.repeat && key !== 'q' && key !== 'p') return;
    emitUserAction(binding.team, binding.action);
  }

  function makeButton(doc, label, onClick) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = label;
    applyStyles(button, {
      font: 'inherit',
      fontSize: '11px',
      padding: '4px 5px',
      border: '1px solid rgba(255,255,255,0.25)',
      borderRadius: '6px',
      background: 'rgba(255,255,255,0.08)',
      color: '#fff',
      cursor: 'pointer',
    });
    if (typeof button.addEventListener === 'function') {
      button.addEventListener('click', onClick);
    } else {
      button.onclick = onClick;
    }
    return button;
  }

  function buildPanel(doc) {
    const box = doc.createElement('div');
    applyStyles(box, {
      position: 'fixed',
      right: '12px',
      bottom: '12px',
      zIndex: '40',
      width: '320px',
      maxWidth: 'calc(100vw - 24px)',
      padding: '8px',
      boxSizing: 'border-box',
      background: 'rgba(16, 18, 28, 0.92)',
      border: '1px solid rgba(255,255,255,0.18)',
      borderRadius: '10px',
      color: '#fff',
      fontFamily: 'system-ui, sans-serif',
      fontSize: '11px',
    });

    const title = doc.createElement('div');
    title.textContent = 'Mô phỏng sự kiện';
    applyStyles(title, { fontWeight: '700', marginBottom: '6px' });
    box.appendChild(title);

    for (const team of [0, 1]) {
      const block = doc.createElement('div');
      const heading = doc.createElement('div');
      heading.textContent = `Phe ${TEAMS[team].name}`;
      applyStyles(heading, {
        color: TEAMS[team].css,
        fontWeight: '700',
        marginBottom: '3px',
      });
      block.appendChild(heading);

      const grid = doc.createElement('div');
      applyStyles(grid, {
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 1fr',
        gap: '4px',
        marginBottom: '6px',
      });
      for (const item of PANEL_ACTIONS) {
        const button = makeButton(doc, item.label, () => emitUserAction(team, item.action));
        applyStyles(button, { borderColor: TEAMS[team].css });
        grid.appendChild(button);
      }
      block.appendChild(grid);
      box.appendChild(block);
    }

    const controlTitle = doc.createElement('div');
    controlTitle.textContent = 'Quà điều khiển';
    applyStyles(controlTitle, { fontWeight: '700', marginBottom: '3px' });
    box.appendChild(controlTitle);

    const controlGrid = doc.createElement('div');
    applyStyles(controlGrid, {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: '4px',
      marginBottom: '6px',
    });
    for (const action of GIFT_ACTIONS) {
      const giftId = findControlGiftId(action.id);
      const label = giftId ? action.label : `${action.label} (chưa cài)`;
      const button = makeButton(doc, label, () => emitControlAction(action));
      controlGrid.appendChild(button);
    }
    box.appendChild(controlGrid);

    autoButton = makeButton(doc, 'Tự động chạy', toggleAuto);
    applyStyles(autoButton, {
      width: '100%',
      padding: '6px 8px',
      fontWeight: '700',
    });
    box.appendChild(autoButton);

    const note = doc.createElement('div');
    note.textContent = 'Phím: Q/P thả tim • A/L quà 5 • Z/M quà 20 • S/K quà 50 • D/J quà 100 • F/H quà 300 • X/N quà 700 • Space: tự động';
    applyStyles(note, {
      marginTop: '6px',
      opacity: '0.78',
      lineHeight: '1.35',
    });
    box.appendChild(note);

    return box;
  }

  function emitInitialChats() {
    for (let index = 0; index < users.length; index += 1) {
      const user = users[index];
      const text = user.team === 0 ? '1' : '2';
      // Rải chat chọn phe cách nhau 15ms để người mô phỏng có phe trước khi tương tác.
      scheduleTimer(index * 15, () => {
        emit({
          type: 'chat',
          userId: user.userId,
          nickname: user.nickname,
          text,
        });
      });
    }
  }

  function start() {
    if (started) return;
    started = true;

    const doc = root && root.ownerDocument
      ? root.ownerDocument
      : (typeof document !== 'undefined' ? document : null);
    const win = doc && doc.defaultView
      ? doc.defaultView
      : (typeof window !== 'undefined' ? window : null);

    if (doc && root && typeof root.appendChild === 'function' && typeof doc.createElement === 'function') {
      panelElement = buildPanel(doc);
      root.appendChild(panelElement);
    }

    if (win && typeof win.addEventListener === 'function') {
      win.addEventListener('keydown', onKeyDown);
      boundWindow = win;
    }

    emitInitialChats();
  }

  function stop() {
    started = false;
    autoOn = false;
    autoTimer = cancelTimer(autoTimer);

    for (const timerId of timers) {
      clearTimeout(timerId);
    }
    timers.clear();

    if (boundWindow && typeof boundWindow.removeEventListener === 'function') {
      boundWindow.removeEventListener('keydown', onKeyDown);
    }
    boundWindow = null;

    if (panelElement) {
      if (typeof panelElement.remove === 'function') {
        panelElement.remove();
      } else if (panelElement.parentNode && typeof panelElement.parentNode.removeChild === 'function') {
        panelElement.parentNode.removeChild(panelElement);
      } else if (root && typeof root.removeChild === 'function') {
        root.removeChild(panelElement);
      }
      panelElement = null;
    }
    autoButton = null;
  }

  return { onEvent, start, stop };
}
