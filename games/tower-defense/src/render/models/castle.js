import * as THREE from 'three';
import { createBuilder } from './builder.js';

const COLORS = Object.freeze({
  stone: '#8c93a3',
  gold: '#ffc83d',
  goldLight: '#ffe79a',
  blue: '#3a8dff',
  crystal: '#4fd4ff',
  crystalCore: '#e6fbff',
});

const FOUNDATION = Object.freeze({
  width: 2.78,
  height: 0.2,
  depth: 2.06,
  y: 0.1,
});

const WALL = Object.freeze({
  width: 2.62,
  height: 1.15,
  depth: 1.88,
  y: FOUNDATION.height + 1.15 / 2,
  topY: FOUNDATION.height + 1.15,
});

const BATTLEMENT = Object.freeze({
  width: 0.3,
  height: 0.28,
  depth: 0.24,
  y: WALL.topY + 0.28 / 2,
  frontX: Object.freeze([-0.68, 0.68]),
  backX: Object.freeze([-1.04, -0.52, 0, 0.52, 1.04]),
  sideZ: Object.freeze([-0.52, 0, 0.52]),
  frontZ: WALL.depth / 2 + 0.02,
  sideX: WALL.width / 2 + 0.02,
});

const GATE = Object.freeze({
  plateWidth: 0.94,
  plateHeight: 0.92,
  plateY: 0.53,
  plateDepth: 0.08,
  plateZ: WALL.depth / 2 + 0.04,
  panelWidth: 0.68,
  panelHeight: 0.74,
  panelY: 0.5,
  panelDepth: 0.06,
  panelZ: WALL.depth / 2 + 0.09,
  pillarWidth: 0.13,
  pillarHeight: 0.86,
  pillarDepth: 0.14,
  pillarX: 0.47,
  pillarY: 0.47,
  pillarZ: WALL.depth / 2 + 0.11,
  archRadius: 0.42,
  archTube: 0.09,
  archY: 0.92,
  archZ: WALL.depth / 2 + 0.11,
  archRadialSegments: 6,
  archTubularSegments: 8,
  stepWidth: 1.08,
  stepHeight: 0.12,
  stepDepth: 0.42,
  stepY: 0.06,
  stepZ: 1.1,
});

const BANNER = Object.freeze({
  width: 0.24,
  height: 0.62,
  depth: 0.06,
  x: 0.72,
  y: 0.86,
  z: WALL.depth / 2 + 0.03,
  crownBaseWidth: 0.16,
  crownBaseHeight: 0.045,
  crownBaseY: 1.03,
  crownDepth: 0.035,
  crownZ: WALL.depth / 2 + 0.075,
  crownProngWidth: 0.04,
  crownProngHeight: 0.08,
  crownProngY: 1.09,
  crownProngOffsets: Object.freeze([-0.055, 0, 0.055]),
});

const TOWER = Object.freeze({
  bottomRadius: 0.42,
  topRadius: 0.38,
  height: 1.6,
  y: 0.8,
  segments: 10,
  roofRadius: 0.48,
  roofHeight: 0.72,
  roofY: 1.6 + 0.72 / 2,
  roofSegments: 10,
  poleRadius: 0.028,
  poleHeight: 0.5,
  poleY: 2.32 + 0.25 - 0.1,
  poleBackZ: -0.16,
  poleSegments: 5,
  flagWidth: 0.26,
  flagHeight: 0.16,
  flagDepth: 0.04,
  flagY: 2.62,
  flagXOffset: 0.14,
  cornerX: 1.17,
  cornerZ: 0.78,
});

const CORNERS = Object.freeze([
  Object.freeze({ x: -TOWER.cornerX, z: -TOWER.cornerZ }),
  Object.freeze({ x: TOWER.cornerX, z: -TOWER.cornerZ }),
  Object.freeze({ x: -TOWER.cornerX, z: TOWER.cornerZ }),
  Object.freeze({ x: TOWER.cornerX, z: TOWER.cornerZ }),
]);

