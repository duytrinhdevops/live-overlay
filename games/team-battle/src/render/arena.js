import * as THREE from 'three';
import { ARENA, TEAMS } from '../core/config.js';
import { createRng } from '../core/rng.js';
import {
  buildBaseGeometry,
  buildBannerGeometry,
  buildCrateGeometry,
  buildFlameGeometry,
  buildMountainGeometry,
  buildRockGeometry,
  buildTorchGeometry,
  buildTreeGeometry,
  buildWallSegmentGeometry,
} from '../assets/models.js';
import { makeGroundTexture, makeStonePathTexture } from '../assets/textures.js';

const GROUND_HALF_W = ARENA.halfW + 6;
const GROUND_HALF_D = ARENA.halfD + 5;
const GROUND_REPEAT_X = 6;
const GROUND_REPEAT_Z = 10;
const GROUND_Y = -0.02;
const CENTER_LINE_Y = 0.015;
const CENTER_LINE_WIDTH = 0.16;
const CENTER_LINE_OPACITY = 0.28;

const STONE_PATH_WIDTH = 5.2;
const STONE_PATH_HALF_D = ARENA.halfD + 1;
const STONE_PATH_Y = 0.012;
const STONE_PATH_REPEAT_Y = 5;

// Mép ngoài tường đá: hai cạnh dài theo z, hai cạnh ngắn theo x.
const WALL_X = ARENA.halfW + 0.8;
const WALL_Z = ARENA.halfD + 1.6;
const WALL_SEGMENT_LENGTH = 2.0;
const WALL_LONG_COUNT = Math.ceil((2 * WALL_Z) / WALL_SEGMENT_LENGTH);
const WALL_SHORT_COUNT = Math.ceil((2 * WALL_X) / WALL_SEGMENT_LENGTH);
const WALL_TOTAL = 2 * (WALL_LONG_COUNT + WALL_SHORT_COUNT);

const TORCH_COUNT = 8;
const TORCH_Y = 0.6;
const TORCH_MID_Z = ARENA.halfD / 2;
const FLAME_OFFSET_Y = 0.88;
const FLAME_FLICKER_AMP = 0.25;
const FLAME_FLICKER_SPEED = 9;

const BANNER_PER_SIDE = 3;
const BANNER_COUNT = BANNER_PER_SIDE * 2;
const BANNER_X = ARENA.halfW + 0.4;
const BANNER_Z = [4, 9, 14];

const HPBAR_WIDTH = 3.0;
const HPBAR_HEIGHT = 0.3;
const HPBAR_PAD = 0.12;
const HPBAR_Y = 3.9;
const HPBAR_BACK_COLOR = 0x161b22;
const HPBAR_FORWARD = 0.015;
// Camera trong scene.js nhìn từ hướng (0, 0.8, 0.6) nên nghiêng thanh máu về phía đó.
const HPBAR_TILT = -Math.atan2(0.8, 0.6);

const TREE_COUNT = 16;
const ROCK_COUNT = 10;
const CRATE_COUNT = 6;
const MOUNTAIN_COUNT = 5;
const SCATTER_SEED = 0x5ca7e;
const SCATTER_MARGIN = ARENA.halfW + 2.25;
const SCATTER_MAX_X = ARENA.halfW + 4.25;
const SCATTER_MAX_Z = ARENA.halfD + 1.2;
const SCATTER_Z_JITTER = 0.9;
const CRATE_MARGIN = ARENA.halfW + 1.55;
const CRATE_MAX_X = ARENA.halfW + 2.05;
const MOUNTAIN_PLACEMENTS = [
  [-12, -30, 2.5],
  [12, -30, 2.5],
  [0, -34, 3.5],
  [-26, -5, 2.5],
  [26, -5, 2.5],
];

const SHAKE_SECONDS = 0.15;
const SHAKE_SQUASH = 0.03;

function addGround(scene) {
  const texture = makeGroundTexture();
  texture.repeat.set(GROUND_REPEAT_X, GROUND_REPEAT_Z);
  const geometry = new THREE.PlaneGeometry(
    2 * GROUND_HALF_W,
    2 * GROUND_HALF_D,
  );
  const ground = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: texture }));
  ground.name = 'ground';
  // PlaneGeometry nằm trong mặt XY nên xoay -PI/2 quanh X để trải trên mặt XZ.
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = GROUND_Y;
  scene.add(ground);
}

