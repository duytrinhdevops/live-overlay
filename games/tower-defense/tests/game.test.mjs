import assert from 'node:assert/strict';
import { createTowerGame } from '../src/game.js';
import { createWorld } from '../src/sim/world.js';

function createHarness(options = {}) {
  const sparse = Boolean(options.sparse);
  const pending = new Map();
  const canceled = [];
  let nextRafId = 1;
  let clock = 0;

  const raf = (callback) => {
    const id = nextRafId;
    nextRafId += 1;
    pending.set(id, callback);
    return id;
  };
  const caf = (id) => {
    canceled.push(id);
    pending.delete(id);
  };

  const calls = {
    setMap: 0,
    resize: [],
    hudDestroy: 0,
    labelsDestroy: 0,
    stageDispose: 0,
    sfxDestroy: 0,
    sfxUnlock: 0,
    sfxStartMusic: 0,
    sfxStopMusic: 0,
    stageUpdate: 0,
  };
  const feeds = [];
  const updates = [];
  const fx = [];
  const sounds = [];
  const soundCalls = [];
  const bannerCalls = [];
  const intensities = [];
  const updateDts = [];
  const musicMuteCalls = [];
  const sfxLifecycle = [];
  const labelCalls = [];
  const overCalls = [];
  const hideOverCalls = [];
  const stageThrow = { enabled: false };
  const sfxState = { muted: false, musicMuted: false };

  const stage = {
    setMap(map) {
      calls.setMap += 1;
      calls.map = map;
    },
    update(world, dt) {
      calls.stageUpdate += 1;
      calls.lastWorld = world;
      calls.lastDt = dt;
      if (stageThrow.enabled) throw new Error('lỗi sân khấu');
    },
    project(x, y, z, out) {
      const point = out || {};
      point.x = x * 10 + 100;
      point.y = z * 10 + 200;
      point.visible = true;
      return point;
    },
    spawnFx(event) {
      fx.push({ ...event });
    },
    resize(width, height) {
      calls.resize.push([width, height]);
    },
    dispose() {
      calls.stageDispose += 1;
    },
  };

  const hud = sparse ? {} : {
    update(state, dt) {
      updates.push({ ...state });
      updateDts.push(dt);
    },
    pushFeed(item) {
      feeds.push({ ...item });
    },
    showOver(info) {
      overCalls.push({ ...info });
    },
    hideOver() {
      hideOverCalls.push(1);
    },
    banner(text, kind) {
      bannerCalls.push({ text, kind });
    },
    destroy() {
      calls.hudDestroy += 1;
    },
  };

  const labels = {
    update(items) {
      labelCalls.push(items.map((item) => (item ? { ...item } : null)));
    },
    destroy() {
      calls.labelsDestroy += 1;
    },
  };

  const sfx = sparse ? {} : {
    unlock() {
      calls.sfxUnlock += 1;
    },
    play(name, options) {
      sounds.push(name);
      soundCalls.push({
        name,
        pan: options && typeof options === 'object' ? options.pan : undefined,
      });
    },
    setMuted(value) {
      sfxState.muted = Boolean(value);
    },
    isMuted() {
      return sfxState.muted;
    },
    setMusicMuted(value) {
      sfxState.musicMuted = Boolean(value);
      musicMuteCalls.push(Boolean(value));
    },
    isMusicMuted() {
      return sfxState.musicMuted;
    },
    setIntensity(value) {
      intensities.push(value);
    },
    startMusic() {
      calls.sfxStartMusic += 1;
      sfxLifecycle.push('startMusic');
    },
    stopMusic() {
      calls.sfxStopMusic += 1;
      sfxLifecycle.push('stopMusic');
    },
    destroy() {
      calls.sfxDestroy += 1;
      sfxLifecycle.push('destroy');
    },
  };

  const keyListeners = new Map();
  const keyTarget = {
    addEventListener(type, callback) {
      keyListeners.set(type, callback);
    },
    removeEventListener(type, callback) {
      if (keyListeners.get(type) === callback) keyListeners.delete(type);
    },
    dispatchKey(key) {
      const callback = keyListeners.get('keydown');
      if (callback) callback({ key, preventDefault() {} });
    },
  };

  const sourceState = { onEvent: null, onStatus: null, started: 0, stopped: 0, startError: null };
  const source = {
    onEvent(callback) {
      sourceState.onEvent = callback;
    },
    onStatus(callback) {
      sourceState.onStatus = callback;
    },
    async start() {
      sourceState.started += 1;
      if (sourceState.startError) throw sourceState.startError;
    },
    stop() {
      sourceState.stopped += 1;
    },
  };

  let world = null;
  const deps = {
    createWorld(worldOptions) {
      world = createWorld(worldOptions);
      return world;
    },
    createStage() {
      return stage;
    },
    createHud() {
      return hud;
    },
    createLabelLayer() {
      return labels;
    },
    createAudioEngine() {
      return sfx;
    },
    raf,
    caf,
    window: keyTarget,
  };

  const canvas = {
    width: 540,
    height: 960,
    clientWidth: 540,
    clientHeight: 960,
  };

  const game = createTowerGame({
    canvas,
    hudRoot: {},
    labelRoot: {},
    source,
    storage: null,
    deps,
  });

  function runFrame(deltaMs = 50) {
    clock += deltaMs;
    const entry = pending.entries().next().value;
    assert.ok(entry, 'phải có khung RAF đang chờ');
    const [id, callback] = entry;
    pending.delete(id);
    callback(clock);
  }

  function runFrames(count, deltaMs = 50) {
    for (let i = 0; i < count; i += 1) runFrame(deltaMs);
  }

  return {
    game,
    canvas,
    world: () => world,
    sourceState,
    calls,
    feeds,
    updates,
    fx,
    sounds,
    soundCalls,
    bannerCalls,
    intensities,
    updateDts,
    musicMuteCalls,
    sfxLifecycle,
    labelCalls,
    overCalls,
    hideOverCalls,
    pending,
    canceled,
    keyTarget,
    sfxState,
    stageThrow,
    runFrame,
    runFrames,
  };
}

