import { TD, ENEMY_TYPES } from './config.js';
import { createWorld } from './sim/world.js';
import { createDirector } from './sim/director.js';
import { createStage } from './render/stage.js';
import { createHud } from './ui/hud.js';
import { createLabelLayer } from '../../_shared/labels.js';
import { createSfx } from '../../_shared/sfx.js';
import { createAudioEngine } from '../../_shared/audio/engine.js';
import { TD_SOUNDS } from './audio/sounds.js';
import { TD_MUSIC } from './audio/music.js';

const MAX_FRAME_DELTA = 0.05;
const LABEL_SECONDS = 3;
const TOWER_LABEL_CAP = TD.maxTowers;
const LABEL_LIMIT = TOWER_LABEL_CAP + 8;
const TOWER_NAME_Y = 2.35;
const BOSS_LABEL_EXTRA_Y = 0.65;
const BOSS_TYPE = 3;
const EMPTY_EVENTS = [];
const EMPTY_TOWERS = [];
const EMPTY_LEADERBOARD = [];
const SHOT_SOUND_BY_ID = { cung: 'shot_cung', phao: 'shot_phao', bang: 'shot_bang' };
const SHOT_SOUND_BY_INDEX = ['shot_cung', 'shot_phao', 'shot_bang'];
const MAX_SHOT_SOUNDS_PER_FRAME = 4;
const PAN_LIMIT = 0.6;

function errorMessage(error) {
  if (error && typeof error.message === 'string' && error.message) return error.message;
  if (error == null) return 'Không xác định';
  return String(error);
}

function defaultRaf(callback) {
  if (typeof globalThis.requestAnimationFrame === 'function') {
    return globalThis.requestAnimationFrame(callback);
  }
  return null;
}

function defaultCaf(id) {
  if (typeof globalThis.cancelAnimationFrame === 'function') {
    globalThis.cancelAnimationFrame(id);
  }
}

