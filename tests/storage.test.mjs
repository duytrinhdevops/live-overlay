import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStorage } from '../electron/storage.js';

async function run() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'team-battle-storage-'));
  try {
    const missingStorage = createStorage(path.join(root, 'missing'));
    assert.equal(await missingStorage.load(), null);

    // Thư mục chưa có phải được tự tạo khi save, và dữ liệu round-trip giữ nguyên.
    const dir = path.join(root, 'data');
    const storage = createStorage(dir);
    const sample = {
      wins: [3, 2],
      allTime: [
        { userId: 'u1', nickname: 'Nguyễn Văn Ánh', score: 1200 },
        { userId: 'u2', nickname: 'Bé Na', score: 0 },
      ],
      nested: { active: true, tags: ['đỏ', 'xanh'], count: -7.5 },
    };
    await storage.save(sample);
    assert.deepEqual(await storage.load(), sample);

    // File hỏng hoặc JSON không phải object thường đều trả về null.
    const corruptDir = path.join(root, 'corrupt');
    const corruptStorage = createStorage(corruptDir, 'custom.json');
    await mkdir(corruptDir, { recursive: true });
    const corruptPath = path.join(corruptDir, 'custom.json');
    await writeFile(corruptPath, '{not-json', 'utf8');
    assert.equal(await corruptStorage.load(), null);
    await writeFile(corruptPath, '[1, 2, 3]', 'utf8');
    assert.equal(await corruptStorage.load(), null);
    await writeFile(corruptPath, 'null', 'utf8');
    assert.equal(await corruptStorage.load(), null);

    // save chỉ nhận object thường.
    for (const bad of ['text', [], null]) {
      await assert.rejects(storage.save(bad), TypeError);
    }

    // Hai lần save liên tiếp phải cho kết quả của lần cuối.
    await storage.save({ round: 1, wins: [1, 0] });
    await storage.save({ round: 2, wins: [1, 1] });
    assert.deepEqual(await storage.load(), { round: 2, wins: [1, 1] });

    // Không để lại file tạm.
    const files = await readdir(dir);
    assert.deepEqual(files, ['team-battle-data.json']);
    assert.ok(files.every((name) => !name.endsWith('.tmp')));

    // Quá 1MB phải ném Error và không làm hỏng dữ liệu đã lưu trước đó.
    await assert.rejects(storage.save({ big: 'x'.repeat(1024 * 1024) }), Error);
    assert.deepEqual(await storage.load(), { round: 2, wins: [1, 1] });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

try {
  await run();
  console.log('PASS tests/storage.test.mjs');
} catch (error) {
  console.error('FAIL tests/storage.test.mjs');
  console.error(error);
  process.exit(1);
}