async function testPlacedTowerAndWave() {
  const h = createHarness();
  await h.game.start();
  assert.equal(h.calls.setMap, 1, 'phải setMap bản đồ thế giới');
  assert.equal(h.pending.size, 1, 'start phải lên lịch RAF');
  assert.deepEqual(h.calls.resize, [[540, 960]], 'start phải resize stage đúng một lần');
  assert.equal(h.calls.sfxStartMusic, 1, 'start phải gọi sfx.startMusic');

  h.sourceState.onEvent({ type: 'chat', userId: 'u1', nickname: 'An', text: 'cung' });
  assert.equal(h.world().towers.length, 1, 'chat cung phải đặt trụ');
  assert.equal(h.world().towers[0].type, 'cung');
  assert.ok(h.feeds.some((item) => item.kind === 'tower' && item.text.includes('An')));
  assert.ok(h.sounds.includes('join'), 'feed tower phải phát join');

  h.runFrames(1);
  assert.deepEqual(h.calls.resize, [[540, 960]], 'khung đầu không đổi kích thước thì không resize lại');
  let lastLabels = h.labelCalls[h.labelCalls.length - 1];
  assert.ok(lastLabels.some((item) => item && item.text === 'An'), 'nhãn tên chủ trụ phải hiện');

  h.canvas.clientWidth = 300;
  h.runFrame();
  assert.deepEqual(h.calls.resize[h.calls.resize.length - 1], [300, 960], 'đổi kích thước phải gọi resize');
  assert.equal(h.calls.resize.length, 2);
  assert.equal(h.updateDts[h.updateDts.length - 1], 0.05, 'hud.update phải nhận dt khung');
  assert.equal(h.updates[h.updates.length - 1].dt, 0.05, 'hudState.dt phải khớp dt khung');
  h.runFrame();
  assert.equal(h.calls.resize.length, 2, 'kích thước không đổi thì không gọi resize lại');

  let guard = 0;
  while (h.world().wave < 1 && guard < 300) {
    h.runFrame();
    guard += 1;
  }
  assert.ok(guard < 300, 'đợt 1 phải bắt đầu');
  assert.equal(h.world().wave, 1);
  assert.ok(h.updates.some((state) => state.wave === 1), 'hud.update phải nhận wave=1');
  assert.ok(h.sounds.includes('wave'), 'sự kiện wave phải phát wave');
  assert.ok(
    h.bannerCalls.some((item) => item.text === 'LƯỢT 1' && item.kind === 'wave'),
    'wave phải hiện banner ĐỢT 1',
  );

  h.runFrames(70);
  lastLabels = h.labelCalls[h.labelCalls.length - 1];
  assert.equal(lastLabels.some((item) => item && item.text === 'An'), false, 'nhãn trụ phải ẩn sau 3 giây');

  h.keyTarget.dispatchKey('m');
  assert.equal(h.sfxState.muted, true, 'phím M phải tắt âm');
  h.keyTarget.dispatchKey('M');
  assert.equal(h.sfxState.muted, false, 'phím M phải bật lại âm');
  h.keyTarget.dispatchKey('F9');
  assert.equal(h.sfxState.musicMuted, true, 'phím F9 phải tắt nhạc');
  assert.deepEqual(h.musicMuteCalls, [true], 'F9 phải gọi setMusicMuted(true)');
  h.keyTarget.dispatchKey('F9');
  assert.equal(h.sfxState.musicMuted, false, 'phím F9 phải bật lại nhạc');
  h.keyTarget.dispatchKey('F10');
  assert.equal(h.sfxState.muted, true, 'phím F10 phải tắt toàn bộ âm');
  h.keyTarget.dispatchKey('F10');
  assert.equal(h.sfxState.muted, false, 'phím F10 phải bật lại toàn bộ âm');

  const activeId = [...h.pending.keys()][0];
  assert.doesNotThrow(() => h.game.stop());
  assert.equal(h.pending.size, 0, 'stop phải huỷ RAF đang chờ');
  assert.ok(h.canceled.includes(activeId), 'stop phải gọi cancel RAF');
  assert.equal(h.sourceState.stopped, 1);
  assert.equal(h.calls.hudDestroy, 1);
  assert.equal(h.calls.labelsDestroy, 1);
  assert.equal(h.calls.stageDispose, 1);
  assert.equal(h.calls.sfxDestroy, 1);
  assert.equal(h.calls.sfxStopMusic, 1, 'stop phải gọi sfx.stopMusic');
  assert.deepEqual(h.sfxLifecycle.slice(-2), ['stopMusic', 'destroy'], 'stop phải stopMusic rồi destroy');
  assert.doesNotThrow(() => h.game.stop(), 'stop lần hai không được lỗi');
  assert.equal(h.calls.hudDestroy, 1, 'stop lần hai không được destroy lại');
}

