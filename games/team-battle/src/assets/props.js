// Đạo cụ sân đấu sinh bằng hình học Three.js, không dùng asset ngoài.
// Quy ước: gốc ở chân (minY = 0), cao theo +y, mặt trước hướng -z.
import { createPartBuilder, box, cylinder, cone, octa, PAL, shade } from './parts.js';

// Đuốc: cột gỗ, chân thép, đai vàng và chén thép ở đỉnh; ngọn lửa là geometry riêng.
export function buildTorchGeometry() {
  const { add, finish } = createPartBuilder();

  add(cylinder(0.09, 0.11, 0.06, 6), PAL.steelDark, [0, 0.03, 0]);
  add(box(0.06, 0.72, 0.06), PAL.wood, [0, 0.42, 0]);
  add(cylinder(0.055, 0.055, 0.05, 6), PAL.gold, [0, 0.70, 0]);
  add(cylinder(0.11, 0.07, 0.10, 6), PAL.steel, [0, 0.83, 0]);
  add(cylinder(0.115, 0.115, 0.025, 6), PAL.gold, [0, 0.88, 0]);

  return finish();
}

// Ngọn lửa tách riêng để arena nhấp nháy bằng scale; gốc tại y = 0.
export function buildFlameGeometry() {
  const { add, finish } = createPartBuilder();

  add(cone(0.11, 0.34, 6), PAL.flame, [0, 0.17, 0]);
  add(cone(0.06, 0.22, 5), PAL.flameLight, [0, 0.12, 0]);

  return finish();
}

// Cờ phe: cột gỗ, vải màu phe có thoi vàng, đầu cột vàng.
export function buildBannerGeometry(teamColor) {
  const { add, finish } = createPartBuilder();
  const teamLight = shade(teamColor, 1.25);

  add(cylinder(0.10, 0.13, 0.08, 6), PAL.steelDark, [0, 0.04, 0]);
  add(box(0.09, 1.45, 0.09), PAL.wood, [0, 0.76, 0]);
  add(cylinder(0.065, 0.065, 0.06, 6), PAL.gold, [0, 1.48, 0]);
  add(octa(0.11), PAL.gold, [0, 1.55, 0]);

  add(box(0.52, 0.72, 0.03), teamColor, [0.30, 1.02, 0]);
  add(box(0.54, 0.07, 0.035), teamLight, [0.30, 1.36, 0]);
  add(box(0.54, 0.07, 0.035), teamLight, [0.30, 0.68, 0]);
  add(box(0.15, 0.15, 0.025), PAL.gold, [0.30, 1.02, -0.025], [1, 1, 1], [0, 0, Math.PI / 4]);

  return finish();
}

// Thùng gỗ có khung góc và đai thép.
export function buildCrateGeometry() {
  const { add, finish } = createPartBuilder();

  add(box(0.5, 0.5, 0.5), PAL.wood, [0, 0.25, 0]);
  for (const x of [-0.25, 0.25]) {
    for (const z of [-0.25, 0.25]) {
      add(box(0.06, 0.52, 0.06), PAL.woodDark, [x, 0.26, z]);
    }
  }
  add(box(0.53, 0.06, 0.53), PAL.steelDark, [0, 0.13, 0]);
  add(box(0.53, 0.06, 0.53), PAL.steelDark, [0, 0.37, 0]);

  return finish();
}

// Đoạn tường đá dài 2 theo trục x, thân + 3 lỗ châu mai.
export function buildWallSegmentGeometry() {
  const { add, finish } = createPartBuilder();

  add(box(2.08, 0.10, 0.42), PAL.stoneDark, [0, 0.05, 0]);
  add(box(2.0, 0.52, 0.36), PAL.stone, [0, 0.26, 0]);
  add(box(2.02, 0.08, 0.38), PAL.stoneLight, [0, 0.56, 0]);
  add(box(0.36, 0.20, 0.38), PAL.stoneLight, [-0.66, 0.70, 0]);
  add(box(0.36, 0.20, 0.38), PAL.stone, [0, 0.70, 0]);
  add(box(0.36, 0.20, 0.38), PAL.stoneLight, [0.66, 0.70, 0]);

  return finish();
}

// Cụm 3 nón núi thấp xám xanh, chóp tuyết trắng.
export function buildMountainGeometry() {
  const { add, finish } = createPartBuilder();
  const rockA = 0x93a7bd;
  const rockB = 0x8499b0;
  const rockC = 0x7a8ea6;
  const snow = 0xf4f8fb;

  add(cone(2.4, 5.6, 6), rockA, [0, 2.8, 0]);
  add(cone(1.6, 3.9, 6), rockB, [-1.9, 1.95, 0.4]);
  add(cone(1.4, 3.3, 6), rockC, [1.8, 1.65, -0.3]);

  add(cone(0.65, 1.55, 6), snow, [0, 4.84, 0]);
  add(cone(0.45, 1.15, 6), snow, [-1.9, 3.34, 0.4]);
  add(cone(0.38, 0.95, 6), snow, [1.8, 2.84, -0.3]);

  return finish();
}
