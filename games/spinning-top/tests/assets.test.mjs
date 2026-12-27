import assert from 'node:assert/strict';
import { ASSET } from '../src/core/config.js';
import { createAssets } from '../src/render/assets.js';

const NAMES = Object.keys(ASSET.files);
const URLS = NAMES.map((name) => ASSET.base + ASSET.files[name]);
const urlOf = (name, base = ASSET.base) => base + ASSET.files[name];

function makeLoader() {
  const calls = [];
  const images = new Map();
  const loadImage = (url) => {
    calls.push(url);
    const img = { complete: false, naturalWidth: 0, onerror: null };
    images.set(url, img);
    return img;
  };
  return { calls, images, loadImage };
}

function finish(images, naturalWidth = 64) {
  for (const img of images.values()) { img.complete = true; img.naturalWidth = naturalWidth; }
}

// 1. Loader mặc định chỉ tạo Image khi load().
{
  const created = [];
  const prev = globalThis.Image;
  globalThis.Image = function FakeImage() { created.push(this); };
  try {
    const assets = createAssets();
    assert.equal(created.length, 0);
    assets.load();
    assert.deepEqual(created.map((img) => img.src), URLS);
  } finally {
    if (prev === undefined) delete globalThis.Image;
    else globalThis.Image = prev;
  }
}
// 2. Một lần mỗi tên, chưa xong get null/ready false, xong hết ready true; tên lạ null.
{
  const loader = makeLoader();
  const assets = createAssets({ loadImage: loader.loadImage });
  assert.equal(loader.calls.length, 0);
  assert.equal(assets.get('unknown'), null);
  assets.load();
  assert.deepEqual(loader.calls, URLS);
  assets.load();
  assert.equal(loader.calls.length, NAMES.length);
  assert.deepEqual([assets.get('blade'), assets.ready()], [null, false]);
  finish(loader.images);
  assert.equal(assets.ready(), true);
  assert.equal(assets.get('blade'), loader.images.get(urlOf('blade')));
  assert.equal(assets.failed(), false);
}
// 3. onerror: failed true, ảnh đó null, ready false.
{
  const loader = makeLoader();
  const assets = createAssets({ loadImage: loader.loadImage });
  assets.load();
  finish(loader.images, 32);
  loader.images.get(urlOf('blade')).onerror();
  assert.deepEqual([assets.failed(), assets.get('blade'), assets.ready()], [true, null, false]);
}
// 4. Ném lỗi hoặc trả null: failed, không thử lại, vẫn gọi các ảnh khác.
{
  let calls = 0;
  const thrown = createAssets({
    loadImage(url) {
      calls += 1;
      if (url.endsWith(ASSET.files.arena)) throw new Error('lỗi');
      return { complete: true, naturalWidth: 16, onerror: null };
    },
  });
  thrown.load(); thrown.load();
  assert.equal(calls, NAMES.length);
  assert.equal(thrown.failed(), true);
  assert.equal(thrown.get('arena'), null);
  assert.equal(thrown.get('blade').naturalWidth, 16);
  assert.equal(thrown.ready(), false);
  let nullCalls = 0;
  const nulled = createAssets({ loadImage() { nullCalls += 1; return null; } });
  nulled.load(); nulled.load();
  assert.equal(nullCalls, NAMES.length);
  assert.equal(nulled.failed(), true);
  assert.equal(nulled.ready(), false);
}
// 5. base tuỳ biến.
{
  const loader = makeLoader();
  const base = 'https://cdn.test/custom/';
  const assets = createAssets({ loadImage: loader.loadImage, base });
  assets.load();
  assert.deepEqual(loader.calls, NAMES.map((name) => urlOf(name, base)));
}