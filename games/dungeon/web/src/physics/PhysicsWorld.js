// Vật lý va chạm bằng Rapier (3D, không trọng lực — game top-down trên mặt phẳng XZ).
// Chỉ có tường tĩnh; "người di chuyển" dùng đầu dò hình trụ + KinematicCharacterController để trượt tường.
import RAPIER from '@dimforge/rapier3d-compat';

// Nhóm va chạm (InteractionGroups = membership<<16 | filter)
const WALL_GROUP = (0x0001 << 16) | 0xffff;  // tường: thuộc nhóm 1, va chạm với mọi nhóm
const PROBE_GROUP = (0x0002 << 16) | 0x0000; // đầu dò: thuộc nhóm 2, KHÔNG va chạm với ai (không đụng nhau)
const QUERY_GROUP = (0x0002 << 16) | 0x0001; // bộ lọc truy vấn: chỉ thấy nhóm 1 (tường)

const WALL_HEIGHT = 2.6;
const PROBE_Y = 0.6;
const IDENTITY_ROT = { x: 0, y: 0, z: 0, w: 1 };
const keyOf = (r) => Math.round(r / 0.05); // làm tròn bán kính 0.05 để cache đầu dò

let initPromise = null;

// Khởi tạo WASM một lần (cache promise). Lỗi -> null (game dùng va chạm lưới cũ)
export function initPhysics() {
  if (!initPromise) {
    initPromise = RAPIER.init().then(() => RAPIER).catch((err) => {
      console.warn('[Vật lý] không khởi tạo được Rapier, dùng va chạm lưới cũ:', err);
      return null;
    });
  }
  return initPromise;
}

// Gộp các ô tường liền kề theo hàng thành hộp dài: [{ r, c0, c1 }] (c1 gồm cả)
export function mergeWallRuns(grid) {
  const runs = [];
  for (let r = 0; r < grid.length; r++) {
    let c = 0;
    while (c < grid[r].length) {
      if (grid[r][c] !== 1) { c++; continue; }
      const c0 = c;
      while (c < grid[r].length && grid[r][c] === 1) c++;
      runs.push({ r, c0, c1: c - 1 });
    }
  }
  return runs;
}

export class PhysicsWorld {
  constructor(rapier = RAPIER) {
    this.R = rapier;
    this.world = new rapier.World({ x: 0, y: 0, z: 0 });
    this.controller = this.world.createCharacterController(0.01);
    this.controller.setSlideEnabled(true);
    // Mặc định đã tắt autostep / snap-to-ground; gọi tường minh cho chắc
    this.controller.disableAutostep();
    this.controller.disableSnapToGround();
    this.wallColliders = [];
    this.probes = new Map();  // key bán kính -> collider đầu dò
    this.shapes = new Map();  // key bán kính -> Shape cho intersectionWithShape
    this.boxCount = 0;
  }

  // Dựng lại tường từ lưới: xoá collider tường cũ rồi tạo hộp gộp + 4 tấm chắn ngoài biên map
  buildFromGrid(grid, tileSize) {
    for (const col of this.wallColliders) this.world.removeCollider(col, false);
    this.wallColliders = [];
    this.grid = grid;
    this.ts = tileSize;
    const R = this.R;
    const h = WALL_HEIGHT / 2;
    const add = (cx, cz, hx, hz) => {
      const desc = R.ColliderDesc.cuboid(hx, h, hz).setTranslation(cx, h, cz).setCollisionGroups(WALL_GROUP);
      this.wallColliders.push(this.world.createCollider(desc));
    };
    const half = tileSize / 2;
    for (const run of mergeWallRuns(grid)) {
      add(((run.c0 + run.c1) / 2) * tileSize, run.r * tileSize, ((run.c1 - run.c0 + 1) * tileSize) / 2, half);
    }
    this.boxCount = this.wallColliders.length;
    // Ngoài map coi là tường (giống DungeonMap cũ): 4 tấm dày 5 quanh biên
    const rows = grid.length;
    const cols = grid[0].length;
    const minX = -half;
    const maxX = (cols - 1) * tileSize + half;
    const minZ = -half;
    const maxZ = (rows - 1) * tileSize + half;
    const T = 5;
    const midX = (minX + maxX) / 2;
    const midZ = (minZ + maxZ) / 2;
    const wX = (maxX - minX) / 2 + T;
    const wZ = (maxZ - minZ) / 2 + T;
    add(midX, minZ - T / 2, wX, T / 2);
    add(midX, maxZ + T / 2, wX, T / 2);
    add(minX - T / 2, midZ, T / 2, wZ);
    add(maxX + T / 2, midZ, T / 2, wZ);
    // Cập nhật pipeline truy vấn để castRay / intersectionWithShape / controller thấy tường mới
    this.step();
  }

