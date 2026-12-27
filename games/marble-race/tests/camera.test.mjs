import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RACE } from '../src/config.js';
import { createRace } from '../src/sim/race.js';
import { sampleTrack } from '../src/sim/track.js';
import { createCameraRig } from '../src/render/camera.js';

const DT = 1 / 60;

const near = (actual, expected, tolerance = 1e-4) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `mong đợi ${expected}, nhận ${actual}`);
};

function assertFinitePosition(camera) {
  assert.ok(Number.isFinite(camera.position.x), 'camera.position.x phải hữu hạn');
  assert.ok(Number.isFinite(camera.position.y), 'camera.position.y phải hữu hạn');
  assert.ok(Number.isFinite(camera.position.z), 'camera.position.z phải hữu hạn');
}

function settle(rig, camera, race, seconds) {
  const steps = Math.ceil(seconds / DT);
  for (let step = 0; step < steps; step += 1) {
    rig.update(camera, race, DT);
    assertFinitePosition(camera);
  }
}

function settleLookForward(rig, camera, race, seconds, direction) {
  const steps = Math.ceil(seconds / DT);
  for (let step = 0; step < steps; step += 1) {
    rig.update(camera, race, DT);
    assertFinitePosition(camera);
    camera.getWorldDirection(direction);
    assert.ok(direction.z < -0.2, 'hướng nhìn racing phải hướng về phía trước');
  }
}

function expectedPackChase(race) {
  let packSum = 0;
  let packCount = 0;
  let leadS = 0;
  let minS = 0;
  for (let position = race.count - 1; position >= 0 && packCount < 6; position -= 1) {
    const index = race.order[position];
    if (race.finishTime[index] >= 0) continue;
    const marbleS = race.s[index];
    if (packCount === 0) {
      leadS = marbleS;
      minS = marbleS;
    } else if (marbleS < minS) {
      minS = marbleS;
    }
    packSum += marbleS;
    packCount += 1;
  }
  const packS = packSum / packCount;
  const focusS = packS * 0.4 + leadS * 0.6;
  const spread = leadS - minS;
  const back = 9 + Math.min(22, spread * 0.6);
  const height = 6 + Math.min(10, spread * 0.3);
  const focus = sampleTrack(race.track, focusS);
  const focusForward = forwardOnGround(focus);
  return new THREE.Vector3(
    focus.x - focusForward.x * back,
    focus.y + height,
    focus.z - focusForward.z * back,
  );
}

function marblePosition(race, index) {
  const sample = sampleTrack(race.track, race.s[index]);
  return new THREE.Vector3(
    sample.x + sample.nx * race.lat[index],
    sample.y + RACE.marbleRadius * race.big[index],
    sample.z + sample.nz * race.lat[index],
  );
}

function forwardOnGround(sample) {
  const length = Math.hypot(sample.tx, sample.tz);
  return { x: sample.tx / length, z: sample.tz / length };
}

function addThreeMarbles(race) {
  assert.equal(race.addMarble('u0', 'Người 0'), 0);
  assert.equal(race.addMarble('u1', 'Người 1'), 1);
  assert.equal(race.addMarble('u2', 'Người 2'), 2);
}

