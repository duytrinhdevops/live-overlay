import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MODEL_HEIGHTS, MEASURE_EXCLUDE } from './modelSpecs.js';
import { findBone } from './modelUtils.js';

// Danh sách file nạp (tên trong thư viện -> đường dẫn tương đối trong public/models/)
export const MODEL_FILES = {
  knight: 'knight.glb',
  skeleton_minion: 'skeleton_minion.glb',
  skeleton_warrior: 'skeleton_warrior.glb',
  skeleton_rogue: 'skeleton_rogue.glb',
  skeleton_mage: 'skeleton_mage.glb',
  'weapons/skeleton_axe': 'weapons/skeleton_axe.glb',
  'weapons/skeleton_blade': 'weapons/skeleton_blade.glb',
  'weapons/skeleton_crossbow': 'weapons/skeleton_crossbow.glb',
  'weapons/skeleton_staff': 'weapons/skeleton_staff.glb',
  'weapons/skeleton_shield': 'weapons/skeleton_shield.glb',
  // Đợt 5: dao găm (Song Đao), mũi tên + ống tên (Cung) — thiếu file thì Player/đạn dùng mesh dựng bằng code
  'weapons/dagger': 'weapons/dagger.glb',
  'weapons/arrow': 'weapons/arrow.glb',
  'weapons/quiver': 'weapons/quiver.glb'
};

export { findBone };

/**
 * ModelLibrary - kho model đã nạp. API dùng bởi Player/Enemy:
 *   has(name) -> boolean
 *   instantiate(name) -> { root, clips, bones, height }   (mỗi lần gọi = bản sao riêng, skeleton riêng)
 * Geometry & texture CHIA SẺ giữa các instance (SkeletonUtils.clone) -> KHÔNG dispose chúng khi gỡ 1 quái;
 * material muốn tô màu phải clone per-instance (xem Enemy/Player).
 */
export class ModelLibrary {
  constructor() {
    this.entries = new Map(); // name -> { scene, clips, scale, offsetY, height }
  }

  has(name) {
    return this.entries.has(name);
  }

  // Đăng ký 1 gltf đã parse; đo bbox để chuẩn hoá chiều cao + chân chạm y=0
  add(name, gltf) {
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    const target = MODEL_HEIGHTS[name];
    let scale = 1;
    let offsetY = 0;
    let height = 0;
    if (target) {
      // Chỉ đo các mesh thân (bỏ vũ khí / khiên / áo choàng); hình học nguyên bản ở tư thế bind (T-pose)
      const box = new THREE.Box3();
      const tmp = new THREE.Box3();
      scene.traverse((o) => {
        if (!o.isMesh || !o.geometry || MEASURE_EXCLUDE.test(o.name)) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
        box.union(tmp);
      });
      const h = box.max.y - box.min.y;
      if (isFinite(h) && h > 1e-4) {
        scale = target / h;
        offsetY = -box.min.y * scale;
        height = target;
      }
    }
    this.entries.set(name, { scene, clips: gltf.animations || [], scale, offsetY, height });
  }

  instantiate(name) {
    const e = this.entries.get(name);
    if (!e) throw new Error(`Model "${name}" chưa được nạp`);
    const model = cloneSkinned(e.scene);
    model.scale.setScalar(e.scale);
    model.position.y = e.offsetY;
    // Model KayKit nhìn về +Z sẵn (khớp quy ước game) nên không xoay thêm
    const root = new THREE.Group();
    root.add(model);
    const bones = {};
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        if (o.isSkinnedMesh) o.frustumCulled = false; // bbox bind-pose không theo hoạt ảnh -> tránh biến mất
      }
      if (o.isBone) {
        bones[o.name] = o;
        if (o.userData && o.userData.name) bones[o.userData.name] = o;
      }
    });
    return { root, clips: e.clips, bones, height: e.height };
  }
}

// Nạp toàn bộ model song song. Lỗi 1 file -> bỏ qua file đó (nhân vật đó dùng khối hộp), không throw.
export async function loadModels(basePath = ((typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/') + 'models/') {
  const lib = new ModelLibrary();
  const loader = new GLTFLoader();
  await Promise.all(Object.entries(MODEL_FILES).map(async ([name, file]) => {
    try {
      const gltf = await loader.loadAsync(basePath + file);
      lib.add(name, gltf);
    } catch (err) {
      console.warn(`[Model] không tải được ${file}, dùng model khối hộp thay thế:`, err && err.message ? err.message : err);
    }
  }));
  return lib;
}
