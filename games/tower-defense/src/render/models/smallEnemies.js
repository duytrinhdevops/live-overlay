// Mô hình quái nhỏ chunky cho Thủ thành V3.
import * as THREE from 'three';
import { createBuilder } from './builder.js';
import { PART } from '../rig.js';

const COLORS = Object.freeze({
  slime: '#8ee03c',
  slimeLight: '#d2ff8a',
  slimeTongue: '#ff7aa8',
  white: '#ffffff',
  dark: '#24331c',
  goblinSkin: '#8ee03c',
  goblinSkinDark: '#5a9a3a',
  goblinTunic: '#8a5a2b',
  goblinLeather: '#6b4628',
  red: '#ff3b3b',
  yellow: '#ffc83d',
  eyeYellowWhite: '#fff2a8',
  knifeGray: '#e3e9f5',
  black: '#171a1f',
  ivory: '#f5f0dd',
});

const SLIME = Object.freeze({
  bodyRadius: 0.46, bodyScaleX: 1, bodyScaleY: 0.85, bodyScaleZ: 1, bodyY: 0.4,
  dropRadius: 0.14, dropHeight: 0.22, dropY: 0.82, dropSegments: 6,
  highlightRadius: 0.085, highlightX: -0.18, highlightY: 0.69, highlightZ: 0.25,
  highlightScaleX: 1.05, highlightScaleY: 0.72, highlightScaleZ: 0.35,
  highlightWidth: 8, highlightHeight: 6,
  eyeRadius: 0.11, eyeX: 0.14, eyeY: 0.52, eyeZ: 0.38,
  eyeScaleX: 1, eyeScaleY: 1, eyeScaleZ: 1, eyeWidth: 8, eyeHeight: 6,
  pupilRadius: 0.06, pupilX: 0.14, pupilY: 0.52, pupilZ: 0.46,
  pupilScaleZ: 1, pupilWidth: 6, pupilHeight: 4,
  browW: 0.18, browH: 0.05, browD: 0.07, browX: 0.15, browY: 0.675, browZ: 0.31, browTilt: 0.4,
  mouthRadius: 0.11, mouthX: 0, mouthY: 0.3, mouthZ: 0.45,
  mouthScaleX: 1.3, mouthScaleY: 0.82, mouthScaleZ: 0.35, mouthWidth: 8, mouthHeight: 6,
  tongueRadius: 0.062, tongueX: 0, tongueY: 0.265, tongueZ: 0.492,
  tongueScaleX: 1, tongueScaleY: 0.65, tongueScaleZ: 0.42, tongueWidth: 6, tongueHeight: 4,
  droplets: Object.freeze([
    Object.freeze({ radius: 0.048, x: -0.42, y: 0.044, z: 0.14, squash: 0.86 }),
    Object.freeze({ radius: 0.042, x: 0.41, y: 0.037, z: 0.09, squash: 0.84 }),
    Object.freeze({ radius: 0.038, x: -0.23, y: 0.034, z: 0.36, squash: 0.8 }),
    Object.freeze({ radius: 0.034, x: 0.25, y: 0.03, z: 0.34, squash: 0.8 }),
  ]),
});

