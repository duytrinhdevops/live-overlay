import * as THREE from 'three';

/**
 * NameTag - Bảng tên (@user) và thanh máu nhỏ trên đầu quái do khán giả thả.
 * Chữ chỉ được vẽ lên canvas (không đưa vào DOM) nên an toàn với tên không tin cậy.
 */

function makeSprite(canvas, width, height) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width, height, 1);
  sprite.renderOrder = 999;
  return sprite;
}

function disposeSprite(sprite) {
  if (sprite.parent) sprite.parent.remove(sprite);
  if (sprite.material) {
    if (sprite.material.map) sprite.material.map.dispose();
    sprite.material.dispose();
  }
}

export function createNameTag(text, { color = '#ffffff' } = {}) {
  const label = String(text);
  const canvas = document.createElement('canvas');
  const fontPx = 40;
  const ctx = canvas.getContext('2d');
  const font = `bold ${fontPx}px "Segoe UI", Arial, sans-serif`;
  ctx.font = font;
  const textW = Math.ceil(ctx.measureText(label).width);
  const padX = 22;
  canvas.width = Math.min(640, textW + padX * 2);
  canvas.height = 64;

  // Đổi kích thước canvas làm reset context -> phải thiết lập lại font
  const g = canvas.getContext('2d');
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const r = canvas.height / 2;

  // Khung viền kim loại tăm tối có đổ bóng
  g.fillStyle = 'rgba(10, 14, 24, 0.82)';
  g.strokeStyle = 'rgba(212, 175, 55, 0.72)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(r, 2);
  g.lineTo(canvas.width - r, 2);
  g.arc(canvas.width - r, r, r - 2, -Math.PI / 2, Math.PI / 2);
  g.lineTo(r, canvas.height - 2);
  g.arc(r, r, r - 2, Math.PI / 2, Math.PI * 1.5);
  g.closePath();
  g.fill();
  g.stroke();

  g.shadowColor = 'rgba(0, 0, 0, 0.9)';
  g.shadowBlur = 4;
  g.fillStyle = color;
  g.fillText(label, canvas.width / 2, canvas.height / 2 + 2, canvas.width - padX);

  const worldW = Math.max(1.4, Math.min(2.6, canvas.width / 150));
  const sprite = makeSprite(canvas, worldW, worldW * (canvas.height / canvas.width));

  return {
    sprite,
    dispose() {
      disposeSprite(sprite);
    }
  };
}

export function createHpBar() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 16;
  const g = canvas.getContext('2d');
  let lastRatio = -1;

  const draw = (ratio) => {
    g.clearRect(0, 0, 128, 16);
    g.fillStyle = 'rgba(8, 11, 18, 0.85)';
    g.fillRect(0, 0, 128, 16);
    g.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    g.lineWidth = 1.5;
    g.strokeRect(1, 1, 126, 14);
    const w = Math.round(122 * Math.max(0, Math.min(1, ratio)));
    if (w > 0) {
      g.fillStyle = ratio < 0.3 ? '#ff3b30' : '#ef233c';
      g.fillRect(3, 3, w, 10);
      g.fillStyle = 'rgba(255, 255, 255, 0.28)';
      g.fillRect(3, 3, w, 4);
    }
  };
  draw(1);
  lastRatio = 1;

  const sprite = makeSprite(canvas, 1.1, 0.14);
  return {
    sprite,
    set(ratio) {
      if (Math.abs(ratio - lastRatio) < 0.01) return;
      lastRatio = ratio;
      draw(ratio);
      sprite.material.map.needsUpdate = true;
    },
    dispose() {
      disposeSprite(sprite);
    }
  };
}
