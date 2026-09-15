import { Event } from "@/utils/delegate";
import type { WaterfallEngine } from "./engine/WaterfallEngine";
import type { NoteBlockMode } from "./engine/NoteBlockSystem";
export interface NoteOnArgs {
  midi: number;
  velocity: number;
}
export interface NoteOffArgs {
  midi: number;
}
export interface PlaybackProgressArgs {
  currentTime: number;
  duration: number;
}
export interface EngineReadyArgs {
  engine: WaterfallEngine;
}
export interface ModeChangeArgs {
  mode: NoteBlockMode;
}
export interface TracksReadyArgs {
  tracks: any[];
}
export interface MidiLoadedArgs {
  fileName: string;
  duration: number;
}
export interface ScheduledNotesReadyArgs {
  notes: any[];
}
export class WaterfallPianoEvents {
  readonly onNoteOn = new Event<NoteOnArgs>();
  readonly onNoteOff = new Event<NoteOffArgs>();
  readonly onPlaybackStart = new Event();
  readonly onPlaybackPause = new Event();
  readonly onPlaybackStop = new Event();
  readonly onPlaybackEnd = new Event();
  readonly onPlaybackProgress = new Event<PlaybackProgressArgs>();
  readonly onEngineReady = new Event<EngineReadyArgs>();
  readonly onModeChange = new Event<ModeChangeArgs>();
  readonly onTracksReady = new Event<TracksReadyArgs>();
  readonly onMidiLoaded = new Event<MidiLoadedArgs>();
  readonly onScheduledNotesReady = new Event<ScheduledNotesReadyArgs>();
  readonly onRecordingStart = new Event();
  readonly onRecordingStop = new Event();
}
export const waterfallPianoEvents = new WaterfallPianoEvents();