async function testBossGiftAndLabels() {
  const h = createHarness();
  await h.game.start();
  h.sourceState.onEvent({
    type: 'gift',
    userId: 'u2',
    nickname: 'Bình',
    giftName: 'Hồng',
    coins: 150,
  });
  assert.ok(h.feeds.some((item) => item.kind === 'boss' && item.text.includes('Bình')));
  assert.ok(h.sounds.includes('horn'), 'feed boss phải phát horn');
  h.runFrames(1);
  const lastLabels = h.labelCalls[h.labelCalls.length - 1];
  assert.ok(lastLabels.some((item) => item && item.text === 'Bình'), 'phải có nhãn người gọi boss');
  h.game.stop();
}

async function testEventSoundsAndFx() {
  const h = createHarness();
  await h.game.start();
  const world = h.world();
  world.emit({ type: 'hit', x: 1, z: 2, splash: 0 });
  world.emit({ type: 'hit', x: 2, z: 3, splash: 2 });
  world.emit({ type: 'freeze' });
  world.emit({ type: 'nuke' });
  world.emit({ type: 'place', slot: 0, towerType: 'cung' });
  world.emit({ type: 'upgrade', slot: 0 });
  world.emit({ type: 'kill', enemyType: 'grunt', owner: 0 });
  world.emit({ type: 'kill', enemyType: 'runner', owner: 0 });
  world.emit({ type: 'kill', enemyType: 'boss', owner: 0 });
  world.emit({ type: 'bossDown', ownerName: 'An' });
  world.emit({ type: 'bossSpawn', giant: false });
  world.emit({ type: 'bossSpawn', giant: true });
  world.emit({ type: 'wave', wave: 3 });
  world.emit({ type: 'leak', enemyType: 'grunt', x: 0, z: 0 });
  h.runFrames(1);
  assert.equal(h.fx.filter((event) => event.type === 'hit').length, 2);
  assert.ok(h.fx.some((event) => event.type === 'freeze'));
  assert.ok(h.fx.some((event) => event.type === 'nuke'));
  assert.equal(h.sounds.filter((name) => name === 'hit').length, 1, 'hit tối đa một lần mỗi khung');
  assert.equal(h.sounds.filter((name) => name === 'explode').length, 1, 'hit splash phải phát explode');
  assert.equal(h.sounds.filter((name) => name === 'kill').length, 1, 'kill tối đa một lần mỗi khung');
  assert.equal(h.sounds.filter((name) => name === 'kill_boss').length, 1, 'kill boss phải phát kill_boss');
  assert.ok(h.sounds.includes('freeze'));
  assert.ok(h.sounds.includes('nuke'));
  assert.ok(h.sounds.includes('place'));
  assert.ok(h.sounds.includes('upgrade'));
  assert.equal(h.sounds.filter((name) => name === 'boss_spawn').length, 2, 'bossSpawn phải phát boss_spawn');
  assert.ok(h.sounds.includes('wave'));
  assert.ok(h.sounds.includes('leak'));
  assert.ok(
    h.bannerCalls.some((item) => item.text === 'NHÂN VẬT LỚN ĐÃ ĐƯỢC ĐẨY RA!' && item.kind === 'wave'),
    'bossDown phải hiện banner BOSS BỊ HẠ!',
  );
  assert.ok(
    h.bannerCalls.some((item) => item.text === 'NHÂN VẬT LỚN XUẤT HIỆN!' && item.kind === 'boss'),
    'bossSpawn thường phải hiện banner BOSS XUẤT HIỆN!',
  );
  assert.ok(
    h.bannerCalls.some((item) => item.text === 'NHÂN VẬT KHỔNG LỒ XUẤT HIỆN!' && item.kind === 'boss'),
    'bossSpawn khổng lồ phải hiện banner tương ứng',
  );
  assert.ok(
    h.bannerCalls.some((item) => item.text === 'LƯỢT 3' && item.kind === 'wave'),
    'wave phải hiện banner ĐỢT 3',
  );
  h.game.stop();
}

