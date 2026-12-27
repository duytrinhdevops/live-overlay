import * as THREE from 'three';
import { createRng } from '../core/rng.js';

const GROUND_SEED = 20240607;
const STONE_PATH_SEED = 20240608;
const CHECKER_CELLS = 8;
const CHECKER_OFFSET = 5;
const NOISE_RANGE = 16;
const STONE_ROWS = 8;
const STONE_COLS = 4;
const STONE_MORTAR = 2;
const STONE_TINT_RANGE = 6;
const STONE_NOISE_RANGE = 4;
const STONE_BASE = [185, 190, 196];
const STONE_MORTAR_RGB = [125, 131, 138];

// smoothstep cổ điển: nội suy mượt giữa 0 và 1.
function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

// Pixel nền cỏ: caro 8x8 sáng/tối nhẹ cộng nhiễu nhỏ; không gradient toàn ảnh nên lặp liền mạch.
export function generateGroundPixels(size, seed) {
  const pixels = new Uint8Array(size * size * 4);
  const rng = createRng(seed);
  for (let y = 0; y < size; y += 1) {
    const cellY = Math.floor((y * CHECKER_CELLS) / size);
    for (let x = 0; x < size; x += 1) {
      const cellX = Math.floor((x * CHECKER_CELLS) / size);
      // 8 là số chẵn nên ô caro khép kín khi lặp texture.
      const checker = ((cellX + cellY) & 1) === 0 ? CHECKER_OFFSET : -CHECKER_OFFSET;
      const noiseR = (rng.next() - 0.5) * NOISE_RANGE;
      const noiseG = (rng.next() - 0.5) * NOISE_RANGE;
      const noiseB = (rng.next() - 0.5) * NOISE_RANGE;
      const index = (y * size + x) * 4;
      pixels[index] = 105 + checker + noiseR;
      pixels[index + 1] = 190 + checker + noiseG;
      pixels[index + 2] = 75 + checker + noiseB;
      pixels[index + 3] = 255;
    }
  }
  return pixels;
}

// Đường đá lát dọc trục y: gạch so le, khe 2px, hai mép ngoài mờ dần bằng smoothstep.
export function generateStonePathPixels(size, seed) {
  const pixels = new Uint8Array(size * size * 4);
  const rng = createRng(seed);
  const rowHeight = Math.max(1, Math.round(size / STONE_ROWS));
  const brickWidth = Math.max(1, Math.round(size / STONE_COLS));
  const halfBrick = Math.floor(brickWidth / 2);
  const edgeFade = Math.max(1, Math.round(size * 0.12));
  const rowCount = Math.max(1, Math.ceil(size / rowHeight));
  // Biến thiên màu theo từng viên gạch, tạo một lần để các pixel trong gạch đồng nhất.
  const rowTints = [];
  for (let row = 0; row < rowCount; row += 1) {
    const tints = [];
    for (let col = 0; col < STONE_COLS; col += 1) {
      tints.push([
        Math.round(rng.range(-STONE_TINT_RANGE, STONE_TINT_RANGE)),
        Math.round(rng.range(-STONE_TINT_RANGE, STONE_TINT_RANGE)),
        Math.round(rng.range(-STONE_TINT_RANGE, STONE_TINT_RANGE)),
      ]);
    }
    rowTints.push(tints);
  }

  for (let y = 0; y < size; y += 1) {
    const row = Math.min(rowCount - 1, Math.floor(y / rowHeight));
    const localY = y - row * rowHeight;
    const offsetX = (row & 1) === 0 ? 0 : halfBrick;
    for (let x = 0; x < size; x += 1) {
      const shiftedX = x - offsetX;
      const brickCol = Math.floor(shiftedX / brickWidth);
      const localX = shiftedX - brickCol * brickWidth;
      const colKey = ((brickCol % STONE_COLS) + STONE_COLS) % STONE_COLS;
      const isMortar = localX < STONE_MORTAR || localY < STONE_MORTAR;
      let alpha = 255;
      if (x < edgeFade) {
        alpha = Math.round(255 * smoothstep(x / edgeFade));
      } else if (x >= size - edgeFade) {
        alpha = Math.round(255 * smoothstep((size - 1 - x) / edgeFade));
      }
      const index = (y * size + x) * 4;
      if (isMortar) {
        pixels[index] = STONE_MORTAR_RGB[0];
        pixels[index + 1] = STONE_MORTAR_RGB[1];
        pixels[index + 2] = STONE_MORTAR_RGB[2];
      } else {
        const tint = rowTints[row][colKey];
        const noiseR = (rng.next() - 0.5) * STONE_NOISE_RANGE;
        const noiseG = (rng.next() - 0.5) * STONE_NOISE_RANGE;
        const noiseB = (rng.next() - 0.5) * STONE_NOISE_RANGE;
        pixels[index] = Math.round(STONE_BASE[0] + tint[0] + noiseR);
        pixels[index + 1] = Math.round(STONE_BASE[1] + tint[1] + noiseG);
        pixels[index + 2] = Math.round(STONE_BASE[2] + tint[2] + noiseB);
      }
      pixels[index + 3] = alpha;
    }
  }
  return pixels;
}

// Chấm tròn trắng mờ dần từ tâm ra rìa, ngoài bán kính alpha bằng 0.
export function generateSpritePixels(size) {
  const pixels = new Uint8Array(size * size * 4);
  const half = size / 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const falloff = distance >= 1 ? 1 : smoothstep(distance);
      const index = (y * size + x) * 4;
      pixels[index] = 255;
      pixels[index + 1] = 255;
      pixels[index + 2] = 255;
      pixels[index + 3] = Math.round((1 - falloff) * 255);
    }
  }
  return pixels;
}

export function makeGroundTexture(size = 256) {
  const pixels = generateGroundPixels(size, GROUND_SEED);
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function makeStonePathTexture(size = 256) {
  const pixels = generateStonePathPixels(size, STONE_PATH_SEED);
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function makeSpriteTexture(size = 64) {
  const pixels = generateSpritePixels(size);
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
