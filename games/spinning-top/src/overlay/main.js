import { createEventMapper } from '../core/events.js';
import { createGame } from '../core/game.js';
import { createFx } from '../render/fx.js';
import { createRenderer } from '../render/renderer.js';
import { createSfx } from '../audio/sfx.js';
import { createSampleBank } from '../audio/samples.js';
import { createDemo } from './demo.js';

const FIXED_STEP = 1 / 60;
const MAX_STEPS = 5;
const MAX_DT = 0.1;
const STEP_EPSILON = 1e-9;
const DEFAULT_VOLUME = 0.5;

function readParam(params, key) {
  if (!params) return null;
  if (typeof params.get === 'function') return params.get(key);
  const value = params[key];
  return value === undefined || value === null ? null : value;
}

function parseFlag(value) {
  if (value === true) return true;
  if (typeof value === 'number') return value === 1;
  if (typeof value !== 'string') return false;
  const normalized = value.trim().toLowerCase();
  return normalized === '1' || normalized === 'true';
}

function parseVolume(value) {
  if (value === null || value === undefined || value === '') return DEFAULT_VOLUME;
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return DEFAULT_VOLUME;
  if (numeric <= 0) return 0;
  if (numeric >= 1) return 1;
  return numeric;
}

// LCG nhỏ để có thể tái lập ván chơi khi truyền seed trên URL.
function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function createSeededOverlayRng(seed) {
  return createSeededRng(seed);
}

export function createOverlay({
  canvas,
  params,
  rng,
  now = () => Date.now(),
  openStream,
  sfx,
  renderer,
  fx,
  game,
  mapper,
  demo,
  boardStore,
  settingsStore,
} = {}) {
  const demoMode = parseFlag(readParam(params, 'demo'));
  const debugMode = parseFlag(readParam(params, 'debug'));

  let accumulator = 0;
  let snapshotPhase = 'lobby';
  let smoothedFps = 0;
  let saveInFlight = false;

  function loadBoard() {
    if (demoMode || !boardStore || typeof boardStore.load !== 'function') return;
    try {
      Promise.resolve(boardStore.load())
        .then((data) => {
          if (data) game.importBoard(data);
        })
        .catch(() => {});
    } catch {
      // Bỏ qua lỗi nạp bảng thành tích.
    }
  }

  function loadSettings() {
    if (!settingsStore || typeof settingsStore.load !== 'function') return;
    try {
      Promise.resolve(settingsStore.load())
        .then((settings) => {
          if (!settings) return;
          if (mapper && typeof mapper.setSettings === 'function') mapper.setSettings(settings);
          if (game && typeof game.setSettings === 'function') game.setSettings(settings);
        })
        .catch(() => {});
    } catch {
      // Bỏ qua lỗi nạp cài đặt.
    }
  }

  function saveBoard() {
    if (demoMode || saveInFlight || !boardStore || typeof boardStore.save !== 'function') return;
    saveInFlight = true;
    const done = () => {
      saveInFlight = false;
    };
    try {
      Promise.resolve(boardStore.save(game.exportBoard())).then(done, done);
    } catch {
      done();
    }
  }

  function handleRaw(raw) {
    if (raw && raw.type === 'config' && game && typeof game.setSettings === 'function') {
      game.setSettings(raw.settings);
    }
    const actions = mapper.map(raw);
    if (!Array.isArray(actions)) return;
    for (let i = 0; i < actions.length; i += 1) {
      game.act(actions[i]);
    }
  }

  function phase() {
    return snapshotPhase;
  }

  function drawDebug(frameDt) {
    if (frameDt > 0) {
      const instant = 1 / frameDt;
      smoothedFps = smoothedFps > 0 ? smoothedFps * 0.9 + instant * 0.1 : instant;
    }
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.fillText !== 'function') return;
    const particles = typeof fx.count === 'function' ? fx.count() : 0;
    const canRestore = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
    if (canRestore) ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.font = '14px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`FPS ${Math.round(smoothedFps)} · Hạt ${particles}`, 12, 12);
    if (canRestore) ctx.restore();
  }

  function tick(dtSeconds) {
    const numeric = Number(dtSeconds);
    const frameDt = Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
    const dt = frameDt > MAX_DT ? MAX_DT : frameDt;

    if (demo && typeof demo.update === 'function') {
      const events = demo.update(dt, phase());
      if (Array.isArray(events)) {
        for (let i = 0; i < events.length; i += 1) handleRaw(events[i]);
      }
    }

    accumulator += dt;
    let steps = 0;
    while (steps < MAX_STEPS && accumulator + STEP_EPSILON >= FIXED_STEP) {
      game.update(FIXED_STEP);
      accumulator -= FIXED_STEP;
      if (accumulator < 0) accumulator = 0;
      steps += 1;
    }
    if (steps === MAX_STEPS && accumulator + STEP_EPSILON >= FIXED_STEP) {
      // Bỏ thời gian dồn để khung hình kế tiếp không tích luỹ vô hạn.
      accumulator = 0;
    }

    const snap = game.snapshot();
    if (snap && typeof snap.phase === 'string') {
      if (snap.phase === 'results' && snapshotPhase !== 'results') saveBoard();
      // Âm nền khán đài chỉ vang trong trận.
      if (snap.phase !== snapshotPhase && sfx && typeof sfx.setAmbience === 'function') sfx.setAmbience(snap.phase === 'battle');
      snapshotPhase = snap.phase;
    }

    if (snap && Array.isArray(snap.fx)) {
      for (let i = 0; i < snap.fx.length; i += 1) {
        const event = snap.fx[i];
        fx.emit(event);
        sfx.play(event.type, event.power);
        if (event.type === 'out' && event.by !== null && event.by !== undefined) sfx.play('ko');
      }
    }

    fx.update(dt);
    renderer.render(snap, now());
    if (debugMode) drawDebug(frameDt);
  }

  loadSettings();
  loadBoard();

  if (!demoMode && typeof openStream === 'function') {
    openStream(handleRaw);
  }

  return { tick, handleRaw, phase };
}

