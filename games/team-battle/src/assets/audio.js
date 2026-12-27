import { sfxClash, sfxDeath, sfxGiant, sfxHit, sfxSpawn } from './sfx/combat.js';
import { sfxGift, sfxHeal, sfxMeteor, sfxRage, sfxSlow, sfxThanks } from './sfx/magic.js';
import { musicLoop, sfxKing, sfxTick, sfxWin } from './sfx/fanfare.js';
import { SAMPLES } from './sfx/samples.js';

// Âm thanh tổng hợp thuần toán học, không dùng file ngoài hay WebAudio khi tạo mẫu.
export const SOUND_KINDS = ['spawn', 'hit', 'clash', 'death', 'giant', 'gift', 'thanks', 'heal', 'rage', 'meteor', 'win', 'king', 'tick', 'slow'];
export const SAMPLE_KINDS = ['hit', 'clash'];

export function decodeBase64(b64) {
  if (typeof atob === 'function') {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

export function createSamplePicker(count, seed = 1) {
  const normalized = Math.floor(Number(count));
  const size = Number.isFinite(normalized) ? Math.max(0, normalized) : 0;
  let state = seed >>> 0;
  let last = -1;

  return {
    next() {
      if (size <= 1) return 0;
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      let index = state % size;
      if (index === last) index = (index + 1) % size;
      last = index;
      return index;
    },
  };
}

const SYNTH_BY_KIND = {
  spawn: sfxSpawn,
  hit: sfxHit,
  clash: sfxClash,
  death: sfxDeath,
  giant: sfxGiant,
  gift: sfxGift,
  thanks: sfxThanks,
  heal: sfxHeal,
  rage: sfxRage,
  meteor: sfxMeteor,
  slow: sfxSlow,
  win: sfxWin,
  king: sfxKing,
  tick: sfxTick,
};

const VARIED_RATE_KINDS = new Set(['spawn', 'hit', 'clash', 'death']);
const SAMPLE_SEEDS = { hit: 0x2f6e2b1, clash: 0x1a2b3c4d };

// Khoảng chống spam riêng cho từng loại âm.
function minGapForKind(kind) {
  if (kind === 'giant') return 250;
  if (kind === 'clash') return 90;
  if (kind === 'gift' || kind === 'thanks' || kind === 'heal' || kind === 'rage' || kind === 'slow'
    || kind === 'meteor' || kind === 'win' || kind === 'king') return 150;
  return 60;
}

// Sinh mẫu âm thanh trong khoảng [-1, 1], tắt hẳn về 0 ở cuối.
export function synthSamples(kind, sampleRate = 44100) {
  if (!Object.prototype.hasOwnProperty.call(SYNTH_BY_KIND, kind)) {
    throw new Error(`Không hỗ trợ loại âm thanh: ${String(kind)}`);
  }
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error(`Tần số lấy mẫu không hợp lệ: ${String(sampleRate)}`);
  }
  return SYNTH_BY_KIND[kind](sampleRate);
}

export function synthMusic(sampleRate = 44100) {
  return musicLoop(sampleRate);
}

function setParam(param, value) {
  if (param && typeof param === 'object') param.value = value;
}

function getSampleRate(audioContext) {
  return Number(audioContext.sampleRate) > 0 ? audioContext.sampleRate : 44100;
}

function copySamples(buffer, samples) {
  if (typeof buffer.copyToChannel === 'function') {
    buffer.copyToChannel(samples, 0);
  } else if (typeof buffer.getChannelData === 'function') {
    buffer.getChannelData(0).set(samples);
  }
}

// Giới hạn tần suất phát: mỗi kind cách nhau minGapMs, toàn cục tối đa maxPerSec mỗi giây.
// minGapMs có thể là số hoặc hàm (kind) => ms.
export function createPlayGate(minGapMs = 60, maxPerSec = 24) {
  const lastByKind = new Map();
  const recentTimes = [];

  return {
    allow(kind, nowMs) {
      while (recentTimes.length > 0 && nowMs - recentTimes[0] >= 1000) {
        recentTimes.shift();
      }

      const gapValue = typeof minGapMs === 'function' ? minGapMs(kind) : minGapMs;
      const numericGap = Number(gapValue);
      const gap = Number.isFinite(numericGap) ? Math.max(0, numericGap) : 0;
      const lastTime = lastByKind.get(kind);
      if (lastTime !== undefined && nowMs - lastTime < gap) {
        return false;
      }
      if (recentTimes.length >= maxPerSec) {
        return false;
      }

      lastByKind.set(kind, nowMs);
      recentTimes.push(nowMs);
      return true;
    },
  };
}

// Tạo bộ phát WebAudio lười; nếu trình duyệt/Node không có AudioContext thì play là no-op.
export function createAudio() {
  const gate = createPlayGate(minGapForKind, 24);
  const buffers = new Map();
  const sampleBuffers = { hit: [], clash: [] };
  const samplePickers = { hit: null, clash: null };
  const samplePickerCounts = { hit: 0, clash: 0 };
  let context = null;
  let master = null;
  let volume = 1;
  let muted = false;
  let musicGain = null;
  let musicSource = null;
  let musicTimer = null;
  let musicActive = false;
  let musicVolume = 0.35;
  let musicMuted = false;
  let musicGeneration = 0;
  let variationState = 0x2f6e2b1;

  function nextRateVariation() {
    variationState = (Math.imul(variationState, 1664525) + 1013904223) >>> 0;
    return (variationState / 2147483648 - 1) * 0.03;
  }

  function applyGain() {
    if (master) setParam(master.gain, muted ? 0 : volume);
  }

  function applyMusicGain() {
    if (musicGain) setParam(musicGain.gain, muted || musicMuted ? 0 : musicVolume);
  }

  function ensureContext() {
    if (context) return context;
    context = new AudioContext();
    master = context.createGain();
    const compressor = typeof context.createDynamicsCompressor === 'function'
      ? context.createDynamicsCompressor()
      : null;
    if (compressor) {
      setParam(compressor.threshold, -16);
      setParam(compressor.knee, 12);
      setParam(compressor.ratio, 6);
      setParam(compressor.attack, 0.003);
      setParam(compressor.release, 0.2);
      master.connect(compressor);
      compressor.connect(context.destination);
    } else {
      master.connect(context.destination);
    }
    musicGain = context.createGain();
    musicGain.connect(master);
    applyGain();
    applyMusicGain();
    loadSamples(context);
    return context;
  }

  async function loadSamples(audioContext) {
    for (const kind of SAMPLE_KINDS) {
      for (const encoded of SAMPLES[kind] || []) {
        try {
          const bytes = decodeBase64(encoded);
          const buffer = await audioContext.decodeAudioData(bytes.buffer.slice(0));
          sampleBuffers[kind].push(buffer);
        } catch (error) {
          // Lỗi giải mã mẫu thì bỏ qua để dùng âm tổng hợp.
        }
      }
    }
  }

  function resumeIfNeeded(audioContext) {
    if (audioContext.state === 'suspended' && typeof audioContext.resume === 'function') {
      const result = audioContext.resume();
      if (result && typeof result.catch === 'function') {
        result.catch(() => {});
      }
    }
  }

  function getBuffer(audioContext, kind) {
    if (SAMPLE_KINDS.includes(kind)) {
      const buffersForKind = sampleBuffers[kind];
      if (buffersForKind.length > 0) {
        if (!samplePickers[kind] || samplePickerCounts[kind] !== buffersForKind.length) {
          samplePickerCounts[kind] = buffersForKind.length;
          samplePickers[kind] = createSamplePicker(buffersForKind.length, SAMPLE_SEEDS[kind]);
        }
        return buffersForKind[samplePickers[kind].next()];
      }
    }

    const cached = buffers.get(kind);
    if (cached) return cached;

    const sampleRate = getSampleRate(audioContext);
    const samples = synthSamples(kind, sampleRate);
    const buffer = audioContext.createBuffer(1, samples.length, sampleRate);
    copySamples(buffer, samples);
    buffers.set(kind, buffer);
    return buffer;
  }

  function play(kind, opts = {}) {
    if (!gate.allow(kind, performance.now())) return;
    if (typeof AudioContext === 'undefined') return;

    const options = opts || {};
    const rawPan = Number(options.pan);
    const pan = Number.isFinite(rawPan) ? Math.min(1, Math.max(-1, rawPan)) : 0;
    const rawRate = Number(options.rate);
    const baseRate = Number.isFinite(rawRate) && rawRate > 0 ? rawRate : 1;
    const rawVolume = Number(options.volume);
    const gainValue = Number.isFinite(rawVolume) ? Math.min(1, Math.max(0, rawVolume)) : 1;

    const audioContext = ensureContext();
    resumeIfNeeded(audioContext);
    const buffer = getBuffer(audioContext, kind);
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    const rate = VARIED_RATE_KINDS.has(kind) ? baseRate * (1 + nextRateVariation()) : baseRate;
    setParam(source.playbackRate, rate);

    const gain = audioContext.createGain();
    setParam(gain.gain, gainValue);
    source.connect(gain);

    if (typeof audioContext.createStereoPanner === 'function') {
      const panner = audioContext.createStereoPanner();
      setParam(panner.pan, pan);
      gain.connect(panner);
      panner.connect(master);
    } else {
      gain.connect(master);
    }
    source.start();
  }

  function startMusic() {
    if (typeof AudioContext === 'undefined' || musicActive) return;
    const audioContext = ensureContext();
    resumeIfNeeded(audioContext);
    musicActive = true;
    const generation = ++musicGeneration;
    musicTimer = setTimeout(() => {
      musicTimer = null;
      if (!musicActive || generation !== musicGeneration) return;
      const sampleRate = getSampleRate(audioContext);
      const samples = synthMusic(sampleRate);
      const buffer = audioContext.createBuffer(1, samples.length, sampleRate);
      copySamples(buffer, samples);
      const source = audioContext.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(musicGain);
      source.start();
      musicSource = source;
    }, 0);
  }

  function stopMusic() {
    if (typeof AudioContext === 'undefined') return;
    musicActive = false;
    musicGeneration += 1;
    if (musicTimer !== null) {
      clearTimeout(musicTimer);
      musicTimer = null;
    }
    if (musicSource) {
      try {
        musicSource.stop();
        musicSource.disconnect();
      } catch (error) {
        // Nguồn đã dừng thì bỏ qua.
      }
      musicSource = null;
    }
  }

  function setMusicVolume(value = 0.35) {
    const numeric = Number(value);
    musicVolume = Number.isFinite(numeric) ? Math.min(1, Math.max(0, numeric)) : 0.35;
    applyMusicGain();
  }

  function setMusicMuted(value) {
    musicMuted = Boolean(value);
    applyMusicGain();
  }

  function setVolume(value) {
    const numeric = Number(value);
    volume = Number.isFinite(numeric) ? Math.min(1, Math.max(0, numeric)) : 0;
    applyGain();
  }

  function setMuted(value) {
    muted = Boolean(value);
    applyGain();
    applyMusicGain();
  }

  return {
    play,
    setVolume,
    setMuted,
    startMusic,
    stopMusic,
    setMusicVolume,
    setMusicMuted,
  };
}
