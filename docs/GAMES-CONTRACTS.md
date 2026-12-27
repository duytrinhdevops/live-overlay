# GAMES-CONTRACTS — bộ dùng chung `games/_shared/` và hợp đồng hai game Đua bi, Thủ thành

Bổ sung cho `docs/CONTRACTS.md` (hợp đồng plugin vẫn y nguyên: `manifest.js`, `plugin.js mount(host, ctx)`, `styles.js`).
Quy tắc: game ĐƯỢC import `games/_shared/*.js` (đường dẫn `../../_shared/x.js` hoặc `../_shared/x.js`), KHÔNG import game khác, KHÔNG import `src/` của hub. `_shared` không phải game (không có manifest).
Ngôn ngữ chữ hiển thị: tiếng Việt có dấu. Mọi chữ người xem nhập gán bằng `textContent`.

## A. Sự kiện chuẩn (event) — `games/_shared/events.js`
`normalizeEvent(raw)` trả `{ type, userId, nickname, text?, likeCount?, giftName?, coins?, giftId? }` hoặc `null`. `type` thuộc `EVENT_TYPES = ['chat','like','gift','follow','share','join']`. nickname tối đa 24 ký tự ('Ẩn danh' nếu rỗng); `likeCount` 1..100; `coins` 1..100000.
Thêm hàm: `normalizeText(text) -> string` (chữ thường, bỏ dấu tiếng Việt, đ→d, bỏ ký tự lạ, gộp khoảng trắng) và `parseCommand(text) -> { cmd: string, args: string[] } | null`: chuẩn hoá bằng normalizeText, bỏ tiền tố '!' hoặc '/' ở đầu từ đầu tiên, `cmd` = từ đầu, `args` = các từ còn lại; rỗng -> null. Ví dụ `'!Trụ 3'` -> `{cmd:'tru', args:['3']}`; `'Cung'` -> `{cmd:'cung', args:[]}`.

## B. `games/_shared/rng.js`
`createRng(seed) -> { next():[0,1), int(min,max) (gồm cả hai đầu), range(a,b), pick(array), chance(p) }` (mulberry32; cùng seed cùng chuỗi). `export function hashString(str) -> uint32`.

## C. `games/_shared/ipcSource.js`
`createIpcSource(bridge, { username }) -> { onEvent(cb), onStatus(cb), async start(), async stop() }` — y hệt `games/team-battle/src/events/ipc-source.js` nhưng import `normalizeEvent` từ `./events.js`. `bridge` là `ctx.bridge` (`connectTikTok`, `disconnectTikTok`, `onTikTokEvent`, `onTikTokStatus`).

## D. `games/_shared/simSource.js` (nguồn sự kiện mô phỏng + bảng nút)
```js
createSimSource(root, { title, actions, userCount = 40, seed = 7, autoIntervalMs = 500, document? })
  -> { onEvent(cb), onStatus(cb), async start(), async stop() }
actions: Array<{ id: string, label: string, group?: string, weight?: number, build(user, rng) -> rawEvent|null }>
export function createSimUsers(rng, count) -> Array<{ userId, nickname }>
```
- `createSimUsers`: userId `sim-<n>`, nickname ghép `${noun} ${trait}` không trùng; nouns = ['Ong','Bướm','Bún','Ếch','Xôi','Bánh','Sói','Mèo','Gà','Cún','Khỉ','Thỏ'], traits = ['Muối','Gầy','Béo','Khéo','Thơm','Hũ','Cay','Ngáo','Sữa','Nóng','Vui','Nhanh'].
- `start()`: gắn bảng vào `root` (lớp `ss__`): `.ss` > `.ss__title`, các nhóm `.ss__group` (nhãn `.ss__group-title` + lưới nút `.ss__btn`, nhóm theo `action.group`, nhóm trống tên là 'Hành động'), nút `.ss__auto` 'Tự động chơi' (bật/tắt, thêm lớp `ss__auto--on`), dòng `.ss__hint` ('Phím Space: tự động chơi'). Bấm nút: chọn ngẫu nhiên một người dùng (rng) → `normalizeEvent(action.build(user, rng))` → phát tới mọi `onEvent`. Tự động: mỗi `autoIntervalMs` chọn action theo `weight` (mặc định 0 = không tự chọn; chỉ action weight>0 tham gia) rồi phát. Phím Space (keydown trên document, bỏ qua khi đang gõ trong input/textarea) bật/tắt tự động.
- `start()` phát status `{ state: 'connected', message: 'Chế độ mô phỏng' }`. `stop()` dừng timer, gỡ bảng và listener.
CSS bảng nằm ở `games/_shared/shared.css` (task riêng) với lớp `ss__`, `sm__`, `lb__`.

