import assert from 'node:assert/strict';
import {
  ARENA,
  TOP_RADIUS,
  HIT_GRACE,
  TOP_MASS,
  SPIN_START,
  SPIN_OVERCHARGE,
  SPIN_DECAY,
  MAX_SPEED_BOOST,
  LAUNCH_RING,
  LAUNCH_SPEED,
  HIT_PAIR_COOLDOWN,
  KO_CREDIT_SECONDS,
  RESTITUTION,
  HIT_MIN_SPEED,
  HARD_HIT_SPEED,
  SHIELD_SECONDS,
  GIANT_SECONDS,
  GIANT_MASS_MULT,
  MAGNET_SECONDS,
  DASH_SPEED,
  DASH_SECONDS,
  DASH_MASS_MULT,
  DASH_SPIN_COST,
  SHOCKWAVE_RADIUS,
  SHOCKWAVE_IMPULSE,
  SHOCKWAVE_SPIN_COST,
} from '../src/core/config.js';
import {
  createTop,
  placeLaunch,
  placeRing,
  stepWorld,
  nearestAlive,
  applyDash,
  applyShockwave,
} from '../src/core/physics.js';

function makeRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function makeTop(id, props = {}) {
  const top = createTop({
    id,
    userId: `user-${id}`,
    name: `Top ${id}`,
    avatarUrl: `https://example.test/${id}.png`,
    isBot: false,
    hue: (id * 47) % 360,
  });
  Object.assign(top, props);
  return top;
}

function cloneTop(top) {
  return { ...top };
}

function collideHeadOn(closingSpeed, propsA = {}, propsB = {}, opts = {}) {
  const arena = { cx: 0, cy: 0, r: ARENA.r };
  const half = closingSpeed / 2;
  const a = makeTop(201, {
    x: -26, y: 0, vx: half, vy: 0, spin: 80, wobbleT: 0, ...propsA,
  });
  const b = makeTop(202, {
    x: 26, y: 0, vx: -half, vy: 0, spin: 80, wobbleT: 0, ...propsB,
  });
  const events = stepWorld([a, b], arena, 0, makeRng(1), opts);
  return { a, b, events, half };
}

// 1. createTop trả đủ trường và giá trị mặc định theo hợp đồng.
{
  const top = createTop({
    id: 7,
    userId: 'u7',
    name: 'Minh',
    avatarUrl: 'https://cdn.example/7.png',
    isBot: true,
    hue: 123,
  });
  const expected = {
    id: 7,
    userId: 'u7',
    name: 'Minh',
    avatarUrl: 'https://cdn.example/7.png',
    isBot: true,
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
    hue: 123,
    place: null,
    wobbleT: 0,
    lastHitBy: null,
    lastHitT: 0,
    hitGrace: 0,
    wallGrace: 0,
  };
  assert.deepEqual(top, expected);
  assert.deepEqual(Object.keys(top).sort(), Object.keys(expected).sort());
}

// 2. placeRing đặt các top còn sống đều trên vòng, vận tốc 0 và giữ nguyên spin.
{
  const arena = { ...ARENA };
  const tops = [];
  const initialSpins = [];
  for (let i = 0; i < 8; i++) {
    const top = makeTop(i + 1, { spin: 25 + i, vx: 10, vy: -5 });
    initialSpins.push(top.spin);
    tops.push(top);
  }
  const dead = makeTop(99, { x: 12, y: 34, vx: 55, vy: 66, spin: 44 });
  dead.alive = false;
  const deadBefore = cloneTop(dead);
  tops.push(dead);

  placeRing(tops, arena);

  const ringRadius = arena.r * LAUNCH_RING;
  const angles = [];
  for (let i = 0; i < 8; i++) {
    const top = tops[i];
    const dx = top.x - arena.cx;
    const dy = top.y - arena.cy;
    const distance = Math.hypot(dx, dy);
    assert.ok(
      Math.abs(distance - ringRadius) <= 1,
      `bán kính vòng lệch ${Math.abs(distance - ringRadius)}`,
    );
    assert.equal(top.vx, 0);
    assert.equal(top.vy, 0);
    assert.equal(top.spin, initialSpins[i]);
    angles.push(Math.atan2(dy, dx));
  }

  angles.sort((a, b) => a - b);
  const expectedGap = (Math.PI * 2) / 8;
  for (let i = 0; i < angles.length; i++) {
    const current = angles[i];
    const next = i === angles.length - 1 ? angles[0] + Math.PI * 2 : angles[i + 1];
    const gap = next - current;
    assert.ok(
      Math.abs(gap - expectedGap) <= 0.01,
      `khoảng góc lệch ${Math.abs(gap - expectedGap)}`,
    );
  }
  assert.deepEqual(dead, deadBefore);
}

