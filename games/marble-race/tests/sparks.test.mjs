import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSparks } from '../src/render/sparks.js';

function run(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    console.error(error);
    process.exit(1);
  }
}

run('tao points dung cau truc va pool', () => {
  const scene = new THREE.Scene();
  const sparks = createSparks(scene, { max: 100, gravity: -4, size: 0.8 });

  assert.ok(sparks.points instanceof THREE.Points);
  assert.equal(scene.children.length, 1);
  assert.equal(scene.children[0], sparks.points);
  assert.equal(sparks.points.name, 'sparks');
  assert.equal(sparks.points.frustumCulled, false);
  assert.ok(sparks.points.geometry instanceof THREE.BufferGeometry);
  assert.equal(sparks.points.geometry.attributes.position.count, 100);
  assert.equal(sparks.points.geometry.attributes.color.count, 100);
  assert.ok(sparks.points.geometry.attributes.position.array instanceof Float32Array);
  assert.ok(sparks.points.geometry.attributes.color.array instanceof Float32Array);
  assert.equal(sparks.points.geometry.attributes.position.array.length, 300);
  assert.equal(sparks.points.geometry.attributes.color.array.length, 300);
  assert.equal(sparks.points.material.size, 0.8);
  assert.equal(sparks.points.material.sizeAttenuation, true);
  assert.equal(sparks.points.material.vertexColors, true);
  assert.equal(sparks.points.material.transparent, true);
  assert.equal(sparks.points.material.depthWrite, false);
  assert.equal(sparks.points.material.blending, THREE.AdditiveBlending);
  assert.equal(sparks.activeCount(), 0);
  const positions = sparks.points.geometry.attributes.position.array;
  for (let i = 0; i < 100; i++) {
    assert.equal(positions[i * 3 + 1], -1000);
  }
  sparks.dispose();
});

run('emit lam activeCount tang', () => {
  const scene = new THREE.Scene();
  const sparks = createSparks(scene, { max: 10 });
  const positions = sparks.points.geometry.attributes.position.array;
  const colors = sparks.points.geometry.attributes.color.array;

  sparks.emit(1, 2, 3, 0, 0, 0, 1, 1, 0.5, 0.25);
  assert.equal(sparks.activeCount(), 1);
  assert.deepEqual(Array.from(positions.slice(0, 3)), [1, 2, 3]);
  assert.ok(Math.abs(colors[0] - 1) < 1e-6);
  assert.ok(Math.abs(colors[1] - 0.5) < 1e-6);
  assert.ok(Math.abs(colors[2] - 0.25) < 1e-6);
  sparks.emit(2, 3, 4, 0, 0, 0, 1, 1, 1, 1);
  assert.equal(sparks.activeCount(), 2);
  sparks.update(0.25);
  assert.ok(Math.abs(colors[0] - 0.75) < 1e-5);
  assert.ok(Math.abs(colors[1] - 0.375) < 1e-5);
  assert.ok(Math.abs(colors[2] - 0.1875) < 1e-5);
  sparks.dispose();
});

run('update het life thi activeCount ve 0 va an hat', () => {
  const scene = new THREE.Scene();
  const sparks = createSparks(scene, { max: 10 });

  sparks.emit(1, 2, 3, 0, 0, 0, 0.2, 1, 1, 1);
  sparks.update(0.1);
  assert.equal(sparks.activeCount(), 1);
  sparks.update(0.2);
  assert.equal(sparks.activeCount(), 0);
  const positions = sparks.points.geometry.attributes.position.array;
  assert.equal(positions[1], -1000);
  sparks.dispose();
});

run('vuot max khong vuot qua gioi han va khong nem loi', () => {
  const scene = new THREE.Scene();
  const sparks = createSparks(scene, { max: 3 });

  for (let i = 0; i < 10; i++) {
    sparks.emit(i, 0, 0, 0, 0, 0, 10, 1, 1, 1);
  }
  assert.equal(sparks.activeCount(), 3);
  const positions = sparks.points.geometry.attributes.position.array;
  const remainingX = new Set([positions[0], positions[3], positions[6]]);
  assert.deepEqual(Array.from(remainingX).sort((a, b) => a - b), [7, 8, 9]);
  assert.doesNotThrow(() => sparks.update(0.016));
  sparks.dispose();
});

run('hat roi theo trong luc', () => {
  const scene = new THREE.Scene();
  const sparks = createSparks(scene, { max: 10, gravity: -9.8 });

  sparks.emit(0, 10, 0, 0, 0, 0, 10, 1, 1, 1);
  sparks.update(0.1);
  const positions = sparks.points.geometry.attributes.position.array;
  assert.ok(positions[1] < 10);
  sparks.dispose();
});

