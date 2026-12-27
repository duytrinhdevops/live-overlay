import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createLabelLayer, projectToScreen } from '../labels.js';

class FakeClassList {
  constructor(element) {
    this.element = element;
  }

  _names() {
    return this.element.className.split(/\s+/).filter(Boolean);
  }

  add(...tokens) {
    const names = this._names();
    for (const token of tokens) {
      if (token && !names.includes(token)) names.push(token);
    }
    this.element.className = names.join(' ');
  }

  remove(...tokens) {
    const next = this._names().filter((name) => !tokens.includes(name));
    this.element.className = next.join(' ');
  }

  contains(token) {
    return this._names().includes(token);
  }

  toggle(token, force) {
    if (force === undefined) {
      if (this.contains(token)) {
        this.remove(token);
        return false;
      }
      this.add(token);
      return true;
    }
    if (force) {
      this.add(token);
      return true;
    }
    this.remove(token);
    return false;
  }
}

function createStyle() {
  const style = { writes: {} };
  for (const property of ['position', 'transform', 'display', 'left', 'top', 'opacity']) {
    let current = '';
    Object.defineProperty(style, property, {
      enumerable: true,
      configurable: true,
      get() {
        return current;
      },
      set(value) {
        const next = String(value);
        if (next !== current) {
          current = next;
          style.writes[property] = (style.writes[property] || 0) + 1;
        }
      }
    });
  }
  return style;
}

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = String(tagName).toUpperCase();
    this.ownerDocument = ownerDocument || null;
    this.children = [];
    this.parentNode = null;
    this.style = createStyle();
    this.dataset = {};
    this.attributes = new Map();
    this._listeners = new Map();
    this._className = '';
    this._textContent = '';
    this.classNameWrites = 0;
    this.textWrites = 0;
    this.classList = new FakeClassList(this);
  }

  get className() {
    return this._className;
  }

  set className(value) {
    const next = String(value);
    if (next !== this._className) {
      this._className = next;
      this.classNameWrites += 1;
    }
  }

  get textContent() {
    return this._textContent;
  }

  set textContent(value) {
    const next = String(value);
    if (next !== this._textContent) {
      this._textContent = next;
      this.textWrites += 1;
    }
  }

  setAttribute(name, value) {
    const text = String(value);
    this.attributes.set(name, text);
    if (name === 'class') this.className = text;
  }

  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index === -1) throw new Error('Node is not a child');
    this.children.splice(index, 1);
    child.parentNode = null;
    return child;
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }

  replaceChildren(...children) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    for (const child of children) this.appendChild(child);
  }

  addEventListener(type, listener) {
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type).add(listener);
  }

  removeEventListener(type, listener) {
    const listeners = this._listeners.get(type);
    if (listeners) listeners.delete(listener);
  }

  dispatch(type, event = {}) {
    const dispatched = {
      type,
      target: this,
      currentTarget: this,
      preventDefault() {},
      stopPropagation() {},
      ...event
    };
    const listeners = this._listeners.get(type);
    if (listeners) {
      for (const listener of [...listeners]) listener(dispatched);
    }
    return dispatched;
  }
}

class FakeDocument {
  constructor() {
    this.body = new FakeElement('body', this);
    this._listeners = new Map();
  }

  createElement(tagName) {
    return new FakeElement(tagName, this);
  }

  createElementNS(_namespace, tagName) {
    return new FakeElement(tagName, this);
  }

  addEventListener(type, listener) {
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type).add(listener);
  }

  removeEventListener(type, listener) {
    const listeners = this._listeners.get(type);
    if (listeners) listeners.delete(listener);
  }
}

function snapshotWrites(elements) {
  return elements.map((element) => ({
    className: element.classNameWrites,
    text: element.textWrites,
    style: { ...element.style.writes }
  }));
}

