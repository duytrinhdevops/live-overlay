// Nguồn sự kiện mô phỏng dùng chung: bảng nút, tự động chơi và phím Space.
import { createRng } from './rng.js';
import { normalizeEvent } from './events.js';

const SIM_NOUNS = ['Ong', 'Bướm', 'Bún', 'Ếch', 'Xôi', 'Bánh', 'Sói', 'Mèo', 'Gà', 'Cún', 'Khỉ', 'Thỏ'];
const SIM_TRAITS = ['Muối', 'Gầy', 'Béo', 'Khéo', 'Thơm', 'Hũ', 'Cay', 'Ngáo', 'Sữa', 'Nóng', 'Vui', 'Nhanh'];
const DEFAULT_USER_COUNT = 40;
const DEFAULT_SEED = 7;
const DEFAULT_AUTO_INTERVAL_MS = 500;
const DEFAULT_GROUP_TITLE = 'Hành động';
const DEFAULT_TITLE = 'Mô phỏng sự kiện';
const AUTO_LABEL = 'Tự động chạy';
const AUTO_ON_CLASS = 'ss__auto--on';
const HINT_TEXT = 'Phím Space: tự động chạy';

export function createSimUsers(rng, count = DEFAULT_USER_COUNT) {
  const source = rng && typeof rng.int === 'function' ? rng : createRng(DEFAULT_SEED);
  const rawCount = count == null ? DEFAULT_USER_COUNT : Number(count);
  const total = Number.isFinite(rawCount) ? Math.max(0, Math.floor(rawCount)) : 0;
  const pairPool = [];
  for (const noun of SIM_NOUNS) {
    for (const trait of SIM_TRAITS) {
      pairPool.push(`${noun} ${trait}`);
    }
  }

  // Chọn không lặp từ toàn bộ cặp tên để bảo đảm không trùng dù số lượng lớn.
  const users = [];
  const limit = Math.min(total, pairPool.length);
  for (let index = 0; index < limit; index += 1) {
    const pickIndex = source.int(index, pairPool.length - 1);
    const nickname = pairPool[pickIndex];
    pairPool[pickIndex] = pairPool[index];
    pairPool[index] = nickname;
    users.push({ userId: `sim-${index + 1}`, nickname });
  }

  // Vượt quá 144 cặp thì thêm hậu tố để vẫn duy nhất.
  for (let index = limit; index < total; index += 1) {
    const base = pairPool[index % pairPool.length];
    const suffix = Math.floor(index / pairPool.length) + 1;
    users.push({ userId: `sim-${index + 1}`, nickname: `${base} ${suffix}` });
  }

  return users;
}

