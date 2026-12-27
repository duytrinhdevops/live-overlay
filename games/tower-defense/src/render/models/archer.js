import * as THREE from 'three';
import { createBuilder } from './builder.js';
import { TPART, RIGS } from '../rig.js';

const C = Object.freeze({
  stone: '#a7b0c4', stoneDark: '#8d96ab', wood: '#c07a35', woodDark: '#8f5422', deck: '#d69248',
  flagRed: '#ff3b3b', red: '#e63b3b', gold: '#ffd23f', skin: '#ffd2a1', black: '#1b1720',
  iron: '#aab4c8', string: '#fff7e0', arrow: '#f4e3b2',
});
function clampTier(tier) {
  let value = Number(tier);
  if (Number.isNaN(value)) value = 0;
  return Math.max(0, Math.min(2, Math.trunc(value)));
}
function addBox(builder, w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
  g.translate(x, y, z); builder.add(g, color);
}
function addCylinderZ(builder, radius, length, x, y, z, color, segments = 8) {
  const g = new THREE.CylinderGeometry(radius, radius, length, segments);
  g.rotateX(Math.PI / 2); g.translate(x, y, z); builder.add(g, color);
}
function addSphere(builder, radius, x, y, z, color, widthSegments = 8, heightSegments = 6) {
  const g = new THREE.SphereGeometry(radius, widthSegments, heightSegments);
  g.translate(x, y, z); builder.add(g, color);
}
function addConeZ(builder, radius, height, x, y, z, color, segments = 6) {
  const g = new THREE.ConeGeometry(radius, height, segments);
  g.rotateX(Math.PI / 2); g.translate(x, y, z); builder.add(g, color);
}
function addTiltedCone(builder, radius, height, x, y, z, tiltZ, color, segments = 6) {
  const g = new THREE.ConeGeometry(radius, height, segments);
  g.rotateZ(tiltZ); g.translate(x, y, z); builder.add(g, color);
}
function addTorusFlat(builder, radius, tube, y, color) {
  const g = new THREE.TorusGeometry(radius, tube, 4, 12);
  g.rotateX(Math.PI / 2); g.translate(0, y, 0); builder.add(g, color);
}
function addRingBoxes(builder, count, radius, w, h, d, y, color, halfStep = false) {
  for (let i = 0; i < count; i += 1) {
    const angle = ((i + (halfStep ? 0.5 : 0)) * Math.PI * 2) / count;
    addBox(builder, w, h, d, Math.sin(angle) * radius, y, Math.cos(angle) * radius, color, 0, angle, 0);
  }
}
function addBase(builder) {
  builder.cyl(0.66, 0.76, 0.24, 14, 0, 0.12, 0, C.stone);
  addRingBoxes(builder, 8, 0.67, 0.16, 0.12, 0.14, 0.06, C.stoneDark);
}
function addBody(builder) {
  builder.cyl(0.46, 0.54, 0.88, 12, 0, 0.68, 0, C.wood);
  addRingBoxes(builder, 8, 0.5, 0.09, 0.88, 0.06, 0.68, C.woodDark);
}
function addDeck(builder) {
  builder.cyl(0.62, 0.56, 0.12, 14, 0, 1.18, 0, C.deck);
  addRingBoxes(builder, 8, 0.55, 0.14, 0.26, 0.14, 1.37, C.wood, true);
}
function addFlag(builder, tier) {
  builder.box(0.36, 0.56, 0.04, 0, 0.74, 0.55, C.flagRed);
  addBox(builder, 0.15, 0.05, 0.03, -0.055, 0.76, 0.585, C.gold, 0, 0, 0.55);
  addBox(builder, 0.15, 0.05, 0.03, 0.055, 0.76, 0.585, C.gold, 0, 0, -0.55);
  const tail = new THREE.ConeGeometry(0.075, 0.14, 4);
  tail.rotateX(Math.PI); tail.translate(0, 0.39, 0.55); builder.add(tail, C.flagRed);
  if (tier === 2) builder.octa(0.075, 0, 0.92, 0.61, C.red);
}
function addArcher(builder, tier) {
  builder.cyl(0.17, 0.22, 0.34, 10, 0, 1.42, 0, C.red);
  addCylinderZ(builder, 0.055, 0.22, -0.14, 1.52, 0.17, C.red, 6);
  addSphere(builder, 0.21, 0, 1.74, 0.04, C.skin);
  addSphere(builder, 0.245, 0, 1.8, -0.03, C.flagRed);
  addSphere(builder, 0.033, -0.075, 1.75, 0.245, C.black);
  addSphere(builder, 0.033, 0.075, 1.75, 0.245, C.black);
  builder.cone(0.2, 0.28, 8, 0, 2.04, -0.08, C.flagRed);
  if (tier === 2) {
    addTiltedCone(builder, 0.055, 0.22, -0.24, 1.96, -0.02, 0.9, C.gold);
    addTiltedCone(builder, 0.055, 0.22, 0.24, 1.96, -0.02, -0.9, C.gold);
  }
}
function addDrawArm(builder) {
  builder.part(TPART.DRAW);
  const p = RIGS.archer.pivots[TPART.DRAW];
  const sx = p[0] + 0.04, sy = p[1] + 0.22, sz = p[2] - 0.04;
  addCylinderZ(builder, 0.06, 0.36, sx, sy, sz + 0.18, C.red, 8);
  addSphere(builder, 0.06, sx, 1.5, 0.4, C.skin, 6, 5);
  const bow = new THREE.TorusGeometry(0.3, 0.028, 4, 12, Math.PI);
  bow.rotateZ(-Math.PI / 2); bow.rotateY(-Math.PI / 2); bow.translate(0, 1.5, 0.4);
  builder.add(bow, C.woodDark);
  builder.box(0.018, 0.6, 0.018, 0, 1.5, 0.4, C.string);
  builder.box(0.032, 0.032, 0.36, 0, 1.5, 0.52, C.arrow);
  addConeZ(builder, 0.055, 0.12, 0, 1.5, 0.76, C.flagRed);
  builder.part(TPART.BASE);
}
function addTierOne(builder) {
  builder.cyl(0.55, 0.55, 0.09, 12, 0, 0.46, 0, C.iron);
  builder.cyl(0.55, 0.55, 0.09, 12, 0, 0.94, 0, C.iron);
  const shield = new THREE.CylinderGeometry(0.14, 0.14, 0.06, 10);
  shield.rotateZ(Math.PI / 2); shield.translate(-0.56, 0.78, 0.02); builder.add(shield, C.red);
  builder.octa(0.055, -0.59, 0.78, 0.02, C.iron);
}
function addTierTwo(builder) {
  addTorusFlat(builder, 0.72, 0.04, 0.24, C.gold);
  addTorusFlat(builder, 0.62, 0.03, 1.24, C.gold);
}
export function buildArcherTower(tier = 0) {
  const level = clampTier(tier);
  const builder = createBuilder();
  builder.part(TPART.BASE);
  addBase(builder);
  addBody(builder);
  addDeck(builder);
  addFlag(builder, level);
  addArcher(builder, level);
  addDrawArm(builder);
  if (level >= 1) addTierOne(builder);
  if (level >= 2) addTierTwo(builder);
  return builder.build();
}
