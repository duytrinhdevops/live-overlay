import { createScene } from './render/scene.js';
import { buildArena } from './render/arena.js';
import { createCrowd } from './render/crowd.js';
import { createBigUnits } from './render/bigunits.js';
import { createFx } from './render/fx.js';
import { createBlobShadows } from './render/shadows.js';
import { createNameTags } from './render/nametags.js';
import { createHud } from './ui/hud.js';
import { createAudio } from './assets/audio.js';
import { ARENA } from './core/config.js';
import { createWorld, step } from './sim/world.js';
import { createMatch, tickMatch, serialize, restore } from './sim/match.js';
import { createDirector } from './sim/director.js';
import * as config from './core/config.js';

const STEP_SECONDS = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;
const MAX_FRAME_DELTA = 0.25;
const SAVE_INTERVAL_MS = 60 * 1000;

export function createGame({ canvas, hudRoot, source, storage, giftSettings }) {
  let running = false;
  let world = null;
  let match = null;
  let director = null;
  let scene = null;
  let arena = null;
  let crowd = null;
  let bigUnits = null;
  let fx = null;
  let shadows = null;
  let tags = null;
  let audio = null;
  let hud = null;
  let rafId = 0;
  let saveTimer = null;
  let resizeObserver = null;
  let resizeHandler = null;
  let windowResizeBound = false;
  let lastTimestamp = null;
  let accumulator = 0;
  let frameErrorLogged = false;
  let roundEndedHandled = false;
  let hitCounter = 0;
  let musicOn = true;
  let soundOn = true;
  let keydownHandler = null;

  // Chỉ log lỗi khung hình một lần để tránh spam console ở OBS CEF.
  function reportFrameError(error) {
    if (frameErrorLogged) return;
    frameErrorLogged = true;
    if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error('Lỗi trong vòng lặp game:', error);
    }
  }

  function saveNow() {
    if (!match || !storage || typeof storage.saveData !== 'function') return;
    try {
      const result = storage.saveData(serialize(match));
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch (error) {
      // Lưu thất bại không được làm dừng ván chơi.
    }
  }

  function playSound(kind, opts) {
    if (!audio) return;
    try {
      audio.play(kind, opts);
    } catch (error) {
      reportFrameError(error);
    }
  }

  function panForX(x) {
    const value = Number(x) / ARENA.halfW;
    if (!Number.isFinite(value)) return 0;
    return Math.max(-1, Math.min(1, value));
  }

  function handleKeydown(event) {
    if (!event) return;
    if (event.key === 'F9') {
      event.preventDefault();
      musicOn = !musicOn;
      if (!audio) return;
      try {
        audio.setMusicMuted(!musicOn);
      } catch (error) {
        reportFrameError(error);
      }
      return;
    }
    if (event.key === 'F10') {
      event.preventDefault();
      soundOn = !soundOn;
      if (!audio) return;
      try {
        audio.setMuted(!soundOn);
      } catch (error) {
        reportFrameError(error);
      }
    }
  }

  function resizeToViewport() {
    if (!scene) return;
    const parent = canvas ? canvas.parentElement : null;
    if (parent && parent.clientWidth > 0 && parent.clientHeight > 0) {
      scene.resize(parent.clientWidth, parent.clientHeight);
      return;
    }
    if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
      scene.resize(window.innerWidth, window.innerHeight);
    }
  }

  function handleStatus(status) {
    if (!status || typeof status !== 'object') return;
    let text = '';
    switch (status.state) {
      case 'connecting':
        text = 'Đang kết nối…';
        break;
      case 'connected':
        text = 'Đã kết nối TikTok LIVE';
        break;
      case 'disconnected':
        text = 'Đã ngắt kết nối';
        break;
      case 'error': {
        const message = status.message == null ? '' : String(status.message);
        text = `Lỗi: ${message || 'Không xác định'}`;
        break;
      }
      default:
        return;
    }
    hud.setStatus(text);
  }

  // Tier quà cao (Khổng lồ/Tướng) phát âm 'gift' thay vì 'spawn'.
  function isHighGiftTier(event) {
    if (!event || event.type !== 'gift') return false;
    const rawCoins = event.coins == null ? 1 : Number(event.coins);
    const coins = Number.isFinite(rawCoins) ? rawCoins : 1;
    for (let i = 0; i < config.GIFT_TIERS.length; i += 1) {
      const tier = config.GIFT_TIERS[i];
      if (coins >= tier.min) {
        return tier.action.type === 'spawn' && tier.action.kind !== config.KIND.SOLDIER;
      }
    }
    return false;
  }

  function handleEvent(event) {
    if (!running || !event) return;
    const fxStart = world.fx.length;
    const feed = director.handle(event);
    if (feed) hud.pushFeed(feed);

    // Đọc fx mới do sự kiện vừa đẩy vào world để chọn âm, không drain ở đây.
    let skillSound = null;
    let hasBigSpawn = false;
    let hasGiantSpawn = false;
    let hasSoldierSpawn = false;
    for (let i = fxStart; i < world.fx.length; i += 1) {
      const item = world.fx[i];
      if (!item) continue;
      if (item.type === 'meteor' || item.type === 'heal' || item.type === 'rage' || item.type === 'slow') {
        if (!skillSound) skillSound = item.type;
      } else if (item.type === 'spawn') {
        if (item.kind === config.KIND.SOLDIER) hasSoldierSpawn = true;
        else {
          hasBigSpawn = true;
          if (item.kind === config.KIND.GIANT) hasGiantSpawn = true;
        }
      }
    }

    if (skillSound) {
      playSound(skillSound);
    } else if (hasGiantSpawn) {
      playSound('giant');
      playSound('gift');
    } else if (hasBigSpawn || isHighGiftTier(event)) {
      playSound('gift');
    } else if (hasSoldierSpawn) {
      playSound('spawn');
    }
  }

  function frame(timestamp) {
    if (!running) return;
    rafId = requestAnimationFrame(frame);

    const now = Number.isFinite(timestamp) ? timestamp : Date.now();
    if (lastTimestamp === null) lastTimestamp = now;
    let delta = (now - lastTimestamp) / 1000;
    lastTimestamp = now;
    if (!Number.isFinite(delta) || delta < 0) delta = 0;
    if (delta > MAX_FRAME_DELTA) delta = MAX_FRAME_DELTA;

    accumulator += delta;
    const maxAccumulated = STEP_SECONDS * MAX_STEPS_PER_FRAME;
    if (accumulator > maxAccumulated) accumulator = maxAccumulated;

    let steps = 0;
    while (steps < MAX_STEPS_PER_FRAME && accumulator >= STEP_SECONDS) {
      step(world, STEP_SECONDS);
      const result = tickMatch(match, world, STEP_SECONDS);
      if (result === 'ended') {
        if (!roundEndedHandled) {
          roundEndedHandled = true;
          playSound('win');
          saveNow();
        }
      } else if (result === 'reset') {
        roundEndedHandled = false;
      }
      accumulator -= STEP_SECONDS;
      steps += 1;
    }

    // fx.consume phải chạy trước update vì nó drain world.fx; chỉ phát tối đa 1 hit/death mỗi khung.
    let hasHit = false;
    let hasDeath = false;
    let hitX = 0;
    let deathX = 0;
    if (world.fx.length > 0) {
      for (let i = 0; i < world.fx.length; i += 1) {
        const item = world.fx[i];
        if (!item) continue;
        if (item.type === 'hit') {
          if (!hasHit) {
            hasHit = true;
            hitX = item.x;
          }
        } else if (item.type === 'death') {
          if (!hasDeath) {
            hasDeath = true;
            deathX = item.x;
          }
        }
      }
    }
    const hitPan = hasHit ? panForX(hitX) : 0;
    const deathPan = hasDeath ? panForX(deathX) : 0;
    let drained = [];
    try {
      drained = fx.consume(world);
    } catch (error) {
      drained = [];
      reportFrameError(error);
    }
    try {
      tags.consume(drained);
    } catch (error) {
      reportFrameError(error);
    }
    if (hasHit) {
      hitCounter += 1;
      playSound(hitCounter % 3 === 0 ? 'clash' : 'hit', { pan: hitPan });
    }
    if (hasDeath) playSound('death', { pan: deathPan });

    try {
      arena.update(delta, world);
    } catch (error) {
      reportFrameError(error);
    }
    try {
      crowd.update(world, delta);
    } catch (error) {
      reportFrameError(error);
    }
    try {
      bigUnits.update(world, delta);
    } catch (error) {
      reportFrameError(error);
    }
    try {
      shadows.update(world);
    } catch (error) {
      reportFrameError(error);
    }
    try {
      tags.update(world, match);
    } catch (error) {
      reportFrameError(error);
    }
    try {
      fx.update(delta);
    } catch (error) {
      reportFrameError(error);
    }
    try {
      scene.render();
    } catch (error) {
      reportFrameError(error);
    }
    try {
      hud.update(match, world);
    } catch (error) {
      reportFrameError(error);
    }
  }

  async function start() {
    if (running) return;
    running = true;
    frameErrorLogged = false;
    roundEndedHandled = false;
    hitCounter = 0;
    musicOn = true;
    soundOn = true;
    lastTimestamp = null;
    accumulator = 0;

    world = createWorld(Date.now() & 0xffff);
    match = createMatch();
    director = createDirector({ world, match, settings: giftSettings || { rules: [], fallbackTiers: true } });
    scene = createScene(canvas);
    arena = buildArena(scene.scene);
    crowd = createCrowd(scene.scene);
    bigUnits = createBigUnits(scene.scene);
    fx = createFx(scene.scene);
    shadows = createBlobShadows(scene.scene);
    tags = createNameTags(hudRoot, scene.camera);
    audio = createAudio();
    hud = createHud(hudRoot, { onHonor: (card) => { playSound(card && card.type === 'king' ? 'king' : 'thanks'); } });

    try {
      if (storage && typeof storage.loadData === 'function') {
        const data = await storage.loadData();
        restore(match, data);
      }
    } catch (error) {
      // Dữ liệu lưu hỏng/không đọc được thì bỏ qua để vẫn vào game.
    }

    if (!running) return;

    source.onEvent(handleEvent);
    if (typeof source.onStatus === 'function') source.onStatus(handleStatus);
    try {
      const sourceStart = source.start();
      if (sourceStart && typeof sourceStart.catch === 'function') {
        sourceStart.catch((error) => reportFrameError(error));
      }
    } catch (error) {
      reportFrameError(error);
    }

    try {
      audio.startMusic();
    } catch (error) {}

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      keydownHandler = handleKeydown;
      window.addEventListener('keydown', keydownHandler);
    }

    resizeToViewport();
    const parent = canvas ? canvas.parentElement : null;
    if (parent && typeof ResizeObserver !== 'undefined') {
      resizeHandler = resizeToViewport;
      resizeObserver = new ResizeObserver(resizeHandler);
      resizeObserver.observe(parent);
    } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      resizeHandler = resizeToViewport;
      window.addEventListener('resize', resizeHandler);
      windowResizeBound = true;
    }

    saveTimer = setInterval(saveNow, SAVE_INTERVAL_MS);
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    if (!running) return;
    running = false;

    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (saveTimer !== null) {
      clearInterval(saveTimer);
      saveTimer = null;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    if (windowResizeBound && typeof window !== 'undefined') {
      window.removeEventListener('resize', resizeHandler);
      windowResizeBound = false;
    }
    resizeHandler = null;
    if (keydownHandler && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('keydown', keydownHandler);
      keydownHandler = null;
    }

    if (source && typeof source.stop === 'function') {
      try {
        const sourceStop = source.stop();
        if (sourceStop && typeof sourceStop.catch === 'function') {
          sourceStop.catch((error) => reportFrameError(error));
        }
      } catch (error) {
        reportFrameError(error);
      }
    }
    if (audio) {
      try {
        audio.stopMusic();
      } catch (error) {}
    }
    if (tags) {
      try {
        tags.destroy();
      } catch (error) {
        reportFrameError(error);
      }
    }
    if (scene && typeof scene.dispose === 'function') {
      try {
        scene.dispose();
      } catch (error) {
        reportFrameError(error);
      }
    }
    saveNow();
  }

  return { start, stop };
}