// 3. placeLaunch đặt vận tốc tiếp tuyến + hướng vào tâm, reset spin và bộ đếm.
{
  const arena = { ...ARENA };
  const rng = makeRng(1234567);
  const tops = [];
  for (let i = 0; i < 8; i++) {
    tops.push(
      makeTop(i + 1, {
        spin: 10,
        shield: 1.2,
        boost: 0.8,
        massBoost: 0.7,
        giant: GIANT_SECONDS,
        magnet: MAGNET_SECONDS,
        cooldown: 2.5,
        mass: TOP_MASS * DASH_MASS_MULT,
        vx: 99,
        vy: -99,
      }),
    );
  }
  const dead = makeTop(99, { x: 7, y: 8, vx: 9, vy: 10, spin: 11 });
  dead.alive = false;
  const deadBefore = cloneTop(dead);
  tops.push(dead);

  placeLaunch(tops, arena, rng);

  const ringRadius = arena.r * LAUNCH_RING;
  const inwardSpeed = LAUNCH_SPEED * 0.2;
  for (let i = 0; i < 8; i++) {
    const top = tops[i];
    const rx = (top.x - arena.cx) / ringRadius;
    const ry = (top.y - arena.cy) / ringRadius;
    const radial = top.vx * rx + top.vy * ry;
    const tangential = -top.vx * ry + top.vy * rx;
    const speed = Math.hypot(top.vx, top.vy);

    assert.ok(
      Math.abs(speed - LAUNCH_SPEED) <= LAUNCH_SPEED * 0.05,
      `tốc độ thả ${speed} quá xa ${LAUNCH_SPEED}`,
    );
    assert.ok(Math.abs(radial + inwardSpeed) < 1e-6);
    assert.ok(Math.abs(tangential - LAUNCH_SPEED) < 1e-6);
    assert.equal(top.spin, SPIN_START);
    assert.equal(top.shield, 0);
    assert.equal(top.boost, 0);
    assert.equal(top.massBoost, 0);
    assert.equal(top.giant, 0);
    assert.equal(top.magnet, 0);
    assert.equal(top.cooldown, 0);
    assert.equal(top.mass, TOP_MASS);
    assert.ok(Math.abs(Math.hypot(top.x - arena.cx, top.y - arena.cy) - ringRadius) <= 1);
  }
  assert.deepEqual(dead, deadBefore);
}

// 4. Spin giảm đúng SPIN_DECAY*dt; spin cạn bị loại với reason 'spin'.
{
  const arena = { ...ARENA };
  const rng = makeRng(42);
  const dt = 0.02;
  const top = makeTop(1, {
    x: arena.cx,
    y: arena.cy,
    vx: 0,
    vy: 0,
    spin: SPIN_START,
  });
  let previousSpin = top.spin;
  for (let i = 0; i < 4; i++) {
    const events = stepWorld([top], arena, dt, rng);
    assert.equal(events.length, 0);
    assert.ok(Math.abs(previousSpin - top.spin - SPIN_DECAY * dt) < 1e-9);
    previousSpin = top.spin;
  }
  assert.equal(top.alive, true);
  assert.equal(top.x, arena.cx);
  assert.equal(top.y, arena.cy);

  const dying = makeTop(2, {
    x: arena.cx,
    y: arena.cy,
    vx: 0,
    vy: 0,
    spin: 0.01,
  });
  let elimination = null;
  for (let i = 0; i < 20 && dying.alive; i++) {
    const events = stepWorld([dying], arena, 0.001, rng);
    for (const event of events) {
      if (event.type === 'out') elimination = event;
    }
  }
  assert.equal(dying.alive, false);
  assert.equal(dying.spin, 0);
  assert.equal(dying.vx, 0);
  assert.equal(dying.vy, 0);
  assert.ok(elimination);
  assert.equal(elimination.reason, 'spin');
  assert.equal(elimination.id, 2);
  assert.equal(elimination.userId, 'user-2');
  assert.equal(elimination.x, arena.cx);
  assert.equal(elimination.y, arena.cy);
  assert.equal(elimination.hue, dying.hue);

  const dead = makeTop(3, {
    x: arena.cx + arena.r + 100,
    y: arena.cy,
    vx: 123,
    vy: -45,
    spin: -10,
  });
  dead.alive = false;
  const deadBefore = cloneTop(dead);
  assert.deepEqual(stepWorld([dead], arena, 0.1, rng), []);
  assert.deepEqual(dead, deadBefore);
}