## E. `games/_shared/startMenu.js` (màn hình bắt đầu dùng chung)
```js
createStartMenu(root, { titleTop, titleAccent, subtitle, accent = '#25f4ee', brand: {name, logoUrl},
  bridgeAvailable, initialUsername, onUsernameChange(name), onStart({ mode: 'sim'|'tiktok', username }), onExit(), document? })
  -> { destroy(), setError(message) }
```
Lớp `sm__`: `.sm` (phủ toàn host, nền gradient tối bán trong suốt) > nút `.sm__exit` '← Live Overlay' (chỉ khi có onExit), `.sm__brand` (img `.sm__brand-logo` + `.sm__brand-name` = brand.name), `.sm__title` gồm `.sm__title-top` (titleTop) và `.sm__title-accent` (titleAccent, màu theo `accent` qua `style.color`), `.sm__subtitle`, nút `.sm__play` '▶ Chơi thử (mô phỏng bằng bàn phím)', khối `.sm__live` (input `.sm__input` placeholder '@tên TikTok' + nút `.sm__connect` 'Kết nối TikTok LIVE'; khi `bridgeAvailable` false: ô và nút `disabled` và có `.sm__hint` 'Chỉ có trong bản cài đặt'), `.sm__error` (aria-live), `.sm__legal` ('Kết nối TikTok cần mạng và dùng dịch vụ ký của bên thứ ba. Không liên kết với TikTok. Không thu thập dữ liệu của bạn.'). Tên TikTok kiểm `/^[A-Za-z0-9._]{2,24}$/` sau khi bỏ '@' đầu; hợp lệ thì gọi `onUsernameChange(name)` rồi `onStart({mode:'tiktok', username})`; sai thì `.sm__error` 'Tên TikTok chỉ gồm chữ, số, dấu chấm, gạch dưới (2-24 ký tự).'. Enter trong ô nhập = kết nối. `initialUsername` điền sẵn.

## F. `games/_shared/labels.js` (nhãn tên nổi)
`projectToScreen(camera, x, y, z, width, height, out) -> out {x, y, visible}`: dùng một `THREE.Vector3` dùng lại, `project(camera)`, đổi sang pixel (x: (nx*0.5+0.5)*width, y: (-ny*0.5+0.5)*height); `visible` = vector.z < 1 && |nx| ≤ 1.1 && |ny| ≤ 1.1.
`createLabelLayer(root, { max = 16, document? }) -> { update(items), destroy() }`; `items`: `Array<{ id, x, y, text, sub?, className?, opacity? }>` (toạ độ pixel trong `root`); dựng sẵn `max` phần tử `.lb` (div, `position:absolute`, `transform: translate(-50%,-100%)`, `.lb__text`, `.lb__sub`), mỗi lần `update` tái sử dụng/ẩn phần tử thừa (không tạo thêm), `className` được thêm vào lớp, bỏ phần tử vượt `max`.

## G. `games/_shared/sfx.js` (âm thanh tổng hợp thời gian thực, không mẫu âm)
`createSfx() -> { unlock(), play(name, { pan = 0, rate = 1, gain = 1 } = {}), setMuted(m), isMuted(), destroy() }`. Tên hợp lệ: `'blip','join','coin','boost','trap','boom','hit','win','lose','horn','countdown','levelup','freeze','laser'`. `AudioContext` tạo lười ở `unlock()` (nếu `globalThis.AudioContext || webkitAudioContext` không có thì mọi hàm là no-op, không ném lỗi). Mỗi âm = vài OscillatorNode + GainNode có envelope ngắn (≤ 1.2 s), ngắt tự động, tối đa 16 âm chồng nhau (bỏ qua âm thừa). Tên lạ → bỏ qua.

---
# Game 1 — Đua bi (`games/marble-race`)
Tổng quan: mỗi người xem là một viên bi. Sảnh chờ → đếm ngược → đua xuống dốc theo đường đua uốn lượn → bục vinh danh → sảnh chờ vòng mới (người đã chơi tự vào lại). Mô phỏng thuần (`src/sim`) không phụ thuộc Three.js/DOM.

