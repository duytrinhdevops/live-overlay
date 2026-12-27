import * as THREE from 'three';
import { PART } from '../rig.js';
import { createBuilder } from './builder.js';

const COLORS = Object.freeze({
  orcSkin: '#7ccf3f',
  bossSkin: '#9a55e8',
  armor: '#aab4c8',
  blade: '#d5dbe8',
  hammer: '#b8c0d0',
  gold: '#ffd23f',
  wood: '#a8672b',
  leather: '#8a5a2b',
  white: '#ffffff',
  ivory: '#f5f0dd',
  black: '#15151d',
  bossPupil: '#35e0ff',
  redGem: '#ff3344',
  cloak: '#e0303a',
});

const FACE = Object.freeze({
  eyeRadius: 0.07, eyeX: 0.095, eyeY: 0.76,
  pupilRadius: 0.036, pupilZOffset: 0.055,
  browW: 0.13, browH: 0.035, browD: 0.05, browX: 0.095, browY: 0.85, browTilt: 0.38,
  mouthW: 0.17, mouthH: 0.05, mouthD: 0.03, mouthY: 0.665,
  tuskRadius: 0.028, tuskHeight: 0.09, tuskX: 0.082, tuskY: 0.685,
});

const ORC = Object.freeze({
  headRadius: 0.25, headY: 0.74, headZ: 0.03,
  helmetRadius: 0.255, helmetScaleY: 0.62, helmetY: 0.87, helmetZ: 0.02,
  helmetRimRadius: 0.245, helmetRimTube: 0.01,
  hornRadius: 0.065, hornHeight: 0.22, hornX: 0.26, hornY: 0.93, hornTilt: 0.7,
  bodyRadius: 0.24, bodyY: 0.45, bodySquash: 0.9,
  chestW: 0.26, chestH: 0.16, chestD: 0.06, chestY: 0.45, chestZ: 0.22,
  studRadius: 0.022, studX: 0.09, studY: 0.05, studZ: 0.255,
  beltRadius: 0.245, beltHeight: 0.06, beltY: 0.30, buckleRadius: 0.035, buckleZ: 0.248,
  shoulderRadius: 0.14, shoulderX: 0.33, shoulderY: 0.60,
  armRadius: 0.06,
  leftHandX: -0.40, leftHandY: 0.39, leftHandZ: 0.08,
  rightHandX: 0.42, rightHandY: 0.41, rightHandZ: 0.26,
  handW: 0.13, handH: 0.11, handD: 0.13,
  legRadius: 0.105, legHeight: 0.27, legX: 0.14, legY: 0.165,
  bootW: 0.21, bootH: 0.12, bootD: 0.29, bootY: 0.06, bootZ: 0.05,
  axeHandleRadius: 0.025, axeHandleHeight: 0.66, axeHandleX: 0.44, axeHandleY: 0.45, axeZ: 0.30,
  axePommelRadius: 0.03, axePommelY: 0.10,
  axeBladeW: 0.26, axeBladeH: 0.24, axeBladeD: 0.05, axeBladeX: 0.58, axeBladeY: 0.67,
});

