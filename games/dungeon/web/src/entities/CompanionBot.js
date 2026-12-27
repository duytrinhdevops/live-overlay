import * as THREE from 'three';

/**
 * CompanionBot - Hiệp sĩ Bay Đồng Hành ("Arthur Jr.")
 * Luôn bay theo hỗ trợ người chơi, tự động phát hiện quái vật và lao vào tấn công hỗ trợ!
 */
export class CompanionBot {
  constructor(scene, player, audioManager, particleSystem) {
    this.scene = scene;
    this.player = player;
    this.audio = audioManager;
    this.particles = particleSystem;

    this.speed = 5.2;
    this.attackRange = 1.6;
    this.attackCooldown = 0;
    this.attackInterval = 0.65;
    this.damage = 18;
    this.state = 'follow'; // 'follow' | 'attack'
    this.targetEnemy = null;
    this.hoverTime = Math.random() * 10;

    this.mesh = new THREE.Group();
    this.initMesh();
    this.mesh.position.set(
      this.player.mesh.position.x - 1.2,
      1.4,
      this.player.mesh.position.z - 1.0
    );
    this.scene.add(this.mesh);
  }

  initMesh() {
    const silverMat = new THREE.MeshStandardMaterial({
      color: 0x88aacc,
      metalness: 0.8,
      roughness: 0.2
    });
    const blueGemMat = new THREE.MeshStandardMaterial({
      color: 0x00ccff,
      emissive: 0x0088ff,
      emissiveIntensity: 0.8,
      roughness: 0.1
    });
    const wingMat = new THREE.MeshBasicMaterial({
      color: 0x66ddff,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide
    });

    // Thân robot hiệp sĩ mini
    this.body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.35, 0.22), silverMat);
    this.body.castShadow = true;
    this.mesh.add(this.body);

    // Mũ giáp & Kính phát quang xanh ngọc
    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), silverMat);
    helmet.position.y = 0.26;
    this.body.add(helmet);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.06), blueGemMat);
    visor.position.set(0, 0.02, 0.11);
    helmet.add(visor);

    // Viên ngọc năng lượng trước ngực
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), blueGemMat);
    core.position.set(0, 0, 0.12);
    this.body.add(core);

    // Đôi cánh năng lượng ma thuật (Energy Wings)
    this.leftWing = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.4), wingMat);
    this.leftWing.position.set(-0.2, 0.1, -0.1);
    this.leftWing.rotation.y = -0.4;
    this.body.add(this.leftWing);

    this.rightWing = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.4), wingMat);
    this.rightWing.position.set(0.2, 0.1, -0.1);
    this.rightWing.rotation.y = 0.4;
    this.body.add(this.rightWing);

    // Tay cầm kiếm ánh sáng mini
    this.arm = new THREE.Group();
    this.arm.position.set(0.2, -0.05, 0.05);

    const miniSword = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.02), blueGemMat);
    miniSword.position.set(0, 0.15, 0.15);
    miniSword.rotation.x = Math.PI / 3;
    this.arm.add(miniSword);

    this.body.add(this.arm);

    // Vầng sáng hào quang mini quanh Bot
    this.botLight = new THREE.PointLight(0x00ddff, 1.2, 4.0);
    this.botLight.position.set(0, 0.2, 0);
    this.mesh.add(this.botLight);
  }

  update(delta, enemies, map) {
    if (!this.player || this.player.isDead) return;

    this.hoverTime += delta * 4;
    if (this.attackCooldown > 0) {
      this.attackCooldown -= delta;
    }

    // Hoạt ảnh vỗ cánh năng lượng & lơ lửng bồng bềnh
    const wingFlap = Math.sin(this.hoverTime * 2.5) * 0.4;
    this.leftWing.rotation.y = -0.4 + wingFlap;
    this.rightWing.rotation.y = 0.4 - wingFlap;

    const bobbing = Math.sin(this.hoverTime) * 0.12;

    // 1. Quét tìm quái vật gần nhất trong bán kính 7.5m
    let nearestEnemy = null;
    let minDist = 7.5;

    if (enemies && enemies.length > 0) {
      for (const e of enemies) {
        if (e.isDead) continue;
        const dist = this.mesh.position.distanceTo(e.mesh.position);
        if (dist < minDist) {
          minDist = dist;
          nearestEnemy = e;
        }
      }
    }

    this.targetEnemy = nearestEnemy;

    if (this.targetEnemy) {
      // 2. Chế độ Tấn Công Quái
      this.state = 'attack';
      const ePos = this.targetEnemy.mesh.position;
      const dx = ePos.x - this.mesh.position.x;
      const dz = ePos.z - this.mesh.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);

      // Xoay mặt về phía quái
      this.mesh.rotation.y = Math.atan2(dx, dz);

      if (dist > this.attackRange) {
        // Bay lại gần quái
        const dirX = dx / dist;
        const dirZ = dz / dist;
        this.mesh.position.x += dirX * this.speed * delta;
        this.mesh.position.z += dirZ * this.speed * delta;
        this.mesh.position.y = 1.2 + bobbing;
      } else {
        // Trong tầm tấn công: Chém quái!
        if (this.attackCooldown <= 0) {
          this.attackCooldown = this.attackInterval;
          this.targetEnemy.takeDamage(this.damage, this.mesh.position);
          this.particles.spawnHitSparks(this.targetEnemy.mesh.position, 0x00ccff, 8);
          this.audio.playDagger();

          // Hoạt ảnh vung kiếm mini
          this.arm.rotation.x = -1.2;
          setTimeout(() => {
            if (this.arm) this.arm.rotation.x = 0;
          }, 200);
        }
      }
    } else {
      // 3. Chế độ Bay Theo Hiệp Sĩ (Follow State)
      this.state = 'follow';
      const pPos = this.player.mesh.position;

      // Vị trí lý tưởng: bay phía sau vai trái người chơi
      const followOffset = new THREE.Vector3(-1.3, 1.4, -0.8).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        this.player.mesh.rotation.y
      );

      const targetX = pPos.x + followOffset.x;
      const targetY = 1.35 + bobbing;
      const targetZ = pPos.z + followOffset.z;

      // Bay mượt mà theo người chơi
      this.mesh.position.x += (targetX - this.mesh.position.x) * delta * 4.2;
      this.mesh.position.y += (targetY - this.mesh.position.y) * delta * 5.0;
      this.mesh.position.z += (targetZ - this.mesh.position.z) * delta * 4.2;

      // Xoay mặt cùng hướng với người chơi
      let diff = this.player.mesh.rotation.y - this.mesh.rotation.y;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      this.mesh.rotation.y += diff * delta * 8;
    }
  }
}
