/**
 * HUD - Giao diện hiển thị người chơi (HP, Vàng, Chìa khóa, Thông báo, Game Over & Victory)
 */
// Icon vũ khí (PNG tĩnh trong public/icons/weapons/): đường dẫn tĩnh trong code, không lấy từ dữ liệu người dùng
const WEAPON_EMOJI = { sword: '⚔️', hammer: '🔨', daggers: '🗡️', bow: '🏹', darts: '✴️' };
export function weaponIconUrl(id) {
  const base = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';
  return `${base}icons/weapons/${id}.png`;
}

export class HUD {
  constructor(onRestart) {
    this.onRestart = onRestart;
    this.createElements();
  }

  createElements() {
    // Container chính
    this.container = document.createElement('div');
    this.container.id = 'hud-container';
    this.container.innerHTML = `
      <!-- Top Left Stats -->
      <div class="hud-top-left">
        <div class="hud-avatar">
          <div class="avatar-icon">🛡️</div>
        </div>
        <div class="hud-bars">
          <div class="hud-name">Nhà Thám Hiểm</div>
          <div class="hp-bar-bg">
            <div id="hp-bar-fill" class="hp-bar-fill"></div>
            <span id="hp-text" class="hp-text">100 / 100</span>
          </div>
          <div class="rage-bar-bg">
            <div id="rage-bar-fill" class="rage-bar-fill"></div>
            <span id="rage-text" class="rage-text">NỘ 0 / 300</span>
          </div>
        </div>
      </div>

      <!-- Live badges (dưới khối máu góc trên trái) -->
      <div id="live-badges" class="live-badges">
        <span id="live-shield" class="live-badge live-shield hidden"></span>
        <span id="live-queue" class="live-badge live-queue hidden"></span>
        <span id="live-budget" class="live-badge live-budget"></span>
        <span id="live-weapon" class="live-badge live-weapon hidden"></span>
        <span id="live-paused" class="live-badge live-paused hidden">⏸️ TẠM DỪNG NHẬN NHÂN VẬT</span>
        <span id="live-conn" class="live-badge live-conn hidden"></span>
        <span id="troll-darkness" class="live-badge live-troll hidden"></span>
        <span id="troll-invert" class="live-badge live-troll hidden"></span>
        <span id="troll-freeze" class="live-badge live-troll hidden"></span>
        <span id="troll-slow" class="live-badge live-troll hidden"></span>
        <span id="troll-bighead" class="live-badge live-troll hidden"></span>
        <span id="mod-damage-up" class="live-badge live-buff hidden"></span>
        <span id="mod-speed-up" class="live-badge live-buff hidden"></span>
        <span id="mod-atkspeed-up" class="live-badge live-buff hidden"></span>
        <span id="mod-damage-down" class="live-badge live-troll hidden"></span>
        <span id="mod-speed-down" class="live-badge live-troll hidden"></span>
        <span id="mod-atkspeed-down" class="live-badge live-troll hidden"></span>
      </div>

      <!-- Giữa trên cùng: thanh máu boss (golem / rồng) + tầng / thời gian / số quái đã hạ -->
      <div class="hud-top-center">
        <div id="boss-bar" class="boss-bar hidden">
          <div class="boss-title">
            <span id="boss-name" class="boss-name"></span>
            <span id="boss-owner" class="boss-owner"></span>
          </div>
          <div class="boss-hp-bg"><div id="boss-hp-fill" class="boss-hp-fill"></div></div>
        </div>
        <div id="run-info" class="run-info"></div>
      </div>

      <!-- Nhắc Nộ đầy + thông báo lớn + màn chuyển tầng -->
      <div id="rage-ready" class="rage-ready hidden">🔥 NỘ ĐẦY — BẤM R 🔥</div>
      <div id="hud-big-notice" class="hud-big-notice"></div>
      <div id="floor-overlay" class="floor-overlay"><span id="floor-overlay-text"></span></div>

      <!-- Live feed (dưới khối xu/chìa góc trên phải) -->
      <div id="live-feed" class="live-feed"></div>

      <!-- Bảng xếp hạng nhỏ: Top hỗ trợ / Top troll (góc phải dưới) -->
      <div id="lb-box" class="lb-box hidden">
        <div class="lb-section">
          <div class="lb-title">🛡️ Top hỗ trợ</div>
          <div id="lb-support" class="lb-list"></div>
        </div>
        <div class="lb-section">
          <div class="lb-title">💀 Top troll</div>
          <div id="lb-troll" class="lb-list"></div>
        </div>
      </div>

      <!-- Nút mở trang cài đặt (phím F3) -->
      <button id="btn-settings" class="btn-settings" title="Mở trang cài đặt (phím F3)">⚙️ Cài đặt (F3)</button>

      <!-- Top Right Inventory -->
      <div class="hud-top-right">
        <div class="stat-badge coin-badge">
          <span class="coin-icon">🪙</span>
          <span id="coin-count" class="coin-count">0</span>
        </div>
        <div id="key-badge" class="stat-badge key-badge locked">
          <span class="key-icon">🗝️</span>
          <span id="key-text">Chưa có chìa</span>
        </div>
      </div>

      <!-- Center Lock Notice & Crosshair -->
      <div id="lock-notice" class="lock-notice">
        <span>👆 Nhấp chuột vào màn hình để khóa chuột (Chuột ẩn & tự do xoay 360°)</span>
      </div>
      <div id="crosshair" class="crosshair hidden"></div>

      <!-- Auto Bot Active Floating Banner -->
      <div id="autobot-banner" class="autobot-banner hidden">
        <span class="pulsing-core">🤖</span>
        <span>CHẾ ĐỘ BOT TỰ ĐỘNG ĐANG CHIẾN ĐẤU & MỞ RƯƠNG</span>
      </div>

      <!-- Center Notifications -->
      <div id="hud-message" class="hud-message"></div>

      <!-- Bottom Center Actions: Weapon Bar & Auto Bot -->
      <div class="hud-bottom-actions">
        <!-- Weapon Bar -->
        <div class="weapon-bar">
          <button id="wp-sword" class="weapon-slot active" data-weapon="sword" title="Kiếm Thần Băng Giá (Phím 1)">
            <span class="wp-key">1</span>
            <span class="wp-icon" data-wp-icon="sword">⚔️</span>
            <span class="wp-name">Kiếm Thần</span>
          </button>
          <button id="wp-hammer" class="weapon-slot" data-weapon="hammer" title="Búa Sét Hoàng Kim (Phím 2)">
            <span class="wp-key">2</span>
            <span class="wp-icon" data-wp-icon="hammer">🔨</span>
            <span class="wp-name">Búa Sét</span>
          </button>
          <button id="wp-daggers" class="weapon-slot" data-weapon="daggers" title="Song Đao Hỏa Ngục (Phím 3)">
            <span class="wp-key">3</span>
            <span class="wp-icon" data-wp-icon="daggers">🗡️</span>
            <span class="wp-name">Song Đao</span>
          </button>
          <button id="wp-bow" class="weapon-slot" data-weapon="bow" title="Cung Lục Mộc (Phím 4)">
            <span class="wp-key">4</span>
            <span class="wp-icon" data-wp-icon="bow">🏹</span>
            <span class="wp-name">Cung Tên</span>
          </button>
          <button id="wp-darts" class="weapon-slot" data-weapon="darts" title="Phi Tiêu Ảnh Tím (Phím 5)">
            <span class="wp-key">5</span>
            <span class="wp-icon" data-wp-icon="darts">✴️</span>
            <span class="wp-name">Phi Tiêu</span>
          </button>
        </div>

        <!-- Auto Bot Button -->
        <button id="btn-autobot" class="btn-autobot" title="Bật/Tắt Bot Tự Động (Phím B)">
          <span class="autobot-icon">🤖</span>
          <span id="autobot-text">BOT TỰ ĐỘNG: TẮT</span>
          <span class="autobot-key">[B]</span>
        </button>
      </div>

      <!-- Bottom Controls Guide -->
      <div class="hud-bottom-guide">
        <div class="guide-item"><span class="key-cap">W A S D</span> Di chuyển</div>
        <div class="guide-item"><span class="key-cap">1 2 3 4 5 / Q</span> Đổi Vũ Khí</div>
        <div class="guide-item"><span class="key-cap">B</span> Bot Tự Động</div>
        <div class="guide-item"><span class="key-cap">Chuột</span> Xoay 360° & Vung</div>
        <div class="guide-item"><span class="key-cap">ESC</span> Mở Chuột</div>
        <div class="guide-item"><span class="key-cap">F2</span> Giả lập quà</div>
        <div class="guide-item"><span class="key-cap">P</span> Tạm dừng nhân vật</div>
        <div class="guide-item"><span class="key-cap">R</span> Lốc Kiếm (Nộ đầy)</div>
        <div class="guide-item"><span class="key-cap">F3</span> Cài đặt</div>
      </div>

      <!-- Overlay Màn hình kết thúc (Victory / Game Over) -->
      <div id="game-overlay" class="game-overlay hidden">
        <div class="modal-card">
          <h1 id="overlay-title">KẾT QUẢ</h1>
          <p id="overlay-subtitle">Mô tả kết quả</p>
          <div class="overlay-stats">
            <div>Số vàng thu thập: <span id="final-coins" class="highlight-gold">0</span></div>
          </div>
          <div id="overlay-extra" class="overlay-extra"></div>
          <button id="btn-restart" class="btn-action">CHẠY LẠI NGAY</button>
        </div>
      </div>
    `;

    document.body.appendChild(this.container);

    this.hpFill = document.getElementById('hp-bar-fill');
    this.hpText = document.getElementById('hp-text');
    this.coinText = document.getElementById('coin-count');
    this.keyBadge = document.getElementById('key-badge');
    this.keyText = document.getElementById('key-text');
    this.messageBox = document.getElementById('hud-message');
    this.lockNotice = document.getElementById('lock-notice');
    this.crosshair = document.getElementById('crosshair');
    this.autoBotBanner = document.getElementById('autobot-banner');
    this.btnAutoBot = document.getElementById('btn-autobot');
    this.autoBotText = document.getElementById('autobot-text');
    this.weaponSlots = {
      sword: document.getElementById('wp-sword'),
      hammer: document.getElementById('wp-hammer'),
      daggers: document.getElementById('wp-daggers'),
      bow: document.getElementById('wp-bow'),
      darts: document.getElementById('wp-darts')
    };
    // Thay emoji bằng icon PNG; ảnh lỗi -> giữ lại emoji cũ
    for (const holder of this.container.querySelectorAll('[data-wp-icon]')) {
      const id = holder.getAttribute('data-wp-icon');
      const img = document.createElement('img');
      img.className = 'wp-img';
      img.alt = '';
      img.draggable = false;
      img.addEventListener('load', () => { holder.textContent = ''; holder.appendChild(img); });
      img.addEventListener('error', () => { holder.textContent = WEAPON_EMOJI[id] || ''; });
      img.src = weaponIconUrl(id);
    }
    this.liveFeed = document.getElementById('live-feed');
    this.liveEls = {
      shield: document.getElementById('live-shield'),
      queue: document.getElementById('live-queue'),
      budget: document.getElementById('live-budget'),
      weapon: document.getElementById('live-weapon'),
      paused: document.getElementById('live-paused'),
      conn: document.getElementById('live-conn'),
      trollDarkness: document.getElementById('troll-darkness'),
      trollInvert: document.getElementById('troll-invert'),
      trollFreeze: document.getElementById('troll-freeze'),
      trollSlow: document.getElementById('troll-slow'),
      trollBighead: document.getElementById('troll-bighead')
    };
    for (const st of ['damage', 'speed', 'atkspeed']) {
      for (const dir of ['up', 'down']) this.liveEls[`mod-${st}-${dir}`] = document.getElementById(`mod-${st}-${dir}`);
    }
    this.rageFill = document.getElementById('rage-bar-fill');
    this.rageText = document.getElementById('rage-text');
    this.rageReady = document.getElementById('rage-ready');
    this.bossBar = document.getElementById('boss-bar');
    this.bossName = document.getElementById('boss-name');
    this.bossOwner = document.getElementById('boss-owner');
    this.bossFill = document.getElementById('boss-hp-fill');
    this.runInfo = document.getElementById('run-info');
    this.bigNotice = document.getElementById('hud-big-notice');
    this.floorOverlay = document.getElementById('floor-overlay');
    this.floorOverlayText = document.getElementById('floor-overlay-text');
    this.lbBox = document.getElementById('lb-box');
    this.lbSupport = document.getElementById('lb-support');
    this.lbTroll = document.getElementById('lb-troll');
    this.overlayExtra = document.getElementById('overlay-extra');
    this.btnSettings = document.getElementById('btn-settings');
    this.liveCache = {};
    this.overlay = document.getElementById('game-overlay');
    this.overlayTitle = document.getElementById('overlay-title');
    this.overlaySubtitle = document.getElementById('overlay-subtitle');
    this.finalCoins = document.getElementById('final-coins');

    // Bắt sự kiện click chọn vũ khí trên thanh Weapon Bar
    for (const [key, btn] of Object.entries(this.weaponSlots)) {
      if (btn) {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.onSelectWeapon) this.onSelectWeapon(key);
        });
      }
    }

    // Bắt sự kiện click nút bật/tắt Bot Tự Động
    if (this.btnAutoBot) {
      this.btnAutoBot.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.onToggleAutoBot) this.onToggleAutoBot();
      });
    }

    // Nút Cài đặt: mở trang cài đặt ở tab mới (callback do main.js gắn)
    if (this.btnSettings) {
      this.btnSettings.addEventListener('click', (e) => {
        e.stopPropagation();
        this.btnSettings.blur(); // tránh phím Space (chém) "bấm" lại nút
        if (this.onOpenSettings) this.onOpenSettings();
      });
    }

    document.getElementById('btn-restart').addEventListener('click', () => {
      this.hideOverlay();
      if (this.onRestart) this.onRestart();
    });
  }

  setPointerLocked(locked) {
    if (this.lockNotice) {
      if (locked) {
        this.lockNotice.classList.add('hidden');
        if (this.crosshair) this.crosshair.classList.remove('hidden');
      } else {
        this.lockNotice.classList.remove('hidden');
        if (this.crosshair) this.crosshair.classList.add('hidden');
      }
    }
  }

  // Cập nhật trạng thái hiển thị của thanh vũ khí
  setActiveWeapon(weaponId) {
    for (const [key, el] of Object.entries(this.weaponSlots)) {
      if (el) {
        if (key === weaponId) {
          el.classList.add('active');
        } else {
          el.classList.remove('active');
        }
      }
    }
  }

  // Cập nhật trạng thái hiển thị của Bot Tự Động
  setAutoBotActive(isActive) {
    if (this.btnAutoBot) {
      if (isActive) {
        this.btnAutoBot.classList.add('active');
        this.autoBotText.textContent = 'BOT TỰ ĐỘNG: BẬT';
        if (this.autoBotBanner) this.autoBotBanner.classList.remove('hidden');
      } else {
        this.btnAutoBot.classList.remove('active');
        this.autoBotText.textContent = 'BOT TỰ ĐỘNG: TẮT';
        if (this.autoBotBanner) this.autoBotBanner.classList.add('hidden');
      }
    }
  }

  update(player) {
    if (!player) return;

    // Cập nhật vũ khí active trên HUD
    if (player.currentWeapon) {
      this.setActiveWeapon(player.currentWeapon);
    }

    // Cập nhật trạng thái Auto Bot
    this.setAutoBotActive(player.isAutoBot);

    // Cập nhật thanh máu
    const hpPercent = Math.max(0, (player.hp / player.maxHp) * 100);
    this.hpFill.style.width = `${hpPercent}%`;
    this.hpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;

    if (hpPercent < 30) {
      this.hpFill.style.background = 'linear-gradient(90deg, #ff1111, #ff5555)';
    } else {
      this.hpFill.style.background = 'linear-gradient(90deg, #e52d27, #b31217)';
    }

    // Cập nhật tiền vàng
    this.coinText.textContent = player.coins;

    // Cập nhật chìa khóa
    if (player.hasKey) {
      this.keyBadge.classList.remove('locked');
      this.keyBadge.classList.add('unlocked');
      this.keyText.textContent = 'Đã có chìa khóa';
    } else {
      this.keyBadge.classList.add('locked');
      this.keyBadge.classList.remove('unlocked');
      this.keyText.textContent = 'Chưa có chìa';
    }
  }

  // Bảng tin live: tối đa 6 dòng, mới nhất trên cùng, tự xoá sau 8s (textContent, không innerHTML)
  pushFeed(text) {
    if (!this.liveFeed) return;
    const line = document.createElement('div');
    line.className = 'live-feed-line';
    line.textContent = String(text);
    this.liveFeed.insertBefore(line, this.liveFeed.firstChild);
    while (this.liveFeed.children.length > 6) {
      this.liveFeed.removeChild(this.liveFeed.lastChild);
    }
    setTimeout(() => line.classList.add('fade'), 7000);
    setTimeout(() => {
      if (line.parentNode) line.parentNode.removeChild(line);
    }, 8000);
  }

  setLivePaused(paused) {
    this.setLiveBadge('paused', !!paused, null);
  }

  // Ghi DOM chỉ khi giá trị đổi
  setLiveBadge(key, visible, text) {
    const el = this.liveEls && this.liveEls[key];
    if (!el) return;
    const cache = this.liveCache;
    const vKey = key + ':v';
    const tKey = key + ':t';
    if (cache[vKey] !== visible) {
      cache[vKey] = visible;
      el.classList.toggle('hidden', !visible);
    }
    if (visible && text !== null && cache[tKey] !== text) {
      cache[tKey] = text;
      el.textContent = text;
    }
  }

  // Badge vũ khí tạm: icon nhỏ 18px + số giây (ảnh lỗi -> emoji); chỉ ghi DOM khi giá trị đổi
  setWeaponBadge(type, secs) {
    const el = this.liveEls && this.liveEls.weapon;
    if (!el) return;
    if (!this.weaponBadge) {
      const img = document.createElement('img');
      img.className = 'live-weapon-img';
      img.alt = '';
      img.draggable = false;
      const txt = document.createElement('span');
      img.addEventListener('error', () => { img.style.display = 'none'; this.weaponBadge.emoji = true; this.weaponBadge.secs = null; });
      el.textContent = '';
      el.appendChild(img);
      el.appendChild(txt);
      this.weaponBadge = { img, txt, type: null, secs: null, emoji: false };
    }
    const wb = this.weaponBadge;
    if (wb.type !== type) {
      wb.type = type;
      wb.emoji = false;
      wb.img.style.display = '';
      wb.img.src = weaponIconUrl(type);
      wb.secs = null;
    }
    const label = `${wb.emoji ? (WEAPON_EMOJI[type] || '⚔️') + ' ' : ''}${secs}s`;
    if (wb.secs !== label) {
      wb.secs = label;
      wb.txt.textContent = label;
    }
  }

  // info: { queue, activeCost, budget, shield, tempWeapon, paused }
  updateLive(info) {
    if (!info) return;
    this.setLiveBadge('shield', info.shield > 0, `🛡️ ×${info.shield}`);
    this.setLiveBadge('queue', info.queue > 0, `⏳ ${info.queue} nhân vật đang chờ`);
    this.setLiveBadge('budget', true, `👾 ${info.activeCost}/${info.budget}`);
    if (info.tempWeapon) {
      const secs = Math.ceil(info.tempWeapon.remaining);
      this.setWeaponBadge(info.tempWeapon.type, secs);
      this.setLiveBadge('weapon', true, null);
    } else {
      this.setLiveBadge('weapon', false, null);
    }
    this.setLiveBadge('paused', !!info.paused, null);
  }

  // Badge troll đang hiệu lực: t = { darkness, invert, freeze, slow, bighead } (giây còn lại)
  updateTrolls(t) {
    if (!t) return;
    const f = (key, icon, sec) => this.setLiveBadge(key, sec > 0, `${icon} ${Math.ceil(sec)}s`);
    f('trollDarkness', '🌑', t.darkness || 0);
    f('trollInvert', '🔄', t.invert || 0);
    f('trollFreeze', '🧊', t.freeze || 0);
    f('trollSlow', '🐌', t.slow || 0);
    f('trollBighead', '🎈', t.bighead || 0);
  }

  // Badge tăng / giảm chỉ số: mods = player.statMods { damage|speed|atkspeed: { up|down: { pct, t } } }
  updateStatMods(mods) {
    if (!mods) return;
    const ICON = {
      damage: ['💪', '🥀'], speed: ['💨', '🦥'], atkspeed: ['⚡', '🪫']
    };
    for (const st in ICON) {
      const m = mods[st];
      if (!m) continue;
      for (const [i, dir] of [[0, 'up'], [1, 'down']]) {
        const v = m[dir];
        const sign = dir === 'up' ? '+' : '-';
        this.setLiveBadge(`mod-${st}-${dir}`, v.t > 0, `${ICON[st][i]} ${sign}${v.pct}% ${Math.ceil(v.t)}s`);
      }
    }
  }

  // Thanh Nộ: cam -> đỏ khi đầy, nhấp nháy nhắc bấm R
  updateRage(rage, rageMax, spinning) {
    if (!this.rageFill) return;
    const max = rageMax > 0 ? rageMax : 1;
    const ratio = Math.max(0, Math.min(1, rage / max));
    const full = ratio >= 1;
    const pct = `${(ratio * 100).toFixed(1)}%`;
    const label = spinning ? '🌀 LỐC KIẾM!' : (full ? 'NỘ ĐẦY' : `NỘ ${Math.floor(rage)} / ${max}`);
    const c = this.liveCache;
    if (c.ragePct !== pct) {
      c.ragePct = pct;
      this.rageFill.style.width = pct;
    }
    if (c.rageFull !== full) {
      c.rageFull = full;
      this.rageFill.classList.toggle('full', full);
    }
    if (c.rageText !== label) {
      c.rageText = label;
      this.rageText.textContent = label;
    }
    const showReady = full && !spinning;
    if (c.rageReady !== showReady) {
      c.rageReady = showReady;
      this.rageReady.classList.toggle('hidden', !showReady);
    }
  }

  // Thanh máu boss ở giữa trên cùng. info = null để ẩn; { name, owner, ratio }
  setBossBar(info) {
    if (!this.bossBar) return;
    const c = this.liveCache;
    const visible = !!info;
    if (c.bossVisible !== visible) {
      c.bossVisible = visible;
      this.bossBar.classList.toggle('hidden', !visible);
    }
    if (!info) return;
    if (c.bossName !== info.name) {
      c.bossName = info.name;
      this.bossName.textContent = info.name;
    }
    if (c.bossOwner !== info.owner) {
      c.bossOwner = info.owner;
      this.bossOwner.textContent = info.owner;
    }
    const pct = `${(Math.max(0, Math.min(1, info.ratio)) * 100).toFixed(1)}%`;
    if (c.bossPct !== pct) {
      c.bossPct = pct;
      this.bossFill.style.width = pct;
    }
  }

  // "Tầng N · mm:ss · X quái đã hạ"
  setRunInfo(floor, seconds, kills) {
    if (!this.runInfo) return;
    const total = Math.floor(seconds);
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    const text = `🏰 Tầng ${floor}  ·  ⏱ ${mm}:${ss}  ·  💀 ${kills}`;
    if (this.liveCache.runInfo !== text) {
      this.liveCache.runInfo = text;
      this.runInfo.textContent = text;
    }
  }

  // Thông báo lớn giữa màn hình (rồng thức tỉnh, trùm tầng...). text có thể chứa tên khán giả -> textContent
  showBigNotice(text, durationMs = 3000) {
    if (!this.bigNotice) return;
    this.bigNotice.textContent = String(text);
    this.bigNotice.classList.add('show');
    clearTimeout(this.bigNoticeTimeout);
    this.bigNoticeTimeout = setTimeout(() => {
      this.bigNotice.classList.remove('show');
    }, durationMs);
  }

  // Màn đen mờ dần "TẦNG N" khi chuyển tầng (text = null để mờ đi)
  setFloorOverlay(text) {
    if (!this.floorOverlay) return;
    if (text) this.floorOverlayText.textContent = text;
    this.floorOverlay.classList.toggle('show', !!text);
  }

  // Badge kết nối TikTok từ cầu nối. status: connected | connecting | offline | error | ws-closed | ws-open | idle | null (ẩn)
  setConnStatus(status, message) {
    const el = this.liveEls && this.liveEls.conn;
    if (!el) return;
    const map = {
      connected: ['🟢 TikTok: đã kết nối', 'ok'],
      idle: ['⚪ TikTok: chưa nhập ID (F3)', 'wait'],
      connecting: ['🟡 TikTok: đang kết nối', 'wait'],
      'ws-open': ['🟡 TikTok: chờ cầu nối', 'wait'],
      offline: ['🔴 TikTok: mất kết nối', 'bad'],
      error: ['🔴 TikTok: mất kết nối', 'bad'],
      'ws-closed': ['🔴 TikTok: mất kết nối', 'bad']
    };
    const info = status ? map[status] : null;
    const key = info ? info[0] + '|' + (message || '') : '';
    if (this.liveCache.conn === key) return;
    this.liveCache.conn = key;
    if (!info) {
      el.classList.add('hidden');
      return;
    }
    el.className = `live-badge live-conn ${info[1]}`;
    el.textContent = info[0];
    el.title = message ? String(message) : '';
  }

  // Bảng xếp hạng nhỏ: support / troll = [{ user, score }] (tên khán giả -> textContent)
  updateLeaderboard(support, troll) {
    if (!this.lbBox) return;
    const key = JSON.stringify([support, troll]);
    if (this.liveCache.lb === key) return;
    this.liveCache.lb = key;
    const fill = (box, list) => {
      box.textContent = '';
      for (const row of list) {
        const line = document.createElement('div');
        line.className = 'lb-row';
        const name = document.createElement('span');
        name.className = 'lb-name';
        name.textContent = '@' + row.user;
        const score = document.createElement('span');
        score.className = 'lb-score';
        score.textContent = String(row.score);
        line.appendChild(name);
        line.appendChild(score);
        box.appendChild(line);
      }
    };
    fill(this.lbSupport, support || []);
    fill(this.lbTroll, troll || []);
    this.lbBox.classList.toggle('hidden', (!support || !support.length) && (!troll || !troll.length));
  }

  // Chế độ OBS: portrait = khung 9:16 (frame {left, width, height} px), hideGuide, bigHud
  applyObs(opts) {
    const o = opts || {};
    const c = this.container;
    c.classList.toggle('obs-portrait', !!o.portrait);
    c.classList.toggle('hide-guide', !!o.hideGuide);
    c.classList.toggle('big-hud', !!o.bigHud);
    if (o.portrait && o.frame) {
      c.style.setProperty('--frame-left', `${o.frame.left}px`);
      c.style.setProperty('--frame-width', `${o.frame.width}px`);
      c.style.setProperty('--frame-height', `${o.frame.height}px`);
    } else {
      c.style.removeProperty('--frame-left');
      c.style.removeProperty('--frame-width');
      c.style.removeProperty('--frame-height');
    }
  }

  showMessage(text, durationMs = 2500) {
    this.messageBox.textContent = text;
    this.messageBox.classList.add('show');
    clearTimeout(this.msgTimeout);
    this.msgTimeout = setTimeout(() => {
      this.messageBox.classList.remove('show');
    }, durationMs);
  }

  // info: số xu (cũ) hoặc { coins, killer, floor, seconds, kills, bestFloor, isRecord, topSupport, topTroll }
  showGameOver(info) {
    const d = typeof info === 'object' && info !== null ? info : { coins: info };
    this.overlay.className = 'game-overlay game-over show';
    this.overlayTitle.textContent = '💀 BẠN ĐÃ HY SINH!';
    this.overlaySubtitle.textContent = d.killer
      ? `Người tác động cuối: ${d.killer}`
      : 'Hầm ngục tăm tối đã nuốt chửng dũng khí của bạn... Hãy thử lại!';
    this.finalCoins.textContent = `${d.coins || 0} Xu Vàng`;
    this.buildSummary(d);
  }

  // Khối tổng kết dưới tiêu đề: tầng, thời gian, số quái, kỷ lục, Top 5 hỗ trợ / troll (textContent)
  buildSummary(d) {
    const box = this.overlayExtra;
    if (!box) return;
    box.textContent = '';
    if (!d || d.floor === undefined) return;
    const addLine = (parent, label, value, cls) => {
      const row = document.createElement('div');
      row.className = 'sum-row';
      const a = document.createElement('span');
      a.textContent = label;
      const b = document.createElement('span');
      b.className = cls || 'sum-val';
      b.textContent = value;
      row.appendChild(a);
      row.appendChild(b);
      parent.appendChild(row);
    };
    const total = Math.floor(d.seconds || 0);
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    addLine(box, '🏰 Tầng đạt được', String(d.floor));
    addLine(box, '⏱ Thời gian sống', `${mm}:${ss}`);
    addLine(box, '💀 Nhân vật đã đẩy ra', String(d.kills || 0));
    addLine(box, '🏆 Mốc tầng cao nhất', d.isRecord ? `${d.bestFloor} — MỐC MỚI!` : String(d.bestFloor || d.floor), d.isRecord ? 'sum-val record' : 'sum-val');

    const cols = document.createElement('div');
    cols.className = 'sum-cols';
    const col = (title, list) => {
      const c = document.createElement('div');
      c.className = 'sum-col';
      const h = document.createElement('div');
      h.className = 'sum-col-title';
      h.textContent = title;
      c.appendChild(h);
      if (!list || !list.length) {
        const e = document.createElement('div');
        e.className = 'sum-empty';
        e.textContent = '—';
        c.appendChild(e);
      }
      (list || []).forEach((r, idx) => {
        const row = document.createElement('div');
        row.className = 'sum-row';
        const a = document.createElement('span');
        a.textContent = `${idx + 1}. @${r.user}`;
        const b = document.createElement('span');
        b.className = 'sum-val';
        b.textContent = String(r.score);
        row.appendChild(a);
        row.appendChild(b);
        c.appendChild(row);
      });
      return c;
    };
    cols.appendChild(col('🛡️ Top 5 hỗ trợ', d.topSupport));
    cols.appendChild(col('💀 Top 5 troll', d.topTroll));
    box.appendChild(cols);
  }

  showVictory(coins) {
    this.overlay.className = 'game-overlay victory show';
    this.overlayTitle.textContent = '🏆 ĐƯỢC VINH DANH!';
    this.overlaySubtitle.textContent = 'Bạn đã tìm được chìa khóa và thoát khỏi hầm ngục an toàn!';
    this.finalCoins.textContent = `${coins} Xu Vàng`;
    this.buildSummary(null);
  }

  hideOverlay() {
    this.overlay.className = 'game-overlay hidden';
  }
}
