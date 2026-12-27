import assert from 'node:assert/strict';
import { createMarbleGame } from '../src/game.js';
import { RACE_MUSIC } from '../src/audio/music.js';
import { RACE_SOUNDS } from '../src/audio/sounds.js';
import { RACE } from '../src/config.js';
import { sampleTrack } from '../src/sim/track.js';

function makeHarness(options = {}) {
  let clock = 0;
  let nextRafId = 1;
  const frames = [];
  const rafCalls = [];
  const cafCalls = [];
  const createCalls = { stage: [], hud: [], labels: [], sfx: [] };
  const stageCalls = {
    tracks: [], resize: [], updates: [], celebrate: [], setLeader: [], powers: [], dispose: 0,
  };
  const hudCalls = { updates: [], feeds: [], flashes: [], destroy: 0 };
  const labelCalls = { updates: [], destroy: 0 };
  const sfxCalls = {
    plays: [],
    playOptions: [],
    muted: [],
    musicMuted: [],
    intensity: [],
    unlock: 0,
    startMusic: 0,
    stopMusic: 0,
    destroy: 0,
    lifecycle: [],
  };
  const sourceCalls = { events: 0, statuses: 0, start: 0, stop: 0 };
  let eventCb = null;
  let statusCb = null;
  let failStage = false;
  let capturedRace = null;
  const canvas = { id: 'canvas', clientWidth: 540, clientHeight: 960 };

  const stage = {
    marbles: {
      getWorldPosition(index, out) {
        const pos = out || {};
        pos.x = index + 1;
        pos.y = 2;
        pos.z = 3;
        return pos;
      },
    },
    setTrack(track) { stageCalls.tracks.push(track); },
    resize(width, height) { stageCalls.resize.push([width, height]); },
    update(race, dt) {
      capturedRace = race;
      stageCalls.updates.push({ race, dt });
      if (failStage) throw new Error('hỏng khung');
    },
    project(x, y, z, out) {
      const result = out || {};
      result.x = x * 10;
      result.y = y * 10;
      result.visible = true;
      return result;
    },
    celebrate(x, y, z) { stageCalls.celebrate.push([x, y, z]); },
    setLeader(index) { stageCalls.setLeader.push(index); },
    power(kind, x, y, z) { stageCalls.powers.push({ kind, x, y, z }); },
    dispose() { stageCalls.dispose += 1; },
  };

  const hud = {
    update(state) {
      hudCalls.updates.push({
        phase: state.phase,
        timer: state.timer,
        round: state.round,
        count: state.count,
        standings: state.standings.length,
        wins: state.wins.length,
        dt: state.dt,
      });
    },
    pushFeed(item) { hudCalls.feeds.push({ ...item }); },
    flash(text, kind) { hudCalls.flashes.push({ text, kind }); },
    destroy() { hudCalls.destroy += 1; },
  };

  const labels = {
    update(items) { labelCalls.updates.push(items.map((item) => ({ ...item }))); },
    destroy() { labelCalls.destroy += 1; },
  };

  const sfx = {
    play(name, options) {
      sfxCalls.plays.push(name);
      if (options !== undefined) sfxCalls.playOptions.push({ name, gain: options.gain });
    },
    unlock() { sfxCalls.unlock += 1; },
    setMuted(value) { sfxCalls.muted.push(value); },
    isMuted() { return false; },
    setMusicMuted(value) { sfxCalls.musicMuted.push(value); },
    isMusicMuted() { return false; },
    setIntensity(value) { sfxCalls.intensity.push(value); },
    startMusic() {
      sfxCalls.startMusic += 1;
      sfxCalls.lifecycle.push('startMusic');
    },
    stopMusic() {
      sfxCalls.stopMusic += 1;
      sfxCalls.lifecycle.push('stopMusic');
    },
    destroy() {
      sfxCalls.destroy += 1;
      sfxCalls.lifecycle.push('destroy');
    },
  };

  const source = {
    onEvent(cb) { eventCb = cb; sourceCalls.events += 1; },
    onStatus(cb) { statusCb = cb; sourceCalls.statuses += 1; },
    async start() {
      sourceCalls.start += 1;
      if (options.startError) throw new Error('kết nối lỗi');
    },
    async stop() { sourceCalls.stop += 1; },
  };

  const deps = {
    createStage(canvasArg) { createCalls.stage.push(canvasArg); return stage; },
    createHud(rootArg) { createCalls.hud.push(rootArg); return hud; },
    createLabelLayer(rootArg, opts) { createCalls.labels.push([rootArg, opts]); return labels; },
    createAudioEngine(optionsArg) { createCalls.sfx.push(optionsArg); return sfx; },
    raf(callback) {
      const id = nextRafId;
      nextRafId += 1;
      rafCalls.push(id);
      frames.push({ id, callback });
      return id;
    },
    caf(id) {
      cafCalls.push(id);
      const index = frames.findIndex((entry) => entry.id === id);
      if (index !== -1) frames.splice(index, 1);
    },
    now() { return clock; },
  };

  const storage = {
    loadData: async () => null,
    saveData: async () => {},
  };

  function runFrame(deltaMs = 50) {
    clock += deltaMs;
    const next = frames.shift();
    assert.ok(next, 'phải có khung RAF đang chờ');
    next.callback(clock);
  }

  function runUntil(condition, maxFrames = 4000) {
    let count = 0;
    while (!condition()) {
      assert.ok(count < maxFrames, `quá ${maxFrames} khung`);
      runFrame();
      count += 1;
    }
    return count;
  }

  return {
    game: createMarbleGame({
      canvas,
      hudRoot: { id: 'hud' },
      labelRoot: { id: 'label' },
      source,
      storage,
      deps,
    }),
    sourceCalls,
    canvas,
    stageCalls,
    hudCalls,
    labelCalls,
    sfxCalls,
    createCalls,
    rafCalls,
    cafCalls,
    frames,
    eventCb: () => eventCb,
    statusCb: () => statusCb,
    getRace: () => capturedRace,
    setFail(value) { failStage = value; },
    runFrame,
    runUntil,
  };
}

