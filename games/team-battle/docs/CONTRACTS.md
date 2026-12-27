# CONTRACTS — hợp đồng giữa các module (nguồn sự thật duy nhất)

## 0. Chung
- ES module, JS thuần. Đơn vị khoảng cách = "mét" của thế giới game; thời gian = giây.
- `three` import dạng `import * as THREE from 'three';`
- Mỗi hàm `create*` trả về object thường (không class). Không biến toàn cục.

## 1. Toạ độ & phe
- Sân: x ∈ [-9, 9], z ∈ [-16, 16], y hướng lên. Camera nhìn từ phía +z, màn hình dọc 9:16.
- Phe 0 "Đỏ": căn cứ ở z=+15, hành quân về phía -z (dir = -1). Phe 1 "Xanh": căn cứ z=-15, hành quân về +z (dir = +1).
- Màu: Đỏ 0xfe2c55, Xanh 0x25f4ee.

## 2. `src/core/config.js` (export có tên, đúng như sau)
```js
export const ARENA = { halfW: 9, halfD: 16, baseZ: 15 };
export const TEAMS = [
  { id: 0, name: 'Đỏ',   color: 0xfe2c55, css: '#fe2c55', baseZ:  15, dir: -1 },
  { id: 1, name: 'Xanh', color: 0x25f4ee, css: '#25f4ee', baseZ: -15, dir:  1 },
];
export const KIND = { SOLDIER: 0, GIANT: 1, HERO: 2 };
export const SKILL = { RAGE: 'rage', HEAL: 'heal', METEOR: 'meteor' };
export const LIMITS = { maxPerTeam: 300, maxBigPerTeam: 12, maxFx: 400 };
export const BASE_HP = 1500;
export const LIKE_MAX_SPAWN = 8;          // tối đa lính sinh ra cho 1 sự kiện like
export const FOLLOW_SPAWN = 2;            // lính cho follow/share
export const ROUND_END_SECONDS = 6;
export const RAGE_SECONDS = 8;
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
// Từ khoá chọn phe (so khớp sau khi chuẩn hoá: chữ thường, bỏ dấu, bỏ khoảng trắng thừa).
export const TEAM_ALIASES = [
  ['1', 'do', 'red', 'team1', 'phe1', 'phedo', 'dodo'],
  ['2', 'xanh', 'blue', 'team2', 'phe2', 'phexanh', 'cyan'],
];
```

## 3. Sự kiện chuẩn hoá — `src/core/events.js`
```js
// Event: { type, userId, nickname, text?, likeCount?, giftName?, coins? }
export const EVENT_TYPES = ['chat', 'like', 'gift', 'follow', 'share', 'join'];
export function parseTeamChoice(text)  // -> 0 | 1 | null  (dùng TEAM_ALIASES, khớp CẢ chuỗi sau chuẩn hoá, hoặc từ đầu tiên)
export function normalizeEvent(raw)    // -> Event | null  (loại type lạ; userId = String; nickname cắt 24 ký tự, rỗng -> 'Ẩn danh';
                                       //    text cắt 100; likeCount kẹp 1..100; coins kẹp 1..100000, mặc định 1 với gift)
```
Mọi nguồn sự kiện (mô phỏng, TikTok) đều phát ra Event đã qua `normalizeEvent`.

## 4. Nguồn sự kiện (event source)
```js
// Mọi source: { onEvent(cb), start(), stop() }  — cb(event) nhận Event chuẩn hoá.
createSimSource(root: HTMLElement)        // src/events/sim-source.js  (chế độ B)
createIpcSource(api)                      // src/events/ipc-source.js  (chế độ A, api = window.teamBattle)
```
`window.teamBattle` (preload, contextBridge):
```js
connectTikTok(username: string) -> Promise<{ ok: boolean, error?: string }>
disconnectTikTok() -> Promise<void>
onTikTokEvent(cb: (event) => void) -> unsubscribe
onTikTokStatus(cb: ({ state: 'connecting'|'connected'|'disconnected'|'error', message?: string }) => void) -> unsubscribe
loadData() -> Promise<object|null>
saveData(obj: object) -> Promise<void>
```
Kênh IPC: `tiktok:connect`, `tiktok:disconnect`, `tiktok:event`, `tiktok:status`, `data:load`, `data:save`.
Bridge (main process): `createTikTokBridge({ onEvent, onStatus }) -> { connect(username), disconnect() }`; `onEvent` nhận Event chuẩn hoá.