const GOBLIN = Object.freeze({
  headRadius: 0.27, headY: 0.74, headZ: 0.03, headScaleY: 1, headWidth: 10, headHeight: 8,
  earRadius: 0.12, earHeight: 0.28, earX: 0.33, earY: 0.78, earTilt: 1.38,
  earVerticalScale: 0.82, earDepthScale: 0.52,
  bandRadius: 0.236, bandTube: 0.032, bandY: 0.895, bandZ: 0.03,
  knotRadius: 0.048, knotY: 0.89, knotZ: -0.23,
  tailW: 0.085, tailH: 0.058, tailD: 0.3, tailX: 0.13,
  tailLeftY: 0.86, tailRightY: 0.8, tailZ: -0.36, tailRoll: 0.22, tailYaw: 0.38,
  eyeRadius: 0.075, eyeX: 0.1, eyeY: 0.77, eyeZ: 0.27,
  eyeScaleY: 1, eyeScaleZ: 1, eyeWidth: 8, eyeHeight: 6,
  pupilRadius: 0.04, pupilX: 0.095, pupilY: 0.765, pupilZ: 0.335,
  pupilScaleZ: 1, pupilWidth: 6, pupilHeight: 4,
  browW: 0.15, browH: 0.045, browD: 0.055, browX: 0.105, browY: 0.842, browZ: 0.275, browTilt: 0.38,
  noseRadius: 0.055, noseY: 0.72, noseZ: 0.3, noseWidth: 6, noseHeight: 4,
  mouthW: 0.17, mouthH: 0.05, mouthD: 0.045, mouthX: 0, mouthY: 0.625, mouthZ: 0.29, mouthTilt: -0.1,
  fangRadius: 0.026, fangHeight: 0.08, fangX: 0.065, fangY: 0.65, fangZ: 0.315,
  bodyRadius: 0.19, bodyY: 0.44, bodyScaleY: 1, bodyScaleZ: 1, bodyWidth: 10, bodyHeight: 8,
  beltRadius: 0.195, beltHeight: 0.06, beltY: 0.33, beltSegments: 10, beltScaleZ: 1,
  buckleW: 0.07, buckleH: 0.075, buckleD: 0.045, buckleY: 0.33, buckleZ: 0.198,
  hipRadius: 0.088,
  legRadiusTop: 0.075, legRadiusBottom: 0.09, legHeight: 0.21, legX: 0.14, legY: 0.195, legSegments: 6,
  footW: 0.19, footH: 0.1, footD: 0.27, footX: 0.15, footY: 0.05, footZ: 0.055,
  armRadius: 0.07, shoulderRadius: 0.095, handRadius: 0.095,
  leftShoulderX: -0.3, leftShoulderY: 0.64, leftShoulderZ: 0,
  leftHandX: -0.38, leftHandY: 0.37, leftHandZ: 0.1,
  rightShoulderX: 0.3, rightShoulderY: 0.64, rightShoulderZ: 0,
  rightHandX: 0.38, rightHandY: 0.42, rightHandZ: 0.19,
  knifeX: 0.39, knifeZ: 0.26, knifeHandleRadius: 0.028, knifeHandleHeight: 0.18, knifeHandleY: 0.52,
  knifeGuardW: 0.11, knifeGuardH: 0.035, knifeGuardD: 0.055, knifeGuardY: 0.62,
  knifeBladeW: 0.07, knifeBladeH: 0.3, knifeBladeD: 0.04, knifeBladeY: 0.78,
});

const UP = new THREE.Vector3(0, 1, 0);

function addShapedSphere(builder, radius, x, y, z, color, sx, sy, sz, widthSegments, heightSegments) {
  const geometry = new THREE.SphereGeometry(radius, widthSegments, heightSegments);
  geometry.scale(sx, sy, sz);
  geometry.translate(x, y, z);
  builder.add(geometry, color);
}

function addTiltedBox(builder, w, h, d, x, y, z, tiltZ, color) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  if (tiltZ) geometry.rotateZ(tiltZ);
  geometry.translate(x, y, z);
  builder.add(geometry, color);
}

function addFlattenedCone(builder, radius, height, x, y, z, tiltZ, verticalScale, depthScale, color, segments = 6) {
  const geometry = new THREE.ConeGeometry(radius, height, segments, 1);
  geometry.scale(verticalScale, 1, depthScale);
  geometry.rotateZ(tiltZ);
  geometry.translate(x, y, z);
  builder.add(geometry, color);
}

function addRibbon(builder, w, h, d, x, y, z, rollX, yawY, color) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  if (rollX) geometry.rotateX(rollX);
  if (yawY) geometry.rotateY(yawY);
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

export function buildSlime() {
  const builder = createBuilder();
  builder.part(PART.BODY);

  addShapedSphere(
    builder, SLIME.bodyRadius, 0, SLIME.bodyY, 0, COLORS.slime,
    SLIME.bodyScaleX, SLIME.bodyScaleY, SLIME.bodyScaleZ, 10, 8,
  );
  builder.cone(SLIME.dropRadius, SLIME.dropHeight, SLIME.dropSegments, 0, SLIME.dropY, 0, COLORS.slime);
  addShapedSphere(
    builder, SLIME.highlightRadius, SLIME.highlightX, SLIME.highlightY, SLIME.highlightZ, COLORS.slimeLight,
    SLIME.highlightScaleX, SLIME.highlightScaleY, SLIME.highlightScaleZ,
    SLIME.highlightWidth, SLIME.highlightHeight,
  );

  for (const side of [-1, 1]) {
    addShapedSphere(
      builder, SLIME.eyeRadius, side * SLIME.eyeX, SLIME.eyeY, SLIME.eyeZ, COLORS.white,
      SLIME.eyeScaleX, SLIME.eyeScaleY, SLIME.eyeScaleZ, SLIME.eyeWidth, SLIME.eyeHeight,
    );
    addShapedSphere(
      builder, SLIME.pupilRadius, side * SLIME.pupilX, SLIME.pupilY, SLIME.pupilZ, COLORS.black,
      1, 1, SLIME.pupilScaleZ, SLIME.pupilWidth, SLIME.pupilHeight,
    );
    addTiltedBox(
      builder, SLIME.browW, SLIME.browH, SLIME.browD,
      side * SLIME.browX, SLIME.browY, SLIME.browZ,
      side * SLIME.browTilt, COLORS.dark,
    );
  }
  addShapedSphere(
    builder, SLIME.mouthRadius, SLIME.mouthX, SLIME.mouthY, SLIME.mouthZ, COLORS.dark,
    SLIME.mouthScaleX, SLIME.mouthScaleY, SLIME.mouthScaleZ, SLIME.mouthWidth, SLIME.mouthHeight,
  );
  addShapedSphere(
    builder, SLIME.tongueRadius, SLIME.tongueX, SLIME.tongueY, SLIME.tongueZ, COLORS.slimeTongue,
    SLIME.tongueScaleX, SLIME.tongueScaleY, SLIME.tongueScaleZ, SLIME.tongueWidth, SLIME.tongueHeight,
  );
  for (const drop of SLIME.droplets) {
    addShapedSphere(builder, drop.radius, drop.x, drop.y, drop.z, COLORS.slime, 1, drop.squash, 1, 6, 4);
  }

  return builder.build();
}

