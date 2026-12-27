import * as THREE from 'three';
import { TD, TOWER_TYPES } from '../config.js';
import { buildArcherTower } from './models/archer.js';
import { buildCannonTower } from './models/cannon.js';
import { buildIceTower } from './models/iceTower.js';
import { createTowerRigMaterial } from './rigMaterial.js';

const TYPE_KEYS = ['cung', 'phao', 'bang'];
const TYPE_INDEX = { cung: 0, phao: 1, bang: 2 };
const MODEL_BUILDERS = [buildArcherTower, buildCannonTower, buildIceTower];
const RIG_NAMES = ['archer', 'cannon', 'ice'];
const EMISSIVE_COLORS = ['#241006', '#101018', '#1b6d99'];
const DISPLAY_SCALE = 1.35;
const HASTE_SCALE = 1.1;
const RING_COLOR = '#f2b630';
const SHOT_POOL = 96;
const SHOT_LIFE = 0.12;
const SHOT_ORIGIN_Y = 1.2;
const SHOT_TARGET_Y = 0.45;
const FOOT_RING_INNER = 0.7;
const FOOT_RING_OUTER = 0.84;
const FOOT_RING_SEGMENTS = 20;
const FOOT_RING_Y = 0.065;
const NEVER_SHOT = 999;
const HIDDEN_POINT = { x: 0, y: -100, z: 0 };
const EMPTY = [];

// Ba bậc hiển thị: cấp 1-2 → bậc 0, cấp 3-4 → bậc 1, cấp 5 → bậc 2.
const MODEL_CAPACITY = TYPE_KEYS.length * 3;

