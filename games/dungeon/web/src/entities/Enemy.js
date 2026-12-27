import * as THREE from 'three';
import { createNameTag, createHpBar } from '../ui/NameTag.js';
import { TYPE_LABEL } from '../live/giftRules.js';
import { AnimController } from '../anim/AnimController.js';
import { ENEMY_MODEL_SPECS, ANIM_DURATIONS } from '../assets/modelSpecs.js';
import { findBone, cloneInstanceMaterials } from '../assets/modelUtils.js';
import { getRuneCircleTexture } from '../engine/ProceduralTextures.js';

/**
 * Enemy - Quái vật Skeleton & Dungeon Slime với AI tuần tra & đuổi người chơi
 */
export class Enemy {
  constructor(scene, type = 'skeleton', x = 0, z = 0, audioManager, particleSystem, options = {}) {
    this.scene = scene;
    this.type = type;
    this.audio = audioManager;
    this.particles = particleSystem;

    // Tuỳ chọn cho quái do khán giả thả (quái map gọi 6 tham số vẫn y hệt cũ)
    // hpMult / damageMult: hệ số theo tầng & độ khó (mặc định 1 = như cũ)
    // models: ModelLibrary (tuỳ chọn) — có model GLTF thì thay khối hộp, không có thì giữ khối hộp như cũ
    const { owner = null, elite = false, aggroAll = false, cost = 0, hpMult = 1, damageMult = 1, models = null } = options || {};
    this.owner = owner;
    this.damageMult = damageMult;
    this.elite = elite;
    this.cost = cost;
    this.nameTag = null;
    this.hpBar = null;

    this.mesh = new THREE.Group();
    this.mesh.position.set(x, 0, z);

    // Chỉ số quái vật
    if (type === 'skeleton') {
      this.hp = 60;
      this.maxHp = 60;
      this.speed = 2.8;
      this.damage = 15;
      this.aggroRange = 8.5;
      this.attackRange = 1.35;
      this.attackCooldown = 1.2;
      this.radius = 0.45;
    } else if (type === 'golem') {
      // Golem đá (mini-boss từ quà lớn)
      this.hp = 600;
      this.maxHp = 600;
      this.speed = 1.6;
      this.damage = 30;
      this.aggroRange = 999;
      this.attackRange = 1.9;
      this.attackCooldown = 2.0;
      this.radius = 0.9;
    } else if (type === 'archer') {
      // Cung thủ Xương: giữ khoảng cách 6–9m, bắn tên mỗi 2s
      this.hp = 50;
      this.maxHp = 50;
      this.speed = 2.4;
      this.damage = 12;
      this.aggroRange = 12;
      this.attackRange = 0;
      this.attackCooldown = 2.0;
      this.radius = 0.45;
      this.shootTimer = 1.0 + Math.random();
    } else if (type === 'knight') {
      // Hiệp sĩ Đen: chậm, khiên trước mặt giảm 80% đòn chính diện
      this.hp = 220;
      this.maxHp = 220;
      this.speed = 1.4;
      this.damage = 25;
      this.aggroRange = 8;
      this.attackRange = 1.6;
      this.attackCooldown = 1.8;
      this.radius = 0.55;
    } else if (type === 'mage') {
      // Pháp sư Bóng Tối: dịch chuyển, bắn cầu phép, triệu hồi slime
      this.hp = 160;
      this.maxHp = 160;
      this.speed = 2.0;
      this.damage = 18;
      this.aggroRange = 14;
      this.attackRange = 0;
      this.attackCooldown = 2.5;
      this.radius = 0.5;
      this.shootTimer = 1.5 + Math.random();
      this.teleportTimer = 2 + Math.random() * 4;
      this.summonTimer = 5 + Math.random() * 3;
    } else if (type === 'dragon') {
      // Rồng Hầm Ngục (BOSS)
      this.hp = 3000;
      this.maxHp = 3000;
      this.speed = 2.0;
      this.damage = 35;
      this.aggroRange = 999;
      this.attackRange = 3;
      this.attackCooldown = 4;
      this.radius = 1.4;
      this.dragonState = 'chase';
      this.stateTimer = 0;
      this.skillTimer = 3;
      this.fireTick = 0;
      this.telegraph = null;
    } else {
      // Slime
      this.hp = 40;
      this.maxHp = 40;
      this.speed = 2.2;
      this.damage = 10;
      this.aggroRange = 7.0;
      this.attackRange = 1.2;
      this.attackCooldown = 1.4;
      this.radius = 0.5;
    }

    // Quái tinh anh: máu x2.5, sát thương x1.5
    if (elite) {
      this.maxHp = this.maxHp * 2.5;
      this.hp = this.maxHp;
      this.damage = this.damage * 1.5;
    }
    // Hệ số tầng / độ khó (nhân sau elite)
    if (hpMult !== 1) {
      this.maxHp = this.maxHp * hpMult;
      this.hp = this.maxHp;
    }
    if (damageMult !== 1) this.damage = this.damage * damageMult;
    if (aggroAll) this.aggroRange = 999;

    this.currentCooldown = 0;
    this.hurtTimer = 0;
    this.isDead = false;
    this.animCycle = Math.random() * 10;
    this.anim = null;          // AnimController (chỉ có khi gắn model GLTF)
    this.modelRoot = null;
    this.modelHeight = 0;
    this._ownMaterials = [];   // material đã clone per-instance (dispose được; geometry/texture của model thì KHÔNG)
    this.spawnTimer = 0;       // > 0: đang chạy hoạt ảnh xuất hiện, đứng yên & không tấn công
    this.removeAfter = 0;      // > 0: quái chết còn giữ mesh để chạy Death_A

    this.initMesh();

    // Tỉ lệ kích thước mesh (elite to hơn, golem rất to)
    this.meshScale = type === 'golem' ? 1.8 : (type === 'dragon' ? 1.6 : (elite ? 1.3 : 1.0));
    if (this.meshScale !== 1.0) this.mesh.scale.setScalar(this.meshScale);

    // Model GLTF + hoạt ảnh (nếu có); quái khán giả mới thả có hoạt ảnh Spawn_Ground và đứng yên trong spawnTimer
    this.attachModel(models);
    if (this.anim && this.owner) {
      this.spawnTimer = ANIM_DURATIONS.spawn;
      this.anim.playOnce('spawn', { duration: ANIM_DURATIONS.spawn });
    }

    this.scene.add(this.mesh);

    if (this.owner) this.initTags();
  }

