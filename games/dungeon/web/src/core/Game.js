import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { AudioManager } from '../engine/AudioManager.js';
import { ParticleSystem } from '../engine/ParticleSystem.js';
import { getAllCachedTextures, getRuneCircleTexture, getTextureBuildTimeMs } from '../engine/ProceduralTextures.js';
import { Player } from '../entities/Player.js';
import { HUD } from '../ui/HUD.js';
import { parsePerfFlags } from '../ui/FpsMeter.js';
import { LiveEventBus } from '../live/LiveEventBus.js';
import { SpawnQueue } from '../live/SpawnQueue.js';
import { connectWebSocket } from '../live/WebSocketAdapter.js';
import { LiveSimulatorPanel } from '../ui/LiveSimulatorPanel.js';
import { loadConfig, CONFIG_KEY } from '../live/config.js';
import { Leaderboard } from '../live/Leaderboard.js';
import { createEcs } from './ecs.js';
import { initPhysics, PhysicsWorld } from '../physics/PhysicsWorld.js';
import { loadModels } from '../assets/ModelLibrary.js';
import { FlowField } from '../world/FlowField.js';
import { Enemy } from '../entities/Enemy.js';
import { createThunderHammer, createLongbow, createShuriken } from '../assets/weaponMeshes.js';
import { getStorage } from './storage.js';
import { GRAPHICS_KEY, loadGraphics, sanitizeGraphics, mergePerfFlags } from './graphicsSettings.js';
import { initKeys, initEvents, initMouseOrbit } from './input.js';
import { createLiveSystem } from '../systems/LiveSystem.js';
import { createSpawnSystem } from '../systems/SpawnSystem.js';
import { createEnemySystem } from '../systems/EnemySystem.js';
import { createProjectileSystem } from '../systems/ProjectileSystem.js';
import { createPlayerProjectileSystem } from '../systems/PlayerProjectileSystem.js';
import { createMeteorSystem } from '../systems/MeteorSystem.js';
import { createCombatSystem } from '../systems/CombatSystem.js';
import { createWorldFxSystem } from '../systems/WorldFxSystem.js';
import { createFloorSystem } from '../systems/FloorSystem.js';
import { createCleanupSystem } from '../systems/CleanupSystem.js';
import { createCameraSystem } from '../systems/CameraSystem.js';
import { createHudSystem } from '../systems/HudSystem.js';
import { createGameOverSystem } from '../systems/GameOverSystem.js';

// Trần pixel ratio theo "độ phân giải dựng hình": 0.75 vẽ thấp hơn màn hình, còn lại không vượt devicePixelRatio
export function effectivePixelRatio(renderScale) {
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  if (renderScale === 0.75) return 0.75;
  return Math.min(dpr, renderScale);
}

export class Game {
  // Tạo async để Phần B có thể await khởi tạo vật lý trước khi chạy
  static async create(fps = null) {
    const game = new Game();
    if (fps && fps.attachGame) fps.attachGame(game);
    await game.init();
    return game;
  }

