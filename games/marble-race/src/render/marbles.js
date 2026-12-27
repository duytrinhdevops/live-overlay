import * as THREE from 'three';
import { MARBLE_COLORS, RACE } from '../config.js';
import { sampleTrack } from '../sim/track.js';
import { SKIN_COUNT, createSkinTextures, disposeSkinTextures } from './skins.js';

const MARBLE_RADIUS = RACE.marbleRadius;
const MAX_MARBLES = RACE.maxMarbles;
const WHITE = new THREE.Color(0xffffff);

// Phân tích màu một lần duy nhất; mỗi bi vẫn có sắc riêng nhờ trộn trắng 55%.
const MARBLE_PALETTE = MARBLE_COLORS.map((hex) => new THREE.Color(hex));
const BLENDED_PALETTE = MARBLE_PALETTE.map((color) => color.clone().lerp(WHITE, 0.55));

const SHADOW_OFFSET_Y = 0.04;
const SHADOW_RADIUS_SCALE = 1.05;
const CROWN_COLOR = 0xffc83d;
const CROWN_GAP = 0.2;
const CROWN_BOB_SPEED = 4;
const CROWN_BOB_AMOUNT = 0.09;
const CROWN_TIME_STEP = 1 / 60;

function normalizeMod(value, size) {
  const number = Number.isFinite(value) ? Math.trunc(value) : 0;
  return ((number % size) + size) % size;
}

