import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createGiftSettings, describeRule } from '../src/ui/giftSettings.js';
import { createDefaultSettings } from '../src/core/giftRules.js';

class FakeClassList {
  constructor() {
    this.items = new Set();
  }

  add(name) {
    this.items.add(name);
  }

  remove(name) {
    this.items.delete(name);
  }

  contains(name) {
    return this.items.has(name);
  }
}

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = String(tagName || 'div').toUpperCase();
    this.ownerDocument = ownerDocument;
    this.classList = new FakeClassList();
    this.children = [];
    this.parentNode = null;
    this.style = {};
    this.attributes = {};
    this.listeners = new Map();
    this.textContent = '';
    this.value = '';
    this.checked = false;
    this.hidden = false;
  }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index >= 0) {
      this.children.splice(index, 1);
      child.parentNode = null;
    }
    return child;
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(handler);
  }

  removeEventListener(type, handler) {
    const list = this.listeners.get(type);
    if (!list) return;
    const index = list.indexOf(handler);
    if (index >= 0) list.splice(index, 1);
  }

  fire(type, event = {}) {
    for (const handler of [...(this.listeners.get(type) || [])]) handler(event);
  }

  async fireAsync(type, event = {}) {
    for (const handler of [...(this.listeners.get(type) || [])]) {
      await handler(event);
    }
  }

  get firstChild() {
    return this.children[0] || null;
  }
}

function createFakeDocument() {
  const doc = {
    listeners: new Map(),
    createElement(tag) {
      return new FakeElement(tag, doc);
    },
    addEventListener(type, handler) {
      if (!doc.listeners.has(type)) doc.listeners.set(type, []);
      doc.listeners.get(type).push(handler);
    },
    removeEventListener(type, handler) {
      const list = doc.listeners.get(type);
      if (!list) return;
      const index = list.indexOf(handler);
      if (index >= 0) list.splice(index, 1);
    },
  };
  return doc;
}

function walk(root, visit) {
  visit(root);
  for (const child of root.children) walk(child, visit);
}

function findAll(root, className) {
  const found = [];
  walk(root, node => {
    if (node.classList && node.classList.contains(className)) found.push(node);
  });
  return found;
}

function findOne(root, className) {
  const found = findAll(root, className);
  assert.equal(found.length, 1, `Phải có đúng một .${className}`);
  return found[0];
}

try {
  const source = readFileSync(fileURLToPath(new URL('../src/ui/giftSettings.js', import.meta.url)), 'utf8');
  assert.equal(source.includes('inner' + 'HTML'), false, 'Không được dùng thuộc tính chèn HTML thô');

  const defaults = createDefaultSettings();
  const roseRule = defaults.rules.find(rule => String(rule.giftId) === '5655');
  assert.ok(roseRule, 'Cài đặt mặc định phải có quy tắc Rose #5655');
  const described = describeRule(roseRule);
  assert.ok(described.includes('Rose'), described);
  assert.ok(described.includes('Nạp năng lượng phe Đỏ'), described);
  assert.equal(described, 'Rose — 1 xu #5655 → Nạp năng lượng phe Đỏ');

  const doc = createFakeDocument();
  const root = doc.createElement('div');
  const saved = [];
  let closeCount = 0;
  const ui = createGiftSettings(root, {
    document: doc,
    getSettings: () => defaults,
    onSave: settings => { saved.push(settings); },
    onClose: () => { closeCount += 1; },
  });

  ui.open();
  const panel = findOne(root, 'gs__panel');
  assert.equal(panel.classList.contains('su-scope'), true);
  assert.equal(panel.classList.contains('su-panel'), true);
  assert.equal(findAll(root, 'gs__del')[0].classList.contains('su-btn--danger'), true);
  assert.equal(ui.isOpen(), true);
  assert.equal(findAll(root, 'gs__row').length, 6);
  assert.equal(findAll(root, 'gs__action').length, 6);

  ui.close();
  assert.equal(ui.isOpen(), false);
  assert.equal(closeCount, 1);
  assert.equal(findOne(root, 'gs__backdrop').classList.contains('gs__backdrop--hidden'), true);

  ui.open();
  const addButton = findOne(root, 'gs__add');
  addButton.fire('click');
  assert.equal(findAll(root, 'gs__row').length, 7);
  const firstAction = findAll(root, 'gs__action')[0];
  firstAction.value = 'slow_red';
  firstAction.fire('change');
  const saveButton = findOne(root, 'gs__save');
  assert.equal(saveButton.classList.contains('su-btn'), true);
  assert.equal(saveButton.classList.contains('su-btn--primary'), true);
  assert.equal(saveButton.classList.contains('gs__save--dirty'), true);

  const cancelButton = findOne(root, 'gs__cancel');
  cancelButton.fire('click');
  assert.equal(ui.isOpen(), true);
  assert.equal(cancelButton.textContent, 'Bỏ thay đổi?');
  cancelButton.fire('click');
  assert.equal(ui.isOpen(), false);
  assert.equal(closeCount, 2);

  ui.open();
  await saveButton.fireAsync('click');
  assert.equal(saved.length, 1);
  assert.equal(saved[0].rules.length, 6);
  assert.equal(findOne(root, 'gs__status').textContent, 'Đã lưu');
  assert.equal(saveButton.classList.contains('gs__save--dirty'), false);

  const giftButtons = findAll(root, 'gs__gift');
  giftButtons[1].fire('click');
  assert.equal(findOne(root, 'gs__picker').classList.contains('gs__picker--hidden'), false);
  assert.equal(findAll(root, 'gs__result').length, 40);
  const searchInput = findOne(root, 'gs__search');
  searchInput.value = '#5655';
  searchInput.fire('input');
  const roseResult = findAll(root, 'gs__result').find(item => item.textContent.includes('Rose'));
  assert.ok(roseResult, 'Tìm #5655 phải có Rose');
  roseResult.fire('click');
  assert.equal(findOne(root, 'gs__picker').classList.contains('gs__picker--hidden'), true);
  assert.equal(findAll(root, 'gs__gift')[1].textContent, 'Rose — 1 xu #5655');
  assert.equal(findAll(root, 'gs__row--dup').length, 2);
  assert.equal(findAll(root, 'gs__warn').length, 2);

  findAll(root, 'gs__gift')[2].fire('click');
  searchInput.value = '99999999999999999999';
  searchInput.fire('input');
  const manualResults = findAll(root, 'gs__result');
  assert.equal(manualResults.length, 1);
  assert.equal(manualResults[0].textContent, 'Dùng ID #99999999999999999999');
  manualResults[0].fire('click');
  assert.ok(findAll(root, 'gs__gift')[2].textContent.includes('#99999999999999999999'));

  ui.destroy();
  assert.equal(root.children.length, 0);
  console.log('PASS tests/gift-settings.test.mjs');
} catch (error) {
  console.error('FAIL tests/gift-settings.test.mjs');
  console.error(error);
  process.exit(1);
}
