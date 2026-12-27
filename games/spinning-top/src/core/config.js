// Hằng số dùng chung cho toàn game. Đây là nguồn sự thật duy nhất: module khác chỉ import, không tự đặt số.
// Đơn vị: khoảng cách = pixel của khung ảo VIEW, thời gian = giây, vận tốc = px/giây.

export const VIEW = { width: 720, height: 1280 };          // khung dọc 9:16 của TikTok LIVE
export const ARENA = { cx: 360, cy: 540, r: 268 };         // sàn tròn (bán kính ban đầu) = mép viền neon của ảnh sàn

// ---- Con quay ----
export const TOP_RADIUS = 34;
export const TOP_MASS = 1;
export const SPIN_MAX = 100;            // đà quay đầy
export const SPIN_START = 100;
export const SPIN_OVERCHARGE = 120;     // like có thể nạp vượt SPIN_MAX tới mức này
export const SPIN_DECAY = 1.0;          // đà mất mỗi giây
export const MAX_SPEED = 550;          // trần tốc độ thường (V3: nâng để cú hất bay xa hơn)
export const MAX_SPEED_BOOST = 750;    // trần tốc độ khi đang tăng tốc

// ---- Vật lý ----
export const FRICTION = 0.6;            // v *= exp(-FRICTION * dt) (V3: ma sát cao để cú hất mạnh nhưng tan nhanh, ván không kết thúc ngay)
export const CENTER_PULL = 0.30;         // gia tốc kéo về tâm = CENTER_PULL * khoảng cách (lòng chảo nông: con quay còn dạo quanh sàn, không dồn cụm)
export const WOBBLE = 260;              // lực xô ngẫu nhiên (px/s) mỗi WOBBLE_INTERVAL giây, nhân theo đà quay
export const WOBBLE_INTERVAL = 0.4;
export const RESTITUTION = 0.9;         // độ nảy khi va chạm
export const HIT_SPIN_LOSS = 1.2;         // đà mất cơ bản cho một cú va chạm mạnh (HIT_REF_SPEED)
export const HIT_REF_SPEED = 400;       // tốc độ va chạm chuẩn (px/s) dọc pháp tuyến
export const HIT_MIN_SPEED = 80;        // dưới ngưỡng này không tính là "hit" (không mất đà, không phát sự kiện)
export const KO_CREDIT_SECONDS = 3;     // bị va chạm trong khoảng này trước khi rơi khỏi sàn thì người va chạm cuối được tính hạ gục (KO)
export const HIT_PAIR_COOLDOWN = 0.15;  // giây, giữa hai sự kiện hit của cùng một cặp
export const SHIELD_KNOCK_TAKEN = 0.4;  // khi có khiên chỉ nhận 40% lực hất
export const BOOST_ACCEL = 0.8;         // khi tăng tốc: v *= (1 + BOOST_ACCEL * dt)

// ---- Chiêu ----
export const SHIELD_SECONDS = 5;
export const BOOST_SECONDS = 4;
export const DASH_SPEED = 900;
export const DASH_SECONDS = 1.2;        // thời gian khối lượng nhân lên
export const DASH_MASS_MULT = 1.6;
export const DASH_SPIN_COST = 8;        // lao thẳng tốn đà: có rủi ro, không phải nút thắng
export const SHOCKWAVE_RADIUS = 160;
export const SHOCKWAVE_IMPULSE = 700;   // giảm tuyến tính theo khoảng cách, chỉ hất người khác
export const SHOCKWAVE_SPIN_COST = 10;
export const SPECIAL_COOLDOWN = 8;      // giây, cho mỗi con quay: dash/shockwave đang hồi thì quà lớn chỉ đổi thành khiên
export const REVIVE_SPIN = 50;
export const REVIVE_SHIELD_SECONDS = 3;
export const REVIVE_CUTOFF_SECONDS = 15; // hết đợt còn <= số giây này thì không hồi sinh nữa

// ---- Like ----
export const LIKE_SPIN = 0.5;           // đà cộng cho mỗi like
export const LIKE_MAX_PER_EVENT = 10;   // trần đà cộng cho một sự kiện like
export const LIKE_SPIN_CAP_ROUND = 35;  // tổng đà một người được nạp cho quay của mình trong một ván

// ---- Quà: dò từ trên xuống, lấy bậc đầu tiên có coins >= min ----
export const GIFT_TIERS = [
  { min: 299, power: 'shockwave' },
  { min: 99,  power: 'dash' },
  { min: 10,  power: 'shield' },
  { min: 1,   power: 'boost' },
];

