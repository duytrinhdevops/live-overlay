import * as THREE from 'three';
import { createBuilder } from './builder.js';
import { TPART } from '../rig.js';

const COLORS = Object.freeze({
  stone: '#8c93a3',
  wood: '#a8672b',
  iron: '#2c303a',
  barrel: '#3a3d48',
  rim: '#1f2128',
  red: '#e63b3b',
  gold: '#ffc83d',
});

const BASE = Object.freeze({
  lowerTopRadius: 0.66,
  lowerBottomRadius: 0.72,
  lowerHeight: 0.26,
  lowerY: 0.13,
  lowerSegments: 14,
  upperTopRadius: 0.58,
  upperBottomRadius: 0.64,
  upperHeight: 0.16,
  upperY: 0.34,
  upperSegments: 12,
});

const FRAME = Object.freeze({
  cheekWidth: 0.2,
  cheekHeight: 0.64,
  cheekDepth: 0.86,
  cheekX: 0.32,
  cheekY: 0.74,
  cheekZ: -0.02,
  crossbarWidth: 0.72,
  crossbarHeight: 0.14,
  crossbarDepth: 0.18,
  crossbarY: 0.54,
  frontZ: 0.34,
  backZ: -0.34,
  upperBackWidth: 0.66,
  upperBackHeight: 0.12,
  upperBackDepth: 0.16,
  upperBackY: 0.96,
  upperBackZ: -0.35,
  supportWidth: 0.38,
  supportHeight: 0.2,
  supportDepth: 0.42,
  supportY: 0.86,
  supportZ: 0.02,
  strapWidth: 0.055,
  strapHeight: 0.56,
  strapDepth: 0.11,
  strapX: 0.4475,
  strapY: 0.73,
  strapFrontZ: 0.2,
  strapBackZ: -0.26,
  axleRadius: 0.065,
  axleLength: 1.46,
  axleY: 0.34,
  axleZ: 0.04,
  axleSegments: 8,
  pinRadius: 0.055,
  pinLength: 0.9,
  pinY: 0.85,
  pinZ: 0,
  wheelRadius: 0.34,
  wheelWidth: 0.17,
  wheelX: 0.62,
  wheelY: 0.34,
  wheelZ: 0.04,
  wheelSegments: 12,
  hubRadius: 0.1,
  hubWidth: 0.21,
  hubSegments: 8,
});

const BARREL = Object.freeze({
  tilt: (25 * Math.PI) / 180,
  centerY: 1.02,
  centerZ: 0.12,
  bodyRadius: 0.215,
  bodyLength: 1.02,
  bodySegments: 12,
  breechRadius: 0.245,
  breechLength: 0.19,
  breechOffset: -0.52,
  muzzleBottomRadius: 0.215,
  muzzleTopRadius: 0.285,
  muzzleLength: 0.24,
  muzzleOffset: 0.59,
  rimRadius: 0.315,
  rimLength: 0.09,
  rimOffset: 0.73,
  bandRadius: 0.245,
  bandLength: 0.075,
  bandSegments: 12,
  tier0Bands: [0.12],
  tier1Bands: [-0.18, 0.18],
  tier2Bands: [-0.3, 0.04, 0.34],
});

const SHIELD = Object.freeze({
  radius: 0.33,
  thickness: 0.12,
  y: 0.92,
  z: 0.5,
  segments: 12,
  bossRadius: 0.085,
  bossZ: 0.585,
  rimRadius: 0.39,
  rimThickness: 0.075,
  rimZ: 0.465,
  flameZ: 0.6,
  flameCenterRadius: 0.09,
  flameCenterHeight: 0.24,
  flameCenterY: 0.99,
  flameSideRadius: 0.065,
  flameSideHeight: 0.17,
  flameSideX: 0.095,
  flameSideY: 0.95,
  flameSideTilt: 0.36,
  flameFlat: 0.35,
  flameSegments: 5,
});

const BALL = Object.freeze({
  radius: 0.135,
  firstX: -0.62,
  firstZ: 0.41,
  secondX: -0.43,
  secondZ: 0.6,
  widthSegments: 8,
  heightSegments: 6,
});