const KEEP = Object.freeze({
  baseBottomRadius: 0.82,
  baseTopRadius: 0.78,
  baseHeight: 0.34,
  baseY: 0.17,
  baseTopY: 0.34,
  shaftBottomRadius: 0.66,
  shaftTopRadius: 0.58,
  shaftHeight: 2.28,
  shaftY: 0.34 + 2.28 / 2,
  shaftTopY: 2.62,
  crownRadius: 0.72,
  crownHeight: 0.24,
  crownY: 2.62 + 0.12,
  crownTopY: 2.86,
  segments: 12,
  ringRadius: 0.68,
  ringTube: 0.09,
  ringY: 2.22,
  prongWidth: 0.18,
  prongHeight: 0.28,
  prongDepth: 0.18,
  prongY: 2.86 + 0.14,
  prongOffset: 0.48,
  prongPositions: Object.freeze([
    Object.freeze([0.48, 0]),
    Object.freeze([-0.48, 0]),
    Object.freeze([0, 0.48]),
    Object.freeze([0, -0.48]),
  ]),
});

const CRYSTAL = Object.freeze({
  mainRadius: 0.62,
  mainScaleY: 1.86,
  mainY: 3.55,
  coreRadius: 0.18,
  coreScaleY: 2.2,
  coreY: 3.6,
  coreZ: 0.43,
  smallRadius: 0.18,
  smallScaleY: 1.4,
  smallY: 2.53,
  smallCoreRadius: 0.065,
  smallCoreScaleY: 2,
  smallCoreY: 2.58,
  smallCoreZOffset: 0.11,
});

function addElongatedOcta(builder, radius, scaleY, x, y, z, color) {
  const geometry = new THREE.OctahedronGeometry(radius, 0);
  const matrix = new THREE.Matrix4().makeScale(1, scaleY, 1);
  matrix.setPosition(x, y, z);
  builder.add(geometry, color, matrix);
}

function addGateArch(builder) {
  // Nửa vòng xoay z=0..π để tạo cung tròn phía trên cổng.
  const geometry = new THREE.TorusGeometry(
    GATE.archRadius,
    GATE.archTube,
    GATE.archRadialSegments,
    GATE.archTubularSegments,
    Math.PI,
  );
  const matrix = new THREE.Matrix4().makeTranslation(0, GATE.archY, GATE.archZ);
  builder.add(geometry, COLORS.gold, matrix);
}

function addGate(builder) {
  builder.box(
    GATE.plateWidth, GATE.plateHeight, GATE.plateDepth,
    0, GATE.plateY, GATE.plateZ, COLORS.gold,
  );
  builder.box(
    GATE.panelWidth, GATE.panelHeight, GATE.panelDepth,
    0, GATE.panelY, GATE.panelZ, COLORS.goldLight,
  );
  for (const side of [-1, 1]) {
    builder.box(
      GATE.pillarWidth, GATE.pillarHeight, GATE.pillarDepth,
      side * GATE.pillarX, GATE.pillarY, GATE.pillarZ, COLORS.gold,
    );
  }
  addGateArch(builder);
  builder.box(
    GATE.stepWidth, GATE.stepHeight, GATE.stepDepth,
    0, GATE.stepY, GATE.stepZ, COLORS.gold,
  );
}

function addBanners(builder) {
  for (const side of [-1, 1]) {
    const centerX = side * BANNER.x;
    builder.box(
      BANNER.width, BANNER.height, BANNER.depth,
      centerX, BANNER.y, BANNER.z, COLORS.blue,
    );
    builder.box(
      BANNER.crownBaseWidth, BANNER.crownBaseHeight, BANNER.crownDepth,
      centerX, BANNER.crownBaseY, BANNER.crownZ, COLORS.gold,
    );
    for (const offset of BANNER.crownProngOffsets) {
      builder.box(
        BANNER.crownProngWidth, BANNER.crownProngHeight, BANNER.crownDepth,
        centerX + offset, BANNER.crownProngY, BANNER.crownZ, COLORS.gold,
      );
    }
  }
}

function addBattlements(builder) {
  for (const x of BATTLEMENT.frontX) {
    builder.box(
      BATTLEMENT.width, BATTLEMENT.height, BATTLEMENT.depth,
      x, BATTLEMENT.y, BATTLEMENT.frontZ, COLORS.stone,
    );
  }
  for (const x of BATTLEMENT.backX) {
    builder.box(
      BATTLEMENT.width, BATTLEMENT.height, BATTLEMENT.depth,
      x, BATTLEMENT.y, -BATTLEMENT.frontZ, COLORS.stone,
    );
  }
  for (const side of [-1, 1]) {
    for (const z of BATTLEMENT.sideZ) {
      builder.box(
        BATTLEMENT.depth, BATTLEMENT.height, BATTLEMENT.width,
        side * BATTLEMENT.sideX, BATTLEMENT.y, z, COLORS.stone,
      );
    }
  }
}

