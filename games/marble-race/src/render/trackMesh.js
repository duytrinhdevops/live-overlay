import * as THREE from 'three';
import { sampleTrack } from '../sim/track.js';

const ROAD_COLOR_A = new THREE.Color(0x4f6378);
const ROAD_COLOR_B = new THREE.Color(0x60798f);
const WALL_COLOR = 0x53687d;
const BUMPER_COLOR = 0xff7a1a;
const PAD_COLOR = 0x25f4ee;
const GATE_COLOR = 0xf2b630;
const CHECKER_DARK = new THREE.Color(0x111418);
const CHECKER_LIGHT = new THREE.Color(0xf2f4f7);

// Dựng mặt phẳng ô vuông đen trắng bằng vertex color khi không có DOM.
function createCheckerGeometry(width, depth, columns, rows) {
  const positions = new Float32Array(columns * rows * 4 * 3);
  const colors = new Float32Array(columns * rows * 4 * 3);
  const indices = new Uint16Array(columns * rows * 6);
  const cellWidth = width / columns;
  const cellDepth = depth / rows;
  let vertexOffset = 0;
  let colorOffset = 0;
  let indexOffset = 0;
  let vertexIndex = 0;

  for (let row = 0; row < rows; row += 1) {
    const y0 = -depth / 2 + row * cellDepth;
    const y1 = y0 + cellDepth;
    for (let column = 0; column < columns; column += 1) {
      const x0 = -width / 2 + column * cellWidth;
      const x1 = x0 + cellWidth;
      positions.set([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0], vertexOffset);
      vertexOffset += 12;
      const cellColor = (row + column) % 2 === 0 ? CHECKER_DARK : CHECKER_LIGHT;
      for (let corner = 0; corner < 4; corner += 1) {
        colors[colorOffset] = cellColor.r;
        colors[colorOffset + 1] = cellColor.g;
        colors[colorOffset + 2] = cellColor.b;
        colorOffset += 3;
      }
      indices[indexOffset] = vertexIndex;
      indices[indexOffset + 1] = vertexIndex + 1;
      indices[indexOffset + 2] = vertexIndex + 2;
      indices[indexOffset + 3] = vertexIndex;
      indices[indexOffset + 4] = vertexIndex + 2;
      indices[indexOffset + 5] = vertexIndex + 3;
      indexOffset += 6;
      vertexIndex += 4;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

// Tạo texture bàn cờ nếu môi trường có document; ném lỗi để rơi về vertex color.
function createCheckerTexture(columns, rows) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    throw new Error('Không có document');
  }
  const cellSize = 32;
  const canvas = document.createElement('canvas');
  canvas.width = columns * cellSize;
  canvas.height = rows * cellSize;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Không có canvas 2D');

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      context.fillStyle = (row + column) % 2 === 0 ? '#111418' : '#f2f4f7';
      context.fillRect(column * cellSize, row * cellSize, cellSize, cellSize);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in texture) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function setOrientation(quaternion, xAxis, yAxis, zAxis, basis, sample) {
  xAxis.set(sample.nx, 0, sample.nz);
  yAxis.set(sample.tx, sample.ty, sample.tz);
  zAxis.crossVectors(xAxis, yAxis).normalize();
  basis.makeBasis(xAxis, yAxis, zAxis);
  quaternion.setFromRotationMatrix(basis);
}

export function createTrackMesh(track) {
  const group = new THREE.Group();
  group.name = 'track';
  const geometries = [];
  const materials = [];
  const textures = [];
  const instancedMeshes = [];

  const trackWidth = track.width ?? 6;
  const halfWidth = trackWidth / 2;
  const sampleCount = track.sampleCount ?? Math.round(track.points.length / 3);
  const sampleStep = sampleCount > 1 ? track.length / (sampleCount - 1) : 0;
  const sample = {};

  const roadPositions = new Float32Array(sampleCount * 2 * 3);
  const roadColors = new Float32Array(sampleCount * 2 * 3);
  const roadIndices = new Uint32Array(Math.max(0, sampleCount - 1) * 6);

  for (let index = 0; index < sampleCount; index += 1) {
    sampleTrack(track, index * sampleStep, sample);
    const leftOffset = index * 6;
    const rightOffset = leftOffset + 3;
    roadPositions[leftOffset] = sample.x - sample.nx * halfWidth;
    roadPositions[leftOffset + 1] = sample.y;
    roadPositions[leftOffset + 2] = sample.z - sample.nz * halfWidth;
    roadPositions[rightOffset] = sample.x + sample.nx * halfWidth;
    roadPositions[rightOffset + 1] = sample.y;
    roadPositions[rightOffset + 2] = sample.z + sample.nz * halfWidth;

    const color = index % 2 === 0 ? ROAD_COLOR_A : ROAD_COLOR_B;
    const leftColor = index * 6;
    const rightColor = leftColor + 3;
    roadColors[leftColor] = color.r;
    roadColors[leftColor + 1] = color.g;
    roadColors[leftColor + 2] = color.b;
    roadColors[rightColor] = color.r;
    roadColors[rightColor + 1] = color.g;
    roadColors[rightColor + 2] = color.b;

    if (index < sampleCount - 1) {
      const a = index * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      const base = index * 6;
      roadIndices[base] = a;
      roadIndices[base + 1] = b;
      roadIndices[base + 2] = c;
      roadIndices[base + 3] = b;
      roadIndices[base + 4] = d;
      roadIndices[base + 5] = c;
    }
  }

  const roadGeometry = new THREE.BufferGeometry();
  roadGeometry.setAttribute('position', new THREE.BufferAttribute(roadPositions, 3));
  roadGeometry.setAttribute('color', new THREE.BufferAttribute(roadColors, 3));
  roadGeometry.setIndex(new THREE.BufferAttribute(roadIndices, 1));
  roadGeometry.computeVertexNormals();
  roadGeometry.computeBoundingBox();
  const roadMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  const road = new THREE.Mesh(roadGeometry, roadMaterial);
  road.name = 'road';
  group.add(road);
  geometries.push(roadGeometry);
  materials.push(roadMaterial);

  const wallHeight = 0.8;
  for (const side of [-1, 1]) {
    const wallPositions = new Float32Array(sampleCount * 2 * 3);
    const wallIndices = new Uint32Array(Math.max(0, sampleCount - 1) * 6);
    for (let index = 0; index < sampleCount; index += 1) {
      sampleTrack(track, index * sampleStep, sample);
      const offset = index * 6;
      const x = sample.x + sample.nx * halfWidth * side;
      const z = sample.z + sample.nz * halfWidth * side;
      wallPositions[offset] = x;
      wallPositions[offset + 1] = sample.y;
      wallPositions[offset + 2] = z;
      wallPositions[offset + 3] = x;
      wallPositions[offset + 4] = sample.y + wallHeight;
      wallPositions[offset + 5] = z;

      if (index < sampleCount - 1) {
        const a = index * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        const base = index * 6;
        wallIndices[base] = a;
        wallIndices[base + 1] = b;
        wallIndices[base + 2] = c;
        wallIndices[base + 3] = b;
        wallIndices[base + 4] = d;
        wallIndices[base + 5] = c;
      }
    }

    const wallGeometry = new THREE.BufferGeometry();
    wallGeometry.setAttribute('position', new THREE.BufferAttribute(wallPositions, 3));
    wallGeometry.setIndex(new THREE.BufferAttribute(wallIndices, 1));
    wallGeometry.computeVertexNormals();
    const wallMaterial = new THREE.MeshLambertMaterial({ color: WALL_COLOR, side: THREE.DoubleSide });
    const wall = new THREE.Mesh(wallGeometry, wallMaterial);
    wall.name = side < 0 ? 'wall-left' : 'wall-right';
    group.add(wall);
    geometries.push(wallGeometry);
    materials.push(wallMaterial);
  }

  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const identity = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const position = new THREE.Vector3();
  const xAxis = new THREE.Vector3();
  const yAxis = new THREE.Vector3();
  const zAxis = new THREE.Vector3();
  const basis = new THREE.Matrix4();

  const bumpers = Array.isArray(track.bumpers) ? track.bumpers : [];
  const bumperGeometry = new THREE.CylinderGeometry(1, 1, 1.6, 14);
  const bumperMaterial = new THREE.MeshBasicMaterial({ color: BUMPER_COLOR });
  const bumperMesh = new THREE.InstancedMesh(bumperGeometry, bumperMaterial, bumpers.length);
  bumperMesh.name = 'bumpers';
  for (let index = 0; index < bumpers.length; index += 1) {
    const bumper = bumpers[index];
    sampleTrack(track, bumper.s, sample);
    position.set(
      sample.x + sample.nx * bumper.lat,
      sample.y + 0.8,
      sample.z + sample.nz * bumper.lat,
    );
    scale.set(bumper.r, 1, bumper.r);
    matrix.compose(position, identity, scale);
    bumperMesh.setMatrixAt(index, matrix);
  }
  bumperMesh.count = bumpers.length;
  bumperMesh.instanceMatrix.needsUpdate = true;
  group.add(bumperMesh);
  instancedMeshes.push(bumperMesh);
  geometries.push(bumperGeometry);
  materials.push(bumperMaterial);

  const pads = Array.isArray(track.pads) ? track.pads : [];
  const padGeometry = new THREE.PlaneGeometry(1, 1);
  const padMaterial = new THREE.MeshBasicMaterial({ color: PAD_COLOR, side: THREE.DoubleSide });
  const padMesh = new THREE.InstancedMesh(padGeometry, padMaterial, pads.length);
  padMesh.name = 'pads';
  for (let index = 0; index < pads.length; index += 1) {
    const pad = pads[index];
    sampleTrack(track, pad.s, sample);
    setOrientation(quaternion, xAxis, yAxis, zAxis, basis, sample);
    position.set(
      sample.x + sample.nx * pad.lat,
      sample.y + 0.02,
      sample.z + sample.nz * pad.lat,
    );
    scale.set((pad.halfW ?? 2) * 2, 5, 1);
    matrix.compose(position, quaternion, scale);
    padMesh.setMatrixAt(index, matrix);
  }
  padMesh.count = pads.length;
  padMesh.instanceMatrix.needsUpdate = true;
  group.add(padMesh);
  instancedMeshes.push(padMesh);
  geometries.push(padGeometry);
  materials.push(padMaterial);

  const startSample = sampleTrack(track, 0, sample);
  const columns = 8;
  const rows = 2;
  const startDepth = trackWidth / 4;
  let startGeometry;
  let startMaterial;
  try {
    const checkerTexture = createCheckerTexture(columns, rows);
    textures.push(checkerTexture);
    startGeometry = new THREE.PlaneGeometry(trackWidth, startDepth);
    startMaterial = new THREE.MeshBasicMaterial({ map: checkerTexture, side: THREE.DoubleSide });
  } catch {
    startGeometry = createCheckerGeometry(trackWidth, startDepth, columns, rows);
    startMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  }
  setOrientation(quaternion, xAxis, yAxis, zAxis, basis, startSample);
  position.set(startSample.x, startSample.y + 0.04, startSample.z);
  scale.set(1, 1, 1);
  matrix.compose(position, quaternion, scale);
  const startLine = new THREE.Mesh(startGeometry, startMaterial);
  startLine.name = 'start-line';
  startLine.position.copy(position);
  startLine.quaternion.copy(quaternion);
  group.add(startLine);
  geometries.push(startGeometry);
  materials.push(startMaterial);

  const endSample = sampleTrack(track, track.length, sample);
  const gateOffset = halfWidth + 0.18;
  const postGeometry = new THREE.BoxGeometry(0.35, 3, 0.35);
  const barGeometry = new THREE.BoxGeometry(gateOffset * 2 + 0.35, 0.36, 0.36);
  const gateMaterial = new THREE.MeshBasicMaterial({ color: GATE_COLOR });
  const gate = new THREE.Group();
  gate.name = 'finish-gate';
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(postGeometry, gateMaterial);
    post.name = side < 0 ? 'finish-post-left' : 'finish-post-right';
    post.position.set(
      endSample.x + endSample.nx * gateOffset * side,
      endSample.y + 1.5,
      endSample.z + endSample.nz * gateOffset * side,
    );
    gate.add(post);
  }
  const bar = new THREE.Mesh(barGeometry, gateMaterial);
  bar.name = 'finish-bar';
  bar.position.set(endSample.x, endSample.y + 2.84, endSample.z);
  xAxis.set(endSample.nx, 0, endSample.nz);
  yAxis.set(0, 1, 0);
  zAxis.crossVectors(xAxis, yAxis).normalize();
  basis.makeBasis(xAxis, yAxis, zAxis);
  quaternion.setFromRotationMatrix(basis);
  bar.quaternion.copy(quaternion);
  gate.add(bar);
  group.add(gate);
  geometries.push(postGeometry, barGeometry);
  materials.push(gateMaterial);

  let disposed = false;
  return {
    group,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const mesh of instancedMeshes) mesh.dispose?.();
      for (const geometry of geometries) geometry.dispose?.();
      for (const material of materials) material.dispose?.();
      for (const texture of textures) texture.dispose?.();
    },
  };
}
