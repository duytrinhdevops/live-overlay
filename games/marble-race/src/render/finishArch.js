import * as THREE from 'three';
import { sampleTrack } from '../sim/track.js';

const GOLD = 0xffc83d;
const BANNER_RED = 0xff3b4f;
const PLAIN_LIGHT = 0xf4f4f7;
const CHECKER_DARK = '#14171c';
const CHECKER_LIGHT = '#ffffff';
const CHECKER_CELL = 32;

// Không có document/canvas thì trả về null để cả cổng dùng màu trơn.
function createCanvasSurface(width, height) {
  if (
    typeof document === 'undefined' ||
    typeof document.createElement !== 'function'
  ) {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    return { canvas, context };
  } catch {
    return null;
  }
}

function makeCheckerTexture(columns, rows) {
  const surface = createCanvasSurface(columns * CHECKER_CELL, rows * CHECKER_CELL);
  if (!surface) return null;
  const { canvas, context } = surface;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      context.fillStyle = (row + column) % 2 === 0 ? CHECKER_DARK : CHECKER_LIGHT;
      context.fillRect(
        column * CHECKER_CELL,
        row * CHECKER_CELL,
        CHECKER_CELL,
        CHECKER_CELL,
      );
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in texture) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeBannerTexture(width, height) {
  const canvasWidth = 1024;
  const canvasHeight = Math.max(64, Math.round((canvasWidth * height) / width));
  const surface = createCanvasSurface(canvasWidth, canvasHeight);
  if (!surface) return null;
  const { canvas, context } = surface;
  context.fillStyle = '#ff3b4f';
  context.fillRect(0, 0, canvasWidth, canvasHeight);
  const fontSize = Math.round(canvasHeight * 0.68);
  context.font = `700 ${fontSize}px sans-serif`;
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('ĐÍCH', canvasWidth / 2, canvasHeight * 0.52);
  const texture = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in texture) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function resolveTrackWidth(track) {
  const width = Number(track && track.width);
  return Number.isFinite(width) && width > 0 ? width : 6;
}

function makeTrophyGeometry() {
  const profile = [
    new THREE.Vector2(0.36, 0),
    new THREE.Vector2(0.38, 0.09),
    new THREE.Vector2(0.38, 0.18),
    new THREE.Vector2(0.14, 0.29),
    new THREE.Vector2(0.1, 0.49),
    new THREE.Vector2(0.18, 0.6),
    new THREE.Vector2(0.46, 0.7),
    new THREE.Vector2(0.58, 0.92),
    new THREE.Vector2(0.56, 1.16),
    new THREE.Vector2(0.46, 1.3),
    new THREE.Vector2(0.06, 1.3),
    new THREE.Vector2(0, 1.3),
  ];
  return new THREE.LatheGeometry(profile, 24);
}

