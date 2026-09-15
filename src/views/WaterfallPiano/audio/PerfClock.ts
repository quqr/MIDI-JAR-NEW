export interface Clock {
  start(): void;
  pause(): void;
  stop(): void;
  seek(seconds: number): void;
  getPosition(): number;
  setRate(rate: number): void;
  getRate(): number;
}
export class PerfClock implements Clock {
  private rate = 1;
  private running = false;
  private frozenPosition = 0;
  private startStamp = 0;
  start(): void {
    if (this.running) return;
    this.running = true;
    this.startStamp = performance.now();
  }
  pause(): void {
    if (!this.running) return;
    this.frozenPosition = this.getPosition();
    this.running = false;
  }
  stop(): void {
    this.running = false;
    this.frozenPosition = 0;
    this.startStamp = 0;
  }
  seek(seconds: number): void {
    this.frozenPosition = seconds;
    if (this.running) {
      this.startStamp = performance.now();
    }
  }
  getPosition(): number {
    if (!this.running) return this.frozenPosition;
    const elapsed = (performance.now() - this.startStamp) / 1000;
    return this.frozenPosition + elapsed * this.rate;
  }
  setRate(rate: number): void {
    if (rate <= 0) return;
    this.frozenPosition = this.getPosition();
    this.startStamp = performance.now();
    this.rate = rate;
  }
  getRate(): number {
    return this.rate;
  }
}