export function createSimSource(root, options = {}) {
  const config = options || {};
  const rng = createRng(config.seed == null ? DEFAULT_SEED : config.seed);
  const users = createSimUsers(
    rng,
    config.userCount == null ? DEFAULT_USER_COUNT : config.userCount,
  );
  const actions = Array.isArray(config.actions)
    ? config.actions.filter((action) => action && typeof action === 'object')
    : [];
  const title = config.title == null ? DEFAULT_TITLE : String(config.title);
  const autoIntervalMs = config.autoIntervalMs == null
    ? DEFAULT_AUTO_INTERVAL_MS
    : config.autoIntervalMs;
  const timerApi = config.timers || globalThis;

  const weightedActions = [];
  let totalWeight = 0;
  for (const action of actions) {
    const weight = Number(action.weight);
    if (Number.isFinite(weight) && weight > 0) {
      weightedActions.push({ action, weight });
      totalWeight += weight;
    }
  }

  const eventListeners = new Set();
  const statusListeners = new Set();
  let started = false;
  let panel = null;
  let autoButton = null;
  let autoOn = false;
  let autoTimer = null;
  let boundDocument = null;

  function onEvent(callback) {
    if (typeof callback !== 'function') return () => {};
    eventListeners.add(callback);
    return () => eventListeners.delete(callback);
  }

  function onStatus(callback) {
    if (typeof callback !== 'function') return () => {};
    statusListeners.add(callback);
    return () => statusListeners.delete(callback);
  }

  function emitEvent(raw, user) {
    if (raw === null || raw === undefined) return;
    if (typeof raw !== 'object' || Array.isArray(raw)) return;
    const event = normalizeEvent({
      ...raw,
      userId: raw.userId == null ? user.userId : raw.userId,
      nickname: raw.nickname == null ? user.nickname : raw.nickname,
    });
    if (!event) return;
    for (const callback of eventListeners) callback(event);
  }

  function emitAction(action) {
    if (!started || !action || typeof action.build !== 'function' || users.length === 0) return;
    const user = rng.pick(users);
    if (!user) return;
    const raw = action.build(user, rng);
    emitEvent(raw, user);
  }

  function pickAutoAction() {
    if (weightedActions.length === 0) return null;
    let roll = rng.next() * totalWeight;
    for (const entry of weightedActions) {
      roll -= entry.weight;
      if (roll < 0) return entry.action;
    }
    return weightedActions[weightedActions.length - 1].action;
  }

  function updateAutoButton() {
    if (!autoButton || !autoButton.classList) return;
    if (autoOn) autoButton.classList.add(AUTO_ON_CLASS);
    else autoButton.classList.remove(AUTO_ON_CLASS);
  }

  function stopAutoTimer() {
    if (autoTimer == null) return;
    if (typeof timerApi.clearInterval === 'function') timerApi.clearInterval(autoTimer);
    autoTimer = null;
  }

  function startAutoTimer() {
    if (typeof timerApi.setInterval !== 'function') return;
    stopAutoTimer();
    autoTimer = timerApi.setInterval(() => {
      if (!started || !autoOn) return;
      const action = pickAutoAction();
      if (action) emitAction(action);
    }, autoIntervalMs);
  }

  function toggleAuto() {
    if (!started) return;
    autoOn = !autoOn;
    updateAutoButton();
    if (autoOn) startAutoTimer();
    else stopAutoTimer();
  }

  function isTypingTarget(target) {
    if (!target) return false;
    const rawTag = typeof target.tagName === 'string' ? target.tagName : target.nodeName;
    const tagName = typeof rawTag === 'string' ? rawTag.toUpperCase() : '';
    return tagName === 'INPUT' || tagName === 'TEXTAREA' || target.isContentEditable === true;
  }

  function onKeyDown(event) {
    if (!started || !event || isTypingTarget(event.target)) return;
    const key = typeof event.key === 'string' ? event.key : '';
    const lowerKey = key.toLowerCase();
    const code = typeof event.code === 'string' ? event.code : '';
    const isSpace = key === ' ' || lowerKey === 'space' || lowerKey === 'spacebar' || code === 'Space';
    if (!isSpace || event.repeat) return;
    if (typeof event.preventDefault === 'function') event.preventDefault();
    toggleAuto();
  }

  function makeElement(doc, tagName, className, text) {
    const element = doc.createElement(tagName);
    element.className = className;
    if (text != null) element.textContent = text;
    return element;
  }

  function buildPanel(doc) {
    const box = makeElement(doc, 'div', 'ss');
    box.appendChild(makeElement(doc, 'div', 'ss__title', title));

    const groups = new Map();
    for (const action of actions) {
      const rawGroup = action.group == null ? '' : String(action.group).trim();
      const groupTitle = rawGroup || DEFAULT_GROUP_TITLE;
      let bucket = groups.get(groupTitle);
      if (!bucket) {
        const groupElement = makeElement(doc, 'div', 'ss__group');
        groupElement.appendChild(makeElement(doc, 'div', 'ss__group-title', groupTitle));
        const gridElement = makeElement(doc, 'div', 'ss__grid');
        groupElement.appendChild(gridElement);
        box.appendChild(groupElement);
        bucket = { gridElement };
        groups.set(groupTitle, bucket);
      }

      const label = action.label == null ? '' : String(action.label);
      const button = makeElement(doc, 'button', 'ss__btn', label);
      button.setAttribute('type', 'button');
      button.addEventListener('click', () => emitAction(action));
      bucket.gridElement.appendChild(button);
    }

    autoButton = makeElement(doc, 'button', 'ss__auto', AUTO_LABEL);
    autoButton.setAttribute('type', 'button');
    autoButton.addEventListener('click', toggleAuto);
    box.appendChild(autoButton);

    box.appendChild(makeElement(doc, 'div', 'ss__hint', HINT_TEXT));
    return box;
  }

  async function start() {
    if (started) return;
    started = true;

    const doc = config.document || (root && root.ownerDocument) || globalThis.document;
    if (doc && typeof doc.createElement === 'function' && root && typeof root.appendChild === 'function') {
      panel = buildPanel(doc);
      root.appendChild(panel);
    }
    if (doc && typeof doc.addEventListener === 'function') {
      doc.addEventListener('keydown', onKeyDown);
      boundDocument = doc;
    }

    const status = { state: 'connected', message: 'Chế độ mô phỏng' };
    for (const callback of statusListeners) callback(status);
  }

  async function stop() {
    if (!started) return;
    started = false;
    autoOn = false;
    stopAutoTimer();
    updateAutoButton();

    if (boundDocument && typeof boundDocument.removeEventListener === 'function') {
      boundDocument.removeEventListener('keydown', onKeyDown);
    }
    boundDocument = null;

    if (panel) {
      if (typeof panel.remove === 'function') {
        panel.remove();
      } else if (panel.parentNode && typeof panel.parentNode.removeChild === 'function') {
        panel.parentNode.removeChild(panel);
      } else if (root && typeof root.removeChild === 'function') {
        root.removeChild(panel);
      }
    }
    panel = null;
    autoButton = null;
  }

  return { onEvent, onStatus, start, stop };
}