export function buildGoblin() {
  const builder = createBuilder();
  builder.part(PART.HEAD);

  addShapedSphere(
    builder, GOBLIN.headRadius, 0, GOBLIN.headY, GOBLIN.headZ, COLORS.goblinSkin,
    1, GOBLIN.headScaleY, 1, GOBLIN.headWidth, GOBLIN.headHeight,
  );
  for (const side of [-1, 1]) {
    addFlattenedCone(
      builder, GOBLIN.earRadius, GOBLIN.earHeight,
      side * GOBLIN.earX, GOBLIN.earY, GOBLIN.headZ,
      side * -GOBLIN.earTilt, GOBLIN.earVerticalScale, GOBLIN.earDepthScale, COLORS.goblinSkin,
    );
    addShapedSphere(
      builder, GOBLIN.eyeRadius, side * GOBLIN.eyeX, GOBLIN.eyeY, GOBLIN.eyeZ, COLORS.eyeYellowWhite,
      1, GOBLIN.eyeScaleY, GOBLIN.eyeScaleZ, GOBLIN.eyeWidth, GOBLIN.eyeHeight,
    );
    addShapedSphere(
      builder, GOBLIN.pupilRadius, side * GOBLIN.pupilX, GOBLIN.pupilY, GOBLIN.pupilZ, COLORS.black,
      1, 1, GOBLIN.pupilScaleZ, GOBLIN.pupilWidth, GOBLIN.pupilHeight,
    );
    addTiltedBox(
      builder, GOBLIN.browW, GOBLIN.browH, GOBLIN.browD,
      side * GOBLIN.browX, GOBLIN.browY, GOBLIN.browZ,
      side * GOBLIN.browTilt, COLORS.goblinSkinDark,
    );
  }
  builder.torus(
    GOBLIN.bandRadius, GOBLIN.bandTube, 0, GOBLIN.bandY, GOBLIN.bandZ,
    COLORS.red, Math.PI / 2,
  );
  addShapedSphere(
    builder, GOBLIN.knotRadius, 0, GOBLIN.knotY, GOBLIN.knotZ, COLORS.red,
    1, 1, 1, 6, 4,
  );
  addRibbon(
    builder, GOBLIN.tailW, GOBLIN.tailH, GOBLIN.tailD,
    -GOBLIN.tailX, GOBLIN.tailLeftY, GOBLIN.tailZ,
    GOBLIN.tailRoll, GOBLIN.tailYaw, COLORS.red,
  );
  addRibbon(
    builder, GOBLIN.tailW, GOBLIN.tailH, GOBLIN.tailD,
    GOBLIN.tailX, GOBLIN.tailRightY, GOBLIN.tailZ,
    -GOBLIN.tailRoll, -GOBLIN.tailYaw, COLORS.red,
  );
  addShapedSphere(
    builder, GOBLIN.noseRadius, 0, GOBLIN.noseY, GOBLIN.noseZ, COLORS.goblinSkinDark,
    1, 1, 1, GOBLIN.noseWidth, GOBLIN.noseHeight,
  );
  addTiltedBox(
    builder, GOBLIN.mouthW, GOBLIN.mouthH, GOBLIN.mouthD,
    GOBLIN.mouthX, GOBLIN.mouthY, GOBLIN.mouthZ, GOBLIN.mouthTilt, COLORS.black,
  );
  for (const side of [-1, 1]) {
    builder.cone(
      GOBLIN.fangRadius, GOBLIN.fangHeight, 6,
      side * GOBLIN.fangX, GOBLIN.fangY, GOBLIN.fangZ, COLORS.ivory,
    );
  }

  builder.part(PART.BODY);
  addShapedSphere(
    builder, GOBLIN.bodyRadius, 0, GOBLIN.bodyY, 0, COLORS.goblinTunic,
    1, GOBLIN.bodyScaleY, GOBLIN.bodyScaleZ, GOBLIN.bodyWidth, GOBLIN.bodyHeight,
  );
  const belt = new THREE.CylinderGeometry(
    GOBLIN.beltRadius, GOBLIN.beltRadius * 1.02, GOBLIN.beltHeight, GOBLIN.beltSegments,
  );
  belt.scale(1, 1, GOBLIN.beltScaleZ);
  belt.translate(0, GOBLIN.beltY, 0);
  builder.add(belt, COLORS.goblinLeather);
  builder.box(
    GOBLIN.buckleW, GOBLIN.buckleH, GOBLIN.buckleD,
    0, GOBLIN.buckleY, GOBLIN.buckleZ, COLORS.yellow,
  );

  // Chân neo đúng pivot y=0.30 trong rig.js để xoay quanh hông không hở khớp.
  for (const leg of [
    { part: PART.LEG_L, side: -1 },
    { part: PART.LEG_R, side: 1 },
  ]) {
    builder.part(leg.part);
    addShapedSphere(builder, GOBLIN.hipRadius, leg.side * GOBLIN.legX, 0.3, 0, COLORS.goblinLeather, 1, 1, 1, 6, 4);
    builder.cyl(
      GOBLIN.legRadiusTop, GOBLIN.legRadiusBottom, GOBLIN.legHeight, GOBLIN.legSegments,
      leg.side * GOBLIN.legX, GOBLIN.legY, 0, COLORS.goblinLeather,
    );
    builder.box(
      GOBLIN.footW, GOBLIN.footH, GOBLIN.footD,
      leg.side * GOBLIN.footX, GOBLIN.footY, GOBLIN.footZ, COLORS.goblinLeather,
    );
  }

  // Tay treo từ pivot y=0.64, x=±0.30 trong rig.js; vai tròn nằm đúng tâm pivot.
  builder.part(PART.ARM_L);
  addShapedSphere(
    builder, GOBLIN.shoulderRadius,
    GOBLIN.leftShoulderX, GOBLIN.leftShoulderY, GOBLIN.leftShoulderZ,
    COLORS.goblinSkin, 1, 1, 1, 6, 4,
  );
  addLimb(
    builder, GOBLIN.leftShoulderX, GOBLIN.leftShoulderY, GOBLIN.leftShoulderZ,
    GOBLIN.leftHandX, GOBLIN.leftHandY, GOBLIN.leftHandZ, GOBLIN.armRadius, COLORS.goblinSkin,
  );
  addShapedSphere(
    builder, GOBLIN.handRadius,
    GOBLIN.leftHandX, GOBLIN.leftHandY, GOBLIN.leftHandZ,
    COLORS.goblinSkin, 1, 1, 1, 6, 4,
  );

  builder.part(PART.ARM_R);
  addShapedSphere(
    builder, GOBLIN.shoulderRadius,
    GOBLIN.rightShoulderX, GOBLIN.rightShoulderY, GOBLIN.rightShoulderZ,
    COLORS.goblinSkin, 1, 1, 1, 6, 4,
  );
  addLimb(
    builder, GOBLIN.rightShoulderX, GOBLIN.rightShoulderY, GOBLIN.rightShoulderZ,
    GOBLIN.rightHandX, GOBLIN.rightHandY, GOBLIN.rightHandZ, GOBLIN.armRadius, COLORS.goblinSkin,
  );
  addShapedSphere(
    builder, GOBLIN.handRadius,
    GOBLIN.rightHandX, GOBLIN.rightHandY, GOBLIN.rightHandZ,
    COLORS.goblinSkin, 1, 1, 1, 6, 4,
  );
  builder.cyl(
    GOBLIN.knifeHandleRadius, GOBLIN.knifeHandleRadius * 1.08, GOBLIN.knifeHandleHeight, 6,
    GOBLIN.knifeX, GOBLIN.knifeHandleY, GOBLIN.knifeZ, COLORS.goblinLeather,
  );
  builder.box(
    GOBLIN.knifeGuardW, GOBLIN.knifeGuardH, GOBLIN.knifeGuardD,
    GOBLIN.knifeX, GOBLIN.knifeGuardY, GOBLIN.knifeZ, COLORS.yellow,
  );
  builder.box(
    GOBLIN.knifeBladeW, GOBLIN.knifeBladeH, GOBLIN.knifeBladeD,
    GOBLIN.knifeX, GOBLIN.knifeBladeY, GOBLIN.knifeZ, COLORS.knifeGray,
  );

  return builder.build();
}
