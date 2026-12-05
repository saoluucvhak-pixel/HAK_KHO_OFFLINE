'use strict';
// Task Registry & Task Drain (HAK_TASK_DRAIN_STANDARD V1.0):
// Kiểm kê và kiểm soát vòng đời mọi tác vụ nền (import, export, pdf, ocr, backup, restore, sync, archive)
// ràng buộc theo contextGeneration để chặn callback muộn ghi chéo khi chuyển công ty hoặc đóng app.

class TaskRegistry {
  constructor() {
    this.generation = 1;
    this.state = 'ACTIVE'; // ACTIVE | DRAINING_TASKS | CLOSING | FAILED | RECOVERY_REQUIRED
    this.tasks = new Map();
    this.seq = 0;
  }

  getGeneration() {
    return this.generation;
  }

  getState() {
    return this.state;
  }

  isAcceptingNewTasks() {
    return this.state === 'ACTIVE';
  }

  listActive() {
    return [...this.tasks.values()].map(t => ({
      taskId: t.taskId,
      type: t.type,
      generation: t.generation,
      cancellable: t.cancellable,
      criticalCommit: t.criticalCommit,
      state: t.state,
      startedAt: t.startedAt,
    }));
  }

  /**
   * Đăng ký một tác vụ mới trước khi có side effect.
   * @param {{type: string, cancellable?: boolean, criticalCommit?: boolean, onCancel?: Function}} opts
   */
  register(opts = {}) {
    if (!this.isAcceptingNewTasks()) {
      const err = new Error('Hệ thống đang chuyển công ty hoặc đóng ứng dụng, không nhận tác vụ mới.');
      err.code = 'CONTEXT_DRAINING';
      throw err;
    }
    const taskId = 'T-' + this.generation + '-' + (++this.seq);
    const gen = this.generation;
    let resolveDone;
    const donePromise = new Promise(r => { resolveDone = r; });

    const entry = {
      taskId,
      type: opts.type || 'generic',
      generation: gen,
      cancellable: !!opts.cancellable,
      criticalCommit: !!opts.criticalCommit,
      onCancel: typeof opts.onCancel === 'function' ? opts.onCancel : null,
      state: 'RUNNING',
      startedAt: new Date().toISOString(),
      cancelled: false,
      donePromise,
      _resolve: resolveDone,
    };
    this.tasks.set(taskId, entry);

    const isCurrent = () => this.generation === gen && !entry.cancelled && this.state !== 'CLOSING';
    const complete = () => {
      if (this.tasks.has(taskId)) {
        entry.state = entry.cancelled ? 'CANCELLED' : 'DONE';
        this.tasks.delete(taskId);
        entry._resolve(entry.state);
      }
    };

    return { taskId, generation: gen, isCurrent, complete };
  }

  /** Chạy một hàm async dưới sự quản lý của TaskRegistry, tự động cleanup trong finally. */
  async run(opts, fn) {
    const handle = this.register(opts);
    try {
      return await fn(handle);
    } finally {
      handle.complete();
    }
  }

  /** Kiểm tra context/generation hiện tại trước khi ghi DB hoặc gửi dữ liệu sang renderer. */
  assertContext(expectedGeneration) {
    if (expectedGeneration !== this.generation || this.state === 'CLOSING') {
      const err = new Error('Ngữ cảnh công ty đã thay đổi, thao tác cũ bị hủy an toàn.');
      err.code = 'STALE_CONTEXT_REJECTED';
      throw err;
    }
  }

  /**
   * Thực hiện drain tất cả tác vụ đang chạy trước khi chuyển công ty hoặc thoát.
   * Không kill ngang tác vụ criticalCommit (restore/migration/save).
   */
  async drain({ timeoutMs = 10000 } = {}) {
    if (this.state === 'DRAINING_TASKS') {
      const err = new Error('Đang có quá trình chuyển công ty hoặc đóng ứng dụng.');
      err.code = 'SWITCH_IN_PROGRESS';
      throw err;
    }
    this.state = 'DRAINING_TASKS';

    // Yêu cầu hủy hợp tác (cooperative cancel) đối với các tác vụ cho phép hủy
    for (const t of this.tasks.values()) {
      if (t.cancellable && !t.criticalCommit && t.onCancel) {
        t.cancelled = true;
        t.state = 'CANCELLING';
        try { t.onCancel(); } catch (_) {}
      }
    }

    if (this.tasks.size === 0) {
      this.state = 'CLOSING';
      return { ok: true, drained: 0 };
    }

    const pending = [...this.tasks.values()].map(t => t.donePromise);
    let timer;
    const timedOut = await Promise.race([
      Promise.allSettled(pending).then(() => false),
      new Promise(r => { timer = setTimeout(() => r(true), timeoutMs); }),
    ]);
    clearTimeout(timer);

    if (timedOut && this.tasks.size > 0) {
      // Không cưỡng bức thoát hoặc báo thành công khi worker còn đang commit/treo!
      this.state = 'ACTIVE';
      return {
        ok: false,
        code: 'DRAIN_TIMEOUT',
        blocking: this.listActive(),
      };
    }

    this.state = 'CLOSING';
    return { ok: true, drained: pending.length };
  }

  /** Khởi tạo generation mới sau khi hoàn tất chuyển sang công ty mới. */
  advanceGeneration() {
    this.generation += 1;
    this.state = 'ACTIVE';
    return this.generation;
  }

  abortDrain() {
    if (this.state === 'DRAINING_TASKS' || this.state === 'CLOSING') {
      this.state = 'ACTIVE';
    }
  }
}

module.exports = { TaskRegistry };
