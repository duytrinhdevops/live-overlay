import {
  TOP_RADIUS,
  TOP_MASS,
  SPIN_START,
  SPIN_MAX,
  SPIN_DECAY,
  MAX_SPEED,
  MAX_SPEED_BOOST,
  FRICTION,
  CENTER_PULL,
  WOBBLE,
  WOBBLE_INTERVAL,
  RESTITUTION,
  HIT_SPIN_LOSS,
  HIT_REF_SPEED,
  HIT_MIN_SPEED,
  HIT_PAIR_COOLDOWN,
  KO_CREDIT_SECONDS,
  WALL_RESTITUTION,
  WALL_SPIN_LOSS,
  WALL_HIT_MIN_SPEED,
  HIT_GRACE,
  HIT_FRAIL_MULT,
  WALL_GRACE,
  SHIELD_KNOCK_TAKEN,
  HIT_IMPULSE_MULT,
  HARD_HIT_SPEED,
  HARD_HIT_KICK,
  GIANT_MASS_MULT,
  BOOST_ACCEL,
  DASH_SPEED,
  DASH_SECONDS,
  DASH_MASS_MULT,
  DASH_SPIN_COST,
  SHOCKWAVE_RADIUS,
  SHOCKWAVE_IMPULSE,
  SHOCKWAVE_SPIN_COST,
  LAUNCH_RING,
  LAUNCH_SPEED,
} from './config.js';

const FULL_TURN = Math.PI * 2;
const LAUNCH_INWARD_RATIO = 0.2;
const DISPLAY_SPIN_RATE = 18;
const SPIN_LOSS_RATIO_CAP = 2;
const SPIN_LOSS_SHARE_FACTOR = 2;
const POWER_SPEED_FACTOR = 2;
const MIN_ACTIVE_SPIN = 1;
const BALANCED_SHARE = 0.5;
const SEPARATION_EPSILON = 1e-9;
const DEFAULT_PUNCH = 1;
const PUNCH_MIN = 0.5;
const PUNCH_MAX = 2;

// Gắn cooldown va chạm với từng mảng tops để mỗi ván có nhịp hit riêng.
const pairCooldownsByTops = new WeakMap();

function getPairKey(a, b) {
  const first = a.id < b.id ? a.id : b.id;
  const second = a.id < b.id ? b.id : a.id;
  return `${first}-${second}`;
}

function getPairCooldowns(tops) {
  let cooldowns = pairCooldownsByTops.get(tops);
  if (!cooldowns) {
    cooldowns = new Map();
    pairCooldownsByTops.set(tops, cooldowns);
  }
  return cooldowns;
}

function decrementPairCooldowns(tops, dt) {
  const cooldowns = pairCooldownsByTops.get(tops);
  if (!cooldowns) return;
  for (const [key, remaining] of cooldowns) {
    const next = remaining - dt;
    if (next <= 0) cooldowns.delete(key);
    else cooldowns.set(key, next);
  }
}

function getRingHitBy(top) {
  if (!(top.lastHitT > 0)) return null;
  if (top.lastHitBy === null || top.lastHitBy === undefined) return null;
  if (top.lastHitBy === top.id) return null;
  return top.lastHitBy;
}

function resolvePunch(opts) {
  const raw = opts && Number.isFinite(opts.punch) ? opts.punch : DEFAULT_PUNCH;
  return Math.min(PUNCH_MAX, Math.max(PUNCH_MIN, raw));
}

function getHitImpulseMult(knock) {
  return 1 + (HIT_IMPULSE_MULT - 1) * knock;
}

function getHardHitKick(approachSpeed, knock) {
  if (approachSpeed < HARD_HIT_SPEED) return 0;
  const falloff = Math.min(
    1,
    (approachSpeed - HARD_HIT_SPEED) / HARD_HIT_SPEED,
  );
  return HARD_HIT_KICK * knock * falloff;
}

