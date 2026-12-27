class TempleParticleEngine {
  constructor(canvas) {
    this.canvas = canvas; this.enabled = false; this.raf = null;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.MAX_PARTICLES = 120;
    // Preserve transparent canvas in OBS/CEF.
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.width = 1080;
    this.height = 1920;
    this.canvas.width = this.width;
    this.canvas.height = this.height;

    this.smokeParticles = [];
    this.lotusPetals = [];
    this.goldSparks = [];
    this.soundWaves = [];
    this.floatingTexts = [];
    this.burstParticles = [];

    this.incenseTips = [];
    this.smokeDensity = 1.0;
    this.time = 0;
    this.lastFrameTime = 0;
    this.frameInterval = 1000 / 30; // Cố định 30 FPS siêu nhẹ CPU

    this.buildOffscreenSprites();
    this.initAmbientParticles();
    this.animate = this.animate.bind(this);
    document.addEventListener('visibilitychange', () => this.resume());
  }

  setEnabled(value) { this.enabled = !!value; this.resume(); }
  resume() { if (this.raf !== null) cancelAnimationFrame(this.raf); this.raf = null; if (!document.hidden && !this.reduced && this.enabled) this.raf = requestAnimationFrame(this.animate); }
  particleCount() { return this.goldSparks.length + this.lotusPetals.length + this.smokeParticles.length + this.burstParticles.length; }
  clear() { for (const key of ['smokeParticles','lotusPetals','goldSparks','soundWaves','floatingTexts','burstParticles']) this[key].length = 0; this.ctx.clearRect(0,0,this.width,this.height); }
  buildOffscreenSprites() {
    // 1. Pre-render Smoke Puff Sprite (64x64)
    this.smokeSprite = document.createElement('canvas');
    this.smokeSprite.width = 64;
    this.smokeSprite.height = 64;
    const sctx = this.smokeSprite.getContext('2d');
    const sgrad = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    sgrad.addColorStop(0, 'rgba(248, 251, 255, 0.95)');
    sgrad.addColorStop(0.45, 'rgba(224, 235, 245, 0.65)');
    sgrad.addColorStop(1, 'rgba(192, 209, 226, 0)');
    sctx.fillStyle = sgrad;
    sctx.beginPath();
    sctx.arc(32, 32, 30, 0, Math.PI * 2);
    sctx.fill();

    // Reuse one gradient for three thin trails; no extra particles or canvas filters.
    this.smokeTrailGradient = this.ctx.createLinearGradient(0, 620, 0, 830);
    this.smokeTrailGradient.addColorStop(0, 'rgba(232, 242, 255, 0)');
    this.smokeTrailGradient.addColorStop(0.55, 'rgba(232, 242, 255, 0.5)');
    this.smokeTrailGradient.addColorStop(1, 'rgba(250, 252, 255, 0.85)');

    // 2. Pre-render Gold Spark Sprite (16x16)
    this.sparkSprite = document.createElement('canvas');
    this.sparkSprite.width = 16;
    this.sparkSprite.height = 16;
    const gctx = this.sparkSprite.getContext('2d');
    const ggrad = gctx.createRadialGradient(8, 8, 1, 8, 8, 7);
    ggrad.addColorStop(0, 'rgba(255, 245, 190, 1)');
    ggrad.addColorStop(0.5, 'rgba(255, 210, 90, 0.6)');
    ggrad.addColorStop(1, 'rgba(255, 190, 50, 0)');
    gctx.fillStyle = ggrad;
    gctx.beginPath();
    gctx.arc(8, 8, 7, 0, Math.PI * 2);
    gctx.fill();

    // 3. Pre-render Pink & Gold Lotus Petal Sprites (28x28)
    this.pinkPetalSprite = new Image(); this.pinkPetalSprite.src = 'assets/temple/fx-petal.webp';
    this.goldPetalSprite = this.pinkPetalSprite;
  }

  initAmbientParticles() {
    for (let i = 0; i < 20; i++) {
      this.goldSparks.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        size: 8 + Math.random() * 8,
        vy: -(0.6 + Math.random() * 1.1),
        vx: (Math.random() - 0.5) * 0.5,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.35 + Math.random() * 0.55
      });
    }

    for (let i = 0; i < 9; i++) {
      this.lotusPetals.push(this.createLotusPetal(true));
    }
  }

  createLotusPetal(randomY = false) {
    return {
      x: Math.random() * this.width,
      y: randomY ? Math.random() * this.height : -30 - Math.random() * 100,
      scale: 0.7 + Math.random() * 0.55,
      vy: 1.2 + Math.random() * 1.5,
      vx: (Math.random() - 0.5) * 0.9,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.035,
      swayPhase: Math.random() * Math.PI * 2,
      gold: Math.random() > 0.6
    };
  }

  setIncenseTips(tips) {
    this.incenseTips = Array.isArray(tips) ? tips : [];
  }

  spawnSmokeFromTips() {
    if (!this.incenseTips.length || this.smokeParticles.length >= 22 || this.particleCount() >= this.MAX_PARTICLES) return;
    if (Math.random() > 0.45 * this.smokeDensity) return;

    const tip = this.incenseTips[Math.floor(Math.random() * this.incenseTips.length)];
    this.smokeParticles.push({
      x: tip.x + (Math.random() - 0.5) * 6,
      y: tip.y,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -(2.4 + Math.random() * 1.0),
      radius: 10 + Math.random() * 4,
      maxRadius: 24 + Math.random() * 10,
      alpha: 0.58 + Math.random() * 0.16,
      age: 0,
      maxAge: 68 + Math.random() * 25,
      seed: Math.random() * 50
    });
  }

  spawnIncenseBurst(x = 540, y = 890) {
    for (let i = 0; i < 18 && this.particleCount() < this.MAX_PARTICLES; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.1;
      const speed = 2.5 + Math.random() * 5.0;
      this.burstParticles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 2.5 + Math.random() * 3.0,
        alpha: 1,
        decay: 0.035 + Math.random() * 0.02,
        color: i % 2 === 0 ? '#ffdf85' : '#ff9e44'
      });
    }
  }

  spawnBellWave(x = 540, y = 510, count = 2) {
    for (let i = 0; i < Math.min(count, 2) && this.soundWaves.length < 4; i++) {
      this.soundWaves.push({
        x,
        y,
        radius: 34 + i * 24,
        maxRadius: 420 + i * 50,
        alpha: 0.72 - i * 0.16,
        lineWidth: 3 - i * 0.6
      });
    }
  }

  spawnFloatingMerit(text = '+1 Công Đức', x = 540, y = 940, color = '#ffe082') {
    if (this.floatingTexts.length >= 8) this.floatingTexts.shift();
    this.floatingTexts.push({
      text,
      x: x + (Math.random() - 0.5) * 36,
      y,
      vy: -3.2,
      alpha: 1.0,
      color
    });
  }

  spawnGrandCeremonyRain() {
    for (let i = 0; i < 16 && this.particleCount() < this.MAX_PARTICLES; i++) {
      this.lotusPetals.push(this.createLotusPetal(false));
    }
    for (let i = 0; i < 36 && this.particleCount() < this.MAX_PARTICLES; i++) {
      const angle = (Math.PI * 2 * i) / 36;
      const speed = 3.5 + Math.random() * 7.5;
      this.burstParticles.push({
        x: 540,
        y: 510,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 3 + Math.random() * 3.5,
        alpha: 1,
        decay: 0.022 + Math.random() * 0.015,
        color: i % 3 === 0 ? '#fff3b0' : i % 3 === 1 ? '#ffb703' : '#ff7aa2'
      });
    }
  }

  animate(timestamp) {
    this.raf = null;
    if (document.hidden || this.reduced || !this.enabled) return;
    this.raf = requestAnimationFrame(this.animate);
    if (timestamp - this.lastFrameTime < this.frameInterval) return;
    this.lastFrameTime = timestamp;

    this.time += 0.035;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.save(); ctx.beginPath(); ctx.rect(0,780,this.width,this.height-780); ctx.clip();
    // 1. Hạt bụi vàng (dùng drawImage từ sparkSprite đã pre-render)
    for (let i = 0; i < this.goldSparks.length; i++) {
      const sp = this.goldSparks[i];
      sp.y += sp.vy;
      sp.x += sp.vx + Math.sin(this.time + sp.phase) * 0.4;
      if (sp.y < -20) {
        sp.y = this.height + 15;
        sp.x = Math.random() * this.width;
      }
      ctx.globalAlpha = sp.alpha * (0.55 + 0.45 * Math.sin(this.time * 2.0 + sp.phase));
      ctx.drawImage(this.sparkSprite, sp.x - sp.size * 0.5, sp.y - sp.size * 0.5, sp.size, sp.size);
    }

    ctx.restore();
    // 2. Khói tâm hương (dùng drawImage từ smokeSprite đã pre-render)
    this.spawnSmokeFromTips();
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = this.smokeTrailGradient;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < Math.min(3, this.incenseTips.length); i++) {
      const tip = this.incenseTips[Math.floor(i * (this.incenseTips.length - 1) / 2)];
      const sway = Math.sin(this.time * 0.85 + i * 1.8) * 12;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.bezierCurveTo(tip.x - sway * 0.4, tip.y - 45, tip.x + sway, tip.y - 65, tip.x + sway * 0.5, tip.y - 100);
      ctx.bezierCurveTo(tip.x - sway, tip.y - 130, tip.x + sway * 0.6, tip.y - 155, tip.x + sway * 0.3, tip.y - 185);
      ctx.stroke();
    }
    ctx.restore();
    for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
      const p = this.smokeParticles[i];
      p.age += 1;
      if (p.age >= p.maxAge || p.y < 495) {
        this.smokeParticles.splice(i, 1);
        continue;
      }
      const progress = p.age / p.maxAge;
      const curl = Math.sin(this.time * 1.5 + p.seed + p.y * 0.014) * 0.55;
      p.x += p.vx + curl * (0.3 + progress * 0.5);
      p.y += p.vy;

      const r = p.radius + (p.maxRadius - p.radius) * progress;
      // A quick soft fade-in makes smoke visible at the ember, then it dissipates.
      const fade = Math.min(1, progress * 7) * Math.pow(1 - progress, 1.2) * p.alpha;
      ctx.globalAlpha = Math.max(0, fade);
      ctx.drawImage(this.smokeSprite, p.x - r * 0.65, p.y - r * 1.4, r * 1.3, r * 2.8);
    }

    ctx.save(); ctx.beginPath(); ctx.rect(0,780,this.width,this.height-780); ctx.clip();
    // 3. Cánh hoa sen rơi (dùng drawImage từ petalSprite đã pre-render)
    ctx.globalAlpha = 1;
    for (let i = this.lotusPetals.length - 1; i >= 0; i--) {
      const petal = this.lotusPetals[i];
      petal.y += petal.vy;
      petal.x += petal.vx + Math.sin(this.time + petal.swayPhase) * 0.7;
      petal.rot += petal.vrot;

      if (petal.y > this.height + 35) {
        if (this.lotusPetals.length > 9) {
          this.lotusPetals.splice(i, 1);
          continue;
        } else {
          Object.assign(petal, this.createLotusPetal(false));
        }
      }

      ctx.save();
      ctx.translate(petal.x, petal.y);
      ctx.rotate(petal.rot);
      const sz = 28 * petal.scale;
      if (this.pinkPetalSprite.complete && this.pinkPetalSprite.naturalWidth) ctx.drawImage(
        petal.gold ? this.goldPetalSprite : this.pinkPetalSprite,
        -sz * 0.5,
        -sz * 0.5,
        sz,
        sz
      );
      ctx.restore();
    }

    // 4. Sóng âm Đại Hồng Chung
    for (let i = this.soundWaves.length - 1; i >= 0; i--) {
      const w = this.soundWaves[i];
      w.radius += 10.5;
      w.alpha *= 0.94;
      if (w.radius >= w.maxRadius || w.alpha < 0.03) {
        this.soundWaves.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = w.alpha;
      ctx.strokeStyle = '#ffd666';
      ctx.lineWidth = w.lineWidth;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5. Hạt pháo hoa sen
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const b = this.burstParticles[i];
      b.x += b.vx;
      b.y += b.vy;
      b.vy += 0.08;
      b.alpha -= b.decay;
      if (b.alpha <= 0) {
        this.burstParticles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, b.alpha);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Chữ +Công Đức bay lên (dùng strokeText thay vì shadowBlur tốn CPU)
    if (this.floatingTexts.length > 0) {
      ctx.font = '800 27px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 4, 2, 0.9)';
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y += ft.vy;
        ft.alpha -= 0.032;
        if (ft.alpha <= 0) {
          this.floatingTexts.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, ft.alpha);
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
    }

    ctx.globalAlpha = 1; ctx.restore();
  }
}

