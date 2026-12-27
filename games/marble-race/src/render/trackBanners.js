import * as THREE from 'three';

import { sampleTrack } from '../sim/track.js';

const START_S = 30;
const END_MARGIN = 20;
const POLE_STEP = 45;
const BANNER_STEP = 90;
const LATERAL_OFFSET = 2.2;
const POLE_HEIGHT = 5;
const FLAG_WIDTH = 1.6;
const FLAG_HEIGHT = 3;
const FLAG_CENTER_Y = POLE_HEIGHT - FLAG_HEIGHT / 2 - 0.3;
const FLAG_SWING = 0.16;
const POLE_COLOR = 0x7c8ba1;
const LAMP_COLOR = 0xfff3c4;
const FLAG_RED = new THREE.Color(0xff3b4f);
const FLAG_BLUE = new THREE.Color(0x3a8dff);

export function createTrackBanners(track) {
  const group = new THREE.Group();
  group.name = 'track-banners';

  const lampPositions = [];
  for (let s = START_S; s <= track.length - END_MARGIN; s += POLE_STEP) {
    lampPositions.push(s);
  }
  const bannerPositions = [];
  for (let s = START_S; s <= track.length - END_MARGIN; s += BANNER_STEP) {
    bannerPositions.push(s);
  }
  const lampCount = lampPositions.length * 2;
  const flagCount = bannerPositions.length * 2;
  const lateral = track.width / 2 + LATERAL_OFFSET;

  const poleGeometry = new THREE.CylinderGeometry(0.07, 0.1, POLE_HEIGHT, 8);
  const poleMaterial = new THREE.MeshLambertMaterial({ color: POLE_COLOR });
  const lampGeometry = new THREE.SphereGeometry(0.22, 12, 8);
  const lampMaterial = new THREE.MeshBasicMaterial({ color: LAMP_COLOR });
  const flagGeometry = new THREE.PlaneGeometry(FLAG_WIDTH, FLAG_HEIGHT);
  const flagMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
  });

  const poles = new THREE.InstancedMesh(poleGeometry, poleMaterial, lampCount);
  poles.name = 'track-banner-poles';
  const lamps = new THREE.InstancedMesh(lampGeometry, lampMaterial, lampCount);
  lamps.name = 'track-banner-lamps';
  const flags = new THREE.InstancedMesh(flagGeometry, flagMaterial, flagCount);
  flags.name = 'track-banner-flags';
  flags.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const dummy = new THREE.Object3D();
  dummy.scale.set(1, 1, 1);
  const sample = {};
  const flagPivots = [];
  let poleIndex = 0;

  for (let positionIndex = 0; positionIndex < lampPositions.length; positionIndex += 1) {
    const s = lampPositions[positionIndex];
    sampleTrack(track, s, sample);

    for (const side of [-1, 1]) {
      const x = sample.x + sample.nx * lateral * side;
      const z = sample.z + sample.nz * lateral * side;

      dummy.position.set(x, sample.y + POLE_HEIGHT / 2, z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      poles.setMatrixAt(poleIndex, dummy.matrix);

      dummy.position.set(x, sample.y + POLE_HEIGHT, z);
      dummy.updateMatrix();
      lamps.setMatrixAt(poleIndex, dummy.matrix);
      poleIndex += 1;
    }
  }

  for (let bannerIndex = 0; bannerIndex < bannerPositions.length; bannerIndex += 1) {
    const s = bannerPositions[bannerIndex];
    sampleTrack(track, s, sample);
    const tangentLength = Math.hypot(sample.tx, sample.tz);
    const tangentX = tangentLength > 1e-8 ? sample.tx / tangentLength : 0;
    const tangentZ = tangentLength > 1e-8 ? sample.tz / tangentLength : -1;
    const baseYaw = Math.atan2(tangentX, tangentZ);
    const flagColor = bannerIndex % 2 === 0 ? FLAG_RED : FLAG_BLUE;

    for (const side of [-1, 1]) {
      const flagIndex = flagPivots.length;
      const x = sample.x + sample.nx * lateral * side;
      const z = sample.z + sample.nz * lateral * side;
      const y = sample.y + FLAG_CENTER_Y;
      // Xoay thêm pi để cánh cờ hướng ra ngoài đường ở phía bên phải.
      const yaw = baseYaw + (side > 0 ? Math.PI : 0);
      const phase = flagIndex * 0.7;

      flagPivots.push({ x, y, z, yaw, phase });
      flags.setColorAt(flagIndex, flagColor);

      dummy.position.set(
        x + Math.cos(yaw) * FLAG_WIDTH / 2,
        y,
        z - Math.sin(yaw) * FLAG_WIDTH / 2,
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      flags.setMatrixAt(flagIndex, dummy.matrix);
    }
  }

  poles.instanceMatrix.needsUpdate = true;
  lamps.instanceMatrix.needsUpdate = true;
  flags.instanceMatrix.needsUpdate = true;
  if (flags.instanceColor) flags.instanceColor.needsUpdate = true;
  group.add(poles, lamps, flags);

  let disposed = false;

  function update(t) {
    if (disposed) return;
    for (let index = 0; index < flagPivots.length; index += 1) {
      const flag = flagPivots[index];
      const yaw = flag.yaw + Math.sin(t * 2 + flag.phase) * FLAG_SWING;
      // Cạnh cờ bám cột, phần thân xoay quanh trục đứng tại cột.
      dummy.position.set(
        flag.x + Math.cos(yaw) * FLAG_WIDTH / 2,
        flag.y,
        flag.z - Math.sin(yaw) * FLAG_WIDTH / 2,
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      flags.setMatrixAt(index, dummy.matrix);
    }
    flags.instanceMatrix.needsUpdate = true;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    poleGeometry.dispose();
    lampGeometry.dispose();
    flagGeometry.dispose();
    poleMaterial.dispose();
    lampMaterial.dispose();
    flagMaterial.dispose();
    poles.dispose();
    lamps.dispose();
    flags.dispose();
  }

  update(0);

  return { group, update, dispose };
}
