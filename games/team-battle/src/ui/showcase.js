// Cảnh 3D nền cho menu: hai đội quân đối mặt trước hai lâu đài.
import * as THREE from 'three';
import { TEAMS, VIEW } from '../core/config.js';
import {
  buildSoldierGeometry,
  buildHeroGeometry,
  buildGiantGeometry,
  buildBaseGeometry,
} from '../assets/models.js';

const CAMERA_FOV = 50;

export function computeCameraDistance(aspect) {
  return Math.max(9.5, 4.8 / (Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2)) * aspect));
}

const SKY_COLOR = 0x2a2347;
const GROUND_COLOR = 0x4f8f45;

// Mô hình có mặt trước hướng -z: đỏ quay sang +x, xanh quay sang -x.
const RY_RED = -Math.PI / 2;
const RY_BLUE = Math.PI / 2;

const KIND_BUILDERS = {
  soldier: buildSoldierGeometry,
  hero: buildHeroGeometry,
  giant: buildGiantGeometry,
  castle: buildBaseGeometry,
};

// Mô tả cảnh cố định, dùng chung cho dựng cảnh và test thuần Node.
export function getShowcaseLayout() {
  return [
    // Phe đỏ bên trái, quay mặt sang phải (+x).
    { kind: 'giant', team: 0, x: -2.7, z: -0.8, ry: RY_RED, scale: 2.0, phase: 0.2 },
    { kind: 'hero', team: 0, x: -1.2, z: 0.5, ry: RY_RED, scale: 1.5, phase: 1.3 },
    { kind: 'soldier', team: 0, x: -0.45, z: 1.7, ry: RY_RED, scale: 1.3, phase: 0.4 },
    { kind: 'soldier', team: 0, x: -2.1, z: 2.0, ry: RY_RED, scale: 1.3, phase: 1.6 },
    { kind: 'soldier', team: 0, x: -3.3, z: 1.5, ry: RY_RED, scale: 1.3, phase: 2.8 },
    { kind: 'castle', team: 0, x: -3.6, z: -6.5, ry: RY_RED, scale: 1.1, phase: 0.8 },
    // Phe xanh bên phải, quay mặt sang trái (-x).
    { kind: 'giant', team: 1, x: 2.7, z: -0.8, ry: RY_BLUE, scale: 2.0, phase: 0.9 },
    { kind: 'hero', team: 1, x: 1.2, z: 0.5, ry: RY_BLUE, scale: 1.5, phase: 2.0 },
    { kind: 'soldier', team: 1, x: 0.45, z: 1.7, ry: RY_BLUE, scale: 1.3, phase: 1.0 },
    { kind: 'soldier', team: 1, x: 2.1, z: 2.0, ry: RY_BLUE, scale: 1.3, phase: 2.2 },
    { kind: 'soldier', team: 1, x: 3.3, z: 1.5, ry: RY_BLUE, scale: 1.3, phase: 3.4 },
    { kind: 'castle', team: 1, x: 3.6, z: -6.5, ry: RY_BLUE, scale: 1.1, phase: 1.7 },
  ];
}

function nowSeconds() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now() / 1000;
  }
  return Date.now() / 1000;
}

