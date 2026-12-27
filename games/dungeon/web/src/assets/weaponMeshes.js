import * as THREE from 'three';

// Vũ khí dựng bằng code (low-poly, flatShading) cho đợt 5: Búa Sét, Cung, Phi tiêu, Mũi tên dự phòng.
// Chỉ dùng THREE core (test được bằng Node). Geometry + material được CACHE ở cấp module và dùng chung giữa mọi
// bản tạo ra -> KHÔNG dispose chúng khi gỡ vũ khí; mỗi hàm chỉ tạo Group + Mesh mới (rẻ).
// Đơn vị = mét thật (hiệp sĩ cao 1.8). Quy ước: gốc toạ độ ở VỊ TRÍ TAY CẦM, trục dọc theo +Y (như vũ khí KayKit
// gắn vào handslot). Player gắn vào xương và nhân 1/scale model để bù tỉ lệ chuẩn hoá của Knight.
// Cung: bụng cung hướng +Z, dây cung ở phía -Z (phía người bắn). Mũi tên: mũi ở +Y. Phi tiêu: mặt đĩa vuông góc +Z.

let _mats = null;
let _geos = null;

function mats() {
  if (_mats) return _mats;
  const std = (o) => new THREE.MeshStandardMaterial({ flatShading: true, ...o });
  _mats = {
    wood: std({ color: 0x6b4423, roughness: 0.8, metalness: 0.05 }),
    woodLight: std({ color: 0x8a5a2e, roughness: 0.75, metalness: 0.05 }),
    gold: std({ color: 0xd4af37, roughness: 0.3, metalness: 0.8 }),
    steel: std({ color: 0x7d8393, roughness: 0.35, metalness: 0.75 }),
    steelDark: std({ color: 0x4d5260, roughness: 0.4, metalness: 0.7 }),
    rune: std({ color: 0xffdd22, emissive: 0xffcc00, emissiveIntensity: 1.0, roughness: 0.4, metalness: 0.5 }),
    grip: std({ color: 0x3f8f4a, roughness: 0.8 }),
    leaf: std({ color: 0x5fbf63, roughness: 0.7 }),
    string: std({ color: 0xf1e6c8, roughness: 0.9 }),
    arrowHead: std({ color: 0x33ff66, emissive: 0x22cc55, emissiveIntensity: 0.9, roughness: 0.4, metalness: 0.3 }),
    feather: std({ color: 0xf4efe0, roughness: 0.9 }),
    dartSteel: std({ color: 0xc5cad6, roughness: 0.25, metalness: 0.85 }),
    dartGlow: std({ color: 0x9b5cff, emissive: 0x8a3dff, emissiveIntensity: 0.7, roughness: 0.4, metalness: 0.4 })
  };
  return _mats;
}

// Ngôi sao 4 cánh (đĩa phi tiêu) có lỗ giữa; ExtrudeGeometry rồi căn giữa theo trục Z
function makeStarGeometry(outer, inner, hole, depth) {
  const shape = new THREE.Shape();
  const pts = 8;
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const holePath = new THREE.Path();
  holePath.absarc(0, 0, hole, 0, Math.PI * 2, true);
  shape.holes.push(holePath);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}

const BOW_ARC = (110 * Math.PI) / 180; // cung tròn ~110°
const BOW_R = 0.67;                    // bán kính -> dây cao ~1.1
const BOW_SEGS = 10;

