import * as THREE from 'three';

// Bộ sinh Texture Procedural bằng HTML5 Canvas 2D (chỉ kích hoạt trên trình duyệt có HTMLCanvasElement;
// môi trường Node test trả về null để giữ nguyên tốc độ và tương thích 100% với các bài test).
const _cache = new Map();
let _totalBuildMs = 0;

export function getAllCachedTextures() {
  // Đảm bảo cả vòng cổ ngữ cảnh báo đỏ (#ff3300 của Thiên thạch / Rồng) được tạo sẵn trước khi nạp GPU
  getRuneCircleTexture('#ff3300');
  return Array.from(_cache.values());
}

export function getTextureBuildTimeMs() {
  return +_totalBuildMs.toFixed(2);
}

function storeCached(key, tex, t0) {
  if (typeof performance !== 'undefined' && typeof t0 === 'number') {
    _totalBuildMs += Math.max(0, performance.now() - t0);
  }
  _cache.set(key, tex);
  return tex;
}

function canUseCanvas() {
  return typeof HTMLCanvasElement !== 'undefined' && typeof document !== 'undefined';
}

function makeCanvas(w, h) {
  if (!canUseCanvas()) return null;
  const c = document.createElement('canvas');
  if (!(c instanceof HTMLCanvasElement)) return null;
  c.width = w;
  c.height = h;
  return c;
}

// Hàm băm giả ngẫu nhiên tất định giúp vân đá tự nhiên và đồng nhất
function hash2(x, y, seed = 1) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Vân sàn đá cổ hầm ngục (Flagstone / Carved Dungeon Tile)
 */
export function getStoneFloorTexture(variant = 0) {
  const key = `floor_${variant}`;
  if (_cache.has(key)) return _cache.get(key);
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const ctx = c.getContext('2d');

  // Nền đá gốc
  const baseTone = variant === 0 ? [84, 93, 110] : [70, 78, 94];
  ctx.fillStyle = `rgb(${baseTone[0]}, ${baseTone[1]}, ${baseTone[2]})`;
  ctx.fillRect(0, 0, 512, 512);

  // Hạt vân đá tự nhiên (Granite noise)
  for (let y = 0; y < 512; y += 4) {
    for (let x = 0; x < 512; x += 4) {
      const r = hash2(x, y, variant + 10);
      const d = Math.floor((r - 0.5) * 26);
      ctx.fillStyle = `rgb(${baseTone[0] + d}, ${baseTone[1] + d}, ${baseTone[2] + d})`;
      ctx.fillRect(x, y, 4, 4);
    }
  }

  // Chia ô phiến đá 2x2 với mạch vữa chìm và cạnh vát sáng/tối
  const slabs = [
    [6, 6, 244, 244],
    [260, 6, 246, 244],
    [6, 260, 244, 246],
    [260, 260, 246, 246]
  ];

  // Rãnh vữa tối
  ctx.fillStyle = 'rgba(18, 22, 30, 0.85)';
  ctx.fillRect(0, 0, 512, 6);
  ctx.fillRect(0, 250, 512, 10);
  ctx.fillRect(0, 506, 512, 6);
  ctx.fillRect(0, 0, 6, 512);
  ctx.fillRect(250, 0, 10, 512);
  ctx.fillRect(506, 0, 6, 512);

  slabs.forEach(([sx, sy, sw, sh], idx) => {
    // Sắc độ riêng từng phiến
    const tint = (hash2(idx, variant, 3) - 0.5) * 14;
    ctx.fillStyle = tint > 0 ? `rgba(210, 225, 255, ${tint / 180})` : `rgba(10, 14, 22, ${-tint / 150})`;
    ctx.fillRect(sx, sy, sw, sh);

    // Viền vát sáng cạnh trên/trái
    ctx.strokeStyle = 'rgba(200, 215, 240, 0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx + 2, sy + sh - 2);
    ctx.lineTo(sx + 2, sy + 2);
    ctx.lineTo(sx + sw - 2, sy + 2);
    ctx.stroke();

    // Viền vát tối cạnh dưới/phải
    ctx.strokeStyle = 'rgba(15, 18, 26, 0.45)';
    ctx.beginPath();
    ctx.moveTo(sx + sw - 2, sy + 2);
    ctx.lineTo(sx + sw - 2, sy + sh - 2);
    ctx.lineTo(sx + 2, sy + sh - 2);
    ctx.stroke();

    // Hoa văn khắc chìm góc phiến đá
    ctx.strokeStyle = 'rgba(30, 36, 48, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx + 14, sy + 14, sw - 28, sh - 28);
  });

  // Vết nứt thời gian nhẹ
  ctx.strokeStyle = 'rgba(20, 24, 32, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, 80);
  ctx.lineTo(95, 115);
  ctx.lineTo(82, 150);
  ctx.moveTo(340, 310);
  ctx.lineTo(390, 355);
  ctx.lineTo(420, 345);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return storeCached(key, tex, t0);
}

/**
 * Bump map độ nổi cho sàn và tường đá
 */