// 5. Tường rắn: top chạm thành sàn thì bị đẩy vào và dội lại (không bị loại), phát event 'wall', đập mạnh mất một ít đà.
{
  const arena = { ...ARENA };
  const rng = makeRng(99);
  const top = makeTop(5, {
    x: arena.cx + arena.r - TOP_RADIUS - 2,
    y: arena.cy,
    vx: 600,
    vy: 0,
    spin: 50,
    hue: 271,
    wobbleT: 0,
  });
  const dead = makeTop(6, {
    x: arena.cx + arena.r + 50,
    y: arena.cy,
    vx: 100,
    vy: 0,
    spin: 0,
  });
  dead.alive = false;
  const deadBefore = cloneTop(dead);
  const spinBefore = top.spin;

  const events = stepWorld([top, dead], arena, 0.2, rng);
  assert.equal(top.alive, true, 'chạm tường không bị loại');
  assert.ok(Math.hypot(top.x - arena.cx, top.y - arena.cy) <= arena.r - TOP_RADIUS + 1e-6, 'bị đẩy lại vào trong sàn');
  assert.ok(top.vx < 0, 'vận tốc bị đảo chiều (dội lại)');
  const wall = events.find((event) => event.type === 'wall');
  assert.ok(wall, 'phát event wall');
  assert.equal(wall.id, 5);
  assert.ok(Number.isFinite(wall.x) && Number.isFinite(wall.y));
  assert.ok(wall.power > 0 && wall.power <= 1);
  assert.ok(top.spin < spinBefore - 0.05 * 0.2, 'đập tường mạnh mất thêm một ít đà ngoài hao tự nhiên');
  assert.equal(events.filter((event) => event.type === 'out').length, 0);
  assert.deepEqual(dead, deadBefore);

  // Đập nhẹ (dưới ngưỡng) chỉ nảy, không mất đà thêm, không event.
  const soft = makeTop(7, { x: arena.cx + arena.r - TOP_RADIUS - 1, y: arena.cy, vx: 40, vy: 0, spin: 50, wobbleT: 0 });
  const softBefore = soft.spin;
  const softEvents = stepWorld([soft], arena, 0.1, rng);
  assert.equal(softEvents.filter((event) => event.type === 'wall').length, 0);
  assert.ok(soft.vx < 0 || soft.x <= arena.cx + arena.r - TOP_RADIUS + 1e-6);
  assert.ok(softBefore - soft.spin < 0.2, 'va chạm tường nhẹ không rút đà');

  // Khiên chặn mất đà do đập tường.
  const shielded = makeTop(8, { x: arena.cx + arena.r - TOP_RADIUS - 2, y: arena.cy, vx: 700, vy: 0, spin: 50, shield: 5, wobbleT: 0 });
  const shieldBefore = shielded.spin;
  stepWorld([shielded], arena, 0.2, rng);
  assert.ok(shieldBefore - shielded.spin < 0.5, 'có khiên thì đập tường không mất đà');
  assert.ok(shielded.vx < 0);

  // Khoảng nghỉ giữa hai lần đập tường: không phát event dồn dập.
  const rapid = makeTop(9, { x: arena.cx + arena.r - TOP_RADIUS - 2, y: arena.cy, vx: 700, vy: 0, spin: 50, wobbleT: 0 });
  const first = stepWorld([rapid], arena, 0.05, rng).filter((event) => event.type === 'wall').length;
  rapid.x = arena.cx + arena.r - TOP_RADIUS - 2; rapid.vx = 700;
  const second = stepWorld([rapid], arena, 0.05, rng).filter((event) => event.type === 'wall').length;
  assert.equal(first, 1);
  assert.equal(second, 0, 'trong khoảng WALL_GRACE không phát thêm event wall');
}