export function createTop({
  id,
  userId = '',
  name = '',
  avatarUrl = '',
  isBot = false,
  hue = 0,
} = {}) {
  return {
    id,
    userId,
    name,
    avatarUrl,
    isBot,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    spin: SPIN_START,
    mass: TOP_MASS,
    radius: TOP_RADIUS,
    alive: true,
    shield: 0,
    boost: 0,
    massBoost: 0,
    giant: 0,
    magnet: 0,
    cooldown: 0,
    revived: false,
    likeSpent: 0,
    hue,
    place: null,
    wobbleT: 0,
    lastHitBy: null,
    lastHitT: 0,
    hitGrace: 0,
    wallGrace: 0,
  };
}

export function placeRing(tops, arena) {
  let aliveCount = 0;
  for (const top of tops) {
    if (top.alive) aliveCount++;
  }
  if (aliveCount === 0) return;

  const ringRadius = arena.r * LAUNCH_RING;
  const angleStep = FULL_TURN / aliveCount;
  let index = 0;
  for (const top of tops) {
    if (!top.alive) continue;
    const theta = index * angleStep;
    top.x = arena.cx + Math.cos(theta) * ringRadius;
    top.y = arena.cy + Math.sin(theta) * ringRadius;
    top.vx = 0;
    top.vy = 0;
    index++;
  }
}

export function placeLaunch(tops, arena, rng) {
  let aliveCount = 0;
  for (const top of tops) {
    if (top.alive) aliveCount++;
  }
  if (aliveCount === 0) return;

  const baseAngle = rng() * FULL_TURN;
  const ringRadius = arena.r * LAUNCH_RING;
  const angleStep = FULL_TURN / aliveCount;
  const inwardSpeed = LAUNCH_SPEED * LAUNCH_INWARD_RATIO;
  let index = 0;
  for (const top of tops) {
    if (!top.alive) continue;
    const theta = baseAngle + index * angleStep;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    top.x = arena.cx + cos * ringRadius;
    top.y = arena.cy + sin * ringRadius;
    top.vx = -sin * LAUNCH_SPEED - cos * inwardSpeed;
    top.vy = cos * LAUNCH_SPEED - sin * inwardSpeed;
    top.spin = SPIN_START;
    top.shield = 0;
    top.boost = 0;
    top.massBoost = 0;
    top.giant = 0;
    top.magnet = 0;
    top.cooldown = 0;
    top.mass = TOP_MASS;
    index++;
  }
}

function limitSpeed(top, speedScale) {
  const limit = (top.boost > 0 ? MAX_SPEED_BOOST : MAX_SPEED) * speedScale;
  const speedSq = top.vx * top.vx + top.vy * top.vy;
  if (speedSq > limit * limit) {
    const scale = limit / Math.sqrt(speedSq);
    top.vx *= scale;
    top.vy *= scale;
  }
}

// Quay đã yếu thì ăn đòn đau hơn (đầy máu = 1, cạn máu = 1 + HIT_FRAIL_MULT).
function frailMult(top) {
  const ratio = Math.max(0, Math.min(1, top.spin / SPIN_MAX));
  return 1 + (1 - ratio) * HIT_FRAIL_MULT;
}

// Tường rắn: con quay chạm thành sàn thì bị đẩy vào và dội lại; đập mạnh mất một ít đà (khiên chặn được).
function bounceOffWall(top, arena, events) {
  const limit = arena.r - top.radius;
  if (!(limit > 0)) return;
  const dx = top.x - arena.cx;
  const dy = top.y - arena.cy;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist <= limit || dist === 0) return;
  const nx = dx / dist;
  const ny = dy / dist;
  top.x = arena.cx + nx * limit;
  top.y = arena.cy + ny * limit;
  const outward = top.vx * nx + top.vy * ny;
  if (outward <= 0) return;
  top.vx -= (1 + WALL_RESTITUTION) * outward * nx;
  top.vy -= (1 + WALL_RESTITUTION) * outward * ny;
  if (outward < WALL_HIT_MIN_SPEED || top.wallGrace > 0) return;
  top.wallGrace = WALL_GRACE;
  if (top.shield <= 0) {
    top.spin -= WALL_SPIN_LOSS * Math.min(SPIN_LOSS_RATIO_CAP, outward / HIT_REF_SPEED);
  }
  events.push({
    type: 'wall',
    id: top.id,
    x: top.x + nx * top.radius,
    y: top.y + ny * top.radius,
    power: Math.min(1, outward / (HIT_REF_SPEED * POWER_SPEED_FACTOR)),
  });
}

