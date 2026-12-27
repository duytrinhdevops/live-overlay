import { createBus } from './bus.js';
import { createMusic } from './music.js';
import { playVoice } from './voice.js';

const SPAM_WINDOW = 0.035;

export function createAudioEngine({ sounds, music, maxVoices = 20 } = {}) {
  const soundMap = sounds && typeof sounds === 'object' ? sounds : null;
  const voiceLimit = Number.isFinite(maxVoices) ? Math.max(0, Math.floor(maxVoices)) : 20;
  const lastPlayed = new Map();
  let ctx = null;
  let bus = null;
  let musicPlayer = null;
  let unlocked = false;
  let destroyed = false;
  let muted = false;
  let musicMuted = false;
  let musicMuteSet = false;
  let musicRequested = false;
  let pendingIntensity = null;
  let hasPendingIntensity = false;
  let activeVoices = 0;

  const noop = () => {};

  function safeCall(target, method, ...args) {
    if (!target || typeof target[method] !== 'function') return undefined;
    try {
      return target[method](...args);
    } catch {
      return undefined;
    }
  }

  function resumeContext() {
    if (!ctx || typeof ctx.resume !== 'function') return;
    try {
      const pending = ctx.resume();
      if (pending && typeof pending.catch === 'function') pending.catch(noop);
    } catch {}
  }

  function applyMusicState() {
    if (!musicPlayer || !unlocked || destroyed) return;
    if (musicMuteSet) safeCall(musicPlayer, 'setGain', musicMuted ? 0 : 1);
    if (hasPendingIntensity) safeCall(musicPlayer, 'setIntensity', pendingIntensity);
    if (musicRequested) safeCall(musicPlayer, 'start');
  }

  function releaseContext(target) {
    if (!target || typeof target.close !== 'function') return;
    try {
      const pending = target.close();
      if (pending && typeof pending.catch === 'function') pending.catch(noop);
    } catch {}
  }

  return {
    unlock() {
      if (destroyed) return;
      if (unlocked) {
        resumeContext();
        return;
      }
      const AudioCtor = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (typeof AudioCtor !== 'function') return;

      try {
        ctx = new AudioCtor();
      } catch {
        ctx = null;
        return;
      }
      if (!ctx) return;

      try {
        bus = createBus(ctx);
      } catch {
        bus = null;
      }
      if (!bus) {
        releaseContext(ctx);
        ctx = null;
        return;
      }

      if (music) {
        try {
          musicPlayer = createMusic(ctx, bus, music);
        } catch {
          musicPlayer = null;
        }
      }

      unlocked = true;
      safeCall(bus, 'setMasterGain', muted ? 0 : 1);
      resumeContext();
      applyMusicState();
    },

    play(name, options = {}) {
      if (destroyed || muted || !unlocked || !ctx || !bus) return false;
      if (ctx.state === 'closed') return false;
      if (!soundMap || !Object.prototype.hasOwnProperty.call(soundMap, name)) return false;
      const soundDef = soundMap[name];
      if (!soundDef) return false;
      if (activeVoices >= voiceLimit) return false;

      const opts = options && typeof options === 'object' ? options : {};
      const rawNow = Number(ctx.currentTime);
      const now = Number.isFinite(rawNow) ? rawNow : 0;
      const last = lastPlayed.get(name);
      if (!opts.force && last !== undefined && now - last < SPAM_WINDOW) return false;
      lastPlayed.set(name, now);

      let released = false;
      const handleEnd = () => {
        if (released) return;
        released = true;
        if (activeVoices > 0) activeVoices -= 1;
      };

      activeVoices += 1;
      try {
        playVoice(ctx, bus, soundDef, {
          pan: opts.pan,
          rate: opts.rate,
          gain: opts.gain,
          onEnd: handleEnd,
        });
      } catch {
        handleEnd();
        return false;
      }
      return true;
    },

    setMuted(value) {
      if (destroyed) return;
      muted = Boolean(value);
      if (bus) safeCall(bus, 'setMasterGain', muted ? 0 : 1);
    },

    isMuted() {
      return muted;
    },

    startMusic() {
      if (destroyed) return;
      musicRequested = true;
      if (musicPlayer) safeCall(musicPlayer, 'start');
    },

    stopMusic() {
      if (destroyed) return;
      musicRequested = false;
      if (musicPlayer) safeCall(musicPlayer, 'stop');
    },

    setMusicMuted(value) {
      if (destroyed) return;
      musicMuted = Boolean(value);
      musicMuteSet = true;
      if (musicPlayer) safeCall(musicPlayer, 'setGain', musicMuted ? 0 : 1);
    },

    isMusicMuted() {
      return musicMuted;
    },

    setIntensity(value) {
      if (destroyed) return;
      pendingIntensity = value;
      hasPendingIntensity = true;
      if (musicPlayer) safeCall(musicPlayer, 'setIntensity', value);
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      unlocked = false;
      safeCall(musicPlayer, 'dispose');
      safeCall(bus, 'dispose');
      const currentCtx = ctx;
      musicPlayer = null;
      bus = null;
      ctx = null;
      activeVoices = 0;
      lastPlayed.clear();
      releaseContext(currentCtx);
    },
  };
}