function clampTier(tier) {
  const value = Number(tier);
  if (!Number.isFinite(value)) return 0;
  return Math.min(2, Math.max(0, Math.trunc(value)));
}

function barrelPoint(offset) {
  return {
    y: BARREL.centerY + Math.cos(BARREL.tilt) * offset,
    z: BARREL.centerZ + Math.sin(BARREL.tilt) * offset,
  };
}

// Nòng nghiêng được dựng bằng cyl rồi xoay bằng ma trận để giữ đúng hướng +Z.
function addBarrelCylinder(builder, topRadius, bottomRadius, height, segments, offset, color) {
  const geometry = new THREE.CylinderGeometry(topRadius, bottomRadius, height, segments);
  const point = barrelPoint(offset);
  const matrix = new THREE.Matrix4().makeRotationX(BARREL.tilt);
  matrix.setPosition(0, point.y, point.z);
  builder.add(geometry, color, matrix);
}

function addXAxisCylinder(builder, radius, height, segments, x, y, z, color) {
  const geometry = new THREE.CylinderGeometry(radius, radius, height, segments);
  const matrix = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  matrix.setPosition(x, y, z);
  builder.add(geometry, color, matrix);
}

function addZAxisCylinder(builder, radius, height, segments, x, y, z, color) {
  const geometry = new THREE.CylinderGeometry(radius, radius, height, segments);
  const matrix = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  matrix.setPosition(x, y, z);
  builder.add(geometry, color, matrix);
}

function addBall(builder, radius, x, y, z, color) {
  const geometry = new THREE.SphereGeometry(radius, BALL.widthSegments, BALL.heightSegments);
  geometry.translate(x, y, z);
  builder.add(geometry, color);
}

function addFlameTongue(builder, radius, height, x, y, z, tiltZ, color) {
  const geometry = new THREE.ConeGeometry(radius, height, SHIELD.flameSegments);
  geometry.scale(1, 1, SHIELD.flameFlat);
  if (tiltZ) geometry.rotateZ(tiltZ);
  geometry.translate(x, y, z);
  builder.add(geometry, color);
}

function addBase(builder) {
  builder.cyl(
    BASE.lowerTopRadius, BASE.lowerBottomRadius, BASE.lowerHeight, BASE.lowerSegments,
    0, BASE.lowerY, 0, COLORS.stone,
  );
  builder.cyl(
    BASE.upperTopRadius, BASE.upperBottomRadius, BASE.upperHeight, BASE.upperSegments,
    0, BASE.upperY, 0, COLORS.stone,
  );
}

function addFrame(builder) {
  for (const side of [-1, 1]) {
    builder.box(
      FRAME.cheekWidth, FRAME.cheekHeight, FRAME.cheekDepth,
      side * FRAME.cheekX, FRAME.cheekY, FRAME.cheekZ, COLORS.wood,
    );
  }
  for (const z of [FRAME.frontZ, FRAME.backZ]) {
    builder.box(
      FRAME.crossbarWidth, FRAME.crossbarHeight, FRAME.crossbarDepth,
      0, FRAME.crossbarY, z, COLORS.wood,
    );
  }
  builder.box(
    FRAME.upperBackWidth, FRAME.upperBackHeight, FRAME.upperBackDepth,
    0, FRAME.upperBackY, FRAME.upperBackZ, COLORS.wood,
  );
  builder.box(
    FRAME.supportWidth, FRAME.supportHeight, FRAME.supportDepth,
    0, FRAME.supportY, FRAME.supportZ, COLORS.wood,
  );
  for (const side of [-1, 1]) {
    for (const z of [FRAME.strapFrontZ, FRAME.strapBackZ]) {
      builder.box(
        FRAME.strapWidth, FRAME.strapHeight, FRAME.strapDepth,
        side * FRAME.strapX, FRAME.strapY, z, COLORS.iron,
      );
    }
  }
  addXAxisCylinder(
    builder, FRAME.pinRadius, FRAME.pinLength, FRAME.axleSegments,
    0, FRAME.pinY, FRAME.pinZ, COLORS.iron,
  );
}

