import { getNoiseBuffer } from './bus.js';

const MIN_FREQ = 20;
const FLOOR_GAIN = 0.0001;
const ATTACK_MAX = 0.015;
const STOP_TAIL = 0.05;

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

function clampPan(value) {
  if (!isFiniteNumber(value)) return 0;
  return Math.max(-1, Math.min(1, value));
}

function setParamValue(param, value, time) {
  if (!param) return;
  param.value = value;
  if (typeof param.setValueAtTime === 'function') param.setValueAtTime(value, time);
}

function rampLinear(param, value, time) {
  if (!param) return;
  if (typeof param.linearRampToValueAtTime === 'function') {
    param.linearRampToValueAtTime(value, time);
  } else {
    param.value = value;
  }
}

function rampExponential(param, value, time) {
  if (!param) return;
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

function disconnectNodes(nodes) {
  for (const node of nodes) {
    if (!node || typeof node.disconnect !== 'function') continue;
    try {
      node.disconnect();
    } catch {
      // Lỗi dọn node này không chặn việc dọn các node còn lại.
    }
  }
}

export function playVoice(ctx, bus, def, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const soundDef = def && typeof def === 'object' ? def : {};
  const layers = Array.isArray(soundDef.layers) ? soundDef.layers : [];
  const onEnd = typeof opts.onEnd === 'function' ? opts.onEnd : null;
  const nodes = [];
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    disconnectNodes(nodes);
    if (onEnd) {
      try {
        onEnd();
      } catch {
        // Callback kết thúc lỗi không được làm hỏng luồng âm thanh.
      }
    }
  };

  if (!ctx || (typeof ctx !== 'object' && typeof ctx !== 'function')) {
    finish();
    return { nodes, endsAt: 0 };
  }

  const now = isFiniteNumber(ctx.currentTime) ? ctx.currentTime : 0;
  let mix = null;
  try {
    if (typeof ctx.createGain !== 'function') throw new Error('thiếu GainNode');
    mix = ctx.createGain();
    if (!mix) throw new Error('không tạo được GainNode');
    nodes.push(mix);
    setParamValue(mix.gain, 1, now);
  } catch {
    finish();
    return { nodes, endsAt: now };
  }

  const rate = isFiniteNumber(opts.rate) && opts.rate > 0 ? opts.rate : 1;
  const defGain = isFiniteNumber(soundDef.gain) ? soundDef.gain : 1;
  const optionsGain = isFiniteNumber(opts.gain) ? opts.gain : 1;
  const pan = clampPan(opts.pan ?? soundDef.pan);

  let output = mix;
  if (typeof ctx.createStereoPanner === 'function') {
    try {
      const panner = ctx.createStereoPanner();
      if (panner) {
        nodes.push(panner);
        setParamValue(panner.pan, pan, now);
        connectNode(mix, panner);
        output = panner;
      }
    } catch {
      // Thiếu hoặc lỗi panner thì vẫn phát thẳng vào bus.
    }
  }

  if (bus && bus.sfxIn) connectNode(output, bus.sfxIn);

  if (bus && bus.reverbSend && typeof ctx.createGain === 'function') {
    try {
      const send = ctx.createGain();
      if (send) {
        nodes.push(send);
        setParamValue(send.gain, isFiniteNumber(soundDef.reverb) ? soundDef.reverb : 0, now);
        connectNode(output, send);
        connectNode(send, bus.reverbSend);
      }
    } catch {
      // Nhánh vang lỗi không được chặn tiếng chính.
    }
  }

  let pending = 0;
  let maxEnd = 0;

  const handleSourceEnded = () => {
    pending -= 1;
    if (pending <= 0) finish();
  };

  for (const layer of layers) {
    try {
      if (!layer || typeof layer !== 'object') throw new Error('lớp không hợp lệ');
      const t0 = layer.t0;
      const dur = layer.dur;
      const layerGain = layer.gain;
      if (
        !isFiniteNumber(t0) || t0 < 0
        || !isFiniteNumber(dur) || dur <= 0
        || !isFiniteNumber(layerGain) || layerGain <= 0
      ) {
        throw new Error('tham số lớp không hợp lệ');
      }

      const start = now + t0;
      const end = start + dur;
      const attackEnd = start + Math.min(ATTACK_MAX, dur * 0.25);
      const stopAt = end + STOP_TAIL;
      const rawPeak = layerGain * defGain * optionsGain;
      const peak = rawPeak > 0 ? Math.min(1, rawPeak) : FLOOR_GAIN;

      if (typeof ctx.createGain !== 'function') throw new Error('thiếu GainNode');
      const env = ctx.createGain();
      if (!env) throw new Error('không tạo được GainNode đường bao');
      nodes.push(env);
      if (env.gain) {
        if (typeof env.gain.setValueAtTime === 'function') env.gain.setValueAtTime(FLOOR_GAIN, start);
        else env.gain.value = FLOOR_GAIN;
        rampLinear(env.gain, peak, attackEnd);
        rampExponential(env.gain, FLOOR_GAIN, end);
      }
      connectNode(env, mix);

      if (layer.kind === 'osc') {
        if (!isFiniteNumber(layer.f0) || layer.f0 <= 0 || !isFiniteNumber(layer.f1) || layer.f1 <= 0) {
          throw new Error('tần số không hợp lệ');
        }
        if (typeof ctx.createOscillator !== 'function') throw new Error('thiếu OscillatorNode');

        const osc = ctx.createOscillator();
        if (!osc) throw new Error('không tạo được OscillatorNode');
        nodes.push(osc);
        osc.type = layer.type || 'sine';

        const from = Math.max(MIN_FREQ, layer.f0 * rate);
        const to = Math.max(MIN_FREQ, layer.f1 * rate);
        if (osc.frequency) {
          if (typeof osc.frequency.setValueAtTime === 'function') osc.frequency.setValueAtTime(from, start);
          else osc.frequency.value = from;
          rampExponential(osc.frequency, to, end);
        }
        if (layer.detune !== undefined) {
          if (!isFiniteNumber(layer.detune)) throw new Error('detune không hợp lệ');
          setParamValue(osc.detune, layer.detune, start);
        }
        connectNode(osc, env);

        let vibratoOsc = null;
        if (layer.vibrato !== undefined) {
          if (!layer.vibrato || typeof layer.vibrato !== 'object') {
            throw new Error('vibrato không hợp lệ');
          }
          const vibratoRate = isFiniteNumber(layer.vibrato.rate) ? layer.vibrato.rate : 5;
          const vibratoDepth = isFiniteNumber(layer.vibrato.depth) ? layer.vibrato.depth : 0;
          if (typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
            throw new Error('thiếu node vibrato');
          }
          vibratoOsc = ctx.createOscillator();
          if (!vibratoOsc) throw new Error('không tạo được LFO');
          nodes.push(vibratoOsc);
          vibratoOsc.type = 'sine';
          if (vibratoOsc.frequency) {
            if (typeof vibratoOsc.frequency.setValueAtTime === 'function') {
              vibratoOsc.frequency.setValueAtTime(Math.max(0, vibratoRate), start);
            } else {
              vibratoOsc.frequency.value = Math.max(0, vibratoRate);
            }
          }
          const vibratoGain = ctx.createGain();
          if (!vibratoGain) throw new Error('không tạo được GainNode vibrato');
          nodes.push(vibratoGain);
          setParamValue(vibratoGain.gain, vibratoDepth, start);
          connectNode(vibratoOsc, vibratoGain);
          connectNode(vibratoGain, osc.frequency);
        }

        osc.onended = handleSourceEnded;
        pending += 1;
        try {
          if (vibratoOsc) {
            vibratoOsc.start(start);
            vibratoOsc.stop(stopAt);
          }
          osc.start(start);
          osc.stop(stopAt);
        } catch (error) {
          pending -= 1;
          osc.onended = null;
          try { osc.stop(); } catch {}
          if (vibratoOsc) {
            try { vibratoOsc.stop(); } catch {}
          }
          throw error;
        }
        maxEnd = Math.max(maxEnd, t0 + dur);
      } else if (layer.kind === 'noise') {
        const filterDef = layer.filter;
        if (
          !filterDef || typeof filterDef !== 'object'
          || !isFiniteNumber(filterDef.f0) || filterDef.f0 <= 0
          || !isFiniteNumber(filterDef.f1) || filterDef.f1 <= 0
        ) {
          throw new Error('bộ lọc không hợp lệ');
        }
        if (typeof ctx.createBufferSource !== 'function' || typeof ctx.createBiquadFilter !== 'function') {
          throw new Error('thiếu node nhiễu');
        }
        const buffer = getNoiseBuffer(ctx);
        if (!buffer) throw new Error('không có noise buffer');

        const source = ctx.createBufferSource();
        if (!source) throw new Error('không tạo được BufferSource');
        nodes.push(source);
        source.buffer = buffer;
        source.loop = true;

        const filter = ctx.createBiquadFilter();
        if (!filter) throw new Error('không tạo được BiquadFilter');
        nodes.push(filter);
        filter.type = filterDef.type || 'lowpass';
        if (filter.frequency) {
          if (typeof filter.frequency.setValueAtTime === 'function') {
            filter.frequency.setValueAtTime(Math.max(MIN_FREQ, filterDef.f0), start);
          } else {
            filter.frequency.value = Math.max(MIN_FREQ, filterDef.f0);
          }
          rampExponential(filter.frequency, Math.max(MIN_FREQ, filterDef.f1), end);
        }
        setParamValue(filter.Q, isFiniteNumber(filterDef.q) ? filterDef.q : 1, start);
        connectNode(source, filter);
        connectNode(filter, env);

        source.onended = handleSourceEnded;
        pending += 1;
        try {
          source.start(start);
          source.stop(stopAt);
        } catch (error) {
          pending -= 1;
          source.onended = null;
          try { source.stop(); } catch {}
          throw error;
        }
        maxEnd = Math.max(maxEnd, t0 + dur);
      } else {
        throw new Error('loại lớp không hợp lệ');
      }
    } catch {
      // Bỏ qua nốt hỏng để các nốt khác trong cùng âm vẫn phát bình thường.
    }
  }

  if (pending === 0) finish();
  return { nodes, endsAt: now + maxEnd };
}
