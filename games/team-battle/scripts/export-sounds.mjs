import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SOUND_KINDS, synthSamples, synthMusic } from '../src/assets/audio.js';

const clampSample = (value) => {
  const sample = Math.max(-1, Math.min(1, value));
  return Number.isFinite(sample) ? sample : 0;
};

export function encodeWav16(float32Array, sampleRate) {
  const sampleCount = float32Array.length;
  const dataBytes = sampleCount * 2;
  const buffer = Buffer.alloc(44 + dataBytes);

  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataBytes, 40);

  for (let i = 0; i < sampleCount; i += 1) {
    const sample = clampSample(float32Array[i]);
    const quantized = sample >= 0
      ? Math.round(sample * 32767)
      : Math.round(sample * 32768);
    buffer.writeInt16LE(Math.max(-32768, Math.min(32767, quantized)), 44 + i * 2);
  }

  return buffer;
}

function measureSamples(samples, sampleRate) {
  let peak = 0;
  let sumSquares = 0;

  for (let i = 0; i < samples.length; i += 1) {
    const sample = clampSample(samples[i]);
    const magnitude = Math.abs(sample);
    if (magnitude > peak) peak = magnitude;
    sumSquares += sample * sample;
  }

  return {
    seconds: sampleRate > 0 ? samples.length / sampleRate : 0,
    peak,
    rms: samples.length > 0 ? Math.sqrt(sumSquares / samples.length) : 0,
  };
}

export function writeAllSounds(dir, sr = 22050) {
  fs.mkdirSync(dir, { recursive: true });
  const items = SOUND_KINDS.map((kind) => ({
    name: kind,
    samples: synthSamples(kind, sr),
  }));
  items.push({ name: 'music-loop', samples: synthMusic(sr) });

  return items.map(({ name, samples }) => {
    const data = samples instanceof Float32Array ? samples : Float32Array.from(samples);
    fs.writeFileSync(path.join(dir, `${name}.wav`), encodeWav16(data, sr));
    return { name, ...measureSamples(data, sr) };
  });
}

function printTable(rows) {
  const nameWidth = Math.max(4, ...rows.map((row) => row.name.length));
  console.log(`${'tên'.padEnd(nameWidth)}  thời lượng (s)  đỉnh    RMS`);
  for (const row of rows) {
    console.log(
      `${row.name.padEnd(nameWidth)}  ${row.seconds.toFixed(3).padStart(13)}  ${row.peak.toFixed(4)}  ${row.rms.toFixed(4)}`,
    );
  }
}

function main() {
  const targetDir = process.argv[2];
  if (!targetDir) {
    console.error('Cách dùng: node scripts/export-sounds.mjs <thư-mục-đích> [sampleRate=44100]');
    process.exit(1);
  }
  const sampleRate = process.argv[3] === undefined ? 44100 : Number(process.argv[3]);
  if (!Number.isInteger(sampleRate) || sampleRate <= 0) {
    console.error('sampleRate phải là số nguyên dương');
    process.exit(1);
  }
  printTable(writeAllSounds(targetDir, sampleRate));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