## 5. Mô phỏng (`src/sim/*`, KHÔNG import three, KHÔNG đụng DOM)
### units.js
```js
export const UNIT_DEFS = [  // index = KIND
  { name:'Lính',     hp:40,  damage:6,  range:0.9, speed:2.2, cooldown:0.8, radius:0.25, scale:1   },
  { name:'Khổng lồ', hp:600, damage:40, range:1.8, speed:1.2, cooldown:1.4, radius:0.9,  scale:3   },
  { name:'Tướng',    hp:220, damage:22, range:1.2, speed:2.6, cooldown:0.7, radius:0.45, scale:1.6 },
];
export function unitDef(kind)
```
### grid.js / rng.js (src/core/rng.js)
```js
createGrid(cellSize, halfW, halfD) -> { clear(), insert(id, x, z), query(x, z, r, fn) }  // fn(id) cho mọi id trong các ô chạm vòng tròn; người gọi tự kiểm khoảng cách chính xác
createRng(seed) -> { next() /*[0,1)*/, range(a,b) /*float*/, int(a,b) /*[a,b] nguyên*/ }   // mulberry32, cùng seed cùng dãy
```
### world.js
```js
createWorld(seed = 1) -> world
world = {
  time, rng, cap /* = 2*maxPerTeam + 2*maxBigPerTeam... dùng LIMITS */,
  x, z, hp, maxHp, cd: Float32Array(cap),          // vị trí, máu, hồi chiêu
  team, kind, alive: Uint8Array(cap),               // alive: 1 = còn sống
  target: Int16Array(cap),                          // -1 chưa có mục tiêu (cứ tiến), >=0 chỉ số lính địch, -2 = căn cứ địch
  owner: Array(cap),                                // userId hoặc null
  bases: [{hp, maxHp}, {hp, maxHp}],
  rageUntil: [0, 0],                                // world.time đến lúc hết cuồng nộ của từng phe
  fx: [],                                           // hàng đợi hiệu ứng cho renderer (xem dưới)
  timers: [],                                       // [{ at, run(world) }] chạy khi world.time >= at
  stats: { kills: [0,0], spawned: [0,0] },
}
spawnUnit(world, team, kind, ownerId = null) -> index | -1   // -1 nếu phe đã đạt maxPerTeam (lính) hoặc maxBigPerTeam (khổng lồ+tướng). Tái dùng ô trống. Sinh gần căn cứ nhà: z = baseZ + dir*1.5 (phía trước căn cứ, trong sân), x ngẫu nhiên ±0.8*halfW.
killUnit(world, i)
countTeam(world, team, kind = null) -> number                // số đang sống
damageBase(world, team, amount)                              // trừ máu căn cứ phe `team`, kẹp >= 0, đẩy fx {type:'basehit'}
step(world, dt)                                              // dt kẹp <= 0.05; chạy timers -> stepCombat -> stepMovement; world.time += dt
drainFx(world) -> Fx[]                                       // trả mảng hiện có và làm rỗng; giữ tối đa LIMITS.maxFx (bỏ cũ)
resetWorld(world)                                            // xoá hết lính, hồi đầy căn cứ, time=0 giữ nguyên rng
```
Fx: `{ type: 'spawn'|'hit'|'death'|'basehit'|'meteor'|'heal'|'rage', x, z, team, kind?, radius? }`
### movement.js / combat.js
```js
stepMovement(world, dt)  // tiến về phía mục tiêu (hoặc cứ tiến về căn cứ địch theo dir), dừng khi trong tầm đánh, đẩy nhau tách ra (dùng grid), kẹp trong sân. Cuồng nộ: speed x1.5.
stepCombat(world, dt)    // dựng grid, mỗi lính tìm địch gần nhất trong bán kính 6 (giữ mục tiêu cũ nếu còn sống & còn trong 8), trong tầm thì đánh khi cd<=0 (hit fx), tới sát căn cứ địch (|z - baseZ_địch| <= range+1.5) thì đánh căn cứ. Cuồng nộ: damage x1.5. Lính chết -> killUnit + fx 'death' + stats.kills.
```
### skills.js
```js
applySkill(world, team, skillId)   // SKILL.RAGE: rageUntil[team]=time+RAGE_SECONDS, fx 'rage'.
                                   // SKILL.HEAL: căn cứ nhà +20% maxHp (kẹp), mọi lính nhà +50% maxHp (kẹp), fx 'heal'.
                                   // SKILL.METEOR: đẩy 10 timer cách nhau 0.15s; mỗi cái rơi ở vị trí ngẫu nhiên nửa sân phía địch, bán kính 2.2, gây 80 sát thương lính địch trong bán kính, fx 'meteor' {radius:2.2}; lính chết xử lý đúng như combat (killUnit + fx 'death' + stats.kills[team]).
```
### match.js
```js
createMatch() -> match = { players: Map, round: 1, wins: [0,0], state: 'playing'|'ended', winner: null|0|1, endTimer: 0, allTime: Map }
assignTeam(match, userId, nickname, preferred = null) -> team   // preferred 0|1 thì theo; null thì phe ít người hơn (hoà -> phe 0). Người đã có phe: giữ nguyên trừ khi `preferred` khác và state==='playing' thì đổi.
getTeam(match, userId) -> 0|1|null
addScore(match, userId, points)                                  // cộng điểm vòng này + allTime
topPlayers(match, n = LEADERBOARD_SIZE, allTime = false) -> [{ userId, nickname, team, score }]  // giảm dần
teamCounts(match) -> [n0, n1]
tickMatch(match, world, dt) -> 'continue'|'ended'|'reset'      // thấy bases[t].hp<=0 khi playing -> ended, winner = phe còn lại, wins[winner]++, endTimer=ROUND_END_SECONDS; khi ended đếm lùi tới 0 -> resetWorld(world), round++, players đổi score vòng về 0 (giữ phe & allTime), state='playing' -> trả 'reset'
serialize(match) -> { wins:[n,n], allTime:[{userId,nickname,score}] }   // chỉ lưu tối đa 200 người điểm cao nhất
restore(match, data)
```
### director.js
```js
createDirector({ world, match }) -> { handle(event) -> { text, team } | null }
```
Luật: `chat`/`join`: nếu `parseTeamChoice(text)` ≠ null thì assignTeam(…, preferred) và trả feed "<nick> vào phe <Tên phe>"; không thì null. `like`: người chưa có phe -> tự cân bằng; sinh min(likeCount, LIKE_MAX_SPAWN) lính, +điểm bằng số lính sinh được. `gift`: tra GIFT_TIERS theo coins -> spawn hoặc applySkill, +điểm = coins. `follow`/`share`: sinh FOLLOW_SPAWN lính. Khi match.state !== 'playing' thì bỏ qua (trả null). Feed `team` = phe của người đó.