export function createFinishArch(track) {
  const s = Math.max(0, track.length - 8);
  const sample = sampleTrack(track, s);
  const trackWidth = resolveTrackWidth(track);
  const span = trackWidth + 3;
  const halfSpan = span / 2;
  const postSize = 0.82;
  const postHeight = 6.6;
  const group = new THREE.Group();
  group.name = 'finish-arch';
  group.position.set(sample.x, Number.isFinite(sample.y) ? sample.y : 0, sample.z);
  group.rotation.y = Math.atan2(sample.tx, sample.tz);

  const pillarTexture = makeCheckerTexture(4, 32);
  const pillarMaterial = new THREE.MeshLambertMaterial(
    pillarTexture ? { map: pillarTexture } : { color: PLAIN_LIGHT },
  );
  const postGeometry = new THREE.BoxGeometry(postSize, postHeight, postSize);
  const leftPost = new THREE.Mesh(postGeometry, pillarMaterial);
  leftPost.name = 'finish-arch-post-left';
  leftPost.position.set(-halfSpan, postHeight / 2, 0);
  const rightPost = new THREE.Mesh(postGeometry, pillarMaterial);
  rightPost.name = 'finish-arch-post-right';
  rightPost.position.set(halfSpan, postHeight / 2, 0);
  group.add(leftPost, rightPost);

  const beamHeight = 0.68;
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(span + postSize, beamHeight, 0.94),
    new THREE.MeshLambertMaterial({ color: 0x20242b }),
  );
  beam.name = 'finish-arch-beam';
  beam.position.set(0, postHeight + beamHeight / 2, 0);
  group.add(beam);

  const bannerWidth = Math.max(1.5, span - 1.8);
  const bannerHeight = 1.35;
  const bannerTexture = makeBannerTexture(bannerWidth, bannerHeight);
  const bannerMaterial = new THREE.MeshBasicMaterial(
    bannerTexture
      ? { map: bannerTexture, side: THREE.DoubleSide }
      : { color: BANNER_RED, side: THREE.DoubleSide },
  );
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(bannerWidth, bannerHeight),
    bannerMaterial,
  );
  banner.name = 'finish-arch-banner';
  banner.position.set(0, postHeight - 0.72, -0.52);
  // Mặt trước hướng về phía bi đang chạy tới (local -Z của nhóm).
  banner.rotation.y = Math.PI;
  group.add(banner);

  const trophy = new THREE.Mesh(
    makeTrophyGeometry(),
    new THREE.MeshBasicMaterial({ color: GOLD }),
  );
  trophy.name = 'finish-arch-trophy';
  trophy.position.set(0, postHeight + beamHeight, 0);
  group.add(trophy);

  const flagWidth = Math.min(2.2, Math.max(0.3, (span - 2) * 0.35));
  const flagHeight = 1.25;
  const flagAnchor = halfSpan - postSize / 2 + 0.02;
  const flagTexture = pillarTexture ? makeCheckerTexture(8, 4) : null;
  const flagMap = flagTexture || pillarTexture;
  const flagMaterial = new THREE.MeshBasicMaterial(
    flagMap
      ? { map: flagMap, side: THREE.DoubleSide }
      : { color: PLAIN_LIGHT, side: THREE.DoubleSide },
  );

  const makeFlag = (name, side, freeDirection, phase) => {
    const geometry = new THREE.PlaneGeometry(flagWidth, flagHeight, 10, 6);
    const flag = new THREE.Mesh(geometry, flagMaterial);
    flag.name = name;
    flag.position.set(side * (flagAnchor - flagWidth / 2), postHeight - 2.18, 0);
    flag.userData.basePositions = Float32Array.from(geometry.attributes.position.array);
    flag.userData.phase = phase;
    flag.userData.flagWidth = flagWidth;
    flag.userData.freeDirection = freeDirection;
    return flag;
  };
  const leftFlag = makeFlag('finish-arch-flag-left', -1, 1, 0);
  const rightFlag = makeFlag('finish-arch-flag-right', 1, -1, Math.PI * 0.7);
  group.add(leftFlag, rightFlag);
  const flags = [leftFlag, rightFlag];

  let disposed = false;

  function update(t) {
    if (disposed) return;
    trophy.rotation.y = t * 0.85;
    // Chỉ ghi lại y của đỉnh theo sóng sin, không cấp phát trong mỗi khung hình.
    for (let index = 0; index < flags.length; index += 1) {
      const flag = flags[index];
      const attr = flag.geometry.attributes.position;
      const base = flag.userData.basePositions;
      const phase = flag.userData.phase;
      const freeDirection = flag.userData.freeDirection;
      const width = flag.userData.flagWidth;
      for (let vertex = 0; vertex < attr.count; vertex += 1) {
        const offset = vertex * 3;
        const baseX = base[offset];
        const baseY = base[offset + 1];
        const outer = (baseX * freeDirection + width / 2) / width;
        const wave = Math.sin(t * 4.4 + phase + outer * 7.5) * 0.22 * outer;
        attr.setY(vertex, baseY + wave);
      }
      attr.needsUpdate = true;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    // Gom vào Set để tài nguyên dùng chung chỉ được giải phóng một lần.
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    group.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) {
        const list = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of list) {
          materials.add(material);
          if (material.map) textures.add(material.map);
        }
      }
    });
    for (const texture of textures) texture.dispose();
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
  }

  update(0);
  return { group, update, dispose };
}
