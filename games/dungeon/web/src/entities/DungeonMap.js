import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  getStoneFloorTexture,
  getStoneBumpTexture,
  getStoneWallTexture,
  getRuneCircleTexture,
  getPortalVortexTexture,
  getSoftGlowTexture
} from '../engine/ProceduralTextures.js';

let _activeTorchDistSq = null;
function _compareTorchDist(a, b) {
  return _activeTorchDistSq[a] - _activeTorchDistSq[b];
}

/**
 * DungeonMap - Bản đồ hầm ngục 3D:
 * Kiến trúc pháo đài cổ khắc đá, cột trụ góc tường, ngọn đuốc sắt rèn lập lòe,
 * bẫy chông cơ khí, rương báu chạm vàng, chìa khóa cổ vật và cổng cổ ngữ ma thuật.
 */
export class DungeonMap {
  // options (tuỳ chọn): { grid, playerSpawn: {r, c} } — truyền vào khi dựng tầng sinh ngẫu nhiên.
  // Không truyền: dùng bản đồ mặc định (tầng 1) y hệt cũ.
  constructor(scene, audioManager, particleSystem, options = {}) {
    this.scene = scene;
    this.audio = audioManager;
    this.particles = particleSystem;

    this.tileSize = 2.5;
    this.torches = [];
    this.traps = [];
    this.chests = [];
    this.keys = [];
    this.exitPortal = null;
    this.enemySpawns = [];
    this.mergedMeshes = [];
    this.animTime = 0;
    let ts = (options && options.torchShadows) || 'near';
    if (ts === 'near4') ts = 'near';
    this.torchShadows = ts;
    this.shadowNear = options && options.shadowNear !== undefined ? Math.max(0, options.shadowNear) : 4;
    this.shadowFar = options && options.shadowFar !== undefined ? Math.max(0, options.shadowFar) : 4;
    this.mergeStatic = options && options.mergeStatic !== undefined ? !!options.mergeStatic : true;

    this._torchIndices = null;
    this._torchDistSq = null;
    this._torchIsNear = null;
    this._rankTimer = 0.2;
    this._farFrameCount = 0;
    this._farRoundRobin = 0;
    this._initialBakeDone = false;

    // Ma trận bản đồ hầm ngục rộng rãi, cửa thông phòng 2 ô rộng thoáng (0: sàn, 1: tường đá, 4: bẫy, 5: rương, 6: chìa khóa, 7: cổng đích, 8: skeleton, 9: slime)
    this.grid = [
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 0, 0, 0, 0, 1, 5, 0, 0, 1, 0, 0, 0, 0, 0, 6, 1],
      [1, 0, 0, 0, 0, 1, 0, 9, 0, 1, 0, 8, 0, 0, 0, 0, 1],
      [1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 8, 0, 0, 0, 1],
      [1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1],
      [1, 0, 0, 0, 0, 4, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 1],
      [1, 0, 0, 0, 0, 4, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 1],
      [1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1],
      [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 1],
      [1, 0, 9, 0, 0, 0, 8, 0, 0, 0, 8, 0, 0, 0, 0, 0, 1],
      [1, 5, 0, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0, 0, 5, 0, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    ];

    // Tầng sinh ngẫu nhiên: thay grid mặc định bằng grid được truyền vào
    this.hasCustomGrid = !!(options && Array.isArray(options.grid) && options.grid.length > 0);
    if (this.hasCustomGrid) {
      this.grid = options.grid.map((row) => row.slice());
    }

    this.rows = this.grid.length;
    this.cols = this.grid[0].length;

    // Tọa độ điểm xuất phát người chơi
    this.playerSpawn = { x: 2 * this.tileSize, z: 2 * this.tileSize };
    if (this.hasCustomGrid && options.playerSpawn) {
      this.playerSpawn = { x: options.playerSpawn.c * this.tileSize, z: options.playerSpawn.r * this.tileSize };
    }

    this.initMaterials();
    this.buildDungeon();
  }

