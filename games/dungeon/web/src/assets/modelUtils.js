import * as THREE from 'three';

// three.js bỏ ký tự . [ ] : / khỏi tên node khi nạp glTF ("handslot.r" -> "handslotr")
const sanitize = (name) => THREE.PropertyBinding.sanitizeNodeName(name);

// Tìm xương/node theo tên gốc ("handslot.r") hoặc tên đã làm sạch ("handslotr")
export function findBone(root, name) {
  if (!root || !name) return null;
  const clean = sanitize(name);
  let found = null;
  root.traverse((o) => {
    if (found) return;
    if (o.name === name || o.name === clean || (o.userData && o.userData.name === name)) found = o;
  });
  return found;
}


// Clone material per-instance để tô màu / nhấp nháy mà không ảnh hưởng instance khác.
// Mỗi material gốc -> 1 bản clone dùng chung trong instance (giữ nguyên cách chia sẻ). `skip(mesh)` true -> bỏ qua mesh đó.
// Trả về danh sách clone (chủ sở hữu phải dispose chúng; texture/geometry KHÔNG thuộc về instance).
export function cloneInstanceMaterials(root, skip = null) {
  const map = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.material || (skip && skip(o))) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const cloned = list.map((m) => {
      if (!map.has(m)) map.set(m, m.clone());
      return map.get(m);
    });
    o.material = Array.isArray(o.material) ? cloned : cloned[0];
  });
  return [...map.values()];
}
