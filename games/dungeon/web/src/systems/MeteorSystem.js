import * as THREE from 'three';
import { getRuneCircleTexture } from '../engine/ProceduralTextures.js';

const MAX_PENDING_METEORS = 18;

// ---- Thiên thạch (troll meteor): cảnh báo vòng đỏ 1.2s rồi rơi gây 25 sát thương ----
// Mỗi thiên thạch là một entity { meteor: {...} } trong world ECS.
export function createMeteorSystem(game) {
  const sys = {
    name: 'meteor',
    meteorGeo: null,
    meteorRockMat: null,

    scheduleMeteors(n, owner) {
      const room = MAX_PENDING_METEORS - game.ecs.meteors.size;
      const count = Math.min(n, room);
      for (let i = 0; i < count; i++) {
        game.ecs.world.add({ meteor: { delay: i * 0.5, state: 'wait', t: 0, x: 0, z: 0, owner, ring: null, rock: null, fallSfx: false } });
      }
    },

    activateMeteor(m) {
      const pPos = game.player.mesh.position;
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.random() * 4;
      let x = pPos.x + Math.cos(ang) * rad;
      let z = pPos.z + Math.sin(ang) * rad;
      if (game.map.isWallAt(x, z, 0.2)) {
        x = pPos.x;
        z = pPos.z;
      }
      m.x = x;
      m.z = z;
      m.state = 'warn';
      if (!sys.meteorGeo) {
        sys.meteorGeo = {
          disc: new THREE.CircleGeometry(1.65, 32),
          rock: new THREE.DodecahedronGeometry(0.76, 1)
        };
        sys.meteorRockMat = new THREE.MeshStandardMaterial({
          color: 0xff5511,
          emissive: 0xff4400,
          emissiveIntensity: 1.35,
          roughness: 0.4,
          flatShading: true
        });
      }
      const sigilTex = getRuneCircleTexture('#ff3300');
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff3300,
        map: sigilTex || null,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      m.ring = new THREE.Mesh(sys.meteorGeo.disc, ringMat);
      m.ring.rotation.x = -Math.PI / 2;
      m.ring.position.set(x, 0.07, z);
      m.rock = new THREE.Mesh(sys.meteorGeo.rock, sys.meteorRockMat);
      m.rock.position.set(x, 16, z);
      game.scene.add(m.ring);
      game.scene.add(m.rock);
    },

    disposeMeteor(m) {
      if (m.ring) {
        game.scene.remove(m.ring);
        m.ring.material.dispose(); // geometry dùng chung nên giữ lại
        m.ring = null;
      }
      if (m.rock) {
        game.scene.remove(m.rock);
        m.rock = null;
      }
    },

    clearMeteors() {
      for (const ent of game.ecs.meteors.entities) sys.disposeMeteor(ent.meteor);
      game.ecs.removeAll(game.ecs.meteors);
    },

    update(delta) {
      const list = game.ecs.meteors.entities;
      // Duyệt ngược để xoá an toàn ngay trong vòng lặp (miniplex shuffle-pop)
      for (let i = list.length - 1; i >= 0; i--) {
        const ent = list[i];
        const m = ent.meteor;
        if (m.state === 'wait') {
          m.delay -= delta;
          if (m.delay > 0) continue;
          sys.activateMeteor(m);
        }
        m.t += delta;
        // Vòng cảnh báo xoay + nhấp nháy, thiên thạch lao xuống ở 0.4s cuối
        m.ring.material.opacity = 0.35 + 0.3 * Math.abs(Math.sin(m.t * 10));
        m.ring.rotation.z += delta * 2.4;
        const fall = Math.max(0, Math.min(1, (m.t - 0.8) / 0.4));
        m.rock.position.y = 16 * (1 - fall) + 0.6 * fall;
        m.rock.rotation.x += delta * 5;
        m.rock.rotation.y += delta * 3.5;
        if (fall > 0 && !m.fallSfx) {
          m.fallSfx = true;
          if (game.audio.playMeteor) game.audio.playMeteor();
        }
        if (m.t >= 1.2) {
          const pPos = game.player.mesh.position;
          if (!game.player.isDead && Math.hypot(pPos.x - m.x, pPos.z - m.z) < 1.6) {
            game.player.takeDamage(25, { owner: m.owner, label: 'Thiên Thạch' });
          }
          const at = { x: m.x, y: 0, z: m.z };
          if (game.particles) {
            if (game.particles.spawnHammerShockwave) game.particles.spawnHammerShockwave(at);
            if (game.particles.spawnHitSparks) game.particles.spawnHitSparks(at, 0xff6a1a, 16);
          }
          game.systems.worldFx.addShake(0.25, 0.2);
          sys.disposeMeteor(m);
          game.ecs.world.remove(ent);
        }
      }
    }
  };
  return sys;
}