async function testShotSoundsAndPan() {
  const h = createHarness();
  await h.game.start();
  const world = h.world();
  const width = world.map.cols * world.map.cell;
  world.emit({ type: 'shot', towerType: 'cung', x: width * 2 });
  world.emit({ type: 'shot', towerType: 'phao', x: -width * 2 });
  world.emit({ type: 'shot', towerType: 'bang', x: width * 0.25 });
  world.emit({ type: 'shot', towerType: 0, x: -width * 0.25 });
  world.emit({ type: 'shot', towerType: 'bang', x: 0 });
  h.runFrames(1);
  let shotCalls = h.soundCalls.filter((item) => item.name.startsWith('shot_'));
  assert.deepEqual(
    shotCalls.map((item) => item.name),
    ['shot_cung', 'shot_phao', 'shot_bang', 'shot_cung'],
    'shot tối đa 4 âm mỗi khung và ánh xạ id/chỉ số đúng',
  );
  assert.deepEqual(shotCalls.map((item) => item.pan), [0.6, -0.6, 0.25, -0.25], 'pan trụ phải đúng và kẹp [-0.6,0.6]');

  world.emit({ type: 'shot', towerType: 0, x: 0 });
  world.emit({ type: 'shot', towerType: 1, x: 0 });
  world.emit({ type: 'shot', towerType: 2, x: 0 });
  world.emit({ type: 'shot', towerType: 9, x: 0 });
  h.runFrames(1);
  shotCalls = h.soundCalls.filter((item) => item.name.startsWith('shot_'));
  assert.deepEqual(
    shotCalls.slice(4).map((item) => item.name),
    ['shot_cung', 'shot_phao', 'shot_bang'],
    'chỉ số 0/1/2 phải ánh xạ đúng loại trụ',
  );
  h.game.stop();
}

async function testIntensityByState() {
  const h = createHarness();
  await h.game.start();
  h.runFrame();
  assert.equal(h.intensities[h.intensities.length - 1], 0.25, 'không đánh phải đặt intensity 0.25');

  let guard = 0;
  while (!h.world().waveActive && guard < 300) {
    h.runFrame();
    guard += 1;
  }
  assert.ok(guard < 300, 'phải vào đợt đang đánh');
  assert.equal(h.intensities[h.intensities.length - 1], 0.6, 'đang đánh phải đặt intensity 0.6');

  const world = h.world();
  let bossIndex = -1;
  for (let i = 0; i < world.e.alive.length; i += 1) {
    if (!world.e.alive[i]) {
      bossIndex = i;
      break;
    }
  }
  assert.ok(bossIndex >= 0, 'phải còn chỗ cho boss thử nghiệm');
  world.e.alive[bossIndex] = 1;
  world.e.type[bossIndex] = 3;
  world.e.dist[bossIndex] = 0;
  world.e.hp[bossIndex] = 1000;
  world.e.maxHp[bossIndex] = 1000;
  world.e.owner[bossIndex] = -1;
  world.e.big[bossIndex] = 1;
  world.e.speedMul[bossIndex] = 1;
  world.e.baseSpeed[bossIndex] = 0;
  h.runFrame();
  assert.equal(h.intensities[h.intensities.length - 1], 0.95, 'có boss sống phải đặt intensity 0.95');
  h.game.stop();
}