## M1. `src/config.js`
```js
export const RACE = { maxMarbles: 120, lobbySeconds: 25, countdownSeconds: 5, maxRaceSeconds: 120, resultSeconds: 12,
  trackLength: 600, trackWidth: 14, marbleRadius: 0.45, baseSpeed: 14, speedJitter: 0.06,
  likeCooldown: 1.5, likeBoostSeconds: 0.9, likeBoostMult: 1.25, catchUpMax: 0.08 };
export const MARBLE_COLORS = ['#fe2c55','#25f4ee','#f2b630','#9b5cff','#3ddc84','#ff7a3d','#4da3ff','#ff5db1','#e6e6e6','#8bd450'];
export const PHASES = { LOBBY:'lobby', COUNTDOWN:'countdown', RACING:'racing', FINISHED:'finished' };
```
## M2. `src/sim/track.js`
`generateTrack(seed, { length = RACE.trackLength, width = RACE.trackWidth } = {}) -> track` với:
`track.length`, `track.width`, `track.sampleCount` (= Math.round(length/2)+1), `track.points` (Float32Array 3*sampleCount: x,y,z của đường tâm; mẫu i ứng với s = i*length/(sampleCount-1)), `track.bumpers` (mảng `{ s, lat, r }`, 14..22 cái, s trong [60, length-40], |lat| ≤ width/2-1.2, r 0.7..1.1, cách nhau ≥ 10 theo s), `track.pads` (mảng `{ s, lat, halfW }` 5..8 tấm tăng tốc, halfW 2..3, s trong [40, length-60]).
`sampleTrack(track, s, out) -> out { x, y, z, tx, ty, tz, nx, nz }`: nội suy tuyến tính theo s (kẹp 0..length), (tx,ty,tz) là vectơ tiếp tuyến chuẩn hoá, (nx,nz) là pháp tuyến ngang chuẩn hoá = (-tz, tx)/độ dài (mặt phẳng XZ). Vị trí thế giới của bi = tâm + n*lat (+ bán kính theo y).
Hình dạng: z = -s (đi về phía -z); x = A1*sin(s*f1+p1)+A2*sin(s*f2+p2) với A1≈18, A2≈7, f1≈0.011, f2≈0.027 (pha p1,p2 từ rng(seed)); y = -s*0.18 + 1.5*sin(s*0.03+p3) (dốc xuống). Mọi giá trị xác định theo seed.

## M3. `src/sim/race.js`
```js
createRace({ seed = 1, rng? }) -> race
race.state: 'lobby'|'countdown'|'racing'|'finished'; race.timer (giây còn lại của pha, lobby: giảm dần; racing: tăng dần từ 0); race.round (bắt đầu 1); race.track; race.count (số bi); 
SoA (Float32Array/Int32Array dung lượng RACE.maxMarbles): race.s, race.lat, race.speed, race.finishTime (-1 nếu chưa), race.boostUntil, race.boostMult, race.slowUntil, race.slowMult, race.big (1 hoặc 2.0 = siêu bi), race.rank (1-based, 0 nếu chưa xếp), race.userIds (mảng chuỗi), race.nicknames, race.colorIndex (Int32Array)
race.time: đồng hồ chạy suốt (giây) dùng cho boostUntil/slowUntil.
addMarble(userId, nickname, { late = false } = {}) -> index | -1   (-1 nếu đầy, đã tồn tại userId [trả về index cũ thay vì -1 khi đã tồn tại], hoặc đang 'racing'/'finished' mà late=false). late=true: cho phép khi 'racing', đặt s = (s nhỏ nhất của bi chưa về đích) - 3 (không dưới 0).
indexOf(userId) -> index | -1
boost(index, seconds, mult) ; slow(index, seconds, mult) ; makeBig(index, seconds)  (đặt big=2 trong seconds rồi về 1)
dropTrap(s, lat, { radius = 2.2, ttl = 12 } = {}) -> trap {id,s,lat,radius,expires}; race.traps (mảng sống)
stormAll(seconds) : mỗi bi nhận ngẫu nhiên (rng) một trong boost x1.5 hoặc slow x0.6 trong `seconds`
startNow() : từ lobby/countdown sang countdown ngay (đặt timer = countdownSeconds) nếu count >= 1
step(dt)
standings(limit = 10) -> Array<{ index, userId, nickname, colorIndex, s, rank, finished, finishTime }> (đã xếp: bi đã về đích xếp theo finishTime tăng, rồi các bi còn lại theo s giảm)
leader() -> index | -1
drain() -> Array<{ type, ... }> các sự kiện từ lần gọi trước rồi xoá: 'phase' {state}, 'finish' {index, rank, finishTime}, 'trap' {id,s,lat}, 'boost' {index}, 'join' {index}, 'win' {index}
nextRound() -> bắt đầu lobby mới: round+1, seed mới (seed+1), track mới, giữ lại danh sách người chơi (userId, nickname) với s=0,lat ngẫu nhiên đều quanh vạch, state 'lobby', timer = lobbySeconds
```
Luật `step(dt)` (dt kẹp 0..0.1):
- lobby: timer -= dt; hết giờ → nếu count>=1 sang countdown (timer = countdownSeconds), nếu count==0 thì timer = lobbySeconds lại. countdown: timer -= dt → 0 thì sang racing (timer=0, phát 'phase'). racing: timer += dt; bi về đích khi s ≥ track.length (đặt finishTime = timer, rank = số bi đã về + 1, phát 'finish'; người về nhất phát 'win'); kết thúc racing khi mọi bi đã về đích HOẶC timer ≥ maxRaceSeconds (bi chưa về được xếp theo s, finishTime = -1) → 'finished' (timer = resultSeconds). finished: timer -= dt → 0 thì nextRound().
- Chuyển động mỗi bi chưa về đích khi racing: `target = baseSpeed * personality[i] * (1 + 0.05*sin(time*1.7 + i)) * boostMul * slowMul * padMul * catchUp`; personality[i] = 1 ± speedJitter cố định theo bi (rng); boostMul = boostMult nếu time<boostUntil; slowMul = slowMult nếu time<slowUntil; padMul = 1.5 khi bi nằm trên tấm tăng tốc (|s-pad.s| < 2.5 && |lat-pad.lat| < halfW); catchUp = 1 + catchUpMax * (1 - rankFraction) với rankFraction = vị trí hạng/(số bi) (bi cuối nhận +catchUpMax, bi đầu +0); speed nội suy mượt: `speed += (target-speed)*min(1, 4*dt)`; `s += speed*dt`.
- Va chạm (O(n) nhờ mảng thứ tự theo s giữ sẵn bằng sắp xếp chèn): với mỗi cặp bi liền kề trong cửa sổ |Δs| < 1.0 và |Δlat| < 2*radius: đẩy lat hai bi ra xa nhau (mỗi bi nửa phần chồng lấn) và giảm tốc độ bi phía sau 3%. lat kẹp ±(width/2 - radius*big). Bumper: nếu |Δs| < r+radius và |Δlat| < r+radius: đẩy lat ra khỏi bumper, giảm tốc 12%. Bẫy: bi chạm bẫy (|Δs|<radius, |Δlat|<radius) và big==1 → slow(1.5s, 0.35) (một lần cho mỗi bi mỗi bẫy: nhớ bằng Set nhỏ hoặc Uint8 mask).
- Không cấp phát đối tượng trong `step` (dùng mảng dựng sẵn).
Test cần chứng minh: xác định theo seed; bi về đích; boost làm bi tới đích sớm hơn; bẫy làm chậm; 120 bi 20 giây mô phỏng < 1 giây CPU; nextRound giữ người chơi.

