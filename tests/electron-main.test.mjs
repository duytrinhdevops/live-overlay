import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mainPath = path.resolve(__dirname, '../electron/main.js');

function stripCommentLines(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('//'))
    .join('\n');
}

async function main() {
  const source = await fs.readFile(mainPath, 'utf8');
  const code = stripCommentLines(source);

  const requiredStrings = [
    'Live Overlay',
    'contextIsolation: true',
    'nodeIntegration: false',
    'sandbox: true',
    'setWindowOpenHandler',
    'webContents.setWindowOpenHandler',
    'will-navigate',
    'isAppUrl',
    'setPermissionRequestHandler',
    'requestSingleInstanceLock',
    'preload.cjs',
    'hub-ipc.js',
    'createUpdater',
    'inGame',
    'LIVEOVERLAY_UPDATE_URL',
  ];

  for (const text of requiredStrings) {
    assert.ok(code.includes(text), `Thiếu chuỗi bắt buộc: ${text}`);
  }

  const ipcChannels = [
    'tiktok:connect',
    'tiktok:disconnect',
    'tiktok:event',
    'tiktok:status',
    'game-data:load',
    'game-data:save',
    'hub-settings:load',
    'hub-settings:save',
    'window:launcher',
    'window:game',
    'window:open',
    'window:close',
    'update:state',
    'update:check',
    'update:download',
    'update:install',
    'update:status',
  ];

  for (const channel of ipcChannels) {
    assert.ok(code.includes(channel), `Thiếu kênh IPC: ${channel}`);
  }
  assert.ok(code.includes('app:version'), 'Thiếu kênh IPC: app:version');

  const forbiddenStrings = [
    'nodeIntegration: true',
    'webSecurity: false',
    'win.setWindowOpenHandler(',
    'innerHTML',
    'fetch(',
    'http://',
  ];

  for (const text of forbiddenStrings) {
    assert.equal(code.includes(text), false, `Không được chứa chuỗi: ${text}`);
  }

  console.log('electron-main.test.mjs: PASS');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
