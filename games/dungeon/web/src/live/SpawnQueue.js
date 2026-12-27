import { BIG_TYPES } from './giftRules.js';

/**
 * SpawnQueue - Ngân sách quái + hàng đợi FIFO (logic thuần, không THREE / DOM).
 */
export class SpawnQueue {
  constructor({ budget = 60, maxQueue = 200, intervalSec = 0.25 } = {}) {
    this.budget = budget;
    this.maxQueue = maxQueue;
    this.intervalSec = intervalSec;
    this.items = [];
    this.timer = 0;
    this.dropped = 0;
  }

  // Cập nhật giới hạn từ cấu hình (bỏ qua giá trị không hợp lệ); không cắt hàng đợi đang có
  setLimits({ budget, maxQueue } = {}) {
    if (Number.isFinite(budget) && budget > 0) this.budget = budget;
    if (Number.isFinite(maxQueue) && maxQueue > 0) this.maxQueue = maxQueue;
  }

  get length() {
    return this.items.length;
  }

  enqueue(spawnAction) {
    if (this.items.length >= this.maxQueue) {
      this.dropped++;
      return false;
    }
    this.items.push(spawnAction);
    return true;
  }

  // Trả quái đang sống về ĐẦU hàng đợi (giữ thứ tự, không bị giới hạn maxQueue vì không mất quà)
  requeueFront(actions) {
    if (!Array.isArray(actions) || actions.length === 0) return;
    this.items.unshift(...actions);
  }

  clear() {
    this.items.length = 0;
    this.timer = 0;
  }

  // Trả về mảng spawnAction được phép thả ở lần tick này (tối đa 1)
  // activeBigs = số quái lớn (golem / rồng) đang sống; quái lớn chỉ ra khi activeBigs === 0
  tick(delta, activeCost, paused, activeBigs = 0) {
    this.timer += delta;
    if (this.timer < this.intervalSec) return [];
    // Khi paused / hàng trống / phải chờ: giữ timer ở mức sẵn sàng, không cộng dồn vượt interval
    if (paused || this.items.length === 0) {
      this.timer = this.intervalSec;
      return [];
    }
    const head = this.items[0];
    const budgetOk = activeCost + head.cost <= this.budget;
    const bigOk = !BIG_TYPES.includes(head.type) || activeBigs === 0;
    if (!budgetOk || !bigOk) {
      this.timer = this.intervalSec; // chờ, không nhảy hàng
      return [];
    }
    this.timer = 0;
    return [this.items.shift()];
  }
}