## M4. `src/sim/director.js`
`createDirector({ race, storage? }) -> { handle(event) -> feed | null, tick(dt), getWins() -> Array<{userId,nickname,wins}> (top 5) }`. `feed` = `{ text, kind }` (kind: 'join'|'boost'|'trap'|'gift'|'win'). Luật theo event.type:
- chat/join/follow/share: `race.addMarble(userId, nickname)`; nếu thêm mới → feed `${nickname} vào cuộc đua`; nếu đang racing và chưa có bi thì giữ trong hàng đợi `pending` (tự vào ở `nextRound`, gọi trong `tick` khi state=='lobby' và còn chỗ).
- like: nếu người đó có bi và cách lần trước ≥ likeCooldown: `boost(index, likeBoostSeconds, likeBoostMult)`.
- gift (coins): người tặng chưa có bi thì `addMarble(..., {late:true})`. Bậc: 1–9 xu: `boost(3s, x1.5)` cho bi của mình ('Tên lửa'); 10–49: bẫy dầu thả ngay phía trước bi dẫn đầu: `dropTrap(sLeader+18, lat ngẫu nhiên)` + boost 4s x1.5 cho mình ('Bẫy dầu'); 50–199: `slow` 3s x0.45 cho 3 bi dẫn đầu (trừ bi của mình) + boost 5s x1.7 cho mình ('Lốc xoáy'); 200–699: `makeBig(8s)` + boost 8s x1.4 ('Siêu bi'); ≥700: `race.stormAll(4)` + boost 6s x1.8 cho mình ('Bão tố'). Mỗi lần gọi feed `${nickname} tặng ${giftName}: ${tên bậc}!`.
- Khi race phát 'win' (qua `race.drain()` do game gọi `director.consume(events)`): tăng wins của người thắng (lưu vào `storage` nếu có: `{ wins: { [userId]: { nickname, wins } } }` qua `storage.saveData`, nạp bằng `load()` async).
Test: các luật trên bằng race giả/thật nhỏ.

