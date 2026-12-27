import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSky } from '../src/render/sky.js';

const scene = new THREE.Scene();
const sentinel = new THREE.Object3D();
sentinel.name = 'sentinel';
scene.add(sentinel);
const initialChildCount = scene.children.length;

const sky = createSky(scene);
assert.equal(typeof sky.update, 'function');
assert.equal(typeof sky.dispose, 'function');
assert.ok(scene.children.length > initialChildCount, 'createSky phải thêm object vào scene');

// Vòm trời
const skyDome = scene.children.find((object) => object.name === 'skyDome');
assert.ok(skyDome, 'thiếu vòm trời skyDome');
assert.equal(skyDome.geometry.type, 'SphereGeometry');
assert.equal(skyDome.geometry.parameters.radius, 400);
assert.ok(skyDome.geometry.attributes.position.count > 0);
skyDome.geometry.computeBoundingBox();
assert.ok(Math.abs(skyDome.geometry.boundingBox.min.y + 400) < 1e-4);
assert.ok(Math.abs(skyDome.geometry.boundingBox.max.y - 400) < 1e-4);
assert.equal(skyDome.material.side, THREE.BackSide);
assert.equal(skyDome.material.fog, false);
assert.equal(skyDome.material.depthWrite, false);
assert.equal(skyDome.material.color.getHex(), 0x8fd0ff, 'không có document phải dùng màu trơn');
assert.equal(skyDome.renderOrder, -10);

// Mây
const clouds = scene.children.filter((object) => object.name.startsWith('cloud_'));
assert.equal(clouds.length, 10);
for (const cloud of clouds) {
  assert.equal(cloud.isSprite, true);
  assert.equal(cloud.material.isSpriteMaterial, true);
  assert.ok(cloud.position.y >= 120, 'mây phải nằm cao trên trời');
  assert.ok(Math.hypot(cloud.position.x, cloud.position.z) >= 150, 'mây phải ở xa');
  assert.equal(cloud.material.fog, false);
  assert.equal(cloud.material.transparent, true);
}

const cloudXBefore = clouds.map((cloud) => cloud.position.x);
assert.doesNotThrow(() => sky.update(0));
const cloudXAtZero = clouds.map((cloud) => cloud.position.x);
assert.deepEqual(cloudXAtZero, cloudXBefore, 'update(0) không được dời mây');

const sun = scene.children.find((object) => object.name === 'sun');
assert.ok(sun, 'thiếu mặt trời sun');
assert.equal(sun.isSprite, true);
assert.equal(sun.material.isSpriteMaterial, true);
assert.equal(sun.material.fog, false);
const sunX = sun.position.x;
const sunY = sun.position.y;
const sunZ = sun.position.z;

assert.doesNotThrow(() => sky.update(20));
const cloudXAfter = clouds.map((cloud) => cloud.position.x);
assert.ok(
  cloudXAfter.every((x, index) => x > cloudXBefore[index]),
  'update(20) phải trôi mây theo chiều X'
);
assert.equal(sun.position.x, sunX);
assert.equal(sun.position.y, sunY);
assert.equal(sun.position.z, sunZ);

// Núi
const mountains = scene.children.filter((object) => object.name.startsWith('mountain_'));
assert.equal(mountains.length, 14);
for (let i = 0; i < mountains.length; i++) {
  const mountain = mountains[i];
  assert.equal(mountain.name, `mountain_${i}`);
  assert.equal(mountain.isMesh, true);
  assert.equal(mountain.geometry.type, 'ConeGeometry');
  assert.equal(mountain.geometry.parameters.radialSegments, 5);
  assert.ok(mountain.geometry.attributes.position.count > 0);
  assert.ok(mountain.geometry.parameters.height >= 18);
  assert.ok(mountain.geometry.parameters.height <= 40);
  assert.ok(mountain.position.y > 0);
  assert.equal(
    mountain.material.color.getHex(),
    i % 2 === 0 ? 0x6aa7c8 : 0x7fb8d8
  );
  assert.equal(mountain.material.fog, false);
  const distance = Math.hypot(mountain.position.x, mountain.position.z);
  assert.ok(distance >= 110 && distance <= 150, 'núi phải nằm trong bán kính 110-150');
}

const snowCaps = scene.children.filter((object) => object.name.startsWith('snowCap_'));
assert.ok(snowCaps.length > 0 && snowCaps.length < mountains.length, 'chỉ một vài đỉnh phủ tuyết');
for (const snowCap of snowCaps) {
  const index = Number(snowCap.name.slice('snowCap_'.length));
  const mountain = mountains[index];
  assert.equal(snowCap.isMesh, true);
  assert.equal(snowCap.geometry.type, 'ConeGeometry');
  assert.equal(snowCap.geometry.parameters.radialSegments, 5);
  assert.equal(snowCap.material.color.getHex(), 0xffffff);
  assert.equal(snowCap.material.fog, false);
  const peakY = snowCap.position.y + snowCap.geometry.parameters.height / 2;
  assert.ok(Math.abs(peakY - mountain.geometry.parameters.height) < 1e-6);
}

// Dọn tài nguyên và object
const geometries = new Set();
const materials = new Set();
const textures = new Set();
for (const object of scene.children) {
  if (object.isMesh && object.geometry) geometries.add(object.geometry);
  if (object.material) {
    materials.add(object.material);
    if (object.material.map) textures.add(object.material.map);
  }
}
let disposedGeometries = 0;
let disposedMaterials = 0;
let disposedTextures = 0;
for (const geometry of geometries) {
  const originalDispose = geometry.dispose.bind(geometry);
  geometry.dispose = () => {
    disposedGeometries += 1;
    originalDispose();
  };
}
for (const material of materials) {
  const originalDispose = material.dispose.bind(material);
  material.dispose = () => {
    disposedMaterials += 1;
    originalDispose();
  };
}
for (const texture of textures) {
  const originalDispose = texture.dispose.bind(texture);
  texture.dispose = () => {
    disposedTextures += 1;
    originalDispose();
  };
}

sky.dispose();
assert.equal(scene.children.length, initialChildCount);
assert.equal(scene.children[0], sentinel);
assert.equal(disposedGeometries, geometries.size, 'dispose phải giải phóng mọi geometry');
assert.equal(disposedMaterials, materials.size, 'dispose phải giải phóng mọi material');
assert.equal(disposedTextures, textures.size, 'dispose phải giải phóng mọi texture');
assert.doesNotThrow(() => sky.dispose());

console.log('sky.test.mjs: PASS');
