import type { ShallowRef } from "vue";
import type { MidiFilePlayer } from "../midi/MidiFilePlayer";
import type { Recorder } from "../audio/Recorder";
import type { WaterfallEngine } from "../engine/WaterfallEngine";
import type { ContentType } from "../types";
export interface PlaybackStrategy {
  tick(): void;
  startPlayback(): void;
  resumePlayback(): void;
  pausePlayback(): void;
  stopPlayback(): void;
  seekTo(seconds: number): void;
  readonly managesFluid: boolean;
}
export type EngineRef = ShallowRef<WaterfallEngine | null>;
export class MidiPlaybackStrategy implements PlaybackStrategy {
  readonly managesFluid = true;
  constructor(
    private readonly player: MidiFilePlayer,
    private readonly engine: EngineRef,
  ) {}
  tick(): void {
    this.player.tick();
  }
  startPlayback(): void {
    this.player.startPlayback();
    this.engine.value?.noteBlockSystemRef.setTransportTime(0);
  }
  resumePlayback(): void {
    this.player.resumePlayback();
  }
  pausePlayback(): void {
    this.player.pausePlayback();
  }
  stopPlayback(): void {
    this.player.stopPlayback();
  }
  seekTo(seconds: number): void {
    this.player.seekTo(seconds);
  }
}
export class RecordingPlaybackStrategy implements PlaybackStrategy {
  readonly managesFluid = false;
  constructor(private readonly recorder: Recorder) {}
  tick(): void {
    this.recorder.tick();
  }
  startPlayback(): void {
    this.recorder.startPlayback();
  }
  resumePlayback(): void {
    this.recorder.resumePlayback();
  }
  pausePlayback(): void {
    this.recorder.pausePlayback();
  }
  stopPlayback(): void {
    this.recorder.stopPlayback();
  }
  seekTo(seconds: number): void {
    this.recorder.seekTo(seconds);
  }
}
export function createPlaybackStrategy(
  contentType: ContentType,
  player: MidiFilePlayer | null,
  recorder: Recorder | null,
  engine: EngineRef,
): PlaybackStrategy | null {
  if (contentType === "midi" && player) {
    return new MidiPlaybackStrategy(player, engine);
  }
  if (contentType === "recording" && recorder) {
    return new RecordingPlaybackStrategy(recorder);
  }
  return null;
}
