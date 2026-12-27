import * as THREE from 'three';
import { createBuilder } from './builder.js';
import { TPART } from '../rig.js';

const COLORS = Object.freeze({
  stone: '#8c93a3',
  moss: '#6fd14a',
  mossDark: '#5cbf3e',
  ice: '#4fd4ff',
  iceLight: '#7fe4ff',
  iceCore: '#e6fbff',
  snow: '#ffffff',
  gold: '#ffc83d',
  crystalLight: '#d8fbff',
  crystalDark: '#35d0ff',
  crystalTip: '#ffffff',
  crystalTipMid: '#9ff0ff',
});

const MODEL = Object.freeze({
  baseBottomRadius: 0.72,
  baseTopRadius: 0.66,
  baseHeight: 0.22,
  baseSegments: 12,

  stepBottomRadius: 0.63,
  stepTopRadius: 0.57,
  stepHeight: 0.13,
  stepSegments: 12,

  mossCount: 6,
  mossRadius: 0.65,
  mossWidth: 0.26,
  mossHeight: 0.12,
  mossDepth: 0.16,
  mossY: 0.17,
  mossStartAngle: 0.22,

  wallCount: 8,
  wallRadius: 0.47,
  wallWidth: 0.31,
  wallHeight: 0.26,
  wallDepth: 0.17,
  wallStartAngle: 0,

  // Tinh thể chính to dần theo bậc; lõi sáng nhô cao để đọc rõ từ trên xuống.
  mainCrystalRadius: 0.3,
  mainCrystalBodyHeight: 0.6,
  mainCrystalTipHeight: 0.45,
  mainCrystalBevelHeight: 0.24,
  mainCrystalBaseY: 0.5,
  mainCrystalScales: Object.freeze([1, 1.1, 1.25]),
  crystalBodyColors: Object.freeze([COLORS.crystalLight, COLORS.crystalDark]),
  crystalTipColors: Object.freeze([COLORS.crystalTip, COLORS.crystalTipMid]),
  crystalBevelColors: Object.freeze([COLORS.ice, COLORS.iceLight, COLORS.iceCore]),

  smallCrystalOrbitRadius: 0.46,
  smallCrystalBaseY: 0.54,
  smallCrystalLean: 0.35,
  smallCrystalHeights: Object.freeze([
    Object.freeze([0.42, 0.52, 0.38]),
    Object.freeze([0.4, 0.48, 0.55, 0.38, 0.45]),
    Object.freeze([0.38, 0.44, 0.52, 0.36, 0.48, 0.55, 0.42]),
  ]),
  smallCrystalAngles: Object.freeze([
    Object.freeze([Math.PI * 0.32, Math.PI, Math.PI * 1.68]),
    Object.freeze([
      Math.PI * 0.2,
      Math.PI * 0.6,
      Math.PI,
      Math.PI * 1.4,
      Math.PI * 1.8,
    ]),
    Object.freeze([
      Math.PI / 7,
      (Math.PI * 3) / 7,
      (Math.PI * 5) / 7,
      Math.PI,
      (Math.PI * 9) / 7,
      (Math.PI * 11) / 7,
      (Math.PI * 13) / 7,
    ]),
  ]),

  shieldRadius: 0.28,
  shieldThickness: 0.08,
  shieldFaceRadius: 0.22,
  shieldFaceThickness: 0.03,
  shieldFaceOverlap: 0.002,
  shieldY: 0.62,
  shieldZ: 0.62,
  shieldSegments: 12,

  snowflakeArmWidth: 0.032,
  snowflakeArmLength: 0.32,
  snowflakeArmDepth: 0.02,
  snowflakeInset: 0.002,
  snowflakeAngles: Object.freeze([0, Math.PI / 3, (Math.PI * 2) / 3]),

  shieldRimRadius: 0.25,
  shieldRimTube: 0.034,
  shieldRimRadialSegments: 4,
  shieldRimTubularSegments: 12,
  shieldRimZOffset: 0.008,

  rimRadius: 0.68,
  rimTube: 0.036,
  rimRadialSegments: 4,
  rimTubularSegments: 16,
  rimY: 0.14,
});

function clampTier(tier) {
  let value = Number(tier);
  if (Number.isNaN(value)) value = 0;
  return Math.max(0, Math.min(2, Math.trunc(value)));
}

