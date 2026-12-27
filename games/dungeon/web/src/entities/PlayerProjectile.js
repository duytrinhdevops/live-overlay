import * as THREE from 'three';

const STEP_MAX = 0.4; // bước di chuyển tối đa mỗi lần kiểm tra (m) -> đạn nhanh không bay xuyên quái mỏng / tường

/**
 * PlayerProjectile - Mũi tên / phi tiêu do NGƯỜI CHƠI bắn (khác Projectile = đạn của quái bắn người chơi).
 * Mesh KHÔNG thuộc về viên đạn: do PlayerProjectileSystem cấp từ pool (geometry/material dùng chung, không dispose)
 * và nhận lại qua onRelease(mesh) khi đạn hết đời.
 * Mỗi frame: đi theo bước nhỏ ≤ 0.4 m; va tường -> tia lửa + biến mất; quá maxDist -> biến mất;
 * chạm quái sống chưa trúng viên này -> takeDamage, trừ pierce (hết pierce -> biến mất).
 */
export class PlayerProjectile {
  constructor(scene, { pos, dir, speed = 20, damage = 10, pierce = 1, radius = 0.18, maxDist = 20, kind = 'arrow', color = 0xffffff, ignoreShield = false, mesh = null, onRelease = null } = {}) {
    this.scene = scene;
    this.kind = kind;
    this.damage = damage;
    this.pierce = pierce;
    this.radius = radius;
    this.maxDist = maxDist;
    this.speed = speed;
    this.color = color;
    this.ignoreShield = ignoreShield;
    this.onRelease = onRelease;
    this.travelled = 0;
    this.alive = true;
    this.hit = new Set(); // quái đã trúng (mỗi quái chỉ nhận 1 lần từ viên này)

    this.dir = new THREE.Vector3(dir.x, 0, dir.z);
    if (this.dir.lengthSq() < 1e-6) this.dir.set(0, 0, 1);
    this.dir.normalize();

    this.mesh = mesh;
    if (this.mesh) {
      this.mesh.visible = true;
      this.mesh.position.set(pos.x, pos.y, pos.z);
      // Mũi tên hướng theo dir; phi tiêu tự xoay trong update (quay quanh trục Y)
      this.mesh.rotation.set(0, kind === 'arrow' ? Math.atan2(this.dir.x, this.dir.z) : 0, 0);
      scene.add(this.mesh);
    }
    this.position = this.mesh ? this.mesh.position : new THREE.Vector3(pos.x, pos.y, pos.z);
  }

  // ctx: { enemies: Enemy[], isWall(x, z, r), particles, onKill(enemy) }. Trả về true nếu còn sống.
  update(delta, ctx) {
    if (!this.alive) return false;
    const total = this.speed * delta;
    const steps = Math.max(1, Math.ceil(total / STEP_MAX));
    const step = total / steps;
    const p = this.position;
    for (let s = 0; s < steps; s++) {
      p.x += this.dir.x * step;
      p.z += this.dir.z * step;
      this.travelled += step;
      if (this.travelled > this.maxDist) {
        this.release();
        return false;
      }
      if (ctx.isWall && ctx.isWall(p.x, p.z, 0.1)) {
        if (ctx.particles && ctx.particles.spawnHitSparks) ctx.particles.spawnHitSparks(p, this.color, 6);
        this.release();
        return false;
      }
      for (const enemy of ctx.enemies) {
        if (enemy.isDead || this.hit.has(enemy)) continue;
        const dx = enemy.mesh.position.x - p.x;
        const dz = enemy.mesh.position.z - p.z;
        if (Math.sqrt(dx * dx + dz * dz) >= this.radius + (enemy.radius || 0.45)) continue;
        this.hit.add(enemy);
        // Khiên Hiệp sĩ Đen vẫn chặn đòn chính diện (như đòn cận chiến thường): fromPos = vị trí viên đạn
        enemy.takeDamage(this.damage, p, { ignoreShield: this.ignoreShield });
        if (enemy.isDead && ctx.onKill) ctx.onKill(enemy);
        this.pierce--;
        if (this.pierce <= 0) {
          this.release();
          return false;
        }
      }
    }
    if (this.kind === 'dart' && this.mesh) this.mesh.rotation.y += delta * 22;
    return true;
  }

  // Trả mesh về pool của hệ đạn (KHÔNG dispose geometry/material dùng chung)
  release() {
    if (!this.alive) return;
    this.alive = false;
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.visible = false;
      if (this.onRelease) this.onRelease(this.mesh);
    }
  }
}
