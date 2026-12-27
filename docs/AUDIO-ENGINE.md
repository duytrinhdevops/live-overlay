# AUDIO-ENGINE — bộ âm thanh dùng chung nâng cấp (V2)

Mục tiêu: âm thanh "chuyên nghiệp" hơn `games/_shared/sfx.js` (giữ nguyên file cũ, không sửa): nhiều lớp, có tiếng ồn lọc (noise), vang (reverb), nén chống vỡ tiếng, pan, nhạc nền lặp theo nhịp, cường độ nhạc đổi theo diễn biến. 100% tổng hợp bằng WebAudio, không có file âm thanh. Offline.

Tất cả nằm trong `games/_shared/audio/`. Mọi hàm phải chạy KHÔNG ném lỗi khi không có `AudioContext` (Node, test) và khi `ctx` thiếu một số node (ví dụ không có `createStereoPanner`): kiểm tồn tại bằng `typeof ... === 'function'`.

## kit.js — hàm thuần (không đụng WebAudio)
- `midiToFreq(note)` → Hz (A4=69=440Hz).
- `tone(type, f0, f1, t0, dur, gain, extra?)` → `{ kind:'osc', type, f0, f1, t0, dur, gain, ...extra }` (f1 = f0 nếu bỏ qua; extra: `detune` cents, `vibrato:{rate,depth}` Hz).
- `noiseBurst(filterType, f0, f1, t0, dur, gain, q?)` → `{ kind:'noise', filter:{type:filterType,f0,f1,q:q||1}, t0, dur, gain }` (filterType: 'lowpass'|'highpass'|'bandpass').
- `chord(type, midiNotes, t0, dur, gain)` → mảng `tone` (mỗi nốt gain/số nốt^0.5).
- `arp(type, midiNotes, t0, step, dur, gain)` → mảng `tone` nối tiếp mỗi `step` giây.
- `sound(layers, options?)` → `{ layers: layers.flat(), reverb: options.reverb||0, gain: options.gain||1, pan: options.pan||0 }` — một "định nghĩa âm".
- `validateSound(def)` → mảng chuỗi lỗi (rỗng nếu hợp lệ): layers không rỗng, mọi số hữu hạn, dur>0, 0<gain<=1, type hợp lệ, filter hợp lệ, tổng độ dài (max t0+dur) ≤ 6 giây.

## bus.js
`createBus(ctx, options?)` → `{ sfxIn, musicIn, reverbSend, master, setMasterGain(v), dispose() }`.
Sơ đồ: `sfxIn → compressor`; `sfxIn → reverbSend → convolver(impulse tự sinh bằng nhiễu giảm dần 1.4s) → reverbReturn(gain 0.35) → compressor`; `musicIn → compressor`; `compressor(threshold -14, ratio 6, attack 0.003, release 0.2) → master → ctx.destination`. `getNoiseBuffer(ctx)` (export riêng) trả AudioBuffer nhiễu trắng 1 giây, cache theo ctx (WeakMap).

## voice.js
`playVoice(ctx, bus, def, options)` — phát một định nghĩa âm (`sound(...)`), `options = { pan, rate, gain, onEnd }`. Tạo osc/noise + gain envelope (attack ≤ 15ms, giảm mũ), bộ lọc cho noise, StereoPanner nếu có, nối `bus.sfxIn`, và nhánh send tới `bus.reverbSend` theo `def.reverb`. Trả `{ nodes, endsAt }`; gọi `onEnd` khi node cuối kết thúc (dùng `osc.onended`). Không rò node: ngắt kết nối khi xong.

## music.js
`createMusic(ctx, bus, track)` → `{ start(), stop(), setIntensity(v), setGain(v), dispose(), isPlaying() }`.
`track = { bpm, stepsPerBar:16, bars, layers:[ { id, wave, gain, minIntensity, filter?:{type,f0}, notes:[{step,midi,len,vel}] } , ... ], drums:{ kick:[steps], snare:[steps], hat:[steps], minIntensity:{kick,snare,hat} } }`. Bộ lập lịch "look-ahead": `setInterval(25ms)` lập lịch trước 120ms theo `ctx.currentTime`, lặp vô hạn (step đếm modulo bars*stepsPerBar), swing tuỳ chọn `track.swing`. Lớp có `minIntensity` > cường độ hiện tại thì không phát. Trống tổng hợp: kick (sine 150→45Hz), snare (noise bandpass + tone), hat (noise highpass ngắn). `dispose` clear interval.

## engine.js
`createAudioEngine({ sounds, music, maxVoices })` → API tương thích `createSfx()` cũ cộng thêm:
`{ unlock(), play(name, {pan,rate,gain}), setMuted(b), isMuted(), startMusic(), stopMusic(), setMusicMuted(b), isMusicMuted(), setIntensity(v), destroy() }`.
- `sounds`: object `{ tên: sound(...) }`. Tên lạ → bỏ qua. Tối đa `maxVoices` (mặc định 20) âm cùng lúc; vượt thì bỏ âm mới. Chống spam: cùng một tên không phát quá 1 lần mỗi 35 ms (trừ khi `options.force`).
- `music`: một `track` (hoặc null).
- Tạo AudioContext + bus khi `unlock()` lần đầu; `setMuted(true)` tắt mọi tiếng kể cả nhạc; `setMusicMuted` chỉ tắt nhạc. `destroy()` dừng nhạc, đóng context, vô hiệu mọi hàm.
- Không có AudioContext → mọi hàm là no-op, không ném lỗi.
