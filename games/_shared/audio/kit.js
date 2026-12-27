const OSC_TYPES = ['sine', 'square', 'triangle', 'sawtooth'];
const FILTER_TYPES = ['lowpass', 'highpass', 'bandpass'];

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

export function midiToFreq(note) {
  return 440 * 2 ** ((note - 69) / 12);
}

export function tone(type, f0, f1, t0, dur, gain, extra) {
  return {
    kind: 'osc',
    type,
    f0,
    f1: f1 == null ? f0 : f1,
    t0,
    dur,
    gain,
    ...(extra || {}),
  };
}

export function noiseBurst(filterType, f0, f1, t0, dur, gain, q) {
  return {
    kind: 'noise',
    filter: { type: filterType, f0, f1, q: q || 1 },
    t0,
    dur,
    gain,
  };
}

export function chord(type, midiNotes, t0, dur, gain) {
  const notes = Array.isArray(midiNotes) ? midiNotes : [];
  if (notes.length === 0) return [];
  const noteGain = gain / Math.sqrt(notes.length);
  return notes.map((note) => {
    const freq = midiToFreq(note);
    return tone(type, freq, freq, t0, dur, noteGain);
  });
}

export function arp(type, midiNotes, t0, step, dur, gain) {
  const notes = Array.isArray(midiNotes) ? midiNotes : [];
  return notes.map((note, index) => {
    const freq = midiToFreq(note);
    return tone(type, freq, freq, t0 + index * step, dur, gain);
  });
}

export function sound(layers, options) {
  const opts = options || {};
  return {
    layers: layers.flat(),
    reverb: opts.reverb || 0,
    gain: opts.gain || 1,
    pan: opts.pan || 0,
  };
}

export function validateSound(def) {
  const errors = [];
  if (!def || typeof def !== 'object') {
    return ['định nghĩa âm không hợp lệ'];
  }

  const layers = Array.isArray(def.layers) ? def.layers : [];
  if (!Array.isArray(def.layers) || layers.length === 0) {
    errors.push('layers không được rỗng');
  }

  if (!isFiniteNumber(def.reverb)) {
    errors.push('reverb phải là số hữu hạn');
  } else if (def.reverb < 0 || def.reverb > 1) {
    errors.push('reverb phải trong khoảng 0..1');
  }

  if (!isFiniteNumber(def.gain)) {
    errors.push('gain phải là số hữu hạn');
  } else if (def.gain <= 0 || def.gain > 1) {
    errors.push('gain phải > 0 và <= 1');
  }

  if (!isFiniteNumber(def.pan)) {
    errors.push('pan phải là số hữu hạn');
  }

  let maxEnd = 0;
  let hasEnd = false;

  layers.forEach((layer, index) => {
    const prefix = `lớp ${index + 1}`;
    if (!layer || typeof layer !== 'object') {
      errors.push(`${prefix} không hợp lệ`);
      return;
    }

    if (!isFiniteNumber(layer.t0) || layer.t0 < 0) {
      errors.push(`${prefix}: t0 phải >= 0`);
    }
    if (!isFiniteNumber(layer.dur) || layer.dur <= 0) {
      errors.push(`${prefix}: dur phải > 0`);
    }
    if (!isFiniteNumber(layer.gain) || layer.gain <= 0 || layer.gain > 1) {
      errors.push(`${prefix}: gain phải > 0 và <= 1`);
    }

    if (isFiniteNumber(layer.t0) && isFiniteNumber(layer.dur)) {
      const end = layer.t0 + layer.dur;
      if (!hasEnd || end > maxEnd) {
        maxEnd = end;
        hasEnd = true;
      }
    }

    if (layer.detune !== undefined && !isFiniteNumber(layer.detune)) {
      errors.push(`${prefix}: detune phải là số hữu hạn`);
    }
    if (layer.vibrato !== undefined) {
      if (!layer.vibrato || typeof layer.vibrato !== 'object') {
        errors.push(`${prefix}: vibrato không hợp lệ`);
      } else {
        if (layer.vibrato.rate !== undefined && !isFiniteNumber(layer.vibrato.rate)) {
          errors.push(`${prefix}: vibrato.rate phải là số hữu hạn`);
        }
        if (layer.vibrato.depth !== undefined && !isFiniteNumber(layer.vibrato.depth)) {
          errors.push(`${prefix}: vibrato.depth phải là số hữu hạn`);
        }
      }
    }

    if (layer.kind === 'osc') {
      if (!OSC_TYPES.includes(layer.type)) {
        errors.push(`${prefix}: type không hợp lệ`);
      }
      if (!isFiniteNumber(layer.f0) || layer.f0 <= 0) {
        errors.push(`${prefix}: f0 phải > 0`);
      }
      if (!isFiniteNumber(layer.f1) || layer.f1 <= 0) {
        errors.push(`${prefix}: f1 phải > 0`);
      }
    } else if (layer.kind === 'noise') {
      const filter = layer.filter;
      if (!filter || typeof filter !== 'object') {
        errors.push(`${prefix}: thiếu filter`);
      } else {
        if (!FILTER_TYPES.includes(filter.type)) {
          errors.push(`${prefix}: filter.type không hợp lệ`);
        }
        if (!isFiniteNumber(filter.f0) || filter.f0 <= 0) {
          errors.push(`${prefix}: filter.f0 phải > 0`);
        }
        if (!isFiniteNumber(filter.f1) || filter.f1 <= 0) {
          errors.push(`${prefix}: filter.f1 phải > 0`);
        }
        if (!isFiniteNumber(filter.q) || filter.q <= 0) {
          errors.push(`${prefix}: filter.q phải > 0`);
        }
      }
    } else {
      errors.push(`${prefix}: kind không hợp lệ`);
    }
  });

  if (hasEnd && maxEnd > 6) {
    errors.push('tổng độ dài âm vượt quá 6 giây');
  }

  return errors;
}
