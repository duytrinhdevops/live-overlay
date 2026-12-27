import * as THREE from 'three';

/**
 * Projectile - Tên / cầu phép bay thẳng do Cung thủ Xương & Pháp sư Bóng Tối bắn.
 * Chạm tường hoặc sống quá 3 giây thì huỷ; chạm người chơi thì gây sát thương.
 */
export class Projectile {
  constructor(scene, { pos, dir, speed = 10, damage = 10, color = 0xffffff, owner = null, sourceName = '', radius = 0.18 } = {}) {
    this.scene = scene;
    this.damage = damage;
    this.owner = owner;
    this.sourceName = sourceName;
    this.life = 3;
    this.alive = true;

    this.velocity = new THREE.Vector3(dir.x, 0, dir.z);
    if (this.velocity.lengthSq() < 1e-6) this.velocity.set(0, 0, 1);
    this.velocity.normalize().multiplyScalar(speed);

    this.geometry = new THREE.OctahedronGeometry(radius * 1.15, 1);
    this.material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.position.set(pos.x, pos.y, pos.z);
    // Đuôi sáng kéo dài theo hướng bay
    this.mesh.lookAt(this.mesh.position.x + this.velocity.x, this.mesh.position.y, this.mesh.position.z + this.velocity.z);
    this.mesh.scale.set(1, 1, 1.9);
    scene.add(this.mesh);
  }

  // Trả về true nếu còn sống
  update(delta, player, map) {
    if (!this.alive) return false;
    this.life -= delta;
    if (this.life <= 0) {
      this.dispose();
      return false;
    }

    const p = this.mesh.position;
    p.x += this.velocity.x * delta;
    p.z += this.velocity.z * delta;

    if (map && map.isWallAt && map.isWallAt(p.x, p.z, 0.1)) {
      this.dispose();
      return false;
    }

    if (player && player.mesh && !player.isDead) {
      const dx = player.mesh.position.x - p.x;
      const dz = player.mesh.position.z - p.z;
      if (Math.sqrt(dx * dx + dz * dz) < 0.6) {
        player.takeDamage(this.damage, { owner: this.owner, label: this.sourceName });
        this.dispose();
        return false;
      }
    }
    return true;
  }

  dispose() {
    if (!this.alive) return;
    this.alive = false;
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}