// 6. Va chạm trực diện: tách nhau, mất spin theo share, có cooldown event hit.
{
  const arena = { cx: 0, cy: 0, r: ARENA.r };
  const rng = makeRng(2024);
  const a = makeTop(11, { x: -26, y: 0, vx: 300, vy: 0, spin: 60, wobbleT: 0 });
  const b = makeTop(12, { x: 26, y: 0, vx: -300, vy: 0, spin: 90, wobbleT: 0 });
  const tops = [a, b];

  const events = stepWorld(tops, arena, 0.01, rng);
  assert.equal(events.length, 1);
  const hit = events[0];
  assert.equal(hit.type, 'hit');
  assert.equal(hit.a, 11);
  assert.equal(hit.b, 12);
  assert.ok(Math.abs(hit.x) <= 1e-6, `hit.x lệch ${hit.x}`);
  assert.ok(Math.abs(hit.y) <= 1e-6);
  assert.ok(hit.power > 0 && hit.power <= 1);

  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  assert.ok(distance >= 2 * TOP_RADIUS, `khoảng cách sau va chạm ${distance}`);
  const decay = SPIN_DECAY * 0.01;
  const lossA = 60 - a.spin;
  const lossB = 90 - b.spin;
  assert.ok(lossA > decay);
  assert.ok(lossB > decay);
  assert.ok(lossA > lossB, `top ít đà mất ${lossA}, top nhiều đà mất ${lossB}`);

  // Ép va chạm lại trong thời gian cooldown: vẫn mất đà nhưng không phát hit.
  a.x = -26;
  a.y = 0;
  b.x = 26;
  b.y = 0;
  a.vx = 300;
  a.vy = 0;
  b.vx = -300;
  b.vy = 0;
  const spinBeforeA = a.spin;
  const spinBeforeB = b.spin;
  const secondEvents = stepWorld(tops, arena, 0.01, rng);
  assert.equal(secondEvents.filter((event) => event.type === 'hit').length, 0);
  // Còn trong khoảng miễn thương (HIT_GRACE) sau lần mất đà trước: chỉ hao tự nhiên, không mất thêm vì va chạm.
  assert.ok(Math.abs(spinBeforeA - a.spin - decay) < 1e-6, 'miễn thương: không mất thêm đà');
  assert.ok(Math.abs(spinBeforeB - b.spin - decay) < 1e-6, 'miễn thương: không mất thêm đà');
  assert.ok(Math.hypot(b.x - a.x, b.y - a.y) >= 2 * TOP_RADIUS);

  // Hết khoảng miễn thương thì va chạm lại mới mất đà.
  a.x = -200; a.y = 0; b.x = 200; b.y = 0; a.vx = 0; a.vy = 0; b.vx = 0; b.vy = 0;
  stepWorld(tops, arena, HIT_GRACE + 0.05, rng);
  a.x = -26; a.y = 0; b.x = 26; b.y = 0; a.vx = 300; a.vy = 0; b.vx = -300; b.vy = 0;
  const afterGraceA = a.spin;
  stepWorld(tops, arena, 0.01, rng);
  assert.ok(afterGraceA - a.spin > decay + 1e-6, 'hết miễn thương thì mất đà vì va chạm');

  // Cho cooldown hết hạn rồi va chạm lại thì event hit xuất hiện.
  a.x = -200;
  a.y = 0;
  b.x = 200;
  b.y = 0;
  a.vx = 0;
  a.vy = 0;
  b.vx = 0;
  b.vy = 0;
  assert.equal(stepWorld(tops, arena, HIT_PAIR_COOLDOWN, rng).length, 0);
  a.x = -26;
  a.y = 0;
  b.x = 26;
  b.y = 0;
  a.vx = 300;
  a.vy = 0;
  b.vx = -300;
  b.vy = 0;
  const thirdEvents = stepWorld(tops, arena, 0.001, rng);
  assert.ok(
    thirdEvents.some(
      (event) => event.type === 'hit' && event.a === 11 && event.b === 12,
    ),
  );
}

// 7. Khiên chặn mất đà do hit và giảm lực hất nhận vào top có khiên.
{
  const arena = { cx: 0, cy: 0, r: ARENA.r };
  const rng = makeRng(777);
  const shielded = makeTop(21, {
    x: -26,
    y: 0,
    vx: 300,
    vy: 0,
    spin: 80,
    shield: SHIELD_SECONDS,
    wobbleT: 0,
  });
  const other = makeTop(22, {
    x: 26,
    y: 0,
    vx: -300,
    vy: 0,
    spin: 80,
    wobbleT: 0,
  });
  const events = stepWorld([shielded, other], arena, 0.01, rng);
  const decay = SPIN_DECAY * 0.01;

  assert.ok(shielded.shield > 0);
  assert.ok(Math.abs(shielded.spin - (80 - decay)) < 1e-9);
  assert.ok(other.spin < 80 - decay);
  const changeShielded = Math.hypot(shielded.vx - 300, shielded.vy);
  const changeOther = Math.hypot(other.vx + 300, other.vy);
  assert.ok(
    changeShielded < changeOther,
    `thay đổi vận tốc khiên ${changeShielded}, không khiên ${changeOther}`,
  );
  assert.equal(events.filter((event) => event.type === 'hit').length, 1);
}