export function stepWorld(tops, arena, dt, rng, opts = {}) {
  const events = [];
  const punch = resolvePunch(opts);
  // Hệ số "khởi động" 0.2..1 do game truyền vào: nhân lên phần xung hất thêm và cú đẩy mạnh (không đụng va chạm nhẹ, mất đà, tường).
  const impactScale = Number.isFinite(opts && opts.impactScale) ? Math.min(1, Math.max(0.2, opts.impactScale)) : 1;
  const knock = punch * impactScale;
  // Hệ số tốc độ lúc khởi động (0.1..1): nhân lên trần tốc độ (lực xô giữ nguyên để quay không đứng ì).
  const speedScale = Number.isFinite(opts && opts.speedScale) ? Math.min(1, Math.max(0.1, opts.speedScale)) : 1;
  const damageScale = Number.isFinite(opts && opts.damageScale) && opts.damageScale > 0 ? Math.min(1, opts.damageScale) : 1;
  const decayBonus = Number.isFinite(opts && opts.decayBonus) && opts.decayBonus > 0 ? opts.decayBonus : 0;
  decrementPairCooldowns(tops, dt);

  for (const top of tops) {
    if (!top.alive) continue;

    top.shield = Math.max(0, top.shield - dt);
    top.boost = Math.max(0, top.boost - dt);
    top.massBoost = Math.max(0, top.massBoost - dt);
    top.giant = Math.max(0, top.giant - dt);
    top.magnet = Math.max(0, top.magnet - dt);
    top.cooldown = Math.max(0, top.cooldown - dt);
    top.lastHitT = Math.max(0, top.lastHitT - dt);
    top.hitGrace = Math.max(0, top.hitGrace - dt);
    top.wallGrace = Math.max(0, top.wallGrace - dt);
    if (top.lastHitT === 0) top.lastHitBy = null;
    top.mass =
      TOP_MASS *
      (top.massBoost > 0 ? DASH_MASS_MULT : 1) *
      (top.giant > 0 ? GIANT_MASS_MULT : 1);

    top.spin -= (SPIN_DECAY + decayBonus) * dt;

    top.vx += CENTER_PULL * (arena.cx - top.x) * dt;
    top.vy += CENTER_PULL * (arena.cy - top.y) * dt;

    top.wobbleT += dt;
    while (top.wobbleT >= WOBBLE_INTERVAL) {
      top.wobbleT -= WOBBLE_INTERVAL;
      const angle = rng() * FULL_TURN;
      const wobbleSpeed = WOBBLE * (top.spin / SPIN_MAX);
      top.vx += Math.cos(angle) * wobbleSpeed;
      top.vy += Math.sin(angle) * wobbleSpeed;
    }

    const damping = Math.exp(-FRICTION * dt);
    top.vx *= damping;
    top.vy *= damping;
    if (top.boost > 0) {
      const boostFactor = 1 + BOOST_ACCEL * dt;
      top.vx *= boostFactor;
      top.vy *= boostFactor;
    }

    const speedLimit = (top.boost > 0 ? MAX_SPEED_BOOST : MAX_SPEED) * speedScale;
    const speedSq = top.vx * top.vx + top.vy * top.vy;
    if (speedSq > speedLimit * speedLimit) {
      const speed = Math.sqrt(speedSq);
      if (speed > 0) {
        const scale = speedLimit / speed;
        top.vx *= scale;
        top.vy *= scale;
      }
    }

    top.x += top.vx * dt;
    top.y += top.vy * dt;
    top.angle += (top.spin / SPIN_MAX) * DISPLAY_SPIN_RATE * dt;
  }

  for (let i = 0; i < tops.length; i++) {
    const a = tops[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < tops.length; j++) {
      const b = tops[j];
      if (!b.alive) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const radii = a.radius + b.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq >= radii * radii) continue;

      let distance = 0;
      let nx = 1;
      let ny = 0;
      if (distSq > 0) {
        distance = Math.sqrt(distSq);
        nx = dx / distance;
        ny = dy / distance;
      }
      // Trùng đúng vị trí thì tách theo trục x để tránh chia cho 0.
      const overlap = radii - distance + SEPARATION_EPSILON;

      const invMassA = a.mass > 0 ? 1 / a.mass : 0;
      const invMassB = b.mass > 0 ? 1 / b.mass : 0;
      const invMassSum = invMassA + invMassB;
      let moveA = BALANCED_SHARE;
      let moveB = BALANCED_SHARE;
      if (invMassSum > 0) {
        moveA = invMassA / invMassSum;
        moveB = invMassB / invMassSum;
      }
      a.x -= nx * overlap * moveA;
      a.y -= ny * overlap * moveA;
      b.x += nx * overlap * moveB;
      b.y += ny * overlap * moveB;

      // Tính xung trước khi đổi vận tốc để không làm lệch vận tốc tương đối.
      const relativeNormalSpeed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      const approachSpeed = relativeNormalSpeed < 0 ? -relativeNormalSpeed : 0;

      let deltaVAx = 0;
      let deltaVAy = 0;
      let deltaVBx = 0;
      let deltaVBy = 0;
      if (invMassSum > 0 && relativeNormalSpeed < 0) {
        const impulseMult =
          approachSpeed >= HIT_MIN_SPEED ? getHitImpulseMult(knock) : 1;
        const impulse =
          (-(1 + RESTITUTION) * relativeNormalSpeed * impulseMult) / invMassSum;
        deltaVAx = -impulse * invMassA * nx;
        deltaVAy = -impulse * invMassA * ny;
        deltaVBx = impulse * invMassB * nx;
        deltaVBy = impulse * invMassB * ny;
      }

      if (approachSpeed >= HIT_MIN_SPEED) {
        a.lastHitBy = b.id;
        b.lastHitBy = a.id;
        a.lastHitT = KO_CREDIT_SECONDS;
        b.lastHitT = KO_CREDIT_SECONDS;
        const base =
          HIT_SPIN_LOSS *
          Math.min(SPIN_LOSS_RATIO_CAP, approachSpeed / HIT_REF_SPEED);
        const spinA = Math.max(0, a.spin);
        const spinB = Math.max(0, b.spin);
        const spinTotal = spinA + spinB;
        const share = spinTotal > 0 ? spinA / spinTotal : BALANCED_SHARE;

        // Sau mỗi lần mất đà có khoảng miễn thương ngắn: chen chúc đầu trận không rút cạn máu trong tích tắc.
        if (a.shield <= 0 && a.hitGrace <= 0) {
          a.spin -= base * SPIN_LOSS_SHARE_FACTOR * (1 - share) * frailMult(a) * damageScale;
          a.hitGrace = HIT_GRACE;
        }
        if (b.shield <= 0 && b.hitGrace <= 0) {
          b.spin -= base * SPIN_LOSS_SHARE_FACTOR * share * frailMult(b) * damageScale;
          b.hitGrace = HIT_GRACE;
        }

        if (a.shield > 0) {
          deltaVAx *= SHIELD_KNOCK_TAKEN;
          deltaVAy *= SHIELD_KNOCK_TAKEN;
        }
        if (b.shield > 0) {
          deltaVBx *= SHIELD_KNOCK_TAKEN;
          deltaVBy *= SHIELD_KNOCK_TAKEN;
        }

        const hard = approachSpeed >= HARD_HIT_SPEED;
        if (hard) {
          const kick = getHardHitKick(approachSpeed, knock);
          const kickA =
            kick * invMassA * (a.shield > 0 ? SHIELD_KNOCK_TAKEN : 1);
          const kickB =
            kick * invMassB * (b.shield > 0 ? SHIELD_KNOCK_TAKEN : 1);
          deltaVAx -= nx * kickA;
          deltaVAy -= ny * kickA;
          deltaVBx += nx * kickB;
          deltaVBy += ny * kickB;
        }

        const key = getPairKey(a, b);
        const pairCooldowns = getPairCooldowns(tops);
        const remaining = pairCooldowns.get(key);
        if (!(remaining > 0)) {
          pairCooldowns.set(key, HIT_PAIR_COOLDOWN);
          const power = Math.min(
            1,
            approachSpeed / (HIT_REF_SPEED * POWER_SPEED_FACTOR),
          );
          events.push({
            type: 'hit',
            a: a.id,
            b: b.id,
            x: a.x + nx * a.radius,
            y: a.y + ny * a.radius,
            power,
            hard,
          });
        }
      }

      a.vx += deltaVAx;
      a.vy += deltaVAy;
      b.vx += deltaVBx;
      b.vy += deltaVBy;
    }
  }

  for (const top of tops) {
    if (!top.alive) continue;
    // Va chạm (nảy 1.0 + xung nhân) có thể đẩy tốc độ vượt trần ngay trong khung hình: kẹp lại để không "xuyên" nhau.
    limitSpeed(top, speedScale);
    bounceOffWall(top, arena, events);
    if (top.spin <= 0) {
      top.spin = 0;
      top.alive = false;
      top.vx = 0;
      top.vy = 0;
      // Hết đà ngay sau khi bị người khác đánh thì tính là người đó hạ gục.
      events.push({
        type: 'out',
        id: top.id,
        userId: top.userId,
        reason: 'spin',
        by: getRingHitBy(top),
        x: top.x,
        y: top.y,
        hue: top.hue,
      });
    }
  }

  return events;
}

