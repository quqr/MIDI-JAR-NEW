import type { ParticleConfig, ScheduledNote } from "../types";
import type { NoteBlock, NoteBlockPool } from "./NoteBlockPool";
import type { RealtimeModeController } from "./RealtimeModeController";
import type { NoteBlockMode } from "./NoteBlockSystem";
import type { Event } from "@/utils/delegate";
import { createLogger } from "@/utils/logger";
const logger = createLogger("SynthesiaModeController");
export type NoteKeyFn = (note: {
  trackIndex: number;
  midi: number;
  time: number;
}) => string;
export class SynthesiaModeController {
  private synthesiaNotes: ScheduledNote[] = [];
  private synthesiaCursor = 0;
  private synthesiaBlockMap = new Map<string, NoteBlock>();
  private transportTime = 0;
  private transportPlaying = false;
  private lastTransportTime = 0;
  private triggeredNoteKeys = new Set<string>();
  private endedNoteKeys = new Set<string>();
  constructor(
    private readonly pool: NoteBlockPool,
    private readonly getActive: () => NoteBlock[],
    private readonly realtime: RealtimeModeController,
    private readonly getHeight: () => number,
    private readonly getParticleConfig: () => ParticleConfig | null,
    private readonly getMode: () => NoteBlockMode,
    private readonly onNoteTrigger: Event<{
      midi: number;
      velocity: number;
      hand?: string;
    }>,
    private readonly onNoteEnd: Event<{ midi: number }>,
    private readonly noteKey: NoteKeyFn,
  ) {}
  scheduleSynthesiaNotes(notes: ScheduledNote[]): void {
    this.synthesiaNotes = notes;
    this.synthesiaCursor = 0;
    this.synthesiaBlockMap.clear();
    this.realtime.clearTriggeredState();
    this.triggeredNoteKeys.clear();
    this.releaseAllActiveBlocks();
  }
  setTransportTime(t: number): void {
    this.transportTime = t;
  }
  setTransportPlaying(playing: boolean): void {
    this.transportPlaying = playing;
  }
  isTransportPlaying(): boolean {
    return this.transportPlaying;
  }
  triggerSynthesiaNote(midi: number, _velocity: number): void {
    this.realtime.getTriggeredSet().add(midi);
  }
  releaseSynthesiaNote(midi: number): void {
    this.realtime.getTriggeredSet().delete(midi);
  }
  clearVisualState(): void {
    this.synthesiaBlockMap.clear();
  }
  getTriggeredNoteKeys(): Set<string> {
    return this.triggeredNoteKeys;
  }
  getEndedNoteKeys(): Set<string> {
    return this.endedNoteKeys;
  }
  getSynthesiaBlockMap(): Map<string, NoteBlock> {
    return this.synthesiaBlockMap;
  }
  clearTransportState(): void {
    this.transportTime = 0;
    this.lastTransportTime = 0;
  }
  resetSequence(): void {
    this.synthesiaNotes = [];
    this.synthesiaCursor = 0;
    this.lastTransportTime = 0;
  }
  clearTriggeredAndEndedKeys(): void {
    this.triggeredNoteKeys.clear();
    this.endedNoteKeys.clear();
    this.realtime.clearTriggeredState();
  }
  update(pps: number): void {
    const t = this.transportTime;
    const lookAhead = this.particleConfig?.lookAhead ?? 3;
    const notes = this.synthesiaNotes;
    const len = notes.length;
    const prevTime = this.lastTransportTime;
    const active = this.getActive();
    if (t < this.lastTransportTime - 0.1) {
      logger.debug(
        `Seek backward detected: ${this.lastTransportTime.toFixed(2)}s → ${t.toFixed(2)}s, resetting state`,
      );
      this.synthesiaCursor = 0;
      this.synthesiaBlockMap.clear();
      this.triggeredNoteKeys.clear();
      this.endedNoteKeys.clear();
      this.realtime.clearTriggeredState();
      for (let i = active.length - 1; i >= 0; i--) {
        const b = active[i];
        if (b.trackIndex >= 0) {
          active.splice(i, 1);
          this.pool.release(b);
        }
      }
    }
    this.lastTransportTime = t;
    if (
      this.synthesiaCursor > 0 &&
      this.synthesiaCursor < len &&
      notes[this.synthesiaCursor].time > t + lookAhead
    ) {
      this.synthesiaCursor = 0;
    }
    while (
      this.synthesiaCursor < len &&
      t -
        (notes[this.synthesiaCursor].time +
          notes[this.synthesiaCursor].duration) >
        lookAhead + notes[this.synthesiaCursor].duration + 1
    ) {
      this.synthesiaCursor++;
    }
    const createVisualBlocks = this.getMode() === "synthesia";
    let frameCreated = 0;
    let frameTriggered = 0;
    let frameSkipped = 0;
    let frameAlreadyTriggered = 0;
    const startIdx = this.synthesiaCursor;
    for (let ni = startIdx; ni < len; ni++) {
      const note = notes[ni];
      const timeUntilHit = note.time - t;
      if (timeUntilHit > lookAhead) break;
      const endOffset = t - (note.time + note.duration);
      if (endOffset > lookAhead) {
        frameSkipped++;
        continue;
      }
      const key = this.noteKey(note);
      if (!this.triggeredNoteKeys.has(key) && timeUntilHit <= 0) {
        this.triggeredNoteKeys.add(key);
        this.realtime.addActiveMidi(note.midi);
        logger.debug(
          `Trigger: midi=${note.midi}, time=${note.time.toFixed(2)}s`,
        );
        this.onNoteTrigger.internalInvoke({
          midi: note.midi,
          velocity: note.velocity,
          hand: note.hand,
        });
        frameTriggered++;
      }
      if (!this.endedNoteKeys.has(key) && t >= note.time + note.duration) {
        this.endedNoteKeys.add(key);
        this.realtime.removeActiveMidi(note.midi);
        this.onNoteEnd.internalInvoke({ midi: note.midi });
      }
      if (!createVisualBlocks) continue;
      let block = this.synthesiaBlockMap.get(key);
      if (!block || !block.active) {
        if (this.triggeredNoteKeys.has(key)) {
          frameAlreadyTriggered++;
          continue;
        }
        block = this.pool.acquire();
        block.midi = note.midi;
        block.velocity = note.velocity;
        block.hand = note.hand;
        block.trackIndex = note.trackIndex;
        block.startTime = note.time;
        block.duration = note.duration;
        block.triggered = false;
        block.ended = false;
        block.releasing = false;
        block.fadeTime = 0;
        block.active = true;
        active.push(block);
        this.synthesiaBlockMap.set(key, block);
        frameCreated++;
      }
      block.y = this.getHeight() - timeUntilHit * pps;
      block.height = note.duration * pps;
      block.triggered = this.triggeredNoteKeys.has(key);
      block.ended = this.endedNoteKeys.has(key);
    }
    if (Math.floor(t) !== Math.floor(prevTime)) {
      if (
        frameCreated > 0 ||
        frameTriggered > 0 ||
        frameSkipped > 0 ||
        frameAlreadyTriggered > 0
      ) {
        logger.debug(
          `t=${t.toFixed(2)}s active=${active.length} created=${frameCreated} triggered=${frameTriggered} skipped=${frameSkipped} reuse-skip=${frameAlreadyTriggered} triggeredKeys=${this.triggeredNoteKeys.size} midiActive=${this.realtime.getActiveMidiCountSize()}`,
        );
      }
    }
    if (createVisualBlocks) {
      const height = this.getHeight();
      for (let i = active.length - 1; i >= 0; i--) {
        const b = active[i];
        if (b.trackIndex < 0) continue;
        const blockTop = b.y - b.height;
        const recycleThreshold = height * 0.5;
        if (blockTop > height + recycleThreshold) {
          this.synthesiaBlockMap.delete(
            `${b.trackIndex}-${b.midi}-${b.startTime}`,
          );
          const last = active.length - 1;
          if (i < last) active[i] = active[last];
          active.pop();
          this.pool.release(b);
        }
      }
    }
  }
  rebuildTriggeredState(time: number): void {
    this.triggeredNoteKeys.clear();
    this.endedNoteKeys.clear();
    this.realtime.clearTriggeredState();
    for (const note of this.synthesiaNotes) {
      const key = this.noteKey(note);
      if (note.time <= time) {
        this.triggeredNoteKeys.add(key);
        this.realtime.addActiveMidi(note.midi);
      }
      if (note.time + note.duration <= time) {
        this.endedNoteKeys.add(key);
        this.realtime.removeActiveMidi(note.midi);
      }
    }
  }
  private releaseAllActiveBlocks(): void {
    const active = this.getActive();
    for (const b of active) this.pool.release(b);
    active.length = 0;
  }
  private get particleConfig(): ParticleConfig | null {
    return this.getParticleConfig();
  }
}
