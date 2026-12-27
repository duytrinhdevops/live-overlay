// Thông số cân bằng dùng chung cho mô phỏng, HUD và render Đua bi.
export const RACE = {
  maxMarbles: 120,
  lobbySeconds: 25,
  countdownSeconds: 5,
  maxRaceSeconds: 120,
  resultSeconds: 12,
  trackLength: 600,
  trackWidth: 14,
  marbleRadius: 0.45,
  baseSpeed: 14,
  speedJitter: 0.06,
  likeCooldown: 1.5,
  likeBoostSeconds: 0.9,
  likeBoostMult: 1.25,
  catchUpMax: 0.08,
};

export const MARBLE_COLORS = [
  '#fe2c55',
  '#25f4ee',
  '#f2b630',
  '#9b5cff',
  '#3ddc84',
  '#ff7a3d',
  '#4da3ff',
  '#ff5db1',
  '#e6e6e6',
  '#8bd450',
];

export const PHASES = {
  LOBBY: 'lobby',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  FINISHED: 'finished',
};
