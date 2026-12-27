import * as THREE from 'three';
import { createBuilder } from './builder.js';

const COLORS = Object.freeze({
  trunk: '#8a5a2b',
  leafDark: '#3f9a30',
  leaf: '#4fae3a',
  leafLight: '#6fd14a',
  rock: '#8c93a3',
  rockLight: '#b6bcc9',
  moss: '#4fae3a',
  mossLight: '#6fd14a',
  petalWhite: '#ffffff',
  petalYellow: '#ffe680',
  petalPink: '#ff8fb8',
  flowerCenter: '#ffc83d',
});

const TREE_COMMON = Object.freeze({
  trunkTopRadius: 0.15,
  trunkBottomRadius: 0.23,
  rootTopRadius: 0.21,
  rootBottomRadius: 0.30,
  rootHeight: 0.14,
});

const TREE_ROUND = Object.freeze({
  trunkHeight: 1.10,
  trunkSegments: 8,
  canopy: Object.freeze([
    Object.freeze({ radius: 0.58, x: 0, y: 1.56, z: 0, squash: 0.92, color: COLORS.leafLight }),
    Object.freeze({ radius: 0.42, x: -0.35, y: 1.40, z: 0.10, squash: 0.95, color: COLORS.leaf }),
    Object.freeze({ radius: 0.40, x: 0.36, y: 1.43, z: -0.10, squash: 0.95, color: COLORS.leafDark }),
  ]),
});

const TREE_TIERED = Object.freeze({
  trunkHeight: 1.30,
  trunkSegments: 10,
  canopy: Object.freeze([
    Object.freeze({ radius: 0.45, x: -0.33, y: 1.23, z: 0.05, squash: 0.82, color: COLORS.leafDark }),
    Object.freeze({ radius: 0.43, x: 0.34, y: 1.20, z: -0.05, squash: 0.82, color: COLORS.leaf }),
    Object.freeze({ radius: 0.50, x: 0, y: 1.82, z: -0.02, squash: 0.88, color: COLORS.leafLight }),
  ]),
});

const TREE_PINE = Object.freeze({
  trunkHeight: 0.95,
  trunkSegments: 10,
  canopy: Object.freeze([
    Object.freeze({ radius: 0.62, height: 1.00, x: 0, y: 0.78, z: 0, color: COLORS.leafDark }),
    Object.freeze({ radius: 0.50, height: 0.95, x: 0, y: 1.22, z: 0, color: COLORS.leaf }),
    Object.freeze({ radius: 0.37, height: 0.90, x: 0, y: 1.64, z: 0, color: COLORS.leafLight }),
  ]),
});

