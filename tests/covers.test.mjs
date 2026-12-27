import assert from 'node:assert/strict';
import { COVER_KEYS, drawCover } from '../src/ui/covers.js';

const CONTEXT_METHODS = [
  'save',
  'restore',
  'translate',
  'scale',
  'rotate',
  'beginPath',
  'moveTo',
  'lineTo',
  'arc',
  'closePath',
  'rect',
  'fill',
  'stroke',
  'fillRect',
  'strokeRect',
  'createLinearGradient',
  'createRadialGradient',
];

function formatValue(value) {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'object') return '[object]';
  return String(value);
}

function createMockContext() {
  const calls = [];
  const target = {};
  for (const name of CONTEXT_METHODS) {
    target[name] = (...args) => {
      calls.push(`${name}(${args.map(formatValue).join(',')})`);
      if (name === 'createLinearGradient' || name === 'createRadialGradient') {
        return {
          addColorStop(offset, color) {
            calls.push(`addColorStop(${formatValue(offset)},${formatValue(color)})`);
          },
        };
      }
      return undefined;
    };
  }

  const ctx = new Proxy(target, {
    get(obj, prop) {
      return Object.prototype.hasOwnProperty.call(obj, prop) ? obj[prop] : undefined;
    },
    set(obj, prop, value) {
      calls.push(`set ${String(prop)}=${formatValue(value)}`);
      obj[prop] = value;
      return true;
    },
  });
  return { ctx, calls };
}

function createMockCanvas() {
  const { ctx, calls } = createMockContext();
  const canvas = {
    width: 0,
    height: 0,
    getContext(type) {
      return type === '2d' ? ctx : null;
    },
  };
  return { canvas, calls };
}

function runTests() {
  assert.deepEqual(COVER_KEYS, ['team-battle', 'marble-race', 'tower-defense', 'spinning-top', 'dungeon', 'temple', 'bar']);

  for (const key of [...COVER_KEYS, 'xyz']) {
    const { canvas, calls } = createMockCanvas();
    assert.doesNotThrow(() => drawCover(canvas, key), `${key} không được ném lỗi`);
    assert.equal(canvas.width, 480);
    assert.equal(canvas.height, 270);
    if (COVER_KEYS.includes(key)) {
      assert.ok(calls.length >= 20, `${key} chỉ ghi nhận ${calls.length} lời gọi`);
    }
  }

  assert.doesNotThrow(() => drawCover({ width: 0, height: 0 }, 'team-battle'));
  assert.doesNotThrow(() => drawCover({ width: 0, height: 0, getContext() { return null; } }, 'team-battle'));
  assert.doesNotThrow(() => drawCover({ width: 0, height: 0, getContext() { return undefined; } }, 'team-battle'));

  for (const key of [...COVER_KEYS, 'xyz']) {
    const first = createMockCanvas();
    const second = createMockCanvas();
    drawCover(first.canvas, key);
    drawCover(second.canvas, key);
    assert.equal(first.calls.join('\n'), second.calls.join('\n'), `${key} phải xác định`);
  }
}

try {
  runTests();
  console.log('covers.test.mjs PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
