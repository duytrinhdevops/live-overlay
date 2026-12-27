import { COLORS, ITEM_COLORS, LIMITS, SHOCKWAVE_RADIUS } from '../core/config.js';

// Chặn dt để một khung hình bị đứng không làm hạt nhảy cóc.
const MAX_DT = 0.1;
const TAU = Math.PI * 2;

// Loại hình dạng hạt; dùng số để tránh so sánh chuỗi mỗi khung hình.
const KIND_DOT = 0;
const KIND_RECT = 1;
const KIND_RING = 2;
const KIND_STREAK = 3;
const KIND_FLASH = 4;
const KIND_CROSS = 5;

const HIT_MIN_COUNT = 4;
const HIT_MAX_COUNT = 10;
const HIT_LIFE_MIN = 0.25;
const HIT_LIFE_MAX = 0.45;
const HIT_SPEED_MIN = 60;
const HIT_SPEED_BASE = 110;
const HIT_SPEED_BONUS = 170;

const OUT_BURST_COUNT = 24;
const OUT_DEBRIS_COUNT = 14;
const OUT_RING_RADIUS = 96;
const OUT_INNER_RADIUS = 70;
const SHOCK_SPARK_COUNT = 16;
const DASH_DOT_COUNT = 8;
const DASH_DOT_SPACING = 16;
const DASH_TAIL_COUNT = 6;
const DASH_TAIL_SPACING = 20;
const BOOST_COUNT = 6;
const REVIVE_COUNT = 16;
const WIN_BURST_SPARKS = 16;
const WIN_CONFETTI_COUNT = 32;
const HIT_HARD_SPARK_COUNT = 16;
const PICKUP_RING_RADIUS = 72;
const PICKUP_SPARK_COUNT = 12;
const HEAL_CROSS_COUNT = 12;
const GIANT_RING_RADIUS = 120;
const GIANT_SPARK_COUNT = 16;
const MAGNET_RING_RADIUS = 110;

const COLOR_HIT_BRIGHT = '#fffde7';
const COLOR_HIT_WARM = '#ffe066';
const COLOR_BOOST = '#ffa53a';
const COLOR_REVIVE_GREEN = '#5dffb0';
const COLOR_REVIVE_CYAN = '#25f4ee';
const COLOR_GIANT_GOLD = '#ffd84d';
const CONFETTI_COLORS = [COLORS.primary, COLORS.secondary, '#ffd84d', COLORS.text];

// Mọi hạt dùng chung một khuôn field để không phải cấp phát thêm khi tái sử dụng.
function createSlot() {
  return {
    active: false, kind: KIND_DOT, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1,
    size: 1, hue: 0, color: '', gravity: 0, radius: 0, maxRadius: 0,
    lineWidth: 1, alpha: 1, angle: 0, glow: false, contracting: false,
  };
}

