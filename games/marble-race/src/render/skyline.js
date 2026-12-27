import * as THREE from 'three';

const CITY_COUNT = 140;
const WINDOWS_PER_BUILDING = 4;
const WINDOW_COUNT = CITY_COUNT * WINDOWS_PER_BUILDING;
const ISLAND_COUNT = 3;
const TAU = Math.PI * 2;

const UP = new THREE.Vector3(0, 1, 0);
const tempPosition = new THREE.Vector3();
const tempScale = new THREE.Vector3();
const tempQuaternion = new THREE.Quaternion();
const tempMatrix = new THREE.Matrix4();
const tempColor = new THREE.Color();
const cityLow = new THREE.Color(0x7fb2e5);
const cityHigh = new THREE.Color(0xa9cdf0);
const FALLBACK_CAMERA_POSITION = { x: 0, y: 0, z: 0 };

// Hàm băm theo chỉ số để cảnh luôn giống nhau giữa các lần chạy.
function hash01(index, salt) {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function material(params) {
  return new THREE.MeshBasicMaterial({ fog: false, ...params });
}

function lambert(params) {
  return new THREE.MeshLambertMaterial({ fog: false, ...params });
}

export function createSkyline(scene) {
  const root = new THREE.Group();
  root.name = 'skylineRoot';
  if (scene && typeof scene.add === 'function') scene.add(root);

  const city = new THREE.Group();
  city.name = 'skylineCity';
  root.add(city);

  const buildingGeometry = new THREE.BoxGeometry(1, 1, 1);
  const buildingMaterial = material({ color: 0xffffff });
  const buildings = new THREE.InstancedMesh(buildingGeometry, buildingMaterial, CITY_COUNT);
  buildings.name = 'skylineCityBuildings';
  city.add(buildings);

  const windowGeometry = new THREE.PlaneGeometry(1, 1);
  const windowMaterial = material({ color: 0xffe7a3, side: THREE.DoubleSide });
  const windows = new THREE.InstancedMesh(windowGeometry, windowMaterial, WINDOW_COUNT);
  windows.name = 'skylineCityWindows';
  city.add(windows);

  let windowIndex = 0;
  for (let index = 0; index < CITY_COUNT; index += 1) {
    const angle = (index / CITY_COUNT) * TAU + (hash01(index, 1) - 0.5) * 0.018;
    const radius = 520 + hash01(index, 2) * 120;
    const height = 20 + hash01(index, 3) * 100;
    const width = 18 + hash01(index, 4) * 14;
    const depth = 18 + hash01(index, 5) * 14;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const inwardX = -Math.cos(angle);
    const inwardZ = -Math.sin(angle);
    const yaw = Math.atan2(inwardX, inwardZ);

    tempPosition.set(x, height * 0.5, z);
    tempQuaternion.setFromAxisAngle(UP, yaw);
    tempScale.set(width, height, depth);
    tempMatrix.compose(tempPosition, tempQuaternion, tempScale);
    buildings.setMatrixAt(index, tempMatrix);
    tempColor.lerpColors(cityLow, cityHigh, hash01(index, 6));
    buildings.setColorAt(index, tempColor);

    const lateralX = Math.cos(yaw);
    const lateralZ = -Math.sin(yaw);
    for (let row = 0; row < WINDOWS_PER_BUILDING; row += 1) {
      const rowRatio = 0.22 + row * 0.18 + (hash01(index * 7 + row, 8) - 0.5) * 0.05;
      const lateral = (hash01(index * 5 + row, 9) - 0.5) * width * 0.65;
      const windowX = x + inwardX * (depth * 0.5 + 0.35) + lateralX * lateral;
      const windowZ = z + inwardZ * (depth * 0.5 + 0.35) + lateralZ * lateral;
      const windowHeight = 2.8 + hash01(index * 11 + row, 10) * 1.2;
      const windowWidth = 2.4 + hash01(index * 13 + row, 11) * 1.2;

      tempPosition.set(windowX, height * rowRatio, windowZ);
      tempQuaternion.setFromAxisAngle(UP, yaw);
      tempScale.set(windowWidth, windowHeight, 1);
      tempMatrix.compose(tempPosition, tempQuaternion, tempScale);
      windows.setMatrixAt(windowIndex, tempMatrix);
      windowIndex += 1;
    }
  }

  buildings.instanceMatrix.needsUpdate = true;
  if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
  windows.instanceMatrix.needsUpdate = true;

  const floating = new THREE.Group();
  floating.name = 'skylineFloatingIslands';
  root.add(floating);

  const rockGeometry = new THREE.ConeGeometry(1, 1, 9);
  const grassGeometry = new THREE.CylinderGeometry(1, 1, 1, 12);
  const treeGeometry = new THREE.ConeGeometry(1, 1, 7);
  const rockMaterial = lambert({ color: 0x746a66 });
  const grassMaterial = lambert({ color: 0x5f9347 });
  const treeMaterial = lambert({ color: 0x3f7f45 });
  const islandAngles = [0.45, 2.75, 4.9];
  const islands = [];

  for (let index = 0; index < ISLAND_COUNT; index += 1) {
    const angle = islandAngles[index];
    const radius = 395 + index * 32;
    const baseY = 115 + index * 16;
    const baseX = Math.cos(angle) * radius;
    const baseZ = Math.sin(angle) * radius;

    const island = new THREE.Group();
    island.name = `skylineIsland${index}`;
    island.position.set(baseX, baseY, baseZ);
    floating.add(island);

    const rock = new THREE.Mesh(rockGeometry, rockMaterial);
    rock.name = `skylineIslandRock${index}`;
    rock.rotation.x = Math.PI;
    rock.scale.set(38 + index * 3, 46 + index * 4, 38 + index * 3);
    island.add(rock);

    const grass = new THREE.Mesh(grassGeometry, grassMaterial);
    grass.name = `skylineIslandGrass${index}`;
    grass.position.y = 22 + index * 2;
    grass.scale.set(43 + index * 3, 5, 43 + index * 3);
    island.add(grass);

    for (let tree = 0; tree < 4; tree += 1) {
      const treeMesh = new THREE.Mesh(treeGeometry, treeMaterial);
      treeMesh.name = `skylineIslandTree${index}_${tree}`;
      const treeAngle = hash01(index * 17 + tree, 12) * TAU;
      const treeRadius = 9 + hash01(index * 19 + tree, 13) * 22;
      const treeHeight = 16 + hash01(index * 29 + tree, 15) * 10;
      const grassTop = 24.5 + index * 2;
      treeMesh.position.set(
        Math.cos(treeAngle) * treeRadius,
        grassTop + treeHeight * 0.5 - 1,
        Math.sin(treeAngle) * treeRadius,
      );
      treeMesh.scale.set(5 + hash01(index * 31 + tree, 16) * 3, treeHeight, 5 + hash01(index * 37 + tree, 17) * 3);
      island.add(treeMesh);
    }

    islands.push({
      group: island,
      baseY,
      speed: 0.55 + index * 0.13,
      amplitude: 7 + index * 2,
      phase: index * 1.7,
    });
  }

  const balloon = new THREE.Group();
  balloon.name = 'skylineBalloon';
  root.add(balloon);

  const envelopeGeometry = new THREE.SphereGeometry(1, 16, 12);
  const envelopeMaterial = lambert({ color: 0xf06e6e });
  const envelope = new THREE.Mesh(envelopeGeometry, envelopeMaterial);
  envelope.name = 'skylineBalloonEnvelope';
  envelope.scale.set(13, 15, 13);
  balloon.add(envelope);

  const basketGeometry = new THREE.BoxGeometry(1, 1, 1);
  const basketMaterial = lambert({ color: 0x7b4c2d });
  const basket = new THREE.Mesh(basketGeometry, basketMaterial);
  basket.name = 'skylineBalloonBasket';
  basket.position.y = -23;
  basket.scale.set(6, 5, 6);
  balloon.add(basket);

  const ropeGeometry = new THREE.CylinderGeometry(1, 1, 1, 5);
  const ropeMaterial = lambert({ color: 0x59473b });
  for (let index = 0; index < 4; index += 1) {
    const rope = new THREE.Mesh(ropeGeometry, ropeMaterial);
    rope.name = `skylineBalloonRope${index}`;
    const ropeAngle = (index / 4) * TAU + Math.PI * 0.25;
    rope.position.set(Math.cos(ropeAngle) * 4.5, -12.5, Math.sin(ropeAngle) * 4.5);
    rope.rotation.z = Math.cos(ropeAngle) * 0.24;
    rope.rotation.x = -Math.sin(ropeAngle) * 0.24;
    rope.scale.set(0.25, 15, 0.25);
    balloon.add(rope);
  }

  const balloonBase = { x: 245, y: 175, z: -195 };
  balloon.position.set(balloonBase.x, balloonBase.y, balloonBase.z);

  let disposed = false;

  return {
    update(camera, timeSeconds) {
      if (disposed) return;
      const cameraPosition = camera && camera.position ? camera.position : FALLBACK_CAMERA_POSITION;
      const cameraX = Number.isFinite(cameraPosition.x) ? cameraPosition.x : 0;
      const cameraZ = Number.isFinite(cameraPosition.z) ? cameraPosition.z : 0;
      // Hệ số 0.95 giữ skyline bám camera nhưng vẫn trượt nhẹ để tạo thị sai.
      root.position.set(cameraX * 0.95, 0, cameraZ * 0.95);

      const time = Number.isFinite(timeSeconds) ? timeSeconds : 0;
      for (let index = 0; index < islands.length; index += 1) {
        const island = islands[index];
        island.group.position.y = island.baseY + Math.sin(time * island.speed + island.phase) * island.amplitude;
        island.group.rotation.y = Math.sin(time * island.speed * 0.35 + island.phase) * 0.04;
      }

      balloon.position.x = balloonBase.x + Math.sin(time * 0.055) * 22;
      balloon.position.y = balloonBase.y + Math.sin(time * 0.48) * 5;
      balloon.position.z = balloonBase.z + Math.sin(time * 0.043) * 14;
      balloon.rotation.y = Math.sin(time * 0.09) * 0.18;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      const geometries = new Set();
      const materials = new Set();
      root.traverse((object) => {
        if (object.isInstancedMesh) object.dispose();
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) {
          if (Array.isArray(object.material)) {
            for (const item of object.material) materials.add(item);
          } else {
            materials.add(object.material);
          }
        }
      });
      for (const geometry of geometries) geometry.dispose();
      for (const item of materials) item.dispose();
      if (scene && typeof scene.remove === 'function') scene.remove(root);
      if (root.parent) root.parent.remove(root);
    }
  };
}
