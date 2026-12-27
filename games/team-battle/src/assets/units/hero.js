// Mô hình tướng chibi theo DESIGN-V2: giáp phe, vương miện và kiếm lớn.
import * as THREE from 'three';
import { box, cone, createPartBuilder, PAL, shade, sphere } from '../parts.js';
import { PART } from '../rigs.js';

export function buildHeroGeometry(teamColor) {
  const { add, finish, setPart } = createPartBuilder();
  const teamMain = teamColor;
  const teamDark = shade(teamColor, 0.62);
  const teamLight = shade(teamColor, 1.35);
  const sides = [-1, 1];

  // Chân ngắn kiểu chibi: ủng dày và quần màu nâu.
  for (const side of sides) {
    setPart(side < 0 ? PART.LEG_L : PART.LEG_R);
    add(box(0.15, 0.18, 0.20), PAL.boot, [side * 0.12, 0.09, -0.01]);
    add(box(0.13, 0.11, 0.14), PAL.pants, [side * 0.12, 0.23, 0]);
  }

  // Giáp ngực màu phe, đai vàng và huy hiệu thoi trước ngực.
  setPart(PART.BODY);
  add(box(0.42, 0.30, 0.28), teamMain, [0, 0.44, 0]);
  add(box(0.44, 0.06, 0.30), PAL.gold, [0, 0.30, 0]);
  add(box(0.10, 0.09, 0.03), PAL.goldLight, [0, 0.30, -0.16]);
  add(box(0.13, 0.13, 0.03), PAL.gold, [0, 0.47, -0.15], [1, 1, 1], [0, 0, Math.PI / 4]);

  // Vai giáp vàng có đinh nhọn, tay áo tối màu và bàn tay da.
  for (const side of sides) {
    setPart(side < 0 ? PART.ARM_L : PART.ARM_R);
    add(sphere(0.12, 6, 4), PAL.gold, [side * 0.29, 0.60, 0], [1, 0.7, 1.1]);
    add(cone(0.03, 0.09, 4), PAL.goldLight, [side * 0.30, 0.70, 0]);
    add(box(0.10, 0.20, 0.11), teamDark, [side * 0.28, 0.43, 0]);
    add(box(0.10, 0.10, 0.10), PAL.skin, [side * 0.29, 0.30, -0.04]);
  }

  // Đầu to, mắt sâu, chân mày chéo và tóc dài hai bên.
  setPart(PART.HEAD);
  add(sphere(0.25, 8, 6), PAL.skin, [0, 0.78, 0]);
  for (const side of sides) {
    add(box(0.06, 0.09, 0.02), PAL.eye, [side * 0.095, 0.78, -0.238]);
    add(box(0.12, 0.028, 0.025), PAL.hair, [side * 0.10, 0.86, -0.224], [1, 1, 1], [0, 0, side * 0.25]);
    add(box(0.07, 0.22, 0.14), PAL.hair, [side * 0.24, 0.72, 0.03]);
  }
  add(box(0.07, 0.02, 0.02), PAL.hair, [0, 0.67, -0.232]);
  add(box(0.34, 0.07, 0.10), PAL.hair, [0, 0.92, -0.16]);

  // Vương miện vàng: vành hộp, 5 mũi cone xếp vòm và ngọc sáng màu phe.
  add(box(0.46, 0.07, 0.40), PAL.gold, [0, 0.99, 0]);
  const crownTips = [
    [-0.18, 1.075, 0.02],
    [-0.09, 1.095, 0.00],
    [0.00, 1.12, -0.02],
    [0.09, 1.095, 0.00],
    [0.18, 1.075, 0.02],
  ];
  for (const [x, y, z] of crownTips) {
    add(cone(0.05, 0.16, 4), PAL.goldLight, [x, y, z]);
  }
  add(sphere(0.045, 5, 4), teamLight, [0, 0.99, -0.205]);

  // Áo choàng hai tấm màu phe phủ sau lưng, viền vàng và khoá cổ.
  setPart(PART.CAPE);
  add(new THREE.BoxGeometry(0.40, 0.50, 0.04, 3, 3, 1), teamMain, [0, 0.42, 0.17], [1, 1, 1], [-0.15, 0, 0]);
  add(new THREE.BoxGeometry(0.36, 0.36, 0.04, 3, 3, 1), teamDark, [0, 0.30, 0.20], [1, 1, 1], [-0.15, 0, 0]);
  add(box(0.42, 0.03, 0.05), PAL.gold, [0, 0.68, 0.17]);
  add(sphere(0.04, 5, 4), PAL.gold, [0, 0.60, -0.18]);

  // Kiếm lớn bên phải: lưỡi sáng màu phe, sống trắng, chắn vàng, cán da.
  setPart(PART.ARM_R);
  add(box(0.09, 0.55, 0.03), teamLight, [0.40, 0.72, -0.18]);
  add(box(0.03, 0.52, 0.04), 0xffffff, [0.40, 0.72, -0.18]);
  add(box(0.26, 0.05, 0.06), PAL.gold, [0.40, 0.43, -0.18]);
  add(box(0.045, 0.12, 0.045), PAL.leather, [0.40, 0.35, -0.18]);
  add(sphere(0.04, 5, 4), PAL.goldLight, [0.40, 0.28, -0.18]);

  return finish();
}