function addWheels(builder) {
  addXAxisCylinder(
    builder, FRAME.axleRadius, FRAME.axleLength, FRAME.axleSegments,
    0, FRAME.axleY, FRAME.axleZ, COLORS.iron,
  );
  for (const side of [-1, 1]) {
    addXAxisCylinder(
      builder, FRAME.wheelRadius, FRAME.wheelWidth, FRAME.wheelSegments,
      side * FRAME.wheelX, FRAME.wheelY, FRAME.wheelZ, COLORS.wood,
    );
    addXAxisCylinder(
      builder, FRAME.hubRadius, FRAME.hubWidth, FRAME.hubSegments,
      side * FRAME.wheelX, FRAME.wheelY, FRAME.wheelZ, COLORS.iron,
    );
  }
}

function addBarrel(builder, level) {
  const barrelColor = level === 2 ? COLORS.gold : COLORS.barrel;
  addBarrelCylinder(
    builder, BARREL.bodyRadius, BARREL.bodyRadius, BARREL.bodyLength,
    BARREL.bodySegments, 0, barrelColor,
  );
  addBarrelCylinder(
    builder, BARREL.breechRadius, BARREL.breechRadius, BARREL.breechLength,
    BARREL.bodySegments, BARREL.breechOffset, COLORS.barrel,
  );
  addBarrelCylinder(
    builder, BARREL.muzzleTopRadius, BARREL.muzzleBottomRadius, BARREL.muzzleLength,
    BARREL.bodySegments, BARREL.muzzleOffset, barrelColor,
  );
  addBarrelCylinder(
    builder, BARREL.rimRadius, BARREL.rimRadius, BARREL.rimLength,
    BARREL.bodySegments, BARREL.rimOffset, COLORS.rim,
  );

  const bandOffsets = level === 0
    ? BARREL.tier0Bands
    : level === 1
      ? BARREL.tier1Bands
      : BARREL.tier2Bands;
  const bandColor = level === 0 ? COLORS.iron : level === 1 ? COLORS.red : COLORS.gold;
  for (const offset of bandOffsets) {
    addBarrelCylinder(
      builder, BARREL.bandRadius, BARREL.bandRadius, BARREL.bandLength,
      BARREL.bandSegments, offset, bandColor,
    );
  }
}

function addShield(builder, level) {
  addZAxisCylinder(
    builder, SHIELD.radius, SHIELD.thickness, SHIELD.segments,
    0, SHIELD.y, SHIELD.z, COLORS.red,
  );
  if (level === 1) {
    addBall(builder, SHIELD.bossRadius, 0, SHIELD.y, SHIELD.bossZ, COLORS.iron);
    return;
  }
  addZAxisCylinder(
    builder, SHIELD.rimRadius, SHIELD.rimThickness, SHIELD.segments,
    0, SHIELD.y, SHIELD.rimZ, COLORS.gold,
  );
  addFlameTongue(
    builder, SHIELD.flameCenterRadius, SHIELD.flameCenterHeight,
    0, SHIELD.flameCenterY, SHIELD.flameZ, 0, COLORS.gold,
  );
  addFlameTongue(
    builder, SHIELD.flameSideRadius, SHIELD.flameSideHeight,
    -SHIELD.flameSideX, SHIELD.flameSideY, SHIELD.flameZ, SHIELD.flameSideTilt, COLORS.gold,
  );
  addFlameTongue(
    builder, SHIELD.flameSideRadius, SHIELD.flameSideHeight,
    SHIELD.flameSideX, SHIELD.flameSideY, SHIELD.flameZ, -SHIELD.flameSideTilt, COLORS.gold,
  );
}

function addCannonballs(builder) {
  addBall(builder, BALL.radius, BALL.firstX, BALL.radius, BALL.firstZ, COLORS.barrel);
  addBall(builder, BALL.radius, BALL.secondX, BALL.radius, BALL.secondZ, COLORS.barrel);
}

export function buildCannonTower(tier) {
  const level = clampTier(tier);
  const builder = createBuilder();

  builder.part(TPART.BASE);
  addBase(builder);
  addFrame(builder);
  addWheels(builder);

  builder.part(TPART.RECOIL);
  addBarrel(builder, level);

  builder.part(TPART.BASE);
  if (level >= 1) addShield(builder, level);
  if (level === 2) addCannonballs(builder);

  return builder.build();
}
