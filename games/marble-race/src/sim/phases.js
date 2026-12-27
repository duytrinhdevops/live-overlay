import { RACE } from '../config.js';
import { stepMotion } from './motion.js';

// Bộ nhớ tái sử dụng khi xếp hạng các bi chưa về đích, tránh cấp phát mỗi khung hình.
const pendingIndices = new Int32Array(RACE.maxMarbles);

export function stepPhases(race, dt) {
  const step = Number.isFinite(dt) ? (dt < 0 ? 0 : dt > 0.1 ? 0.1 : dt) : 0;

  race.time += step;

  switch (race.state) {
    case 'lobby': {
      race.timer -= step;
      if (race.timer <= 0) {
        if (race.count >= 1) {
          race.state = 'countdown';
          race.timer = RACE.countdownSeconds;
          race.emit({ type: 'phase', state: 'countdown' });
        } else {
          race.timer = RACE.lobbySeconds;
        }
      }
      break;
    }

    case 'countdown': {
      race.timer -= step;
      if (race.timer <= 0) {
        race.state = 'racing';
        race.timer = 0;
        race.emit({ type: 'phase', state: 'racing' });
      }
      break;
    }

    case 'racing': {
      race.timer += step;
      stepMotion(race, step);

      const count = race.count;
      for (let index = 0; index < count; index++) {
        if (race.finishTime[index] < 0 && race.s[index] >= race.track.length) {
          const finishTime = race.timer;
          race.finishTime[index] = finishTime;
          race.finishedCount++;
          race.rank[index] = race.finishedCount;
          const rank = race.finishedCount;
          race.emit({ type: 'finish', index, rank, finishTime });
          if (rank === 1) {
            race.emit({ type: 'win', index });
          }
        }
      }

      if ((count > 0 && race.finishedCount === count) || race.timer >= RACE.maxRaceSeconds) {
        let pendingCount = 0;
        for (let index = 0; index < count; index++) {
          if (race.finishTime[index] < 0) {
            pendingIndices[pendingCount++] = index;
          }
        }
        for (let i = 1; i < pendingCount; i++) {
          const index = pendingIndices[i];
          const distance = race.s[index];
          let j = i - 1;
          while (j >= 0) {
            const other = pendingIndices[j];
            const otherDistance = race.s[other];
            if (otherDistance > distance || (otherDistance === distance && other < index)) {
              break;
            }
            pendingIndices[j + 1] = other;
            j--;
          }
          pendingIndices[j + 1] = index;
        }
        let nextRank = race.finishedCount + 1;
        for (let i = 0; i < pendingCount; i++) {
          race.rank[pendingIndices[i]] = nextRank++;
        }

        race.state = 'finished';
        race.timer = RACE.resultSeconds;
        race.emit({ type: 'phase', state: 'finished' });
      }
      break;
    }

    case 'finished': {
      race.timer -= step;
      if (race.timer <= 0) {
        race.nextRound();
      }
      break;
    }
  }
}