window.TempleParticleEngine = TempleParticleEngine;


class TempleSfx {
  constructor(){this.ctx=null;this.sfxEnabled=true;this.volume=0.8;this.master=null;this.voices=new Set();this.shakeTimers=new Set();}
  // Mọi tiếng pháp khí đi qua 1 nút gain chung = âm lượng cài ở trang Đi Chùa (sfxVolume).
  out(ctx){if(!this.master||this.master.context!==ctx){this.master=ctx.createGain();this.master.connect(ctx.destination);}this.master.gain.setValueAtTime(this.volume,ctx.currentTime);return this.master;}
  ensureContext(){if(!this.ctx){const AudioCtx=window.AudioContext||window.webkitAudioContext;if(!AudioCtx)return null;this.ctx=new AudioCtx();}if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});return this.ctx;}
  stop(){for(const timer of this.shakeTimers)clearTimeout(timer);this.shakeTimers.clear();for(const voice of this.voices){try{voice.stop();}catch(_){}}this.voices.clear();}
  playWoodenFish(pitchMultiplier = 1.0) {
    if (!this.sfxEnabled || this.voices.size > 8) return;
    try {
      const ctx = this.ensureContext(); if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator(); this.voices.add(osc1);
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      const baseFreq = 620 * pitchMultiplier * (0.98 + Math.random() * 0.04);
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(baseFreq * 1.4, now);
      osc1.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.018);
      osc1.frequency.exponentialRampToValueAtTime(baseFreq * 0.82, now + 0.14);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(baseFreq * 1.15, now);
      filter.Q.setValueAtTime(4.0, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc1.connect(filter);
      filter.connect(gain);
      gain.connect(this.out(ctx));

      osc1.onended = () => {
        this.voices.delete(osc1); osc1.disconnect();
        filter.disconnect();
        gain.disconnect();
      };

      osc1.start(now);
      osc1.stop(now + 0.16);
    } catch (_) {}
  }

  // --------------------------------------------------------------------------
  // 3. TIẾNG ĐẠI HỒNG CHUNG (TEMPLE BRONZE BELL)
  // --------------------------------------------------------------------------
  playTempleBell(intensity = 1.0) {
    if (!this.sfxEnabled || this.voices.size > 8) return;
    try {
      const ctx = this.ensureContext(); if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;

      const base = 174;
      const partials = [
        { ratio: 0.5, amp: 0.22, decay: 4.2 },
        { ratio: 1.0, amp: 0.35, decay: 3.6 },
        { ratio: 1.506, amp: 0.16, decay: 2.4 },
        { ratio: 2.0, amp: 0.18, decay: 1.9 }
      ];

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.28 * Math.min(1.0, intensity), now);
      master.connect(this.out(ctx));

      partials.forEach((p, idx) => {
        const osc = ctx.createOscillator(); this.voices.add(osc);
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base * p.ratio, now);

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(p.amp, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);

        osc.connect(g);
        g.connect(master);
        osc.onended = () => {
          this.voices.delete(osc); osc.disconnect();
          g.disconnect();
          if (idx === 0) master.disconnect();
        };
        osc.start(now);
        osc.stop(now + p.decay + 0.05);
      });
    } catch (_) {}
  }

  // --------------------------------------------------------------------------
  // 4. TIẾNG LẮC ỐNG XĂM TRE (FORTUNE STICK SHAKER)
  // --------------------------------------------------------------------------
  playFortuneShake() {
    if (!this.sfxEnabled || this.voices.size > 8 || this.shakeTimers.size) return;
    for (let i = 0; i < 5; i++) {
      const timer = setTimeout(() => {
        this.shakeTimers.delete(timer); this.playWoodenFish(1.32 + (i % 2) * 0.16);
      }, i * 120); this.shakeTimers.add(timer);
    }
  }

  // --------------------------------------------------------------------------
  // 5. TIẾNG CHUÔNG NGỌC DÂNG LỄ / THẮP HƯƠNG (SINGING CHIME)
  // --------------------------------------------------------------------------
  playIncenseChime() {
    if (!this.sfxEnabled || this.voices.size > 8) return;
    try {
      const ctx = this.ensureContext(); if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const notes = [528, 660];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator(); this.voices.add(osc);
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.1);

        gain.gain.setValueAtTime(0.0001, now + idx * 0.1);
        gain.gain.linearRampToValueAtTime(0.10, now + idx * 0.1 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.1 + 1.1);

        osc.connect(gain);
        gain.connect(this.out(ctx));
        osc.onended = () => {
          this.voices.delete(osc); osc.disconnect();
          gain.disconnect();
        };
        osc.start(now + idx * 0.1);
        osc.stop(now + idx * 0.1 + 1.15);
      });
    } catch (_) {}
  }

}

