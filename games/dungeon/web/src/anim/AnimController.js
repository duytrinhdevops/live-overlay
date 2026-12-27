import * as THREE from 'three';

// Điều khiển hoạt ảnh cho 1 nhân vật (chỉ dùng THREE core nên test được bằng Node).
// map: { idle, run, walk, back, attack: 'tên' | { sword, hammer, daggers }, hit, die, spawn, cast, summon, block, spin, shoot }
// Thiếu clip -> trạng thái đó bị bỏ qua an toàn (không lỗi).
// Ưu tiên: die > attack/cast/shoot/... (được cắt hit) > hit (KHÔNG ngắt attack/loop) > locomotion.
const LOCO_CHAIN = {
  idle: ['idle'],
  run: ['run', 'walk', 'back'],
  walk: ['walk', 'run', 'back'],
  back: ['back', 'walk', 'run']
};

export class AnimController {
  constructor(root, clips = [], map = {}, fade = 0.15) {
    this.root = root;
    this.map = map || {};
    this.fade = fade;
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = new Map();
    for (const c of clips || []) this.clips.set(c.name, c);
    this.actions = new Map();
    this.current = null;       // action đang chiếm quyền hiển thị
    this.oneShot = null;       // { state, action, onFinish } đang chạy
    this.looping = null;       // { state, action } (vd. spin)
    this.locoKind = 'idle';
    this.locoSpeed = 1;
    this.dead = false;
    this.frozen = false;
    this.disposed = false;
    this._onFinished = (e) => this._finished(e);
    this.mixer.addEventListener('finished', this._onFinished);
  }

  // ---- tra clip ----
  clipFor(state, variant) {
    let name = this.map[state];
    if (name && typeof name === 'object') name = variant !== undefined ? name[variant] : undefined;
    if (typeof name !== 'string') return null;
    return this.clips.get(name) || null;
  }

  _actionFor(clip) {
    let a = this.actions.get(clip.name);
    if (!a) {
      a = this.mixer.clipAction(clip);
      this.actions.set(clip.name, a);
    }
    return a;
  }

  get currentState() {
    if (this.dead) return 'die';
    if (this.oneShot) return this.oneShot.state;
    if (this.looping) return this.looping.state;
    return this.locoKind;
  }

  isBusy() {
    return !!(this.oneShot || this.looping || this.dead);
  }

  // Đưa `action` lên làm hoạt ảnh hiện tại (crossFade từ action cũ)
  _switchTo(action, fade) {
    const prev = this.current;
    if (prev === action) return;
    action.enabled = true;
    action.reset();
    action.setEffectiveWeight(1);
    if (prev) action.crossFadeFrom(prev, fade, false);
    action.play();
    this.current = action;
  }

  _locoClip(kind) {
    for (const k of LOCO_CHAIN[kind] || LOCO_CHAIN.idle) {
      const clip = this.clipFor(k);
      if (clip) return clip;
    }
    return null;
  }

  _applyLoco() {
    if (this.dead || this.oneShot || this.looping) return;
    const clip = this._locoClip(this.locoKind);
    if (!clip) return;
    const action = this._actionFor(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = false;
    action.timeScale = this.locoKind === 'idle' ? 1 : this.locoSpeed;
    if (this.current !== action) this._switchTo(action, this.fade);
  }

  // speedRatio 0 -> idle; > 0 -> run/walk/back, timeScale theo tốc độ
  setLocomotion(speedRatio, kind = 'run') {
    if (this.dead) return;
    if (!(speedRatio > 0)) {
      this.locoKind = 'idle';
      this.locoSpeed = 1;
    } else {
      this.locoKind = LOCO_CHAIN[kind] ? kind : 'run';
      this.locoSpeed = Math.max(0.3, Math.min(2.5, speedRatio));
    }
    this._applyLoco();
  }

  // Hoạt ảnh một lần. opts: { variant, duration, onFinish }
  playOnce(state, opts = {}) {
    if (this.dead) return false;
    const clip = this.clipFor(state, opts.variant);
    if (!clip) return false;
    // Hit ngắn không được ngắt đòn đang diễn ra (attack/cast/...) hay vòng lặp (spin)
    if (state === 'hit' && (this.looping || (this.oneShot && this.oneShot.state !== 'hit'))) return false;
    const action = this._actionFor(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    const d = opts.duration;
    action.timeScale = d > 0 && clip.duration > 0 ? clip.duration / d : 1;
    this.looping = null;
    this.oneShot = { state, action, onFinish: opts.onFinish || null };
    if (this.current === action) {
      action.reset();
      action.play();
    } else {
      this._switchTo(action, this.fade);
    }
    return true;
  }

  // Vòng lặp (vd. spin) cho tới khi stopLoop(); gọi lặp lại mỗi frame vô hại
  playLoop(state, variant) {
    if (this.dead) return false;
    if (this.looping && this.looping.state === state) return true;
    const clip = this.clipFor(state, variant);
    if (!clip) return false;
    const action = this._actionFor(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = false;
    action.timeScale = 1;
    this.oneShot = null;
    this.looping = { state, action };
    this._switchTo(action, this.fade);
    return true;
  }

  stopLoop() {
    if (!this.looping) return;
    this.looping = null;
    this._applyLoco();
  }

  _finished(e) {
    const os = this.oneShot;
    if (!os || e.action !== os.action) return;
    this.oneShot = null;
    const cb = os.onFinish;
    this._applyLoco();
    if (cb) cb();
  }

  // Chết: Death_A giữ khung cuối, khoá mọi lệnh sau đó
  die() {
    if (this.dead) return false;
    const clip = this.clipFor('die');
    this.oneShot = null;
    this.looping = null;
    if (clip) {
      const action = this._actionFor(clip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.timeScale = 1;
      this._switchTo(action, 0.1);
    }
    this.dead = true;
    return !!clip;
  }

  // Hồi sinh (chơi lại ván): xoá trạng thái chết
  revive() {
    this.mixer.stopAllAction();
    this.current = null;
    this.oneShot = null;
    this.looping = null;
    this.dead = false;
    this.locoKind = 'idle';
    this.frozen = false;
    this.mixer.timeScale = 1;
    this._applyLoco();
  }

  // Đóng băng: dừng thời gian của mixer
  freeze(on) {
    this.frozen = !!on;
    this.mixer.timeScale = on ? 0 : 1;
  }

  update(delta) {
    if (this.disposed) return;
    this.mixer.update(delta);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer.removeEventListener('finished', this._onFinished);
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.actions.clear();
    this.current = null;
    this.oneShot = null;
    this.looping = null;
  }
}