## M5. Render (Three.js, không bóng đổ, không post-processing)
- `src/render/trackMesh.js`: `buildTrackGroup(THREE?)` KHÔNG; dùng `import * as THREE from 'three'`. `createTrackMesh(track) -> { group, dispose() }`: dải mặt đường (BufferGeometry từ track.points, 2 đỉnh/mẫu tại ±width/2, màu xen kẽ sọc ngang theo s bằng vertex color), hai tường thấp hai bên (hộp dài theo đường tâm, dựng bằng BufferGeometry), bumper = Cylinder màu cam, pad tăng tốc = hình chữ nhật phát sáng cyan (MeshBasicMaterial), vạch xuất phát và cổng đích (khung + ô vuông đen trắng bằng CanvasTexture hoặc vertex color). Vật liệu: MeshLambertMaterial/MeshBasicMaterial. `dispose()` giải phóng geometry/material.
- `src/render/marbles.js`: `createMarbles(scene) -> { update(race), dispose() }` — một `InstancedMesh` SphereGeometry(1,16,12) dung lượng RACE.maxMarbles, `instanceColor` theo `MARBLE_COLORS[colorIndex % n]`, vị trí từ `sampleTrack` + `n*lat`, y cộng bán kính, tỉ lệ = `marbleRadius * big`, xoay lăn: quay quanh trục ngang theo quãng đường (đủ hiển thị bằng texture sọc: dùng CanvasTexture sọc hai màu cho viên bi để thấy lăn); `count` = race.count. Không cấp phát trong update.
- `src/render/stage.js`: `createStage(canvas) -> { scene, camera, renderer, resize(w,h), setTrack(track), update(race, dt) -> void, project(x,y,z) -> {x,y,visible}, dispose() }`: nền trời gradient (scene.background = Color), HemisphereLight + DirectionalLight, KHÔNG shadow map. Camera: lobby/countdown nhìn từ trên-trước vạch xuất phát về phía đường đua; racing bám sau bi dẫn đầu (khoảng cách 9, cao 6, nhìn về trước 8, làm mượt bằng lerp); finished xoay quanh bi thắng. Hiệu ứng pháo giấy khi có 'win': pool 150 hạt `Points`/InstancedMesh nhỏ, rơi theo trọng lực.
## M6. `src/ui/hud.js` + `src/ui/hud.css`
`createHud(root, { document? }) -> { update(state), pushFeed(item), showResult(result), hideResult(), destroy() }` (lớp `mr__`): thanh trên cùng `.mr__top` (pha: 'Sảnh chờ'/'Đếm ngược'/'Đang đua'/'Kết quả', đồng hồ, 'Vòng N', số người chơi), bảng xếp hạng `.mr__board` (top 8: hạng, chấm màu, tên, %), thanh tiến độ `.mr__progress` (canvas 2D: vạch ngang, mỗi bi một chấm màu, bi dẫn đầu to hơn), nhật ký `.mr__feed` (tối đa 6 dòng, tự mờ dần), biểu ngữ mời `.mr__join` ('Bình luận bất kỳ để vào cuộc đua!' khi lobby), số đếm ngược lớn `.mr__count` khi countdown, bảng kết quả `.mr__result` (bục top 3 + 'Vô địch: tên'), bảng `.mr__wins` 'Vô địch nhiều nhất' (top 5) khi lobby. `update(state)` với `state = { phase, timer, round, count, standings, wins }`; chỉ ghi DOM khi giá trị đổi (cache).
## M7. `src/game.js`
`createMarbleGame({ canvas, hudRoot, labelRoot, source, storage }) -> { start():Promise, stop() }`: dựng stage, track mesh (dựng lại khi sang vòng mới), marbles, hud, labels (top 5 bi hiển thị tên), sfx; vòng lặp `requestAnimationFrame` (dt kẹp 0.05): `source.onEvent(e => feed = director.handle(e); hud.pushFeed; sfx)`; mỗi khung: `director.tick`, `race.step`, `director.consume(race.drain())` (phát sfx: 'countdown' mỗi giây đếm ngược, 'horn' khi bắt đầu, 'win', 'boost', 'trap'), `stage.update`, `marbles.update`, `hud.update`, `labels.update`. `stop()`: dừng RAF, huỷ mọi thứ, `source.stop()`.
## M8. `plugin.js`, `manifest.js`, `styles.js`, `CREDITS.md`
Plugin theo mẫu `games/team-battle/plugin.js` nhưng dùng `_shared/startMenu.js`, `_shared/simSource.js` (actions mô phỏng: 'Vào đua' (chat), 'Thả tim' (like), 'Quà 1 xu', 'Quà 20 xu', 'Quà 100 xu', 'Quà 300 xu', 'Quà 700 xu'; weight chat 40, like 40, gift1 10, gift20 6, gift100 3, gift300 1, gift700 0.3) và `_shared/ipcSource.js`. Menu: titleTop 'ĐUA', titleAccent 'BI', subtitle 'Mỗi người xem một viên bi — quà tặng đổi cuộc đua', accent '#f2b630'. Esc trong game → về menu game; Esc ở menu → `ctx.exit()`. `destroy()` gỡ sạch như `team-battle`.

---
# Game 2 — Thủ thành (`games/tower-defense`)
Tổng quan: bản đồ nhìn từ trên xuống, quái đi theo đường từ trên xuống căn cứ. Người xem bình luận để đặt trụ, thả tim để trụ của mình bắn nhanh, quà tặng để nâng cấp/đóng băng/gọi Boss. Đợt quái tự động tăng dần.

