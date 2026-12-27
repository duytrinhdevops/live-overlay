// Mô hình Khổng lồ: thân rộng, vai giáp lớn, đầu nhỏ và búa chiến.
import { createPartBuilder, box, cylinder, cone, sphere, PAL, shade } from '../parts.js';
import { PART } from '../rigs.js';

export function buildGiantGeometry(teamColor) {
  const { add, setPart, finish } = createPartBuilder();
  const T = teamColor;
  const Td = shade(teamColor, 0.65);
  const Tl = shade(teamColor, 1.3);

  // Chân ngắn và ủng rộng để thân khổng lồ đứng vững.
  for (const side of [-1, 1]) {
    setPart(side < 0 ? PART.LEG_L : PART.LEG_R);
    add(box(0.22, 0.30, 0.26), PAL.stoneDark, [side * 0.16, 0.15, 0]);
    add(box(0.25, 0.10, 0.32), PAL.boot, [side * 0.16, 0.05, -0.03]);
  }

  // Bụng, giáp ngực màu phe, huy hiệu thoi vàng và đai da có khoá.
  setPart(PART.BODY);
  add(box(0.60, 0.34, 0.40), PAL.stone, [0, 0.46, 0]);
  add(box(0.56, 0.30, 0.10), T, [0, 0.50, -0.22]);
  add(box(0.16, 0.16, 0.03), PAL.gold, [0, 0.52, -0.275], [1, 1, 1], [0, 0, Math.PI / 4]);
  add(box(0.62, 0.07, 0.42), PAL.leather, [0, 0.30, 0]);
  add(box(0.12, 0.09, 0.03), PAL.gold, [0, 0.30, -0.22]);

  // Vai giáp thép, nắp màu phe và ba đinh vàng quanh mỗi vai.
  for (const side of [-1, 1]) {
    setPart(side < 0 ? PART.ARM_L : PART.ARM_R);
    add(sphere(0.21, 7, 5), PAL.steel, [side * 0.40, 0.68, 0], [1, 0.8, 1]);
    add(sphere(0.17, 6, 4), T, [side * 0.40, 0.74, 0], [1, 0.6, 1]);
    add(sphere(0.035, 4, 3), PAL.goldLight, [side * 0.40, 0.855, 0]);
    add(sphere(0.035, 4, 3), PAL.gold, [side * 0.40, 0.80, -0.14]);
    add(sphere(0.035, 4, 3), PAL.gold, [side * 0.40, 0.80, 0.14]);
  }

  // Tay đá và nắm đấm lớn, hơi xoay ra ngoài.
  for (const side of [-1, 1]) {
    setPart(side < 0 ? PART.ARM_L : PART.ARM_R);
    add(box(0.18, 0.32, 0.20), PAL.stone, [side * 0.46, 0.44, -0.02], [1, 1, 1], [0, 0, side * 0.12]);
    add(box(0.22, 0.20, 0.22), PAL.stoneLight, [side * 0.48, 0.22, -0.06]);
  }

  // Đầu nhỏ, mũ sắt viền vàng, mắt phát sáng màu phe và sừng xương.
  setPart(PART.HEAD);
  add(box(0.26, 0.24, 0.24), PAL.stone, [0, 0.80, -0.02]);
  add(box(0.30, 0.14, 0.28), PAL.steelDark, [0, 0.88, -0.02]);
  add(box(0.31, 0.03, 0.29), PAL.gold, [0, 0.82, -0.02]);
  for (const side of [-1, 1]) {
    add(box(0.06, 0.045, 0.02), Tl, [side * 0.065, 0.79, -0.145]);
    add(cone(0.04, 0.12, 4), PAL.bone, [side * 0.13, 0.97, -0.02]);
  }

  // Gù lưng nhỏ và cờ phe cắm trên cột gỗ.
  setPart(PART.BODY);
  add(box(0.50, 0.22, 0.26), PAL.stoneDark, [0, 0.62, 0.20]);
  add(box(0.03, 0.34, 0.03), PAL.wood, [0, 0.82, 0.30]);
  add(box(0.16, 0.22, 0.02), T, [0.09, 0.88, 0.30]);
  add(box(0.16, 0.05, 0.01), Td, [0.09, 0.795, 0.285]);

  // Búa chiến bên tay phải: cán gỗ, đầu thép, dải vàng và mặt búa tối.
  setPart(PART.ARM_R);
  add(cylinder(0.035, 0.035, 0.70, 6), PAL.wood, [0.58, 0.45, -0.10]);
  add(box(0.30, 0.20, 0.20), PAL.steel, [0.58, 0.82, -0.10]);
  add(box(0.32, 0.03, 0.22), PAL.gold, [0.58, 0.88, -0.10]);
  add(box(0.32, 0.03, 0.22), PAL.gold, [0.58, 0.76, -0.10]);
  add(box(0.06, 0.22, 0.22), PAL.steelDark, [0.75, 0.82, -0.10]);
  add(box(0.06, 0.22, 0.22), PAL.steelDark, [0.41, 0.82, -0.10]);

  return finish();
}
