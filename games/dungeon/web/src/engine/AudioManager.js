/**
 * AudioManager - Web Audio API Procedural Synthesizer
 * Tự động tổng hợp 100% âm thanh SFX & BGM hầm ngục mà không cần bất kỳ file asset ngoài nào.
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.isMuted = false;
    this.ambientRunning = false;
    this.masterVolume = 0.8;
    this.master = null;
    this.bossTimer = null;
    this.initAudioContext();
  }

  // Đầu ra chung: mọi âm thanh đi qua một GainNode tổng để chỉnh âm lượng (setMasterVolume)
  get dest() {
    if (!this.master) {
      this.master = this.ctx.createGain();
      this.master.gain.value = this.masterVolume;
      this.master.connect(this.ctx.destination);
    }
    return this.master;
  }

  // Âm lượng tổng 0..1
  setMasterVolume(v) {
    const n = Number(v);
    this.masterVolume = Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.8;
    if (this.master) this.master.gain.value = this.masterVolume;
  }

  initAudioContext() {
    const unlock = () => {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      if (this.ctx && !this.ambientRunning) {
        this.startAmbient();
      }
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('pointerdown', unlock);
    };

    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('pointerdown', unlock, { once: true });
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // Tiếng bước chân nhẹ trên đá
  playStep() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(80 + Math.random() * 20, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.08);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.dest);

    osc.start(now);
    osc.stop(now + 0.08);
  }

  // Tiếng vung kiếm rít gió (Swoosh) - Có cơ chế chống phát lặp dồn dập
  playSlash() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    // Giới hạn tần suất phát âm thanh chém (tối thiểu cách nhau 0.3s)
    if (this.lastSlashTime && (now - this.lastSlashTime < 0.3)) {
      return;
    }
    this.lastSlashTime = now;
    
    // Tạo tiếng gió chém bằng Noise Buffer ngắn
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.12);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.05);
    filter.frequency.exponentialRampToValueAtTime(250, now + 0.12);
    filter.Q.value = 2.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.dest);

    noise.start(now);
    noise.stop(now + 0.13);
  }

  // Tiếng đổi vũ khí (Metal equip / draw sound)
  playWeaponSwitch() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(450, now);
    osc.frequency.exponentialRampToValueAtTime(1400, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(800, now + 0.16);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.dest);

    osc.start(now);
    osc.stop(now + 0.16);
  }

  // Tiếng đập búa sét uy lực (Heavy Thunder Thud)
  playHammer() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    // Tiếng rền trầm thấp (Deep Boom)
    const osc1 = this.ctx.createOscillator();
    const gain1 = this.ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(120, now);
    osc1.frequency.exponentialRampToValueAtTime(25, now + 0.25);
    gain1.gain.setValueAtTime(0.4, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc1.connect(gain1);
    gain1.connect(this.dest);
    osc1.start(now);
    osc1.stop(now + 0.25);

    // Tiếng va chạm kim loại đanh thép (Clank)
    const osc2 = this.ctx.createOscillator();
    const gain2 = this.ctx.createGain();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(480, now);
    osc2.frequency.exponentialRampToValueAtTime(80, now + 0.15);
    gain2.gain.setValueAtTime(0.28, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc2.connect(gain2);
    gain2.connect(this.dest);
    osc2.start(now);
    osc2.stop(now + 0.15);
  }

  // Tiếng chém dao găm siêu tốc (High Swift Dagger Swoosh)
  playDagger() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(900, now);
    osc.frequency.exponentialRampToValueAtTime(2200, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(400, now + 0.09);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.dest);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  // Tiếng buông dây cung (Bow Twang): dây rung + tiếng vút của mũi tên
  playBowShot() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.12);
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.dest);
    osc.start(now);
    osc.stop(now + 0.14);

    const osc2 = this.ctx.createOscillator();
    const gain2 = this.ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(700, now + 0.02);
    osc2.frequency.exponentialRampToValueAtTime(1600, now + 0.12);
    gain2.gain.setValueAtTime(0.001, now);
    gain2.gain.linearRampToValueAtTime(0.12, now + 0.03);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc2.connect(gain2);
    gain2.connect(this.dest);
    osc2.start(now);
    osc2.stop(now + 0.16);
  }

  // Tiếng ném phi tiêu (Dart Throw): vút nhẹ, cao
  playDartThrow() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(2600, now + 0.05);
    osc.frequency.exponentialRampToValueAtTime(700, now + 0.13);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.dest);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  // Tiếng kiếm chém trúng quái vật (Thud + Metal snap)
  playHit() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.12);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.dest);

    osc.start(now);
    osc.stop(now + 0.12);
  }

  // Tiếng nhặt đồng xu vàng leng keng
  playCoin() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    const freqs = [1046.5, 1318.5]; // C6, E6
    freqs.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);

      gain.gain.setValueAtTime(0.18, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.25);

      osc.connect(gain);
      gain.connect(this.dest);

      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.25);
    });
  }

  // Tiếng mở rương kho báu huyền ảo
  playChest() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    // Arpeggio tỏa sáng
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.08);

      gain.gain.setValueAtTime(0.2, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.4);

      osc.connect(gain);
      gain.connect(this.dest);

      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.4);
    });
  }

  // Tiếng bẫy gai trồi lên (Sharp clank)
  playTrap() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(100, now + 0.15);

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.dest);

    osc.start(now);
    osc.stop(now + 0.15);
  }

  // Tiếng nhân vật bị dính đòn (Hurt)
  playHurt() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.2);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(this.dest);

    osc.start(now);
    osc.stop(now + 0.2);
  }

  // Tiếng nhặt chìa khóa vàng
  playKey() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;
    const notes = [880, 1174.66, 1760];
    notes.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.09);
      gain.gain.setValueAtTime(0.25, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.35);
      osc.connect(gain);
      gain.connect(this.dest);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.35);
    });
  }

  // Tiếng chiến thắng (Victory Fanfare)
  playVictory() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;
    const chords = [523.25, 659.25, 783.99, 1046.5];
    chords.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.12);
      gain.gain.setValueAtTime(0.25, now + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 1.2);
      osc.connect(gain);
      gain.connect(this.dest);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 1.2);
    });
  }

  // Tiếng Game Over
  playGameOver() {
    if (this.isMuted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;
    const chords = [392.00, 349.23, 311.13, 261.63];
    chords.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + i * 0.25);
      gain.gain.setValueAtTime(0.2, now + i * 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.25 + 0.6);
      osc.connect(gain);
      gain.connect(this.dest);
      osc.start(now + i * 0.25);
      osc.stop(now + i * 0.25 + 0.6);
    });
  }

  // ---- Âm thanh bổ sung (đợt A): tổng hợp bằng oscillator / noise ----

  // Một nốt oscillator trượt tần số f0 -> f1
  _tone(type, f0, f1, dur, vol, delay = 0) {
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // Một đoạn noise lọc băng thông
  _noise(dur, vol, freq, delay = 0, filterType = 'bandpass') {
    const t = this.ctx.currentTime + delay;
    const size = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.dest);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // Tên bắn "vút"
  playArrow() {
    if (this.isMuted) return;
    this.ensureContext();
    this._tone('triangle', 1500, 500, 0.12, 0.1);
    this._noise(0.1, 0.08, 3000);
  }

  // Cầu phép ma thuật
  playMagic() {
    if (this.isMuted) return;
    this.ensureContext();
    this._tone('sine', 400, 1200, 0.25, 0.12);
    this._tone('sawtooth', 600, 300, 0.25, 0.05, 0.03);
  }

  // Khiên chặn đòn "keng"
  playShieldBlock() {
    if (this.isMuted) return;
    this.ensureContext();
    this._tone('square', 900, 700, 0.1, 0.1);
    this._tone('triangle', 1800, 1500, 0.18, 0.1);
    this._noise(0.05, 0.1, 5000, 0, 'highpass');
  }

  // Rồng gầm
  playRoar() {
    if (this.isMuted) return;
    this.ensureContext();
    this._tone('sawtooth', 110, 38, 1.1, 0.3);
    this._tone('square', 70, 30, 1.2, 0.2, 0.05);
    this._noise(1.0, 0.25, 300, 0, 'lowpass');
  }

  // Phun lửa
  playFireBreath() {
    if (this.isMuted) return;
    this.ensureContext();
    this._noise(1.0, 0.25, 1200);
    this._tone('sawtooth', 160, 90, 1.0, 0.1);
  }

  // Thiên thạch rơi & nổ
  playMeteor() {
    if (this.isMuted) return;
    this.ensureContext();
    this._tone('sine', 900, 120, 0.4, 0.1);
    this._tone('triangle', 90, 30, 0.35, 0.3, 0.38);
    this._noise(0.3, 0.2, 400, 0.38, 'lowpass');
  }

  // Đóng băng
  playFreeze() {
    if (this.isMuted) return;
    this.ensureContext();
    this._tone('triangle', 2400, 1600, 0.3, 0.1);
    this._tone('sine', 3200, 2000, 0.25, 0.08, 0.05);
    this._noise(0.2, 0.08, 6000, 0, 'highpass');
  }

  // Lốc Kiếm Thần: kiếm xoay + tiếng sấm
  playRage() {
    if (this.isMuted) return;
    this.ensureContext();
    this._tone('sawtooth', 200, 900, 0.5, 0.15);
    this._tone('sawtooth', 300, 1100, 0.5, 0.1, 0.4);
    this._tone('triangle', 100, 40, 0.5, 0.3);
    this._noise(1.0, 0.12, 2500);
  }

  // Qua tầng
  playFloorClear() {
    if (this.isMuted) return;
    this.ensureContext();
    [392, 523.25, 659.25, 783.99].forEach((f, i) => this._tone('triangle', f, f, 0.5, 0.15, i * 0.12));
  }

  // Nhạc boss: vòng trầm nhịp nhanh. Gọi lại khi đang chạy không tạo vòng trùng
  startBossMusic() {
    if (this.bossTimer) return;
    this.ensureContext();
    const bass = [55, 55, 65.41, 55, 49, 55, 73.42, 65.41];
    let step = 0;
    const playStep = () => {
      if (!this.ctx || this.isMuted) return;
      const f = bass[step % bass.length];
      this._tone('sawtooth', f, f * 0.98, 0.2, 0.12);
      if (step % 2 === 0) this._tone('triangle', 90, 40, 0.12, 0.2);
      if (step % 4 === 3) this._noise(0.06, 0.06, 5000, 0, 'highpass');
      step++;
    };
    playStep();
    this.bossTimer = setInterval(playStep, 230);
  }

  stopBossMusic() {
    if (this.bossTimer) {
      clearInterval(this.bossTimer);
      this.bossTimer = null;
    }
  }

  // Nhạc nền: Không phát drone liên tục để tránh tiếng rè rè/ù liên tục gây khó chịu
  startAmbient() {
    this.ambientRunning = false;
  }
}