function addStonePath(scene) {
  const texture = makeStonePathTexture();
  texture.repeat.set(1, STONE_PATH_REPEAT_Y);
  const geometry = new THREE.PlaneGeometry(STONE_PATH_WIDTH, 2 * STONE_PATH_HALF_D);
  const material = new THREE.MeshLambertMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  const path = new THREE.Mesh(geometry, material);
  path.name = 'stone-path';
  // Đường đá nằm trên nền cỏ nhưng dưới vạch giữa sân.
  path.rotation.x = -Math.PI / 2;
  path.position.y = STONE_PATH_Y;
  path.renderOrder = 1;
  scene.add(path);
}

function addCenterLine(scene) {
  const geometry = new THREE.PlaneGeometry(2 * (ARENA.halfW + 2), CENTER_LINE_WIDTH);
  const material = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: CENTER_LINE_OPACITY,
    depthWrite: false,
  });
  const line = new THREE.Mesh(geometry, material);
  line.name = 'center-line';
  line.rotation.x = -Math.PI / 2;
  line.position.y = CENTER_LINE_Y;
  line.renderOrder = 2;
  scene.add(line);
}

function addWalls(scene) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const walls = new THREE.InstancedMesh(buildWallSegmentGeometry(), material, WALL_TOTAL);
  walls.name = 'walls';

  const dummy = new THREE.Object3D();
  let index = 0;
  // Hai cạnh dài chạy dọc z nên xoay đoạn tường (dài theo x) PI/2.
  for (const side of [-1, 1]) {
    const x = side * WALL_X;
    const step = (2 * WALL_Z) / WALL_LONG_COUNT;
    for (let i = 0; i < WALL_LONG_COUNT; i += 1) {
      dummy.position.set(x, 0, -WALL_Z + (i + 0.5) * step);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      walls.setMatrixAt(index, dummy.matrix);
      index += 1;
    }
  }
  // Hai cạnh ngắn chạy dọc x nên giữ nguyên hướng đoạn tường.
  for (const side of [-1, 1]) {
    const z = side * WALL_Z;
    const step = (2 * WALL_X) / WALL_SHORT_COUNT;
    for (let i = 0; i < WALL_SHORT_COUNT; i += 1) {
      dummy.position.set(-WALL_X + (i + 0.5) * step, 0, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      walls.setMatrixAt(index, dummy.matrix);
      index += 1;
    }
  }
  walls.instanceMatrix.needsUpdate = true;
  walls.computeBoundingSphere();
  scene.add(walls);
}

function torchPositions() {
  const positions = [];
  // 4 góc tường.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      positions.push([sx * WALL_X, TORCH_Y, sz * WALL_Z]);
    }
  }
  // 2 giữa mỗi cạnh dài.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      positions.push([sx * WALL_X, TORCH_Y, sz * TORCH_MID_Z]);
    }
  }
  return positions;
}

function addTorches(scene) {
  const positions = torchPositions();
  const torches = new THREE.InstancedMesh(
    buildTorchGeometry(),
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    TORCH_COUNT,
  );
  torches.name = 'torches';
  const flames = new THREE.InstancedMesh(
    buildFlameGeometry(),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
    TORCH_COUNT,
  );
  flames.name = 'flames';
  // Ngọn lửa bám sát đuốc, chỉ 8 cái nên tắt culling để không bị cắt khi đổi scale.
  flames.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const flameBases = [];
  for (let i = 0; i < TORCH_COUNT; i += 1) {
    const [x, y, z] = positions[i];
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    torches.setMatrixAt(i, dummy.matrix);

    const flameY = y + FLAME_OFFSET_Y;
    dummy.position.set(x, flameY, z);
    dummy.updateMatrix();
    flames.setMatrixAt(i, dummy.matrix);
    flameBases.push([x, flameY, z]);
  }
  torches.instanceMatrix.needsUpdate = true;
  torches.computeBoundingSphere();
  flames.instanceMatrix.needsUpdate = true;
  flames.computeBoundingSphere();
  scene.add(torches);
  scene.add(flames);
  return { flames, flameBases };
}

