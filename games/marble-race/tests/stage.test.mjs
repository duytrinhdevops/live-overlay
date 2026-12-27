import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRace } from '../src/sim/race.js';
import { generateTrack } from '../src/sim/track.js';
import { createStage } from '../src/render/stage.js';

function createFakeRenderer() {
  const calls = {
    pixelRatios: [],
    sizes: [],
    renders: [],
    disposeCount: 0,
  };
  return {
    calls,
    domElement: {},
    setPixelRatio(value) {
      calls.pixelRatios.push(value);
    },
    setSize(width, height) {
      calls.sizes.push([width, height]);
    },
    render(scene, camera) {
      calls.renders.push([scene, camera]);
    },
    dispose() {
      calls.disposeCount += 1;
    },
  };
}

function findTrackGroup(scene) {
  return scene.children.find((child) => child.name === 'track');
}

try {
  const canvas = { width: 540, height: 960 };
  const fakeRenderer = createFakeRenderer();
  const stage = createStage(canvas, { renderer: fakeRenderer });

  assert.ok(stage.scene instanceof THREE.Scene, 'scene phải là THREE.Scene');
  assert.ok(stage.camera instanceof THREE.PerspectiveCamera, 'camera phải là PerspectiveCamera');
  assert.equal(stage.renderer, fakeRenderer, 'phải dùng renderer được tiêm');
  assert.equal(stage.scene.background.getHexString(), '7cc4ff', 'nền phải đúng màu #7cc4ff');
  assert.ok(stage.scene.fog instanceof THREE.Fog, 'phải có sương mù nhẹ');
  assert.equal(stage.scene.fog.color.getHexString(), 'a9d4ff', 'sương mù phải đúng màu #a9d4ff');
  assert.equal(stage.scene.fog.near, 120, 'sương mù phải bắt đầu ở 120');
  assert.equal(stage.scene.fog.far, 520, 'sương mù phải kết thúc ở 520');
  const skyDome = stage.scene.getObjectByName('sky-dome');
  const skylineRoot = stage.scene.getObjectByName('skylineRoot');
  assert.ok(skyDome, 'phải tạo bầu trời một lần khi tạo stage');
  assert.ok(skylineRoot, 'phải tạo thành phố xa một lần khi tạo stage');
  assert.equal(fakeRenderer.calls.pixelRatios.at(-1), 1, 'pixelRatio mặc định 1 khi không có devicePixelRatio');
  assert.equal(stage.renderer.shadowMap, undefined, 'không bật shadow map');

  const lights = stage.scene.children.filter((child) => child.isLight);
  const hemisphere = lights.find((light) => light instanceof THREE.HemisphereLight);
  const directional = lights.find((light) => light instanceof THREE.DirectionalLight);
  assert.ok(hemisphere, 'phải có HemisphereLight');
  assert.ok(directional, 'phải có DirectionalLight');
  assert.equal(hemisphere.intensity, 1.0, 'cường độ HemisphereLight đúng hợp đồng');
  assert.equal(hemisphere.color.getHexString(), 'dff2ff', 'màu trời HemisphereLight đúng hợp đồng');
  assert.equal(hemisphere.groundColor.getHexString(), '6a6f9a', 'màu đất HemisphereLight đúng hợp đồng');
  assert.equal(directional.intensity, 0.9, 'cường độ DirectionalLight đúng hợp đồng');
  assert.equal(directional.color.getHexString(), 'ffffff', 'màu DirectionalLight đúng hợp đồng');

  stage.resize(720, 1280);
  assert.ok(Math.abs(stage.camera.aspect - 720 / 1280) < 1e-9, 'resize phải cập nhật camera.aspect');
  assert.deepEqual(fakeRenderer.calls.sizes.at(-1), [720, 1280], 'resize phải cập nhật kích thước renderer');

  assert.ok(stage.marbles, 'stage phải công khai marbles');
  const firstTrack = generateTrack(11, { length: 120 });
  const secondTrack = generateTrack(12, { length: 120 });
  stage.setTrack(firstTrack);
  const oldGroup = findTrackGroup(stage.scene);
  assert.ok(oldGroup, 'setTrack phải thêm nhóm đường đua vào scene');
  const oldTrackEdge = stage.scene.getObjectByName('track-edge');
  const oldFinishArch = stage.scene.getObjectByName('finish-arch');
  const oldTrackBanners = stage.scene.getObjectByName('track-banners');
  assert.ok(oldTrackEdge, 'setTrack phải thêm nhóm đèn neon hai bên đường');
  assert.ok(oldFinishArch, 'setTrack phải thêm cổng đích');
  assert.ok(oldTrackBanners, 'setTrack phải thêm biển và cột đèn');
  const childrenAfterFirstTrack = stage.scene.children.length;
  assert.equal(stage.scene.getObjectByName('sky-dome'), skyDome, 'setTrack không được tạo lại bầu trời');
  assert.equal(stage.scene.getObjectByName('skylineRoot'), skylineRoot, 'setTrack không được tạo lại thành phố xa');

  let oldGeometryDisposeCount = 0;
  oldGroup.traverse((child) => {
    const dispose = child.geometry && child.geometry.dispose;
    if (typeof dispose === 'function') {
      child.geometry.dispose = () => {
        oldGeometryDisposeCount += 1;
        dispose.call(child.geometry);
      };
    }
  });

  stage.setTrack(secondTrack);
  const newGroup = findTrackGroup(stage.scene);
  assert.ok(oldGeometryDisposeCount > 0, 'setTrack lần hai phải dispose track cũ');
  assert.ok(newGroup && newGroup !== oldGroup, 'track mới phải thay nhóm cũ');
  assert.equal(stage.scene.children.includes(oldGroup), false, 'track cũ phải được gỡ khỏi scene');
  assert.ok(stage.scene.getObjectByName('track-edge'), 'track mới phải có đèn neon mới');
  assert.ok(stage.scene.getObjectByName('finish-arch'), 'track mới phải có cổng đích mới');
  assert.ok(stage.scene.getObjectByName('track-banners'), 'track mới phải có biển và cột đèn mới');
  assert.equal(stage.scene.children.includes(oldTrackEdge), false, 'đèn neon cũ phải được gỡ khỏi scene');
  assert.equal(stage.scene.children.includes(oldFinishArch), false, 'cổng đích cũ phải được gỡ khỏi scene');
  assert.equal(stage.scene.children.includes(oldTrackBanners), false, 'biển và cột đèn cũ phải được gỡ khỏi scene');
  assert.equal(stage.scene.children.length, childrenAfterFirstTrack, 'setTrack hai lần không được rò children');

  const out = {};
  const projected = stage.project(0, 0, -30, out);
  assert.equal(projected, out, 'project phải ghi vào out được truyền');
  assert.equal(projected.visible, true, 'điểm trước camera phải visible');
  assert.ok(Number.isFinite(projected.x) && Number.isFinite(projected.y), 'tọa độ chiếu phải hữu hạn');

  const race = createRace({ seed: 3 });
  race.addMarble('u0', 'Người 0');
  assert.doesNotThrow(() => stage.setLeader(0), 'setLeader không được ném lỗi');
  assert.doesNotThrow(() => stage.power('boost', 0, 0, 0), 'power boost không được ném lỗi');
  const rendersBefore = fakeRenderer.calls.renders.length;
  assert.doesNotThrow(() => stage.update(race, 1 / 60), 'update không được ném lỗi');
  assert.equal(fakeRenderer.calls.renders.length, rendersBefore + 1, 'mỗi update phải gọi renderer.render');
  assert.equal(fakeRenderer.calls.renders.at(-1)[0], stage.scene, 'render phải dùng scene của stage');
  assert.equal(fakeRenderer.calls.renders.at(-1)[1], stage.camera, 'render phải dùng camera của stage');
  assert.doesNotThrow(() => stage.celebrate(1, 2, 3), 'celebrate phải gọi burst pháo giấy');

  const childrenBeforeDispose = stage.scene.children.length;
  stage.dispose();
  assert.ok(childrenBeforeDispose > 0, 'trước dispose scene phải có đối tượng');
  assert.equal(stage.scene.children.length, 0, 'dispose phải gỡ mọi thứ khỏi scene');
  assert.equal(fakeRenderer.calls.disposeCount, 1, 'dispose phải gọi renderer.dispose');
  assert.doesNotThrow(() => stage.dispose(), 'dispose gọi lại không được ném lỗi');
  assert.equal(fakeRenderer.calls.disposeCount, 1, 'dispose không được gọi renderer.dispose lần hai');

  assert.throws(
    () => createStage({}),
    /WebGL/,
    'không tạo được WebGLRenderer phải ném lỗi có thông điệp rõ ràng',
  );

  console.log('PASS games/marble-race/tests/stage.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/stage.test.mjs');
  console.error(error);
  process.exit(1);
}
