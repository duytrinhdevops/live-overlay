import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const builderConfig = readFileSync(new URL('../electron-builder.yml', import.meta.url), 'utf8');
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

assert.match(builderConfig, /^appId:\s*app\.liveoverlay\.desktop\s*$/m, 'appId phải là app.liveoverlay.desktop');
assert.match(builderConfig, /^productName:\s*Live Overlay\s*$/m, 'productName phải là Live Overlay');
assert.match(builderConfig, /^publish:\s*null\s*$/m, 'publish do scripts/dist.mjs bật khi có repoUrl');
assert.match(builderConfig, /^\s*-\s*dist\/\*\*\s*$/m, 'files phải đóng gói dist/**');
assert.match(builderConfig, /^\s*-\s*electron\/\*\*\s*$/m, 'files phải đóng gói electron/**');
assert.match(builderConfig, /^\s*-\s*src\/core\/\*\*\s*$/m, 'files phải đóng gói src/core/**');
assert.match(builderConfig, /^\s*oneClick:\s*false\s*$/m, 'NSIS không được cài một chạm');
assert.match(builderConfig, /^\s*icon:\s*build\/icon\.ico\s*$/m, 'win icon phải là build/icon.ico');
assert.match(builderConfig, /^\s*installerIcon:\s*build\/icon\.ico\s*$/m, 'installerIcon phải là build/icon.ico');
assert.match(builderConfig, /^\s*uninstallerIcon:\s*build\/icon\.ico\s*$/m, 'uninstallerIcon phải là build/icon.ico');
assert.match(builderConfig, /^\s*language:\s*'1066'\s*$/m, 'ngôn ngữ NSIS phải là 1066');
assert.match(builderConfig, /^artifactName:\s*Live-Overlay-Setup-\$\{version\}\.exe\s*$/m, 'artifactName phải chứa Live-Overlay-Setup');
assert.equal(builderConfig.includes('games/*/src'), false, 'không đóng gói games/*/src');

assert.equal(packageJson.main, 'electron/main.js', 'main phải trỏ tới electron/main.js');
assert.equal(typeof packageJson.scripts?.dist, 'string', 'package.json phải có script dist');
assert.ok(packageJson.scripts.dist.trim().length > 0, 'script dist không được rỗng');
assert.equal(
  typeof packageJson.dependencies?.['electron-updater'],
  'string',
  'package.json dependencies phải có electron-updater',
);
