// Hằng số cấu hình dùng chung cho toàn game.
// Sân đấu và hai phe: toạ độ, màu sắc, hướng hành quân.
export const ARENA = { halfW: 9, halfD: 16, baseZ: 15 };
export const TEAMS = [
  { id: 0, name: 'Đỏ',   color: 0xfe2c55, css: '#fe2c55', baseZ:  15, dir: -1 },
  { id: 1, name: 'Xanh', color: 0x25f4ee, css: '#25f4ee', baseZ: -15, dir:  1 },
];
// Phân loại quân và kỹ năng.
export const KIND = { SOLDIER: 0, GIANT: 1, HERO: 2 };
// Hằng số điều khiển quà tặng.
export const GIFT_CONTROL = {
  SLOW_SECONDS: 8, // Thời gian làm chậm kéo dài (giây)
  SLOW_MOVE: 0.5, // Hệ số tốc độ di chuyển khi bị chậm
  SLOW_ATTACK: 0.6, // Hệ số tốc độ đánh khi bị chậm
  HEAL_COOLDOWN: 4, // Hồi chiêu hồi máu mỗi phe (giây)
  MONSTER_MAX_PER_EVENT: 3, // Tối đa quái thả ra mỗi sự kiện combo
  HEAL_MAX_PER_EVENT: 3, // Tối đa lần hồi máu mỗi sự kiện combo
  MONSTER_KIND: KIND.GIANT, // Loại quân được thả là Khổng lồ
};
export const SKILL = { RAGE: 'rage', HEAL: 'heal', METEOR: 'meteor', SLOW: 'slow' };
// Giới hạn số lượng để giữ hiệu năng ổn định.
export const LIMITS = { maxPerTeam: 300, maxBigPerTeam: 12, maxFx: 400 };
// Máu căn cứ và các mốc thời gian của vòng đấu.
export const BASE_HP = 1500;
export const LIKE_MAX_SPAWN = 8;          // tối đa lính sinh ra cho 1 sự kiện like
export const FOLLOW_SPAWN = 2;            // lính cho follow/share
export const ROUND_END_SECONDS = 6;
export const RAGE_SECONDS = 8;
// Kích thước bảng xếp hạng và khung nhìn dọc 9:16.
export const LEADERBOARD_SIZE = 10;
export const VIEW = { width: 540, height: 960 };
// Bậc quà theo tổng xu (coins). Dò từ trên xuống, lấy bậc đầu tiên có coins >= min.
export const GIFT_TIERS = [
  { min: 700, action: { type: 'skill', skill: 'meteor' } },
  { min: 300, action: { type: 'skill', skill: 'heal' } },
  { min: 100, action: { type: 'spawn', kind: 1, count: 1 } },   // Khổng lồ
  { min: 50,  action: { type: 'spawn', kind: 2, count: 1 } },   // Tướng
  { min: 20,  action: { type: 'skill', skill: 'rage' } },
  { min: 5,   action: { type: 'spawn', kind: 0, count: 10 } },
  { min: 1,   action: { type: 'spawn', kind: 0, count: 3 } },
];
// Vinh danh: ngưỡng xu, thời lượng và bảng tôn vinh.
export const HONOR = {
  THANKS_MIN_COINS: 20, // Số xu tối thiểu để hiện lời cảm ơn
  KING_MIN_COINS: 50, // Số xu tối thiểu để lên ngôi vua
  QUEUE_MAX: 4, // Số mục tối đa trong hàng chờ vinh danh
  THANKS_SECONDS: 3, // Thời gian hiển thị lời cảm ơn (giây)
  KING_SECONDS: 3.5, // Thời gian hiển thị ngôi vua (giây)
  DONOR_ROWS: 3, // Số dòng bảng vinh danh nhà tài trợ
  TIERS: [ // Các bậc vinh danh, giảm dần theo ngưỡng xu
    { min: 1000, name: 'Vua' },
    { min: 300, name: 'Tướng quân' },
    { min: 50, name: 'Hiệp sĩ' },
    { min: 1, name: 'Cổ động viên' },
  ],
};
// Từ khoá chọn phe (so khớp sau khi chuẩn hoá: chữ thường, bỏ dấu, bỏ khoảng trắng thừa).
export const TEAM_ALIASES = [
  ['1', 'do', 'red', 'team1', 'phe1', 'phedo', 'dodo'],
  ['2', 'xanh', 'blue', 'team2', 'phe2', 'phexanh', 'cyan'],
];
