import * as THREE from 'three';
import { getSoftGlowTexture, getRuneCircleTexture } from './ProceduralTextures.js';

// Giới hạn số hạt để chống bão quà làm tụt FPS
const MAX_PARTICLES = 700;

// Hình khối DÙNG CHUNG cho mọi hạt (kích thước đổi bằng mesh.scale) — trước đây mỗi hạt tạo geometry mới
// rồi dispose -> nạp lại bộ đệm lên GPU + dọn rác liên tục -> khựng hình khi bão quà
const SHARED_GEO = {
  sphere: new THREE.OctahedronGeometry(0.95, 0),
  box: new THREE.BoxGeometry(1, 1, 1),
  ring: new THREE.RingGeometry(0.28, 0.74, 28),
  coin: new THREE.CylinderGeometry(0.12, 0.12, 0.032, 10)
};

function makeCoinMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0xffd700,
    metalness: 0.88,
    roughness: 0.18,
    emissive: 0xffaa00,
    emissiveIntensity: 0.48
  });
}

function makeShockMaterial() {
  const runeTex = getRuneCircleTexture('#ffdd33');
  return new THREE.MeshBasicMaterial({
    color: 0xffdd33,
    map: runeTex || null,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
}

/**
 * ParticleSystem - Quản lý tất cả hiệu ứng hạt trong game:
 * Đốm lửa đuốc, tàn tro, vệt kiếm chém, tia lửa va chạm, nổ tung đồng xu vàng, bụi hầm ngục.
 */
export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.ambientDust = null;
    // Pool mesh đã hết hạn theo loại để dùng lại (không tạo/huỷ mesh + material mỗi hạt)
    this.pool = { hit: [], shockwave: [], flame: [], torch: [], coin: [] };
    this.initAmbientDust();
  }

  // Lấy mesh từ pool (hoặc tạo mới lần đầu). makeMat chỉ gọi khi pool rỗng.
  acquire(type, geo, makeMat) {
    const list = this.pool[type];
    let mesh = list && list.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(geo, makeMat());
    }
    mesh.visible = true;
    mesh.scale.set(1, 1, 1);
    mesh.rotation.set(0, 0, 0);
    return mesh;
  }

  // Trả mesh về pool thay vì dispose
  release(p) {
    this.scene.remove(p.mesh);
    const list = this.pool[p.type];
    if (list && list.length < MAX_PARTICLES) list.push(p.mesh);
    else p.mesh.material.dispose(); // geometry dùng chung: KHÔNG dispose
  }

  // Tạo sẵn mesh cho pool + để renderer biên dịch shader các loại hạt trước khi vào trận
  prewarm(perType = 40) {
    const made = [];
    for (let i = 0; i < perType; i++) {
      made.push({ type: 'hit', mesh: this.acquire('hit', SHARED_GEO.sphere, () => new THREE.MeshBasicMaterial({ transparent: true })) });
      made.push({ type: 'flame', mesh: this.acquire('flame', SHARED_GEO.box, () => new THREE.MeshBasicMaterial({ transparent: true })) });
      made.push({ type: 'torch', mesh: this.acquire('torch', SHARED_GEO.box, () => new THREE.MeshBasicMaterial({ transparent: true })) });
      made.push({ type: 'coin', mesh: this.acquire('coin', SHARED_GEO.coin, makeCoinMaterial) });
    }
    for (let i = 0; i < 6; i++) {
      made.push({ type: 'shockwave', mesh: this.acquire('shockwave', SHARED_GEO.ring, makeShockMaterial) });
    }
    for (const p of made) this.release(p);
    return made.map((p) => p.mesh);
  }

  // Bụi phép thuật & đom đóm lơ lửng trong hầm ngục (Tạo không khí huyền ảo)
  initAmbientDust() {
    const count = 280;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 60;
      positions[i * 3 + 1] = Math.random() * 8 + 0.4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const glowTex = getSoftGlowTexture();
    const material = new THREE.PointsMaterial({
      color: 0xffe8aa,
      map: glowTex || null,
      size: glowTex ? 0.28 : 0.12,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.ambientDust = new THREE.Points(geometry, material);
    this.scene.add(this.ambientDust);
  }

  // Tạo tia lửa va chạm khi chém trúng quái
  spawnHitSparks(pos, color = 0xffaa22, count = 14) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) return;
      const mesh = this.acquire('hit', SHARED_GEO.sphere, () => new THREE.MeshBasicMaterial({ transparent: true }));
      mesh.scale.setScalar(0.06 + Math.random() * 0.04);
      mesh.material.color.setHex(color);
      mesh.material.opacity = 1.0;
      mesh.position.copy(pos);
      mesh.position.y += 0.5;

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 3.5;
      const velocity = new THREE.Vector3(
        Math.cos(angle) * speed,
        Math.random() * 4 + 1.5,
        Math.sin(angle) * speed
      );

      this.scene.add(mesh);
      this.particles.push({
        mesh,
        velocity,
        gravity: -12,
        life: 0.35 + Math.random() * 0.2,
        maxLife: 0.5,
        type: 'hit'
      });
    }
  }

  // Tạo sóng chấn động sấm sét vàng kim khi búa đập xuống đất
  spawnHammerShockwave(pos) {
    if (this.particles.length >= MAX_PARTICLES) return;
    const mesh = this.acquire('shockwave', SHARED_GEO.ring, makeShockMaterial);
    mesh.material.opacity = 0.9;
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(pos);
    mesh.position.y = 0.05;
    this.scene.add(mesh);

    this.particles.push({
      mesh,
      life: 0.35,
      maxLife: 0.35,
      type: 'shockwave',
      expandSpeed: 7.5
    });

    // Bắn thêm tia sét vàng
    this.spawnHitSparks(pos, 0xffcc00, 18);
  }

  // Tạo đốm lửa bốc cháy khi chém bằng Song Đao Hỏa Ngục
  spawnFlameSparks(pos, count = 10) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) return;
      const mesh = this.acquire('flame', SHARED_GEO.box, () => new THREE.MeshBasicMaterial({ transparent: true }));
      mesh.scale.setScalar(0.08);
      mesh.material.color.setHex(Math.random() > 0.4 ? 0xff3300 : 0xffaa00);
      mesh.material.opacity = 0.9;
      mesh.position.copy(pos);
      mesh.position.y += 0.4;

      const angle = Math.random() * Math.PI * 2;
      const speed = 1.8 + Math.random() * 2.2;
      const velocity = new THREE.Vector3(
        Math.cos(angle) * speed,
        Math.random() * 2.5 + 1.0,
        Math.sin(angle) * speed
      );

      this.scene.add(mesh);
      this.particles.push({
        mesh,
        velocity,
        gravity: 0.8,
        life: 0.3 + Math.random() * 0.15,
        maxLife: 0.45,
        type: 'flame'
      });
    }
  }

  // Tạo đốm lửa và tàn tro bốc lên từ ngọn đuốc
  spawnTorchParticle(pos) {
    if (Math.random() > 0.45) return; // Giới hạn tần suất để tối ưu FPS
    if (this.particles.length >= MAX_PARTICLES) return;

    const isSmoke = Math.random() > 0.65;
    const size = isSmoke ? 0.08 : 0.05;
    const color = isSmoke ? 0x444444 : (Math.random() > 0.3 ? 0xff7711 : 0xffcc33);

    const mesh = this.acquire('torch', SHARED_GEO.box, () => new THREE.MeshBasicMaterial({ transparent: true }));
    mesh.scale.setScalar(size);
    mesh.material.color.setHex(color);
    mesh.material.opacity = isSmoke ? 0.3 : 0.8;
    mesh.position.copy(pos);
    mesh.position.x += (Math.random() - 0.5) * 0.1;
    mesh.position.z += (Math.random() - 0.5) * 0.1;

    const velocity = new THREE.Vector3(
      (Math.random() - 0.5) * 0.3,
      Math.random() * 1.2 + 0.8,
      (Math.random() - 0.5) * 0.3
    );

    this.scene.add(mesh);
    this.particles.push({
      mesh,
      velocity,
      gravity: 0.2, // Bay lên
      life: isSmoke ? 0.6 : 0.4,
      maxLife: isSmoke ? 0.6 : 0.4,
      type: 'torch'
    });
  }

  // Hiệu ứng mở rương: Tung nổ các đồng xu vàng xoay lấp lánh
  spawnChestCoins(pos, count = 22) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) return;
      // Đồng xu low-poly dạng khối dẹt tròn
      const mesh = this.acquire('coin', SHARED_GEO.coin, makeCoinMaterial);
      mesh.material.opacity = 1.0;
      mesh.castShadow = true;
      mesh.position.copy(pos);
      mesh.position.y += 0.4;

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.0 + Math.random() * 3.0;
      const velocity = new THREE.Vector3(
        Math.cos(angle) * speed,
        Math.random() * 4.5 + 3.0,
        Math.sin(angle) * speed
      );

      const rotSpeed = new THREE.Vector3(
        Math.random() * 12 - 6,
        Math.random() * 12 - 6,
        Math.random() * 12 - 6
      );

      this.scene.add(mesh);
      this.particles.push({
        mesh,
        velocity,
        gravity: -10,
        rotSpeed,
        life: 0.9 + Math.random() * 0.3,
        maxLife: 1.2,
        type: 'coin'
      });
    }
  }

  // Cập nhật hoạt ảnh và hủy hạt hết tuổi thọ
  update(delta) {
    // Hoạt ảnh bụi lơ lửng
    if (this.ambientDust) {
      this.ambientDust.rotation.y += delta * 0.015;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= delta;

      if (p.life <= 0) {
        // Trả về pool để dùng lại (không dispose geometry/material mỗi hạt)
        this.release(p);
        this.particles.splice(i, 1);
        continue;
      }

      // Hoạt ảnh sóng chấn động nở rộng
      if (p.type === 'shockwave') {
        const scale = 1.0 + (1.0 - p.life / p.maxLife) * p.expandSpeed;
        p.mesh.scale.set(scale, scale, 1);
      } else if (p.velocity) {
        // Di chuyển vật lý
        p.velocity.y += p.gravity * delta;
        p.mesh.position.addScaledVector(p.velocity, delta);
      }

      // Chạm đất nảy nhẹ đối với đồng xu
      if (p.type === 'coin') {
        if (p.rotSpeed) {
          p.mesh.rotation.x += p.rotSpeed.x * delta;
          p.mesh.rotation.y += p.rotSpeed.y * delta;
        }
        if (p.mesh.position.y < 0.05) {
          p.mesh.position.y = 0.05;
          p.velocity.y = -p.velocity.y * 0.4;
          p.velocity.x *= 0.7;
          p.velocity.z *= 0.7;
        }
      }

      // Giảm mờ dần khi gần biến mất
      const progress = p.life / p.maxLife;
      if (p.mesh.material) {
        p.mesh.material.opacity = progress;
      }
    }
  }
}
