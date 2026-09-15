import type { NoteBlock, NoteBlockPool } from "./NoteBlockPool";
export class RealtimeModeController {
  private realtimeHeld = new Map<number, NoteBlock>();
  private realtimeRefCount = new Map<number, number>();
  private triggeredSet = new Set<number>();
  private activeMidiCount = new Map<number, number>();
  constructor(
    private readonly pool: NoteBlockPool,
    private readonly getActive: () => NoteBlock[],
    private readonly getHeight: () => number,
    private readonly getPixelsPerSecond: () => number,
  ) {}
  playRealtimeNote(midi: number, velocity: number): void {
    if (this.realtimeHeld.has(midi)) return;
    const pps = this.getPixelsPerSecond();
    const block = this.pool.acquire();
    block.midi = midi;
    block.velocity = velocity;
    block.hand = "unknown";
    block.trackIndex = -1;
    block.startTime = 0;
    block.duration = 0;
    block.y = this.getHeight();
    block.height = Math.max(pps * 0.05, 4); // 立即显示一个小块
    block.triggered = true;
    block.ended = false;
    block.releasing = false;
    block.fadeTime = 0;
    block.active = true;
    this.getActive().push(block);
    this.realtimeHeld.set(midi, block);
  }
  releaseRealtimeNote(midi: number): void {
    const block = this.realtimeHeld.get(midi);
    if (!block) return;
    block.releasing = true;
    block.fadeTime = 0;
    this.realtimeHeld.delete(midi);
  }
  playRealtimeNoteFromMidi(midi: number, velocity: number): void {
    const count = this.realtimeRefCount.get(midi) ?? 0;
    this.realtimeRefCount.set(midi, count + 1);
    if (count === 0) this.playRealtimeNote(midi, velocity);
  }
  releaseRealtimeNoteFromMidi(midi: number): void {
    const count = this.realtimeRefCount.get(midi) ?? 0;
    if (count <= 1) {
      this.realtimeRefCount.delete(midi);
      this.releaseRealtimeNote(midi);
    } else {
      this.realtimeRefCount.set(midi, count - 1);
    }
  }
  addActiveMidi(midi: number): void {
    const count = this.activeMidiCount.get(midi) ?? 0;
    this.activeMidiCount.set(midi, count + 1);
    this.triggeredSet.add(midi);
  }
  removeActiveMidi(midi: number): void {
    const count = this.activeMidiCount.get(midi) ?? 0;
    if (count <= 1) {
      this.activeMidiCount.delete(midi);
      this.triggeredSet.delete(midi);
    } else {
      this.activeMidiCount.set(midi, count - 1);
    }
  }
  updateBlocks(pps: number, dt: number): void {
    const active = this.getActive();
    for (let i = active.length - 1; i >= 0; i--) {
      const b = active[i];
      if (b.releasing) {
        b.y -= pps * dt;
        b.fadeTime += dt;
      } else {
        b.height += pps * dt;
      }
      if (b.releasing && b.y < 0) {
        const last = active.length - 1;
        if (i < last) active[i] = active[last];
        active.pop();
        this.pool.release(b);
      }
    }
  }
  getTriggeredSet(): Set<number> {
    return this.triggeredSet;
  }
  getActiveMidiNotes(): number[] {
    return Array.from(this.triggeredSet);
  }
  getActiveMidiCountSize(): number {
    return this.activeMidiCount.size;
  }
  clearVisualState(): void {
    this.realtimeHeld.clear();
    this.realtimeRefCount.clear();
  }
  clearTriggeredState(): void {
    this.triggeredSet.clear();
    this.activeMidiCount.clear();
  }
  reset(): void {
    this.realtimeHeld.clear();
    this.realtimeRefCount.clear();
    this.triggeredSet.clear();
    this.activeMidiCount.clear();
  }
}