export function nearestAlive(top, tops) {
  if (!top || !top.alive) return null;
  let nearest = null;
  let nearestDistSq = Infinity;
  for (const other of tops) {
    if (other === top || !other.alive) continue;
    const dx = other.x - top.x;
    const dy = other.y - top.y;
    const distSq = dx * dx + dy * dy;
    if (distSq < nearestDistSq) {
      nearest = other;
      nearestDistSq = distSq;
    }
  }
  return nearest;
}

export function applyDash(top, tops) {
  if (!top || !top.alive) return null;
  const target = nearestAlive(top, tops);
  if (!target) return null;

  let dx = target.x - top.x;
  let dy = target.y - top.y;
  const distSq = dx * dx + dy * dy;
  if (distSq > 0) {
    const distance = Math.sqrt(distSq);
    dx /= distance;
    dy /= distance;
  } else {
    dx = 1;
    dy = 0;
  }

  top.vx = dx * DASH_SPEED;
  top.vy = dy * DASH_SPEED;
  top.massBoost = DASH_SECONDS;
  top.mass = TOP_MASS * DASH_MASS_MULT;
  top.spin = Math.max(MIN_ACTIVE_SPIN, top.spin - DASH_SPIN_COST);
  return { type: 'dash', id: top.id, userId: top.userId, x: top.x, y: top.y };
}