function addBanners(scene) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const dummy = new THREE.Object3D();
  for (const team of TEAMS) {
    const banners = new THREE.InstancedMesh(
      buildBannerGeometry(team.color),
      material,
      BANNER_COUNT,
    );
    banners.name = `banners-${team.id}`;
    let index = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < BANNER_PER_SIDE; i += 1) {
        const zBase = BANNER_Z[i];
        const z = team.id === 0 ? zBase : -zBase;
        dummy.position.set(side * BANNER_X, 0, z);
        // Cờ bên phải xoay PI để vải luôn hướng vào trong sân.
        dummy.rotation.set(0, side < 0 ? 0 : Math.PI, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        banners.setMatrixAt(index, dummy.matrix);
        index += 1;
      }
    }
    banners.instanceMatrix.needsUpdate = true;
    banners.computeBoundingSphere();
    scene.add(banners);
  }
}

function addBases(scene, baseMeshes, bars) {
  const baseMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  const barBackMaterial = new THREE.MeshBasicMaterial({ color: HPBAR_BACK_COLOR });
  const barBackGeometry = new THREE.PlaneGeometry(
    HPBAR_WIDTH + HPBAR_PAD,
    HPBAR_HEIGHT + HPBAR_PAD,
  );
  const barGeometry = new THREE.PlaneGeometry(HPBAR_WIDTH, HPBAR_HEIGHT);

  for (const team of TEAMS) {
    const base = new THREE.Mesh(buildBaseGeometry(team.color), baseMaterial);
    base.name = `base-${team.id}`;
    base.position.set(0, 0, team.baseZ);
    // Mô hình có mặt trước hướng -z: phe 0 quay sẵn vào sân, phe 1 cần xoay PI.
    base.rotation.y = team.id === 0 ? 0 : Math.PI;
    scene.add(base);
    baseMeshes[team.id] = base;

    // Thanh máu tách khỏi thân căn cứ để không bị ảnh hưởng bởi hiệu ứng nhún.
    const barGroup = new THREE.Group();
    barGroup.name = `hpbar-group-${team.id}`;
    barGroup.position.set(0, HPBAR_Y, team.baseZ);
    barGroup.rotation.x = HPBAR_TILT;
    scene.add(barGroup);

    const back = new THREE.Mesh(barBackGeometry, barBackMaterial);
    back.name = `hpbarbg-${team.id}`;
    barGroup.add(back);

    const fill = new THREE.Mesh(
      barGeometry,
      new THREE.MeshBasicMaterial({ color: team.color }),
    );
    fill.name = `hpbar-${team.id}`;
    fill.position.z = HPBAR_FORWARD;
    barGroup.add(fill);
    bars[team.id] = fill;
  }
}

function fillScatter(mesh, count, rng, minScale, maxScale) {
  const dummy = new THREE.Object3D();
  const lanes = Math.ceil(count / 2);
  for (let i = 0; i < count; i += 1) {
    // Chia đều hai bên mép sân, mỗi bên rải theo làn dọc trục z để không dồn cục.
    const side = i % 2 === 0 ? -1 : 1;
    const lane = Math.floor(i / 2);
    const laneZ = -SCATTER_MAX_Z + ((lane + 0.5) / lanes) * (SCATTER_MAX_Z * 2);
    dummy.position.set(
      side * rng.range(SCATTER_MARGIN, SCATTER_MAX_X),
      0,
      laneZ + rng.range(-SCATTER_Z_JITTER, SCATTER_Z_JITTER),
    );
    dummy.rotation.set(0, rng.range(0, Math.PI * 2), 0);
    dummy.scale.setScalar(rng.range(minScale, maxScale));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

function addScatter(scene) {
  const rng = createRng(SCATTER_SEED);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });

  const trees = new THREE.InstancedMesh(buildTreeGeometry(), material, TREE_COUNT);
  trees.name = 'trees';
  fillScatter(trees, TREE_COUNT, rng, 0.85, 1.2);
  scene.add(trees);

  const rocks = new THREE.InstancedMesh(buildRockGeometry(), material, ROCK_COUNT);
  rocks.name = 'rocks';
  fillScatter(rocks, ROCK_COUNT, rng, 0.75, 1.25);
  scene.add(rocks);

  addCrates(scene, rng, material);
  addMountains(scene, material);
}