try {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);

  const out = { x: -1, y: -1, visible: false };
  const projected = projectToScreen(camera, 0, 0, 0, 1280, 720, out);
  assert.equal(projected, out, 'projectToScreen phải trả lại chính out');
  assert.equal(projected.visible, true);
  assert.ok(Math.abs(projected.x - 640) < 0.001, 'điểm trước camera phải gần giữa màn hình theo x');
  assert.ok(Math.abs(projected.y - 360) < 0.001, 'điểm trước camera phải gần giữa màn hình theo y');

  const behind = projectToScreen(camera, 0, 0, 20, 1280, 720, { x: 0, y: 0, visible: true });
  assert.equal(behind.visible, false, 'điểm sau lưng camera phải bị ẩn');

  const view = new FakeDocument();
  const root = view.body;
  const layer = createLabelLayer(root, { max: 3, document: view });

  assert.equal(root.children.length, 3, 'createLabelLayer phải dựng sẵn max phần tử');
  for (const element of root.children) {
    assert.ok(element.classList.contains('lb'));
    assert.equal(element.style.position, 'absolute');
    assert.equal(element.style.transform, 'translate(-50%,-100%)');
    assert.equal(element.style.display, 'none');
    assert.equal(element.children.length, 2);
    assert.ok(element.children[0].classList.contains('lb__text'));
    assert.ok(element.children[1].classList.contains('lb__sub'));
  }

  const items = [
    { id: 'a', x: 100, y: 200, text: 'Một', sub: 'Con', className: 'lb--leader', opacity: 0.5 },
    { id: 'b', x: 300, y: 400, text: 'Hai' },
    { id: 'c', x: 500, y: 600, text: 'Ba', sub: 'Út' },
    { id: 'd', x: 700, y: 800, text: 'Bốn' }
  ];
  layer.update(items);

  assert.equal(root.children.length, 3, 'không được tạo thêm phần tử vượt max');
  const [first, second, third] = root.children;
  assert.equal(first.children[0].textContent, 'Một');
  assert.equal(first.children[1].textContent, 'Con');
  assert.equal(first.style.left, '100px');
  assert.equal(first.style.top, '200px');
  assert.equal(first.style.opacity, '0.5');
  assert.notEqual(first.style.display, 'none');
  assert.ok(first.classList.contains('lb'));
  assert.ok(first.classList.contains('lb--leader'), 'className phải được thêm vào lớp');
  assert.equal(second.children[0].textContent, 'Hai');
  assert.equal(second.children[1].textContent, '');
  assert.equal(second.style.left, '300px');
  assert.equal(second.style.top, '400px');
  assert.equal(second.style.opacity, '1');
  assert.equal(second.className, 'lb');
  assert.notEqual(second.style.display, 'none');
  assert.equal(third.children[0].textContent, 'Ba');
  assert.equal(third.children[1].textContent, 'Út');
  assert.notEqual(third.style.display, 'none');
  assert.equal(root.children.some((element) => element.children[0].textContent === 'Bốn'), false);

  layer.update([{ id: 'b', x: 320, y: 420, text: 'Hai mới' }]);
  assert.equal(root.children.length, 3, 'update không được tạo thêm phần tử');
  assert.equal(root.children[0], first, 'phần tử phải được tái sử dụng');
  assert.equal(first.children[0].textContent, 'Hai mới');
  assert.equal(first.children[1].textContent, '');
  assert.equal(first.style.left, '320px');
  assert.equal(first.style.top, '420px');
  assert.equal(first.className, 'lb', 'lớp tuỳ chọn cũ phải được gỡ, vẫn giữ lb');
  assert.equal(first.style.opacity, '1');
  assert.notEqual(first.style.display, 'none');
  assert.equal(second.style.display, 'none');
  assert.equal(third.style.display, 'none');

  layer.update([{ id: 'a', x: 10, y: 20, text: 'Một lần nữa' }, { id: 'b', x: 30, y: 40, text: 'Hai' }]);
  const steadyItems = [{ id: 'a', x: 10, y: 20, text: 'Một lần nữa' }, { id: 'b', x: 30, y: 40, text: 'Hai' }];
  const beforeWrites = snapshotWrites(root.children);
  layer.update(steadyItems);
  assert.deepEqual(snapshotWrites(root.children), beforeWrites, 'giá trị không đổi thì không ghi lại DOM');
  assert.equal(root.children.length, 3);
  assert.notEqual(first.style.display, 'none');
  assert.notEqual(second.style.display, 'none');
  assert.equal(third.style.display, 'none');

  for (let round = 0; round < 5; round += 1) layer.update(steadyItems);
  assert.equal(root.children.length, 3, 'nhiều lần update vẫn không thêm phần tử con');

  layer.update([]);
  assert.equal(root.children.length, 3);
  for (const element of root.children) assert.equal(element.style.display, 'none');

  layer.destroy();
  assert.equal(root.children.length, 0, 'destroy phải gỡ toàn bộ phần tử');
  layer.destroy();
  assert.equal(root.children.length, 0);

  console.log('PASS: labels.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
