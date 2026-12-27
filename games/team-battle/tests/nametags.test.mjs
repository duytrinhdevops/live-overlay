import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { KIND } from '../src/core/config.js';
import { createMatch, assignTeam } from '../src/sim/match.js';
import { createWorld, spawnUnit } from '../src/sim/world.js';
import {
  createNameTags,
  projectToPercent,
  truncateName,
} from '../src/render/nametags.js';

function makeClassList() {
  const classes = new Set();
  return {
    add(...names) {
      for (const name of names) classes.add(name);
    },
    remove(...names) {
      for (const name of names) classes.delete(name);
    },
    contains(name) {
      return classes.has(name);
    },
  };
}

function makeElement(tagName) {
  const el = {
    tagName,
    style: {},
    classList: makeClassList(),
    children: [],
    textContent: '',
    offsetWidth: 0,
    parentNode: null,
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    removeChild(child) {
      const index = this.children.indexOf(child);
      if (index >= 0) this.children.splice(index, 1);
      child.parentNode = null;
    },
  };
  return el;
}

function makeDocument() {
  return { createElement: (tagName) => makeElement(tagName) };
}

function makeRoot(doc) {
  return {
    ownerDocument: doc,
    children: [],
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    removeChild(child) {
      const index = this.children.indexOf(child);
      if (index >= 0) this.children.splice(index, 1);
      child.parentNode = null;
    },
  };
}

