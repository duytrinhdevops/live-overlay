// Mô hình lính chibi sinh bằng hình học Three.js, theo phong cách DESIGN-V2.
// Gốc tọa độ ở chân (minY = 0), mặt trước hướng -z.
import { createPartBuilder, box, cylinder, sphere, PAL, shade } from '../parts.js';
import { PART } from '../rigs.js';

export function buildSoldierGeometry(teamColor) {
  const { add, setPart, finish } = createPartBuilder();
  const teamDark = shade(teamColor, 0.6);
  const teamLight = shade(teamColor, 1.3);
  const quarterTurn = Math.PI / 4;
  const halfTurn = Math.PI / 2;

  // Ủng và quần ngắn.
  setPart(PART.LEG_L);
  add(box(0.14, 0.16, 0.18), PAL.boot, [-0.11, 0.08, -0.01]);
  setPart(PART.LEG_R);
  add(box(0.14, 0.16, 0.18), PAL.boot, [0.11, 0.08, -0.01]);
  setPart(PART.LEG_L);
  add(box(0.12, 0.10, 0.13), PAL.pants, [-0.11, 0.21, 0]);
  setPart(PART.LEG_R);
  add(box(0.12, 0.10, 0.13), PAL.pants, [0.11, 0.21, 0]);

  // Thân giáp phe, đai da, khoá và huy hiệu thoi vàng.
  setPart(PART.BODY);
  add(box(0.38, 0.28, 0.26), teamColor, [0, 0.40, 0]);
  add(box(0.40, 0.05, 0.28), PAL.leather, [0, 0.28, 0]);
  add(box(0.08, 0.07, 0.02), PAL.gold, [0, 0.28, -0.145]);
  add(box(0.11, 0.11, 0.02), PAL.goldLight, [0, 0.43, -0.135], [1, 1, 1], [0, 0, quarterTurn]);

  // Tay áo màu phe và bàn tay da.
  setPart(PART.ARM_L);
  add(box(0.10, 0.20, 0.11), teamDark, [-0.25, 0.42, 0]);
  setPart(PART.ARM_R);
  add(box(0.10, 0.20, 0.11), teamDark, [0.25, 0.42, 0]);
  setPart(PART.ARM_L);
  add(box(0.09, 0.09, 0.09), PAL.skin, [-0.26, 0.29, -0.03]);
  setPart(PART.ARM_R);
  add(box(0.09, 0.09, 0.09), PAL.skin, [0.26, 0.29, -0.03]);
  setPart(PART.ARM_L);
  add(box(0.12, 0.07, 0.22), teamColor, [-0.24, 0.58, 0]);
  setPart(PART.ARM_R);
  add(box(0.12, 0.07, 0.22), teamColor, [0.24, 0.58, 0]);

  // Đầu to kiểu chibi, mắt, lông mày chéo, miệng và má hồng.
  setPart(PART.BODY);
  add(sphere(0.24, 8, 6), PAL.skin, [0, 0.71, 0]);
  add(box(0.06, 0.08, 0.02), PAL.eye, [-0.09, 0.71, -0.225]);
  add(box(0.06, 0.08, 0.02), PAL.eye, [0.09, 0.71, -0.225]);
  add(box(0.03, 0.03, 0.02), 0xffffff, [-0.10, 0.73, -0.232]);
  add(box(0.03, 0.03, 0.02), 0xffffff, [0.10, 0.73, -0.232]);
  add(box(0.09, 0.025, 0.02), PAL.hair, [-0.09, 0.79, -0.225], [1, 1, 1], [0, 0, -0.4]);
  add(box(0.09, 0.025, 0.02), PAL.hair, [0.09, 0.79, -0.225], [1, 1, 1], [0, 0, 0.4]);
  add(box(0.07, 0.015, 0.02), 0x7a2e2e, [0, 0.62, -0.228]);
  add(box(0.05, 0.03, 0.01), 0xff9a8a, [-0.15, 0.65, -0.22]);
  add(box(0.05, 0.03, 0.01), 0xff9a8a, [0.15, 0.65, -0.22]);

  // Mũ thép gồm vòm, vành, gờ mũi, chóp và lông cắm màu phe.
  add(sphere(0.262, 8, 4), teamColor, [0, 0.80, 0], [1, 0.55, 1]);
  add(cylinder(0.27, 0.27, 0.04, 10), PAL.steelDark, [0, 0.69, 0]);
  add(box(0.04, 0.13, 0.02), PAL.steelDark, [0, 0.68, -0.262]);
  add(box(0.06, 0.05, 0.34), PAL.steelDark, [0, 0.95, 0]);
  add(box(0.10, 0.24, 0.36), teamColor, [0, 1.04, 0.06]);
  add(box(0.09, 0.14, 0.16), teamLight, [0, 1.14, 0.18]);

  // Khiên tròn bên trái: viền thép, mặt phe, núm và thoi vàng.
  setPart(PART.ARM_L);
  add(cylinder(0.21, 0.21, 0.05, 12), PAL.steelDark, [-0.33, 0.40, -0.10], [1, 1, 1], [halfTurn, 0, 0]);
  add(cylinder(0.17, 0.17, 0.06, 12), teamColor, [-0.33, 0.40, -0.125], [1, 1, 1], [halfTurn, 0, 0]);
  add(sphere(0.06, 6, 4), PAL.gold, [-0.33, 0.40, -0.165]);
  add(box(0.07, 0.07, 0.02), PAL.gold, [-0.33, 0.40, -0.17], [1, 1, 1], [0, 0, quarterTurn]);

  // Kiếm bên phải: lưỡi thép, chắn vàng, cán da và núm vàng.
  setPart(PART.ARM_R);
  add(box(0.06, 0.36, 0.02), PAL.steel, [0.35, 0.58, -0.14]);
  add(box(0.16, 0.035, 0.04), PAL.gold, [0.35, 0.39, -0.14]);
  add(box(0.035, 0.10, 0.035), PAL.leather, [0.35, 0.33, -0.14]);
  add(sphere(0.03, 5, 4), PAL.gold, [0.35, 0.27, -0.14]);

  return finish();
}