export function createMarbles(scene) {
  const marbleGeometry = new THREE.SphereGeometry(1, 20, 14);
  const textureList = createSkinTextures();
  const meshes = [];

  for (let skin = 0; skin < SKIN_COUNT; skin += 1) {
    const texture = textureList[skin];
    const material = new THREE.MeshPhongMaterial({
      ...(texture ? { map: texture } : {}),
      color: 0xffffff,
      shininess: 80,
      specular: 0xffffff,
    });
    const mesh = new THREE.InstancedMesh(marbleGeometry, material, MAX_MARBLES);
    mesh.name = skin === 0 ? 'marbles' : `marbles-skin-${skin}`;
    mesh.count = 0;
    // Bi chạy xa gốc nên tự tính bao cầu sẽ cũ; tắt culling để không mất bi.
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_MARBLES * 3), 3);
    meshes.push(mesh);
  }

  // Bóng giả dùng một InstancedMesh để giữ chi phí vẽ thấp.
  const shadowGeometry = new THREE.CircleGeometry(1, 14);
  shadowGeometry.rotateX(-Math.PI / 2);
  const shadowMaterial = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  const shadowMesh = new THREE.InstancedMesh(shadowGeometry, shadowMaterial, MAX_MARBLES);
  shadowMesh.name = 'marbles-shadow';
  shadowMesh.count = 0;
  shadowMesh.frustumCulled = false;
  shadowMesh.renderOrder = 1;
  shadowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const crown = new THREE.Group();
  crown.name = 'leader-crown';
  crown.visible = false;
  const crownMaterial = new THREE.MeshPhongMaterial({
    color: CROWN_COLOR,
    shininess: 80,
    specular: 0xffffff,
  });
  const crownBandGeometry = new THREE.CylinderGeometry(0.22, 0.24, 0.11, 12, 1, true);
  const crownBand = new THREE.Mesh(crownBandGeometry, crownMaterial);
  crownBand.name = 'crown-band';
  crown.add(crownBand);
  const crownSpikeGeometry = new THREE.ConeGeometry(0.055, 0.18, 5);
  for (let spikeIndex = 0; spikeIndex < 5; spikeIndex += 1) {
    const angle = (spikeIndex / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(crownSpikeGeometry, crownMaterial);
    spike.name = `crown-spike-${spikeIndex}`;
    spike.position.set(Math.cos(angle) * 0.22, 0.145, Math.sin(angle) * 0.22);
    crown.add(spike);
  }

  if (scene && typeof scene.add === 'function') {
    for (let skin = 0; skin < meshes.length; skin += 1) scene.add(meshes[skin]);
    scene.add(shadowMesh);
    scene.add(crown);
  }

  // Đối tượng tạm dùng lại mỗi khung hình để update không cấp phát.
  const sample = {};
  const tmpPosition = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();
  const tmpMatrix = new THREE.Matrix4();
  const tmpQuaternion = new THREE.Quaternion();
  const tmpAxis = new THREE.Vector3();
  const identityQuaternion = new THREE.Quaternion();
  const skinCounts = new Int32Array(SKIN_COUNT);
  const worldPositions = new Float32Array(MAX_MARBLES * 3);
  const worldRadii = new Float32Array(MAX_MARBLES);

  let lastCount = 0;
  let leaderIndex = -1;
  let crownTime = 0;
  let disposed = false;

  function positionCrown() {
    if (leaderIndex < 0 || leaderIndex >= lastCount) {
      crown.visible = false;
      return;
    }
    crown.visible = true;
    const offset = leaderIndex * 3;
    const bob = Math.sin(crownTime * CROWN_BOB_SPEED) * CROWN_BOB_AMOUNT;
    crown.position.set(
      worldPositions[offset],
      worldPositions[offset + 1] + worldRadii[leaderIndex] + CROWN_GAP + bob,
      worldPositions[offset + 2],
    );
  }

  function setLeader(index) {
    leaderIndex = Number.isFinite(index) ? Math.trunc(index) : -1;
    positionCrown();
  }

  function update(race) {
    if (!race || disposed) return;
    const rawCount = Number.isFinite(race.count) ? Math.trunc(race.count) : 0;
    const count = Math.min(MAX_MARBLES, Math.max(0, rawCount));
    const track = race.track;
    const s = race.s;
    const lat = race.lat;
    const big = race.big;
    const colorIndex = race.colorIndex;

    skinCounts.fill(0);

    for (let index = 0; index < count; index += 1) {
      const rawBig = big ? big[index] : 1;
      const scaleFactor = Number.isFinite(rawBig) ? rawBig : 1;
      const radius = MARBLE_RADIUS * scaleFactor;
      const lateral = lat ? lat[index] : 0;
      sampleTrack(track, s ? s[index] : 0, sample);
      tmpPosition.set(
        sample.x + sample.nx * lateral,
        sample.y + radius,
        sample.z + sample.nz * lateral,
      );
      tmpScale.set(radius, radius, radius);

      // Trục ngang vuông góc hướng đi; góc lăn bằng quãng đường chia bán kính.
      const horizontal = Math.sqrt(sample.tx * sample.tx + sample.tz * sample.tz);
      if (horizontal > 1e-8) {
        tmpAxis.set(sample.tz / horizontal, 0, -sample.tx / horizontal);
      } else {
        tmpAxis.set(1, 0, 0);
      }
      tmpQuaternion.setFromAxisAngle(tmpAxis, (s ? s[index] : 0) / radius);
      tmpMatrix.compose(tmpPosition, tmpQuaternion, tmpScale);

      const rawColorIndex = colorIndex ? colorIndex[index] : index;
      const skin = normalizeMod(rawColorIndex, SKIN_COUNT);
      const paletteIndex = normalizeMod(rawColorIndex, MARBLE_PALETTE.length);
      const slot = skinCounts[skin];
      skinCounts[skin] = slot + 1;
      const skinMesh = meshes[skin];
      skinMesh.setMatrixAt(slot, tmpMatrix);
      skinMesh.setColorAt(slot, BLENDED_PALETTE[paletteIndex]);

      const offset = index * 3;
      worldPositions[offset] = tmpPosition.x;
      worldPositions[offset + 1] = tmpPosition.y;
      worldPositions[offset + 2] = tmpPosition.z;
      worldRadii[index] = radius;

      // Bóng nằm ngay trên mặt đường, bán kính lớn hơn bi một chút.
      tmpPosition.set(
        sample.x + sample.nx * lateral,
        sample.y + SHADOW_OFFSET_Y,
        sample.z + sample.nz * lateral,
      );
      const shadowScale = radius * SHADOW_RADIUS_SCALE;
      tmpScale.set(shadowScale, shadowScale, shadowScale);
      tmpMatrix.compose(tmpPosition, identityQuaternion, tmpScale);
      shadowMesh.setMatrixAt(index, tmpMatrix);
    }

    for (let skin = 0; skin < SKIN_COUNT; skin += 1) {
      const mesh = meshes[skin];
      mesh.count = skinCounts[skin];
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
    shadowMesh.count = count;
    shadowMesh.instanceMatrix.needsUpdate = true;
    lastCount = count;
    crownTime += CROWN_TIME_STEP;
    positionCrown();
  }

  function getWorldPosition(index, out) {
    const target = out || new THREE.Vector3();
    if (index >= 0 && index < MAX_MARBLES) {
      const offset = index * 3;
      target.set(worldPositions[offset], worldPositions[offset + 1], worldPositions[offset + 2]);
    } else {
      target.set(0, 0, 0);
    }
    return target;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (scene && typeof scene.remove === 'function') {
      for (let skin = 0; skin < meshes.length; skin += 1) scene.remove(meshes[skin]);
      scene.remove(shadowMesh);
      scene.remove(crown);
    }
    for (let skin = 0; skin < meshes.length; skin += 1) {
      const mesh = meshes[skin];
      if (typeof mesh.dispose === 'function') mesh.dispose();
      mesh.material.dispose();
    }
    marbleGeometry.dispose();
    if (typeof shadowMesh.dispose === 'function') shadowMesh.dispose();
    shadowGeometry.dispose();
    shadowMaterial.dispose();
    crownBandGeometry.dispose();
    crownSpikeGeometry.dispose();
    crownMaterial.dispose();
    disposeSkinTextures(textureList);
  }

  // `mesh = meshes[0]` giữ tương thích API cũ; bi được tra theo chỉ số gốc.
  return { update, dispose, mesh: meshes[0], meshes, getWorldPosition, setLeader };
}
