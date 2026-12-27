export const TD = {
  cols: 11,
  rows: 17,
  cell: 2,
  baseHp: 20,
  maxTowers: 24,
  maxEnemies: 160,
  maxProjectiles: 96,
  maxLevel: 5,
  waveBreak: 6,
  resultSeconds: 10,
  ownerTowerLimit: 2,
  placeCooldown: 6,
  likeHasteSeconds: 1.2,
  likeHasteMult: 1.6,
  likeCooldown: 1.5,
  freezeSeconds: 4,
};

export const TOWER_TYPES = {
  cung: { id: 'cung', name: 'Cung thủ', range: 6.5, damage: 9, cooldown: 0.45, splash: 0, slow: 0, color: '#25f4ee' },
  phao: { id: 'phao', name: 'Pháo', range: 7.5, damage: 26, cooldown: 1.4, splash: 2.0, slow: 0, color: '#fe2c55' },
  bang: { id: 'bang', name: 'Trụ băng', range: 6.0, damage: 4, cooldown: 0.9, splash: 0, slow: 0.5, color: '#9fe8ff' },
};

export const ENEMY_TYPES = {
  grunt: { hp: 40, speed: 3.0, reward: 1, size: 0.6 },
  runner: { hp: 22, speed: 5.2, reward: 1, size: 0.45 },
  tank: { hp: 160, speed: 1.7, reward: 3, size: 0.85 },
  boss: { hp: 600, speed: 1.5, reward: 20, size: 1.6 },
};
