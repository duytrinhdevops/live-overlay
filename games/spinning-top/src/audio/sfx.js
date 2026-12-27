import { LIMITS } from '../core/config.js';
import { sampleKeyFor } from './samples.js';

export const SFX_NAMES = ['hit', 'out', 'dash', 'shockwave', 'shield', 'boost', 'revive', 'join', 'tick', 'go', 'win', 'ko', 'pickup', 'heal', 'giant', 'magnet', 'wall'];

const MAX_SOUND_SECONDS = 0.6;
const ATTACK_SECONDS = 0.005;
const SILENCE = 0.0001;

function clamp01(value, fallback = 0) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  if (number < 0) return 0;
  if (number > 1) return 1;
  return number;
}

function powerLevel(power) {
  return 0.35 + 0.65 * power;
}

function applyEnvelope(param, start, peak, end, attack) {
  const attackEnd = Math.min(start + attack, end - 0.001);
  param.setValueAtTime(SILENCE, start);
  param.linearRampToValueAtTime(Math.max(SILENCE, peak), attackEnd);
  param.exponentialRampToValueAtTime(SILENCE, end);
}

function addOsc(builder, opts) {
  const start = builder.t0 + (opts.start || 0);
  const end = Math.min(start + opts.dur, builder.t0 + MAX_SOUND_SECONDS);
  if (!(end > start)) return;

  const osc = builder.ctx.createOscillator();
  osc.type = opts.type || 'sine';
  if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
    osc.frequency.setValueAtTime(opts.freqStart, start);
    osc.frequency.exponentialRampToValueAtTime(opts.freqEnd, end);
  } else {
    osc.frequency.setValueAtTime(opts.freqStart, start);
  }

  const gain = builder.ctx.createGain();
  const attack = Math.min(ATTACK_SECONDS, (end - start) * 0.25);
  applyEnvelope(gain.gain, start, opts.peak, end, attack);
  osc.connect(gain);
  gain.connect(builder.master);
  builder.sources.push({ node: osc, startAt: start, stopAt: end });
}

function addNoise(builder, opts) {
  const start = builder.t0 + (opts.start || 0);
  const end = Math.min(start + opts.dur, builder.t0 + MAX_SOUND_SECONDS);
  if (!(end > start)) return;

  const sampleRate = builder.ctx.sampleRate || 44100;
  const length = Math.max(1, Math.floor(sampleRate * (end - start)));
  const buffer = builder.ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  // Nhiễu tất định để không phụ thuộc Math.random và dễ tái lập khi test.
  let seed = 0x1a2b3c4d;
  for (let i = 0; i < length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const sample = seed / 2147483648 - 1;
    const remain = 1 - i / length;
    data[i] = sample * remain * remain;
  }

  const source = builder.ctx.createBufferSource();
  source.buffer = buffer;
  const gain = builder.ctx.createGain();
  const attack = Math.min(ATTACK_SECONDS, (end - start) * 0.25);
  applyEnvelope(gain.gain, start, opts.peak, end, attack);
  source.connect(gain);
  gain.connect(builder.master);
  builder.sources.push({ node: source, startAt: start, stopAt: end });
}

