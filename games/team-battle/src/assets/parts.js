// Bộ phận hình học dùng chung cho các mô hình 3D sinh bằng code.
// Quy ước: gốc ở chân (minY = 0), mặt trước hướng -z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Bảng màu phong cách chibi low-poly theo DESIGN-V2.
export const PAL = {
  red: 0xfe2c55,
  redDark: 0x9b1233,
  redLight: 0xff7a93,
  cyan: 0x25f4ee,
  cyanDark: 0x0f8fa0,
  cyanLight: 0x9ffcf8,
  gold: 0xf2b630,
  goldLight: 0xffd966,
  goldDark: 0xb8820f,
  steel: 0xb9c2cc,
  steelDark: 0x6c7783,
  skin: 0xf0b98a,
  hair: 0x2a1d17,
  eye: 0x2a1d17,
  pants: 0x43372e,
  boot: 0x2a211b,
  leather: 0x4a3324,
  wood: 0x7a4e2c,
  woodDark: 0x5f3d20,
  bone: 0xe9dfc6,
  stone: 0x8b9199,
  stoneDark: 0x676e76,
  stoneLight: 0xa7aeb6,
  grass: 0x6dbd4b,
  flame: 0xff7a1a,
  flameLight: 0xffd966,
};

export const TEAM_PAL = [
  { main: 0xfe2c55, dark: 0x9b1233, light: 0xff7a93 },
  { main: 0x25f4ee, dark: 0x0f8fa0, light: 0x9ffcf8 },
];

export function shade(hex, factor) {
  const clamp = (value) => Math.max(0, Math.min(255, Math.round(value)));
  const r = clamp(((hex >> 16) & 0xff) * factor);
  const g = clamp(((hex >> 8) & 0xff) * factor);
  const b = clamp((hex & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}

export function teamTones(teamColor) {
  const preset = TEAM_PAL.find((tones) => tones.main === teamColor);
  if (preset) {
    return { main: preset.main, dark: preset.dark, light: preset.light };
  }
  return {
    main: teamColor,
    dark: shade(teamColor, 0.6),
    light: shade(teamColor, 1.3),
  };
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cylinder = (radiusTop, radiusBottom, height, segments = 6) =>
  new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments);
export const cone = (radius, height, segments = 6) =>
  new THREE.ConeGeometry(radius, height, segments);
export const sphere = (radius, widthSegments = 6, heightSegments = 4) =>
  new THREE.SphereGeometry(radius, widthSegments, heightSegments);
export const octa = (radius, detail = 0) => new THREE.OctahedronGeometry(radius, detail);

export function createPartBuilder() {
  const parts = [];
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Euler();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  let partId = 0;

  function setPart(id) {
    partId = id;
  }

  function add(geometry, hex, pos, scl = [1, 1, 1], rot = [0, 0, 0]) {
    // Hình đã non-indexed thì clone để không bị Three.js cảnh báo toNonIndexed.
    const part = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    part.deleteAttribute('uv');

    position.set(pos[0], pos[1], pos[2]);
    rotation.set(rot[0], rot[1], rot[2]);
    quaternion.setFromEuler(rotation);
    scale.set(scl[0], scl[1], scl[2]);
    matrix.compose(position, quaternion, scale);
    part.applyMatrix4(matrix);

    color.setHex(hex);
    const count = part.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const partIds = new Float32Array(count);
    partIds.fill(partId);
    part.setAttribute('aPart', new THREE.BufferAttribute(partIds, 1));
    parts.push(part);
  }

  function finish() {
    const merged = mergeGeometries(parts, false);
    if (!merged) {
      throw new Error('Không gộp được hình học mô hình');
    }
    // Đưa chân mô hình về đúng y = 0 để đặt lên mặt sân.
    merged.computeBoundingBox();
    const minY = merged.boundingBox.min.y;
    if (Math.abs(minY) > 1e-6) {
      merged.translate(0, -minY, 0);
      merged.computeBoundingBox();
    }
    merged.computeBoundingSphere();
    return merged;
  }

  return { add, finish, setPart };
}
