import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SOUND_KINDS } from '../src/assets/audio.js';
import { encodeWav16, writeAllSounds } from '../scripts/export-sounds.mjs';

try {
  const sampleRate = 48000;
  const silent = new Float32Array(100);
  const wav = encodeWav16(silent, sampleRate);
  assert.equal(wav.length, 44 + 200);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.readUInt32LE(24), sampleRate);
  assert.equal(wav.readUInt32LE(40), 200);

  const clipped = encodeWav16(Float32Array.from([2, -2]), sampleRate);
  assert.equal(clipped.readInt16LE(44), 32767);
  assert.equal(clipped.readInt16LE(46), -32768);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'export-sounds-'));
  try {
    const rows = writeAllSounds(dir, 22050);
    const expectedNames = [...SOUND_KINDS, 'music-loop'];
    assert.deepEqual(rows.map((row) => row.name), expectedNames);
    for (const name of expectedNames) {
      const file = path.join(dir, `${name}.wav`);
      assert.equal(fs.existsSync(file), true, `thiếu ${name}.wav`);
      assert.ok(fs.statSync(file).size > 1024, `${name}.wav quá nhỏ`);
    }
    for (const row of rows) {
      assert.ok(row.seconds > 0);
      assert.ok(row.peak >= 0 && row.peak <= 1);
      assert.ok(row.rms >= 0 && row.rms <= 1);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log('export-sounds: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
