import assert from 'node:assert/strict';
import {
  SOUND_KINDS,
  SAMPLE_KINDS,
  synthSamples,
  synthMusic,
  createAudio,
  createPlayGate,
  decodeBase64,
  createSamplePicker,
} from '../src/assets/audio.js';
import { SAMPLES } from '../src/assets/sfx/samples.js';

const SAMPLE_RATE = 44100;
const EXPECTED_KINDS = ['spawn', 'hit', 'clash', 'death', 'giant', 'gift', 'thanks', 'heal', 'rage', 'meteor', 'win', 'king', 'tick', 'slow'];
const EXPECTED_SAMPLE_KINDS = ['hit', 'clash'];

function assertWavSample(encoded, label) {
  assert.equal(typeof encoded, 'string', `${label}: mẫu phải là chuỗi`);
  assert.ok(encoded.length > 0, `${label}: mẫu không được rỗng`);
  const bytes = decodeBase64(encoded);
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), 'RIFF', `${label}: thiếu header RIFF`);
  assert.equal(String.fromCharCode(...bytes.slice(8, 12)), 'WAVE', `${label}: thiếu header WAVE`);
  assert.equal(bytes[22], 1, `${label}: WAV phải mono`);
  const sampleRate = bytes[24] + bytes[25] * 256 + bytes[26] * 65536 + bytes[27] * 16777216;
  assert.equal(sampleRate, SAMPLE_RATE, `${label}: sampleRate phải là 44100`);
  assert.ok(bytes.length > 20000, `${label}: mẫu WAV quá ngắn`);
}

