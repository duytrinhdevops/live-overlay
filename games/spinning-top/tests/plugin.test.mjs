import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import manifest from '../manifest.js';
import { mount } from '../plugin.js';
import { SFX_BASE64 } from '../src/audio/sfx-data.js';
import { SAMPLE_FILES } from '../src/audio/samples.js';
import { ASSET } from '../src/core/config.js';

assert.equal(manifest.id, 'spinning-top');
assert.equal(typeof mount, 'function');
const source = readFileSync(new URL('../plugin.js', import.meta.url), 'utf8');
for (const text of ['ctx.exit', 'ctx.bridge', 'ctx.storage', 'removeEventListener', 'cancelAnimationFrame']) assert.ok(source.includes(text), text);
assert.ok(!source.includes('fetch('), 'plugin không được gọi mạng');
// Nút luật quà nằm trong menu chung và ẩn khi đang ở menu.
for (const text of [
  "const rulesButton = make('button', 'st-rules su-btn su-btn--sm')",
  "close.className = 'st-close su-btn su-btn--sm'",
  'onOpenSettings: openSettings',
  "settingsLabel: '⚙ Cài đặt luật quà'",
  'rulesButton.hidden = true',
  'rulesButton.hidden = false',
]) assert.ok(source.includes(text), text);
// Mọi ảnh và âm game cần đều đi kèm.
for (const file of Object.values(ASSET.files)) assert.ok(source.includes(`./assets/${file}`), file);
for (const entry of Object.values(SAMPLE_FILES)) assert.ok(SFX_BASE64[entry.file], entry.file);
const css = readFileSync(new URL('../src/ui/host.css', import.meta.url), 'utf8');
assert.match(css, /\.st-host \.st-rules\s*\{[^}]*position:\s*absolute;[^}]*top:\s*14px;[^}]*right:\s*14px;[^}]*z-index:\s*25;[^}]*\}/);
assert.ok(!css.includes('border-radius: 999px'), 'nút luật quà dùng kiểu nút chung');
assert.ok(css.includes('.st-host .st-rules[hidden] { display: none; }'));
console.log('plugin.test.mjs OK');
