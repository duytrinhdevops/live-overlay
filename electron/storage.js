import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

const MAX_BYTES = 1024 * 1024;

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function createStorage(dir, fileName = 'team-battle-data.json') {
  const targetPath = path.join(dir, fileName);
  const targetDir = path.dirname(targetPath);
  let tempCounter = 0;

  return {
    async load() {
      try {
        const parsed = JSON.parse(await readFile(targetPath, 'utf8'));
        return isPlainObject(parsed) ? parsed : null;
      } catch {
        return null;
      }
    },

    async save(obj) {
      if (!isPlainObject(obj)) {
        throw new TypeError('Dữ liệu lưu phải là object thường.');
      }

      const json = JSON.stringify(obj);
      if (typeof json !== 'string') {
        throw new TypeError('Không thể chuyển dữ liệu thành JSON.');
      }
      if (Buffer.byteLength(json, 'utf8') > MAX_BYTES) {
        throw new Error('Dữ liệu vượt quá 1MB.');
      }

      await mkdir(targetDir, { recursive: true });
      tempCounter += 1;
      // Ghi file tạm cùng thư mục rồi rename để tránh làm hỏng file chính khi lỗi giữa chừng.
      const tempPath = path.join(
        targetDir,
        `.${path.basename(targetPath)}.${process.pid}-${Date.now()}-${tempCounter}.tmp`,
      );

      try {
        await writeFile(tempPath, json, 'utf8');
        await rename(tempPath, targetPath);
      } catch (error) {
        await unlink(tempPath).catch(() => {});
        throw error;
      }
    },
  };
}