const SOUND_BUILDERS = {
  hit(builder) {
    const freq = 180 + 140 * builder.p;
    addOsc(builder, {
      type: 'square',
      freqStart: freq,
      freqEnd: freq * 0.65,
      dur: 0.12,
      peak: 0.24 * powerLevel(builder.p),
    });
  },
  out(builder) {
    addOsc(builder, {
      type: 'sawtooth',
      freqStart: 400,
      freqEnd: 80,
      dur: 0.35,
      peak: 0.24 * powerLevel(builder.p),
    });
  },
  dash(builder) {
    addOsc(builder, {
      type: 'sine',
      freqStart: 200,
      freqEnd: 900,
      dur: 0.2,
      peak: 0.3 * powerLevel(builder.p),
    });
  },
  shockwave(builder) {
    addOsc(builder, {
      type: 'sine',
      freqStart: 90,
      freqEnd: 40,
      dur: 0.5,
      peak: 0.4 * powerLevel(builder.p),
    });
    addNoise(builder, { dur: 0.45, peak: 0.16 * powerLevel(builder.p) });
  },
  shield(builder) {
    addOsc(builder, {
      type: 'sine',
      freqStart: 660,
      start: 0,
      dur: 0.22,
      peak: 0.24 * powerLevel(builder.p),
    });
    addOsc(builder, {
      type: 'sine',
      freqStart: 990,
      start: 0.14,
      dur: 0.26,
      peak: 0.24 * powerLevel(builder.p),
    });
  },
  boost(builder) {
    addOsc(builder, {
      type: 'triangle',
      freqStart: 200,
      freqEnd: 600,
      dur: 0.3,
      peak: 0.28 * powerLevel(builder.p),
    });
  },
  revive(builder) {
    const notes = [440, 554.37, 659.25];
    for (let i = 0; i < notes.length; i += 1) {
      addOsc(builder, {
        type: 'triangle',
        freqStart: notes[i],
        start: i * 0.1,
        dur: 0.18,
        peak: 0.24 * powerLevel(builder.p),
      });
    }
  },
  join(builder) {
    addOsc(builder, {
      type: 'sine',
      freqStart: 520,
      freqEnd: 660,
      dur: 0.1,
      peak: 0.2 * powerLevel(builder.p),
    });
  },
  tick(builder) {
    addOsc(builder, {
      type: 'sine',
      freqStart: 880,
      dur: 0.06,
      peak: 0.22 * powerLevel(builder.p),
    });
  },
  go(builder) {
    addOsc(builder, {
      type: 'sine',
      freqStart: 1320,
      dur: 0.25,
      peak: 0.3 * powerLevel(builder.p),
    });
  },
  win(builder) {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i += 1) {
      const last = i === notes.length - 1;
      addOsc(builder, {
        type: 'triangle',
        freqStart: notes[i],
        start: i * 0.12,
        dur: last ? 0.21 : 0.16,
        peak: 0.22 * powerLevel(builder.p),
      });
    }
  },
  ko(builder) {
    addOsc(builder, {
      type: 'sine',
      freqStart: 140,
      freqEnd: 45,
      dur: 0.45,
      peak: 0.42 * powerLevel(builder.p),
    });
    addNoise(builder, {
      dur: 0.12,
      peak: 0.22 * powerLevel(builder.p),
    });
  },
  pickup(builder) {
    const notes = [659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i += 1) {
      addOsc(builder, {
        type: 'triangle',
        freqStart: notes[i],
        start: i * 0.075,
        dur: 0.1,
        peak: 0.22 * powerLevel(builder.p),
      });
    }
  },
  wall(builder) {
    addOsc(builder, { type: 'square', freqStart: 130, freqEnd: 80, dur: 0.09, peak: 0.16 * powerLevel(builder.p) });
  },
  giant(builder) {
    addOsc(builder, { type: 'sawtooth', freqStart: 110, freqEnd: 55, dur: 0.5, peak: 0.26 * powerLevel(builder.p) });
  },
  magnet(builder) {
    addOsc(builder, { type: 'sine', freqStart: 220, freqEnd: 330, dur: 0.45, peak: 0.2 * powerLevel(builder.p) });
    addOsc(builder, { type: 'sine', freqStart: 226, freqEnd: 338, dur: 0.45, peak: 0.16 * powerLevel(builder.p) });
  },
  heal(builder) {
    const notes = [523.25, 783.99];
    for (let i = 0; i < notes.length; i += 1) {
      addOsc(builder, {
        type: 'sine',
        freqStart: notes[i],
        start: i * 0.12,
        dur: 0.28,
        peak: 0.18 * powerLevel(builder.p),
      });
    }
  },
};