const ROCK_VARIANTS = Object.freeze([
  Object.freeze({
    chunks: Object.freeze([
      Object.freeze({ sx: 0.50, sy: 0.32, sz: 0.44, rx: 0.08, ry: 0.12, rz: 0.14, x: 0.03, y: 0.34, z: 0, color: COLORS.rock }),
      Object.freeze({ sx: 0.28, sy: 0.23, sz: 0.28, rx: 0.12, ry: 0.30, rz: -0.22, x: -0.36, y: 0.22, z: -0.08, color: COLORS.rock }),
      Object.freeze({ sx: 0.25, sy: 0.20, sz: 0.25, rx: -0.10, ry: -0.28, rz: 0.26, x: 0.38, y: 0.18, z: 0.12, color: COLORS.rock }),
    ]),
    highlights: Object.freeze([
      Object.freeze({ sx: 0.20, sy: 0.09, sz: 0.14, rx: -0.25, ry: 0.15, rz: 0.12, x: 0.06, y: 0.55, z: 0.34, color: COLORS.rockLight }),
      Object.freeze({ sx: 0.13, sy: 0.07, sz: 0.11, rx: 0.10, ry: -0.30, rz: -0.28, x: 0.38, y: 0.30, z: 0.28, color: COLORS.rockLight }),
    ]),
    moss: Object.freeze([
      Object.freeze({ radius: 0.15, x: -0.24, y: 0.68, z: 0.08, squash: 0.45, color: COLORS.mossLight }),
      Object.freeze({ radius: 0.10, x: 0.18, y: 0.64, z: -0.14, squash: 0.50, color: COLORS.moss }),
    ]),
  }),
  Object.freeze({
    chunks: Object.freeze([
      Object.freeze({ sx: 0.48, sy: 0.30, sz: 0.42, rx: 0.10, ry: 0.22, rz: -0.12, x: 0.12, y: 0.32, z: -0.02, color: COLORS.rock }),
      Object.freeze({ sx: 0.32, sy: 0.24, sz: 0.30, rx: 0.12, ry: -0.35, rz: 0.22, x: -0.34, y: 0.22, z: 0.10, color: COLORS.rock }),
    ]),
    highlights: Object.freeze([
      Object.freeze({ sx: 0.20, sy: 0.085, sz: 0.15, rx: -0.20, ry: 0.14, rz: -0.10, x: 0.18, y: 0.53, z: 0.37, color: COLORS.rockLight }),
      Object.freeze({ sx: 0.12, sy: 0.07, sz: 0.11, rx: 0.08, ry: -0.20, rz: 0.18, x: -0.40, y: 0.31, z: 0.26, color: COLORS.rockLight }),
    ]),
    moss: Object.freeze([
      Object.freeze({ radius: 0.14, x: -0.06, y: 0.66, z: -0.12, squash: 0.46, color: COLORS.mossLight }),
      Object.freeze({ radius: 0.09, x: 0.30, y: 0.48, z: 0.18, squash: 0.50, color: COLORS.moss }),
    ]),
  }),
]);

const FLOWERS = Object.freeze({
  grassSegments: 6,
  stemTopRadius: 0.012,
  stemBottomRadius: 0.018,
  stemSegments: 4,
  stemInset: 0.35,
  moundRadius: 0.15,
  moundSquash: 0.42,
  bloomRadius: 0.062,
  bloomSquash: 0.88,
  centerRadius: 0.026,
  centerForward: 0.040,
  blades: Object.freeze([
    Object.freeze({ radius: 0.045, height: 0.17, x: -0.08, z: 0.02, color: COLORS.leaf }),
    Object.freeze({ radius: 0.040, height: 0.20, x: -0.03, z: -0.06, color: COLORS.leafLight }),
    Object.freeze({ radius: 0.045, height: 0.18, x: 0.04, z: 0.04, color: COLORS.leafDark }),
    Object.freeze({ radius: 0.038, height: 0.21, x: 0.09, z: -0.03, color: COLORS.leaf }),
    Object.freeze({ radius: 0.040, height: 0.15, x: 0, z: 0.08, color: COLORS.leafLight }),
  ]),
  blooms: Object.freeze([
    Object.freeze({ x: -0.26, z: 0.08, height: 0.23, petal: COLORS.petalWhite }),
    Object.freeze({ x: 0.04, z: -0.08, height: 0.28, petal: COLORS.petalYellow }),
    Object.freeze({ x: 0.28, z: 0.06, height: 0.21, petal: COLORS.petalPink }),
    Object.freeze({ x: 0.10, z: 0.25, height: 0.18, petal: COLORS.petalWhite }),
    Object.freeze({ x: -0.12, z: -0.21, height: 0.26, petal: COLORS.petalPink }),
  ]),
});

const BUSH = Object.freeze({
  lobes: Object.freeze([
    Object.freeze({ radius: 0.34, x: -0.23, y: 0.27, z: 0.03, squash: 0.82, color: COLORS.leaf }),
    Object.freeze({ radius: 0.31, x: 0.28, y: 0.24, z: -0.04, squash: 0.86, color: COLORS.leafDark }),
    Object.freeze({ radius: 0.29, x: 0.02, y: 0.30, z: -0.07, squash: 0.86, color: COLORS.leafLight }),
  ]),
});

function normalizeVariant(value, count) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return ((Math.trunc(value) % count) + count) % count;
}