const originalWindow = globalThis.window;
const windowListeners = { keydown: [], pointerdown: [] };
const fakeWindow = {
  addEventListener(type, callback) {
    const list = windowListeners[type];
    if (list && !list.includes(callback)) list.push(callback);
  },
  removeEventListener(type, callback) {
    const list = windowListeners[type];
    if (!list) return;
    const index = list.indexOf(callback);
    if (index !== -1) list.splice(index, 1);
  },
};

try {
  globalThis.window = fakeWindow;

  // 1) Vòng đời chính: sự kiện chat, các pha, âm thanh, nhãn, vòng mới và dọn dẹp.
  const main = makeHarness();
  await main.game.start();
  assert.equal(main.sourceCalls.events, 1, 'start phải đăng ký sự kiện');
  assert.equal(main.sourceCalls.statuses, 1, 'start phải đăng ký trạng thái');
  assert.equal(main.stageCalls.tracks.length, 1, 'start phải đặt track ban đầu');
  assert.equal(main.createCalls.stage[0].id, 'canvas');
  assert.equal(main.createCalls.labels[0][1].max, 5, 'nhãn chỉ cần tối đa 5 bi');
  assert.equal(main.createCalls.sfx[0].sounds, RACE_SOUNDS, 'phải truyền bảng âm thanh đua bi');
  assert.equal(main.createCalls.sfx[0].music, RACE_MUSIC, 'phải truyền nhạc nền đua bi');
  assert.ok(main.sfxCalls.unlock >= 1, 'start phải unlock âm thanh');
  assert.equal(main.sfxCalls.startMusic, 1, 'start phải bật nhạc nền');
  assert.equal(main.stageCalls.resize.length, 1, 'start phải đồng bộ kích thước một lần');
  assert.deepEqual(main.stageCalls.resize[0], [540, 960]);
  assert.equal(windowListeners.keydown.length, 1, 'phải gắn phím tắt');
  assert.equal(windowListeners.pointerdown.length, 1, 'phải gắn pointerdown');

  main.eventCb()({ type: 'chat', userId: 'u1', nickname: 'An' });
  assert.deepEqual(main.hudCalls.feeds[0], { text: 'An vào đường lăn', kind: 'join' });
  main.runFrame();
  const race = main.getRace();
  assert.equal(race.count, 1, 'chat phải tạo bi trong race');
  assert.equal(race.userIds[0], 'u1');
  assert.equal(main.stageCalls.updates.length, 1);
  assert.equal(main.hudCalls.updates.length, 1);
  assert.equal(main.hudCalls.updates[0].count, 1);
  assert.ok(main.hudCalls.updates[0].dt > 0, 'hud.update phải nhận dt > 0');
  assert.ok(main.sfxCalls.plays.includes('join'), 'join phải phát âm join');
  assert.equal(
    main.stageCalls.setLeader[main.stageCalls.setLeader.length - 1],
    -1,
    'lobby phải setLeader(-1)',
  );
  const firstLabels = main.labelCalls.updates[0];
  assert.equal(firstLabels.length, 1);
  assert.equal(firstLabels[0].id, 'u1');
  assert.equal(firstLabels[0].text, 'An');
  assert.equal(firstLabels[0].sub, '#1');
  assert.equal(main.stageCalls.resize.length, 1, 'không resize khi kích thước không đổi');
  main.canvas.clientWidth = 300;
  main.runFrame();
  assert.equal(main.stageCalls.resize.length, 2, 'đổi chiều rộng phải resize');
  assert.deepEqual(main.stageCalls.resize[1], [300, 960]);
  main.runFrame();
  assert.equal(main.stageCalls.resize.length, 2, 'không resize lại khi kích thước không đổi');

  main.runUntil(() => main.getRace().state === 'countdown');
  assert.ok(main.sfxCalls.plays.includes('countdown'), 'đếm ngược phải phát âm countdown');
  assert.ok(main.sfxCalls.intensity.includes(0.2), 'lobby phải setIntensity 0.2');
  assert.ok(main.sfxCalls.intensity.includes(0.5), 'countdown phải setIntensity 0.5');
  main.runUntil(() => main.getRace().state === 'racing');
  assert.ok(main.sfxCalls.plays.includes('horn'), 'bắt đầu đua phải phát horn');
  assert.ok(main.sfxCalls.plays.includes('go'), 'chuyển sang đua phải phát go');
  assert.equal(
    main.stageCalls.setLeader[main.stageCalls.setLeader.length - 1],
    race.standings(1)[0].index,
    'setLeader phải nhận chỉ số bi dẫn đầu',
  );
  assert.ok(
    main.sfxCalls.intensity.some((value) => value >= 0.6 && value <= 1),
    'đang đua phải setIntensity trong 0.6..1',
  );
  assert.equal(
    main.stageCalls.updates.length,
    main.hudCalls.updates.length,
    'mỗi khung phải cập nhật stage và hud',
  );
  main.statusCb()({ state: 'error', message: 'mất sóng' });
  assert.deepEqual(main.hudCalls.feeds[main.hudCalls.feeds.length - 1], {
    text: 'Lỗi: mất sóng',
    kind: 'gift',
  });

  main.runUntil(() => main.getRace().round === 2, 4000);
  assert.equal(main.stageCalls.tracks.length, 2, 'sang vòng mới phải đổi track');
  assert.notEqual(main.stageCalls.tracks[1], main.stageCalls.tracks[0]);
  assert.ok(main.sfxCalls.plays.includes('finish'), 'về đích phải phát finish');
  assert.ok(main.sfxCalls.plays.includes('win'));
  assert.ok(main.sfxCalls.plays.includes('cheer'));
  assert.deepEqual(
    main.sfxCalls.playOptions.find((item) => item.name === 'cheer'),
    { name: 'cheer', gain: 0.8 },
    'win phải phát cheer gain 0.8',
  );
  assert.ok(main.sfxCalls.intensity.includes(0.3), 'finished phải setIntensity 0.3');
  assert.ok(main.stageCalls.celebrate.length >= 1, 'vô địch phải bắn pháo giấy');
  assert.deepEqual(main.stageCalls.celebrate[0], [1, 2, 3]);
  assert.equal(
    main.stageCalls.setLeader[main.stageCalls.setLeader.length - 1],
    -1,
    'sang sảnh chờ vòng mới phải setLeader(-1)',
  );

  const pointerdown = windowListeners.pointerdown[0];
  const unlockBeforePointer = main.sfxCalls.unlock;
  pointerdown({});
  assert.equal(main.sfxCalls.unlock, unlockBeforePointer + 1, 'pointerdown phải gọi unlock');
  const keydown = windowListeners.keydown[0];
  const unlockBeforeKeydown = main.sfxCalls.unlock;
  keydown({ key: 'x' });
  assert.equal(main.sfxCalls.unlock, unlockBeforeKeydown + 1, 'keydown phải gọi unlock');
  keydown({ key: 'm', preventDefault() {} });
  keydown({ key: 'M' });
  assert.deepEqual(main.sfxCalls.muted, [true, false], 'phím M tắt/bật âm');
  keydown({ key: 'F9', preventDefault() {} });
  keydown({ key: 'F9' });
  assert.deepEqual(main.sfxCalls.musicMuted, [true, false], 'phím F9 bật/tắt nhạc');
  keydown({ key: 'F10', preventDefault() {} });
  keydown({ key: 'F10' });
  assert.deepEqual(main.sfxCalls.muted, [true, false, true, false], 'phím F10 tắt/bật toàn bộ âm');

  const pendingRaf = main.frames[0].id;
  main.game.stop();
  assert.deepEqual(main.cafCalls, [pendingRaf], 'stop phải huỷ RAF');
  assert.equal(main.sourceCalls.stop, 1);
  assert.equal(main.hudCalls.destroy, 1);
  assert.equal(main.labelCalls.destroy, 1);
  assert.equal(main.stageCalls.dispose, 1);
  assert.equal(main.sfxCalls.destroy, 1);
  assert.equal(main.sfxCalls.stopMusic, 1, 'stop phải gọi stopMusic');
  assert.deepEqual(
    main.sfxCalls.lifecycle,
    ['startMusic', 'stopMusic', 'destroy'],
    'stopMusic phải gọi trước destroy',
  );
  assert.equal(main.frames.length, 0);
  assert.equal(windowListeners.keydown.length, 0, 'stop phải gỡ phím tắt');
  assert.equal(windowListeners.pointerdown.length, 0, 'stop phải gỡ pointerdown');
  assert.doesNotThrow(() => main.game.stop(), 'stop hai lần không được lỗi');
  assert.equal(main.sourceCalls.stop, 1);

  // 2) Sự kiện và hiệu ứng: join, boost, trap, slow, big, storm.
  const fx = makeHarness();
  await fx.game.start();
  fx.eventCb()({ type: 'chat', userId: 'u1', nickname: 'An' });
  fx.runFrame();
  const fxRace = fx.getRace();
  fx.eventCb()({ type: 'chat', userId: 'u2', nickname: 'Bình' });
  fx.runFrame();
  assert.equal(fxRace.count, 2, 'người thứ hai phải vào đường lăn');
  assert.ok(fx.sfxCalls.plays.includes('join'), 'join phải phát âm join');

  fx.eventCb()({ type: 'like', userId: 'u1' });
  fx.runFrame();
  assert.ok(fx.sfxCalls.plays.includes('boost'), 'boost phải phát âm boost');
  assert.deepEqual(
    fx.stageCalls.powers.find((item) => item.kind === 'boost'),
    { kind: 'boost', x: 1, y: 2, z: 3 },
    'boost phải gọi stage.power tại vị trí bi',
  );

  fx.eventCb()({
    type: 'gift', userId: 'u1', nickname: 'An', giftName: 'Bẫy dầu', coins: 20,
  });
  assert.deepEqual(fx.hudCalls.flashes[fx.hudCalls.flashes.length - 1], {
    text: 'An tặng Bẫy dầu: Bẫy dầu!',
    kind: 'gift',
  });
  fx.runFrame();
  assert.ok(fx.sfxCalls.plays.includes('trap'), 'trap phải phát âm trap');
  const trap = fxRace.traps[0];
  assert.ok(trap, 'quà Bẫy dầu phải thả bẫy');
  const trapSample = {};
  sampleTrack(fxRace.track, trap.s, trapSample);
  const trapPower = fx.stageCalls.powers.find((item) => item.kind === 'trap');
  assert.ok(trapPower, 'trap phải gọi stage.power');
  assert.ok(Math.abs(trapPower.x - (trapSample.x + trapSample.nx * trap.lat)) < 1e-6);
  assert.ok(Math.abs(trapPower.y - trapSample.y) < 1e-6);
  assert.ok(Math.abs(trapPower.z - (trapSample.z + trapSample.nz * trap.lat)) < 1e-6);

  fx.eventCb()({
    type: 'gift', userId: 'u1', nickname: 'An', giftName: 'Lốc xoáy', coins: 100,
  });
  fx.runFrame();
  assert.ok(fx.sfxCalls.plays.includes('slow'), 'slow phải phát âm slow');
  assert.ok(fx.stageCalls.powers.some((item) => item.kind === 'slow'));

  fx.eventCb()({
    type: 'gift', userId: 'u1', nickname: 'An', giftName: 'Siêu bi', coins: 300,
  });
  fx.runFrame();
  assert.ok(fx.sfxCalls.plays.includes('big'), 'big phải phát âm big');
  assert.ok(fx.stageCalls.powers.some((item) => item.kind === 'big'));

  fx.eventCb()({
    type: 'gift', userId: 'u1', nickname: 'An', giftName: 'Bão tố', coins: 700,
  });
  fx.runFrame();
  assert.ok(fx.sfxCalls.plays.includes('storm'), 'storm phải phát âm storm');
  assert.ok(fx.stageCalls.powers.some((item) => item.kind === 'storm'));
  assert.deepEqual(fx.hudCalls.flashes[fx.hudCalls.flashes.length - 1], {
    text: 'BÃO TỐ!',
    kind: 'storm',
  });
  fx.game.stop();

  // 3) Lỗi một khung: vẫn chạy tiếp, chỉ hiển thị một lần.
  const broken = makeHarness();
  await broken.game.start();
  broken.setFail(true);
  broken.runFrame();
  assert.equal(broken.hudCalls.feeds.length, 1);
  assert.match(broken.hudCalls.feeds[0].text, /^Lỗi: /);
  assert.equal(broken.hudCalls.feeds[0].kind, 'gift');
  broken.runFrame();
  broken.runFrame();
  assert.equal(broken.hudCalls.feeds.length, 1, 'lỗi khung chỉ hiển thị một lần');
  const updatesBefore = broken.hudCalls.updates.length;
  broken.setFail(false);
  broken.runFrame();
  assert.equal(broken.hudCalls.updates.length, updatesBefore + 1, 'vòng lặp phải tiếp tục');
  assert.equal(broken.frames.length, 1, 'phải lên lịch RAF kế tiếp sau lỗi');
  broken.game.stop();

  // 4) source.start lỗi vẫn được bắt và hiển thị.
  const startFail = makeHarness({ startError: true });
  await startFail.game.start();
  assert.equal(startFail.hudCalls.feeds.length, 1);
  assert.match(startFail.hudCalls.feeds[0].text, /^Lỗi: kết nối lỗi$/);
  assert.equal(startFail.frames.length, 1);
  startFail.game.stop();

  // 5) Đang đua còn ≤ 10 giây: phát tick mỗi giây, không lặp trong cùng giây.
  const ticking = makeHarness();
  await ticking.game.start();
  ticking.eventCb()({ type: 'chat', userId: 'u1', nickname: 'An' });
  ticking.runFrame();
  ticking.runUntil(() => ticking.getRace().state === 'racing', 1000);
  const tickRace = ticking.getRace();
  tickRace.timer = RACE.maxRaceSeconds - 9.5;
  ticking.runFrame();
  const ticksAfterFirstFrame = ticking.sfxCalls.plays.filter((name) => name === 'tick').length;
  assert.equal(ticksAfterFirstFrame, 1, 'còn ≤ 10 giây phải phát tick');
  ticking.runFrame();
  assert.equal(
    ticking.sfxCalls.plays.filter((name) => name === 'tick').length,
    1,
    'trong cùng một giây không phát tick lặp lại',
  );
  ticking.game.stop();

  console.log('game.test: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
} finally {
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
}