  // Gắn model GLTF thay khối hộp (khối hộp chỉ bị ẩn, không xoá: leftLeg/rightArm... vẫn tồn tại cho code cũ)
  attachModel(lib) {
    if (!lib || !lib.has) return false;
    const spec = ENEMY_MODEL_SPECS[this.type === 'skeleton' && this.elite ? 'skeleton_elite' : this.type];
    if (!spec || !lib.has(spec.model)) return false;
    let inst;
    try {
      inst = lib.instantiate(spec.model);
    } catch (err) {
      console.warn('[Model] không dựng được model quái, dùng khối hộp:', err);
      return false;
    }
    // Tô màu biến thể (elite vàng, hiệp sĩ đen tím): clone material per-instance
    if (spec.tint) {
      const tint = new THREE.Color(spec.tint.color);
      for (const m of cloneInstanceMaterials(inst.root)) {
        this._ownMaterials.push(m);
        // Material "Glow" (mắt phát sáng) giữ nguyên màu & độ sáng gốc — tô màu sẽ làm mắt tối đi
        if (/glow/i.test(m.name || '')) continue;
        if (m.color) m.color.multiply(tint);
        if (m.emissive) {
          m.emissive.setHex(spec.tint.emissive);
          m.emissiveIntensity = spec.tint.emissiveIntensity;
        }
      }
    }
    // Vũ khí / khiên gắn vào xương tay (không thấy xương thì gắn vào hand.r, cuối cùng vào root)
    for (const [wname, boneName] of spec.weapons) {
      if (!lib.has(wname)) continue;
      try {
        const w = lib.instantiate(wname);
        const bone = findBone(inst.root, boneName) || findBone(inst.root, 'hand.r') || inst.root;
        bone.add(w.root);
      } catch (err) {
        console.warn('[Model] không gắn được vũ khí', wname, err);
      }
    }
    for (const ch of this.mesh.children) ch.visible = false;
    this.mesh.add(inst.root);
    this.modelRoot = inst.root;
    this.modelHeight = inst.height || 0;
    this.modelSpec = spec;
    this.anim = new AnimController(inst.root, inst.clips, spec.map);
    this.anim.setLocomotion(0);
    return true;
  }

  // Quái đang đi tiến/lùi: chạy hoạt ảnh locomotion theo bảng spec (không có model -> bỏ qua)
  animMove(kind) {
    if (this.anim) this.anim.setLocomotion(this.modelSpec.loco.speed, kind || this.modelSpec.loco.kind);
  }

  // Quái chết còn giữ mesh: chỉ chạy mixer + đếm ngược; hết giờ thì gỡ & dispose
  updateDeath(delta) {
    if (this.anim) this.anim.update(delta);
    if (this.removeAfter > 0) {
      this.removeAfter -= delta;
      if (this.removeAfter <= 0) {
        this.removeAfter = 0;
        this.dispose();
      }
    }
  }

  // Bảng tên @owner + thanh máu nhỏ trên đầu (chỉ dành cho quái khán giả thả)
  initTags() {
    const colors = {
      slime: '#9dffb0', skeleton: '#ffffff', golem: '#ffab40',
      archer: '#c8e6ff', knight: '#b0a8ff', mage: '#e08cff', dragon: '#ff5a3c'
    };
    const color = this.elite ? '#ffd54a' : (colors[this.type] || '#ffffff');
    const heights = { slime: 1.1, skeleton: 1.75, golem: 2.2, archer: 1.75, knight: 1.95, mage: 2.0, dragon: 2.3 };
    // Có model thật: bảng tên theo chiều cao model đã chuẩn hoá
    const y = this.modelHeight || heights[this.type] || 1.5;
    const s = this.meshScale || 1;

    this.nameTag = createNameTag('@' + this.owner, { color });
    this.hpBar = createHpBar();
    // Mesh cha bị scale nên bù ngược để bảng tên giữ kích thước thật
    this.nameTag.sprite.scale.multiplyScalar(1 / s);
    this.hpBar.sprite.scale.multiplyScalar(1 / s);
    this.nameTag.sprite.position.set(0, y + 0.35 / s, 0);
    this.hpBar.sprite.position.set(0, y + 0.1 / s, 0);
    this.mesh.add(this.nameTag.sprite);
    this.mesh.add(this.hpBar.sprite);
  }

  disposeTags() {
    if (this.nameTag) { this.nameTag.dispose(); this.nameTag = null; }
    if (this.hpBar) { this.hpBar.dispose(); this.hpBar = null; }
  }

  initMesh() {
    if (this.type === 'skeleton') {
      this.initSkeletonMesh();
    } else if (this.type === 'golem') {
      this.initGolemMesh();
    } else if (this.type === 'archer') {
      this.initArcherMesh();
    } else if (this.type === 'knight') {
      this.initKnightMesh();
    } else if (this.type === 'mage') {
      this.initMageMesh();
    } else if (this.type === 'dragon') {
      this.initDragonMesh();
    } else {
      this.initSlimeMesh();
    }
  }