(()=>{'use strict';
const $=id=>document.getElementById(id),stage=$('stage9x16'),params=new URLSearchParams(location.search),room=params.get('room')||'',token=params.get('token')||'',base='assets/temple/',people=new Map(),timers=new Set(),poseTimers=new Set(),lanternTimers=new Map(),socket=io({auth:{token}}),particles=new TempleParticleEngine($('templeCanvas')),audio=new TempleSfx(),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let vipIds=new Set();
let seq=null,view={},sessionStart=Date.now(),waiting=false,lastResync=0,transform={x:0,y:0,scale:100},hallSignature='',fortuneTimer=null,grandTimer=null,carpetUntil=0;
let topList=[],ritualUid='';
// One shared population contract for both temple scenes: the configured total is the
// number of human bodies on screen, counting the VIP row, the ritual worshipper and any
// fixed human NPC. Anonymous bodies only fill the scene, never the merit board.
function characterLimit(value){const min=10,max=46,fallback=36,n=typeof value==='number'?value:Number.NaN;return Number.isFinite(n)?Math.max(min,Math.min(max,Math.floor(n))):fallback}
function characterScalePercent(value){const n=typeof value==='number'?value:Number.NaN;return Number.isFinite(n)?Math.max(50,Math.min(150,Math.floor(n))):100}
function characterScaleFactor(value){return characterScalePercent(value)/100}
function planPopulation(limit,vipCount=0,ritualCount=0,fixedCount=0){
  const total=characterLimit(limit);
  const fixed=Math.max(0,Math.min(total,Math.floor(Number(fixedCount)||0)));
  let left=total-fixed;
  const ritual=Math.max(0,Math.min(1,Math.floor(Number(ritualCount)||0),left));left-=ritual;
  const vip=Math.max(0,Math.min(6,Math.floor(Number(vipCount)||0),left));left-=vip;
  // 48 is the hardware ceiling of the hall projection, never a lower target.
  const hall=Math.max(0,Math.min(48,left));
  return {total,fixed,ritual,vip,hall};
}
function element(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el}
function safeImage(src){return /^https?:\/\//i.test(String(src||''))?src:''}
function avatar(node,user){node.replaceChildren();node.textContent=(user.name||'?').slice(0,1).toUpperCase();const src=safeImage(user.avatar);if(src){const image=element('img');image.onerror=()=>image.remove();image.src=src;node.prepend(image)}}
function later(fn,delay,poses=false){const pool=poses?poseTimers:timers;const timer=setTimeout(()=>{pool.delete(timer);fn()},delay);pool.add(timer);return timer}
function cancel(timer){clearTimeout(timer);timers.delete(timer)}
function resize(){const fit=Math.min(innerWidth/1080,innerHeight/1920);stage.style.transform=`translate(-50%,-50%) translate(${transform.x}px,${transform.y}px) scale(${fit*transform.scale/100})`}
function applyToolTransform(tr){const finite=(x,f)=>Number.isFinite(Number(x))?Number(x):f;transform={x:finite(tr?.x,0),y:finite(tr?.y,0),scale:Math.max(1,Math.min(500,finite(tr?.scale,100)))};resize()}
addEventListener('resize',resize);resize();
function ensureAudioUnlocked(){try{audio.ensureContext()}catch(_){}}addEventListener('pointerdown',ensureAudioUnlocked,{once:true});
function resync(){if(!socket.connected||!room||waiting)return;waiting=true;later(()=>{waiting=false;if(!socket.connected)return;lastResync=Date.now();socket.emit('templeResync',room)},Math.max(0,1100-(Date.now()-lastResync)))}
function lock(text){clearTransient();view={...view,enabled:false};stage.style.visibility='visible';$('locked').style.display='grid';$('locked').textContent=text;particles.setEnabled(false)}
const muted=params.get('mute')==='1';
const speech=new TempleSpeech(()=>!muted&&!!view.enabled&&!!view.ttsEnabled,createLocalVoice);
socket.on('ttsSpeak',payload=>{if(payload?.source==='temple')speech.enqueue(payload)});
function _canPlay(g){return !muted&&(typeof DTAudioOwner==='undefined'||DTAudioOwner.canPlay(g))}if(typeof DTAudioOwner!=='undefined'){DTAudioOwner.attach(socket);DTAudioOwner.onChange((g,leader)=>{if(g!=='temple')return;audio.sfxEnabled=(view&&view.sfxEnabled)!==false&&leader;if(!audio.sfxEnabled)audio.stop()})}socket.on('connect',()=>{seq=null;socket.emit('joinRoom',room,'temple-chanh-dien.html',{token,audio:(typeof DTAudioOwner!=='undefined'?DTAudioOwner.meta():undefined)});resync()});socket.on('disconnect',()=>{seq=null;clearTransient()});socket.on('featureLocked',()=>lock('Tính năng chưa được mở khóa'));socket.on('obsAuthError',()=>lock('Liên kết OBS không hợp lệ'));
socket.on('jarStateInit',s=>{if(s.toolTransforms?.temple_scene)applyToolTransform(s.toolTransforms.temple_scene)});socket.on('toolTransformUpdate',data=>{if(data&&(data.tool==='temple_scene'||!data.tool)){const tr=data.transform||data.transforms?.temple_scene;if(tr)applyToolTransform(tr)}});
const frames={walk1:'walk1',walk2:'walk2',kneelDown:'kneel-down',kneel:'kneel',forehead:'bow',bowMid:'bow-mid',prostrate:'prostrate',prostrateDeep:'prostrate-deep'};
const decoded=Promise.all([...$('centralSpriteStack').querySelectorAll('img')].map(img=>img.decode?img.decode().catch(()=>{}):Promise.resolve()));
function setCentralPose(pose){$('centralSpriteStack').querySelectorAll('.pose-frame').forEach(img=>img.classList.toggle('active',img.dataset.pose===pose))}
function schedulePose(ms,pose){later(()=>setCentralPose(pose),ms,true)}
function clearProstrationTimers(){for(const timer of poseTimers)clearTimeout(timer);poseTimers.clear()}
// Source playThreeBowsSequence: all eight predecoded poses keep a shared foot anchor.
function playThreeBowsSequence(start=0){schedulePose(start,'kneelDown');schedulePose(start+160,'kneel');[start+320,start+1820,start+3320].forEach(t=>{schedulePose(t,'forehead');schedulePose(t+170,'bowMid');schedulePose(t+330,'prostrate');schedulePose(t+490,'prostrateDeep');schedulePose(t+860,'prostrate');schedulePose(t+1020,'bowMid');schedulePose(t+1180,'kneel')});schedulePose(start+4800,'forehead');schedulePose(start+5350,'kneel')}
function animateWalkerOnCarpet(item){clearProstrationTimers();const node=$('centralWorshipper'),generation=++animateWalkerOnCarpet.generation;carpetUntil=item.until||Date.now()+8000;ritualUid=String(item.user?.uid||'');drawHall();$('centralName').textContent=item.user?.name||'Thí Chủ Hữu Duyên';$('centralAction').textContent=item.type==='lantern'?'Cầu nguyện':item.type==='fortune'?'Xin xăm':item.type==='incense'&&Number.isFinite(item.count)?`Dâng ${Math.max(1,Math.min(9,Math.floor(item.count)))} nén hương`:'Dâng hương';$('centralWishBubble').textContent=item.text||'Nam Mô A Di Đà Phật';avatar($('centralAvatar'),item.user||{});$('devoteeNameLine').textContent=$('centralName').textContent;$('devoteeActionTag').textContent=$('centralAction').textContent;
 decoded.then(()=>{if(generation!==animateWalkerOnCarpet.generation||!view.enabled||carpetUntil<=Date.now())return;node.classList.add('active');node.classList.remove('walking-up');void node.offsetWidth;if(!reduced){node.classList.add('walking-up');setCentralPose('walk1');for(let step=1;step<=10;step++)schedulePose(step*185,step%2===0?'walk1':'walk2');later(()=>node.classList.remove('walking-up'),2100,true);playThreeBowsSequence(2050)}else setCentralPose('kneel');later(()=>{if(generation!==animateWalkerOnCarpet.generation)return;node.classList.remove('active','walking-up');setCentralPose('kneel');if(ritualUid===String(item.user?.uid||'')){ritualUid='';drawHall()}},Math.max(0,carpetUntil-Date.now()),true)});
}
animateWalkerOnCarpet.generation=0;
const VIP_CUSHION_COORDS=[{x:146,y:1174},{x:280,y:1174},{x:414,y:1174},{x:668,y:1174},{x:802,y:1174},{x:936,y:1174}];
// The top six is only a candidate list; drawHall decides how many bodies they get.
function drawTop6(list){topList=(list||[]).slice(0,6).filter(u=>u&&u.uid);drawHall()}
function projectHallSeat(index,count,bodyScale=1){
  const pattern=[0,1,2,3,0,1,2,0,1,0],pair=Math.floor(index/2),side=index%2,column=pattern[pair%10];
  let row=0,seats=0;for(let p=0;p<Math.ceil(count/2);p++){if(pattern[p%10]===column){if(p<pair)row++;seats++}}
  const rows=Math.max([8,6,4,2][column],seats),progress=row/(rows-1),nearX=120-column*160;
  // Equal world-depth steps project onto four rays sharing the carpet vanishing point.
  // Outer columns stop before a sprite or badge can reach the viewport edge; the safe
  // margin grows with the shared body size so 150% still fits inside the stage.
  const maxRatio=Math.min(1,532/(540-nearX+46*1.22*bodyScale)),depth=310/(1-progress*(1-310/(665*maxRatio))),ratio=depth/665;
  return {x:540+(side?540-nearX:nearX-540)*ratio,y:980+depth,scale:1.22*ratio,z:20+Math.round(depth*10)};
}
// Single allocation point for the scene: the VIP row, the ritual body and the hall
// bodies always add up to the configured total, and no UID is painted twice.
function drawHall(){
  const hall=$('congregationHall'),vips=$('vipCushionsLayer');
  if(!view.enabled){hallSignature='';vipIds=new Set();vips.replaceChildren();hall.replaceChildren();return}
  const bodyScale=characterScaleFactor(view.characterScale);
  const vipUsers=(topList||[]).filter(u=>u&&u.uid&&u.uid!==ritualUid).slice(0,6);
  const plan=planPopulation(view.maxCharacters,vipUsers.length,ritualUid?1:0,0);
  vipUsers.length=plan.vip;
  vipIds=new Set(vipUsers.map(u=>u.uid));
  const viewers=[...people.values()].filter(u=>u&&u.uid&&!vipIds.has(u.uid)&&u.uid!==ritualUid).slice(0,plan.hall);
  const signature=JSON.stringify([plan.vip,plan.hall,bodyScale,ritualUid,vipUsers.map(u=>[u.uid,u.name]),viewers.map(u=>[u.uid,u.name,u.avatar])]);
  if(signature===hallSignature)return;
  hallSignature=signature;
  vips.replaceChildren();
  vipUsers.forEach((user,i)=>{const slot=VIP_CUSHION_COORDS[i],node=element('div','vip-devotee-slot');node.style.cssText=`left:${slot.x}px;top:${slot.y}px;z-index:${12+i};transform:translate3d(-50%,-100%,0) scale(${bodyScale})`;const img=element('img','devotee-sprite');img.src=base+'stage/devotee-kneel.webp';const tag=element('div','vip-rank-pill'+(i<3?' dt-name-top':''));tag.append(element('span','vip-rank-num',i+1),element('span','vip-rank-name',user.name));node.append(img,tag);vips.append(node)});
  hall.replaceChildren();
  const labeled=[3,4,11,12,19,20,27,28,35,36,2,5,10,13,18,21,26,29];
  for(let i=0;i<plan.hall;i++){const spot=projectHallSeat(i,plan.hall,bodyScale),seat=element('div','hall-seat');seat.dataset.seatIdx=i;seat.style.cssText=`left:${spot.x}px;top:${spot.y}px;z-index:${spot.z};transform:translate(-50%,-100%) scale(${spot.scale*bodyScale})`;const img=element('img','devotee-sprite');img.src=base+'stage/devotee-kneel.webp';seat.append(img);const index=labeled.indexOf(i),u=index>=0?viewers[index]:null;if(u){const badge=element('div','seat-badge'),face=element('span','seat-avatar');badge.title=u.name;avatar(face,u);badge.append(face,element('span','seat-username',u.name));seat.append(badge)}hall.append(seat)}
}
let hallWaveUntil=0;
function waveHall(){if(reduced||Date.now()<hallWaveUntil)return;hallWaveUntil=Date.now()+1400;$('congregationHall').querySelectorAll('.hall-seat').forEach((seat,i)=>{const img=seat.querySelector('img'),delay=(i%4)*80;[['bow',0],['bow-mid',140],['prostrate-deep',300],['bow-mid',620],['kneel',780]].forEach(([pose,at])=>later(()=>{if(img.isConnected)img.src=base+'stage/devotee-'+pose+'.webp'},delay+at,true))})}
function drawRank(list){$('leaderboardList').replaceChildren();(list||[]).slice(0,5).forEach((u,i)=>{const row=element('div','leader-item rank-'+(i+1)),face=element('span','leader-avatar');avatar(face,u);const name=element('span','leader-name',u.name),score=element('span','leader-merit',`${Number(u.merit||0).toLocaleString('vi-VN')} ${view.meritUnit||'tâm đức'}`);name.title=u.name||'';score.title=score.textContent;row.append(element('span','leader-rank',i+1),face,name,score);$('leaderboardList').append(row)});if(!$('leaderboardList').children.length)$('leaderboardList').append(element('div','dt-empty','Chờ người hữu duyên'))}
function drawWish(text){const node=$('stageWishText');node.textContent=text||'';node.style.fontSize=(text||'').length>200?'18px':'20px';node.title=text||''}
function displayCount(node,value){const number=Number(value)||0;node.textContent=number.toLocaleString('vi-VN');node.title=node.textContent}
function drawTamY(list){$('tamYRows').replaceChildren();(list||[]).slice(0,8).forEach(item=>{const row=element('div','dt-tamy-row');row.dataset.key=item.key;const icon=element('img');const keys=['an-lac','cat-tuong','nhan-duyen','sum-vay','thinh-vuong','binh-yen','vien-man','dai-phuc'];if(keys.includes(item.key)){icon.src=base+'icons/tamy-'+item.key+'.webp';icon.onerror=()=>icon.remove();row.append(icon)}const label=element('span','dt-tamy-label',item.label);label.title=item.label||'';const fallback=element('span','dt-gift-fallback','Quà');fallback.title='Chưa có ảnh quà';row.append(label,fallback);if(safeImage(item.giftImageUrl)){const image=element('img','dt-gift-image');image.src=item.giftImageUrl;image.alt='';image.onload=()=>fallback.hidden=true;image.onerror=()=>{image.remove();fallback.hidden=false};row.append(image)}const counter=element('span','dt-tamy-count');displayCount(counter,item.count);row.append(counter);$('tamYRows').append(row)})}
function drawView(v){if(v?.scene==='classic'){clearTransient();location.replace('/temple.html'+location.search);return}view=v||{};if(!view.enabled||!view.ttsEnabled)speech.clear();stage.style.visibility=view.enabled?'visible':'hidden';particles.setEnabled(!!view.enabled);audio.sfxEnabled=view.sfxEnabled!==false&&_canPlay('temple');audio.volume=Math.max(0,Math.min(100,Number(view.sfxVolume??80)||0))/100;$('boardTitle').textContent=view.boardTitle||'';$('ticker').textContent=view.tickerText||'';stage.querySelector('.dt-board').hidden=!view.showBoard;stage.querySelector('.dt-wish').hidden=!view.showWish;stage.querySelector('.dt-tamy').hidden=!view.showTamY;$('ticker').hidden=!view.showTicker;if(!view.enabled)clearTransient();else if(!particles.goldSparks.length&&!reduced)particles.initAmbientParticles();if(!audio.sfxEnabled)audio.stop();$('centralWorshipper').style.setProperty('--character-scale',String(characterScaleFactor(view.characterScale)));drawHall()}
function clearTransient(){speech.clear();for(const t of timers)clearTimeout(t);timers.clear();waiting=false;clearProstrationTimers();animateWalkerOnCarpet.generation++;ritualUid='';$('centralWorshipper').classList.remove('active','walking-up');$('skyLanternsLayer').replaceChildren();lanternTimers.clear();$('fortuneModal').classList.remove('visible');$('grandCeremonyBanner').classList.remove('visible');particles.clear();audio.stop();hallWaveUntil=0;setCentralPose('kneel');$('congregationHall').querySelectorAll('.devotee-sprite').forEach(img=>img.src=base+'stage/devotee-kneel.webp')}
function spawnSkyLantern(user,wish){const layer=$('skyLanternsLayer');if(layer.children.length>=6){const old=layer.firstElementChild;cancel(lanternTimers.get(old));lanternTimers.delete(old);old.remove()}const lantern=element('div','sky-lantern');lantern.style.left=(80+Math.floor(Math.random()*640))+'px';lantern.append(element('div','sky-lantern-user',user),element('div','sky-lantern-wish',wish));layer.append(lantern);lanternTimers.set(lantern,later(()=>{lanternTimers.delete(lantern);lantern.remove()},10600))}
function showFortuneModal(user,fortune){if(!fortune)return;$('fortuneRankBadge').textContent=fortune.rank;$('fortuneTitle').textContent=`Quẻ Số ${fortune.number} — ${fortune.title}`;$('fortuneDevotee').textContent='Thí chủ cầu quẻ: '+user;$('fortunePoem').textContent=fortune.poem;$('fortuneMeaning').textContent='Lời bàn: '+fortune.meaning;$('fortuneModal').classList.add('visible');cancel(fortuneTimer);fortuneTimer=later(()=>$('fortuneModal').classList.remove('visible'),15000)}
function offering(e){if(e.tier==='grand'){$('grandTitle').textContent='ĐẠI LỄ KIM LONG CHẦU PHẬT';$('grandSub').textContent=`Đại Thí Chủ ${e.user?.name||''} · ${e.diamonds} ${view.meritUnit||'tâm đức'}`;$('grandCeremonyBanner').classList.add('visible');cancel(grandTimer);grandTimer=later(()=>$('grandCeremonyBanner').classList.remove('visible'),6800);particles.spawnGrandCeremonyRain();audio.playTempleBell()}else if(e.tier==='medium'){particles.spawnBellWave();audio.playTempleBell(.65)}else{particles.spawnIncenseBurst();audio.playIncenseChime()}particles.spawnFloatingMerit('+'+e.diamonds+' '+(view.meritUnit||'tâm đức'))}
function snapshot(s){clearTransient();seq=s.seq;sessionStart=s.sessionStart;people.clear();(s.worshippers||[]).slice(0,48).forEach(w=>people.set(w.uid,w));drawView(s.view);drawTop6(s.top6);drawRank(s.top5);drawTamY(s.tamY);drawWish(s.wish?.text);
  // A ritual that is still running must come back with its own body and budget after a resync.
  const ritual=s.carpetActive;if(view.enabled&&ritual&&ritual.until>Date.now())animateWalkerOnCarpet(ritual)}
socket.on('templeSnapshot',snapshot);socket.on('templeConfig',drawView);socket.on('templeEvent',e=>{if(seq===null||e.seq!==seq+1){resync();return}seq=e.seq;if(!view.enabled)return;switch(e.type){case 'spawn':if(people.size<48)people.set(e.worshipper.uid,e.worshipper);drawHall();break;case 'move':if(e.worshipper){people.set(e.uid,e.worshipper);drawHall()}break;case 'evict':people.delete(e.uid);drawHall();break;case 'rank':drawTop6(e.top6);drawRank(e.top5);break;case 'wish':drawWish(e.wish?.text);break;case 'tamY':{const row=[...$('tamYRows').children].find(x=>x.dataset.key===e.key);if(row){displayCount(row.querySelector('.dt-tamy-count'),e.count);row.classList.remove('flash');void row.offsetWidth;row.classList.add('flash')}break}case 'incense':case 'lantern':case 'fortune':animateWalkerOnCarpet(e);particles.spawnIncenseBurst();if(e.type==='lantern'){spawnSkyLantern(e.user?.name,e.text);audio.playIncenseChime()}else if(e.type==='fortune'){showFortuneModal(e.user?.name,e.fortune);audio.playFortuneShake()}else audio.playIncenseChime();break;case 'woodfish':audio.playWoodenFish();waveHall();break;case 'bell':audio.playTempleBell();particles.spawnBellWave();waveHall();break;case 'offering':offering(e);break;case 'reset':clearTransient();resync();break}});
addEventListener('beforeunload',()=>{clearTransient();particles.setEnabled(false)});
// Incense placement and smoke-tip geometry copied from the source temple.
  const incenseHolder = document.getElementById('incenseSticksHolder');
  let renderedStickCount = 0;

  function renderIncenseSticks(count) {
    const target = Math.max(3, Math.min(27, Number(count) || 9));
    if (target === renderedStickCount && incenseHolder.children.length > 0) return;
    renderedStickCount = target;
    incenseHolder.innerHTML = '';

    const tips = [];
    for (let i = 0; i < target; i++) {
      const stick = document.createElement('div');
      stick.className = 'incense-stick';

      const spread = target === 1 ? 0 : (i / (target - 1) - 0.5) * 2;
      const leftPx = 65 + spread * 28 + Math.sin(i * 2.1) * 2;
      const angleDeg = spread * 12 + Math.cos(i * 1.5) * 1.5;
      const heightPx = 76 + (i % 3) * 6;

      stick.style.left = `${leftPx}px`;
      stick.style.height = `${heightPx}px`;
      stick.style.transform = `rotate(${angleDeg}deg)`;

      const ember = document.createElement('div');
      ember.className = 'incense-ember';
      ember.style.animationDelay = `${(i * 0.15) % 1.1}s`;
      stick.appendChild(ember);
      incenseHolder.appendChild(stick);

      const rad = (angleDeg * Math.PI) / 180;
      const tipX = 540 + (leftPx - 65) + Math.sin(rad) * heightPx;
      const tipY = 910 - Math.cos(rad) * heightPx;
      tips.push({ x: tipX, y: tipY });
    }
    particles.setIncenseTips(tips);
  }
  renderIncenseSticks(9);
})();