function addCornerTowers(builder) {
  for (const corner of CORNERS) {
    builder.cyl(
      TOWER.topRadius, TOWER.bottomRadius, TOWER.height, TOWER.segments,
      corner.x, TOWER.y, corner.z, COLORS.stone,
    );
    builder.cone(
      TOWER.roofRadius, TOWER.roofHeight, TOWER.roofSegments,
      corner.x, TOWER.roofY, corner.z, COLORS.blue,
    );
    const poleZ = corner.z + TOWER.poleBackZ;
    builder.cyl(
      TOWER.poleRadius, TOWER.poleRadius, TOWER.poleHeight, TOWER.poleSegments,
      corner.x, TOWER.poleY, poleZ, COLORS.stone,
    );
    const side = corner.x < 0 ? -1 : 1;
    builder.box(
      TOWER.flagWidth, TOWER.flagHeight, TOWER.flagDepth,
      corner.x + side * TOWER.flagXOffset, TOWER.flagY, poleZ, COLORS.blue,
    );
  }
}

function addKeep(builder) {
  builder.cyl(
    KEEP.baseTopRadius, KEEP.baseBottomRadius, KEEP.baseHeight, KEEP.segments,
    0, KEEP.baseY, 0, COLORS.stone,
  );
  builder.cyl(
    KEEP.shaftTopRadius, KEEP.shaftBottomRadius, KEEP.shaftHeight, KEEP.segments,
    0, KEEP.shaftY, 0, COLORS.stone,
  );
  builder.cyl(
    KEEP.crownRadius, KEEP.crownRadius, KEEP.crownHeight, KEEP.segments,
    0, KEEP.crownY, 0, COLORS.stone,
  );
  // Xoay vòng ngang quanh trục Y làm đai vàng cho tháp giữa.
  builder.torus(
    KEEP.ringRadius, KEEP.ringTube, 0, KEEP.ringY, 0, COLORS.gold, Math.PI / 2,
  );
  for (const [x, z] of KEEP.prongPositions) {
    builder.box(
      KEEP.prongWidth, KEEP.prongHeight, KEEP.prongDepth,
      x, KEEP.prongY, z, COLORS.gold,
    );
  }
}

function buildBody() {
  const builder = createBuilder();
  builder.box(
    FOUNDATION.width, FOUNDATION.height, FOUNDATION.depth,
    0, FOUNDATION.y, 0, COLORS.stone,
  );
  builder.box(
    WALL.width, WALL.height, WALL.depth,
    0, WALL.y, 0, COLORS.stone,
  );
  addBattlements(builder);
  addGate(builder);
  addBanners(builder);
  addCornerTowers(builder);
  addKeep(builder);
  return builder.build();
}

function buildCrystal() {
  const builder = createBuilder();
  addElongatedOcta(
    builder, CRYSTAL.mainRadius, CRYSTAL.mainScaleY,
    0, CRYSTAL.mainY, 0, COLORS.crystal,
  );
  addElongatedOcta(
    builder, CRYSTAL.coreRadius, CRYSTAL.coreScaleY,
    0, CRYSTAL.coreY, CRYSTAL.coreZ, COLORS.crystalCore,
  );
  for (const corner of CORNERS) {
    addElongatedOcta(
      builder, CRYSTAL.smallRadius, CRYSTAL.smallScaleY,
      corner.x, CRYSTAL.smallY, corner.z, COLORS.crystal,
    );
    addElongatedOcta(
      builder, CRYSTAL.smallCoreRadius, CRYSTAL.smallCoreScaleY,
      corner.x, CRYSTAL.smallCoreY, corner.z + CRYSTAL.smallCoreZOffset,
      COLORS.crystalCore,
    );
  }
  return builder.build();
}

export function buildCastle() {
  return { body: buildBody(), crystal: buildCrystal() };
}