  // Cung thủ Xương: bộ xương đội mũ trùm xanh, cầm cung thay rìu
  initArcherMesh() {
    this.initSkeletonMesh();
    // Cất rìu (các phần tử sau cánh tay trong rightArm)
    this.rightArm.children.slice(1).forEach((ch) => { ch.visible = false; });
    const hoodMat = new THREE.MeshStandardMaterial({ color: 0x4a6f9c, roughness: 0.8 });
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.3, 5), hoodMat);
    hood.position.y = 0.3;
    this.torso.add(hood);
    // Cung gỗ cong
    const bowMat = new THREE.MeshStandardMaterial({ color: 0x7a4a22, roughness: 0.7 });
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.025, 5, 12, Math.PI), bowMat);
    bow.rotation.set(0, Math.PI / 2, Math.PI / 2);
    bow.position.set(0, -0.2, 0.2);
    this.rightArm.add(bow);
    const string = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.68, 0.01), new THREE.MeshBasicMaterial({ color: 0xeeeeee }));
    string.position.set(0, -0.2, 0.2);
    this.rightArm.add(string);
  }

  // Hiệp sĩ Đen: giáp đen, mắt tím, khiên lớn chắn trước mặt
  initKnightMesh() {
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x23252e, metalness: 0.75, roughness: 0.35 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x5a52a8, metalness: 0.7, roughness: 0.3 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xb0a8ff });

    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.7, 0.4), armorMat);
    this.torso.position.y = 0.95;
    this.torso.castShadow = true;
    this.mesh.add(this.torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), armorMat);
    head.position.y = 0.62;
    head.castShadow = true;
    this.torso.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.05), glowMat);
    visor.position.set(0, 0.02, 0.2);
    head.add(visor);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.3), trimMat);
    crest.position.set(0, 0.28, 0);
    head.add(crest);

    const legGeo = new THREE.BoxGeometry(0.22, 0.6, 0.24);
    this.leftLeg = new THREE.Mesh(legGeo, armorMat);
    this.leftLeg.position.set(-0.18, 0.3, 0);
    this.leftLeg.castShadow = true;
    this.mesh.add(this.leftLeg);
    this.rightLeg = new THREE.Mesh(legGeo, armorMat);
    this.rightLeg.position.set(0.18, 0.3, 0);
    this.rightLeg.castShadow = true;
    this.mesh.add(this.rightLeg);

    // Tay phải cầm kiếm lớn
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.42, 1.2, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.2), armorMat);
    arm.position.y = -0.22;
    this.rightArm.add(arm);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.95), new THREE.MeshStandardMaterial({ color: 0x8a8fa8, metalness: 0.9, roughness: 0.2 }));
    blade.position.set(0, -0.45, 0.5);
    this.rightArm.add(blade);
    this.mesh.add(this.rightArm);

    // Khiên lớn chắn phía trước (+Z là hướng mặt)
    this.shieldMesh = new THREE.Group();
    this.shieldMesh.position.set(-0.1, 0.95, 0.42);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.0, 0.1), armorMat);
    plate.castShadow = true;
    this.shieldMesh.add(plate);
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.04), trimMat);
    emblem.position.z = 0.07;
    this.shieldMesh.add(emblem);
    this.mesh.add(this.shieldMesh);
  }

  // Pháp sư Bóng Tối: áo choàng tím, gậy phép phát sáng, lơ lửng
  initMageMesh() {
    const robeMat = new THREE.MeshStandardMaterial({ color: 0x3a1f5a, roughness: 0.85 });
    const hoodMat = new THREE.MeshStandardMaterial({ color: 0x2a1442, roughness: 0.85 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xe08cff });
    this.floatGroup = new THREE.Group();
    this.mesh.add(this.floatGroup);

    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 7), robeMat);
    robe.position.y = 0.75;
    robe.castShadow = true;
    this.floatGroup.add(robe);
    this.torso = robe;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), hoodMat);
    head.position.y = 1.5;
    head.castShadow = true;
    this.floatGroup.add(head);
    const hoodTip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.4, 5), hoodMat);
    hoodTip.position.y = 1.85;
    this.floatGroup.add(hoodTip);
    const eyeGeo = new THREE.BoxGeometry(0.08, 0.05, 0.05);
    const e1 = new THREE.Mesh(eyeGeo, glowMat);
    e1.position.set(-0.08, 1.52, 0.18);
    this.floatGroup.add(e1);
    const e2 = new THREE.Mesh(eyeGeo, glowMat);
    e2.position.set(0.08, 1.52, 0.18);
    this.floatGroup.add(e2);

    // Gậy phép với quả cầu tím
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.4, 1.1, 0.1);
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 5), new THREE.MeshStandardMaterial({ color: 0x4a3322 }));
    staff.position.y = -0.1;
    this.rightArm.add(staff);
    this.orb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), glowMat);
    this.orb.position.y = 0.65;
    this.rightArm.add(this.orb);
    this.floatGroup.add(this.rightArm);
  }

  // Rồng Hầm Ngục (Abyssal Elder Wyvern): giáp vảy dung nham, gai sống lưng, cánh xương màng dơi, sừng cổ đại
  initDragonMesh() {
    const scaleMat = new THREE.MeshStandardMaterial({
      color: 0x821616,
      roughness: 0.48,
      metalness: 0.28,
      flatShading: true
    });
    const darkArmorMat = new THREE.MeshStandardMaterial({
      color: 0x2c0b0e,
      roughness: 0.4,
      metalness: 0.45,
      flatShading: true
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xc86428,
      emissive: 0x551800,
      emissiveIntensity: 0.35,
      roughness: 0.55,
      flatShading: true
    });
    const magmaMat = new THREE.MeshStandardMaterial({
      color: 0xff6a11,
      emissive: 0xff4500,
      emissiveIntensity: 1.35,
      roughness: 0.2
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x580d12,
      emissive: 0x220404,
      emissiveIntensity: 0.3,
      roughness: 0.72,
      side: THREE.DoubleSide
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0xebe0c8,
      roughness: 0.38,
      metalness: 0.2
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe600 });
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.92, 2.25), scaleMat);
    body.position.y = 1.22;
    body.castShadow = true;
    this.mesh.add(body);
    this.torso = body;

    // Giáp ngực và lõi dung nham rực cháy trước ngực Rồng
    const chestArmor = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.55, 1.4), darkArmorMat);
    chestArmor.position.set(0, 0.16, 0.25);
    body.add(chestArmor);

    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.32, 2.05), bellyMat);
    belly.position.set(0, -0.36, 0);
    body.add(belly);

    const magmaCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), magmaMat);
    magmaCore.position.set(0, -0.1, 0.98);
    body.add(magmaCore);

    // Hàng gai xương sống lưng sắc nhọn
    const spineGeo = new THREE.ConeGeometry(0.11, 0.42, 5);
    for (let sz = -0.85; sz <= 0.85; sz += 0.42) {
      const spine = new THREE.Mesh(spineGeo, hornMat);
      spine.position.set(0, 0.62, sz);
      spine.rotation.x = -0.28;
      body.add(spine);
    }

    // Cổ & đầu rồng chạm khắc dữ tợn
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 1.05), scaleMat);
    neck.position.set(0, 0.56, 1.35);
    neck.rotation.x = -0.5;
    body.add(neck);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.96, 2.02);
    body.add(this.headGroup);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.92), scaleMat);
    head.castShadow = true;
    this.headGroup.add(head);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.55), darkArmorMat);
    brow.position.set(0, 0.22, 0.18);
    this.headGroup.add(brow);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.28, 0.56), scaleMat);
    snout.position.set(0, -0.06, 0.62);
    this.headGroup.add(snout);

    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.52), bellyMat);
    jaw.position.set(0, -0.24, 0.56);
    this.headGroup.add(jaw);

    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.16), fireMat);
    mouth.position.set(0, -0.12, 0.88);
    this.headGroup.add(mouth);

    for (const sx of [-1, 1]) {
      // Cặp sừng đại vương uốn cong về sau
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.68, 6), hornMat);
      horn.position.set(sx * 0.26, 0.44, -0.26);
      horn.rotation.x = -0.65;
      horn.rotation.z = -sx * 0.22;
      this.headGroup.add(horn);

      // Sừng phụ bên má
      const cheekHorn = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.32, 5), hornMat);
      cheekHorn.position.set(sx * 0.36, -0.02, -0.15);
      cheekHorn.rotation.x = -0.8;
      cheekHorn.rotation.z = -sx * 0.5;
      this.headGroup.add(cheekHorn);

      // Mắt hoàng kim rực sáng
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.1), eyeMat);
      eye.position.set(sx * 0.31, 0.11, 0.3);
      this.headGroup.add(eye);

      // Răng nanh trắng nhọn
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 4), hornMat);
      fang.position.set(sx * 0.16, -0.18, 0.78);
      fang.rotation.x = Math.PI;
      this.headGroup.add(fang);
    }

    // Bốn chân trụ giáp vảy kèm móng vuốt
    const legGeo = new THREE.BoxGeometry(0.32, 0.82, 0.34);
    const clawGeo = new THREE.ConeGeometry(0.06, 0.2, 4);
    this.legs = [];
    for (const [x, z] of [[-0.56, 0.7], [0.56, 0.7], [-0.56, -0.7], [0.56, -0.7]]) {
      const leg = new THREE.Mesh(legGeo, scaleMat);
      leg.position.set(x, 0.4, z);
      leg.castShadow = true;
      for (const cx of [-0.08, 0.08]) {
        const claw = new THREE.Mesh(clawGeo, hornMat);
        claw.position.set(cx, -0.36, 0.22);
        claw.rotation.x = Math.PI * 0.45;
        leg.add(claw);
      }
      this.mesh.add(leg);
      this.legs.push(leg);
    }

    // Hai cánh rồng có khung xương cánh và màng cánh rộng
    this.wingL = new THREE.Group();
    this.wingL.position.set(-0.52, 1.58, 0.2);
    this.wingR = new THREE.Group();
    this.wingR.position.set(0.52, 1.58, 0.2);
    const wingGeo = new THREE.BoxGeometry(2.15, 0.05, 1.38);
    const sparGeo = new THREE.BoxGeometry(2.2, 0.11, 0.14);

    const wl = new THREE.Mesh(wingGeo, wingMat);
    wl.position.x = -1.06;
    wl.castShadow = true;
    this.wingL.add(wl);
    const sparL = new THREE.Mesh(sparGeo, darkArmorMat);
    sparL.position.set(-1.08, 0.03, 0.62);
    this.wingL.add(sparL);

    const wr = new THREE.Mesh(wingGeo, wingMat);
    wr.position.x = 1.06;
    wr.castShadow = true;
    this.wingR.add(wr);
    const sparR = new THREE.Mesh(sparGeo, darkArmorMat);
    sparR.position.set(1.08, 0.03, 0.62);
    this.wingR.add(sparR);

    this.mesh.add(this.wingL);
    this.mesh.add(this.wingR);

    // Đuôi 3 đốt kèm chùy gai ở chóp đuôi
    this.tail = new THREE.Group();
    this.tail.position.set(0, 1.1, -1.1);
    let z = 0;
    [[0.72, 0.6, 1.0], [0.52, 0.45, 1.0], [0.32, 0.3, 0.9]].forEach((sz, idx) => {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), scaleMat);
      seg.position.z = -z - sz[2] / 2;
      seg.castShadow = true;
      const tailSpine = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 4), hornMat);
      tailSpine.position.set(0, sz[1] * 0.55, 0);
      tailSpine.rotation.x = -0.3;
      seg.add(tailSpine);
      if (idx === 2) {
        const club = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), magmaMat);
        club.position.set(0, 0, -sz[2] * 0.55);
        seg.add(club);
      }
      this.tail.add(seg);
      z += sz[2];
    });
    this.mesh.add(this.tail);
  }

  initSkeletonMesh() {
    const boneMat = new THREE.MeshStandardMaterial({
      color: this.elite ? 0xffd54a : 0xf2ebd9,
      roughness: 0.6
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x333333,
      roughness: 0.8
    });
    const eyeMat = new THREE.MeshBasicMaterial({
      color: 0xff2222
    });

    // Thân xương (Ribcage)
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.5, 0.22), boneMat);
    this.torso.position.y = 0.75;
    this.torso.castShadow = true;
    this.mesh.add(this.torso);

    // Hộp sọ (Skull)
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), boneMat);
    skull.position.y = 0.45;
    skull.castShadow = true;
    this.torso.add(skull);

    // 2 Mắt đỏ rực lửa (Glowing Red Eyes)
    const eye1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), eyeMat);
    eye1.position.set(-0.08, 0.05, 0.17);
    skull.add(eye1);

    const eye2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), eyeMat);
    eye2.position.set(0.08, 0.05, 0.17);
    skull.add(eye2);

    // Chân xương
    const legGeo = new THREE.BoxGeometry(0.1, 0.45, 0.1);
    this.leftLeg = new THREE.Mesh(legGeo, boneMat);
    this.leftLeg.position.set(-0.12, 0.25, 0);
    this.leftLeg.castShadow = true;
    this.mesh.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, boneMat);
    this.rightLeg.position.set(0.12, 0.25, 0);
    this.rightLeg.castShadow = true;
    this.mesh.add(this.rightLeg);

    // Tay cầm rìu đá cổ
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.28, 0.9, 0);

    const armMesh = new THREE.Mesh(legGeo, boneMat);
    armMesh.position.y = -0.15;
    this.rightArm.add(armMesh);

    // Rìu đá (Bone Axe)
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 5), darkMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0.05, -0.2, 0.15);
    this.rightArm.add(handle);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.25, 0.25), darkMat);
    blade.position.set(0.05, -0.2, 0.45);
    blade.castShadow = true;
    this.rightArm.add(blade);

    this.mesh.add(this.rightArm);
  }

  initGolemMesh() {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6f7582, roughness: 0.78, metalness: 0.2, flatShading: true });
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x464b56, roughness: 0.85, metalness: 0.25, flatShading: true });
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0xffaa22,
      emissive: 0xff6a00,
      emissiveIntensity: 1.25,
      roughness: 0.2
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff9900 });

    // Thân đá cổ ngữ lớn + lõi năng lượng dung nham
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.92, 0.62), stoneMat);
    this.torso.position.y = 0.96;
    this.torso.castShadow = true;
    this.mesh.add(this.torso);

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.68), darkStoneMat);
    chestPlate.position.set(0, 0.08, 0);
    this.torso.add(chestPlate);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), runeMat);
    core.position.set(0, 0.08, 0.24);
    this.torso.add(core);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.66), darkStoneMat);
    belt.position.y = -0.35;
    this.torso.add(belt);

    // Giáp vai đá + tinh thể cổ ngữ trên 2 vai
    for (const sx of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.52), darkStoneMat);
      pauldron.position.set(sx * 0.56, 0.38, 0);
      pauldron.rotation.z = -sx * 0.18;
      pauldron.castShadow = true;
      this.torso.add(pauldron);

      const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.32, 5), runeMat);
      crystal.position.set(sx * 0.58, 0.62, -0.04);
      crystal.rotation.z = -sx * 0.32;
      this.torso.add(crystal);
    }

    // Đầu khối đá cổ đại + vương miện đá + mắt cam phát sáng
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.42), darkStoneMat);
    head.position.y = 0.72;
    head.castShadow = true;
    this.torso.add(head);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.46), stoneMat);
    brow.position.set(0, 0.14, 0.02);
    head.add(brow);

    const eyeGeo = new THREE.BoxGeometry(0.11, 0.07, 0.06);
    const e1 = new THREE.Mesh(eyeGeo, eyeMat);
    e1.position.set(-0.11, 0.03, 0.21);
    head.add(e1);
    const e2 = new THREE.Mesh(eyeGeo, eyeMat);
    e2.position.set(0.11, 0.03, 0.21);
    head.add(e2);

    // Hai chân trụ kiên cố
    const legGeo = new THREE.BoxGeometry(0.32, 0.5, 0.34);
    this.leftLeg = new THREE.Mesh(legGeo, darkStoneMat);
    this.leftLeg.position.set(-0.26, 0.25, 0);
    this.leftLeg.castShadow = true;
    this.mesh.add(this.leftLeg);
    this.rightLeg = new THREE.Mesh(legGeo, darkStoneMat);
    this.rightLeg.position.set(0.26, 0.25, 0);
    this.rightLeg.castShadow = true;
    this.mesh.add(this.rightLeg);

    // Hai tay khối đá có găng sắt cổ ngữ
    const armGeo = new THREE.BoxGeometry(0.28, 0.72, 0.3);
    const fistGeo = new THREE.BoxGeometry(0.36, 0.32, 0.36);
    const bandGeo = new THREE.BoxGeometry(0.38, 0.08, 0.38);

    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.62, 1.3, 0);
    const lam = new THREE.Mesh(armGeo, stoneMat);
    lam.position.y = -0.3;
    lam.castShadow = true;
    this.leftArm.add(lam);
    const lFist = new THREE.Mesh(fistGeo, darkStoneMat);
    lFist.position.y = -0.58;
    this.leftArm.add(lFist);
    const lBand = new THREE.Mesh(bandGeo, runeMat);
    lBand.position.y = -0.42;
    this.leftArm.add(lBand);
    this.mesh.add(this.leftArm);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.62, 1.3, 0);
    const ram = new THREE.Mesh(armGeo, stoneMat);
    ram.position.y = -0.3;
    ram.castShadow = true;
    this.rightArm.add(ram);
    const rFist = new THREE.Mesh(fistGeo, darkStoneMat);
    rFist.position.y = -0.58;
    this.rightArm.add(rFist);
    const rBand = new THREE.Mesh(bandGeo, runeMat);
    rBand.position.y = -0.42;
    this.rightArm.add(rBand);
    this.mesh.add(this.rightArm);
  }

  initSlimeMesh() {
    const slimeMat = new THREE.MeshStandardMaterial({
      color: this.elite ? 0xffcc33 : 0x22ee77,
      roughness: 0.12,
      metalness: 0.08,
      transparent: true,
      opacity: 0.84,
      emissive: this.elite ? 0xcc8800 : 0x11aa44,
      emissiveIntensity: 0.5
    });

    const coreMat = new THREE.MeshBasicMaterial({
      color: this.elite ? 0xfff088 : 0x88ffbb
    });

    // Thân thạch Slime bo vát 2 tầng + nhân pha lê phát sáng bên trong
    this.slimeBody = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.56, 0.72), slimeMat);
    this.slimeBody.position.y = 0.3;
    this.slimeBody.castShadow = true;
    this.mesh.add(this.slimeBody);

    const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.56), slimeMat);
    topCap.position.y = 0.32;
    this.slimeBody.add(topCap);

    const nucleus = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), coreMat);
    nucleus.position.set(0, 0.02, -0.02);
    this.slimeBody.add(nucleus);

    // Mắt slime có đốm sáng long lanh
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111520 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.05), eyeMat);
      eye.position.set(sx * 0.16, 0.06, 0.36);
      const shine = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, 0.02), pupilMat);
      shine.position.set(sx * 0.02, 0.03, 0.025);
      eye.add(shine);
      this.slimeBody.add(eye);
    }

    // Vương miện nhỏ nếu là Slime Tinh Anh
    if (this.elite) {
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.22, 5),
        new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.85, roughness: 0.2, emissive: 0xffaa00, emissiveIntensity: 0.5 })
      );
      crown.position.y = 0.48;
      this.slimeBody.add(crown);
    }
  }

  // opts: { ignoreShield (Búa Sét xuyên khiên Hiệp sĩ), knockbackMult }
  takeDamage(amount, fromPos, opts = null) {
    if (this.isDead) return;
    const o = opts || {};
    let dmg = amount;
    let blocked = false;

    // Hiệp sĩ Đen: đòn từ phía trước (dot > 0.4) chỉ nhận 20%
    if (this.type === 'knight' && fromPos && !o.ignoreShield) {
      const ax = fromPos.x - this.mesh.position.x;
      const az = fromPos.z - this.mesh.position.z;
      const len = Math.sqrt(ax * ax + az * az);
      if (len > 1e-4) {
        const dot = (Math.sin(this.mesh.rotation.y) * ax + Math.cos(this.mesh.rotation.y) * az) / len;
        if (dot > 0.4) {
          dmg = amount * 0.2;
          blocked = true;
        }
      }
    }

    this.hp -= dmg;
    // Rồng không bị khựng khi dính đòn (siêu giáp)
    if (this.type !== 'dragon') this.hurtTimer = 0.3;
    // Hoạt ảnh: hiệp sĩ đen chặn đòn -> Block_Hit, còn lại Hit_A (die() lo phần chết)
    if (this.anim && this.hp > 0) {
      if (blocked) this.anim.playOnce('block', { duration: ANIM_DURATIONS.enemyBlock });
      else this.anim.playOnce('hit', { duration: ANIM_DURATIONS.enemyHit });
    }
    this.audio.playHit();

    // Văng hạt (đòn bị khiên chặn: tia lửa trắng "keng")
    if (blocked) {
      this.particles.spawnHitSparks(this.mesh.position, 0xffffff, 10);
      if (this.audio.playShieldBlock) this.audio.playShieldBlock();
    } else {
      const sparkColor = this.type === 'skeleton' ? 0xeedd88 : (this.type === 'golem' ? 0xbbbbbb : (this.type === 'dragon' ? 0xff5a3c : 0x44ff66));
      this.particles.spawnHitSparks(this.mesh.position, sparkColor, 12);
    }

    // Knockback đẩy lùi nhẹ
    if (fromPos) {
      const dir = new THREE.Vector3().subVectors(this.mesh.position, fromPos).normalize();
      let kb = this.type === 'golem' ? 0.45 * 0.2 : 0.45; // Golem nặng, khó bị đẩy lùi
      if (this.type === 'dragon') kb = 0;
      if (o.knockbackMult !== undefined) kb *= o.knockbackMult;
      this.mesh.position.x += dir.x * kb;
      this.mesh.position.z += dir.z * kb;
    }

    if (this.hpBar) this.hpBar.set(Math.max(0, this.hp) / this.maxHp);

    if (this.hp <= 0) {
      this.die();
    }
  }

  die() {
    this.isDead = true;
    // Rơi đồng xu
    this.particles.spawnChestCoins(this.mesh.position, 6);
    this.audio.playCoin();

    // Hoạt ảnh biến mất
    this.clearTelegraph();
    this.disposeTags();
    // Có model: giữ mesh để chạy Death_A, EnemySystem gọi updateDeath, hết removeAfter mới gỡ & dispose
    if (this.anim) {
      this.anim.die();
      this.removeAfter = ANIM_DURATIONS.deathLinger;
      return;
    }
    this.scene.remove(this.mesh);
  }

  // Giải phóng toàn bộ geometry/material của quái (gọi khi dọn khỏi mảng)
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.clearTelegraph();
    this.disposeTags();
    this.scene.remove(this.mesh);
    // Model GLTF dùng chung geometry/texture giữa các instance (SkeletonUtils.clone) -> tách ra, KHÔNG dispose;
    // chỉ dispose material đã clone riêng cho quái này
    if (this.modelRoot) this.mesh.remove(this.modelRoot);
    if (this.anim) { this.anim.dispose(); this.anim = null; }
    this._ownMaterials.forEach((m) => m.dispose());
    this._ownMaterials = [];
    this.mesh.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
  }

  // Xoá vùng cảnh báo trên sàn của Rồng (nón lửa / vòng quật đuôi)
  clearTelegraph() {
    if (!this.telegraph) return;
    this.scene.remove(this.telegraph.group);
    this.telegraph.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    this.telegraph = null;
  }

  // Nguồn sát thương gắn vào đòn đánh người chơi (bảng xếp hạng / màn Game Over)
  damageSource() {
    return { owner: this.owner, label: TYPE_LABEL[this.type] || this.type };
  }

  // ---- AI riêng: Cung thủ / Pháp sư (đứng xa bắn) ----
  // ctx (tuỳ chọn): { fireProjectile(cfg), summon(enemy, n), shake(sec, mag) } do main.js cung cấp
  updateRanged(delta, player, map, ctx, dx, dz, dist) {
    const isMage = this.type === 'mage';
    this.mesh.rotation.y = Math.atan2(dx, dz);
    if (this.anim && (player.isDead || dist >= this.aggroRange)) this.anim.setLocomotion(0);
    if (player.isDead || dist >= this.aggroRange) return;

    if (isMage) {
      if (this.floatGroup) this.floatGroup.position.y = 0.2 + Math.sin(this.animCycle * 0.5) * 0.12;
      if (this.orb) this.orb.scale.setScalar(1 + Math.sin(this.animCycle) * 0.2);
      // Dịch chuyển tới ô sàn cách streamer 5–8m (bị áp sát < 3m thì dịch chuyển sớm)
      this.teleportTimer -= delta;
      if (dist < 3 && this.teleportTimer > 0.5) this.teleportTimer = 0.5;
      if (this.teleportTimer <= 0) {
        this.teleportTimer = 6;
        this.teleportNear(player, map);
      }
      // Triệu hồi 2 slime mỗi 10s (main quyết định ngân sách / giới hạn 4 slime)
      this.summonTimer -= delta;
      if (this.summonTimer <= 0) {
        this.summonTimer = 10;
        if (ctx && ctx.summon) ctx.summon(this, 2);
        if (this.anim) this.anim.playOnce('summon', { duration: ANIM_DURATIONS.enemySummon });
      }
      // Quá xa thì tiến lại
      if (dist > 9) this.stepToward(delta, map, dx, dz, dist, 1, ctx);
      if (this.anim) { if (dist > 9) this.animMove(); else this.anim.setLocomotion(0); }
    } else {
      // Cung thủ giữ khoảng cách 6–9m
      const moving = dist < 6 || dist > 9;
      if (dist < 6) this.stepToward(delta, map, dx, dz, dist, -1);
      else if (dist > 9) this.stepToward(delta, map, dx, dz, dist, 1, ctx);
      const swing = Math.sin(this.animCycle) * 0.5;
      if (this.leftLeg) this.leftLeg.rotation.x = moving ? swing : 0;
      if (this.rightLeg) this.rightLeg.rotation.x = moving ? -swing : 0;
      // Hoạt ảnh model: lùi xa = Walking_Backwards, tiến lại = chạy, đứng giữ khoảng cách = idle
      if (this.anim) {
        if (dist < 6) this.animMove('back');
        else if (dist > 9) this.animMove('run');
        else this.anim.setLocomotion(0);
      }
    }

    // Bắn
    this.shootTimer -= delta;
    if (this.shootTimer <= 0 && dist <= 16 && dist > 1e-4 && ctx && ctx.fireProjectile) {
      this.shootTimer = this.attackCooldown;
      const dir = { x: dx / dist, z: dz / dist };
      const pos = { x: this.mesh.position.x + dir.x * 0.6, y: isMage ? 1.3 : 1.0, z: this.mesh.position.z + dir.z * 0.6 };
      ctx.fireProjectile({
        pos,
        dir,
        speed: isMage ? 8 : 11,
        damage: this.damage,
        color: isMage ? 0xcc44ff : 0xffe9a0,
        owner: this.owner,
        sourceName: TYPE_LABEL[this.type],
        radius: isMage ? 0.28 : 0.12
      });
      if (isMage) {
        if (this.audio.playMagic) this.audio.playMagic();
      } else if (this.audio.playArrow) {
        this.audio.playArrow();
      }
      if (this.anim) this.anim.playOnce(isMage ? 'cast' : 'shoot', { duration: isMage ? ANIM_DURATIONS.enemyCast : ANIM_DURATIONS.enemyShoot });
    }
  }

  // Hướng đi khi TIẾN về người chơi: có tầm nhìn thẳng & gần (<= 6m) thì đi thẳng; ngược lại theo flow field
  // (đi vòng tường). ctx.nav (FlowField) + ctx.los(x0,z0,x1,z1) do Game cấp; thiếu/không có đường -> giữ nguyên.
  // Trả { dx, dz, dist, detour }: dx/dz đã nhân dist để người gọi vẫn chuẩn hoá bằng dist cũ
  chaseDir(ctx, dx, dz, dist) {
    const same = { dx, dz, dist, detour: false };
    if (!ctx || !ctx.nav || dist < 1e-4) return same;
    const px = this.mesh.position.x;
    const pz = this.mesh.position.z;
    // Thấy thẳng người chơi (không có tường chắn) thì đi thẳng, kể cả ở xa — tránh đường gấp khúc 8 hướng trong phòng rộng
    if (ctx.los && ctx.los(px, pz, px + dx, pz + dz)) return same;
    const d = ctx.nav.dirAt(px, pz);
    if (!d) return same;
    return { dx: d.x * dist, dz: d.z * dist, dist, detour: true };
  }

  // Bước về (sign=1) hoặc ra xa (sign=-1) người chơi, có trượt tường
  stepToward(delta, map, dx, dz, dist, sign, ctx = null) {
    if (dist < 1e-4) return;
    if (sign > 0 && ctx) {
      // Chỉ chỗ TIẾN về người chơi mới đi vòng; lùi xa (sign=-1) giữ nguyên
      const c = this.chaseDir(ctx, dx, dz, dist);
      dx = c.dx;
      dz = c.dz;
    }
    const nx = this.mesh.position.x + (dx / dist) * this.speed * delta * sign;
    const nz = this.mesh.position.z + (dz / dist) * this.speed * delta * sign;
    if (map && map.resolveMovement) {
      const res = map.resolveMovement(this.mesh.position.x, this.mesh.position.z, nx, nz, this.radius);
      this.mesh.position.x = res.x;
      this.mesh.position.z = res.z;
    } else {
      this.mesh.position.x = nx;
      this.mesh.position.z = nz;
    }
  }

  // Pháp sư dịch chuyển tới ô sàn cách streamer 5–8m (hạt tím ở chỗ cũ & chỗ mới)
  teleportNear(player, map) {
    if (!map || !map.grid) return false;
    const ts = map.tileSize;
    const pp = player.mesh.position;
    // Quét các ô quanh streamer (trong 8m) rồi chọn ngẫu nhiên một ô sàn hợp lệ cách 5–8m
    const c0 = Math.floor((pp.x - 8) / ts);
    const c1 = Math.ceil((pp.x + 8) / ts);
    const r0 = Math.floor((pp.z - 8) / ts);
    const r1 = Math.ceil((pp.z + 8) / ts);
    const spots = [];
    for (let r = Math.max(0, r0); r <= Math.min(map.rows - 1, r1); r++) {
      for (let c = Math.max(0, c0); c <= Math.min(map.cols - 1, c1); c++) {
        if (map.grid[r][c] === 1) continue;
        const x = c * ts;
        const z = r * ts;
        const d = Math.hypot(x - pp.x, z - pp.z);
        if (d < 5 || d > 8) continue;
        if (map.isWallAt && map.isWallAt(x, z, this.radius)) continue;
        spots.push({ x, z });
      }
    }
    if (spots.length > 0) {
      const pick = spots[Math.floor(Math.random() * spots.length)];
      if (this.particles && this.particles.spawnHitSparks) {
        this.particles.spawnHitSparks(this.mesh.position, 0xaa44ff, 16);
      }
      this.mesh.position.x = pick.x;
      this.mesh.position.z = pick.z;
      if (this.particles && this.particles.spawnHitSparks) {
        this.particles.spawnHitSparks(this.mesh.position, 0xaa44ff, 16);
      }
      return true;
    }
    return false;
  }

  // ---- AI Rồng: đuổi -> (phun lửa | quật đuôi) mỗi ~4s ----
  updateDragon(delta, player, map, ctx, dx, dz, dist) {
    const t = this.animCycle;
    // Hoạt ảnh cánh vỗ chậm, đuôi lắc nhẹ
    if (this.wingL) this.wingL.rotation.z = Math.sin(t * 0.35) * 0.45;
    if (this.wingR) this.wingR.rotation.z = -Math.sin(t * 0.35) * 0.45;
    if (this.tail && this.dragonState !== 'tail_warn') this.tail.rotation.y = Math.sin(t * 0.3) * 0.25;
    const ry = this.mesh.rotation.y;
    const fx = Math.sin(ry);
    const fz = Math.cos(ry);
    const src = this.damageSource();
    const dm = this.damageMult;

    switch (this.dragonState) {
      case 'chase': {
        this.mesh.rotation.y = Math.atan2(dx, dz);
        if (player.isDead) break;
        if (dist > 4.5) this.stepToward(delta, map, dx, dz, dist, 1, ctx);
        if (this.legs) {
          const sw = Math.sin(t * 0.5) * 0.3;
          this.legs.forEach((l, i) => { l.rotation.x = (i % 2 === 0 ? sw : -sw); });
        }
        this.skillTimer -= delta;
        if (this.skillTimer <= 0) {
          if (dist < 3.2) this.beginTailSwipe();
          else if (dist < 9) this.beginFireBreath();
        }
        break;
      }
      case 'fire_warn': {
        this.mesh.rotation.y = Math.atan2(dx, dz); // còn bám theo streamer trong lúc cảnh báo
        if (this.telegraph) {
          this.telegraph.group.position.set(this.mesh.position.x, 0.06, this.mesh.position.z);
          this.telegraph.group.rotation.y = this.mesh.rotation.y - Math.PI / 2;
        }
        if (this.headGroup) this.headGroup.rotation.x = -0.35;
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.dragonState = 'fire';
          this.stateTimer = 1.0;
          this.fireTick = 0;
          this.fireHitToggle = false; // tick đầu tiên gây sát thương
          if (this.audio.playFireBreath) this.audio.playFireBreath();
          if (ctx && ctx.shake) ctx.shake(0.3, 0.1);
        }
        break;
      }
      case 'fire': {
        this.stateTimer -= delta;
        this.fireTick -= delta;
        if (this.fireTick <= 0) {
          this.fireTick += 0.25;
          // Hạt lửa dọc nón
          if (this.particles && this.particles.spawnFlameSparks) {
            for (const d of [2.5, 4.5, 6.5]) {
              this.particles.spawnFlameSparks({ x: this.mesh.position.x + fx * d, y: 0.4, z: this.mesh.position.z + fz * d }, 5);
            }
          }
          // Người chơi trong nón (bán kính 7, góc ±30°): 30 sát thương mỗi 0.5s (= 15 / 0.25s theo thiết kế).
          // Gây sát thương cách 1 tick vì thời gian bất tử 0.5s sau mỗi đòn của hiệp sĩ chặn tick 0.25s
          this.fireHitToggle = !this.fireHitToggle;
          if (this.fireHitToggle && !player.isDead && dist < 7.3 && dist > 1e-4) {
            const dot = (fx * dx + fz * dz) / dist;
            if (dot > 0.82) player.takeDamage(30 * dm, src);
          }
        }
        if (this.stateTimer <= 0) this.endSkill();
        break;
      }
      case 'tail_warn': {
        this.stateTimer -= delta;
        if (this.tail) this.tail.rotation.y = Math.min(1.4, (0.6 - this.stateTimer) * 3);
        if (this.telegraph) this.telegraph.group.position.set(this.mesh.position.x, 0.06, this.mesh.position.z);
        if (this.stateTimer <= 0) {
          if (!player.isDead && dist < 3.2) {
            player.takeDamage(35 * dm, src);
            // Đẩy lùi 2m theo từng bước nhỏ để không xuyên tường
            if (dist > 1e-4 && map && map.resolveMovement) {
              const ux = dx / dist;
              const uz = dz / dist;
              for (let i = 0; i < 4; i++) {
                const res = map.resolveMovement(
                  player.mesh.position.x, player.mesh.position.z,
                  player.mesh.position.x + ux * 0.5, player.mesh.position.z + uz * 0.5,
                  player.radius || 0.35
                );
                player.mesh.position.x = res.x;
                player.mesh.position.z = res.z;
              }
            }
          }
          if (this.particles && this.particles.spawnHammerShockwave) this.particles.spawnHammerShockwave(this.mesh.position);
          if (ctx && ctx.shake) ctx.shake(0.35, 0.25);
          this.endSkill();
        }
        break;
      }
      default:
        this.dragonState = 'chase';
    }
  }

  endSkill() {
    this.clearTelegraph();
    this.dragonState = 'chase';
    this.skillTimer = 4;
    if (this.headGroup) this.headGroup.rotation.x = 0;
    if (this.tail) this.tail.rotation.y = 0;
  }

  // Chiêu 1: hiện nón cảnh báo đỏ 1.2s rồi phun lửa 1.0s
  beginFireBreath() {
    this.clearTelegraph();
    this.dragonState = 'fire_warn';
    this.stateTimer = 1.2;
    const group = new THREE.Group();
    const geo = new THREE.CircleGeometry(7, 24, -Math.PI / 6, Math.PI / 3);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff2200,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const cone = new THREE.Mesh(geo, mat);
    cone.rotation.x = -Math.PI / 2; // dựng nằm phẳng trên sàn, tâm nón hướng +X của nhóm
    group.add(cone);

    // Viền cung lửa sáng rực ở mép ngoài tầm phun lửa
    const rimGeo = new THREE.RingGeometry(6.75, 7.02, 24, 1, -Math.PI / 6, Math.PI / 3);
    const rimMat = new THREE.MeshBasicMaterial({
      color: 0xff9922,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.01;
    group.add(rim);

    group.position.set(this.mesh.position.x, 0.06, this.mesh.position.z);
    group.rotation.y = this.mesh.rotation.y - Math.PI / 2; // +X của nhóm -> hướng mặt rồng
    this.scene.add(group);
    this.telegraph = { group };
  }

  // Chiêu 2: vòng cảnh báo bán kính ~3m, 0.6s rồi quật đuôi
  beginTailSwipe() {
    this.clearTelegraph();
    this.dragonState = 'tail_warn';
    this.stateTimer = 0.6;
    const group = new THREE.Group();
    const sigilTex = getRuneCircleTexture('#ff3300');
    const geo = new THREE.CircleGeometry(3.2, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff3300,
      map: sigilTex || null,
      transparent: true,
      opacity: sigilTex ? 0.65 : 0.32,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const disc = new THREE.Mesh(geo, mat);
    disc.rotation.x = -Math.PI / 2;
    group.add(disc);
    group.position.set(this.mesh.position.x, 0.06, this.mesh.position.z);
    this.scene.add(group);
    this.telegraph = { group };
  }

  update(delta, player, map, ctx = null) {
    if (this.isDead || !player) return;

    // Model GLTF: chạy mixer mỗi frame; đang chạy hoạt ảnh xuất hiện thì đứng yên, chưa tấn công
    if (this.anim) {
      this.anim.update(delta);
      if (this.spawnTimer > 0) {
        this.spawnTimer -= delta;
        return;
      }
    }

    if (this.currentCooldown > 0) {
      this.currentCooldown -= delta;
    }

    if (this.hurtTimer > 0) {
      this.hurtTimer -= delta;
      return; // Khựng lại khi dính đòn
    }

    this.animCycle += delta * 6;

    // Khoảng cách tới người chơi
    const dx = player.mesh.position.x - this.mesh.position.x;
    const dz = player.mesh.position.z - this.mesh.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);

    // Các loại quái có AI riêng (Cung thủ, Pháp sư, Rồng)
    if (this.type === 'archer' || this.type === 'mage') {
      this.updateRanged(delta, player, map, ctx, dx, dz, dist);
      return;
    }
    if (this.type === 'dragon') {
      this.updateDragon(delta, player, map, ctx, dx, dz, dist);
      return;
    }

    // AI Đuổi bắt
    if (dist < this.aggroRange && !player.isDead) {
      // Xoay mặt về phía người chơi
      const targetAngle = Math.atan2(dx, dz);
      this.mesh.rotation.y = targetAngle;

      if (dist > this.attackRange) {
        // Đang chạy lại gần
        // Có tường chắn thì đi theo flow field; đang đi vòng thì quay mặt theo hướng đi
        const ch = this.chaseDir(ctx, dx, dz, dist);
        if (ch.detour) this.mesh.rotation.y = Math.atan2(ch.dx, ch.dz);
        const dirX = ch.dx / dist;
        const dirZ = ch.dz / dist;
        const moveX = dirX * this.speed * delta;
        const moveZ = dirZ * this.speed * delta;

        const nextX = this.mesh.position.x + moveX;
        const nextZ = this.mesh.position.z + moveZ;

        if (map && map.resolveMovement) {
          const res = map.resolveMovement(this.mesh.position.x, this.mesh.position.z, nextX, nextZ, this.radius);
          this.mesh.position.x = res.x;
          this.mesh.position.z = res.z;
        } else {
          this.mesh.position.x = nextX;
          this.mesh.position.z = nextZ;
        }

        // Hoạt ảnh di chuyển
        this.animMove();
        if (this.type === 'skeleton') {
          const swing = Math.sin(this.animCycle) * 0.5;
          if (this.leftLeg) this.leftLeg.rotation.x = swing;
          if (this.rightLeg) this.rightLeg.rotation.x = -swing;
        } else if (this.type === 'knight') {
          // Hiệp sĩ bước chậm, nặng nề
          const swing = Math.sin(this.animCycle * 0.7) * 0.4;
          if (this.leftLeg) this.leftLeg.rotation.x = swing;
          if (this.rightLeg) this.rightLeg.rotation.x = -swing;
        } else if (this.type === 'golem') {
          // Golem lắc lư nặng nề khi đi
          const swing = Math.sin(this.animCycle * 0.6) * 0.35;
          if (this.leftLeg) this.leftLeg.rotation.x = swing;
          if (this.rightLeg) this.rightLeg.rotation.x = -swing;
          this.mesh.rotation.z = Math.sin(this.animCycle * 0.6) * 0.05;
        } else if (this.slimeBody) {
          // Slime co bóp nảy nảy
          const squash = 1.0 + Math.sin(this.animCycle * 1.5) * 0.25;
          this.slimeBody.scale.set(1 / squash, squash, 1 / squash);
        }
      } else {
        // Trong tầm tấn công
        if (this.anim) this.anim.setLocomotion(0);
        if (this.currentCooldown <= 0) {
          this.currentCooldown = this.attackCooldown;
          player.takeDamage(this.damage, this.damageSource());
          if (this.anim) this.anim.playOnce('attack', { duration: ANIM_DURATIONS.enemyAttack });
          // Hoạt ảnh tấn công vung rìu / kiếm
          if ((this.type === 'skeleton' || this.type === 'knight') && this.rightArm) {
            this.rightArm.rotation.x = 1.2;
            setTimeout(() => {
              if (this.rightArm) this.rightArm.rotation.x = 0;
            }, 250);
          }
          // Golem đập đất: hai tay vung lên + sóng chấn động
          if (this.type === 'golem') {
            if (this.rightArm) this.rightArm.rotation.x = -1.4;
            if (this.leftArm) this.leftArm.rotation.x = -1.4;
            setTimeout(() => {
              if (this.rightArm) this.rightArm.rotation.x = 0;
              if (this.leftArm) this.leftArm.rotation.x = 0;
            }, 350);
            if (this.particles && this.particles.spawnHammerShockwave) {
              this.particles.spawnHammerShockwave(this.mesh.position);
            }
          }
        }
      }
    } else if (this.anim) {
      // Ngoài tầm phát hiện / người chơi đã chết: đứng idle
      this.anim.setLocomotion(0);
    }
  }
}
