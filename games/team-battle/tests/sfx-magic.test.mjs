import assert from 'node:assert/strict';
import {
  sfxGift,
  sfxHeal,
  sfxRage,
  sfxMeteor,
  sfxSlow,
  sfxThanks,
} from '../src/assets/sfx/magic.js';

const sounds = [
  ['sfxGift', sfxGift, 0.9],
  ['sfxHeal', sfxHeal, 0.8],
  ['sfxRage', sfxRage, 0.9],
  ['sfxMeteor', sfxMeteor, 1.6],
  ['sfxSlow', sfxSlow, 0.9],
  ['sfxThanks', sfxThanks, 0.7],
];

function rms(buf, sr, from, to) {
  const a = Math.max(0, Math.floor(from * sr));
  const b = Math.min(buf.length, Math.floor(to * sr));
  let sum = 0;
  for (let i = a; i < b; i++) sum += buf[i] * buf[i];
  return b > a ? Math.sqrt(sum / (b - a)) : 0;
}

function checkSound(name, fn, nominal, sr) {
  const buf = fn(sr);
  assert.ok(buf instanceof Float32Array, `${name} phải trả Float32Array`);
  assert.ok(buf.length >= Math.floor(nominal * sr), `${name} quá ngắn`);
  assert.ok(buf.length <= Math.ceil((nominal + 0.45) * sr), `${name} quá dài`);

  let peak = 0;
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    assert.ok(Number.isFinite(x), `${name} có NaN/Infinity`);
    assert.ok(Math.abs(x) <= 1, `${name} vượt biên`);
    const a = Math.abs(x);
    if (a > peak) peak = a;
    sum += x;
  }
  assert.ok(peak >= 0.45 && peak <= 0.99, `${name} đỉnh ${peak}`);
  assert.ok(Math.abs(sum / buf.length) < 0.02, `${name} lệch DC`);
  assert.ok(rms(buf, sr, 0, buf.length / sr) > 0.02, `${name} im lặng`);

  const edge = Math.floor(0.008 * sr);
  for (let i = 0; i < edge; i++) {
    assert.ok(Math.abs(buf[i]) < 0.02, `${name} click đầu tại ${i}`);
    assert.ok(Math.abs(buf[buf.length - 1 - i]) < 0.02, `${name} click cuối tại ${i}`);
  }

  const again = fn(sr);
  assert.equal(again.length, buf.length, `${name} độ dài không xác định`);
  for (let i = 0; i < buf.length; i++) {
    assert.equal(again[i], buf[i], `${name} không xác định tại ${i}`);
  }
  return buf;
}

try {
  for (const sr of [22050, 44100]) {
    for (const [name, fn, nominal] of sounds) {
      checkSound(name, fn, nominal, sr);
    }

    const meteor = sfxMeteor(sr);
    assert.ok(meteor.length >= 1.5 * sr, 'sfxMeteor ngắn hơn 1.5s');
    const early = rms(meteor, sr, 0, 0.4);
    const boom = rms(meteor, sr, 0.6, 1.0);
    assert.ok(boom > early, `sfxMeteor nổ phải mạnh hơn rít (${boom} vs ${early})`);

    const gift = sfxGift(sr);
    assert.ok(rms(gift, sr, 0.45, 0.65) > 0.02, 'sfxGift thiếu năng lượng cuối chuỗi nốt');

    const slow = sfxSlow(sr);
    const slowDuration = slow.length / sr;
    assert.ok(slowDuration >= 0.8 && slowDuration <= 1.5, `sfxSlow thời lượng ${slowDuration}s ngoài [0.8, 1.5]`);
  }

  console.log('PASS sfx-magic');
} catch (error) {
  console.error(error);
  process.exit(1);
}