// 8. applyDash chọn đối thủ sống gần nhất, đặt tốc độ/khối lượng/đà đúng.
{
  const lonely = makeTop(1, { x: 10, y: 20, vx: 3, vy: 4, spin: 50 });
  const deadNeighbor = makeTop(2, { x: 12, y: 20, alive: false });
  const lonelyBefore = cloneTop(lonely);
  assert.equal(nearestAlive(lonely, [lonely, deadNeighbor]), null);
  assert.equal(applyDash(lonely, [lonely, deadNeighbor]), null);
  assert.deepEqual(lonely, lonelyBefore);

  const deadQuery = makeTop(3, { x: 0, y: 0, alive: false });
  assert.equal(nearestAlive(deadQuery, [deadQuery, lonely]), null);

  const dasher = makeTop(10, { x: 100, y: 100, vx: -50, vy: 70, spin: 20 });
  const ignoredDead = makeTop(11, { x: 110, y: 100, alive: false });
  const near = makeTop(12, { x: 130, y: 140 });
  const far = makeTop(13, { x: 500, y: 500 });
  const dashEvent = applyDash(dasher, [dasher, ignoredDead, near, far]);
  assert.deepEqual(dashEvent, {
    type: 'dash',
    id: 10,
    userId: 'user-10',
    x: 100,
    y: 100,
  });
  assert.ok(Math.abs(dasher.vx - DASH_SPEED * 0.6) < 1e-9);
  assert.ok(Math.abs(dasher.vy - DASH_SPEED * 0.8) < 1e-9);
  assert.ok(Math.abs(Math.hypot(dasher.vx, dasher.vy) - DASH_SPEED) < 1e-9);
  assert.equal(dasher.massBoost, DASH_SECONDS);
  assert.equal(dasher.mass, TOP_MASS * DASH_MASS_MULT);
  assert.equal(dasher.spin, 20 - DASH_SPIN_COST);

  const lowSpin = makeTop(14, { x: 0, y: 0, spin: 5 });
  const lowTarget = makeTop(15, { x: 30, y: 40 });
  const lowEvent = applyDash(lowSpin, [lowSpin, lowTarget]);
  assert.ok(lowEvent);
  assert.equal(lowSpin.spin, 1);

  const colocated = makeTop(16, { x: 200, y: 200, spin: 50 });
  const colocatedTarget = makeTop(17, { x: 200, y: 200 });
  const colocatedEvent = applyDash(colocated, [colocated, colocatedTarget]);
  assert.ok(colocatedEvent);
  assert.ok(Number.isFinite(colocated.vx) && Number.isFinite(colocated.vy));
  assert.ok(Math.abs(Math.hypot(colocated.vx, colocated.vy) - DASH_SPEED) < 1e-9);

  const deadCaster = makeTop(18, { x: 0, y: 0, spin: 50, alive: false });
  const liveTarget = makeTop(19, { x: 30, y: 0, spin: 40 });
  assert.equal(applyDash(deadCaster, [deadCaster, liveTarget]), null);
  assert.equal(deadCaster.spin, 50);
  assert.equal(deadCaster.massBoost, 0);
  assert.equal(liveTarget.spin, 40);
}

// 9. applyShockwave đẩy theo khoảng cách, bỏ qua người tung và top ngoài vòng.
{
  const caster = makeTop(30, { x: 0, y: 0, vx: 10, vy: -5, spin: 30 });
  const near = makeTop(31, { x: 40, y: 0, vx: 0, vy: 0, spin: 50 });
  const far = makeTop(32, {
    x: 0,
    y: 140,
    vx: 0,
    vy: 0,
    spin: 60,
    mass: TOP_MASS * DASH_MASS_MULT,
    shield: 3,
  });
  const outside = makeTop(33, {
    x: -SHOCKWAVE_RADIUS - 1,
    y: 0,
    vx: 3,
    vy: -4,
    spin: 70,
  });
  const dead = makeTop(34, { x: 10, y: 10, vx: 5, vy: 6, spin: 80 });
  dead.alive = false;
  const deadBefore = cloneTop(dead);

  const event = applyShockwave(caster, [caster, near, far, outside, dead]);
  const expectedFarImpulse = (700 * (1 - 140 / 160) * 0.4) / 1.6;
  assert.deepEqual(event, {
    type: 'shockwave',
    id: 30,
    userId: 'user-30',
    x: 0,
    y: 0,
    radius: SHOCKWAVE_RADIUS,
    hits: 2,
  });
  assert.ok(Math.abs(near.vx - 525) < 1e-9);
  assert.ok(Math.abs(far.vy - expectedFarImpulse) < 1e-9);
  assert.ok(near.vx > far.vy);
  assert.equal(caster.vx, 10);
  assert.equal(caster.vy, -5);
  assert.equal(caster.spin, 30 - SHOCKWAVE_SPIN_COST);
  assert.equal(near.spin, 50);
  assert.equal(far.spin, 60);
  assert.equal(outside.vx, 3);
  assert.equal(outside.vy, -4);
  assert.equal(outside.spin, 70);
  assert.deepEqual(dead, deadBefore);

  const weak = makeTop(40, { x: 100, y: 100, spin: 5 });
  const target = makeTop(41, { x: 150, y: 100 });
  const weakEvent = applyShockwave(weak, [weak, target]);
  assert.equal(weak.spin, 1);
  assert.equal(weakEvent.hits, 1);

  const zeroCaster = makeTop(50, { x: 0, y: 0, spin: 50 });
  const zeroTarget = makeTop(51, { x: 0, y: 0, vx: 0, vy: 0 });
  const zeroEvent = applyShockwave(zeroCaster, [zeroCaster, zeroTarget]);
  assert.equal(zeroEvent.hits, 1);
  assert.ok(Number.isFinite(zeroTarget.vx) && Number.isFinite(zeroTarget.vy));
  assert.ok(
    Math.abs(Math.hypot(zeroTarget.vx, zeroTarget.vy) - SHOCKWAVE_IMPULSE) < 1e-9,
  );

  const deadCaster = makeTop(60, { x: 0, y: 0, spin: 30, alive: false });
  const victim = makeTop(61, { x: 20, y: 0, vx: 0, vy: 0, spin: 50 });
  const victimBefore = cloneTop(victim);
  assert.equal(applyShockwave(deadCaster, [deadCaster, victim]), null);
  assert.equal(deadCaster.spin, 30);
  assert.deepEqual(victim, victimBefore);
}

