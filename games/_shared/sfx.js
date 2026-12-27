// Bộ hiệu ứng âm thanh tổng hợp bằng WebAudio, không dùng mẫu âm.
const MAX_VOICES = 16;

// Mỗi âm gồm vài nốt; t0/dur tính bằng giây, f0/f1 tính bằng Hz.
const SOUNDS = {
  blip: [
    { type: 'triangle', f0: 1200, f1: 1800, t0: 0, dur: 0.07, gain: 0.25 },
  ],
  join: [
    { type: 'triangle', f0: 523.25, t0: 0, dur: 0.14, gain: 0.24 },
    { type: 'triangle', f0: 659.25, t0: 0.11, dur: 0.18, gain: 0.26 },
  ],
  coin: [
    { type: 'square', f0: 987.77, t0: 0, dur: 0.09, gain: 0.15 },
    { type: 'square', f0: 1318.51, t0: 0.08, dur: 0.18, gain: 0.16 },
  ],
  boost: [
    { type: 'sawtooth', f0: 180, f1: 900, t0: 0, dur: 0.38, gain: 0.15 },
    { type: 'triangle', f0: 360, f1: 1800, t0: 0, dur: 0.38, gain: 0.09 },
  ],
  trap: [
    { type: 'sawtooth', f0: 160, f1: 55, t0: 0, dur: 0.42, gain: 0.18 },
    { type: 'square', f0: 80, f1: 42, t0: 0.04, dur: 0.36, gain: 0.07 },
  ],
  boom: [
    { type: 'sine', f0: 150, f1: 28, t0: 0, dur: 0.62, gain: 0.52 },
    { type: 'square', f0: 72, f1: 24, t0: 0, dur: 0.55, gain: 0.14 },
    { type: 'triangle', f0: 48, f1: 20, t0: 0, dur: 0.5, gain: 0.16 },
  ],
  hit: [
    { type: 'square', f0: 220, f1: 70, t0: 0, dur: 0.055, gain: 0.24 },
    { type: 'triangle', f0: 900, f1: 180, t0: 0, dur: 0.04, gain: 0.17 },
  ],
  win: [
    { type: 'triangle', f0: 523.25, t0: 0, dur: 0.22, gain: 0.24 },
    { type: 'triangle', f0: 659.25, t0: 0.1, dur: 0.22, gain: 0.24 },
    { type: 'triangle', f0: 783.99, t0: 0.2, dur: 0.22, gain: 0.24 },
    { type: 'triangle', f0: 1046.5, t0: 0.3, dur: 0.34, gain: 0.28 },
  ],
  lose: [
    { type: 'triangle', f0: 440, f1: 415.3, t0: 0, dur: 0.26, gain: 0.24 },
    { type: 'triangle', f0: 349.23, f1: 329.63, t0: 0.14, dur: 0.26, gain: 0.23 },
    { type: 'sawtooth', f0: 293.66, f1: 220, t0: 0.28, dur: 0.38, gain: 0.17 },
  ],
  horn: [
    { type: 'sawtooth', f0: 233.08, t0: 0, dur: 0.31, gain: 0.19 },
    { type: 'sawtooth', f0: 311.13, t0: 0.29, dur: 0.33, gain: 0.21 },
  ],
  countdown: [
    { type: 'square', f0: 660, t0: 0, dur: 0.16, gain: 0.17 },
    { type: 'triangle', f0: 880, t0: 0, dur: 0.16, gain: 0.09 },
  ],
  levelup: [
    { type: 'triangle', f0: 523.25, t0: 0, dur: 0.18, gain: 0.24 },
    { type: 'triangle', f0: 659.25, t0: 0.1, dur: 0.18, gain: 0.24 },
    { type: 'triangle', f0: 783.99, t0: 0.2, dur: 0.28, gain: 0.28 },
  ],
  freeze: [
    { type: 'sine', f0: 1760, f1: 1320, t0: 0, dur: 0.42, gain: 0.19 },
    { type: 'triangle', f0: 2637, f1: 1760, t0: 0, dur: 0.3, gain: 0.08 },
    { type: 'sine', f0: 1320, f1: 880, t0: 0.15, dur: 0.42, gain: 0.12 },
  ],
  laser: [
    { type: 'sawtooth', f0: 1400, f1: 260, t0: 0, dur: 0.18, gain: 0.14 },
    { type: 'square', f0: 2100, f1: 520, t0: 0, dur: 0.14, gain: 0.08 },
  ],
};

