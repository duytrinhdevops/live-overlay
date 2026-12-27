import * as THREE from 'three';
import { TROLL_DEFAULTS } from '../live/giftRules.js';
import { AnimController } from '../anim/AnimController.js';
import { PLAYER_MODEL, PLAYER_ANIM_MAP, ANIM_DURATIONS, PLAYER_WEAPON_MOUNT } from '../assets/modelSpecs.js';
import { cloneInstanceMaterials, findBone } from '../assets/modelUtils.js';
import { createThunderHammer, createLongbow, createShuriken } from '../assets/weaponMeshes.js';
import { getSlashWaveTexture, getRuneCircleTexture } from '../engine/ProceduralTextures.js';

// Phím di chuyển theo vị trí vật lý (e.code) -> tên trong this.keys
const MOVE_CODES = {
  KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd',
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
  ShiftLeft: 'shift', ShiftRight: 'shift'
};

/**
 * Player - Hiệp sĩ Low-Poly giáp sắt với kiếm ánh sáng & khiên
 */
export class Player {
  constructor(scene, audioManager, particleSystem) {
    this.scene = scene;
    this.audio = audioManager;
    this.particles = particleSystem;

    // Chỉ số người chơi
    this.hp = 100;
    this.maxHp = 100;
    this.baseMaxHp = 100;
    this.coins = 0;
    this.hasKey = false;
    this.isDead = false;

    // Hệ thống Đổi Vũ Khí (Weapon System)
    this.currentWeapon = 'sword';
    this.weaponTypes = {
      sword: {
        id: 'sword',
        name: 'Kiếm Thần Băng Giá',
        damage: 35,
        cooldown: 0.35,
        range: 2.3,
        speedMult: 1.0,
        arcColor: 0x00ffff,
        sparkColor: 0x00ddff,
        icon: '⚔️',
        desc: 'Lực tác động & tốc độ cân bằng'
      },
      hammer: {
        id: 'hammer',
        name: 'Búa Sét Hoàng Kim',
        damage: 75,
        cooldown: 0.55,
        range: 2.7,
        speedMult: 0.9,
        arcColor: 0xffdd22,
        sparkColor: 0xffcc00,
        icon: '🔨',
        desc: 'Lực tác động cực lớn, chấn động sét'
      },
      daggers: {
        id: 'daggers',
        name: 'Song Đao Hỏa Ngục',
        damage: 22,
        cooldown: 0.18,
        range: 1.95,
        speedMult: 1.22,
        arcColor: 0xff3300,
        sparkColor: 0xff4400,
        icon: '🗡️',
        desc: 'Vung liên hoàn siêu tốc, +22% tốc chạy'
      },
      // Vũ khí bắn xa (đợt 5): ranged = true -> CombatSystem bỏ qua chém cận chiến, PlayerProjectileSystem phóng đạn.
      // projectile: speed (m/s), count, spreadDeg (tổng góc quạt = ±spreadDeg), pierce (số quái tối đa xuyên qua),
      // radius, color, maxDist (m), releaseAt (tiến độ attackProgress lúc buông tay), animDuration (giây của đòn)
      bow: {
        id: 'bow',
        name: 'Cung Lục Mộc',
        damage: 40,
        cooldown: 0.6,
        range: 22,
        speedMult: 0.95,
        arcColor: 0x44ff66,
        sparkColor: 0x66ff88,
        icon: 'icons/weapons/bow.png',
        desc: 'Bắn xa, mũi tên xuyên tối đa 2 nhân vật',
        ranged: true,
        projectile: { kind: 'arrow', speed: 26, count: 1, spreadDeg: 0, pierce: 2, radius: 0.18, color: 0x44ff66, maxDist: 22, releaseAt: 0.35, animDuration: ANIM_DURATIONS.playerBowShoot }
      },
      darts: {
        id: 'darts',
        name: 'Phi Tiêu Ảnh Tím',
        damage: 16,
        cooldown: 0.4,
        range: 14,
        speedMult: 1.15,
        arcColor: 0xaa66ff,
        sparkColor: 0xbb88ff,
        icon: 'icons/weapons/darts.png',
        desc: 'Ném 3 phi tiêu hình quạt, +15% tốc chạy',
        ranged: true,
        projectile: { kind: 'dart', speed: 20, count: 3, spreadDeg: 12, pierce: 1, radius: 0.16, color: 0xaa66ff, maxDist: 14, releaseAt: 0.5, animDuration: ANIM_DURATIONS.playerDartThrow }
      }
    };

    // Trạng thái tương tác live (khiên, vũ khí tạm thời, nhật ký hồi máu)
    this.shieldCharges = 0;
    this.tempWeapon = null; // { type, remaining }
    this.healLog = [];      // [{ t, amount }] hồi máu trong 10s gần nhất
    this.onDamaged = null;  // callback (amount, source) khi thực sự mất máu
    this.healCap = 100;     // ngưỡng hồi đầy đủ trong 10s (cấu hình healCapPer10s)

    // Quà troll: số giây còn lại của từng hiệu ứng (darkness & meteor do main.js xử lý)
    this.trollState = { invert: 0, slow: 0, freeze: 0, freezeImmune: 0, bighead: 0 };
    // Hiệu ứng chỉ số từ luật quà / follow / share / tim: { pct, t } (t = giây còn lại)
    this.statMods = Player.emptyStatMods();
    this.inputLocked = false;      // main.js khoá input khi chuyển tầng
    this.lastDamageSource = null;  // { owner, label } của đòn gần nhất làm mất máu (null = bẫy / không rõ)

    // Thanh Nộ từ thả tim -> Lốc Kiếm Thần (phím R)
    this.rage = 0;
    this.rageMax = 300;
    this.spinTimer = 0;       // > 0 khi đang xoay Lốc Kiếm (bất tử)
    this.spinTickTimer = 0;
    this.spinTickPending = false;

    // Chế độ Bot Tự Động (Auto-Play Bot)
    this.isAutoBot = false;

    // Trạng thái hành động
    this.baseSpeed = 5.8;
    this.speed = 5.8;
    this.isAttacking = false;
    this.attackCooldown = 0;
    this.attackWeapon = 'sword'; // vũ khí của đòn đang diễn ra
    this.rangedFired = false;    // đòn bắn xa hiện tại đã phóng đạn chưa
    this.fireYaw = null;         // hướng mặt giữ trong lúc bắn (rad)
    this.aimCameraAngle = 0;     // góc camera khung hình gần nhất (hướng ngắm)
    this.onFire = null;          // callback (weaponInfo, cameraAngle) -> { x, z } hướng đã bắn | null (Game gắn)
    this.hurtTimer = 0;
    this.walkCycle = 0;
    this.stepTimer = 0;

    // Input
    this.keys = {
      w: false, s: false, a: false, d: false,
      ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false,
      space: false, shift: false
    };

    // Bán kính va chạm vật lý thon gọn
    this.radius = 0.35;

    // Model GLTF (gắn sau bằng attachModel; không có thì giữ nguyên hiệp sĩ khối hộp)
    this.anim = null;
    this.modelRoot = null;
    this.modelParts = null;   // { sword1h, sword1hOff, sword2h, shields: [...] }
    this.modelBodyMats = [];  // material thân (đã clone per-instance) để nhấp nháy khi đau
    this.modelWeaponMats = [];
    this.headBone = null;     // xương đầu (quà Đầu To)

    // Tạo Mesh 3D Hiệp sĩ
    this.mesh = new THREE.Group();
    this.initMesh();
    this.scene.add(this.mesh);

    // Bắt sự kiện phím & chuột
    this.initControls();
  }