// 10. Trùng vị trí không sinh NaN; 2000 bước ngẫu nhiên với 16 top luôn ổn định.
{
  const overlapArena = { ...ARENA };
  const overlapA = makeTop(90, {
    x: overlapArena.cx,
    y: overlapArena.cy,
    vx: 0,
    vy: 0,
    spin: 70,
  });
  const overlapB = makeTop(91, {
    x: overlapArena.cx,
    y: overlapArena.cy,
    vx: 0,
    vy: 0,
    spin: 90,
  });
  const overlapEvents = stepWorld(
    [overlapA, overlapB],
    overlapArena,
    0.01,
    makeRng(7),
  );
  const overlapDistance = Math.hypot(
    overlapB.x - overlapA.x,
    overlapB.y - overlapA.y,
  );
  assert.ok(overlapDistance >= 2 * TOP_RADIUS, `khoảng cách tách ${overlapDistance}`);
  assert.equal(overlapEvents.length, 0);
  for (const top of [overlapA, overlapB]) {
    assert.ok(Number.isFinite(top.x) && Number.isFinite(top.y));
    assert.ok(Number.isFinite(top.vx) && Number.isFinite(top.vy));
    assert.ok(Number.isFinite(top.spin));
  }

  // dt = 0 vẫn phải xử lý va chạm đúng khi hai top trùng đúng một điểm.
  const zeroA = makeTop(92, {
    x: overlapArena.cx,
    y: overlapArena.cy,
    vx: 200,
    vy: 0,
    spin: 60,
  });
  const zeroB = makeTop(93, {
    x: overlapArena.cx,
    y: overlapArena.cy,
    vx: -200,
    vy: 0,
    spin: 90,
  });
  const zeroEvents = stepWorld([zeroA, zeroB], overlapArena, 0, makeRng(8));
  const zeroDistance = Math.hypot(zeroB.x - zeroA.x, zeroB.y - zeroA.y);
  assert.ok(zeroDistance >= 2 * TOP_RADIUS, `khoảng cách tách ${zeroDistance}`);
  assert.equal(zeroEvents.length, 1);
  assert.equal(zeroEvents[0].type, 'hit');
  assert.ok(Number.isFinite(zeroEvents[0].x));
  assert.ok(Number.isFinite(zeroEvents[0].y));
  assert.ok(Number.isFinite(zeroEvents[0].power));

  const arena = { ...ARENA };
  const rng = makeRng(0x5eed1234);
  const tops = [];
  for (let id = 1; id <= 16; id++) {
    const angle = rng() * Math.PI * 2;
    const distance = Math.sqrt(rng()) * arena.r * 0.55;
    const speed = rng() * LAUNCH_SPEED;
    const velocityAngle = rng() * Math.PI * 2;
    tops.push(
      makeTop(id, {
        x: arena.cx + Math.cos(angle) * distance,
        y: arena.cy + Math.sin(angle) * distance,
        vx: Math.cos(velocityAngle) * speed,
        vy: Math.sin(velocityAngle) * speed,
        spin: SPIN_OVERCHARGE,
      }),
    );
  }
  for (let i = 0; i < tops.length; i += 4) {
    tops[i].giant = GIANT_SECONDS;
    tops[i + 1].magnet = MAGNET_SECONDS;
  }
  // Hai top đầu trùng vị trí để kiểm tra nhánh mẫu số khoảng cách bằng 0.
  tops[1].x = tops[0].x;
  tops[1].y = tops[0].y;
  tops[1].vx = -tops[0].vx;
  tops[1].vy = -tops[0].vy;

  const numericFields = [
    'id',
    'x',
    'y',
    'vx',
    'vy',
    'angle',
    'spin',
    'mass',
    'radius',
    'shield',
    'boost',
    'massBoost',
    'giant',
    'magnet',
    'cooldown',
    'likeSpent',
    'hue',
    'wobbleT',
  ];
  const speedLimit = MAX_SPEED_BOOST * 1.01;
  const dt = 1 / 60;
  let previousEvents = null;
  let sawHit = false;
  for (let stepIndex = 0; stepIndex < 2000; stepIndex++) {
    const events = stepWorld(tops, arena, dt, rng);
    assert.ok(Array.isArray(events));
    if (previousEvents) assert.notEqual(events, previousEvents);
    previousEvents = events;

    for (const top of tops) {
      for (const field of numericFields) {
        assert.ok(
          Number.isFinite(top[field]),
          `bước ${stepIndex}: ${field}=${top[field]}`,
        );
      }
      assert.equal(typeof top.alive, 'boolean');
      const speed = Math.hypot(top.vx, top.vy);
      assert.ok(
        speed <= speedLimit,
        `bước ${stepIndex}: tốc độ ${speed} vượt ${speedLimit}`,
      );
    }

    for (const event of events) {
      if (event.type === 'hit') {
        sawHit = true;
        assert.equal(typeof event.hard, 'boolean');
      }
      if ('x' in event) assert.ok(Number.isFinite(event.x));
      if ('y' in event) assert.ok(Number.isFinite(event.y));
      if ('power' in event) {
        assert.ok(Number.isFinite(event.power));
        assert.ok(event.power >= 0 && event.power <= 1);
      }
      if ('radius' in event) assert.ok(Number.isFinite(event.radius));
      if ('hits' in event) assert.ok(Number.isFinite(event.hits));
      if ('hue' in event) assert.ok(Number.isFinite(event.hue));
      if ('a' in event) assert.ok(Number.isFinite(event.a));
      if ('b' in event) assert.ok(Number.isFinite(event.b));
      if ('id' in event) assert.ok(Number.isFinite(event.id));
    }
  }
  assert.ok(sawHit, '2000 bước ngẫu nhiên phải có ít nhất một hit');
}