## T1. `src/config.js` và `src/sim/map.js`
```js
export const TD = { cols: 11, rows: 17, cell: 2, baseHp: 20, maxTowers: 24, maxEnemies: 160, maxProjectiles: 96, maxLevel: 5,
  waveBreak: 6, resultSeconds: 10, ownerTowerLimit: 2, placeCooldown: 6,
  likeHasteSeconds: 1.2, likeHasteMult: 1.6, likeCooldown: 1.5, freezeSeconds: 4 };
export const TOWER_TYPES = {
  cung: { id:'cung', name:'Cung thủ', range:6.5, damage:9, cooldown:0.45, splash:0, slow:0, color:'#25f4ee' },
  phao: { id:'phao', name:'Pháo', range:7.5, damage:26, cooldown:1.4, splash:2.0, slow:0, color:'#fe2c55' },
  bang: { id:'bang', name:'Trụ băng', range:6.0, damage:4, cooldown:0.9, splash:0, slow:0.5, color:'#9fe8ff' },
};
export const ENEMY_TYPES = { grunt:{hp:40,speed:3.0,reward:1,size:0.6}, runner:{hp:22,speed:5.2,reward:1,size:0.45}, tank:{hp:160,speed:1.7,reward:3,size:0.85}, boss:{hp:600,speed:1.5,reward:20,size:1.6} };
```
`createMap() -> map`: `map.cols/rows/cell`, `map.waypoints` (mảng [col,row] 9..11 điểm của đường đi từ hàng 0 xuống hàng rows-1, dạng chữ S gấp khúc, ví dụ [[5,0],[5,3],[1,3],[1,7],[9,7],[9,11],[2,11],[2,14],[5,14],[5,16]]), `map.pathLength` (tổng độ dài theo đơn vị thế giới), `map.cellToWorld(col,row,out) -> out {x,z}` (gốc ở giữa bản đồ, x = (col - (cols-1)/2)*cell, z = (row - (rows-1)/2)*cell, hàng 0 ở phía -z), `map.pointAt(dist,out) -> out {x,z,dx,dz}` (vị trí và hướng đi sau quãng đường dist dọc đường), `map.slots` (mảng `{ id, col, row, x, z, ownerIndex:-1 }` đúng 24 ô đặt trụ — các ô không nằm trên đường, nằm sát đường, sắp xếp theo khoảng cách tới căn cứ tăng dần), `map.isPath(col,row)`.

## T2. `src/sim/world.js`
```js
createWorld({ seed = 1 }) -> world
world.state: 'playing'|'over'; world.wave (0 trước khi bắt đầu; bắt đầu đợt 1 sau waveBreak), world.baseHp, world.time, world.timer (đếm ngược nghỉ giữa đợt/kết quả), world.waveActive (bool)
Kẻ địch (SoA, dung lượng TD.maxEnemies): e.alive(Uint8), e.type(Uint8: 0 grunt,1 runner,2 tank,3 boss), e.dist(Float32, quãng đường đã đi), e.hp, e.maxHp, e.slowUntil, e.speedMul, e.owner (Int32 index người gọi boss, -1 nếu tự nhiên), e.big (Float32 hệ số kích thước)
Trụ: world.towers = mảng tối đa maxTowers { slot, type, level, ownerId, ownerName, cdLeft, hasteUntil, kills, damage } (đối tượng tạo sẵn khi đặt, không tạo trong step)
Đạn/tia (chỉ hiển thị): world.shots (vòng đệm {x0,z0,x1,z1,t,type}), 
addTower(ownerId, ownerName, typeId, { free = false } = {}) -> { ok, reason?, tower? } (reason: 'full'|'limit'|'cooldown'|'type'); kiểm giới hạn ownerTowerLimit và placeCooldown theo ownerId; chọn ô trống đầu tiên theo thứ tự slots
upgradeTower(tower) -> bool (level<maxLevel; chỉ số nhân (1+0.5*(level-1)) cho damage; range +4%/cấp)
upgradeOwner(ownerId) -> tower|null (nâng cấp trụ cấp thấp nhất của người đó)
haste(ownerId, seconds, mult) ; healBase(fraction) ; freezeAll(seconds) ; nuke(damage) (gây damage cho mọi kẻ địch sống)
spawnBoss(ownerName, hp, { giant = false } = {}) -> index (boss: type 3, big = giant ? 1.6 : 1.0; giant tốc độ x0.7)
step(dt); drain() -> sự kiện [{type:'wave',wave},{type:'kill',enemyType,owner,x,z,reward,towerOwnerId},{type:'leak',enemyType,x,z},{type:'over',wave},{type:'bossDown',ownerName},{type:'freeze'},{type:'nuke'},{type:'hit',x,z,splash}]
restart() ; leaderboard(limit=5) -> [{ownerId,name,kills}] (theo tổng kills của trụ mỗi người)
```
Luật `step`: sinh đợt: `waveSpec(n)` — số quái = 6 + 2*n, kiểu theo n (đợt 1-2 grunt; từ 3 có runner xen kẽ; từ 5 có tank; mỗi đợt chia nhỏ spawn cách nhau `max(0.35, 1.0 - 0.04n)` giây; đợt bội số 5 có thêm 1 boss tự nhiên hp 600+120*n). Kẻ địch đi theo `dist += speed*speedMul*(slow? (1-slow) : 1)*dt` (slowUntil từ trụ băng; freezeAll đặt speedMul=0 trong seconds). Tới `pathLength` → leak: baseHp -= (boss ? 5 : 1), kẻ địch chết; baseHp<=0 → state 'over' (timer=resultSeconds) rồi `restart()`. Trụ: tìm kẻ địch trong tầm xa nhất theo dist; bắn khi cdLeft<=0: damage = type.damage*levelMul (splash: mọi kẻ địch trong bán kính splash quanh mục tiêu), băng: gán slowUntil = time+1.5; cooldown = type.cooldown / (haste ? hasteMult : 1). Kill: reward cộng điểm cho towerOwnerId, boss hạ gục: toàn bộ trụ +1 cấp (≤max) và healBase(0.1) và phát 'bossDown'. Hết kẻ địch & đã sinh đủ → waveActive=false, timer=waveBreak → đợt kế. Không cấp phát đối tượng trong step.

