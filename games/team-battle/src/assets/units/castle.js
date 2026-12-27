// Mô hình lâu đài căn cứ: tháp chính, 4 tháp góc, cổng vòm, cờ, đuốc và tinh thể phe.
import { box, cone, createPartBuilder, cylinder, octa, PAL, shade, sphere } from '../parts.js';

export function buildBaseGeometry(teamColor) {
  const { add, finish } = createPartBuilder();
  const T = teamColor;
  const Td = shade(teamColor, 0.62);
  const Tl = shade(teamColor, 1.35);
  const sides = [-1, 1];

  // Nền đá rộng làm bệ, thân chính và viền đá sáng.
  add(box(3.4, 0.25, 2.4), PAL.stoneDark, [0, 0.125, 0]);
  add(box(2.0, 1.7, 1.6), PAL.stone, [0, 1.1, 0]);
  add(box(2.1, 0.12, 1.7), PAL.stoneLight, [0, 1.98, 0]);

  // 8 lỗ châu mai đều nhau ở hai mép trước/sau của thân chính.
  for (const z of [-0.75, 0.75]) {
    for (let i = 0; i < 4; i += 1) {
      const x = -0.8 + i * (1.6 / 3);
      add(box(0.22, 0.22, 0.22), PAL.stoneLight, [x, 2.15, z]);
    }
  }

  // 4 tháp góc: trụ đá, vành sáng, mái nón màu phe và quả cầu vàng trên đỉnh.
  for (const x of [-1.2, 1.2]) {
    for (const z of [-0.85, 0.85]) {
      add(cylinder(0.30, 0.34, 2.0, 8), PAL.stone, [x, 1.25, z]);
      add(cylinder(0.38, 0.38, 0.12, 8), PAL.stoneLight, [x, 2.3, z]);
      add(cone(0.42, 0.7, 8), T, [x, 2.7, z]);
      add(sphere(0.05, 4, 3), PAL.gold, [x, 3.1, z]);
    }
  }

  // Cổng vòm tối, đỉnh bán nguyệt, hai cánh gỗ và khung đá sáng.
  const gateDark = 0x2a2420;
  add(box(0.7, 0.9, 0.1), gateDark, [0, 0.7, -0.82]);
  add(cylinder(0.35, 0.35, 0.1, 8), gateDark, [0, 1.15, -0.82], [1, 1, 1], [Math.PI / 2, 0, 0]);
  for (const side of sides) {
    add(box(0.30, 0.8, 0.05), PAL.wood, [side * 0.18, 0.65, -0.87]);
  }
  add(box(0.9, 0.12, 0.12), PAL.stoneLight, [0, 1.2, -0.85]);

  // 2 cờ phe hai bên cổng: cột gỗ, vải màu phe, viền tối và thoi vàng.
  for (const side of sides) {
    add(box(0.05, 1.0, 0.05), PAL.wood, [side * 0.75, 1.2, -0.85]);
    add(box(0.32, 0.5, 0.03), T, [side * 0.75, 1.35, -0.88]);
    add(box(0.32, 0.06, 0.012), Td, [side * 0.75, 1.13, -0.902]);
    add(box(0.09, 0.09, 0.02), PAL.gold, [side * 0.75, 1.35, -0.9], [1, 1, 1], [0, 0, Math.PI / 4]);
  }

  // 2 đuốc cạnh cổng: cột gỗ, chén thép, ngọn lửa ngoài và lõi lửa sáng.
  for (const side of sides) {
    add(box(0.05, 0.5, 0.05), PAL.wood, [side * 1.0, 0.55, -0.95]);
    add(cylinder(0.09, 0.06, 0.08, 6), PAL.steel, [side * 1.0, 0.84, -0.95]);
    add(cone(0.07, 0.2, 5), PAL.flame, [side * 1.0, 0.98, -0.95]);
    add(cone(0.04, 0.12, 5), PAL.flameLight, [side * 1.0, 0.98, -0.975]);
  }

  // Tinh thể bát diện lớn màu sáng phe đặt trên đế và vòng vàng huy hiệu.
  add(octa(0.42), Tl, [0, 2.95, 0], [1, 1.5, 1]);
  add(cylinder(0.3, 0.38, 0.12, 6), PAL.gold, [0, 2.35, 0]);
  add(cylinder(0.26, 0.32, 0.06, 6), PAL.goldLight, [0, 2.43, 0]);

  return finish();
}
