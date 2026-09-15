import { Midi } from "@tonejs/midi";
import type { ScheduledNote, MidiTrackInfo } from "../types";
import { createLogger } from "@/utils/logger";
import { EventScheduler } from "../audio/EventScheduler";
import type { Clock } from "../audio/PerfClock";
import { PerfClock } from "../audio/PerfClock";
import { waterfallPianoEvents } from "../events";
const logger = createLogger("MidiFilePlayer");
export interface MidiPlayerCallbacks {
  onNoteOn?: (
    midi: number,
    velocity: number,
    hand: "left" | "right" | "unknown",
    trackIndex: number,
  ) => void;
  onNoteOff?: (midi: number) => void;
  onPlaybackEnd?: () => void;
  onProgress?: (current: number, duration: number) => void;
  onScheduledNotesReady?: (notes: ScheduledNote[]) => void;
  onTracksReady?: (tracks: MidiTrackInfo[]) => void;
  onSyncTime?: (time: number) => void;
}
export class MidiFilePlayer {
  private midi: Midi | null = null;
  private notes: ScheduledNote[] = [];
  private tracks: MidiTrackInfo[] = [];
  private duration = 0;
  private isPlaying = false;
  private isPaused = false;
  private loop = false;
  private readonly clock: Clock;
  private readonly scheduler: EventScheduler<ScheduledNote>;
  callbacks: MidiPlayerCallbacks = {};
  private handTrackIndices: { right: number; left: number } = {
    right: 0,
    left: 1,
  };
  constructor(clock?: Clock) {
    this.clock = clock ?? new PerfClock();
    this.scheduler = new EventScheduler<ScheduledNote>({
      onTrigger: (note) => {
        this.callbacks.onNoteOn?.(
          note.midi,
          note.velocity,
          note.hand,
          note.trackIndex,
        );
        waterfallPianoEvents.onNoteOn.internalInvoke({
          midi: note.midi,
          velocity: note.velocity,
        });
      },
      onRelease: (note) => {
        this.callbacks.onNoteOff?.(note.midi);
        waterfallPianoEvents.onNoteOff.internalInvoke({ midi: note.midi });
      },
    });
  }
  async loadFile(file: File): Promise<MidiTrackInfo[]> {
    const arrayBuffer = await file.arrayBuffer();
    this.midi = new Midi(arrayBuffer);
    this.externalNotes = null;
    this.tracks = this.extractTrackInfo();
    this.duration = this.midi.duration;
    this.notes = this.collectNotes();
    this.scheduler.setNotes(this.notes);
    this.callbacks.onTracksReady?.(this.tracks);
    waterfallPianoEvents.onTracksReady.internalInvoke({ tracks: this.tracks });
    this.callbacks.onScheduledNotesReady?.(this.notes);
    waterfallPianoEvents.onScheduledNotesReady.internalInvoke({
      notes: this.notes,
    });
    return this.tracks;
  }
  private extractTrackInfo(): MidiTrackInfo[] {
    if (!this.midi) return [];
    return this.midi.tracks
      .filter((track) => track.notes.length > 0)
      .map((track, idx) => ({
        index: idx,
        name: track.name || `Track ${idx + 1}`,
        noteCount: track.notes.length,
        instrument: track.instrument.name || "Unknown",
      }));
  }
  private collectNotes(): ScheduledNote[] {
    if (!this.midi) return [];
    const result: ScheduledNote[] = [];
    const nonEmptyTracks = this.midi.tracks.filter(
      (track) => track.notes.length > 0,
    );
    const selected =
      this.selectedTracks.length > 0
        ? this.selectedTracks.filter((idx) => nonEmptyTracks[idx])
        : nonEmptyTracks.map((_, i) => i);
    for (const trackIdx of selected) {
      const track = nonEmptyTracks[trackIdx];
      if (!track) continue;
      const hand: "left" | "right" | "unknown" =
        trackIdx === this.handTrackIndices.right
          ? "right"
          : trackIdx === this.handTrackIndices.left
            ? "left"
            : "unknown";
      for (const note of track.notes) {
        result.push({
          midi: note.midi,
          velocity: Math.round(note.velocity * 127),
          time: note.time,
          duration: note.duration,
          hand,
          trackIndex: trackIdx,
          key: `${trackIdx}-${note.midi}-${note.time}`,
        });
      }
    }
    result.sort((a, b) => a.time - b.time);
    return result;
  }
  loadExternalNotes(
    notes: ScheduledNote[],
    durationSec: number,
    tracks: MidiTrackInfo[] = [],
  ): void {
    this.midi = null;
    this.externalNotes = notes;
    this.tracks = tracks;
    this.duration = durationSec;
    this.applyExternalFilter();
    this.callbacks.onTracksReady?.(this.tracks);
    waterfallPianoEvents.onTracksReady.internalInvoke({ tracks: this.tracks });
  }
  private applyExternalFilter(): void {
    const all = this.externalNotes ?? [];
    const selected =
      this.selectedTracks.length > 0
        ? this.selectedTracks
        : this.tracks.map((t) => t.index);
    const allowed = new Set(selected);
    this.notes = all.filter((n) => allowed.has(n.trackIndex));
    this.scheduler.setNotes(this.notes);
    this.callbacks.onScheduledNotesReady?.(this.notes);
    waterfallPianoEvents.onScheduledNotesReady.internalInvoke({
      notes: this.notes,
    });
  }
  getTracks(): MidiTrackInfo[] {
    return this.tracks;
  }
  getScheduledNotes(): ScheduledNote[] {
    return this.notes;
  }
  startPlayback(): void {
    if (this.notes.length === 0) return;
    this.clock.stop();
    this.clock.seek(0);
    this.clock.start();
    this.scheduler.reset();
    this.isPlaying = true;
    this.isPaused = false;
    this.callbacks.onScheduledNotesReady?.(this.notes);
    waterfallPianoEvents.onScheduledNotesReady.internalInvoke({
      notes: this.notes,
    });
  }
  pausePlayback(): void {
    if (!this.isPlaying) return;
    this.clock.pause();
    this.isPlaying = false;
    this.isPaused = true;
  }
  resumePlayback(): void {
    if (!this.isPaused) return;
    this.clock.start();
    this.isPlaying = true;
    this.isPaused = false;
    const currentTime = this.getCurrentTime();
    this.callbacks.onSyncTime?.(currentTime);
    logger.info(`Resumed at ${currentTime.toFixed(2)}s`);
  }
  stopPlayback(): void {
    this.clock.stop();
    this.isPlaying = false;
    this.isPaused = false;
    this.scheduler.reset();
  }
  seekTo(seconds: number): void {
    this.clock.seek(seconds);
    this.scheduler.seek(seconds);
  }
  getDuration(): number {
    return this.duration;
  }
  getIsPlaying(): boolean {
    return this.isPlaying;
  }
  getIsPaused(): boolean {
    return this.isPaused;
  }
  getCurrentTime(): number {
    return this.clock.getPosition();
  }
  setPlaybackSpeed(speed: number): void {
    this.clock.setRate(speed);
    this.scheduler.seek(this.getCurrentTime());
  }
  private selectedTracks: number[] = [];
  private externalNotes: ScheduledNote[] | null = null;
  setSelectedTracks(indices: number[]): void {
    this.selectedTracks = indices;
    if (this.midi) {
      this.notes = this.collectNotes();
      this.scheduler.setNotes(this.notes);
      this.callbacks.onScheduledNotesReady?.(this.notes);
      waterfallPianoEvents.onScheduledNotesReady.internalInvoke({
        notes: this.notes,
      });
    }
    else if (this.externalNotes) {
      this.applyExternalFilter();
    }
  }
  setHandTrackIndices(indices: { right: number; left: number }): void {
    this.handTrackIndices = indices;
    if (this.midi) {
      this.notes = this.collectNotes();
      this.scheduler.setNotes(this.notes);
      this.callbacks.onScheduledNotesReady?.(this.notes);
      waterfallPianoEvents.onScheduledNotesReady.internalInvoke({
        notes: this.notes,
      });
    }
  }
  setLoop(loop: boolean): void {
    this.loop = loop;
  }
  setCallbacks(callbacks: MidiPlayerCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }
  tick(): void {
    const current = this.getCurrentTime();
    this.scheduler.tick(current);
    this.callbacks.onProgress?.(current, this.duration);
    waterfallPianoEvents.onPlaybackProgress.internalInvoke({
      currentTime: current,
      duration: this.duration,
    });
    if (current >= this.duration) {
      if (this.loop) {
        this.clock.seek(0);
        this.scheduler.reset();
      } else {
        this.isPlaying = false;
        this.isPaused = false;
        this.clock.stop();
        this.scheduler.reset();
        this.callbacks.onPlaybackEnd?.();
        waterfallPianoEvents.onPlaybackEnd.internalInvoke();
      }
    }
  }
  dispose(): void {
    this.clock.stop();
    this.midi = null;
    this.notes = [];
    this.tracks = [];
    this.scheduler.reset();
  }
}