## T3. `src/sim/director.js`
`createDirector({ world, storage? }) -> { handle(event) -> feed|null, tick(dt), best() -> number (đợt cao nhất) }`. Luật:
- chat: `parseCommand(text)`: cmd 'cung'|'tru' → loại cung; 'phao'|'bom' → phao; 'bang'|'ice' → bang; `addTower(...)` → feed `${nick} đặt ${tênTrụ}` hoặc lỗi ('full' → `${nick}: hết chỗ đặt trụ`; 'limit' → `${nick}: bạn đã có ${n} trụ`; 'cooldown' → bỏ qua không feed). Chat khác: bỏ qua.
- like: nếu người đó có trụ và cách lần trước ≥ likeCooldown → `haste(ownerId, likeHasteSeconds, likeHasteMult)`.
- follow/share/join: nếu chưa có trụ thì `addTower(..., 'cung', {free:true})` bỏ qua cooldown.
- gift (coins): bậc 1–9: nếu chưa có trụ đặt cung miễn phí; rồi `upgradeOwner`; 10–49: như trên + `healBase(0.15)`; 50–99: như bậc 1–9 + `freezeAll(freezeSeconds)`; 100–499: `spawnBoss(nickname, 400 + 6*coins)`; ≥500: `spawnBoss(nickname, (400+6*coins), {giant:true})` + `nuke(60)`. Feed `${nick} tặng ${giftName}: ${tên bậc}!`.
- Khi nhận 'over' từ world: lưu đợt cao nhất `storage.saveData({ best })` nếu cao hơn (`storage.loadData()` lúc khởi tạo, bất đồng bộ).

## T4. Render
- `src/render/mapMesh.js`: `createMapMesh(map) -> { group, dispose() }`: nền cỏ phẳng (PlaneGeometry), các ô đường lát đá (InstancedMesh hộp thấp màu nâu xám theo `map.isPath`), các ô đặt trụ (InstancedMesh đĩa tròn mờ xanh), căn cứ ở cuối đường (lâu đài đơn giản: hộp + 4 tháp nón + tinh thể xanh), cổng sinh quái ở đầu đường (hai cột đỏ). Không bóng đổ.
- `src/render/units.js`: `createUnits(scene, map) -> { update(world, dt), dispose() }`: kẻ địch = `InstancedMesh` (hộp bo/thân cầu) tối đa maxEnemies, màu theo loại (grunt xanh lá, runner vàng, tank tím, boss đỏ to); quái bị làm chậm ngả xanh băng; thanh máu nhỏ (InstancedMesh phẳng) trên đầu quái bị thương; trụ = nhóm đơn giản theo loại (đế trụ + thân + đầu nòng; màu theo loại; số cấp = số vòng vàng nhỏ) bằng InstancedMesh theo loại với dung lượng maxTowers; tia bắn = `LineSegments` pool theo `world.shots`. Không cấp phát trong update.
- `src/render/stage.js`: `createStage(canvas) -> { scene, camera, renderer, resize(w,h), setMap(map), update(world, dt), project(x,y,z) -> {x,y,visible}, spawnFx(event), dispose() }`: camera nhìn xiên từ phía +z (bản đồ dọc 9:16), đèn Hemisphere+Directional, KHÔNG shadow map; `spawnFx`: vòng nổ cho 'hit' có splash, vòng băng cho 'freeze', chớp trắng ngắn cho 'nuke' (overlay mesh), pool 24 vòng.
## T5. `src/ui/hud.js` + `src/ui/hud.css`
`createHud(root, { document? }) -> { update(state), pushFeed(item), showOver(info), hideOver(), destroy() }` (lớp `td__`): thanh trên `.td__top` (Đợt N, đồng hồ nghỉ, thanh máu căn cứ `.td__base` với số máu), bảng `.td__board` 'Top xạ thủ' (5 người: tên, số hạ gục), hướng dẫn `.td__help` (đầu trận: 'Bình luận: cung · pháo · băng để đặt trụ. Thả tim để trụ bắn nhanh. Quà để nâng cấp, đóng băng, gọi Boss!'), nhật ký `.td__feed` (6 dòng mờ dần), biểu ngữ boss `.td__boss` ('BOSS của <tên>!') hiện 3 giây, màn thua `.td__over` ('Căn cứ thất thủ ở Đợt N — Kỷ lục: M'). `state = { wave, timer, waveActive, baseHp, baseMax, leaderboard, best }`.
## T6. `src/game.js`
`createTowerGame({ canvas, hudRoot, labelRoot, source, storage }) -> { start():Promise, stop() }`: RAF dt≤0.05; `source.onEvent` → director.handle → hud.pushFeed + sfx ('join'/'coin'/'freeze'/'boom'/'horn'); mỗi khung: director.tick, world.step, consume `world.drain()` (fx, sfx: 'hit','boom' khi nuke, 'horn' khi boss, 'lose' khi over, 'levelup' khi nâng cấp), stage.update, units.update, hud.update, labels (tên chủ trụ trên đầu trụ khi mới đặt/nâng cấp 3 giây, tên người gọi boss trên đầu boss).
## T7. `plugin.js`, `manifest.js`, `styles.js`, `CREDITS.md`
Giống M8: menu `_shared/startMenu.js` (titleTop 'THỦ', titleAccent 'THÀNH', subtitle 'Chat đặt trụ — quà tặng gọi Boss', accent '#25f4ee'); simSource actions: 'Đặt cung' (chat 'cung'), 'Đặt pháo' (chat 'pháo'), 'Đặt băng' (chat 'băng'), 'Thả tim' (like), 'Quà 1 xu', 'Quà 20 xu', 'Quà 60 xu', 'Quà 150 xu (Boss)', 'Quà 600 xu (Boss khổng lồ)' (weight: cung 25, pháo 15, băng 10, like 30, gift1 10, gift20 5, gift60 3, gift150 1, gift600 0.2).