// 11. Tín dụng KO: va chạm đặt lastHitBy/lastHitT, bộ đếm giảm và event out mang by.
{
  const arena = { ...ARENA };
  const rng = makeRng(5150);
  const a = makeTop(51, {
    x: arena.cx - 26,
    y: arena.cy,
    vx: 300,
    vy: 0,
    spin: 80,
    wobbleT: 0,
  });
  const b = makeTop(52, {
    x: arena.cx + 26,
    y: arena.cy,
    vx: -300,
    vy: 0,
    spin: 80,
    wobbleT: 0,
  });
  const tops = [a, b];
  const firstEvents = stepWorld(tops, arena, 0.01, rng);
  assert.ok(firstEvents.some((event) => event.type === 'hit'));
  assert.equal(a.lastHitBy, b.id);
  assert.equal(b.lastHitBy, a.id);
  assert.equal(a.lastHitT, KO_CREDIT_SECONDS);
  assert.equal(b.lastHitT, KO_CREDIT_SECONDS);

  // Va chạm lại khi event hit bị cooldown chặn vẫn làm mới tín dụng KO.
  a.lastHitBy = 999;
  b.lastHitBy = 999;
  a.lastHitT = 0;
  b.lastHitT = 0;
  a.x = arena.cx - 26;
  a.y = arena.cy;
  b.x = arena.cx + 26;
  b.y = arena.cy;
  a.vx = 300;
  a.vy = 0;
  b.vx = -300;
  b.vy = 0;
  const cooldownEvents = stepWorld(tops, arena, 0.01, rng);
  assert.equal(cooldownEvents.filter((event) => event.type === 'hit').length, 0);
  assert.equal(a.lastHitBy, b.id);
  assert.equal(b.lastHitBy, a.id);
  assert.equal(a.lastHitT, KO_CREDIT_SECONDS);
  assert.equal(b.lastHitT, KO_CREDIT_SECONDS);

  // Bộ đếm giảm đều; hết KO_CREDIT_SECONDS thì xóa lastHitBy.
  const timerTop = makeTop(53, {
    x: arena.cx,
    y: arena.cy,
    vx: 0,
    vy: 0,
    spin: 20,
    wobbleT: 0,
    lastHitBy: 51,
    lastHitT: KO_CREDIT_SECONDS,
  });
  const creditStep = KO_CREDIT_SECONDS / 6;
  for (let i = 0; i < 5; i++) {
    stepWorld([timerTop], arena, creditStep, makeRng(i + 1));
    assert.ok(timerTop.lastHitT > 0);
    assert.equal(timerTop.lastHitBy, 51);
  }
  stepWorld([timerTop], arena, creditStep, makeRng(7));
  assert.equal(timerTop.lastHitT, 0);
  assert.equal(timerTop.lastHitBy, null);

  // Hết đà ngay sau cú đánh (trong thời gian tín dụng): by là id người đánh.
  b.x = arena.cx;
  b.y = arena.cy;
  b.vx = 0;
  b.vy = 0;
  b.spin = 0.01;
  const ringEvents = stepWorld([b], arena, 0.1, rng);
  const ringOut = ringEvents.find((event) => event.type === 'out');
  assert.ok(ringOut);
  assert.equal(ringOut.reason, 'spin');
  assert.equal(ringOut.by, a.id);

  // Cùng tình huống nhưng tín dụng đã hết hạn: by là null.
  const expired = makeTop(54, {
    x: arena.cx,
    y: arena.cy,
    vx: 0,
    vy: 0,
    spin: 20,
    wobbleT: 0,
    lastHitBy: a.id,
    lastHitT: KO_CREDIT_SECONDS,
  });
  for (let i = 0; i < 6; i++) {
    stepWorld([expired], arena, creditStep, makeRng(i + 10));
  }
  assert.equal(expired.lastHitT, 0);
  assert.equal(expired.lastHitBy, null);
  expired.x = arena.cx;
  expired.y = arena.cy;
  expired.vx = 0;
  expired.vy = 0;
  expired.spin = 0.01;
  const expiredEvents = stepWorld([expired], arena, 0.1, rng);
  const expiredOut = expiredEvents.find((event) => event.type === 'out');
  assert.ok(expiredOut);
  assert.equal(expiredOut.reason, 'spin');
  assert.equal(expiredOut.by, null);

  // Hết đà trong thời gian tín dụng cũng được tính cho người đánh (đã kiểm ở trên); ở đây kiểm thêm bộ đếm không âm.
  const spinOutTop = makeTop(55, {
    x: arena.cx,
    y: arena.cy,
    vx: 0,
    vy: 0,
    spin: 0.01,
    wobbleT: 0,
    lastHitBy: a.id,
    lastHitT: KO_CREDIT_SECONDS,
  });
  const spinEvents = stepWorld([spinOutTop], arena, 0.1, rng);
  const spinOut = spinEvents.find((event) => event.type === 'out');
  assert.ok(spinOut);
  assert.equal(spinOut.reason, 'spin');
  assert.equal(spinOut.by, a.id);
}