try {
  assert.deepEqual(SOUND_KINDS, EXPECTED_KINDS, 'SOUND_KINDS phải đúng thứ tự hợp đồng');
  assert.deepEqual(SAMPLE_KINDS, EXPECTED_SAMPLE_KINDS, 'SAMPLE_KINDS phải đúng thứ tự');
  assert.equal(SAMPLES.hit.length, 3, 'SAMPLES.hit phải có 3 mẫu');
  assert.equal(SAMPLES.clash.length, 1, 'SAMPLES.clash phải có 1 mẫu');
  for (let index = 0; index < SAMPLES.hit.length; index += 1) {
    assertWavSample(SAMPLES.hit[index], `SAMPLES.hit[${index}]`);
  }
  for (let index = 0; index < SAMPLES.clash.length; index += 1) {
    assertWavSample(SAMPLES.clash[index], `SAMPLES.clash[${index}]`);
  }
  assert.deepEqual([...decodeBase64('QUJD')], [65, 66, 67], 'decodeBase64 phải trả đúng byte');

  for (const kind of SOUND_KINDS) {
    const samples = synthSamples(kind, SAMPLE_RATE);
    assert.ok(samples instanceof Float32Array, `${kind}: phải trả Float32Array`);

    const duration = samples.length / SAMPLE_RATE;
    assert.ok(duration >= 0.05 && duration <= 2.6, `${kind}: thời lượng ${duration}s ngoài khoảng`);

    let peak = 0;
    for (let index = 0; index < samples.length; index += 1) {
      const value = samples[index];
      assert.ok(Number.isFinite(value), `${kind}: mẫu ${index} không hữu hạn`);
      assert.ok(value >= -1 && value <= 1, `${kind}: mẫu ${index} = ${value} vượt [-1, 1]`);
      const absolute = Math.abs(value);
      if (absolute > peak) peak = absolute;
    }
    assert.ok(peak > 0.4, `${kind}: biên độ đỉnh ${peak} quá nhỏ`);
    assert.ok(Math.abs(samples[samples.length - 1]) < 1e-6, `${kind}: mẫu cuối phải tắt về 0`);

    // Cùng kind, cùng sampleRate phải cho mảng giống hệt nhau.
    const same = synthSamples(kind, SAMPLE_RATE);
    assert.deepEqual(samples, same, `${kind}: hai lần tổng hợp phải giống hệt nhau`);
  }

  assert.ok(SOUND_KINDS.includes('slow'), 'SOUND_KINDS phải chứa slow');
  const slow = synthSamples('slow', 22050);
  assert.ok(slow instanceof Float32Array, 'slow: phải trả Float32Array');
  assert.ok(slow.length / 22050 >= 0.8 && slow.length / 22050 <= 1.5, 'slow: thời lượng ngoài [0.8, 1.5]');

  assert.throws(() => synthSamples('khong-ton-tai', SAMPLE_RATE), 'kind lạ phải ném lỗi');
  assert.throws(() => synthSamples('toString', SAMPLE_RATE), 'kind kế thừa prototype phải ném lỗi');

  // Cùng kind trong 60ms bị chặn; kind khác không bị chặn; sau 61ms cho phép lại.
  const gate = createPlayGate();
  assert.equal(gate.allow('hit', 1000), true, 'lần đầu phải được phép');
  assert.equal(gate.allow('hit', 1030), false, 'cùng kind trong 60ms phải bị chặn');
  assert.equal(gate.allow('spawn', 1030), true, 'kind khác không bị chặn');
  assert.equal(gate.allow('hit', 1061), true, 'sau 61ms phải cho phép lại');

  // Cổng nhận hàm khoảng cách theo kind: giant chặn 100ms, hit thì cho phép.
  const kindGate = createPlayGate((kind) => (kind === 'giant' ? 250 : 60));
  assert.equal(kindGate.allow('giant', 1000), true, 'lần đầu giant phải được phép');
  assert.equal(kindGate.allow('giant', 1100), false, 'giant cách 100ms phải bị chặn');
  assert.equal(kindGate.allow('hit', 1100), true, 'hit cách nhau 0ms so với hit trước đó phải được phép');
  assert.equal(kindGate.allow('hit', 1200), true, 'hit cách 100ms phải được phép');

  // Trần toàn cục 24 lần/giây: lần thứ 25 trong cùng giây bị chặn.
  const burstGate = createPlayGate();
  const burstResults = [];
  for (let index = 0; index < 25; index += 1) {
    const kind = SOUND_KINDS[index % SOUND_KINDS.length];
    burstResults.push(burstGate.allow(kind, index * 40));
  }
  assert.ok(burstResults.slice(0, 24).every(Boolean), '24 lần đầu trong 1 giây phải được phép');
  assert.equal(burstResults[24], false, 'lần thứ 25 trong 1 giây phải bị chặn');
  assert.equal(burstGate.allow('spawn', 1000), true, 'sau 1 giây, lượt cũ hết hạn phải mở lại');

  // Nhạc nền dài đúng 16 giây, mọi mẫu hợp lệ và tổng hợp xác định.
  const music = synthMusic(22050);
  assert.ok(music instanceof Float32Array, 'nhạc nền phải trả Float32Array');
  assert.equal(music.length, 16 * 22050, 'nhạc nền phải dài đúng 16 giây');
  let musicPeak = 0;
  for (let index = 0; index < music.length; index += 1) {
    const value = music[index];
    assert.ok(Number.isFinite(value), `nhạc nền: mẫu ${index} không hữu hạn`);
    assert.ok(value >= -1 && value <= 1, `nhạc nền: mẫu ${index} = ${value} vượt [-1, 1]`);
    const absolute = Math.abs(value);
    if (absolute > musicPeak) musicPeak = absolute;
  }
  assert.ok(musicPeak > 0.4, `nhạc nền: biên độ đỉnh ${musicPeak} quá nhỏ`);
  assert.deepEqual(music, synthMusic(22050), 'nhạc nền phải tổng hợp xác định');

  // Node không có AudioContext: play và điều khiển âm lượng là no-op, không ném lỗi.
  const audio = createAudio();
  assert.equal(typeof audio.play, 'function');
  assert.equal(typeof audio.setVolume, 'function');
  assert.equal(typeof audio.setMuted, 'function');
  assert.equal(typeof audio.startMusic, 'function');
  assert.equal(typeof audio.stopMusic, 'function');
  assert.equal(typeof audio.setMusicVolume, 'function');
  assert.equal(typeof audio.setMusicMuted, 'function');
  assert.doesNotThrow(() => audio.play('hit'), 'play trong Node không được ném lỗi');
  assert.doesNotThrow(() => audio.play('clash'), 'play clash trong Node không được ném lỗi');
  assert.doesNotThrow(() => audio.play('hit', { pan: 0.5 }), 'play có pan trong Node không được ném lỗi');
  assert.doesNotThrow(() => {
    audio.setVolume(-1);
    audio.setVolume(2);
    audio.setVolume(0.5);
    audio.setMuted(true);
    audio.setMuted(false);
  }, 'điều khiển âm lượng không được ném lỗi');
  assert.doesNotThrow(() => audio.startMusic(), 'startMusic trong Node không được ném lỗi');
  assert.doesNotThrow(() => audio.stopMusic(), 'stopMusic trong Node không được ném lỗi');
  assert.doesNotThrow(() => audio.setMusicVolume(0.2), 'setMusicVolume trong Node không được ném lỗi');
  assert.doesNotThrow(() => audio.setMusicMuted(true), 'setMusicMuted trong Node không được ném lỗi');

  const picker = createSamplePicker(3);
  const seen = new Set();
  let previous = -1;
  for (let index = 0; index < 300; index += 1) {
    const value = picker.next();
    assert.ok(Number.isInteger(value) && value >= 0 && value < 3, 'picker phải trả chỉ số 0..2');
    assert.notEqual(value, previous, 'picker không được lặp liên tiếp');
    seen.add(value);
    previous = value;
  }
  assert.equal(seen.size, 3, 'picker phải xuất hiện đủ 0, 1, 2');

  const singlePicker = createSamplePicker(1);
  for (let index = 0; index < 20; index += 1) {
    assert.equal(singlePicker.next(), 0, 'picker count 1 luôn trả 0');
  }

  const pickerA = createSamplePicker(3, 42);
  const pickerB = createSamplePicker(3, 42);
  const sequenceA = [];
  const sequenceB = [];
  for (let index = 0; index < 20; index += 1) {
    sequenceA.push(pickerA.next());
    sequenceB.push(pickerB.next());
  }
  assert.deepEqual(sequenceA, sequenceB, 'cùng seed phải cho cùng chuỗi');
  const pickerC = createSamplePicker(3, 43);
  const sequenceC = [];
  for (let index = 0; index < 20; index += 1) {
    sequenceC.push(pickerC.next());
  }
  assert.notDeepEqual(sequenceA, sequenceC, 'seed khác phải cho chuỗi khác');

  console.log('PASS tests/audio.test.mjs');
} catch (error) {
  console.error('FAIL tests/audio.test.mjs');
  console.error(error);
  process.exit(1);
}