run('burst phat dung so hat', () => {
  const scene = new THREE.Scene();
  const sparks = createSparks(scene, { max: 100, gravity: 0 });

  sparks.burst(3, 4, 5, 50, 6, 10, 1, 1, 1);
  assert.equal(sparks.activeCount(), 50);
  const positions = sparks.points.geometry.attributes.position.array;
  sparks.update(1);
  for (let i = 0; i < 50; i++) {
    const offset = i * 3;
    const dx = positions[offset] - 3;
    const dy = positions[offset + 1] - 4;
    const dz = positions[offset + 2] - 5;
    const distance = Math.hypot(dx, dy, dz);
    assert.ok(distance >= 3 - 1e-4 && distance <= 6 + 1e-4);
  }
  const twin = createSparks(new THREE.Scene(), { max: 100, gravity: 0 });
  twin.burst(3, 4, 5, 50, 6, 10, 1, 1, 1);
  twin.update(1);
  assert.deepEqual(Array.from(twin.points.geometry.attributes.position.array), Array.from(positions));
  sparks.dispose();
  twin.dispose();

  // Mỗi hướng phải nằm trên mặt cầu đơn vị, không dồn về một phía.
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < 50; i++) {
    const offset = i * 3;
    const vy = positions[offset + 1] - 4;
    minY = Math.min(minY, vy);
    maxY = Math.max(maxY, vy);
  }
  assert.ok(minY < 0 && maxY > 0);
});

run('needsUpdate chi bat khi co hat song hoac vua chet', () => {
  const scene = new THREE.Scene();
  const sparks = createSparks(scene, { max: 4 });
  const position = sparks.points.geometry.attributes.position;

  assert.equal(position.version, 0);
  sparks.update(0.016);
  assert.equal(position.version, 0);
  sparks.emit(0, 0, 0, 0, 0, 0, 0.05, 1, 1, 1);
  const afterEmit = position.version;
  assert.ok(afterEmit > 0);
  sparks.update(0.1);
  const afterDeath = position.version;
  assert.ok(afterDeath > afterEmit);
  sparks.update(0.1);
  assert.equal(position.version, afterDeath);
  sparks.dispose();
});

run('dispose go points khoi scene', () => {
  const scene = new THREE.Scene();
  const sparks = createSparks(scene, { max: 20 });
  const geometry = sparks.points.geometry;
  const material = sparks.points.material;
  let geometryDisposeCalls = 0;
  let materialDisposeCalls = 0;
  const disposeGeometry = geometry.dispose.bind(geometry);
  const disposeMaterial = material.dispose.bind(material);
  geometry.dispose = () => {
    geometryDisposeCalls++;
    disposeGeometry();
  };
  material.dispose = () => {
    materialDisposeCalls++;
    disposeMaterial();
  };

  assert.equal(scene.children.length, 1);
  sparks.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(geometryDisposeCalls, 1);
  assert.equal(materialDisposeCalls, 1);
  assert.doesNotThrow(() => sparks.dispose());
  assert.equal(geometryDisposeCalls, 1);
  assert.equal(materialDisposeCalls, 1);
});

run('size mac dinh 0.38 va khong co document thi map null', () => {
  const previousDocument = globalThis.document;
  delete globalThis.document;
  try {
    const scene = new THREE.Scene();
    let sparks;
    assert.doesNotThrow(() => {
      sparks = createSparks(scene, { max: 4 });
    });
    assert.equal(sparks.points.material.size, 0.38);
    assert.equal(sparks.points.material.map, null);
    sparks.dispose();
  } finally {
    if (previousDocument !== undefined) globalThis.document = previousDocument;
  }
});

run('co document gia thi gan CanvasTexture va dispose texture', () => {
  const previousDocument = globalThis.document;
  const gradient = { addColorStop() {} };
  const context = {
    fillStyle: null,
    createRadialGradient() {
      return gradient;
    },
    fillRect() {},
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext(type) {
      return type === '2d' ? context : null;
    },
  };
  globalThis.document = {
    createElement(tag) {
      return tag === 'canvas' ? canvas : null;
    },
  };
  try {
    const scene = new THREE.Scene();
    const sparks = createSparks(scene, { max: 4 });
    const material = sparks.points.material;
    assert.equal(canvas.width, 64);
    assert.equal(canvas.height, 64);
    assert.ok(material.map instanceof THREE.CanvasTexture);
    assert.equal(material.map.colorSpace, THREE.SRGBColorSpace);
    let textureDisposeCalls = 0;
    const disposeTexture = material.map.dispose.bind(material.map);
    material.map.dispose = () => {
      textureDisposeCalls++;
      disposeTexture();
    };
    sparks.dispose();
    assert.equal(textureDisposeCalls, 1);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