---
# Tách module (ghi chú chốt — ưu tiên hơn mô tả gộp ở trên)

## Đua bi
- `src/sim/motion.js`: `export function stepMotion(race, dt)` — toàn bộ luật chuyển động + va chạm + bumper + bẫy + tấm tăng tốc của M3, chạy trên các mảng của `race` (khi `race.state === 'racing'`), KHÔNG đổi phase, KHÔNG xử lý về đích. Nó cập nhật `race.s, race.lat, race.speed`, đọc `boostUntil/boostMult/slowUntil/slowMult/big`, `race.track`, `race.traps`, `race.time`, `race.order` (Int32Array thứ tự chỉ số theo s tăng dần, `stepMotion` tự sắp xếp chèn mỗi lần), `race.personality` (Float32Array), `race.trapHit` (Int32Array, kích thước maxMarbles * 8 — ô `index*8 + (id % 8)` lưu `trap.id + 1` của bẫy gần nhất bi đó đã chạm; bẫy mới có id khác nên luôn được tính; race khởi tạo toàn 0). Race cung cấp các trường đó.
- `src/sim/race.js` gọi `stepMotion` từ `./motion.js`, tự lo phase, về đích, xếp hạng, drain, addMarble, nextRound.
- `src/render/camera.js`: `createCameraRig() -> { update(camera, race, dt) }` (điều khiển camera theo phase như M5: lobby/countdown, bám bi dẫn đầu, xoay quanh bi thắng; dùng `sampleTrack`).
- `src/render/confetti.js`: `createConfetti(scene) -> { burst(x,y,z), update(dt), dispose() }` pool 150 hạt.
- `src/render/stage.js` ghép: scene, ánh sáng, camera rig, confetti, `setTrack` (gắn `createTrackMesh`), marbles; `update(race, dt)` gọi camera rig + marbles + confetti (+ `burst` khi nhận cờ `race.winFlag` do game đặt: `stage.celebrate(x,y,z)` gọi trực tiếp).

## Thủ thành
- `src/sim/waves.js`: `export function waveSpec(n) -> { entries: Array<{ type: 'grunt'|'runner'|'tank'|'boss', delay: number }>, hasBoss: boolean }` (delay = giây kể từ lúc đợt bắt đầu, tăng dần theo thứ tự; luật đợt như T2) — thuần.
- `src/sim/towers.js`: `export function stepTowers(world, dt)` — tìm mục tiêu, bắn, splash, slow, kill (cộng reward/kills), ghi `world.shots` và phát sự kiện qua `world.emit(event)` (hàm do world cung cấp). Thuần, không cấp phát.
- `src/sim/world.js` tạo mảng, API (addTower, upgradeTower, upgradeOwner, haste, healBase, freezeAll, nuke, spawnBoss, restart, leaderboard, drain), `step`: sinh quái theo `waveSpec`, di chuyển, leak, gọi `stepTowers`, kết thúc đợt, thua.
- Render đổi tên: `src/render/enemies.js` (`createEnemies(scene, map) -> { update(world, dt), dispose() }`) và `src/render/towers.js` (`createTowers(scene, map) -> { update(world, dt), dispose() }`, gồm cả tia bắn); không có `units.js`.

## Quy tắc cách ly (cập nhật AGENTS.md mục 11)
Game được import `games/_shared/*`; không import game khác, không import `src/` hay `electron/` của hub.
