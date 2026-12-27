import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

function main() {
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const source = readFileSync(path.join(root, 'src', 'main.js'), 'utf8');

  for (const cssFile of ['shell.css', 'launcher.css', 'hubSettings.css']) {
    assert.ok(
      source.includes(`import './ui/${cssFile}';`),
      `Thiếu import ${cssFile}`,
    );
  }

  for (const required of ['createHubApp', 'window.liveapp', 'hub-error']) {
    assert.ok(source.includes(required), `Thiếu ${required}`);
  }

  for (const forbidden of ['innerHTML', 'fetch(', 'XMLHttpRequest', 'WebSocket']) {
    assert.ok(!source.includes(forbidden), `Không được dùng ${forbidden}`);
  }

  console.log('hub-main test PASS');
}

try {
  main();
} catch (error) {
  console.error(error);
  process.exit(1);
}
