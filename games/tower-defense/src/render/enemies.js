import * as THREE from 'three';
import { TD } from '../config.js';
import { buildSlime, buildGoblin } from './models/smallEnemies.js';
import { buildOrc, buildBoss } from './models/bigEnemies.js';
import { createRigMaterial } from './rigMaterial.js';
import { RIGS } from './rig.js';

const TYPE_KEYS = ['grunt', 'runner', 'tank', 'boss'];
const RIG_KEYS = ['slime', 'goblin', 'orc', 'boss'];
const MODEL_BUILDERS = [buildSlime, buildGoblin, buildOrc, buildBoss];
const TARGET_HEIGHTS = [1.7, 2.0, 2.6, 4.0];
const BOSS_TYPE = 3;
const NORMAL_TINT = new THREE.Color().setRGB(1, 1, 1);
const SLOW_TINT = new THREE.Color().setRGB(0.55, 0.85, 1.2);
const SPAWN_DURATION = 0.25;
const SPAWN_START_SCALE = 0.3;
const FLASH_DURATION = 0.12;
const HEALTH_TILT = -0.9;
const HEALTH_GAP = 0.35;
const HEALTH_WIDTH = 1.4;
const HEALTH_HEIGHT = 0.2;
const HEALTH_BACK_WIDTH = 1.52;
const HEALTH_BACK_HEIGHT = 0.26;
const HEALTH_BACK_OFFSET = 0.025;
const HEALTH_BACK_Y = Math.sin(HEALTH_TILT) * HEALTH_BACK_OFFSET;
const HEALTH_BACK_Z = -Math.cos(HEALTH_TILT) * HEALTH_BACK_OFFSET;
const SLIME_HOP_HZ = RIGS.slime.hopHz;
const RIG_STRIDES = [0, RIGS.goblin.strideRad, RIGS.orc.strideRad, RIGS.boss.strideRad];
const GHOST_POOL = 24;
const GHOST_LIFE = 0.35;
const GHOST_START_SCALE = 1;
const GHOST_MIN_SCALE = 0.15;
const GHOST_RISE = 0.8;
const GHOST_SPIN = 8;
const GHOST_WALK = 0;
const GHOST_FLASH = 0.6;

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const p = t - 1;
  return 1 + c3 * p * p * p + c1 * p * p;
}

function appearScale(elapsed) {
  if (!(elapsed > 0)) return SPAWN_START_SCALE;
  if (elapsed >= SPAWN_DURATION) return 1;
  return SPAWN_START_SCALE + (1 - SPAWN_START_SCALE) * easeOutBack(elapsed / SPAWN_DURATION);
}