const BOSS = Object.freeze({
  headRadius: 0.27, headY: 0.75, headZ: 0.05,
  bodyRadius: 0.25, bodyY: 0.45, bodySquash: 0.9,
  beltRadius: 0.255, beltHeight: 0.065, beltY: 0.305, beltGemRadius: 0.045, beltGemZ: 0.255,
  legRadius: 0.11, legHeight: 0.27, legX: 0.14, legY: 0.165,
  bootW: 0.22, bootH: 0.13, bootD: 0.31, bootY: 0.065, bootZ: 0.05,
  shoulderRadius: 0.16, shoulderX: 0.37, shoulderY: 0.62,
  spikeRadius: 0.04, spikeHeight: 0.13,
  spikeInnerX: 0.35, spikeInnerY: 0.75, spikeInnerTilt: 0.18,
  spikeOuterX: 0.46, spikeOuterY: 0.70, spikeOuterTilt: 0.62,
  armRadius: 0.07,
  leftHandX: -0.43, leftHandY: 0.39, leftHandZ: 0.12,
  rightHandX: 0.44, rightHandY: 0.41, rightHandZ: 0.26,
  handW: 0.14, handH: 0.13, handD: 0.14,
  hairRadius: 0.14, hairX: 0.25, hairY: 0.84, hairZ: -0.14,
  beardCenterRadius: 0.10, beardCenterY: 0.52, beardCenterZ: 0.24,
  beardSideRadius: 0.08, beardSideX: 0.10, beardSideY: 0.54, beardSideZ: 0.23,
  moustacheRadius: 0.055, moustacheX: 0.09, moustacheY: 0.70,
  crownRadius: 0.19, crownHeight: 0.08, crownY: 1.02,
  crownPointRadius: 0.035, crownPointHeight: 0.10, crownPointY: 1.09,
  crownGemRadius: 0.045, crownGemZ: 0.245,
  cloakW: 0.70, cloakH: 0.53, cloakD: 0.05, cloakY: 0.415, cloakZ: -0.26,
  hammerHandleRadius: 0.03, hammerHandleHeight: 0.70, hammerHandleX: 0.46, hammerHandleY: 0.47, hammerZ: 0.30,
  hammerPommelRadius: 0.04, hammerPommelY: 0.10,
  hammerHeadW: 0.30, hammerHeadH: 0.22, hammerHeadD: 0.22, hammerHeadX: 0.61, hammerHeadY: 0.72,
  hammerTrimW: 0.32, hammerTrimH: 0.045, hammerTrimD: 0.24, hammerTrimX: 0.61,
  hammerTrimLowY: 0.62, hammerTrimHighY: 0.82,
});

const ORC_FACE_Z = ORC.headZ + ORC.headRadius - 0.01;
const BOSS_FACE_Z = BOSS.headZ + BOSS.headRadius - 0.01;
const UP = new THREE.Vector3(0, 1, 0);

function addSphere(builder, radius, x, y, z, color, sx, sy, sz, widthSegments, heightSegments) {
  const geometry = new THREE.SphereGeometry(radius, widthSegments, heightSegments);
  geometry.scale(sx, sy, sz);
  geometry.translate(x, y, z);
  builder.add(geometry, color);
}

function addLeanCone(builder, radius, height, x, y, z, tiltZ, color, segments = 6) {
  const geometry = new THREE.ConeGeometry(radius, height, segments, 1);
  geometry.rotateZ(tiltZ);
  geometry.translate(x, y, z);
  builder.add(geometry, color);
}

function addLimb(builder, fromX, fromY, fromZ, toX, toY, toZ, radius, color, segments = 6) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dz = toZ - fromZ;
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const geometry = new THREE.CylinderGeometry(radius, radius * 1.05, length, segments, 1);
  const direction = new THREE.Vector3(dx, dy, dz).normalize();
  const quaternion = new THREE.Quaternion().setFromUnitVectors(UP, direction);
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3((fromX + toX) * 0.5, (fromY + toY) * 0.5, (fromZ + toZ) * 0.5),
    quaternion,
    new THREE.Vector3(1, 1, 1),
  );
  builder.add(geometry, color, matrix);
}

function addFace(builder, faceZ, pupilColor, browColor) {
  for (const side of [-1, 1]) {
    builder.sphere(FACE.eyeRadius, side * FACE.eyeX, FACE.eyeY, faceZ, COLORS.white);
    builder.sphere(FACE.pupilRadius, side * FACE.eyeX, FACE.eyeY, faceZ + FACE.pupilZOffset, pupilColor);
    const brow = new THREE.BoxGeometry(FACE.browW, FACE.browH, FACE.browD);
    brow.rotateZ(side * FACE.browTilt);
    brow.translate(side * FACE.browX, FACE.browY, faceZ);
    builder.add(brow, browColor);
    builder.cone(FACE.tuskRadius, FACE.tuskHeight, 6, side * FACE.tuskX, FACE.tuskY, faceZ, COLORS.ivory);
  }
  builder.box(FACE.mouthW, FACE.mouthH, FACE.mouthD, 0, FACE.mouthY, faceZ, COLORS.black);
}

