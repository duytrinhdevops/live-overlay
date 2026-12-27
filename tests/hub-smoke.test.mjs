import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GAMES, validateManifest } from '../src/registry.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const toPosix = (value) => value.split(sep).join('/');
const rel = (fullPath) => toPosix(relative(root, fullPath));

function walkFiles(startDir, filter, skipDir = null) {
  if (!existsSync(startDir)) return [];
  const files = [];
  const stack = [startDir];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        if (!skipDir || !skipDir(full)) stack.push(full);
      } else if (entry.isFile() && filter(full)) {
        files.push(full);
      }
    }
  }
  return files.sort();
}

const jsFilter = (file) => ['.js', '.mjs', '.cjs'].includes(extname(file));
const skipTestDirs = (dir) => toPosix(relative(root, dir)).split('/').includes('tests');

function importSpecifiers(source) {
  const specifiers = [];
  const patterns = [
    /\bimport\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g,
    /\bimport\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bexport\s+[^'"]*?\s+from\s+['"]([^'"]+)['"]/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) specifiers.push(match[1]);
  }
  return specifiers;
}

async function run() {
  assert.ok(Array.isArray(GAMES), 'GAMES phải là mảng');
  assert.equal(typeof validateManifest, 'function', 'validateManifest phải là hàm');

  for (const entry of GAMES) {
    const manifest = entry?.manifest;
    assert.ok(manifest && typeof manifest.id === 'string' && manifest.id.length > 0, 'manifest game không hợp lệ');
    const validation = validateManifest(manifest);
    assert.equal(validation?.ok, true, `manifest ${manifest.id} không hợp lệ: ${validation?.errors?.join('; ')}`);
    if (manifest.status === 'ready') {
      const gameDir = join(root, 'games', manifest.id);
      for (const file of ['plugin.js', 'styles.js', 'CREDITS.md']) {
        assert.ok(existsSync(join(gameDir, file)), `thiếu games/${manifest.id}/${file}`);
      }
      const pluginUrl = pathToFileURL(join(gameDir, 'plugin.js')).href;
      const plugin = await import(pluginUrl);
      assert.equal(typeof plugin.mount, 'function', `games/${manifest.id}/plugin.js phải export mount`);
    }
  }

  const hubFiles = walkFiles(join(root, 'src'), jsFilter, skipTestDirs);
  for (const file of hubFiles) {
    if (rel(file) === 'src/registry.js') continue;
    const source = readFileSync(file, 'utf8');
    for (const specifier of importSpecifiers(source)) {
      const normalized = specifier.replaceAll('\\', '/');
      assert.ok(!/^(?:\.\.\/)*games\//.test(normalized), `${rel(file)} không được import từ games/`);
    }
  }

  const gameFiles = [];
  const gamesRoot = join(root, 'games');
  if (existsSync(gamesRoot)) {
    for (const id of readdirSync(gamesRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)) {
      gameFiles.push(...walkFiles(join(gamesRoot, id), jsFilter));
    }
  }
  for (const file of gameFiles) {
    const source = readFileSync(file, 'utf8');
    for (const specifier of importSpecifiers(source)) {
      const normalized = specifier.replaceAll('\\', '/');
      const reachesHubSource = normalized.includes('../../src/');
      const reachesHubContext = normalized.includes('/src/hub');
      const reachesElectron = normalized === 'electron' || normalized.includes('electron/');
      assert.ok(!reachesHubSource && !reachesHubContext && !reachesElectron, `${rel(file)} vi phạm cách ly hub/electron`);
    }
  }

  const safetyFiles = [
    ...hubFiles,
    ...walkFiles(join(root, 'electron'), jsFilter, skipTestDirs),
    ...walkFiles(join(root, 'games'), (file) => {
      const normalized = rel(file);
      if (normalized.split('/').includes('tests')) return false;
      return /^games\/[^/]+\/plugin\.js$/.test(normalized) || /^games\/[^/]+\/src\/.+\.js$/.test(normalized);
    }, skipTestDirs),
  ];
  const forbiddenDanger = ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'eval(', 'new Function('];
  for (const file of safetyFiles) {
    const source = readFileSync(file, 'utf8');
    for (const token of forbiddenDanger) {
      assert.ok(!source.includes(token), `${rel(file)} chứa mã không an toàn: ${token}`);
    }
  }

  const networkFiles = [
    ...hubFiles,
    ...walkFiles(join(root, 'games'), (file) => {
      const normalized = rel(file);
      if (normalized.split('/').includes('tests') || normalized.split('/').includes('scripts')) return false;
      return /^games\/[^/]+\/src\/.+\.js$/.test(normalized);
    }, skipTestDirs),
  ];
  for (const file of networkFiles) {
    const source = readFileSync(file, 'utf8');
    for (const token of ['fetch(', 'XMLHttpRequest', 'new WebSocket(']) {
      assert.ok(!source.includes(token), `${rel(file)} không được gọi mạng: ${token}`);
    }
  }

  const projectFiles = walkFiles(root, jsFilter, (dir) => {
    const name = rel(dir).split('/').pop();
    return name.startsWith('.') || ['node_modules', 'dist', 'release', 'tests', 'external'].includes(name);
  });
  for (const file of projectFiles) {
    const normalized = rel(file);
    if (normalized === 'electron/tiktok-bridge.js') continue;
    const source = readFileSync(file, 'utf8');
    assert.ok(!source.includes('tiktok-live-connector'), `${normalized} không được dùng tiktok-live-connector`);
  }

  for (const file of projectFiles) {
    const normalized = rel(file);
    if (/^games\/[^/]+\/src\/data\/gift-catalog\.js$/.test(normalized) || /^games\/[^/]+\/scripts\//.test(normalized)) continue;
    const source = readFileSync(file, 'utf8');
  }

  const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(packageJson.main, 'electron/main.js', 'package.json main phải là electron/main.js');
  assert.ok(existsSync(join(root, 'electron-builder.yml')), 'thiếu electron-builder.yml');

  const logoPath = join(root, 'assets', 'icon', 'app-icon.png');
  assert.ok(existsSync(logoPath), 'thiếu assets/icon/app-icon.png');
  const logo = readFileSync(logoPath);
  assert.ok(logo.length >= 24, 'logo PNG quá ngắn');
  assert.deepEqual([...logo.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'logo không có chữ ký PNG');
  assert.equal(logo.subarray(12, 16).toString('ascii'), 'IHDR', 'logo thiếu chunk IHDR');
  assert.equal(logo.readUInt32BE(16), 512, 'logo phải rộng 512px');
  assert.equal(logo.readUInt32BE(20), 512, 'logo phải cao 512px');
}

run().then(() => {
  console.log('hub-smoke test PASS');
}).catch((error) => {
  console.error(error);
  process.exit(1);
});
