const NOISE_SECONDS = 1;
const IMPULSE_SECONDS = 1.4;
const MAX_MASTER_GAIN = 1.5;
const REVERB_RETURN_GAIN = 0.35;
const noiseBuffers = new WeakMap();

function clampMasterGain(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return 0;
  return Math.min(MAX_MASTER_GAIN, Math.max(0, value));
}

function getSampleRate(ctx) {
  return Number.isFinite(ctx.sampleRate) && ctx.sampleRate > 0 ? ctx.sampleRate : 44100;
}

function setGainValue(node, value) {
  if (node && node.gain) node.gain.value = value;
}

function setParamValue(param, value) {
  if (param) param.value = value;
}

function connectNode(from, to) {
  if (from && to && typeof from.connect === 'function') from.connect(to);
}

function disconnectNode(node) {
  if (!node || typeof node.disconnect !== 'function') return;
  try {
    node.disconnect();
  } catch {
    // Node đã ngắt hoặc lỗi khi dọn vẫn tiếp tục dọn các node còn lại.
  }
}

function createFallbackParam(value) {
  return {
    value,
    setValueAtTime(nextValue) { this.value = nextValue; },
    linearRampToValueAtTime(nextValue) { this.value = nextValue; },
    exponentialRampToValueAtTime(nextValue) { this.value = nextValue; },
    cancelScheduledValues() {},
  };
}

function createFallbackGain(value = 1) {
  return {
    gain: createFallbackParam(value),
    connect() { return this; },
    disconnect() {},
  };
}

function createFallbackBus(options) {
  const sfxIn = createFallbackGain(1);
  const musicIn = createFallbackGain(1);
  const reverbSend = createFallbackGain(0);
  const master = createFallbackGain(clampMasterGain(options.masterGain ?? 1));
  const nodes = [sfxIn, musicIn, reverbSend, master];

  function setMasterGain(value) {
    setGainValue(master, clampMasterGain(value));
  }

  function dispose() {
    for (const node of nodes) disconnectNode(node);
  }

  return { sfxIn, musicIn, reverbSend, master, setMasterGain, dispose };
}

function createImpulseBuffer(ctx) {
  const sampleRate = getSampleRate(ctx);
  const length = Math.max(1, Math.floor(sampleRate * IMPULSE_SECONDS));
  const buffer = ctx.createBuffer(2, length, sampleRate);
  if (!buffer || typeof buffer.getChannelData !== 'function') return null;

  // Dùng LCG cố định để impulse lặp lại được giữa các lần chạy và trong test.
  let state = 0x6d2b79f5;
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < length; index += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const random = state / 0x100000000;
      const decay = Math.pow(1 - index / length, 3);
      data[index] = (random * 2 - 1) * decay;
    }
  }
  return buffer;
}

export function getNoiseBuffer(ctx) {
  if (!ctx || (typeof ctx !== 'object' && typeof ctx !== 'function')) return null;
  if (typeof ctx.createBuffer !== 'function') return null;

  const cached = noiseBuffers.get(ctx);
  if (cached) return cached;

  const sampleRate = getSampleRate(ctx);
  const length = Math.max(1, Math.floor(sampleRate * NOISE_SECONDS));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  if (!buffer || typeof buffer.getChannelData !== 'function') return null;

  // Dùng bộ sinh giả ngẫu nhiên cố định để nhiễu trắng nhất quán khi test.
  let state = 0x12345678;
  const data = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    data[index] = (state / 0x100000000) * 2 - 1;
  }

  noiseBuffers.set(ctx, buffer);
  return buffer;
}

export function createBus(ctx, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  if (!ctx || typeof ctx.createGain !== 'function') return createFallbackBus(opts);

  const sfxIn = ctx.createGain();
  const musicIn = ctx.createGain();
  const reverbSend = ctx.createGain();
  const master = ctx.createGain();
  const nodes = [sfxIn, musicIn, reverbSend, master];

  setGainValue(sfxIn, 1);
  setGainValue(musicIn, 1);
  setGainValue(reverbSend, 1);
  setGainValue(master, clampMasterGain(opts.masterGain ?? 1));

  let compressor = null;
  if (typeof ctx.createDynamicsCompressor === 'function') {
    try {
      compressor = ctx.createDynamicsCompressor();
    } catch {
      compressor = null;
    }
    if (compressor) {
      setParamValue(compressor.threshold, -14);
      setParamValue(compressor.ratio, 6);
      setParamValue(compressor.attack, 0.003);
      setParamValue(compressor.release, 0.2);
      nodes.push(compressor);
    }
  }

  const mixed = compressor || master;
  if (compressor) connectNode(compressor, master);
  connectNode(sfxIn, mixed);
  connectNode(musicIn, mixed);
  connectNode(master, ctx.destination);

  let convolver = null;
  if (typeof ctx.createConvolver === 'function' && typeof ctx.createBuffer === 'function') {
    try {
      const impulse = createImpulseBuffer(ctx);
      const maybeConvolver = impulse ? ctx.createConvolver() : null;
      if (maybeConvolver) {
        maybeConvolver.buffer = impulse;
        convolver = maybeConvolver;
        nodes.push(convolver);
      }
    } catch {
      convolver = null;
    }
  }

  if (convolver) {
    const reverbReturn = ctx.createGain();
    if (reverbReturn) {
      setGainValue(reverbReturn, REVERB_RETURN_GAIN);
      nodes.push(reverbReturn);
      connectNode(reverbSend, convolver);
      connectNode(convolver, reverbReturn);
      connectNode(reverbReturn, mixed);
    } else {
      setGainValue(reverbSend, 0);
      connectNode(reverbSend, mixed);
    }
  } else {
    // Thiếu node vang thì bỏ nhánh ướt, giữ reverbSend câm nối thẳng vào mix.
    setGainValue(reverbSend, 0);
    connectNode(reverbSend, mixed);
  }

  function setMasterGain(value) {
    setGainValue(master, clampMasterGain(value));
  }

  function dispose() {
    for (const node of nodes) disconnectNode(node);
  }

  return { sfxIn, musicIn, reverbSend, master, setMasterGain, dispose };
}