function addTrunk(builder, height, segments) {
  builder.cyl(
    TREE_COMMON.trunkTopRadius,
    TREE_COMMON.trunkBottomRadius,
    height,
    segments,
    0,
    height * 0.5,
    0,
    COLORS.trunk,
  );
  builder.cyl(
    TREE_COMMON.rootTopRadius,
    TREE_COMMON.rootBottomRadius,
    TREE_COMMON.rootHeight,
    segments,
    0,
    TREE_COMMON.rootHeight * 0.5,
    0,
    COLORS.trunk,
  );
}

function addTiltedDodecahedron(builder, spec) {
  const geometry = new THREE.DodecahedronGeometry(1, 0);
  geometry.scale(spec.sx, spec.sy, spec.sz);
  if (spec.rx) geometry.rotateX(spec.rx);
  if (spec.ry) geometry.rotateY(spec.ry);
  if (spec.rz) geometry.rotateZ(spec.rz);
  geometry.translate(spec.x, spec.y, spec.z);
  builder.add(geometry, spec.color);
}

// Tâm X/Z về giữa đáy và hạ đáy về y=0 để mọi mô hình đặt sát mặt đất.
function anchorGeometry(geometry) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (box) {
    geometry.translate(
      -(box.min.x + box.max.x) * 0.5,
      -box.min.y,
      -(box.min.z + box.max.z) * 0.5,
    );
    geometry.computeBoundingBox();
  }
  return geometry;
}

export function buildTree(variant) {
  const builder = createBuilder();
  const kind = normalizeVariant(variant, 3);

  if (kind === 2) {
    addTrunk(builder, TREE_PINE.trunkHeight, TREE_PINE.trunkSegments);
    for (const layer of TREE_PINE.canopy) {
      builder.cone(layer.radius, layer.height, TREE_PINE.trunkSegments, layer.x, layer.y, layer.z, layer.color);
    }
  } else {
    const spec = kind === 0 ? TREE_ROUND : TREE_TIERED;
    addTrunk(builder, spec.trunkHeight, spec.trunkSegments);
    for (const lobe of spec.canopy) {
      builder.sphere(lobe.radius, lobe.x, lobe.y, lobe.z, lobe.color, lobe.squash);
    }
  }

  return anchorGeometry(builder.build());
}

export function buildRock(variant) {
  const builder = createBuilder();
  const spec = ROCK_VARIANTS[normalizeVariant(variant, ROCK_VARIANTS.length)];

  for (const chunk of spec.chunks) addTiltedDodecahedron(builder, chunk);
  for (const patch of spec.highlights) addTiltedDodecahedron(builder, patch);
  for (const cap of spec.moss) builder.sphere(cap.radius, cap.x, cap.y, cap.z, cap.color, cap.squash);

  return anchorGeometry(builder.build());
}

export function buildFlowers() {
  const builder = createBuilder();
  const moundY = FLOWERS.moundRadius * FLOWERS.moundSquash;
  builder.sphere(FLOWERS.moundRadius, 0, moundY, 0, COLORS.leafDark, FLOWERS.moundSquash);

  for (const blade of FLOWERS.blades) {
    builder.cone(blade.radius, blade.height, FLOWERS.grassSegments, blade.x, blade.height * 0.5, blade.z, blade.color);
  }

  for (const bloom of FLOWERS.blooms) {
    const stemHeight = bloom.height - FLOWERS.bloomRadius * FLOWERS.stemInset;
    builder.cyl(
      FLOWERS.stemTopRadius,
      FLOWERS.stemBottomRadius,
      stemHeight,
      FLOWERS.stemSegments,
      bloom.x,
      stemHeight * 0.5,
      bloom.z,
      COLORS.leaf,
    );
    builder.sphere(FLOWERS.bloomRadius, bloom.x, bloom.height, bloom.z, bloom.petal, FLOWERS.bloomSquash);
    builder.sphere(
      FLOWERS.centerRadius,
      bloom.x,
      bloom.height,
      bloom.z + FLOWERS.centerForward,
      COLORS.flowerCenter,
    );
  }

  return anchorGeometry(builder.build());
}

export function buildBush() {
  const builder = createBuilder();
  for (const lobe of BUSH.lobes) {
    builder.sphere(lobe.radius, lobe.x, lobe.y, lobe.z, lobe.color, lobe.squash);
  }
  return anchorGeometry(builder.build());
}
