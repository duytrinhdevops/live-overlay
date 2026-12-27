import { ASSET } from '../core/config.js';

// Nguồn ảnh mặc định: chỉ tạo Image khi load(), nên module import được trong Node.
function loadWithImage(url) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  return img;
}

function isDrawable(entry) {
  const img = entry.img;
  return !entry.failed && img !== null && img.complete && img.naturalWidth > 0;
}

export function createAssets({ loadImage = loadWithImage, base = ASSET.base } = {}) {
  const names = Object.keys(ASSET.files);
  const entries = new Map();
  let loaded = false;

  for (const name of names) {
    entries.set(name, { img: null, failed: false });
  }

  function startEntry(entry, url) {
    let img = null;
    try {
      img = loadImage(url);
    } catch (err) {
      img = null;
    }
    if (!img || typeof img !== 'object') {
      entry.failed = true;
      return;
    }
    entry.img = img;
    img.onerror = () => { entry.failed = true; };
  }

  function load() {
    if (loaded) return;
    loaded = true;
    for (const name of names) {
      startEntry(entries.get(name), base + ASSET.files[name]);
    }
  }

  function get(name) {
    const entry = entries.get(name);
    return entry && isDrawable(entry) ? entry.img : null;
  }

  function ready() {
    for (const entry of entries.values()) {
      if (!isDrawable(entry)) return false;
    }
    return true;
  }

  function failed() {
    for (const entry of entries.values()) {
      if (entry.failed) return true;
    }
    return false;
  }

  return { get, ready, failed, load };
}