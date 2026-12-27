import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const COLOR_ATTRIBUTE = 'color';
const PART_ATTRIBUTE = 'aPart';

function stripExtraAttributes(geometry) {
  for (const name of Object.keys(geometry.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== COLOR_ATTRIBUTE && name !== PART_ATTRIBUTE) {
      geometry.deleteAttribute(name);
    }
  }
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  geometry.clearGroups();
}

function paint(geometry, colorValue) {
  const color = new THREE.Color(colorValue);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute(COLOR_ATTRIBUTE, new THREE.BufferAttribute(colors, 3));
}

function setPartAttribute(geometry, partId) {
  const count = geometry.getAttribute('position').count;
  const parts = new Float32Array(count);
  parts.fill(partId);
  geometry.setAttribute(PART_ATTRIBUTE, new THREE.BufferAttribute(parts, 1));
}

function emptyGeometry() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([], 3));
  geometry.setAttribute(COLOR_ATTRIBUTE, new THREE.Float32BufferAttribute([], 3));
  geometry.setAttribute(PART_ATTRIBUTE, new THREE.Float32BufferAttribute([], 1));
  return geometry;
}

export function createBuilder() {
  let list = [];
  let currentPart = 0;

  function add(geometry, color, matrix, partId = currentPart) {
    if (matrix) geometry.applyMatrix4(matrix);
    stripExtraAttributes(geometry);
    paint(geometry, color);
    setPartAttribute(geometry, partId);
    list.push(geometry);
    return geometry;
  }

  function box(w, h, d, x, y, z, color, rotY = 0) {
    const geometry = new THREE.BoxGeometry(w, h, d);
    if (rotY) geometry.rotateY(rotY);
    geometry.translate(x, y, z);
    return add(geometry, color);
  }

  function cyl(rTop, rBot, h, seg, x, y, z, color) {
    const geometry = new THREE.CylinderGeometry(rTop, rBot, h, seg);
    geometry.translate(x, y, z);
    return add(geometry, color);
  }

  function cone(r, h, seg, x, y, z, color) {
    const geometry = new THREE.ConeGeometry(r, h, seg);
    geometry.translate(x, y, z);
    return add(geometry, color);
  }

  function sphere(r, x, y, z, color, sy = 1) {
    const geometry = new THREE.SphereGeometry(r, 10, 8);
    if (sy !== 1) geometry.scale(1, sy, 1);
    geometry.translate(x, y, z);
    return add(geometry, color);
  }

  function octa(r, x, y, z, color) {
    const geometry = new THREE.OctahedronGeometry(r);
    geometry.translate(x, y, z);
    return add(geometry, color);
  }

  function torus(R, r, x, y, z, color, rotX = 0) {
    const geometry = new THREE.TorusGeometry(R, r, 6, 16);
    if (rotX) geometry.rotateX(rotX);
    geometry.translate(x, y, z);
    return add(geometry, color);
  }

  function build() {
    const pending = list;
    list = [];
    currentPart = 0;
    if (pending.length === 0) return emptyGeometry();

    const prepared = [];
    let merged = null;
    try {
      for (const source of pending) {
        const geometry = source.index ? source.toNonIndexed() : source;
        if (geometry !== source) source.dispose();
        stripExtraAttributes(geometry);
        if (!geometry.getAttribute(PART_ATTRIBUTE)) setPartAttribute(geometry, 0);
        prepared.push(geometry);
      }
      merged = mergeGeometries(prepared, false);
    } finally {
      for (const geometry of prepared) geometry.dispose();
    }

    if (!merged) throw new Error('Không gộp được hình khối');
    return merged;
  }

  function part(id = 0) {
    currentPart = id;
    return builder;
  }

  const builder = { box, cyl, cone, sphere, octa, torus, add, build, part };
  return builder;
}