  constructor() {
    this.container = document.getElementById('canvas-container');
    this.isGameEnded = false;
    this.hasShownPortalNotice = false;
    this.fps = null;
    this.perfFlags = parsePerfFlags();
    this.seenEnemyTypes = new Set();
    this.recordPerfEvent = (type, detail = '') => {
      if (this.fps && this.fps.recordEvent) this.fps.recordEvent(type, detail);
    };

    // ECS (miniplex): quái / đạn / thiên thạch / người chơi là entity trong world
    this.ecs = createEcs();

    // Tầng vô tận & trạng thái ván chơi
    this.floor = 1;
    this.kills = 0;
    this.surviveTime = 0;
    this.transition = null;   // { t, swapped, next } khi đang chuyển tầng
    this.floorBoss = null;
    this.mapRoot = null;
    this.activeCost = 0;
    this.bigEnemy = null;     // golem / rồng đang sống (SpawnSystem tính mỗi frame, HudSystem đọc)

    // Troll thế giới, rung camera, Nộ
    this.trollWorld = { darkness: 0 };
    this.darkLevel = 0;
    // Bật/tắt từng troll (Phần B sẽ nối với cấu hình); false = feed ghi "(đã tắt)" và không tác động
    this.trollEnabled = { darkness: true, invert: true, freeze: true, slow: true, meteor: true, bighead: true };
    this.shake = { t: 0, mag: 0 };
    this.bossMusicOn = false;

    // Cấu hình live (trang settings), bảng xếp hạng khán giả, chế độ OBS, kết nối WebSocket
    this.config = null;
    this.difficulty = 1;
    this.leaderboard = new Leaderboard();
    this.obsFromUrl = new URLSearchParams(window.location.search).get('obs') === '1';
    this.obsPortrait = false;
    this.wsUrl = null;
    this.wsConn = null;

    // Vật lý Rapier (null = dùng va chạm lưới cũ), adapter va chạm và flow field tìm đường (FloorSystem.buildMap gắn)
    this.physics = null;
    this.collision = null;
    this.nav = new FlowField();

    // Cầu nối cho AI quái (bắn đạn, triệu hồi, rung camera, tìm đường) — truyền vào Enemy.update.
    this.enemyEnv = {
      fireProjectile: (cfg) => this.systems.projectile.fireProjectile(cfg),
      summon: (mage, n) => this.systems.spawn.trySummon(mage, n),
      shake: (sec, mag) => this.systems.worldFx.addShake(sec, mag),
      nav: this.nav,
      los: (x0, z0, x1, z1) => this.systems.enemy.los(x0, z0, x1, z1)
    };

    // Cấu hình xoay camera tự do bằng chuột 360 độ (Orbit Camera)
    this.orbit = {
      angle: Math.PI * 0.25, // Góc xoay ngang quanh nhân vật
      pitch: 0.82,           // Góc cao (độ dốc nhìn từ trên xuống)
      distance: 17.5,        // Khoảng cách camera tới nhân vật
      isDragging: false,
      lastMouseX: 0,
      lastMouseY: 0,
      dragMoved: false,
      button: 0
    };

    // Bắn tia chuột xuống sàn để quay mặt nhân vật theo chuột
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.raycaster = new THREE.Raycaster();
    this.mouseCoords = new THREE.Vector2();
    this.mouseAimPoint = new THREE.Vector3();

    // Các system (mỗi system một file; gọi chéo qua game.systems.<tên>)
    this.systems = {
      live: createLiveSystem(this),
      spawn: createSpawnSystem(this),
      enemy: createEnemySystem(this),
      projectile: createProjectileSystem(this),
      playerProjectile: createPlayerProjectileSystem(this),
      meteor: createMeteorSystem(this),
      combat: createCombatSystem(this),
      worldFx: createWorldFxSystem(this),
      floor: createFloorSystem(this),
      cleanup: createCleanupSystem(this),
      camera: createCameraSystem(this),
      hud: createHudSystem(this),
      gameOver: createGameOverSystem(this)
    };
  }

  // Tương thích ngược: mảng Enemy hiện tại (CHỈ ĐỌC — thêm/xoá phải qua game.ecs)
  get enemies() {
    return this.ecs.enemies.entities.map((e) => e.enemy);
  }

  get projectiles() {
    return this.ecs.projectiles.entities.map((e) => e.projectile);
  }

  get meteors() {
    return this.ecs.meteors.entities.map((e) => e.meteor);
  }

  async init() {
    this.perfFlags = parsePerfFlags();
    // Cài đặt đồ hoạ hiệu lực (lưu theo máy + công tắc ?perf=1); phải có TRƯỚC initGameWorld() vì map tầng 1 dựng trong đó
    this.graphics = mergePerfFlags(loadGraphics(getStorage()), this.perfFlags);
    // Chốt lúc khởi động: tắt hẳn bóng đuốc cần tải lại vì đổi light.castShadow giữa trận làm biên dịch lại toàn bộ shader
    this.bootTorchOff = this.graphics.torchShadows === 0;
    const markBoot = (stage, ms) => {
      if (this.fps && this.fps.markBoot) this.fps.markBoot(stage, ms);
    };
    const tPhys0 = performance.now();
    const physPromise = initPhysics().then((r) => {
      markBoot('initPhysics', performance.now() - tPhys0);
      return r;
    });
    const tMod0 = performance.now();
    const modPromise = loadModels().then((m) => {
      markBoot('loadModels', performance.now() - tMod0);
      return m;
    });

    // Rapier (WASM) khởi tạo trước khi dựng map; lỗi -> null và dùng va chạm lưới cũ
    // Nạp model GLTF song song với vật lý (loadModels không bao giờ throw: lỗi -> dùng khối hộp)
    const [rapier, models] = await Promise.all([physPromise, modPromise]);
    this.models = models;
    if (rapier) {
      try {
        this.physics = new PhysicsWorld(rapier);
      } catch (err) {
        console.warn('[Vật lý] không tạo được PhysicsWorld, dùng va chạm lưới cũ:', err);
        this.physics = null;
      }
    }
    this.initThree();
    this.applyGraphics();
    this.initGameWorld();
    this.initHUD();
    this.initLive();
    initEvents(this);
    initMouseOrbit(this);
    const tWarm0 = performance.now();
    await this.prewarmShaders();
    markBoot('prewarmShaders', performance.now() - tWarm0);
    markBoot('textures', getTextureBuildTimeMs());
  }

