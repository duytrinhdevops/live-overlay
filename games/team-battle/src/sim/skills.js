import { ARENA, GIFT_CONTROL, RAGE_SECONDS, SKILL, TEAMS } from '../core/config.js';

const METEOR_COUNT = 10;
const METEOR_INTERVAL = 0.15;
const METEOR_RADIUS = 2.2;
const METEOR_DAMAGE = 80;
const HEAL_BASE_RATIO = 0.2;
const HEAL_UNIT_RATIO = 0.5;
// Căn cứ địch sát biên sân; chừa 2m phía trước để điểm rơi không vượt ra ngoài sân.
const METEOR_BASE_MARGIN = 2;
const METEOR_X_MARGIN = 1;

export function applySkill(world, team, skillId) {
  if (!Number.isInteger(team) || !TEAMS[team]) {
    throw new Error(`Phe không hợp lệ: ${team}`);
  }

  switch (skillId) {
    case SKILL.RAGE: {
      world.rageUntil[team] = world.time + RAGE_SECONDS;
      world.fx.push({ type: 'rage', x: 0, z: TEAMS[team].baseZ, team });
      return;
    }

    case SKILL.HEAL: {
      const base = world.bases[team];
      base.hp = Math.min(base.maxHp, base.hp + base.maxHp * HEAL_BASE_RATIO);
      for (let i = 0; i < world.cap; i++) {
        if (world.alive[i] && world.team[i] === team) {
          world.hp[i] = Math.min(world.maxHp[i], world.hp[i] + world.maxHp[i] * HEAL_UNIT_RATIO);
        }
      }
      world.fx.push({ type: 'heal', x: 0, z: TEAMS[team].baseZ, team });
      return;
    }

    case SKILL.METEOR: {
      const enemy = team === 0 ? 1 : 0;
      const enemyDef = TEAMS[enemy];
      // Nửa sân phía địch: từ giữa sân tới cách căn cứ địch 2m (hướng về phía giữa sân).
      const zLimit = enemyDef.baseZ + enemyDef.dir * METEOR_BASE_MARGIN;
      const xLimit = ARENA.halfW - METEOR_X_MARGIN;

      for (let k = 0; k < METEOR_COUNT; k++) {
        world.timers.push({
          at: world.time + METEOR_INTERVAL * k,
          run: (currentWorld) => {
            const x = currentWorld.rng.range(-xLimit, xLimit);
            const z = currentWorld.rng.range(0, zLimit);
            currentWorld.fx.push({ type: 'meteor', x, z, team, radius: METEOR_RADIUS });

            for (let i = 0; i < currentWorld.cap; i++) {
              if (!currentWorld.alive[i] || currentWorld.team[i] !== enemy) continue;
              const dx = currentWorld.x[i] - x;
              const dz = currentWorld.z[i] - z;
              if (dx * dx + dz * dz > METEOR_RADIUS * METEOR_RADIUS) continue;

              currentWorld.hp[i] -= METEOR_DAMAGE;
              if (currentWorld.hurt) currentWorld.hurt[i] = currentWorld.time;
              if (currentWorld.hp[i] <= 0) {
                // Hạ lính tại chỗ giống combat.js để không phải import world.js.
                currentWorld.alive[i] = 0;
                currentWorld.owner[i] = null;
                currentWorld.target[i] = -1;
                currentWorld.fx.push({
                  type: 'death',
                  x: currentWorld.x[i],
                  z: currentWorld.z[i],
                  team: currentWorld.team[i],
                  kind: currentWorld.kind[i],
                });
                currentWorld.stats.kills[team] += 1;
              }
            }
          },
        });
      }
      return;
    }

    case SKILL.SLOW: {
      // team là phe bị làm chậm, khác với meteor/rage.
      world.slowUntil[team] = world.time + GIFT_CONTROL.SLOW_SECONDS;
      world.fx.push({ type: 'slow', x: 0, z: TEAMS[team].baseZ + TEAMS[team].dir * 6, team, radius: 5 });
      return;
    }

    default:
      throw new Error(`Kỹ năng không hợp lệ: ${skillId}`);
  }
}
