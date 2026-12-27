import * as THREE from 'three';
import { ARENA, VIEW } from '../core/config.js';

// Hướng camera cố định từ trên xuống để sân dọc luôn lấp đầy khung hình.
const CAMERA_DIR = new THREE.Vector3(0, 0.8, 0.6).normalize();
const CAMERA_TARGET = new THREE.Vector3(0, 0, 1);
const CORNERS = [
  new THREE.Vector3(-(ARENA.halfW + 0.5), 0, -(ARENA.halfD + 1)),
  new THREE.Vector3(ARENA.halfW + 0.5, 0, -(ARENA.halfD + 1)),
  new THREE.Vector3(-(ARENA.halfW + 0.5), 0, ARENA.halfD + 1),
  new THREE.Vector3(ARENA.halfW + 0.5, 0, ARENA.halfD + 1),
];
const NDC_MARGIN = 0.93; // Chừa lề 7% mỗi cạnh để sân không dính sát mép, nhường chỗ tường/đuốc.
const projectedCorner = new THREE.Vector3();

function cornersFit(camera, distance) {
  camera.position.copy(CAMERA_DIR).multiplyScalar(distance);
  camera.lookAt(CAMERA_TARGET);
  camera.updateMatrixWorld();

  for (const corner of CORNERS) {
    projectedCorner.copy(corner).project(camera);
    if (
      !Number.isFinite(projectedCorner.x) ||
      !Number.isFinite(projectedCorner.y) ||
      projectedCorner.z < -1 ||
      projectedCorner.z > 1 ||
      Math.abs(projectedCorner.x) > NDC_MARGIN ||
      Math.abs(projectedCorner.y) > NDC_MARGIN
    ) {
      return false;
    }
  }
  return true;
}

export function fitCamera(camera, aspect) {
  camera.aspect = aspect;
  camera.updateProjectionMatrix();

  // Tìm khoảng cách nhỏ nhất để 4 góc sân vừa khung, có thêm biên 3%.
  let low = 0;
  let high = 1;
  while (!cornersFit(camera, high) && high < 256) {
    high *= 2;
  }
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) * 0.5;
    if (cornersFit(camera, mid)) {
      high = mid;
    } else {
      low = mid;
    }
  }
  cornersFit(camera, high);
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.5));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bdcff);
  scene.fog = new THREE.Fog(0x9bdcff, 55, 120);

  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(-10, 22, 12);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xdff1ff, 0x6a8f4a, 1.5));
  const rim = new THREE.DirectionalLight(0xffe2c0, 0.5);
  rim.position.set(10, 8, -10);
  scene.add(rim);

  const width = canvas.width > 0 ? canvas.width : VIEW.width;
  const height = canvas.height > 0 ? canvas.height : VIEW.height;
  const aspect = width / height;
  const camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 200);
  fitCamera(camera, aspect);

  function resize(w, h) {
    renderer.setSize(w, h, false);
    fitCamera(camera, w / h);
  }

  function render() {
    renderer.render(scene, camera);
  }

  function dispose() {
    renderer.dispose();
  }

  return { renderer, scene, camera, resize, render, dispose };
}