  // Biên dịch sẵn shader + nạp sẵn lên GPU mọi loại quái / vũ khí / bảng tên / hạt / vùng cảnh báo / bloom / bóng đèn
  // ngay trong màn "Đang tải..." -> không còn khựng khi mới vào game hay khi một loại quái xuất hiện lần đầu giữa trận.
  // Các instance mồi được GIỮ LẠI ở dạng ẩn: Three.js giải phóng shader khi material cuối cùng dùng nó bị dispose.
  async prewarmShaders() {
    const markBoot = (stage, ms) => {
      if (this.fps && this.fps.markBoot) this.fps.markBoot(stage, ms);
    };
    try {
      const p = this.player.mesh.position;
      const cache = new THREE.Group();
      cache.name = 'shader-warm-cache';
      this.scene.add(cache);

      // 1. warm.enemies: tạo 9 quái mồi (slime, skeleton, archer, knight, mage, golem, dragon)
      const tEnemies0 = performance.now();
      this.warmEnemies = [];
      const variants = [['slime', false], ['slime', true], ['skeleton', false], ['skeleton', true], ['archer', false],
        ['knight', false], ['mage', false], ['golem', false], ['dragon', false]];
      for (const [type, elite] of variants) {
        // Có owner để dựng cả NameTag + HpBar; không đưa vào ECS nên không cập nhật / không tính ngân sách
        const e = new Enemy(this.scene, type, p.x, p.z + 3, this.audio, this.particles, { owner: 'warm', elite, models: this.models });
        this.warmEnemies.push(e);
      }
      markBoot('warm.enemies', performance.now() - tEnemies0);

      // 2. warm.objects: vùng cảnh báo, thiên thạch, đạn quái, vũ khí, hạt và hiệu ứng ẩn
      const tObjects0 = performance.now();
      // Vùng cảnh báo (thiên thạch / rồng) + thiên thạch dung nham + đạn quái: cùng kiểu material với lúc chơi
      const redSigilTex = getRuneCircleTexture('#ff3300');
      const warn = new THREE.Mesh(
        new THREE.CircleGeometry(1, 16),
        new THREE.MeshBasicMaterial({
          color: 0xff3300,
          map: redSigilTex || null,
          transparent: true,
          opacity: 0.35,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      warn.position.set(p.x, 0.07, p.z + 3);
      cache.add(warn);

      const warmMeteorRock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.4, 1),
        new THREE.MeshStandardMaterial({
          color: 0xff5511,
          emissive: 0xff4400,
          emissiveIntensity: 1.35,
          roughness: 0.4,
          flatShading: true
        })
      );
      warmMeteorRock.position.set(p.x + 0.5, 1, p.z + 3);
      cache.add(warmMeteorRock);

      const warmProj = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.2, 1),
        new THREE.MeshBasicMaterial({
          color: 0xcc44ff,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending
        })
      );
      warmProj.position.set(p.x - 0.5, 1, p.z + 3);
      cache.add(warmProj);

      // Vũ khí đợt 5: Búa / Cung / Phi tiêu dựng bằng code, mũi tên + phi tiêu bay (pool của hệ đạn), dao găm / ống tên KayKit.
      // Material dùng chung không bị dispose nên shader đã biên dịch được giữ lại; mồi chỉ cần hiện 1 khung rồi ẩn.
      const warmWeapons = [createThunderHammer(), createLongbow(), createShuriken()];
      const warmBullets = this.systems.playerProjectile.warmMeshes();
      warmBullets.forEach((m) => warmWeapons.push(m));
      for (const name of ['weapons/dagger', 'weapons/quiver']) {
        if (this.models && this.models.has(name)) {
          try { warmWeapons.push(this.models.instantiate(name).root); } catch (err) { /* bỏ qua: không ảnh hưởng gameplay */ }
        }
      }
      warmWeapons.forEach((o, i) => {
        o.position.set(p.x + (i - 3) * 0.6, 1, p.z + 3);
        cache.add(o);
      });
      // Hạt: tạo sẵn pool và đặt tạm vào khung nhìn
      const warmParticles = this.particles.prewarm ? this.particles.prewarm() : [];
      for (const m of warmParticles) {
        m.position.set(p.x, 1, p.z + 3);
        cache.add(m);
      }

      // Bật tạm các hiệu ứng ẩn trên người chơi (spinRing, shieldAura, iceBlock) để biên dịch luôn shader của chúng
      if (this.player.spinRing) this.player.spinRing.visible = true;
      if (this.player.shieldAura) this.player.shieldAura.visible = true;
      if (this.player.iceBlock) this.player.iceBlock.visible = true;
      markBoot('warm.objects', performance.now() - tObjects0);

      // 3. warm.initTexture: Nạp sẵn toàn bộ texture trong ProceduralTextures._cache lên GPU
      const tTex0 = performance.now();
      if (this.renderer && typeof this.renderer.initTexture === 'function') {
        for (const tex of getAllCachedTextures()) {
          if (tex) this.renderer.initTexture(tex);
        }
      }
      markBoot('warm.initTexture', performance.now() - tTex0);

      // 4. warm.compile: compileAsync shader với camera hướng người chơi
      const tCompile0 = performance.now();
      this.systems.camera.pre(1);
      if (typeof this.renderer.compileAsync === 'function') {
        await this.renderer.compileAsync(this.scene, this.camera);
      } else {
        this.renderer.compile(this.scene, this.camera);
      }
      markBoot('warm.compile', performance.now() - tCompile0);

      // 5. warm.frames: 3 khung render và composer (áp dụng ngay chế độ near từ đầu để giảm 66,7% pass bóng)
      const tFrames0 = performance.now();
      if (this.map && typeof this.map.update === 'function') {
        this.map.update(0.016, this.player);
      }
      for (let i = 0; i < 3; i++) {
        this.renderer.render(this.scene, this.camera);
        if (this.composer) this.composer.render();
      }
      markBoot('warm.frames', performance.now() - tFrames0);

      // 6. warm.cleanup: Ẩn mồi, hoàn trả pool hạt / đạn, vẽ 1 khung sạch sau khi ẩn
      const tCleanup0 = performance.now();
      if (this.player.spinRing) this.player.spinRing.visible = false;
      if (this.player.shieldAura) this.player.shieldAura.visible = false;
      if (this.player.iceBlock) this.player.iceBlock.visible = false;
      for (const e of this.warmEnemies) {
        e.mesh.visible = false;
        if (e.anim && e.anim.freeze) e.anim.freeze(true);
      }
      for (const m of warmParticles) cache.remove(m);
      warn.visible = false;
      warmMeteorRock.visible = false;
      warmProj.visible = false;
      this.systems.playerProjectile.returnWarmMeshes(warmBullets);
      for (const o of warmWeapons) o.visible = false;

      // Vẽ lại 1 khung sạch sau khi ẩn mồi để khung hình đầu tiên mở màn không lóe các vật thể mồi
      if (this.composer) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
      markBoot('warm.cleanup', performance.now() - tCleanup0);
    } catch (err) {
      console.warn('[Mượt] không biên dịch sẵn được shader (không ảnh hưởng gameplay):', err);
    }
  }

  initThree() {
    // 1. Scene & Sương mù hầm ngục huyền ảo (Linear Fog giữ tầm nhìn rõ ràng)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x111520);
    this.scene.fog = new THREE.Fog(0x111520, 22, 65);

    // 2. Camera góc nhìn Isometric 3D
    const aspect = window.innerWidth / window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 100);
    this.cameraOffset = new THREE.Vector3(10, 14, 10);

    // 3. Renderer chuẩn WebGL2 + Hậu kỳ Bloom điện ảnh
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(effectivePixelRatio(this.graphics.renderScale));
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;
    this.container.appendChild(this.renderer.domElement);

    // Khởi tạo Post-Processing (UnrealBloomPass chọn lọc cho đuốc, phép thuật, cổng thoát, tia lửa)
    this.composer = null;
    this.bloomPass = null;
    const bloomMode = this.graphics.bloom;
    // Luôn tạo composer (bật/tắt bloom tại chỗ bằng bloomPass.enabled, không tạo mới giữa trận)
    {
      try {
        const composer = new EffectComposer(this.renderer);
        composer.addPass(new RenderPass(this.scene, this.camera));
        const bw = bloomMode === 'half' ? Math.max(1, Math.floor(window.innerWidth / 2)) : window.innerWidth;
        const bh = bloomMode === 'half' ? Math.max(1, Math.floor(window.innerHeight / 2)) : window.innerHeight;
        const bloomPass = new UnrealBloomPass(
          new THREE.Vector2(bw, bh),
          0.34, // strength vừa phải, giữ sắc nét chi tiết hầm ngục
          0.45, // radius
          0.82  // threshold: chỉ vùng emissive/sáng rực mới tỏa hào quang
        );
        bloomPass.enabled = bloomMode !== 'off';
        composer.addPass(bloomPass);
        composer.addPass(new OutputPass());
        this.composer = composer;
        this.bloomPass = bloomPass;
      } catch (err) {
        this.composer = null;
      }
    }

    // 4. Ánh sáng môi trường đa chiều (HemisphereLight + AmbientLight tương phản ấm/lạnh)
    const hemiLight = new THREE.HemisphereLight(0xb8d0ee, 0x483d32, 1.55);
    this.scene.add(hemiLight);
    this.hemiLight = hemiLight;

    const ambientLight = new THREE.AmbientLight(0x74849c, 0.85);
    this.scene.add(ambientLight);
    this.ambientLight = ambientLight;
    // Cường độ gốc để troll "Bóng Tối" nhân hệ số (chỉ đổi intensity/fog, không thêm/xoá đèn)
    this.lightBase = { hemi: 1.55, ambient: 0.85, moon: 1.85 };
    this.fogBase = { near: 22, far: 65 };

    // Ánh trăng luồn qua kẽ trần đá (Directional Light tăng chiều sâu đổ bóng)
    const moonLight = new THREE.DirectionalLight(0xd8ecff, 1.85);
    moonLight.position.set(20, 32, 20);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.width = 2048;
    moonLight.shadow.mapSize.height = 2048;
    moonLight.shadow.camera.near = 0.5;
    moonLight.shadow.camera.far = 70;
    const d = 25;
    moonLight.shadow.camera.left = -d;
    moonLight.shadow.camera.right = d;
    moonLight.shadow.camera.top = d;
    moonLight.shadow.camera.bottom = -d;
    moonLight.shadow.bias = -0.0005;
    this.scene.add(moonLight);
    this.moonLight = moonLight;
  }

  initGameWorld() {
    // 1. Audio Manager
    this.audio = new AudioManager();

    // 2. Particle System
    this.particles = new ParticleSystem(this.scene);

    // 3. Dungeon Map
    // mapRoot gom toàn bộ đối tượng của map để dọn gọn khi sang tầng mới
    const tMap0 = performance.now();
    this.systems.floor.buildMap(1);
    if (this.fps && this.fps.markBoot) this.fps.markBoot('buildMap', performance.now() - tMap0);

    // 4. Player
    this.player = new Player(this.scene, this.audio, this.particles);
    if (this.models) this.player.attachModel(this.models);
    this.player.onWeaponChange = (w) => {
      this.recordPerfEvent('weapon', w && w.id ? w.id : '');
    };
    // Vũ khí bắn xa: Player buông tay -> hệ đạn phóng mũi tên / phi tiêu theo hướng camera (có hỗ trợ ngắm)
    this.player.onFire = (w, cameraAngle) => this.systems.playerProjectile.fireFromPlayer(w, cameraAngle);
    this.player.mesh.position.set(this.map.playerSpawn.x, 0, this.map.playerSpawn.z);
    this.ecs.world.add({ player: this.player });

    // 5. Spawn Enemies
    this.systems.spawn.spawnEnemies();
  }

  floorHpMult() {
    return 1 + 0.12 * (this.floor - 1);
  }

  floorDamageMult() {
    return 1 + 0.06 * (this.floor - 1);
  }

  // Hệ số máu quái khán giả: theo tầng × độ khó cấu hình
  audienceHpMult() {
    return this.floorHpMult() * (this.difficulty || 1);
  }

  initHUD() {
    this.hud = new HUD(() => this.restartGame());
    this.hud.showMessage('Chào mừng hiệp sĩ! Hãy tìm Chìa Khóa Vàng để thoát khỏi hầm ngục!', 4000);

    // Nối callback còn thiếu của thanh vũ khí & nút Bot
    this.hud.onSelectWeapon = (t) => this.player.switchWeapon(t);
    this.hud.onToggleAutoBot = () => this.player.toggleAutoBot();
    this.hud.onOpenSettings = () => this.openSettings();
  }

  // Tương tác TikTok Live: bus sự kiện, hàng đợi quái, bảng giả lập, adapter WebSocket
  initLive() {
    this.liveBus = new LiveEventBus();
    this.spawnQueue = new SpawnQueue();
    this.livePaused = false;
    window.liveBus = this.liveBus;
    this.simPanel = new LiveSimulatorPanel(this.liveBus);

    this.liveBus.on((ev) => this.systems.live.handleLiveEvent(ev));

    // Cấu hình từ trang settings (localStorage): áp dụng ngay, và mỗi khi tab khác lưu (sự kiện storage)
    this.player.onDamaged = (amount, src) => {
      if (src && src.owner && amount > 0) this.leaderboard.recordDamage(src.owner, amount);
    };
    this.applyConfig(loadConfig(getStorage()));
    window.addEventListener('storage', (e) => {
      if (e.key === null || e.key === CONFIG_KEY) this.applyConfig(loadConfig(getStorage()));
      if (e.key === null || e.key === GRAPHICS_KEY) this.applyGraphics(loadGraphics(getStorage()));
    });

    // Phím F3 (mở cài đặt) và P (tạm dừng nhận quái)
    initKeys(this);
  }

  openSettings() {
    try {
      window.parent.postMessage({ dt: 'open-settings' }, '*');
    } catch (err) {
      console.warn('[Settings] không mở được trang cài đặt:', err);
    }
  }

  // Áp dụng cài đặt đồ hoạ (lúc khởi động và mỗi khi trang cài đặt lưu). g bỏ trống -> dùng this.graphics hiện có
  applyGraphics(g) {
    if (g) this.graphics = mergePerfFlags(sanitizeGraphics(g), this.perfFlags);
    const gr = this.graphics;
    if (this.renderer) {
      this.renderer.setPixelRatio(effectivePixelRatio(gr.renderScale));
      this.applyLayout(); // setSize cho renderer + composer, đặt lại độ phân giải bloom
    }
    if (this.bloomPass) this.bloomPass.enabled = gr.bloom !== 'off';
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('no-blur', !gr.hudBlur);
    }
    // Bóng đuốc: không bao giờ đổi light.castShadow giữa trận
    const wantOff = gr.torchShadows === 0;
    if (this.map && this.map.setTorchShadowPolicy) {
      if (this.bootTorchOff) {
        this.map.setTorchShadowPolicy({ mode: '0', near: 0, far: gr.farShadowRefresh });
      } else if (wantOff) {
        // Khởi động đang bật bóng mà chọn 0: không đuốc nào cập nhật mỗi khung, chỉ làm mới đuốc xa
        this.map.setTorchShadowPolicy({ mode: 'near', near: 0, far: gr.farShadowRefresh });
      } else {
        this.map.setTorchShadowPolicy({ mode: gr.torchMode, near: gr.shadowNear, far: gr.farShadowRefresh });
      }
    }
    if (wantOff !== this.bootTorchOff && this.hud && this.hud.showMessage) {
      this.hud.showMessage('Bật/tắt hẳn bóng đuốc cần tải lại game (F5)', 3000);
    }
    this.setEnemyShadows(gr.enemyShadows);
  }

  // Quái đổ bóng hay không: chỉ đổi castShadow của mesh quái (không đụng đèn nên không biên dịch lại shader)
  setEnemyShadows(on) {
    if (!this.ecs || !this.ecs.enemies) return;
    for (const ent of this.ecs.enemies.entities) this.applyEnemyShadow(ent.enemy || ent, on);
  }

  // Áp cài đặt bóng lên mesh của một con quái (SpawnSystem gọi ngay sau mỗi addEnemy)
  applyEnemyShadow(enemy, on) {
    const flag = on === undefined ? !this.graphics || this.graphics.enemyShadows : on;
    if (!enemy || !enemy.mesh || !enemy.mesh.traverse) return;
    enemy.mesh.traverse((o) => { if (o.isMesh) o.castShadow = flag; });
  }

  // Áp dụng cấu hình ngay (không cần tải lại trang)
  applyConfig(cfg) {
    this.config = cfg;
    this.spawnQueue.setLimits({ budget: cfg.budget, maxQueue: cfg.maxQueue });
    this.player.rageMax = cfg.rageMax;
    this.player.rage = Math.min(this.player.rage, cfg.rageMax);
    this.player.healCap = cfg.healCapPer10s;
    if (this.audio.setMasterVolume) this.audio.setMasterVolume(cfg.volume);
    this.trollEnabled = { ...cfg.trolls };
    this.difficulty = cfg.difficulty;

    const portrait = cfg.obs.portrait || this.obsFromUrl;
    if (portrait !== this.obsPortrait) {
      // Khung dọc nhìn hẹp hơn nên lùi camera xa hơn (người chơi vẫn chỉnh được bằng cuộn chuột)
      this.orbit.distance = portrait ? 21 : 17.5;
    }
    this.obsPortrait = portrait;
    this.obsOptions = { hideGuide: cfg.obs.hideGuide, bigHud: cfg.obs.bigHud };
    this.applyLayout();
    this.syncLiveConnection();
  }

  // Kích thước vùng game: toàn cửa sổ, hoặc khung 9:16 căn giữa khi bật chế độ OBS
  applyLayout() {
    if (!this.renderer) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    let w = W;
    let h = H;
    let left = 0;
    if (this.obsPortrait) {
      h = H;
      w = Math.floor((H * 9) / 16);
      if (w > W) {
        w = W;
        h = Math.floor((W * 16) / 9);
      }
      left = Math.floor((W - w) / 2);
    }
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
      if (this.graphics && this.bloomPass && this.bloomPass.resolution) {
        if (this.graphics.bloom === 'half') {
          this.bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
        } else {
          this.bloomPass.resolution.set(w, h);
        }
      }
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const cs = this.container.style;
    if (this.obsPortrait) {
      cs.width = `${w}px`;
      cs.height = `${h}px`;
      cs.marginLeft = `${left}px`;
    } else {
      cs.width = '';
      cs.height = '';
      cs.marginLeft = '';
    }
    document.body.classList.toggle('obs-portrait', this.obsPortrait);
    if (this.hud) {
      this.hud.applyObs({
        portrait: this.obsPortrait,
        hideGuide: !!(this.obsOptions && this.obsOptions.hideGuide),
        bigHud: !!(this.obsOptions && this.obsOptions.bigHud),
        frame: { left, width: w, height: h }
      });
    }
  }

  // Tự kết nối cầu nối TikTok: ?live= ưu tiên hơn cấu hình live.autoConnect + live.wsUrl (chỉ ws:// / wss://)
  syncLiveConnection() {
    const q = new URLSearchParams(window.location.search).get('live');
    // Trong app, sự kiện LIVE luôn đến từ khung cha.
    const url = q || 'host';
    if (url === this.wsUrl) {
      // Cùng cầu nối: chỉ đổi ID kênh TikTok (nếu người chơi vừa nhập ID mới trong Cài đặt)
      this.sendLiveChannel();
      return;
    }
    if (this.wsConn) {
      this.wsConn.close();
      this.wsConn = null;
    }
    this.wsUrl = url;
    this.sentChannel = null;
    this.hud.setConnStatus(null);
    if (url) {
      this.wsConn = connectWebSocket(url, this.liveBus, (status, message) => {
        if (this.wsUrl !== url) return;
        // Vừa (tái) kết nối tới cầu nối -> gửi lại ID kênh đã lưu
        if (status === 'ws-open') this.sentChannel = null;
        if (status === 'ws-open' || status === 'idle') this.sendLiveChannel();
        this.hud.setConnStatus(status, message);
      });
    }
  }

  // Gửi ID kênh TikTok đã lưu cho cầu nối (chỉ khi có ID và khác lần gửi trước). Cầu nối tự bỏ qua nếu trùng kênh
  sendLiveChannel() {
    const channel = this.config && this.config.live ? this.config.live.channel : '';
    if (!channel || !this.wsConn || !this.wsConn.send) return;
    if (this.sentChannel === channel) return;
    if (this.wsConn.send({ type: 'setChannel', username: channel })) this.sentChannel = channel;
  }

  restartGame() {
    this.isGameEnded = false;
    this.player.hp = this.player.maxHp;
    this.player.coins = 0;
    this.player.hasKey = false;
    this.player.isDead = false;
    this.spawnQueue.clear();
    this.resetRunState();
    this.player.resetLiveState();
    this.player.mesh.rotation.set(0, 0, 0);
    this.player.mesh.position.set(this.map.playerSpawn.x, 0, this.map.playerSpawn.z);

    this.systems.spawn.spawnEnemies();
    this.hud.update(this.player);
    this.hud.showMessage('Hành trình bắt đầu lại!', 2000);
  }

  // Về tầng 1 với map gốc, xoá đạn / thiên thạch / troll thế giới / thống kê ván
  resetRunState() {
    this.floor = 1;
    this.kills = 0;
    this.surviveTime = 0;
    this.transition = null;
    this.floorBoss = null;
    this.hud.setFloorOverlay(null);
    this.systems.projectile.clearProjectiles();
    this.systems.playerProjectile.clearPlayerProjectiles();
    this.systems.meteor.clearMeteors();
    this.trollWorld.darkness = 0;
    this.systems.live.rageLog.clear();
    this.leaderboard.reset();
    this.systems.cleanup.clearAllEnemies();
    this.systems.combat.syncBossMusic();
    this.systems.floor.buildMap(1);
  }

  // Một khung hình (thứ tự system giữ đúng vòng animate cũ)
  update(delta) {
    const s = this.systems;
    const fps = this.fps;
    const mark = (name) => {
      if (fps) fps.mark(name);
    };
    if (this.renderer && this.renderer.info) this.renderer.info.reset();
    if (fps) fps.frameBegin();

    // 1. Cập nhật Player (di chuyển thông minh theo hướng nhìn camera và xoay theo hướng chuột)
    this.player.update(delta, this.map, this.orbit.angle);
    mark('player.update');

    // 2. Va chạm chiến đấu (chém + Lốc Kiếm) rồi chuyển tầng (mờ dần, đổi map giữa chừng)
    s.combat.update(delta);
    mark('combat');
    s.floor.update(delta);
    mark('floor');

    // 3. Quái / đạn / thiên thạch (đứng yên trong lúc chuyển tầng)
    if (!this.transition) {
      s.enemy.update(delta);
      mark('enemy');
      s.projectile.update(delta);
      mark('projectile');
      s.playerProjectile.update(delta);
      mark('playerProjectile');
      s.meteor.update(delta);
      mark('meteor');
      if (!this.isGameEnded) this.surviveTime += delta;
    } else {
      mark('enemy');
      mark('projectile');
      mark('playerProjectile');
      mark('meteor');
    }
    s.worldFx.update(delta);
    mark('worldFx');

    // 3b. Ngân sách quái live: thả quái từ hàng đợi & dọn quái đã chết
    s.spawn.update(delta);
    mark('spawn');
    s.cleanup.update(delta);
    mark('cleanup');

    // 4. Cập nhật Map (Bẫy, Rương, Đuốc, Chìa khóa)
    this.map.update(delta, this.player);
    mark('map.update');

    // 5. Cập nhật Particles
    this.particles.update(delta);
    mark('particles.update');

    // 6. Camera Orbit + rung
    s.camera.pre(delta);
    mark('camera.pre');

    // 7. Cập nhật HUD & Trạng thái Game
    s.hud.update(delta);
    mark('hud');

    // Kiểm tra Victory / Game Over
    if (!this.isGameEnded) {
      s.floor.checkExitPortal();
      s.gameOver.update(delta);
    }

    // 8. Render Scene (ưu tiên Post-Processing Bloom) rồi gỡ offset rung
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    mark('render');
    s.camera.post();
    if (fps) fps.frameEnd(this.renderer ? this.renderer.info : null);
  }
}
