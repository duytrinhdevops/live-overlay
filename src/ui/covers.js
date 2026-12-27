export const COVER_KEYS = ['team-battle', 'marble-race', 'tower-defense', 'spinning-top', 'dungeon', 'temple', 'bar'];

const TAU = Math.PI * 2;

function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function fillEllipse(ctx, x, y, rx, ry, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSoldier(ctx, x, y, radius, color, facing) {
  fillEllipse(ctx, x + 1, y + radius * 0.9, radius * 1.2, radius * 0.48, 'rgba(0, 0, 0, 0.34)');
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#d9d5e8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + facing * radius * 0.95, y + radius * 1.05);
  ctx.lineTo(x + facing * radius * 0.95, y - radius * 1.7);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + facing * radius * 0.95, y - radius * 1.7);
  ctx.lineTo(x + facing * (radius * 0.95 + 9), y - radius * 1.38);
  ctx.lineTo(x + facing * radius * 0.95, y - radius * 1.05);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(8, 7, 18, 0.74)';
  ctx.lineWidth = 1.8;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f2d2b5';
  ctx.beginPath();
  ctx.arc(x, y - radius * 0.56, radius * 0.52, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y - radius * 0.64, radius * 0.5, Math.PI, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#181420';
  ctx.beginPath();
  ctx.arc(x + facing * radius * 0.18, y - radius * 0.56, 1.1, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTeamBattle(ctx) {
  // Trời tím phía trên rồi chuyển dần vào nền tối.
  const sky = ctx.createLinearGradient(0, 0, 0, 170);
  sky.addColorStop(0, 'rgba(87, 42, 148, 0.92)');
  sky.addColorStop(0.55, 'rgba(44, 24, 92, 0.5)');
  sky.addColorStop(1, 'rgba(11, 11, 16, 0)');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 480, 170);

  // Sao dùng hạt giống cố định để ảnh luôn giống nhau.
  const starRng = makeRng(19);
  ctx.fillStyle = 'rgba(230, 222, 255, 0.62)';
  for (let i = 0; i < 18; i++) {
    const x = 4 + starRng() * 472;
    const y = 4 + starRng() * 142;
    const radius = 0.8 + starRng() * 1.4;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.closePath();
    ctx.fill();
  }

  // Sân cỏ nghiêng tạo cảm giác nhìn từ trên xuống.
  const grass = ctx.createLinearGradient(0, 140, 0, 270);
  grass.addColorStop(0, '#1f7043');
  grass.addColorStop(1, '#0e3828');
  ctx.fillStyle = grass;
  ctx.beginPath();
  ctx.moveTo(0, 166);
  ctx.lineTo(480, 128);
  ctx.lineTo(480, 270);
  ctx.lineTo(0, 270);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 255, 185, 0.3)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const bladeRng = makeRng(101);
  ctx.save();
  ctx.strokeStyle = 'rgba(126, 213, 151, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 46; i++) {
    const x = 8 + bladeRng() * 464;
    const y = 174 + bladeRng() * 86;
    const length = 5 + bladeRng() * 9;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y - length);
  }
  ctx.stroke();
  ctx.restore();

  // Đường đá xám chạy dọc chính giữa.
  const road = ctx.createLinearGradient(0, 160, 0, 270);
  road.addColorStop(0, '#626777');
  road.addColorStop(1, '#303442');
  ctx.fillStyle = road;
  ctx.beginPath();
  ctx.moveTo(229, 161);
  ctx.lineTo(251, 161);
  ctx.lineTo(285, 270);
  ctx.lineTo(195, 270);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(205, 210, 228, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(14, 17, 27, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let row = 0; row < 5; row++) {
    const y = 178 + row * 17;
    const half = 7 + ((y - 161) / 109) * 38;
    ctx.moveTo(240 - half, y);
    ctx.lineTo(240 + half, y + 3);
  }
  ctx.stroke();

  drawCastle(ctx, 96, 210, '#fe2c55');
  drawCastle(ctx, 384, 210, '#25f4ee');
  drawSoldier(ctx, 188, 206, 9, '#fe2c55', 1);
  drawSoldier(ctx, 204, 231, 8, '#fe2c55', 1);
  drawSoldier(ctx, 292, 206, 9, '#25f4ee', -1);
  drawSoldier(ctx, 276, 231, 8, '#25f4ee', -1);
  drawCrown(ctx, 240, 31);
  drawRim(ctx, 'rgba(254, 44, 85, 0.58)', 'rgba(37, 244, 238, 0.58)');
}