function makeCamera() {
  const camera = new THREE.PerspectiveCamera(60, 9 / 16, 0.1, 500);
  camera.position.set(0, 12, 24);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

function findLayer(root) {
  return root.children.find((child) => child.classList.contains('nt-layer'));
}

function byClass(layer, name) {
  return layer.children.filter((child) => child.classList.contains(name));
}

try {
  // truncateName: không phải chuỗi trả chuỗi rỗng; cắt theo ký tự và thêm dấu ba chấm.
  {
    assert.equal(truncateName(null), '');
    assert.equal(truncateName(undefined), '');
    assert.equal(truncateName(123), '');
    assert.equal(truncateName({}), '');
    assert.equal(truncateName('Heo Ngoan'), 'Heo Ngoan');
    assert.equal(truncateName('123456789012'), '123456789012');
    assert.equal(truncateName('1234567890123'), '123456789012…');
    assert.equal(truncateName('abcdef', 3), 'abc…');
    assert.equal(truncateName('😀😀😀', 2), '😀😀…');
  }

  // projectToPercent: điểm trước camera nằm trong khung, điểm sau lưng bị ẩn.
  {
    const camera = new THREE.PerspectiveCamera(60, 9 / 16, 0.1, 500);
    camera.position.set(0, 0, 10);
    camera.lookAt(0, 0, 0);
    const center = projectToPercent(camera, 0, 0, 0);
    assert.equal(center.visible, true);
    assert.ok(center.left > 0 && center.left < 100);
    assert.ok(center.top > 0 && center.top < 100);
    const behind = projectToPercent(camera, 0, 0, 20);
    assert.equal(behind.visible, false);
    const offside = projectToPercent(camera, 1000, 0, 0);
    assert.equal(offside.visible, false);
  }

  // update: chỉ khổng lồ/tướng có chủ và có trong match mới hiện nhãn.
  {
    const doc = makeDocument();
    const root = makeRoot(doc);
    const camera = makeCamera();
    const nametags = createNameTags(root, camera);
    const layer = findLayer(root);
    assert.ok(layer);
    assert.equal(layer.style.position, 'absolute');
    assert.equal(layer.style.pointerEvents, 'none');
    assert.equal(byClass(layer, 'nt-tag').length, 24);
    assert.equal(byClass(layer, 'nt-pop').length, 14);

    const world = createWorld(3);
    const match = createMatch();
    assignTeam(match, 'u1', 'Heo Ngoan', 0);
    const giant = spawnUnit(world, 0, KIND.GIANT, 'u1');
    const soldier = spawnUnit(world, 0, KIND.SOLDIER, 'u1');
    assert.ok(giant >= 0 && soldier >= 0);
    world.x[giant] = 0;
    world.z[giant] = 5;
    world.x[soldier] = 0;
    world.z[soldier] = 5;

    nametags.update(world, match);
    const tags = byClass(layer, 'nt-tag');
    const visible = tags.filter((tag) => tag.style.display !== 'none');
    assert.equal(visible.length, 1);
    assert.equal(visible[0].textContent, 'Heo Ngoan');
    assert.equal(visible[0].classList.contains('nt-tag--red'), true);
    assert.ok(parseFloat(visible[0].style.left) > 0);
    assert.ok(parseFloat(visible[0].style.top) > 0);
    assert.equal(tags.filter((tag) => tag.textContent === 'Heo Ngoan').length, 1);

    // Nhãn số: chỉ nhận popup, nội dung giữ nguyên chuỗi đánh dấu.
    nametags.consume([
      { type: 'popup', x: 0, z: 5, team: 1, text: '<b>+5</b>', nick: '<b>Bo</b>' },
      { type: 'hit', x: 0, z: 5, team: 0 },
    ]);
    const pops = byClass(layer, 'nt-pop');
    const active = pops.filter((pop) => pop.classList.contains('nt-pop--go'));
    assert.equal(active.length, 1);
    assert.equal(active[0].children[0].textContent, '<b>Bo</b>');
    assert.equal(active[0].children[1].textContent, '<b>+5</b>');
    assert.equal(typeof active[0].children[0].textContent, 'string');
    assert.equal(active[0].children[0].children.length, 0);
    assert.equal(active[0].classList.contains('nt-pop--blue'), true);

    nametags.destroy();
    assert.equal(root.children.includes(layer), false);
  }

  // consume 20 popup cùng lúc: không lỗi, tối đa 14 nhãn được dùng.
  {
    const doc = makeDocument();
    const root = makeRoot(doc);
    const nametags = createNameTags(root, makeCamera(), { now: () => 0 });
    const layer = findLayer(root);
    const batch = Array.from({ length: 20 }, (_, i) => ({
      type: 'popup',
      x: (i % 5) - 2,
      z: 5,
      team: i % 2,
      text: `+${i + 1}`,
      nick: `Người ${i + 1}`,
    }));
    nametags.consume(batch);
    const active = byClass(layer, 'nt-pop')
      .filter((pop) => pop.classList.contains('nt-pop--go'));
    assert.equal(active.length, 14);
    const texts = active.map((pop) => pop.children[1].textContent);
    assert.equal(texts.includes('+1'), true);
    assert.equal(texts.includes('+14'), true);
    assert.equal(texts.includes('+15'), false);
  }

  // Nhãn số quá hạn được ẩn/trả về hồ ở lần update kế tiếp.
  {
    let now = 100;
    const doc = makeDocument();
    const root = makeRoot(doc);
    const camera = makeCamera();
    const nametags = createNameTags(root, camera, { now: () => now });
    const layer = findLayer(root);
    const world = createWorld(1);
    const match = createMatch();
    nametags.consume([
      { type: 'popup', x: 0, z: 5, team: 0, text: '+5', nick: 'Bo' },
    ]);
    assert.equal(
      byClass(layer, 'nt-pop').filter((pop) => pop.classList.contains('nt-pop--go')).length,
      1,
    );
    now += 1301;
    nametags.update(world, match);
    assert.equal(
      byClass(layer, 'nt-pop').filter((pop) => pop.classList.contains('nt-pop--go')).length,
      0,
    );
    nametags.consume([
      { type: 'popup', x: 0, z: 5, team: 1, text: '+9', nick: 'An' },
    ]);
    const active = byClass(layer, 'nt-pop')
      .filter((pop) => pop.classList.contains('nt-pop--go'));
    assert.equal(active.length, 1);
    assert.equal(active[0].children[1].textContent, '+9');
  }

  // Không dùng API chèn đánh dấu HTML.
  {
    const source = readFileSync(new URL('../src/render/nametags.js', import.meta.url), 'utf8');
    assert.equal(source.includes('innerHTML'), false);
    assert.equal(source.includes('insertAdjacentHTML'), false);
  }

  // 3 khổng lồ cùng toạ độ: chỉ giữ nhãn của khổng lồ xuất hiện muộn nhất.
  {
    const doc = makeDocument();
    const root = makeRoot(doc);
    const camera = makeCamera();
    const nametags = createNameTags(root, camera);
    const layer = findLayer(root);
    const world = createWorld(11);
    const match = createMatch();
    assignTeam(match, 'g1', 'G1', 0);
    assignTeam(match, 'g2', 'G2', 0);
    assignTeam(match, 'g3', 'G3', 0);
    const first = spawnUnit(world, 0, KIND.GIANT, 'g1');
    const second = spawnUnit(world, 0, KIND.GIANT, 'g2');
    const third = spawnUnit(world, 0, KIND.GIANT, 'g3');
    assert.ok(first >= 0 && second >= 0 && third >= 0);
    world.x[first] = 0;
    world.z[first] = 0;
    world.spawnAt[first] = 1;
    world.x[second] = 0;
    world.z[second] = 0;
    world.spawnAt[second] = 2;
    world.x[third] = 0;
    world.z[third] = 0;
    world.spawnAt[third] = 3;

    nametags.update(world, match);
    const visible = byClass(layer, 'nt-tag')
      .filter((tag) => tag.style.display !== 'none');
    assert.equal(visible.length, 1);
    assert.equal(visible[0].textContent, 'G3');
  }

  // 3 khổng lồ cách xa nhau: cả 3 nhãn đều được giữ.
  {
    const doc = makeDocument();
    const root = makeRoot(doc);
    const camera = makeCamera();
    const nametags = createNameTags(root, camera);
    const layer = findLayer(root);
    const world = createWorld(21);
    const match = createMatch();
    assignTeam(match, 'g1', 'G1', 0);
    assignTeam(match, 'g2', 'G2', 0);
    assignTeam(match, 'g3', 'G3', 0);
    const first = spawnUnit(world, 0, KIND.GIANT, 'g1');
    const second = spawnUnit(world, 0, KIND.GIANT, 'g2');
    const third = spawnUnit(world, 0, KIND.GIANT, 'g3');
    assert.ok(first >= 0 && second >= 0 && third >= 0);
    world.x[first] = -6;
    world.z[first] = -4;
    world.spawnAt[first] = 1;
    world.x[second] = 0;
    world.z[second] = 0;
    world.spawnAt[second] = 2;
    world.x[third] = 6;
    world.z[third] = 4;
    world.spawnAt[third] = 3;

    nametags.update(world, match);
    const visible = byClass(layer, 'nt-tag')
      .filter((tag) => tag.style.display !== 'none');
    assert.equal(visible.length, 3);
  }

  // 12 tướng rải rộng không chồng: tối đa 10 nhãn được hiển thị.
  {
    const doc = makeDocument();
    const root = makeRoot(doc);
    const camera = makeCamera();
    const nametags = createNameTags(root, camera);
    const layer = findLayer(root);
    const world = createWorld(31);
    const match = createMatch();
    assignTeam(match, 'hero', 'H', 0);
    const xs = [-6, -2, 2, 6];
    const zs = [6, 2, -2];
    let order = 1;
    for (let row = 0; row < zs.length; row += 1) {
      for (let col = 0; col < xs.length; col += 1) {
        const unit = spawnUnit(world, 0, KIND.HERO, 'hero');
        assert.ok(unit >= 0);
        world.x[unit] = xs[col];
        world.z[unit] = zs[row];
        world.spawnAt[unit] = order;
        order += 1;
      }
    }

    nametags.update(world, match);
    const visible = byClass(layer, 'nt-tag')
      .filter((tag) => tag.style.display !== 'none');
    assert.equal(visible.length, 10);
  }

  // Khổng lồ và tướng chồng nhau: ưu tiên khổng lồ dù tướng mới hơn.
  {
    const doc = makeDocument();
    const root = makeRoot(doc);
    const camera = makeCamera();
    const nametags = createNameTags(root, camera);
    const layer = findLayer(root);
    const world = createWorld(41);
    const match = createMatch();
    assignTeam(match, 'g', 'Giant', 0);
    assignTeam(match, 'h', 'Hero', 0);
    const giant = spawnUnit(world, 0, KIND.GIANT, 'g');
    const hero = spawnUnit(world, 0, KIND.HERO, 'h');
    assert.ok(giant >= 0 && hero >= 0);
    world.x[giant] = 0;
    world.z[giant] = 0;
    world.spawnAt[giant] = 1;
    world.x[hero] = 0;
    world.z[hero] = -4;
    world.spawnAt[hero] = 2;

    nametags.update(world, match);
    const visible = byClass(layer, 'nt-tag')
      .filter((tag) => tag.style.display !== 'none');
    assert.equal(visible.length, 1);
    assert.equal(visible[0].textContent, 'Giant');
  }

  console.log('PASS nametags.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
