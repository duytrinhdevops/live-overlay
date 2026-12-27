import assert from 'node:assert/strict';
import { parseRepo } from '../electron/repo.js';

assert.deepEqual(parseRepo('https://github.com/acme/live-overlay'), { owner: 'acme', repo: 'live-overlay' });
assert.deepEqual(parseRepo('https://github.com/acme/live-overlay.git'), { owner: 'acme', repo: 'live-overlay' });
assert.equal(parseRepo(''), null);
assert.equal(parseRepo('https://example.com/acme/live-overlay'), null);
