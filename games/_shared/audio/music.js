import { midiToFreq } from './kit.js';
import { getNoiseBuffer } from './bus.js';

const TIMER_MS = 25;
const LOOKAHEAD = 0.12;
const ATTACK = 0.008;
const RELEASE = 0.06;

function clamp(value, min, max) {
  const number = Number(value);
  if (Number.isNaN(number)) return min;
  return Math.min(max, Math.max(min, number));
}

function disconnectQuietly(node) {
  if (!node) return;
  try {
    node.disconnect();
  } catch {}
}

function createNoopMusic() {
  const api = {
    start() { return api; },
    stop() { return api; },
    setIntensity() { return api; },
    setGain() { return api; },
    isPlaying() { return false; },
    dispose() {},
  };
  return api;
}

function toStepSet(steps) {
  const set = new Set();
  if (Array.isArray(steps)) {
    for (const value of steps) {
      const number = Number(value);
      if (Number.isFinite(number)) set.add(number);
    }
  }
  return set;
}

export function createMusic(ctx, bus, track) {
  if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
    return createNoopMusic();
  }
  const musicIn = bus && bus.musicIn ? bus.musicIn : null;
  if (!musicIn) return createNoopMusic();

  const safeTrack = track && typeof track === 'object' ? track : {};
  const bars = Number(safeTrack.bars) || 1;
  const stepsPerBar = Number(safeTrack.stepsPerBar) || 16;
  const totalSteps = Math.max(1, bars * stepsPerBar);
  const bpm = Number(safeTrack.bpm) || 120;
  const stepDur = 60 / bpm / 4;
  const swing = clamp(safeTrack.swing ?? 0, 0, 1);

  // Lập bảng tra nốt theo step một lần để tick chỉ phát đúng nốt của step hiện tại.
  const layerTable = [];
  const rawLayers = Array.isArray(safeTrack.layers) ? safeTrack.layers : [];
  for (const layer of rawLayers) {
    if (!layer || typeof layer !== 'object') continue;
    const notesByStep = new Map();
    const notes = Array.isArray(layer.notes) ? layer.notes : [];
    for (const note of notes) {
      if (!note || typeof note !== 'object') continue;
      const noteStep = Number(note.step);
      if (!Number.isFinite(noteStep)) continue;
      const key = Math.trunc(noteStep);
      if (!notesByStep.has(key)) notesByStep.set(key, []);
      notesByStep.get(key).push(note);
    }
    layerTable.push({ layer, notesByStep });
  }

  const drums = safeTrack.drums && typeof safeTrack.drums === 'object' ? safeTrack.drums : null;
  const drumSets = drums ? {
    kick: toStepSet(drums.kick),
    snare: toStepSet(drums.snare),
    hat: toStepSet(drums.hat),
  } : null;
  const drumMin = drums && drums.minIntensity && typeof drums.minIntensity === 'object'
    ? drums.minIntensity
    : {};
  const kickMin = Number.isFinite(Number(drumMin.kick)) ? Number(drumMin.kick) : 0;
  const snareMin = Number.isFinite(Number(drumMin.snare)) ? Number(drumMin.snare) : 0;
  const hatMin = Number.isFinite(Number(drumMin.hat)) ? Number(drumMin.hat) : 0;

  let intensity = clamp(safeTrack.intensity ?? 1, 0, 1);
  let musicGain = clamp(safeTrack.gain ?? 1, 0, 1.5);
  let step = 0;
  let nextNoteTime = 0;
  let timer = null;
  let disposed = false;
  const activeNodes = new Set();

  function registerNodes(nodes) {
    for (const node of nodes) activeNodes.add(node);
  }

  function releaseNodes(nodes) {
    for (const node of nodes) {
      activeNodes.delete(node);
      disconnectQuietly(node);
    }
  }

  function scheduleNote(layer, note, when) {
    const midi = Number(note.midi);
    if (!Number.isFinite(midi)) return;

    const osc = ctx.createOscillator();
    if (!osc) return;
    osc.type = layer.wave || 'sine';
    if (osc.frequency) osc.frequency.value = midiToFreq(midi);

    let filter = null;
    if (layer.filter && typeof ctx.createBiquadFilter === 'function') {
      try {
        filter = ctx.createBiquadFilter();
      } catch {
        filter = null;
      }
    }
    if (filter) {
      filter.type = layer.filter.type || 'lowpass';
      const f0 = Number(layer.filter.f0);
      if (filter.frequency && Number.isFinite(f0)) filter.frequency.value = f0;
    }

    const gain = ctx.createGain();
    if (!gain) {
      disconnectQuietly(osc);
      if (filter) disconnectQuietly(filter);
      return;
    }

    const rawLen = Number(note.len);
    const length = Number.isFinite(rawLen) && rawLen >= 0 ? rawLen : 1;
    const rawVel = Number(note.vel);
    const velocity = Number.isFinite(rawVel) ? rawVel : 1;
    const rawLayerGain = Number(layer.gain);
    const layerGain = Number.isFinite(rawLayerGain) ? rawLayerGain : 1;
    const peak = layerGain * velocity * musicGain;
    const releaseStart = when + Math.max(ATTACK, length * stepDur);
    const end = releaseStart + RELEASE;

    if (gain.gain) {
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(peak, when + ATTACK);
      gain.gain.setValueAtTime(peak, releaseStart);
      gain.gain.linearRampToValueAtTime(0, end);
    }

    if (filter) {
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(musicIn);
    osc.start(when);
    osc.stop(end);

    const nodes = filter ? [osc, filter, gain] : [osc, gain];
    registerNodes(nodes);
    osc.onended = () => releaseNodes(nodes);
  }

  function toneHit(when, fromFreq, toFreq, duration, level, type = 'sine') {
    if (typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') return;
    const osc = ctx.createOscillator();
    if (!osc) return;
    osc.type = type;
    if (osc.frequency) {
      osc.frequency.setValueAtTime(fromFreq, when);
      if (toFreq !== fromFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, toFreq), when + duration);
      }
    }
    const gain = ctx.createGain();
    if (!gain) {
      disconnectQuietly(osc);
      return;
    }
    if (gain.gain) {
      gain.gain.setValueAtTime(level, when);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    }
    osc.connect(gain);
    gain.connect(musicIn);
    osc.start(when);
    osc.stop(when + duration);
    const nodes = [osc, gain];
    registerNodes(nodes);
    osc.onended = () => releaseNodes(nodes);
  }

  function noiseHit(when, filterType, frequency, duration, level) {
    if (
      typeof ctx.createBufferSource !== 'function'
      || typeof ctx.createBiquadFilter !== 'function'
      || typeof ctx.createGain !== 'function'
    ) return;

    let buffer = null;
    try {
      buffer = getNoiseBuffer(ctx);
    } catch {
      buffer = null;
    }
    if (!buffer) return;

    const source = ctx.createBufferSource();
    if (!source) return;
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    if (!filter) {
      disconnectQuietly(source);
      return;
    }
    filter.type = filterType;
    if (filter.frequency) filter.frequency.value = frequency;
    const gain = ctx.createGain();
    if (!gain) {
      disconnectQuietly(source);
      disconnectQuietly(filter);
      return;
    }
    if (gain.gain) {
      gain.gain.setValueAtTime(level, when);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    }
    source.connect(filter);
    filter.connect(gain);
    gain.connect(musicIn);
    source.start(when);
    source.stop(when + duration);
    const nodes = [source, filter, gain];
    registerNodes(nodes);
    source.onended = () => releaseNodes(nodes);
  }

  function scheduleDrums(when) {
    if (!drumSets) return;
    const barStep = step % stepsPerBar;
    if (drumSets.kick.has(barStep) && intensity >= kickMin) {
      toneHit(when, 150, 45, 0.18, 0.9 * musicGain);
    }
    if (drumSets.snare.has(barStep) && intensity >= snareMin) {
      noiseHit(when, 'bandpass', 1800, 0.14, 0.7 * musicGain);
      toneHit(when, 200, 200, 0.14, 0.45 * musicGain);
    }
    if (drumSets.hat.has(barStep) && intensity >= hatMin) {
      noiseHit(when, 'highpass', 7000, 0.04, 0.35 * musicGain);
    }
  }

  function tick() {
    if (disposed || timer == null) return;
    const currentTime = Number(ctx.currentTime);
    const now = Number.isFinite(currentTime) ? currentTime : 0;
    while (nextNoteTime < now + LOOKAHEAD) {
      const when = nextNoteTime + (step % 2 === 1 ? swing * stepDur : 0);
      for (const entry of layerTable) {
        const { layer, notesByStep } = entry;
        const rawMin = Number(layer.minIntensity);
        const minIntensity = Number.isFinite(rawMin) && rawMin !== 0 ? rawMin : 0;
        if (intensity < minIntensity) continue;
        const notes = notesByStep.get(step);
        if (!notes) continue;
        for (const note of notes) scheduleNote(layer, note, when);
      }
      scheduleDrums(when);
      step = (step + 1) % totalSteps;
      nextNoteTime += stepDur;
    }
  }

  const api = {
    start() {
      if (disposed || timer != null) return api;
      step = 0;
      const currentTime = Number(ctx.currentTime);
      nextNoteTime = (Number.isFinite(currentTime) ? currentTime : 0) + 0.05;
      timer = setInterval(tick, TIMER_MS);
      return api;
    },
    stop() {
      if (timer != null) {
        clearInterval(timer);
        timer = null;
      }
      return api;
    },
    setIntensity(value) {
      intensity = clamp(value, 0, 1);
      return api;
    },
    setGain(value) {
      musicGain = clamp(value, 0, 1.5);
      return api;
    },
    isPlaying() {
      return timer != null;
    },
    dispose() {
      if (disposed) return;
      api.stop();
      for (const node of Array.from(activeNodes)) disconnectQuietly(node);
      activeNodes.clear();
      disposed = true;
    },
  };

  return api;
}

export default createMusic;
