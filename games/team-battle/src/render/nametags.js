import * as THREE from 'three';
import { KIND } from '../core/config.js';

const TAG_POOL_SIZE = 24;
const MAX_VISIBLE_TAGS = 10;
const TAG_BOX_PAD = 0.4;
const TAG_BOX_HEIGHT = 3.2;
const TAG_BOX_WIDTH = 2.2;
const TAG_BOX_CHAR_WIDTH = 1.15;
const POP_POOL_SIZE = 14;
const POP_LIFETIME_MS = 1300;
const POP_HEIGHT = 1.2;
const ELLIPSIS = '…';

function fillProjection(ndc, out) {
  out.left = (ndc.x * 0.5 + 0.5) * 100;
  out.top = (-ndc.y * 0.5 + 0.5) * 100;
  out.visible = ndc.z >= -1 && ndc.z <= 1
    && ndc.x >= -1.1 && ndc.x <= 1.1
    && ndc.y >= -1.1 && ndc.y <= 1.1;
  return out;
}

function projectInto(camera, x, y, z, vector, out) {
  vector.set(x, y, z).project(camera);
  return fillProjection(vector, out);
}

export function truncateName(name, max = 12) {
  if (typeof name !== 'string') return '';
  const limit = Number.isFinite(max) ? Math.max(0, Math.floor(max)) : 12;
  let count = 0;
  for (let i = 0; i < name.length; i += 1) {
    if (count === limit) return `${name.slice(0, i)}${ELLIPSIS}`;
    const code = name.charCodeAt(i);
    const next = i + 1 < name.length ? name.charCodeAt(i + 1) : 0;
    if (code >= 0xD800 && code <= 0xDBFF && next >= 0xDC00 && next <= 0xDFFF) {
      i += 1; // Không cắt đôi cặp surrogate khi tên có emoji.
    }
    count += 1;
  }
  return name;
}

export function projectToPercent(camera, x, y, z) {
  camera.updateMatrixWorld();
  const vector = new THREE.Vector3(x, y, z).project(camera);
  return fillProjection(vector, { left: 0, top: 0, visible: false });
}

