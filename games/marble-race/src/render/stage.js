import * as THREE from 'three';
import { projectToScreen } from '../../../_shared/labels.js';
import { createCameraRig } from './camera.js';
import { createConfetti } from './confetti.js';
import { createFinishArch } from './finishArch.js';
import { createMarbles } from './marbles.js';
import { createPowerFx } from './powerFx.js';
import { createSky } from './sky.js';
import { createSkyline } from './skyline.js';
import { createSparks } from './sparks.js';
import { createTrackBanners } from './trackBanners.js';
import { createTrackEdge } from './trackEdge.js';
import { createTrackMesh } from './trackMesh.js';
import { createTrails } from './trails.js';

const BACKGROUND_COLOR = '#7cc4ff';
const FOG_COLOR = '#a9d4ff';
const FOG_NEAR = 120;
const FOG_FAR = 520;
const CAMERA_FOV = 60;
const CAMERA_NEAR = 0.1;
const CAMERA_FAR = 1500;

function getInitialSize(canvas, axis) {
  const canvasSize = Number(canvas && canvas[axis]);
  if (Number.isFinite(canvasSize) && canvasSize > 0) return canvasSize;
  const clientAxis = `client${axis === 'width' ? 'Width' : 'Height'}`;
  const clientSize = Number(canvas && canvas[clientAxis]);
  if (Number.isFinite(clientSize) && clientSize > 0) return clientSize;
  return 1;
}

function createRenderer(canvas) {
  try {
    return new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (error) {
    const detail = error && error.message ? `: ${error.message}` : '';
    throw new Error(`Không thể khởi tạo WebGL cho sân khấu Bi lăn${detail}`);
  }
}

export function createStage(canvas, options = {}) {
  const renderer = options.renderer || createRenderer(canvas);
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKGROUND_COLOR);
  scene.fog = new THREE.Fog(FOG_COLOR, FOG_NEAR, FOG_FAR);

  const hemisphere = new THREE.HemisphereLight(0xdff2ff, 0x6a6f9a, 1.0);
  const directional = new THREE.DirectionalLight(0xffffff, 0.9);
  directional.position.set(30, 50, 20);
  scene.add(hemisphere, directional);

  let width = getInitialSize(canvas, 'width');
  let height = getInitialSize(canvas, 'height');
  const camera = new THREE.PerspectiveCamera(
    CAMERA_FOV,
    width / height,
    CAMERA_NEAR,
    CAMERA_FAR,
  );
  const cameraRig = createCameraRig();
  const sky = createSky(scene);
  const skyline = createSkyline(scene);
  const sparks = createSparks(scene);
  const trails = createTrails(sparks);
  const powerFx = createPowerFx(scene, sparks);
  const confetti = createConfetti(scene);
  const marbles = createMarbles(scene);
  const projection = { x: 0, y: 0, visible: false };
  let trackMesh = null;
  let trackEdge = null;
  let finishArch = null;
  let trackBanners = null;
  let elapsed = 0;
  let disposed = false;

  function releaseTrack() {
    if (trackMesh) {
      scene.remove(trackMesh.group);
      trackMesh.dispose();
      trackMesh = null;
    }
    if (trackEdge) {
      scene.remove(trackEdge.group);
      trackEdge.dispose();
      trackEdge = null;
    }
    if (finishArch) {
      scene.remove(finishArch.group);
      finishArch.dispose();
      finishArch = null;
    }
    if (trackBanners) {
      scene.remove(trackBanners.group);
      trackBanners.dispose();
      trackBanners = null;
    }
  }

  function resize(nextWidth, nextHeight) {
    if (disposed) return;
    width = Number.isFinite(nextWidth) && nextWidth > 0 ? nextWidth : 1;
    height = Number.isFinite(nextHeight) && nextHeight > 0 ? nextHeight : 1;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  }

  function setTrack(track) {
    if (disposed) return;
    releaseTrack();
    trackMesh = createTrackMesh(track);
    trackEdge = createTrackEdge(track);
    finishArch = createFinishArch(track);
    trackBanners = createTrackBanners(track);
    scene.add(trackMesh.group, trackEdge.group, finishArch.group, trackBanners.group);
  }

  function update(race, dt) {
    if (disposed) return;
    if (Number.isFinite(dt)) elapsed += dt;
    cameraRig.update(camera, race, dt);
    sky.update(camera, elapsed);
    skyline.update(camera, elapsed);
    if (trackEdge) trackEdge.update(elapsed);
    if (finishArch) finishArch.update(elapsed);
    if (trackBanners) trackBanners.update(elapsed);
    marbles.update(race);
    trails.update(dt, race, marbles);
    powerFx.update(dt);
    sparks.update(dt);
    confetti.update(dt);
    renderer.render(scene, camera);
  }

  function setLeader(index) {
    if (disposed) return;
    marbles.setLeader(index);
  }

  function power(kind, x, y, z) {
    if (disposed) return;
    powerFx.trigger(kind, x, y, z);
  }

  function celebrate(x, y, z) {
    if (disposed) return;
    confetti.burst(x, y, z);
  }

  function project(x, y, z, out) {
    return projectToScreen(camera, x, y, z, width, height, out || projection);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    releaseTrack();
    confetti.dispose();
    marbles.dispose();
    powerFx.dispose();
    trails.dispose();
    sparks.dispose();
    sky.dispose();
    skyline.dispose();
    scene.remove(hemisphere, directional);
    scene.clear();
    renderer.dispose();
  }

  return {
    scene,
    camera,
    renderer,
    marbles,
    resize,
    setTrack,
    update,
    celebrate,
    project,
    setLeader,
    power,
    dispose,
  };
}