  // Không có vật thể động nên chỉ gọi sau khi đổi collider (cập nhật query pipeline)
  step() {
    this.world.step();
  }

  probeFor(radius) {
    const key = keyOf(radius);
    let probe = this.probes.get(key);
    if (!probe) {
      const desc = this.R.ColliderDesc.cylinder(0.5, Math.max(0.05, key * 0.05)).setTranslation(0, PROBE_Y, 0).setCollisionGroups(PROBE_GROUP);
      probe = this.world.createCollider(desc);
      this.probes.set(key, probe);
    }
    return probe;
  }

  // Cùng chữ ký DungeonMap.resolveMovement: trả { x, z } sau khi trượt tường.
  // Bước dài hơn bán kính được chia nhỏ để không xuyên tường.
  resolveMovement(currX, currZ, targetX, targetZ, radius = 0.35) {
    let dx = targetX - currX;
    let dz = targetZ - currZ;
    if (dx === 0 && dz === 0) return { x: currX, z: currZ };
    const probe = this.probeFor(radius);
    const len = Math.hypot(dx, dz);
    const maxStep = Math.max(0.1, radius * 0.9);
    const n = Math.max(1, Math.ceil(len / maxStep));
    dx /= n;
    dz /= n;
    let x = currX;
    let z = currZ;
    for (let i = 0; i < n; i++) {
      probe.setTranslation({ x, y: PROBE_Y, z });
      this.controller.computeColliderMovement(probe, { x: dx, y: 0, z: dz }, undefined, QUERY_GROUP);
      const m = this.controller.computedMovement();
      x += m.x;
      z += m.z;
      // Bị chặn hoàn toàn (không còn tiến) thì dừng sớm
      if (Math.abs(m.x) < 1e-6 && Math.abs(m.z) < 1e-6) break;
    }
    return { x, z };
  }

  // Lựa chọn: dùng intersectionWithShape (hình trụ cùng bán kính, nhóm tường) — kết quả tương đương
  // phép thử "hình tròn cắt ô tường" của lưới cũ (tường cao phủ cả độ cao đầu dò).
  isWallAt(x, z, radius = 0.35) {
    const key = keyOf(radius);
    let shape = this.shapes.get(key);
    if (!shape) {
      shape = new this.R.Cylinder(0.5, Math.max(0.05, key * 0.05));
      this.shapes.set(key, shape);
    }
    const hit = this.world.intersectionWithShape({ x, y: PROBE_Y, z }, IDENTITY_ROT, shape, undefined, QUERY_GROUP);
    return hit !== null;
  }

  // true nếu có tường chắn đoạn (x0,z0)->(x1,z1)
  raycastWall(x0, z0, x1, z1) {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return this.isWallAt(x0, z0, 0.05);
    const ray = new this.R.Ray({ x: x0, y: PROBE_Y, z: z0 }, { x: dx / len, y: 0, z: dz / len });
    return this.world.castRay(ray, len, true, undefined, QUERY_GROUP) !== null;
  }

  dispose() {
    this.world.free();
    this.wallColliders = [];
    this.probes.clear();
    this.shapes.clear();
  }
}