export function createNameTags(root, camera, options = {}) {
  if (!root) throw new Error('createNameTags cần phần tử gốc');
  const doc = options.document || root.ownerDocument;
  const clock = typeof options.now === 'function'
    ? options.now
    : () => (typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now());

  const layer = doc.createElement('div');
  layer.classList.add('nt-layer');
  layer.style.position = 'absolute';
  layer.style.inset = '0';
  layer.style.pointerEvents = 'none';
  layer.style.overflow = 'hidden';
  root.appendChild(layer);

  const tags = [];
  for (let i = 0; i < TAG_POOL_SIZE; i += 1) {
    const el = doc.createElement('div');
    el.classList.add('nt-tag');
    el.style.display = 'none';
    layer.appendChild(el);
    tags.push({
      el,
      used: false,
      active: false,
      team: -1,
      name: undefined,
      text: '',
      display: 'none',
      left: NaN,
      top: NaN,
    });
  }

  const pops = [];
  for (let i = 0; i < POP_POOL_SIZE; i += 1) {
    const el = doc.createElement('div');
    el.classList.add('nt-pop');
    const nickEl = doc.createElement('span');
    nickEl.classList.add('nt-pop__nick');
    const textEl = doc.createElement('span');
    textEl.classList.add('nt-pop__text');
    el.appendChild(nickEl);
    el.appendChild(textEl);
    layer.appendChild(el);
    pops.push({
      el,
      nickEl,
      textEl,
      busy: false,
      until: 0,
      team: -1,
      nick: '',
      text: '',
      left: NaN,
      top: NaN,
    });
  }

  const vector = new THREE.Vector3();
  const projection = { left: 0, top: 0, visible: false };
  const candidateOrder = new Int32Array(TAG_POOL_SIZE);
  const boxes = [];
  for (let i = 0; i < TAG_POOL_SIZE; i += 1) {
    boxes.push({ left: 0, right: 0, bottom: 0, top: 0 });
  }
  let destroyed = false;

  function releaseExpired(now) {
    for (let i = 0; i < pops.length; i += 1) {
      const pop = pops[i];
      if (!pop.busy || pop.until > now) continue;
      pop.busy = false;
      pop.el.classList.remove('nt-pop--go');
    }
  }

  function setTeamClass(el, prefix, team, current) {
    if (current === team) return current;
    if (team === 1) {
      el.classList.remove(`${prefix}--red`);
      el.classList.add(`${prefix}--blue`);
    } else {
      el.classList.remove(`${prefix}--blue`);
      el.classList.add(`${prefix}--red`);
    }
    return team;
  }

  function update(world, match) {
    if (destroyed) return;
    releaseExpired(clock());
    camera.updateMatrixWorld();

    for (let i = 0; i < tags.length; i += 1) {
      tags[i].used = false;
    }

    const players = match && match.players && typeof match.players.get === 'function'
      ? match.players
      : null;
    const cap = world && world.alive ? world.cap : 0;
    let candidateCount = 0;

    for (let i = 0; i < cap; i += 1) {
      if (!world.alive[i]) continue;
      const kind = world.kind[i];
      if (kind !== KIND.GIANT && kind !== KIND.HERO) continue;
      const owner = world.owner[i];
      if (owner == null) continue;
      const player = players ? players.get(owner) : null;
      if (!player) continue;
      if (candidateCount >= TAG_POOL_SIZE) break;
      candidateOrder[candidateCount] = i;
      candidateCount += 1;
    }

    const spawnAt = world && world.spawnAt ? world.spawnAt : null;
    for (let i = 1; i < candidateCount; i += 1) {
      const current = candidateOrder[i];
      const currentKind = world.kind[current];
      const currentSpawn = spawnAt ? spawnAt[current] : current;
      let j = i - 1;
      while (j >= 0) {
        const previous = candidateOrder[j];
        const previousKind = world.kind[previous];
        const previousSpawn = spawnAt ? spawnAt[previous] : previous;
        const currentFirst = currentKind < previousKind
          || (currentKind === previousKind && currentSpawn > previousSpawn);
        if (!currentFirst) break;
        candidateOrder[j + 1] = previous;
        j -= 1;
      }
      candidateOrder[j + 1] = current;
    }

    let nextTag = 0;
    let placedCount = 0;
    for (let i = 0; i < candidateCount; i += 1) {
      if (nextTag >= MAX_VISIBLE_TAGS || nextTag >= tags.length) break;
      const worldIndex = candidateOrder[i];
      const player = players ? players.get(world.owner[worldIndex]) : null;
      if (!player) continue;

      const kind = world.kind[worldIndex];
      const height = kind === KIND.GIANT ? 3.6 : 2.2;
      projectInto(camera, world.x[worldIndex], height, world.z[worldIndex], vector, projection);
      if (!projection.visible) continue;

      const text = truncateName(player.nickname);
      const width = TAG_BOX_WIDTH + TAG_BOX_CHAR_WIDTH * text.length;
      const left = projection.left - width / 2;
      const right = projection.left + width / 2;
      const bottom = projection.top - TAG_BOX_HEIGHT;
      const top = projection.top;

      let overlaps = false;
      for (let j = 0; j < placedCount; j += 1) {
        const box = boxes[j];
        if (
          left - TAG_BOX_PAD < box.right
          && right + TAG_BOX_PAD > box.left
          && top + TAG_BOX_PAD > box.bottom
          && bottom - TAG_BOX_PAD < box.top
        ) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      const box = boxes[placedCount];
      box.left = left;
      box.right = right;
      box.bottom = bottom;
      box.top = top;
      placedCount += 1;

      const tag = tags[nextTag];
      nextTag += 1;
      tag.used = true;
      tag.active = true;

      const team = world.team[worldIndex] === 1 ? 1 : 0;
      tag.team = setTeamClass(tag.el, 'nt-tag', team, tag.team);

      if (player.nickname !== tag.name) {
        tag.name = player.nickname;
        if (text !== tag.text) {
          tag.el.textContent = text;
          tag.text = text;
        }
      }

      if (projection.left !== tag.left || projection.top !== tag.top) {
        tag.el.style.left = `${projection.left}%`;
        tag.el.style.top = `${projection.top}%`;
        tag.left = projection.left;
        tag.top = projection.top;
      }
      const display = '';
      if (display !== tag.display) {
        tag.el.style.display = display;
        tag.display = display;
      }
    }

    for (let i = 0; i < tags.length; i += 1) {
      const tag = tags[i];
      if (tag.used || !tag.active) continue;
      tag.active = false;
      tag.display = 'none';
      tag.name = undefined;
      tag.text = '';
      tag.team = -1;
      tag.el.style.display = 'none';
      tag.el.textContent = '';
      tag.el.classList.remove('nt-tag--red');
      tag.el.classList.remove('nt-tag--blue');
    }
  }

  function consume(list) {
    if (destroyed) return;
    const now = clock();
    releaseExpired(now);
    if (!Array.isArray(list) || list.length === 0) return;
    camera.updateMatrixWorld();

    for (let i = 0; i < list.length; i += 1) {
      const fx = list[i];
      if (!fx || fx.type !== 'popup') continue;

      let pop = null;
      for (let j = 0; j < pops.length; j += 1) {
        if (!pops[j].busy) {
          pop = pops[j];
          break;
        }
      }
      if (!pop) break;

      const team = fx.team === 1 ? 1 : 0;
      pop.team = setTeamClass(pop.el, 'nt-pop', team, pop.team);

      const nick = truncateName(fx.nick);
      if (nick !== pop.nick) {
        pop.nickEl.textContent = nick;
        pop.nick = nick;
      }
      const text = fx.text == null ? '' : String(fx.text);
      if (text !== pop.text) {
        pop.textEl.textContent = text;
        pop.text = text;
      }

      projectInto(camera, fx.x, POP_HEIGHT, fx.z, vector, projection);
      if (projection.left !== pop.left || projection.top !== pop.top) {
        pop.el.style.left = `${projection.left}%`;
        pop.el.style.top = `${projection.top}%`;
        pop.left = projection.left;
        pop.top = projection.top;
      }

      pop.el.classList.remove('nt-pop--go');
      void pop.el.offsetWidth; // Buộc trình duyệt chạy lại animation CSS khi tái dùng nhãn.
      pop.el.classList.add('nt-pop--go');
      pop.busy = true;
      pop.until = now + POP_LIFETIME_MS;
    }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (layer.parentNode && typeof layer.parentNode.removeChild === 'function') {
      layer.parentNode.removeChild(layer);
    } else if (typeof layer.remove === 'function') {
      layer.remove();
    } else if (root && typeof root.removeChild === 'function') {
      try {
        root.removeChild(layer);
      } catch (error) {
        // Đã gỡ khỏi cây DOM.
      }
    } else if (root && Array.isArray(root.children)) {
      const index = root.children.indexOf(layer);
      if (index >= 0) root.children.splice(index, 1);
    }
  }

  return { consume, update, destroy };
}
