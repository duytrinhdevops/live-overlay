// Bật/tắt game "Đi bar" (Unity) cùng cầu nối Node đi kèm. Chỉ dừng tiến trình do chính mình mở.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';

export const BAR_PORT = 3000;
export const BAR_PANEL_URL = `http://127.0.0.1:${BAR_PORT}/control.html`;
const APP_ID = 'ongchu-mmo-live-bridge';

function readHealth() {
  return new Promise((resolve) => {
    const request = http.get({ host: '127.0.0.1', port: BAR_PORT, path: '/api/health', timeout: 1500 }, (res) => {
      let body = '';
      res.on('data', (chunk) => { if (body.length < 2000) body += chunk; });
      res.on('end', () => {
        try { resolve(JSON.parse(body).appId === APP_ID); } catch { resolve(false); }
      });
    });
    request.on('timeout', () => request.destroy());
    request.on('error', () => resolve(false));
  });
}

function portBusy() {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port: BAR_PORT });
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => resolve(false));
  });
}

export function createBarLauncher({
  dir,
  execPath = process.execPath,
  spawnFn = spawn,
  exists = existsSync,
  health = readHealth,
  busy = portBusy,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
}) {
  const bridgeDir = path.join(dir, 'TikTokBridge');
  const exe = path.join(dir, 'Build', 'TIKTOK_LIVE_BAR.exe');
  let bridge = null;
  let game = null;
  let starting = null;

  const status = () => ({
    installed: exists(exe) && exists(path.join(bridgeDir, 'server.js')),
    bridge: Boolean(bridge),
    game: Boolean(game),
  });

  function stop() {
    for (const child of [game, bridge]) child?.kill();
    game = null;
    bridge = null;
  }

  async function doStart() {
    if (!status().installed) return { ok: false, error: 'Chưa có file overlay Đi bar trong bản này' };
    if (!(await health())) {
      if (await busy()) return { ok: false, error: `Cổng ${BAR_PORT} đang bị chương trình khác dùng, hãy đóng chương trình đó` };
      bridge = spawnFn(execPath, ['server.js'], {
        cwd: bridgeDir,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', PORT: String(BAR_PORT), HOST: '127.0.0.1' },
        stdio: 'ignore',
        windowsHide: true,
      });
      const child = bridge;
      child.on('exit', () => { if (bridge === child) bridge = null; });
      child.on('error', () => { if (bridge === child) bridge = null; });
      let ready = false;
      for (let i = 0; i < 40 && bridge && !ready; i++) {
        await sleep(500);
        ready = await health();
      }
      if (!ready) {
        stop();
        return { ok: false, error: 'Cầu nối TikTok của overlay không khởi động được' };
      }
    }
    if (!game) {
      game = spawnFn(exe, [], { cwd: path.dirname(exe), stdio: 'ignore' });
      const child = game;
      child.on('exit', () => { if (game === child) game = null; });
      child.on('error', () => { if (game === child) game = null; });
    }
    return { ok: true };
  }

  // Bấm nhiều lần liên tiếp chỉ mở một lần.
  function start() {
    starting ||= doStart().finally(() => { starting = null; });
    return starting;
  }

  return { start, stop, status };
}
