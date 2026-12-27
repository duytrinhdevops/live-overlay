import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bindBackButton } from '../src/ui/backButton.js';

const handlers = {};
let blurred = 0;
const sent = [];
const button = { addEventListener: (type, fn) => { handlers[type] = fn; }, blur: () => { blurred += 1; } };
class KeyboardEvent { constructor(type, init) { this.type = type; this.key = init.key; } }
bindBackButton(button, { KeyboardEvent, dispatchEvent: (event) => sent.push(event) });

let prevented = false;
handlers.mousedown({ preventDefault: () => { prevented = true; } });
handlers.click();
assert.equal(prevented, true);
assert.equal(blurred, 1);
assert.deepEqual([sent[0].type, sent[0].key], ['keydown', 'Escape']);
assert.doesNotThrow(() => bindBackButton(null, null));
assert.match(readFileSync('index.html', 'utf8'), /id="game-back"/);

console.log('PASS back-button');