function readCoord(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

// Thiếu power thì dùng mức vừa phải để sự kiện lỗi vẫn có hiệu ứng.
function readPower(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return 0.5;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function readHue(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return ((value % 360) + 360) % 360;
}

function readRadius(value, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return fallback;
  return value;
}

// Màu vật phẩm lạ quay về cyan để sự kiện lỗi vẫn có hiệu ứng.
function readItemColor(item) {
  if (typeof item === 'string' && Object.prototype.hasOwnProperty.call(ITEM_COLORS, item)) return ITEM_COLORS[item];
  return COLORS.primary;
}
// Vẽ một hạt theo loại; thuộc tính composite do draw() quản lý để tránh rò trạng thái.
function drawSlot(ctx, slot, alpha) {
  ctx.globalAlpha = alpha;
  if (slot.kind === KIND_RING) {
    ctx.strokeStyle = slot.color; ctx.lineWidth = slot.lineWidth;
    ctx.beginPath(); ctx.arc(slot.x, slot.y, slot.radius, 0, TAU); ctx.stroke();
  } else if (slot.kind === KIND_RECT) {
    ctx.fillStyle = slot.color;
    ctx.fillRect(slot.x - slot.size * 0.5, slot.y - slot.size * 0.3, slot.size, slot.size * 0.6);
  } else if (slot.kind === KIND_STREAK) {
    const ux = Math.cos(slot.angle); const uy = Math.sin(slot.angle);
    ctx.strokeStyle = slot.color; ctx.lineWidth = slot.lineWidth;
    ctx.beginPath();
    ctx.moveTo(slot.x - ux * slot.size, slot.y - uy * slot.size);
    ctx.lineTo(slot.x, slot.y);
    ctx.stroke();
  } else if (slot.kind === KIND_CROSS) {
    ctx.strokeStyle = slot.color; ctx.lineWidth = slot.lineWidth;
    ctx.beginPath();
    ctx.moveTo(slot.x - slot.size, slot.y); ctx.lineTo(slot.x + slot.size, slot.y);
    ctx.moveTo(slot.x, slot.y - slot.size); ctx.lineTo(slot.x, slot.y + slot.size);
    ctx.stroke();
  } else if (slot.kind === KIND_FLASH) {
    ctx.fillStyle = slot.color;
    ctx.beginPath(); ctx.arc(slot.x, slot.y, slot.radius, 0, TAU); ctx.fill();
  } else {
    ctx.fillStyle = slot.color;
    ctx.beginPath(); ctx.arc(slot.x, slot.y, slot.size, 0, TAU); ctx.fill();
  }
}

export function createFx({ max = LIMITS.maxParticles, rng = Math.random } = {}) {
  const capacity = typeof max === 'number' && Number.isFinite(max) && max > 0 ? Math.floor(max) : 0;
  const random = typeof rng === 'function' ? rng : () => 0.5;
  // Pool cố định: emit mượn slot trống, update trả slot chết về danh sách rỗng.
  const pool = new Array(capacity);
  const freeSlots = new Int32Array(capacity);
  for (let i = 0; i < capacity; i += 1) {
    pool[i] = createSlot();
    freeSlots[i] = capacity - 1 - i;
  }
  let freeCount = capacity;
  let activeCount = 0;
  function range(lo, hi) {
    return lo + (hi - lo) * random();
  }
  function borrowSlot() {
    if (freeCount === 0) return null;
    freeCount -= 1;
    const slot = pool[freeSlots[freeCount]];
    slot.active = true; slot.kind = KIND_DOT;
    slot.x = 0; slot.y = 0; slot.vx = 0; slot.vy = 0;
    slot.life = 0; slot.maxLife = 1; slot.size = 1; slot.hue = 0;
    slot.color = ''; slot.gravity = 0; slot.radius = 0; slot.maxRadius = 0;
    slot.lineWidth = 1; slot.alpha = 1; slot.angle = 0; slot.glow = false;
    slot.contracting = false;
    activeCount += 1;
    return slot;
  }
  function emitHitHard(x, y, power) {
    // Cú đánh mạnh thêm vòng xung kích trắng và chùm tia lửa dày hơn.
    const ring = borrowSlot();
    if (ring !== null) {
      ring.kind = KIND_RING; ring.x = x; ring.y = y;
      ring.maxLife = 0.35; ring.life = ring.maxLife; ring.maxRadius = 64;
      ring.lineWidth = 5; ring.color = COLORS.text; ring.glow = true;
    }
    const speedMax = HIT_SPEED_BASE + HIT_SPEED_BONUS * power + 180;
    for (let i = 0; i < HIT_HARD_SPARK_COUNT; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      const angle = random() * TAU;
      const speed = range(HIT_SPEED_MIN, speedMax);
      slot.x = x; slot.y = y;
      slot.vx = Math.cos(angle) * speed; slot.vy = Math.sin(angle) * speed;
      if (i % 2 === 0) {
        slot.kind = KIND_STREAK; slot.angle = angle;
        slot.size = range(14, 26); slot.lineWidth = range(1.6, 2.8);
      } else {
        slot.size = range(2.2, 4.2);
      }
      slot.maxLife = range(0.3, 0.55); slot.life = slot.maxLife;
      slot.color = i % 2 === 0 ? COLOR_HIT_BRIGHT : COLOR_HIT_WARM;
      slot.glow = true;
    }
  }
  function emitHit(event) {
    const x = readCoord(event.x);
    const y = readCoord(event.y);
    if (x === null || y === null || freeCount === 0) return;
    const power = readPower(event.power);
    const count = Math.min(
      HIT_MAX_COUNT,
      Math.max(HIT_MIN_COUNT, Math.round(HIT_MIN_COUNT + (HIT_MAX_COUNT - HIT_MIN_COUNT) * power)),
    );
    const speedMax = HIT_SPEED_BASE + HIT_SPEED_BONUS * power;
    for (let i = 0; i < count; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      const angle = random() * TAU; const speed = range(HIT_SPEED_MIN, speedMax);
      slot.x = x; slot.y = y;
      slot.vx = Math.cos(angle) * speed; slot.vy = Math.sin(angle) * speed;
      slot.maxLife = range(HIT_LIFE_MIN, HIT_LIFE_MAX); slot.life = slot.maxLife;
      slot.size = range(1.8, 3.4);
      slot.color = i % 2 === 0 ? COLOR_HIT_BRIGHT : COLOR_HIT_WARM;
      slot.glow = true;
    }
    // Tia lửa dạng vạch ngắn theo hướng bay, vẽ bằng moveTo/lineTo.
    for (let i = 0; i < count; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      const angle = random() * TAU; const speed = range(HIT_SPEED_MIN, speedMax);
      slot.kind = KIND_STREAK;
      slot.x = x; slot.y = y;
      slot.vx = Math.cos(angle) * speed; slot.vy = Math.sin(angle) * speed;
      slot.angle = angle;
      slot.maxLife = range(HIT_LIFE_MIN, HIT_LIFE_MAX); slot.life = slot.maxLife;
      slot.size = range(12, 24); slot.lineWidth = range(1.4, 2.6);
      slot.color = i % 2 === 0 ? COLOR_HIT_WARM : COLOR_HIT_BRIGHT;
      slot.glow = true;
    }
    if (event.hard === true) emitHitHard(x, y, power);
  }

  function emitOut(event) {
    const x = readCoord(event.x);
    const y = readCoord(event.y);
    if (x === null || y === null || freeCount === 0) return;
    const hue = readHue(event.hue);
    // Cả vụ nổ dùng chung một chuỗi màu để không tạo màu mỗi hạt mỗi khung hình.
    const color = 'hsl(' + hue + ',90%,60%)';
    const ring = borrowSlot();
    ring.kind = KIND_RING; ring.x = x; ring.y = y;
    ring.maxLife = 0.55; ring.life = ring.maxLife; ring.maxRadius = OUT_RING_RADIUS;
    ring.lineWidth = 5; ring.color = color; ring.glow = true;
    const inner = borrowSlot();
    if (inner !== null) {
      inner.kind = KIND_RING; inner.x = x; inner.y = y;
      inner.maxLife = 0.4; inner.life = inner.maxLife; inner.maxRadius = OUT_INNER_RADIUS;
      inner.lineWidth = 3; inner.color = color; inner.glow = true;
    }
    for (let i = 0; i < OUT_BURST_COUNT; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      const angle = random() * TAU; const speed = range(90, 310);
      slot.x = x; slot.y = y;
      slot.vx = Math.cos(angle) * speed; slot.vy = Math.sin(angle) * speed;
      slot.maxLife = range(0.45, 0.9); slot.life = slot.maxLife;
      slot.size = range(3, 6.5); slot.hue = hue; slot.color = color; slot.glow = true;
    }
    // Mảnh vụn hình chữ nhật bay toả ra kèm trọng lực nhẹ.
    for (let i = 0; i < OUT_DEBRIS_COUNT; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      const angle = random() * TAU; const speed = range(130, 340);
      slot.kind = KIND_RECT; slot.x = x + range(-6, 6); slot.y = y + range(-6, 6);
      slot.vx = Math.cos(angle) * speed; slot.vy = Math.sin(angle) * speed;
      slot.gravity = 260; slot.maxLife = range(0.65, 1.05); slot.life = slot.maxLife;
      slot.size = range(5, 10); slot.color = color;
    }
  }
  function emitDash(event) {
    const x = readCoord(event.x);
    const y = readCoord(event.y);
    if (x === null || y === null || freeCount === 0) return;
    // Sự kiện dash chỉ có x,y nên dùng hướng cố định, không gọi rng.
    const dir = -Math.PI / 4;
    const dx = Math.cos(dir);
    const dy = Math.sin(dir);
    for (let i = 0; i < DASH_DOT_COUNT; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      const offset = (i - (DASH_DOT_COUNT - 1) / 2) * DASH_DOT_SPACING;
      slot.x = x + dx * offset; slot.y = y + dy * offset;
      slot.maxLife = 0.2 + i * 0.035; slot.life = slot.maxLife;
      slot.size = 2.6 + i * 0.26; slot.color = COLORS.primary;
      slot.alpha = 0.95; slot.glow = true;
    }
    // Đuôi sáng kéo dài phía sau vệt chấm, không dùng rng.
    for (let i = 0; i < DASH_TAIL_COUNT; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      const offset = -((DASH_DOT_COUNT - 1) / 2) * DASH_DOT_SPACING - 5 - DASH_TAIL_SPACING * i;
      slot.kind = KIND_STREAK;
      slot.x = x + dx * offset; slot.y = y + dy * offset;
      slot.angle = dir; slot.size = DASH_TAIL_SPACING;
      slot.lineWidth = 2.6 - i * 0.22;
      slot.maxLife = 0.18 + i * 0.025; slot.life = slot.maxLife;
      slot.color = i % 2 === 0 ? COLOR_HIT_BRIGHT : COLORS.primary;
      slot.glow = true;
    }
  }

  function emitShockwave(event) {
    const x = readCoord(event.x);
    const y = readCoord(event.y);
    if (x === null || y === null || freeCount === 0) return;
    const radius = readRadius(event.radius, SHOCKWAVE_RADIUS);
    const ring = borrowSlot();
    ring.kind = KIND_RING; ring.x = x; ring.y = y;
    ring.maxLife = 0.42; ring.life = ring.maxLife; ring.maxRadius = radius;
    ring.lineWidth = 7; ring.color = COLORS.primary; ring.glow = true;
    // Vòng ngoài sống lâu hơn nên nở chậm hơn vòng trong.
    const outer = borrowSlot();
    if (outer !== null) {
      outer.kind = KIND_RING; outer.x = x; outer.y = y;
      outer.maxLife = 0.64; outer.life = outer.maxLife; outer.maxRadius = radius;
      outer.lineWidth = 3; outer.color = COLORS.primary; outer.alpha = 0.65; outer.glow = true;
    }
    // Chớp sáng ở tâm lóe nhanh rồi tắt.
    const flash = borrowSlot();
    if (flash !== null) {
      flash.kind = KIND_FLASH; flash.x = x; flash.y = y;
      flash.maxLife = 0.2; flash.life = flash.maxLife; flash.maxRadius = radius * 0.18;
      flash.color = COLOR_HIT_BRIGHT; flash.glow = true;
    }
    for (let i = 0; i < SHOCK_SPARK_COUNT; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      const angle = (i / SHOCK_SPARK_COUNT) * TAU + range(-0.2, 0.2);
      const speed = radius * range(1.5, 2.6);
      slot.x = x; slot.y = y;
      slot.vx = Math.cos(angle) * speed; slot.vy = Math.sin(angle) * speed;
      slot.maxLife = range(0.35, 0.5); slot.life = slot.maxLife;
      slot.size = range(2.5, 4.5);
      slot.color = i % 2 === 0 ? COLORS.primary : COLOR_HIT_BRIGHT;
      slot.glow = true;
    }
  }
  function emitShield(event) {
    const x = readCoord(event.x);
    const y = readCoord(event.y);
    if (x === null || y === null || freeCount === 0) return;
    const ring = borrowSlot();
    ring.kind = KIND_RING; ring.x = x; ring.y = y;
    ring.maxLife = 0.38; ring.life = ring.maxLife; ring.maxRadius = 50;
    ring.lineWidth = 5; ring.color = COLORS.primary; ring.glow = true;
  }

  function emitBoost(event) {
    const x = readCoord(event.x);
    const y = readCoord(event.y);
    if (x === null || y === null || freeCount === 0) return;
    for (let i = 0; i < BOOST_COUNT; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      const angle = -Math.PI / 2 + range(-0.6, 0.6);
      const speed = range(70, 150);
      slot.x = x + range(-10, 10); slot.y = y + range(-4, 4);
      slot.vx = Math.cos(angle) * speed; slot.vy = Math.sin(angle) * speed;
      slot.gravity = -160; slot.maxLife = range(0.35, 0.55); slot.life = slot.maxLife;
      slot.size = range(2.4, 4); slot.color = COLOR_BOOST; slot.glow = true;
    }
  }

  function emitRevive(event) {
    const x = readCoord(event.x);
    const y = readCoord(event.y);
    if (x === null || y === null || freeCount === 0) return;
    for (let i = 0; i < REVIVE_COUNT; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      const angle = -Math.PI / 2 + range(-0.55, 0.55);
      const speed = range(80, 170);
      slot.x = x + range(-14, 14); slot.y = y + range(-6, 6);
      slot.vx = Math.cos(angle) * speed; slot.vy = Math.sin(angle) * speed;
      slot.gravity = -90; slot.maxLife = range(0.6, 1.1); slot.life = slot.maxLife;
      slot.size = range(3, 5.2);
      slot.color = i % 2 === 0 ? COLOR_REVIVE_GREEN : COLOR_REVIVE_CYAN;
      slot.glow = true;
    }
  }
  function emitPickup(event) {
    const x = readCoord(event.x);
    const y = readCoord(event.y);
    if (x === null || y === null || freeCount === 0) return;
    const color = readItemColor(event.item);
    // Vòng và tia lấp lánh cùng màu vật phẩm để người chơi nhận ra ngay.
    const ring = borrowSlot();
    if (ring !== null) {
      ring.kind = KIND_RING; ring.x = x; ring.y = y;
      ring.maxLife = 0.45; ring.life = ring.maxLife; ring.maxRadius = PICKUP_RING_RADIUS;
      ring.lineWidth = 5; ring.color = color; ring.glow = true;
    }
    for (let i = 0; i < PICKUP_SPARK_COUNT; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      const angle = (i / PICKUP_SPARK_COUNT) * TAU + range(-0.28, 0.28);
      const speed = range(80, 210);
      slot.x = x; slot.y = y;
      slot.vx = Math.cos(angle) * speed; slot.vy = Math.sin(angle) * speed;
      slot.gravity = 50; slot.maxLife = range(0.4, 0.75); slot.life = slot.maxLife;
      slot.size = range(2.2, 4.2); slot.color = color; slot.glow = true;
    }
  }
  function emitHeal(event) {
    const x = readCoord(event.x);
    const y = readCoord(event.y);
    if (x === null || y === null || freeCount === 0) return;
    // Dấu cộng xanh bốc lên để báo hồi đà.
    for (let i = 0; i < HEAL_CROSS_COUNT; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      slot.kind = KIND_CROSS;
      slot.x = x + range(-22, 22); slot.y = y + range(-10, 10);
      slot.vx = range(-24, 24); slot.vy = range(-150, -75);
      slot.maxLife = range(0.65, 1.05); slot.life = slot.maxLife;
      slot.size = range(4, 6.5); slot.lineWidth = range(2, 3.2);
      slot.color = ITEM_COLORS.heal; slot.glow = true;
    }
  }
  function emitGiant(event) {
    const x = readCoord(event.x);
    const y = readCoord(event.y);
    if (x === null || y === null || freeCount === 0) return;
    // Vòng vàng mở rộng kèm tia vàng toả ra khi hóa khổng lồ.
    const ring = borrowSlot();
    if (ring !== null) {
      ring.kind = KIND_RING; ring.x = x; ring.y = y;
      ring.maxLife = 0.55; ring.life = ring.maxLife; ring.maxRadius = GIANT_RING_RADIUS;
      ring.lineWidth = 7; ring.color = COLOR_GIANT_GOLD; ring.glow = true;
    }
    for (let i = 0; i < GIANT_SPARK_COUNT; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      const angle = (i / GIANT_SPARK_COUNT) * TAU + range(-0.18, 0.18);
      const speed = range(130, 310);
      slot.x = x; slot.y = y;
      slot.vx = Math.cos(angle) * speed; slot.vy = Math.sin(angle) * speed;
      if (i % 2 === 0) {
        slot.kind = KIND_STREAK; slot.angle = angle;
        slot.size = range(12, 22); slot.lineWidth = range(1.4, 2.6);
      } else {
        slot.size = range(2.4, 4.4);
      }
      slot.maxLife = range(0.4, 0.7); slot.life = slot.maxLife;
      slot.color = i % 2 === 0 ? COLOR_GIANT_GOLD : COLOR_HIT_BRIGHT;
      slot.glow = true;
    }
  }
  function emitMagnet(event) {
    const x = readCoord(event.x);
    const y = readCoord(event.y);
    if (x === null || y === null || freeCount === 0) return;
    // Vòng tím bắt đầu ở ngoài rồi thu dần vào tâm.
    const ring = borrowSlot();
    if (ring !== null) {
      ring.kind = KIND_RING; ring.x = x; ring.y = y;
      ring.maxLife = 0.6; ring.life = ring.maxLife; ring.maxRadius = MAGNET_RING_RADIUS;
      ring.radius = MAGNET_RING_RADIUS; ring.contracting = true;
      ring.lineWidth = 6; ring.color = ITEM_COLORS.magnet; ring.glow = true;
    }
  }
  function emitWinBurst(x, y) {
    for (let i = 0; i < WIN_BURST_SPARKS; i += 1) {
      const slot = borrowSlot();
      if (slot === null) return;
      const angle = (i / WIN_BURST_SPARKS) * TAU + range(-0.18, 0.18);
      const speed = range(110, 280);
      slot.x = x; slot.y = y;
      slot.vx = Math.cos(angle) * speed; slot.vy = Math.sin(angle) * speed;
      slot.gravity = 130; slot.maxLife = range(0.55, 0.95); slot.life = slot.maxLife;
      slot.size = range(2.2, 4.2);
      slot.color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      slot.glow = true;
    }
  }

  function emitWin(event) {
    const x = readCoord(event.x);
    const y = readCoord(event.y);
    if (x === null || y === null || freeCount === 0) return;
    // 3 chùm pháo hoa toả tròn quanh người thắng, phát sáng cộng màu.
    emitWinBurst(x - 96, y - 74);
    emitWinBurst(x + 92, y - 88);
    emitWinBurst(x, y - 150);
    for (let i = 0; i < WIN_CONFETTI_COUNT; i += 1) {
      const slot = borrowSlot();
      if (slot === null) break;
      const colorIndex = Math.floor(random() * CONFETTI_COLORS.length);
      slot.kind = KIND_RECT;
      slot.x = x + range(-110, 110); slot.y = y + range(-140, 20);
      slot.vx = range(-90, 90); slot.vy = range(-170, 30);
      slot.gravity = 440; slot.maxLife = range(1.6, 2.2); slot.life = slot.maxLife;
      slot.size = range(6, 10);
      slot.color = CONFETTI_COLORS[colorIndex < CONFETTI_COLORS.length ? colorIndex : CONFETTI_COLORS.length - 1];
    }
  }

  function emit(event) {
    if (!event || typeof event !== 'object') return;
    const type = event.type;
    if (type === 'hit') emitHit(event);
    else if (type === 'wall') emitHit({ x: event.x, y: event.y, power: Math.min(0.6, Number(event.power) || 0) });
    else if (type === 'out') emitOut(event);
    else if (type === 'dash') emitDash(event);
    else if (type === 'shockwave') emitShockwave(event);
    else if (type === 'shield') emitShield(event);
    else if (type === 'boost') emitBoost(event);
    else if (type === 'revive') emitRevive(event);
    else if (type === 'pickup') emitPickup(event);
    else if (type === 'heal') emitHeal(event);
    else if (type === 'giant') emitGiant(event);
    else if (type === 'magnet') emitMagnet(event);
    else if (type === 'win') emitWin(event);
    // join, tick, go và loại lạ không cần hạt nên bỏ qua.
  }
  function update(dt) {
    let step = Number(dt);
    if (Number.isNaN(step) || step <= 0) step = 0;
    else if (step > MAX_DT) step = MAX_DT;
    for (let i = 0; i < capacity; i += 1) {
      const slot = pool[i];
      if (!slot.active) continue;
      slot.life -= step;
      if (slot.life <= 0) {
        slot.active = false;
        activeCount -= 1;
        freeSlots[freeCount] = i;
        freeCount += 1;
        continue;
      }
      // Chỉ confetti, mảnh vụn và hạt bốc lên mới có gia tốc; các loại khác giữ nguyên vận tốc.
      if (slot.gravity !== 0) slot.vy += slot.gravity * step;
      slot.x += slot.vx * step;
      slot.y += slot.vy * step;
      if (slot.maxRadius > 0) {
        const progress = 1 - slot.life / slot.maxLife;
        if (slot.contracting) {
          const remain = 1 - progress;
          slot.radius = slot.maxRadius * remain * remain;
        } else {
          slot.radius = slot.maxRadius * (1 - (1 - progress) * (1 - progress));
        }
      }
    }
  }
  function draw(ctx) {
    if (activeCount === 0 || !ctx) return;
    let additive = false;
    for (let i = 0; i < capacity; i += 1) {
      const slot = pool[i];
      if (!slot.active) continue;
      let alpha = slot.life / slot.maxLife;
      if (alpha < 0) alpha = 0;
      else if (alpha > 1) alpha = 1;
      // Hạt phát sáng cộng màu với nền; hạt thường trả về source-over trước khi vẽ.
      if (slot.glow) {
        if (!additive) { ctx.globalCompositeOperation = 'lighter'; additive = true; }
      } else if (additive) {
        ctx.globalCompositeOperation = 'source-over';
        additive = false;
      }
      drawSlot(ctx, slot, alpha * slot.alpha);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function count() {
    return activeCount;
  }

  function reset() {
    for (let i = 0; i < capacity; i += 1) {
      pool[i].active = false;
      freeSlots[i] = capacity - 1 - i;
    }
    freeCount = capacity;
    activeCount = 0;
  }

  return { emit, update, draw, count, reset };
}
