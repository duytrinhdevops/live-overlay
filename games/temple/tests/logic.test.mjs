import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// logic.js là script cổ điển gắn vào window.
const window = {};
vm.runInNewContext(readFileSync(new URL('../../../public/games/temple/web/logic.js', import.meta.url), 'utf8'), { window, setTimeout, clearTimeout });
const { createTempleService, normalizeTempleConfig } = window.TempleLogic;

const events = [];
const service = createTempleService({ emit: (_room, name, payload) => events.push({ name, ...payload }), schedule: () => {} });
const config = normalizeTempleConfig({ enabled: true, scene: 'chanh-dien' });
service.onGift('local', config, { uid: 'u1', name: 'An', avatar: '' }, { giftName: 'Rose', count: 1, diamonds: 10 });
assert.ok(events.some((e) => e.type === 'offering' && e.diamonds === 10), 'quà phải thành lễ dâng');
assert.equal(service.snapshot('local', config).top5[0].merit > 0, true, 'người tặng phải lên bảng công đức');
