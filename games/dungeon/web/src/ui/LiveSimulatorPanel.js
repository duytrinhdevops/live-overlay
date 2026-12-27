/**
 * LiveSimulatorPanel - Bảng giả lập quà TikTok (F2 hoặc phím ` để bật/tắt).
 * Chỉ dùng createElement/textContent, không innerHTML.
 */
const DROP_BUTTONS = [
  { label: 'Rose · 1 xu', gift: 'Rose', coins: 1 },
  { label: 'Ice Cream · 10 xu', gift: 'Ice Cream', coins: 10 },
  { label: 'Cung thủ · 50 xu', gift: 'Gift 50', coins: 50 },
  { label: 'Ring (Bóng Đen) · 100 xu', gift: 'Ring', coins: 100 },
  { label: 'Pháp sư · 300 xu', gift: 'Gift 300', coins: 300 },
  { label: 'Lion (Golem) · 1000 xu', gift: 'Lion', coins: 1000 },
  { label: 'Rồng · 5000 xu', gift: 'Universe', coins: 5000 }
];

const TROLL_BUTTONS = [
  { label: '🌑 Perfume (Bóng tối)', gift: 'Perfume', coins: 20 },
  { label: '🔄 Sunglasses (Đảo phím)', gift: 'Sunglasses', coins: 20 },
  { label: '🧊 Mishka Bear (Đóng băng)', gift: 'Mishka Bear', coins: 100 },
  { label: '🐌 Confetti (Chậm)', gift: 'Confetti', coins: 100 },
  { label: '☄️ Swan (Thiên thạch)', gift: 'Swan', coins: 1000 },
  { label: '🎈 Hat & Mustache (Đầu to)', gift: 'Hat and Mustache', coins: 100 }
];

const SUPPORT_BUTTONS = [
  { label: 'Heart Me (+15)', gift: 'Heart Me', coins: 10 },
  { label: 'Doughnut (+50)', gift: 'Doughnut', coins: 30 },
  { label: 'Hand Heart (Khiên)', gift: 'Hand Heart', coins: 100 },
  { label: 'Corgi (Búa)', gift: 'Corgi', coins: 299 },
  { label: 'Money Gun (Song Đao)', gift: 'Money Gun', coins: 500 },
  { label: 'Paper Crane (Cung)', gift: 'Paper Crane', coins: 99 },
  { label: 'Shooting Stars (Phi tiêu)', gift: 'Shooting Stars', coins: 299 }
];

export class LiveSimulatorPanel {
  constructor(bus) {
    this.bus = bus;
    this.visible = false;
    this.lastClick = new WeakMap();
    this.build();
    this.bindKeys();
  }

  randomName() {
    return 'viewer' + Math.floor(100 + Math.random() * 900);
  }

  getName() {
    const v = this.nameInput.value.trim();
    return v || this.randomName();
  }

  getCount() {
    const n = Math.floor(Number(this.countInput.value));
    if (!Number.isFinite(n)) return 1;
    return Math.min(99, Math.max(1, n));
  }

  makeButton(label, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sim-btn';
    btn.textContent = label;
    btn.addEventListener('click', () => {
      // Bỏ focus để phím Space (chém kiếm) không "bấm" lại nút này
      btn.blur();
      const now = performance.now();
      const last = this.lastClick.get(btn) || 0;
      if (now - last < 150) return;
      this.lastClick.set(btn, now);
      onClick();
    });
    return btn;
  }

  addGroup(title, buttons) {
    const h = document.createElement('div');
    h.className = 'sim-group-title';
    h.textContent = title;
    this.panel.appendChild(h);
    const row = document.createElement('div');
    row.className = 'sim-row';
    for (const b of buttons) row.appendChild(b);
    this.panel.appendChild(row);
  }

  build() {
    const panel = document.createElement('div');
    panel.id = 'sim-panel';
    panel.className = 'sim-panel hidden';
    this.panel = panel;

    const title = document.createElement('div');
    title.className = 'sim-title';
    title.textContent = '🎁 Giả lập quà TikTok (F2)';
    panel.appendChild(title);

    const note = document.createElement('div');
    note.className = 'sim-note';
    note.textContent = 'Bấm ESC để nhả chuột rồi mới bấm nút';
    panel.appendChild(note);

    const fields = document.createElement('div');
    fields.className = 'sim-fields';
    this.nameInput = document.createElement('input');
    this.nameInput.type = 'text';
    this.nameInput.id = 'sim-name';
    this.nameInput.maxLength = 24;
    this.nameInput.placeholder = 'Tên người tặng (trống = ngẫu nhiên)';
    this.countInput = document.createElement('input');
    this.countInput.type = 'number';
    this.countInput.id = 'sim-count';
    this.countInput.min = '1';
    this.countInput.max = '99';
    this.countInput.value = '1';
    this.countInput.title = 'Số lượng combo (1-99)';
    fields.appendChild(this.nameInput);
    fields.appendChild(this.countInput);
    panel.appendChild(fields);

    const gift = (g) => this.makeButton(g.label, () => {
      this.bus.emit({ type: 'gift', user: this.getName(), giftName: g.gift, coins: g.coins, count: this.getCount() });
    });
    this.addGroup('Thả nhân vật', DROP_BUTTONS.map(gift));
    this.addGroup('Hỗ trợ', SUPPORT_BUTTONS.map(gift));
    this.addGroup('Troll', TROLL_BUTTONS.map(gift));

    const others = [
      this.makeButton('Follow', () => this.bus.emit({ type: 'follow', user: this.getName() })),
      this.makeButton('Share', () => this.bus.emit({ type: 'share', user: this.getName() })),
      this.makeButton('Like ×10', () => this.bus.emit({ type: 'like', user: this.getName(), count: 10 })),
      this.makeButton('Like ×100 (Nộ)', () => {
        for (let i = 0; i < 10; i++) this.bus.emit({ type: 'like', user: this.randomName(), count: 10 });
      }),
      this.makeButton('Bão quà ×50', () => this.storm())
    ];
    this.addGroup('Khác', others);

    // Chặn sự kiện chuột lan ra window (khoá chuột / chém kiếm)
    for (const ev of ['mousedown', 'click', 'wheel']) {
      panel.addEventListener(ev, (e) => e.stopPropagation());
    }

    document.body.appendChild(panel);
  }

  storm() {
    for (let i = 0; i < 50; i++) {
      setTimeout(() => {
        this.bus.emit({ type: 'gift', user: this.randomName(), giftName: 'Rose', coins: 1, count: 1 });
      }, Math.random() * 2000);
    }
  }

  toggle() {
    this.visible = !this.visible;
    this.panel.classList.toggle('hidden', !this.visible);
  }

  bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'F2' || e.code === 'Backquote') {
        const t = e.target;
        // Gõ ký tự ` trong ô nhập thì không bật/tắt
        if (e.code === 'Backquote' && t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
        e.preventDefault();
        if (e.repeat) return;
        this.toggle();
      }
    });
  }
}