async function testSparseSfxAndHudNoThrow() {
  const h = createHarness({ sparse: true });
  await assert.doesNotReject(h.game.start(), 'thiếu hàm audio/hud không được làm start reject');
  const world = h.world();
  world.emit({ type: 'hit', x: 0, z: 0, splash: 2 });
  world.emit({ type: 'shot', towerType: 'cung', x: 1 });
  world.emit({ type: 'freeze' });
  world.emit({ type: 'nuke' });
  world.emit({ type: 'place' });
  world.emit({ type: 'upgrade' });
  world.emit({ type: 'kill', enemyType: 'grunt' });
  world.emit({ type: 'kill', enemyType: 'boss' });
  world.emit({ type: 'bossDown' });
  world.emit({ type: 'bossSpawn', giant: true });
  world.emit({ type: 'wave', wave: 2 });
  world.emit({ type: 'leak' });
  world.emit({ type: 'over', wave: 2 });
  assert.doesNotThrow(() => h.runFrame(), 'thiếu hàm audio/hud không được ném trong khung');
  assert.doesNotThrow(() => {
    h.keyTarget.dispatchKey('m');
    h.keyTarget.dispatchKey('F9');
    h.keyTarget.dispatchKey('F10');
  }, 'thiếu hàm audio không được ném khi bấm phím');
  assert.doesNotThrow(() => h.game.stop(), 'thiếu hàm audio/hud không được ném khi stop');
}

async function testDefeatAndRestart() {
  const h = createHarness();
  await h.game.start();
  h.world().baseHp = 0;
  h.runFrames(1);
  assert.ok(h.overCalls.length >= 1, 'world thua phải gọi hud.showOver');
  assert.ok(h.sounds.includes('lose'), 'world thua phải phát lose');
  assert.equal(h.sounds.filter((name) => name === 'lose').length, 1, 'lose chỉ phát một lần');
  assert.ok(
    h.bannerCalls.some((item) => item.text === 'KẾT THÚC LƯỢT' && item.kind === 'over'),
    'over phải hiện banner THUA CUỘC',
  );
  assert.equal(h.updates[h.updates.length - 1].baseHp, 0);

  let guard = 0;
  while (h.world().state === 'over' && guard < 300) {
    h.runFrame();
    guard += 1;
  }
  assert.ok(guard < 300, 'world phải tự chơi lại');
  assert.equal(h.world().state, 'playing');
  assert.ok(h.hideOverCalls.length >= 1, 'quay lại playing phải gọi hud.hideOver');
  h.game.stop();
}

async function testFrameErrorAndSourceErrors() {
  const h = createHarness();
  h.sourceState.startError = new Error('mất kết nối');
  await assert.doesNotReject(h.game.start(), 'lỗi source.start không được làm start reject');
  assert.ok(h.feeds.some((item) => String(item.text).includes('mất kết nối')));
  h.sourceState.onStatus({ state: 'error', message: 'TikTok lỗi' });
  assert.ok(h.feeds.some((item) => String(item.text).includes('TikTok lỗi')));

  h.stageThrow.enabled = true;
  const originalError = console.error;
  let reported = 0;
  console.error = () => {
    reported += 1;
  };
  try {
    assert.doesNotThrow(() => h.runFrames(2), 'lỗi trong khung phải được bắt');
  } finally {
    console.error = originalError;
  }
  assert.equal(reported, 1, 'lỗi khung chỉ báo một lần');
  assert.equal(h.pending.size, 1, 'lỗi khung không được dừng vòng lặp');

  h.stageThrow.enabled = false;
  const beforeUpdates = h.updates.length;
  h.runFrames(1);
  assert.ok(h.updates.length > beforeUpdates, 'khung sau phải tiếp tục chạy');
  h.game.stop();
}

try {
  await testPlacedTowerAndWave();
  await testBossGiftAndLabels();
  await testShotSoundsAndPan();
  await testEventSoundsAndFx();
  await testIntensityByState();
  await testDefeatAndRestart();
  await testFrameErrorAndSourceErrors();
  await testSparseSfxAndHudNoThrow();
  console.log('game.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
