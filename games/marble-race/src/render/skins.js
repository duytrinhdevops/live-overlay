import * as THREE from 'three';

export const SKIN_COUNT = 8;

const TEXTURE_SIZE = 512;
const TAU = Math.PI * 2;

function randomFor(index) {
  let state = (Math.imul(index + 1, 2654435761) ^ 0x9e3779b9) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizeIndex(index) {
  if (typeof index !== 'number' || !Number.isFinite(index)) return 0;
  return ((Math.trunc(index) % SKIN_COUNT) + SKIN_COUNT) % SKIN_COUNT;
}

function drawWrappedLine(g, points, width, offsets) {
  for (const offset of offsets) {
    g.beginPath();
    g.moveTo(points[0][0] + offset, points[0][1]);
    for (let i = 1; i < points.length; i += 1) {
      g.lineTo(points[i][0] + offset, points[i][1]);
    }
    g.stroke();
  }
}

function drawWrappedStar(g, centerX, centerY, radius, width, innerRatio, rotation) {
  for (const offset of [-width, 0, width]) {
    g.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const angle = rotation + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? radius : radius * innerRatio;
      const x = centerX + offset + Math.cos(angle) * r;
      const y = centerY + Math.sin(angle) * r;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    g.fill();
  }
}

function drawCandy(g, width, height) {
  g.fillStyle = '#fff8f2';
  g.fillRect(0, 0, width, height);

  const period = width / 6;
  const slant = width * 0.55;
  g.strokeStyle = '#e5252a';
  g.lineWidth = width * 0.21;
  for (let i = -3; i < 10; i += 1) {
    const startX = i * period;
    g.beginPath();
    g.moveTo(startX, 0);
    g.lineTo(startX + slant, height);
    g.stroke();
  }

  g.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  g.lineWidth = width * 0.025;
  for (let i = -3; i < 10; i += 1) {
    const startX = i * period + period * 0.5;
    g.beginPath();
    g.moveTo(startX, 0);
    g.lineTo(startX + slant, height);
    g.stroke();
  }
}

function drawStarBlue(g, width, height, random) {
  const glow = g.createRadialGradient(width * 0.5, height * 0.45, 0, width * 0.5, height * 0.5, width * 0.7);
  glow.addColorStop(0, '#287dff');
  glow.addColorStop(0.55, '#1452cf');
  glow.addColorStop(1, '#082b7a');
  g.fillStyle = glow;
  g.fillRect(0, 0, width, height);

  g.fillStyle = '#ffffff';
  const centers = [0.1, 0.3, 0.52, 0.73, 0.91];
  for (let i = 0; i < centers.length; i += 1) {
    const r = width * (0.075 + random() * 0.018);
    drawWrappedStar(g, width * centers[i], height * (0.2 + random() * 0.6), r, width, 0.44, random() * TAU);
  }

  for (let i = 0; i < 28; i += 1) {
    const x = random() * width;
    const y = random() * height;
    const r = Math.max(1.2, width * (0.004 + random() * 0.004));
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    if (x < r) {
      g.beginPath();
      g.arc(x + width, y, r, 0, TAU);
      g.fill();
    } else if (x > width - r) {
      g.beginPath();
      g.arc(x - width, y, r, 0, TAU);
      g.fill();
    }
  }
}

function drawPurpleSwirl(g, width, height, random) {
  const background = g.createRadialGradient(width * 0.5, height * 0.5, 0, width * 0.5, height * 0.5, width * 0.72);
  background.addColorStop(0, '#8f43df');
  background.addColorStop(0.65, '#5b1fa6');
  background.addColorStop(1, '#2d0d63');
  g.fillStyle = background;
  g.fillRect(0, 0, width, height);

  for (let band = 0; band < 6; band += 1) {
    const baseY = height * ((band + 0.5) / 6);
    const phase = random() * TAU;
    const amplitude = height * (0.055 + random() * 0.025);
    g.strokeStyle = band % 2 === 0 ? 'rgba(246, 231, 255, 0.82)' : 'rgba(199, 154, 255, 0.7)';
    g.lineWidth = width * (0.035 + random() * 0.018);
    g.beginPath();
    for (let step = 0; step <= 32; step += 1) {
      const x = (step / 32) * width;
      const y = baseY + Math.sin((x / width) * TAU * 2 + phase + band) * amplitude;
      if (step === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }

  g.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  g.lineWidth = width * 0.012;
  for (let band = 0; band < 4; band += 1) {
    const baseY = height * ((band + 0.7) / 4.4);
    const phase = random() * TAU;
    g.beginPath();
    for (let step = 0; step <= 24; step += 1) {
      const x = (step / 24) * width;
      const y = baseY + Math.sin((x / width) * TAU * 3 + phase) * height * 0.045;
      if (step === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
}

function drawGalaxy(g, width, height, random) {
  const background = g.createRadialGradient(width * 0.5, height * 0.48, 0, width * 0.5, height * 0.5, width * 0.74);
  background.addColorStop(0, '#4a1b7a');
  background.addColorStop(0.42, '#24104f');
  background.addColorStop(1, '#09051e');
  g.fillStyle = background;
  g.fillRect(0, 0, width, height);

  const colors = [
    ['rgba(255, 81, 177, 0.22)', width * 0.13],
    ['rgba(77, 214, 255, 0.2)', width * 0.09],
    ['rgba(211, 111, 255, 0.24)', width * 0.07],
    ['rgba(68, 152, 255, 0.18)', width * 0.11],
  ];
  for (let i = 0; i < colors.length; i += 1) {
    const baseY = height * (0.24 + i * 0.17);
    const phase = random() * TAU;
    g.strokeStyle = colors[i][0];
    g.lineWidth = colors[i][1];
    g.beginPath();
    for (let step = 0; step <= 36; step += 1) {
      const x = (step / 36) * width;
      const y = baseY + Math.sin((x / width) * TAU + phase + i * 1.7) * height * 0.12
        + Math.sin((x / width) * TAU * 2 + i) * height * 0.035;
      if (step === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }

  for (let i = 0; i < 56; i += 1) {
    const x = random() * width;
    const y = random() * height;
    const r = Math.max(0.8, width * (0.0025 + random() * 0.0065));
    g.fillStyle = i % 5 === 0 ? '#a6ecff' : i % 3 === 0 ? '#ffd7f0' : '#ffffff';
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    if (x < r) {
      g.beginPath();
      g.arc(x + width, y, r, 0, TAU);
      g.fill();
    } else if (x > width - r) {
      g.beginPath();
      g.arc(x - width, y, r, 0, TAU);
      g.fill();
    }
  }
}

function drawGold(g, width, height, random) {
  const background = g.createRadialGradient(width * 0.5, height * 0.45, 0, width * 0.5, height * 0.5, width * 0.75);
  background.addColorStop(0, '#fff5a6');
  background.addColorStop(0.5, '#ffd43b');
  background.addColorStop(1, '#b87b08');
  g.fillStyle = background;
  g.fillRect(0, 0, width, height);

  for (let band = 0; band < 6; band += 1) {
    const baseY = height * ((band + 0.45) / 6);
    const phase = random() * TAU;
    g.strokeStyle = band % 2 === 0 ? 'rgba(255, 252, 218, 0.72)' : 'rgba(154, 91, 0, 0.3)';
    g.lineWidth = width * (0.032 + random() * 0.022);
    g.beginPath();
    for (let step = 0; step <= 30; step += 1) {
      const x = (step / 30) * width;
      const y = baseY + Math.sin((x / width) * TAU * 2 + phase) * height * 0.085;
      if (step === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }

  g.fillStyle = '#fffde7';
  for (let i = 0; i < 10; i += 1) {
    const x = width * (0.08 + random() * 0.84);
    const y = height * (0.12 + random() * 0.76);
    const radius = width * (0.02 + random() * 0.025);
    g.beginPath();
    g.moveTo(x - radius, y);
    g.lineTo(x - radius * 0.18, y - radius * 0.18);
    g.lineTo(x, y - radius);
    g.lineTo(x + radius * 0.18, y - radius * 0.18);
    g.lineTo(x + radius, y);
    g.lineTo(x + radius * 0.18, y + radius * 0.18);
    g.lineTo(x, y + radius);
    g.lineTo(x - radius * 0.18, y + radius * 0.18);
    g.closePath();
    g.fill();
  }
}

function drawIce(g, width, height, random) {
  const background = g.createRadialGradient(width * 0.5, height * 0.45, 0, width * 0.5, height * 0.5, width * 0.72);
  background.addColorStop(0, '#eaffff');
  background.addColorStop(0.5, '#9bd9f4');
  background.addColorStop(1, '#3e87bd');
  g.fillStyle = background;
  g.fillRect(0, 0, width, height);

  for (let i = 0; i < 8; i += 1) {
    const points = [];
    let x = random() * width;
    let y = random() * height;
    const steps = 5 + Math.floor(random() * 4);
    for (let step = 0; step < steps; step += 1) {
      points.push([x, y]);
      x += (random() - 0.5) * width * 0.22;
      y += (random() - 0.5) * height * 0.2;
    }
    g.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.62)' : 'rgba(33, 104, 154, 0.34)';
    g.lineWidth = width * (0.006 + random() * 0.004);
    drawWrappedLine(g, points, width, [-width, 0, width]);
  }

  const flakeCenters = [
    [0.18, 0.3],
    [0.5, 0.68],
    [0.8, 0.26],
  ];
  for (const center of flakeCenters) {
    const cx = center[0] * width;
    const cy = center[1] * height;
    const radius = width * 0.085;
    g.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    g.lineWidth = width * 0.012;
    g.save();
    g.translate(cx, cy);
    for (let arm = 0; arm < 6; arm += 1) {
      g.rotate(TAU / 6);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -radius);
      g.moveTo(0, -radius * 0.55);
      g.lineTo(-radius * 0.24, -radius * 0.76);
      g.moveTo(0, -radius * 0.55);
      g.lineTo(radius * 0.24, -radius * 0.76);
      g.stroke();
    }
    g.restore();
  }

  g.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  g.lineWidth = width * 0.018;
  for (let i = 0; i < 4; i += 1) {
    const x = width * (0.08 + random() * 0.84);
    const y = height * (0.1 + random() * 0.8);
    const points = [
      [x - width * 0.08, y],
      [x, y - height * 0.03],
      [x + width * 0.08, y],
    ];
    drawWrappedLine(g, points, width, [-width, 0, width]);
  }
}

function drawLava(g, width, height, random) {
  const background = g.createRadialGradient(width * 0.5, height * 0.5, 0, width * 0.5, height * 0.5, width * 0.72);
  background.addColorStop(0, '#2c0904');
  background.addColorStop(0.6, '#160403');
  background.addColorStop(1, '#050202');
  g.fillStyle = background;
  g.fillRect(0, 0, width, height);

  for (let i = 0; i < 12; i += 1) {
    const points = [];
    let x = random() * width;
    let y = random() * height;
    const steps = 6 + Math.floor(random() * 5);
    for (let step = 0; step < steps; step += 1) {
      points.push([x, y]);
      x += (random() - 0.5) * width * 0.25;
      y += (random() - 0.5) * height * 0.25;
    }
    g.strokeStyle = 'rgba(255, 74, 0, 0.25)';
    g.lineWidth = width * 0.045;
    drawWrappedLine(g, points, width, [-width, 0, width]);
    g.strokeStyle = '#ff6a00';
    g.lineWidth = width * 0.016;
    drawWrappedLine(g, points, width, [-width, 0, width]);
    g.strokeStyle = '#ffd15a';
    g.lineWidth = width * 0.005;
    drawWrappedLine(g, points, width, [-width, 0, width]);
  }

  g.fillStyle = '#ff8a1f';
  for (let i = 0; i < 10; i += 1) {
    const x = random() * width;
    const y = random() * height;
    const r = width * (0.008 + random() * 0.012);
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    if (x < r) {
      g.beginPath();
      g.arc(x + width, y, r, 0, TAU);
      g.fill();
    } else if (x > width - r) {
      g.beginPath();
      g.arc(x - width, y, r, 0, TAU);
      g.fill();
    }
  }
}

function drawRainbow(g, width, height) {
  const colors = ['#ff3b30', '#ff9500', '#ffd60a', '#34c759', '#0a84ff', '#8e5cf7'];
  const band = width / 6;
  const skew = width * 0.55;
  g.fillStyle = colors[0];
  g.fillRect(0, 0, width, height);

  for (const offset of [-width, 0, width]) {
    for (let i = 0; i < colors.length; i += 1) {
      const startX = offset + i * band;
      g.fillStyle = colors[i];
      g.beginPath();
      g.moveTo(startX, 0);
      g.lineTo(startX + band, 0);
      g.lineTo(startX + band + skew, height);
      g.lineTo(startX + skew, height);
      g.closePath();
      g.fill();
    }
  }

  g.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  g.lineWidth = width * 0.018;
  for (const offset of [-width, 0, width]) {
    for (let i = 0; i < 6; i += 1) {
      const x = offset + i * band;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + skew, height);
      g.stroke();
    }
  }
}

export function paintSkin(g, index, size) {
  const width = Number.isFinite(size) && size > 0 ? size : TEXTURE_SIZE;
  const height = width;
  const skinIndex = normalizeIndex(index);
  const random = randomFor(skinIndex + 17);

  g.save();
  if (skinIndex === 0) drawCandy(g, width, height);
  else if (skinIndex === 1) drawStarBlue(g, width, height, random);
  else if (skinIndex === 2) drawPurpleSwirl(g, width, height, random);
  else if (skinIndex === 3) drawGalaxy(g, width, height, random);
  else if (skinIndex === 4) drawGold(g, width, height, random);
  else if (skinIndex === 5) drawIce(g, width, height, random);
  else if (skinIndex === 6) drawLava(g, width, height, random);
  else drawRainbow(g, width, height);
  g.restore();

  return skinIndex;
}

export function createSkinTextures() {
  const textures = new Array(SKIN_COUNT).fill(null);
  if (typeof document === 'undefined' || !document || typeof document.createElement !== 'function') {
    return textures;
  }

  for (let i = 0; i < SKIN_COUNT; i += 1) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = TEXTURE_SIZE;
      canvas.height = TEXTURE_SIZE;
      const context = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
      if (!context) continue;
      paintSkin(context, i, TEXTURE_SIZE);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.needsUpdate = true;
      textures[i] = texture;
    } catch {
      textures[i] = null;
    }
  }
  return textures;
}

export function disposeSkinTextures(list) {
  if (!list || typeof list.length !== 'number') return;
  for (let i = 0; i < list.length; i += 1) {
    const texture = list[i];
    if (texture && typeof texture.dispose === 'function') texture.dispose();
  }
}
