// Mô hình 3D sinh hoàn toàn bằng hình học Three.js, không dùng asset ngoài.
// Quy ước: gốc ở chân (minY = 0), mặt trước hướng -z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export { buildSoldierGeometry } from './units/soldier.js';
export { buildGiantGeometry } from './units/giant.js';
export { buildHeroGeometry } from './units/hero.js';
export { buildBaseGeometry } from './units/castle.js';
export { buildTorchGeometry, buildFlameGeometry, buildBannerGeometry, buildCrateGeometry, buildWallSegmentGeometry, buildMountainGeometry } from './props.js';

// Bảng màu cố định cho các phần không thuộc phe.
const C = {
  skin: 0xd8a273,
  skinDark: 0xb98054,
  hair: 0x3a2a21,
  eye: 0x1b1716,
  pants: 0x43372e,
  boot: 0x2a211b,
  leather: 0x4a3324,
  wood: 0x7a4e2c,
  woodDark: 0x5f3d20,
  metal: 0xc3ccd6,
  metalDark: 0x727d88,
  iron: 0x555e68,
  gold: 0xe8b84a,
  bone: 0xe9dfc6,
  stone: 0x8d949c,
  stoneMid: 0x7c838b,
  stoneDark: 0x626a73,
  stoneLight: 0xa4abb3,
  rockMid: 0x7a838b,
  rockDark: 0x656d75,
  rockLight: 0x8d959c,
  leafDark: 0x2f6f3f,
  leafMid: 0x3e8549,
  leafLight: 0x55a15d,
  window: 0x1f262d,
};

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cylinder = (radiusTop, radiusBottom, height, segments = 6) =>
  new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments);
const cone = (radius, height, segments = 6) =>
  new THREE.ConeGeometry(radius, height, segments);

function createPartBuilder() {
  const parts = [];
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Euler();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();

  function add(geometry, hex, pos, scl = [1, 1, 1], rot = [0, 0, 0]) {
    const part = geometry.toNonIndexed();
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

  return { add, finish };
}

export function buildTreeGeometry() {
  const { add, finish } = createPartBuilder();

  // Thân cây thon dần.
  add(cylinder(0.10, 0.19, 1.10, 6), C.wood, [0, 0.55, 0]);

  // Ba tầng tán nón lá chồng lên nhau, xoay lệch để bớt đều đặn.
  add(cone(0.88, 0.82, 7), C.leafDark, [0, 1.04, 0], [1, 1, 1], [0, 0.15, 0]);
  add(cone(0.68, 0.72, 7), C.leafMid, [0, 1.34, 0], [1, 1, 1], [0, 0.55, 0]);
  add(cone(0.48, 0.62, 7), C.leafLight, [0, 1.68, 0], [1, 1, 1], [0, 0.90, 0]);

  return finish();
}

export function buildRockGeometry() {
  const { add, finish } = createPartBuilder();

  // Vài khối đá nghiêng chồng nhau; finish() đưa đáy về y = 0.
  add(box(0.66, 0.40, 0.54), C.rockMid, [0.05, 0.30, 0], [1, 1, 1], [0.16, 0.40, 0.20]);
  add(box(0.44, 0.32, 0.42), C.rockDark, [-0.34, 0.23, 0.10], [1, 1, 1], [-0.12, -0.30, 0.35]);
  add(box(0.38, 0.24, 0.34), C.rockLight, [0.36, 0.19, -0.16], [1, 1, 1], [0.25, 0.80, -0.28]);
  add(box(0.26, 0.18, 0.24), C.rockDark, [0.16, 0.15, 0.28], [1, 1, 1], [-0.20, 0.50, 0.15]);

  return finish();
}
