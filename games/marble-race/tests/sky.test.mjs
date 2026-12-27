import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSky } from '../src/render/sky.js';

const CLOUD_COUNT = 14;
const SKY_COLOR_TOP = '#3aa0ff';
const SKY_COLOR_MIDDLE = '#7cc4ff';
const SKY_COLOR_HORIZON = '#bfe6ff';
const SKY_COLOR_BOTTOM = '#ffe9d2';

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

function near(actual, expected, tolerance = 1e-4, message = '') {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${message} mong đợi ${expected}, nhận ${actual}`,
  );
}

function collectSkyParts(scene) {
  const dome = scene.children.find((object) => object.name === 'sky-dome');
  const sun = scene.children.find((object) => object.name === 'sun');
  const clouds = scene.children.filter((object) => /^cloud-\d+$/.test(object.name));
  return { dome, sun, clouds };
}

function trackDisposals(objects) {
  const counts = new Map();
  for (const object of objects) {
    for (const key of ['geometry', 'material']) {
      const resource = object[key];
      if (!resource || typeof resource.dispose !== 'function' || counts.has(resource)) continue;
      counts.set(resource, 0);
      const original = resource.dispose.bind(resource);
      resource.dispose = () => {
        counts.set(resource, counts.get(resource) + 1);
        original();
      };
    }
  }
  return counts;
}

function makeFakeDocument() {
  const canvases = [];
  const linearGradients = [];
  const radialGradients = [];
  const arcs = [];
  const createGradient = (coords, list) => {
    const gradient = {
      coords,
      stops: [],
      addColorStop(offset, color) {
        this.stops.push([offset, color]);
      },
    };
    list.push(gradient);
    return gradient;
  };
  return {
    canvases,
    linearGradients,
    radialGradients,
    arcs,
    document: {
      createElement(tag) {
        assert.equal(tag, 'canvas', 'chỉ được tạo canvas');
        const canvas = {
          width: 0,
          height: 0,
          getContext(kind) {
            assert.equal(kind, '2d', 'phải lấy ngữ cảnh 2D');
            return {
              fillStyle: null,
              createLinearGradient(x0, y0, x1, y1) {
                return createGradient([x0, y0, x1, y1], linearGradients);
              },
              createRadialGradient(x0, y0, r0, x1, y1, r1) {
                return createGradient([x0, y0, r0, x1, y1, r1], radialGradients);
              },
              fillRect() {},
              beginPath() {},
              arc(x, y, radius, start, end) {
                arcs.push({ x, y, radius, start, end });
              },
              fill() {},
            };
          },
        };
        canvases.push(canvas);
        return canvas;
      },
    },
  };
}

run('dựng đủ vòm trời, mặt trời và 14 cụm mây đúng cấu trúc', () => {
  assert.equal(typeof globalThis.document, 'undefined', 'test cần môi trường không có document');
  const scene = new THREE.Scene();
  const sentinel = new THREE.Object3D();
  sentinel.name = 'sentinel';
  scene.add(sentinel);
  const initialChildren = scene.children.length;
  const sky = createSky(scene);
  const { dome, sun, clouds } = collectSkyParts(scene);

  assert.equal(typeof sky.update, 'function', 'phải trả về update');
  assert.equal(typeof sky.dispose, 'function', 'phải trả về dispose');
  assert.equal(
    scene.children.length,
    initialChildren + 1 + 1 + CLOUD_COUNT,
    'scene phải có thêm vòm trời, mặt trời và 14 cụm mây',
  );
  assert.ok(dome instanceof THREE.Mesh, 'vòm trời phải là Mesh');
  assert.ok(dome.geometry instanceof THREE.SphereGeometry, 'vòm trời phải dùng SphereGeometry');
  assert.equal(dome.geometry.parameters.radius, 900, 'bán kính vòm trời phải là 900');
  assert.ok(dome.geometry.getAttribute('position').count > 100, 'vòm trời phải là khối cầu thật');
  assert.ok(dome.material instanceof THREE.MeshBasicMaterial, 'vòm trời phải dùng MeshBasicMaterial');
  assert.equal(dome.material.side, THREE.BackSide, 'vòm trời phải nhìn từ mặt trong');
  assert.equal(dome.material.fog, false, 'vòm trời không bị sương phủ');
  assert.equal(dome.material.depthWrite, false, 'vòm trời không ghi depth');
  assert.equal(dome.material.map ?? null, null, 'không có document thì vòm trời dùng màu trơn');
  assert.equal(dome.material.color.getHexString(), '7cc4ff', 'màu dự phòng của vòm trời phải là #7cc4ff');
  assert.equal(dome.renderOrder, -10, 'vòm trời phải vẽ trước cùng cảnh');

  assert.ok(sun instanceof THREE.Sprite, 'mặt trời phải là Sprite hướng camera');
  assert.ok(sun.material instanceof THREE.SpriteMaterial, 'mặt trời phải dùng SpriteMaterial');
  assert.equal(sun.material.blending, THREE.AdditiveBlending, 'mặt trời phải cộng sáng');
  assert.equal(sun.material.fog, false, 'mặt trời không bị sương phủ');
  assert.equal(sun.material.transparent, true, 'mặt trời phải trong suốt');
  assert.ok(sun.scale.x > 100 && sun.scale.y > 100, 'mặt trời phải có kích thước lớn');
  assert.equal(sun.material.map ?? null, null, 'không có document thì mặt trời dùng màu trơn');
  assert.equal(sun.material.color.getHexString(), 'fff3c4', 'màu dự phòng của mặt trời phải là #fff3c4');

  assert.equal(clouds.length, CLOUD_COUNT, 'phải có đúng 14 cụm mây');
  let hasPositiveX = false;
  let hasNegativeX = false;
  let hasPositiveZ = false;
  let hasNegativeZ = false;
  for (let index = 0; index < clouds.length; index += 1) {
    const cloud = clouds[index];
    assert.ok(cloud instanceof THREE.Sprite, 'mây phải là Sprite');
    assert.ok(cloud.material instanceof THREE.SpriteMaterial, 'mây phải dùng SpriteMaterial');
    assert.equal(cloud.material.fog, false, 'mây không bị sương phủ');
    assert.equal(cloud.material.transparent, true, 'mây phải trong suốt');
    assert.equal(cloud.material.opacity, 0.9, 'độ mờ mây phải là 0.9');
    assert.equal(cloud.material.map ?? null, null, 'không có document thì mây không có texture');
    assert.equal(cloud.material.color.getHexString(), 'ffffff', 'mây phải màu trắng');
    assert.ok(cloud.position.y > 0, 'mây phải nằm ở nửa trên bầu trời');
    assert.ok(cloud.scale.x > cloud.scale.y && cloud.scale.y > 0, 'mây phải trải ngang');
    if (cloud.position.x > 0) hasPositiveX = true;
    if (cloud.position.x < 0) hasNegativeX = true;
    if (cloud.position.z > 0) hasPositiveZ = true;
    if (cloud.position.z < 0) hasNegativeZ = true;
  }
  assert.ok(hasPositiveX && hasNegativeX, 'mây phải rải hai phía trục X');
  assert.ok(hasPositiveZ && hasNegativeZ, 'mây phải rải hai phía trục Z');

  sky.dispose();
  assert.equal(scene.children.length, initialChildren, 'dispose phải trả scene về số con ban đầu');
  assert.ok(scene.children.includes(sentinel), 'dispose không được gỡ vật thể khác của scene');
});

run('update bám camera, mây trôi theo thời gian và quay vòng', () => {
  const scene = new THREE.Scene();
  const sky = createSky(scene);
  const { dome, sun, clouds } = collectSkyParts(scene);
  const baseClouds = clouds.map((cloud) => cloud.position.clone());
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(54, 18, -84);

  sky.update(camera, 0);
  near(dome.position.x, camera.position.x, 1e-6, 'vòm trời bám camera theo X');
  near(dome.position.y, camera.position.y, 1e-6, 'vòm trời bám camera theo Y');
  near(dome.position.z, camera.position.z, 1e-6, 'vòm trời bám camera theo Z');
  const sunOffset = sun.position.clone().sub(camera.position);
  assert.ok(sunOffset.length() > 400, 'mặt trời phải ở xa camera');
  for (let index = 0; index < clouds.length; index += 1) {
    const cloud = clouds[index];
    near(cloud.position.x - camera.position.x, baseClouds[index].x, 1e-4, 'mây bám camera theo X');
    near(cloud.position.y - camera.position.y, baseClouds[index].y, 1e-4, 'mây bám camera theo Y');
    near(cloud.position.z - camera.position.z, baseClouds[index].z, 1e-4, 'mây bám camera theo Z');
    assert.ok(cloud.position.y > camera.position.y, 'mây vẫn ở nửa trên bầu trời');
  }

  const cloudsAtZero = clouds.map((cloud) => cloud.position.clone());
  sky.update(camera, 10);
  for (let index = 0; index < clouds.length; index += 1) {
    const cloud = clouds[index];
    assert.ok(
      Math.abs(cloud.position.x - cloudsAtZero[index].x) > 1e-4,
      'update theo thời gian phải làm mây trôi theo trục X',
    );
    near(cloud.position.y, cloudsAtZero[index].y, 1e-4, 'mây chỉ trôi ngang, không đổi độ cao');
    near(cloud.position.z, cloudsAtZero[index].z, 1e-4, 'mây chỉ trôi ngang, không đổi chiều sâu');
  }

  const cameraMoved = new THREE.PerspectiveCamera();
  cameraMoved.position.set(-30, 42, 16);
  const relativeAtTen = clouds.map((cloud) => cloud.position.clone().sub(camera.position));
  sky.update(cameraMoved, 10);
  near(dome.position.x, cameraMoved.position.x, 1e-6, 'vòm trời bám camera mới');
  near(dome.position.y, cameraMoved.position.y, 1e-6, 'vòm trời bám camera mới');
  near(dome.position.z, cameraMoved.position.z, 1e-6, 'vòm trời bám camera mới');
  near(
    sun.position.x - cameraMoved.position.x,
    sunOffset.x,
    1e-6,
    'mặt trời giữ độ lệch theo camera mới',
  );
  near(
    sun.position.y - cameraMoved.position.y,
    sunOffset.y,
    1e-6,
    'mặt trời giữ độ lệch theo camera mới',
  );
  near(
    sun.position.z - cameraMoved.position.z,
    sunOffset.z,
    1e-6,
    'mặt trời giữ độ lệch theo camera mới',
  );
  for (let index = 0; index < clouds.length; index += 1) {
    const cloud = clouds[index];
    near(
      cloud.position.x - cameraMoved.position.x,
      relativeAtTen[index].x,
      1e-4,
      'mây dịch cùng camera theo X',
    );
    near(
      cloud.position.y - cameraMoved.position.y,
      relativeAtTen[index].y,
      1e-4,
      'mây dịch cùng camera theo Y',
    );
    near(
      cloud.position.z - cameraMoved.position.z,
      relativeAtTen[index].z,
      1e-4,
      'mây dịch cùng camera theo Z',
    );
  }

  sky.update(cameraMoved, 100000);
  for (const cloud of clouds) {
    assert.ok(Number.isFinite(cloud.position.x) && Number.isFinite(cloud.position.y));
    assert.ok(Number.isFinite(cloud.position.z), 'vị trí mây sau thời gian dài phải hữu hạn');
    assert.ok(
      Math.abs(cloud.position.x - cameraMoved.position.x) <= 450 + 1e-4,
      'mây ra xa phải quay vòng trong phạm vi bầu trời',
    );
  }

  let cloneCalls = 0;
  const originalClone = THREE.Vector3.prototype.clone;
  THREE.Vector3.prototype.clone = function patchedClone() {
    cloneCalls += 1;
    return originalClone.apply(this, arguments);
  };
  try {
    for (let iteration = 0; iteration < 200; iteration += 1) {
      sky.update(camera, iteration * 0.25);
    }
  } finally {
    THREE.Vector3.prototype.clone = originalClone;
  }
  assert.equal(cloneCalls, 0, 'update không được cấp phát Vector3 mới');
  assert.doesNotThrow(() => sky.update(null, NaN), 'camera hoặc thời gian thiếu phải an toàn');
  assert.ok(Number.isFinite(dome.position.x), 'vòm trời vẫn có tọa độ hữu hạn');
  sky.dispose();
});

run('dispose giải phóng tài nguyên, gỡ hết khỏi scene và gọi lại an toàn', () => {
  const scene = new THREE.Scene();
  const marker = new THREE.Object3D();
  scene.add(marker);
  const initialChildren = scene.children.length;
  const sky = createSky(scene);
  const { dome, sun, clouds } = collectSkyParts(scene);
  const parts = [dome, sun, ...clouds];
  const counts = trackDisposals(parts);

  sky.dispose();
  assert.equal(scene.children.length, initialChildren, 'dispose phải gỡ toàn bộ bầu trời khỏi scene');
  assert.ok(scene.children.includes(marker), 'dispose không được gỡ vật thể khác');
  assert.ok(counts.size > 0, 'phải có geometry/material để giải phóng');
  for (const [resource, count] of counts) {
    assert.equal(count, 1, 'mỗi geometry/material phải được dispose đúng một lần');
    assert.ok(resource, 'tài nguyên phải hợp lệ');
  }

  assert.doesNotThrow(() => sky.dispose(), 'dispose lần hai không được ném');
  assert.doesNotThrow(() => sky.update(new THREE.PerspectiveCamera(), 1), 'update sau dispose không được ném');
  for (const count of counts.values()) {
    assert.equal(count, 1, 'dispose lần hai không được giải phóng lại tài nguyên');
  }
  assert.equal(scene.children.length, initialChildren, 'update sau dispose không được thêm lại vào scene');
});

run('có document thì tạo CanvasTexture gradient cho trời, mặt trời và mây', () => {
  const fake = makeFakeDocument();
  const originalDocument = globalThis.document;
  globalThis.document = fake.document;
  try {
    const scene = new THREE.Scene();
    const sky = createSky(scene);
    const { dome, sun, clouds } = collectSkyParts(scene);

    assert.equal(fake.canvases.length, 3, 'chỉ vẽ ba canvas: trời, mặt trời và mẫu mây dùng chung');
    assert.ok(dome.material.map instanceof THREE.CanvasTexture, 'vòm trời phải dùng CanvasTexture');
    assert.equal(dome.material.map.image, fake.canvases[0], 'vòm trời phải dùng canvas gradient dọc');
    assert.equal(fake.linearGradients.length, 1, 'vòm trời phải vẽ một gradient dọc');
    const skyGradient = fake.linearGradients[0];
    assert.deepEqual(
      skyGradient.stops.map((stop) => stop[1]),
      [SKY_COLOR_TOP, SKY_COLOR_MIDDLE, SKY_COLOR_HORIZON, SKY_COLOR_BOTTOM],
      'gradient trời phải đi từ xanh đỉnh đến sáng dưới',
    );
    assert.ok(
      skyGradient.stops[0][0] < skyGradient.stops[1][0] &&
        skyGradient.stops[1][0] < skyGradient.stops[2][0] &&
        skyGradient.stops[2][0] < skyGradient.stops[3][0],
      'các điểm dừng gradient trời phải tăng dần',
    );

    assert.ok(sun.material.map instanceof THREE.CanvasTexture, 'mặt trời phải dùng CanvasTexture');
    assert.equal(sun.material.map.image, fake.canvases[1], 'mặt trời phải dùng canvas radial gradient');
    assert.equal(sun.material.color.getHexString(), 'ffffff', 'khi có texture, màu mặt trời phải trắng');
    const sunGradient = fake.radialGradients[0];
    assert.equal(sunGradient.stops[0][1], '#fff3c4', 'tâm mặt trời phải vàng sáng #fff3c4');
    assert.match(sunGradient.stops.at(-1)[1], /rgba\(255, 243, 196, 0\)$/, 'rìa mặt trời phải trong suốt');

    assert.equal(clouds.length, CLOUD_COUNT, 'vẫn phải đủ 14 cụm mây khi có document');
    const cloudMap = clouds[0].material.map;
    assert.ok(cloudMap instanceof THREE.CanvasTexture, 'mây phải dùng CanvasTexture');
    assert.equal(cloudMap.image, fake.canvases[2], 'mây phải dùng canvas mẫu dùng chung');
    for (const cloud of clouds) {
      assert.equal(cloud.material.map, cloudMap, 'các cụm mây dùng chung một texture');
    }
    assert.ok(fake.arcs.length >= 4, 'texture mây phải vẽ vài vòng tròn chồng nhau');
    for (const arc of fake.arcs) {
      near(arc.end, Math.PI * 2, 1e-6, 'mỗi đám mây phải là vòng tròn đầy đủ');
      assert.ok(arc.radius > 20, 'vòng tròn mây phải đủ lớn');
    }

    const textures = new Set([dome.material.map, sun.material.map, cloudMap]);
    const textureCounts = new Map();
    for (const texture of textures) {
      textureCounts.set(texture, 0);
      const original = texture.dispose.bind(texture);
      texture.dispose = () => {
        textureCounts.set(texture, textureCounts.get(texture) + 1);
        original();
      };
    }
    sky.dispose();
    for (const count of textureCounts.values()) {
      assert.equal(count, 1, 'mỗi texture phải được dispose đúng một lần');
    }
    assert.equal(scene.children.length, 0, 'dispose phải gỡ hết object có texture khỏi scene');
    sky.dispose();
    for (const count of textureCounts.values()) {
      assert.equal(count, 1, 'dispose lần hai không được giải phóng texture lần nữa');
    }
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
});

console.log('PASS games/marble-race/tests/sky.test.mjs');