try {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
  assert.ok(camera instanceof THREE.PerspectiveCamera, 'phải dùng PerspectiveCamera thật');
  const rig = createCameraRig();
  const race = createRace({ seed: 17 });
  addThreeMarbles(race);

  const zeroStart = camera.position.clone();
  rig.update(camera, race, 0);
  near(camera.position.distanceTo(zeroStart), 0, 0, 'dt=0 không được đổi vị trí camera');

  const startSample = sampleTrack(race.track, 0);
  const startForward = forwardOnGround(startSample);
  const expectedLobby = new THREE.Vector3(
    startSample.x - startForward.x * 14,
    startSample.y + 10,
    startSample.z - startForward.z * 14,
  );

  rig.update(camera, race, DT);
  const firstLobbyPosition = camera.position.clone();
  const firstLobbyDirection = camera.getWorldDirection(new THREE.Vector3());
  assertFinitePosition(camera);
  assert.ok(
    firstLobbyPosition.distanceTo(expectedLobby) < 0.01,
    'lần update đầu tiên phải nhảy tới vị trí đích lobby',
  );
  assert.ok(firstLobbyDirection.z < -0.3, 'hướng nhìn lobby ban đầu phải có thành phần -z lớn');
  for (let step = 0; step < 200; step += 1) {
    rig.update(camera, race, DT);
    assertFinitePosition(camera);
  }
  assert.ok(
    camera.position.distanceTo(firstLobbyPosition) < 0.05,
    'camera sau 200 lần update lobby phải gần vị trí lần đầu',
  );

  settle(rig, camera, race, 6);
  assert.ok(
    camera.position.distanceTo(expectedLobby) < 0.05,
    'camera lobby phải ở phía trên-sau vạch xuất phát',
  );

  race.state = 'racing';
  race.s[0] = 40;
  race.s[1] = 150;
  race.s[2] = 90;
  race.lat[0] = 0.5;
  race.lat[1] = -0.4;
  race.lat[2] = 0.2;
  assert.equal(race.leader(), 1);
  race.order[0] = 0;
  race.order[1] = 2;
  race.order[2] = 1;
  settle(rig, camera, race, 5);
  const firstChaseZ = camera.position.z;
  assert.ok(firstChaseZ < -80, 'camera racing phải bám về phía bi dẫn đầu');

  const direction = new THREE.Vector3();
  for (let step = 0; step < 120; step += 1) {
    rig.update(camera, race, DT);
    camera.getWorldDirection(direction);
    assertFinitePosition(camera);
    assert.ok(direction.z < 0, 'hướng nhìn racing phải có thành phần -z');
  }

  race.s[1] = 360;
  assert.equal(race.leader(), 1);
  for (let step = 0; step < 300; step += 1) {
    rig.update(camera, race, DT);
    camera.getWorldDirection(direction);
    assertFinitePosition(camera);
    assert.ok(direction.z < 0, 'hướng nhìn phải luôn tiến về -z khi bám bi');
  }
  assert.ok(camera.position.z < firstChaseZ - 150, 'đẩy bi dẫn đầu xa thì camera phải đi theo');
  const expectedChase = expectedPackChase(race);
  assert.ok(
    camera.position.distanceTo(expectedChase) < 0.2,
    'camera racing phải dừng gần vị trí sau bi dẫn đầu',
  );

  race.state = 'finished';
  race.time = 0;
  race.rank.fill(0);
  race.rank[1] = 1;
  race.s[0] = 520;
  race.s[1] = RACE.trackLength;
  race.s[2] = 480;
  race.lat[1] = 0.3;
  settle(rig, camera, race, 6);

  const winner = marblePosition(race, 1);
  const firstOrbit = camera.position.clone();
  const firstRadius = Math.hypot(firstOrbit.x - winner.x, firstOrbit.z - winner.z);
  near(firstRadius, 7, 0.15, 'camera finished phải giữ bán kính 7 quanh bi thắng');
  near(firstOrbit.y - winner.y, 4, 0.15, 'camera finished phải cao 4 so với bi thắng');

  const frozen = camera.position.clone();
  rig.update(camera, race, 0);
  assert.equal(camera.position.distanceTo(frozen), 0, 'dt=0 sau khi chạy không được đổi vị trí');

  race.time = 0.7;
  settle(rig, camera, race, 6);
  const secondOrbit = camera.position.clone();
  assert.ok(secondOrbit.distanceTo(firstOrbit) > 1, 'camera finished phải quay theo race.time');
  near(
    Math.hypot(secondOrbit.x - winner.x, secondOrbit.z - winner.z),
    7,
    0.15,
    'camera finished phải giữ khoảng cách 7 khi quay',
  );
  near(secondOrbit.y - winner.y, 4, 0.15, 'camera finished phải giữ độ cao 4 khi quay');
  assertFinitePosition(camera);

  const packedRace = createRace({ seed: 19 });
  const flatRace = createRace({ seed: 19 });
  for (let index = 0; index < 20; index += 1) {
    assert.equal(packedRace.addMarble(`pack-${index}`, `Bi ${index}`), index);
    assert.equal(flatRace.addMarble(`flat-${index}`, `Bi ${index}`), index);
  }
  packedRace.state = 'racing';
  flatRace.state = 'racing';
  for (let index = 0; index < 20; index += 1) {
    packedRace.s[index] = 100 + (30 * index) / 19;
    packedRace.lat[index] = 0;
    flatRace.s[index] = 130;
    flatRace.lat[index] = 0;
  }
  const packedCamera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
  const flatCamera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
  const packedDirection = new THREE.Vector3();
  settleLookForward(createCameraRig(), packedCamera, packedRace, 6, packedDirection);
  settleLookForward(createCameraRig(), flatCamera, flatRace, 6, direction);
  const packedLeader = marblePosition(packedRace, packedRace.leader());
  const flatLeader = marblePosition(flatRace, flatRace.leader());
  const packedDistance = packedCamera.position.distanceTo(packedLeader);
  const flatDistance = flatCamera.position.distanceTo(flatLeader);
  assert.ok(
    packedDistance > flatDistance,
    'camera phải lùi xa hơn khi đàn bi rải rộng so với khi dồn cùng s',
  );
  assertFinitePosition(packedCamera);
  assertFinitePosition(flatCamera);

  const emptyRace = createRace({ seed: 18 });
  emptyRace.state = 'racing';
  const emptyCamera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
  const emptyRig = createCameraRig();
  settle(emptyRig, emptyCamera, emptyRace, 4);
  emptyCamera.getWorldDirection(direction);
  assertFinitePosition(emptyCamera);
  assert.ok(direction.z < 0, 'không có bi thì camera vẫn nhìn về vạch xuất phát');

  console.log('PASS games/marble-race/tests/camera.test.mjs');
} catch (error) {
  console.error('FAIL games/marble-race/tests/camera.test.mjs');
  console.error(error);
  process.exit(1);
}