export function createSfx({
  AudioContextClass,
  now = () => Date.now(),
  maxVoices = LIMITS.maxVoices,
  minGapMs = LIMITS.sfxMinGapMs,
  volume = 0.5,
  samples = null,
  rng = Math.random,
  maxHitVoices = 3,
} = {}) {
  const validNames = new Set(SFX_NAMES);
  const lastPlayed = Object.create(null);
  const voiceLimit = Number.isFinite(maxVoices) ? maxVoices : LIMITS.maxVoices;
  const gapMs = Number.isFinite(minGapMs) ? minGapMs : LIMITS.sfxMinGapMs;

  let ctx = null;
  let master = null;
  let activeVoices = 0;
  let currentVolume = clamp01(volume, 0.5);
  let ambience = null;
  let ambienceWanted = false;
  // Tiếng va chạm có ngân sách riêng để không chiếm hết giọng của các âm quan trọng (hạ gục, sóng xung kích, thắng...).
  const activeByName = Object.create(null);
  const hitCap = Number.isFinite(maxHitVoices) ? maxHitVoices : 3;
  // Đập tường dùng chung ngân sách giọng với va chạm.
  const budgetKey = (name) => (name === 'wall' ? 'hit' : name);
  const countStart = (name) => { const key = budgetKey(name); activeByName[key] = (activeByName[key] || 0) + 1; };
  const countEnd = (name) => { const key = budgetKey(name); activeByName[key] = Math.max(0, (activeByName[key] || 0) - 1); };

  function ensureContext() {
    if (ctx || typeof AudioContextClass !== 'function') return ctx;
    try {
      const created = new AudioContextClass();
      const gain = created.createGain();
      if (gain.gain) gain.gain.value = currentVolume;
      if (typeof gain.connect === 'function') gain.connect(created.destination);
      ctx = created;
      master = gain;
    } catch {
      ctx = null;
      master = null;
    }
    return ctx;
  }

  function startVoice(activeCtx, name, power) {
    const t0 = activeCtx.currentTime;
    const sources = [];
    const builder = { ctx: activeCtx, master, t0, p: power, sources };
    SOUND_BUILDERS[name](builder);
    if (sources.length === 0) return false;

    const voice = { remaining: sources.length, done: false };
    const finish = () => {
      if (voice.done) return;
      voice.done = true;
      activeVoices = Math.max(0, activeVoices - 1);
      countEnd(name);
    };

    for (let i = 0; i < sources.length; i += 1) {
      sources[i].node.onended = () => {
        voice.remaining -= 1;
        if (voice.remaining <= 0) finish();
      };
    }

    activeVoices += 1;
    countStart(name);
    try {
      for (let i = 0; i < sources.length; i += 1) {
        const source = sources[i];
        source.node.start(source.startAt);
        source.node.stop(source.stopAt);
      }
    } catch {
      voice.done = true;
      activeVoices = Math.max(0, activeVoices - 1);
      countEnd(name);
      return false;
    }
    return true;
  }

  // Phát mẫu: tốc độ lệch ngẫu nhiên +-4% cho đỡ nhàm khi lặp lại; âm lượng theo power với cú đánh.
  function startSample(activeCtx, entry, name, power) {
    const source = activeCtx.createBufferSource();
    source.buffer = entry.buffer;
    if (source.playbackRate) source.playbackRate.value = 1 + (rng() - 0.5) * 0.08;
    const gain = activeCtx.createGain();
    const level = name === 'hit' || name === 'ko' ? 0.55 + 0.45 * power : 1;
    gain.gain.value = entry.gain * level;
    source.connect(gain);
    gain.connect(master);
    let done = false;
    source.onended = () => {
      if (done) return;
      done = true;
      activeVoices = Math.max(0, activeVoices - 1);
      countEnd(name);
    };
    activeVoices += 1;
    countStart(name);
    try {
      source.start(activeCtx.currentTime);
    } catch {
      done = true;
      activeVoices = Math.max(0, activeVoices - 1);
      countEnd(name);
      return false;
    }
    return true;
  }

  function sampleEntry(name, power) {
    if (!samples || typeof samples.get !== 'function') return null;
    const key = sampleKeyFor(name, power);
    return key ? samples.get(key) : null;
  }

  function loadSamples() {
    const activeCtx = ensureContext();
    if (!activeCtx || !samples || typeof samples.load !== 'function') return Promise.resolve(0);
    return samples.load(activeCtx).then((count) => {
      if (ambienceWanted) applyAmbience(true);
      return count;
    }, () => 0);
  }

  // Âm nền khán đài lặp liền mạch: vào dần khi bật, tắt dần khi tắt; không tính vào số giọng đồng thời.
  function applyAmbience(on) {
    const activeCtx = ensureContext();
    if (!activeCtx || !master || !samples || typeof samples.get !== 'function') return;
    const entry = samples.get('crowd');
    if (on) {
      if (ambience || !entry) return;
      const source = activeCtx.createBufferSource();
      source.buffer = entry.buffer;
      source.loop = true;
      const gain = activeCtx.createGain();
      const now0 = activeCtx.currentTime;
      gain.gain.setValueAtTime(0.0001, now0);
      gain.gain.linearRampToValueAtTime(entry.gain, now0 + 1);
      source.connect(gain);
      gain.connect(master);
      try {
        source.start(now0);
        ambience = { source, gain };
      } catch {
        ambience = null;
      }
      return;
    }
    if (!ambience) return;
    const { source, gain } = ambience;
    ambience = null;
    try {
      const now0 = activeCtx.currentTime;
      gain.gain.cancelScheduledValues(now0);
      gain.gain.setValueAtTime(gain.gain.value, now0);
      gain.gain.linearRampToValueAtTime(0.0001, now0 + 0.8);
      source.stop(now0 + 0.9);
    } catch {
      // Nguồn đã dừng thì thôi.
    }
  }

  function setAmbience(on) {
    ambienceWanted = Boolean(on);
    if (typeof AudioContextClass !== 'function') return;
    applyAmbience(ambienceWanted);
  }

  function unlock() {
    const activeCtx = ensureContext();
    if (!activeCtx || activeCtx.state !== 'suspended' || typeof activeCtx.resume !== 'function') return;
    try {
      const pending = activeCtx.resume();
      if (pending && typeof pending.catch === 'function') pending.catch(() => {});
    } catch {
      // Trình duyệt có thể chặn âm thanh; lần tương tác sau sẽ thử lại.
    }
  }

  function play(name, power = 1) {
    if (typeof AudioContextClass !== 'function') return false;
    if (!validNames.has(name)) return false;
    if (currentVolume <= 0) return false;
    if (activeVoices >= voiceLimit) return false;
    if (budgetKey(name) === 'hit' && (activeByName.hit || 0) >= hitCap) return false;

    const time = now();
    const previous = lastPlayed[name];
    if (previous !== undefined && time - previous < gapMs) return false;

    const activeCtx = ensureContext();
    if (!activeCtx || !master) return false;

    let started = false;
    const level = clamp01(power, 1);
    try {
      const entry = sampleEntry(name, level);
      started = entry ? startSample(activeCtx, entry, name, level) : startVoice(activeCtx, name, level);
    } catch {
      started = false;
    }
    if (!started) return false;
    lastPlayed[name] = time;
    return true;
  }

  function setVolume(value) {
    currentVolume = clamp01(value, 0);
    if (master && master.gain) master.gain.value = currentVolume;
  }

  function voices() {
    return activeVoices;
  }

  return { unlock, play, setVolume, voices, loadSamples, setAmbience };
}
