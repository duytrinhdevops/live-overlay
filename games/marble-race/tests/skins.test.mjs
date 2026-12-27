import assert from 'node:assert/strict';
import { SKIN_COUNT, createSkinTextures, disposeSkinTextures, paintSkin } from '../src/render/skins.js';

function makeFakeContext() {
  const calls = [];
  const record = (name, args) => calls.push(`${name}(${args.map((value) => typeof value === 'number' ? Number(value.toFixed(5)) : String(value)).join(',')})`);
  const gradient = () => ({
    addColorStop(offset, color) {
      record('addColorStop', [offset, color]);
    },
  });
  const context = new Proxy({}, {
    get(target, property) {
      if (property in target) return target[property];
      if (property === 'createLinearGradient' || property === 'createRadialGradient') {
        return (...args) => {
          record(property, args);
          return gradient();
        };
      }
      return (...args) => record(property, args);
    },
    set(target, property, value) {
      target[property] = value;
      record(`set:${String(property)}`, [value]);
      return true;
    },
  });
  return { context, calls };
}

function paint(index, size = 256) {
  const { context, calls } = makeFakeContext();
  assert.doesNotThrow(() => paintSkin(context, index, size));
  return calls;
}

assert.equal(SKIN_COUNT, 8);

try {
  assert.equal(SKIN_COUNT, 8);

  for (let index = 0; index < SKIN_COUNT; index += 1) {
    const first = paint(index);
    const second = paint(index);
    assert.deepEqual(second, first, `skin ${index} phải xác định`);
    const drawCommands = first.filter((entry) => /^(fillRect|fill|stroke)\(/.test(entry));
    assert.ok(drawCommands.length >= 3, `skin ${index} cần ít nhất 3 lệnh vẽ`);
  }

  assert.doesNotThrow(() => paint(-1));
  assert.doesNotThrow(() => paint(SKIN_COUNT));
  assert.doesNotThrow(() => paint(99));
  assert.deepEqual(paint(-1), paint(SKIN_COUNT - 1), 'index âm phải lấy modulo');
  assert.deepEqual(paint(SKIN_COUNT), paint(0), 'index bằng 8 phải quay về 0');
  assert.deepEqual(paint(99), paint(3), 'index lớn phải lấy modulo');

  assert.equal(typeof globalThis.document, 'undefined', 'test cần môi trường không có document');
  const textures = createSkinTextures();
  assert.equal(textures.length, 8);
  assert.ok(textures.every((texture) => texture === null));

  assert.doesNotThrow(() => disposeSkinTextures(null));
  assert.doesNotThrow(() => disposeSkinTextures(createSkinTextures()));

  let disposed = 0;
  disposeSkinTextures([
    null,
    { dispose() { disposed += 1; } },
    null,
  ]);
  assert.equal(disposed, 1);

  console.log('PASS skins.test.mjs');
} catch (error) {
  console.error('FAIL skins.test.mjs');
  console.error(error);
  process.exit(1);
}
