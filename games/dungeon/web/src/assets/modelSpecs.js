// Dữ liệu thuần: ánh xạ nhân vật game -> model KayKit -> hoạt ảnh (tên clip THẬT trong file, đã khảo sát bằng
// scripts/inspect-models.mjs / inspect-runtime.mjs). Xương: three.js bỏ ký tự "." khỏi tên node nên
// "handslot.r" -> "handslotr" khi nạp bằng GLTFLoader (ModelLibrary.findBone chấp nhận cả hai dạng).

// Chiều cao đích (m) của từng model sau chuẩn hoá — khớp chiều cao model khối hộp cũ
export const MODEL_HEIGHTS = {
  knight: 1.8,
  skeleton_minion: 1.75,
  skeleton_warrior: 1.9,
  skeleton_rogue: 1.75,
  skeleton_mage: 1.8
};

// Mesh bị bỏ qua khi đo chiều cao (vũ khí / khiên / áo choàng thò ra ngoài thân)
export const MEASURE_EXCLUDE = /Sword|Shield|Cape|Cloak/i;

export const PLAYER_MODEL = 'knight';
export const PLAYER_ANIM_MAP = {
  idle: 'Idle',
  run: 'Running_A',
  walk: 'Walking_A',
  // Đợt 5: bow -> 2H_Ranged_Shoot (cung giữ tay trái, chọn theo khảo sát tư thế: tay trái duỗi thẳng, tay phải kéo dây),
  // darts -> Throw. Búa dùng lại 2H_Melee_Attack_Chop, Song Đao dùng lại Dualwield_Melee_Attack_Slice như cũ.
  attack: { sword: '1H_Melee_Attack_Slice_Horizontal', hammer: '2H_Melee_Attack_Chop', daggers: 'Dualwield_Melee_Attack_Slice', bow: '2H_Ranged_Shoot', darts: 'Throw' },
  spin: '2H_Melee_Attack_Spinning',
  hit: 'Hit_A',
  die: 'Death_A',
  cheer: 'Cheer'
};

const WARRIOR_MAP = {
  idle: 'Idle', run: 'Running_A', walk: 'Walking_A', attack: '1H_Melee_Attack_Chop',
  hit: 'Hit_A', die: 'Death_A', spawn: 'Spawn_Ground'
};

// type game -> { model, weapons: [[tên-vũ-khí, xương]], map, loco: { kind, speed }, tint }
export const ENEMY_MODEL_SPECS = {
  skeleton: {
    model: 'skeleton_minion',
    weapons: [['weapons/skeleton_axe', 'handslot.r']],
    map: { ...WARRIOR_MAP },
    loco: { kind: 'run', speed: 0.9 }
  },
  skeleton_elite: {
    model: 'skeleton_warrior',
    weapons: [['weapons/skeleton_blade', 'handslot.r']],
    map: { ...WARRIOR_MAP },
    loco: { kind: 'run', speed: 0.9 },
    tint: { color: 0xffd54a, emissive: 0xffd54a, emissiveIntensity: 0.18 }
  },
  archer: {
    model: 'skeleton_rogue',
    weapons: [['weapons/skeleton_crossbow', 'handslot.r']],
    map: { idle: 'Idle', run: 'Running_A', back: 'Walking_Backwards', shoot: '1H_Ranged_Shoot', hit: 'Hit_A', die: 'Death_A', spawn: 'Spawn_Ground' },
    loco: { kind: 'run', speed: 0.8 }
  },
  knight: {
    model: 'skeleton_warrior',
    weapons: [['weapons/skeleton_blade', 'handslot.r'], ['weapons/skeleton_shield', 'handslot.l']],
    map: { idle: 'Idle_Combat', walk: 'Walking_A', attack: '1H_Melee_Attack_Chop', block: 'Block_Hit', hit: 'Hit_A', die: 'Death_A', spawn: 'Spawn_Ground' },
    loco: { kind: 'walk', speed: 0.9 },
    tint: { color: 0x5a4a8a, emissive: 0x2a1a5a, emissiveIntensity: 0.15 }
  },
  mage: {
    model: 'skeleton_mage',
    weapons: [['weapons/skeleton_staff', 'handslot.r']],
    map: { idle: 'Idle', walk: 'Walking_A', cast: 'Spellcast_Shoot', summon: 'Spellcast_Summon', hit: 'Hit_A', die: 'Death_A', spawn: 'Spawn_Ground' },
    loco: { kind: 'walk', speed: 1.0 }
  }
};

// Gắn vũ khí dựng bằng code / KayKit lên xương Knight (đơn vị: mét thật cho mesh dựng bằng code — Player nhân 1/scale
// chuẩn hoá của model; vũ khí KayKit để nguyên đơn vị raw như kiếm). Chỉnh bằng mắt tại đây.
// Hệ trục khảo sát (scripts/inspect-weapons-pose.mjs): handslot.l/.r +Y = dọc cán kiếm; tư thế 2H_Ranged_Shoot: Z cục bộ của
// handslot.l hướng LÊN, -Y hướng về phía trước -> cung (trục dọc +Y, bụng +Z) quay +90° quanh X.
export const PLAYER_WEAPON_MOUNT = {
  hammer: { bone: 'handslot.r', pos: [0, 0, 0], rot: [0, 0, 0] },
  bow: { bone: 'handslot.l', pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0] },
  dart: { bone: 'handslot.r', pos: [0, 0.09, 0], rot: [0, 0, 0], scale: 1.3 },
  // Ống tên sau lưng (không gian xương chest, đơn vị raw; chest: +Y lên, +Z phía trước); nghiêng đỉnh về vai phải
  quiver: { bone: 'chest', pos: [-0.05, -0.05, -0.52], rot: [0, 0, 0.4] }
};

// Thời lượng (giây) các hoạt ảnh một lần — chỉnh bằng mắt tại đây
export const ANIM_DURATIONS = {
  playerBowShoot: 0.6,  // 2H_Ranged_Shoot 1.07s ép về ~0.6s (= hồi chiêu Cung); đầy dây ở ~35% clip
  playerDartThrow: 0.4, // Throw 1.37s ép về ~0.4s (= hồi chiêu Phi tiêu); buông tay ở ~50% clip
  playerAttack: 0.45,   // clip 1.07–1.63s ép về ~0.45s (đòn gameplay chỉ ~0.24s, sát thương trong 0.14s đầu)
  playerHit: 0.4,
  enemyAttack: 0.6,
  enemyShoot: 0.6,
  enemyCast: 0.8,
  enemySummon: 1.6,
  enemyBlock: 0.5,
  enemyHit: 0.4,
  spawn: 1.0,           // Spawn_Ground 1.3s ép về 1.0s = spawnTimer
  deathLinger: 1.2      // quái chết giữ xác thêm 1.2s
};
