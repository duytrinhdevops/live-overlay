import assert from 'node:assert/strict';
import { createBarLauncher } from '../electron/bar-launcher.js';

function harness({ healthy = [false, true], busy = false, installed = true } = {}) {
  const spawned = [];
  const answers = [...healthy];
  const launcher = createBarLauncher({
    dir: 'X',
    execPath: 'node',
    exists: () => installed,
    health: async () => (answers.length > 1 ? answers.shift() : answers[0]),
    busy: async () => busy,
    sleep: async () => {},
    spawnFn: (cmd) => {
      const child = { cmd, killed: false, on() {}, kill() { this.killed = true; } };
      spawned.push(child);
      return child;
    },
  });
  return { launcher, spawned };
}

// Bật: mở cầu nối rồi game; bấm hai lần không mở trùng; tắt chỉ dừng cái đã mở.
let h = harness();
const [a, b] = await Promise.all([h.launcher.start(), h.launcher.start()]);
assert.deepEqual([a.ok, b.ok, h.spawned.length], [true, true, 2]);
h.launcher.stop();
assert.equal(h.spawned.every((c) => c.killed), true);

// Cổng bị chương trình khác giữ thì không mở gì.
h = harness({ healthy: [false], busy: true });
assert.equal((await h.launcher.start()).ok, false);
assert.equal(h.spawned.length, 0);

// Thiếu file game.
h = harness({ installed: false });
assert.equal((await h.launcher.start()).ok, false);