function addCrates(scene, rng, material) {
  const crates = new THREE.InstancedMesh(buildCrateGeometry(), material, CRATE_COUNT);
  crates.name = 'crates';
  const dummy = new THREE.Object3D();
  const lanes = CRATE_COUNT / 2;
  for (let i = 0; i < CRATE_COUNT; i += 1) {
    // Rải đều hai bên tường, kẹp giữa mặt tường ngoài và hàng cây.
    const side = i % 2 === 0 ? -1 : 1;
    const lane = Math.floor(i / 2);
    const laneZ = -ARENA.halfD + ((lane + 0.5) / lanes) * (ARENA.halfD * 2);
    dummy.position.set(
      side * rng.range(CRATE_MARGIN, CRATE_MAX_X),
      0,
      laneZ + rng.range(-SCATTER_Z_JITTER, SCATTER_Z_JITTER),
    );
    dummy.rotation.set(0, rng.range(0, Math.PI * 2), 0);
    dummy.scale.setScalar(rng.range(0.9, 1.2));
    dummy.updateMatrix();
    crates.setMatrixAt(i, dummy.matrix);
  }
  crates.instanceMatrix.needsUpdate = true;
  crates.computeBoundingSphere();
  scene.add(crates);
}

function addMountains(scene, material) {
  const mountains = new THREE.InstancedMesh(
    buildMountainGeometry(),
    material,
    MOUNTAIN_COUNT,
  );
  mountains.name = 'mountains';
  const dummy = new THREE.Object3D();
  for (let i = 0; i < MOUNTAIN_COUNT; i += 1) {
    const [x, z, scale] = MOUNTAIN_PLACEMENTS[i];
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    mountains.setMatrixAt(i, dummy.matrix);
  }
  mountains.instanceMatrix.needsUpdate = true;
  mountains.computeBoundingSphere();
  scene.add(mountains);
}

export function buildArena(scene) {
  addGround(scene);
  addStonePath(scene);
  addCenterLine(scene);
  addWalls(scene);

  const baseMeshes = [null, null];
  const bars = [null, null];
  addBases(scene, baseMeshes, bars);
  const { flames, flameBases } = addTorches(scene);
  addBanners(scene);
  addScatter(scene);

  const prevHp = [null, null];
  const shakeLeft = [0, 0];
  const flameDummy = new THREE.Object3D();
  let flameTime = 0;

  function update(dt, world) {
    const delta = Number.isFinite(dt) && dt > 0 ? dt : 0;
    flameTime += delta;
    // Ưu tiên đồng hồ mô phỏng khi có bước thế giới, nếu không thì tích luỹ dt.
    if (world && Number.isFinite(world.time) && world.time > flameTime) {
      flameTime = world.time;
    }
    // Ngọn lửa nhấp nháy bằng scale y quanh gốc, tái sử dụng object tạm mỗi khung.
    for (let i = 0; i < TORCH_COUNT; i += 1) {
      const base = flameBases[i];
      const flicker = 1 + FLAME_FLICKER_AMP * Math.sin(flameTime * FLAME_FLICKER_SPEED + i);
      flameDummy.position.set(base[0], base[1], base[2]);
      flameDummy.scale.set(1, flicker, 1);
      flameDummy.updateMatrix();
      flames.setMatrixAt(i, flameDummy.matrix);
    }
    flames.instanceMatrix.needsUpdate = true;

    for (let teamId = 0; teamId < 2; teamId += 1) {
      const teamBase = world.bases[teamId];
      const bar = bars[teamId];
      const baseMesh = baseMeshes[teamId];

      let ratio = teamBase.maxHp > 0 ? teamBase.hp / teamBase.maxHp : 0;
      if (!Number.isFinite(ratio)) ratio = 0;
      ratio = Math.min(1, Math.max(0, ratio));
      bar.scale.x = ratio;
      // Giữ mép trái thanh cố định khi co theo tỉ lệ máu.
      bar.position.x = HPBAR_WIDTH * 0.5 * (ratio - 1);

      if (prevHp[teamId] === null) {
        prevHp[teamId] = teamBase.hp;
      } else {
        // Không quét world.fx để tránh tranh chấp với createFx; máu giảm là dấu hiệu basehit.
        if (teamBase.hp < prevHp[teamId] - 1e-6) shakeLeft[teamId] = SHAKE_SECONDS;
        prevHp[teamId] = teamBase.hp;
      }

      const k = shakeLeft[teamId] > 0 ? shakeLeft[teamId] / SHAKE_SECONDS : 0;
      if (k > 0) {
        const squash = SHAKE_SQUASH * k;
        baseMesh.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
      } else {
        baseMesh.scale.set(1, 1, 1);
      }
      if (shakeLeft[teamId] > 0) {
        shakeLeft[teamId] = Math.max(0, shakeLeft[teamId] - delta);
      }
    }
  }

  return { update };
}
