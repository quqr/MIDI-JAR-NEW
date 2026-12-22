export interface ExportSuspender {
  suspend(): void;
  resume(): void;
}
export class ExportSuspension {
  private suspender: ExportSuspender | null = null;
  private suspended = false;
  bind(suspender: ExportSuspender | null): void {
    const prev = this.suspender;
    if (this.suspended) {
      this.suspended = false;
      if (prev && prev !== suspender) this.safe(() => prev.resume());
    }
    this.suspender = suspender;
  }
  suspend(): void {
    if (this.suspended) return;
    this.suspended = true;
    this.safe(() => this.suspender?.suspend());
  }
  resume(): void {
    if (!this.suspended) return;
    this.suspended = false;
    this.safe(() => this.suspender?.resume());
  }
  get isSuspended(): boolean {
    return this.suspended;
  }
  private safe(fn: () => void): void {
    try {
      fn();
    } catch {
      // 恢复流程必须尽力执行，单个回调失败不能阻止其他清理
    }
  }
}
