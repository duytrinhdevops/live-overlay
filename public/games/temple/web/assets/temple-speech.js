'use strict';

class TempleSpeech {
  constructor(enabled, makeAudio = url => new Audio(url)) {
    this.enabled = enabled;
    this.makeAudio = makeAudio;
    this.queue = [];
    this.active = null;
    this.chunks = [];
    this.payload = null;
  }
  static split(text) {
    const chunks = [];
    let remaining = String(text || '').trim();
    while (remaining.length > 200) {
      const head = remaining.slice(0, 200);
      const sentences = [...head.matchAll(/[.!?;\u3002\uff01\uff1f](?:\s|$)/g)];
      let boundary = sentences.length ? sentences[sentences.length - 1].index + 1 : head.lastIndexOf(' ');
      if (boundary <= 0) boundary = 200;
      if (/[\uD800-\uDBFF]/.test(remaining[boundary - 1])) boundary--;
      chunks.push(remaining.slice(0, boundary).trim());
      remaining = remaining.slice(boundary).trim();
    }
    if (remaining) chunks.push(remaining);
    return chunks;
  }
  enqueue(payload) {
    if (!this.enabled() || !payload || !String(payload.text || '').trim()) return;
    if (this.queue.length >= 20) this.queue.shift();
    this.queue.push(payload);
    this.next();
  }
  next() {
    if (this.active) return;
    if (!this.enabled()) { this.clear(); return; }
    if (!this.chunks.length) {
      this.payload = this.queue.shift();
      if (!this.payload) return;
      this.chunks = TempleSpeech.split(this.payload.text);
    }
    const text = this.chunks.shift();
    const params = new URLSearchParams({ text, lang: this.payload.lang === 'en' ? 'en' : 'vi' });
    const player = this.makeAudio('/api/tts?' + params);
    this.active = player;
    player.volume = Math.max(0, Math.min(100, Number(this.payload.volume ?? 80) || 0)) / 100;
    player.playbackRate = Math.max(0.25, Math.min(4, (Number(this.payload.rate) || 100) / 100));
    const finish = () => {
      if (this.active !== player) return;
      clearTimeout(this.timeout);
      player.onended = player.onerror = null;
      this.active = null;
      this.next();
    };
    player.onended = player.onerror = finish;
    this.timeout = setTimeout(() => { player.pause(); finish(); }, 30000);
    try { Promise.resolve(player.play()).catch(finish); } catch { finish(); }
  }
  clear() {
    clearTimeout(this.timeout);
    this.queue.length = 0;
    this.chunks.length = 0;
    this.payload = null;
    if (this.active) {
      const player = this.active;
      this.active = null;
      player.onended = player.onerror = null;
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
  }
}
if (typeof module !== 'undefined') module.exports = { TempleSpeech };
