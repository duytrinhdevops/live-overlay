import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIco, decodePng, encodePng, resizeBilinear } from '../scripts/make-icon.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

try {
  const width = 4;
  const height = 4;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      data[offset] = 10 + x * 60;
      data[offset + 1] = 20 + y * 60;
      data[offset + 2] = 20 + x * 40 + y * 20;
      data[offset + 3] = (x === 0 || x === width - 1 || y === 0 || y === height - 1)
        ? 255
        : 128 + (x + y) * 10;
    }
  }
  const synthetic = { width, height, data };

  const png = encodePng(synthetic);
  assert.deepEqual(Array.from(png.subarray(0, 8)), pngSignature);
  const decoded = decodePng(png);
  assert.equal(decoded.width, width);
  assert.equal(decoded.height, height);
  assert.deepEqual(Array.from(decoded.data), Array.from(data));

  const resized = resizeBilinear(synthetic, 8, 8);
  assert.equal(resized.width, 8);
  assert.equal(resized.height, 8);
  assert.equal(resized.data.length, 8 * 8 * 4);
  const corners = [
    [0, 0, 0, 0],
    [3, 0, 7, 0],
    [0, 3, 0, 7],
    [3, 3, 7, 7],
  ];
  for (const [sourceX, sourceY, targetX, targetY] of corners) {
    const sourceOffset = (sourceY * width + sourceX) * 4;
    const targetOffset = (targetY * 8 + targetX) * 4;
    for (let channel = 0; channel < 4; channel += 1) {
      assert.equal(resized.data[targetOffset + channel], data[sourceOffset + channel]);
    }
  }

  const ico = buildIco(png);
  assert.deepEqual(Array.from(ico.subarray(0, 6)), [0, 0, 1, 0, 1, 0]);
  assert.equal(ico[6], 0);
  assert.equal(ico[7], 0);
  assert.equal(ico.readUInt16LE(10), 1);
  assert.equal(ico.readUInt16LE(12), 32);
  assert.equal(ico.readUInt32LE(14), png.length);
  assert.equal(ico.readUInt32LE(18), 22);
  assert.deepEqual(Array.from(ico.subarray(22, 26)), [0x89, 0x50, 0x4e, 0x47]);
  assert.equal(ico.length, 22 + png.length);

  const logoPath = path.join(root, 'assets', 'icon', 'app-icon.png');
  const logo = decodePng(readFileSync(logoPath));
  assert.equal(logo.width, 512);
  assert.equal(logo.height, 512);
  assert.equal(logo.data.length, 512 * 512 * 4);

  const resizedLogo = resizeBilinear(logo, 256, 256);
  assert.equal(resizedLogo.width, 256);
  assert.equal(resizedLogo.height, 256);
  assert.equal(resizedLogo.data.length, 256 * 256 * 4);

  const logoPng = encodePng(resizedLogo);
  assert.deepEqual(Array.from(logoPng.subarray(0, 8)), pngSignature);
  const decodedLogoPng = decodePng(logoPng);
  assert.equal(decodedLogoPng.width, 256);
  assert.equal(decodedLogoPng.height, 256);
  assert.equal(decodedLogoPng.data.length, 256 * 256 * 4);
  assert.deepEqual(Array.from(decodedLogoPng.data), Array.from(resizedLogo.data));

  console.log('icon: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