function createInstanced(geometry, material, capacity) {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

export function createTowers(scene, map) {
  const capacity = TD.maxTowers;
  const ringCapacity = capacity * 4;
  const geometries = new Set();
  const materials = new Set();
  const sceneMeshes = [];
  const trackMesh = (mesh, attach = true) => {
    if (attach) scene.add(mesh);
    sceneMeshes.push(mesh);
    return mesh;
  };

  const ringGeometry = new THREE.TorusGeometry(0.55, 0.06, 6, 16);
  const ringMaterial = new THREE.MeshLambertMaterial({ color: RING_COLOR });
  geometries.add(ringGeometry);
  materials.add(ringMaterial);
  const ringMesh = trackMesh(createInstanced(ringGeometry, ringMaterial, ringCapacity));

  const footGeometry = new THREE.RingGeometry(FOOT_RING_INNER, FOOT_RING_OUTER, FOOT_RING_SEGMENTS);
  geometries.add(footGeometry);
  const footMeshes = new Array(TYPE_KEYS.length);
  for (let i = 0; i < TYPE_KEYS.length; i += 1) {
    const typeId = TYPE_KEYS[i];
    const material = new THREE.MeshBasicMaterial({ color: TOWER_TYPES[typeId].color });
    materials.add(material);
    footMeshes[i] = trackMesh(createInstanced(footGeometry, material, capacity), false);
  }

  const modelMeshes = new Array(MODEL_CAPACITY);
  const animAttributes = new Array(MODEL_CAPACITY);
  for (let typeIndex = 0; typeIndex < TYPE_KEYS.length; typeIndex += 1) {
    const builder = MODEL_BUILDERS[typeIndex];
    for (let tier = 0; tier < 3; tier += 1) {
      const geometry = builder(tier);
      const material = createTowerRigMaterial(RIG_NAMES[typeIndex]);
      material.emissive.set(EMISSIVE_COLORS[typeIndex]);
      const anim = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
      anim.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aAnim', anim);
      geometries.add(geometry);
      materials.add(material);
      const meshIndex = typeIndex * 3 + tier;
      animAttributes[meshIndex] = anim;
      modelMeshes[meshIndex] = trackMesh(createInstanced(geometry, material, capacity));
    }
  }

  const shotPositions = new Float32Array(SHOT_POOL * 6);
  const shotColors = new Float32Array(SHOT_POOL * 6);
  for (let i = 0; i < SHOT_POOL; i += 1) {
    const offset = i * 6;
    shotPositions[offset] = HIDDEN_POINT.x;
    shotPositions[offset + 1] = HIDDEN_POINT.y;
    shotPositions[offset + 2] = HIDDEN_POINT.z;
    shotPositions[offset + 3] = HIDDEN_POINT.x;
    shotPositions[offset + 4] = HIDDEN_POINT.y;
    shotPositions[offset + 5] = HIDDEN_POINT.z;
  }
  const shotColorByType = {
    cung: new THREE.Color(TOWER_TYPES.cung.color),
    phao: new THREE.Color(TOWER_TYPES.phao.color),
    bang: new THREE.Color(TOWER_TYPES.bang.color),
  };
  const shotGeometry = new THREE.BufferGeometry();
  const positionAttribute = new THREE.BufferAttribute(shotPositions, 3);
  positionAttribute.setUsage(THREE.DynamicDrawUsage);
  const colorAttribute = new THREE.BufferAttribute(shotColors, 3);
  colorAttribute.setUsage(THREE.DynamicDrawUsage);
  shotGeometry.setAttribute('position', positionAttribute);
  shotGeometry.setAttribute('color', colorAttribute);
  const shotMaterial = new THREE.LineBasicMaterial({ vertexColors: true });
  const shotLines = new THREE.LineSegments(shotGeometry, shotMaterial);
  shotLines.frustumCulled = false;
  geometries.add(shotGeometry);
  materials.add(shotMaterial);
  trackMesh(shotLines);

  const modelDummy = new THREE.Object3D();
  const footDummy = new THREE.Object3D();
  footDummy.rotation.x = -Math.PI / 2;
  const ringDummy = new THREE.Object3D();
  ringDummy.rotation.x = Math.PI / 2;
  const modelCounts = new Int32Array(MODEL_CAPACITY);
  const footCounts = new Int32Array(TYPE_KEYS.length);
  let footAttached = false;
  let lastWorld = null;

  function update(world, dt) {
    lastWorld = world;
    const towers = world && world.towers ? world.towers : EMPTY;
    modelCounts.fill(0);
    footCounts.fill(0);
    let ringCount = 0;
    const time = world && Number.isFinite(world.time) ? world.time : 0;
    const shots = world && world.shots ? world.shots : EMPTY;
    for (let i = 0; i < towers.length; i += 1) {
      const tower = towers[i];
      const typeIndex = TYPE_INDEX[tower.type];
      if (typeIndex === undefined) continue;
      const slot = map.slots[tower.slot];
      if (!slot) continue;
      const level = Math.max(1, Math.min(TD.maxLevel, Math.floor(tower.level) || 1));
      const tier = level <= 2 ? 0 : level <= 4 ? 1 : 2;
      const meshIndex = typeIndex * 3 + tier;
      const instance = modelCounts[meshIndex];
      modelCounts[meshIndex] = instance + 1;

      let latestShot = null;
      let latestShotT = -Infinity;
      for (let shotIndex = 0; shotIndex < shots.length; shotIndex += 1) {
        const shot = shots[shotIndex];
        if (!shot || shot.type !== tower.type) continue;
        if (
          !Number.isFinite(shot.t)
          || !Number.isFinite(shot.x0)
          || !Number.isFinite(shot.z0)
        ) continue;
        if (Math.abs(shot.x0 - slot.x) > 0.001 || Math.abs(shot.z0 - slot.z) > 0.001) continue;
        if (shot.t > latestShotT) {
          latestShot = shot;
          latestShotT = shot.t;
        }
      }

      let yaw = 0;
      if ((typeIndex === 0 || typeIndex === 1) && latestShot) {
        const dx = latestShot.x1 - latestShot.x0;
        const dz = latestShot.z1 - latestShot.z0;
        if (Number.isFinite(dx) && Number.isFinite(dz) && dx * dx + dz * dz > 0.000001) {
          yaw = Math.atan2(dx, dz);
        }
      }

      const scale = time < tower.hasteUntil ? DISPLAY_SCALE * HASTE_SCALE : DISPLAY_SCALE;
      const sinceShot = latestShot ? time - latestShot.t : NEVER_SHOT;

      modelDummy.position.set(slot.x, 0, slot.z);
      modelDummy.rotation.set(0, yaw, 0);
      modelDummy.scale.setScalar(scale);
      modelDummy.updateMatrix();
      modelMeshes[meshIndex].setMatrixAt(instance, modelDummy.matrix);
      const anim = animAttributes[meshIndex];
      const animOffset = instance * 4;
      anim.array[animOffset] = sinceShot;
      anim.array[animOffset + 1] = time;
      anim.array[animOffset + 2] = 0;
      anim.array[animOffset + 3] = 0;

      const footInstance = footCounts[typeIndex];
      footCounts[typeIndex] = footInstance + 1;
      footDummy.position.set(slot.x, FOOT_RING_Y, slot.z);
      footDummy.scale.setScalar(scale);
      footDummy.updateMatrix();
      footMeshes[typeIndex].setMatrixAt(footInstance, footDummy.matrix);

      const rings = level - 1;
      for (let ring = 0; ring < rings; ring += 1) {
        ringDummy.position.set(slot.x, 0.72 + ring * 0.17, slot.z);
        ringDummy.scale.setScalar(1);
        ringDummy.updateMatrix();
        ringMesh.setMatrixAt(ringCount, ringDummy.matrix);
        ringCount += 1;
      }
    }

    for (let i = 0; i < modelMeshes.length; i += 1) {
      modelMeshes[i].count = modelCounts[i];
      modelMeshes[i].instanceMatrix.needsUpdate = true;
      animAttributes[i].needsUpdate = true;
    }
    let footTotal = 0;
    for (let i = 0; i < footMeshes.length; i += 1) {
      const mesh = footMeshes[i];
      const count = footCounts[i];
      mesh.count = count;
      footTotal += count;
      if (count > 0) mesh.instanceMatrix.needsUpdate = true;
    }
    if (footTotal > 0 && !footAttached) {
      for (let i = 0; i < footMeshes.length; i += 1) scene.add(footMeshes[i]);
      footAttached = true;
    } else if (footTotal === 0 && footAttached) {
      for (let i = 0; i < footMeshes.length; i += 1) scene.remove(footMeshes[i]);
      footAttached = false;
    }
    ringMesh.count = ringCount;
    ringMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < SHOT_POOL; i += 1) {
      const offset = i * 6;
      const shot = shots[i];
      const color = shot ? shotColorByType[shot.type] : null;
      const age = shot ? time - shot.t : Infinity;
      if (shot && color && Number.isFinite(age) && age >= 0 && age < SHOT_LIFE) {
        shotPositions[offset] = shot.x0;
        shotPositions[offset + 1] = SHOT_ORIGIN_Y;
        shotPositions[offset + 2] = shot.z0;
        shotPositions[offset + 3] = shot.x1;
        shotPositions[offset + 4] = SHOT_TARGET_Y;
        shotPositions[offset + 5] = shot.z1;
        shotColors[offset] = color.r;
        shotColors[offset + 1] = color.g;
        shotColors[offset + 2] = color.b;
        shotColors[offset + 3] = color.r;
        shotColors[offset + 4] = color.g;
        shotColors[offset + 5] = color.b;
      } else {
        shotPositions[offset] = HIDDEN_POINT.x;
        shotPositions[offset + 1] = HIDDEN_POINT.y;
        shotPositions[offset + 2] = HIDDEN_POINT.z;
        shotPositions[offset + 3] = HIDDEN_POINT.x;
        shotPositions[offset + 4] = HIDDEN_POINT.y;
        shotPositions[offset + 5] = HIDDEN_POINT.z;
        shotColors[offset] = 0;
        shotColors[offset + 1] = 0;
        shotColors[offset + 2] = 0;
        shotColors[offset + 3] = 0;
        shotColors[offset + 4] = 0;
        shotColors[offset + 5] = 0;
      }
    }
    positionAttribute.needsUpdate = true;
    colorAttribute.needsUpdate = true;
  }

  function getWorldPosition(towerIndex, out) {
    const target = out || {};
    if (!lastWorld || !lastWorld.towers) return target;
    if (towerIndex < 0 || towerIndex >= lastWorld.towers.length) return target;
    const tower = lastWorld.towers[towerIndex];
    const slot = map.slots[tower.slot];
    if (!slot) return target;
    target.x = slot.x;
    target.y = 1.15;
    target.z = slot.z;
    return target;
  }

  function dispose() {
    for (let i = 0; i < sceneMeshes.length; i += 1) {
      scene.remove(sceneMeshes[i]);
      if (typeof sceneMeshes[i].dispose === 'function') sceneMeshes[i].dispose();
    }
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    geometries.clear();
    materials.clear();
    sceneMeshes.length = 0;
    footAttached = false;
    for (let i = 0; i < modelMeshes.length; i += 1) {
      modelMeshes[i].count = 0;
    }
    for (let i = 0; i < footMeshes.length; i += 1) {
      footMeshes[i].count = 0;
    }
    ringMesh.count = 0;
  }

  return { update, dispose, getWorldPosition };
}
