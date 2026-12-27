import { createLabelLayer } from '../../_shared/labels.js';
import { createAudioEngine } from '../../_shared/audio/engine.js';
import { RACE_MUSIC } from './audio/music.js';
import { RACE_SOUNDS } from './audio/sounds.js';
import { RACE } from './config.js';
import { createStage } from './render/stage.js';
import { createDirector } from './sim/director.js';
import { createRace } from './sim/race.js';
import { sampleTrack } from './sim/track.js';
import { createHud } from './ui/hud.js';

const MAX_FRAME_DELTA = 0.05;
const STANDINGS_LIMIT = 8;
const LABEL_LIMIT = 5;
const CHEER_OPTIONS = { gain: 0.8 };

const defaultRaf = (callback) => globalThis.requestAnimationFrame(callback);
const defaultCaf = (id) => globalThis.cancelAnimationFrame(id);
const defaultNow = () => {
  if (globalThis.performance && typeof globalThis.performance.now === 'function') {
    return globalThis.performance.now();
  }
  return Date.now();
};

function toErrorMessage(error) {
  if (error && typeof error === 'object' && typeof error.message === 'string' && error.message) {
    return error.message;
  }
  if (error === null || error === undefined) return 'Không xác định';
  const text = String(error);
  return text || 'Không xác định';
}