const MARBLE_COLORS = ['#ff4d5f', '#25f4ee', '#f2b630', '#a855f7', '#36d66b'];

function drawMarbleTrack(ctx, startY) {
  const rise = 58;
  const thickness = 34;
  const topEnd = startY + rise;
  const bottomStart = startY + thickness;
  const bottomEnd = topEnd + thickness;
  const ramp = ctx.createLinearGradient(0, startY, 0, bottomEnd);
  ramp.addColorStop(0, '#596073');
  ramp.addColorStop(0.5, '#373c4e');
  ramp.addColorStop(1, '#242838');
  ctx.fillStyle = ramp;
  ctx.beginPath();
  ctx.moveTo(-12, startY);
  ctx.lineTo(492, topEnd);
  ctx.lineTo(492, bottomEnd);
  ctx.lineTo(-12, bottomStart);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(183, 194, 220, 0.48)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(11, 13, 22, 0.24)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-10, startY + thickness * 0.5);
  ctx.lineTo(490, topEnd + thickness * 0.5);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(215, 224, 247, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-10, startY + 4);
  ctx.lineTo(490, topEnd + 4);
  ctx.moveTo(-10, bottomStart - 4);
  ctx.lineTo(490, bottomEnd - 4);
  ctx.stroke();

  // Vạch ngang mờ giúp đường dốc có nhịp và chiều sâu.
  ctx.strokeStyle = 'rgba(205, 215, 242, 0.16)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let x = 8; x < 490; x += 36) {
    const shift = ((x + 12) / 504) * rise;
    ctx.moveTo(x, startY + shift + 5);
    ctx.lineTo(x + 2, startY + shift + thickness - 5);
  }
  ctx.stroke();
}

function trackY(startY, x) {
  return startY + ((x + 12) / 504) * 58 + 17;
}

function drawMarble(ctx, x, y, radius, color) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - radius * 2.6, y - 7);
  ctx.lineTo(x - radius * 0.85, y - 2.5);
  ctx.stroke();

  ctx.fillStyle = 'rgba(4, 6, 12, 0.42)';
  ctx.beginPath();
  ctx.arc(x + 2, y + 3, radius, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.64)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Điểm sáng trắng nhỏ tạo cảm giác bi thủy tinh.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.arc(x - radius * 0.34, y - radius * 0.38, radius * 0.27, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMarbleRace(ctx) {
  drawMarbleTrack(ctx, 8);
  drawMarbleTrack(ctx, 68);
  drawMarbleTrack(ctx, 128);

  drawMarble(ctx, 58, trackY(8, 58), 11, MARBLE_COLORS[0]);
  drawMarble(ctx, 152, trackY(8, 152), 12, MARBLE_COLORS[1]);
  drawMarble(ctx, 246, trackY(8, 246), 11, MARBLE_COLORS[2]);
  drawMarble(ctx, 350, trackY(8, 350), 12, MARBLE_COLORS[3]);
  drawMarble(ctx, 76, trackY(68, 76), 12, MARBLE_COLORS[4]);
  drawMarble(ctx, 182, trackY(68, 182), 11, MARBLE_COLORS[0]);
  drawMarble(ctx, 288, trackY(68, 288), 12, MARBLE_COLORS[1]);
  drawMarble(ctx, 396, trackY(68, 396), 11, MARBLE_COLORS[2]);
  drawMarble(ctx, 42, trackY(128, 42), 11, MARBLE_COLORS[3]);
  drawMarble(ctx, 132, trackY(128, 132), 12, MARBLE_COLORS[2]);
  drawMarble(ctx, 232, trackY(128, 232), 11, MARBLE_COLORS[4]);
  drawMarble(ctx, 344, trackY(128, 344), 12, MARBLE_COLORS[0]);
  drawMarble(ctx, 428, trackY(128, 428), 10, MARBLE_COLORS[1]);

  // Vạch đích kẻ ô ở phía dưới.
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 20; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f2f5ff' : '#10131f';
      ctx.fillRect(col * 24, 236 + row * 14, 24, 14);
    }
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 236, 478, 28);
  drawRim(ctx, 'rgba(242, 182, 48, 0.58)', 'rgba(37, 244, 238, 0.58)');
}