export function buildOrc() {
  const builder = createBuilder();

  builder.part(PART.LEG_L);
  builder.cyl(ORC.legRadius, ORC.legRadius * 1.05, ORC.legHeight, 6, -ORC.legX, ORC.legY, 0, COLORS.leather);
  builder.box(ORC.bootW, ORC.bootH, ORC.bootD, -ORC.legX, ORC.bootY, ORC.bootZ, COLORS.leather);

  builder.part(PART.LEG_R);
  builder.cyl(ORC.legRadius, ORC.legRadius * 1.05, ORC.legHeight, 6, ORC.legX, ORC.legY, 0, COLORS.leather);
  builder.box(ORC.bootW, ORC.bootH, ORC.bootD, ORC.legX, ORC.bootY, ORC.bootZ, COLORS.leather);

  builder.part(PART.BODY);
  builder.sphere(ORC.bodyRadius, 0, ORC.bodyY, 0, COLORS.orcSkin, ORC.bodySquash);
  builder.box(ORC.chestW, ORC.chestH, ORC.chestD, 0, ORC.chestY, ORC.chestZ, COLORS.armor);
  for (const side of [-1, 1]) {
    builder.octa(ORC.studRadius, side * ORC.studX, ORC.chestY - ORC.studY, ORC.studZ, COLORS.gold);
    builder.octa(ORC.studRadius, side * ORC.studX, ORC.chestY + ORC.studY, ORC.studZ, COLORS.gold);
  }
  builder.cyl(ORC.beltRadius, ORC.beltRadius, ORC.beltHeight, 8, 0, ORC.beltY, 0, COLORS.leather);
  builder.octa(ORC.buckleRadius, 0, ORC.beltY, ORC.buckleZ, COLORS.gold);

  builder.part(PART.ARM_L);
  addSphere(builder, ORC.shoulderRadius, -ORC.shoulderX, ORC.shoulderY, 0, COLORS.armor, 1, 1, 1, 8, 6);
  addLimb(builder, -0.34, 0.64, 0, ORC.leftHandX, ORC.leftHandY, ORC.leftHandZ, ORC.armRadius, COLORS.orcSkin);
  builder.box(ORC.handW, ORC.handH, ORC.handD, ORC.leftHandX, ORC.leftHandY, ORC.leftHandZ, COLORS.orcSkin);

  builder.part(PART.ARM_R);
  addSphere(builder, ORC.shoulderRadius, ORC.shoulderX, ORC.shoulderY, 0, COLORS.armor, 1, 1, 1, 8, 6);
  addLimb(builder, 0.34, 0.64, 0, ORC.rightHandX, ORC.rightHandY, ORC.rightHandZ, ORC.armRadius, COLORS.orcSkin);
  builder.box(ORC.handW, ORC.handH, ORC.handD, ORC.rightHandX, ORC.rightHandY, ORC.rightHandZ, COLORS.orcSkin);
  builder.cyl(ORC.axeHandleRadius, ORC.axeHandleRadius * 1.08, ORC.axeHandleHeight, 6, ORC.axeHandleX, ORC.axeHandleY, ORC.axeZ, COLORS.wood);
  builder.octa(ORC.axePommelRadius, ORC.axeHandleX, ORC.axePommelY, ORC.axeZ, COLORS.gold);
  builder.box(ORC.axeBladeW, ORC.axeBladeH, ORC.axeBladeD, ORC.axeBladeX, ORC.axeBladeY, ORC.axeZ, COLORS.blade);

  builder.part(PART.HEAD);
  builder.sphere(ORC.headRadius, 0, ORC.headY, ORC.headZ, COLORS.orcSkin);
  const helmet = new THREE.SphereGeometry(
    ORC.helmetRadius, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2,
  );
  helmet.scale(1, ORC.helmetScaleY, 1);
  helmet.translate(0, ORC.helmetY, ORC.helmetZ);
  builder.add(helmet, COLORS.armor);
  builder.torus(ORC.helmetRimRadius, ORC.helmetRimTube, 0, ORC.helmetY, ORC.helmetZ, COLORS.gold, Math.PI / 2);
  for (const side of [-1, 1]) {
    addLeanCone(builder, ORC.hornRadius, ORC.hornHeight, side * ORC.hornX, ORC.hornY, 0, -side * ORC.hornTilt, COLORS.ivory);
  }
  addFace(builder, ORC_FACE_Z, COLORS.black, COLORS.black);

  return builder.build();
}