// ---- Vòng chơi ----
export const REGISTER_SECONDS = 15;     // đếm ngược đăng ký
export const BATTLE_MAX_SECONDS = 90;
export const SHRINK_START = 60;         // từ giây này sàn thu nhỏ dần
export const SHRINK_MIN_RATIO = 0.6;    // bán kính sàn tại BATTLE_MAX_SECONDS = ARENA.r * tỉ lệ này
export const RESULTS_SECONDS = 8;
export const MAX_TOPS = 10;
export const MIN_TOPS = 8;              // ít hơn thì thêm bot cho đủ
export const LAUNCH_RING = 0.78;       // vòng xếp quay ở sảnh chờ VÀ lúc thả: bán kính ARENA.r * 0.78 (16 quay vừa đủ không chồng nhau)
export const LAUNCH_SPEED = 80;       // vận tốc tiếp tuyến lúc thả (đã đo bằng mô phỏng: 16 người ~49s, ~6 ca văng khỏi sàn)
export const LEADERBOARD_SIZE = 5;
export const FEED_SIZE = 6;
export const BOT_NAMES = ['Bot Sấm', 'Bot Chớp', 'Bot Lốc', 'Bot Bão', 'Bot Gió', 'Bot Lửa', 'Bot Băng', 'Bot Đá', 'Bot Thép', 'Bot Rồng', 'Bot Hổ', 'Bot Sói'];

// ---- Chống bão sự kiện / bão quà ----
export const LIMITS = {
  maxParticles: 300,        // hạt tối đa cùng lúc
  maxVoices: 6,             // âm thanh phát đồng thời tối đa
  sfxMinGapMs: 60,          // khoảng cách tối thiểu giữa hai lần phát cùng một loại âm
  eventsPerSecGlobal: 200,  // sự kiện thô tối đa mỗi giây (vượt thì bỏ)
  likeEventsPerSecPerUser: 5,
  actionsPerSecPerUser: 8,
  maxQueued: 200,           // hàng chờ ván sau
  maxFxPerSnapshot: 40,     // số sự kiện hiệu ứng tối đa trong một snapshot
};

// ---- Màu (cyan là màu chính, đỏ là màu phụ) ----
export const COLORS = { bg: '#0b0b12', primary: '#25f4ee', secondary: '#fe2c55', text: '#ffffff', dim: '#9aa0aa' };

// ---- Đồ hoạ (asset sinh bằng ChatGPT, xử lý ở assets/, hình học đã đo) ----
export const ASSET = {
  base: '/assets/',
  files: {
    backdrop: 'backdrop.webp', arena: 'arena.webp', blade: 'blade.webp',
    titleBanner: 'title-banner.webp', boardPanel: 'leaderboard-panel.webp', winnerCard: 'winner-card.webp',
  },
  arenaRimRatio: 0.837,    // bán kính vành neon (= mép sàn vật lý) / nửa cạnh ảnh arena
  arenaWallRatio: 0.986,   // bán kính ngoài của thành sàn / nửa cạnh ảnh
  bladeTipRatio: 0.965,    // bán kính mũi lưỡi / nửa cạnh ảnh blade
  bladeHubRatio: 0.455,    // bán kính hub rỗng / bán kính mũi lưỡi (nơi đặt ảnh đại diện)
  bladeScale: 1.25,        // bán kính mũi lưỡi khi vẽ = TOP_RADIUS * bladeScale
};

// ---- Bố cục màn hình dọc 720x1280 (px, gốc trên-trái). Khung ảnh vẽ đúng các hộp này ----
export const LAYOUT = {
  banner:  { x: 100, y: 4,    w: 520, h: 162 },   // banner tiêu đề (ảnh 3.2:1)
  pill:    { x: 190, y: 170,  w: 340, h: 44 },    // viên thuốc đồng hồ + số quay còn lại
  board:   { x: 30,  y: 852,  w: 660, h: 316 },   // khung bảng vinh danh (ảnh kéo giãn nhẹ)
  feed:    { x: 50,  y: 1166, w: 620, h: 84 },    // 4 dòng hoạt động (vẽ bằng code)
  hintY: 1268,
  winnerCard: { x: 140, y: 290, w: 440, h: 550 }, // thẻ vinh danh (ảnh 4:5)
};

