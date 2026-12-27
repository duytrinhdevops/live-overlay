import * as THREE from 'three';

import { sampleTrack } from '../sim/track.js';

const RIBBON_WIDTH = 0.5;
const GLOW_WIDTH = 1.4;
const EDGE_LIFT = 0.9;
const APPEND_LAT = 0.3;
const CYAN = new THREE.Color(0x25f4ee);
const PINK = new THREE.Color(0xff4fd8);

function buildRibbon(track, side, halfWidth, lift) {
  const count = track.sampleCount;
  const positions = new Float32Array(count * 2 * 3);
  const colors = new Float32Array(count * 2 * 3);
  const indices = new Uint32Array(Math.max(0, count - 1) * 6);
  const centerLat = side * (track.width / 2 + APPEND_LAT);
  const sample = {};

  for (let i = 0; i < count; i += 1) {
    const s = count > 1 ? (i * track.length) / (count - 1) : 0;
    sampleTrack(track, s, sample);
    const latA = centerLat - halfWidth;
    const latB = centerLat + halfWidth;
    const offset = i * 6;
    positions[offset] = sample.x + sample.nx * latA;
    positions[offset + 1] = sample.y + lift;
    positions[offset + 2] = sample.z + sample.nz * latA;
    positions[offset + 3] = sample.x + sample.nx * latB;
    positions[offset + 4] = sample.y + lift;
    positions[offset + 5] = sample.z + sample.nz * latB;

    if (i < count - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      const base = i * 6;
      indices[base] = a;
      indices[base + 1] = b;
      indices[base + 2] = c;
      indices[base + 3] = b;
      indices[base + 4] = d;
      indices[base + 5] = c;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();

  return { geometry, colors };
}

export function createTrackEdge(track) {
  const group = new THREE.Group();
  group.name = 'track-edge';

  const geometryList = [];
  const materialList = [];
  const colorLayers = [];
  const colorAttributes = [];

  for (const side of [-1, 1]) {
    const layer = buildRibbon(track, side, RIBBON_WIDTH / 2, EDGE_LIFT);
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(layer.geometry, material);
    mesh.name = side < 0 ? 'edge-left' : 'edge-right';
    group.add(mesh);
    geometryList.push(layer.geometry);
    materialList.push(material);
    colorLayers.push(layer.colors);
    colorAttributes.push(layer.geometry.getAttribute('color'));
  }

  for (const side of [-1, 1]) {
    const layer = buildRibbon(track, side, GLOW_WIDTH / 2, EDGE_LIFT - 0.06);
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      opacity: 0.25,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(layer.geometry, material);
    mesh.name = side < 0 ? 'edge-glow-left' : 'edge-glow-right';
    group.add(mesh);
    geometryList.push(layer.geometry);
    materialList.push(material);
    colorLayers.push(layer.colors);
    colorAttributes.push(layer.geometry.getAttribute('color'));
  }

  const count = track.sampleCount;

  function update(timeSeconds) {
    for (let i = 0; i < count; i += 1) {
      const s = count > 1 ? (i * track.length) / (count - 1) : 0;
      const wave = (Math.sin(s * 0.02 - timeSeconds * 1.2) + 1) * 0.5;
      const r = CYAN.r + (PINK.r - CYAN.r) * wave;
      const g = CYAN.g + (PINK.g - CYAN.g) * wave;
      const b = CYAN.b + (PINK.b - CYAN.b) * wave;
      const index = i * 6;
      for (let layer = 0; layer < colorLayers.length; layer += 1) {
        const colors = colorLayers[layer];
        colors[index] = r;
        colors[index + 1] = g;
        colors[index + 2] = b;
        colors[index + 3] = r;
        colors[index + 4] = g;
        colors[index + 5] = b;
      }
    }
    for (let i = 0; i < colorAttributes.length; i += 1) {
      colorAttributes[i].needsUpdate = true;
    }
  }

  let disposed = false;

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const geometry of geometryList) geometry.dispose();
    for (const material of materialList) material.dispose();
  }

  update(0);

  return { group, update, dispose };
}
