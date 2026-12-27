import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

try {
  const html = readFileSync('index.html', 'utf8');
  const css = readFileSync('src/ui/shell.css', 'utf8');

  for (const id of ['app', 'launcher', 'game-host', 'hub-error']) {
    assert.match(html, new RegExp(`id="${id}"`), `index.html thiếu id="${id}"`);
  }
  assert.ok(html.includes('src="/src/main.js"'), "index.html thiếu đường dẫn '/src/main.js'");
  assert.ok(html.includes("default-src 'self'"), "CSP thiếu default-src 'self'");
  assert.ok(!html.includes('unsafe-eval'), "index.html không được chứa 'unsafe-eval'");

  assert.ok(css.includes('#hub-error:empty'), "shell.css thiếu '#hub-error:empty'");
  assert.ok(css.includes('#game-host'), "shell.css thiếu '#game-host'");
} catch (error) {
  console.error(error);
  process.exit(1);
}