export function buildBoss() {
  const builder = createBuilder();

  builder.part(PART.LEG_L);
  builder.cyl(BOSS.legRadius, BOSS.legRadius * 1.05, BOSS.legHeight, 6, -BOSS.legX, BOSS.legY, 0, COLORS.leather);
  builder.box(BOSS.bootW, BOSS.bootH, BOSS.bootD, -BOSS.legX, BOSS.bootY, BOSS.bootZ, COLORS.leather);

  builder.part(PART.LEG_R);
  builder.cyl(BOSS.legRadius, BOSS.legRadius * 1.05, BOSS.legHeight, 6, BOSS.legX, BOSS.legY, 0, COLORS.leather);
  builder.box(BOSS.bootW, BOSS.bootH, BOSS.bootD, BOSS.legX, BOSS.bootY, BOSS.bootZ, COLORS.leather);

  builder.part(PART.BODY);
  builder.sphere(BOSS.bodyRadius, 0, BOSS.bodyY, 0, COLORS.bossSkin, BOSS.bodySquash);
  builder.cyl(BOSS.beltRadius, BOSS.beltRadius, BOSS.beltHeight, 10, 0, BOSS.beltY, 0, COLORS.gold);
  builder.octa(BOSS.beltGemRadius, 0, BOSS.beltY, BOSS.beltGemZ, COLORS.redGem);

  builder.part(PART.ARM_L);
  addSphere(builder, BOSS.shoulderRadius, -BOSS.shoulderX, BOSS.shoulderY, 0, COLORS.gold, 1, 1, 1, 8, 6);
  addLeanCone(builder, BOSS.spikeRadius, BOSS.spikeHeight, -BOSS.spikeInnerX, BOSS.spikeInnerY, 0, BOSS.spikeInnerTilt, COLORS.gold);
  addLeanCone(builder, BOSS.spikeRadius, BOSS.spikeHeight, -BOSS.spikeOuterX, BOSS.spikeOuterY, 0, BOSS.spikeOuterTilt, COLORS.gold);
  addLimb(builder, -0.38, 0.64, 0, BOSS.leftHandX, BOSS.leftHandY, BOSS.leftHandZ, BOSS.armRadius, COLORS.bossSkin);
  builder.box(BOSS.handW, BOSS.handH, BOSS.handD, BOSS.leftHandX, BOSS.leftHandY, BOSS.leftHandZ, COLORS.bossSkin);

  builder.part(PART.ARM_R);
  addSphere(builder, BOSS.shoulderRadius, BOSS.shoulderX, BOSS.shoulderY, 0, COLORS.gold, 1, 1, 1, 8, 6);
  addLeanCone(builder, BOSS.spikeRadius, BOSS.spikeHeight, BOSS.spikeInnerX, BOSS.spikeInnerY, 0, -BOSS.spikeInnerTilt, COLORS.gold);
  addLeanCone(builder, BOSS.spikeRadius, BOSS.spikeHeight, BOSS.spikeOuterX, BOSS.spikeOuterY, 0, -BOSS.spikeOuterTilt, COLORS.gold);
  addLimb(builder, 0.38, 0.64, 0, BOSS.rightHandX, BOSS.rightHandY, BOSS.rightHandZ, BOSS.armRadius, COLORS.bossSkin);
  builder.box(BOSS.handW, BOSS.handH, BOSS.handD, BOSS.rightHandX, BOSS.rightHandY, BOSS.rightHandZ, COLORS.bossSkin);
  builder.cyl(BOSS.hammerHandleRadius, BOSS.hammerHandleRadius * 1.08, BOSS.hammerHandleHeight, 6, BOSS.hammerHandleX, BOSS.hammerHandleY, BOSS.hammerZ, COLORS.wood);
  builder.octa(BOSS.hammerPommelRadius, BOSS.hammerHandleX, BOSS.hammerPommelY, BOSS.hammerZ, COLORS.gold);
  builder.box(BOSS.hammerHeadW, BOSS.hammerHeadH, BOSS.hammerHeadD, BOSS.hammerHeadX, BOSS.hammerHeadY, BOSS.hammerZ, COLORS.hammer);
  builder.box(BOSS.hammerTrimW, BOSS.hammerTrimH, BOSS.hammerTrimD, BOSS.hammerTrimX, BOSS.hammerTrimLowY, BOSS.hammerZ, COLORS.gold);
  builder.box(BOSS.hammerTrimW, BOSS.hammerTrimH, BOSS.hammerTrimD, BOSS.hammerTrimX, BOSS.hammerTrimHighY, BOSS.hammerZ, COLORS.gold);

  builder.part(PART.HEAD);
  builder.sphere(BOSS.headRadius, 0, BOSS.headY, BOSS.headZ, COLORS.bossSkin);
  for (const side of [-1, 1]) {
    addSphere(builder, BOSS.hairRadius, side * BOSS.hairX, BOSS.hairY, BOSS.hairZ, COLORS.white, 1, 0.95, 1, 8, 6);
  }
  addFace(builder, BOSS_FACE_Z, COLORS.bossPupil, COLORS.white);
  for (const side of [-1, 1]) {
    addSphere(
      builder, BOSS.moustacheRadius, side * BOSS.moustacheX, BOSS.moustacheY, BOSS_FACE_Z,
      COLORS.white, 1.35, 0.55, 0.55, 6, 4,
    );
    addSphere(
      builder, BOSS.beardSideRadius, side * BOSS.beardSideX, BOSS.beardSideY, BOSS.beardSideZ,
      COLORS.white, 1, 1, 1, 8, 6,
    );
  }
  addSphere(
    builder, BOSS.beardCenterRadius, 0, BOSS.beardCenterY, BOSS.beardCenterZ,
    COLORS.white, 1, 1, 1, 8, 6,
  );
  const crown = new THREE.CylinderGeometry(BOSS.crownRadius, BOSS.crownRadius, BOSS.crownHeight, 10, 1, true);
  crown.translate(0, BOSS.crownY, BOSS.headZ);
  builder.add(crown, COLORS.gold);
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const x = Math.sin(angle) * BOSS.crownRadius;
    const z = BOSS.headZ + Math.cos(angle) * BOSS.crownRadius;
    builder.cone(BOSS.crownPointRadius, BOSS.crownPointHeight, 6, x, BOSS.crownPointY, z, COLORS.gold);
  }
  builder.octa(BOSS.crownGemRadius, 0, BOSS.crownY, BOSS.crownGemZ, COLORS.redGem);

  builder.part(PART.EXTRA);
  builder.box(BOSS.cloakW, BOSS.cloakH, BOSS.cloakD, 0, BOSS.cloakY, BOSS.cloakZ, COLORS.cloak);

  return builder.build();
}
