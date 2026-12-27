import { resolveEvent, TROLL_DEFAULTS, WEAPON_LABEL } from '../live/giftRules.js';

const RAGE_PER_USER_PER_10S = 30;

// Sự kiện TikTok Live -> hành động trong game (quà, tim, follow, share), troll, Nộ
export function createLiveSystem(game) {
  const sys = {
    name: 'live',
    rageLog: new Map(),
    ruleState: { likeAcc: new Map() }, // bộ đếm tim cộng dồn cho luật thả tim

    // Hàng đợi đầy: gộp số quái bị bỏ, báo lên bảng tin tối đa 1 dòng / 3 giây
    noteDroppedSpawn() {
      game.droppedPending = (game.droppedPending || 0) + 1;
      const now = performance.now();
      if (now - (game.dropNoticeAt || -Infinity) < 3000) return;
      game.dropNoticeAt = now;
      game.hud.pushFeed(`⚠️ Hàng đợi đầy (${game.spawnQueue.maxQueue}) — đã bỏ ${game.droppedPending} nhân vật`);
      game.droppedPending = 0;
    },

    handleLiveEvent(ev) {
      if (ev && ev.type === 'gift' && game.recordPerfEvent) {
        game.recordPerfEvent('gift', ev.giftName || '');
      }
      const { feedText, actions } = resolveEvent(ev, game.config || undefined, sys.ruleState);
      // Bảng xếp hạng: quà hỗ trợ (hồi máu / khiên / vũ khí) vs quà gây khó (thả quái / troll)
      if (ev.type === 'gift' && actions.length) {
        const a0 = actions[0];
        const k = a0.kind;
        const side = k === 'heal' || k === 'shield' || k === 'weapon' || k === 'maxhp' || (k === 'buff' && a0.dir === 'up')
          ? 'support' : 'troll';
        game.leaderboard.record(ev.user, side, ev.coins * ev.count);
      }
      // Troll đang tắt trong cấu hình: vẫn ghi feed nhưng thêm "(đã tắt)" và không tác động
      const trollOff = actions.some((a) => a.kind === 'troll' && game.trollEnabled[a.effect] === false);
      if (feedText) game.hud.pushFeed(trollOff ? `${feedText} (đã tắt)` : feedText);

      // Thanh Nộ: tim +1 (mỗi người tối đa 30 / 10s), follow +10, share +15
      if (!game.isGameEnded && !game.player.isDead) {
        if (ev.type === 'like') sys.addRageFromLike(ev.user, ev.count);
        else if (ev.type === 'follow') game.player.addRage(10);
        else if (ev.type === 'share') game.player.addRage(15);
      }

      const canAffect = !game.isGameEnded && !game.player.isDead;
      for (const a of actions) {
        if (a.kind === 'spawn') {
          if (!game.spawnQueue.enqueue(a)) sys.noteDroppedSpawn();
        } else if (!canAffect) {
          continue;
        } else if (a.kind === 'heal') {
          game.player.heal(a.amount);
        } else if (a.kind === 'shield') {
          game.player.addShield(a.charges);
        } else if (a.kind === 'maxhp') {
          game.player.addMaxHp(a.amount);
        } else if (a.kind === 'buff') {
          if (game.transition) continue;
          game.player.applyStatMod(a.stat, a.dir, a.pct, a.seconds);
        } else if (a.kind === 'weapon') {
          game.player.grantWeapon(a.weapon, a.seconds);
          const wname = WEAPON_LABEL[a.weapon] || a.weapon;
          game.hud.showMessage(`${wname} từ @${a.owner}! (${a.seconds}s)`, 2000);
        } else if (a.kind === 'troll') {
          // Không tác động khi chuyển tầng hoặc troll bị tắt
          if (game.transition || game.trollEnabled[a.effect] === false) continue;
          sys.applyTrollAction(a);
        }
      }
    },

    // Chống 1 người spam tim lấp đầy Nộ: tối đa 30 Nộ / người / 10 giây
    addRageFromLike(user, count) {
      const now = performance.now();
      let rec = sys.rageLog.get(user);
      if (!rec || now - rec.start > 10000) {
        rec = { start: now, used: 0 };
        sys.rageLog.set(user, rec);
        if (sys.rageLog.size > 500) {
          for (const [k, v] of sys.rageLog) if (now - v.start > 10000) sys.rageLog.delete(k);
        }
      }
      const n = Math.min(count, RAGE_PER_USER_PER_10S - rec.used);
      if (n > 0) {
        rec.used += n;
        game.player.addRage(n);
      }
    },

    // Áp dụng hiệu ứng troll (darkness & meteor do game xử lý, còn lại do Player)
    applyTrollAction(a) {
      const def = TROLL_DEFAULTS[a.effect];
      if (!def) return;
      if (game.recordPerfEvent) game.recordPerfEvent('troll', a.effect);
      if (a.effect === 'darkness') {
        game.trollWorld.darkness = Math.min(def.cap, game.trollWorld.darkness + a.seconds);
      } else if (a.effect === 'meteor') {
        game.systems.meteor.scheduleMeteors(a.amount || 6, a.owner);
      } else {
        const applied = game.player.applyTroll(a.effect, a.seconds);
        if (a.effect === 'freeze') {
          if (applied) {
            if (game.audio.playFreeze) game.audio.playFreeze();
            if (game.particles && game.particles.spawnHitSparks) {
              game.particles.spawnHitSparks(game.player.mesh.position, 0x66ccff, 24);
            }
          } else {
            game.hud.pushFeed('🧊 Nhà thám hiểm đang miễn nhiễm đóng băng');
          }
        }
      }
    }
  };
  return sys;
}