  initMesh() {
    // Vật liệu
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x3d4454,
      metalness: 0.7,
      roughness: 0.3
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.8,
      roughness: 0.2
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xffcc99,
      roughness: 0.6
    });
    const plumeMat = new THREE.MeshStandardMaterial({
      color: 0xd92525,
      roughness: 0.4
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x5a3d28,
      roughness: 0.7
    });

    // Thân mình (Armor Torso)
    const torsoGeo = new THREE.BoxGeometry(0.5, 0.6, 0.35);
    this.torso = new THREE.Mesh(torsoGeo, armorMat);
    this.torso.position.y = 0.85;
    this.torso.castShadow = true;
    this.mesh.add(this.torso);

    // Viền thắt lưng vàng
    const beltGeo = new THREE.BoxGeometry(0.52, 0.12, 0.37);
    const belt = new THREE.Mesh(beltGeo, goldTrimMat);
    belt.position.y = -0.22;
    this.torso.add(belt);

    // Đầu & Mũ giáp (Helmet)
    const headGroup = new THREE.Group();
    headGroup.position.y = 0.5;

    const helmetGeo = new THREE.BoxGeometry(0.38, 0.38, 0.38);
    const helmet = new THREE.Mesh(helmetGeo, armorMat);
    helmet.castShadow = true;
    headGroup.add(helmet);

    // Khe mắt mũ giáp (Visor slit)
    const visorGeo = new THREE.BoxGeometry(0.3, 0.08, 0.1);
    const visorMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 0.02, 0.16);
    headGroup.add(visor);

    // Lông vũ đỏ trên đỉnh mũ giáp (Knight Plume)
    const plumeGeo = new THREE.BoxGeometry(0.1, 0.22, 0.25);
    const plume = new THREE.Mesh(plumeGeo, plumeMat);
    plume.position.set(0, 0.25, -0.05);
    headGroup.add(plume);

    this.torso.add(headGroup);
    this.headGroup = headGroup; // để quà "Đầu To" phóng đại đầu hiệp sĩ

    // Chân trái & Chân phải
    const legGeo = new THREE.BoxGeometry(0.18, 0.5, 0.2);
    this.leftLeg = new THREE.Mesh(legGeo, armorMat);
    this.leftLeg.position.set(-0.16, 0.3, 0);
    this.leftLeg.castShadow = true;
    this.mesh.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, armorMat);
    this.rightLeg.position.set(0.16, 0.3, 0);
    this.rightLeg.castShadow = true;
    this.mesh.add(this.rightLeg);

    // Tay trái + Khiên hiệp sĩ + Đoản kiếm trái (Dual Daggers)
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.35, 1.05, 0);

    const armGeo = new THREE.BoxGeometry(0.14, 0.45, 0.16);
    const leftArmMesh = new THREE.Mesh(armGeo, armorMat);
    leftArmMesh.position.y = -0.15;
    leftArmMesh.castShadow = true;
    this.leftArm.add(leftArmMesh);

    // Khiên (Shield)
    const shieldGeo = new THREE.BoxGeometry(0.08, 0.5, 0.35);
    this.shield = new THREE.Mesh(shieldGeo, goldTrimMat);
    this.shield.position.set(-0.08, -0.15, 0.1);
    this.shield.rotation.y = 0.2;
    this.leftArm.add(this.shield);

    // Dao găm lửa tay trái (Left Flame Dagger - dùng khi trang bị Song Đao)
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xff3300,
      emissive: 0xff4400,
      emissiveIntensity: 1.1,
      metalness: 0.8,
      roughness: 0.2
    });
    this.leftDagger = new THREE.Group();
    const lBlade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.02), flameMat);
    lBlade.position.set(0, 0, 0.3);
    lBlade.rotation.x = Math.PI / 2;
    this.leftDagger.add(lBlade);
    this.leftDagger.position.set(-0.05, -0.3, 0.1);
    this.leftDagger.visible = false;
    this.leftArm.add(this.leftDagger);

    // Cung dài trong tay trái (nhánh khối hộp): thân dọc, bụng cung hướng ra phía trước
    this.bowGroup = new THREE.Group();
    this.bowGroup.position.set(-0.05, -0.3, 0.3);
    this.bowGroup.add(createLongbow());
    this.bowGroup.visible = false;
    this.leftArm.add(this.bowGroup);

    this.mesh.add(this.leftArm);

    // Tay phải + Khung treo các loại Vũ Khí
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.35, 1.05, 0);

    const rightArmMesh = new THREE.Mesh(armGeo, armorMat);
    rightArmMesh.position.y = -0.15;
    rightArmMesh.castShadow = true;
    this.rightArm.add(rightArmMesh);

    // 1. Kiếm Thần Băng Giá (Enchanted Sword)
    this.swordGroup = new THREE.Group();
    this.swordGroup.position.set(0.05, -0.3, 0.15);

    const hiltGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.22, 6);
    const hilt = new THREE.Mesh(hiltGeo, leatherMat);
    hilt.rotation.x = Math.PI / 2;
    this.swordGroup.add(hilt);

    const guardGeo = new THREE.BoxGeometry(0.24, 0.05, 0.06);
    const guard = new THREE.Mesh(guardGeo, goldTrimMat);
    guard.position.z = 0.12;
    this.swordGroup.add(guard);

    const bladeGeo = new THREE.BoxGeometry(0.08, 0.85, 0.02);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x88eeff,
      emissive: 0x00ddff,
      emissiveIntensity: 1.2,
      metalness: 0.9,
      roughness: 0.1
    });
    this.blade = new THREE.Mesh(bladeGeo, bladeMat);
    this.blade.position.set(0, 0, 0.55);
    this.blade.rotation.x = Math.PI / 2;
    this.blade.castShadow = true;
    this.swordGroup.add(this.blade);
    this.rightArm.add(this.swordGroup);

    // 2. Búa Sét Hoàng Kim (Thunder Hammer)
    this.hammerGroup = new THREE.Group();
    this.hammerGroup.position.set(0.05, -0.3, 0.15);

    const hammerHaftGeo = new THREE.CylinderGeometry(0.035, 0.04, 0.85, 6);
    const hammerHaft = new THREE.Mesh(hammerHaftGeo, leatherMat);
    hammerHaft.rotation.x = Math.PI / 2;
    hammerHaft.position.z = 0.3;
    this.hammerGroup.add(hammerHaft);

    const hammerHeadGeo = new THREE.BoxGeometry(0.3, 0.38, 0.28);
    const hammerHeadMat = new THREE.MeshStandardMaterial({
      color: 0x555866,
      metalness: 0.7,
      roughness: 0.3
    });
    const hammerHead = new THREE.Mesh(hammerHeadGeo, hammerHeadMat);
    hammerHead.position.set(0, 0, 0.72);
    hammerHead.castShadow = true;
    this.hammerGroup.add(hammerHead);

    // Viền vàng phát sáng sấm sét quanh đầu búa
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0xffdd22,
      emissive: 0xffaa00,
      emissiveIntensity: 1.0,
      metalness: 0.9
    });
    const runeRing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.3), runeMat);
    runeRing.position.set(0, 0, 0.72);
    this.hammerGroup.add(runeRing);

    this.hammerGroup.visible = false;
    this.rightArm.add(this.hammerGroup);

    // 4. Phi tiêu trong tay phải (nhánh khối hộp; mesh dựng chung từ weaponMeshes.js)
    this.dartGroup = new THREE.Group();
    this.dartGroup.position.set(0.05, -0.3, 0.3);
    const dartMesh = createShuriken();
    dartMesh.rotation.x = -Math.PI / 2;
    dartMesh.scale.setScalar(1.4);
    this.dartGroup.add(dartMesh);
    this.dartGroup.visible = false;
    this.rightArm.add(this.dartGroup);

    // 3. Dao găm lửa tay phải (Right Flame Dagger)
    this.rightDagger = new THREE.Group();
    this.rightDagger.position.set(0.05, -0.3, 0.1);
    const rBlade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.02), flameMat);
    rBlade.position.set(0, 0, 0.3);
    rBlade.rotation.x = Math.PI / 2;
    this.rightDagger.add(rBlade);
    this.rightDagger.visible = false;
    this.rightArm.add(this.rightDagger);

    this.mesh.add(this.rightArm);

    // Ánh sáng cá nhân của người chơi (Personal Hero Aura Light)
    this.heroLight = new THREE.PointLight(0xfffaed, 3.2, 11, 1.4);
    this.heroLight.position.set(0, 1.8, 0);
    this.mesh.add(this.heroLight);

    // Vệt chém kiếm khí (Crescent Slash Wave Effect) - ĐẶT 100% PHÍA TRƯỚC MẶT HIỆP SĨ (+Z)
    const slashTex = getSlashWaveTexture();
    const arcGeo = new THREE.RingGeometry(0.85, 1.82, 28, 1, 0, Math.PI * 0.92);
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0x00ffff,
      map: slashTex || null,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.slashArc = new THREE.Mesh(arcGeo, arcMat);
    this.slashArc.rotation.x = Math.PI / 2; // +Y trong hình học quay vào +Z phía TRƯỚC mặt!
    this.slashArc.position.set(0, 0.88, 0.55);
    this.mesh.add(this.slashArc);

    // Vòng cổ ngữ Lốc Kiếm Thần (chỉ hiện khi xoay)
    const spinTex = getRuneCircleTexture('#ffb020');
    this.spinRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 3.85, 44),
      new THREE.MeshBasicMaterial({
        color: 0xffb020,
        map: spinTex || null,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.spinRing.rotation.x = -Math.PI / 2;
    this.spinRing.position.y = 0.08;
    this.spinRing.visible = false;
    this.mesh.add(this.spinRing);

    // Hào quang Khiên Thần hộ thể (chỉ hiện khi shieldCharges > 0)
    const shieldSigilTex = getRuneCircleTexture('#44bbff');
    this.shieldAura = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.92, 24),
      new THREE.MeshBasicMaterial({
        color: 0x44ccff,
        map: shieldSigilTex || null,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.shieldAura.rotation.x = -Math.PI / 2;
    this.shieldAura.position.y = 0.06;
    this.shieldAura.visible = false;
    this.mesh.add(this.shieldAura);

    // Khối pha lê băng lục giác bao quanh khi bị đóng băng
    this.iceBlock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.72, 1.95, 6),
      new THREE.MeshStandardMaterial({
        color: 0x77ddff,
        emissive: 0x1166aa,
        emissiveIntensity: 0.45,
        roughness: 0.15,
        metalness: 0.25,
        transparent: true,
        opacity: 0.52,
        flatShading: true,
        depthWrite: false
      })
    );
    this.iceBlock.position.y = 0.98;
    this.iceBlock.visible = false;
    this.mesh.add(this.iceBlock);
  }

  // Gắn model hiệp sĩ KayKit (GLTF) thay khối hộp: khối hộp chỉ bị ẩn (không xoá) để code cũ vẫn tham chiếu được.
  // Giữ hiển thị: slashArc, spinRing, iceBlock, heroLight. lib thiếu 'knight' -> giữ khối hộp, trả false.
  attachModel(lib) {
    if (!lib || !lib.has || !lib.has(PLAYER_MODEL) || this.modelRoot) return false;
    let inst;
    try {
      inst = lib.instantiate(PLAYER_MODEL);
    } catch (err) {
      console.warn('[Model] không dựng được model hiệp sĩ, dùng khối hộp:', err);
      return false;
    }
    // Ẩn các phần khối hộp (arm group chứa luôn kiếm / búa / dao / khiên cũ)
    [this.torso, this.leftLeg, this.rightLeg, this.leftArm, this.rightArm].forEach((o) => { if (o) o.visible = false; });

    // Tìm mesh vũ khí / khiên theo tên thật trong Knight.glb
    const byName = {};
    inst.root.traverse((o) => { if (o.name) byName[o.name] = o; });
    this.modelParts = {
      sword1h: byName['1H_Sword'] || null,
      sword1hOff: byName['1H_Sword_Offhand'] || null,
      sword2h: byName['2H_Sword'] || null,
      shields: ['Round_Shield', 'Badge_Shield', 'Rectangle_Shield', 'Spike_Shield'].map((n) => byName[n]).filter(Boolean)
    };
    // Vũ khí: clone material riêng từng mesh (tô emissive theo vũ khí); thân: clone dùng chung để nhấp nháy khi đau
    const weaponMeshes = [this.modelParts.sword1h, this.modelParts.sword1hOff, this.modelParts.sword2h].filter(Boolean);
    const isWeapon = (m) => weaponMeshes.includes(m);
    this.modelBodyMats = cloneInstanceMaterials(inst.root, isWeapon);
    this.modelWeaponMats = [];
    for (const w of weaponMeshes) {
      if (w.material) {
        w.material = w.material.clone();
        this.modelWeaponMats.push(w.material);
      }
    }
    this.headBone = byName.head || null;

    // Vũ khí đợt 5 gắn vào xương (thiếu xương / thiếu model -> phần đó bỏ qua, rơi về nhánh cũ trong applyModelWeapon)
    this.attachExtraWeapons(lib, inst);

    this.mesh.add(inst.root);
    this.modelRoot = inst.root;
    this.anim = new AnimController(inst.root, inst.clips, PLAYER_ANIM_MAP);
    this.anim.setLocomotion(0);
    this.applyModelWeapon(this.currentWeapon);
    return true;
  }

  // Gắn vũ khí dựng bằng code + dao găm / ống tên KayKit vào xương của model đã dựng (inst = kết quả lib.instantiate)
  attachExtraWeapons(lib, inst) {
    const parts = this.modelParts;
    // Tỉ lệ chuẩn hoá của model (xương con kế thừa): mesh dựng bằng code tính theo mét thật nên nhân 1/scale để bù
    const modelNode = inst.root.children && inst.root.children[0];
    const S = modelNode && modelNode.scale && modelNode.scale.x > 1e-4 ? modelNode.scale.x : 1;
    const mount = (obj, spec, scale = 1) => {
      const bone = findBone(inst.root, spec.bone);
      if (!bone) return null;
      obj.position.fromArray(spec.pos);
      obj.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
      obj.scale.setScalar(scale);
      obj.visible = false;
      bone.add(obj);
      return obj;
    };
    // Mesh dựng bằng code: bọc trong Group đã bù tỉ lệ model (geometry/material dùng chung, KHÔNG dispose)
    const codeHolder = (meshObj, spec) => {
      const holder = new THREE.Group();
      holder.add(meshObj);
      return mount(holder, spec, (spec.scale || 1) / S);
    };
    parts.hammer = codeHolder(createThunderHammer(), PLAYER_WEAPON_MOUNT.hammer);
    parts.bow = codeHolder(createLongbow(), PLAYER_WEAPON_MOUNT.bow);
    parts.dart = codeHolder(createShuriken(), PLAYER_WEAPON_MOUNT.dart);

    // Dao găm KayKit cho Song Đao: cùng chỗ + hướng với kiếm 1 tay của từng bên; tô emissive đỏ cam bằng material clone riêng
    this.modelDaggerMats = [];
    const addDagger = (sourceMesh, boneName) => {
      if (!lib.has || !lib.has('weapons/dagger')) return null;
      const bone = findBone(inst.root, boneName);
      if (!bone) return null;
      let d;
      try { d = lib.instantiate('weapons/dagger'); } catch (err) { return null; }
      this.modelDaggerMats.push(...cloneInstanceMaterials(d.root));
      if (sourceMesh) {
        d.root.position.copy(sourceMesh.position);
        d.root.quaternion.copy(sourceMesh.quaternion);
      }
      d.root.visible = false;
      bone.add(d.root);
      return d.root;
    };
    parts.daggerR = addDagger(parts.sword1h, 'handslot.r');
    parts.daggerL = addDagger(parts.sword1hOff, 'handslot.l');
    for (const m of this.modelDaggerMats) {
      if (m.emissive) { m.emissive.setHex(0xff4400); m.emissiveIntensity = 0.8; }
    }

    // Ống tên KayKit sau lưng (chỉ hiện khi cầm cung); không thấy xương chest -> không gắn
    parts.quiver = null;
    if (lib.has && lib.has('weapons/quiver')) {
      try {
        const q = lib.instantiate('weapons/quiver');
        parts.quiver = mount(q.root, PLAYER_WEAPON_MOUNT.quiver);
      } catch (err) { parts.quiver = null; }
    }
  }

  // Hiện/ẩn vũ khí của model theo loại đang cầm (song song với nhánh khối hộp cũ)
  applyModelWeapon(type) {
    const parts = this.modelParts;
    if (!parts) return;
    const vis = (o, v) => { if (o) o.visible = v; };
    // Có dao găm KayKit / búa dựng bằng code thì dùng chúng; thiếu thì rơi về kiếm 1 tay / kiếm 2 tay của Knight (cách cũ)
    vis(parts.sword1h, type === 'sword' || (type === 'daggers' && !parts.daggerR));
    vis(parts.sword1hOff, type === 'daggers' && !parts.daggerL);
    vis(parts.sword2h, type === 'hammer' && !parts.hammer);
    vis(parts.hammer, type === 'hammer');
    vis(parts.daggerR, type === 'daggers');
    vis(parts.daggerL, type === 'daggers');
    vis(parts.bow, type === 'bow');
    vis(parts.quiver, type === 'bow');
    vis(parts.dart, type === 'darts');
    // Khiên tròn chỉ khi cầm kiếm; các khiên khác luôn ẩn
    parts.shields.forEach((sh, i) => { sh.visible = (type === 'sword' && i === 0); });
    // Emissive nhận diện vũ khí chỉ còn dùng cho nhánh dự phòng (kiếm Knight thay thế): Búa vàng, Song Đao đỏ cam
    const glow = (type === 'hammer' && !parts.hammer) ? [0xffcc00, 0.6] : ((type === 'daggers' && !parts.daggerR) ? [0xff4400, 0.8] : [0x000000, 0]);
    for (const m of this.modelWeaponMats) {
      if (!m.emissive) continue;
      m.emissive.setHex(glow[0]);
      m.emissiveIntensity = glow[1];
    }
  }

  // Nhấp nháy đỏ khi bị đau (nhánh có model): đổi emissive material thân thay vì torso.material.color
  updateModelBlink() {
    if (!this.modelRoot) return;
    const on = this.hurtTimer > 0 && Math.floor(this.hurtTimer * 15) % 2 === 0;
    for (const m of this.modelBodyMats) {
      if (!m.emissive) continue;
      m.emissive.setHex(on ? 0xff2222 : 0x000000);
      m.emissiveIntensity = on ? 0.9 : 0;
    }
  }

  initControls() {
    window.addEventListener('keydown', (e) => {
      // Đang gõ trong ô nhập (bảng giả lập) thì không điều khiển nhân vật
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
      const key = e.key.toLowerCase();
      // Phím di chuyển đọc theo e.code (vị trí phím vật lý): bộ gõ tiếng Việt / IME đổi e.key
      // thành "Process", "â", "đ"... làm trạng thái phím lệch -> nhân vật khựng khi đang giữ phím
      const moveKey = MOVE_CODES[e.code];
      if (moveKey) this.keys[moveKey] = true;
      else if (this.keys[key] !== undefined) this.keys[key] = true;
      if (e.key.startsWith('Arrow')) this.keys[e.key] = true;

      // Phím Space chém kiếm
      if (e.code === 'Space') {
        if (e.repeat) return;
        this.keys.space = true;
        this.attack();
      }

      // Phím số 1-5 và phím Q để đổi vũ khí (e.code: không phụ thuộc bộ gõ)
      if (e.code === 'Digit1' || e.code === 'Numpad1') this.switchWeapon('sword');
      if (e.code === 'Digit2' || e.code === 'Numpad2') this.switchWeapon('hammer');
      if (e.code === 'Digit3' || e.code === 'Numpad3') this.switchWeapon('daggers');
      if (e.code === 'Digit4' || e.code === 'Numpad4') this.switchWeapon('bow');
      if (e.code === 'Digit5' || e.code === 'Numpad5') this.switchWeapon('darts');
      if (e.code === 'KeyQ' && !e.repeat) this.cycleWeapon();

      // Phím R: Lốc Kiếm Thần khi Nộ đầy
      if (e.code === 'KeyR' && !e.repeat) this.startSpin();

      // Phím B để bật/tắt Bot Tự Động
      if (e.code === 'KeyB' && !e.repeat) {
        this.toggleAutoBot();
      }
    });

    window.addEventListener('keyup', (e) => {
      const key = e.key.toLowerCase();
      const moveKey = MOVE_CODES[e.code];
      if (moveKey) this.keys[moveKey] = false;
      else if (this.keys[key] !== undefined) this.keys[key] = false;
      if (e.key.startsWith('Arrow')) this.keys[e.key] = false;
      if (e.code === 'Space') this.keys.space = false;
    });

    window.addEventListener('blur', () => {
      for (const k in this.keys) {
        this.keys[k] = false;
      }
    });

    // Chuyển tab / thu nhỏ cửa sổ: nhả hết phím để không bị kẹt chạy khi quay lại
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          for (const k in this.keys) this.keys[k] = false;
        }
      });
    }
  }

  // Đổi vũ khí đang cầm
  switchWeapon(type) {
    if (!this.weaponTypes[type] || this.currentWeapon === type) return;
    this.currentWeapon = type;
    const w = this.weaponTypes[type];
    this.attackCooldown = 0.15; // Giảm nhẹ cooldown khi đổi vũ khí

    // Cập nhật tốc độ di chuyển theo loại vũ khí
    this.speed = this.baseSpeed * w.speedMult;

    // Ẩn/Hiện mô hình vũ khí tương ứng
    this.swordGroup.visible = (type === 'sword');
    this.hammerGroup.visible = (type === 'hammer');
    this.rightDagger.visible = (type === 'daggers');
    this.leftDagger.visible = (type === 'daggers');
    this.bowGroup.visible = (type === 'bow');
    this.dartGroup.visible = (type === 'darts');
    this.shield.visible = (type !== 'daggers' && type !== 'bow'); // Song đao / cung giữ tay trái -> cất khiên
    this.applyModelWeapon(type); // nhánh có model: đổi mesh kiếm / búa / song đao / khiên của model

    // Đổi màu vệt chém kiếm
    this.slashArc.material.color.setHex(w.arcColor);

    // Âm thanh rút/trang bị vũ khí
    if (this.audio && this.audio.playWeaponSwitch) {
      this.audio.playWeaponSwitch();
    }

    // Hiệu ứng tia sáng đổi vũ khí quanh nhân vật
    if (this.particles) {
      this.particles.spawnHitSparks(this.mesh.position, w.sparkColor, 12);
    }

    // Bắn callback báo cho HUD cập nhật giao diện
    if (this.onWeaponChange) {
      this.onWeaponChange(w);
    }

    // Streamer tự đổi sang vũ khí khác loại tạm thời -> huỷ vũ khí tạm
    if (this.tempWeapon && this.tempWeapon.type !== type) this.tempWeapon = null;
  }

  // Quà tặng vũ khí tạm thời (có đếm ngược)
  grantWeapon(type, seconds) {
    if (!this.weaponTypes[type]) return;
    if (this.tempWeapon && this.tempWeapon.type === type) {
      this.tempWeapon.remaining = Math.min(300, this.tempWeapon.remaining + seconds);
      return;
    }
    this.switchWeapon(type);
    this.tempWeapon = { type, remaining: Math.min(300, seconds) };
  }

  // Hồi máu (giảm dần: quá 100 HP trong 10s gần nhất chỉ hồi 50%). Trả về số máu thực hồi
  heal(amount) {
    if (this.isDead || !(amount > 0)) return 0;
    const now = Date.now();
    this.healLog = this.healLog.filter((h) => now - h.t < 10000);
    const recent = this.healLog.reduce((sum, h) => sum + h.amount, 0);
    const fullPart = Math.max(0, Math.min(amount, this.healCap - recent));
    const effective = fullPart + (amount - fullPart) * 0.5;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + effective);
    const healed = Math.round(this.hp - before);
    this.healLog.push({ t: now, amount });
    if (this.particles && this.particles.spawnHitSparks) {
      this.particles.spawnHitSparks(this.mesh.position, 0x33ff88, 14);
    }
    return healed;
  }

  static emptyStatMods() {
    const z = () => ({ up: { pct: 0, t: 0 }, down: { pct: 0, t: 0 } });
    return { damage: z(), speed: z(), atkspeed: z() };
  }

  // Tăng / giảm chỉ số tạm thời: thời gian cộng dồn (trần 120s), % lấy mức cao nhất đang có
  applyStatMod(stat, dir, pct, seconds) {
    if (!Object.hasOwn(this.statMods, stat) || (dir !== 'up' && dir !== 'down')) return false;
    if (!(pct > 0) || !(seconds > 0)) return false;
    const m = this.statMods[stat][dir];
    const cap = dir === 'down' ? 80 : 200;
    m.pct = Math.min(cap, m.t > 0 ? Math.max(m.pct, pct) : pct);
    m.t = Math.min(120, m.t + seconds);
    return true;
  }

  // Hệ số nhân của 1 chỉ số (damage / speed / atkspeed), tối thiểu 0.2
  statMult(stat) {
    const s = this.statMods && this.statMods[stat];
    if (!s) return 1;
    const up = s.up.t > 0 ? 1 + s.up.pct / 100 : 1;
    const down = s.down.t > 0 ? 1 - s.down.pct / 100 : 1;
    return Math.max(0.2, up * down);
  }

  // Sát thương sau hiệu ứng chỉ số
  scaledDamage(base) {
    return Math.max(1, Math.round(base * this.statMult('damage')));
  }

  // Tăng tổng thanh máu (kèm hồi đúng lượng tăng), trần 1000. Trả về lượng thực tăng
  addMaxHp(amount) {
    if (this.isDead || !(amount > 0)) return 0;
    const before = this.maxHp;
    this.maxHp = Math.min(1000, Math.round(this.maxHp + amount));
    const gained = this.maxHp - before;
    this.hp = Math.min(this.maxHp, this.hp + gained);
    if (gained > 0 && this.particles && this.particles.spawnHitSparks) {
      this.particles.spawnHitSparks(this.mesh.position, 0xff4477, 18);
    }
    return gained;
  }

  // Cộng khiên chặn đòn (tối đa 10)
  addShield(charges) {
    this.shieldCharges = Math.min(10, this.shieldCharges + charges);
  }

  // Quà troll lên streamer. Trả về true nếu có hiệu lực (freeze bị miễn nhiễm -> false).
  // darkness / meteor không thuộc Player (main.js xử lý) nên trả về false.
  applyTroll(effect, seconds) {
    const ts = this.trollState;
    const def = TROLL_DEFAULTS[effect];
    // Object.hasOwn: chặn tên lạ đi qua prototype ("constructor", "__proto__"...)
    if (!Object.hasOwn(TROLL_DEFAULTS, effect) || !Object.hasOwn(ts, effect) || effect === 'freezeImmune') return false;
    if (!def) return false;
    if (effect === 'freeze') {
      if (ts.freeze > 0 || ts.freezeImmune > 0) return false;
      ts.freeze = Math.min(def.cap, seconds > 0 ? seconds : def.seconds);
      return true;
    }
    ts[effect] = Math.min(def.cap, ts[effect] + (seconds > 0 ? seconds : def.seconds));
    return true;
  }

  // Cộng Nộ (kẹp trong [0, rageMax]); trả về lượng thực cộng
  addRage(amount) {
    if (this.isDead || !(amount > 0)) return 0;
    const before = this.rage;
    this.rage = Math.min(this.rageMax, this.rage + amount);
    return this.rage - before;
  }

  // Lốc Kiếm Thần: cần Nộ đầy, không đang đóng băng / chuyển tầng
  startSpin() {
    if (this.isDead || this.inputLocked || this.spinTimer > 0) return false;
    if (this.trollState.freeze > 0) return false;
    if (this.rage < this.rageMax) return false;
    this.rage = 0;
    this.spinTimer = 1.2;
    this.spinTickTimer = 0; // tick đầu tiên ngay lập tức
    if (this.audio && this.audio.playRage) this.audio.playRage();
    if (this.particles && this.particles.spawnHitSparks) {
      this.particles.spawnHitSparks(this.mesh.position, 0xffb020, 24);
    }
    return true;
  }

  // main.js gọi mỗi frame: true nếu tới lượt gây sát thương (mỗi 0.3s trong 1.2s xoay)
  consumeSpinTick() {
    if (!this.spinTickPending) return false;
    this.spinTickPending = false;
    return true;
  }

  // Đặt lại trạng thái live khi chơi lại
  resetLiveState() {
    this.shieldCharges = 0;
    this.tempWeapon = null;
    this.healLog = [];
    this.trollState = { invert: 0, slow: 0, freeze: 0, freezeImmune: 0, bighead: 0 };
    this.statMods = Player.emptyStatMods();
    this.maxHp = this.baseMaxHp;
    this.hp = Math.min(this.hp, this.maxHp);
    this.rage = 0;
    this.spinTimer = 0;
    this.spinTickPending = false;
    this.inputLocked = false;
    this.lastDamageSource = null;
    if (this.headGroup) this.headGroup.scale.setScalar(1);
    if (this.headBone) this.headBone.scale.setScalar(1);
    if (this.anim) this.anim.revive(); // chơi lại sau khi chết: xoá trạng thái Death_A
    if (this.spinRing) this.spinRing.visible = false;
    if (this.shieldAura) this.shieldAura.visible = false;
    if (this.iceBlock) this.iceBlock.visible = false;
    this.switchWeapon('sword');
  }

  // Luân chuyển vũ khí kế tiếp (1 -> 2 -> 3 -> 4 -> 5 -> 1)
  cycleWeapon() {
    const list = ['sword', 'hammer', 'daggers', 'bow', 'darts'];
    const idx = list.indexOf(this.currentWeapon);
    const nextType = list[(idx + 1) % list.length];
    this.switchWeapon(nextType);
  }

  // Bật/Tắt chế độ Bot Tự Động
  toggleAutoBot() {
    this.isAutoBot = !this.isAutoBot;
    if (this.onAutoBotToggle) {
      this.onAutoBotToggle(this.isAutoBot);
    }
  }

  // Lấy chỉ số vũ khí hiện tại
  getCurrentWeaponInfo() {
    return this.weaponTypes[this.currentWeapon];
  }

  attack() {
    if (this.isAttacking || this.isDead || this.attackCooldown > 0) return;
    // Đóng băng / đang xoay Lốc Kiếm / chuyển tầng: không chém
    if (this.trollState.freeze > 0 || this.spinTimer > 0 || this.inputLocked) return;
    this.isAttacking = true;
    this.attackProgress = 0;

    const w = this.weaponTypes[this.currentWeapon];
    const atkMult = this.statMult('atkspeed');
    this.attackSpeedMult = atkMult; // giữ nguyên tốc độ của đòn đang diễn ra
    this.attackCooldown = w.cooldown / atkMult;
    this.hitEnemies = new Set(); // Reset danh sách quái đã dính đòn trong nhát chém này
    this.attackWeapon = this.currentWeapon;
    this.rangedFired = false;
    // Hoạt ảnh model theo vũ khí (clip dài hơn đòn gameplay ~0.24s nên ép về ~0.45s; bắn xa dùng thời lượng riêng)
    if (this.anim) this.anim.playOnce('attack', { variant: this.currentWeapon, duration: (w.ranged ? w.projectile.animDuration : ANIM_DURATIONS.playerAttack) / atkMult });

    if (w.ranged) {
      // Bắn xa: quay mặt về hướng ngắm (camera) ngay; đạn phóng ở fireRanged() khi attackProgress tới releaseAt
      this.fireYaw = Math.atan2(-Math.sin(this.aimCameraAngle), -Math.cos(this.aimCameraAngle));
      this.mesh.rotation.y = this.fireYaw;
      return;
    }

    // Phát âm thanh tương ứng với từng vũ khí
    if (this.currentWeapon === 'hammer') {
      if (this.audio.playHammer) this.audio.playHammer();
    } else if (this.currentWeapon === 'daggers') {
      if (this.audio.playDagger) this.audio.playDagger();
    } else {
      this.audio.playSlash();
    }
  }

  // Buông tay: âm thanh + nhờ hệ đạn (Game gắn onFire) phóng đạn; hệ đạn trả hướng thực sự bắn (có hỗ trợ ngắm) để xoay mặt
  fireRanged(w) {
    if (this.audio) {
      if (w.id === 'bow' && this.audio.playBowShot) this.audio.playBowShot();
      else if (w.id === 'darts' && this.audio.playDartThrow) this.audio.playDartThrow();
    }
    if (!this.onFire) return;
    const dir = this.onFire(w, this.aimCameraAngle);
    if (dir && Number.isFinite(dir.x) && Number.isFinite(dir.z)) {
      this.fireYaw = Math.atan2(dir.x, dir.z);
      this.mesh.rotation.y = this.fireYaw;
    }
  }

  // source (tuỳ chọn): { owner, label } — chỉ lưu lại vào lastDamageSource khi đòn thực sự gây mất máu
  takeDamage(amount, source = null) {
    // Chặn sát thương không hợp lệ (NaN / âm / vô hạn) làm hỏng máu
    if (!Number.isFinite(amount) || amount <= 0) return;
    if (this.hurtTimer > 0 || this.isDead) return;
    // Lốc Kiếm Thần: bất tử trong lúc xoay
    if (this.spinTimer > 0) return;
    // Khiên từ quà: chặn trọn một đòn
    if (this.shieldCharges > 0) {
      this.shieldCharges -= 1;
      this.hurtTimer = 0.3;
      if (this.particles && this.particles.spawnHitSparks) {
        this.particles.spawnHitSparks(this.mesh.position, 0x44aaff, 14);
      }
      return;
    }
    const hpBefore = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    this.lastDamageSource = source || null;
    if (this.anim && this.hp > 0) this.anim.playOnce('hit', { duration: ANIM_DURATIONS.playerHit });
    // Móc tuỳ chọn cho bảng xếp hạng: (số máu thực mất, nguồn)
    if (this.onDamaged) this.onDamaged(hpBefore - this.hp, this.lastDamageSource);
    this.hurtTimer = 0.5;
    this.audio.playHurt();
    this.particles.spawnHitSparks(this.mesh.position, 0xff2222, 16);

    if (this.hp <= 0) {
      this.isDead = true;
      if (this.anim) this.anim.die();
      this.audio.playGameOver();
    }
  }

  update(delta, map, cameraAngle = 0, mouseAimPoint = null) {
    this.aimCameraAngle = cameraAngle;
    // Model GLTF: mixer chạy trước, các nhánh dưới (bighead...) ghi đè xương sau đó
    if (this.anim) this.anim.update(delta);
    if (this.isDead) {
      // Hiệu ứng ngã khi chết (có model thì Death_A lo, không xoay thân)
      if (!this.anim && this.mesh.rotation.x > -Math.PI / 2) {
        this.mesh.rotation.x -= delta * 3;
      }
      return;
    }

    // Đếm ngược vũ khí tạm thời từ quà tặng
    if (this.tempWeapon) {
      this.tempWeapon.remaining -= delta;
      if (this.tempWeapon.remaining <= 0) {
        this.tempWeapon = null;
        this.switchWeapon('sword');
      }
    }

    // Đếm ngược các hiệu ứng troll
    const ts = this.trollState;
    if (ts.invert > 0) ts.invert = Math.max(0, ts.invert - delta);
    if (ts.slow > 0) ts.slow = Math.max(0, ts.slow - delta);
    if (ts.bighead > 0) ts.bighead = Math.max(0, ts.bighead - delta);
    for (const k in this.statMods) {
      const m = this.statMods[k];
      if (m.up.t > 0) m.up.t = Math.max(0, m.up.t - delta);
      if (m.down.t > 0) m.down.t = Math.max(0, m.down.t - delta);
    }
    if (ts.freeze > 0) {
      ts.freeze -= delta;
      if (ts.freeze <= 0) {
        ts.freeze = 0;
        ts.freezeImmune = 6; // miễn nhiễm đóng băng 6s sau khi tan
      }
    } else if (ts.freezeImmune > 0) {
      ts.freezeImmune = Math.max(0, ts.freezeImmune - delta);
    }
    if (this.iceBlock) this.iceBlock.visible = ts.freeze > 0;
    if (this.shieldAura) {
      this.shieldAura.visible = this.shieldCharges > 0;
      if (this.shieldAura.visible) this.shieldAura.rotation.z += delta * 2.5;
    }
    if (this.anim) this.anim.freeze(ts.freeze > 0); // đóng băng: dừng thời gian mixer
    if (this.headGroup) {
      const target = ts.bighead > 0 ? 2.5 : 1;
      const cur = this.headGroup.scale.x;
      this.headGroup.scale.setScalar(cur + (target - cur) * Math.min(1, delta * 8));
      if (this.headBone) this.headBone.scale.setScalar(this.headGroup.scale.x); // model: phóng đại xương đầu
    }

    // Giảm thời gian bất tử khi bị đau
    if (this.hurtTimer > 0) {
      this.hurtTimer -= delta;
      // Nhấp nháy đỏ
      const isBlink = Math.floor(this.hurtTimer * 15) % 2 === 0;
      this.torso.material.color.setHex(isBlink ? 0xff3333 : 0x3d4454);
    } else {
      this.torso.material.color.setHex(0x3d4454);
    }
    this.updateModelBlink();

    if (this.attackCooldown > 0) {
      this.attackCooldown -= delta;
    }

    // Hoạt ảnh chém kiếm vung mạnh ra PHÍA TRƯỚC mặt (Không chém sau lưng)
    if (this.isAttacking) {
      const aw = this.weaponTypes[this.attackWeapon] || this.weaponTypes[this.currentWeapon];
      // Bắn xa: đòn kéo dài đúng thời lượng hoạt ảnh (≈ hồi chiêu), buông đạn một lần ở releaseAt
      this.attackProgress += delta * (aw.ranged ? 1 / aw.projectile.animDuration : 4.2) * (this.attackSpeedMult || 1);
      if (aw.ranged && !this.rangedFired && this.attackProgress >= aw.projectile.releaseAt) {
        this.rangedFired = true;
        // Bị đóng băng / đang Lốc Kiếm / chuyển tầng giữa lúc giương cung -> huỷ phát bắn (không chỉ chặn lúc bấm)
        const blocked = this.isDead || this.trollState.freeze > 0 || this.spinTimer > 0 || this.inputLocked;
        if (!blocked) this.fireRanged(aw);
      }
      if (this.attackProgress < 1.0) {
        const p = this.attackProgress;
        if (p < 0.2) {
          // Lấy đà nhẹ
          const t = p / 0.2;
          this.rightArm.rotation.x = 0.25 * t;
          this.rightArm.rotation.y = 0.45 * t;
          this.rightArm.rotation.z = 0.25 * t;
          this.slashArc.material.opacity = 0;
        } else if (p < 0.75) {
          // Chém vút một đường hình cánh cung ra PHÍA TRƯỚC ngực
          const t = (p - 0.2) / 0.55;
          this.rightArm.rotation.x = 0.25 - 1.65 * t; // Đưa tay vươn hẳn ra TRƯỚC mặt
          this.rightArm.rotation.y = 0.45 - 2.1 * t;  // Chém ngang từ phải qua trái
          this.rightArm.rotation.z = 0.25 - 0.6 * t;
          // Cung / phi tiêu (bắn xa) không hiện vệt chém
          this.slashArc.material.opacity = aw.ranged ? 0 : Math.sin(t * Math.PI) * 0.9;
          this.slashArc.rotation.z = -0.3 + t * 1.6;
        } else {
          // Thu kiếm về tư thế ban đầu
          const t = (p - 0.75) / 0.25;
          this.rightArm.rotation.x = -1.4 * (1 - t);
          this.rightArm.rotation.y = -1.65 * (1 - t);
          this.rightArm.rotation.z = -0.35 * (1 - t);
          this.slashArc.material.opacity = 0;
        }
      } else {
        this.isAttacking = false;
        this.rightArm.rotation.set(0, 0, 0);
        this.slashArc.material.opacity = 0;
      }
    }

    // Lốc Kiếm Thần: xoay tròn 1.2s, mỗi 0.3s báo main.js gây sát thương
    if (this.spinTimer > 0) {
      this.spinTimer -= delta;
      this.spinTickTimer -= delta;
      if (this.spinTickTimer <= 0) {
        this.spinTickTimer += 0.3;
        this.spinTickPending = true;
      }
      this.mesh.rotation.y += delta * Math.PI * 2 * 3.2;
      // Lốc Kiếm: giữ xoay thân bằng code như cũ (clip Spinning chỉ vung tay, không xoay thân); clip lặp trong spinTimer
      if (this.anim) this.anim.playLoop('spin');
      this.rightArm.rotation.x = -1.4;
      if (this.spinRing) {
        this.spinRing.visible = true;
        this.spinRing.rotation.z += delta * 8;
      }
      if (this.spinTimer <= 0) {
        this.spinTimer = 0;
        if (this.anim) this.anim.stopLoop();
        if (this.spinRing) this.spinRing.visible = false;
        if (!this.isAttacking) this.rightArm.rotation.set(0, 0, 0);
      }
      return;
    }

    // Đóng băng / chuyển tầng: đứng im
    if (ts.freeze > 0 || this.inputLocked) return;

    // Nhận diện phím di chuyển
    let inputX = 0;
    let inputZ = 0;

    if (this.keys.w || this.keys.ArrowUp) inputZ -= 1;
    if (this.keys.s || this.keys.ArrowDown) inputZ += 1;
    if (this.keys.a || this.keys.ArrowLeft) inputX -= 1;
    if (this.keys.d || this.keys.ArrowRight) inputX += 1;

    // Troll "Đảo Phím": đảo W/S và A/D
    if (ts.invert > 0) {
      inputX = -inputX;
      inputZ = -inputZ;
    }

    const isMoving = inputX !== 0 || inputZ !== 0;

    if (isMoving) {
      const len = Math.sqrt(inputX * inputX + inputZ * inputZ);
      inputX /= len;
      inputZ /= len;

      // Chuyển hướng di chuyển theo góc xoay ngang của Camera hiện tại
      const sin = Math.sin(cameraAngle);
      const cos = Math.cos(cameraAngle);

      const moveX = inputZ * sin + inputX * cos;
      const moveZ = inputZ * cos - inputX * sin;

      const currentSpeed = this.speed * (this.keys.shift ? 1.35 : 1.0) * (ts.slow > 0 ? 0.5 : 1) * this.statMult('speed');
      const targetX = this.mesh.position.x + moveX * currentSpeed * delta;
      const targetZ = this.mesh.position.z + moveZ * currentSpeed * delta;

      // Xử lý va chạm và trượt tường mượt mà (Ngăn chặn khựng/kẹt)
      if (map && map.resolveMovement) {
        const resolved = map.resolveMovement(this.mesh.position.x, this.mesh.position.z, targetX, targetZ, this.radius);
        this.mesh.position.x = resolved.x;
        this.mesh.position.z = resolved.z;
      } else {
        this.mesh.position.x = targetX;
        this.mesh.position.z = targetZ;
      }

      // Xoay mặt nhân vật theo hướng di chuyển mượt mà
      const targetAngle = Math.atan2(moveX, moveZ);
      let diff = targetAngle - this.mesh.rotation.y;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      // Làm mượt theo hàm mũ: xoay đều tay dù khung hình dài ngắn khác nhau (trước: diff * delta * 14)
      this.mesh.rotation.y += diff * (1 - Math.exp(-14 * delta));

      // Hoạt ảnh model: chạy theo tỉ lệ tốc độ thực / tốc độ gốc (bị làm chậm thì chuyển sang đi bộ)
      if (this.anim) {
        const ratio = currentSpeed / this.baseSpeed;
        this.anim.setLocomotion(ratio, ratio < 0.7 ? 'walk' : 'run');
      }

      // Hoạt ảnh bước đi
      this.walkCycle += delta * (this.keys.shift ? 14 : 10);
      const swing = Math.sin(this.walkCycle) * 0.55;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      if (!this.isAttacking) {
        this.leftArm.rotation.x = -swing * 0.6;
        this.rightArm.rotation.x = swing * 0.6;
      }

      // Phát âm thanh bước chân
      this.stepTimer += delta;
      if (this.stepTimer > (this.keys.shift ? 0.24 : 0.32)) {
        this.audio.playStep();
        this.stepTimer = 0;
      }
    } else {
      // Khi đứng yên: Luôn luôn xoay mặt về hướng camera đang nhắm tới
      const camForwardAngle = Math.atan2(-Math.sin(cameraAngle), -Math.cos(cameraAngle));
      let diff = camForwardAngle - this.mesh.rotation.y;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      this.mesh.rotation.y += diff * (1 - Math.exp(-15 * delta)); // mượt theo hàm mũ

      // Đứng yên (Idle reset)
      if (this.anim) this.anim.setLocomotion(0);
      this.leftLeg.rotation.x *= 0.8;
      this.rightLeg.rotation.x *= 0.8;
      if (!this.isAttacking) {
        this.leftArm.rotation.x *= 0.8;
        this.rightArm.rotation.x *= 0.8;
      }
    }

    // Đang bắn xa: giữ mặt hướng về phía bắn (ghi đè xoay theo hướng chạy / camera ở trên)
    if (this.isAttacking && this.fireYaw !== null) {
      const aw2 = this.weaponTypes[this.attackWeapon];
      if (aw2 && aw2.ranged) this.mesh.rotation.y = this.fireYaw;
    }
  }
}
