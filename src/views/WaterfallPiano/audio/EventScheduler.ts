export interface SchedulableNote {
  time: number;
  duration: number;
}
export interface SchedulerCallbacks<N extends SchedulableNote> {
  onTrigger: (note: N, index: number) => void;
  onRelease: (note: N, index: number) => void;
}
interface EndEntry {
  end: number;
  noteIndex: number;
}
export class EventScheduler<N extends SchedulableNote> {
  private notes: N[] = [];
  private byEnd: EndEntry[] = [];
  private noteOnCursor = 0;
  private noteOffCursor = 0;
  private callbacks: SchedulerCallbacks<N>;
  constructor(callbacks: SchedulerCallbacks<N>) {
    this.callbacks = callbacks;
  }
  setNotes(notes: N[]): void {
    this.notes = notes;
    this.byEnd = notes
      .map((n, i) => ({ end: n.time + n.duration, noteIndex: i }))
      .sort((a, b) => a.end - b.end);
    this.noteOnCursor = 0;
    this.noteOffCursor = 0;
  }
  tick(current: number): void {
    while (
      this.noteOnCursor < this.notes.length &&
      this.notes[this.noteOnCursor].time <= current
    ) {
      const idx = this.noteOnCursor++;
      this.callbacks.onTrigger(this.notes[idx], idx);
    }
    while (
      this.noteOffCursor < this.byEnd.length &&
      this.byEnd[this.noteOffCursor].end <= current
    ) {
      const entry = this.byEnd[this.noteOffCursor++];
      this.callbacks.onRelease(this.notes[entry.noteIndex], entry.noteIndex);
    }
  }
  seek(current: number): void {
    this.noteOnCursor = lowerBound(this.notes, current, (n) => n.time);
    this.noteOffCursor = lowerBound(this.byEnd, current, (e) => e.end);
  }
  reset(): void {
    this.noteOnCursor = 0;
    this.noteOffCursor = 0;
  }
  get onCursor(): number {
    return this.noteOnCursor;
  }
  get offCursor(): number {
    return this.noteOffCursor;
  }
}
function lowerBound<T>(
  arr: T[],
  target: number,
  getter: (item: T) => number,
): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (getter(arr[mid]) <= target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}