export function applyShockwave(top, tops) {
  if (!top || !top.alive) return null;

  let hits = 0;
  const radiusSq = SHOCKWAVE_RADIUS * SHOCKWAVE_RADIUS;
  for (const other of tops) {
    if (other === top || !other.alive) continue;
    let dx = other.x - top.x;
    let dy = other.y - top.y;
    const distSq = dx * dx + dy * dy;
    if (distSq >= radiusSq) continue;

    let distance = 0;
    if (distSq > 0) {
      distance = Math.sqrt(distSq);
      dx /= distance;
      dy /= distance;
    } else {
      dx = 1;
      dy = 0;
    }

    const falloff = 1 - distance / SHOCKWAVE_RADIUS;
    const shieldFactor = other.shield > 0 ? SHIELD_KNOCK_TAKEN : 1;
    const mass = other.mass > 0 ? other.mass : TOP_MASS;
    const magnitude = (SHOCKWAVE_IMPULSE * falloff * shieldFactor) / mass;
    other.vx += dx * magnitude;
    other.vy += dy * magnitude;
    hits++;
  }

  top.spin = Math.max(MIN_ACTIVE_SPIN, top.spin - SHOCKWAVE_SPIN_COST);
  return {
    type: 'shockwave',
    id: top.id,
    userId: top.userId,
    x: top.x,
    y: top.y,
    radius: SHOCKWAVE_RADIUS,
    hits,
  };
}