export function createEnemies(scene, map) {
  const capacity = TD.maxEnemies;
  const typeMeshes = new Array(TYPE_KEYS.length);
  const typeAnims = new Array(TYPE_KEYS.length);
  const baseScales = new Float32Array(TYPE_KEYS.length);
  const modelCenters = new Float32Array(TYPE_KEYS.length);
  const sceneMeshes = [];
  const geometries = [];
  const materials = [];

  for (let type = 0; type < TYPE_KEYS.length; type += 1) {
    const geometry = MODEL_BUILDERS[type]();
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    const modelHeight = Math.max(box.max.y - box.min.y, 1e-6);
    baseScales[type] = TARGET_HEIGHTS[type] / modelHeight;
    modelCenters[type] = (box.min.y + box.max.y) * 0.5;
    const anim = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    anim.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aAnim', anim);
    const material = createRigMaterial(RIG_KEYS[type]);
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    // Khởi tạo sẵn instanceColor để update không phải cấp phát mảng màu.
    for (let i = 0; i < capacity; i += 1) mesh.setColorAt(i, NORMAL_TINT);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor.needsUpdate = true;
    typeMeshes[type] = mesh;
    typeAnims[type] = anim;
    geometries.push(geometry);
    materials.push(material);
    sceneMeshes.push(mesh);
    scene.add(mesh);
  }

  const healthGeometry = new THREE.PlaneGeometry(HEALTH_WIDTH, HEALTH_HEIGHT);
  const healthMaterial = new THREE.MeshBasicMaterial({ color: '#3ddc84' });
  const healthMesh = new THREE.InstancedMesh(healthGeometry, healthMaterial, capacity);
  healthMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  healthMesh.frustumCulled = false;
  healthMesh.count = 0;
  geometries.push(healthGeometry);
  materials.push(healthMaterial);
  sceneMeshes.push(healthMesh);
  scene.add(healthMesh);

  const healthBackGeometry = new THREE.PlaneGeometry(HEALTH_BACK_WIDTH, HEALTH_BACK_HEIGHT);
  const healthBackMaterial = new THREE.MeshBasicMaterial({ color: '#1a1020' });
  const healthBackMesh = new THREE.InstancedMesh(healthBackGeometry, healthBackMaterial, capacity);
  healthBackMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  healthBackMesh.frustumCulled = false;
  healthBackMesh.count = 0;
  geometries.push(healthBackGeometry);
  materials.push(healthBackMaterial);
  sceneMeshes.push(healthBackMesh);
  scene.add(healthBackMesh);

  const typeCounts = new Int32Array(TYPE_KEYS.length);
  const enemyType = new Int8Array(capacity).fill(-1);
  const spawnT = new Float32Array(capacity);
  const lastHp = new Float32Array(capacity);
  const flashUntil = new Float32Array(capacity);
  const ghostType = new Int8Array(GHOST_POOL).fill(-1);
  const ghostX = new Float32Array(GHOST_POOL);
  const ghostZ = new Float32Array(GHOST_POOL);
  const ghostScale = new Float32Array(GHOST_POOL);
  const ghostAge = new Float32Array(GHOST_POOL);
  const tempPoint = { x: 0, z: 0, dx: 0, dz: 0 };
  const bodyDummy = new THREE.Object3D();
  const healthDummy = new THREE.Object3D();
  const healthBackDummy = new THREE.Object3D();
  healthDummy.rotation.x = HEALTH_TILT;
  healthBackDummy.rotation.x = HEALTH_TILT;
  let lastWorld = null;

  function addGhost(typeIndex, x, z, scale) {
    if (!Number.isInteger(typeIndex) || typeIndex < 0 || typeIndex >= TYPE_KEYS.length) {
      return false;
    }
    let slot = -1;
    for (let i = 0; i < GHOST_POOL; i += 1) {
      if (ghostType[i] < 0) {
        slot = i;
        break;
      }
    }
    if (slot < 0) return false;
    ghostType[slot] = typeIndex;
    ghostX[slot] = Number.isFinite(x) ? x : 0;
    ghostZ[slot] = Number.isFinite(z) ? z : 0;
    ghostScale[slot] = Number.isFinite(scale) && scale > 0 ? scale : baseScales[typeIndex];
    ghostAge[slot] = 0;
    return true;
  }

  function update(world, dt) {
    lastWorld = world;
    const e = world.e;
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    typeCounts.fill(0);
    let healthCount = 0;

    for (let i = 0; i < capacity; i += 1) {
      if (e.alive[i] === 0) {
        enemyType[i] = -1;
        lastHp[i] = 0;
        flashUntil[i] = 0;
        continue;
      }
      const type = e.type[i];
      if (type < 0 || type >= TYPE_KEYS.length) {
        enemyType[i] = -1;
        lastHp[i] = 0;
        flashUntil[i] = 0;
        continue;
      }

      const previousType = enemyType[i];
      const previousHp = lastHp[i];
      if (previousType !== type || e.hp[i] > previousHp) {
        spawnT[i] = world.time;
        flashUntil[i] = 0;
      } else if (e.hp[i] < previousHp && world.time >= flashUntil[i] + 0.25) {
        flashUntil[i] = world.time + FLASH_DURATION;
      }
      lastHp[i] = e.hp[i];

      const mesh = typeMeshes[type];
      const instance = typeCounts[type];
      const appear = appearScale(world.time - spawnT[i]);
      const scale = baseScales[type] * e.big[i] * appear;
      map.pointAt(e.dist[i], tempPoint);
      const heading = Math.atan2(tempPoint.dx, tempPoint.dz);
      // Mặt luôn hướng về khán giả (+Z) nhưng hơi nghiêng theo hướng đi.
      const yaw = (Math.abs(heading) <= Math.PI / 2 ? heading : Math.sign(heading) * (Math.PI - Math.abs(heading))) * 0.45;

      bodyDummy.position.set(tempPoint.x, 0, tempPoint.z);
      bodyDummy.rotation.set(0, yaw, 0);
      bodyDummy.scale.setScalar(scale);
      bodyDummy.updateMatrix();
      mesh.setMatrixAt(instance, bodyDummy.matrix);

      const frozen = e.speedMul[i] === 0;
      const slowed = frozen || world.time < e.slowUntil[i];
      mesh.setColorAt(instance, slowed ? SLOW_TINT : NORMAL_TINT);

      const anim = typeAnims[type];
      const offset = instance * 4;
      anim.array[offset] = type === 0
        ? world.time * SLIME_HOP_HZ * Math.PI * 2 + i
        : e.dist[i] * RIG_STRIDES[type];
      anim.array[offset + 1] = frozen ? 0 : (slowed ? 0.5 : 1);
      anim.array[offset + 2] = -1;
      anim.array[offset + 3] = Math.max(
        0,
        Math.min(1, (flashUntil[i] - world.time) / FLASH_DURATION),
      );

      typeCounts[type] = instance + 1;
      enemyType[i] = type;

      if (e.hp[i] < e.maxHp[i] || type === BOSS_TYPE) {
        const ratio = e.maxHp[i] > 0
          ? Math.max(0, Math.min(1, e.hp[i] / e.maxHp[i]))
          : 0;
        const healthY = TARGET_HEIGHTS[type] * e.big[i] + HEALTH_GAP;
        healthDummy.position.set(tempPoint.x, healthY, tempPoint.z);
        healthDummy.scale.set(ratio, 1, 1);
        healthDummy.updateMatrix();
        healthMesh.setMatrixAt(healthCount, healthDummy.matrix);

        healthBackDummy.position.set(
          tempPoint.x,
          healthY + HEALTH_BACK_Y,
          tempPoint.z + HEALTH_BACK_Z,
        );
        healthBackDummy.scale.set(1, 1, 1);
        healthBackDummy.updateMatrix();
        healthBackMesh.setMatrixAt(healthCount, healthBackDummy.matrix);
        healthCount += 1;
      }
    }

    for (let g = 0; g < GHOST_POOL; g += 1) {
      const type = ghostType[g];
      if (type < 0) continue;
      const age = ghostAge[g] + step;
      ghostAge[g] = age;
      if (age >= GHOST_LIFE) {
        ghostType[g] = -1;
        ghostAge[g] = 0;
        continue;
      }
      const instance = typeCounts[type];
      if (instance >= capacity) continue;
      const t = age / GHOST_LIFE;
      const scale = ghostScale[g]
        * (GHOST_START_SCALE + (GHOST_MIN_SCALE - GHOST_START_SCALE) * t);
      const mesh = typeMeshes[type];
      bodyDummy.position.set(ghostX[g], t * GHOST_RISE, ghostZ[g]);
      bodyDummy.rotation.set(0, age * GHOST_SPIN, 0);
      bodyDummy.scale.setScalar(scale);
      bodyDummy.updateMatrix();
      mesh.setMatrixAt(instance, bodyDummy.matrix);
      mesh.setColorAt(instance, NORMAL_TINT);

      const anim = typeAnims[type];
      const offset = instance * 4;
      anim.array[offset] = 0;
      anim.array[offset + 1] = GHOST_WALK;
      anim.array[offset + 2] = -1;
      anim.array[offset + 3] = GHOST_FLASH;
      typeCounts[type] = instance + 1;
    }

    for (let type = 0; type < TYPE_KEYS.length; type += 1) {
      const mesh = typeMeshes[type];
      mesh.count = typeCounts[type];
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
      typeAnims[type].needsUpdate = true;
    }
    healthMesh.count = healthCount;
    healthMesh.instanceMatrix.needsUpdate = true;
    healthBackMesh.count = healthCount;
    healthBackMesh.instanceMatrix.needsUpdate = true;
  }

  function getWorldPosition(index, out) {
    const target = out || {};
    if (index < 0 || index >= capacity) return target;
    if (enemyType[index] < 0) return target;
    const world = lastWorld;
    if (!world) return target;
    const e = world.e;
    const type = enemyType[index];
    const scale = baseScales[type] * e.big[index];
    map.pointAt(e.dist[index], tempPoint);
    target.x = tempPoint.x;
    target.y = modelCenters[type] * scale;
    target.z = tempPoint.z;
    return target;
  }

  function dispose() {
    for (let i = 0; i < sceneMeshes.length; i += 1) {
      scene.remove(sceneMeshes[i]);
      sceneMeshes[i].dispose();
    }
    for (let i = 0; i < geometries.length; i += 1) {
      const geometry = geometries[i];
      const attributes = geometry.attributes;
      for (const name in attributes) {
        const attribute = attributes[name];
        if (attribute && typeof attribute.dispose === 'function') attribute.dispose();
      }
      if (geometry.index && typeof geometry.index.dispose === 'function') {
        geometry.index.dispose();
      }
      geometry.dispose();
    }
    for (let i = 0; i < materials.length; i += 1) materials[i].dispose();
    for (let type = 0; type < typeMeshes.length; type += 1) typeMeshes[type].count = 0;
    ghostType.fill(-1);
    ghostX.fill(0);
    ghostZ.fill(0);
    ghostScale.fill(0);
    ghostAge.fill(0);
    healthMesh.count = 0;
    healthBackMesh.count = 0;
    geometries.length = 0;
    materials.length = 0;
    sceneMeshes.length = 0;
  }

  return { update, dispose, getWorldPosition, addGhost };
}