function drawDefenseTower(ctx, x, y, radius, color, angle) {
  fillEllipse(ctx, x + 2, y + 4, radius + 5, radius * 0.7 + 3, 'rgba(0, 0, 0, 0.38)');
  ctx.save();
  ctx.fillStyle = '#171d2c';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#28344d';
  ctx.beginPath();
  ctx.arc(x, y, radius - 4, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 220, 255, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Nòng xoay theo hướng đường đi để trụ trông như đang phòng thủ.
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#0a0e18';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + dirX * (radius + 9), y + dirY * (radius + 9));
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + dirX * (radius + 10), y + dirY * (radius + 10));
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x + dirX * (radius + 9), y + dirY * (radius + 9), 3.5, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.arc(x, y, 1.8, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMonster(ctx, x, y, size, color, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  fillEllipse(ctx, 2, size * 0.68, size * 0.75, size * 0.35, 'rgba(0, 0, 0, 0.34)');

  ctx.fillStyle = '#e8e3f5';
  ctx.beginPath();
  ctx.moveTo(-size * 0.45, -size * 0.4);
  ctx.lineTo(-size * 0.6, -size * 0.9);
  ctx.lineTo(-size * 0.18, -size * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(size * 0.45, -size * 0.4);
  ctx.lineTo(size * 0.6, -size * 0.9);
  ctx.lineTo(size * 0.18, -size * 0.52);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = color;
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.strokeStyle = 'rgba(10, 10, 20, 0.82)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-size / 2, -size / 2, size, size);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-size * 0.31, -size * 0.18, size * 0.22, size * 0.22);
  ctx.fillRect(size * 0.09, -size * 0.18, size * 0.22, size * 0.22);
  ctx.fillStyle = '#15111f';
  ctx.fillRect(-size * 0.25, -size * 0.12, size * 0.1, size * 0.12);
  ctx.fillRect(size * 0.15, -size * 0.12, size * 0.1, size * 0.12);
  ctx.fillStyle = 'rgba(15, 12, 25, 0.68)';
  ctx.fillRect(-size * 0.22, size * 0.2, size * 0.44, size * 0.12);
  ctx.restore();
}

function drawDefenseBase(ctx) {
  const x = 438;
  const y = 128;
  fillEllipse(ctx, x, y + 42, 34, 9, 'rgba(0, 0, 0, 0.45)');

  const glow = ctx.createRadialGradient(x, y - 40, 2, x, y - 40, 42);
  glow.addColorStop(0, 'rgba(37, 244, 238, 0.42)');
  glow.addColorStop(1, 'rgba(37, 244, 238, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y - 40, 42, 0, TAU);
  ctx.closePath();
  ctx.fill();

  const body = ctx.createLinearGradient(x - 30, y - 20, x + 30, y + 40);
  body.addColorStop(0, '#3a486a');
  body.addColorStop(1, '#151c2e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(x - 29, y - 18);
  ctx.lineTo(x + 27, y - 18);
  ctx.lineTo(x + 34, y + 12);
  ctx.lineTo(x + 21, y + 40);
  ctx.lineTo(x - 21, y + 40);
  ctx.lineTo(x - 34, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#25f4ee';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Cửa căn cứ nối với cuối con đường.
  ctx.fillStyle = 'rgba(5, 10, 18, 0.86)';
  ctx.fillRect(x - 29, y - 12, 24, 28);
  ctx.strokeStyle = 'rgba(37, 244, 238, 0.45)';
  ctx.lineWidth = 1.3;
  ctx.strokeRect(x - 29, y - 12, 24, 28);
  ctx.strokeStyle = 'rgba(37, 244, 238, 0.24)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - 21, y - 10);
  ctx.lineTo(x - 21, y + 14);
  ctx.moveTo(x - 13, y - 10);
  ctx.lineTo(x - 13, y + 14);
  ctx.stroke();
  ctx.fillStyle = 'rgba(37, 244, 238, 0.34)';
  ctx.fillRect(x + 8, y + 2, 16, 10);
  ctx.strokeRect(x + 8, y + 2, 16, 10);

  const crystal = ctx.createLinearGradient(x - 16, y - 60, x + 17, y - 20);
  crystal.addColorStop(0, '#e1ffff');
  crystal.addColorStop(0.42, '#25f4ee');
  crystal.addColorStop(1, '#0f7280');
  ctx.fillStyle = crystal;
  ctx.beginPath();
  ctx.moveTo(x, y - 68);
  ctx.lineTo(x + 16, y - 44);
  ctx.lineTo(x + 8, y - 22);
  ctx.lineTo(x, y - 17);
  ctx.lineTo(x - 9, y - 22);
  ctx.lineTo(x - 16, y - 44);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(225, 255, 255, 0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - 64);
  ctx.lineTo(x + 8, y - 44);
  ctx.lineTo(x + 2, y - 27);
  ctx.lineTo(x - 4, y - 44);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fill();
}

function traceDefensePath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-12, 62);
  ctx.lineTo(88, 62);
  ctx.lineTo(88, 164);
  ctx.lineTo(174, 164);
  ctx.lineTo(174, 76);
  ctx.lineTo(262, 76);
  ctx.lineTo(262, 194);
  ctx.lineTo(354, 194);
  ctx.lineTo(354, 128);
  ctx.lineTo(408, 128);
}

function drawTowerDefense(ctx) {
  // Lưới ô vuông mờ làm nền cho bản đồ phòng thủ.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(130, 150, 200, 0.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 24; x < 480; x += 40) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 270);
  }
  for (let y = 22; y < 270; y += 40) {
    ctx.moveTo(0, y);
    ctx.lineTo(480, y);
  }
  ctx.stroke();

  // Con đường ngoằn ngoèo màu nâu nhạt có viền và lõi sáng.
  traceDefensePath(ctx);
  ctx.strokeStyle = 'rgba(6, 7, 12, 0.48)';
  ctx.lineWidth = 40;
  ctx.stroke();
  traceDefensePath(ctx);
  ctx.strokeStyle = '#6a503e';
  ctx.lineWidth = 34;
  ctx.stroke();
  traceDefensePath(ctx);
  ctx.strokeStyle = '#b88a62';
  ctx.lineWidth = 28;
  ctx.stroke();
  traceDefensePath(ctx);
  ctx.strokeStyle = 'rgba(240, 205, 164, 0.32)';
  ctx.lineWidth = 5;
  ctx.stroke();

  drawMonster(ctx, 34, 62, 15, MARBLE_COLORS[3], 0.08);
  drawMonster(ctx, 88, 120, 16, MARBLE_COLORS[2], Math.PI / 2);
  drawMonster(ctx, 136, 164, 15, MARBLE_COLORS[4], -0.04);
  drawMonster(ctx, 174, 112, 15, MARBLE_COLORS[0], Math.PI / 2);
  drawMonster(ctx, 220, 76, 16, MARBLE_COLORS[3], 0.06);
  drawMonster(ctx, 262, 158, 16, MARBLE_COLORS[2], Math.PI / 2);
  drawMonster(ctx, 310, 194, 15, MARBLE_COLORS[4], -0.04);
  drawMonster(ctx, 382, 128, 15, MARBLE_COLORS[0], 0.03);

  drawDefenseTower(ctx, 46, 105, 14, '#25f4ee', -Math.PI / 2);
  drawDefenseTower(ctx, 132, 103, 14, '#fe2c55', 2.45);
  drawDefenseTower(ctx, 218, 123, 14, '#25f4ee', 2.75);
  drawDefenseTower(ctx, 309, 132, 14, '#fe2c55', 0.4);
  drawDefenseTower(ctx, 380, 68, 14, '#25f4ee', 1.9);
  drawDefenseBase(ctx);
  drawRim(ctx, 'rgba(168, 85, 247, 0.55)', 'rgba(37, 244, 238, 0.62)');
}

function drawUnknown(ctx) {
  ctx.fillStyle = 'rgba(37, 244, 238, 0.14)';
  ctx.strokeStyle = 'rgba(37, 244, 238, 0.36)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(240, 135, 56, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

// Ảnh bìa Đấu trường con quay: sàn neon và hai con quay lao vào nhau.
function drawSpinningTop(ctx) {
  ctx.fillStyle = '#0b0b12';
  ctx.fillRect(0, 0, 480, 270);
  for (const [radius, color, width] of [[118, '#25f4ee', 6], [92, '#1b2a44', 26], [60, '#fe2c55', 2]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(240, 138, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const [x, y, color] of [[182, 126, '#25f4ee'], [298, 152, '#fe2c55']]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let k = 0; k <= 16; k += 1) {
      const angle = (k / 16) * Math.PI * 2;
      const r = k % 2 === 0 ? 52 : 34;
      if (k === 0) ctx.moveTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
      else ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
    }
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 4;
  for (let k = 0; k < 8; k += 1) {
    const angle = (k / 8) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.moveTo(240 + Math.cos(angle) * 14, 139 + Math.sin(angle) * 14);
    ctx.lineTo(240 + Math.cos(angle) * 30, 139 + Math.sin(angle) * 30);
    ctx.stroke();
  }
}

// Ảnh bìa vẽ sẵn (assets/covers). Hình vẽ bằng canvas bên dưới là bản dự phòng khi ảnh chưa nạp được.
const COVER_IMAGES = {
  'team-battle': new URL('../../assets/covers/team-battle.webp', import.meta.url).href,
  'marble-race': new URL('../../assets/covers/marble-race.webp', import.meta.url).href,
  'tower-defense': new URL('../../assets/covers/tower-defense.webp', import.meta.url).href,
  'spinning-top': new URL('../../assets/covers/spinning-top.webp', import.meta.url).href,
  dungeon: new URL('../../assets/covers/dungeon.webp', import.meta.url).href,
  temple: new URL('../../assets/covers/temple.webp', import.meta.url).href,
  bar: new URL('../../assets/covers/bar.webp', import.meta.url).href,
};

function loadCoverImage(canvas, key) {
  if (typeof Image !== 'function' || !Object.hasOwn(COVER_IMAGES, key)) return;
  const image = new Image();
  image.onload = () => {
    canvas.width = 960;
    canvas.height = 540;
    canvas.getContext('2d').drawImage(image, 0, 0, 960, 540);
  };
  image.src = COVER_IMAGES[key];
}

export function drawCover(canvas, key) {
  if (!canvas || typeof canvas.getContext !== 'function') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (canvas.width !== 480) canvas.width = 480;
  if (canvas.height !== 270) canvas.height = 270;

  ctx.save();
  ctx.globalAlpha = 1;
  drawBackground(ctx);
  if (key === 'team-battle') {
    drawTeamBattle(ctx);
  } else if (key === 'marble-race') {
    drawMarbleRace(ctx);
  } else if (key === 'spinning-top') {
    drawSpinningTop(ctx);
  } else if (key === 'tower-defense') {
    drawTowerDefense(ctx);
  } else if (key === 'dungeon') {
    drawLights(ctx, '#ffb020');
  } else if (key === 'temple') {
    drawLights(ctx, '#f4c150');
  } else if (key === 'bar') {
    drawLights(ctx, '#ff3fb0');
  } else {
    drawUnknown(ctx);
  }
  ctx.restore();
  loadCoverImage(canvas, key);
}

// Hình dự phòng khi ảnh bìa chưa nạp được: các đốm sáng theo màu của game.
function drawLights(ctx, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < 9; i++) {
    ctx.globalAlpha = 0.25 + (i % 3) * 0.2;
    ctx.beginPath();
    ctx.arc(40 + i * 50, 90 + ((i * 47) % 110), 14 + (i % 4) * 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawBackground(ctx) {
  const gradient = ctx.createLinearGradient(0, 0, 0, 270);
  gradient.addColorStop(0, '#0b0b10');
  gradient.addColorStop(1, '#1a1f33');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 480, 270);
}

function drawRim(ctx, startColor, endColor) {
  const gradient = ctx.createLinearGradient(0, 0, 480, 270);
  gradient.addColorStop(0, startColor);
  gradient.addColorStop(1, endColor);
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 468, 258);
  ctx.globalAlpha = 1;
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 476, 266);
  ctx.restore();
}

function drawCastleTower(ctx, centerX, topY, width, height, roofHeight, color) {
  const left = centerX - width / 2;
  const right = centerX + width / 2;
  ctx.fillStyle = '#2b243f';
  ctx.fillRect(left, topY, width, height);
  ctx.strokeStyle = 'rgba(8, 8, 18, 0.76)';
  ctx.lineWidth = 2;
  ctx.strokeRect(left, topY, width, height);
  // Mảng màu phe giúp nhận diện lâu đài.
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = color;
  ctx.fillRect(left + 2, topY + 2, width * 0.42, height - 4);
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.moveTo(left - 5, topY);
  ctx.lineTo(centerX, topY - roofHeight);
  ctx.lineTo(right + 5, topY);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(8, 8, 20, 0.78)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(left - 2, topY - 2);
  ctx.lineTo(centerX - 1, topY - roofHeight + 4);
  ctx.lineTo(centerX - 1, topY - 2);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.fill();

  ctx.fillStyle = 'rgba(9, 9, 18, 0.88)';
  ctx.fillRect(centerX - 3, topY + height * 0.38, 6, 11);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(centerX - 3, topY + height * 0.38, 6, 11);
}

function drawCastle(ctx, centerX, baseY, color) {
  ctx.save();
  ctx.translate(centerX, baseY);
  fillEllipse(ctx, 0, 8, 54, 11, 'rgba(0, 0, 0, 0.34)');
  drawCastleTower(ctx, 0, -126, 30, 116, 28, color);
  drawCastleTower(ctx, -31, -100, 25, 90, 24, color);
  drawCastleTower(ctx, 31, -100, 25, 90, 24, color);

  // Tường trước che chân tháp để ba tháp nổi lên rõ ràng.
  ctx.fillStyle = '#302943';
  ctx.fillRect(-40, -62, 80, 70);
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = color;
  ctx.fillRect(-38, -60, 76, 66);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(8, 8, 18, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-40, -36);
  ctx.lineTo(40, -36);
  ctx.moveTo(-40, -10);
  ctx.lineTo(40, -10);
  ctx.moveTo(-14, -62);
  ctx.lineTo(-14, 8);
  ctx.moveTo(16, -62);
  ctx.lineTo(16, 8);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-40, -62, 80, 70);

  ctx.fillStyle = '#3b3352';
  ctx.fillRect(-40, -70, 10, 10);
  ctx.fillRect(-15, -70, 10, 10);
  ctx.fillRect(15, -70, 10, 10);
  ctx.strokeStyle = 'rgba(8, 8, 18, 0.6)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-40, -70, 10, 10);
  ctx.strokeRect(-15, -70, 10, 10);
  ctx.strokeRect(15, -70, 10, 10);

  ctx.beginPath();
  ctx.moveTo(-10, 8);
  ctx.lineTo(-10, -26);
  ctx.arc(0, -26, 10, Math.PI, TAU);
  ctx.lineTo(10, 8);
  ctx.closePath();
  ctx.fillStyle = 'rgba(7, 7, 15, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.17)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(210, 215, 240, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-9, -18);
  ctx.lineTo(9, -18);
  ctx.moveTo(-9, -8);
  ctx.lineTo(9, -8);
  ctx.moveTo(0, -35);
  ctx.lineTo(0, 7);
  ctx.stroke();

  const crystalY = -166;
  ctx.beginPath();
  ctx.moveTo(0, crystalY - 11);
  ctx.lineTo(7, crystalY);
  ctx.lineTo(0, crystalY + 11);
  ctx.lineTo(-7, crystalY);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, crystalY - 8);
  ctx.lineTo(2.5, crystalY);
  ctx.lineTo(0, crystalY + 8);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.fill();
  ctx.restore();
}

function drawCrown(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#f2b630';
  ctx.strokeStyle = 'rgba(87, 49, 4, 0.78)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-18, 9);
  ctx.lineTo(-22, -9);
  ctx.lineTo(-9, 1);
  ctx.lineTo(0, -15);
  ctx.lineTo(9, 1);
  ctx.lineTo(22, -9);
  ctx.lineTo(18, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd95a';
  ctx.fillRect(-17, 5, 34, 6);
  ctx.strokeRect(-17, 5, 34, 6);
  ctx.fillStyle = '#fe2c55';
  ctx.beginPath();
  ctx.arc(-10, 8, 2.2, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#25f4ee';
  ctx.beginPath();
  ctx.arc(0, 8, 2.2, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(10, 8, 2.2, 0, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
