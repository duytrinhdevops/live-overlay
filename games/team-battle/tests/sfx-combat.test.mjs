import assert from "node:assert/strict";
import {
  sfxClash,
  sfxDeath,
  sfxGiant,
  sfxHit,
  sfxSpawn,
} from "../src/assets/sfx/combat.js";

const sounds = [
  { name: "sfxSpawn", make: sfxSpawn, seconds: 0.22, maxExtra: 0 },
  { name: "sfxHit", make: sfxHit, seconds: 0.14, maxExtra: 0 },
  { name: "sfxClash", make: sfxClash, seconds: 0.35, maxExtra: 0.15 },
  { name: "sfxDeath", make: sfxDeath, seconds: 0.4, maxExtra: 0.15 },
  { name: "sfxGiant", make: sfxGiant, seconds: 0.7, maxExtra: 0.15 },
];

function zeroCrossingRate(buf) {
  let crossings = 0;
  for (let i = 1; i < buf.length; i += 1) {
    if ((buf[i - 1] < 0 && buf[i] >= 0) || (buf[i - 1] >= 0 && buf[i] < 0)) {
      crossings += 1;
    }
  }
  return crossings / buf.length;
}

function checkSound({ name, make, seconds, maxExtra }, sr) {
  const buf = make(sr);
  assert.ok(buf instanceof Float32Array, `${name}@${sr} phải trả Float32Array`);
  assert.ok(buf.length > 0, `${name}@${sr} không được rỗng`);

  const duration = buf.length / sr;
  const tolerance = 1 / sr;
  assert.ok(
    duration >= seconds - tolerance && duration <= seconds + maxExtra + tolerance,
    `${name}@${sr} thời lượng ${duration}s ngoài khoảng`,
  );

  let sum = 0;
  let sumSq = 0;
  let peak = 0;
  for (const sample of buf) {
    assert.ok(Number.isFinite(sample), `${name}@${sr} có NaN hoặc vô cực`);
    assert.ok(Math.abs(sample) <= 1, `${name}@${sr} mẫu vượt [-1,1]`);
    const value = Math.abs(sample);
    if (value > peak) peak = value;
    sum += sample;
    sumSq += sample * sample;
  }

  assert.ok(peak >= 0.45 && peak <= 0.99, `${name}@${sr} đỉnh ${peak} ngoài [0.45,0.99]`);
  assert.ok(Math.abs(sum / buf.length) < 0.02, `${name}@${sr} lệch DC quá lớn`);
  assert.ok(Math.sqrt(sumSq / buf.length) > 0.02, `${name}@${sr} quá im lặng`);

  const edgeSamples = Math.ceil(0.008 * sr);
  for (let i = 0; i < edgeSamples; i += 1) {
    assert.ok(Math.abs(buf[i]) < 0.02, `${name}@${sr} click ở đầu mẫu ${i}`);
    assert.ok(
      Math.abs(buf[buf.length - 1 - i]) < 0.02,
      `${name}@${sr} click ở cuối mẫu ${i}`,
    );
  }

  const again = make(sr);
  assert.equal(again.length, buf.length, `${name}@${sr} không xác định về độ dài`);
  for (let i = 0; i < buf.length; i += 1) {
    assert.equal(again[i], buf[i], `${name}@${sr} không xác định tại mẫu ${i}`);
  }

  return buf;
}

try {
  for (const sr of [22050, 44100]) {
    const rendered = new Map();
    for (const sound of sounds) {
      rendered.set(sound.name, checkSound(sound, sr));
    }

    assert.ok(
      zeroCrossingRate(rendered.get("sfxGiant")) < 0.03,
      `sfxGiant@${sr} có quá nhiều zero crossing`,
    );
    assert.ok(
      zeroCrossingRate(rendered.get("sfxHit")) > 0.08,
      `sfxHit@${sr} có quá ít zero crossing`,
    );
    assert.ok(
      rendered.get("sfxClash").length > rendered.get("sfxHit").length,
      `sfxClash@${sr} phải dài hơn sfxHit`,
    );
  }
  console.log("PASS sfx-combat");
} catch (error) {
  console.error(error);
  process.exit(1);
}
