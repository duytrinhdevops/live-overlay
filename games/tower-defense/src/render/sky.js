import * as THREE from 'three';

const SKY_RADIUS = 400;
const SKY_TOP_COLOR = '#5ab4ff';
const SKY_HORIZON_COLOR = '#dff4ff';
const SKY_FALLBACK_COLOR = 0x8fd0ff;
const CLOUD_COUNT = 10;
const CLOUD_MIN_X = -290;
const CLOUD_MAX_X = 290;
const CLOUD_X_SPAN = CLOUD_MAX_X - CLOUD_MIN_X;
const MOUNTAIN_COUNT = 14;
const MOUNTAIN_COLORS = [0x6aa7c8, 0x7fb8d8];

function canCreateCanvas() {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

function createSkyTexture() {
  if (!canCreateCanvas()) return null;

  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) return null;

  const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, SKY_TOP_COLOR);
  gradient.addColorStop(1, SKY_HORIZON_COLOR);
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const texture = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createCloudTexture() {
  if (!canCreateCanvas()) return null;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) return null;

  // Nhiều múi gradient chồng nhau tạo cụm mây mềm, không cần ảnh ngoài.
  const puffs = [
    [60, 86, 40],
    [92, 67, 46],
    [128, 58, 48],
    [164, 66, 45],
    [198, 84, 38],
    [128, 88, 46]
  ];
  for (let i = 0; i < puffs.length; i++) {
    const centerX = puffs[i][0];
    const centerY = puffs[i][1];
    const radius = puffs[i][2];
    const gradient = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    gradient.addColorStop(0.55, 'rgba(255, 255, 255, 0.7)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, Math.PI * 2);
    context.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createSunTexture() {
  if (!canCreateCanvas()) return null;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) return null;

  const center = canvas.width / 2;
  const gradient = context.createRadialGradient(center, center, 0, center, center, center);
  gradient.addColorStop(0, 'rgba(255, 252, 220, 1)');
  gradient.addColorStop(0.22, 'rgba(255, 244, 176, 0.96)');
  gradient.addColorStop(0.5, 'rgba(255, 230, 138, 0.5)');
  gradient.addColorStop(1, 'rgba(255, 224, 120, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const texture = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createSky(scene) {
  if (!scene || typeof scene.add !== 'function' || typeof scene.remove !== 'function') {
    throw new TypeError('createSky cần một THREE.Scene hợp lệ');
  }

  const objects = [];
  const geometries = [];
  const materials = [];
  const textures = [];
  let disposed = false;
  let lastTime = 0;

  function addObject(object) {
    scene.add(object);
    objects.push(object);
  }

  // 1. Vòm trời: gradient dọc, nhìn từ mặt trong, không ghi depth để không che mây/núi.
  const skyTexture = createSkyTexture();
  if (skyTexture) textures.push(skyTexture);
  const skyGeometry = new THREE.SphereGeometry(SKY_RADIUS, 32, 16);
  const skyMaterial = skyTexture
    ? new THREE.MeshBasicMaterial({
        map: skyTexture,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false
      })
    : new THREE.MeshBasicMaterial({
        color: SKY_FALLBACK_COLOR,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false
      });
  const skyDome = new THREE.Mesh(skyGeometry, skyMaterial);
  skyDome.name = 'skyDome';
  skyDome.renderOrder = -10;
  geometries.push(skyGeometry);
  materials.push(skyMaterial);
  addObject(skyDome);

  // 2. Mây: 10 sprite dùng chung texture cụm mây, trôi theo X rồi quay vòng.
  const cloudTexture = createCloudTexture();
  if (cloudTexture) textures.push(cloudTexture);
  const cloudMaterial = new THREE.SpriteMaterial({
    map: cloudTexture,
    color: cloudTexture ? 0xffffff : 0xf4fbff,
    transparent: true,
    opacity: 0.86,
    fog: false,
    depthWrite: false
  });
  materials.push(cloudMaterial);

  const clouds = [];
  const cloudSpeeds = new Float32Array(CLOUD_COUNT);
  for (let i = 0; i < CLOUD_COUNT; i++) {
    const cloud = new THREE.Sprite(cloudMaterial);
    cloud.name = `cloud_${i}`;
    cloud.position.set(
      -230 + i * 48,
      120 + ((i * 23) % 75),
      -170 - ((i * 53) % 100)
    );
    const width = 58 + ((i * 11) % 26);
    cloud.scale.set(width, width * (0.38 + (i % 3) * 0.03), 1);
    cloudSpeeds[i] = 1.2 + (i % 4) * 0.25;
    clouds.push(cloud);
    addObject(cloud);
  }

  // 3. Dãy núi xa: 14 nón 5 cạnh, màu xen kẽ, vài đỉnh phủ tuyết.
  const mountainMaterials = [];
  for (let i = 0; i < MOUNTAIN_COLORS.length; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: MOUNTAIN_COLORS[i],
      fog: false
    });
    mountainMaterials.push(material);
    materials.push(material);
  }
  const snowMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    fog: false
  });
  materials.push(snowMaterial);

  for (let i = 0; i < MOUNTAIN_COUNT; i++) {
    const angle = (i / MOUNTAIN_COUNT) * Math.PI * 2 + 0.11;
    const radius = 110 + ((i * 29) % 41);
    const height = 18 + ((i * 13) % 23);
    const baseRadius = 6 + ((i * 7) % 9);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const rotationY = i * 0.43 + 0.17;

    const mountainGeometry = new THREE.ConeGeometry(baseRadius, height, 5);
    const mountain = new THREE.Mesh(mountainGeometry, mountainMaterials[i % 2]);
    mountain.name = `mountain_${i}`;
    mountain.position.set(x, height / 2, z);
    mountain.rotation.y = rotationY;
    geometries.push(mountainGeometry);
    addObject(mountain);

    if (i % 3 === 0) {
      const capHeight = height * 0.26;
      const capRadius = baseRadius * 0.26 * 1.06;
      const capGeometry = new THREE.ConeGeometry(capRadius, capHeight, 5);
      const snowCap = new THREE.Mesh(capGeometry, snowMaterial);
      snowCap.name = `snowCap_${i}`;
      snowCap.position.set(x, height - capHeight / 2, z);
      snowCap.rotation.y = rotationY;
      geometries.push(capGeometry);
      addObject(snowCap);
    }
  }

  // 4. Mặt trời: sprite gradient vàng nhạt, đứng yên phía sau dãy núi.
  const sunTexture = createSunTexture();
  if (sunTexture) textures.push(sunTexture);
  const sunMaterial = new THREE.SpriteMaterial({
    map: sunTexture,
    color: sunTexture ? 0xffffff : 0xfff2b4,
    transparent: true,
    fog: false,
    depthWrite: false
  });
  materials.push(sunMaterial);
  const sun = new THREE.Sprite(sunMaterial);
  sun.name = 'sun';
  sun.position.set(-150, 170, -280);
  sun.scale.set(78, 78, 1);
  addObject(sun);

  function update(timeSeconds) {
    if (typeof timeSeconds !== 'number' || !Number.isFinite(timeSeconds)) return;
    const deltaSeconds = timeSeconds - lastTime;
    lastTime = timeSeconds;
    if (disposed || deltaSeconds <= 0) return;

    // Chỉ sửa toạ độ sẵn có, không tạo Vector3 hay đối tượng mới mỗi khung hình.
    for (let i = 0; i < clouds.length; i++) {
      const cloud = clouds[i];
      let nextX = cloud.position.x + cloudSpeeds[i] * deltaSeconds;
      if (nextX > CLOUD_MAX_X) {
        nextX = CLOUD_MIN_X + ((nextX - CLOUD_MIN_X) % CLOUD_X_SPAN);
      }
      cloud.position.x = nextX;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    for (let i = 0; i < objects.length; i++) scene.remove(objects[i]);
    for (let i = 0; i < textures.length; i++) {
      if (textures[i]) textures[i].dispose();
    }
    for (let i = 0; i < geometries.length; i++) geometries[i].dispose();
    for (let i = 0; i < materials.length; i++) materials[i].dispose();

    objects.length = 0;
    geometries.length = 0;
    materials.length = 0;
    textures.length = 0;
    clouds.length = 0;
  }

  return { update, dispose };
}
