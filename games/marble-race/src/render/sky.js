import * as THREE from 'three';

const SKY_RADIUS = 900;
const SKY_WIDTH_SEGMENTS = 32;
const SKY_HEIGHT_SEGMENTS = 16;
const SKY_FALLBACK_COLOR = 0x7cc4ff;
const SUN_COLOR = 0xfff3c4;
const SUN_SIZE = 280;
const SUN_OFFSET_X = 360;
const SUN_OFFSET_Y = 440;
const SUN_OFFSET_Z = -320;
const CLOUD_COUNT = 14;
const CLOUD_SPAN = 900;
const CLOUD_HALF_SPAN = CLOUD_SPAN / 2;
const FALLBACK_CAMERA_POSITION = { x: 0, y: 0, z: 0 };

// Không có document/canvas thì trả null để các vật liệu dùng màu trơn.
function createCanvasSurface(width, height) {
  if (typeof document === 'undefined' || !document || typeof document.createElement !== 'function') {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!context) return null;
    return { canvas, context };
  } catch {
    return null;
  }
}

function finishTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in texture) texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createSkyTexture() {
  const surface = createCanvasSurface(4, 512);
  if (!surface) return null;
  const { canvas, context } = surface;
  const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, '#3aa0ff');
  gradient.addColorStop(0.45, '#7cc4ff');
  gradient.addColorStop(0.72, '#bfe6ff');
  gradient.addColorStop(1, '#ffe9d2');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return finishTexture(canvas);
}

function createSunTexture() {
  const surface = createCanvasSurface(256, 256);
  if (!surface) return null;
  const { canvas, context } = surface;
  const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, '#fff3c4');
  gradient.addColorStop(0.42, 'rgba(255, 243, 196, 0.72)');
  gradient.addColorStop(1, 'rgba(255, 243, 196, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return finishTexture(canvas);
}

function createCloudTexture() {
  const surface = createCanvasSurface(256, 128);
  if (!surface) return null;
  const { canvas, context } = surface;
  const puffs = [
    [66, 78, 34],
    [100, 62, 42],
    [138, 56, 48],
    [176, 74, 42],
    [204, 86, 30],
    [138, 88, 38],
    [84, 90, 30]
  ];
  for (let index = 0; index < puffs.length; index += 1) {
    const [x, y, radius] = puffs[index];
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    gradient.addColorStop(0.7, 'rgba(255, 255, 255, 0.42)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  return finishTexture(canvas);
}

function wrapCloudX(value) {
  return (((value + CLOUD_HALF_SPAN) % CLOUD_SPAN) + CLOUD_SPAN) % CLOUD_SPAN - CLOUD_HALF_SPAN;
}

export function createSky(scene) {
  const skyTexture = createSkyTexture();
  const skyGeometry = new THREE.SphereGeometry(
    SKY_RADIUS,
    SKY_WIDTH_SEGMENTS,
    SKY_HEIGHT_SEGMENTS,
  );
  const skyMaterial = new THREE.MeshBasicMaterial({
    ...(skyTexture ? { map: skyTexture } : { color: SKY_FALLBACK_COLOR }),
    side: THREE.BackSide,
    fog: false,
    depthWrite: false
  });

  const skyMesh = new THREE.Mesh(skyGeometry, skyMaterial);
  skyMesh.name = 'sky-dome';
  skyMesh.renderOrder = -10;
  skyMesh.frustumCulled = false;

  const sunTexture = createSunTexture();
  const sunMaterial = new THREE.SpriteMaterial({
    ...(sunTexture ? { map: sunTexture } : { color: SUN_COLOR }),
    blending: THREE.AdditiveBlending,
    fog: false,
    depthWrite: false,
    transparent: true
  });
  const sun = new THREE.Sprite(sunMaterial);
  sun.name = 'sun';
  sun.scale.set(SUN_SIZE, SUN_SIZE, 1);
  sun.position.set(SUN_OFFSET_X, SUN_OFFSET_Y, SUN_OFFSET_Z);
  const spriteGeometry = sun.geometry;

  const cloudTexture = createCloudTexture();
  const clouds = [];
  const cloudBaseX = new Float32Array(CLOUD_COUNT);
  const cloudBaseY = new Float32Array(CLOUD_COUNT);
  const cloudBaseZ = new Float32Array(CLOUD_COUNT);
  const cloudSpeeds = new Float32Array(CLOUD_COUNT);
  for (let index = 0; index < CLOUD_COUNT; index += 1) {
    const cloudMaterial = new THREE.SpriteMaterial({
      ...(cloudTexture ? { map: cloudTexture } : {}),
      color: 0xffffff,
      fog: false,
      opacity: 0.9,
      transparent: true,
      depthWrite: false
    });
    const cloud = new THREE.Sprite(cloudMaterial);
    cloud.name = `cloud-${index}`;
    const angle = (index / CLOUD_COUNT) * Math.PI * 2;
    const radius = 180 + (index % 4) * 75;
    const baseX = Math.cos(angle) * radius;
    const baseY = 180 + (index % 5) * 72;
    const baseZ = Math.sin(angle) * radius;
    cloudBaseX[index] = baseX;
    cloudBaseY[index] = baseY;
    cloudBaseZ[index] = baseZ;
    cloudSpeeds[index] = 6 + (index % 4) * 2.2;
    cloud.position.set(baseX, baseY, baseZ);
    const scale = 94 + (index % 3) * 32;
    cloud.scale.set(scale * 1.7, scale, 1);
    clouds.push(cloud);
  }

  if (scene && typeof scene.add === 'function') {
    scene.add(skyMesh);
    scene.add(sun);
    for (let index = 0; index < clouds.length; index += 1) {
      scene.add(clouds[index]);
    }
  }

  let disposed = false;

  return {
    update(camera, timeSeconds) {
      if (disposed) return;
      const cameraPosition = camera && camera.position ? camera.position : FALLBACK_CAMERA_POSITION;
      const cameraX = Number.isFinite(cameraPosition.x) ? cameraPosition.x : 0;
      const cameraY = Number.isFinite(cameraPosition.y) ? cameraPosition.y : 0;
      const cameraZ = Number.isFinite(cameraPosition.z) ? cameraPosition.z : 0;
      skyMesh.position.set(cameraX, cameraY, cameraZ);
      sun.position.set(cameraX + SUN_OFFSET_X, cameraY + SUN_OFFSET_Y, cameraZ + SUN_OFFSET_Z);

      const elapsed = Number.isFinite(timeSeconds) ? timeSeconds : 0;
      for (let index = 0; index < clouds.length; index += 1) {
        const cloud = clouds[index];
        const x = wrapCloudX(cloudBaseX[index] + elapsed * cloudSpeeds[index]);
        cloud.position.set(cameraX + x, cameraY + cloudBaseY[index], cameraZ + cloudBaseZ[index]);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (scene && typeof scene.remove === 'function') {
        scene.remove(skyMesh);
        scene.remove(sun);
        for (let index = 0; index < clouds.length; index += 1) {
          scene.remove(clouds[index]);
        }
      }
      skyGeometry.dispose();
      // Các Sprite dùng chung một BufferGeometry nội bộ của three nên chỉ giải phóng một lần.
      if (spriteGeometry && typeof spriteGeometry.dispose === 'function') {
        spriteGeometry.dispose();
      }
      skyMaterial.dispose();
      if (skyTexture) skyTexture.dispose();
      sunMaterial.dispose();
      if (sunTexture) sunTexture.dispose();
      if (cloudTexture) cloudTexture.dispose();
      for (let index = 0; index < clouds.length; index += 1) {
        clouds[index].material.dispose();
      }
    }
  };
}