export function createMarbleGame({
  canvas,
  hudRoot,
  labelRoot,
  source,
  storage,
  deps,
} = {}) {
  const injected = deps || {};
  const makeStage = injected.createStage || createStage;
  const makeHud = injected.createHud || createHud;
  const makeLabels = injected.createLabelLayer || createLabelLayer;
  const makeSfx = injected.createAudioEngine || injected.createSfx || createAudioEngine;
  const requestFrame = injected.raf || defaultRaf;
  const cancelFrame = injected.caf || defaultCaf;
  const customNow = typeof injected.now === 'function';
  const clock = injected.now || defaultNow;

  let active = false;
  let race = null;
  let director = null;
  let stage = null;
  let hud = null;
  let labels = null;
  let sfx = null;
  let rafId = null;
  let lastTime = null;
  let lastWidth = 0, lastHeight = 0;
  let lastRound = 1;
  let countdownSecond = -1;
  let countdownActive = false;
  let tickSecond = -1;
  let frameErrorReported = false;
  let muted = false;
  let musicMuted = false;
  let keydownHandler = null;
  let keydownWindow = null;

  // Các đối tượng tạm dùng lại để vòng lặp không cấp phát mỗi khung hình.
  const hudState = { phase: 'lobby', timer: 0, round: 1, count: 0, standings: [], wins: [], dt: 0 };
  const labelItems = [];
  const labelPool = [];
  const projection = { x: 0, y: 0, visible: false };
  const trackSample = {
    x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, nx: 0, nz: 0,
  };
  const worldPosition = {
    x: 0, y: 0, z: 0,
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; },
  };

  function readNow() {
    const value = Number(clock());
    return Number.isFinite(value) ? value : null;
  }

  function readFrameTime(timestamp) {
    if (!customNow && typeof timestamp === 'number' && Number.isFinite(timestamp)) {
      return timestamp;
    }
    return readNow();
  }

  function syncSize() {
    if (!stage || !canvas || typeof stage.resize !== 'function') return;
    const width = Number(canvas.clientWidth || canvas.width);
    const height = Number(canvas.clientHeight || canvas.height);
    if (!(Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0)) return;
    if (width === lastWidth && height === lastHeight) return;
    stage.resize(width, height);
    lastWidth = width;
    lastHeight = height;
  }

  function showError(error) {
    if (!hud || typeof hud.pushFeed !== 'function') return;
    try {
      hud.pushFeed({ text: `Lỗi: ${toErrorMessage(error)}`, kind: 'gift' });
    } catch {
      // Lỗi hiển thị không được làm hỏng vòng lặp.
    }
  }

  function reportFrameError(error) {
    if (frameErrorReported) return;
    frameErrorReported = true;
    showError(error);
  }

  function playSound(name, options) {
    if (!sfx || typeof sfx.play !== 'function') return;
    if (options === undefined) sfx.play(name);
    else sfx.play(name, options);
  }

  function callSfx(method, value, hasValue = false) {
    if (!sfx || typeof sfx[method] !== 'function') return;
    try {
      if (hasValue) sfx[method](value);
      else sfx[method]();
    } catch (error) {
      reportFrameError(error);
    }
  }

  function unlockSfx() {
    if (!sfx || typeof sfx.unlock !== 'function') return;
    try {
      sfx.unlock();
    } catch (error) {
      reportFrameError(error);
    }
  }

  function readMarblePosition(index) {
    worldPosition.x = 0;
    worldPosition.y = 0;
    worldPosition.z = 0;
    const marbles = stage && stage.marbles;
    if (!marbles || typeof marbles.getWorldPosition !== 'function') return worldPosition;
    const position = marbles.getWorldPosition(index, worldPosition) || worldPosition;
    worldPosition.x = Number.isFinite(position.x) ? position.x : 0;
    worldPosition.y = Number.isFinite(position.y) ? position.y : 0;
    worldPosition.z = Number.isFinite(position.z) ? position.z : 0;
    return worldPosition;
  }

  function triggerMarblePower(kind, index) {
    if (!stage || typeof stage.power !== 'function') return;
    const position = readMarblePosition(index);
    stage.power(kind, position.x, position.y, position.z);
  }

  function readTrackPosition(s, lat) {
    worldPosition.x = 0;
    worldPosition.y = 0;
    worldPosition.z = 0;
    const rawS = Number(s);
    if (!race || !race.track || !Number.isFinite(rawS)) return worldPosition;
    const rawLat = Number(lat);
    const lateral = Number.isFinite(rawLat) ? rawLat : 0;
    sampleTrack(race.track, rawS, trackSample);
    worldPosition.x = trackSample.x + trackSample.nx * lateral;
    worldPosition.y = trackSample.y;
    worldPosition.z = trackSample.z + trackSample.nz * lateral;
    return worldPosition;
  }

  function triggerTrackPower(kind, s, lat) {
    if (!stage || typeof stage.power !== 'function') return;
    const position = readTrackPosition(s, lat);
    stage.power(kind, position.x, position.y, position.z);
  }

  function flashHud(text, kind) {
    if (!hud || typeof hud.flash !== 'function') return;
    hud.flash(text, kind);
  }

  function handleEvent(event) {
    if (!active || !event || !director || !hud) return;
    try {
      const feed = director.handle(event);
      if (feed) {
        if (typeof hud.pushFeed === 'function') hud.pushFeed(feed);
        if (feed.kind === 'gift') flashHud(feed.text, 'gift');
      }
    } catch (error) {
      reportFrameError(error);
    }
  }

  function handleStatus(status) {
    if (!active || !status || typeof status !== 'object') return;
    if (status.state !== 'error' && status.ok !== false) return;
    const message = status.message != null ? status.message : status.error;
    showError(message === null || message === undefined ? 'Không xác định' : message);
  }

  function handleKeydown(event) {
    if (!active || !event) return;
    unlockSfx();
    const isM = event.key === 'm' || event.key === 'M' || event.code === 'KeyM';
    const isF9 = event.key === 'F9' || event.code === 'F9';
    const isF10 = event.key === 'F10' || event.code === 'F10';
    if (!isM && !isF9 && !isF10) return;
    if (typeof event.preventDefault === 'function') event.preventDefault();
    if (isF9) {
      musicMuted = !musicMuted;
      callSfx('setMusicMuted', musicMuted, true);
      return;
    }
    muted = !muted;
    callSfx('setMuted', muted, true);
  }

  function bindKeydown() {
    const win = globalThis.window;
    if (!win || typeof win.addEventListener !== 'function') return;
    keydownWindow = win;
    keydownHandler = handleKeydown;
    win.addEventListener('keydown', keydownHandler);
    win.addEventListener('pointerdown', unlockSfx);
  }

  function unbindKeydown() {
    const win = keydownWindow;
    const handler = keydownHandler;
    keydownWindow = null;
    keydownHandler = null;
    if (!win || !handler || typeof win.removeEventListener !== 'function') return;
    try {
      win.removeEventListener('keydown', handler);
      win.removeEventListener('pointerdown', unlockSfx);
    } catch (error) {
      reportFrameError(error);
    }
  }

  function consumeEvents(events) {
    let winnerIndex = -1;
    if (!events || typeof events.length !== 'number') return winnerIndex;
    for (let i = 0; i < events.length; i += 1) {
      const event = events[i];
      if (!event) continue;
      if (event.type === 'join') {
        playSound('join');
      } else if (event.type === 'boost') {
        playSound('boost');
        triggerMarblePower('boost', event.index);
      } else if (event.type === 'trap') {
        playSound('trap');
        triggerTrackPower('trap', event.s, event.lat);
      } else if (event.type === 'slow') {
        playSound('slow');
        triggerMarblePower('slow', event.index);
      } else if (event.type === 'big') {
        playSound('big');
        triggerMarblePower('big', event.index);
      } else if (event.type === 'storm') {
        playSound('storm');
        const leader = race && typeof race.leader === 'function' ? race.leader() : -1;
        triggerMarblePower('storm', Number.isInteger(leader) && leader >= 0 ? leader : 0);
        flashHud('BÃO TỐ!', 'storm');
      } else if (event.type === 'phase' && event.state === 'racing') {
        playSound('horn');
      } else if (event.type === 'finish') {
        playSound('finish');
      } else if (event.type === 'win') {
        playSound('win');
        playSound('cheer', CHEER_OPTIONS);
        if (Number.isInteger(event.index) && event.index >= 0) winnerIndex = event.index;
      }
    }
    return winnerIndex;
  }

  function updateCountdownSound() {
    if (!race) {
      countdownActive = false;
      countdownSecond = -1;
      return;
    }
    if (race.state !== 'countdown') {
      if (countdownActive && race.state === 'racing') playSound('go');
      countdownActive = false;
      countdownSecond = -1;
      return;
    }
    countdownActive = true;
    const timer = Number(race.timer);
    const second = Number.isFinite(timer) ? Math.max(0, Math.ceil(timer)) : 0;
    if (second > 0 && second !== countdownSecond) {
      countdownSecond = second;
      playSound('countdown');
    }
  }

  function updateTickSound() {
    if (!race || race.state !== 'racing') {
      tickSecond = -1;
      return;
    }
    const remaining = RACE.maxRaceSeconds - race.timer;
    if (!Number.isFinite(remaining) || remaining < 0 || remaining > 10) {
      tickSecond = -1;
      return;
    }
    const second = Math.max(1, Math.ceil(remaining));
    if (second !== tickSecond) {
      tickSecond = second;
      playSound('tick');
    }
  }

  function celebrateWinner(index) {
    if (!stage || index < 0) return;
    const marbles = stage.marbles;
    if (!marbles || typeof marbles.getWorldPosition !== 'function') {
      if (typeof stage.celebrate === 'function') stage.celebrate(0, 0, 0);
      return;
    }
    const position = marbles.getWorldPosition(index, worldPosition) || worldPosition;
    if (typeof stage.celebrate === 'function') {
      stage.celebrate(position.x, position.y, position.z);
    }
  }

  function updateLabels(standings) {
    if (!labels || typeof labels.update !== 'function') return;
    let used = 0;
    for (let i = 0; i < standings.length && used < LABEL_LIMIT; i += 1) {
      const entry = standings[i];
      if (!entry || entry.finished) continue;
      const marbles = stage && stage.marbles;
      if (!marbles || typeof marbles.getWorldPosition !== 'function' || typeof stage.project !== 'function') {
        continue;
      }
      const position = marbles.getWorldPosition(entry.index, worldPosition) || worldPosition;
      const screen = stage.project(position.x, position.y + 1.2, position.z, projection) || projection;
      if (screen.visible === false) continue;
      let item = labelPool[used];
      if (!item) {
        item = { id: '', x: 0, y: 0, text: '', sub: '' };
        labelPool[used] = item;
      }
      item.id = entry.userId;
      item.x = screen.x;
      item.y = screen.y;
      item.text = entry.nickname;
      item.sub = `#${entry.rank}`;
      labelItems[used] = item;
      used += 1;
    }
    labelItems.length = used;
    labels.update(labelItems);
  }

  function updateLeader(standings) {
    if (!stage || typeof stage.setLeader !== 'function' || !race) return;
    let leader = -1;
    if (race.state === 'racing' && standings.length > 0 && standings[0]) {
      const index = standings[0].index;
      if (Number.isInteger(index) && index >= 0) leader = index;
    }
    stage.setLeader(leader);
  }

  function updateIntensity(standings) {
    if (!sfx || typeof sfx.setIntensity !== 'function') return;
    let intensity = 0.2;
    if (race) {
      if (race.state === 'countdown') {
        intensity = 0.5;
      } else if (race.state === 'finished') {
        intensity = 0.3;
      } else if (race.state === 'racing') {
        let ratio = 0;
        const trackLength = race.track && Number(race.track.length);
        const leaderS = standings.length > 0 && standings[0] ? Number(standings[0].s) : 0;
        if (Number.isFinite(trackLength) && trackLength > 0 && Number.isFinite(leaderS)) {
          ratio = leaderS / trackLength;
        }
        if (!(ratio > 0)) ratio = 0;
        else if (ratio > 1) ratio = 1;
        intensity = 0.6 + 0.4 * ratio;
      }
    }
    callSfx('setIntensity', intensity, true);
  }

  function updateHud(standings, dt) {
    if (!hud || typeof hud.update !== 'function') return;
    hudState.dt = Number.isFinite(dt) ? dt : 0;
    hudState.phase = race.state;
    hudState.timer = race.timer;
    hudState.round = race.round;
    hudState.count = race.count;
    hudState.standings = standings;
    hudState.wins = director.getWins();
    hud.update(hudState);
  }

  function stepFrame(timestamp) {
    syncSize();
    const current = readFrameTime(timestamp);
    let dt = 0;
    if (current !== null && lastTime !== null) {
      dt = (current - lastTime) / 1000;
      if (!Number.isFinite(dt) || dt < 0) dt = 0;
      else if (dt > MAX_FRAME_DELTA) dt = MAX_FRAME_DELTA;
    }
    if (current !== null) lastTime = current;

    director.tick(dt);
    race.step(dt);
    const events = race.drain();
    director.consume(events);
    const winnerIndex = consumeEvents(events);

    updateCountdownSound();
    updateTickSound();

    if (race.round !== lastRound) {
      stage.setTrack(race.track);
      lastRound = race.round;
    }

    const standings = race.standings(STANDINGS_LIMIT);
    updateLeader(standings);
    updateIntensity(standings);

    stage.update(race, dt);
    if (winnerIndex >= 0) celebrateWinner(winnerIndex);

    updateHud(standings, dt);
    updateLabels(standings);
  }

  function frame(timestamp) {
    if (!active) return;
    try {
      stepFrame(timestamp);
    } catch (error) {
      reportFrameError(error);
    } finally {
      if (active) rafId = requestFrame(frame);
    }
  }

  async function start() {
    if (active) return;
    active = true;
    frameErrorReported = false;
    countdownSecond = -1;
    countdownActive = false;
    tickSecond = -1;
    lastWidth = 0;
    lastHeight = 0;
    muted = false;
    musicMuted = false;

    race = createRace({ seed: Date.now() });
    director = createDirector({ race, storage });
    stage = makeStage(canvas);
    syncSize();
    lastRound = race.round;
    stage.setTrack(race.track);
    hud = makeHud(hudRoot);
    labels = makeLabels(labelRoot, { max: LABEL_LIMIT });
    sfx = makeSfx({ sounds: RACE_SOUNDS, music: RACE_MUSIC });
    unlockSfx();
    callSfx('startMusic');

    if (source && typeof source.onEvent === 'function') source.onEvent(handleEvent);
    if (source && typeof source.onStatus === 'function') source.onStatus(handleStatus);
    bindKeydown();

    try {
      if (source && typeof source.start === 'function') await source.start();
    } catch (error) {
      reportFrameError(error);
    }
    if (!active) return;

    lastTime = readNow();
    rafId = requestFrame(frame);
  }

  function destroyPart(part, method) {
    if (!part || typeof part[method] !== 'function') return;
    try {
      part[method]();
    } catch (error) {
      reportFrameError(error);
    }
  }

  function stop() {
    if (!active) return;
    active = false;
    countdownActive = false;
    tickSecond = -1;
    unbindKeydown();

    if (rafId !== null && rafId !== undefined) {
      const pendingRaf = rafId;
      rafId = null;
      try {
        cancelFrame(pendingRaf);
      } catch (error) {
        reportFrameError(error);
      }
    }

    if (source && typeof source.stop === 'function') {
      try {
        const result = source.stop();
        if (result && typeof result.catch === 'function') {
          result.catch((error) => reportFrameError(error));
        }
      } catch (error) {
        reportFrameError(error);
      }
    }

    const currentHud = hud;
    hud = null;
    destroyPart(currentHud, 'destroy');

    const currentLabels = labels;
    labels = null;
    destroyPart(currentLabels, 'destroy');

    const currentStage = stage;
    stage = null;
    destroyPart(currentStage, 'dispose');

    callSfx('stopMusic');
    const currentSfx = sfx;
    sfx = null;
    destroyPart(currentSfx, 'destroy');

    race = null;
    director = null;
  }

  return { start, stop };
}