// 12. giant tăng khối lượng; giant/magnet đếm lùi theo dt.
{
  const arena = { ...ARENA };
  const top = makeTop(101, {
    x: arena.cx, y: arena.cy, vx: 0, vy: 0, spin: 80, wobbleT: 0,
    giant: GIANT_SECONDS, magnet: MAGNET_SECONDS,
  });
  stepWorld([top], arena, 0.5, makeRng(12));
  assert.ok(Math.abs(top.giant - (GIANT_SECONDS - 0.5)) < 1e-9);
  assert.ok(Math.abs(top.magnet - (MAGNET_SECONDS - 0.5)) < 1e-9);
  assert.ok(Math.abs(top.mass - TOP_MASS * GIANT_MASS_MULT) < 1e-9);
}

// 13. punch kẹp 0.5..2 và nhân xung; mặc định mạnh hơn đàn hồi cũ.
{
  const soft = collideHeadOn(500, {}, {}, { punch: 0.5 });
  const normal = collideHeadOn(500);
  const fierce = collideHeadOn(500, {}, {}, { punch: 2 });
  const sep = (result) => result.b.vx - result.a.vx;
  assert.ok(sep(soft) < sep(normal) && sep(normal) < sep(fierce));
  assert.ok(sep(normal) > RESTITUTION * 500);
  assert.ok(Math.abs(sep(collideHeadOn(500, {}, {}, { punch: -5 })) - sep(soft)) < 1e-9);
  assert.ok(Math.abs(sep(collideHeadOn(500, {}, {}, { punch: 99 })) - sep(fierce)) < 1e-9);
}

// 14. hit nhẹ dưới HIT_MIN_SPEED không có punch/kick, bounce đúng RESTITUTION.
{
  const below = HIT_MIN_SPEED / 2;
  const result = collideHeadOn(below, {}, {}, { punch: 2 });
  assert.equal(result.events.length, 0);
  const separation = result.b.vx - result.a.vx;
  assert.ok(Math.abs(separation - RESTITUTION * below) < 1e-9);
}

// 15. Event hit báo hard đúng ngưỡng HARD_HIT_SPEED (150 px/s và 600 px/s).
{
  const lightHit = collideHeadOn(150)
    .events.find((event) => event.type === 'hit');
  const heavyHit = collideHeadOn(600)
    .events.find((event) => event.type === 'hit');
  assert.ok(lightHit && heavyHit);
  assert.ok(150 >= HIT_MIN_SPEED && 150 < HARD_HIT_SPEED);
  assert.equal(lightHit.hard, false);
  assert.equal(heavyHit.hard, true);
}

// 16. Trong cú đánh mạnh, top có khiên nhận thay đổi vận tốc nhỏ hơn.
{
  const shielded = collideHeadOn(600, { shield: SHIELD_SECONDS });
  const unshielded = collideHeadOn(600);
  const shieldedDelta = Math.abs(shielded.a.vx - shielded.half);
  const unshieldedDelta = Math.abs(unshielded.a.vx - unshielded.half);
  assert.ok(shieldedDelta < unshieldedDelta);
}

// 17. Top khổng lồ bị hất ngược ít hơn top thường trong va chạm đối đầu.
{
  const result = collideHeadOn(500, { giant: GIANT_SECONDS });
  const giantDelta = Math.abs(result.a.vx - result.half);
  const normalDelta = Math.abs(result.b.vx + result.half);
  assert.ok(giantDelta < normalDelta);
}