  initMaterials() {
    const floorTex1 = getStoneFloorTexture(0);
    const floorTex2 = getStoneFloorTexture(1);
    const bumpTex = getStoneBumpTexture();
    const wallTex = getStoneWallTexture();

    this.wallMat = new THREE.MeshStandardMaterial({
      color: 0x6c768a,
      map: wallTex || null,
      bumpMap: bumpTex || null,
      bumpScale: 0.045,
      roughness: 0.76,
      metalness: 0.12
    });

    this.wallTopMat = new THREE.MeshStandardMaterial({
      color: 0x454d5e,
      bumpMap: bumpTex || null,
      bumpScale: 0.03,
      roughness: 0.72,
      metalness: 0.18
    });

    this.wallPlinthMat = new THREE.MeshStandardMaterial({
      color: 0x343b49,
      roughness: 0.85,
      metalness: 0.15
    });

    this.floorMat1 = new THREE.MeshStandardMaterial({
      color: 0x687387,
      map: floorTex1 || null,
      bumpMap: bumpTex || null,
      bumpScale: 0.03,
      roughness: 0.78,
      metalness: 0.08
    });

    this.floorMat2 = new THREE.MeshStandardMaterial({
      color: 0x586275,
      map: floorTex2 || null,
      bumpMap: bumpTex || null,
      bumpScale: 0.03,
      roughness: 0.82,
      metalness: 0.08
    });

    this.pillarMat = new THREE.MeshStandardMaterial({
      color: 0x7b869c,
      bumpMap: bumpTex || null,
      bumpScale: 0.035,
      roughness: 0.62,
      metalness: 0.2
    });

    this.ironMat = new THREE.MeshStandardMaterial({
      color: 0x2b303c,
      metalness: 0.82,
      roughness: 0.35
    });

    this.goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd700,
      metalness: 0.88,
      roughness: 0.18,
      emissive: 0xffaa00,
      emissiveIntensity: 0.45
    });

    this.gemMat = new THREE.MeshStandardMaterial({
      color: 0x00ffcc,
      emissive: 0x00ddaa,
      emissiveIntensity: 0.9,
      roughness: 0.15,
      metalness: 0.3
    });

    this.woodMat = new THREE.MeshStandardMaterial({
      color: 0x633d1f,
      roughness: 0.68,
      metalness: 0.06
    });
  }

  buildDungeon() {
    const ts = this.tileSize;
    const floorGeo = new THREE.BoxGeometry(ts, 0.2, ts);
    const wallGeo = new THREE.BoxGeometry(ts, 2.52, ts);
    const wallCapGeo = new THREE.BoxGeometry(ts * 1.03, 0.2, ts * 1.03);
    const wallBaseGeo = new THREE.BoxGeometry(ts * 1.03, 0.22, ts * 1.03);
    const pillarGeo = new THREE.BoxGeometry(0.34, 2.74, 0.34);
    const pillarCapGeo = new THREE.BoxGeometry(0.42, 0.16, 0.42);
    const baseGeos = [floorGeo, wallGeo, wallCapGeo, wallBaseGeo, pillarGeo, pillarCapGeo];
    const staticMeshes = [];

    const isFloorTile = (r, c) => r >= 0 && r < this.rows && c >= 0 && c < this.cols && this.grid[r][c] !== 1;

    // Sàn và tường
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const val = this.grid[r][c];
        const posX = c * ts;
        const posZ = r * ts;

        // Luôn luôn có sàn đá bên dưới
        const floorMesh = new THREE.Mesh(floorGeo, (r + c) % 2 === 0 ? this.floorMat1 : this.floorMat2);
        floorMesh.position.set(posX, -0.1, posZ);
        floorMesh.receiveShadow = true;
        this.scene.add(floorMesh);
        staticMeshes.push(floorMesh);

        if (val === 1) {
          // Tường đá cao + chân đế + gờ phào đỉnh tường
          const wallMesh = new THREE.Mesh(wallGeo, this.wallMat);
          wallMesh.position.set(posX, 1.26, posZ);
          wallMesh.castShadow = true;
          wallMesh.receiveShadow = true;
          this.scene.add(wallMesh);
          staticMeshes.push(wallMesh);

          // Nắp tường nằm sát đỉnh tường: tắt castShadow để giảm tải pass bóng, chỉ giữ receiveShadow
          const capMesh = new THREE.Mesh(wallCapGeo, this.wallTopMat);
          capMesh.position.set(posX, 2.6, posZ);
          capMesh.castShadow = false;
          capMesh.receiveShadow = true;
          this.scene.add(capMesh);
          staticMeshes.push(capMesh);

          // Chỉ dựng chân đế và cột trụ ở những khối tường tiếp giáp với sàn để tối ưu số lượng mesh
          const touchesFloor = isFloorTile(r - 1, c) || isFloorTile(r + 1, c) || isFloorTile(r, c - 1) || isFloorTile(r, c + 1);
          if (touchesFloor) {
            const baseMesh = new THREE.Mesh(wallBaseGeo, this.wallPlinthMat);
            baseMesh.position.set(posX, 0.11, posZ);
            baseMesh.castShadow = false;
            baseMesh.receiveShadow = true;
            this.scene.add(baseMesh);
            staticMeshes.push(baseMesh);

            // Cột đá gia cố ở các góc tường hướng ra phía phòng
            const corners = [
              [-1, -1],
              [1, -1],
              [-1, 1],
              [1, 1]
            ];
            for (const [dc, dr] of corners) {
              if (isFloorTile(r + dr, c) && isFloorTile(r, c + dc)) {
                const px = posX + dc * (ts * 0.46);
                const pz = posZ + dr * (ts * 0.46);
                const pil = new THREE.Mesh(pillarGeo, this.pillarMat);
                pil.position.set(px, 1.37, pz);
                pil.castShadow = true;
                pil.receiveShadow = true;
                this.scene.add(pil);
                staticMeshes.push(pil);

                // Nắp cột: tắt castShadow, giữ receiveShadow
                const pCap = new THREE.Mesh(pillarCapGeo, this.wallTopMat);
                pCap.position.set(px, 2.76, pz);
                pCap.castShadow = false;
                pCap.receiveShadow = true;
                this.scene.add(pCap);
                staticMeshes.push(pCap);
              }
            }
          }
        } else if (val === 4) {
          // Bẫy chông sắt (Spike Trap)
          this.createSpikeTrap(posX, posZ);
        } else if (val === 5) {
          // Rương kho báu
          this.createChest(posX, posZ);
        } else if (val === 6) {
          // Chìa khóa vàng
          this.createKey(posX, posZ);
        } else if (val === 7) {
          // Cổng thoát màn (Portal)
          this.createExitPortal(posX, posZ);
        } else if (val === 8) {
          // Skeleton spawn
          this.enemySpawns.push({ type: 'skeleton', x: posX, z: posZ });
        } else if (val === 9) {
          // Slime spawn
          this.enemySpawns.push({ type: 'slime', x: posX, z: posZ });
        }
      }
    }

    // Vòng cổ ngữ triệu hồi tại điểm xuất phát của Hiệp sĩ
    const spawnSigilTex = getRuneCircleTexture('#ffd700');
    const spawnSigil = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffd700,
        map: spawnSigilTex || null,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    spawnSigil.rotation.x = -Math.PI / 2;
    spawnSigil.position.set(this.playerSpawn.x, 0.015, this.playerSpawn.z);
    this.scene.add(spawnSigil);

    // Đặt các ngọn đuốc gắn tường (tầng sinh ngẫu nhiên: luôn đúng 12 đuốc; tầng 1: 12 vị trí cố định)
    if (this.hasCustomGrid) {
      for (const t of this.pickTorchSpots(12)) this.createTorch(t.x, t.z, 0);
    } else {
      this.createTorch(2 * this.tileSize, 1 * this.tileSize + 1.15, 0);
      this.createTorch(3 * this.tileSize, 3 * this.tileSize + 1.15, 0);
      this.createTorch(6 * this.tileSize, 1 * this.tileSize + 1.15, 0);
      this.createTorch(6 * this.tileSize, 3 * this.tileSize + 1.15, 0);
      this.createTorch(10 * this.tileSize, 1 * this.tileSize + 1.15, 0);
      this.createTorch(13 * this.tileSize, 1 * this.tileSize + 1.15, 0);
      this.createTorch(4 * this.tileSize, 5 * this.tileSize + 1.15, 0);
      this.createTorch(8 * this.tileSize, 5 * this.tileSize + 1.15, 0);
      this.createTorch(12 * this.tileSize, 5 * this.tileSize + 1.15, 0);
      this.createTorch(3 * this.tileSize, 8 * this.tileSize + 1.15, 0);
      this.createTorch(9 * this.tileSize, 8 * this.tileSize + 1.15, 0);
      this.createTorch(13 * this.tileSize, 8 * this.tileSize + 1.15, 0);
    }

    // Gộp các mesh kiến trúc tĩnh theo từng material để giảm mạnh số lượt vẽ (draw calls) và pass bóng
    if (this.mergeStatic) {
      this.mergeStaticGeometry(staticMeshes, baseGeos);
    }
  }

  mergeStaticGeometry(staticMeshes, baseGeos) {
    if (!staticMeshes || staticMeshes.length === 0) return;
    this.scene.updateMatrixWorld(true);

    const groups = new Map();
    for (const m of staticMeshes) {
      const mat = m.material;
      let g = groups.get(mat);
      if (!g) {
        g = {
          material: mat,
          castShadow: !!m.castShadow,
          receiveShadow: !!m.receiveShadow,
          geos: [],
          meshes: []
        };
        groups.set(mat, g);
      }
      const cloned = m.geometry.clone();
      cloned.applyMatrix4(m.matrixWorld);
      g.geos.push(cloned);
      g.meshes.push(m);
    }

    for (const g of groups.values()) {
      const mergedGeo = mergeGeometries(g.geos, false);
      for (const tempGeo of g.geos) tempGeo.dispose();
      for (const oldMesh of g.meshes) this.scene.remove(oldMesh);
      if (!mergedGeo) continue;
      const mergedMesh = new THREE.Mesh(mergedGeo, g.material);
      mergedMesh.castShadow = g.castShadow;
      mergedMesh.receiveShadow = g.receiveShadow;
      mergedMesh.updateMatrix();
      mergedMesh.matrixAutoUpdate = false;
      this.scene.add(mergedMesh);
      this.mergedMeshes.push(mergedMesh);
    }

    // Giải phóng các geometry mẫu ban đầu vì các mesh lẻ đã được thay bằng mesh gộp
    if (Array.isArray(baseGeos)) {
      for (const bg of baseGeos) {
        if (bg && bg.dispose) bg.dispose();
      }
    }
  }

  // Chọn `count` vị trí đuốc: ô sàn kề tường rải đều; thiếu thì lấy ô sàn bất kỳ (xác định, không ngẫu nhiên)
  pickTorchSpots(count) {
    const ts = this.tileSize;
    const wallAt = (r, c) => r < 0 || r >= this.rows || c < 0 || c >= this.cols || this.grid[r][c] === 1;
    const edge = [];
    const anyFloor = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.grid[r][c] === 1) continue;
        anyFloor.push({ x: c * ts, z: r * ts });
        // Ưu tiên tường phía Bắc/Nam/Tây/Đông (đặt sát mép tường như đuốc gốc)
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        for (const [dr, dc] of dirs) {
          if (wallAt(r + dr, c + dc)) {
            edge.push({ x: c * ts + dc * 1.15, z: r * ts + dr * 1.15 });
            break;
          }
        }
      }
    }
    const picks = [];
    const take = (list, n) => {
      if (list.length === 0 || n <= 0) return;
      const step = list.length / n;
      for (let i = 0; i < n; i++) picks.push(list[Math.min(list.length - 1, Math.floor(i * step + step / 2))]);
    };
    if (edge.length >= count) {
      take(edge, count);
    } else {
      take(edge, edge.length);
      take(anyFloor, count - edge.length);
    }
    // Phòng hờ map quá nhỏ: lặp lại điểm đầu để vẫn đủ số lượng
    while (picks.length < count && picks.length > 0) picks.push(picks[picks.length % Math.max(1, picks.length)]);
    return picks;
  }

  createTorch(x, z, rotY = 0) {
    const group = new THREE.Group();
    group.position.set(x, 1.45, z);
    group.rotation.y = rotY;

    // Chân đế sắt rèn + thân đuốc gỗ + chén lửa kim loại
    const sconceRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.08, 0.08, 8),
      this.ironMat
    );
    sconceRing.position.y = 0.02;
    group.add(sconceRing);

    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.035, 0.42, 7),
      this.woodMat
    );
    handle.position.y = -0.14;
    group.add(handle);

    const baseKnob = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 6, 6),
      this.goldMat
    );
    baseKnob.position.y = -0.35;
    group.add(baseKnob);

    // Ngọn lửa 2 lớp (lõi trắng vàng nóng rực + vỏ lửa cam đỏ)
    const flameOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 0.34, 7),
      new THREE.MeshBasicMaterial({
        color: 0xff7711,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    flameOuter.position.y = 0.21;
    group.add(flameOuter);

    const flameCore = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.22, 6),
      new THREE.MeshBasicMaterial({
        color: 0xfff3aa,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    flameCore.position.y = 0.18;
    group.add(flameCore);

    // Đốm hào quang mềm quanh ngọn lửa
    const glowTex = getSoftGlowTexture();
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.65, 0.65),
      new THREE.MeshBasicMaterial({
        color: 0xff9922,
        map: glowTex || null,
        transparent: true,
        opacity: glowTex ? 0.55 : 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    halo.position.y = 0.22;
    group.add(halo);

    // Ánh sáng động (PointLight) đổ bóng ấm áp rực rỡ
    const light = new THREE.PointLight(0xffa838, 4.4, 13.5, 1.3);
    light.position.y = 0.22;
    light.castShadow = this.torchShadows !== '0';
    light.shadow.bias = -0.002;
    light.shadow.autoUpdate = true;
    light.shadow.needsUpdate = true;
    group.add(light);

    this.scene.add(group);
    this.torches.push({
      group,
      light,
      flameOuter,
      flameCore,
      halo,
      phase: this.torches.length * 1.37,
      baseIntensity: 4.4
    });
  }

  createSpikeTrap(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    // Đế bẫy sắt rèn có gờ viền cảnh báo
    const outerFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.72, 0.04, 1.72),
      this.ironMat
    );
    outerFrame.position.y = 0.02;
    outerFrame.receiveShadow = true;
    group.add(outerFrame);

    const innerPlate = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.055, 1.48),
      new THREE.MeshStandardMaterial({ color: 0x1b1e26, metalness: 0.85, roughness: 0.45 })
    );
    innerPlate.position.y = 0.025;
    innerPlate.receiveShadow = true;
    group.add(innerPlate);

    // Đinh tán ở 4 góc bẫy
    const rivetGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.07, 6);
    for (const [rx, rz] of [[-0.72, -0.72], [0.72, -0.72], [-0.72, 0.72], [0.72, 0.72]]) {
      const rivet = new THREE.Mesh(rivetGeo, this.goldMat);
      rivet.position.set(rx, 0.035, rz);
      group.add(rivet);
    }

    // 9 Đầu chông sắt nhọn + lỗ âm sàn
    const spikes = [];
    const holeGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.062, 8);
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x090b10 });
    const spikeGeo = new THREE.ConeGeometry(0.085, 0.64, 6);
    const spikeMat = new THREE.MeshStandardMaterial({
      color: 0xd0d8e8,
      metalness: 0.92,
      roughness: 0.18,
      emissive: 0x220505,
      emissiveIntensity: 0.25
    });

    for (let ix = -0.45; ix <= 0.45; ix += 0.45) {
      for (let iz = -0.45; iz <= 0.45; iz += 0.45) {
        const hole = new THREE.Mesh(holeGeo, holeMat);
        hole.position.set(ix, 0.03, iz);
        group.add(hole);

        const spike = new THREE.Mesh(spikeGeo, spikeMat);
        spike.position.set(ix, -0.3, iz);
        spike.castShadow = true;
        group.add(spike);
        spikes.push(spike);
      }
    }

    this.scene.add(group);
    this.traps.push({
      group,
      spikes,
      timer: Math.random() * 2,
      isTriggered: false,
      cycle: 2.4, // Chu kỳ 2.4 giây nhô lên 1 lần
      x,
      z,
      radius: 0.9
    });
  }

  createChest(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    // Đế đá kê rương
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.06, 0.72),
      this.wallPlinthMat
    );
    plinth.position.y = 0.03;
    plinth.receiveShadow = true;
    group.add(plinth);

    // Thân rương gỗ sồi
    const baseGeo = new THREE.BoxGeometry(0.82, 0.44, 0.56);
    const base = new THREE.Mesh(baseGeo, this.woodMat);
    base.position.y = 0.26;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Đai vàng ngang và đai dọc gia cố thân rương
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.09, 0.59), this.goldMat);
    trim.position.y = 0.26;
    group.add(trim);

    for (const sx of [-0.32, 0.32]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.6), this.goldMat);
      strap.position.set(sx, 0.26, 0);
      group.add(strap);
    }

    // Kho báu vàng phát sáng bên trong lòng rương (lộ ra khi mở nắp)
    const innerGold = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.12, 0.44),
      this.goldMat
    );
    innerGold.position.y = 0.44;
    group.add(innerGold);

    // Nắp rương vòm (Có thể mở nắp quay quanh bản lề sau)
    this.lidGroup = new THREE.Group();
    this.lidGroup.position.set(0, 0.48, -0.28);

    const lidGeo = new THREE.BoxGeometry(0.84, 0.18, 0.58);
    const lid = new THREE.Mesh(lidGeo, this.woodMat);
    lid.position.set(0, 0.09, 0.28);
    lid.castShadow = true;
    this.lidGroup.add(lid);

    const lidTopArch = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.46), this.woodMat);
    lidTopArch.position.set(0, 0.2, 0.28);
    lidTopArch.castShadow = true;
    this.lidGroup.add(lidTopArch);

    for (const sx of [-0.32, 0.32]) {
      const lidStrap = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.24, 0.6), this.goldMat);
      lidStrap.position.set(sx, 0.11, 0.28);
      this.lidGroup.add(lidStrap);
    }

    // Ổ khóa vàng chạm ngọc
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.08), this.goldMat);
    lock.position.set(0, 0.05, 0.57);
    this.lidGroup.add(lock);

    const lockGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), this.gemMat);
    lockGem.position.set(0, 0.06, 0.61);
    this.lidGroup.add(lockGem);

    group.add(this.lidGroup);
    this.scene.add(group);

    this.chests.push({
      group,
      lidGroup: this.lidGroup,
      isOpen: false,
      x,
      z,
      radius: 1.2
    });
  }

  createKey(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0.8, z);

    // Chuôi chìa khóa vương miện vàng
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.042, 8, 16),
      this.goldMat
    );
    group.add(ring);

    // Viên ngọc lục bảo giữa chuôi chìa khóa
    const coreGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075, 0),
      this.gemMat
    );
    group.add(coreGem);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.06, 8),
      this.goldMat
    );
    collar.position.y = -0.16;
    group.add(collar);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.38, 8),
      this.goldMat
    );
    shaft.position.y = -0.22;
    group.add(shaft);

    const teeth1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.06, 0.13),
      this.goldMat
    );
    teeth1.position.set(0, -0.28, 0.06);
    group.add(teeth1);

    const teeth2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.07, 0.09),
      this.goldMat
    );
    teeth2.position.set(0, -0.37, 0.045);
    group.add(teeth2);

    // Hào quang vàng nhạt
    const keyLight = new THREE.PointLight(0xffdd44, 1.4, 3.8);
    group.add(keyLight);

    this.scene.add(group);
    this.keys.push({
      group,
      collected: false,
      x,
      z,
      radius: 1.0
    });
  }

  createExitPortal(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    // Bệ đá cổ ngữ dưới chân cổng
    const archMat = new THREE.MeshStandardMaterial({
      color: 0x2c3240,
      roughness: 0.68,
      metalness: 0.22
    });
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0x00d9ff,
      emissive: 0x00aaff,
      emissiveIntensity: 1.1,
      roughness: 0.2
    });

    const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.6, 0.12, 12), archMat);
    dais.position.y = 0.06;
    dais.receiveShadow = true;
    group.add(dais);

    // Vòng cổ ngữ ma thuật xoay dưới chân cổng
    const runeTex = getRuneCircleTexture('#00d9ff');
    const floorSigil = new THREE.Mesh(
      new THREE.CircleGeometry(1.38, 32),
      new THREE.MeshBasicMaterial({
        color: 0x00ccff,
        map: runeTex || null,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    floorSigil.rotation.x = -Math.PI / 2;
    floorSigil.position.y = 0.13;
    group.add(floorSigil);

    // Hai trụ cổng đá khắc rãnh cổ ngữ phát sáng
    for (const sx of [-1.02, 1.02]) {
      const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 0.56), archMat);
      pBase.position.set(sx, 0.22, 0);
      pBase.castShadow = true;
      group.add(pBase);

      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.5, 0.44), archMat);
      pillar.position.set(sx, 1.38, 0);
      pillar.castShadow = true;
      group.add(pillar);

      const pCap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.22, 0.54), archMat);
      pCap.position.set(sx, 2.55, 0);
      group.add(pCap);

      // Dải cổ ngữ phát sáng dọc thân trụ
      const runeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.85, 0.46), runeMat);
      runeStrip.position.set(sx, 1.4, 0);
      group.add(runeStrip);
    }

    // Dầm ngang đỉnh cổng & Đá đỉnh vòm (Keystone)
    const topArch = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.38, 0.56), archMat);
    topArch.position.set(0, 2.75, 0);
    topArch.castShadow = true;
    group.add(topArch);

    const topCrown = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.16, 0.64), this.wallTopMat);
    topCrown.position.set(0, 3.0, 0);
    group.add(topCrown);

    const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), runeMat);
    keystone.position.set(0, 2.82, 0);
    group.add(keystone);

    // Vòng xoáy năng lượng ma thuật (Portal Vortex) — giữ tên thuộc tính portalPlane cho FloorSystem
    const vortexTex = getPortalVortexTexture();
    const portalGeo = new THREE.CircleGeometry(1.08, 32);
    const portalMat = new THREE.MeshBasicMaterial({
      color: 0x00aaff,
      map: vortexTex || null,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const portalPlane = new THREE.Mesh(portalGeo, portalMat);
    portalPlane.position.set(0, 1.42, 0);
    portalPlane.scale.set(0.88, 1.15, 1);
    group.add(portalPlane);

    // Vòng cổ ngữ thứ cấp xoay ngược chiều bên trong cổng
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.92, 28),
      new THREE.MeshBasicMaterial({
        color: 0x88eeff,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    innerRing.position.set(0, 1.42, 0.02);
    innerRing.scale.set(0.88, 1.15, 1);
    group.add(innerRing);

    // Ánh sáng xanh bí ẩn
    const portalLight = new THREE.PointLight(0x00bfff, 2.8, 6.5);
    portalLight.position.set(0, 1.4, 0.45);
    group.add(portalLight);

    this.scene.add(group);
    this.exitPortal = {
      group,
      portalPlane,
      innerRing,
      floorSigil,
      runeMat,
      portalLight,
      x,
      z,
      radius: 1.3
    };
  }

  // Kiểm tra va chạm vật lý giữa hình tròn và tường
  isWallAt(x, z, radius = 0.35) {
    const rSq = radius * radius;

    const minCol = Math.floor((x - radius) / this.tileSize);
    const maxCol = Math.ceil((x + radius) / this.tileSize);
    const minRow = Math.floor((z - radius) / this.tileSize);
    const maxRow = Math.ceil((z + radius) / this.tileSize);

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (r < 0 || r >= this.rows || c < 0 || c >= this.cols || this.grid[r][c] === 1) {
          const wallMinX = (c - 0.5) * this.tileSize;
          const wallMaxX = (c + 0.5) * this.tileSize;
          const wallMinZ = (r - 0.5) * this.tileSize;
          const wallMaxZ = (r + 0.5) * this.tileSize;

          const closestX = Math.max(wallMinX, Math.min(x, wallMaxX));
          const closestZ = Math.max(wallMinZ, Math.min(z, wallMaxZ));

          const distX = x - closestX;
          const distZ = z - closestZ;

          if (distX * distX + distZ * distZ < rSq) {
            return true;
          }
        }
      }
    }
    return false;
  }

  // Thuật toán trượt tường mượt mà (Continuous Sliding Collision Resolution)
  // Ngăn chặn hoàn toàn hiện tượng kẹt góc hoặc khựng di chuyển
  resolveMovement(currX, currZ, targetX, targetZ, radius = 0.35) {
    let newX = targetX;
    let newZ = targetZ;

    // 1. Giải quyết di chuyển trên trục X
    if (targetX !== currX) {
      const minCol = Math.floor((Math.min(currX, targetX) - radius) / this.tileSize) - 1;
      const maxCol = Math.ceil((Math.max(currX, targetX) + radius) / this.tileSize) + 1;
      const minRow = Math.floor((currZ - radius) / this.tileSize) - 1;
      const maxRow = Math.ceil((currZ + radius) / this.tileSize) + 1;

      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          const isWall = (r < 0 || r >= this.rows || c < 0 || c >= this.cols || this.grid[r][c] === 1);
          if (!isWall) continue;

          const wallMinX = (c - 0.5) * this.tileSize;
          const wallMaxX = (c + 0.5) * this.tileSize;
          const wallMinZ = (r - 0.5) * this.tileSize;
          const wallMaxZ = (r + 0.5) * this.tileSize;

          // Nếu vị trí Z của nhân vật nằm trong phạm vi tường
          if (currZ + radius * 0.95 > wallMinZ && currZ - radius * 0.95 < wallMaxZ) {
            if (targetX > currX) {
              // Đi sang phải, cản lại ở mép trái tường
              if (targetX + radius > wallMinX && currX + radius <= wallMinX + 0.25) {
                newX = Math.min(newX, wallMinX - radius);
              }
            } else if (targetX < currX) {
              // Đi sang trái, cản lại ở mép phải tường
              if (targetX - radius < wallMaxX && currX - radius >= wallMaxX - 0.25) {
                newX = Math.max(newX, wallMaxX + radius);
              }
            }
          }
        }
      }
    }

    // 2. Giải quyết di chuyển trên trục Z (sử dụng newX đã được trượt mượt mà)
    if (targetZ !== currZ) {
      const minCol = Math.floor((newX - radius) / this.tileSize) - 1;
      const maxCol = Math.ceil((newX + radius) / this.tileSize) + 1;
      const minRow = Math.floor((Math.min(currZ, targetZ) - radius) / this.tileSize) - 1;
      const maxRow = Math.ceil((Math.max(currZ, targetZ) + radius) / this.tileSize) + 1;

      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          const isWall = (r < 0 || r >= this.rows || c < 0 || c >= this.cols || this.grid[r][c] === 1);
          if (!isWall) continue;

          const wallMinX = (c - 0.5) * this.tileSize;
          const wallMaxX = (c + 0.5) * this.tileSize;
          const wallMinZ = (r - 0.5) * this.tileSize;
          const wallMaxZ = (r + 0.5) * this.tileSize;

          // Nếu vị trí X của nhân vật nằm trong phạm vi tường
          if (newX + radius * 0.95 > wallMinX && newX - radius * 0.95 < wallMaxX) {
            if (targetZ > currZ) {
              // Đi xuống dưới, cản lại ở mép trên tường
              if (targetZ + radius > wallMinZ && currZ + radius <= wallMinZ + 0.25) {
                newZ = Math.min(newZ, wallMinZ - radius);
              }
            } else if (targetZ < currZ) {
              // Đi lên trên, cản lại ở mép dưới tường
              if (targetZ - radius < wallMaxZ && currZ - radius >= wallMaxZ - 0.25) {
                newZ = Math.max(newZ, wallMaxZ + radius);
              }
            }
          }
        }
      }
    }

    // 3. Xử lý va chạm các góc nhọn bên ngoài (Corner Rolling)
    const checkMinCol = Math.floor((newX - radius) / this.tileSize) - 1;
    const checkMaxCol = Math.ceil((newX + radius) / this.tileSize) + 1;
    const checkMinRow = Math.floor((newZ - radius) / this.tileSize) - 1;
    const checkMaxRow = Math.ceil((newZ + radius) / this.tileSize) + 1;

    for (let r = checkMinRow; r <= checkMaxRow; r++) {
      for (let c = checkMinCol; c <= checkMaxCol; c++) {
        const isWall = (r < 0 || r >= this.rows || c < 0 || c >= this.cols || this.grid[r][c] === 1);
        if (!isWall) continue;

        const wallMinX = (c - 0.5) * this.tileSize;
        const wallMaxX = (c + 0.5) * this.tileSize;
        const wallMinZ = (r - 0.5) * this.tileSize;
        const wallMaxZ = (r + 0.5) * this.tileSize;

        const closestX = Math.max(wallMinX, Math.min(newX, wallMaxX));
        const closestZ = Math.max(wallMinZ, Math.min(newZ, wallMaxZ));

        const dx = newX - closestX;
        const dz = newZ - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius && distSq > 0.000001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          newX += (dx / dist) * push;
          newZ += (dz / dist) * push;
        }
      }
    }

    return { x: newX, z: newZ };
  }

  _initTorchTracking() {
    const count = this.torches.length;
    this._torchIndices = new Array(count);
    this._torchDistSq = new Float64Array(count);
    this._torchIsNear = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      this._torchIndices[i] = i;
      this._torchDistSq[i] = 0;
      this._torchIsNear[i] = 0;
    }
  }

  // Đổi chính sách bóng đuốc giữa trận (chỉ đổi cách cập nhật bóng, KHÔNG đổi light.castShadow / mapSize / số đèn)
  setTorchShadowPolicy({ mode, near, far } = {}) {
    let ts = mode || 'near';
    if (ts === 'near4') ts = 'near';
    this.torchShadows = ts;
    if (near !== undefined) this.shadowNear = Math.max(0, near);
    if (far !== undefined) this.shadowFar = Math.max(0, far);
    if (ts === 'near') {
      // Xếp hạng lại ngay ở khung sau và để các đuốc gần mới nhận needsUpdate
      this._rankTimer = 0.2;
      if (this._torchIsNear) this._torchIsNear.fill(0);
    }
  }

  update(delta, player) {
    this.animTime += delta;

    // Quản lý bản đồ bóng đuốc theo khoảng cách (chế độ 'near' mặc định)
    if (this.torchShadows === 'near' && player && player.mesh && this.torches.length > 0) {
      const count = this.torches.length;
      if (!this._torchIndices || this._torchIndices.length !== count) {
        this._initTorchTracking();
      }

      const N = Math.min(this.shadowNear, count);
      const farCount = count - N;

      this._rankTimer += delta;
      if (this._rankTimer >= 0.2) {
        this._rankTimer = 0;
        const px = player.mesh.position.x;
        const pz = player.mesh.position.z;

        for (let i = 0; i < count; i++) {
          const tPos = this.torches[i].group.position;
          const dx = tPos.x - px;
          const dz = tPos.z - pz;
          this._torchDistSq[i] = dx * dx + dz * dz;
        }

        _activeTorchDistSq = this._torchDistSq;
        this._torchIndices.sort(_compareTorchDist);
        _activeTorchDistSq = null;

        for (let i = 0; i < count; i++) {
          const idx = this._torchIndices[i];
          const torch = this.torches[idx];
          const sh = torch.light && torch.light.shadow;
          if (!sh) continue;

          const isNear = i < N;
          const wasNear = this._torchIsNear[idx] === 1;

          if (isNear) {
            sh.autoUpdate = true;
            if (!wasNear) {
              sh.needsUpdate = true;
            }
            this._torchIsNear[idx] = 1;
          } else {
            sh.autoUpdate = false;
            // Ở tầng mới / khung đầu, mọi đuốc xa cũng được vẽ ít nhất 1 lần
            if (!this._initialBakeDone) {
              sh.needsUpdate = true;
            }
            this._torchIsNear[idx] = 0;
          }
        }
        this._initialBakeDone = true;
      }

      // Mỗi K khung, làm mới bóng cho đúng 1 đuốc xa theo vòng tròn
      if (this.shadowFar > 0 && farCount > 0) {
        this._farFrameCount++;
        if (this._farFrameCount >= this.shadowFar) {
          this._farFrameCount = 0;
          const farSlot = N + (this._farRoundRobin % farCount);
          const farTorchIdx = this._torchIndices[farSlot];
          const farTorch = this.torches[farTorchIdx];
          if (farTorch && farTorch.light && farTorch.light.shadow) {
            farTorch.light.shadow.needsUpdate = true;
          }
          this._farRoundRobin = (this._farRoundRobin + 1) % farCount;
        }
      }
    } else if (this.torchShadows === 'all') {
      for (let i = 0; i < this.torches.length; i++) {
        const sh = this.torches[i].light && this.torches[i].light.shadow;
        if (sh) sh.autoUpdate = true;
      }
    }

    // Hoạt ảnh ngọn đuốc lập lòe sống động
    for (const torch of this.torches) {
      const wave = Math.sin(this.animTime * 9.5 + torch.phase) * 0.2 + (Math.random() - 0.5) * 0.35;
      torch.light.intensity = torch.baseIntensity + wave;
      if (torch.flameOuter) {
        const sy = 1.0 + Math.sin(this.animTime * 14 + torch.phase) * 0.16;
        const sx = 1.0 - Math.sin(this.animTime * 14 + torch.phase) * 0.08;
        torch.flameOuter.scale.set(sx, sy, sx);
        torch.flameOuter.rotation.z = Math.sin(this.animTime * 7 + torch.phase) * 0.1;
      }
      if (torch.flameCore) {
        torch.flameCore.scale.y = 1.0 + Math.cos(this.animTime * 18 + torch.phase) * 0.15;
      }
      if (this.particles && this.particles.spawnTorchParticle) {
        this.particles.spawnTorchParticle(torch.group.position);
      }
    }

    // Hoạt ảnh bẫy chông nhô lên thụt xuống
    for (const trap of this.traps) {
      trap.timer += delta;
      const progress = (trap.timer % trap.cycle) / trap.cycle;

      if (progress > 0.65 && progress < 0.95) {
        // Nhô lên đâm sắc nhọn
        for (const spike of trap.spikes) {
          spike.position.y = 0.3;
        }
        if (!trap.isTriggered) {
          trap.isTriggered = true;
          // Chỉ phát âm thanh khi người chơi ở gần bẫy dưới 5.5 mét để tránh âm thanh lạ lặp liên tục
          if (player) {
            const dist = Math.hypot(player.mesh.position.x - trap.x, player.mesh.position.z - trap.z);
            if (dist < 5.5) {
              this.audio.playTrap();
            }
          }
        }

        // Kiểm tra gây sát thương cho người chơi
        if (player && !player.isDead) {
          const dx = player.mesh.position.x - trap.x;
          const dz = player.mesh.position.z - trap.z;
          if (Math.sqrt(dx * dx + dz * dz) < trap.radius) {
            player.takeDamage(20);
          }
        }
      } else {
        // Thụt xuống ẩn dưới sàn
        for (const spike of trap.spikes) {
          spike.position.y = -0.3;
        }
        trap.isTriggered = false;
      }
    }

    // Hoạt ảnh chìa khóa vàng xoay và lượn sóng
    for (const key of this.keys) {
      if (!key.collected) {
        key.group.rotation.y += delta * 2.2;
        key.group.position.y = 0.78 + Math.sin(this.animTime * 3.8) * 0.12;

        if (player && !player.isDead) {
          const dx = player.mesh.position.x - key.x;
          const dz = player.mesh.position.z - key.z;
          if (Math.sqrt(dx * dx + dz * dz) < key.radius) {
            key.collected = true;
            player.hasKey = true;
            // Ẩn chìa khoá nhưng GIỮ PointLight trong scene (tắt sáng): gỡ đèn làm đổi số đèn
            // -> Three.js biên dịch lại shader -> giật hình 1 nhịp lúc nhặt chìa khoá
            key.group.traverse((o) => {
              if (o.isLight) o.intensity = 0;
              else if (o.isMesh) o.visible = false;
            });
            this.audio.playKey();
            this.particles.spawnChestCoins(key.group.position, 12);
          }
        }
      }
    }

    // Tương tác rương kho báu khi lại gần
    for (const chest of this.chests) {
      if (!chest.isOpen && player && !player.isDead) {
        const dx = player.mesh.position.x - chest.x;
        const dz = player.mesh.position.z - chest.z;
        if (Math.sqrt(dx * dx + dz * dz) < chest.radius) {
          chest.isOpen = true;
          chest.lidGroup.rotation.x = -Math.PI * 0.45; // Mở nắp rương
          this.audio.playChest();
          this.particles.spawnChestCoins(chest.group.position, 22);
          player.coins += 50;
        }
      }
    }

    // Hoạt ảnh cổng thoát màn (Portal)
    if (this.exitPortal) {
      this.exitPortal.portalPlane.rotation.z += delta * 0.95;
      if (this.exitPortal.innerRing) {
        this.exitPortal.innerRing.rotation.z -= delta * 1.4;
      }
      if (this.exitPortal.floorSigil) {
        this.exitPortal.floorSigil.rotation.z += delta * 0.4;
      }
      // Đồng bộ sắc thái cổ ngữ theo màu portalPlane (đỏ khi bị Boss phong ấn, xanh khi mở)
      const pHex = this.exitPortal.portalPlane.material.color.getHex();
      if (this.exitPortal.runeMat && this.exitPortal.runeMat.emissive.getHex() !== pHex) {
        this.exitPortal.runeMat.color.setHex(pHex);
        this.exitPortal.runeMat.emissive.setHex(pHex);
        if (this.exitPortal.floorSigil) this.exitPortal.floorSigil.material.color.setHex(pHex);
        if (this.exitPortal.portalLight) this.exitPortal.portalLight.color.setHex(pHex);
      }
    }
  }
}