// ---- V3: va chạm giật hơn, kỹ năng mới, vật phẩm trên sàn ----
export const HIT_IMPULSE_MULT = 1.2;    // nhân xung va chạm (>= HIT_MIN_SPEED): nảy/hất mạnh hơn; công thức mult = 1 + (HIT_IMPULSE_MULT - 1) * punch
export const HARD_HIT_SPEED = 300;      // tốc độ tiếp cận dọc pháp tuyến từ mức này là "cú đánh mạnh"
export const HARD_HIT_KICK = 70;       // vận tốc cộng thêm (px/s) dọc pháp tuyến cho cú đánh mạnh (nhân punch, chia theo nghịch khối lượng)
export const HEAL_SPIN = 30;            // hiệu ứng hồi đà
export const GIANT_SECONDS = 6;         // hiệu ứng khổng lồ: nặng gấp GIANT_MASS_MULT
export const GIANT_MASS_MULT = 2.2;
export const MAGNET_SECONDS = 6;        // hiệu ứng nam châm: nhặt vật phẩm xa hơn và hút vật phẩm lại gần
export const MAGNET_PICKUP_MULT = 3;
export const MAGNET_PULL_RADIUS = 170;
export const MAGNET_PULL_SPEED = 180;
export const SKILLS = ['boost', 'shield', 'heal', 'dash', 'shockwave', 'giant', 'magnet', 'revive'];
export const ITEM = {
  radius: 16, ttl: 14, blinkLast: 3, maxHard: 8, spawnRadiusRatio: 0.75,
  types: [
    { type: 'heal', weight: 3 }, { type: 'shield', weight: 2 }, { type: 'boost', weight: 2, after: 30 },  // after: chỉ rơi sau từng này giây của trận (đầu trận muốn tăng tốc phải tặng quà)
   
    { type: 'magnet', weight: 1.5 }, { type: 'giant', weight: 1 },
  ],
};
export const ITEM_COLORS = { heal: '#3ddc84', shield: '#25f4ee', boost: '#ffb020', magnet: '#b36bff', giant: '#ff4fa3' };

// ---- V5: tường rắn dội lại, máu trâu hơn (con quay chỉ bị loại khi hết đà) ----
export const WALL_RESTITUTION = 1.0;     // độ nảy khi đập tường (1 = dội lại nguyên tốc độ)
export const WALL_SPIN_LOSS = 0.12;       // đà mất cho cú đập tường mạnh (HIT_REF_SPEED); khiên chặn được
export const WALL_HIT_MIN_SPEED = 320;   // dưới tốc độ này đập tường chỉ nảy nhẹ (không mất đà, không phát sự kiện)
export const HIT_GRACE = 0.35;            // giây "miễn thương" sau mỗi lần mất đà vì va chạm: tránh bị rút cạn khi chen chúc đầu trận
export const WALL_GRACE = 0.4;           // giây giữa hai lần mất đà/phát sự kiện vì đập tường của cùng một quay
export const SHRINK_DECAY_BONUS = 2.5;   // đà mất thêm mỗi giây khi sàn đã thu nhỏ hết cỡ (tăng dần theo tiến độ thu nhỏ) để ván luôn kết thúc
export const HIT_FRAIL_MULT = 3.0;       // quay đã yếu ăn đòn đau hơn: sát thương nhân thêm (1 - đà/SPIN_MAX) * HIT_FRAIL_MULT (đầy máu thì không đổi) -> kẻ kiệt sức ngã trước, cái chết rải ra thay vì dồn cục
export const DAMAGE_REF_TOPS = 8;        // sát thương va chạm nhân min(1, DAMAGE_REF_TOPS / số quay còn sống): đông thì mỗi cú nhẹ hơn, vắng dần thì nặng dần -> ván 8 và 16 người có nhịp tương đương

// ---- V6: dễ nhìn hơn khi đông quay ----
export const WARMUP_SECONDS = 15;        // đầu trận: tốc độ và lực hất tăng dần lên mức đầy trong khoảng này
export const WARMUP_IMPACT_START = 0.45;
export const WARMUP_SPEED_START = 0.30;  // trần tốc độ lúc vừa thả = 45% mức đầy (~315 px/s), tăng đều trong WARMUP_SECONDS
export const CROWD_REF_TOPS = 5;         // lực hất thêm và cú đẩy mạnh nhân min(1, CROWD_REF_TOPS / số quay còn sống): càng đông càng bật nhẹ