## 6. Render (`src/render/*`, `src/ui/*`)
```js
createScene(canvas) -> { renderer, scene, camera, resize(w, h), render(), dispose() }   // camera phối cảnh nghiêng nhìn sân dọc, KHÔNG shadow
buildArena(scene) -> { update(dt, world) }            // mặt đất (textures.js), tường, 2 căn cứ (models.js) + thanh máu căn cứ theo world.bases, cây/đá trang trí
createCrowd(scene) -> { update(world, dt) }           // InstancedMesh lính (KIND.SOLDIER) mỗi phe 1 mesh, count = số lính sống, hoạt ảnh nhún/lắc nhẹ theo world.time
createBigUnits(scene) -> { update(world, dt) }        // khổng lồ & tướng: hồ bơi mesh dựng sẵn, bật/tắt theo world.alive
createFx(scene) -> { consume(world), update(dt) }     // consume gọi drainFx(world) rồi sinh hạt/vòng nổ (pool, tối đa LIMITS.maxFx)
createHud(root) -> { update(match, world), pushFeed({text, team}), setStatus(text) }  // DOM: thanh máu 2 căn cứ, bảng xếp hạng top 10, nhật ký sự kiện, biểu ngữ thắng vòng, trạng thái kết nối
createMenu(root, { onStart }) -> { destroy() }        // onStart({ mode: 'sim'|'tiktok', username })
```
## 7. Asset sinh bằng code
```js
// src/assets/models.js — mọi hàm trả THREE.BufferGeometry đã gộp, có thuộc tính 'color' (vertex colors), gốc toạ độ ở chân, cao theo +y
buildSoldierGeometry(teamColor)   // cao ~1.0
buildGiantGeometry(teamColor)     // cao ~1.0 (scale xử lý ngoài theo UNIT_DEFS.scale)
buildHeroGeometry(teamColor)      // cao ~1.0
buildBaseGeometry(teamColor)      // tháp/lâu đài rộng ~3, cao ~3
buildTreeGeometry()  buildRockGeometry()
// src/assets/textures.js
generateGroundPixels(size, seed) -> Uint8Array RGBA (size*size*4)   // cỏ có hoa văn caro nhẹ + nhiễu
makeGroundTexture(size = 256) -> THREE.DataTexture                  // RepeatWrapping, needsUpdate = true
generateSpritePixels(size) -> Uint8Array RGBA                       // chấm tròn mờ dần (cho hạt)
makeSpriteTexture(size = 64) -> THREE.DataTexture
// src/assets/audio.js
SOUND_KINDS = ['spawn','hit','death','gift','meteor','win','heal','rage']
synthSamples(kind, sampleRate) -> Float32Array     // thuần toán học, không WebAudio
createAudio() -> { play(kind), setVolume(v), setMuted(b) }   // AudioContext tạo lười khi gọi play lần đầu; chống spam: mỗi kind tối đa 1 lần / 60ms, toàn cục tối đa 24 lần/giây
```
## 8. Ghép game
```js
// src/game.js
createGame({ canvas, hudRoot, source, storage }) -> { start(), stop() }
//   storage = { loadData(), saveData(obj) } (async). Vòng lặp requestAnimationFrame, bước cố định 1/60s tối đa 5 bước/khung.
//   Nối: source.onEvent -> director.handle -> hud.pushFeed + audio; mỗi khung world.step -> arena/crowd/big/fx.update -> scene.render -> hud.update.
//   Lưu serialize(match) qua storage.saveData mỗi khi kết thúc vòng và mỗi 60 giây.
// src/main.js: menu -> chọn nguồn (sim: createSimSource, tiktok: createIpcSource(window.teamBattle)) -> createGame -> start.
```