function geos() {
  if (_geos) return _geos;
  const segLen = ((BOW_ARC / BOW_SEGS) * BOW_R) * 1.08;
  _geos = {
    hammerShaft: new THREE.CylinderGeometry(0.035, 0.04, 0.9, 6),
    hammerBand: new THREE.CylinderGeometry(0.052, 0.052, 0.06, 6),
    hammerHead: new THREE.BoxGeometry(0.34, 0.24, 0.24),
    hammerCap: new THREE.BoxGeometry(0.07, 0.28, 0.28),
    hammerRune: new THREE.BoxGeometry(0.2, 0.12, 0.012),
    hammerTip: new THREE.ConeGeometry(0.05, 0.08, 6),
    bowSeg: new THREE.BoxGeometry(0.05, segLen, 0.05),
    bowGrip: new THREE.BoxGeometry(0.065, 0.2, 0.07),
    bowLeaf: new THREE.BoxGeometry(0.03, 0.14, 0.012),
    bowString: new THREE.BoxGeometry(0.012, 2 * BOW_R * Math.sin(BOW_ARC / 2), 0.012),
    arrowShaft: new THREE.CylinderGeometry(0.012, 0.012, 0.7, 5),
    arrowHead: new THREE.ConeGeometry(0.04, 0.13, 5),
    arrowFeather: new THREE.BoxGeometry(0.1, 0.1, 0.004),
    dartStar: makeStarGeometry(0.14, 0.045, 0.022, 0.022),
    dartCore: new THREE.CylinderGeometry(0.04, 0.04, 0.03, 6)
  };
  return _geos;
}

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// Búa Sét: cán gỗ + 2 đai vàng, đầu búa thép xám có rune vàng phát sáng 2 mặt, chóp kim loại. Dài ≈ 1.16 m.
export function createThunderHammer() {
  const g = geos();
  const m = mats();
  const grp = new THREE.Group();
  grp.name = 'ThunderHammer';
  grp.add(mesh(g.hammerShaft, m.wood, 0, 0.3, 0));
  grp.add(mesh(g.hammerBand, m.gold, 0, 0.06, 0));
  grp.add(mesh(g.hammerBand, m.gold, 0, 0.52, 0));
  grp.add(mesh(g.hammerHead, m.steel, 0, 0.8, 0));
  grp.add(mesh(g.hammerCap, m.steelDark, 0.2, 0.8, 0));
  grp.add(mesh(g.hammerCap, m.steelDark, -0.2, 0.8, 0));
  grp.add(mesh(g.hammerRune, m.rune, 0, 0.8, 0.124));
  grp.add(mesh(g.hammerRune, m.rune, 0, 0.8, -0.124));
  grp.add(mesh(g.hammerTip, m.steelDark, 0, 0.97, 0));
  return grp;
}

// Cung dài: thân cung cong ~110° (10 đoạn hộp), tay cầm quấn xanh lá, 2 lá trang trí ở đầu cung, dây kem. Cao ≈ 1.2 m.
export function createLongbow() {
  const g = geos();
  const m = mats();
  const grp = new THREE.Group();
  grp.name = 'Longbow';
  const half = BOW_ARC / 2;
  for (let i = 0; i < BOW_SEGS; i++) {
    const phi = -half + ((i + 0.5) / BOW_SEGS) * BOW_ARC;
    const seg = mesh(g.bowSeg, m.wood, 0, BOW_R * Math.sin(phi), BOW_R * Math.cos(phi) - BOW_R);
    seg.rotation.x = -phi; // trục dọc đoạn hộp song song tiếp tuyến cung
    grp.add(seg);
  }
  grp.add(mesh(g.bowGrip, m.grip, 0, 0, 0.012));
  // Lá trang trí ở 2 đầu cung
  for (const s of [-1, 1]) {
    const leaf = mesh(g.bowLeaf, m.leaf, 0, s * (BOW_R * Math.sin(half) + 0.02), BOW_R * Math.cos(half) - BOW_R - 0.03);
    leaf.rotation.x = -s * half * 0.6;
    grp.add(leaf);
  }
  // Dây cung: nối 2 đầu cung (phía -Z, về phía người bắn)
  grp.add(mesh(g.bowString, m.string, 0, 0, BOW_R * Math.cos(half) - BOW_R));
  return grp;
}

// Phi tiêu 4 cánh: đĩa thép bạc có lõi tím phát sáng nhẹ. Đường kính ≈ 0.28 m, mặt đĩa vuông góc +Z.
export function createShuriken() {
  const g = geos();
  const m = mats();
  const grp = new THREE.Group();
  grp.name = 'Shuriken';
  const star = mesh(g.dartStar, m.dartSteel);
  grp.add(star);
  const core = mesh(g.dartCore, m.dartGlow);
  core.rotation.x = Math.PI / 2;
  grp.add(core);
  return grp;
}

// Mũi tên dự phòng (khi không có mũi tên KayKit): thân gỗ, mũi xanh lục phát sáng, lông đuôi. Mũi ở +Y, dài ≈ 0.78 m.
export function createArrow() {
  const g = geos();
  const m = mats();
  const grp = new THREE.Group();
  grp.name = 'Arrow';
  grp.add(mesh(g.arrowShaft, m.woodLight, 0, 0, 0));
  grp.add(mesh(g.arrowHead, m.arrowHead, 0, 0.415, 0));
  const f1 = mesh(g.arrowFeather, m.feather, 0, -0.3, 0);
  const f2 = mesh(g.arrowFeather, m.feather, 0, -0.3, 0);
  f2.rotation.y = Math.PI / 2;
  grp.add(f1);
  grp.add(f2);
  return grp;
}
