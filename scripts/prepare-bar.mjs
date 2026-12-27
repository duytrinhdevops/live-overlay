// Chép file game Đi bar (đã build sẵn) vào external/bar để chạy thử và đóng gói. Không đưa vào git.
import { cpSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = process.env.BAR_SOURCE || path.resolve(root, '..', 'tiktok-live-bar');
const target = path.join(root, 'external', 'bar');

if (!existsSync(path.join(source, 'Build', 'TIKTOK_LIVE_BAR.exe'))) {
  if (existsSync(target)) process.exit(0);
  console.error(`Không thấy bản build game Đi bar ở ${source} (đặt biến BAR_SOURCE nếu để chỗ khác).`);
  process.exit(1);
}

rmSync(target, { recursive: true, force: true });
// Bỏ nhạc nền mẫu (không rõ bản quyền), file môi trường và log.
const keep = (from) => !/(\.mp3|\.wav|\.ogg|\.log|\.env)$/i.test(from);
for (const item of ['Build', 'LiveAssets', 'LICENSE']) {
  cpSync(path.join(source, item), path.join(target, item), { recursive: true, filter: keep });
}
for (const item of ['server.js', 'package.json', 'src', 'public', 'config', 'assets', 'node_modules']) {
  cpSync(path.join(source, 'TikTokBridge', item), path.join(target, 'TikTokBridge', item), { recursive: true });
}
console.log(`Đã chép game Đi bar vào ${target}`);