function addStoneBase(builder) {
  builder.cyl(
    MODEL.baseTopRadius,
    MODEL.baseBottomRadius,
    MODEL.baseHeight,
    MODEL.baseSegments,
    0,
    MODEL.baseHeight / 2,
    0,
    COLORS.stone,
  );
  builder.cyl(
    MODEL.stepTopRadius,
    MODEL.stepBottomRadius,
    MODEL.stepHeight,
    MODEL.stepSegments,
    0,
    MODEL.baseHeight + MODEL.stepHeight / 2,
    0,
    COLORS.stone,
  );
}

function addMoss(builder) {
  for (let i = 0; i < MODEL.mossCount; i += 1) {
    const angle = MODEL.mossStartAngle + (i * Math.PI * 2) / MODEL.mossCount;
    const x = Math.sin(angle) * MODEL.mossRadius;
    const z = Math.cos(angle) * MODEL.mossRadius;
    const color = i % 2 === 0 ? COLORS.moss : COLORS.mossDark;
    builder.box(MODEL.mossWidth, MODEL.mossHeight, MODEL.mossDepth, x, MODEL.mossY, z, color, angle);
  }
}

function addStoneWall(builder) {
  const wallY = MODEL.baseHeight + MODEL.stepHeight + MODEL.wallHeight / 2;
  for (let i = 0; i < MODEL.wallCount; i += 1) {
    const angle = MODEL.wallStartAngle + (i * Math.PI * 2) / MODEL.wallCount;
    const x = Math.sin(angle) * MODEL.wallRadius;
    const z = Math.cos(angle) * MODEL.wallRadius;
    builder.box(MODEL.wallWidth, MODEL.wallHeight, MODEL.wallDepth, x, wallY, z, COLORS.stone, angle);
  }
}

function extractFlatFaces(source, trianglesPerFace) {
  const flat = source.toNonIndexed();
  source.dispose();
  flat.computeVertexNormals();
  const position = flat.getAttribute('position');
  const vertexCount = trianglesPerFace * 3;
  const faceCount = Math.floor(position.count / vertexCount);
  const faces = [];
  for (let face = 0; face < faceCount; face += 1) {
    const start = face * vertexCount;
    const positions = new Float32Array(vertexCount * 3);
    for (let i = 0; i < vertexCount; i += 1) {
      const sourceVertex = start + i;
      positions[i * 3] = position.getX(sourceVertex);
      positions[i * 3 + 1] = position.getY(sourceVertex);
      positions[i * 3 + 2] = position.getZ(sourceVertex);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    faces.push(geometry);
  }
  flat.dispose();
  return faces;
}

function addFlatFaces(builder, source, trianglesPerFace, colors, x, y, z, tiltX, tiltZ) {
  const faces = extractFlatFaces(source, trianglesPerFace);
  for (let i = 0; i < faces.length; i += 1) {
    const geometry = faces[i];
    if (tiltX) geometry.rotateX(tiltX);
    if (tiltZ) geometry.rotateZ(tiltZ);
    geometry.translate(x, y, z);
    builder.add(geometry, colors[i % colors.length]);
  }
}

function addElongatedCrystal(builder, radius, bodyHeight, tipHeight, bevelHeight, x, y, z, tiltX = 0, tiltZ = 0) {
  const body = new THREE.CylinderGeometry(radius, radius, bodyHeight, 6, 1, true);
  body.translate(0, bevelHeight + bodyHeight / 2, 0);
  addFlatFaces(builder, body, 2, MODEL.crystalBodyColors, x, y, z, tiltX, tiltZ);

  const tip = new THREE.ConeGeometry(radius, tipHeight, 6, 1, true);
  tip.translate(0, bevelHeight + bodyHeight + tipHeight / 2, 0);
  addFlatFaces(builder, tip, 1, MODEL.crystalTipColors, x, y, z, tiltX, tiltZ);

  const bevel = new THREE.ConeGeometry(radius, bevelHeight, 6, 1, true);
  bevel.rotateX(Math.PI);
  bevel.translate(0, bevelHeight / 2, 0);
  addFlatFaces(builder, bevel, 1, MODEL.crystalBevelColors, x, y, z, tiltX, tiltZ);
}

function addMainCrystal(builder, level) {
  const scale = MODEL.mainCrystalScales[level];
  addElongatedCrystal(
    builder,
    MODEL.mainCrystalRadius * scale,
    MODEL.mainCrystalBodyHeight * scale,
    MODEL.mainCrystalTipHeight * scale,
    MODEL.mainCrystalBevelHeight * scale,
    0,
    MODEL.mainCrystalBaseY,
    0,
  );
}

function addSmallCrystal(builder, angle, orbitRadius, baseY, height) {
  const totalHeight = MODEL.mainCrystalBevelHeight + MODEL.mainCrystalBodyHeight + MODEL.mainCrystalTipHeight;
  const scale = height / totalHeight;
  const x = Math.sin(angle) * orbitRadius;
  const z = Math.cos(angle) * orbitRadius;
  const tiltX = Math.cos(angle) * MODEL.smallCrystalLean;
  const tiltZ = -Math.sin(angle) * MODEL.smallCrystalLean;
  addElongatedCrystal(
    builder,
    MODEL.mainCrystalRadius * scale,
    MODEL.mainCrystalBodyHeight * scale,
    MODEL.mainCrystalTipHeight * scale,
    MODEL.mainCrystalBevelHeight * scale,
    x,
    baseY,
    z,
    tiltX,
    tiltZ,
  );
}

function addCrystalCluster(builder, level) {
  addMainCrystal(builder, level);
  const angles = MODEL.smallCrystalAngles[level];
  const heights = MODEL.smallCrystalHeights[level];
  for (let i = 0; i < angles.length; i += 1) {
    addSmallCrystal(
      builder,
      angles[i],
      MODEL.smallCrystalOrbitRadius,
      MODEL.smallCrystalBaseY,
      heights[i],
    );
  }
}

function addShieldDisc(builder, radius, thickness, y, z, color) {
  const geometry = new THREE.CylinderGeometry(radius, radius, thickness, MODEL.shieldSegments, 1);
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, y, z);
  builder.add(geometry, color);
}

