import * as THREE from 'three';

const projected = new THREE.Vector3();

export function projectToScreen(camera, x, y, z, width, height, out = {}) {
  projected.set(x, y, z).project(camera);
  const nx = projected.x;
  const ny = projected.y;
  out.x = (nx * 0.5 + 0.5) * width;
  out.y = (-ny * 0.5 + 0.5) * height;
  out.visible = projected.z < 1 && Math.abs(nx) <= 1.1 && Math.abs(ny) <= 1.1;
  return out;
}

export function createLabelLayer(root, { max = 16, document: doc } = {}) {
  const ownerDocument = doc || (root && root.ownerDocument) || globalThis.document;
  const layers = [];

  for (let index = 0; index < max; index += 1) {
    const element = ownerDocument.createElement('div');
    element.className = 'lb';
    element.style.position = 'absolute';
    element.style.transform = 'translate(-50%,-100%)';
    element.style.display = 'none';

    const text = ownerDocument.createElement('div');
    text.className = 'lb__text';
    const sub = ownerDocument.createElement('div');
    sub.className = 'lb__sub';
    element.appendChild(text);
    element.appendChild(sub);
    root.appendChild(element);

    layers.push({
      element,
      text,
      sub,
      textValue: null,
      subValue: null,
      extraClass: '',
      display: 'none',
      left: null,
      top: null,
      opacity: null
    });
  }

  return {
    update(items = []) {
      for (let index = 0; index < layers.length; index += 1) {
        const layer = layers[index];
        const item = items[index];
        if (!item) {
          if (layer.display !== 'none') {
            layer.element.style.display = 'none';
            layer.display = 'none';
          }
          continue;
        }

        const textValue = item.text == null ? '' : String(item.text);
        if (layer.textValue !== textValue) {
          layer.text.textContent = textValue;
          layer.textValue = textValue;
        }

        const subValue = item.sub == null ? '' : String(item.sub);
        if (layer.subValue !== subValue) {
          layer.sub.textContent = subValue;
          layer.subValue = subValue;
        }

        const extraClass = item.className == null ? '' : String(item.className);
        if (layer.extraClass !== extraClass) {
          layer.element.className = extraClass ? `lb ${extraClass}` : 'lb';
          layer.extraClass = extraClass;
        }

        if (layer.display !== '') {
          layer.element.style.display = '';
          layer.display = '';
        }

        if (layer.left !== item.x) {
          layer.element.style.left = `${item.x}px`;
          layer.left = item.x;
        }
        if (layer.top !== item.y) {
          layer.element.style.top = `${item.y}px`;
          layer.top = item.y;
        }

        const opacity = item.opacity == null ? 1 : item.opacity;
        if (layer.opacity !== opacity) {
          layer.element.style.opacity = String(opacity);
          layer.opacity = opacity;
        }
      }
    },
    destroy() {
      for (const layer of layers) {
        if (typeof layer.element.remove === 'function') layer.element.remove();
        else if (root && typeof root.removeChild === 'function') root.removeChild(layer.element);
      }
      layers.length = 0;
    }
  };
}