export function getStoneBumpTexture() {
  const key = 'stone_bump';
  if (_cache.has(key)) return _cache.get(key);
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const v = Math.floor(100 + hash2(x, y, 99) * 55);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  ctx.fillStyle = '#202020';
  ctx.fillRect(0, 0, 256, 4);
  ctx.fillRect(0, 124, 256, 6);
  ctx.fillRect(0, 0, 4, 256);
  ctx.fillRect(124, 0, 6, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return storeCached(key, tex, t0);
}

/**
 * Vân tường gạch đá pháo đài cổ (Fortress Ashlar Stone Wall)
 */
export function getStoneWallTexture() {
  const key = 'stone_wall';
  if (_cache.has(key)) return _cache.get(key);
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#4f5768';
  ctx.fillRect(0, 0, 512, 512);

  // Nhiễu hạt đá
  for (let y = 0; y < 512; y += 4) {
    for (let x = 0; x < 512; x += 4) {
      const r = hash2(x, y, 42);
      const v = Math.floor((r - 0.5) * 28);
      ctx.fillStyle = `rgb(${84 + v}, ${92 + v}, ${110 + v})`;
      ctx.fillRect(x, y, 4, 4);
    }
  }

  // 4 hàng gạch đá xếp so le
  const rows = 4;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    ctx.fillStyle = 'rgba(18, 22, 30, 0.85)';
    ctx.fillRect(0, y, 512, 7);

    const cols = 2;
    const colW = 512 / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let k = -1; k <= cols; k++) {
      const x = k * colW + offset;
      ctx.fillStyle = 'rgba(18, 22, 30, 0.85)';
      ctx.fillRect(x, y, 7, rowH);

      // Cạnh sáng trên viên đá
      ctx.fillStyle = 'rgba(210, 225, 250, 0.16)';
      ctx.fillRect(x + 7, y + 7, colW - 14, 5);
      // Cạnh tối dưới viên đá
      ctx.fillStyle = 'rgba(15, 18, 25, 0.35)';
      ctx.fillRect(x + 7, y + rowH - 10, colW - 14, 5);
    }
  }

  // Lớp rêu phong & bóng tối chân tường (Ambient Occlusion chân tường)
  const grad = ctx.createLinearGradient(0, 360, 0, 512);
  grad.addColorStop(0, 'rgba(16, 20, 28, 0)');
  grad.addColorStop(1, 'rgba(12, 16, 22, 0.65)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 360, 512, 152);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return storeCached(key, tex, t0);
}

/**
 * Vân vòng cổ ngữ ma thuật (Arcane Rune Sigil) cho Cổng Thoát, Lốc Kiếm, Cảnh Báo Boss
 */
export function getRuneCircleTexture(hexColor = '#00d9ff') {
  const key = `rune_circle_${hexColor}`;
  if (_cache.has(key)) return _cache.get(key);
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const cx = 256;
  const cy = 256;

  ctx.clearRect(0, 0, 512, 512);

  // Hào quang nền mờ dần từ tâm
  const radGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 248);
  radGrad.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
  radGrad.addColorStop(0.55, hexColor + '44');
  radGrad.addColorStop(0.88, hexColor + 'aa');
  radGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = radGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 248, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = hexColor;
  ctx.shadowBlur = 12;

  // Vòng tròn kép ngoài
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 198, 0, Math.PI * 2);
  ctx.stroke();

  // Ngôi sao 8 đỉnh cổ ngữ (Octagram)
  ctx.lineWidth = 2.5;
  for (let offset = 0; offset < 2; offset++) {
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + (offset * Math.PI) / 4;
      const x = cx + Math.cos(a) * 196;
      const y = cy + Math.sin(a) * 196;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Ký tự cổ ngữ quanh vành
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 215, cy + Math.sin(a) * 215);
    ctx.rotate(a + Math.PI / 2);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(0, 8);
    ctx.lineTo(6, -4);
    ctx.moveTo(-5, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return storeCached(key, tex, t0);
}

/**
 * Vân xoáy cổng dịch chuyển (Arcane Portal Vortex)
 */
export function getPortalVortexTexture() {
  const key = 'portal_vortex';
  if (_cache.has(key)) return _cache.get(key);
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const cx = 256;
  const cy = 256;

  const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 245);
  g.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.25, 'rgba(180, 245, 255, 0.92)');
  g.addColorStop(0.65, 'rgba(40, 170, 255, 0.72)');
  g.addColorStop(0.92, 'rgba(10, 80, 200, 0.35)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 245, 0, Math.PI * 2);
  ctx.fill();

  // Các nhánh xoắn ốc năng lượng
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 4;
  for (let arm = 0; arm < 6; arm++) {
    const baseAngle = (arm / 6) * Math.PI * 2;
    ctx.beginPath();
    for (let t = 0; t <= 1; t += 0.025) {
      const r = t * 225;
      const a = baseAngle + t * 4.2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Vòng cổ ngữ viền ngoài
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 222, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return storeCached(key, tex, t0);
}

/**
 * Vân lưỡi kiếm khí (Crescent Blade Slash Wave)
 */
export function getSlashWaveTexture() {
  const key = 'slash_wave';
  if (_cache.has(key)) return _cache.get(key);
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const c = makeCanvas(256, 128);
  if (!c) return null;
  const ctx = c.getContext('2d');

  // Gradient dọc theo độ dày lưỡi kiếm (từ trong ra mép ngoài sắc bén)
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  g.addColorStop(0.35, 'rgba(255, 255, 255, 0.25)');
  g.addColorStop(0.78, 'rgba(255, 255, 255, 0.95)');
  g.addColorStop(0.94, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  // Mờ dần ở hai đầu cung chém
  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, 256, 0);
  hGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
  hGrad.addColorStop(0.18, 'rgba(0, 0, 0, 0.85)');
  hGrad.addColorStop(0.75, 'rgba(0, 0, 0, 1.0)');
  hGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, 256, 128);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return storeCached(key, tex, t0);
}

/**
 * Đốm sáng mềm (Soft Radial Glow) cho hạt bụi phép thuật, hào quang đuốc
 */
export function getSoftGlowTexture() {
  const key = 'soft_glow';
  if (_cache.has(key)) return _cache.get(key);
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const c = makeCanvas(128, 128);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.3, 'rgba(255, 240, 200, 0.75)');
  g.addColorStop(0.7, 'rgba(255, 190, 110, 0.22)');
  g.addColorStop(1, 'rgba(255, 160, 80, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return storeCached(key, tex, t0);
}

