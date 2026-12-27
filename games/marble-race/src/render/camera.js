import * as THREE from 'three';
import { RACE } from '../config.js';
import { sampleTrack } from '../sim/track.js';

const SMOOTH_RATE = 4;
const START_HEIGHT = 10;
const START_BACK = 14;
const START_LOOK_AHEAD = 10;
const CHASE_BACK = 9;
const CHASE_HEIGHT = 6;
const CHASE_LOOK_AHEAD = 8;
const FINISH_RADIUS = 7;
const FINISH_HEIGHT = 4;

function getMarbleCount(race) {
  if (!race || !Number.isFinite(race.count)) return 0;
  return Math.min(RACE.maxMarbles, Math.max(0, Math.floor(race.count)));
}

// Ưu tiên bi hạng 1; nếu chưa có bảng hạng thì dùng bi dẫn đầu hiện tại.
function findWinner(race, count) {
  if (count <= 0) return -1;
  if (race.rank) {
    for (let index = 0; index < count; index += 1) {
      if (race.rank[index] === 1) return index;
    }
  }
  if (typeof race.leader === 'function') {
    const index = race.leader();
    if (index >= 0 && index < count) return index;
  }
  return -1;
}

export function createCameraRig() {
  const sample = {};
  const aheadSample = {};
  const marblePosition = new THREE.Vector3();
  const desiredPosition = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  let lookInitialized = false;
  let forwardX = 0;
  let forwardZ = -1;

  function setForward(fromSample) {
    const length = Math.sqrt(fromSample.tx * fromSample.tx + fromSample.tz * fromSample.tz);
    if (length > 1e-8) {
      forwardX = fromSample.tx / length;
      forwardZ = fromSample.tz / length;
    } else {
      forwardX = 0;
      forwardZ = -1;
    }
  }

  function setStartPosition(startSample) {
    setForward(startSample);
    desiredPosition.set(
      startSample.x - forwardX * START_BACK,
      startSample.y + START_HEIGHT,
      startSample.z - forwardZ * START_BACK,
    );
  }

  // Không có bi thì lùi sau vạch xuất phát và nhìn thẳng vào vạch.
  function setNoMarbleTarget(race) {
    sampleTrack(race.track, 0, sample);
    setStartPosition(sample);
    desiredLook.set(sample.x, sample.y, sample.z);
  }

  function readMarblePosition(race, index, sampleData) {
    const rawS = race.s ? race.s[index] : 0;
    const s = Number.isFinite(rawS) ? rawS : 0;
    const rawLat = race.lat ? race.lat[index] : 0;
    const lat = Number.isFinite(rawLat) ? rawLat : 0;
    const rawBig = race.big ? race.big[index] : 1;
    const big = Number.isFinite(rawBig) ? rawBig : 1;
    sampleTrack(race.track, s, sampleData);
    marblePosition.set(
      sampleData.x + sampleData.nx * lat,
      sampleData.y + RACE.marbleRadius * big,
      sampleData.z + sampleData.nz * lat,
    );
  }

  function update(camera, race, dt) {
    if (!camera || !race || !race.track) return;
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    if (step <= 0) return;

    const count = getMarbleCount(race);
    const state = race.state;

    if (state === 'lobby' || state === 'countdown') {
      sampleTrack(race.track, 0, sample);
      setStartPosition(sample);
      if (count > 0) {
        sampleTrack(race.track, START_LOOK_AHEAD, aheadSample);
        desiredLook.set(aheadSample.x, aheadSample.y, aheadSample.z);
      } else {
        desiredLook.set(sample.x, sample.y, sample.z);
      }
    } else if (state === 'racing') {
      // Bám tâm tối đa 6 bi dẫn đầu để cả đàn nằm trong khung hình.
      let packSum = 0;
      let packCount = 0;
      let leadS = 0;
      let minS = 0;
      const order = race.order;
      const orderLength = order ? Math.min(count, order.length) : 0;
      for (let position = orderLength - 1; position >= 0 && packCount < 6; position -= 1) {
        const index = order[position];
        if (!Number.isInteger(index) || index < 0 || index >= count) continue;
        const finishTime = race.finishTime ? race.finishTime[index] : -1;
        if (Number.isFinite(finishTime) && finishTime >= 0) continue;
        const rawS = race.s ? race.s[index] : 0;
        const marbleS = Number.isFinite(rawS) ? rawS : 0;
        if (packCount === 0) {
          leadS = marbleS;
          minS = marbleS;
        } else if (marbleS < minS) {
          minS = marbleS;
        }
        packSum += marbleS;
        packCount += 1;
      }

      if (packCount > 0) {
        const packS = packSum / packCount;
        const focusS = packS * 0.4 + leadS * 0.6;
        const spread = leadS - minS;
        const chaseBack = CHASE_BACK + Math.min(22, spread * 0.6);
        const chaseHeight = CHASE_HEIGHT + Math.min(10, spread * 0.3);
        sampleTrack(race.track, focusS, sample);
        setForward(sample);
        desiredPosition.set(
          sample.x - forwardX * chaseBack,
          sample.y + chaseHeight,
          sample.z - forwardZ * chaseBack,
        );
        desiredLook.set(
          sample.x + forwardX * CHASE_LOOK_AHEAD,
          sample.y,
          sample.z + forwardZ * CHASE_LOOK_AHEAD,
        );
      } else {
        // Không còn bi chưa về đích thì giữ cách bám bi dẫn đầu như cũ.
        const leader = typeof race.leader === 'function' ? race.leader() : -1;
        if (leader >= 0 && leader < count) {
          readMarblePosition(race, leader, sample);
          setForward(sample);
          desiredPosition.set(
            marblePosition.x - forwardX * CHASE_BACK,
            marblePosition.y + CHASE_HEIGHT,
            marblePosition.z - forwardZ * CHASE_BACK,
          );
          desiredLook.set(
            marblePosition.x + forwardX * CHASE_LOOK_AHEAD,
            marblePosition.y,
            marblePosition.z + forwardZ * CHASE_LOOK_AHEAD,
          );
        } else {
          setNoMarbleTarget(race);
        }
      }
    } else if (state === 'finished') {
      const winner = findWinner(race, count);
      if (winner >= 0) {
        readMarblePosition(race, winner, sample);
        const time = Number.isFinite(race.time) ? race.time : 0;
        desiredPosition.set(
          marblePosition.x + Math.cos(time) * FINISH_RADIUS,
          marblePosition.y + FINISH_HEIGHT,
          marblePosition.z + Math.sin(time) * FINISH_RADIUS,
        );
        desiredLook.copy(marblePosition);
      } else {
        setNoMarbleTarget(race);
      }
    } else {
      setNoMarbleTarget(race);
    }

    if (!lookInitialized) {
      camera.position.copy(desiredPosition);
      lookTarget.copy(desiredLook);
      lookInitialized = true;
    }
    const alpha = 1 - Math.exp(-SMOOTH_RATE * step);
    camera.position.lerp(desiredPosition, alpha);
    lookTarget.lerp(desiredLook, alpha);
    camera.lookAt(lookTarget);
  }

  return { update };
}