function setParam(param, value, time) {
  if (!param || (typeof param !== 'object' && typeof param !== 'function')) return;
  if (typeof param.setValueAtTime === 'function') {
    param.setValueAtTime(value, time);
  } else {
    param.value = value;
  }
}

function rampParam(param, value, time) {
  if (!param || (typeof param !== 'object' && typeof param !== 'function')) return;
  if (typeof param.exponentialRampToValueAtTime === 'function') {
    param.exponentialRampToValueAtTime(value, time);
  } else if (typeof param.linearRampToValueAtTime === 'function') {
    param.linearRampToValueAtTime(value, time);
  } else {
    param.value = value;
  }
}

function connectNode(from, to) {
  if (from && to && typeof from.connect === 'function') from.connect(to);
}

export function createSfx() {
  let context = null;
  let muted = false;
  let destroyed = false;
  let voices = 0;

  function unlock() {
    if (destroyed) return;
    if (!context) {
      const AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (typeof AudioContextCtor !== 'function') return;
      try {
        context = new AudioContextCtor();
      } catch {
        context = null;
        return;
      }
    }
    if (context && typeof context.resume === 'function') {
      try {
        const pending = context.resume();
        if (pending && typeof pending.catch === 'function') pending.catch(() => {});
      } catch {}
    }
  }

  function play(name, options = {}) {
    if (muted || destroyed || !context) return;
    const notes = SOUNDS[name];
    if (!notes || notes.length === 0) return;
    if (voices >= MAX_VOICES) return;
    if (context.state === 'closed') return;

    const panValue = Number.isFinite(options.pan) ? Math.max(-1, Math.min(1, options.pan)) : 0;
    const rate = Number.isFinite(options.rate) && options.rate > 0 ? options.rate : 1;
    const volume = Number.isFinite(options.gain) && options.gain >= 0 ? options.gain : 1;
    const ctx = context;
    const now = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
    const started = [];
    let remaining = 0;
    let released = false;

    const release = () => {
      if (released) return;
      released = true;
      voices = Math.max(0, voices - 1);
    };

    voices += 1;
    try {
      let panner = null;
      if (typeof ctx.createStereoPanner === 'function') {
        panner = ctx.createStereoPanner();
        if (panner) {
          setParam(panner.pan, panValue, now);
          connectNode(panner, ctx.destination);
        }
      }

      for (const note of notes) {
        const start = now + Math.max(0, Number(note.t0) || 0);
        const duration = Math.max(0.02, Number(note.dur) || 0.05);
        const end = start + duration;
        const osc = ctx.createOscillator();
        const gainNode = ctx.createGain();
        if (!osc || !gainNode) continue;

        osc.type = note.type || 'sine';
        const baseFreq = Number.isFinite(note.f0) && note.f0 > 0 ? note.f0 : 440;
        const targetFreq = Number.isFinite(note.f1) && note.f1 > 0 ? note.f1 : baseFreq;
        const f0 = Math.max(20, baseFreq * rate);
        const f1 = Math.max(20, targetFreq * rate);
        setParam(osc.frequency, f0, start);
        if (f1 !== f0) rampParam(osc.frequency, f1, end);

        const peak = Math.max(0.0002, Math.min(1, (Number(note.gain) || 0.1) * volume));
        const attack = Math.min(0.02, duration * 0.25);
        setParam(gainNode.gain, 0.0001, start);
        rampParam(gainNode.gain, peak, start + attack);
        rampParam(gainNode.gain, 0.0001, end);

        connectNode(osc, gainNode);
        connectNode(gainNode, panner || ctx.destination);

        remaining += 1;
        osc.onended = () => {
          remaining -= 1;
          if (remaining <= 0) release();
        };
        if (typeof osc.start === 'function') osc.start(start);
        if (typeof osc.stop === 'function') osc.stop(end);
        started.push(osc);
      }

      if (remaining === 0) release();
    } catch {
      // Lỗi node giữa chừng vẫn trả lại suất để các âm sau không bị kẹt.
      for (const osc of started) {
        try {
          if (typeof osc.stop === 'function') osc.stop();
        } catch {}
      }
      release();
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
  }

  function isMuted() {
    return muted;
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    voices = 0;
    const ctx = context;
    context = null;
    if (ctx && typeof ctx.close === 'function') {
      try {
        const pending = ctx.close();
        if (pending && typeof pending.catch === 'function') pending.catch(() => {});
      } catch {}
    }
  }

  return { unlock, play, setMuted, isMuted, destroy };
}