function addSnowflake(builder, x, y, z) {
  for (const angle of MODEL.snowflakeAngles) {
    const geometry = new THREE.BoxGeometry(
      MODEL.snowflakeArmWidth,
      MODEL.snowflakeArmLength,
      MODEL.snowflakeArmDepth,
    );
    geometry.rotateZ(angle);
    geometry.translate(x, y, z);
    builder.add(geometry, COLORS.snow);
  }
}

function addShield(builder, level) {
  addShieldDisc(builder, MODEL.shieldRadius, MODEL.shieldThickness, MODEL.shieldY, MODEL.shieldZ, COLORS.ice);
  const outerFrontZ = MODEL.shieldZ + MODEL.shieldThickness / 2;
  const faceZ = outerFrontZ + MODEL.shieldFaceThickness / 2 - MODEL.shieldFaceOverlap;
  addShieldDisc(
    builder,
    MODEL.shieldFaceRadius,
    MODEL.shieldFaceThickness,
    MODEL.shieldY,
    faceZ,
    COLORS.iceLight,
  );

  const snowflakeZ = faceZ + MODEL.shieldFaceThickness / 2 + MODEL.snowflakeArmDepth / 2 - MODEL.snowflakeInset;
  addSnowflake(builder, 0, MODEL.shieldY, snowflakeZ);

  if (level < 2) return;
  const rimGeometry = new THREE.TorusGeometry(
    MODEL.shieldRimRadius,
    MODEL.shieldRimTube,
    MODEL.shieldRimRadialSegments,
    MODEL.shieldRimTubularSegments,
  );
  rimGeometry.translate(0, MODEL.shieldY, faceZ + MODEL.shieldRimZOffset);
  builder.add(rimGeometry, COLORS.gold);
}

function addIceRim(builder, color) {
  const geometry = new THREE.TorusGeometry(
    MODEL.rimRadius,
    MODEL.rimTube,
    MODEL.rimRadialSegments,
    MODEL.rimTubularSegments,
  );
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, MODEL.rimY, 0);
  builder.add(geometry, color);
}

export function buildIceTower(tier = 0) {
  const level = clampTier(tier);
  const builder = createBuilder();

  builder.part(TPART.BASE);
  addStoneBase(builder);
  addMoss(builder);
  addStoneWall(builder);
  addShield(builder, level);
  if (level >= 1) addIceRim(builder, level >= 2 ? COLORS.gold : COLORS.iceLight);

  builder.part(TPART.PULSE);
  addCrystalCluster(builder, level);

  return builder.build();
}
