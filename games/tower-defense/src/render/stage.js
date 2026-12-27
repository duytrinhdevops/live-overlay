import * as THREE from 'three';
import { projectToScreen } from '../../../_shared/labels.js';
import { TD } from '../config.js';
import { createMapMesh } from './mapMesh.js';
import { createEnemies } from './enemies.js';
import { createTowers } from './towers.js';
import { createSky } from './sky.js';
import { createParticles } from './particles.js';
import { createFx } from './fx.js';

const SKY_COLOR = '#8fd0ff';
const FOG_COLOR = '#bfe6ff';
const FOG_NEAR = 40;
const FOG_FAR = 140;
const SHAKE_AMPLITUDE = 0.25;
const GHOST_TYPE_INDEX = Object.freeze({ grunt: 0, runner: 1, tank: 2, boss: 3 });
// Chiều cao mục tiêu của từng loại quái, khớp TARGET_HEIGHTS ở enemies.js.
const GHOST_SCALES = [1.7, 2.0, 2.6, 4.0];
const FRAME_MARGIN_X = 0.03;
const FRAME_MARGIN_BOTTOM = 0.02;
const FRAME_MARGIN_TOP = 0.13;

// Tạo sân khấu 3D cho Thủ thành: camera nhìn xiên từ +z, hiệu ứng gom vào pool cố định.
export function createStage(canvas, options = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY_COLOR);
  scene.fog = new THREE.Fog(FOG_COLOR, FOG_NEAR, FOG_FAR);
  const sky = createSky(scene);
  const particles = createParticles(scene);
  // Pool vòng nổ dùng chung cho hit có splash và vòng băng.
  let fx = createFx(scene, particles);

  const injectedRenderer = options && options.renderer;
  const renderer = injectedRenderer || new THREE.WebGLRenderer({ canvas, antialias: true });
  if (!injectedRenderer && typeof renderer.setPixelRatio === 'function') {
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
  }
  if (renderer && renderer.shadowMap) renderer.shadowMap.enabled = false;

  let width = (canvas && (canvas.clientWidth || canvas.width)) || 540;
  let height = (canvas && (canvas.clientHeight || canvas.height)) || 960;

  const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
  const cameraDir = new THREE.Vector3(0, 1, 1);
  const cameraTarget = new THREE.Vector3();
  const cameraBase = new THREE.Vector3();
  const fitProbe = new THREE.Vector3();

  const hemiLight = new THREE.HemisphereLight('#ffffff', '#5a7a4a', 1.1);
  const dirLight = new THREE.DirectionalLight('#fff6e0', 1.4);
  dirLight.position.set(12, 26, 16);
  dirLight.castShadow = false;
  scene.add(hemiLight, dirLight);
  scene.add(camera);

  let mapCols = TD.cols;
  let mapRows = TD.rows;
  let mapCell = TD.cell;
  let mapMesh = null;
  let enemies = null;
  let towers = null;
  let fitPoints = null;
  let disposed = false;
  let elapsed = 0;

  // Mặt phẳng trắng gắn trước camera cho hiệu ứng nuke.
  const nukeGeometry = new THREE.PlaneGeometry(2, 2);
  const nukeMaterial = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const nukeMesh = new THREE.Mesh(nukeGeometry, nukeMaterial);
  nukeMesh.position.set(0, 0, -1);
  nukeMesh.visible = false;
  nukeMesh.frustumCulled = false;
  nukeMesh.renderOrder = 1000;
  camera.add(nukeMesh);

  function pointsFitWithMargin(distance) {
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let index = 0; index < fitPoints.length; index += 2) {
      const z = fitPoints[index + 1];
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    cameraTarget.set(0, 0, (minZ + maxZ) * 0.5);
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    const sinTilt = Math.max(Math.abs(cameraDir.y), 1e-6);
    const worldFrameHeight = (2 * distance * tanV) / sinTilt;
    const centerNy = (FRAME_MARGIN_BOTTOM + 1 - FRAME_MARGIN_TOP) * 0.5;
    // Căn giữa khoảng ny vào vùng không bị HUD che; lặp vài lần là đủ hội tụ.
    for (let iteration = 0; iteration < 8; iteration += 1) {
      camera.position.copy(cameraDir).multiplyScalar(distance).add(cameraTarget);
      camera.lookAt(cameraTarget);
      camera.updateMatrixWorld();
      let minNy = Infinity;
      let maxNy = -Infinity;
      for (let index = 0; index < fitPoints.length; index += 2) {
        fitProbe.set(fitPoints[index], 0, fitPoints[index + 1]).project(camera);
        if (!Number.isFinite(fitProbe.x) || !Number.isFinite(fitProbe.y)) return false;
        const ny = (fitProbe.y + 1) * 0.5;
        if (ny < minNy) minNy = ny;
        if (ny > maxNy) maxNy = ny;
      }
      cameraTarget.z += (centerNy - (minNy + maxNy) * 0.5) * worldFrameHeight;
    }
    camera.position.copy(cameraDir).multiplyScalar(distance).add(cameraTarget);
    camera.lookAt(cameraTarget);
    camera.updateMatrixWorld();
    for (let index = 0; index < fitPoints.length; index += 2) {
      fitProbe.set(fitPoints[index], 0, fitPoints[index + 1]).project(camera);
      const nx = (fitProbe.x + 1) * 0.5;
      const ny = (fitProbe.y + 1) * 0.5;
      if (
        !Number.isFinite(fitProbe.x)
        || !Number.isFinite(fitProbe.y)
        || nx < FRAME_MARGIN_X
        || nx > 1 - FRAME_MARGIN_X
        || ny < FRAME_MARGIN_BOTTOM
        || ny > 1 - FRAME_MARGIN_TOP
      ) return false;
    }
    return true;
  }

  function fitCamera() {
    const mapWidth = mapCols * mapCell;
    const mapDepth = mapRows * mapCell;
    cameraDir.set(0, mapDepth * 0.85, mapDepth * 0.55);
    if (cameraDir.lengthSq() <= 0) cameraDir.set(0, 1, 0.65);
    cameraDir.normalize();

    const aspect = Math.max(0.01, width / height);
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    const tanH = tanV * aspect;
    const halfDepth = mapDepth * 0.5;
    // Điểm gần camera nhất là mép +z; cộng khoảng lùi theo hướng nhìn để đủ cả rộng lẫn dọc.
    const alongDepth = cameraDir.z * halfDepth;
    const distForWidth = alongDepth + (mapWidth * 0.5) / tanH;
    const distForHeight = alongDepth + (cameraDir.y * halfDepth) / tanV;
    let distance = Math.max(distForWidth, distForHeight) * 1.04;

    if (fitPoints) {
      // Dò lùi từ mốc an toàn rồi nhị phân để giảm khoảng cách tới khi vừa chạm lề HUD.
      let upper = distance;
      for (let attempt = 0; attempt < 16 && !pointsFitWithMargin(upper); attempt += 1) {
        upper *= 1.15;
      }
      let lower = 0.01;
      for (let iteration = 0; iteration < 32; iteration += 1) {
        const middle = (lower + upper) * 0.5;
        if (pointsFitWithMargin(middle)) upper = middle;
        else lower = middle;
      }
      distance = upper;
      pointsFitWithMargin(distance);
    } else {
      cameraTarget.set(0, 0, 0);
    }

    camera.position.copy(cameraDir).multiplyScalar(distance).add(cameraTarget);
    camera.lookAt(cameraTarget);
    camera.updateMatrixWorld();

    const overlayTan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    nukeMesh.scale.set(overlayTan * aspect, overlayTan, 1);
  }

  function resize(nextWidth, nextHeight) {
    if (Number.isFinite(nextWidth) && nextWidth > 0) width = nextWidth;
    if (Number.isFinite(nextHeight) && nextHeight > 0) height = nextHeight;
    camera.aspect = Math.max(0.01, width / height);
    camera.updateProjectionMatrix();
    fitCamera();
    cameraBase.copy(camera.position);
    if (renderer && typeof renderer.setSize === 'function') {
      renderer.setSize(width, height);
    }
  }

  function syncFlash() {
    const flash = fx ? fx.getFlash() : 0;
    nukeMesh.visible = flash > 0;
    nukeMaterial.opacity = flash;
  }

  function clearMap() {
    if (towers) {
      towers.dispose();
      towers = null;
    }
    if (enemies) {
      enemies.dispose();
      enemies = null;
    }
    if (mapMesh) {
      scene.remove(mapMesh.group);
      mapMesh.dispose();
      mapMesh = null;
    }
    fitPoints = null;
    stage.towers = null;
    stage.enemies = null;
    stage.mapMesh = null;
  }

  function setMap(map) {
    clearMap();
    if (fx) fx.dispose();
    fx = createFx(scene, particles, map);
    stage.fx = fx;
    syncFlash();
    if (!map) return;
    if (Number.isFinite(map.cols) && map.cols > 0) mapCols = map.cols;
    if (Number.isFinite(map.rows) && map.rows > 0) mapRows = map.rows;
    if (Number.isFinite(map.cell) && map.cell > 0) mapCell = map.cell;

    mapMesh = createMapMesh(map);
    scene.add(mapMesh.group);

    fitPoints = [];
    if (Array.isArray(map.slots)) {
      for (const slot of map.slots) {
        if (Number.isFinite(slot.x) && Number.isFinite(slot.z)) fitPoints.push(slot.x, slot.z);
      }
    }
    if (typeof map.isPath === 'function' && typeof map.cellToWorld === 'function') {
      const cellPoint = {};
      for (let row = 0; row < mapRows; row += 1) {
        for (let col = 0; col < mapCols; col += 1) {
          if (map.isPath(col, row)) {
            map.cellToWorld(col, row, cellPoint);
            if (Number.isFinite(cellPoint.x) && Number.isFinite(cellPoint.z)) {
              fitPoints.push(cellPoint.x, cellPoint.z);
            }
          }
        }
      }
    }
    const castle = mapMesh.group.getObjectByName('base-castle');
    if (castle && Number.isFinite(castle.position.x) && Number.isFinite(castle.position.z)) {
      const castleX = castle.position.x;
      const castleZ = castle.position.z;
      const castleFrontZ = castleZ < 0 ? castleZ - 3 : castleZ + 3;
      fitPoints.push(
        castleX - 3, castleZ,
        castleX + 3, castleZ,
        castleX, castleFrontZ,
        castleX - 3, castleFrontZ,
        castleX + 3, castleFrontZ,
      );
    }
    if (fitPoints.length === 0) fitPoints = null;

    enemies = createEnemies(scene, map);
    towers = createTowers(scene, map);
    stage.enemies = enemies;
    stage.towers = towers;
    stage.mapMesh = mapMesh;
    fitCamera();
    cameraBase.copy(camera.position);
  }

  function spawnFx(event) {
    if (fx) fx.spawn(event);
    if (event && event.type === 'kill' && enemies && typeof enemies.addGhost === 'function') {
      const typeIndex = GHOST_TYPE_INDEX[event.enemyType];
      if (Number.isInteger(typeIndex)) {
        enemies.addGhost(typeIndex, event.x, event.z, GHOST_SCALES[typeIndex]);
      }
    }
    syncFlash();
  }

  function update(world, dt) {
    const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    elapsed += step;
    sky.update(elapsed);
    if (mapMesh) {
      mapMesh.update(elapsed);
      const baseHp = world && Number.isFinite(world.baseHp) ? world.baseHp : 0;
      mapMesh.setBaseRatio(Math.min(1, Math.max(0, baseHp / TD.baseHp)));
    }
    if (enemies) enemies.update(world, step);
    if (towers) towers.update(world, step);
    if (fx) fx.update(step);
    syncFlash();
    const shake = fx ? fx.getShake() * SHAKE_AMPLITUDE : 0;
    camera.position.copy(cameraBase);
    if (shake > 0) {
      const phase = elapsed * 56 + 0.9;
      camera.position.x += Math.sin(phase) * shake;
      camera.position.y += Math.sin(phase + Math.PI * 0.5) * shake;
    }
    renderer.render(scene, camera);
    camera.position.copy(cameraBase);
  }

  function project(x, y, z, out) {
    return projectToScreen(camera, x, y, z, width, height, out || {});
  }

  function disposeFx() {
    sky.dispose();
    if (fx) {
      fx.dispose();
      fx = null;
    }
    particles.dispose();
    camera.remove(nukeMesh);
    nukeGeometry.dispose();
    nukeMaterial.dispose();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearMap();
    disposeFx();
    stage.fx = null;
    scene.remove(hemiLight);
    scene.remove(dirLight);
    scene.remove(camera);
    if (renderer && typeof renderer.dispose === 'function') renderer.dispose();
  }

  const stage = {
    scene,
    camera,
    renderer,
    sky,
    particles,
    fx,
    mapMesh: null,
    enemies: null,
    towers: null,
    resize,
    setMap,
    update,
    project,
    spawnFx,
    dispose,
  };

  resize(width, height);
  return stage;
}