export function createTowerGame(options) {
  const config = options || {};
  const deps = config.deps && typeof config.deps === 'object' ? config.deps : {};
  const { canvas, hudRoot, labelRoot, source, storage } = config;

  const factory = (name, fallback) => {
    if (typeof deps[name] === 'function') return deps[name];
    if (typeof config[name] === 'function') return config[name];
    return fallback;
  };
  const worldFactory = factory('createWorld', createWorld);
  const directorFactory = factory('createDirector', createDirector);
  const stageFactory = factory('createStage', createStage);
  const hudFactory = factory('createHud', createHud);
  const labelFactory = factory('createLabelLayer', createLabelLayer);
  const hasInjectedSfx = typeof deps.createSfx === 'function' || typeof config.createSfx === 'function';
  const sfxFactory = hasInjectedSfx ? factory('createSfx', createSfx) : null;
  const audioEngineFactory = typeof deps.createAudioEngine === 'function'
    ? deps.createAudioEngine
    : (typeof config.createAudioEngine === 'function' ? config.createAudioEngine : null);
  const raf = typeof deps.raf === 'function'
    ? deps.raf
    : (typeof config.raf === 'function' ? config.raf : defaultRaf);
  const caf = typeof deps.caf === 'function'
    ? deps.caf
    : (typeof config.caf === 'function' ? config.caf : defaultCaf);

  let running = false;
  let world = null;
  let director = null;
  let stage = null;
  let hud = null;
  let labels = null;
  let sfx = null;
  let rafId = null;
  let lastTimestamp = null;
  let errorReported = false;
  let overShown = false;
  let lastWorldState = 'playing';
  let labelTime = 0;
  let frameSeq = 0;
  let labelCount = 0;
  let muted = false;
  let musicMuted = false;
  let keyTarget = null;
  let keyHandler = null;
  let pointerTarget = null;
  let pointerHandler = null;
  let lastWidth = 0;
  let lastHeight = 0;

  let towerOwners = [];
  let towerLevels = null;
  let towerStamps = null;
  let towerLabelUntil = null;
  let towerRefs = [];
  let labelPool = [];
  let labelItems = [];
  let hudState = null;
  let overInfo = null;
  const mapPoint = { x: 0, z: 0, dx: 0, dz: 0 };
  const projectOut = { x: 0, y: 0, visible: false };
  const playOptions = { pan: 0 };

  function reportError(error) {
    if (errorReported) return;
    errorReported = true;
    if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error('Lỗi trong vòng lặp Thủ thành:', error);
    }
  }

  function pushFeed(item) {
    if (!hud || typeof hud.pushFeed !== 'function') return;
    try {
      hud.pushFeed(item);
    } catch (error) {
      reportError(error);
    }
  }

  function pushFeedText(text) {
    pushFeed({ text, kind: 'info' });
  }

  function playSfx(name, options) {
    if (!sfx || typeof sfx.play !== 'function') return;
    try {
      if (options === undefined) sfx.play(name);
      else sfx.play(name, options);
    } catch (error) {
      reportError(error);
    }
  }

  function showBanner(text, kind) {
    if (!hud || typeof hud.banner !== 'function') return;
    try {
      hud.banner(text, kind);
    } catch (error) {
      reportError(error);
    }
  }

  function setSfxIntensity(value) {
    if (!sfx || typeof sfx.setIntensity !== 'function') return;
    try {
      sfx.setIntensity(value);
    } catch (error) {
      reportError(error);
    }
  }

  function setSfxMusicMuted(value) {
    if (!sfx || typeof sfx.setMusicMuted !== 'function') return;
    try {
      sfx.setMusicMuted(value);
    } catch (error) {
      reportError(error);
    }
  }

  function startSfxMusic() {
    if (!sfx || typeof sfx.startMusic !== 'function') return;
    try {
      sfx.startMusic();
    } catch (error) {
      reportError(error);
    }
  }

  function stopSfxMusic() {
    if (!sfx || typeof sfx.stopMusic !== 'function') return;
    try {
      sfx.stopMusic();
    } catch (error) {
      reportError(error);
    }
  }

  function shotSoundFor(towerType) {
    if (typeof towerType === 'number') {
      return Number.isInteger(towerType) ? (SHOT_SOUND_BY_INDEX[towerType] || null) : null;
    }
    if (typeof towerType !== 'string') return null;
    if (Object.prototype.hasOwnProperty.call(SHOT_SOUND_BY_ID, towerType)) {
      return SHOT_SOUND_BY_ID[towerType];
    }
    const index = Number(towerType);
    return Number.isInteger(index) ? (SHOT_SOUND_BY_INDEX[index] || null) : null;
  }

  function panForX(x) {
    const map = world ? world.map : null;
    const cols = Number(map && map.cols);
    const cell = Number(map && map.cell);
    const width = Number.isFinite(cols) && cols > 0 && Number.isFinite(cell) && cell > 0
      ? cols * cell
      : TD.cols * TD.cell;
    const ratio = width > 0 ? Number(x) / width : 0;
    if (!Number.isFinite(ratio)) return 0;
    if (ratio > PAN_LIMIT) return PAN_LIMIT;
    if (ratio < -PAN_LIMIT) return -PAN_LIMIT;
    return ratio;
  }

  function hasAliveBoss() {
    if (!world || !world.e) return false;
    const alive = world.e.alive;
    const types = world.e.type;
    if (!alive || !types) return false;
    const count = Math.min(alive.length, types.length);
    for (let i = 0; i < count; i += 1) {
      if (alive[i] && types[i] === BOSS_TYPE) return true;
    }
    return false;
  }

  function unlockSfx() {
    if (!sfx || typeof sfx.unlock !== 'function') return;
    try {
      sfx.unlock();
    } catch (error) {
      reportError(error);
    }
  }

  function syncSize() {
    if (!stage || typeof stage.resize !== 'function' || !canvas) return;
    const w = Number(canvas.clientWidth || canvas.width);
    const h = Number(canvas.clientHeight || canvas.height);
    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) return;
    if (w === lastWidth && h === lastHeight) return;
    stage.resize(w, h);
    lastWidth = w;
    lastHeight = h;
  }

  function resolveKeyTarget() {
    const explicit = deps.window || deps.keyTarget || config.window || config.keyTarget;
    if (explicit && typeof explicit.addEventListener === 'function') return explicit;
    if (typeof globalThis.window !== 'undefined'
      && globalThis.window
      && typeof globalThis.window.addEventListener === 'function') {
      return globalThis.window;
    }
    if (typeof globalThis.document !== 'undefined'
      && globalThis.document
      && typeof globalThis.document.addEventListener === 'function') {
      return globalThis.document;
    }
    return null;
  }

  function handleKeydown(event) {
    if (!running || !event) return;
    const key = typeof event.key === 'string' ? event.key.toLowerCase() : '';
    const isMute = key === 'm' || event.code === 'KeyM';
    const isMusic = key === 'f9' || event.code === 'F9';
    const isMaster = key === 'f10' || event.code === 'F10';
    if ((!isMute && !isMusic && !isMaster) || event.repeat) return;
    if (typeof event.preventDefault === 'function') event.preventDefault();
    if (isMusic) {
      musicMuted = !musicMuted;
      setSfxMusicMuted(musicMuted);
      return;
    }
    muted = !muted;
    if (sfx && typeof sfx.setMuted === 'function') {
      try {
        sfx.setMuted(muted);
      } catch (error) {
        reportError(error);
      }
    }
  }

  function handlePointerDown() {
    if (!running) return;
    unlockSfx();
  }

  function handleSourceEvent(rawEvent) {
    if (!running || !rawEvent) return;
    try {
      const feed = director && typeof director.handle === 'function'
        ? director.handle(rawEvent)
        : null;
      if (!feed) return;
      pushFeed(feed);
      if (feed.kind === 'tower') playSfx('join');
      else if (feed.kind === 'gift') playSfx('coin');
      else if (feed.kind === 'boss') playSfx('horn');
    } catch (error) {
      reportError(error);
    }
  }

  function handleStatus(status) {
    if (!running || !status) return;
    if (status.state === 'error' || status.error) {
      const message = status.message != null ? String(status.message) : errorMessage(status.error);
      pushFeedText(`Lỗi kết nối: ${message || 'Không xác định'}`);
    }
  }

  function readDelta(timestamp) {
    const now = Number.isFinite(timestamp) ? timestamp : Date.now();
    if (lastTimestamp === null) {
      lastTimestamp = now;
      return 0;
    }
    let delta = (now - lastTimestamp) / 1000;
    lastTimestamp = now;
    if (!Number.isFinite(delta) || delta < 0) delta = 0;
    if (delta > MAX_FRAME_DELTA) delta = MAX_FRAME_DELTA;
    return delta;
  }

  function bestWave() {
    return director && typeof director.best === 'function' ? director.best() : 0;
  }

  function showDefeat(event) {
    overShown = true;
    playSfx('lose');
    showBanner('KẾT THÚC LƯỢT', 'over');
    if (!hud || typeof hud.showOver !== 'function') return;
    const eventWave = event && Number.isFinite(Number(event.wave)) ? Math.floor(Number(event.wave)) : null;
    overInfo.wave = eventWave == null ? (world && Number.isFinite(world.wave) ? world.wave : 0) : eventWave;
    overInfo.best = bestWave();
    try {
      hud.showOver(overInfo);
    } catch (error) {
      reportError(error);
    }
  }

  function hideDefeat() {
    overShown = false;
    if (!hud || typeof hud.hideOver !== 'function') return;
    try {
      hud.hideOver();
    } catch (error) {
      reportError(error);
    }
  }

  function resetTowerLabels() {
    if (!towerLevels || !towerOwners || !towerLabelUntil) return;
    for (let slot = 0; slot < TOWER_LABEL_CAP; slot += 1) {
      towerOwners[slot] = null;
      towerLevels[slot] = 0;
      towerStamps[slot] = 0;
      towerLabelUntil[slot] = 0;
      towerRefs[slot] = null;
    }
  }

  function appendLabel(text, x, y, z) {
    if (labelCount >= LABEL_LIMIT || labelCount >= labelPool.length) return;
    if (text == null || text === '') return;
    if (!stage || typeof stage.project !== 'function') return;
    let point = null;
    try {
      point = stage.project(x, y, z, projectOut) || projectOut;
    } catch (error) {
      reportError(error);
      return;
    }
    if (!point || point.visible === false) return;
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    const item = labelPool[labelCount];
    item.x = point.x;
    item.y = point.y;
    item.text = text;
    item.sub = '';
    item.className = '';
    item.opacity = 1;
    labelItems[labelCount] = item;
    labelCount += 1;
  }

  function updateLabels(dt) {
    labelTime += dt;
    frameSeq += 1;
    labelCount = 0;

    if (world && world.state === 'playing' && lastWorldState === 'over') {
      resetTowerLabels();
    }

    const towers = world && Array.isArray(world.towers) ? world.towers : EMPTY_TOWERS;
    for (let i = 0; i < towers.length; i += 1) {
      const tower = towers[i];
      if (!tower) continue;
      const rawSlot = tower.slot;
      const slot = Number.isInteger(rawSlot) && rawSlot >= 0 && rawSlot < TOWER_LABEL_CAP ? rawSlot : i;
      if (slot < 0 || slot >= TOWER_LABEL_CAP) continue;
      const level = Number(tower.level) || 0;
      const ownerId = tower.ownerId == null ? '' : tower.ownerId;
      towerStamps[slot] = frameSeq;
      towerRefs[slot] = tower;
      if (towerLevels[slot] !== level || towerOwners[slot] !== ownerId) {
        towerLevels[slot] = level;
        towerOwners[slot] = ownerId;
        towerLabelUntil[slot] = labelTime + LABEL_SECONDS;
      }
    }

    for (let slot = 0; slot < TOWER_LABEL_CAP; slot += 1) {
      if (towerStamps[slot] !== frameSeq) {
        towerOwners[slot] = null;
        towerLevels[slot] = 0;
        towerLabelUntil[slot] = 0;
        towerRefs[slot] = null;
        continue;
      }
      if (towerLabelUntil[slot] <= labelTime) continue;
      const tower = towerRefs[slot];
      if (!tower || !world.map || !world.map.slots) continue;
      const slotInfo = world.map.slots[slot];
      if (!slotInfo) continue;
      appendLabel(tower.ownerName, slotInfo.x, TOWER_NAME_Y, slotInfo.z);
    }

    const e = world ? world.e : null;
    const bossNames = world ? world.bossNames : null;
    if (e && e.alive && e.type && e.owner && e.dist && bossNames && world.map
      && typeof world.map.pointAt === 'function') {
      for (let i = 0; i < e.alive.length && labelCount < LABEL_LIMIT; i += 1) {
        if (!e.alive[i] || e.type[i] !== BOSS_TYPE) continue;
        const ownerIndex = e.owner[i];
        if (!Number.isInteger(ownerIndex) || ownerIndex < 0 || ownerIndex >= bossNames.length) continue;
        const name = bossNames[ownerIndex];
        if (name == null || name === '') continue;
        const destination = world.map.pointAt(e.dist[i], mapPoint) || mapPoint;
        const big = Number.isFinite(e.big && e.big[i]) && e.big[i] > 0 ? e.big[i] : 1;
        appendLabel(name, destination.x, ENEMY_TYPES.boss.size * big + BOSS_LABEL_EXTRA_Y, destination.z);
      }
    }

    labelItems.length = labelCount;
    if (labels && typeof labels.update === 'function') {
      labels.update(labelItems);
    }
  }

  function spawnFx(event) {
    if (!stage || typeof stage.spawnFx !== 'function') return;
    stage.spawnFx(event);
  }

  function stepFrame(timestamp) {
    const dt = readDelta(timestamp);
    if (director && typeof director.tick === 'function') director.tick(dt);
    if (world && typeof world.step === 'function') world.step(dt);
    const events = world && typeof world.drain === 'function' ? world.drain() : EMPTY_EVENTS;
    if (director && typeof director.consume === 'function') director.consume(events);

    let hitPlayed = false;
    let killPlayed = false;
    let shotSounds = 0;
    if (events && typeof events.length === 'number') {
      for (let i = 0; i < events.length; i += 1) {
        const event = events[i];
        if (!event) continue;
        if (event.type === 'hit') {
          spawnFx(event);
          if (!hitPlayed) {
            hitPlayed = true;
            playSfx('hit');
          }
          if (event.splash > 0) playSfx('explode');
        } else if (event.type === 'shot') {
          if (shotSounds < MAX_SHOT_SOUNDS_PER_FRAME) {
            const shotSound = shotSoundFor(event.towerType);
            if (shotSound) {
              playOptions.pan = panForX(event.x);
              playSfx(shotSound, playOptions);
              shotSounds += 1;
            }
          }
        } else if (event.type === 'freeze') {
          spawnFx(event);
          playSfx('freeze');
        } else if (event.type === 'nuke') {
          spawnFx(event);
          playSfx('nuke');
        } else if (event.type === 'place') {
          playSfx('place');
        } else if (event.type === 'upgrade') {
          playSfx('upgrade');
        } else if (event.type === 'kill') {
          if (event.enemyType === 'boss' || event.enemyType === BOSS_TYPE) {
            playSfx('kill_boss');
          } else if (!killPlayed) {
            killPlayed = true;
            playSfx('kill');
          }
        } else if (event.type === 'bossDown') {
          showBanner('NHÂN VẬT LỚN ĐÃ ĐƯỢC ĐẨY RA!', 'wave');
        } else if (event.type === 'bossSpawn') {
          playSfx('boss_spawn');
          showBanner(event.giant ? 'NHÂN VẬT KHỔNG LỒ XUẤT HIỆN!' : 'NHÂN VẬT LỚN XUẤT HIỆN!', 'boss');
        } else if (event.type === 'wave') {
          playSfx('wave');
          showBanner('LƯỢT ' + event.wave, 'wave');
        } else if (event.type === 'leak') {
          playSfx('leak');
        } else if (event.type === 'over') {
          showDefeat(event);
        }
      }
    }

    if (world && world.state === 'over' && !overShown) {
      showDefeat(null);
    } else if (overShown && world && world.state === 'playing') {
      hideDefeat();
    }

    if (hasAliveBoss()) setSfxIntensity(0.95);
    else if (world && world.waveActive) setSfxIntensity(0.6);
    else setSfxIntensity(0.25);

    if (stage && typeof stage.update === 'function') stage.update(world, dt);

    if (hud && typeof hud.update === 'function') {
      hudState.wave = world && Number.isFinite(world.wave) ? world.wave : 0;
      hudState.timer = world && Number.isFinite(world.timer) ? world.timer : 0;
      hudState.waveActive = Boolean(world && world.waveActive);
      hudState.baseHp = world && Number.isFinite(world.baseHp) ? world.baseHp : 0;
      hudState.baseMax = world && Number.isFinite(world.baseMax) ? world.baseMax : 0;
      hudState.leaderboard = world && typeof world.leaderboard === 'function'
        ? world.leaderboard(5)
        : EMPTY_LEADERBOARD;
      hudState.best = bestWave();
      hudState.dt = dt;
      hud.update(hudState, dt);
    }

    updateLabels(dt);
    if (world && typeof world.state === 'string') lastWorldState = world.state;
  }

  function scheduleRaf() {
    if (!running) return;
    try {
      const id = raf(frame);
      rafId = id == null ? null : id;
    } catch (error) {
      rafId = null;
      reportError(error);
    }
  }

  function cancelRaf() {
    if (rafId === null || rafId === undefined) return;
    const id = rafId;
    rafId = null;
    try {
      caf(id);
    } catch (error) {
      reportError(error);
    }
  }

  function frame(timestamp) {
    rafId = null;
    if (!running) return;
    try {
      syncSize();
      stepFrame(timestamp);
    } catch (error) {
      reportError(error);
    } finally {
      if (running) scheduleRaf();
    }
  }

  async function start() {
    if (running) return;
    running = true;
    errorReported = false;
    lastTimestamp = null;
    overShown = false;
    labelTime = 0;
    frameSeq = 0;
    labelCount = 0;
    lastWidth = 0;
    lastHeight = 0;

    const seed = Number.isFinite(config.seed) ? config.seed : (Date.now() & 0xffff);
    world = worldFactory({ seed });
    lastWorldState = world && typeof world.state === 'string' ? world.state : 'playing';
    director = directorFactory({ world, storage });
    stage = stageFactory(canvas);
    syncSize();
    if (stage && typeof stage.setMap === 'function') stage.setMap(world.map);
    syncSize();
    hud = hudFactory(hudRoot);
    labels = labelFactory(labelRoot, { max: LABEL_LIMIT });
    if (audioEngineFactory) sfx = audioEngineFactory({ sounds: TD_SOUNDS, music: TD_MUSIC });
    else if (sfxFactory) sfx = sfxFactory();
    else sfx = createAudioEngine({ sounds: TD_SOUNDS, music: TD_MUSIC });

    towerOwners = new Array(TOWER_LABEL_CAP).fill(null);
    towerLevels = new Int16Array(TOWER_LABEL_CAP);
    towerStamps = new Int32Array(TOWER_LABEL_CAP);
    towerLabelUntil = new Float64Array(TOWER_LABEL_CAP);
    towerRefs = new Array(TOWER_LABEL_CAP).fill(null);
    labelPool = [];
    for (let i = 0; i < LABEL_LIMIT; i += 1) {
      labelPool.push({ x: 0, y: 0, text: '', sub: '', className: '', opacity: 1 });
    }
    labelItems = new Array(LABEL_LIMIT).fill(null);
    hudState = {
      wave: 0,
      timer: 0,
      waveActive: false,
      baseHp: 0,
      baseMax: 0,
      leaderboard: EMPTY_LEADERBOARD,
      best: 0,
      dt: 0,
    };
    overInfo = { wave: 0, best: 0 };
    muted = sfx && typeof sfx.isMuted === 'function' ? Boolean(sfx.isMuted()) : false;
    musicMuted = sfx && typeof sfx.isMusicMuted === 'function' ? Boolean(sfx.isMusicMuted()) : false;
    unlockSfx();
    startSfxMusic();

    keyTarget = resolveKeyTarget();
    if (keyTarget && typeof keyTarget.addEventListener === 'function') {
      keyHandler = handleKeydown;
      keyTarget.addEventListener('keydown', keyHandler);
    }
    const explicitPointer = deps.window || config.window;
    if (explicitPointer && typeof explicitPointer.addEventListener === 'function') {
      pointerTarget = explicitPointer;
    } else if (typeof globalThis.window !== 'undefined'
      && globalThis.window
      && typeof globalThis.window.addEventListener === 'function') {
      pointerTarget = globalThis.window;
    }
    if (pointerTarget) {
      pointerHandler = handlePointerDown;
      pointerTarget.addEventListener('pointerdown', pointerHandler);
    }

    if (source && typeof source.onEvent === 'function') {
      try {
        source.onEvent(handleSourceEvent);
      } catch (error) {
        if (running) pushFeedText(`Lỗi kết nối: ${errorMessage(error)}`);
      }
    }
    if (source && typeof source.onStatus === 'function') {
      try {
        source.onStatus(handleStatus);
      } catch (error) {
        if (running) pushFeedText(`Lỗi kết nối: ${errorMessage(error)}`);
      }
    }

    if (source && typeof source.start === 'function') {
      try {
        await source.start();
      } catch (error) {
        if (running) pushFeedText(`Lỗi kết nối: ${errorMessage(error)}`);
      }
    }

    if (!running) return;
    scheduleRaf();
  }

  function stop() {
    if (!running) return;
    running = false;
    cancelRaf();

    if (keyTarget && keyHandler && typeof keyTarget.removeEventListener === 'function') {
      try {
        keyTarget.removeEventListener('keydown', keyHandler);
      } catch (error) {
        reportError(error);
      }
    }
    keyHandler = null;
    keyTarget = null;
    if (pointerTarget && pointerHandler && typeof pointerTarget.removeEventListener === 'function') {
      try {
        pointerTarget.removeEventListener('pointerdown', pointerHandler);
      } catch (error) {
        reportError(error);
      }
    }
    pointerHandler = null;
    pointerTarget = null;

    if (source && typeof source.stop === 'function') {
      try {
        const pending = source.stop();
        if (pending && typeof pending.catch === 'function') pending.catch((error) => reportError(error));
      } catch (error) {
        reportError(error);
      }
    }

    if (hud && typeof hud.destroy === 'function') {
      try {
        hud.destroy();
      } catch (error) {
        reportError(error);
      }
    }
    if (labels && typeof labels.destroy === 'function') {
      try {
        labels.destroy();
      } catch (error) {
        reportError(error);
      }
    }
    if (stage && typeof stage.dispose === 'function') {
      try {
        stage.dispose();
      } catch (error) {
        reportError(error);
      }
    }
    stopSfxMusic();
    if (sfx && typeof sfx.destroy === 'function') {
      try {
        sfx.destroy();
      } catch (error) {
        reportError(error);
      }
    }

    world = null;
    director = null;
    stage = null;
    hud = null;
    labels = null;
    sfx = null;
    lastTimestamp = null;
  }

  return { start, stop };
}