export function createShowcase(canvas) {
  let renderer = null;
  let scene = null;
  let camera = null;
  let targetY = 1.0;
  let rafId = null;
  let running = false;
  let startTime = 0;
  let width = canvas && canvas.width > 0 ? canvas.width : VIEW.width;
  let height = canvas && canvas.height > 0 ? canvas.height : VIEW.height;

  // Tài nguyên cần dispose khi dừng để tránh rò GPU; start() sau stop() sẽ dựng lại.
  const disposables = [];
  const animated = [];
  const teamGroups = [];

  function applyCamera() {
    if (!camera) return;
    const aspect = width / height;
    camera.aspect = aspect;
    const d = computeCameraDistance(aspect);
    camera.position.set(0, 6.5, d);
    targetY = 1.0 - 0.16 * d;
    camera.lookAt(0, targetY, 0);
    camera.updateProjectionMatrix();
  }

  function buildScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(SKY_COLOR);
    scene.fog = new THREE.Fog(SKY_COLOR, 18, 44);

    scene.add(new THREE.HemisphereLight(0xffd9c0, 0x2a3a5a, 1.1));

    const lightRed = new THREE.DirectionalLight(0xff5c7a, 1.2);
    lightRed.position.set(-7, 6, 5);
    scene.add(lightRed);

    const lightBlue = new THREE.DirectionalLight(0x25f4ee, 1.2);
    lightBlue.position.set(7, 6, 5);
    scene.add(lightBlue);

    // Mặt đất cỏ tối và hai vệt sáng màu phe dưới chân mỗi đội.
    const groundGeo = new THREE.PlaneGeometry(90, 90);
    const groundMat = new THREE.MeshLambertMaterial({ color: GROUND_COLOR });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    scene.add(ground);
    disposables.push(groundGeo, groundMat);

    for (let teamId = 0; teamId < TEAMS.length; teamId += 1) {
      const team = TEAMS[teamId];
      const stripGeo = new THREE.PlaneGeometry(5, 24);
      const stripMat = new THREE.MeshLambertMaterial({
        color: team.color,
        emissive: team.color,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(teamId === 0 ? -2.0 : 2.0, 0.01, -2.5);
      scene.add(strip);
      disposables.push(stripGeo, stripMat);
    }

    const unitMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
    disposables.push(unitMaterial);

    // Nhóm theo phe để lắc ngang chậm cả đội; lưới mô hình dùng chung theo (phe, loại).
    const layout = getShowcaseLayout();
    const geometryCache = new Map();
    for (let teamId = 0; teamId < TEAMS.length; teamId += 1) {
      const group = new THREE.Group();
      scene.add(group);
      teamGroups[teamId] = group;

      const team = TEAMS[teamId];
      for (let i = 0; i < layout.length; i += 1) {
        const item = layout[i];
        if (item.team !== teamId) continue;

        const cacheKey = `${teamId}:${item.kind}`;
        let geometry = geometryCache.get(cacheKey);
        if (!geometry) {
          geometry = KIND_BUILDERS[item.kind](team.color);
          geometryCache.set(cacheKey, geometry);
          disposables.push(geometry);
        }

        const mesh = new THREE.Mesh(geometry, unitMaterial);
        mesh.position.set(item.x, 0, item.z);
        mesh.rotation.y = item.ry;
        mesh.scale.setScalar(item.scale);
        group.add(mesh);

        if (item.kind !== 'castle') {
          animated.push({ mesh, phase: item.phase });
        }
      }
    }

    camera = new THREE.PerspectiveCamera(CAMERA_FOV, width / height, 0.1, 120);
    applyCamera();
    applyAnimation(0);
  }

  function applyAnimation(t) {
    for (let i = 0; i < animated.length; i += 1) {
      const unit = animated[i];
      unit.mesh.position.y = Math.abs(Math.sin(t * 2 + unit.phase)) * 0.06;
      unit.mesh.rotation.z = Math.sin(t * 2.4 + unit.phase) * 0.04;
    }
    for (let teamId = 0; teamId < teamGroups.length; teamId += 1) {
      const group = teamGroups[teamId];
      if (group) group.position.x = Math.sin(t * 0.5 + teamId * 1.4) * 0.12;
    }
    if (camera) {
      camera.position.x = Math.sin(t * 0.3) * 0.35;
      camera.lookAt(0, targetY, 0);
    }
  }

  function ensureRenderer() {
    if (renderer) return;
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height, false);
  }

  function disposeScene() {
    if (scene) scene.clear();
    for (let i = 0; i < disposables.length; i += 1) {
      const resource = disposables[i];
      if (resource && typeof resource.dispose === 'function') resource.dispose();
    }
    disposables.length = 0;
    animated.length = 0;
    teamGroups.length = 0;
    scene = null;
    camera = null;
  }

  function frame() {
    if (!running || !renderer || !scene || !camera) return;
    applyAnimation(nowSeconds() - startTime);
    renderer.render(scene, camera);
    rafId = globalThis.requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    if (!scene) buildScene();
    ensureRenderer();
    applyCamera();
    renderer.setSize(width, height, false);
    running = true;
    startTime = nowSeconds();
    applyAnimation(0);
    renderer.render(scene, camera);
    rafId = globalThis.requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (rafId !== null) {
      if (typeof globalThis.cancelAnimationFrame === 'function') {
        globalThis.cancelAnimationFrame(rafId);
      }
      rafId = null;
    }
    if (renderer) {
      renderer.dispose();
      renderer = null;
    }
    disposeScene();
  }

  function resize(w, h) {
    if (!(w > 0) || !(h > 0)) return;
    width = w;
    height = h;
    if (camera) applyCamera();
    if (renderer) renderer.setSize(w, h, false);
  }

  return { start, stop, resize };
}
