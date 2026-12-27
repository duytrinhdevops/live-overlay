import * as THREE from 'three';
import { buildCastle } from './models/castle.js';
import { buildBush, buildFlowers, buildRock, buildTree } from './models/scenery.js';

const GRASS_MARGIN = 6;
const GRASS_COLORS = ['#6fd14a', '#82e05a', '#5cbf3e'];
const PATH_COLOR = '#b9b3a2';
const GROUT_COLOR = '#8c8672';
const RUNE_COLOR = '#3ddc84';
const CRYSTAL_LIT = '#4fd4ff';
const CRYSTAL_DARK = '#30343a';

// Băm chỉ số thành số 0..1 để bố cục cỏ và cảnh vật luôn xác định, không dùng Math.random.
function hash01(index, salt) {
  let value = Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 17, 0x85ebca6b);
  value ^= value >>> 15;
  value = Math.imul(value, 0x2c1b3c6d);
  value ^= value >>> 12;
  value = Math.imul(value, 0x297a2d39);
  value ^= value >>> 15;
  return (value >>> 0) / 4294967296;
}

// Dựng toàn bộ bản đồ Thủ thành bằng hình học tạo tại chỗ, không dùng asset ngoài.
export function createMapMesh(map) {
  const group = new THREE.Group();
  const disposables = [];

  const track = (resource) => {
    disposables.push(resource);
    return resource;
  };

  const { cols, rows, cell } = map;
  const halfCols = (cols - 1) / 2;
  const halfRows = (rows - 1) / 2;
  const toX = (col) => (col - halfCols) * cell;
  const toZ = (row) => (row - halfRows) * cell;
  const waypoints = map.waypoints;
  const first = waypoints[0];
  const last = waypoints[waypoints.length - 1];

  // Nền cỏ dạng lưới theo từng ô, mở rộng 6 ô mỗi phía để sân không trống.
  const grassCols = cols + GRASS_MARGIN * 2;
  const grassRows = rows + GRASS_MARGIN * 2;
  const grassCellCount = grassCols * grassRows;
  const grassPositions = new Float32Array(grassCellCount * 12);
  const grassNormals = new Float32Array(grassCellCount * 12);
  const grassColors = new Float32Array(grassCellCount * 12);
  const grassIndices = new Uint32Array(grassCellCount * 6);
  const grassPalette = GRASS_COLORS.map((hex) => new THREE.Color(hex));
  const halfCell = cell * 0.5;
  for (let localRow = 0; localRow < grassRows; localRow += 1) {
    for (let localCol = 0; localCol < grassCols; localCol += 1) {
      const col = localCol - GRASS_MARGIN;
      const row = localRow - GRASS_MARGIN;
      const cellId = localRow * grassCols + localCol;
      const baseColor = grassPalette[Math.floor(hash01(cellId, 11) * grassPalette.length) % grassPalette.length];
      const centerX = toX(col);
      const centerZ = toZ(row);
      const vertexBase = cellId * 4;
      for (let corner = 0; corner < 4; corner += 1) {
        const vertex = vertexBase + corner;
        grassPositions[vertex * 3] = corner >= 2 ? centerX + halfCell : centerX - halfCell;
        grassPositions[vertex * 3 + 1] = 0;
        grassPositions[vertex * 3 + 2] = corner === 1 || corner === 3 ? centerZ + halfCell : centerZ - halfCell;
        grassNormals[vertex * 3] = 0;
        grassNormals[vertex * 3 + 1] = 1;
        grassNormals[vertex * 3 + 2] = 0;
        const shade = 0.94 + hash01(cellId * 4 + corner, 31) * 0.12;
        grassColors[vertex * 3] = baseColor.r * shade;
        grassColors[vertex * 3 + 1] = baseColor.g * shade;
        grassColors[vertex * 3 + 2] = baseColor.b * shade;
      }
      const indexBase = cellId * 6;
      grassIndices[indexBase] = vertexBase;
      grassIndices[indexBase + 1] = vertexBase + 1;
      grassIndices[indexBase + 2] = vertexBase + 2;
      grassIndices[indexBase + 3] = vertexBase + 1;
      grassIndices[indexBase + 4] = vertexBase + 3;
      grassIndices[indexBase + 5] = vertexBase + 2;
    }
  }
  const grassGeometry = track(new THREE.BufferGeometry());
  grassGeometry.setAttribute('position', new THREE.BufferAttribute(grassPositions, 3));
  grassGeometry.setAttribute('normal', new THREE.BufferAttribute(grassNormals, 3));
  grassGeometry.setAttribute('color', new THREE.BufferAttribute(grassColors, 3));
  grassGeometry.setIndex(new THREE.BufferAttribute(grassIndices, 1));
  grassGeometry.computeBoundingBox();
  grassGeometry.computeBoundingSphere();
  const grassMaterial = track(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const grass = new THREE.Mesh(grassGeometry, grassMaterial);
  grass.name = 'grass';
  grass.userData.grass = true;
  group.add(grass);

  // Đếm trước số ô đường để tạo InstancedMesh đúng kích thước.
  let pathCount = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (map.isPath(col, row)) pathCount += 1;
    }
  }

  // Mỗi ô đường là một tấm đá dẹt dày 0.06, chừa viền cỏ quanh ô.
  const matrix = new THREE.Matrix4();
  const pathGeometry = track(new THREE.BoxGeometry(cell * 0.94, 0.06, cell * 0.94));
  const pathMaterial = track(new THREE.MeshLambertMaterial({ color: PATH_COLOR }));
  const pathMesh = track(new THREE.InstancedMesh(pathGeometry, pathMaterial, pathCount));
  pathMesh.name = 'path-slab';
  pathMesh.userData.path = true;
  const pathTone = new THREE.Color();
  let pathIndex = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (!map.isPath(col, row)) continue;
      matrix.makeTranslation(toX(col), 0.03, toZ(row));
      pathMesh.setMatrixAt(pathIndex, matrix);
      pathTone.setScalar(0.88 + hash01(pathIndex, 41) * 0.24);
      pathMesh.setColorAt(pathIndex, pathTone);
      pathIndex += 1;
    }
  }
  pathMesh.instanceMatrix.needsUpdate = true;
  if (pathMesh.instanceColor) pathMesh.instanceColor.needsUpdate = true;
  pathMesh.computeBoundingBox();
  group.add(pathMesh);

  // Khe gạch mảnh tối hơi nhô trên mặt đá để tách các phiến đá theo ô.
  const groutGeometry = track(new THREE.BoxGeometry(cell * 0.86, 0.012, cell * 0.045));
  const groutMaterial = track(new THREE.MeshLambertMaterial({ color: GROUT_COLOR }));
  const groutMesh = track(new THREE.InstancedMesh(groutGeometry, groutMaterial, pathCount * 2));
  groutMesh.name = 'path-grout';
  groutMesh.userData.grout = true;
  const horizontalRotation = new THREE.Quaternion();
  const verticalRotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const unitScale = new THREE.Vector3(1, 1, 1);
  const placement = new THREE.Vector3();
  let groutIndex = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (!map.isPath(col, row)) continue;
      placement.set(toX(col), 0.066, toZ(row));
      matrix.compose(placement, horizontalRotation, unitScale);
      groutMesh.setMatrixAt(groutIndex, matrix);
      groutIndex += 1;
      matrix.compose(placement, verticalRotation, unitScale);
      groutMesh.setMatrixAt(groutIndex, matrix);
      groutIndex += 1;
    }
  }
  groutMesh.instanceMatrix.needsUpdate = true;
  groutMesh.computeBoundingBox();
  group.add(groutMesh);

  // Ô đặt trụ: đĩa xanh mờ và vòng rune phát sáng, nằm sát đất để không lấn trụ.
  const runeRadius = cell * 0.34;
  const discGeometry = track(new THREE.CylinderGeometry(runeRadius, runeRadius, 0.045, 28));
  const runeDiscMaterial = track(new THREE.MeshBasicMaterial({
    color: RUNE_COLOR,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  }));
  const runeDiscMesh = track(new THREE.InstancedMesh(discGeometry, runeDiscMaterial, map.slots.length));
  runeDiscMesh.name = 'rune-disc';
  runeDiscMesh.userData.slot = true;
  const ringGeometry = track(new THREE.RingGeometry(cell * 0.36, cell * 0.43, 36));
  ringGeometry.rotateX(-Math.PI / 2);
  const runeRingMaterial = track(new THREE.MeshBasicMaterial({
    color: RUNE_COLOR,
    transparent: true,
    opacity: 0.77,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const runeRingMesh = track(new THREE.InstancedMesh(ringGeometry, runeRingMaterial, map.slots.length));
  runeRingMesh.name = 'rune-ring';
  runeRingMesh.userData.slot = true;
  for (let index = 0; index < map.slots.length; index += 1) {
    const slot = map.slots[index];
    matrix.makeTranslation(slot.x, 0.0275, slot.z);
    runeDiscMesh.setMatrixAt(index, matrix);
    matrix.makeTranslation(slot.x, 0.056, slot.z);
    runeRingMesh.setMatrixAt(index, matrix);
  }
  runeDiscMesh.instanceMatrix.needsUpdate = true;
  runeDiscMesh.computeBoundingBox();
  group.add(runeDiscMesh);
  runeRingMesh.instanceMatrix.needsUpdate = true;
  runeRingMesh.computeBoundingBox();
  group.add(runeRingMesh);

  // Cổng sinh quái ở đầu đường.
  const gateWidth = cell * 0.16;
  const gateHeight = cell * 1.0;
  const gateMaterial = track(new THREE.MeshLambertMaterial({ color: '#e63b3b' }));
  const pillarGeometry = track(new THREE.BoxGeometry(gateWidth, gateHeight, gateWidth));
  const gate = new THREE.Group();
  gate.name = 'spawn-gate';
  const pillarOffset = cell * 0.55;
  const leftPillar = new THREE.Mesh(pillarGeometry, gateMaterial);
  leftPillar.position.set(-pillarOffset, gateHeight / 2, 0);
  const rightPillar = new THREE.Mesh(pillarGeometry, gateMaterial);
  rightPillar.position.set(pillarOffset, gateHeight / 2, 0);
  const beamGeometry = track(new THREE.BoxGeometry(pillarOffset * 2 + gateWidth, gateWidth, gateWidth));
  const beam = new THREE.Mesh(beamGeometry, gateMaterial);
  beam.position.set(0, gateHeight + gateWidth / 2, 0);
  gate.add(leftPillar, rightPillar, beam);
  gate.position.set(toX(first[0]), 0, toZ(first[1]));
  if (waypoints.length > 1 && Math.abs(waypoints[1][0] - first[0]) > Math.abs(waypoints[1][1] - first[1])) {
    gate.rotation.y = Math.PI / 2;
  }
  group.add(gate);

  // Lâu đài ở cuối đường, xoay mặt cổng (+Z cục bộ) về phía đoạn đường đi vào.
  const castleGeometry = buildCastle();
  const castleBodyGeometry = track(castleGeometry.body);
  const castleCrystalGeometry = track(castleGeometry.crystal);
  const castleBodyMaterial = track(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const crystalMaterial = track(new THREE.MeshBasicMaterial({ color: CRYSTAL_LIT, vertexColors: true }));
  const castle = new THREE.Group();
  castle.name = 'base-castle';
  const castleBody = new THREE.Mesh(castleBodyGeometry, castleBodyMaterial);
  const crystal = new THREE.Mesh(castleCrystalGeometry, crystalMaterial);
  castle.add(castleBody, crystal);
  const castleScale = 1.5;
  const castleOffset = cell * 1.5;
  let outwardX = 0;
  let outwardZ = 1;
  if (waypoints.length > 1) {
    const previous = waypoints[waypoints.length - 2];
    const incomingX = toX(previous[0]) - toX(last[0]);
    const incomingZ = toZ(previous[1]) - toZ(last[1]);
    const incomingLength = Math.hypot(incomingX, incomingZ);
    if (incomingLength > 1e-6) {
      castle.rotation.y = Math.atan2(incomingX, incomingZ);
      outwardX = -incomingX / incomingLength;
      outwardZ = -incomingZ / incomingLength;
    }
  }
  // Dời lâu đài ra sau ô cuối 1.5 ô để bệ và bậc cổng không che ô đường cuối.
  const castleX = toX(last[0]) + outwardX * castleOffset;
  const castleZ = toZ(last[1]) + outwardZ * castleOffset;
  castle.position.set(castleX, 0, castleZ);
  castle.scale.setScalar(castleScale);
  group.add(castle);

  const crystalLitColor = new THREE.Color(CRYSTAL_LIT);
  const crystalDarkColor = new THREE.Color(CRYSTAL_DARK);
  let elapsed = 0;
  let baseRatio = 1;

  function applyCrystalGlow() {
    const wave = Math.sin(elapsed * 2.4);
    // Cosine giữ mốc 1 tại t=0 để màu khởi tạo đúng #4fd4ff.
    const brightness = 0.92 + 0.08 * Math.cos(elapsed * 2.4);
    crystalMaterial.color.copy(crystalDarkColor).lerp(crystalLitColor, baseRatio).multiplyScalar(brightness);
    crystal.scale.setScalar(1 + wave * 0.035 * baseRatio);
  }
  applyCrystalGlow();

  // Cảnh vật đặt theo ô: xác định vị trí/xoay/scale bằng băm chỉ số, không ngẫu nhiên.
  const reserved = new Uint8Array(cols * rows);
  for (const slot of map.slots) {
    if (slot.col >= 0 && slot.col < cols && slot.row >= 0 && slot.row < rows) {
      reserved[slot.row * cols + slot.col] = 1;
    }
  }
  // Chừa một ô quanh lâu đài để cây/đá không xuyên vào móng.
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      const col = last[0] + dc;
      const row = last[1] + dr;
      if (col >= 0 && col < cols && row >= 0 && row < rows) reserved[row * cols + col] = 1;
    }
  }

  const treeDefs = [0, 1, 2].map((variant) => ({
    kind: 'tree',
    variant,
    build: () => buildTree(variant),
    items: [],
  }));
  const rockDefs = [0, 1].map((variant) => ({
    kind: 'rock',
    variant,
    build: () => buildRock(variant),
    items: [],
  }));
  const flowersDefs = [{ kind: 'flowers', variant: 0, build: () => buildFlowers(), items: [] }];
  const bushDefs = [{ kind: 'bush', variant: 0, build: () => buildBush(), items: [] }];
  const sceneryByKind = { tree: treeDefs, rock: rockDefs, flowers: flowersDefs, bush: bushDefs };
  const sceneryDefs = [...treeDefs, ...rockDefs, ...flowersDefs, ...bushDefs];

  const addScenery = (kind, col, row, sequence, outer) => {
    const variants = sceneryByKind[kind];
    const target = variants[Math.floor(hash01(sequence, 301) * variants.length) % variants.length];
    const offsetX = (hash01(sequence, 302) - 0.5) * cell * 0.5;
    const offsetZ = (hash01(sequence, 303) - 0.5) * cell * 0.5;
    let scaleBase = 0.86;
    let scaleRange = 0.35;
    if (kind === 'tree') {
      scaleBase = outer ? 0.82 : 0.62;
      scaleRange = outer ? 0.42 : 0.28;
    } else if (kind === 'rock') {
      scaleBase = 0.68;
      scaleRange = 0.34;
    } else if (kind === 'bush') {
      scaleBase = 0.82;
      scaleRange = 0.34;
    }
    target.items.push({
      x: toX(col) + offsetX,
      z: toZ(row) + offsetZ,
      rotation: hash01(sequence, 305) * Math.PI * 2,
      scale: scaleBase + hash01(sequence, 304) * scaleRange,
    });
  };

  for (let row = -GRASS_MARGIN; row < rows + GRASS_MARGIN; row += 1) {
    for (let col = -GRASS_MARGIN; col < cols + GRASS_MARGIN; col += 1) {
      const sequence = (row + GRASS_MARGIN) * grassCols + (col + GRASS_MARGIN) + 1;
      const inside = col >= 0 && col < cols && row >= 0 && row < rows;
      if (!inside) {
        if (Math.hypot(toX(col) - castleX, toZ(row) - castleZ) < cell * 2.6) continue;
        const roll = hash01(sequence, 401);
        if (roll < 0.38) addScenery('tree', col, row, sequence, true);
        else if (roll < 0.52) addScenery('bush', col, row, sequence, true);
        else if (roll < 0.60) addScenery('rock', col, row, sequence, true);
        else if (roll < 0.72) addScenery('flowers', col, row, sequence, true);
        continue;
      }
      if (map.isPath(col, row) || reserved[row * cols + col] === 1) continue;
      const roll = hash01(sequence, 402);
      if (roll < 0.06) addScenery('tree', col, row, sequence, false);
      else if (roll < 0.16) addScenery('bush', col, row, sequence, false);
      else if (roll < 0.23) addScenery('rock', col, row, sequence, false);
      else if (roll < 0.34) addScenery('flowers', col, row, sequence, false);
    }
  }

  const sceneryMaterial = track(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const sceneryPosition = new THREE.Vector3();
  const sceneryScale = new THREE.Vector3();
  const sceneryRotation = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);
  for (const definition of sceneryDefs) {
    const geometry = track(definition.build());
    const mesh = track(new THREE.InstancedMesh(geometry, sceneryMaterial, definition.items.length));
    mesh.name = `scenery-${definition.kind}-${definition.variant}`;
    mesh.userData.scenery = true;
    mesh.userData.sceneryKind = definition.kind;
    mesh.userData.sceneryVariant = definition.variant;
    for (let index = 0; index < definition.items.length; index += 1) {
      const item = definition.items[index];
      sceneryPosition.set(item.x, 0, item.z);
      sceneryRotation.setFromAxisAngle(yAxis, item.rotation);
      sceneryScale.setScalar(item.scale);
      matrix.compose(sceneryPosition, sceneryRotation, sceneryScale);
      mesh.setMatrixAt(index, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    group.add(mesh);
  }

  function setBaseRatio(ratio) {
    const value = Number.isFinite(ratio) ? ratio : 0;
    baseRatio = Math.min(1, Math.max(0, value));
    applyCrystalGlow();
  }

  function update(timeSeconds) {
    elapsed = Number.isFinite(timeSeconds) ? timeSeconds : 0;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.4);
    runeDiscMaterial.opacity = 0.18 + pulse * 0.14;
    runeRingMaterial.opacity = 0.62 + pulse * 0.30;
    applyCrystalGlow();
  }

  return {
    group,
    setBaseRatio,
    update,
    dispose() {
      group.clear();
      for (const resource of disposables) {
        if (resource && typeof resource.dispose === 'function') resource.dispose();
      }
      disposables.length = 0;
    },
  };
}
